import { countUndersizedHours, undersizingOf } from '../core/generation/undersized-hours.js';
import { requireHourlyColdWaterTemperature } from '../core/climate/weather-source-boundary.js';
import { captureHeatingOnlyRadiatorBackup, requireHeatingOnlyRadiatorBackup } from './heating-only-radiator-backup.js';
import { captureRadiatorCoolingField, captureRadiatorIndependentMode, requireRadiatorCoolerOwners } from './heating-only-radiator-cooling.js';
import { prepareSharedHpJouleHeatingBackup, type SharedHpJouleHeatingBackupDeclaration } from '../core/generation/shared-hp-joule-heating-backup.js';
import { assessBuildingPhotovoltaicInstallation, type BuildingPhotovoltaicInstallation } from '../core/generation/photovoltaic-field.js';
import { prepareStandaloneGasHotWater, standaloneGasHotWaterHour, standaloneGasGenerationAmbient, requireStandaloneGasHotWaterCheckpoint,
  type StandaloneGasHotWaterInstallation, type StandaloneGasHotWaterCheckpoint } from './standalone-gas-hot-water.js';
import { askAirGenerations, askTogether, type OthersCarry, type PlantBeside, type ZoneOnPlantHour } from '../core/thermal-model/zones-on-one-plant.js';
import type { BesideInYear } from './energy-hour.js';
import { ambientsOf, requireSharedGasHeatingCheckpoint, serviceOfBoiler, zoneOnPlantHour, type PlantMemory, type SharedGasRadiatorHeatingInstallation, type SharedGasHeatingCheckpoint } from './shared-gas-radiator-heating.js';
import { advanceBoilersOfGroup, prepareBoilersOfGroup, withWaterOfOthers } from './unlike-homes.js';
import { captureSolarizedBufferData, SolarizedBufferInputError } from '../core/building/solarized-buffer.js';
import type { SolarizedBufferState } from '../core/building/solarized-buffer.js';
import { preparePelletComplementaryHeating, calculatePelletComplementaryHeatingHour, requirePelletHeatingCheckpoint, type PelletComplementaryHeatingInstallation, type PelletHeatingCheckpoint } from './pellet-complementary-heating.js';
import { prepareManualLogComplementaryHeating, calculateManualLogComplementaryHeatingHour, requireManualLogHeatingCheckpoint, type ManualLogComplementaryHeatingInstallation, type ManualLogHeatingCheckpoint } from './manual-log-complementary-heating.js';
import { captureOwnData, captureOwnedField } from '../core/own-data.js';
import { prepareGasRadiatorHeating, gasHeatingAmbient, advanceGasRadiatorGeneration, captureHouseCeilingFans, requireGasHeatingCheckpoint, type GasRadiatorHeatingInstallation, type GasHeatingCheckpoint } from './gas-radiator-heating.js';
import { emittersOfInstallation, resolveHeatingOnlyAirWaterInstallation, prepareHeatingOnlyAirWaterInstallation, type HeatingOnlyAirWaterInstallationDeclaration, type HeatingOnlyAirWaterInstallation, type HeatingOnlyAirWaterRadiatorInstallation, type HeatingOnlyAirWaterRadiatorInstallationDeclaration, type HeatingOnlyAirWaterHydronicInstallation, type HeatingOnlyAirWaterHydronicInstallationDeclaration } from './heating-only-air-water-thd-floor-demand-hour.js';
import { advanceElectricGeneration, electricGenerationStart, type ElectricEmitterPredecessor } from './electric-emitter-hour.js';
import { calculateResidentialUnderfloorHeatingDemandHour, type ResidentialUnderfloorHeatingDemandInput } from './residential-underfloor-heating-hour.js';
import { heatingPumpOfHomesHour } from './homes-on-heating-pump.js';
import { energies } from './homes-on-heat-pump.js';
import { coldAskedOfPlant, coldLeftOver, NO_COLD_YET, type ColdOfPlantState } from './common-pump-that-cools.js';
import { coldOfHomes, coolingAskedOfPlant, coolingLeftOver, coolingOfHome, coolingWaterAtStart, type CoolingWaterState } from './cooling-with-water.js';
import { prepareReversibleWaterMachine } from '../core/generation/reversible-water-machine.js';
import { calculatePairedJouleTowelGenerationHour, requirePairedJouleHeatingInstallation, type PairedJouleGenerationPredecessor } from './paired-joule-towel-generation-hour.js';
import { type PairedJouleTowelEmitterInput } from '../core/thermal-model/dh-heating-emission.js';
/** REQ-060: one complete sequential MI Th-C hour, conditional on an explicit checkpoint. */
import { type Building } from '../core/building/types.js';
import type { AnnualWeatherData } from '../core/climate/types.js';
import { CalculationMode } from '../utils/constants.js';
import { isSupportedShutter, isSupportedVenetian, isSecondProtectionKnown } from '../core/solar/shutter-support.js';
import { CVENT_LOCAL_WIND_CORRECTION } from '../core/solar/gpm-constants.js';
import { saisonGpmFromSeasonType, type AutoGpmThermalState } from '../core/solar/gpm-control.js';
import { calculateDhSingleFlowExtractionHour, type DhSingleFlowExtractionSystem } from '../core/ventilation/dh-single-flow.js';
import { hasNoAirInlets, heatOfCoils } from '../core/ventilation/dh-double-flow.js';
import { blowsAirIn, calculateBlowingHour, isInstalledVentilation, requirePreviousSupply, type DhInstalledVentilation, type PreviousSupply } from '../core/ventilation/dh-supply-flow.js';
import { createBbioInternalAirState, createWeatherExternalAirState, densityWithVapour } from '../core/ventilation/air-state.js';
import { prepareInfiltrationGeometry, type InfiltrationScreeningDeclaration } from '../core/ventilation/infiltration-calculator.js';
import type { ZoneAirflowInput } from '../core/ventilation/zone-airflow.js';
import { airOfHour, exchangeWithGroups, groupsAroundSpaces } from './shared-zone-dh.js';
import { prepareThCCeilingFans, type ThCCeilingFanState } from './thc-ceiling-fans.js';
import { validateExteriorAirInlets, type ExteriorAirInletsDeclaration } from '../core/ventilation/exterior-inlet.js';
import { openingHypotheses, windowHypotheses } from '../core/ventilation/opening-hypotheses.js';
import { prepareThCBayOpenings, type DhBayOpeningsDeclaration } from '../core/ventilation/dh-bay-opening.js';
import type { DhBayOpeningState } from '../core/ventilation/dh-bay-opening-control.js';
import { VENTILATION_CONSTANTS } from '../core/ventilation/types.js';
import { bbioCalculatedWater, type BbioCalculatedWater, calculateDhMoistureHour, type DhMoistureHourInput } from '../core/thermal-model/dh-moisture.js';
import { calculateDryingOfRooms } from '../core/thermal-model/air-drying.js';
import { coilsOfHour, dryingOfGenerations, indoorFanElectricity } from './thc-indoor-fans.js';
import { askedOfAirGenerations, calculateAirGenerationsHour, prepareAirGenerations, startOfAirGenerations, type AirGenerationCarry } from '../core/generation/air-to-air-generations.js';
import { calculateAirToAirGroupHour, prepareAirToAirGroup } from '../core/generation/air-to-air-group.js';
import { loopLossOf, prepareInstantaneousPipes } from '../core/thermal-model/hot-water-loop.js';
import { resolveEcsHeatedPipeLength, type DhDomesticHotWaterDeclaration, type DhRecoveredWaterHeat } from '../core/thermal-model/dh-domestic-hot-water.js';
import { prepareDhMiEcsDemand, type DhMiEcsDemandEmitter } from '../core/thermal-model/dh-ecs-demand.js';
import { nonDuctedAirServedAreaSumIssue, type DhSingleJouleEmitterInput } from '../core/thermal-model/dh-heating-emission.js';
import { areaThatHeatersHaveAlone, isAirUnitWithHeaters, requireAirEmission, type DhAirGroupEmitterInput } from '../core/thermal-model/air-unit-with-heaters.js';
import { prepareAirUnitHeaters, type AirUnitHeatersState } from './air-unit-heaters-hour.js';
import type { DhDailyThermalState } from '../core/thermal-model/dh-group-thermal-step.js';
import { calculateThCHeatingStep, resolveThCDailyInertia, type ThCCoolingStepInput, type ThCHeatingStepInput } from '../core/thermal-model/thc-heating-step.js';
import { requireDhTemperature } from '../core/thermal-model/dh-inertia.js';
import { buildGroupEnvelopeTransmission } from '../core/thermal-model/envelope-transmission-adapter.js';
import { HeatTransferCalculator } from '../core/thermal-model/heat-transfer.js';
import { deriveInternalGainRoutingGeometry, routeInternalRadiativeGains } from '../core/internal-gains/internal-gain-routing.js';
import { OccupancyCalculator } from '../core/internal-gains/occupancy-calculator.js';
import { ResidentialSchedule } from '../core/internal-gains/schedules.js';
import type { DirectJouleGenerator } from '../core/generation/direct-joule.js';
import { calculateRoomHeatersHour, owedByComputers, type HeatersCarry, type RoomHeaters } from '../core/generation/radiators-with-computers.js';
import { oneMachineForRoomsAndWater } from '../core/generation/one-machine-for-rooms-and-water.js';
import { calculateAirToAirHeatPumpHour, prepareAirToAirHeatPump,
  type AirToAirHeatPumpGenerator } from '../core/generation/air-to-air-heat-pump.js';
import { assessAirToAirCoolingDeclaration, calculateAirToAirCoolingHour,
  prepareAirToAirCooling, type AirToAirCoolingGenerator, type AirToAirReversibleGenerator,
  type AirToAirCoolingHourResult, type AirToAirReversibleHourResult, type ThermodynamicSeasonType } from '../core/generation/air-to-air-cooling.js';
import { assessThCCoolingEmitter, type ThCSingleAirCoolingEmitterInput } from '../core/thermal-model/thc-cooling-emission.js';
import { SeasonType, type SeasonalAuthorization } from '../core/seasonal/types.js';
import { prepareDirectJouleTankHour, type DhDirectJouleTankSystem,
  type DhDirectJouleTankCheckpoint } from './dh-direct-joule-tank-hour.js';
import { type ThermodynamicWaterHeaterSystem } from './thermodynamic-water-heater-tank-hour.js';
import { boilerRulesOf, usesEnergyRule, type EnergyComparisonProfile } from './energy-comparison.js';
import { prepareAirOfTankPump } from './heat-pump-before-substation.js';
import { prepareExtractedAirOf, prepareWaterHeatersHour } from './water-heaters-hour.js';
import type { TankHeater } from '../core/generation/tank-element.js';
import type { IndirectHpStorageCheckpoint } from '../core/thermal-model/dh-indirect-hp-storage.js';
import { RESIDENTIAL_SETPOINTS } from '../utils/residential-setpoints.js';
import { type Length, type Celsius, type Kelvin, type WattHours, type KilogramsPerKilogram,
  celsius, celsiusToKelvin, kelvinToCelsius, metersPerSecond, watts, wattsPerKelvin, wattHours } from '../utils/units.js';
import { ModuleIntegrator } from './module-integrator.js';
import { calculateEq361SurfaceLossFactor } from './annual-simulation.js';
import { ResidentialThCSeason, residentialThCScenario, calculateThCHeatingRelaunch, calculateThCCoolingRelaunch,
  THC_COOLING_RELAUNCH_SENTINEL_C, type ThCCompletedSeasonHour, resolveThCHeatingProgramming, type ThCHeatingProgrammingDeclaration,
  type ThCCoolingProgramming } from './thc-hourly-controls.js';
import { homeUsage, isOneHome } from '../core/building/one-home.js';
import { requireResidentialDuctReferenceSurface } from '../core/ventilation/residential-duct-reference-surface.js';
import { prepareResidentialSharedThCSequence,
  type ResidentialSharedThCConfiguration, type ResidentialSharedThCCheckpoint } from './residential-thc-shared-hour.js';

import { captureThCSeasonalNetworkConnections, type ResidentialThCSeasonalNetworkConnections } from './thc-seasonal-network-scope.js';

export interface ResidentialThCConfiguration {
  readonly configurationId: string;
  readonly seasonalNetworkConnections: ResidentialThCSeasonalNetworkConnections;
  readonly building: Building;
  readonly weather: { readonly scenario: 'Th-BC'; readonly data: AnnualWeatherData;
    readonly coldWaterTemperatureSource: 'EXPLICIT_HOURLY' };
  readonly system: DhInstalledVentilation;
  /** Caller-established installed assessment covering every hour of this Th-C year. */
  readonly assessedVentilationYear?: {
    readonly assessmentId: string;
    readonly applicability: 'FULL_EVALUATED_YEAR';
    readonly applicabilityReference: string;
    readonly fanPowerReference: string;
    readonly inletCharacteristicReference: string;
    readonly inletTopology: 'NONE' | ExteriorAirInletsDeclaration['kind'];
  };
  readonly emitter: DhSingleJouleEmitterInput;
  readonly heatingProgramming: ThCHeatingProgrammingDeclaration;
  /**
   * ✅ §8.8.3.1 id_type = 0 « réseau fictif »: Joule devices and « les petits climatiseurs »,
   * « sans pertes » (Eqs872/873) with a fictitious intergroup network (Eq920). The same
   * network serves the direct-Joule houses and the REQ-084 air/air house.
   */
  readonly heatingDistribution: 'FICTITIOUS_LOSSLESS_ID_TYPE_0';
  readonly domesticHotWater: DhDomesticHotWaterDeclaration | { readonly kind: 'DIRECT_JOULE_STORAGE' };
  readonly directJouleTank?: DhDirectJouleTankSystem;
  /** Present only on the separate CET configuration below. */
  readonly thermodynamicWaterHeater?: undefined;
  readonly ecsEmitter: DhMiEcsDemandEmitter;
  readonly generators: { readonly heating: RoomHeaters; readonly ecs: DirectJouleGenerator };
  readonly siteAltitude: Length;
  readonly floorAboveGround: Length;
  readonly windExposure: InfiltrationScreeningDeclaration;
  /** Our own hypotheses, for a comparison only. Leave it out for the published method. */
  readonly comparisonProfile?: EnergyComparisonProfile;
  readonly airInlets: 'NONE' | ExteriorAirInletsDeclaration;
  readonly bayOpenings: 'NONE' | Omit<Exclude<DhBayOpeningsDeclaration, 'NONE'>, 'initialTemperatureOnlyRatios'>;
}

/** REQ-097: the towel emitter and its own generator share the group's heating controls. */
export interface ResidentialPairedJouleThCConfiguration extends Omit<ResidentialThCConfiguration, 'emitter' | 'system' | 'domesticHotWater'> {
  readonly emitter: PairedJouleTowelEmitterInput;
  readonly towelGenerator: DirectJouleGenerator;
  readonly system: DhSingleFlowExtractionSystem;
  readonly domesticHotWater: DhDomesticHotWaterDeclaration;
}

/**
 * REQ-080–082: the same direct-Joule heating house whose separate ECS generation is one
 * indoor exterior-air thermodynamic water heater (CET) with its own type0 tank.
 */
export interface ResidentialThermodynamicWaterHeaterThCConfiguration extends
  Omit<ResidentialThCConfiguration, 'domesticHotWater' | 'directJouleTank' | 'thermodynamicWaterHeater' | 'generators'> {
  /**
   * Preparation requires THERMODYNAMIC_WATER_HEATER and its explicit
   * thermodynamicWaterHeater declaration.
   */
  readonly domesticHotWater: ResidentialThCConfiguration['domesticHotWater'] | { readonly kind: 'THERMODYNAMIC_WATER_HEATER' };
  readonly directJouleTank?: undefined;
  readonly thermodynamicWaterHeater: ThermodynamicWaterHeaterSystem;
  readonly generators: { readonly heating: RoomHeaters; readonly ecs: TankHeater };
}

/**
 * REQ-083/084: the same direct-family house heated by one heating-only non-ducted air/air
 * heat pump through its indoor units (the sole full-share air emitter), with any admitted
 * separate hot-water system: instantaneous Joule, direct-Joule storage or the CET.
 */
export interface ResidentialAirToAirHeatingThCConfiguration extends
  Omit<ResidentialThCConfiguration, 'emitter' | 'domesticHotWater' | 'thermodynamicWaterHeater' | 'generators'> {
  readonly emitter: DhAirGroupEmitterInput;
  readonly domesticHotWater: ResidentialThermodynamicWaterHeaterThCConfiguration['domesticHotWater'];
  readonly thermodynamicWaterHeater?: ThermodynamicWaterHeaterSystem;
  readonly generators: { readonly heating: AirToAirHeatPumpGenerator;
    readonly ecs: DirectJouleGenerator | TankHeater };
}

/**
 * REQ-089: a cooled Th-C group (i_clim = 1). Th-D disables installed cooling
 * for the discomfort calculation under §13.5.3.1.
 */
export interface ThCCooledGroupDeclaration {
  /** The group's sole full-share equivalent cooling emitter (Eqs796–798). */
  readonly emitter: ThCSingleAirCoolingEmitterInput;
  /** Typepgrm_fr (§8.5.3.1, Tableau 93); no conventional value. */
  readonly programming: ThCCoolingProgramming;
  /**
   * ✅ §8.7.3.3.1 (A 19896–19903): the fictitious id_type 0 network « sans pertes » serves cooling as
   * heating, « pompes à chaleur à détente directe » (A 19759); no distribution loss or auxiliary.
   */
  readonly distribution: 'FICTITIOUS_LOSSLESS_ID_TYPE_0';
}
/** The closed key sets of the cooled-group declaration and of its programming block. */
export const THC_COOLED_GROUP_KEYS: readonly (keyof ThCCooledGroupDeclaration)[] = Object.freeze(['emitter', 'programming', 'distribution']);
const THC_COOLING_PROGRAMMING_KEYS: readonly (keyof ThCCoolingProgramming)[] = Object.freeze(['kind']);
/**
 * REQ-089: the direct-family house cooled by a non-ducted outdoor-air / recycled-air machine
 * (REQ-088): either a mono-service cooler beside the heating generator (Joule or the
 * REQ-083 heating-only air/air pump), or one reversible machine declared identically in both the
 * heating and cooling slots (one generator, one generation).
 */
export interface ResidentialCooledAirToAirThCConfiguration extends
  Omit<ResidentialAirToAirHeatingThCConfiguration, 'emitter' | 'generators'> {
  readonly emitter: DhAirGroupEmitterInput | DhSingleJouleEmitterInput;
  readonly cooling: ThCCooledGroupDeclaration;
  readonly generators: {
    readonly heating: DirectJouleGenerator | AirToAirHeatPumpGenerator | AirToAirReversibleGenerator;
    readonly cooling: AirToAirCoolingGenerator | AirToAirReversibleGenerator;
    readonly ecs: DirectJouleGenerator | TankHeater };
}
/** REQ-098: exclusively-heating air/water floor machine beside a separate CET (Table 291, type 0 or 1). */
export interface ResidentialHeatingOnlyAirWaterThCConfiguration extends Omit<ResidentialThermodynamicWaterHeaterThCConfiguration,
  'emitter' | 'generators' | 'system' | 'heatingDistribution' | 'domesticHotWater'> {
  readonly emitter: Extract<HeatingOnlyAirWaterInstallation['emitter'], { kind: 'SINGLE_HYDRONIC_UNDERFLOOR' }>;
  readonly heatingInstallation: HeatingOnlyAirWaterInstallationDeclaration;
  readonly heatingDistribution: 'REAL_UNDERFLOOR_HYDRAULIC_TYPE_1';
  readonly system: DhInstalledVentilation;
  readonly domesticHotWater: { readonly kind: 'THERMODYNAMIC_WATER_HEATER' };
  readonly generators: { readonly heating: HeatingOnlyAirWaterInstallationDeclaration['generator']; readonly ecs: TankHeater };
}
/** REQ-098/096: matched heating-only radiators beside an independently owned electric tank. */
export interface ResidentialHeatingOnlyAirWaterRadiatorStorageThCConfiguration extends Omit<ResidentialHeatingOnlyAirWaterThCConfiguration,
  'emitter' | 'heatingInstallation' | 'system' | 'heatingDistribution' | 'domesticHotWater' | 'thermodynamicWaterHeater' | 'directJouleTank' | 'generators'> {
  /** REQ-093: separately identified Joule in this heating generation. */
  readonly heatingBackup?: SharedHpJouleHeatingBackupDeclaration;
  readonly emitter: HeatingOnlyAirWaterRadiatorInstallation['emitter'];
  readonly heatingInstallation: HeatingOnlyAirWaterRadiatorInstallationDeclaration;
  readonly system: DhInstalledVentilation;
  readonly heatingDistribution: 'REAL_RADIATOR_HYDRAULIC_TYPE_1';
  readonly domesticHotWater: { readonly kind: 'DIRECT_JOULE_STORAGE' };
  readonly thermodynamicWaterHeater?: undefined;
  readonly directJouleTank: DhDirectJouleTankSystem;
  readonly generators: { readonly heating: HeatingOnlyAirWaterInstallationDeclaration['generator']; readonly ecs: DirectJouleGenerator };
}
/** REQ-080–082/095: actual exterior-air CET type0/type1 remains its own installed assembly. */
export interface ResidentialHeatingOnlyAirWaterRadiatorCetThCConfiguration extends Omit<ResidentialHeatingOnlyAirWaterRadiatorStorageThCConfiguration,
  'domesticHotWater' | 'thermodynamicWaterHeater' | 'directJouleTank' | 'generators'> {
  readonly domesticHotWater: { readonly kind: 'THERMODYNAMIC_WATER_HEATER' };
  readonly directJouleTank?: undefined;
  readonly thermodynamicWaterHeater: ThermodynamicWaterHeaterSystem;
  readonly generators: { readonly heating: HeatingOnlyAirWaterInstallationDeclaration['generator']; readonly ecs: TankHeater };
}
/** REQ-088/089/098: a cooled radiator group requires both its full emitter/control and separate generator. */
export interface ResidentialCooledAirWaterRadiatorStorageThCConfiguration extends ResidentialHeatingOnlyAirWaterRadiatorStorageThCConfiguration {
  readonly cooling: ThCCooledGroupDeclaration;
  readonly generators: ResidentialHeatingOnlyAirWaterRadiatorStorageThCConfiguration['generators'] & { readonly cooling: AirToAirCoolingGenerator };
}
export interface ResidentialCooledAirWaterRadiatorCetThCConfiguration extends ResidentialHeatingOnlyAirWaterRadiatorCetThCConfiguration {
  readonly cooling: ThCCooledGroupDeclaration;
  readonly generators: ResidentialHeatingOnlyAirWaterRadiatorCetThCConfiguration['generators'] & { readonly cooling: AirToAirCoolingGenerator };
}
export type ResidentialHeatingOnlyAirWaterHydronicThCConfiguration = ResidentialHeatingOnlyAirWaterThCConfiguration |
  ResidentialHeatingOnlyAirWaterRadiatorStorageThCConfiguration | ResidentialHeatingOnlyAirWaterRadiatorCetThCConfiguration |
  ResidentialCooledAirWaterRadiatorStorageThCConfiguration | ResidentialCooledAirWaterRadiatorCetThCConfiguration;
/** REQ-086/087. Capture the building field before spreading either hydronic declaration at both Th-C entry points. */
export function captureHydronicPhotovoltaic(input: object, failure: (path: string, message: string) => Error):
  BuildingPhotovoltaicInstallation | undefined {
  const descriptor = Object.getOwnPropertyDescriptor(input, 'photovoltaic');
  if ((descriptor === undefined && 'photovoltaic' in input) || (descriptor !== undefined &&
      (!descriptor.enumerable || !Object.hasOwn(descriptor, 'value')))) throw new Error('photovoltaic requires original enumerable own data.');
  if (descriptor === undefined || descriptor.value === undefined) return undefined;
  const pv = captureOwnedField<BuildingPhotovoltaicInstallation>(input, 'photovoltaic', 'photovoltaic');
  const refused = assessBuildingPhotovoltaicInstallation(pv)[0];
  if (refused !== undefined) throw failure(`photovoltaic${refused.inputPath}`, refused.message);
  return pv;
}
type PlacedEmitterEcsShape = { readonly emitter: { readonly kind: string }; readonly domesticHotWater: { readonly kind: string } };
/** Correlate actual placed emitter/ECS declarations, including declarations awaiting building/weather attachment. */
export function heatingOnlyFloorInstalled<T extends PlacedEmitterEcsShape>(input: T): input is Extract<T, { readonly emitter: ResidentialHeatingOnlyAirWaterThCConfiguration['emitter'] }> {
  return input.emitter.kind === 'SINGLE_HYDRONIC_UNDERFLOOR';
}
export function heatingOnlyRadiatorStorageInstalled<T extends PlacedEmitterEcsShape>(input: T): input is Extract<T, { readonly directJouleTank: DhDirectJouleTankSystem }> {
  return input.emitter.kind === 'SINGLE_HYDRONIC_RADIATOR' && input.domesticHotWater.kind === 'DIRECT_JOULE_STORAGE';
}
export function heatingOnlyRadiatorCetInstalled<T extends PlacedEmitterEcsShape>(input: T): input is Extract<T, { readonly emitter: ResidentialHeatingOnlyAirWaterRadiatorCetThCConfiguration['emitter']; readonly thermodynamicWaterHeater: ThermodynamicWaterHeaterSystem }> {
  return input.emitter.kind === 'SINGLE_HYDRONIC_RADIATOR' && input.domesticHotWater.kind === 'THERMODYNAMIC_WATER_HEATER';
}

export interface ResidentialGasRadiatorInstantaneousThCConfiguration extends Omit<ResidentialThCConfiguration, 'emitter' | 'generators' | 'system' | 'heatingDistribution'> {
  readonly emitter: GasRadiatorHeatingInstallation['emitter'];
  readonly gasHeatingInstallation: GasRadiatorHeatingInstallation;
  readonly heatingDistribution: 'REAL_RADIATOR_HYDRAULIC_TYPE_1';
  readonly system: DhInstalledVentilation;
  readonly domesticHotWater: DhDomesticHotWaterDeclaration;
  readonly generators: { readonly heating: GasRadiatorHeatingInstallation['generator']; readonly ecs: DirectJouleGenerator };
}
/** REQ-073/076/099: the same heating-only boiler beside its actual independent electric tank. */
export interface ResidentialGasRadiatorStorageThCConfiguration extends Omit<ResidentialGasRadiatorInstantaneousThCConfiguration,
  'domesticHotWater' | 'directJouleTank'> {
  readonly domesticHotWater: { readonly kind: 'DIRECT_JOULE_STORAGE' };
  readonly directJouleTank: DhDirectJouleTankSystem;
}
/** REQ-080–082/095/099: the separate exterior-air CET retains its actual type0/type1 assembly. */
export interface ResidentialGasRadiatorCetThCConfiguration extends Omit<ResidentialGasRadiatorInstantaneousThCConfiguration,
  'domesticHotWater' | 'directJouleTank' | 'thermodynamicWaterHeater' | 'generators'> {
  readonly domesticHotWater: { readonly kind: 'THERMODYNAMIC_WATER_HEATER' };
  readonly directJouleTank?: undefined;
  readonly thermodynamicWaterHeater: ThermodynamicWaterHeaterSystem;
  readonly generators: { readonly heating: GasRadiatorHeatingInstallation['generator']; readonly ecs: TankHeater };
}
export interface ResidentialCooledGasRadiatorInstantaneousThCConfiguration extends ResidentialGasRadiatorInstantaneousThCConfiguration {
  readonly cooling: ThCCooledGroupDeclaration;
  readonly generators: ResidentialGasRadiatorInstantaneousThCConfiguration['generators'] & { readonly cooling: AirToAirCoolingGenerator };
}
export interface ResidentialCooledGasRadiatorStorageThCConfiguration extends ResidentialGasRadiatorStorageThCConfiguration {
  readonly cooling: ThCCooledGroupDeclaration;
  readonly generators: ResidentialGasRadiatorStorageThCConfiguration['generators'] & { readonly cooling: AirToAirCoolingGenerator };
}
export interface ResidentialCooledGasRadiatorCetThCConfiguration extends ResidentialGasRadiatorCetThCConfiguration {
  readonly cooling: ThCCooledGroupDeclaration;
  readonly generators: ResidentialGasRadiatorCetThCConfiguration['generators'] & { readonly cooling: AirToAirCoolingGenerator };
}
export type ResidentialGasRadiatorThCConfiguration = ResidentialGasRadiatorInstantaneousThCConfiguration |
  ResidentialGasRadiatorStorageThCConfiguration | ResidentialGasRadiatorCetThCConfiguration | ResidentialCooledGasRadiatorInstantaneousThCConfiguration |
  ResidentialCooledGasRadiatorStorageThCConfiguration | ResidentialCooledGasRadiatorCetThCConfiguration;
/** REQ-102: one common boiler with ECS priority and separately owned service stocks. */
export interface ResidentialSharedGasRadiatorThCConfiguration extends Omit<ResidentialGasRadiatorInstantaneousThCConfiguration,
  'gasHeatingInstallation' | 'generators'> {
  readonly sharedGasHeatingInstallation: SharedGasRadiatorHeatingInstallation;
  readonly generators: { readonly heating: SharedGasRadiatorHeatingInstallation['generator']; readonly ecs: SharedGasRadiatorHeatingInstallation['generator'] };
}
/**
 * REQ-106: a combi boiler serves heating and ECS only (Eq839).
 * The independent REQ-088 mono-service split owns cooling generation.
 */
export interface ResidentialCooledSharedGasRadiatorThCConfiguration extends ResidentialSharedGasRadiatorThCConfiguration {
  readonly cooling: ThCCooledGroupDeclaration;
  readonly generators: ResidentialSharedGasRadiatorThCConfiguration['generators'] & { readonly cooling: AirToAirCoolingGenerator };
}
/** REQ-100: actual finite heating owners, independent selected ECS and real ventilation. */
interface ResidentialPelletComplementaryThCBase extends Omit<ResidentialThCConfiguration,
  'emitter' | 'generators' | 'system' | 'domesticHotWater' | 'directJouleTank' | 'thermodynamicWaterHeater'> {
  readonly emitter: PelletComplementaryHeatingInstallation['emitter'];
  readonly pelletHeatingInstallation: PelletComplementaryHeatingInstallation;
  readonly system: DhInstalledVentilation;
}
export interface ResidentialPelletComplementaryInstantaneousThCConfiguration extends ResidentialPelletComplementaryThCBase {
  readonly domesticHotWater: DhDomesticHotWaterDeclaration;
  readonly directJouleTank?: undefined;
  readonly thermodynamicWaterHeater?: undefined;
  /** heating identifies the actual stove; complete multi-owner group service is separately reported. */
  readonly generators: { readonly heating: PelletComplementaryHeatingInstallation['generators']['stove']; readonly ecs: DirectJouleGenerator };
}
export interface ResidentialPelletComplementaryStorageThCConfiguration extends ResidentialPelletComplementaryThCBase {
  readonly domesticHotWater: { readonly kind: 'DIRECT_JOULE_STORAGE' };
  readonly directJouleTank: DhDirectJouleTankSystem;
  readonly thermodynamicWaterHeater?: undefined;
  readonly generators: { readonly heating: PelletComplementaryHeatingInstallation['generators']['stove']; readonly ecs: DirectJouleGenerator };
}
export interface ResidentialPelletComplementaryCetThCConfiguration extends ResidentialPelletComplementaryThCBase {
  readonly domesticHotWater: { readonly kind: 'THERMODYNAMIC_WATER_HEATER' };
  readonly directJouleTank?: undefined;
  readonly thermodynamicWaterHeater: ThermodynamicWaterHeaterSystem;
  readonly generators: { readonly heating: PelletComplementaryHeatingInstallation['generators']['stove']; readonly ecs: TankHeater };
}
export type ResidentialPelletComplementaryThCConfiguration = ResidentialPelletComplementaryInstantaneousThCConfiguration |
  ResidentialPelletComplementaryStorageThCConfiguration | ResidentialPelletComplementaryCetThCConfiguration;

/** REQ-100: copy declared pellet system inputs while preserving building and weather instances. */
export function captureResidentialPelletThCConfiguration<T extends Pick<ResidentialPelletComplementaryThCConfiguration, 'pelletHeatingInstallation' | 'emitter' | 'generators' | 'ecsEmitter' | 'domesticHotWater' | 'system' | 'airInlets' | 'assessedVentilationYear'>>(input: T): T {
  const installation = captureOwnedField<T['pelletHeatingInstallation']>(input, 'pelletHeatingInstallation', 'pelletHeatingInstallation');
  const domesticHotWater = captureOwnedField<T['domesticHotWater']>(input, 'domesticHotWater', 'domesticHotWater');
  const selected = domesticHotWater.kind === 'DIRECT_JOULE_STORAGE' ? 'directJouleTank'
    : domesticHotWater.kind === 'THERMODYNAMIC_WATER_HEATER' ? 'thermodynamicWaterHeater' : undefined;
  const absentForeignOwners: string[] = [];
  for (const key of ['directJouleTank', 'thermodynamicWaterHeater', 'sharedHp', 'sharedSystem', 'airToAirHeatPump',
    'heatingInstallation', 'manualLogHeatingInstallation', 'gasHeatingInstallation', 'sharedGasHeatingInstallation', 'standaloneGasHotWaterInstallation',
    'cooling', 'installedCooling', 'ceilingFan', 'ceilingFanEnsemble', 'towelGenerator']) {
    if (key === selected) continue;
    const descriptor = Object.getOwnPropertyDescriptor(input, key);
    if ((descriptor === undefined && key in input) || (descriptor !== undefined &&
      (!descriptor.enumerable || !Object.hasOwn(descriptor, 'value') || descriptor.value !== undefined)))
      throw new Error(`${key} is an unselected pellet-family owner and requires absent or own undefined data.`);
    if (descriptor !== undefined) absentForeignOwners.push(key);
  }
  const emitter = captureOwnedField<T['emitter']>(input, 'emitter', 'emitter');
  const generators = captureOwnedField<T['generators']>(input, 'generators', 'generators');
  const ecsEmitter = captureOwnedField<T['ecsEmitter']>(input, 'ecsEmitter', 'ecsEmitter');
  const system = captureOwnedField<T['system']>(input, 'system', 'system');
  const airInlets = captureOwnedField<T['airInlets']>(input, 'airInlets', 'airInlets');
  const selectedData = selected === undefined ? {} : { [selected]: captureOwnedField(input, selected, selected) };
  const optionalOwnedData: Record<string, unknown> = {};
  for (const key of ['photovoltaic', 'installedUses', 'initialCheckpoint']) {
    const descriptor = Object.getOwnPropertyDescriptor(input, key);
    if ((descriptor === undefined && key in input) || (descriptor !== undefined &&
      (!descriptor.enumerable || !Object.hasOwn(descriptor, 'value')))) throw new Error(`${key} requires enumerable own data before pellet capture.`);
    if (descriptor !== undefined && descriptor.value !== undefined) optionalOwnedData[key] = captureOwnData(descriptor.value, key);
  }

  const yearDescriptor = Object.getOwnPropertyDescriptor(input, 'assessedVentilationYear');
  if ((yearDescriptor === undefined && 'assessedVentilationYear' in input) || (yearDescriptor !== undefined &&
    (!yearDescriptor.enumerable || !Object.hasOwn(yearDescriptor, 'value')))) throw new Error('assessedVentilationYear requires own data.');
  const assessedYear = yearDescriptor === undefined || yearDescriptor.value === undefined ? {}
    : { assessedVentilationYear: captureOwnedField<T['assessedVentilationYear']>(input, 'assessedVentilationYear', 'assessedVentilationYear') };
  const captured = { ...input, ...optionalOwnedData, ...selectedData, ...assessedYear, pelletHeatingInstallation: installation, emitter, generators, ecsEmitter, domesticHotWater, system, airInlets };
  for (const key of absentForeignOwners) Reflect.deleteProperty(captured, key);
  return captured;
}

/** REQ-107: manually regulated supplementary logs and actual principal Joule owners beside an independent electric tank. */
export interface ResidentialManualLogComplementaryThCConfiguration extends Omit<ResidentialThCConfiguration,
  'emitter' | 'generators' | 'system' | 'domesticHotWater' | 'directJouleTank' | 'thermodynamicWaterHeater'> {
  readonly emitter: ManualLogComplementaryHeatingInstallation['emitter'];
  readonly manualLogHeatingInstallation: ManualLogComplementaryHeatingInstallation;
  readonly system: DhInstalledVentilation;
  readonly domesticHotWater: { readonly kind: 'DIRECT_JOULE_STORAGE' };
  readonly directJouleTank: DhDirectJouleTankSystem;
  readonly thermodynamicWaterHeater?: undefined;
  readonly generators: { readonly heating: ManualLogComplementaryHeatingInstallation['generators']['stove']; readonly ecs: DirectJouleGenerator };
}

/** REQ-107: copy declared manual log system inputs while preserving building and weather instances. */
export function captureResidentialManualLogThCConfiguration<T extends Pick<ResidentialManualLogComplementaryThCConfiguration, 'manualLogHeatingInstallation' | 'emitter' | 'generators' | 'ecsEmitter' | 'domesticHotWater' | 'system' | 'airInlets' | 'assessedVentilationYear'>>(input: T): T {
  const installation = captureOwnedField<T['manualLogHeatingInstallation']>(input, 'manualLogHeatingInstallation', 'manualLogHeatingInstallation');
  const domesticHotWater = captureOwnedField<T['domesticHotWater']>(input, 'domesticHotWater', 'domesticHotWater');
  if (domesticHotWater.kind !== 'DIRECT_JOULE_STORAGE') throw new Error('Manual log heating requires its separate electric tank.');
  const selected = 'directJouleTank';
  const absentForeignOwners: string[] = [];
  for (const key of ['directJouleTank', 'thermodynamicWaterHeater', 'sharedHp', 'sharedSystem', 'airToAirHeatPump',
    'heatingInstallation', 'heatingBackup', 'pelletHeatingInstallation', 'gasHeatingInstallation', 'sharedGasHeatingInstallation', 'standaloneGasHotWaterInstallation',
    'cooling', 'installedCooling', 'ceilingFan', 'ceilingFanEnsemble', 'towelGenerator']) {
    if (key === selected) continue;
    const descriptor = Object.getOwnPropertyDescriptor(input, key);
    if ((descriptor === undefined && key in input) || (descriptor !== undefined &&
      (!descriptor.enumerable || !Object.hasOwn(descriptor, 'value') || descriptor.value !== undefined)))
      throw new Error(`${key} is an unselected manual-log-family owner and requires absent or own undefined data.`);
    if (descriptor !== undefined) absentForeignOwners.push(key);
  }
  const emitter = captureOwnedField<T['emitter']>(input, 'emitter', 'emitter');
  const generators = captureOwnedField<T['generators']>(input, 'generators', 'generators');
  if (Object.keys(generators).length !== 2 || !Object.hasOwn(generators, 'heating') || !Object.hasOwn(generators, 'ecs'))
    throw new Error('Manual log Th-C generators must contain exactly the actual heating stove and separate ECS owner.');
  const ecsEmitter = captureOwnedField<T['ecsEmitter']>(input, 'ecsEmitter', 'ecsEmitter');
  const system = captureOwnedField<T['system']>(input, 'system', 'system');
  const airInlets = captureOwnedField<T['airInlets']>(input, 'airInlets', 'airInlets');
  const selectedData = { directJouleTank: captureOwnedField<DhDirectJouleTankSystem>(input, selected, selected) };
  const optionalOwnedData: Record<string, unknown> = {};
  for (const key of ['photovoltaic', 'installedUses', 'initialCheckpoint']) {
    const descriptor = Object.getOwnPropertyDescriptor(input, key);
    if ((descriptor === undefined && key in input) || (descriptor !== undefined &&
      (!descriptor.enumerable || !Object.hasOwn(descriptor, 'value')))) throw new Error(`${key} requires enumerable own data before manual log capture.`);
    if (descriptor !== undefined && descriptor.value !== undefined) optionalOwnedData[key] = captureOwnData(descriptor.value, key);
  }

  const yearDescriptor = Object.getOwnPropertyDescriptor(input, 'assessedVentilationYear');
  if ((yearDescriptor === undefined && 'assessedVentilationYear' in input) || (yearDescriptor !== undefined &&
    (!yearDescriptor.enumerable || !Object.hasOwn(yearDescriptor, 'value')))) throw new Error('assessedVentilationYear requires own data.');
  const assessedYear = yearDescriptor === undefined || yearDescriptor.value === undefined ? {}
    : { assessedVentilationYear: captureOwnedField<T['assessedVentilationYear']>(input, 'assessedVentilationYear', 'assessedVentilationYear') };
  const captured = { ...input, ...optionalOwnedData, ...selectedData, ...assessedYear, manualLogHeatingInstallation: installation, emitter, generators, ecsEmitter, domesticHotWater, system, airInlets };
  for (const key of absentForeignOwners) Reflect.deleteProperty(captured, key);
  return captured;
}

/** REQ-103: real dedicated gas ECS beside separately owned conventional Joule heating. */
export interface ResidentialStandaloneGasHotWaterThCConfiguration extends Omit<ResidentialThCConfiguration, 'generators' | 'system'> {
  readonly standaloneGasHotWaterInstallation: StandaloneGasHotWaterInstallation;
  readonly system: DhInstalledVentilation;
  readonly generators: { readonly heating: RoomHeaters; readonly ecs: StandaloneGasHotWaterInstallation['generator'] };
}
/** REQ-106: a REQ-088 split cools a house with Joule heating and separate gas ECS. */
export interface ResidentialCooledStandaloneGasHotWaterThCConfiguration extends ResidentialStandaloneGasHotWaterThCConfiguration {
  readonly cooling: ThCCooledGroupDeclaration;
  readonly generators: ResidentialStandaloneGasHotWaterThCConfiguration['generators'] & { readonly cooling: AirToAirCoolingGenerator };
}
type DirectFamilyThCConfiguration = ResidentialThCConfiguration | ResidentialThermodynamicWaterHeaterThCConfiguration |
  ResidentialAirToAirHeatingThCConfiguration | ResidentialCooledAirToAirThCConfiguration | ResidentialPairedJouleThCConfiguration | ResidentialHeatingOnlyAirWaterHydronicThCConfiguration | ResidentialGasRadiatorThCConfiguration | ResidentialSharedGasRadiatorThCConfiguration | ResidentialCooledSharedGasRadiatorThCConfiguration | ResidentialPelletComplementaryThCConfiguration | ResidentialManualLogComplementaryThCConfiguration | ResidentialStandaloneGasHotWaterThCConfiguration |
  ResidentialCooledStandaloneGasHotWaterThCConfiguration;

/**
 * What a cooled-group refusal is: an absent operand (MISSING_INPUT), a declaration that does not match the
 * selected equipment or its owner (EQUIPMENT_SCENARIO_MISMATCH), a stray key or wrong value
 * (INVALID_DECLARATION), or a product/emitter outside the admitted scope (UNSUPPORTED_SCOPE).
 */
export type ThCCooledRefusalKind = 'MISSING_INPUT' | 'EQUIPMENT_SCENARIO_MISMATCH' | 'INVALID_DECLARATION' | 'UNSUPPORTED_SCOPE';
/** Typed refusal of a cooled-group declaration, every path of the first failing stage. */
export class ThCCooledGroupDeclarationError extends Error {
  constructor(readonly kind: ThCCooledRefusalKind, readonly inputPaths: readonly string[], message: string) {
    super(message);
    this.name = 'ThCCooledGroupDeclarationError';
  }
}
const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
function cooledRefusal(kind: ThCCooledRefusalKind, paths: readonly string[], messages: readonly string[]): ThCCooledGroupDeclarationError {
  return new ThCCooledGroupDeclarationError(kind, paths, `REQ-089 cooled Th-C group refused: ${messages.join(' ')}`);
}
/** A kernel admission stage refuses with the kind of its first issue (the kernels report strays first). */
function stageRefusal(prefix: string, issues: readonly { readonly inputPath: string; readonly message: string;
  readonly kind: 'MISSING_INPUT' | 'UNSUPPORTED_SCOPE' | 'INVALID_DECLARATION' }[]): ThCCooledGroupDeclarationError {
  return cooledRefusal(issues[0].kind, issues.map(issue => `${prefix}${issue.inputPath}`), issues.map(issue => issue.message));
}

/**
 * REQ-089: the cooled-group block alone (`cooling`), each refusal at its own `cooling…` path: stray keys of `cooling` and
 * `cooling.programming`, the emitter (AMB-064 local fans; Rat_s_fr < 1; its nested temporal status), Typepgrm_fr and the
 * id_type 0 network. The cooling-only component shares these checks, then
 * validates the generator, zone and ownership separately.
 */
export function assessThCCooledGroupBlock(cooling: unknown): ThCCooledGroupDeclarationError | undefined {
  if (!isRecord(cooling)) {
    return cooledRefusal(cooling === undefined ? 'MISSING_INPUT' : 'INVALID_DECLARATION', ['cooling'], ['Declare the cooled group explicitly.']);
  }
  const stray = Object.keys(cooling).filter(key => !(THC_COOLED_GROUP_KEYS as readonly string[]).includes(key)).map(key => `cooling.${key}`);
  const programming = cooling.programming;
  if (isRecord(programming)) {
    stray.push(...Object.keys(programming).filter(key => !(THC_COOLING_PROGRAMMING_KEYS as readonly string[]).includes(key))
      .map(key => `cooling.programming.${key}`));
  }
  if (stray.length > 0) return cooledRefusal('INVALID_DECLARATION', stray, ['Undeclared keys are refused; no operand is ignored.']);
  const emitter = assessThCCoolingEmitter(cooling.emitter);
  if (emitter.length > 0) return stageRefusal('cooling.emitter', emitter);
  if (!isRecord(programming) || !['FIXED_CLOCK', 'CLOCK_WITH_ROOM_CONTROL', 'NO_CLOCK'].includes(programming.kind as string)) {
    const absent = isRecord(programming) ? programming.kind === undefined : programming === undefined;
    return cooledRefusal(absent ? 'MISSING_INPUT' : 'INVALID_DECLARATION',
      [isRecord(programming) ? 'cooling.programming.kind' : 'cooling.programming'],
      ['Declare Typepgrm_fr as FIXED_CLOCK, CLOCK_WITH_ROOM_CONTROL or NO_CLOCK (Tableau 93); it has no conventional value.']);
  }
  if (cooling.distribution !== 'FICTITIOUS_LOSSLESS_ID_TYPE_0') {
    return cooledRefusal(cooling.distribution === undefined ? 'MISSING_INPUT' : 'INVALID_DECLARATION', ['cooling.distribution'],
      ['Only the fictitious lossless id_type 0 cooling network is admitted.']);
  }
  return undefined;
}

/**
 * REQ-089: structural admission of the cooled group, each refusal at its own path: stray keys of
 * `cooling` and `cooling.programming`, the emitter (AMB-064 local fans; Rat_s_fr < 1; its nested
 * temporal status), the generator (REQ-088 admission: ducted or extract-air units, stray keys at
 * every level), then the zone flag and the generator pairing. Nothing is defaulted.
 */
export function assessResidentialCooledThC(input: (Omit<ResidentialCooledAirToAirThCConfiguration, 'weather'> |
  Omit<ResidentialCooledAirWaterRadiatorStorageThCConfiguration, 'weather'> |
  Omit<ResidentialCooledAirWaterRadiatorCetThCConfiguration, 'weather'> |
  Omit<ResidentialCooledGasRadiatorInstantaneousThCConfiguration, 'weather'> | Omit<ResidentialCooledGasRadiatorStorageThCConfiguration, 'weather'> |
  Omit<ResidentialCooledGasRadiatorCetThCConfiguration, 'weather'> | Omit<ResidentialCooledSharedGasRadiatorThCConfiguration, 'weather'> |
  Omit<ResidentialCooledStandaloneGasHotWaterThCConfiguration, 'weather'>) &
  { readonly weather?: ResidentialThCConfiguration['weather'] }): ThCCooledGroupDeclarationError | undefined {
  const cooling: unknown = input.cooling;
  const block = assessThCCooledGroupBlock(cooling);
  if (block !== undefined || !isRecord(cooling)) return block;
  const generators: unknown = input.generators;
  const product = isRecord(generators) ? generators.cooling : undefined;
  const generator = assessAirToAirCoolingDeclaration(product);
  if (generator.length > 0) return stageRefusal('generators.cooling', generator);
  const zone = input.building?.zones?.[0];
  const group = zone?.groups?.[0];
  if (zone?.isCooled !== true) {
    return cooledRefusal('EQUIPMENT_SCENARIO_MISMATCH', ['building.zones[0].isCooled'], ['A declared cooled group requires its zone declared isCooled true (i_clim = 1).']);
  }
  const cooler = product as AirToAirCoolingGenerator | AirToAirReversibleGenerator;
  if (cooler.groupId !== group?.id) return cooledRefusal('EQUIPMENT_SCENARIO_MISMATCH', ['generators.cooling.groupId'], ['The cooling generator must serve the actual group.']);
  // REQ-084: the cooling units cover the group, but for bathrooms with a heater of their own. They still provide all of its
  // cooling: Eq. 797 divides by the sum of the shares, so their effective share is one (AMB-114).
  const bathrooms = cooler.kind === 'AIR_OUTDOOR_RECYCLED_AIR_REVERSIBLE' ? areaThatHeatersHaveAlone(input.emitter, group?.area ?? 0) : 0;
  const coolingAreas = (cooling.emitter as ThCSingleAirCoolingEmitterInput).servedAreasM2;
  const areaSum = group === undefined ? undefined : nonDuctedAirServedAreaSumIssue(coolingAreas, group.area - bathrooms);
  if (areaSum !== undefined) return cooledRefusal(areaSum.kind, ['cooling.emitter.servedAreasM2'], [areaSum.message]);
  const heating = (generators as Record<string, unknown>).heating as typeof input.generators.heating | undefined;
  if (cooler.kind === 'AIR_OUTDOOR_RECYCLED_AIR_REVERSIBLE') {
    // The heating slot carries the same product: its own admission reports strays at `generators.heating…`.
    const heatingIssues = assessAirToAirCoolingDeclaration(heating);
    if (heatingIssues.length > 0) return stageRefusal('generators.heating', heatingIssues);
    if (!sameInstalled(heating, cooler)) {
      return cooledRefusal('EQUIPMENT_SCENARIO_MISMATCH', ['generators.heating'], ['A reversible machine is one generator: declare the identical reversible declaration in the heating and cooling slots.']);
    }
    if (input.emitter?.kind !== 'SINGLE_NON_DUCTED_AIR' && input.emitter?.kind !== 'NON_DUCTED_AIR_UNITS_AND_BATHROOM_HEATERS' && input.emitter?.kind !== 'NON_DUCTED_AIR_UNITS_AND_HEATERS_BY_SHARE') {
      return cooledRefusal('EQUIPMENT_SCENARIO_MISMATCH', ['emitter'], ['A reversible air/air machine heats through indoor units that each serve their rooms alone.']);
    }
    const { ceilingBand } = input.emitter.kind === 'SINGLE_NON_DUCTED_AIR' ? input.emitter : input.emitter.unit;
    // REQ-084/089: Tables82/84 use the same served room's ceiling height in both operating modes.
    if (ceilingBand !== (cooling.emitter as ThCSingleAirCoolingEmitterInput).ceilingBand) {
      return cooledRefusal('EQUIPMENT_SCENARIO_MISMATCH', ['emitter.ceilingBand', 'cooling.emitter.ceilingBand'],
        ['The same reversible indoor units serve the same rooms: heating and cooling must declare the identical ceiling-height band.']);
    }
    // REQ-084: a reversible machine heats and cools through the same indoor units.
    const heatingAreas: unknown = input.emitter.servedAreasM2;
    if (!Array.isArray(heatingAreas) || heatingAreas.length !== coolingAreas.length ||
        heatingAreas.some((area, index) => area !== coolingAreas[index])) {
      return cooledRefusal('EQUIPMENT_SCENARIO_MISMATCH', ['cooling.emitter.servedAreasM2', 'emitter.servedAreasM2'],
        ['A reversible machine cools through the indoor units it heats through: declare the identical per-unit served ' +
          'areas (same units, same order) on the heating and the cooling emitter.']);
    }
  } else {
    const radiator = 'heatingInstallation' in input && input.emitter.kind === 'SINGLE_HYDRONIC_RADIATOR' &&
      heating?.kind === 'AIR_OUTDOOR_WATER_HEATING';
    // REQ-106: the combi boiler (one generator in heating and ECS) on its radiators is admitted beside the split too.
    const gasRadiator = ('gasHeatingInstallation' in input || 'sharedGasHeatingInstallation' in input) &&
      input.emitter.kind === 'SINGLE_HYDRONIC_RADIATOR' && heating?.kind === 'NATURAL_GAS_CONDENSING_BOILER';
    if (heating?.kind !== 'DIRECT_JOULE' && heating?.kind !== 'AIR_OUTDOOR_RECYCLED_AIR_HEATING' && !radiator && !gasRadiator) {
      return cooledRefusal('EQUIPMENT_SCENARIO_MISMATCH', ['generators.heating.kind'], ['A mono-service cooler requires the admitted Joule, heating-only air/air, independent heating-only air/water radiator or gas radiator (heating-only or combi) installation.']);
    }
    if (radiator && 'heatingInstallation' in input) {
      const ecsAssembly = input.directJouleTank === undefined ? input.thermodynamicWaterHeater : input.directJouleTank;
      if (ecsAssembly === undefined) return cooledRefusal('MISSING_INPUT', ['domesticHotWater'], ['Declare the separate stored ECS assembly.']);
      try { requireRadiatorCoolerOwners(cooler, input.generators.heating, input.heatingBackup, ecsAssembly, 'generators.cooling'); }
      catch (error) { return cooledRefusal('EQUIPMENT_SCENARIO_MISMATCH', ['generators.cooling'], [String(error)]); }
    }
    const ecs = (generators as Record<string, unknown>).ecs as { generatorId?: string; generationId?: string } | undefined;
    for (const key of ['generatorId', 'generationId'] as const) {
      if (cooler[key] === heating[key] || cooler[key] === ecs?.[key]) {
        return cooledRefusal('EQUIPMENT_SCENARIO_MISMATCH', [`generators.cooling.${key}`], ['A mono-service cooler is its own generator and generation.']);
      }
    }
  }
  return undefined;
}

/** REQ-089: the closed key sets of the cooled checkpoint state and of its nested records. */
export const THC_COOLING_STATE_KEYS: Readonly<Record<'state' | 'carry' | 'effective', readonly string[]>> = Object.freeze({
  state: Object.freeze(['carry', 'effective', 'restartTarget', 'undersizedHours', 'indoorFanHeat']),
  carry: Object.freeze(['generatorId', 'generationId', 'remainingEnergy']),
  effective: Object.freeze(['utcDay', 'authorized']) });
const COOLED_CHECKPOINT_ROOT = 'initialCheckpoint.state.cooling';
/** Every undeclared key of `state.cooling`, at its own path (`initialCheckpoint.state.cooling…`). */
export function cooledCheckpointStrayPaths(cooling: unknown): string[] {
  if (!isRecord(cooling)) return [];
  const root = COOLED_CHECKPOINT_ROOT;
  const stray = Object.keys(cooling).filter(key => !THC_COOLING_STATE_KEYS.state.includes(key)).map(key => `${root}.${key}`);
  for (const nested of ['carry', 'effective'] as const) {
    const value = cooling[nested];
    if (isRecord(value)) {
      stray.push(...Object.keys(value).filter(key => !THC_COOLING_STATE_KEYS[nested].includes(key)).map(key => `${root}.${nested}.${key}`));
    }
  }
  return stray;
}

/**
 * REQ-089: the cooled checkpoint state, each refusal with its kind at its own `initialCheckpoint.state.cooling…`
 * path. `cooler` is the cooled group's cooling generator, or undefined for an uncooled group, which carries no
 * cooling state. Day-dependent checks run only once the checkpoint's endHour is a whole hour (the shared
 * checkpoint check refuses it otherwise).
 */
export function assessResidentialCooledCheckpoint(state: { readonly endHour?: unknown; readonly cooling?: unknown } | undefined,
  cooler: { readonly generatorId: string; readonly generationId: string } | undefined): ThCCooledGroupDeclarationError | undefined {
  const root = COOLED_CHECKPOINT_ROOT;
  const cooling = state?.cooling;
  if (cooler === undefined) {
    return cooling === undefined ? undefined : new ThCCooledGroupDeclarationError('EQUIPMENT_SCENARIO_MISMATCH', [root],
      'Th-C uncooled checkpoint cannot carry cooling state: only a cooled group (i_clim = 1) owns the Eq1015/Eq841/Eq847/Eq1062 predecessors.');
  }
  if (!isRecord(cooling)) {
    return new ThCCooledGroupDeclarationError(cooling === undefined ? 'MISSING_INPUT' : 'INVALID_DECLARATION', [root],
      'Th-C cooled checkpoint requires its cooling state: the Eq1015 carry (A 23328), Aut_fr,eff (Eq841, A 19387), the ' +
      'Eq845/847 relaunch target (A 19534, 19581) and the Eq1062 count (A 24502); none is defaulted.');
  }
  const stray = cooledCheckpointStrayPaths(cooling);
  if (stray.length > 0) {
    return new ThCCooledGroupDeclarationError('INVALID_DECLARATION', stray,
      `Th-C cooled checkpoint carries undeclared key(s) ${stray.join(', ')}; none is ignored.`);
  }
  const carry = cooling.carry;
  if (!isRecord(carry)) {
    return new ThCCooledGroupDeclarationError(carry === undefined ? 'MISSING_INPUT' : 'INVALID_DECLARATION', [`${root}.carry`],
      'Th-C cooled checkpoint requires the Eq1015 cooling carry Q_req_fr(h−1) (A 23328).');
  }
  if (carry.generatorId !== cooler.generatorId || carry.generationId !== cooler.generationId) {
    return new ThCCooledGroupDeclarationError('EQUIPMENT_SCENARIO_MISMATCH', [`${root}.carry`],
      'The Eq1015 cooling carry (A 23328) is owned by the cooling generator and generation; another owner is not substituted.');
  }
  if (typeof carry.remainingEnergy !== 'number' || !Number.isFinite(carry.remainingEnergy) || carry.remainingEnergy < 0) {
    return new ThCCooledGroupDeclarationError(carry.remainingEnergy === undefined ? 'MISSING_INPUT' : 'INVALID_DECLARATION',
      [`${root}.carry.remainingEnergy`], 'The Eq1015 cooling carry (A 23328) must be a finite nonnegative energy.');
  }
  const endHour = state?.endHour;
  if (typeof endHour !== 'number' || !Number.isSafeInteger(endHour)) return undefined;
  const effective = cooling.effective;
  if (!isRecord(effective) || typeof effective.authorized !== 'boolean' || effective.utcDay !== Math.ceil(endHour / 24)) {
    return new ThCCooledGroupDeclarationError(effective === undefined ? 'MISSING_INPUT' : 'INVALID_DECLARATION', [`${root}.effective`],
      'Aut_fr,eff (Eq841, A 19387) must be a boolean of the checkpoint UTC day.');
  }
  if (cooling.restartTarget !== THC_COOLING_RELAUNCH_SENTINEL_C && cooling.restartTarget !== RESIDENTIAL_SETPOINTS.cooling.comfort) {
    return new ThCCooledGroupDeclarationError(cooling.restartTarget === undefined ? 'MISSING_INPUT' : 'INVALID_DECLARATION',
      [`${root}.restartTarget`], 'θiifr_relance (Eq847, A 19581) is the 100 °C sentinel or the comfort setpoint.');
  }
  const undersized = cooling.undersizedHours;
  if (typeof undersized !== 'number' || !Number.isSafeInteger(undersized) || undersized < 0 || undersized > endHour) {
    return new ThCCooledGroupDeclarationError(undersized === undefined ? 'MISSING_INPUT' : 'INVALID_DECLARATION',
      [`${root}.undersizedHours`], 'Nb_sousdim_fr (Eq1062, A 24502) must be a whole count between 0 and the checkpoint hour.');
  }
  // ✅ Eq87 Aut_fr,pro = 0 in the first week (A 3164) and Eq845 θiifr_relance(h=0) = 100 °C (A 19534).
  if (endHour === 0 && (effective.authorized !== false || cooling.restartTarget !== THC_COOLING_RELAUNCH_SENTINEL_C)) {
    return new ThCCooledGroupDeclarationError('INVALID_DECLARATION', [`${root}.effective.authorized`, `${root}.restartTarget`],
      'Th-C cooled year start requires the Eq87 off cooling season (A 3164) and the Eq845 100 °C relaunch sentinel (A 19534).');
  }
  return undefined;
}

/** REQ-089: (Aut_ch,eff, Aut_fr,eff) mapped through Tableau 11 (A 3242–3246) to the kernel season type. */
export function thcEffectiveSeasonType(heatingAuthorized: boolean, coolingAuthorized: boolean): ThermodynamicSeasonType {
  return heatingAuthorized ? coolingAuthorized ? 'MIXED' : 'HEATING' : coolingAuthorized ? 'COOLING' : 'MID';
}
/**
 * REQ-089. ✅ Tableau 42 and Eqs242/243 (A 8444, 8462, 8473): « En saison de chauffage (Saison =
 * chauffage sans refroidissement) »; the Th-C bay control keys on the own Saison(j) = 3 exactly. By
 * p. 90 an uncooled group has Aut_fr,pro = 0 all year, so for its windows this equals its heating authorisation.
 * Under SUMMER_SEASON_WITHOUT_COOLING too: that season is for its shutters and changes no window (AMB-088).
 * Our hypothesis WINDOWS_WITH_BOTH_SEASONS (AMB-620) has the same for a cooled group.
 */
export function thcBayHeatingSeasonWithoutCooling(ownSeason: SeasonalAuthorization, cooled: boolean, bothSeasons = false): boolean {
  return cooled && !bothSeasons ? ownSeason.seasonType === SeasonType.HEATING : ownSeason.heatingAuthorized;
}
/** AMB-077: the windows of a cooled group stay shut in its cooling season. Under WINDOWS_WITH_BOTH_SEASONS only once its heating season is over. */
export const thcBayInCoolingSeason = (ownSeason: SeasonalAuthorization, cooled: boolean, bothSeasons: boolean): boolean =>
  cooled && ownSeason.coolingAuthorized && !(bothSeasons && ownSeason.heatingAuthorized);

/**
 * REQ-089: both Th-C engines prepare cooling before the group's thermal step.
 * Eq841 determines Aut_fr,eff at the UTC day start. Eq847 supplies θiifr_relance.
 * Eq800 uses the scenario θiifr, the relaunch target and Aut_fr,eff.
 */
export function openCooledGroupHour(input: {
  readonly season: Pick<ResidentialThCSeason, 'effectiveCoolingForNextHour'>;
  readonly cooling: Pick<ThCCooledGroupDeclaration, 'programming'> & Pick<ThCCoolingStepInput, 'emitter'>;
  readonly previous: ResidentialThCCoolingState;
  readonly previousEndHour: number;
  readonly endHour: number;
  /** The residential p_fr(h) is the same Eq30 selector as p_ch(h). */
  readonly scenarioLookahead: readonly (-1 | 0 | 1)[];
  /** θiifr(h), the Eq30 scenario cooling setpoint. */
  readonly coolingSetpointC: Celsius;
}) {
  const effectiveCooling = input.season.effectiveCoolingForNextHour();
  const relaunch = calculateThCCoolingRelaunch({ endHour: input.endHour, programming: input.cooling.programming,
    effectiveCoolingAuthorized: effectiveCooling.authorized,
    previous: { endHour: input.previousEndHour, target: input.previous.restartTarget },
    scenarioLookahead: input.scenarioLookahead });
  // REQ-089 §8.1.3.3.2: the group's cooling emitter beside its heating one, heating priority (A 18259).
  const thermal: ThCCoolingStepInput = { emitter: input.cooling.emitter, coolingSetpoint: celsiusToKelvin(input.coolingSetpointC),
    restartCoolingSetpoint: celsiusToKelvin(relaunch.target), effectiveCoolingAuthorized: effectiveCooling.authorized };
  return { effectiveCooling, relaunch, thermal };
}

/** ✅ Eq. 848 (p. 561): a group has one mark for a restart, of its heating or of its cooling. Its pipes, fans and heaters all get this one (Eqs. 812, 852, 888, 1005 and 1006). */
export const groupRestarts = (heating: { readonly active: boolean }, cooled: { readonly relaunch: { readonly active: boolean } } | undefined): boolean =>
  heating.active || cooled?.relaunch.active === true;

/**
 * REQ-089: compute cooling generation and advance the controls after the thermal step.
 * - The kernel receives the effective pair (Aut_ch,eff, Aut_fr,eff) through Tableau 11.
 * - `generate` runs the cooling generation: Eq1013 θaval,fr is the group's θi,moy after emission (A 23213) and θamont = θext
 *   (Eq1405). It is given the fresh request plus the Eq1015 carry of the Eq1028 reported request, out-of-season requests
 *   included (A 23486). The cooler is its own generation (A 29590–29598); a reversible machine returns its `reversibleHour` too.
 * - The successor carries the remainder and the Eq1062 counter, and the Eqs1063–1064 thresholds are reported.
 * - `qReqGenFrWh` is the season history's MG_bfr operand (§4.6.3.2.4): the fresh effective Q_req_gen_fr(h) on the
 *   lossless fictitious network, = |Q_sys_fr|.
 */
export function closeCooledGroupHour<E extends { readonly emitterEnergyRequest: WattHours }>(input: {
  readonly opened: ReturnType<typeof openCooledGroupHour>;
  readonly effectiveHeatingAuthorized: boolean;
  readonly emission: E;
  /** AMB-351: what a home asks of the plant, with its cold pipes. Without this it is what the emitters ask. */
  readonly freshWithPipes?: WattHours;
  /** AMB-262: the cold that dries the air (Eq. 828), and the heat that the fans leave for the next hour. */
  readonly indoorUnits?: { readonly dryingEnergy: WattHours; readonly fanElectricity: WattHours };
  readonly previous: ResidentialThCCoolingState;
  readonly owner: { readonly generatorId: string; readonly generationId: string };
  readonly generate: (request: { readonly seasonType: ThermodynamicSeasonType; readonly requestedEnergyIncludingCarry: WattHours }) =>
    { readonly cooling: AirToAirCoolingHourResult['cooling'];
      readonly diagnostics: { readonly reversibleHour?: AirToAirReversibleHourResult | undefined } };
}) {
  const { effectiveCooling, relaunch } = input.opened;
  const seasonType = thcEffectiveSeasonType(input.effectiveHeatingAuthorized, effectiveCooling.authorized);
  const { indoorUnits } = input;
  const freshDemand = input.freshWithPipes ?? wattHours(input.emission.emitterEnergyRequest + (indoorUnits?.dryingEnergy ?? 0));
  const generated = input.generate({ seasonType,
    requestedEnergyIncludingCarry: wattHours(freshDemand + input.previous.carry.remainingEnergy) });
  const generation = generated.cooling;
  // ✅ Eq1062: Nb_sousdim_fr(h) = Nb_sousdim_fr(h−1) + 1 while Q_rep_fr(h) > 0, else 0 (no relaunch exemption).
  const undersizedHours = generation.remainingEnergy > 0 ? input.previous.undersizedHours + 1 : 0;
  const state: ResidentialThCCoolingState = { carry: { generatorId: input.owner.generatorId, generationId: input.owner.generationId,
    remainingEnergy: generation.remainingEnergy }, effective: effectiveCooling, restartTarget: relaunch.target, undersizedHours,
    ...(indoorUnits === undefined ? {} : { indoorFanHeat: indoorUnits.fanElectricity }) };
  const cooledGroup = { effectiveCooling, relaunch, seasonType, emission: input.emission, freshDemand, generation, ...(indoorUnits === undefined ? {} : { indoorUnits }),
    // The generation callback's diagnostics carry only the reversible arm's record (absent on the connected engine).
    ...('reversibleHour' in generated.diagnostics ? { reversibleHour: generated.diagnostics.reversibleHour } : {}),
    undersizing: { consecutiveHours: undersizedHours,
      // ✅ Eqs1063–1064: id_sousdim_court_fr beyond 6 consecutive hours; id_sousdim_long_fr beyond 72.
      shortThresholdExceeded: undersizedHours > 6, longThresholdExceeded: undersizedHours > 72 } };
  return { state, cooledGroup, qReqGenFrWh: freshDemand };
}

/** REQ-061: heating-season flags never select ventilation assessment operands. */
export function validThCAssessedVentilationYear(
  input: Pick<ResidentialThCConfiguration, 'system' | 'assessedVentilationYear' | 'airInlets'>,
): boolean {
  if (input.system?.kind !== 'ASSESSED_HYGRO_RESIDENTIAL_SINGLE_FLOW_EXTRACTION') {
    return input.assessedVentilationYear === undefined;
  }
  const year = input.assessedVentilationYear;
  const assessment = input.system.extract?.assessment;
  return typeof assessment?.id === 'string' && assessment.id.trim().length > 0 &&
    year?.assessmentId === assessment.id &&
    year.applicability === 'FULL_EVALUATED_YEAR' &&
    typeof year.applicabilityReference === 'string' && year.applicabilityReference.trim().length > 0 &&
    typeof year.fanPowerReference === 'string' && year.fanPowerReference.trim().length > 0 &&
    typeof assessment.inletCharacteristicReference === 'string' && assessment.inletCharacteristicReference.trim().length > 0 &&
    year.inletCharacteristicReference === assessment.inletCharacteristicReference &&
    (year.inletTopology === 'NONE' || year.inletTopology === 'fixed-exterior' ||
      year.inletTopology === 'pressure-regulating-exterior') &&
    input.airInlets !== undefined &&
    year.inletTopology === (input.airInlets === 'NONE' ? 'NONE' : input.airInlets?.kind);
}

/** `withComputers` belongs to electric heaters of which some have computers (AMB-333). */
interface ThCCarry extends HeatersCarry {
  readonly generatorId: string;
  readonly generationId: string;
}
export interface ResidentialThCState {
  /** REQ-101: every actual buffer predecessor, owned by this mode and hour. */
  readonly solarizedBuffers?: readonly SolarizedBufferState[];
  readonly configurationId: string;
  readonly buildingId: string;
  readonly groupId: string;
  readonly endHour: number;
  readonly thermal: DhDailyThermalState;
  /** Never negative in a caller's own checkpoint. A calculated one can be, slightly (AMB-368). */
  readonly humidity: KilogramsPerKilogram | BbioCalculatedWater;
  /** REQ-077: preceding Eq564 dry20°C supply state, owned only by actual double flow. */
  readonly previousSupply?: PreviousSupply;
  readonly operativeTemperature: Kelvin;
  readonly openingStates: readonly DhBayOpeningState[];
  /** AMB-083: hysteresis branch of each automatic shutter or blind, by bay ID. */
  readonly shutterBranches?: Readonly<Record<string, AutoGpmThermalState>>;
  readonly shutterHistory: { readonly previousMaximumC: Celsius; readonly currentMaximumC: Celsius | 'EMPTY' };
  readonly recoveredWaterHeat: DhRecoveredWaterHeat;
  readonly previousWaterDraw: boolean;
  readonly directJouleTank?: DhDirectJouleTankCheckpoint;
  /** REQ-082: the CET tank/controller predecessor, present only when that tank is selected. */
  readonly thermodynamicWaterHeater?: IndirectHpStorageCheckpoint;
  readonly carry: { readonly heating: ThCCarry; readonly ecs: ThCCarry };
  readonly effectiveHeating: { readonly utcDay: number; readonly authorized: boolean };
  readonly restartHeatingTarget: Celsius;
  /** AMB-164: the count of the generation that gives each service. The two are equal if one generation gives both. */
  readonly undersizedHours: { readonly heating: number; readonly ecs: number };
  /** REQ-089: present exactly for a cooled group. */
  readonly cooling?: ResidentialThCCoolingState;
  /** AMB-351: the water of a machine that cools the floors. */
  readonly coolingWater?: CoolingWaterState;
  /** AMB-683: the same of a heat pump that cools other uses and not these homes. */
  readonly coldOfOthers?: ColdOfPlantState;
  /** REQ-097: separate towel-heater generation with shared group season and restart records. */
  readonly towelHeating?: PairedJouleGenerationPredecessor;
  /** AMB-115: what each electric heater beside the air unit still owes. */
  readonly electricHeaters?: AirUnitHeatersState;
  /** AMB-349: what the electric heaters beside the floor or the radiators of a heat pump still have to give. */
  readonly electricEmitter?: ElectricEmitterPredecessor;
  /** AMB-271: what each generation of the indoor units still has to give. Together it is what `carry.heating` and `cooling.carry` say. */
  readonly airGenerations?: readonly AirGenerationCarry[];
  /** AMB-348: what the other zone on a heat pump for the rooms alone still has to get. */
  readonly othersCarry?: OthersCarry;
  /** REQ-098: own hydraulic predecessor; finite carry remains exclusively carry.heating. */
  readonly gasHeating?: GasHeatingCheckpoint;
  readonly sharedGasHeating?: SharedGasHeatingCheckpoint & PlantMemory;
  readonly standaloneGasHotWater?: StandaloneGasHotWaterCheckpoint;
  /** REQ-100: all three actual stocks; stove must match identified carry.heating exactly. */
  readonly pelletHeating?: PelletHeatingCheckpoint;
  /** REQ-107: mode-owned log/principal/bath stocks; identified heating slot is the actual stove. */
  readonly manualLogHeating?: ManualLogHeatingCheckpoint;
  readonly heatingHydraulic?: Omit<ResidentialUnderfloorHeatingDemandInput['previous'], 'generationCarry'>;
  /** AMB-049: the ceiling fans of an uncooled group after this hour. A start leaves it out. */
  readonly ceilingFans?: ThCCeilingFanState;
}
/** REQ-089: the cooled group's own controller and generation predecessors. */
export interface ResidentialThCCoolingState {
  /** Eq1015: the cooling generation's carried remainder, owned by its generator. */
  readonly carry: ThCCarry;
  /** Aut_fr,eff of the checkpoint's UTC day (Eq841). */
  readonly effective: { readonly utcDay: number; readonly authorized: boolean };
  /** Eq847 θiifr_relance(h): the 100 °C sentinel or the comfort setpoint. */
  readonly restartTarget: Celsius;
  /** Eq1062 Nb_sousdim_fr. */
  readonly undersizedHours: number;
  /** AMB-262: heat of the fans of ducted indoor units in this hour, which warms the air in the next. A start leaves it out. */
  readonly indoorFanHeat?: WattHours;
}
export interface ResidentialThCCheckpoint {
  readonly kind: 'CALLER_AUTHORED_START' | 'CALCULATED_SUCCESSOR';
  /** Retained through every resume: the method has supplied no physical year-start initializer. */
  readonly origin: { readonly id: string; readonly description: string };
  readonly state: ResidentialThCState;
  readonly seasonHistory: readonly ThCCompletedSeasonHour[];
}

function finite(value: number, name: string): void {
  if (!Number.isFinite(value)) throw new Error(`Th-C requires explicit finite ${name}.`);
}
function sameInstalled(left: unknown, right: unknown): boolean {
  if (left === right) return true;
  if (typeof left !== 'object' || left === null || typeof right !== 'object' || right === null) return false;
  if (Array.isArray(left) || Array.isArray(right)) return Array.isArray(left) && Array.isArray(right) &&
    left.length === right.length && left.every((value, index) => sameInstalled(value, right[index]));
  const a = left as Record<string, unknown>; const b = right as Record<string, unknown>;
  const keys = Object.keys(a).sort(); const other = Object.keys(b).sort();
  return keys.length === other.length && keys.every((key, index) => key === other[index] && sameInstalled(a[key], b[key]));
}
function requireCheckpoint(input: DirectFamilyThCConfiguration, checkpoint: ResidentialThCCheckpoint,
  tank: ReturnType<typeof prepareDirectJouleTankHour> | undefined,
  cet: ReturnType<typeof prepareWaterHeatersHour> | undefined): void {
  const groupId = input.building.zones[0].groups[0].id;
  const state = checkpoint?.state;
  if (!checkpoint || !['CALLER_AUTHORED_START', 'CALCULATED_SUCCESSOR'].includes(checkpoint.kind) ||
      !checkpoint.origin?.id?.trim() || !checkpoint.origin.description?.trim() || !state ||
      state.configurationId !== input.configurationId || state.buildingId !== input.building.id || state.groupId !== groupId ||
      !Number.isSafeInteger(state.endHour) || state.endHour < 0 || state.endHour >= 8760 || state.thermal?.endHour !== state.endHour) {
    throw new Error('Th-C requires an owned, timestamped, complete checkpoint with conditional origin.');
  }
  for (const key of ['air', 'resolution', 'mass'] as const) requireDhTemperature(state.thermal[key], `Th-C checkpoint ${key}`);
  requireDhTemperature(state.operativeTemperature, 'Th-C checkpoint operative');
  finite(state.humidity, 'checkpoint humidity');
  requirePreviousSupply(input.system, state.previousSupply, state.endHour, 'Th-C');
  if ((state.humidity < 0 && checkpoint.kind !== 'CALCULATED_SUCCESSOR') || typeof state.previousWaterDraw !== 'boolean' || !Array.isArray(state.openingStates)) {
    throw new Error('Th-C checkpoint requires actual humidity, draw and bay memory.');
  }
  finite(state.recoveredWaterHeat?.convective, 'checkpoint convective recovery');
  finite(state.recoveredWaterHeat?.radiative, 'checkpoint radiative recovery');
  if (tank !== undefined) {
    const expected = tank.initialCheckpoint();
    if (!state.directJouleTank || state.directJouleTank.assemblyId !== expected.assemblyId ||
        state.directJouleTank.groupId !== expected.groupId || state.directJouleTank.generationId !== expected.generationId ||
        state.directJouleTank.tank.tankId !== expected.tank.tankId || state.directJouleTank.endHour !== state.endHour ||
        state.directJouleTank.tank.endHour !== state.endHour ||
        state.carry?.ecs?.remainingEnergy !== state.directJouleTank.unservedDrawCarry ||
        (state.endHour === 0 && !sameInstalled(state.directJouleTank, expected))) {
      throw new Error('Th-C direct-Joule storage requires its owned AMB-062 conventional tank predecessor at hour0.');
    }
    const recovery = state.directJouleTank.tankRecoveredForNextHour;
    if (state.endHour === 0 && (state.recoveredWaterHeat.convective !== recovery.convective ||
        state.recoveredWaterHeat.radiative !== recovery.radiative)) {
      throw new Error('Th-C direct-Joule storage first recovery must equal its conventional tank predecessor.');
    }
  } else if (state.directJouleTank !== undefined) {
    throw new Error('Instantaneous Th-C cannot carry an unselected tank checkpoint.');
  }
  if (cet !== undefined) {
    const actual = state.thermodynamicWaterHeater, former = cet.formerStart !== undefined && sameInstalled(actual, cet.formerStart) ? cet.formerStart : undefined;
    const expected = former ?? cet.initialCheckpoint();
    if (!actual || (['assemblyId', 'tankId', 'groupId', 'generationId', 'generatorId'] as const)
      .some(key => actual[key] !== expected[key]) || actual.endHour !== state.endHour ||
        state.carry?.ecs?.remainingEnergy !== cet.drawCarryOf(actual) ||
        (state.endHour === 0 && !sameInstalled(actual, expected))) {
      throw new Error('Th-C thermodynamic water heater requires its owned AMB-062 conventional tank predecessor at hour0.');
    }
    const recovery = former?.recoveredForNextHour ?? cet.startRecovery();
    if (state.endHour === 0 && (state.recoveredWaterHeat.convective !== recovery.convective ||
        state.recoveredWaterHeat.radiative !== recovery.radiative)) {
      throw new Error('Th-C thermodynamic water heater first recovery must equal its conventional tank predecessor.');
    }
  } else if (state.thermodynamicWaterHeater !== undefined) {
    throw new Error('Th-C cannot carry an unselected thermodynamic water heater checkpoint.');
  }
  finite(state.shutterHistory?.previousMaximumC, 'checkpoint previous-day maximum');
  celsius(state.shutterHistory.previousMaximumC);
  if (state.shutterHistory.currentMaximumC !== 'EMPTY') {
    finite(state.shutterHistory.currentMaximumC, 'checkpoint current-day maximum'); celsius(state.shutterHistory.currentMaximumC);
  }
  if (!state.effectiveHeating || typeof state.effectiveHeating.authorized !== 'boolean' ||
      state.effectiveHeating.utcDay !== Math.ceil(state.endHour / 24)) throw new Error('Th-C effective season must belong to the checkpoint UTC day.');
  if (state.restartHeatingTarget !== 0 && state.restartHeatingTarget !== RESIDENTIAL_SETPOINTS.heating.comfort) {
    throw new Error('Th-C checkpoint requires the actual0/comfort relaunch target.');
  }
  for (const service of ['heating', 'ecs'] as const) {
    const carry = state.carry?.[service]; const generator = input.generators[service];
    if (!carry || carry.generatorId !== generator.generatorId || carry.generationId !== generator.generationId ||
        !Number.isFinite(carry.remainingEnergy) || carry.remainingEnergy < 0 ||
        !Number.isSafeInteger(state.undersizedHours?.[service]) || state.undersizedHours[service] < 0 || state.undersizedHours[service] > state.endHour) {
      throw new Error(`Th-C checkpoint requires actual ${service} carry and undersizing count owned by its separate generator.`);
    }
  }
  if (input.generators.heating.kind === 'DIRECT_JOULE') owedByComputers(input.generators.heating, state.carry.heating);
  const hydraulicInput = 'heatingInstallation' in input ? input : undefined;
  const gasInput = 'gasHeatingInstallation' in input ? input : undefined;
  const sharedGasInput = 'sharedGasHeatingInstallation' in input ? input : undefined;
  const standaloneGasInput = 'standaloneGasHotWaterInstallation' in input ? input : undefined;
  if ((hydraulicInput !== undefined || gasInput !== undefined || sharedGasInput !== undefined) !== (state.heatingHydraulic !== undefined)) {
    throw new Error('Heating-only hydraulic checkpoint must be present exactly for its installed family.');
  }
  if (hydraulicInput !== undefined || gasInput !== undefined || sharedGasInput !== undefined) {
    const previous = state.heatingHydraulic;
    if (!previous || previous.groupId !== groupId || previous.generationId !== input.generators.heating.generationId ||
        previous.endHour !== state.endHour || !Number.isFinite(previous.operatingWaterC) ||
        !Number.isFinite(previous.recoveredHydraulicHeat?.convective) || !Number.isFinite(previous.recoveredHydraulicHeat?.radiative) ||
        previous.recoveredHydraulicHeat.convective < 0 || previous.recoveredHydraulicHeat.radiative < 0 ||
        Object.keys(previous).some(key => !['groupId', 'generationId', 'endHour', 'operatingWaterC', 'recoveredHydraulicHeat'].includes(key)) ||
        Object.keys(previous.recoveredHydraulicHeat).some(key => !['convective', 'radiative'].includes(key))) {
      throw new Error('Heating-only hydraulic checkpoint requires actual owned contiguous water and recovery.');
    }
    celsius(previous.operatingWaterC);
  }
  const pelletInput = 'pelletHeatingInstallation' in input ? input : undefined;
  if ((pelletInput !== undefined) !== (state.pelletHeating !== undefined)) throw new Error('Pellet checkpoint belongs exactly to its three-owner family.');
  if (pelletInput !== undefined) {
    const pellet = requirePelletHeatingCheckpoint(state.pelletHeating!, pelletInput.pelletHeatingInstallation, state.endHour, 'TH_C');
    if (pellet.stove.generatorId !== state.carry.heating.generatorId || pellet.stove.generationId !== state.carry.heating.generationId ||
        pellet.stove.remainingEnergy !== state.carry.heating.remainingEnergy || pellet.stove.undersizedHours !== state.undersizedHours.heating) throw new Error('Identified Th-C stove carry/counter must equal its actual three-owner checkpoint.');
  }
  const manualLogInput = 'manualLogHeatingInstallation' in input ? input : undefined;
  if ((manualLogInput !== undefined) !== (state.manualLogHeating !== undefined)) throw new Error('Manual log checkpoint belongs exactly to its selected actual owner family.');
  if (manualLogInput !== undefined) {
    const log = requireManualLogHeatingCheckpoint(state.manualLogHeating!, manualLogInput.manualLogHeatingInstallation, state.endHour, 'TH_C');
    if (log.stove.generatorId !== state.carry.heating.generatorId || log.stove.generationId !== state.carry.heating.generationId ||
        log.stove.remainingEnergy !== state.carry.heating.remainingEnergy || log.stove.undersizedHours !== state.undersizedHours.heating)
      throw new Error('Th-C log stove slot must retain its actual independent owner carry and counter.');
  }
  if ((gasInput !== undefined) !== (state.gasHeating !== undefined)) throw new Error('Gas checkpoint belongs exactly to its selected family.');
  if (gasInput !== undefined) requireGasHeatingCheckpoint(state.gasHeating!, gasInput.gasHeatingInstallation, state.endHour);
  if ((sharedGasInput !== undefined) !== (state.sharedGasHeating !== undefined)) throw new Error('Shared gas checkpoint belongs exactly to its selected family.');
  if (sharedGasInput !== undefined) requireSharedGasHeatingCheckpoint(state.sharedGasHeating!, sharedGasInput.sharedGasHeatingInstallation, state.endHour);
  if ((standaloneGasInput !== undefined) !== (state.standaloneGasHotWater !== undefined)) throw new Error('Standalone gas ECS checkpoint belongs exactly to its dedicated family.');
  if (standaloneGasInput !== undefined) requireStandaloneGasHotWaterCheckpoint(state.standaloneGasHotWater!, standaloneGasInput.standaloneGasHotWaterInstallation, state.endHour);
  const paired = input.emitter.kind === 'ORDINARY_JOULE_AND_WALL_RADIANT_TOWEL';
  if (paired !== (state.towelHeating !== undefined)) throw new Error('Paired Joule checkpoint requires exactly its owned towel generation predecessor.');
  if (paired) {
    const towel = 'towelGenerator' in input ? input.towelGenerator : undefined, predecessor = state.towelHeating;
    if (!towel || !predecessor || predecessor.generatorId !== towel.generatorId || predecessor.generationId !== towel.generationId ||
        !Number.isFinite(predecessor.remainingEnergy) || predecessor.remainingEnergy < 0 || !Number.isSafeInteger(predecessor.undersizedHours) ||
        predecessor.undersizedHours < 0 || predecessor.undersizedHours > state.endHour ||
        Object.keys(predecessor).some(key => !['generatorId', 'generationId', 'remainingEnergy', 'undersizedHours'].includes(key))) {
      throw new Error('Paired Joule checkpoint requires the actual separate towel carry/counter, with no extra controller history.');
    }
  }
  // REQ-089: the cooled state is refused with its kind at its own path; an uncooled group carries none.
  const coolingRefused = assessResidentialCooledCheckpoint(state,
    'cooling' in input && input.cooling !== undefined ? input.generators.cooling
      : 'heatingInstallation' in input && input.heatingInstallation.cooling !== undefined ? input.generators.heating : undefined);
  if (coolingRefused !== undefined) throw coolingRefused;
  if (state.endHour === 0 && (state.restartHeatingTarget !== 0 || state.effectiveHeating.authorized !== true ||
      state.shutterHistory.previousMaximumC !== 0 || state.shutterHistory.currentMaximumC !== 'EMPTY')) {
    throw new Error('Th-C year-start control resets must be source0 relaunch/previous-day maximum and authorized heating; physical values remain authored.');
  }
  if (state.endHour > 0 && state.shutterHistory.currentMaximumC === 'EMPTY') throw new Error('Resumed Th-C PM history cannot be empty.');
}

type HydraulicDemand = ReturnType<typeof calculateResidentialUnderfloorHeatingDemandHour>;
const coldOnPlant = (cold: ReturnType<typeof coolingOfHome> | undefined, chilled: () => ZoneOnPlantHour['chilled']) => cold === undefined ? {} : { cold: [cold.asks], ...(chilled() && { chilled: chilled()! }) };

function electricStartOf(generator: DirectJouleGenerator, { endHour, electricEmitter }: ResidentialThCState): ElectricEmitterPredecessor {
  if (electricEmitter !== undefined) return electricEmitter;
  if (endHour !== 0) throw new Error('A year with electric heaters beside the water resumes with what they still have to give.');
  return electricGenerationStart(generator);
}

/**
 * @source ✅ Annexe III §§4.6,5.6,5.9–5.13,5.21,6.2,6.5,7.1,8.1,8.3–8.5,8.18,9.6–9.7,11.1.
 * One MI / one group / fixed or assessed-hygro SF / independent direct-electric heating / instantaneous ECS.
 * The owner commits physical/controller/generation state only after a whole hour succeeds.
 */
function prepareDirectResidentialThCSequence(input: DirectFamilyThCConfiguration, checkpoint: ResidentialThCCheckpoint, { sharedSeason, plant, airMachines, adultsOfZonePerM2 }: BesideInYear = {}) {
  captureThCSeasonalNetworkConnections(input, 'seasonalNetworkConnections');
  if ('manualLogHeatingInstallation' in input) {
    checkpoint = captureOwnData(checkpoint, 'initialCheckpoint');
    input = captureResidentialManualLogThCConfiguration(input);
  }
  if ('heatingInstallation' in input) {
    input = captureRadiatorIndependentMode(input, 'cooling');
    if ('cooling' in input && input.cooling !== undefined) {
      const refused = assessResidentialCooledThC(input);
      if (refused !== undefined) throw refused;
    }
  }
  if ('pelletHeatingInstallation' in input) {
    checkpoint = captureOwnData(checkpoint, 'initialCheckpoint');
    input = captureResidentialPelletThCConfiguration(input);
  }

  if ('gasHeatingInstallation' in input || 'sharedGasHeatingInstallation' in input || 'standaloneGasHotWaterInstallation' in input) {
    captureHouseCeilingFans(input, 'ceilingFan');
  }
  // REQ-101: native callers own the selected history prefix before validation or cloning.
  if (input && input.building && 'solarizedBuffers' in input.building) {
    const bufferDescriptor = Object.getOwnPropertyDescriptor(input.building, 'solarizedBuffers');
    if (bufferDescriptor === undefined || !bufferDescriptor.enumerable || !('value' in bufferDescriptor))
      throw new SolarizedBufferInputError('building.solarizedBuffers requires enumerable own data.');
    let owner: unknown = checkpoint;
    let path = 'initialCheckpoint';
    for (const key of ['state', 'solarizedBuffers']) {
      path = `${path}.${key}`;
      if (owner === null || typeof owner !== 'object') break;
      const descriptor = Object.getOwnPropertyDescriptor(owner, key);
      if (descriptor === undefined && !(key in owner)) break;
      if (descriptor === undefined || !descriptor.enumerable || !('value' in descriptor))
        throw new SolarizedBufferInputError(`${path} requires enumerable own data before buffer history cloning.`);
      owner = descriptor.value;
      if (key === 'solarizedBuffers') captureSolarizedBufferData(owner, path);
    }
  }

  if ('heatingInstallation' in input) {
    captureOwnedField<HeatingOnlyAirWaterHydronicInstallationDeclaration>(input, 'heatingInstallation', 'heatingInstallation');
    captureOwnedField<HeatingOnlyAirWaterHydronicInstallation['emitter']>(input, 'emitter', 'emitter');
    captureOwnedField<ResidentialHeatingOnlyAirWaterHydronicThCConfiguration['generators']>(input, 'generators', 'generators');
    const system = captureOwnedField<ResidentialHeatingOnlyAirWaterHydronicThCConfiguration['system']>(input, 'system', 'system');
    const airInlets = captureOwnedField<ResidentialHeatingOnlyAirWaterHydronicThCConfiguration['airInlets']>(input, 'airInlets', 'airInlets');
    const radiator = input.emitter.kind !== 'SINGLE_HYDRONIC_UNDERFLOOR';
    const companionData: Record<string, unknown> = {};
    const cooling = captureRadiatorCoolingField<ThCCooledGroupDeclaration>(input, 'cooling', radiator, 'cooling');
    if (cooling !== undefined) companionData.cooling = cooling;
    const heatingBackup = captureHeatingOnlyRadiatorBackup(input, radiator, 'heatingBackup');
    if (heatingBackup !== undefined) companionData.heatingBackup = heatingBackup;
    if (radiator) {
      const ceilingFan = captureHouseCeilingFans(input, 'ceilingFan');
      if (ceilingFan !== undefined) companionData.ceilingFan = ceilingFan;
    }
    const pv = captureHydronicPhotovoltaic(input, (path, message) => new Error(`${path}: ${message}`));
    if (pv !== undefined) companionData.photovoltaic = pv;
    const domesticHotWater = captureOwnedField<typeof input.domesticHotWater>(input, 'domesticHotWater', 'domesticHotWater');
    const storageSelected = domesticHotWater.kind === 'DIRECT_JOULE_STORAGE';
    if (storageSelected) captureOwnedField<DhDirectJouleTankSystem>(input, 'directJouleTank', 'directJouleTank');
    else captureOwnedField<ThermodynamicWaterHeaterSystem>(input, 'thermodynamicWaterHeater', 'thermodynamicWaterHeater');
    if (heatingBackup !== undefined) {
      const installation = captureOwnedField<HeatingOnlyAirWaterHydronicInstallationDeclaration>(input, 'heatingInstallation', 'heatingInstallation');
      const ecs = storageSelected ? captureOwnedField<DhDirectJouleTankSystem>(input, 'directJouleTank', 'directJouleTank')
        : captureOwnedField<ThermodynamicWaterHeaterSystem>(input, 'thermodynamicWaterHeater', 'thermodynamicWaterHeater');
      requireHeatingOnlyRadiatorBackup(heatingBackup, installation.generator, ecs, 'heatingBackup');
    }
    const absentForeignOwners: string[] = [];
    for (const key of ['directJouleTank', 'thermodynamicWaterHeater', 'sharedSystem', 'sharedHp', 'airToAirHeatPump', 'gasHeatingInstallation', 'sharedGasHeatingInstallation', 'standaloneGasHotWaterInstallation', 'pelletHeatingInstallation', 'manualLogHeatingInstallation', 'cooling', 'ceilingFan', 'ceilingFanEnsemble', 'towelGenerator']) {
      if (key === (storageSelected ? 'directJouleTank' : 'thermodynamicWaterHeater') || (radiator && (key === 'ceilingFan' || key === 'cooling'))) continue;
      if (key in input) {
        const descriptor = Object.getOwnPropertyDescriptor(input, key);
        if (!descriptor || !descriptor.enumerable || !('value' in descriptor) || descriptor.value !== undefined)
          throw new Error(`Heating-only Th-C foreign physical owner ${key} is not ignored.`);
        absentForeignOwners.push(key);
      }
    }
    checkpoint = captureOwnData(checkpoint, 'initialCheckpoint');
    let assessedVentilationYear: ResidentialThCConfiguration['assessedVentilationYear'];
    if ('assessedVentilationYear' in input) {
      const descriptor = Object.getOwnPropertyDescriptor(input, 'assessedVentilationYear');
      if (!descriptor || !descriptor.enumerable || !('value' in descriptor)) throw new Error('assessedVentilationYear requires enumerable own data.');
      if (descriptor.value !== undefined) assessedVentilationYear = captureOwnedField<NonNullable<ResidentialThCConfiguration['assessedVentilationYear']>>(input, 'assessedVentilationYear', 'assessedVentilationYear');
    }
    // The predicate narrows the original declaration; its detached capture has the same discriminant.
    if (heatingOnlyFloorInstalled(input)) {
      input = { ...input, heatingInstallation: captureOwnedField<HeatingOnlyAirWaterInstallationDeclaration>(input, 'heatingInstallation', 'heatingInstallation'),
        emitter: captureOwnedField<ResidentialHeatingOnlyAirWaterThCConfiguration['emitter']>(input, 'emitter', 'emitter'),
        generators: captureOwnedField<ResidentialHeatingOnlyAirWaterThCConfiguration['generators']>(input, 'generators', 'generators'),
        system: captureOwnedField<ResidentialHeatingOnlyAirWaterThCConfiguration['system']>(input, 'system', 'system'),
        thermodynamicWaterHeater: captureOwnedField<ThermodynamicWaterHeaterSystem>(input, 'thermodynamicWaterHeater', 'thermodynamicWaterHeater'),
        domesticHotWater: domesticHotWater as typeof input.domesticHotWater,
        airInlets, ...(assessedVentilationYear === undefined ? {} : { assessedVentilationYear }) };
    } else if (heatingOnlyRadiatorStorageInstalled(input)) {
      input = { ...input, heatingInstallation: captureOwnedField<HeatingOnlyAirWaterRadiatorInstallationDeclaration>(input, 'heatingInstallation', 'heatingInstallation'),
        emitter: captureOwnedField<ResidentialHeatingOnlyAirWaterRadiatorStorageThCConfiguration['emitter']>(input, 'emitter', 'emitter'),
        generators: captureOwnedField<ResidentialHeatingOnlyAirWaterRadiatorStorageThCConfiguration['generators']>(input, 'generators', 'generators'),
        system, directJouleTank: captureOwnedField<DhDirectJouleTankSystem>(input, 'directJouleTank', 'directJouleTank'),
        domesticHotWater: domesticHotWater as typeof input.domesticHotWater,
        airInlets, ...(assessedVentilationYear === undefined ? {} : { assessedVentilationYear }) };
    } else {
      input = { ...input, heatingInstallation: captureOwnedField<HeatingOnlyAirWaterRadiatorInstallationDeclaration>(input, 'heatingInstallation', 'heatingInstallation'),
        emitter: captureOwnedField<ResidentialHeatingOnlyAirWaterRadiatorCetThCConfiguration['emitter']>(input, 'emitter', 'emitter'),
        generators: captureOwnedField<ResidentialHeatingOnlyAirWaterRadiatorCetThCConfiguration['generators']>(input, 'generators', 'generators'),
        system, thermodynamicWaterHeater: captureOwnedField<ThermodynamicWaterHeaterSystem>(input, 'thermodynamicWaterHeater', 'thermodynamicWaterHeater'),
        domesticHotWater: domesticHotWater as typeof input.domesticHotWater,
        airInlets, ...(assessedVentilationYear === undefined ? {} : { assessedVentilationYear }) };
    }
    input = { ...input, ...companionData };
    for (const key of absentForeignOwners) Reflect.deleteProperty(input, key);
  }
  if ('standaloneGasHotWaterInstallation' in input) {
    input = captureRadiatorIndependentMode(input, 'cooling');
    const installation = captureOwnedField<StandaloneGasHotWaterInstallation>(input, 'standaloneGasHotWaterInstallation', 'standaloneGasHotWaterInstallation');
    checkpoint = captureOwnData(checkpoint, 'initialCheckpoint');
    const generators = captureOwnedField<ResidentialStandaloneGasHotWaterThCConfiguration['generators']>(input, 'generators', 'generators');
    const emitter = captureOwnedField<ResidentialStandaloneGasHotWaterThCConfiguration['emitter']>(input, 'emitter', 'emitter');
    const ecsEmitter = captureOwnedField<ResidentialStandaloneGasHotWaterThCConfiguration['ecsEmitter']>(input, 'ecsEmitter', 'ecsEmitter');
    const domesticHotWater = captureOwnedField<DhDomesticHotWaterDeclaration>(input, 'domesticHotWater', 'domesticHotWater');
    // REQ-106: the independent split beside the Joule heater and the water heater; three distinct owners (REQ-089 admission below).
    const cooling = captureRadiatorCoolingField<ThCCooledGroupDeclaration>(input, 'cooling', true, 'cooling');
    input = { ...input, standaloneGasHotWaterInstallation: installation, generators, emitter, ecsEmitter, domesticHotWater,
      ...(cooling === undefined ? {} : { cooling }) };
  }
  if ('sharedGasHeatingInstallation' in input) {
    input = captureRadiatorIndependentMode(input, 'cooling');
    const installation = captureOwnedField<SharedGasRadiatorHeatingInstallation>(input, 'sharedGasHeatingInstallation', 'sharedGasHeatingInstallation');
    checkpoint = captureOwnData(checkpoint, 'initialCheckpoint');
    const generators = captureOwnedField<ResidentialSharedGasRadiatorThCConfiguration['generators']>(input, 'generators', 'generators');
    const emitter = captureOwnedField<ResidentialSharedGasRadiatorThCConfiguration['emitter']>(input, 'emitter', 'emitter');
    const ecsEmitter = captureOwnedField<ResidentialSharedGasRadiatorThCConfiguration['ecsEmitter']>(input, 'ecsEmitter', 'ecsEmitter');
    const domesticHotWater = captureOwnedField<DhDomesticHotWaterDeclaration>(input, 'domesticHotWater', 'domesticHotWater');
    // REQ-106: the independent split beside the combi boiler, its own generator and generation (REQ-089 admission below).
    const cooling = captureRadiatorCoolingField<ThCCooledGroupDeclaration>(input, 'cooling', true, 'cooling');
    input = { ...input, sharedGasHeatingInstallation: installation, generators, emitter, ecsEmitter, domesticHotWater,
      ...(cooling === undefined ? {} : { cooling }) };
  }
  if ('gasHeatingInstallation' in input) {
    input = captureRadiatorIndependentMode(input, 'cooling');
    const installation = captureOwnedField<GasRadiatorHeatingInstallation>(input, 'gasHeatingInstallation', 'gasHeatingInstallation');
    checkpoint = captureOwnData(checkpoint, 'initialCheckpoint');
    const generators = captureOwnedField<ResidentialGasRadiatorThCConfiguration['generators']>(input, 'generators', 'generators');
    const emitter = captureOwnedField<ResidentialGasRadiatorThCConfiguration['emitter']>(input, 'emitter', 'emitter');
    const ecsEmitter = captureOwnedField<DhMiEcsDemandEmitter>(input, 'ecsEmitter', 'ecsEmitter');
    const domesticHotWater = captureOwnedField<ResidentialGasRadiatorThCConfiguration['domesticHotWater']>(input, 'domesticHotWater', 'domesticHotWater');
    const cooling = captureRadiatorCoolingField<ThCCooledGroupDeclaration>(input, 'cooling', true, 'cooling');
    if (cooling !== undefined) {
      if (!('cooling' in input) || input.cooling === undefined || !('cooling' in generators) || generators.cooling === undefined) throw new Error('generators.cooling requires the actual full independent cooler.');
      const refusal = assessResidentialCooledThC(input);
      if (refusal !== undefined) throw refusal;
      const checkpointRefusal = assessResidentialCooledCheckpoint(checkpoint.state, generators.cooling);
      if (checkpointRefusal !== undefined) throw checkpointRefusal;
      const ecs = input.domesticHotWater.kind === 'DIRECT_JOULE_STORAGE'
        ? captureOwnedField<DhDirectJouleTankSystem>(input, 'directJouleTank', 'directJouleTank')
        : input.domesticHotWater.kind === 'THERMODYNAMIC_WATER_HEATER'
          ? captureOwnedField<ThermodynamicWaterHeaterSystem>(input, 'thermodynamicWaterHeater', 'thermodynamicWaterHeater') : { generator: generators.ecs };
      requireRadiatorCoolerOwners(generators.cooling, installation.generator, undefined, ecs, 'generators.cooling');
    } else if ('cooling' in generators && generators.cooling !== undefined) throw new Error('cooling requires its actual group declaration.');
    const coolerSlot = cooling === undefined || !('cooling' in generators) ? {} : { cooling: generators.cooling };

    // An unselected installed owner must refuse before a spread or normalization can erase it.
    const forbiddenEcs = input.domesticHotWater.kind === 'DIRECT_JOULE_STORAGE' ? ['thermodynamicWaterHeater']
      : input.domesticHotWater.kind === 'THERMODYNAMIC_WATER_HEATER' ? ['directJouleTank']
        : ['directJouleTank', 'thermodynamicWaterHeater'];
    for (const key of forbiddenEcs) {
      const descriptor = Object.getOwnPropertyDescriptor(input, key);
      if ((key in input) && (!descriptor || !descriptor.enumerable || !Object.hasOwn(descriptor, 'value') || descriptor.value !== undefined)) throw new Error(`Gas heating cannot carry an unselected ${key} owner.`);
    }
    // Capture the selected actual ECS owner before transport or preparation can read its operands.
    if (input.domesticHotWater.kind === 'DIRECT_JOULE_STORAGE') {
      const directJouleTank = captureOwnedField<DhDirectJouleTankSystem>(input, 'directJouleTank', 'directJouleTank');
      input = { ...input, gasHeatingInstallation: installation, generators: { heating: installation.generator, ecs: directJouleTank.generator, ...coolerSlot }, emitter, ecsEmitter,
        domesticHotWater: { kind: 'DIRECT_JOULE_STORAGE' }, directJouleTank, thermodynamicWaterHeater: undefined };
      if (!sameInstalled(generators, input.generators) || !sameInstalled(domesticHotWater, input.domesticHotWater)) throw new Error('Gas storage requires its actual selected generators and ECS selector.');
    } else if (input.domesticHotWater.kind === 'THERMODYNAMIC_WATER_HEATER') {
      const thermodynamicWaterHeater = captureOwnedField<ThermodynamicWaterHeaterSystem>(input, 'thermodynamicWaterHeater', 'thermodynamicWaterHeater');
      input = { ...input, gasHeatingInstallation: installation, generators: { heating: installation.generator, ecs: thermodynamicWaterHeater.generator, ...coolerSlot }, emitter, ecsEmitter,
        domesticHotWater: { kind: 'THERMODYNAMIC_WATER_HEATER' }, directJouleTank: undefined, thermodynamicWaterHeater };
      if (!sameInstalled(generators, input.generators) || !sameInstalled(domesticHotWater, input.domesticHotWater)) throw new Error('Gas CET requires its actual selected generators and ECS selector.');
    } else {
      if (input.domesticHotWater.kind !== 'SINGLE_DWELLING_INSTANTANEOUS_JOULE' || domesticHotWater.kind !== 'SINGLE_DWELLING_INSTANTANEOUS_JOULE' || generators.ecs.kind !== 'DIRECT_JOULE') throw new Error('Gas heating requires its actual selected independent ECS topology.');
      input = { ...input, gasHeatingInstallation: installation, generators: { heating: installation.generator, ecs: generators.ecs, ...coolerSlot }, emitter, ecsEmitter,
        domesticHotWater, thermodynamicWaterHeater: undefined };
      if (!sameInstalled(generators.heating, installation.generator)) throw new Error('Gas heating requires its actual owned heating generator.');
    }
  }
  if (!input || !input.configurationId?.trim() || input.building.zones.length !== 1 || input.building.zones[0].groups.length !== 1 ||
      input.weather?.scenario !== 'Th-BC' || input.weather.coldWaterTemperatureSource !== 'EXPLICIT_HOURLY' || input.weather.data.data.length !== 8760) {
    throw new Error('Th-C requires a named one-group house and complete explicit Th-BC weather.');
  }
  const hydraulicInput = 'heatingInstallation' in input ? input : undefined;
  const gasInput = 'gasHeatingInstallation' in input ? input : undefined;
  const sharedGasInput = 'sharedGasHeatingInstallation' in input ? input : undefined;
  const standaloneGasInput = 'standaloneGasHotWaterInstallation' in input ? input : undefined;
  const manualLogInput = 'manualLogHeatingInstallation' in input ? input : undefined;
  const pelletInput = 'pelletHeatingInstallation' in input ? input : undefined;
  const building = input.building; const zone = building.zones[0]; const group = zone.groups[0];
  const programmingResolution = resolveThCHeatingProgramming(input.heatingProgramming, building.location, input.siteAltitude);
  const programming = programmingResolution.programming;
  const installationResolution = hydraulicInput === undefined ? undefined
    : resolveHeatingOnlyAirWaterInstallation(hydraulicInput.heatingInstallation, building.location, input.siteAltitude);
  // REQ-089: a declared cooled group is admitted (with its own path refusals) before the shared checks.
  const cooledInput = 'cooling' in input && input.cooling !== undefined ? input : undefined;
  if (cooledInput !== undefined) {
    const refused = assessResidentialCooledThC(cooledInput);
    if (refused !== undefined) throw refused;
  } else if (isRecord(input.generators) && Object.hasOwn(input.generators, 'cooling')) {
    throw new ThCCooledGroupDeclarationError('EQUIPMENT_SCENARIO_MISMATCH', ['generators.cooling'],
      'REQ-089 cooled Th-C group refused: a cooling generator requires its declared cooled group (`cooling`); it is never ignored.');
  }
  // AMB-351: the heat pump of the floors cools them too. It is one generator for both, and the installation describes it once.
  const coolsWater = installationResolution?.installation.cooling;
  const cooled: { readonly cooling: Parameters<typeof openCooledGroupHour>[0]['cooling']; readonly owner: { readonly generatorId: string; readonly generationId: string } } | undefined =
    cooledInput !== undefined ? { cooling: cooledInput.cooling, owner: cooledInput.generators.cooling } : coolsWater === undefined ? undefined : { cooling: coolsWater, owner: input.generators.heating };
  if (!isOneHome(zone) || !zone.dwellingInfo || zone.isHeated !== true || zone.isCooled !== (cooled !== undefined) ||
      zone.area !== group.area ||
      !isInstalledVentilation(input.system) ||
      input.system.usage !== homeUsage(zone) || input.system.groupId !== group.id ||
      input.heatingDistribution !== (gasInput !== undefined || sharedGasInput !== undefined || installationResolution?.installation.emitter.kind === 'SINGLE_HYDRONIC_RADIATOR' ? 'REAL_RADIATOR_HYDRAULIC_TYPE_1' : hydraulicInput === undefined ? 'FICTITIOUS_LOSSLESS_ID_TYPE_0' : 'REAL_UNDERFLOOR_HYDRAULIC_TYPE_1') ||
      (input.domesticHotWater?.kind !== 'SINGLE_DWELLING_INSTANTANEOUS_STANDALONE_GAS' && input.domesticHotWater?.kind !== 'SINGLE_DWELLING_INSTANTANEOUS_SHARED_GAS' && input.domesticHotWater?.kind !== 'SINGLE_DWELLING_INSTANTANEOUS_JOULE' && input.domesticHotWater?.kind !== 'DIRECT_JOULE_STORAGE' &&
        input.domesticHotWater?.kind !== 'THERMODYNAMIC_WATER_HEATER') ||
      ((input.domesticHotWater.kind === 'SINGLE_DWELLING_INSTANTANEOUS_STANDALONE_GAS' || input.domesticHotWater.kind === 'SINGLE_DWELLING_INSTANTANEOUS_JOULE' || input.domesticHotWater.kind === 'SINGLE_DWELLING_INSTANTANEOUS_SHARED_GAS') && input.domesticHotWater.groupId !== group.id) ||
      input.ecsEmitter?.groupId !== group.id || input.ecsEmitter.groupArea !== group.area) {
    throw new Error('Th-C supports one actual non-cooled group of a house or a flat, fixed double-flow or fixed/assessed-hygro SF, the fictitious lossless id_type 0 distribution and owned ECS.');
  }
  if (hasNoAirInlets(input.system) && input.airInlets !== 'NONE') {
    throw new Error('Residential Th-C fixed double-flow requires explicit airInlets NONE.');
  }
  requireResidentialDuctReferenceSurface(input.system, { partId: building.id, declaration: building.regulatoryReferenceSurface });
  const pairedEmitter = input.emitter.kind === 'ORDINARY_JOULE_AND_WALL_RADIANT_TOWEL' ? input.emitter : undefined;
  const towelGenerator = 'towelGenerator' in input ? input.towelGenerator : undefined;
  if ((pairedEmitter !== undefined) !== (towelGenerator !== undefined)) throw new Error('The actual towel generator requires exactly the named ordinary/towel emitter pair.');
  if (pairedEmitter !== undefined) {
    if (cooledInput !== undefined || input.system.kind !== 'FIXED_RESIDENTIAL_SINGLE_FLOW_EXTRACTION' ||
        input.domesticHotWater.kind !== 'SINGLE_DWELLING_INSTANTANEOUS_JOULE' || !towelGenerator || input.generators.heating.kind !== 'DIRECT_JOULE' ||
        towelGenerator.generatorId === input.generators.ecs.generatorId || towelGenerator.generationId === input.generators.ecs.generationId) {
      throw new Error('Paired Joule admits only uncooled fixed-SF/instantaneous independent ECS with three distinct generator/generation owners.');
    }
    requirePairedJouleHeatingInstallation(pairedEmitter, { ordinary: input.generators.heating, towel: towelGenerator }, group.id, group.area);
  }
  const instantaneousLength = input.domesticHotWater.kind === 'SINGLE_DWELLING_INSTANTANEOUS_STANDALONE_GAS' || input.domesticHotWater.kind === 'SINGLE_DWELLING_INSTANTANEOUS_JOULE' || input.domesticHotWater.kind === 'SINGLE_DWELLING_INSTANTANEOUS_SHARED_GAS'
    ? resolveEcsHeatedPipeLength(input.domesticHotWater, { group, usage: zone.usage }, input.ecsEmitter) : undefined;
  const instantaneousPipes = instantaneousLength === undefined ? undefined : prepareInstantaneousPipes(instantaneousLength.secondary);
  const storageSelected = input.domesticHotWater.kind === 'DIRECT_JOULE_STORAGE';
  if (storageSelected !== (input.directJouleTank !== undefined)) {
    throw new Error('Th-C direct-Joule storage requires exactly its selected installed tank declaration.');
  }
  const tank = input.directJouleTank === undefined ? undefined : prepareDirectJouleTankHour(input.directJouleTank, 'TH_C', { group, usage: zone.usage },
    usesEnergyRule(input.comparisonProfile, 'TANK_ROOM_20C'));
  const cetSelected = input.domesticHotWater.kind === 'THERMODYNAMIC_WATER_HEATER';
  if (cetSelected !== (input.thermodynamicWaterHeater !== undefined)) {
    throw new Error('Th-C thermodynamic water heater requires exactly its selected installed CET declaration.');
  }
  const cet = input.thermodynamicWaterHeater === undefined ? undefined
    : prepareWaterHeatersHour(input.thermodynamicWaterHeater, 'TH_C', { group, usage: zone.usage },
      { room20C: usesEnergyRule(input.comparisonProfile, 'TANK_ROOM_20C'), refilledCold: usesEnergyRule(input.comparisonProfile, 'TANK_REFILLED_COLD') });
  const extractedAirOf = prepareExtractedAirOf(input.thermodynamicWaterHeater, input.system);
  const airOfTankPump = prepareAirOfTankPump(sharedGasInput?.sharedGasHeatingInstallation.tank?.heatPump, input.system);
  if (!validThCAssessedVentilationYear(input)) {
    throw new Error('Th-C assessed hygro requires the identified installed assessment, actual matching inlet characteristic, fan-power basis and documented full-year applicability.');
  }
  const heatedPipeLengthProvenance = instantaneousLength !== undefined ? instantaneousLength.provenance
    : tank !== undefined ? tank.heatedPipeLengthProvenance : cet?.heatedPipeLengthProvenance;
  const generators = input.generators;
  const reversibleHeating = cooledInput !== undefined && generators?.heating?.kind === 'AIR_OUTDOOR_RECYCLED_AIR_REVERSIBLE';
  if (!generators || generators.heating?.service !== (sharedGasInput !== undefined ? 'HEATING_AND_ECS' : gasInput !== undefined || pelletInput !== undefined || manualLogInput !== undefined ? 'HEATING_ONLY' : reversibleHeating ? 'HEATING_AND_COOLING' : 'HEATING') ||
      generators.ecs?.service !== (standaloneGasInput !== undefined ? 'ECS_ONLY' : sharedGasInput === undefined ? 'ECS' : 'HEATING_AND_ECS') ||
      generators.heating.groupId !== group.id || generators.ecs.groupId !== group.id ||
      (sharedGasInput === undefined ? generators.heating.generatorId === generators.ecs.generatorId || generators.heating.generationId === generators.ecs.generationId : !sameInstalled(generators.heating, generators.ecs)) ||
      input.ecsEmitter.generationId !== generators.ecs.generationId ||
      (tank !== undefined && (tank.groupId !== group.id || tank.generationId !== generators.ecs.generationId ||
        !sameInstalled(input.directJouleTank?.generator, generators.ecs) ||
        !sameInstalled(input.directJouleTank?.emitter, input.ecsEmitter))) ||
      (cet !== undefined && (cet.groupId !== group.id || cet.generationId !== generators.ecs.generationId ||
        !sameInstalled(input.thermodynamicWaterHeater?.generator, generators.ecs) ||
        !sameInstalled(input.thermodynamicWaterHeater?.emitter, input.ecsEmitter))) ||
      (cet === undefined && sharedGasInput === undefined && standaloneGasInput === undefined && generators.ecs.kind !== 'DIRECT_JOULE')) {
    throw new Error('Th-C requires separate owned heating and ECS generators/generations and matching ECS emitter.');
  }
  const pelletPrepared = pelletInput === undefined ? undefined : preparePelletComplementaryHeating(pelletInput.pelletHeatingInstallation, group.id, group.area);
  if (pelletInput !== undefined && (cooledInput !== undefined ||
      !((pelletInput.domesticHotWater.kind === 'SINGLE_DWELLING_INSTANTANEOUS_JOULE' && input.domesticHotWater.kind === 'SINGLE_DWELLING_INSTANTANEOUS_JOULE' && tank === undefined && cet === undefined) ||
        (pelletInput.domesticHotWater.kind === 'DIRECT_JOULE_STORAGE' && tank !== undefined && cet === undefined) ||
        (pelletInput.domesticHotWater.kind === 'THERMODYNAMIC_WATER_HEATER' && cet !== undefined && tank === undefined)) ||
      !sameInstalled(pelletPrepared!.installation.generators.stove, generators.heating) || !sameInstalled(pelletPrepared!.installation.emitter, input.emitter) ||
      [pelletPrepared!.installation.generators.stove, pelletPrepared!.installation.generators.electricB, pelletPrepared!.installation.generators.electricBath,
        ...(pelletPrepared!.installation.generators.electricO === undefined ? [] : [pelletPrepared!.installation.generators.electricO])]
        .some(generator => generator.generatorId === generators.ecs.generatorId || generator.generationId === generators.ecs.generationId ||
          (input.thermodynamicWaterHeater !== undefined && input.thermodynamicWaterHeater.backup !== 'NONE' && generator.generatorId === input.thermodynamicWaterHeater.backup.generatorId)))) {
    throw new Error('Pellet family requires its complete actual finite heating owners and independently owned instantaneous, electric-storage or exterior-air CET ECS.');
  }
  const manualLogPrepared = manualLogInput === undefined ? undefined : prepareManualLogComplementaryHeating(manualLogInput.manualLogHeatingInstallation, group.id, group.area);
  if (manualLogPrepared !== undefined && (cooledInput !== undefined || tank === undefined || cet !== undefined ||
      !sameInstalled(manualLogPrepared.installation.generators.stove, generators.heating) || !sameInstalled(manualLogPrepared.installation.emitter, input.emitter) ||
      Object.values(manualLogPrepared.installation.generators).some(generator => generator === undefined || generator.generatorId === generators.ecs.generatorId || generator.generationId === generators.ecs.generationId))) {
    throw new Error('Manual log family requires exact independent finite heating owners and a separate electric tank, without cooling.');
  }
  const oneLine = usesEnergyRule(input.comparisonProfile, 'BOILER_ELECTRICITY_ON_ONE_LINE') ? 'OWN_HYPOTHESIS:BOILER_ELECTRICITY_ON_ONE_LINE' : undefined;
  const gasPrepared = gasInput === undefined ? undefined : prepareGasRadiatorHeating(gasInput.gasHeatingInstallation, group.id, oneLine, boilerRulesOf(input.comparisonProfile));
  if (gasInput !== undefined && (
      !((gasInput.domesticHotWater.kind === 'SINGLE_DWELLING_INSTANTANEOUS_JOULE' && input.domesticHotWater.kind === 'SINGLE_DWELLING_INSTANTANEOUS_JOULE' && tank === undefined && cet === undefined) ||
        (gasInput.domesticHotWater.kind === 'DIRECT_JOULE_STORAGE' && storageSelected && tank !== undefined && cet === undefined) ||
        (gasInput.domesticHotWater.kind === 'THERMODYNAMIC_WATER_HEATER' && cetSelected && cet !== undefined && tank === undefined)) ||
      !sameInstalled(gasPrepared!.installation.generator, generators.heating) || !sameInstalled(gasPrepared!.installation.emitter, input.emitter))) {
    throw new Error('Gas radiator family requires exact owned installation, fixed SF/DF or assessed hygro and independent actual instantaneous, electric-storage or exterior-air CET ECS.');
  }
  if (gasPrepared !== undefined && input.thermodynamicWaterHeater?.tank.productionType === 1 && input.thermodynamicWaterHeater.backup !== 'NONE' &&
      input.thermodynamicWaterHeater.backup.generatorId === gasPrepared.boiler.generatorId) throw new Error('Gas heating and the integrated ECS backup require distinct generator owners.');
  const sharedGasPrepared = sharedGasInput === undefined ? undefined : prepareBoilersOfGroup(sharedGasInput.sharedGasHeatingInstallation, group.id, { taps: input.ecsEmitter, mode: 'TH_C', room20C: usesEnergyRule(input.comparisonProfile, 'TANK_ROOM_20C') },
    usesEnergyRule(input.comparisonProfile, 'TANK_REFILLED_COLD') ? 'OWN_HYPOTHESIS:TANK_REFILLED_COLD' : undefined,
    { tankExchanger: usesEnergyRule(input.comparisonProfile, 'TANK_EXCHANGER_BY_WHAT_IS_OWED') ? 'OWN_HYPOTHESIS:TANK_EXCHANGER_BY_WHAT_IS_OWED' : undefined,
      fullLoad: usesEnergyRule(input.comparisonProfile, 'HOT_WATER_AT_FULL_LOAD') ? 'OWN_HYPOTHESIS:HOT_WATER_AT_FULL_LOAD' : undefined,
      woodInUse: usesEnergyRule(input.comparisonProfile, 'WOOD_BOILER_IN_USE_OF_2012') ? 'OWN_HYPOTHESIS:WOOD_BOILER_IN_USE_OF_2012' : undefined,
      woodLoss: usesEnergyRule(input.comparisonProfile, 'WOOD_BOILER_LOSS_OF_2012') ? 'OWN_HYPOTHESIS:WOOD_BOILER_LOSS_OF_2012' : undefined, oneLine, boiler: boilerRulesOf(input.comparisonProfile) });
  // REQ-106: a cooled group is admitted beside the combi boiler (assessResidentialCooledThC above); the boiler's Eq839 Aut_fr^gen
  // stays 0, so its §8.17.3.5.8 ambient reads its heating season only (`ambientsOf`).
  if (sharedGasInput !== undefined && (input.domesticHotWater.kind !== 'SINGLE_DWELLING_INSTANTANEOUS_SHARED_GAS' ||
      !sameInstalled(sharedGasPrepared!.installation.generator, generators.heating) || !sameInstalled(sharedGasPrepared!.installation.emitter, input.emitter))) {
    throw new Error('Shared gas requires its exact common boiler, radiator circuit, fixed SF/DF or assessed hygro and instantaneous gas ECS.');
  }
  if ((sharedGasPrepared !== undefined) !== (input.domesticHotWater.kind === 'SINGLE_DWELLING_INSTANTANEOUS_SHARED_GAS')) throw new Error('Instantaneous shared-gas distribution requires the actual common boiler.');
  const standaloneGasPrepared = standaloneGasInput === undefined ? undefined : prepareStandaloneGasHotWater(standaloneGasInput.standaloneGasHotWaterInstallation, group.id,
    usesEnergyRule(input.comparisonProfile, 'GAS_HEATER_WITHOUT_DEFAULT_LOSS') ? 'OWN_HYPOTHESIS:GAS_HEATER_WITHOUT_DEFAULT_LOSS' : undefined);
  // REQ-106: a cooled group is admitted beside the Joule heater and the dedicated ECS generation, whose declared
  // Eq839 indicators stay 0/0 (`standaloneGasGenerationAmbient`).
  if (standaloneGasInput !== undefined && (input.domesticHotWater.kind !== 'SINGLE_DWELLING_INSTANTANEOUS_STANDALONE_GAS' ||
      generators.heating.kind !== 'DIRECT_JOULE' || input.emitter.kind !== 'CONVENTIONAL_SINGLE_JOULE' ||
      !sameInstalled(standaloneGasPrepared!.installation.generator, generators.ecs))) {
    throw new Error('Standalone gas ECS requires its actual dedicated104 owner, independent Joule heating and fixed SF/DF or assessed hygro.');
  }
  if ((standaloneGasPrepared !== undefined) !== (input.domesticHotWater.kind === 'SINGLE_DWELLING_INSTANTANEOUS_STANDALONE_GAS')) throw new Error('Standalone gas secondary distribution requires its actual dedicated generator.');
  const radiatorInstallation = sharedGasPrepared !== undefined ? sharedGasPrepared.installation : gasPrepared?.installation;
  const waterHeatPump = hydraulicInput === undefined ? undefined
    : prepareHeatingOnlyAirWaterInstallation(installationResolution!.installation, group.id,
      usesEnergyRule(input.comparisonProfile, 'SMALL_HEAT_PUMP_IN_FROST') ? 'OWN_HYPOTHESIS:SMALL_HEAT_PUMP_IN_FROST' : undefined);
  if (hydraulicInput !== undefined) {
    const floor = hydraulicInput.emitter.kind === 'SINGLE_HYDRONIC_UNDERFLOOR';
    const radiatorStorage = hydraulicInput.domesticHotWater.kind === 'DIRECT_JOULE_STORAGE';
    const radiatorCet = hydraulicInput.domesticHotWater.kind === 'THERMODYNAMIC_WATER_HEATER';
    const ecs = tank === undefined ? input.thermodynamicWaterHeater : input.directJouleTank;
    if ((!floor && !radiatorStorage && !radiatorCet) || (floor && cooledInput !== undefined) ||
        (floor ? input.emitter.kind !== 'SINGLE_HYDRONIC_UNDERFLOOR' || cet === undefined || tank !== undefined
          : input.emitter.kind !== 'SINGLE_HYDRONIC_RADIATOR' || (radiatorStorage ? tank === undefined || cet !== undefined : cet === undefined || tank !== undefined)) ||
        !sameInstalled(hydraulicInput.heatingInstallation.generator, generators.heating) ||
        !sameInstalled(hydraulicInput.heatingInstallation.emitter, input.emitter) || ecs === undefined ||
        generators.heating.generatorId === ecs.generator.generatorId || generators.heating.generationId === ecs.generator.generationId ||
        (cet !== undefined && input.thermodynamicWaterHeater !== undefined && input.thermodynamicWaterHeater.backup !== 'NONE' && input.thermodynamicWaterHeater.backup.generatorId === generators.heating.generatorId) ||
        (installationResolution!.installation.hydraulic.temperatureControl.kind === 'OUTDOOR_MODULATED' &&
          installationResolution!.installation.hydraulic.temperatureControl.baseOutdoorC !== programming.exteriorBaseTemperature)) {
      throw new Error('Heating-only hydronic heating requires its exact emitter/network, same restart site and independently owned electric-storage or CET assembly.');
    }
  }
  const backupDeclaration = hydraulicInput === undefined ? undefined
    : captureHeatingOnlyRadiatorBackup(hydraulicInput, hydraulicInput.emitter.kind !== 'SINGLE_HYDRONIC_UNDERFLOOR', 'heatingBackup');
  if (backupDeclaration !== undefined) {
    const ecs = tank === undefined ? input.thermodynamicWaterHeater : input.directJouleTank;
    if (ecs === undefined) throw new Error('Heating backup requires the independently selected ECS assembly.');
    requireHeatingOnlyRadiatorBackup(backupDeclaration, generators.heating, ecs, 'heatingBackup');
  }
  const heatingBackup = backupDeclaration === undefined ? undefined : prepareSharedHpJouleHeatingBackup(backupDeclaration, generators.heating);
  // REQ-083/084: the heating generator and the emitter are one installed family.
  const airToAir = generators.heating.kind === 'AIR_OUTDOOR_RECYCLED_AIR_HEATING' || reversibleHeating;
  // REQ-100: prepared actual stove/three-owner emission passed exact installation pairing above.
  if (manualLogPrepared !== undefined ? input.emitter?.kind !== 'MANUAL_LOG_STOVE_PRINCIPAL_ELECTRIC_BATH_ELECTRIC' || generators.heating.kind !== 'MANUAL_LOG_STOVE'
    : pelletPrepared !== undefined ? input.emitter?.kind !== 'PELLET_STOVE_B_ELECTRIC_BATH_ELECTRIC' || generators.heating.kind !== 'PELLET_STOVE'
    : radiatorInstallation !== undefined ? input.emitter?.kind !== 'SINGLE_HYDRONIC_RADIATOR' : waterHeatPump !== undefined ? input.emitter?.kind !== 'SINGLE_HYDRONIC_UNDERFLOOR' && input.emitter?.kind !== 'SINGLE_HYDRONIC_RADIATOR' : airToAir ? input.emitter?.kind !== 'SINGLE_NON_DUCTED_AIR' && !isAirUnitWithHeaters(input.emitter)
    : generators.heating.kind !== 'DIRECT_JOULE' || (input.emitter?.kind !== 'CONVENTIONAL_SINGLE_JOULE' && pairedEmitter === undefined)) {
    throw new Error('Th-C heating requires its actual matched generator/emitter family, including the declared hydraulic floor or radiator network.');
  }
  // REQ-084: each indoor unit serves at most 100 m² (A 18754). Together they must cover the group.
  if (airToAir) requireAirEmission(input.emitter as DhAirGroupEmitterInput, generators.heating as AirToAirHeatPumpGenerator, { id: group.id, area: group.area,
    climateZone: building.location.climateZone }, 'Th-C air emitter');
  const unitHeaters = prepareAirUnitHeaters(input.emitter);
  // AMB-349: electric heaters with a generation of their own beside the floor or the radiators of a heat pump.
  const waterEmitters = hydraulicInput === undefined ? undefined : emittersOfInstallation(hydraulicInput.heatingInstallation, group.id);
  const besideWater = hydraulicInput?.heatingInstallation.electricEmitter?.generator;
  if (unitHeaters === undefined && checkpoint?.state?.electricHeaters !== undefined) throw new Error('A Th-C checkpoint cannot carry electric heaters that are not installed.');
  const heatPump = airToAir && !reversibleHeating ? prepareAirToAirHeatPump(generators.heating as AirToAirHeatPumpGenerator) : undefined;
  const bothSeasons = usesEnergyRule(input.comparisonProfile, 'WINDOWS_WITH_BOTH_SEASONS');
  const density = usesEnergyRule(input.comparisonProfile, 'AIR_DENSITY_WITHOUT_HUMIDITY') ? 'OWN_HYPOTHESIS:AIR_DENSITY_WITHOUT_HUMIDITY' : undefined;
  const takesUnitMass = usesEnergyRule(input.comparisonProfile, 'DOUBLE_FLOW_AIR_MASS');
  const runsInFrost = usesEnergyRule(input.comparisonProfile, 'EXCHANGER_RUNS_IN_FROST');
  // REQ-089: the cooled group's machine, prepared once: one reversible generator for both services, or a mono-service cooler.
  const standby = usesEnergyRule(input.comparisonProfile, 'STANDBY_OF_COOLING_MODE') ? 'OWN_HYPOTHESIS:STANDBY_OF_COOLING_MODE' : undefined;
  const reversible = reversibleHeating ? prepareAirToAirGroup(generators.heating as AirToAirReversibleGenerator, standby) : undefined;
  // AMB-300: the power at rest of the machine of the rooms, when it heats the tank too.
  const sharedIdleW = oneMachineForRoomsAndWater(input.thermodynamicWaterHeater, generators.heating) ? (heatPump ?? reversible!.machines[0]!.machine).idlePowerPerMachine : undefined;
  const machineThatCools = coolsWater?.machine ?? (waterHeatPump && plant?.cools?.machine); // AMB-683: also where it cools only others.
  const waterCooler = machineThatCools === undefined ? undefined : prepareReversibleWaterMachine(waterHeatPump!, machineThatCools, standby);
  const airGenerations = reversibleHeating ? prepareAirGenerations(generators.heating as AirToAirReversibleGenerator, standby) : undefined;
  if (airMachines === undefined && airGenerations?.generations.some(({ homes }) => homes !== undefined)) throw new Error('A generation of indoor units that also serves another group is calculated with that group, in simulateGroups.');
  const indoorFans = reversibleHeating ? (generators.heating as AirToAirReversibleGenerator).indoorFans : undefined;
  const cooler = cooledInput !== undefined && !reversibleHeating
    ? prepareAirToAirCooling(cooledInput.generators.cooling as AirToAirCoolingGenerator) : undefined;
  for (const bay of building.envelope.windows) {
    // REQ-024: §5.9.3.4 and §5.10.3.6.2 apply the fixed45° manual law to Th-BC.
    // The actual C products are explicitly declared; B products never supply them.
    const venetian = bay.pmType === 'store_venitien';
    if (!isSecondProtectionKnown(bay) || (bay.pmType !== undefined &&
        (bay.uValueWithPM === undefined ||
          (venetian ? !isSupportedVenetian(bay, building, 'manualVenetianOpticsThC')
            : !isSupportedShutter(bay) || bay.protectedLightTransmission === undefined)))) {
      throw new Error(venetian
        ? `Th-C bay '${bay.id}' requires a Venetian blind with a complete control on a vertical window to the outside air, its factors for Th-C and an explicit PM2 or none.`
        : `Th-C bay '${bay.id}' requires a completely declared volet or roller blind, with its PM1 products and an explicit PM2 or none.`);
    }
  }
  requireCheckpoint(input, checkpoint, tank, cet);
  let state = globalThis.structuredClone(checkpoint.state);
  if (coolsWater !== undefined) state = { ...state, coolingWater: coolingWaterAtStart(state.endHour, state.coolingWater) };
  if (besideWater !== undefined) state = { ...state, electricEmitter: electricStartOf(besideWater, state) };
  if (unitHeaters !== undefined) state = { ...state, electricHeaters: unitHeaters.start(state.electricHeaters, state.endHour) };
  if (airGenerations !== undefined && state.airGenerations === undefined) {
    if (state.endHour !== 0) throw new Error('A year with several generations of indoor units resumes with what each of them still has to give.');
    state = { ...state, airGenerations: startOfAirGenerations(airGenerations, { heating: state.carry.heating.remainingEnergy, cooling: state.cooling!.carry.remainingEnergy }) };
  }
  let checkpointKind = checkpoint.kind;
  const origin = { ...checkpoint.origin };
  const season = new ResidentialThCSeason(group.area, checkpoint.seasonHistory, state.endHour,
    cooled === undefined ? 'UNCOOLED' : 'COOLED', input.weather.data.data.map(row => row.temperature), sharedSeason,
    usesEnergyRule(input.comparisonProfile, 'EQUIPMENT_FOLLOWS_AT_ONCE') ? 'OWN_HYPOTHESIS:EQUIPMENT_FOLLOWS_AT_ONCE' : undefined, undefined,
    usesEnergyRule(input.comparisonProfile, 'SEASON_AT_8_UTC') ? 'OWN_HYPOTHESIS:SEASON_AT_8_UTC' : undefined,
    usesEnergyRule(input.comparisonProfile, 'COOLING_START_THRESHOLD') ? 'OWN_HYPOTHESIS:COOLING_START' : undefined,
    usesEnergyRule(input.comparisonProfile, 'SUMMER_SEASON_WITHOUT_COOLING') ? 'OWN_HYPOTHESIS:SUMMER_SEASON_WITHOUT_COOLING' : undefined,
    usesEnergyRule(input.comparisonProfile, 'HEATING_START_SUM') ? 'OWN_HYPOTHESIS:HEATING_START' : undefined);
  if (state.endHour % 24 !== 0 && season.effectiveForNextHour().authorized !== state.effectiveHeating.authorized) {
    throw new Error('Th-C effective checkpoint contradicts its completed season history.');
  }
  if (cooled !== undefined && state.endHour % 24 !== 0 &&
      season.effectiveCoolingForNextHour().authorized !== state.cooling!.effective.authorized) {
    throw new Error('Th-C effective cooling checkpoint contradicts its completed season history.');
  }
  const inertiaDeclaration = { ...group, area: group.area };
  const inertia = resolveThCDailyInertia(inertiaDeclaration);
  const ceilingFans = prepareThCCeilingFans(input, inertia.capacityPerArea, state);
  if ((state.cooling?.indoorFanHeat !== undefined) !== (indoorFans !== undefined && state.endHour > 0)) {
    throw new Error('A Th-C checkpoint after the start of the year carries the heat of the indoor fans exactly when they are installed.');
  }
  const integrator = new ModuleIntegrator(building, input.weather.data, undefined, CalculationMode.TH_C, undefined, undefined, adultsOfZonePerM2, input.comparisonProfile);
  const automaticShutters = building.envelope.windows.some(bay => bay.gpmControl === 'auto');
  if (state.endHour > 0 && state.shutterBranches !== undefined) integrator.restoreAutomaticShutterBranches(state.endHour, state.shutterBranches);
  const ecsDemand = prepareDhMiEcsDemand(input.ecsEmitter, sharedGasPrepared?.mainOutlets);
  const geometry = prepareInfiltrationGeometry(building, input.windExposure,
    usesEnergyRule(input.comparisonProfile, 'AIR_BETWEEN_STOREYS') ? 'OWN_HYPOTHESIS:AIR_BETWEEN_STOREYS' : undefined,
    usesEnergyRule(input.comparisonProfile, 'ROOF_BY_SLOPE') ? 'OWN_HYPOTHESIS:ROOF_BY_SLOPE' : undefined,
    usesEnergyRule(input.comparisonProfile, 'CROSSING_AS_ENTERED') ? 'OWN_HYPOTHESIS:CROSSING_AS_ENTERED' : undefined).get(group.id);
  if (!geometry) throw new Error('Th-C requires its actual group infiltration geometry.');
  let airInlets: ZoneAirflowInput['airInlets'];
  if (input.airInlets === 'NONE') airInlets = 'none';
  else {
    const height = zone.infiltrationGeometry === undefined ? group.height : zone.infiltrationGeometry.hZone;
    if (height === undefined || input.airInlets.groupId !== group.id || input.airInlets.usage !== homeUsage(zone)) {
      throw new Error('Th-C inlets require their own group and actual height.');
    }
    airInlets = { ...input.airInlets, zoneHeight: height }; validateExteriorAirInlets(airInlets);
  }
  if (integrator.hasSolarizedBuffers()) {
    if (state.endHour > 0 && state.solarizedBuffers === undefined) throw new Error('Th-C solarized resume requires complete owned buffer histories.');
    if (state.solarizedBuffers !== undefined) integrator.restoreSolarizedBufferCheckpoint(state.solarizedBuffers, state.endHour);
  } else if (state.solarizedBuffers !== undefined) throw new Error('Th-C checkpoint cannot carry undeclared buffers.');
  const transmission = HeatTransferCalculator.calculateExternalHeatTransfer(
    integrator.hasSolarizedBuffers() ? integrator.solarizedEnvelopeComponents(group.id) : buildGroupEnvelopeTransmission(building.envelope, group.id, new Set([group.id]), building.id));
  const initialMassSource = HeatTransferCalculator.calculateExteriorMassSource(wattsPerKelvin(transmission.HTH_k + transmission.HTH_pt), inertia.Hgmqs);
  const occupancyDensity = adultsOfZonePerM2 ?? OccupancyCalculator.calculateDensity(zone.usage, zone.area,
    zone.dwellingInfo.averageDwellingArea, zone.dwellingInfo.numberOfDwellings, zone.groups.length);
  const schedule = new ResidentialSchedule();
  // It keeps the opening of every bay from hour to hour, as the state does.
  const openingGroup = prepareThCBayOpenings(building, input.bayOpenings, { endHour: state.endHour, states: state.openingStates },
    { ...openingHypotheses(id => usesEnergyRule(input.comparisonProfile, id)), ...windowHypotheses(false, id => usesEnergyRule(input.comparisonProfile, id)) });
  return {
    ...(tank?.standingLossProvenance === undefined ? {} : { standingLossProvenance: tank.standingLossProvenance }),
    heatedPipeLengthProvenance,
    exteriorBaseTemperatureProvenance: programmingResolution.provenance ?? installationResolution?.provenance,
    outdoorLawConventionalProvenance: installationResolution?.outdoorLawConventionalProvenance,
    ...(installationResolution?.heatingEmitterTypologyProvenance === undefined ? {} : { heatingEmitterTypologyProvenance: installationResolution.heatingEmitterTypologyProvenance }),
    screeningProvenance: geometry.screeningProvenance,
    checkpoint(): ResidentialThCCheckpoint {
      return { kind: checkpointKind, origin: { ...origin }, state: globalThis.structuredClone(state), seasonHistory: season.checkpoint() };
    },
    /** One hour. It stops at the balance of the air of the zone, and goes on with the answer. */
    *advance(request: { readonly endHour: number; readonly heatingScenarioLookahead: readonly (-1 | 0 | 1)[] }) {
      const hour = request.endHour; const iteration = hour - 1;
      if (!Number.isSafeInteger(hour) || hour !== state.endHour + 1 || hour > 8760) throw new Error('Th-C hour must immediately follow its checkpoint.');
      const climate = input.weather.data.getHour(iteration);
      const coldWaterTemperature = requireHourlyColdWaterTemperature(climate, 'Th-C ECS');
      const control = residentialThCScenario(iteration);
      if (sharedSeason !== undefined) yield { season: { airK: state.thermal.air } };
      const ownSeason = season.getAuthorization();
      const effectiveHeating = season.effectiveForNextHour();
      // REQ-089: the cooled group's Eq841 Aut_fr,eff, Eq847 relaunch and Eq800 cooling member (one helper for both engines).
      const cooledOpening = cooled === undefined ? undefined : openCooledGroupHour({ season, cooling: cooled.cooling,
        previous: state.cooling!, previousEndHour: state.endHour, endHour: hour,
        scenarioLookahead: request.heatingScenarioLookahead, coolingSetpointC: control.cooling });
      const relaunch = calculateThCHeatingRelaunch({ endHour: hour, programming,
        effectiveHeatingAuthorized: effectiveHeating.authorized, outdoorTemperature: climate.temperature,
        previous: { endHour: state.endHour, target: state.restartHeatingTarget }, scenarioLookahead: request.heatingScenarioLookahead });
      const restarting = groupRestarts(relaunch, cooledOpening);
      const priorOperativeC = kelvinToCelsius(state.operativeTemperature);
      const folded = state.shutterHistory.currentMaximumC === 'EMPTY' ? priorOperativeC
        : celsius(Math.max(state.shutterHistory.currentMaximumC, priorOperativeC));
      const shutterHistory = hour > 1 && iteration % 24 === 0
        ? { previousMaximumC: folded, currentMaximumC: celsius(0) }
        : { previousMaximumC: state.shutterHistory.previousMaximumC, currentMaximumC: folded };
      integrator.setPrevDayMaxOperative(new Map([[group.id, shutterHistory.previousMaximumC]]));
      integrator.setPrevHourOperative(new Map([[group.id, priorOperativeC]]));
      integrator.prepareSolarizedBufferHour(iteration, climate, yield* groupsAroundSpaces({ groupId: group.id, previousEndHour: state.endHour,
        previousAirTemperatureC: kelvinToCelsius(state.thermal.air), previousOperativeTemperatureC: kelvinToCelsius(state.operativeTemperature),
        occupied: schedule.isZoneOccupied(control.dayOfYear, control.hourOfDay), residentialOrAccommodation: true,
        heatingAuthorized: ownSeason.heatingAuthorized, coolingAuthorized: ownSeason.coolingAuthorized }, integrator.sharesSolarizedBuffers()));
      const currentTransmission = integrator.hasSolarizedBuffers() ? HeatTransferCalculator.calculateExternalHeatTransfer(integrator.solarizedEnvelopeComponents(group.id)) : transmission;
      const massSource = integrator.hasSolarizedBuffers() ? HeatTransferCalculator.calculateExteriorMassSource(wattsPerKelvin(currentTransmission.HTH_k + currentTransmission.HTH_pt), inertia.Hgmqs) : initialMassSource;
      const solar = integrator.calculateSolarGains(iteration, climate,
        new Map([[group.id, saisonGpmFromSeasonType(ownSeason.seasonType)]])).byGroup.get(group.id);
      const internalResult = integrator.calculateInternalGains(iteration);
      const internal = internalResult.byGroup.get(group.id); const lighting = internalResult.lightingByGroup.get(group.id);
      const equipment = internalResult.equipmentByGroup.get(group.id);
      if (!solar || !internal || lighting === undefined || equipment === undefined) throw new Error('Th-C requires same-hour solar/internal/lighting producers.');
      const openings = openingGroup?.advance({ groupId: group.id, endHour: hour,
        previousOperative: { endHour: state.endHour, temperature: state.operativeTemperature },
        previousAir: { endHour: state.endHour, temperature: state.thermal.air },
        outdoorTemperature: celsiusToKelvin(climate.temperature), windSpeed: metersPerSecond(climate.windSpeed),
        legalHour: control.hourOfDay, occupied: control.occupied,
        isHeatingSeasonWithoutCooling: thcBayHeatingSeasonWithoutCooling(ownSeason, cooled !== undefined, bothSeasons),
        // AMB-077: windows follow the own season of the group, Aut_fr,pro; the assessed uncooled arm has no cooling season.
        inCoolingSeason: thcBayInCoolingSeason(ownSeason, cooled !== undefined, bothSeasons),
        occupiedCoolingSetpoint: celsiusToKelvin(RESIDENTIAL_SETPOINTS.cooling.comfort),
        pm1Closures: openingGroup.protectedBays.map(bay => integrator.getThCProtectedRprot(hour, group.id, bay)) });
      const fans = ceilingFans.advance(hour, season.inSeasonAsIfCooled(), state);
      const externalAir = createWeatherExternalAirState(climate, density);
      const previousAir = createBbioInternalAirState(kelvinToCelsius(state.thermal.air), bbioCalculatedWater(state.humidity), density);
      const ventilation = blowsAirIn(input.system)
        ? calculateBlowingHour(input.system, { hour, groupId: group.id, externalAir,
          previousGroup: { endHour: state.endHour, air: previousAir }, previousSupply: state.previousSupply!,
          heatingAuthorized: effectiveHeating.authorized, takesUnitMass, runsInFrost })
        : calculateDhSingleFlowExtractionHour(input.system, { hour, groupId: group.id,
          previousGroup: { endHour: state.endHour, air: previousAir } });
      const balance = yield* airOfHour({ zone: { solvePurpose: 'INSTALLED_C_D', zoneId: zone.id, hour, hall: 'fictitious', airInlets,
        siteAltitude: input.siteAltitude, floorAboveGround: input.floorAboveGround, externalAir,
        windSpeed: metersPerSecond(CVENT_LOCAL_WIND_CORRECTION * climate.windSpeed),
        groups: [{ geometry, previous: { groupId: group.id, endHour: state.endHour, air: previousAir }, mechanical: ventilation.pressureMechanical }] } });
      const { pressure, fromGroups } = balance;
      const flow = pressure.groups[0];
      const inlets = [...('supplyAir' in ventilation ? [{ id: 'mechanical-supply',
        massFlowKgPerS: flow.supplyMassFlow, air: ventilation.supplyAir }] : []),
        ...flow.components.filter(part => part.massFlow > 0).map(part => ({ id: part.id, massFlowKgPerS: part.massFlow, air: externalAir })),
        ...flow.passiveInlets.filter(part => part.massFlow > 0).map(part => ({ id: `passive-${part.id}`, massFlowKgPerS: part.massFlow, air: externalAir })),
        ...(openings === undefined ? [] : [{ id: 'manual-bay-opening', massFlowKgPerS: openings.massFlowKgPerS, air: externalAir }]),
        // Eqs. 130 and 174: air of other groups of the zone, through the Hall.
        ...(fromGroups ?? [])];
      let heatCapacityFlow = 0;
      let enteringAirCorrectionW = 0;
      for (const inlet of inlets) {
        const capacity = inlet.massFlowKgPerS *
          (VENTILATION_CONSTANTS.AIR_SPECIFIC_HEAT + VENTILATION_CONSTANTS.WATER_VAPOR_SPECIFIC_HEAT * inlet.air.humidityRatio);
        heatCapacityFlow += capacity;
        enteringAirCorrectionW += capacity * (inlet.air.temperature - climate.temperature);
      }
      const glazingOverride = integrator.getHgesOverrideForGroup(group.id);
      const Hges = glazingOverride === undefined ? currentTransmission.HTH_b : glazingOverride;
      const context = `Th-C group '${group.id}', hour ${hour}`;
      const routing = { groupAreaRatio: 1, ...deriveInternalGainRoutingGeometry(solar.glazingArea, inertia.Hgis, inertia.Hgmqs, context),
        eq361SurfaceLossFactor: calculateEq361SurfaceLossFactor(solar.glazingArea, Hges, context), context };
      const routed = routeInternalRadiativeGains({ ...routing, radiativeZonePower: internal.radiative });
      const unitRecovery = routeInternalRadiativeGains({ ...routing, radiativeZonePower: watts(1) });
      const gasRecovery = standaloneGasPrepared !== undefined ? state.standaloneGasHotWater?.recoveredGenerationHeat
        : sharedGasPrepared === undefined ? state.gasHeating?.recoveredGenerationHeat : state.sharedGasHeating?.recoveredGenerationHeat;
      const coldRecovery = 0.5 * (state.coolingWater?.recoveredWh ?? 0); // Eqs. 2364 and 2365: half to the air, half radiation.
      const thermalInput: ThCHeatingStepInput = { groupId: group.id, endHour: hour, inertia: inertiaDeclaration, previous: state.thermal,
        externalTemperature: celsiusToKelvin(climate.temperature), externalConductances: { Hgei: wattsPerKelvin(heatCapacityFlow), Hges, ...massSource },
        baseFluxes: { φi: watts(solar.direct + internal.convective + state.recoveredWaterHeat.convective + (gasRecovery === undefined ? 0 : gasRecovery.convective) + enteringAirCorrectionW + fans.injectedHeat + (state.cooling?.indoorFanHeat ?? 0) + coldRecovery),
          φs: watts(solar.diffuseShortwave + routed.surfaceRadiativePower + (state.recoveredWaterHeat.radiative + coldRecovery + (gasRecovery === undefined ? 0 : gasRecovery.radiative)) * unitRecovery.surfaceRadiativePower),
          φmq: watts(solar.diffuseLongwave + routed.massRadiativePower + (state.recoveredWaterHeat.radiative + coldRecovery + (gasRecovery === undefined ? 0 : gasRecovery.radiative)) * unitRecovery.massRadiativePower),
          φsl: watts(solar.fs2 + solar.ftvc), φsh: solar.envelopeRadiation },
        emitter: input.emitter, heatingSetpoint: celsiusToKelvin(control.heating), restartHeatingSetpoint: celsiusToKelvin(relaunch.target),
        effectiveHeatingAuthorized: effectiveHeating.authorized,
        ...(cooledOpening === undefined ? {} : { cooling: cooledOpening.thermal }) };
      const demandBeside = (beside: PlantBeside | undefined, known?: HydraulicDemand['heating']): HydraulicDemand | undefined => hydraulicInput === undefined && radiatorInstallation === undefined ? undefined : calculateResidentialUnderfloorHeatingDemandHour({
        thermal: thermalInput, emitter: radiatorInstallation === undefined ? waterEmitters! : sharedGasPrepared?.emitters ?? radiatorInstallation.emitter, hydraulic: radiatorInstallation === undefined ? installationResolution!.installation.hydraulic : radiatorInstallation.hydraulic,
        generationControl: radiatorInstallation === undefined ? hydraulicInput!.heatingInstallation.generationControl : radiatorInstallation.generationControl,
        previous: { ...state.heatingHydraulic!, generationCarry: state.carry.heating.remainingEnergy },
        outdoorAirC: climate.temperature, unheatedBufferFactor: radiatorInstallation === undefined ? hydraulicInput!.heatingInstallation.unheatedBufferFactor : radiatorInstallation.unheatedBufferFactor,
        relaunch: restarting, beside, radiativeRecoveryRouting: { glazingAreaM2: solar.glazingArea, eq361SurfaceLossFactor: routing.eq361SurfaceLossFactor } }, known);
      const drawAtTaps = () => ecsDemand.evaluate({ groupId: group.id, emitterId: input.ecsEmitter.emitterId, endHour: hour,
        coldWaterBasis: 'SITE_CORRECTED', coldWater: { endHour: hour, temperature: coldWaterTemperature } });
      const pipesBeside = (beside: PlantBeside | undefined, meanAirTemperature: HydraulicDemand['heating']['meanTemperatures']['air'], drawnWh: number) => instantaneousPipes!(
        { hour, groupId: group.id, meanAirTemperature, drawOccurred: drawnWh > 0,
          previousDraw: { endHour: state.endHour, occurred: state.previousWaterDraw } }, climate.temperature, drawnWh, beside);
      const ofRoomsOnly = hydraulicInput?.heatingInstallation.homes !== undefined; // AMB-348
      const homesHere = plant?.homes ?? hydraulicInput?.heatingInstallation.homes ?? 1; // Of this zone.
      const coldOf = (rooms: HydraulicDemand['heating']) => coolsWater === undefined || cooledOpening === undefined || !('cooling' in rooms) || rooms.cooling === undefined ? undefined
        : coolingOfHome(coolsWater, homesHere, { demandWh: rooms.cooling.emitterEnergyRequest, roomAirC: kelvinToCelsius(rooms.meanTemperatures.air), outdoorAirC: climate.temperature,
          bufferFactor: hydraulicInput!.heatingInstallation.unheatedBufferFactor, restarting, authorized: cooledOpening.effectiveCooling.authorized });
      const coldOnPlantOf = (rooms: HydraulicDemand['heating'], beside: PlantBeside | undefined) => {
        const cold = coldOf(rooms);
        return coldOnPlant(cold, () => plant?.withUses && cold ? coldOfHomes(coolsWater!, cold, beside, climate.temperature) : undefined);
      };
      const together = plant === undefined || (radiatorInstallation === undefined && !ofRoomsOnly) ? undefined : yield* askTogether<{ readonly demand: HydraulicDemand; readonly drawnWh: number; readonly water: Pick<ReturnType<typeof pipesBeside>, 'pipeLoss' | 'loop'>; readonly beside?: PlantBeside }>(plant, ofRoomsOnly ? state.othersCarry : state.sharedGasHeating?.othersCarry,
        (beside, before) => {
          const demand = demandBeside(beside, before?.demand.heating)!;
          if (ofRoomsOnly) return { demand, drawnWh: 0, water: { pipeLoss: wattHours(0) }, beside };
          const drawnWh = before?.drawnWh ?? drawAtTaps().energyDemand;
          return { demand, drawnWh, water: pipesBeside(beside, demand.heating.meanTemperatures.air, drawnWh) };
        },
        ({ demand, drawnWh, water, beside }) => ({ airK: demand.heating.finalState.air, asked: { ...coldOnPlantOf(demand.heating, beside), ...zoneOnPlantHour({ network: demand.network,
          designMeanC: (radiatorInstallation ?? hydraulicInput!.heatingInstallation).generationControl.distributionMaximumC, heatingAuthorized: effectiveHeating.authorized, drawnWh, water }, plant.homes) } }));
      const beside = together?.beside, hydraulicDemand = together === undefined ? demandBeside(undefined) : together.asked.demand;
      const directHeating = hydraulicDemand === undefined ? calculateThCHeatingStep(thermalInput) : undefined;
      const heating = directHeating === undefined ? hydraulicDemand!.heating : directHeating;
      // §8.1.3.3.2: consume the cooling member of this same chosen thermal successor, including real hydraulics.
      const groupCooling = 'cooling' in heating ? heating.cooling : undefined;
      if ((groupCooling === undefined) !== (cooled === undefined)) throw new Error('Th-C cooled group step lost its cooling branch.');
      const waterOfHour: DhMoistureHourInput = { groupId: group.id, endHour: hour,
        previous: { groupId: group.id, endHour: state.endHour, humidity: state.humidity }, volume: group.volume,
        previousAirDensity: densityWithVapour(previousAir), inlets: inlets.map(inlet => ({ id: inlet.id, massFlowKgPerS: inlet.massFlowKgPerS, humidityKgPerKg: inlet.air.humidityRatio })),
        // ✅ §4.1 Eq40:55g/h per awake equivalent adult; no kitchen/WC process injection (§8.3).
        internalProductionKgPerS: occupancyDensity * zone.area * schedule.getSchedule(control.dayOfYear, control.hourOfDay).occupancyRate * .055 / 3600,
        // AMB-064 (R2): units without fans of their own dry nothing. The coils of ducted units do, below (AMB-262).
        dehumidification: 'NONE' };
      const fanNeeds = cooledOpening === undefined || groupCooling === undefined ? undefined
        : { areaM2: group.area, heatingAuthorized: effectiveHeating.authorized, coolingAuthorized: cooledOpening.effectiveCooling.authorized,
          restarting, heat: heating.emitterEnergyRequest, cold: groupCooling.emitterEnergyRequest };
      const dried = indoorFans === undefined || fanNeeds === undefined ? undefined
        : calculateDryingOfRooms(waterOfHour, coilsOfHour(indoorFans, fanNeeds, kelvinToCelsius(heating.meanTemperatures.air), densityWithVapour(previousAir)));
      const moisture = dried ?? calculateDhMoistureHour(waterOfHour);
      const fanElectricity = indoorFans === undefined || fanNeeds === undefined ? wattHours(0) : indoorFanElectricity(indoorFans, fanNeeds);
      const directTankHour = tank?.evaluate({ endHour: hour, climate, previous: state.directJouleTank!, coldWaterBasis: 'SITE_CORRECTED',
        coldWater: { endHour: hour, temperature: coldWaterTemperature }, meanAirTemperature: heating.meanTemperatures.air, outdoorAirC: climate.temperature });
      // AMB-300: a machine that does not cool has no cooling season, also when another one cools the rooms.
      const machineCools = reversibleHeating && cooledOpening?.effectiveCooling.authorized === true;
      const thermodynamicWaterHeaterHour = cet?.evaluate({ endHour: hour, previous: state.thermodynamicWaterHeater!,
        coldWaterBasis: 'SITE_CORRECTED', coldWater: { endHour: hour, temperature: coldWaterTemperature },
        meanAirTemperature: heating.meanTemperatures.air, outdoorAirC: climate.temperature, ...extractedAirOf(previousAir, climate.temperature),
        seasons: { heating: effectiveHeating.authorized, cooling: machineCools },
        ...(sharedIdleW === undefined ? {} : { roomMachine: { idlePowerW: sharedIdleW, waterAlone: !effectiveHeating.authorized && !machineCools } }) });
      const hotWaterTime = sharedIdleW === undefined ? {} : { hotWaterTime: thermodynamicWaterHeaterHour!.machine.loadingRatio };
      const tankHour = directTankHour !== undefined ? directTankHour : thermodynamicWaterHeaterHour; // At most one selected tank.
      const demand = tankHour === undefined ? drawAtTaps() : tankHour.demand;
      if (tankHour === undefined && coldWaterTemperature >= 40) throw new Error('Th-C instantaneous ECS supported positive-demand family requires cold water below40°C.');
      const water = tankHour === undefined ? pipesBeside(beside, heating.meanTemperatures.air, demand.energyDemand) : tankHour.secondary;
      const fresh = { heating: hydraulicDemand === undefined ? heating.emitterEnergyRequest : hydraulicDemand.seasonFreshHeatingNeed,
        ecs: tankHour === undefined ? wattHours(demand.energyDemand + water.pipeLoss) : tankHour.service.drawFresh };
      // REQ-098: distinct CET operation cannot reduce this exclusively-heating machine's hour.
      // REQ-093: each exclusively-heating generator owns a full hour; only the final remainder carries.
      const plantHeats = effectiveHeating.authorized || beside?.other.heatingAuthorized === true;
      const coldOfHome = hydraulicDemand === undefined ? undefined : coldOf(hydraulicDemand.heating);
      const coldOfPlant = coldOfHome === undefined ? undefined
        : coolingAskedOfPlant(coolsWater!, { own: coldOfHome, beside, outdoorAirC: climate.temperature, carryWh: state.cooling!.carry.remainingEnergy, previous: state.coolingWater! });
      const coldOfOthers = coldOfPlant !== undefined || waterCooler === undefined || beside === undefined ? undefined : coldAskedOfPlant(undefined, beside, 0, state.coldOfOthers ?? NO_COLD_YET, plant?.cools?.constantWaterC), askedCold = coldOfPlant ?? coldOfOthers;
      const waterPlantHour = waterHeatPump === undefined || hydraulicDemand === undefined ? undefined
        : heatingPumpOfHomesHour({ pump: waterHeatPump, backup: heatingBackup, homes: hydraulicInput!.heatingInstallation.homes ?? 1 }, { generatorId: waterHeatPump.generatorId,
          generationId: waterHeatPump.generationId, groupId: group.id, service: 'HEATING', endHour: hour, freshWh: hydraulicDemand.network.generationFreshRequest,
          requestedEnergyIncludingCarry: hydraulicDemand.requestedHeatingIncludingCarry, outdoorAirC: climate.temperature,
          operatingWaterC: hydraulicDemand.temperature.operatingWaterC, availableFraction: 1, authorized: plantHeats, restarting: restarting || beside?.other.relaunch === true }, beside,
          askedCold === undefined ? undefined : { machine: waterCooler!, asked: askedCold });
      const waterGeneration = waterPlantHour === undefined ? undefined : { ...waterPlantHour.generation, authorized: effectiveHeating.authorized };
      const backupHour = waterPlantHour?.backup;
      const heatingCascade = backupHour === undefined || waterGeneration === undefined ? undefined : {
        generationId: waterGeneration.generationId, groupId: group.id, endHour: hour,
        requestedEnergy: waterGeneration.requestedEnergy,
        suppliedEnergy: wattHours(waterGeneration.suppliedEnergy + backupHour.suppliedEnergy),
        consumedEnergy: wattHours(waterGeneration.consumedEnergy + backupHour.consumedEnergy),
        remainingEnergy: backupHour.remainingEnergy };
      const gasStep = gasPrepared === undefined || hydraulicDemand === undefined ? undefined : advanceGasRadiatorGeneration(gasPrepared.boiler, {
        generatorId: gasPrepared.boiler.generatorId, generationId: gasPrepared.boiler.generationId, groupId: group.id, endHour: hour,
        enabled: effectiveHeating.authorized, requestedEnergyIncludingCarry: hydraulicDemand.requestedHeatingIncludingCarry,
        waterTemperatureC: hydraulicDemand.temperature.operatingWaterC, ambientTemperatureC: gasHeatingAmbient(gasPrepared.installation, effectiveHeating.authorized, climate.temperature),
        }, state.gasHeating!);
      const gasHour = gasStep?.generation;
      const sharedGasStep = sharedGasPrepared === undefined || hydraulicDemand === undefined ? undefined : advanceBoilersOfGroup(sharedGasPrepared, {
        endHour: hour, heatingEnabled: plantHeats, ecsEnabled: true, fresh: { heatingWh: fresh.heating, hotWaterWh: fresh.ecs, loopLossWh: loopLossOf(water), tapsWh: fresh.ecs - water.pipeLoss },
        ...ambientsOf(sharedGasPrepared.installation, plantHeats, climate.temperature),
        heating: { requestedEnergyIncludingCarry: hydraulicDemand.requestedHeatingIncludingCarry, waterTemperatureC: hydraulicDemand.temperature.operatingWaterC },
        hotWaterCarryWh: state.carry.ecs.remainingEnergy, coldC: celsius(coldWaterTemperature), departureC: sharedGasInput!.domesticHotWater.distributionTemperature,
        ...airOfTankPump(previousAir, climate.temperature),
      }, { rooms: { requestWh: heating.emitterEnergyRequest, meanAir: heating.meanTemperatures.air }, outdoorC: climate.temperature, restarting }, state.sharedGasHeating!, beside);
      const otherHomes = sharedGasStep?.others; // AMB-372: they ask their own generations, and count in the group.
      const groupHeatingNeed = wattHours(fresh.heating + (otherHomes?.heating.freshDemand ?? 0));

      const standaloneGasStep = standaloneGasPrepared === undefined ? undefined : standaloneGasHotWaterHour(standaloneGasPrepared.waterHeater, {
        generatorId: standaloneGasPrepared.waterHeater.generatorId, generationId: standaloneGasPrepared.waterHeater.generationId, groupId: group.id, endHour: hour,
        ecsEnabled: true, requestedEnergyIncludingCarry: wattHours(fresh.ecs + state.carry.ecs.remainingEnergy),
        waterTemperatureC: standaloneGasPrepared.installation.operatingWaterC,
        ambientTemperatureC: standaloneGasGenerationAmbient(standaloneGasPrepared.installation, climate.temperature, iteration),
      }, state.standaloneGasHotWater!);

      const pelletHeating = pelletPrepared === undefined ? undefined : calculatePelletComplementaryHeatingHour(pelletPrepared, {
        endHour: hour, mode: 'TH_C', freshGroupRequest: fresh.heating, heatingAuthorized: effectiveHeating.authorized,
        groupRestartActive: restarting, previous: state.pelletHeating! });
      const manualLogHeating = manualLogPrepared === undefined ? undefined : calculateManualLogComplementaryHeatingHour(manualLogPrepared, {
        endHour: hour, mode: 'TH_C', freshGroupRequest: fresh.heating, heatingAuthorized: effectiveHeating.authorized,
        groupRestartActive: restarting, previous: state.manualLogHeating! });
      // AMB-115: each electric heater beside the air unit is asked for its share and keeps its own shortfall.
      const heatersHour = unitHeaters?.advance({ endHour: hour, freshRequest: fresh.heating, authorized: effectiveHeating.authorized }, state.electricHeaters!);
      const asked = unitHeaters === undefined ? fresh : { ...fresh, heating: unitHeaters.unitRequest(fresh.heating) };
      const electricHour = besideWater === undefined ? undefined : advanceElectricGeneration(besideWater,
        { endHour: hour, freshRequest: hydraulicDemand!.electricFreshRequest!, authorized: effectiveHeating.authorized, previous: state.electricEmitter });
      const generate = (service: 'heating' | 'ecs') => {
        if (!Number.isFinite(fresh[service]) || fresh[service] < 0) throw new Error('Th-C positive-demand generator requires nonnegative fresh demand; signed pipe losses are never clipped.');
        const requestedEnergy = wattHours(asked[service] + state.carry[service].remainingEnergy);
        const authorized = service === 'ecs' || effectiveHeating.authorized;
        // ✅ §8.17.3.7.2: a heating generator is disabled outside its effective season.
        // Its undelivered request remains explicit; it is never injected into room heat.
        // Eq1117: generic consumedEnergy remains heating ELECTRICITY; fuel stays gasHour.gasEnergy.
        if (service === 'ecs' && standaloneGasStep !== undefined) return { ...standaloneGasStep.generation, consumedEnergy: standaloneGasStep.generation.auxiliaryEnergy, authorized };
        if (sharedGasStep !== undefined) return { ...serviceOfBoiler(sharedGasStep, service), authorized };
        if (service === 'heating' && manualLogHeating !== undefined) return { ...manualLogHeating.stove.generation,
          consumedEnergy: manualLogHeating.stove.generation.auxiliaryEnergy, authorized };
        if (service === 'heating' && pelletHeating !== undefined) return { ...pelletHeating.stove.generation,
          consumedEnergy: pelletHeating.stove.generation.auxiliaryEnergy, authorized };
        if (service === 'heating' && gasHour !== undefined) return { ...gasHour, consumedEnergy: gasHour.auxiliaryEnergy, authorized };
        if (service === 'heating' && waterGeneration !== undefined) return waterGeneration;
        if (service === 'heating' && heatPump !== undefined) {
          // REQ-083: θamont = θext (Eq1405), θaval = this hour's group θi,moy (Eqs1012/898);
          // Waux0 only while §8.17 Aut_ch authorises the heating-only generator.
          const hp = calculateAirToAirHeatPumpHour(heatPump, { generatorId: heatPump.generatorId,
            generationId: heatPump.generationId, groupId: heatPump.groupId, endHour: hour,
            requestedEnergyIncludingCarry: requestedEnergy, outdoorAirC: climate.temperature,
            meanIndoorAirC: kelvinToCelsius(heating.meanTemperatures.air), heatingAuthorized: authorized, ...hotWaterTime });
          return { ...hp, authorized };
        }
        const generator = generators[service];
        if (generator.kind !== 'DIRECT_JOULE') throw new Error('Th-C instantaneous service requires its direct-Joule generator.');
        return calculateRoomHeatersHour(generator, { endHour: hour, fresh: asked[service], previous: state.carry[service], authorized });
      };
      // REQ-089: the cooling generation and its successors (`closeCooledGroupHour`); θaval,fr is the group's θi,moy (Eq1013).
      const meanAirC = kelvinToCelsius(heating.meanTemperatures.air);
      if (reversible !== undefined && (cooledOpening === undefined || groupCooling === undefined)) throw new Error('Th-C reversible hour requires its cooled group.');
      const dryingOfAir = indoorFans === undefined || dried === undefined ? undefined : dryingOfGenerations(indoorFans, dried.ofRooms);
      const askedOfAir = airGenerations === undefined || fanNeeds === undefined ? [] : askedOfAirGenerations(airGenerations, state.airGenerations!, { homes: airMachines?.homes ?? 1, areaM2: group.area * (airMachines?.homes ?? 1), heatedPart: unitHeaters?.unitPart ?? 1,
        airC: meanAirC, fresh: { heating: asked.heating, cooling: fanNeeds.cold + (dryingOfAir === undefined ? dried?.dryingEnergy ?? 0 : 0) }, ...(dryingOfAir === undefined ? {} : { drying: dryingOfAir }), authorized: { heating: fanNeeds.heatingAuthorized, cooling: fanNeeds.coolingAuthorized } });
      // AMB-271: all groups of the zone ask in the same hour, also one whose units share no generation.
      const othersOfAir = airMachines === undefined ? [] : yield* askAirGenerations(askedOfAir, heating.finalState.air);
      const airHour = airGenerations === undefined ? undefined : calculateAirGenerationsHour(airGenerations, askedOfAir, othersOfAir, { endHour: hour, outdoorAirC: climate.temperature, seasonOf: thcEffectiveSeasonType });
      const cooledClosing = cooled === undefined || cooledOpening === undefined || groupCooling === undefined ? undefined
        : closeCooledGroupHour({ opened: cooledOpening, effectiveHeatingAuthorized: effectiveHeating.authorized, emission: groupCooling,
          ...(dried === undefined ? {} : { indoorUnits: { dryingEnergy: dried.dryingEnergy, fanElectricity } }), previous: state.cooling!, owner: cooled.owner, ...(coldOfPlant === undefined ? {} : { freshWithPipes: coldOfPlant.ofHome.freshWh }), generate: ({ seasonType, requestedEnergyIncludingCarry }) => {
            if (reversible !== undefined) {
              if (!Number.isFinite(fresh.heating) || fresh.heating < 0) throw new Error('Th-C reversible heating request must be a nonnegative fresh demand.');
              // ✅ A 29597/29750: one mode at a time, cooling priority; Waux0 common and booked once (A 30025–30028).
              const reversibleHour = airHour !== undefined ? airHour.hour : calculateAirToAirGroupHour(reversible, { endHour: hour,
                seasonType, outdoorAirC: climate.temperature,
                heatingRequestIncludingCarry: wattHours(asked.heating + state.carry.heating.remainingEnergy), heatingIndoorAirC: meanAirC,
                coolingRequestIncludingCarry: requestedEnergyIncludingCarry, coolingIndoorAirC: meanAirC, ...hotWaterTime });
              return { cooling: reversibleHour.cooling, diagnostics: { reversibleHour } };
            }
            if (coldOfPlant !== undefined) return { cooling: energies(waterPlantHour!.cooling!, coldOfPlant.part), diagnostics: { reversibleHour: undefined } };
            if (cooler === undefined) throw new Error('Th-C cooled group lost its cooling generation.');
            // The mono-service hour keeps the slot result's `reversibleHour` key, undefined.
            return { cooling: calculateAirToAirCoolingHour(cooler, { generatorId: cooler.generatorId, generationId: cooler.generationId,
              groupId: cooler.groupId, endHour: hour, seasonType, outdoorAirC: climate.temperature, requestedEnergyIncludingCarry,
              indoorAirC: meanAirC }).cooling, diagnostics: { reversibleHour: undefined } };
          } });
      if ((cooledClosing === undefined) !== (cooled === undefined)) throw new Error('Th-C cooled group lost its cooling generation.');
      const reversibleHour = cooledClosing?.cooledGroup.reversibleHour;
      let pairedJouleHeating: ReturnType<typeof calculatePairedJouleTowelGenerationHour> | undefined;
      if (pairedEmitter !== undefined) {
        if (generators.heating.kind !== 'DIRECT_JOULE' || !towelGenerator || !state.towelHeating) throw new Error('Paired Joule lost its explicit installed generators/predecessors.');
        pairedJouleHeating = calculatePairedJouleTowelGenerationHour({ emitter: pairedEmitter,
          generators: { ordinary: generators.heating, towel: towelGenerator }, endHour: hour,
          freshGroupRequest: fresh.heating, effectiveHeatingAuthorized: effectiveHeating.authorized, groupRestartActive: restarting,
          previous: { ordinary: { generatorId: state.carry.heating.generatorId,
            generationId: state.carry.heating.generationId, remainingEnergy: state.carry.heating.remainingEnergy,
            undersizedHours: state.undersizedHours.heating }, towel: state.towelHeating } });
      }
      const generation = { heating: pairedJouleHeating !== undefined ? pairedJouleHeating.ordinary.generation
        : reversibleHour !== undefined ? reversibleHour.heating : generate('heating'),
        ecs: tankHour === undefined ? generate('ecs') : tankHour.machine };
      const carry = (service: 'heating' | 'ecs'): ThCCarry => ({ generatorId: generators[service].generatorId,
        generationId: generators[service].generationId,
        remainingEnergy: service === 'heating' && heatingCascade !== undefined ? heatingCascade.remainingEnergy
          : service === 'ecs' && tankHour !== undefined ? tankHour.service.drawCarry : generation[service].remainingEnergy,
        ...(service === 'heating' && 'withComputers' in generation.heating ? { withComputers: generation.heating.withComputers.remaining } : {}) });
      // AMB-164: one count for each generation. Hot water that a tank did not deliver is judged apart.
      const unmetHeating = carry('heating').remainingEnergy, unmetWater = tankHour === undefined && sharedGasStep?.storage === undefined ? carry('ecs').remainingEnergy : 0;
      const commonCount = countUndersizedHours(state.undersizedHours.heating, [unmetHeating, unmetWater, otherHomes?.heating.remainingEnergy ?? 0], restarting);
      const undersizedHours = sharedGasInput !== undefined ? { heating: commonCount, ecs: commonCount }
        : { heating: countUndersizedHours(state.undersizedHours.heating, [unmetHeating], restarting),
          ecs: countUndersizedHours(state.undersizedHours.ecs, [unmetWater], false) };
      // REQ-083: the air/air ledger is selected by the prepared generator, not by result shape;
      // the `in` test only narrows the type and an absent ledger is an invariant breach.
      let airToAirHeatPumpHour: Extract<typeof generation.heating, { heatingAuthorized: unknown }> | undefined;
      if (heatPump !== undefined) {
        if (!('heatingAuthorized' in generation.heating)) throw new Error('Th-C air/air heat pump hour lost its generator ledger.');
        airToAirHeatPumpHour = generation.heating;
      }
      const successor: ResidentialThCState = { ...state, endHour: hour, thermal: heating.finalState,
        ...('nextSupply' in ventilation ? { previousSupply: ventilation.nextSupply } : {}),
        humidity: moisture.endpoint.humidity, operativeTemperature: heating.operativeTemperature,
        openingStates: openings === undefined ? [] : openings.states, shutterHistory,
        ...(automaticShutters ? { shutterBranches: integrator.automaticShutterBranches() } : {}),
        recoveredWaterHeat: tankHour === undefined ? withWaterOfOthers(water.recoveredForNextHour, otherHomes?.fromWater) : tankHour.recoveredForNextHour,
        ...(hydraulicDemand === undefined ? {} : { heatingHydraulic: { groupId: group.id, generationId: hydraulicDemand.generationId, endHour: hour,
          recoveredHydraulicHeat: hydraulicDemand.nextHeatingStateBeforeGeneration.recoveredHydraulicHeat,
          operatingWaterC: hydraulicDemand.temperature.operatingWaterC } }),
        ...(coldOfPlant === undefined ? {} : { coolingWater: coolingLeftOver(coldOfPlant, homesHere, waterPlantHour!.cooling!.remainingEnergy).state }),
        ...(coldOfOthers === undefined ? {} : { coldOfOthers: coldLeftOver(coldOfOthers, waterPlantHour!.cooling!.remainingEnergy).state }),
        ...(waterPlantHour?.othersCarry === undefined ? {} : { othersCarry: waterPlantHour.othersCarry }),
        ...(gasHour === undefined ? {} : { gasHeating: gasStep!.nextState }),
        ...(sharedGasStep === undefined ? {} : { sharedGasHeating: sharedGasStep.nextState }),
        ...(standaloneGasStep === undefined ? {} : { standaloneGasHotWater: standaloneGasStep.nextState }),
        ...(pelletHeating === undefined ? {} : { pelletHeating: pelletHeating.nextCheckpoint }),
        ...(manualLogHeating === undefined ? {} : { manualLogHeating: manualLogHeating.nextCheckpoint }),
        ...(pairedJouleHeating === undefined ? {} : { towelHeating: pairedJouleHeating.towel.predecessor }),
        ...(heatersHour === undefined ? {} : { electricHeaters: heatersHour.next }),
        ...(electricHour === undefined ? {} : { electricEmitter: electricHour.next }),
        ...(airHour === undefined ? {} : { airGenerations: airHour.next }),
        previousWaterDraw: water.drawOccurred, carry: { heating: carry('heating'), ecs: carry('ecs') }, effectiveHeating,
        ...(directTankHour === undefined ? {} : { directJouleTank: directTankHour.checkpoint }),
        ...(thermodynamicWaterHeaterHour === undefined ? {} : { thermodynamicWaterHeater: thermodynamicWaterHeaterHour.checkpoint }),
        restartHeatingTarget: relaunch.target, undersizedHours, ...fans.successor,
        ...(cooledClosing === undefined ? {} : { cooling: cooledClosing.state }) };
      // §4.6.3.1.3: fresh authorized heating needs including the source-zero fictitious distribution loss.
      // Backlog and capacity-limited electricity are never the history operand.
      season.append({ iteration, occupied: control.occupied, thetaOpZeroPowerC: heating.behaviorLine.thetaSd0,
        qSysChWh: groupHeatingNeed + heatOfCoils(ventilation),
        // REQ-089 §4.6.3.2.4: MG_bfr on the fresh effective Q_req_gen_fr(h) (`closeCooledGroupHour`).
        ...(cooledClosing === undefined ? {} : { qReqGenFrWh: cooledClosing.qReqGenFrWh }) });
      integrator.commitSolarizedBufferHour(iteration);
      const completeSuccessor: ResidentialThCState = { ...successor,
        ...(integrator.hasSolarizedBuffers() ? { solarizedBuffers: integrator.solarizedBufferCheckpoint() } : {}) };
      const injectedRecoveredWaterHeat = state.recoveredWaterHeat;
      const injectedHydraulicRecovery = state.heatingHydraulic?.recoveredHydraulicHeat;
      // The private annual loop consumes this readonly successor exactly once.
      // Only checkpoint() and the detached EnergyHour projection may leave that loop.
      state = completeSuccessor;
      checkpointKind = 'CALCULATED_SUCCESSOR';
      return { endHour: hour, conditionalOrigin: { ...origin }, ownSeason, effectiveHeating, relaunch,
        heating, moisture, solar, openings, ventilation, airflow: flow, ...(fromGroups === undefined ? {} : { otherGroups: exchangeWithGroups(flow.hallMassFlow, fromGroups) }),
        heatCapacityFlow, enteringAirCorrectionW, pressureResidualKgPerS: pressure.massBalanceResidual,
        demand, water, tankHour: directTankHour, thermodynamicWaterHeaterHour, storageHour: tankHour,
        airToAirHeatPumpHour,
        ...(cooledClosing === undefined ? {} : { cooledGroup: cooledClosing.cooledGroup }),
        ...(coldOfPlant === undefined ? {} : { coolingWater: { pumpWh: coldOfPlant.ofHome.pumpWh, injectedRecoveryWh: 2 * coldRecovery, ofHome: coldOfHome!, plant: coldOfPlant } }),
        freshGenerationDemand: manualLogHeating !== undefined ? { ...fresh, heating: manualLogHeating.stove.freshDemand } : pelletHeating !== undefined ? { ...fresh, heating: pelletHeating.stove.freshDemand } : pairedJouleHeating === undefined ? fresh : { ...fresh, heating: pairedJouleHeating.ordinary.freshDemand },
        generation, injectedRecoveredWaterHeat, ceilingFans: fans.hour,
        ...(heatingCascade === undefined ? {} : { heatingCascade, heatingBackup: backupHour }),
        ...(gasHour === undefined || hydraulicDemand === undefined ? {} : { gasHeatingHour: { generation: gasHour, demand: hydraulicDemand, injectedGenerationRecovery: gasRecovery!, injectedHydraulicRecovery: injectedHydraulicRecovery! } }),
        ...(standaloneGasStep === undefined ? {} : { standaloneGasHotWaterHour: { generation: standaloneGasStep.generation, injectedGenerationRecovery: gasRecovery! } }),
        ...(sharedGasStep === undefined || hydraulicDemand === undefined ? {} : { sharedGasHeatingHour: { generation: sharedGasStep.generation, storage: sharedGasStep.storage, ...(otherHomes === undefined ? {} : { otherHomes }), demand: hydraulicDemand, injectedGenerationRecovery: gasRecovery!, injectedHydraulicRecovery: injectedHydraulicRecovery! } }),
        ...(hydraulicDemand === undefined || waterGeneration === undefined ? {} : { heatingOnlyAirWaterHour: { demand: hydraulicDemand, generation: waterGeneration,
          injectedRecovery: injectedHydraulicRecovery! } }),
        ...(pairedJouleHeating === undefined ? {} : { pairedJouleHeating }),
        ...(heatersHour === undefined ? {} : { heatersHour }),
        ...(electricHour === undefined ? {} : { electricHour }),
        ...(pelletHeating === undefined ? {} : { pelletHeating }),
        ...(manualLogHeating === undefined ? {} : { manualLogHeating }),
        // REQ-087 §4.7 Eq93: household-appliance electricity = the same hour's equipment gain; balance only, never Cef.
        householdAppliances: wattHours(equipment),
        electricity: { heating: electricHour !== undefined ? wattHours((heatingCascade ?? generation.heating).consumedEnergy + electricHour.consumed) : heatingCascade !== undefined ? heatingCascade.consumedEnergy : manualLogHeating !== undefined ? manualLogHeating.consumedElectricity : pelletHeating !== undefined ? pelletHeating.consumedElectricity : pairedJouleHeating !== undefined ? pairedJouleHeating.consumedElectricity
          : heatersHour === undefined ? generation.heating.consumedEnergy : wattHours(generation.heating.consumedEnergy + heatersHour.consumed),
          // REQ-095 / Eq1960: preserve the base ledger; add the separate Joule element once on ECS.
          ecs: directTankHour !== undefined && 'solar' in directTankHour
            ? wattHours(generation.ecs.consumedEnergy + directTankHour.solar.pumpWh) // Eq. 1972 (p. 1170)
            : thermodynamicWaterHeaterHour?.tank.integratedBackup === undefined ? generation.ecs.consumedEnergy
            : wattHours(generation.ecs.consumedEnergy + thermodynamicWaterHeaterHour.tank.integratedBackup.consumedEnergy),
          lighting: wattHours(lighting), ventilationAuxiliary: wattHours(ventilation.diagnostics.fanElectricityWh +
            ('exchangerElectricityWh' in ventilation.diagnostics ? ventilation.diagnostics.exchangerElectricityWh : 0) + fans.electricity + fanElectricity) },
        undersizing: { heating: undersizingOf(successor.undersizedHours.heating), ecs: undersizingOf(successor.undersizedHours.ecs) },
        nextState: state,
        bayOpeningConvention: 'engineering:AMB-055:temperature-only-memory-carry' as const };
    },
  };
}

/** REQ-068: each sequence models exactly one declared installation. */
type ResidentialThCSequenceFactory = {
  (input: ResidentialSharedThCConfiguration, checkpoint: ResidentialSharedThCCheckpoint, beside?: BesideInYear):
    ReturnType<typeof prepareResidentialSharedThCSequence>;
  (input: DirectFamilyThCConfiguration, checkpoint: ResidentialThCCheckpoint, beside?: BesideInYear):
    ReturnType<typeof prepareDirectResidentialThCSequence>;
};
export const prepareResidentialThCSequence = ((
  input: DirectFamilyThCConfiguration | ResidentialSharedThCConfiguration,
  checkpoint: ResidentialThCCheckpoint | ResidentialSharedThCCheckpoint,
  beside: BesideInYear = {},
) => {
  const ofZone = { adultsOfZonePerM2: beside.adultsOfZonePerM2 };
  captureThCSeasonalNetworkConnections(input, 'seasonalNetworkConnections');
  if (input && 'manualLogHeatingInstallation' in input) {
    captureOwnedField(input, 'manualLogHeatingInstallation', 'manualLogHeatingInstallation');
    const owned = captureOwnData(checkpoint, 'initialCheckpoint');
    if (!('carry' in owned.state)) throw new Error('Manual log Th-C requires its direct actual-owner checkpoint.');
    return prepareDirectResidentialThCSequence(input, { ...owned, state: owned.state }, ofZone);
  }
  if (input && 'pelletHeatingInstallation' in input) {
    captureOwnedField(input, 'pelletHeatingInstallation', 'pelletHeatingInstallation');
    const owned = captureOwnData(checkpoint, 'initialCheckpoint');
    if (!('carry' in owned.state)) throw new Error('Pellet Th-C requires its direct finite-owner checkpoint, not shared storage.');
    return prepareDirectResidentialThCSequence(input, { ...owned, state: owned.state }, ofZone);
  }
  if (input && 'heatingInstallation' in input) {
    input = captureRadiatorIndependentMode(input, 'cooling');
    captureOwnedField(input, 'heatingInstallation', 'heatingInstallation');
  }
  if (input && 'gasHeatingInstallation' in input) return prepareDirectResidentialThCSequence(captureRadiatorIndependentMode(input, 'cooling'), captureOwnData(checkpoint as ResidentialThCCheckpoint, 'initialCheckpoint'), ofZone);
  if (input && 'sharedSystem' in input) {
    return prepareResidentialSharedThCSequence(input, checkpoint as ResidentialSharedThCCheckpoint, beside);
  }
  return prepareDirectResidentialThCSequence(input as DirectFamilyThCConfiguration, checkpoint as ResidentialThCCheckpoint, beside);
}) as ResidentialThCSequenceFactory;
