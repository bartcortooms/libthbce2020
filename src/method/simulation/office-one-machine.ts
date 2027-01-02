/**
 * Offices with one machine on outdoor air for everything: it warms the water of a floor, cools the same floor in summer and heats the tank for the taps.
 * In each hour the tank comes first, then cold, then heat. A machine that is asked for cold gives no heat in that hour.
 * @source ✅ Annexe III §8.23.3.7 (order and time that is left, Eqs. 1293 and 1294, pp. 813 to 819), §8.7 to §8.10 (circuits), §8.17.3.5 (temperature of the
 * water, and the air around the generation, p. 670), §9.9 and §9.14 (tank). The parts are those of homes. Interpretations: AMB-415 to AMB-419.
 */
import type { ExteriorBaseTemperatureSite } from '../core/climate/site-base-temperature.js';
import type { WeatherData } from '../core/climate/types.js';
import type { AirWaterHeatPumpConventionalProduct, AirWaterHeatPumpSparseMeasuredProduct } from '../core/generation/air-water-heat-pump.js';
import type { HeatPumpRules } from '../core/generation/air-to-air-cooling.js';
import { prepareAirWaterHeatPump } from '../core/generation/air-water-heat-pump.js';
import { selectHydraulicHeatingTemperature } from '../core/generation/hydraulic-heating-temperature.js';
import { prepareReversibleWaterMachine, reversibleWaterHour, type WaterCoolingMode } from '../core/generation/reversible-water-machine.js';
import { calculateAllocatedAirWaterHeating, calculateSharedAirWaterHeatPumpHour, prepareSharedAirWaterHeatPump, sampleSharedEcsFullLoadPoint, type SharedAirWaterHeatPumpInput } from '../core/generation/shared-air-water-heat-pump.js';
import type { CoolingCircuit } from '../core/thermal-model/cooling-pipes.js';
import { calculateDhStorageSecondaryDistributionHour, type DhStorageSecondaryDistributionInput } from '../core/thermal-model/dh-domestic-hot-water.js';
import { prepareOfficeEcsDemand, type EcsOutlets } from '../core/thermal-model/dh-ecs-demand.js';
import { prepareIndirectHpStorage, type IndirectHpStorageCheckpoint, type IndirectHpStorageSystem } from '../core/thermal-model/dh-indirect-hp-storage.js';
import type { IntegratedTankJouleBackup } from '../core/thermal-model/indirect-tank-joule-backup.js';
import { hotWaterLitres } from '../core/thermal-model/dh-joule-storage.js';
import { airAroundGenerationC, type RoomSeasons } from '../core/thermal-model/tank-place.js';
import type { ThCCoolingTemporalControl } from '../core/thermal-model/thc-cooling-emission.js';
import { calculateHydronicRadiatorHydraulicHour, deriveUnderfloorIntergroupMaximum } from '../core/thermal-model/underfloor-hydraulic-hour.js';
import type { ThermalGroup } from '../core/types.js';
import { celsius, celsiusToKelvin, meters, squareMeters, watts, wattHours, wattsPerKelvin, type Celsius, type Kelvin } from '../utils/units.js';
import { coolingAskedOfPlant, coolingLeftOver, coolingOfHome, NO_COOLING_YET, requireCoolingWithWater, type CoolingWithWater } from './cooling-with-water.js';
import type { OfficeHeatedFloor, OfficeHeatingEmitter } from './office-dh.js';
import { NO_PIPES, waterCircuitOf, type OfficePipes, type OfficeWaterCircuit } from './office-heat-network.js';
import { emitterOf, NO_COLD, type PreparedOfficeHeating } from './office-heating.js';
import type { OfficeHotWaterHour, OfficeHotWaterPipes, OfficeHotWaterState, PreparedOfficeHotWater, WaterOfUse } from './office-hot-water.js';
import { thcEffectiveSeasonType } from './residential-thc-hour.js';
import type { ThCCoolingProgramming, ThCHeatingProgramming } from './thc-hourly-controls.js';

type HeatingMode = AirWaterHeatPumpConventionalProduct | AirWaterHeatPumpSparseMeasuredProduct;
/** The values of a machine as it warms a tank for the taps. */
export type HotWaterOfMachine = Pick<Extract<SharedAirWaterHeatPumpInput['ecs'], { readonly performance: unknown }>, 'limits' | 'performance'>;
/** How the machine cools the floor. The offices are then cooled (`isCooled`). */
export interface OfficeFloorCooling {
  readonly machine: WaterCoolingMode;
  /** What starts the cooling again before people come back (Tableau 93). */
  readonly restart: ThCCoolingProgramming['kind'];
  /** How well the regulation keeps the temperature, below 0 K (Tableau 88). */
  readonly temporalControl: ThCCoolingTemporalControl;
  readonly circuit: CoolingCircuit;
}
/** One machine for the heating, the cooling and the hot water. `hotWater` then describes its tank, and `heatingEmitter` the floor. */
export interface OfficeAirWaterMachine {
  readonly kind: 'AIR_TO_WATER';
  readonly restart: ThCHeatingProgramming['kind'];
  /** The machine, with its values for heating and for hot water. */
  readonly machine: Pick<HeatingMode, 'idleRatio' | 'compressor' | 'limits' | 'performance'> & { readonly hotWater: HotWaterOfMachine };
  /** Outside the heated rooms, `bufferFactor` is b of the space around it and around the pipes outside. Omit it for outdoors, 1. */
  readonly location: 'HEATED_VOLUME' | 'UNHEATED';
  readonly bufferFactor?: number;
  readonly floor: OfficeWaterCircuit & { /** Omit for none. */ readonly pipes?: OfficePipes };
  readonly cooling?: OfficeFloorCooling;
}

type Hysteresis = IntegratedTankJouleBackup['hysteresis'];
/** A machine that also warms a tank, or several equal ones, and where they stand. */
export interface MachineWithTank { readonly machine: Pick<HeatingMode, 'idleRatio' | 'compressor' | 'limits' | 'performance'> & { readonly identicalMachines?: number; readonly hotWater: HotWaterOfMachine }; readonly location?: 'HEATED_VOLUME' | 'UNHEATED'; readonly bufferFactor?: number; /** Set when other uses share the machines, which are then calculated in office-common-pumps.ts. */ readonly sharedAs?: string }
/** Where gas boilers warm the water behind the machines, and their thermostat. */
export interface BoilerAtTank extends Pick<IntegratedTankJouleBackup, 'zone' | 'sensorZone' | 'programming' | 'hysteresis'> {
  /** Height of their exchanger from the bottom of `zone`, as a part of that of the tank. */
  readonly exchangerHeight: number;
  /** Part of the one tank that they warm, printed f_aux. Not with `ownTank`. */
  readonly heatedFraction?: number;
  /** One tank of their own behind each tank of the machines. Omit when they warm the same tank. */
  readonly ownTank?: Pick<OfficeMachineTank, 'volumeL' | 'loss' | 'maximumTemperatureC'>;
}
/** A tank that the machine of the heating keeps at 55 °C through an exchanger, with or without an electric element for what is missing. */
export interface OfficeMachineTank {
  readonly kind: 'TANK_OF_THE_MACHINE';
  /** The number of equal tanks. Omit for one. Several are calculated only for machines that other uses share (`sharedAs`). */
  readonly count?: number;
  readonly volumeL: number;
  readonly loss: { readonly status: 'CERTIFIED' | 'JUSTIFIED'; readonly wattsPerKelvin: number };
  readonly maximumTemperatureC: number;
  readonly controller: { readonly sensorZone: 1 | 2 | 3 | 4; readonly programming: 'PERMANENT' | 'NIGHT_ONLY' | 'DAY_ONLY'; readonly hysteresis: Hysteresis };
  /** Height of the exchanger as a part of that of the tank, 0 to 1. Its UA is that of AMB-060. */
  readonly exchangerHeight: number;
  readonly element?: Pick<IntegratedTankJouleBackup, 'nominalPowerW' | 'zone' | 'sensorZone' | 'relativeHeight' | 'programming' | 'hysteresis'> & {
    /** Part of the tank above the element, printed f_aux. */
    readonly heatedFraction: number;
  };
  /** Gas boilers behind the machines warm the upper part, or a tank of their own from which the water leaves (AMB-691). The heating describes them in `backup`, with `sharedAs`. Not with `element`. */
  readonly boiler?: BoilerAtTank;
  readonly pipes: OfficeHotWaterPipes;
  readonly taps: EcsOutlets;
  /** The m² that the project counts for its need of hot water. Omit for the useful area. */
  readonly needAreaM2?: number;
}

const generatorId = 'machine', generationId = 'heating';
/** AMB-691: the same, in the words of the tanks of homes. */
function secondOf({ exchangerHeight, heatedFraction, ownTank, ...control }: BoilerAtTank) {
  const common = { generatorId: 'boiler', chargeExchanger: { kind: 'SOURCE_CONVENTIONAL_6V', relativeHeight: exchangerHeight }, ...control, source: 'officeEquipment.hotWater', basis: 'ACTUAL_DECLARATION' } as const;
  if ((heatedFraction === undefined) === (ownTank === undefined)) throw new Error('boiler: give the part of the tank that the boilers warm (heatedFraction), or a tank of their own (ownTank).');
  if (ownTank === undefined) return { kind: 'INDIRECT_SHARED_HP_ECS_TANK_WITH_BOILER_BACKUP', productionType: 1, backup: { kind: 'TANK_BACKUP_BY_BOILER', ...common, heatedFraction: { status: 'ENTERED', fraction: heatedFraction! } } } as const;
  const { volumeL, loss, maximumTemperatureC } = ownTank;
  return { kind: 'INDIRECT_SHARED_HP_ECS_TANK_WITH_SECOND_TANK', productionType: 2, backup: { kind: 'SECOND_TANK_WITH_BOILER', ...common, volume: hotWaterLitres(volumeL), maximumTemperature: celsiusToKelvin(celsius(maximumTemperatureC)),
    standingLossStatus: loss.status, standingLossCoefficient: wattsPerKelvin(loss.wattsPerKelvin) } } as const;
}
export function aroundMachineC({ location, bufferFactor = 1 }: Pick<MachineWithTank, 'location' | 'bufferFactor'>, seasons: RoomSeasons, outdoorC: number): number {
  const inside = airAroundGenerationC(seasons);
  return location === 'HEATED_VOLUME' ? inside : bufferFactor * outdoorC + (1 - bufferFactor) * inside;
}

const modeOf = ({ identicalMachines = 1, idleRatio, compressor, limits, performance }: MachineWithTank['machine'], groupId: string) =>
  ({ kind: 'AIR_OUTDOOR_WATER_HEATING', generatorId, generationId, groupId, service: 'HEATING', identicalMachines, idleRatio, compressor, limits, performance }) as HeatingMode;

function requirePlace({ location = 'UNHEATED', bufferFactor = 1 }: Pick<MachineWithTank, 'location' | 'bufferFactor'>) {
  if (location !== 'HEATED_VOLUME' && location !== 'UNHEATED') throw new Error("The machine stands in the 'HEATED_VOLUME' or it is 'UNHEATED'.");
  if (!(bufferFactor >= 0 && bufferFactor <= 1)) throw new Error('bufferFactor: give b of the space around the machine, from 0 to 1.');
}

/** What the emitters of the rooms get from the machine. Its hot water comes from `prepareMachineTank`, which has to be calculated first in each hour. */
export function prepareMachineForRooms(declared: OfficeAirWaterMachine, floor: OfficeHeatedFloor | OfficeHeatingEmitter, groupId: string, site: ExteriorBaseTemperatureSite, { standby, frost }: HeatPumpRules = {}): PreparedOfficeHeating {
  requirePlace(declared);
  if (!('kind' in floor)) throw new Error("A machine that warms water heats a floor: its heatingEmitter has the kind 'HEATED_FLOOR'.");
  const { bufferFactor = 1, cooling, floor: { pipes = NO_PIPES, ...water } } = declared, heating = prepareAirWaterHeatPump(modeOf(declared.machine, groupId), frost);
  const circuit = waterCircuitOf(water, groupId, 'floor', pipes, undefined, site), highestC = deriveUnderfloorIntergroupMaximum(circuit);
  const control = { kind: 'NETWORK_FOLLOWING', distributionMaximumC: highestC, generatorMaximumC: highestC } as const;
  const waterOf = (askedWh: number, meanIndoorAirC: Celsius, outdoorAirC: Celsius, relaunch: boolean) =>
    calculateHydronicRadiatorHydraulicHour(circuit, { groupId, emitterWaterRequest: wattHours(askedWh), meanIndoorAirC, outdoorAirC, unheatedBufferFactor: bufferFactor, relaunch });
  waterOf(1, celsius(20), celsius(0), false); // Refuses a circuit that the year could not calculate.
  const cold: CoolingWithWater | undefined = cooling && { machine: cooling.machine, programming: { kind: cooling.restart }, circuit: cooling.circuit,
    emitter: { kind: 'COOLED_FLOOR', ceilingBand: floor.ceilingBand, temporalControl: cooling.temporalControl, backLossFraction: floor.backLossFraction } };
  if (cold) requireCoolingWithWater(cold);
  const reversible = cold && prepareReversibleWaterMachine(heating, cold.machine, standby);
  let heatLeft = wattHours(0), coldLeft = wattHours(0), coldWater = NO_COOLING_YET, warmWater = { generationId, endHour: 0, operatingWaterC: celsius(20) };

  return { emitter: emitterOf(floor), ...(cold && { cooling: { emitter: cold.emitter, programming: cold.programming } }),
    // This machine has no water for a ventilation unit.
    pipes({ askedWh, airUnitWh, indoorC, outdoorC, restarting }) {
      const { generationFreshRequest, recoveredForNextHour } = waterOf(askedWh, indoorC, outdoorC, restarting);
      return { freshHeatWh: generationFreshRequest + airUnitWh, recovered: recoveredForNextHour };
    },
    advance({ endHour, askedWh, authorized, restarting, outdoorC, indoorC, cooling: asked = { askedWh: 0, authorized: false }, hotWaterTime }) {
      const warm = waterOf(askedWh, indoorC, outdoorC, restarting), freshWh = warm.generationFreshRequest;
      warmWater = selectHydraulicHeatingTemperature({ generationId, endHour, control, relaunch: restarting, freshRequest: freshWh, priorCarry: heatLeft, networkMeanC: warm.generationNetworkMeanC, previous: warmWater }).next;
      const heatingWh = wattHours(freshWh + heatLeft), heatingWaterC = warmWater.operatingWaterC;
      const plant = cold && coolingAskedOfPlant(cold, { own: coolingOfHome(cold, 1, { demandWh: asked.askedWh, roomAirC: indoorC, outdoorAirC: outdoorC, bufferFactor, restarting, authorized: asked.authorized }),
        outdoorAirC: outdoorC, carryWh: coldLeft, previous: coldWater });
      const both = reversible && plant && reversibleWaterHour(reversible, { endHour, seasonType: thcEffectiveSeasonType(authorized, asked.authorized), outdoorAirC: outdoorC, heatingWh, heatingWaterC,
        coolingWh: plant.requestedWh, coolingWaterC: plant.waterC, hotWaterTime });
      const heat = both?.heating ?? calculateAllocatedAirWaterHeating(heating, { generatorId, generationId, groupId, service: 'HEATING', endHour, requestedEnergyIncludingCarry: heatingWh, outdoorAirC: outdoorC,
        operatingWaterC: heatingWaterC, availableFraction: 1 - hotWaterTime, authorized });
      heatLeft = heat.remainingEnergy;
      if (plant && both) ({ ofHomeWh: coldLeft, state: coldWater } = coolingLeftOver(plant, 1, both.cooling.remainingEnergy));
      // Tableau 324 and Eqs. 2356 to 2365: cold pipes take heat from the rooms, half from the air and half by radiation.
      const { convective, radiative } = warm.recoveredForNextHour, ofColdPipes = 0.5 * coldWater.recoveredWh;
      return { suppliedWh: heat.suppliedEnergy, consumedWh: heat.consumedEnergy, fansWh: 0, networkWh: 0, pumpsWh: warm.distributionElectricity + (plant?.ofHome.pumpWh ?? 0),
        recovered: { convective: convective + ofColdPipes, radiative: radiative + ofColdPipes }, freshHeatWh: freshWh,
        cooling: plant && both ? { suppliedWh: both.cooling.suppliedEnergy, consumedWh: both.cooling.consumedEnergy, freshWh: plant.ofHome.freshWh } : NO_COLD };
    } };
}

const names = { assemblyId: 'tank', tankId: 'tank', networkId: 'taps', emitterId: 'taps' };
/** That tank in the words of homes. */
export function tankOfMachine({ volumeL, loss, maximumTemperatureC, controller, exchangerHeight, element, boiler }: OfficeMachineTank, { location, bufferFactor = 1 }: Pick<MachineWithTank, 'location' | 'bufferFactor'>, groupId: string): IndirectHpStorageSystem {
  const { sensorZone, programming, hysteresis } = controller, common = { assemblyId: names.assemblyId, tankId: names.tankId, groupId, generationId, generatorId, storageService: 'ECS_ONLY', connection: 'LOWER_INDIRECT_CHARGE_EXCHANGER',
    volume: hotWaterLitres(volumeL), maximumTemperature: celsiusToKelvin(celsius(maximumTemperatureC)), chargeExchanger: { kind: 'SOURCE_CONVENTIONAL_6V', relativeHeight: exchangerHeight },
    controller: { baseSensorZone: sensorZone, programming, hysteresis }, standingLossStatus: loss.status, standingLossCoefficient: wattsPerKelvin(loss.wattsPerKelvin),
    position: location === 'HEATED_VOLUME' ? { kind: 'HEATED_VOLUME' as const } : { kind: 'OUTSIDE_HEATED_VOLUME' as const, bufferThermalCoefficient: bufferFactor } } as const;
  if (boiler !== undefined) {
    if (element !== undefined) throw new Error('boiler: a tank has an electric element or boilers as its second heater, not both.');
    return { ...common, ...secondOf(boiler) };
  }
  if (element === undefined) return { ...common, kind: 'BASE_ONLY_INDIRECT_SHARED_HP_ECS_TANK', productionType: 0, backup: 'NONE' };
  const { heatedFraction, ...own } = element;
  return { ...common, kind: 'INDIRECT_SHARED_HP_ECS_TANK_WITH_INTEGRATED_JOULE', productionType: 1, backup: { kind: 'INTEGRATED_TANK_JOULE_BACKUP', generatorId: 'element', identicalGenerators: 1, ...own,
    heatedFraction: { status: 'ENTERED', fraction: heatedFraction }, source: 'officeEquipment.hotWater', basis: 'ACTUAL_DECLARATION' } };
}

/** The machine as it heats the rooms and warms the tank, and that tank. */
export function machineWithTank(tank: OfficeMachineTank, declared: MachineWithTank, groupId: string, frost?: HeatPumpRules['frost']) {
  const { machine: { hotWater, ...rooms } } = declared;
  return { tank: tankOfMachine(tank, declared, groupId), machine: prepareSharedAirWaterHeatPump({ kind: 'SHARED_AIR_OUTDOOR_WATER', generatorId, generationId, groupId, heating: modeOf({ hotWater, ...rooms }, groupId),
    ecs: { kind: 'AIR_OUTDOOR_WATER_ECS', service: 'ECS', limits: hotWater.limits, performance: hotWater.performance } as SharedAirWaterHeatPumpInput['ecs'] }, frost) };
}

/** What is calculated of boilers behind machines (AMB-691). */
export const BOILER_FOR_ONE_USE = 'A boiler behind machines is calculated for machines that several uses share (sharedAs), and not yet for offices or teaching alone.';
/** The tank that the machine warms, with the pipes to the taps. `lengthM` is the length of these pipes. */
export function prepareMachineTank(tank: OfficeMachineTank, declared: MachineWithTank, { id: groupId, area }: Pick<ThermalGroup, 'id' | 'area'>, lengthM: number, ofUse: WaterOfUse): PreparedOfficeHotWater {
  requirePlace(declared);
  const { count = 1 } = tank;
  if (!(Number.isInteger(count) && count >= 1)) throw new Error('count: give the number of equal tanks, from 1 up.');
  if (count > 1 && declared.sharedAs === undefined) throw new Error('Several tanks behind the machines of one use are not calculated yet.');
  if (tank.boiler !== undefined && declared.sharedAs === undefined) throw new Error(BOILER_FOR_ONE_USE);
  const { pipes, taps, needAreaM2 = area } = tank, { machine, tank: declaredTank } = machineWithTank(tank, declared, groupId), storage = prepareIndirectHpStorage(declaredTank);
  const demandOf = prepareOfficeEcsDemand({ kind: 'OFFICE_ECS_EMITTER', emitterId: names.emitterId, groupId, generationId, secondaryNetworkId: names.networkId, servedArea: squareMeters(needAreaM2), ...taps, ...ofUse.emitter });
  // ✅ Eq. 1948: the tank is at 55 °C, so its water cannot leave warmer.
  if (!(pipes.temperatureC <= 55)) throw new Error('The water leaves the tank of the machine at 55 °C at the most (Annexe III Eq. 1948).');
  const network: DhStorageSecondaryDistributionInput = { kind: 'SINGLE_DWELLING_DIRECT_STORAGE_SECONDARY_ECS', groupId, networkId: names.networkId, storageAssemblyId: names.assemblyId, heatedPipeLength: meters(lengthM),
    pipeInternalDiameter: meters(pipes.internalDiameterM), identicalNetworks: 1, distributionTemperature: celsius(pipes.temperatureC), outsidePipe: 'NONE', primaryNetwork: 'NONE', greywaterRecovery: 'NONE', drawSchedule: 'OFFICE_CONVENTIONAL_DEMAND', ...ofUse.network };
  const owner = { generatorId, generationId, groupId }, around = (rooms: RoomSeasons, outdoorC: number) => celsiusToKelvin(celsius(aroundMachineC(declared, rooms, outdoorC)));
  const noRooms = { service: 'HEATING', requestedEnergyIncludingCarry: wattHours(0), operatingWaterC: celsius(35), authorized: false } as const;

  function hourOf(endHour: number, { coldWaterTemperature, temperature: outdoorAirC }: WeatherData, meanAirTemperature: Kelvin, previous: IndirectHpStorageCheckpoint, rooms: RoomSeasons): OfficeHotWaterHour {
    if (coldWaterTemperature === undefined) throw new Error('The hot water of offices needs the temperature of the cold water of every hour.');
    const demand = demandOf.evaluate({ groupId, emitterId: names.emitterId, endHour, coldWaterBasis: 'SITE_CORRECTED', coldWater: { endHour, temperature: coldWaterTemperature } }), drawOccurred = demand.energyDemand > 0;
    const secondary = calculateDhStorageSecondaryDistributionHour(network, { hour: endHour, groupId, meanAirTemperature, drawOccurred, previousDraw: { endHour: endHour - 1, occurred: previous.previousDrawOccurred } });
    const plan = storage.planHour({ assemblyId: names.assemblyId, tankId: names.tankId, ...owner, endHour, previous, ambient: around(rooms, outdoorAirC), enteringWater: celsiusToKelvin(coldWaterTemperature),
      downstreamTarget: celsiusToKelvin(network.distributionTemperature), drawOccurred, freshDrawRequest: wattHours(demand.energyDemand + secondary.pipeLoss) });
    const { availableFullLoadPowerPerMachine, identicalMachines } = sampleSharedEcsFullLoadPoint(machine, outdoorAirC, plan.exchangerViewC), { downstreamWaterC } = storage.chargeTemperature(plan, availableFullLoadPowerPerMachine, identicalMachines);
    const roomsApart = rooms.heating || rooms.cooling;
    const { ecs, ecsRuntimeFraction } = calculateSharedAirWaterHeatPumpHour(machine, { ...owner, endHour, outdoorAirC, ecsOnly: !roomsApart, ...(roomsApart ? { roomsApart: true } : {}),
      ecs: { ...owner, service: 'ECS', storageAssemblyId: names.assemblyId, requestedEnergyIncludingCarry: plan.currentControllerChargeRequest, downstreamWaterC, authorized: true }, heating: { ...owner, ...noRooms } });
    const end = storage.finishHour(plan, ecs.suppliedEnergy, ecs.remainingEnergy), fromTank = end.checkpoint.recoveredForNextHour, fromPipes = secondary.recoveredForNextHour;
    return { atTapsWh: demand.energyDemand, drawnFromTanksWh: plan.deliveredDrawEnergy, notServedWh: plan.unservedDrawEnergy, pipeLossWh: secondary.pipeLoss, tankLossWh: plan.standingLoss,
      electricityWh: ecs.consumedEnergy + (end.integratedBackup?.consumedEnergy ?? 0), hotWaterTime: ecsRuntimeFraction, givenWh: ecs.suppliedEnergy + (end.integratedBackup?.suppliedEnergy ?? 0),
      next: { tank: end.checkpoint, recovered: { convective: watts(fromTank.convective + fromPipes.convective), radiative: watts(fromTank.radiative + fromPipes.radiative) } } };
  }
  return {
    // The heating is in season when the year starts (p. 85).
    start({ temperature }): OfficeHotWaterState {
      const first = storage.initialCheckpoint(around({ heating: true, cooling: false }, temperature));
      return { tank: first, recovered: first.recoveredForNextHour };
    },
    advance: (endHour, climate, meanAirTemperature, previous, rooms) => hourOf(endHour, climate, meanAirTemperature, previous.tank as IndirectHpStorageCheckpoint, rooms)
  };
}
