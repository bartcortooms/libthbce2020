import type { CoolingWaterHour } from './cooling-with-water.js';
import type { ZoneOnPlant } from '../core/thermal-model/zones-on-one-plant.js';
import type { ZoneOnPanels } from './photovoltaic-self-consumption.js';
import type { HeatingBufferHour } from '../core/thermal-model/heating-buffer-tank.js';
import type { ExchangeWithGroups } from './shared-zone-dh.js';
import type { SharedGenerationSeason } from './thc-hourly-controls.js';
import type { HotWaterLoopHour } from '../core/thermal-model/hot-water-loop.js';
import type { VentilationCoilsHour } from '../core/ventilation/dh-double-flow.js';
import type { SharedHeatingPipesHour } from '../core/thermal-model/shared-heating-pipes.js';
import type { AirUnitHeatedPart } from '../core/thermal-model/air-unit-with-heaters.js';
import { gasWaterHeaterHour, type GasWaterHeaterHour } from './gas-water-heater-hour.js';
import type { DhStorageTemperatures } from '../core/thermal-model/dh-joule-storage.js';
import type { WaterHeaterHour } from './water-heaters-hour.js';
import { kelvinToCelsius, type Celsius, type Kelvin, type WattHours } from '../utils/units.js';
import type { HeatingNeed, ResidentialThCHour, ThCElectricityUses } from './annual-thc.js';
import type { ExtractedAirSourceHour } from '../core/generation/extract-air-heat-pump.js';
import type { GroundSourceHour } from './ground-source-hour.js';
import type { AirWaterHeatingHour } from './air-water-heating-hour.js';
export type { AirWaterHeatingHour } from './air-water-heating-hour.js';

/** Service ledger in Wh. Only fresh and supplied energy are additive across hours. */
export interface EnergyService {
  readonly freshWh: number;
  /** Includes any opening carry requested again this hour. */
  readonly requestedWh: number;
  readonly suppliedWh: number;
  /** Closing unmet request, a stock that can subsequently be served. */
  readonly remainingWh: number;
}

type ElectricityWh = Readonly<Record<keyof ThCElectricityUses, number>>;

/** Thermal balance of the domestic hot-water cylinder. All energies are in Wh of heat. */
export interface StorageHour {
  readonly kind: 'DIRECT_JOULE' | 'SOLAR' | 'THERMODYNAMIC_WATER_HEATER' | 'SHARED_HEAT_PUMP' | 'SHARED_GAS_BOILER' | 'WOOD_BOILER' | 'HEAT_NETWORK_SUBSTATION';
  /** Total of the base and any integrated backup requests in this hour. */
  readonly controllerRequestWh: number;
  /** Total heat injected into the tank, including any backup. */
  readonly suppliedChargeWh: number;
  readonly baseChargeWh: number;
  /** Present even at zero when an integrated cylinder element is installed. */
  readonly backupChargeWh?: number;
  /** Only with a solar water heater, whose base charge is the heat of the sun. */
  readonly solar?: {
    /** Sunlight on all the collectors, after shading. */
    readonly sunlightWh: number;
    readonly pumpWh: number;
    /** The pump stood still because the tank was at its highest temperature. */
    readonly stoppedAtMaximum: boolean;
  };
  /** Only with a water heater on extracted air: that air behind the fan, before the machine. */
  readonly extractedAir?: {
    readonly temperatureC: number;
    readonly massFlowKgPerS: number;
    /** The air gives less heat than the machine could take, because it may not become too cold (AMB-173). */
    readonly limitsHeat: boolean;
  };
  /** Diagnostic shortfall at the generators. This is not a draw carry. */
  readonly unservedChargeWh: number;
  /** Thermal energy withdrawn from the tank, including any served draw carry. */
  readonly deliveredDrawWh: number;
  /** Positive for heat leaving the tank, negative for heat gained from the surroundings. */
  readonly signedStandingLossWh: number;
  /** Heat removed by the maximum-temperature limit. */
  readonly capSinkWh: number;
  /** Closing storage minus opening storage. */
  readonly storedEnergyChangeWh: number;
  /** Change − injected heat + delivered draw + signed losses + cap sink. */
  readonly conservationResidualWh: number;
  /** Generation ambient used for tank losses. */
  readonly ambientC: number;
  /** End-of-hour water temperatures from the bottom zone (1) to the top (4). */
  readonly zoneTemperaturesC: readonly [number, number, number, number];
  /** Only with a second tank behind it (AMB-282), from which the hot water leaves. */
  readonly secondTankTemperaturesC?: readonly [number, number, number, number];
  /** Thermostat and programme decision, independent of generator capacity. */
  readonly baseControlActive: boolean;
  readonly backupControlActive?: boolean;
  /**
   * Only with several sorts of water heaters, or another number of tanks than homes (AMB-193): each sort. The figures above are then
   * the sums of these, and the temperatures the means over all the water.
   */
  readonly heaters?: readonly WaterHeaterHour[];
}

/** Detached view of an executed physical Th-C hour, before any annual regulatory adjustments. */
export interface EnergyHour {
  /** Zero-based index into the 8,760-hour weather year. */
  readonly hour: number;
  /** Calendar month from 1 to 12. */
  readonly month: number;
  readonly outdoorC: number;
  /** Only in a zone with several groups: air from the others (AMB-233), as in the hours of DH. */
  readonly otherGroups?: ExchangeWithGroups;
  readonly end: {
    readonly airC: number;
    /** Fictive θs resolution node of the thermal network. */
    readonly surfaceC: number;
    readonly massC: number;
    /** End-of-hour operative temperature after the emitter drift correction. */
    readonly operativeC: number;
  };
  readonly humidityKgPerKg: number;
  readonly heatingAuthorized: boolean;
  /** Null for an uncooled group. */
  readonly coolingAuthorized: boolean | null;
  /** Corrected setpoints used for the thermal solve, independent of authorisation. */
  readonly heatingTargetC: number;
  readonly coolingTargetC?: number;
  /** Ideal room demand before back losses, distribution losses and generator constraints. */
  readonly usefulHeatingWh: number;
  /** Group demand at the emitter, before distribution losses or generation carry. */
  readonly heatingNeed: HeatingNeed;
  readonly services: {
    readonly heating: EnergyService;
    /** Domestic hot water. For storage systems this represents the draw, not the charge. */
    readonly ecs: EnergyService;
    /** Positive magnitudes, only for a cooled group. */
    readonly cooling?: EnergyService;
  };
  readonly ecsWaterWh: number;
  readonly ecsPipeLossWh: number;
  /** Only with a hot water loop (AMB-195). Its losses are already inside `ecsPipeLossWh`, and its pump inside the distribution of `electricityWh`. */
  readonly hotWaterLoop?: HotWaterLoopHour;
  /** Only with heating pipes that homes share (AMB-218). Their losses are already inside the fresh demand on the plant, and their pump inside the distribution of `electricityWh`. */
  readonly sharedHeatingPipes?: SharedHeatingPipesHour;
  /** Absent with instantaneous domestic hot water. */
  readonly storage?: StorageHour;
  /** Only with a buffer tank for heating (AMB-632), between the heat pump and `services.heating`. */
  readonly bufferTank?: HeatingBufferHour;
  /** Dedicated gas heater. Gas and auxiliary electricity are already in the carrier accounts. */
  readonly gasWaterHeater?: GasWaterHeaterHour;
  /** Actual space-heating operation of an installed heat pump that heats water, before backup. */
  readonly airWater?: AirWaterHeatingHour;
  /** AMB-351: the water of a heat pump that cools the floors. */
  readonly coolingWater?: CoolingWaterHour;
  /** Only with a ground-source heat pump: the ground, and its pump, which is already inside `electricityWh`. */
  readonly groundSource?: GroundSourceHour;
  /** Only with a heat pump on extracted air that also heats the rooms (AMB-374): that air behind the fan, the air at the machine and the part of outdoor air in it. */
  readonly extractedAirSource?: ExtractedAirSourceHour;
  /** The electric emitter beside radiators on a shared heat pump, already inside `services.heating` and `electricityWh.heating`. */
  /** The house's share of the car parks of its project, already inside the lighting and the ventilation of `electricityWh`. */
  readonly carParks?: { readonly lightingWh: number; readonly ventilationWh: number };
  /** The light of halls and stairs, already inside the lighting of `electricityWh`. Only for flats. */
  readonly commonParts?: { readonly lightingWh: number };
  /** Only with an electric coil in balanced ventilation (AMB-435), already inside the heating of `electricityWh`: against frost in the heat exchanger, and to warm the air that is blown in. */
  readonly ventilationCoils?: VentilationCoilsHour;
  /** The home's share of the lifts, which is the whole mobility of `electricityWh`. */
  readonly lifts?: { readonly liftsWh: number };
  readonly electricEmitter?: EnergyService & { readonly consumedWh: number };
  /** Only with ceiling fans: their electricity, already inside the ventilation of `electricityWh`. All of it warms the rooms in the next hour (AMB-049). */
  readonly ceilingFans?: { readonly electricityWh: number };
  /** Only with ducted indoor units (AMB-262): their fans, already inside the ventilation of `electricityWh`, and the cold that dries the air, inside `services.cooling`. */
  readonly indoorUnits?: { readonly fansWh: number; readonly dryingWh: number };
  /** The air unit beside electric heaters, already inside `services.heating` and `electricityWh.heating`. */
  readonly airUnit?: EnergyService & { readonly consumedWh: number };
  /** Each electric heater beside the air unit, already inside `services.heating` and `electricityWh.heating`. */
  readonly electricHeaters?: { readonly [part in AirUnitHeatedPart]?: EnergyService & { readonly consumedWh: number } };
  /** Radiators that heat with computers (AMB-332), already inside `services.heating` and `electricityWh.heating`, except `uncountedWh`: that electricity of the computing counts nowhere. */
  readonly radiatorsWithComputers?: { readonly requestedWh: number; readonly suppliedWh: number; readonly remainingWh: number; readonly standbyWh: number;
    readonly supplyLossWh: number; readonly elementWh: number; readonly interruptionWh: number; readonly consumedWh: number; readonly uncountedWh: number };
  /** Consumed electricity by regulated use, before allocation of local generation. */
  readonly electricityWh: ElectricityWh;
  /** Grid electricity by regulated use after hourly self-consumption. */
  readonly importedWh: ElectricityWh;
  /** Fuel consumption equals imports on the supported gas and wood routes. */
  readonly gasWh?: { readonly heating?: number; readonly ecs?: number };
  /** Hot water only with a wood boiler. */
  readonly woodWh?: { readonly heating: number; readonly ecs?: number };
  /** Heat from a district heating network, with the losses of the substation. */
  readonly networkHeatWh?: { readonly heating: number; readonly ecs: number };
  readonly photovoltaic?: {
    readonly productionWh: number;
    /** Includes the household share. Only the regulatory share reduces regulated imports. */
    readonly selfConsumedWh: number;
    readonly exportedWh: number;
    readonly householdWh: number;
    readonly importedHouseholdWh: number;
  };
}

/** The number of flats of a zone and their mean area. */
export interface FlatsOfZone { readonly numberOfDwellings: number; readonly averageDwellingArea: number }
/** What a Th-C year shares with those of other zones or groups. */
export interface BesideInYear {
  /** The generation of the electric heaters also heats another zone (AMB-206) or another group of this one (AMB-233). */
  readonly sharedSeason?: SharedGenerationSeason;
  /** AMB-220: the boiler also serves another zone. */
  readonly plant?: ZoneOnPlant;
  /** AMB-271: a generation of indoor units also serves another group of the zone. The homes of this one. */
  readonly airMachines?: { readonly homes: number };
  /** Adults per m² of the whole zone (Eqs. 32 to 36), when it has more groups than this one. */
  readonly adultsOfZonePerM2?: number;
}
export interface EnergyTrace extends BesideInYear {
  /** Retain the full device ledgers in the internal annual result. */
  readonly retainHourly: boolean;
  /** Synchronous callback, independent of full ledger retention. */
  readonly onHour?: (row: EnergyHour) => void;
  /** The flats of the whole zone, when it has more groups than this one: a lift serves the zone (Eq. 2309). */
  readonly flatsOfZone?: FlatsOfZone;
  /** AMB-224: the panels of the building also serve another zone. */
  readonly panels?: ZoneOnPanels;
}

function service(ledger: ResidentialThCHour['services']['heating']): EnergyService {
  return {
    freshWh: ledger.freshDemand,
    requestedWh: ledger.requestedEnergy,
    suppliedWh: ledger.suppliedEnergy,
    remainingWh: ledger.remainingEnergy,
  };
}

/** AMB-115: the air unit and the electric heaters beside it. The unit has what the heaters leave of the group. */
function airUnitHour({ airToAirHeatPump: unit, electricHeaters, services: { heating } }: ResidentialThCHour): Pick<EnergyHour, 'airUnit' | 'electricHeaters'> {
  if (electricHeaters === undefined || unit === undefined) return {};
  const heaters = Object.values(electricHeaters);
  const rest = (whole: number, key: 'fresh' | 'remaining') => whole - heaters.reduce((sum, heater) => sum + heater[key], 0);
  return {
    airUnit: { freshWh: rest(heating.freshDemand, 'fresh'), requestedWh: unit.requested, suppliedWh: unit.supplied,
      remainingWh: rest(heating.remainingEnergy, 'remaining'), consumedWh: unit.consumed },
    electricHeaters: Object.fromEntries(Object.entries(electricHeaters).map(([part, heater]) => [part, { freshWh: heater.fresh,
      requestedWh: heater.requested, suppliedWh: heater.supplied, remainingWh: heater.remaining, consumedWh: heater.consumed }])),
  };
}

function radiatorsHour({ radiatorsWithComputers: hour }: ResidentialThCHour): Pick<EnergyHour, 'radiatorsWithComputers'> {
  return hour === undefined ? {} : { radiatorsWithComputers: { requestedWh: hour.requested, suppliedWh: hour.supplied, remainingWh: hour.remaining, standbyWh: hour.standby,
    supplyLossWh: hour.supplyLoss, elementWh: hour.element, interruptionWh: hour.interruption, consumedWh: hour.consumed, uncountedWh: hour.uncounted } };
}

// Read the completed hour before its checkpoint advances. Direct and independent units expose
// the base controller on the assembly. The shared unit exposes the same decision on its tank plan.
type ExecutedStorage = {
  readonly ambient: Kelvin;
  readonly groundSource?: GroundSourceHour;
  readonly extractedAirSource?: ExtractedAirSourceHour;
  readonly tank: {
    readonly suppliedBaseHeat: WattHours;
    readonly conservationResidual: WattHours;
    readonly checkpoint: { readonly temperatures: DhStorageTemperatures; readonly secondTemperatures?: DhStorageTemperatures };
    readonly integratedBackup?: { readonly controller: { readonly active: boolean } };
  };
} & ({ readonly controller: { readonly active: boolean } } |
  { readonly plan: { readonly controller: { readonly active: boolean } } });

function storageKind({ solarWaterHeater, shared, sharedGas, networkHeat, sharedWood, thermodynamicWaterHeater }: ResidentialThCHour): StorageHour['kind'] {
  if (solarWaterHeater !== undefined) return 'SOLAR';
  if (shared !== undefined) return 'SHARED_HEAT_PUMP';
  if (sharedGas !== undefined) return 'SHARED_GAS_BOILER';
  if (networkHeat !== undefined) return 'HEAT_NETWORK_SUBSTATION';
  if (sharedWood !== undefined) return 'WOOD_BOILER';
  return thermodynamicWaterHeater !== undefined ? 'THERMODYNAMIC_WATER_HEATER' : 'DIRECT_JOULE';
}

const inCelsius = ([bottom, second, third, top]: DhStorageTemperatures) => [kelvinToCelsius(bottom), kelvinToCelsius(second), kelvinToCelsius(third), kelvinToCelsius(top)] as const;
function storageHour(row: ResidentialThCHour, executed: ExecutedStorage | undefined): StorageHour | undefined {
  const { tankCharge: charge, solarWaterHeater: solar } = row;
  const backupWh = row.integratedTankBackup?.supplied ?? solar?.backupHeatWh;
  if (executed === undefined && charge === undefined && backupWh === undefined) return undefined;
  if (executed === undefined || charge === undefined) throw new Error('Th-C storage observation requires the executed tank and its charge ledger.');
  const { tank } = executed;
  if ((backupWh === undefined) !== (tank.integratedBackup === undefined)) {
    throw new Error('Th-C storage observation requires matching integrated backup and ledger.');
  }
  const { temperatures, secondTemperatures } = tank.checkpoint;
  const control = 'controller' in executed ? executed.controller : executed.plan.controller;
  return {
    kind: storageKind(row),
    controllerRequestWh: charge.controllerRequest,
    suppliedChargeWh: charge.suppliedCharge,
    baseChargeWh: tank.suppliedBaseHeat,
    ...(backupWh === undefined || tank.integratedBackup === undefined ? {} : {
      backupChargeWh: backupWh,
      backupControlActive: tank.integratedBackup.controller.active,
    }),
    ...(solar === undefined ? {} : { solar: { sunlightWh: solar.sunlightWh, pumpWh: solar.pumpWh,
      stoppedAtMaximum: solar.hoursStoppedAtMaximum > 0 } }),
    ...(row.thermodynamicWaterHeater?.extractedAir === undefined ? {} : { extractedAir: { ...row.thermodynamicWaterHeater.extractedAir } }),
    unservedChargeWh: charge.unservedChargeDiagnostic,
    deliveredDrawWh: charge.deliveredDraw,
    signedStandingLossWh: charge.signedStandingLoss,
    capSinkWh: charge.capSink,
    storedEnergyChangeWh: charge.storedEnergyChange,
    conservationResidualWh: tank.conservationResidual,
    ambientC: kelvinToCelsius(executed.ambient),
    zoneTemperaturesC: inCelsius(temperatures),
    ...(secondTemperatures === undefined ? {} : { secondTankTemperaturesC: inCelsius(secondTemperatures) }),
    baseControlActive: control.active,
    ...heatersOf(row),
  };
}

const heatersOf = ({ thermodynamicWaterHeater }: ResidentialThCHour) => thermodynamicWaterHeater?.heaters === undefined ? {}
  : { heaters: thermodynamicWaterHeater.heaters.map(heater => ({ ...heater })) };

const loopOf = ({ hotWaterLoop, sharedHeatingPipes }: ResidentialThCHour) => ({ ...(hotWaterLoop === undefined ? {} : { hotWaterLoop: { ...hotWaterLoop } }),
  ...(sharedHeatingPipes === undefined ? {} : { sharedHeatingPipes: { ...sharedHeatingPipes } }) });

const groundOf = (storage: { readonly groundSource?: GroundSourceHour; readonly extractedAirSource?: ExtractedAirSourceHour } | undefined) => ({
  ...(storage?.groundSource === undefined ? {} : { groundSource: { ...storage.groundSource } }),
  ...(storage?.extractedAirSource === undefined ? {} : { extractedAirSource: { ...storage.extractedAirSource } }) });

const fansOf = ({ ceilingFan, cooling }: ResidentialThCHour): Pick<EnergyHour, 'ceilingFans' | 'indoorUnits'> => ({
  ...(ceilingFan === undefined ? {} : { ceilingFans: { electricityWh: ceilingFan.motorElectricity } }),
  ...(cooling?.indoorUnits === undefined ? {} : { indoorUnits: { fansWh: cooling.indoorUnits.fanElectricity, dryingWh: cooling.indoorUnits.dryingEnergy } }),
});

/** What the home uses in the shared parts of its building or project, and in the coils of its ventilation. */
const sharedOf = ({ carParks, commonParts, lifts, ventilationCoils }: ResidentialThCHour): Pick<EnergyHour, 'carParks' | 'commonParts' | 'lifts' | 'ventilationCoils'> => ({
  ...(ventilationCoils === undefined ? {} : { ventilationCoils: { ...ventilationCoils } }),
  ...(carParks === undefined ? {} : { carParks: { ...carParks } }),
  ...(commonParts === undefined ? {} : { commonParts: { ...commonParts } }),
  ...(lifts === undefined ? {} : { lifts: { ...lifts } }),
});
/** What the home burns or buys besides gas and electricity. */
const withoutGas = ({ networkHeat, wood, sharedWood }: ResidentialThCHour): Pick<EnergyHour, 'networkHeatWh' | 'woodWh'> => ({
  ...(networkHeat === undefined ? {} : { networkHeatWh: { ...networkHeat.consumed } }),
  ...(wood === undefined ? {} : { woodWh: { ...wood.consumed } }),
  ...(sharedWood === undefined ? {} : { woodWh: { ...sharedWood.consumed } }),
});
const withBufferTank = ({ bufferTank }: ResidentialThCHour): Pick<EnergyHour, 'bufferTank'> => bufferTank === undefined ? {} : { bufferTank: { ...bufferTank } };
/** Called after both period ledgers have used the original hour. A sink receives only new objects and scalars. */
export function recordEnergyHour(
  trace: EnergyTrace | undefined,
  hourly: ResidentialThCHour[],
  row: ResidentialThCHour,
  outdoorC: Celsius,
  heating: { readonly correctedHeatingSetpoint: Kelvin },
  executedStorage?: ExecutedStorage,
  airWater?: AirWaterHeatingHour,
  otherGroups?: ExchangeWithGroups,
): void {
  if (trace === undefined || trace.retainHourly) hourly.push(row);
  const onHour = trace?.onHour;
  if (onHour === undefined) return;

  const { cooling, photovoltaic: pv, standaloneGasHotWater: gas } = row;
  const storage = storageHour(row, executedStorage);
  onHour({
    hour: row.endHour - 1,
    month: row.month,
    outdoorC,
    ...(otherGroups === undefined ? {} : { otherGroups }),
    end: {
      airC: kelvinToCelsius(row.thermal.air),
      surfaceC: kelvinToCelsius(row.thermal.resolution),
      massC: kelvinToCelsius(row.thermal.mass),
      operativeC: kelvinToCelsius(row.operativeTemperature),
    },
    humidityKgPerKg: row.humidity,
    heatingAuthorized: row.effectiveHeatingAuthorized,
    coolingAuthorized: cooling === undefined ? null : cooling.effectiveCoolingAuthorized,
    heatingTargetC: kelvinToCelsius(heating.correctedHeatingSetpoint),
    ...(cooling === undefined ? {} : { coolingTargetC: cooling.correctedCoolingSetpointC }),
    usefulHeatingWh: row.heatingNeed.usefulRoomWh,
    heatingNeed: { ...row.heatingNeed },
    services: {
      heating: service(row.services.heating),
      ecs: service(row.services.ecs),
      ...(cooling === undefined ? {} : { cooling: {
        freshWh: cooling.freshDemand,
        requestedWh: cooling.requested,
        suppliedWh: cooling.supplied,
        remainingWh: cooling.remaining,
      } }),
    },
    ecsWaterWh: row.ecsWaterDemand,
    ecsPipeLossWh: row.ecsPipeLoss,
    ...loopOf(row),
    ...(storage === undefined ? {} : { storage }),
    ...(airWater === undefined ? {} : { airWater }),
    ...withBufferTank(row),
    ...(row.coolingWater === undefined ? {} : { coolingWater: { ...row.coolingWater } }),
    ...groundOf(executedStorage),
    ...(row.electricEmitter === undefined ? {} : { electricEmitter: { freshWh: row.electricEmitter.fresh,
      requestedWh: row.electricEmitter.requested, suppliedWh: row.electricEmitter.supplied,
      remainingWh: row.electricEmitter.remaining, consumedWh: row.electricEmitter.consumed } }),
    ...airUnitHour(row),
    ...radiatorsHour(row),
    ...(gas === undefined ? {} : { gasWaterHeater:
      gasWaterHeaterHour(gas.generation, gas.injectedGenerationRecovery, gas.producedGenerationRecovery) }),
    ...fansOf(row),
    ...sharedOf(row),
    electricityWh: { ...row.electricity },
    importedWh: { ...(pv === undefined ? row.electricity : pv.imported) },
    ...(row.gas === undefined ? {} : { gasWh: { ...row.gas.consumed } }),
    ...(row.standaloneGas === undefined ? {} : { gasWh: { ...row.standaloneGas.consumed } }),
    ...(row.sharedGas === undefined ? {} : { gasWh: { ...row.sharedGas.consumed } }),
    ...(row.boilerBackup === undefined ? {} : { gasWh: { heating: row.boilerBackup.heating.gasEnergy, ecs: row.boilerBackup.ecs.gasEnergy } }),
    ...withoutGas(row),
    ...(pv === undefined ? {} : { photovoltaic: {
      productionWh: pv.production,
      selfConsumedWh: pv.selfConsumed,
      exportedWh: pv.exported,
      householdWh: pv.householdAppliances,
      importedHouseholdWh: pv.importedHouseholdAppliances,
    } }),
  });
}
