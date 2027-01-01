import { countUndersizedHours } from '../core/generation/undersized-hours.js';
import { requireHourlyColdWaterTemperature } from '../core/climate/weather-source-boundary.js';
import { isOneHome } from '../core/building/one-home.js';
import { requireResidentialDuctReferenceSurface } from '../core/ventilation/residential-duct-reference-surface.js';
import { captureOwnData, captureOwnedField } from '../core/own-data.js';
import { prepareManualLogComplementaryHeating, requireManualLogHeatingCheckpoint, calculateManualLogComplementaryHeatingHour, type ManualLogComplementaryHeatingInstallation, type ManualLogHeatingCheckpoint } from './manual-log-complementary-heating.js';
import { residentialResultTopology } from './residential-result-topology.js';
import { withInvariantViolationScope } from '../validation/invariants/invariant-violation-log.js';
import { captureHeatingOnlyRadiatorBackup, requireHeatingOnlyRadiatorBackup } from './heating-only-radiator-backup.js';
import { captureRadiatorCoolingField, captureRadiatorIndependentMode, requireRadiatorCoolerOwners } from './heating-only-radiator-cooling.js';
import type { SharedHpJouleHeatingBackupDeclaration } from '../core/generation/shared-hp-joule-heating-backup.js';
import { prepareStandaloneGasHotWater, standaloneGasHotWaterHour, standaloneGasGenerationAmbient, requireStandaloneGasHotWaterCheckpoint,
  type StandaloneGasHotWaterInstallation, type StandaloneGasDhHotWaterCheckpoint } from './standalone-gas-hot-water.js';
import { comfortLedgerHour, type ComfortHeatSources } from './ledger/comfort-ledger.js';
import type { DirectJouleGenerator } from '../core/generation/direct-joule.js';
import { prepareDhMiEcsDemand } from '../core/thermal-model/dh-ecs-demand.js';
import { NOBODY, askTogether, type PlantBeside, type PlantRequest } from '../core/thermal-model/zones-on-one-plant.js';
import { prepareAirOfTankPump } from './heat-pump-before-substation.js';
import { advanceBoilersOfGroup, prepareBoilersOfGroup, withWaterOfOthers } from './unlike-homes.js';
import { ambientsOf, requireSharedGasHeatingCheckpoint, zoneOnPlantHour, type PlantMemory, type SharedGasRadiatorHeatingInstallation, type SharedGasDhHeatingCheckpoint } from './shared-gas-radiator-heating.js';
import { preparePelletComplementaryHeating, requirePelletHeatingCheckpoint, calculatePelletComplementaryHeatingHour, type PelletComplementaryHeatingInstallation, type PelletHeatingCheckpoint } from './pellet-complementary-heating.js';
import { prepareGasRadiatorHeating, gasHeatingAmbient, advanceGasRadiatorGeneration, captureHouseCeilingFans, type HouseCeilingFans, requireGasHeatingCheckpoint, type GasRadiatorHeatingInstallation, type GasDhHeatingCheckpoint } from './gas-radiator-heating.js';
import { emittersOfInstallation, resolveHeatingOnlyAirWaterInstallation, floorCooledBy, prepareHeatingOnlyAirWaterInstallation, sameHeatingOnlyEmitterDeclaration, calculateHeatingOnlyAirWaterThDFloorDemandHour, type HeatingOnlyAirWaterInstallation, type HeatingOnlyAirWaterInstallationDeclaration, type HeatingOnlyAirWaterRadiatorInstallation, type HeatingOnlyAirWaterRadiatorInstallationDeclaration, type HeatingOnlyAirWaterHydronicInstallation, type HeatingOnlyAirWaterHydronicInstallationDeclaration, type HeatingOnlyAirWaterThDFloorPredecessor } from './heating-only-air-water-thd-floor-demand-hour.js';
import { requirePairedJouleHeatingInstallation, type PairedJouleHeatingInstallation } from './paired-joule-towel-generation-hour.js';
import { type PairedJouleTowelEmitterInput } from '../core/thermal-model/dh-heating-emission.js';
/** REQ-052: bounded, genuine annual Th-D path with approved engineering startup. */
import { type Building, UsageType } from '../core/building/types.js';
import { resolveGroupDailyInertia } from '../core/building/thermal-inertia.js';
import type { AnnualWeatherData } from '../core/climate/types.js';
import { SimulationMode } from '../core/modes/types.js';
import { CalculationMode } from '../utils/constants.js';
import { isSupportedShutter, isSupportedVenetian } from '../core/solar/shutter-support.js';
import { CVENT_LOCAL_WIND_CORRECTION } from '../core/solar/gpm-constants.js';
import { saisonGpmFromSeasonType } from '../core/solar/gpm-control.js';
import { DhOperativeDayMaximum, DH_FIRST_DAY_PREVIOUS_MAX_OPERATIVE_C } from '../core/solar/dh-manual-shutter.js';
import { RCNetwork3Node } from '../core/thermal-model/rc-network.js';
import { runningMeanByDay } from '../core/climate/running-mean.js';
import { SeasonAuthorizationThD } from '../core/seasonal/season-authorization-thd.js';
import { blowsAirIn, calculateBlowingHour, isInstalledVentilation, previousSupply, type DhBlowingHourResult, type DhBlowingSystem, type DhInstalledVentilation } from '../core/ventilation/dh-supply-flow.js';
import { hasNoAirInlets, heatOfCoils, type DhDoubleFlowHourResult } from '../core/ventilation/dh-double-flow.js';
import { calculateDhSingleFlowExtractionHour, type DhSingleFlowExtractionSystem, type DhResidentialExtractionSystem, type DhSingleFlowExtractionHourResult } from '../core/ventilation/dh-single-flow.js';
import { createBbioInternalAirState, createWeatherExternalAirState, type HumidityAwareAirState, densityWithVapour } from '../core/ventilation/air-state.js';
import { indoorDensityDryApproximation, prepareInfiltrationGeometry, type InfiltrationScreeningDeclaration } from '../core/ventilation/infiltration-calculator.js';
import type { DhComparisonMassFlows, ZoneAirflowInput } from '../core/ventilation/zone-airflow.js';
import { airOfHour, balanceAlone, groupsAroundSpaces, yearAlone, type AirBalanceRequest, type AirOfHour, type GroupYear } from './shared-zone-dh.js';
import { validateExteriorAirInlets, type ExteriorAirInletsDeclaration } from '../core/ventilation/exterior-inlet.js';
import { openingHypotheses, windowHypotheses } from '../core/ventilation/opening-hypotheses.js';
import { prepareDhBayOpenings, type DhBayOpeningsDeclaration, type DhBayOpeningExchange } from '../core/ventilation/dh-bay-opening.js';
import { DH_BAY_ABSENCE_MEMORY_CONVENTION } from '../core/ventilation/dh-bay-opening-control.js';
import { VENTILATION_CONSTANTS } from '../core/ventilation/types.js';
import { prepareDhCeilingFan } from '../core/thermal-model/dh-ceiling-fan.js';
import { isDhCeilingFanEnsemble, prepareDhCeilingFanEnsemble, type DhCeilingFanInstallation } from '../core/thermal-model/dh-ceiling-fan-ensemble.js';
import { bbioCalculatedWater, calculateDhMoistureHour } from '../core/thermal-model/dh-moisture.js';
import { loopLossOf, prepareInstantaneousPipes } from '../core/thermal-model/hot-water-loop.js';
import { getResidentialDhWaterDraw,
  calculateDhStorageSecondaryDistributionHour, resolveEcsHeatedPipeLength, type DhDomesticHotWaterDeclaration, type DhRecoveredWaterHeat } from '../core/thermal-model/dh-domestic-hot-water.js';
import { prepareAirToAirHeatPump, type AirToAirHeatPumpGenerator } from '../core/generation/air-to-air-heat-pump.js';
import { prepareAirToAirCooling, prepareAirToAirReversible, type AirToAirReversibleGenerator } from '../core/generation/air-to-air-cooling.js';
import { isAirUnitWithHeaters, requireAirEmission, type DhAirGroupEmitterInput } from '../core/thermal-model/air-unit-with-heaters.js';
import { calculateDhSingleEmitterHeatingStep, type DhSingleEmitterHeatingStepInput, type DhSingleEmitterHeatingStepResult, type DhSingleJouleEmitterInput,
  hydronicMember, type DhSharedHpGroupEmitterInput } from '../core/thermal-model/dh-heating-emission.js';
import { resolveSiteHeatingCircuit, type SharedHpGroupHydraulicCircuitDeclaration } from '../core/thermal-model/underfloor-hydraulic-hour.js';
import { type HydraulicHeatingGenerationControl } from '../core/generation/hydraulic-heating-temperature.js';
import { indirectHpStorageAmbient } from '../core/thermal-model/dh-indirect-hp-storage.js';
import { tankOfHome } from './homes-on-heat-pump.js';
import { recoveredFromBufferTank } from '../core/thermal-model/heating-buffer-tank.js';
import { emittersOfPumps, prepareHeatPumpsOfGroup, recoveredFromOtherPumps } from './unlike-heat-pumps.js';
import { recoveredFromColdPipes,
  type ResidentialSharedHpStorageSystem, type ResidentialSharedHpStorageCheckpoint } from './residential-shared-hp-storage-hour.js';
import { prepareDhDirectJouleTankHour,
  type DhDirectJouleTankSystem, type DhDirectJouleTankCheckpoint } from './dh-direct-joule-tank-hour.js';
import { type ThermodynamicWaterHeaterSystem } from './thermodynamic-water-heater-tank-hour.js';
import { prepareAirOfHeatPump, prepareExtractedAirOf, prepareWaterHeatersHour, tanksOfCheckpoint } from './water-heaters-hour.js';
import type { IndirectHpStorageCheckpoint } from '../core/thermal-model/dh-indirect-hp-storage.js';
import { calculateSharedHpThDUnderfloorDemandHour,
  type SharedHpThDUnderfloorPredecessor } from './residential-shared-hp-thd-demand-hour.js';
import { resolveDhGroupInertia, type DhGroupInertiaInput, type DhAdditionalInertiaParameters,
  type DhAdditionalInertiaStepInput, type DhAdditionalInertiaStepResult } from '../core/thermal-model/dh-inertia.js';
import { DhAdditionalInertiaHistory, DH_ADDITIONAL_INERTIA_INITIAL_TEMPERATURE,
  initialDhAdditionalInertiaHistoryMean, type DhAdditionalInertiaKind } from '../core/thermal-model/dh-inertia-history.js';
import { solveDhStationaryStartup, solveDhExtractionStartup, type DhStationaryStartupState,
  type DhExtractionStartupState, type DhExtractionStartupResidual, type DhStationaryStartupResidual, type DhStartupResult } from '../core/thermal-model/dh-stationary-startup.js';
import { buildGroupEnvelopeTransmission } from '../core/thermal-model/envelope-transmission-adapter.js';
import { HeatTransferCalculator } from '../core/thermal-model/heat-transfer.js';
import { deriveInternalGainRoutingGeometry, routeInternalRadiativeGains } from '../core/internal-gains/internal-gain-routing.js';
import { OccupancyCalculator } from '../core/internal-gains/occupancy-calculator.js';
import { requireCollectiveDwellingAreaFraction } from '../core/internal-gains/collective-scenario.js';
import { ResidentialSchedule } from '../core/internal-gains/schedules.js';
import { scenarioTime } from '../core/calendar/conventional-calendar.js';
import { createGroupDhAccumulator, type GroupDhHour } from '../indicators/dh/index.js';
import { comfortHour, type ComfortRecording } from './comfort-hour.js';
export type { ComfortHour, ComfortRecording, ComfortTemperatures } from './comfort-hour.js';
import { ModuleIntegrator } from './module-integrator.js';
import { calculateEq361SurfaceLossFactor } from './annual-simulation.js';
import { prepareResidentialDhHourlyControls } from './dh-hourly-controls.js';
import { ceilingFanEligibleInMode, prepareDhCoolingContext, type DhInstalledCoolingService } from './dh-cooling-context.js';
import { dhSeasonHour, isForOneHouse, takesAirOfUnit, usesDhRule, type DhComparisonProfile } from './dh-comparison.js';
import {
  type Length, type Celsius, type Kelvin, type Watts, celsius, kilogramsPerKilogram, kelvin, celsiusToKelvin, kelvinToCelsius, metersPerSecond, watts, wattsPerKelvin, wattHours,
} from '../utils/units.js';

type DhDirectJouleHeatingDeclaration = { readonly generator: DirectJouleGenerator; readonly emitter: DhSingleJouleEmitterInput; readonly distribution: 'FICTITIOUS_LOSSLESS_ID_TYPE_0' };

interface ResidentialDhBaseInput {
  /** The direct heating component places its own declaration; generation remains disabled in Th-D. */
  readonly directJouleHeatingInstallation?: DhDirectJouleHeatingDeclaration;
  readonly building: Building;
  /** Required when actual zone.isCooled=true; forbidden when it is false. */
  readonly installedCooling?: DhInstalledCoolingService;
  /** Opt-in Th-D comparison using our own hypotheses. Omission preserves the published method. */
  readonly comfortProfile?: DhComparisonProfile;
  /** Caller must select the Th-D file at loading; a Th-BC series is not interchangeable. */
  readonly weather: { readonly scenario: 'Th-D'; readonly data: AnnualWeatherData;
    /** ECS requires explicit hourly cold-water temperatures (Teau). */
    readonly coldWaterTemperatureSource: 'EXPLICIT_HOURLY' };
  readonly inertia: DhGroupInertiaInput;
  readonly siteAltitude: Length;
  readonly floorAboveGround: Length;
  readonly windExposure: InfiltrationScreeningDeclaration;
  /** Actual direct-exterior inlet characteristic; height comes from the same authored zone geometry as leakage. */
  readonly airInlets: 'NONE' | ExteriorAirInletsDeclaration;
  /** Actual manual management and absence of hygienic window aeration are authored explicitly. */
  readonly bayOpenings: DhBayOpeningsDeclaration;
  readonly comfortEnhancement: 'NONE' | DhCeilingFanInstallation;
}

interface ResidentialDhCommonInput extends ResidentialDhBaseInput {
  readonly emitter: DhSingleJouleEmitterInput;
  readonly domesticHotWater: DhDomesticHotWaterDeclaration;
  /** Required only for Eq1729: actual ECS emitter ownership, never inferred from heating emission. */
  readonly ecsEmitter?: import('../core/thermal-model/dh-ecs-demand.js').DhMiEcsDemandEmitter;
}

/** REQ-097: named paired emission with both actual products echoed, never executed in Th-D. */
export interface ResidentialDhPairedJouleTowelAnnualInput extends Omit<ResidentialDhCommonInput, 'emitter'> {
  readonly emitter: PairedJouleTowelEmitterInput;
  readonly pairedJouleHeating: PairedJouleHeatingInstallation;
  readonly system: DhSingleFlowExtractionSystem;
  readonly numericalStartupSeeds: readonly DhExtractionStartupState[];
}

type DhAssessedVentilationYear = { readonly assessmentId: string;
  readonly applicability: 'FULL_EVALUATED_YEAR'; readonly applicabilityReference: string;
  readonly fanPowerReference: string; readonly inletCharacteristicReference: string;
  readonly inletTopology: 'NONE' | ExteriorAirInletsDeclaration['kind'] };

interface ResidentialDhDirectJouleTankCommonInput extends ResidentialDhBaseInput {
  readonly emitter: DhSingleJouleEmitterInput;
  readonly directJouleTank: DhDirectJouleTankSystem;
  readonly assessedVentilationYear?: DhAssessedVentilationYear;
}
export interface ResidentialDhDirectJouleTankExtractionAnnualInput extends ResidentialDhDirectJouleTankCommonInput {
  readonly system: DhResidentialExtractionSystem;
  readonly numericalStartupSeeds: readonly DhExtractionStartupState[];
}
export interface ResidentialDhDirectJouleTankDoubleFlowAnnualInput extends ResidentialDhDirectJouleTankCommonInput {
  readonly system: DhBlowingSystem;
  readonly numericalStartupSeeds: readonly DhStationaryStartupState[];
}

/** REQ-073 route with the REQ-080–082 exterior-air CET in place of the Joule generator. */
interface ResidentialDhThermodynamicWaterHeaterCommonInput extends ResidentialDhBaseInput {
  readonly emitter: DhSingleJouleEmitterInput;
  readonly thermodynamicWaterHeater: ThermodynamicWaterHeaterSystem;
  readonly assessedVentilationYear?: DhAssessedVentilationYear;
}
export interface ResidentialDhThermodynamicWaterHeaterExtractionAnnualInput extends ResidentialDhThermodynamicWaterHeaterCommonInput {
  readonly system: DhResidentialExtractionSystem;
  readonly numericalStartupSeeds: readonly DhExtractionStartupState[];
}
export interface ResidentialDhThermodynamicWaterHeaterDoubleFlowAnnualInput extends ResidentialDhThermodynamicWaterHeaterCommonInput {
  readonly system: DhBlowingSystem;
  readonly numericalStartupSeeds: readonly DhStationaryStartupState[];
}

interface ResidentialDhGasRadiatorCommonInput extends Omit<ResidentialDhCommonInput, 'emitter'> {
  readonly emitter: GasRadiatorHeatingInstallation['emitter'];
  readonly gasHeatingInstallation: GasRadiatorHeatingInstallation;
  readonly ecsEmitter: import('../core/thermal-model/dh-ecs-demand.js').DhMiEcsDemandEmitter;
  readonly initialGasHeatingCheckpoint: GasDhHeatingCheckpoint;
  readonly comfortEnhancement: 'NONE' | HouseCeilingFans;
  readonly assessedVentilationYear?: DhAssessedVentilationYear;
}
/** REQ-073/076/099: an independently owned tank, never an instantaneous substitute. */
interface ResidentialDhGasRadiatorStorageCommonInput extends Omit<ResidentialDhGasRadiatorCommonInput, 'domesticHotWater'> {
  readonly directJouleTank: DhDirectJouleTankSystem;
}
/** REQ-080–082/095/099: actual exterior-air CET base and optional complete integrated element. */
interface ResidentialDhGasRadiatorCetCommonInput extends Omit<ResidentialDhGasRadiatorCommonInput, 'domesticHotWater'> {
  readonly thermodynamicWaterHeater: ThermodynamicWaterHeaterSystem;
}
export interface ResidentialDhGasRadiatorExtractionAnnualInput extends ResidentialDhGasRadiatorCommonInput {
  readonly system: DhResidentialExtractionSystem;
  readonly numericalStartupSeeds: readonly DhExtractionStartupState[];
}
export interface ResidentialDhGasRadiatorDoubleFlowAnnualInput extends ResidentialDhGasRadiatorCommonInput {
  readonly system: DhBlowingSystem;
  readonly numericalStartupSeeds: readonly DhStationaryStartupState[];
}
export interface ResidentialDhGasRadiatorStorageExtractionAnnualInput extends ResidentialDhGasRadiatorStorageCommonInput {
  readonly system: DhResidentialExtractionSystem;
  readonly numericalStartupSeeds: readonly DhExtractionStartupState[];
}
export interface ResidentialDhGasRadiatorStorageDoubleFlowAnnualInput extends ResidentialDhGasRadiatorStorageCommonInput {
  readonly system: DhBlowingSystem;
  readonly numericalStartupSeeds: readonly DhStationaryStartupState[];
}
export interface ResidentialDhGasRadiatorCetExtractionAnnualInput extends ResidentialDhGasRadiatorCetCommonInput {
  readonly system: DhResidentialExtractionSystem;
  readonly numericalStartupSeeds: readonly DhExtractionStartupState[];
}
export interface ResidentialDhGasRadiatorCetDoubleFlowAnnualInput extends ResidentialDhGasRadiatorCetCommonInput {
  readonly system: DhBlowingSystem;
  readonly numericalStartupSeeds: readonly DhStationaryStartupState[];
}
export type ResidentialDhGasRadiatorExtractionInput = ResidentialDhGasRadiatorExtractionAnnualInput |
  ResidentialDhGasRadiatorStorageExtractionAnnualInput | ResidentialDhGasRadiatorCetExtractionAnnualInput;
export type ResidentialDhGasRadiatorDoubleFlowInput = ResidentialDhGasRadiatorDoubleFlowAnnualInput |
  ResidentialDhGasRadiatorStorageDoubleFlowAnnualInput | ResidentialDhGasRadiatorCetDoubleFlowAnnualInput;
export type ResidentialDhGasRadiatorAnnualInput = ResidentialDhGasRadiatorExtractionInput | ResidentialDhGasRadiatorDoubleFlowInput;

/**
 * REQ-106: houses with a combi boiler or standalone gas ECS can declare an
 * independent REQ-088 mono-service split. Its generator and generation must
 * be distinct from heating and ECS. Th-D retains the installation and
 * disables cooling (§13.5.3.1, prepareDhCoolingContext).
 */
function requireIndependentCoolerBesideGas(input: { readonly installedCooling?: DhInstalledCoolingService },
  owners: readonly { readonly generatorId: string; readonly generationId: string }[]): void {
  const installedCooling = captureRadiatorCoolingField<DhInstalledCoolingService>(input, 'installedCooling', true, 'installedCooling');
  if (installedCooling === undefined) return;
  if (installedCooling.kind !== 'INDEPENDENT_COOLING_ONLY' || !('generator' in installedCooling)) {
    throw new Error('installedCooling beside the gas boiler or water heater is the full independent mono-service cooler (REQ-106).');
  }
  prepareAirToAirCooling(installedCooling.generator);
  if (owners.some(owner => installedCooling.generator.generatorId === owner.generatorId || installedCooling.generator.generationId === owner.generationId)) {
    throw new Error('installedCooling.generator must be independently owned beside the gas boiler or water heater and its heating (REQ-106).');
  }
}

/** REQ-103: dedicated finite104 ECS, independent conventional Joule heating. */
interface ResidentialDhStandaloneGasHotWaterCommonInput extends ResidentialDhCommonInput {
  readonly standaloneGasHotWaterInstallation: StandaloneGasHotWaterInstallation;
  readonly directJouleHeatingInstallation: DhDirectJouleHeatingDeclaration;
  readonly ecsEmitter: import('../core/thermal-model/dh-ecs-demand.js').DhMiEcsDemandEmitter;
  readonly initialStandaloneGasHotWaterCheckpoint: StandaloneGasDhHotWaterCheckpoint;
  readonly comfortEnhancement: 'NONE' | HouseCeilingFans;
  readonly assessedVentilationYear?: DhAssessedVentilationYear;
}
export interface ResidentialDhStandaloneGasHotWaterExtractionAnnualInput extends ResidentialDhStandaloneGasHotWaterCommonInput {
  readonly system: DhResidentialExtractionSystem;
  readonly numericalStartupSeeds: readonly DhExtractionStartupState[];
}
export interface ResidentialDhStandaloneGasHotWaterDoubleFlowAnnualInput extends ResidentialDhStandaloneGasHotWaterCommonInput {
  readonly system: DhBlowingSystem;
  readonly numericalStartupSeeds: readonly DhStationaryStartupState[];
}
export type ResidentialDhStandaloneGasHotWaterAnnualInput = ResidentialDhStandaloneGasHotWaterExtractionAnnualInput | ResidentialDhStandaloneGasHotWaterDoubleFlowAnnualInput;

/** REQ-102: genuine shared instantaneous ECS and heating production in Th-D. */
interface ResidentialDhSharedGasRadiatorCommonInput extends Omit<ResidentialDhGasRadiatorCommonInput,
  'gasHeatingInstallation' | 'initialGasHeatingCheckpoint'> {
  readonly sharedGasHeatingInstallation: SharedGasRadiatorHeatingInstallation;
  readonly initialSharedGasHeatingCheckpoint: SharedGasDhHeatingCheckpoint;
}
export interface ResidentialDhSharedGasRadiatorExtractionAnnualInput extends ResidentialDhSharedGasRadiatorCommonInput {
  readonly system: DhResidentialExtractionSystem;
  readonly numericalStartupSeeds: readonly DhExtractionStartupState[];
}
export interface ResidentialDhSharedGasRadiatorDoubleFlowAnnualInput extends ResidentialDhSharedGasRadiatorCommonInput {
  readonly system: DhBlowingSystem;
  readonly numericalStartupSeeds: readonly DhStationaryStartupState[];
}
export type ResidentialDhSharedGasRadiatorAnnualInput = ResidentialDhSharedGasRadiatorExtractionAnnualInput | ResidentialDhSharedGasRadiatorDoubleFlowAnnualInput;

/** REQ-100: finite owned heating plus separate selected ECS; trials never advance generation. */
interface ResidentialDhPelletComplementaryBase extends Omit<ResidentialDhBaseInput, 'comfortEnhancement'> {
  readonly emitter: PelletComplementaryHeatingInstallation['emitter'];
  readonly pelletHeatingInstallation: PelletComplementaryHeatingInstallation;
  readonly ecsEmitter: import('../core/thermal-model/dh-ecs-demand.js').DhMiEcsDemandEmitter;
  readonly initialPelletHeatingCheckpoint: PelletHeatingCheckpoint;
  readonly assessedVentilationYear?: DhAssessedVentilationYear;
  readonly comfortEnhancement: 'NONE';
}
type PelletDhVentilation = { readonly system: DhResidentialExtractionSystem; readonly numericalStartupSeeds: readonly DhExtractionStartupState[] } |
  { readonly system: DhBlowingSystem; readonly numericalStartupSeeds: readonly DhStationaryStartupState[] };
type PelletDhEcs = {
  readonly domesticHotWater: DhDomesticHotWaterDeclaration;
} | {
  readonly directJouleTank: DhDirectJouleTankSystem;
} | {
  readonly thermodynamicWaterHeater: ThermodynamicWaterHeaterSystem;
};
export type ResidentialDhPelletComplementaryAnnualInput = ResidentialDhPelletComplementaryBase & PelletDhVentilation & PelletDhEcs;
/** REQ-107: manual complementary wood, actual regulated principal owners, separately charging tank. */
export type ResidentialDhManualLogComplementaryAnnualInput = Omit<ResidentialDhPelletComplementaryBase,
  'emitter' | 'pelletHeatingInstallation' | 'initialPelletHeatingCheckpoint'> & PelletDhVentilation & {
  readonly emitter: ManualLogComplementaryHeatingInstallation['emitter'];
  readonly manualLogHeatingInstallation: ManualLogComplementaryHeatingInstallation;
  readonly initialManualLogHeatingCheckpoint: ManualLogHeatingCheckpoint;
  readonly directJouleTank: DhDirectJouleTankSystem;
};

/** REQ-098: physical floor/network DH; finite heating machine is declared only. */
export interface ResidentialDhHeatingOnlyAirWaterAnnualInput extends Omit<ResidentialDhThermodynamicWaterHeaterCommonInput, 'emitter'> {
  readonly emitter: Extract<HeatingOnlyAirWaterInstallation['emitter'], { kind: 'SINGLE_HYDRONIC_UNDERFLOOR' }>;
  readonly heatingInstallation: HeatingOnlyAirWaterInstallationDeclaration;
  readonly initialHeatingCheckpoint: HeatingOnlyAirWaterThDFloorPredecessor;
  readonly system: DhResidentialExtractionSystem;
  readonly assessedVentilationYear?: DhAssessedVentilationYear;
  readonly comfortEnhancement: 'NONE';
  readonly numericalStartupSeeds: readonly DhExtractionStartupState[];
}
/** REQ-098/096: physical matched radiators, declaration-only heating machine and own separate storage. */
interface ResidentialDhHeatingOnlyAirWaterRadiatorCommonInput extends ResidentialDhBaseInput {
  /** REQ-093/098: validated installed declaration; neither finite heating machine executes in D. */
  readonly heatingBackup?: SharedHpJouleHeatingBackupDeclaration;
  readonly emitter: HeatingOnlyAirWaterRadiatorInstallation['emitter'];
  readonly heatingInstallation: HeatingOnlyAirWaterRadiatorInstallationDeclaration;
  readonly initialHeatingCheckpoint: HeatingOnlyAirWaterThDFloorPredecessor;
  readonly comfortEnhancement: 'NONE' | HouseCeilingFans;
  readonly assessedVentilationYear?: DhAssessedVentilationYear;
}
interface ResidentialDhHeatingOnlyAirWaterRadiatorStorageCommonInput extends ResidentialDhHeatingOnlyAirWaterRadiatorCommonInput {
  readonly directJouleTank: DhDirectJouleTankSystem;
}
interface ResidentialDhHeatingOnlyAirWaterRadiatorCetCommonInput extends ResidentialDhHeatingOnlyAirWaterRadiatorCommonInput {
  readonly thermodynamicWaterHeater: ThermodynamicWaterHeaterSystem;
}
export interface ResidentialDhHeatingOnlyAirWaterRadiatorStorageExtractionAnnualInput extends ResidentialDhHeatingOnlyAirWaterRadiatorStorageCommonInput {
  readonly system: DhResidentialExtractionSystem;
  readonly numericalStartupSeeds: readonly DhExtractionStartupState[];
}
export interface ResidentialDhHeatingOnlyAirWaterRadiatorStorageDoubleFlowAnnualInput extends ResidentialDhHeatingOnlyAirWaterRadiatorStorageCommonInput {
  readonly system: DhBlowingSystem;
  readonly numericalStartupSeeds: readonly DhStationaryStartupState[];
}
export interface ResidentialDhHeatingOnlyAirWaterRadiatorCetExtractionAnnualInput extends ResidentialDhHeatingOnlyAirWaterRadiatorCetCommonInput {
  readonly system: DhResidentialExtractionSystem;
  readonly numericalStartupSeeds: readonly DhExtractionStartupState[];
}
export interface ResidentialDhHeatingOnlyAirWaterRadiatorCetDoubleFlowAnnualInput extends ResidentialDhHeatingOnlyAirWaterRadiatorCetCommonInput {
  readonly system: DhBlowingSystem;
  readonly numericalStartupSeeds: readonly DhStationaryStartupState[];
}
export type ResidentialDhHeatingOnlyAirWaterRadiatorStorageAnnualInput = ResidentialDhHeatingOnlyAirWaterRadiatorStorageExtractionAnnualInput | ResidentialDhHeatingOnlyAirWaterRadiatorStorageDoubleFlowAnnualInput;
export type ResidentialDhHeatingOnlyAirWaterRadiatorCetAnnualInput = ResidentialDhHeatingOnlyAirWaterRadiatorCetExtractionAnnualInput | ResidentialDhHeatingOnlyAirWaterRadiatorCetDoubleFlowAnnualInput;
export type ResidentialDhHeatingOnlyAirWaterHydronicAnnualInput = ResidentialDhHeatingOnlyAirWaterAnnualInput |
  ResidentialDhHeatingOnlyAirWaterRadiatorStorageAnnualInput | ResidentialDhHeatingOnlyAirWaterRadiatorCetAnnualInput;

/**
 * REQ-083/084: the same single-house route heated by a heating-only non-ducted air/air heat
 * pump. Th-D heating is emitter-only (REQ-048): the indoor units are the declared air emitter,
 * and the installed generator is validated and echoed for Th-C/Cep pairing, never executed.
 * REQ-090: a reversible split (Sys_Thermo_Rev = 2) is the same machine declared once; its actual
 * cooling is named by the `REVERSIBLE_AIR_TO_AIR_HP_COOLING` link and disabled (§13.5.3.1).
 */
export type ResidentialDhAirToAirHeating<T extends { readonly emitter: DhSingleJouleEmitterInput }> =
  Omit<T, 'emitter'> & { readonly emitter: DhAirGroupEmitterInput;
    readonly airToAirHeatPump: AirToAirHeatPumpGenerator | AirToAirReversibleGenerator };
export type ResidentialDhAirToAirHeatingAnnualInput =
  | ResidentialDhAirToAirHeating<ResidentialDhAnnualInput>
  | ResidentialDhAirToAirHeating<ResidentialDhExtractionAnnualInput<DhResidentialExtractionSystem>>
  | ResidentialDhAirToAirHeating<ResidentialDhDirectJouleTankExtractionAnnualInput>
  | ResidentialDhAirToAirHeating<ResidentialDhDirectJouleTankDoubleFlowAnnualInput>
  | ResidentialDhAirToAirHeating<ResidentialDhThermodynamicWaterHeaterExtractionAnnualInput>
  | ResidentialDhAirToAirHeating<ResidentialDhThermodynamicWaterHeaterDoubleFlowAnnualInput>;

/** REQ-083/088/089: copy the paired equipment inputs without cloning building or weather classes. */
function captureIndependentAirDhInput(input: ResidentialDhAirToAirHeatingAnnualInput): ResidentialDhAirToAirHeatingAnnualInput {
  const descriptor = Object.getOwnPropertyDescriptor(input, 'installedCooling');
  if ((descriptor === undefined && 'installedCooling' in input) || (descriptor !== undefined &&
      (!descriptor.enumerable || !Object.hasOwn(descriptor, 'value')))) throw new Error('installedCooling requires original enumerable own data, never an accessor.');
  if (descriptor === undefined || descriptor.value === undefined) return input;
  const installed = captureOwnData<DhInstalledCoolingService>(descriptor.value, 'installedCooling');
  if (installed.kind !== 'INDEPENDENT_COOLING_ONLY') return input;
  if (![Object.prototype, null].includes(Object.getPrototypeOf(input))) throw new Error('Independent air/air mode requires plain own technical fields; building/weather classes remain separate.');
  const detachedDescriptors: Record<string, PropertyDescriptor> = Object.getOwnPropertyDescriptors(input);
  const optional = ['assessedVentilationYear', 'comfortProfile', 'domesticHotWater', 'directJouleTank', 'thermodynamicWaterHeater',
    'sharedHp', 'sharedSystem', 'heatingInstallation', 'gasHeatingInstallation', 'sharedGasHeatingInstallation', 'standaloneGasHotWaterInstallation', 'manualLogHeatingInstallation', 'pelletHeatingInstallation', 'pairedJouleHeating'];
  for (const key of Reflect.ownKeys(input)) {
    if (key === 'building' || key === 'weather') continue;
    const field = Object.getOwnPropertyDescriptor(input, key);
    if (typeof key !== 'string' || field === undefined || !field.enumerable || !Object.hasOwn(field, 'value'))
      throw new Error(`${String(key)} requires original own technical data, never an accessor.`);
    if (field.value === undefined && optional.includes(key)) { Reflect.deleteProperty(detachedDescriptors, key); continue; }
    detachedDescriptors[key] = { ...field, value: captureOwnData(field.value, key) };
  }
  const captured: ResidentialDhAirToAirHeatingAnnualInput = Object.create(Object.getPrototypeOf(input), detachedDescriptors);
  if (captured.airToAirHeatPump.kind !== 'AIR_OUTDOOR_RECYCLED_AIR_HEATING' || !('generator' in installed))
    throw new Error('airToAirHeatPump and installedCooling.generator require the actual heating-only and independent mono-service products.');
  const heating = captured.airToAirHeatPump, cooler = installed.generator;
  if (heating.generatorId === cooler.generatorId || heating.generationId === cooler.generationId)
    throw new Error('installedCooling.generator and airToAirHeatPump must own distinct generatorId/generationId.');
  const ecs = 'directJouleTank' in captured ? captured.directJouleTank
    : 'thermodynamicWaterHeater' in captured ? captured.thermodynamicWaterHeater : undefined;
  if (ecs !== undefined) {
    for (const owner of [heating, cooler]) {
      if (owner.generatorId === ecs.generator.generatorId || owner.generationId === ecs.generator.generationId)
        throw new Error('installedCooling.generator/airToAirHeatPump and selected ECS generator must own distinct generatorId/generationId.');
      if ('thermodynamicWaterHeater' in captured && captured.thermodynamicWaterHeater.backup !== 'NONE' &&
          owner.generatorId === captured.thermodynamicWaterHeater.backup.generatorId)
        throw new Error('installedCooling.generator/airToAirHeatPump and thermodynamicWaterHeater.backup.generatorId must remain distinct; backup has no separate generation operand.');
    }
  }
  return captured;
}

/** REQ-069: one genuine Th-D single-house installed shared HP/underfloor/storage year. */
interface ResidentialDhSharedHpCommonInput extends ResidentialDhBaseInput {
  /** Required for assessed hygro; proves the same inlet/fan assessment applies to all 8760 Th-D hours. */
  readonly assessedVentilationYear?: DhAssessedVentilationYear;
  readonly emitter: DhSharedHpGroupEmitterInput;
  readonly sharedHp: ResidentialSharedHpStorageSystem;
  readonly hydraulic: SharedHpGroupHydraulicCircuitDeclaration;
  readonly generationControl: HydraulicHeatingGenerationControl;
  readonly unheatedBufferFactor: number;
  /** No source water-scalar initializer: this is an explicit owned hour0 declaration. */
  readonly initialHeatingCheckpoint: SharedHpThDUnderfloorPredecessor;
}
export interface ResidentialDhSharedHpExtractionAnnualInput extends ResidentialDhSharedHpCommonInput {
  readonly system: DhResidentialExtractionSystem;
  readonly numericalStartupSeeds: readonly DhExtractionStartupState[];
}
export interface ResidentialDhSharedHpDoubleFlowAnnualInput extends ResidentialDhSharedHpCommonInput {
  readonly system: DhBlowingSystem;
  /** AMB-039: numerical search seeds for five actual physical predecessors, not assigned starts. */
  readonly numericalStartupSeeds: readonly DhStationaryStartupState[];
}
export type ResidentialDhSharedHpAnnualInput = ResidentialDhSharedHpExtractionAnnualInput | ResidentialDhSharedHpDoubleFlowAnnualInput;

interface SharedHpDhCheckpoint {
  readonly endHour: number;
  readonly heating: SharedHpThDUnderfloorPredecessor;
  readonly storage: ResidentialSharedHpStorageCheckpoint;
}

export interface ResidentialDhAnnualInput extends ResidentialDhCommonInput {
  readonly system: DhBlowingSystem;
  /** Explicit numerical search starts, not physical initial-state assignments. */
  readonly numericalStartupSeeds: readonly DhStationaryStartupState[];
}

export interface ResidentialDhExtractionAnnualInput<S extends DhResidentialExtractionSystem = DhSingleFlowExtractionSystem> extends ResidentialDhCommonInput {
  readonly system: S;
  readonly numericalStartupSeeds: readonly DhExtractionStartupState[];
}

/**
 * One MI, one group, exterior bays with optional PM1 shutters or roller blinds
 * and source-determined manual opening,
 * one Joule emitter, type1
 * fixed DF and explicitly declared comfort equipment/inertia. Unsupported
 * topology fails before execution; neither Bbio needs nor temperatures enter.
 * @source ✅ Annexe III §§4.1,4.6,5.6,5.21,6.3,8.1,8.3,13.5; REQ045–052.
 * 🔧 First physical predecessor: adopted stationary first-hour policy.
 */

/** Explicit conditional run for startup sensitivity; never an automatic fallback. */
export function simulateResidentialDhStartupSensitivity(
  input: ResidentialDhAnnualInput, declaredInitialState: DhStationaryStartupState
) {
  return runResidentialDh(input, { kind: 'DECLARED_SENSITIVITY', state: declaredInitialState }, doubleFlowDriver(input.system));
}

/**
 * One installed single-house route: the actual ventilation selects its four/five-state driver,
 * and each placed heating/ECS owner supplies its physical declarations and independent starts.
 * REQ-054/069/073/080–084/088–090/098/100: capture owners at the annual boundary; finite
 * heating machines remain declaration-only in Th-D, while actual stored ECS advances per hour.
 */
export type ResidentialDhInstallationInput = ResidentialDhAnnualInput |
  ResidentialDhExtractionAnnualInput<DhResidentialExtractionSystem> | ResidentialDhGasRadiatorAnnualInput |
  ResidentialDhSharedGasRadiatorAnnualInput | ResidentialDhStandaloneGasHotWaterAnnualInput | ResidentialDhSharedHpAnnualInput |
  ResidentialDhAirToAirHeatingAnnualInput | ResidentialDhPairedJouleTowelAnnualInput |
  ResidentialDhDirectJouleTankExtractionAnnualInput | ResidentialDhDirectJouleTankDoubleFlowAnnualInput |
  ResidentialDhThermodynamicWaterHeaterExtractionAnnualInput | ResidentialDhThermodynamicWaterHeaterDoubleFlowAnnualInput |
  ResidentialDhHeatingOnlyAirWaterHydronicAnnualInput | ResidentialDhManualLogComplementaryAnnualInput | ResidentialDhPelletComplementaryAnnualInput;
/** Own undefined remains absent; getters/inherited owners still enter capture and fail closed. */
function declaredPhysicalOwner(input: object, key: string): boolean {
  const descriptor = Object.getOwnPropertyDescriptor(input, key);
  return descriptor === undefined ? key in input : !('value' in descriptor) || descriptor.value !== undefined;
}
/** Capture each installed physical owner's operands once at the common annual boundary. */
function captureResidentialDhInstallation(input: ResidentialDhInstallationInput): ResidentialDhInstallationInput {
  if ('manualLogHeatingInstallation' in input && declaredPhysicalOwner(input, 'manualLogHeatingInstallation')) {
    const installation = captureOwnedField<ManualLogComplementaryHeatingInstallation>(input, 'manualLogHeatingInstallation', 'manualLogHeatingInstallation');
    const checkpoint = captureOwnedField<ManualLogHeatingCheckpoint>(input, 'initialManualLogHeatingCheckpoint', 'initialManualLogHeatingCheckpoint');
    const storageSelected = declaredPhysicalOwner(input, 'directJouleTank');
    if (!storageSelected || declaredPhysicalOwner(input, 'thermodynamicWaterHeater') || declaredPhysicalOwner(input, 'domesticHotWater')) throw new Error('Manual log DH requires its independently owned electric tank only.');
    const cetSelected = declaredPhysicalOwner(input, 'thermodynamicWaterHeater');
    const emitter = captureOwnedField<ResidentialDhManualLogComplementaryAnnualInput['emitter']>(input, 'emitter', 'emitter');
    const ecsEmitter = captureOwnedField<ResidentialDhManualLogComplementaryAnnualInput['ecsEmitter']>(input, 'ecsEmitter', 'ecsEmitter');
    const system = captureOwnedField<ResidentialDhManualLogComplementaryAnnualInput['system']>(input, 'system', 'system');
    const numericalStartupSeeds = captureOwnedField<ResidentialDhManualLogComplementaryAnnualInput['numericalStartupSeeds']>(input, 'numericalStartupSeeds', 'numericalStartupSeeds');
    const comfortEnhancement = captureOwnedField<ResidentialDhManualLogComplementaryAnnualInput['comfortEnhancement']>(input, 'comfortEnhancement', 'comfortEnhancement');
    if (comfortEnhancement !== 'NONE') throw new Error('Manual log DH requires explicitly absent comfort enhancement.');
    const airInlets = captureOwnedField<ResidentialDhManualLogComplementaryAnnualInput['airInlets']>(input, 'airInlets', 'airInlets');
    const domesticHotWater = !storageSelected && !cetSelected
      ? captureOwnedField<DhDomesticHotWaterDeclaration>(input, 'domesticHotWater', 'domesticHotWater') : undefined;
    const directJouleTank = storageSelected
      ? captureOwnedField<DhDirectJouleTankSystem>(input, 'directJouleTank', 'directJouleTank') : undefined;
    const thermodynamicWaterHeater = cetSelected
      ? captureOwnedField<ThermodynamicWaterHeaterSystem>(input, 'thermodynamicWaterHeater', 'thermodynamicWaterHeater') : undefined;
    const unselected = !storageSelected && !cetSelected ? ['directJouleTank', 'thermodynamicWaterHeater']
      : storageSelected ? ['domesticHotWater', 'thermodynamicWaterHeater'] : ['domesticHotWater', 'directJouleTank'];
    for (const key of [...unselected, 'heatingBackup', 'pelletHeatingInstallation', 'sharedSystem', 'airToAirHeatPump', 'pairedJouleHeating', 'ceilingFan', 'ceilingFanEnsemble', 'sharedHp', 'sharedGasHeatingInstallation', 'standaloneGasHotWaterInstallation', 'gasHeatingInstallation', 'heatingInstallation', 'installedCooling']) {
      const descriptor = Object.getOwnPropertyDescriptor(input, key);
      if (key in input && (!descriptor || !descriptor.enumerable || !('value' in descriptor) || descriptor.value !== undefined))
        throw new Error(`Manual log DH cannot carry an unselected ${key} owner`);
    }
    let assessedVentilationYear: DhAssessedVentilationYear | undefined;
    if ('assessedVentilationYear' in input) {
      const descriptor = Object.getOwnPropertyDescriptor(input, 'assessedVentilationYear');
      if (!descriptor || !descriptor.enumerable || !('value' in descriptor)) throw new Error('assessedVentilationYear requires enumerable own data');
      if (descriptor.value !== undefined) assessedVentilationYear = captureOwnedField<DhAssessedVentilationYear>(input, 'assessedVentilationYear', 'assessedVentilationYear');
    }
    const base = { ...input };
    for (const key of [...unselected, 'heatingBackup', 'pelletHeatingInstallation', 'domesticHotWater', 'directJouleTank', 'thermodynamicWaterHeater', 'sharedHp', 'sharedSystem',
      'airToAirHeatPump', 'gasHeatingInstallation', 'sharedGasHeatingInstallation', 'standaloneGasHotWaterInstallation',
      'heatingInstallation', 'installedCooling', 'pairedJouleHeating', 'ceilingFan', 'ceilingFanEnsemble']) Reflect.deleteProperty(base, key);
    const common = { ...base, manualLogHeatingInstallation: installation, initialManualLogHeatingCheckpoint: checkpoint, emitter, ecsEmitter, system, airInlets, comfortEnhancement, numericalStartupSeeds,
      ...(assessedVentilationYear === undefined ? {} : { assessedVentilationYear }) };
    if (blowsAirIn(system)) {
      for (const seed of numericalStartupSeeds) {
        if (!('previousSupplyDensity' in seed) || !Number.isFinite(seed.previousSupplyDensity) || seed.previousSupplyDensity <= 0)
          throw new Error('Actual DF startup supply density required');
      }
    }
    return { ...common, ...(domesticHotWater === undefined ? {} : { domesticHotWater }),
      ...(directJouleTank === undefined ? {} : { directJouleTank }),
      ...(thermodynamicWaterHeater === undefined ? {} : { thermodynamicWaterHeater }) } as ResidentialDhInstallationInput;
  }
  if ('pelletHeatingInstallation' in input && declaredPhysicalOwner(input, 'pelletHeatingInstallation')) {
    const installation = captureOwnedField<PelletComplementaryHeatingInstallation>(input, 'pelletHeatingInstallation', 'pelletHeatingInstallation');
    const checkpoint = captureOwnedField<PelletHeatingCheckpoint>(input, 'initialPelletHeatingCheckpoint', 'initialPelletHeatingCheckpoint');
    const storageSelected = declaredPhysicalOwner(input, 'directJouleTank');
    const cetSelected = declaredPhysicalOwner(input, 'thermodynamicWaterHeater');
    const emitter = captureOwnedField<ResidentialDhPelletComplementaryAnnualInput['emitter']>(input, 'emitter', 'emitter');
    const ecsEmitter = captureOwnedField<ResidentialDhPelletComplementaryAnnualInput['ecsEmitter']>(input, 'ecsEmitter', 'ecsEmitter');
    const system = captureOwnedField<ResidentialDhPelletComplementaryAnnualInput['system']>(input, 'system', 'system');
    const numericalStartupSeeds = captureOwnedField<ResidentialDhPelletComplementaryAnnualInput['numericalStartupSeeds']>(input, 'numericalStartupSeeds', 'numericalStartupSeeds');
    const comfortEnhancement = captureOwnedField<ResidentialDhPelletComplementaryAnnualInput['comfortEnhancement']>(input, 'comfortEnhancement', 'comfortEnhancement');
    if (comfortEnhancement !== 'NONE') throw new Error('Pellet DH requires explicitly absent comfort enhancement.');
    const airInlets = captureOwnedField<ResidentialDhPelletComplementaryAnnualInput['airInlets']>(input, 'airInlets', 'airInlets');
    const domesticHotWater = !storageSelected && !cetSelected
      ? captureOwnedField<DhDomesticHotWaterDeclaration>(input, 'domesticHotWater', 'domesticHotWater') : undefined;
    const directJouleTank = storageSelected
      ? captureOwnedField<DhDirectJouleTankSystem>(input, 'directJouleTank', 'directJouleTank') : undefined;
    const thermodynamicWaterHeater = cetSelected
      ? captureOwnedField<ThermodynamicWaterHeaterSystem>(input, 'thermodynamicWaterHeater', 'thermodynamicWaterHeater') : undefined;
    const unselected = !storageSelected && !cetSelected ? ['directJouleTank', 'thermodynamicWaterHeater']
      : storageSelected ? ['domesticHotWater', 'thermodynamicWaterHeater'] : ['domesticHotWater', 'directJouleTank'];
    for (const key of [...unselected, 'manualLogHeatingInstallation', 'sharedSystem', 'airToAirHeatPump', 'pairedJouleHeating', 'ceilingFan', 'ceilingFanEnsemble', 'sharedHp', 'sharedGasHeatingInstallation', 'standaloneGasHotWaterInstallation', 'gasHeatingInstallation', 'heatingInstallation', 'installedCooling']) {
      const descriptor = Object.getOwnPropertyDescriptor(input, key);
      if (key in input && (!descriptor || !descriptor.enumerable || !('value' in descriptor) || descriptor.value !== undefined))
        throw new Error(`Pellet DH cannot carry an unselected ${key} owner`);
    }
    let assessedVentilationYear: DhAssessedVentilationYear | undefined;
    if ('assessedVentilationYear' in input) {
      const descriptor = Object.getOwnPropertyDescriptor(input, 'assessedVentilationYear');
      if (!descriptor || !descriptor.enumerable || !('value' in descriptor)) throw new Error('assessedVentilationYear requires enumerable own data');
      if (descriptor.value !== undefined) assessedVentilationYear = captureOwnedField<DhAssessedVentilationYear>(input, 'assessedVentilationYear', 'assessedVentilationYear');
    }
    const base = { ...input };
    for (const key of [...unselected, 'manualLogHeatingInstallation', 'domesticHotWater', 'directJouleTank', 'thermodynamicWaterHeater', 'sharedHp', 'sharedSystem',
      'airToAirHeatPump', 'gasHeatingInstallation', 'sharedGasHeatingInstallation', 'standaloneGasHotWaterInstallation',
      'heatingInstallation', 'installedCooling', 'pairedJouleHeating', 'ceilingFan', 'ceilingFanEnsemble']) Reflect.deleteProperty(base, key);
    const common = { ...base, pelletHeatingInstallation: installation, initialPelletHeatingCheckpoint: checkpoint, emitter, ecsEmitter, system, airInlets, comfortEnhancement, numericalStartupSeeds,
      ...(assessedVentilationYear === undefined ? {} : { assessedVentilationYear }) };
    if (blowsAirIn(system)) {
      for (const seed of numericalStartupSeeds) {
        if (!('previousSupplyDensity' in seed) || !Number.isFinite(seed.previousSupplyDensity) || seed.previousSupplyDensity <= 0)
          throw new Error('Actual DF startup supply density required');
      }
    }
    return { ...common, ...(domesticHotWater === undefined ? {} : { domesticHotWater }),
      ...(directJouleTank === undefined ? {} : { directJouleTank }),
      ...(thermodynamicWaterHeater === undefined ? {} : { thermodynamicWaterHeater }) } as ResidentialDhInstallationInput;
  }
  if ('gasHeatingInstallation' in input && declaredPhysicalOwner(input, 'gasHeatingInstallation')) {

    input = captureRadiatorIndependentMode(input, 'installedCooling');
    const installation = captureOwnedField<GasRadiatorHeatingInstallation>(input, 'gasHeatingInstallation', 'gasHeatingInstallation');
    const checkpoint = captureOwnedField<GasDhHeatingCheckpoint>(input, 'initialGasHeatingCheckpoint', 'initialGasHeatingCheckpoint');
    const comfortEnhancement = captureHouseCeilingFans(input, 'comfortEnhancement') ?? 'NONE';
    captureOwnedField(input, 'emitter', 'emitter');
    captureOwnedField(input, 'ecsEmitter', 'ecsEmitter');
    const directJouleTank = Object.getOwnPropertyDescriptor(input, 'directJouleTank')?.value !== undefined
      ? captureOwnedField<DhDirectJouleTankSystem>(input, 'directJouleTank', 'directJouleTank') : undefined;
    const thermodynamicWaterHeater = Object.getOwnPropertyDescriptor(input, 'thermodynamicWaterHeater')?.value !== undefined
      ? captureOwnedField<ThermodynamicWaterHeaterSystem>(input, 'thermodynamicWaterHeater', 'thermodynamicWaterHeater') : undefined;
    const domesticHotWater = Object.getOwnPropertyDescriptor(input, 'directJouleTank')?.value === undefined && Object.getOwnPropertyDescriptor(input, 'thermodynamicWaterHeater')?.value === undefined
      ? captureOwnedField<DhDomesticHotWaterDeclaration>(input, 'domesticHotWater', 'domesticHotWater') : undefined;
    if (directJouleTank === undefined && thermodynamicWaterHeater === undefined && domesticHotWater === undefined) throw new Error('Gas DH requires a supported actual ECS topology.');
    const installedCooling = captureRadiatorCoolingField<DhInstalledCoolingService>(input, 'installedCooling', true, 'installedCooling');
    if (installedCooling !== undefined) {
      if (installedCooling.kind !== 'INDEPENDENT_COOLING_ONLY' || !('generator' in installedCooling)) throw new Error('installedCooling.generator requires the full independent mono-service cooler.');
      prepareAirToAirCooling(installedCooling.generator);
      const ecs = directJouleTank === undefined ? thermodynamicWaterHeater : directJouleTank;
      if (ecs !== undefined) requireRadiatorCoolerOwners(installedCooling.generator, installation.generator, undefined, ecs, 'installedCooling.generator');
      else if (installedCooling.generator.generatorId === installation.generator.generatorId || installedCooling.generator.generationId === installation.generator.generationId || installedCooling.generator.generationId === input.ecsEmitter.generationId)
        throw new Error('installedCooling.generator must be independently owned beside gas and instantaneous ECS.');
    }
    const forbiddenEcs = Object.getOwnPropertyDescriptor(input, 'directJouleTank')?.value !== undefined ? ['thermodynamicWaterHeater', 'domesticHotWater']
      : Object.getOwnPropertyDescriptor(input, 'thermodynamicWaterHeater')?.value !== undefined ? ['directJouleTank', 'domesticHotWater']
        : ['directJouleTank', 'thermodynamicWaterHeater'];
    for (const key of forbiddenEcs) {
      const descriptor = Object.getOwnPropertyDescriptor(input, key);
      if ((key in input) && (!descriptor || !descriptor.enumerable || !Object.hasOwn(descriptor, 'value') || descriptor.value !== undefined)) throw new Error(`Gas DH cannot carry an unselected ${key} owner.`);
    }
    let captured: ResidentialDhGasRadiatorAnnualInput = { ...input, comfortEnhancement, gasHeatingInstallation: installation, initialGasHeatingCheckpoint: checkpoint,
      emitter: captureOwnedField(input, 'emitter', 'emitter'), ecsEmitter: captureOwnedField(input, 'ecsEmitter', 'ecsEmitter') };
    if (Object.getOwnPropertyDescriptor(input, 'directJouleTank')?.value !== undefined) captured = { ...captured, directJouleTank: directJouleTank! };
    else if (Object.getOwnPropertyDescriptor(input, 'thermodynamicWaterHeater')?.value !== undefined) captured = { ...captured, thermodynamicWaterHeater: thermodynamicWaterHeater! };
    else captured = { ...captured, domesticHotWater: domesticHotWater! };
    // REQ-051/052: actual DF owns a five-state stationary predecessor, including supply density.
    return captured as ResidentialDhInstallationInput;
  }
  if ('standaloneGasHotWaterInstallation' in input && declaredPhysicalOwner(input, 'standaloneGasHotWaterInstallation')) {

    input = captureRadiatorIndependentMode(input, 'installedCooling');
    const installation = captureOwnedField<StandaloneGasHotWaterInstallation>(input, 'standaloneGasHotWaterInstallation', 'standaloneGasHotWaterInstallation');
    const checkpoint = captureOwnedField<StandaloneGasDhHotWaterCheckpoint>(input, 'initialStandaloneGasHotWaterCheckpoint', 'initialStandaloneGasHotWaterCheckpoint');
    const comfortEnhancement = captureHouseCeilingFans(input, 'comfortEnhancement') ?? 'NONE';
    const directJouleHeatingInstallation = captureOwnedField<ResidentialDhStandaloneGasHotWaterAnnualInput['directJouleHeatingInstallation']>(input, 'directJouleHeatingInstallation', 'directJouleHeatingInstallation');
    const emitter = captureOwnedField<ResidentialDhStandaloneGasHotWaterAnnualInput['emitter']>(input, 'emitter', 'emitter');
    const ecsEmitter = captureOwnedField<ResidentialDhStandaloneGasHotWaterAnnualInput['ecsEmitter']>(input, 'ecsEmitter', 'ecsEmitter');
    const domesticHotWater = captureOwnedField<ResidentialDhStandaloneGasHotWaterAnnualInput['domesticHotWater']>(input, 'domesticHotWater', 'domesticHotWater');
    const captured = { ...input, comfortEnhancement, standaloneGasHotWaterInstallation: installation, initialStandaloneGasHotWaterCheckpoint: checkpoint, directJouleHeatingInstallation, emitter, ecsEmitter, domesticHotWater };
    // REQ-051/052: actual DF owns a five-state stationary predecessor, including supply density.
    return captured as ResidentialDhInstallationInput;
  }
  if ('sharedGasHeatingInstallation' in input && declaredPhysicalOwner(input, 'sharedGasHeatingInstallation')) {

    input = captureRadiatorIndependentMode(input, 'installedCooling');
    const installation = captureOwnedField<SharedGasRadiatorHeatingInstallation>(input, 'sharedGasHeatingInstallation', 'sharedGasHeatingInstallation');
    const checkpoint = captureOwnedField<SharedGasDhHeatingCheckpoint>(input, 'initialSharedGasHeatingCheckpoint', 'initialSharedGasHeatingCheckpoint');
    const comfortEnhancement = captureHouseCeilingFans(input, 'comfortEnhancement') ?? 'NONE';
    const emitter = captureOwnedField<ResidentialDhSharedGasRadiatorAnnualInput['emitter']>(input, 'emitter', 'emitter');
    const ecsEmitter = captureOwnedField<ResidentialDhSharedGasRadiatorAnnualInput['ecsEmitter']>(input, 'ecsEmitter', 'ecsEmitter');
    const domesticHotWater = captureOwnedField<ResidentialDhSharedGasRadiatorAnnualInput['domesticHotWater']>(input, 'domesticHotWater', 'domesticHotWater');
    const captured = { ...input, comfortEnhancement, sharedGasHeatingInstallation: installation, initialSharedGasHeatingCheckpoint: checkpoint, emitter, ecsEmitter, domesticHotWater };
    // REQ-051/052: actual DF owns a five-state stationary predecessor, including supply density.
    return captured as ResidentialDhInstallationInput;
  }
  if ('heatingInstallation' in input && declaredPhysicalOwner(input, 'heatingInstallation')) {

    input = captureRadiatorIndependentMode(input, 'installedCooling');
    // Capture selected owners from ORIGINAL descriptors before spreads; no accessor may become copied data.
    const heatingInstallation = captureOwnedField<HeatingOnlyAirWaterHydronicInstallationDeclaration>(input, 'heatingInstallation', 'heatingInstallation');
    const emitter = captureOwnedField<HeatingOnlyAirWaterHydronicInstallation['emitter']>(input, 'emitter', 'emitter');
    const initialHeatingCheckpoint = captureOwnedField<HeatingOnlyAirWaterThDFloorPredecessor>(input, 'initialHeatingCheckpoint', 'initialHeatingCheckpoint');
    const system = captureOwnedField<ResidentialDhHeatingOnlyAirWaterHydronicAnnualInput['system']>(input, 'system', 'system');
    const airInlets = captureOwnedField<ResidentialDhHeatingOnlyAirWaterHydronicAnnualInput['airInlets']>(input, 'airInlets', 'airInlets');
    const numericalStartupSeeds = captureOwnedField<ResidentialDhHeatingOnlyAirWaterHydronicAnnualInput['numericalStartupSeeds']>(input, 'numericalStartupSeeds', 'numericalStartupSeeds');
    const radiator = emitter.kind !== 'SINGLE_HYDRONIC_UNDERFLOOR';
    const installedCooling = captureRadiatorCoolingField<DhInstalledCoolingService>(input, 'installedCooling', radiator || heatingInstallation.cooling !== undefined, 'installedCooling');
    const cooledFloor = !radiator && installedCooling !== undefined; // AMB-351: `floorCooledBy` checks its link.
    const heatingBackup = captureHeatingOnlyRadiatorBackup(input, radiator, 'heatingBackup');
    const comfortEnhancement = radiator ? captureHouseCeilingFans(input, 'comfortEnhancement') ?? 'NONE'
      : captureOwnedField<'NONE'>(input, 'comfortEnhancement', 'comfortEnhancement');
    const storageSelected = Object.getOwnPropertyDescriptor(input, 'directJouleTank')?.value !== undefined;
    const directJouleTank = storageSelected ? captureOwnedField<DhDirectJouleTankSystem>(input, 'directJouleTank', 'directJouleTank') : undefined;
    const thermodynamicWaterHeater = !storageSelected ? captureOwnedField<ThermodynamicWaterHeaterSystem>(input, 'thermodynamicWaterHeater', 'thermodynamicWaterHeater') : undefined;
    if (heatingBackup !== undefined) {
      const ecs = directJouleTank === undefined ? thermodynamicWaterHeater : directJouleTank;
      if (ecs === undefined) throw new Error('Heating backup requires the independently selected ECS assembly.');
      requireHeatingOnlyRadiatorBackup(heatingBackup, heatingInstallation.generator, ecs, 'heatingBackup');
    }
    if (installedCooling !== undefined && !cooledFloor) {
      if (installedCooling.kind !== 'INDEPENDENT_COOLING_ONLY' || !('generator' in installedCooling))
        throw new Error('installedCooling requires the full actual independently owned mono-service generator.');
      const ecs = directJouleTank === undefined ? thermodynamicWaterHeater : directJouleTank;
      if (ecs === undefined) throw new Error('installedCooling requires the actual separate stored ECS assembly.');
      prepareAirToAirCooling(installedCooling.generator);
      requireRadiatorCoolerOwners(installedCooling.generator, heatingInstallation.generator, heatingBackup, ecs, 'installedCooling.generator');
    }
    const absentForeignOwners: string[] = [];
    for (const key of ['directJouleTank', 'thermodynamicWaterHeater', 'sharedHp', 'sharedSystem', 'airToAirHeatPump', 'domesticHotWater', 'installedCooling', 'ceilingFan', 'ceilingFanEnsemble', 'gasHeatingInstallation', 'sharedGasHeatingInstallation', 'standaloneGasHotWaterInstallation', 'manualLogHeatingInstallation', 'pelletHeatingInstallation']) {
      if (key === (storageSelected ? 'directJouleTank' : 'thermodynamicWaterHeater') || ((radiator || cooledFloor) && key === 'installedCooling')) continue;
      if (key in input) {
        const descriptor = Object.getOwnPropertyDescriptor(input, key);
        if (!descriptor || !descriptor.enumerable || !('value' in descriptor) || descriptor.value !== undefined)
          throw new Error(`Heating-only DH foreign physical owner ${key} is not ignored.`);
        absentForeignOwners.push(key);
      }
    }
    let assessedVentilationYear: DhAssessedVentilationYear | undefined;
    if ('assessedVentilationYear' in input) {
      const descriptor = Object.getOwnPropertyDescriptor(input, 'assessedVentilationYear');
      if (!descriptor || !descriptor.enumerable || !('value' in descriptor)) throw new Error('assessedVentilationYear requires enumerable own data.');
      if (descriptor.value !== undefined) assessedVentilationYear = captureOwnedField<DhAssessedVentilationYear>(input, 'assessedVentilationYear', 'assessedVentilationYear');
    }
    const captured = { ...input, heatingInstallation, emitter, initialHeatingCheckpoint, system, airInlets, numericalStartupSeeds, comfortEnhancement,
      ...(installedCooling === undefined ? {} : { installedCooling }),
      ...(heatingBackup === undefined ? {} : { heatingBackup }),
      ...(directJouleTank === undefined ? {} : { directJouleTank }), ...(thermodynamicWaterHeater === undefined ? {} : { thermodynamicWaterHeater }),
      ...(assessedVentilationYear === undefined ? {} : { assessedVentilationYear }) };
    for (const key of absentForeignOwners) Reflect.deleteProperty(captured, key);
    // Branch-correlated public declarations are validated by the actual selected four/five-state driver.
    return captured as ResidentialDhInstallationInput;
  }
  return 'airToAirHeatPump' in input ? captureIndependentAirDhInput(input) : input;
}

/** Correlate the actual radiator and its independently owned storage declarations. */
export function heatingOnlyRadiatorStorageInstalled<T extends { readonly emitter: { readonly kind: string } }>(input: T): input is Extract<T, { readonly directJouleTank: DhDirectJouleTankSystem }> {
  return input.emitter.kind === 'SINGLE_HYDRONIC_RADIATOR' && Object.getOwnPropertyDescriptor(input, 'directJouleTank')?.value !== undefined;
}
export function heatingOnlyRadiatorCetInstalled<T extends { readonly emitter: { readonly kind: string } }>(input: T): input is Extract<T, { readonly emitter: HeatingOnlyAirWaterRadiatorInstallation['emitter']; readonly thermodynamicWaterHeater: ThermodynamicWaterHeaterSystem }> {
  return input.emitter.kind === 'SINGLE_HYDRONIC_RADIATOR' && Object.getOwnPropertyDescriptor(input, 'thermodynamicWaterHeater')?.value !== undefined;
}

type DoubleFlowInstallation = Extract<ResidentialDhInstallationInput, { readonly system: DhBlowingSystem }>;
type ExtractionInstallation = Exclude<ResidentialDhInstallationInput, DoubleFlowInstallation>;
function runDoubleFlowInstallation(input: DoubleFlowInstallation, recording?: ComfortRecording) {
  return runResidentialDh(input, { kind: 'STATIONARY' }, doubleFlowDriver(input.system), recording);
}
function runExtractionInstallation(input: ExtractionInstallation, recording?: ComfortRecording) {
  return runResidentialDh(input, { kind: 'STATIONARY' }, extractionDriver(input.system), recording);
}

type InstalledDhResult<T extends ResidentialDhInstallationInput> = T extends DoubleFlowInstallation
  ? ReturnType<typeof runDoubleFlowInstallation> : ReturnType<typeof runExtractionInstallation>;
/** The physical ventilation declaration determines the result's predecessor and supply fields. */
export function simulateResidentialDhInstallation<T extends ResidentialDhInstallationInput>(
  input: T, recording?: ComfortRecording
): InstalledDhResult<T> {
  if (recording !== undefined && (recording === null || typeof recording.retainHourly !== 'boolean' ||
      (recording.onHour !== undefined && typeof recording.onHour !== 'function') ||
      (recording.observeBays !== undefined && typeof recording.observeBays !== 'function') ||
      (recording.ledger !== undefined && (typeof recording.ledger?.selects !== 'function' || typeof recording.ledger.emit !== 'function')))) {
    throw new TypeError('Th-D recording requires a Boolean retainHourly. Optional onHour, observeBays and ledger hooks must be functions.');
  }
  const installed = captureResidentialDhInstallation(input);
  const result = blowsAirIn(installed.system)
    ? runDoubleFlowInstallation(installed as DoubleFlowInstallation, recording)
    : runExtractionInstallation(installed as ExtractionInstallation, recording);
  // TypeScript cannot correlate a captured union with T; the checked ventilation branch above does.
  return result as InstalledDhResult<T>;
}

/** The year of one group of a zone with others, for `runGroupsOfZone`. The declaration has been checked as that of a group alone. */
export function groupDhYear(input: ResidentialDhInstallationInput, recording: ComfortRecording | undefined,
  adultsOfZonePerM2?: number): GroupYear<ReturnType<typeof simulateResidentialDhInstallation>> {
  const installed = captureResidentialDhInstallation(input);
  return blowsAirIn(installed.system)
    ? residentialDhYear(installed as DoubleFlowInstallation, { kind: 'STATIONARY' }, doubleFlowDriver((installed as DoubleFlowInstallation).system), recording, adultsOfZonePerM2)
    : residentialDhYear(installed as ExtractionInstallation, { kind: 'STATIONARY' }, extractionDriver((installed as ExtractionInstallation).system), recording, adultsOfZonePerM2);
}

/** Explicit four-state sensitivity experiment; never a production fallback. */
export function simulateResidentialDhExtractionStartupSensitivity<S extends DhResidentialExtractionSystem>(
  input: ResidentialDhExtractionAnnualInput<S>, declaredInitialState: DhExtractionStartupState
) {
  return runResidentialDh(input, { kind: 'DECLARED_SENSITIVITY', state: declaredInitialState }, extractionDriver(input.system));
}

type Mechanical = ZoneAirflowInput['groups'][number]['mechanical'];
interface VentilationHourContext {
  readonly hour: number; readonly groupId: string;
  readonly externalAir: HumidityAwareAirState<'external'>;
  readonly previousGroup: { readonly endHour: number; readonly air: HumidityAwareAirState<'internal'> };
  readonly heatingAuthorized: boolean;
}
interface DhVentilationDriver<S extends DhExtractionStartupState, V extends { pressureMechanical: Mechanical }, R> {
  readonly calculate: (context: VentilationHourContext, previous: S) => V;
  /** 🔧 Our own hypothesis, for a comparison only. Published §5.6 Eqs. 154, 156–157 use moist air for the mechanical masses. */
  readonly comparisonMassFlows: (kind: DhComparisonMassFlows['kind'], ventilation: V,
    previousAir: HumidityAwareAirState<'internal'>) => DhComparisonMassFlows;
  readonly supplyInlets: (ventilation: V, massFlowKgPerS: number) => readonly {
    id: string; path: 'mechanical-supply'; massFlowKgPerS: number; air: HumidityAwareAirState<'supply'> }[];
  readonly nextState: (common: DhExtractionStartupState, ventilation: V) => S;
  readonly solveStartup: (seeds: readonly S[], evaluate: (state: Readonly<S>) => S) => DhStartupResult<S, R>;
}
const dryExtractKgPerS = ({ pressureMechanical }: Pick<DhSingleFlowExtractionHourResult, 'pressureMechanical'>, previousAir: HumidityAwareAirState<'internal'>) =>
  -indoorDensityDryApproximation(previousAir.temperature) * pressureMechanical.extractFlow / 3600;
function doubleFlowDriver(system: DhBlowingSystem): DhVentilationDriver<DhStationaryStartupState, DhBlowingHourResult, DhStationaryStartupResidual> {
  return {
    calculate: (context, previous) => calculateBlowingHour(system, { ...context,
      previousSupply: previousSupply(system, context.hour - 1, previous.previousSupplyDensity) }),
    // Hypothesis DOUBLE_FLOW_AIR_MASS: the signed §6.3 group masses (Eqs. 429, 451), excluding leaks outside the heated volume.
    // Extraction beside the unit follows its own hypothesis, EXTRACT_AIR_DENSITY.
    comparisonMassFlows: (kind, ventilation, previousAir) => {
      const { groupId, systemMassFlows } = ventilation, { besideExtraction } = ventilation as Pick<DhDoubleFlowHourResult, 'besideExtraction'>;
      return { kind, groupId, supplyKgPerS: systemMassFlows.supplyGroupMassKgPerS,
        extractKgPerS: systemMassFlows.extractGroupMassKgPerS + (besideExtraction ? dryExtractKgPerS(besideExtraction, previousAir) : 0) };
    },
    supplyInlets: (ventilation, massFlowKgPerS) => [{ id: 'DF-supply', path: 'mechanical-supply', massFlowKgPerS, air: ventilation.supplyAir }],
    nextState: (common, ventilation) => ({ ...common, previousSupplyDensity: ventilation.nextSupply.density }),
    solveStartup: solveDhStationaryStartup,
  };
}
function extractionDriver(system: DhResidentialExtractionSystem): DhVentilationDriver<DhExtractionStartupState, DhSingleFlowExtractionHourResult, DhExtractionStartupResidual> {
  return {
    calculate: context => calculateDhSingleFlowExtractionHour(system, {
      hour: context.hour, groupId: context.groupId, previousGroup: context.previousGroup }),
    // Hypothesis EXTRACT_AIR_DENSITY: only the dry 19 °C temperature factor of Eq. 132 for fixed group extraction.
    comparisonMassFlows: (kind, { groupId, pressureMechanical }, previousAir) => ({
      kind, groupId, supplyKgPerS: 0, extractKgPerS: dryExtractKgPerS({ pressureMechanical }, previousAir),
    }),
    supplyInlets: () => [], // Actual absence of supply: no fabricated air state.
    nextState: common => common,
    solveStartup: solveDhExtractionStartup,
  };
}

/**
 * The year of a group that is alone in its zone: the group itself settles the balance of each hour.
 * Summarize advisory RC-network violations once per kind for each Th-D year.
 */
function runResidentialDh<S extends DhExtractionStartupState, V extends { pressureMechanical: Mechanical }, R>(
  ...[rawInput, boundary, ventilationDriver, recording]: Parameters<typeof residentialDhYear<S, V, R>>) {
  return withInvariantViolationScope(`Th-D annual year, group ${rawInput.system.groupId}`, () =>
    yearAlone(residentialDhYear(rawInput, boundary, ventilationDriver, recording)));
}

/** The year of one group, hour by hour. Every hour it asks for the balance of the air of its zone, and goes on with the answer. */
/** What a generator gives at its end. */
type HourOf<Hour> = Hour extends (...args: never[]) => Generator<unknown, infer R, unknown> ? R : never;
type SharedDemand = ReturnType<typeof calculateSharedHpThDUnderfloorDemandHour>;
type HeatingOnlyDemand = ReturnType<typeof calculateHeatingOnlyAirWaterThDFloorDemandHour>;
type AskedWater = Parameters<typeof zoneOnPlantHour>[0]['water'];
/** What the mean home of a zone or group asks of a common plant in an hour, for all its homes. */
const tellPlant = (homes: number, designMeanC: number, heatingAuthorized: boolean) =>
  ({ demand, drawnWh, water }: { readonly demand: Pick<SharedDemand, 'heating' | 'network'>; readonly drawnWh: number; readonly water: AskedWater }): PlantRequest =>
    ({ airK: demand.heating.finalState.air, asked: zoneOnPlantHour({ network: demand.network, designMeanC, heatingAuthorized, drawnWh, water }, homes) });
/** What the emitters of the group are asked for, and the air around them. */
const roomsAsk = ({ emitterEnergyRequest, thermal }: DhSingleEmitterHeatingStepResult) => ({ requestWh: emitterEnergyRequest, meanAir: thermal.meanTemperatures.air });
/** An hour that nobody else has a part in. The trials of the first hour only look for the state of the rooms, which does not depend on the plant. */
function untold<R>(hour: Generator<PlantRequest, R, unknown>): R {
  let step = hour.next();
  while (step.done !== true) step = hour.next(NOBODY);
  return step.value;
}

function* residentialDhYear<S extends DhExtractionStartupState, V extends { pressureMechanical: Mechanical }, R>(
  rawInput: (ResidentialDhStandaloneGasHotWaterAnnualInput | ResidentialDhSharedGasRadiatorAnnualInput | ResidentialDhManualLogComplementaryAnnualInput | ResidentialDhPelletComplementaryAnnualInput | ResidentialDhGasRadiatorAnnualInput | ResidentialDhCommonInput | ResidentialDhPairedJouleTowelAnnualInput | ResidentialDhHeatingOnlyAirWaterHydronicAnnualInput | ResidentialDhSharedHpAnnualInput | ResidentialDhDirectJouleTankCommonInput |
    ResidentialDhThermodynamicWaterHeaterCommonInput | ResidentialDhAirToAirHeating<ResidentialDhCommonInput> |
    ResidentialDhAirToAirHeating<ResidentialDhDirectJouleTankCommonInput> |
    ResidentialDhAirToAirHeating<ResidentialDhThermodynamicWaterHeaterCommonInput>) & { readonly system: { readonly groupId: string; readonly kind: string;
    readonly usage: 'INDIVIDUAL_HOUSE' | 'COLLECTIVE_HOUSING' }; readonly numericalStartupSeeds: readonly S[] },
  boundary: { readonly kind: 'STATIONARY' } | { readonly kind: 'DECLARED_SENSITIVITY'; readonly state: S },
  ventilationDriver: DhVentilationDriver<S, V, R>,
  recording?: ComfortRecording,
  /** Adults per m² of the whole zone (Eqs. 32 to 36), when it has more groups than this one. */
  adultsOfZonePerM2?: number
) {
  const capturedManualLogInput = 'manualLogHeatingInstallation' in rawInput ? (() => {
    const installation = captureOwnedField<ManualLogComplementaryHeatingInstallation>(rawInput, 'manualLogHeatingInstallation', 'manualLogHeatingInstallation');
    const checkpoint = captureOwnedField<ManualLogHeatingCheckpoint>(rawInput, 'initialManualLogHeatingCheckpoint', 'initialManualLogHeatingCheckpoint');
    const emitter = captureOwnedField<ResidentialDhManualLogComplementaryAnnualInput['emitter']>(rawInput, 'emitter', 'emitter');
    const selected = Object.getOwnPropertyDescriptor(rawInput, 'directJouleTank')?.value !== undefined ? 'directJouleTank'
      : Object.getOwnPropertyDescriptor(rawInput, 'thermodynamicWaterHeater')?.value !== undefined ? 'thermodynamicWaterHeater' : 'domesticHotWater';
    const owned: Record<string, unknown> = {};
    const absentForeignOwners: string[] = [];
    for (const key of ['ecsEmitter', 'system', 'airInlets', 'numericalStartupSeeds', 'comfortEnhancement', selected]) {
      owned[key] = captureOwnedField(rawInput, key, key);
    }
    for (const key of ['heatingBackup', 'pelletHeatingInstallation', 'domesticHotWater', 'directJouleTank', 'thermodynamicWaterHeater', 'sharedHp', 'sharedSystem',
      'airToAirHeatPump', 'gasHeatingInstallation', 'sharedGasHeatingInstallation', 'standaloneGasHotWaterInstallation',
      'heatingInstallation', 'installedCooling', 'pairedJouleHeating', 'ceilingFan', 'ceilingFanEnsemble']) {
      if (key === selected) continue;
      const descriptor = Object.getOwnPropertyDescriptor(rawInput, key);
      if ((descriptor === undefined && key in rawInput) || (descriptor !== undefined &&
        (!descriptor.enumerable || !Object.hasOwn(descriptor, 'value') || descriptor.value !== undefined)))
        throw new Error(`${key} is an unselected manual log DH owner.`);
      if (descriptor !== undefined) absentForeignOwners.push(key);
    }
    const year = Object.getOwnPropertyDescriptor(rawInput, 'assessedVentilationYear');
    if ((year === undefined && 'assessedVentilationYear' in rawInput) || (year !== undefined &&
      (!year.enumerable || !Object.hasOwn(year, 'value')))) throw new Error('assessedVentilationYear requires own data.');
    if (year !== undefined && year.value !== undefined) owned.assessedVentilationYear = captureOwnData(year.value, 'assessedVentilationYear');
    const captured = { ...rawInput, ...owned, manualLogHeatingInstallation: installation, initialManualLogHeatingCheckpoint: checkpoint, emitter };
    for (const key of absentForeignOwners) Reflect.deleteProperty(captured, key);
    return captured;
  })() : undefined;
  const capturedPelletInput = 'pelletHeatingInstallation' in rawInput ? (() => {
    const installation = captureOwnedField<PelletComplementaryHeatingInstallation>(rawInput, 'pelletHeatingInstallation', 'pelletHeatingInstallation');
    const checkpoint = captureOwnedField<PelletHeatingCheckpoint>(rawInput, 'initialPelletHeatingCheckpoint', 'initialPelletHeatingCheckpoint');
    const emitter = captureOwnedField<ResidentialDhPelletComplementaryAnnualInput['emitter']>(rawInput, 'emitter', 'emitter');
    const selected = Object.getOwnPropertyDescriptor(rawInput, 'directJouleTank')?.value !== undefined ? 'directJouleTank'
      : Object.getOwnPropertyDescriptor(rawInput, 'thermodynamicWaterHeater')?.value !== undefined ? 'thermodynamicWaterHeater' : 'domesticHotWater';
    const owned: Record<string, unknown> = {};
    const absentForeignOwners: string[] = [];
    for (const key of ['ecsEmitter', 'system', 'airInlets', 'numericalStartupSeeds', 'comfortEnhancement', selected]) {
      owned[key] = captureOwnedField(rawInput, key, key);
    }
    for (const key of ['manualLogHeatingInstallation', 'domesticHotWater', 'directJouleTank', 'thermodynamicWaterHeater', 'sharedHp', 'sharedSystem',
      'airToAirHeatPump', 'gasHeatingInstallation', 'sharedGasHeatingInstallation', 'standaloneGasHotWaterInstallation',
      'heatingInstallation', 'installedCooling', 'pairedJouleHeating', 'ceilingFan', 'ceilingFanEnsemble']) {
      if (key === selected) continue;
      const descriptor = Object.getOwnPropertyDescriptor(rawInput, key);
      if ((descriptor === undefined && key in rawInput) || (descriptor !== undefined &&
        (!descriptor.enumerable || !Object.hasOwn(descriptor, 'value') || descriptor.value !== undefined)))
        throw new Error(`${key} is an unselected pellet DH owner.`);
      if (descriptor !== undefined) absentForeignOwners.push(key);
    }
    const year = Object.getOwnPropertyDescriptor(rawInput, 'assessedVentilationYear');
    if ((year === undefined && 'assessedVentilationYear' in rawInput) || (year !== undefined &&
      (!year.enumerable || !Object.hasOwn(year, 'value')))) throw new Error('assessedVentilationYear requires own data.');
    if (year !== undefined && year.value !== undefined) owned.assessedVentilationYear = captureOwnData(year.value, 'assessedVentilationYear');
    const captured = { ...rawInput, ...owned, pelletHeatingInstallation: installation, initialPelletHeatingCheckpoint: checkpoint, emitter };
    for (const key of absentForeignOwners) Reflect.deleteProperty(captured, key);
    return captured;
  })() : undefined;
  const standaloneGasInput = capturedPelletInput === undefined && 'standaloneGasHotWaterInstallation' in rawInput ? (() => {
    const installation = captureOwnedField<StandaloneGasHotWaterInstallation>(rawInput, 'standaloneGasHotWaterInstallation', 'standaloneGasHotWaterInstallation');
    const checkpoint = captureOwnedField<StandaloneGasDhHotWaterCheckpoint>(rawInput, 'initialStandaloneGasHotWaterCheckpoint', 'initialStandaloneGasHotWaterCheckpoint');
    return { ...rawInput, standaloneGasHotWaterInstallation: installation, initialStandaloneGasHotWaterCheckpoint: checkpoint };
  })() : undefined;
  const input = capturedManualLogInput !== undefined ? capturedManualLogInput : capturedPelletInput !== undefined ? capturedPelletInput : standaloneGasInput !== undefined ? standaloneGasInput : 'sharedGasHeatingInstallation' in rawInput ? (() => {
    const installation = captureOwnedField<SharedGasRadiatorHeatingInstallation>(rawInput, 'sharedGasHeatingInstallation', 'sharedGasHeatingInstallation');
    const checkpoint = captureOwnedField<SharedGasDhHeatingCheckpoint>(rawInput, 'initialSharedGasHeatingCheckpoint', 'initialSharedGasHeatingCheckpoint');
    return { ...rawInput, sharedGasHeatingInstallation: installation, initialSharedGasHeatingCheckpoint: checkpoint };
  })() : 'gasHeatingInstallation' in rawInput ? (() => {
    const installation = captureOwnedField<GasRadiatorHeatingInstallation>(rawInput, 'gasHeatingInstallation', 'gasHeatingInstallation');
    const checkpoint = captureOwnedField<GasDhHeatingCheckpoint>(rawInput, 'initialGasHeatingCheckpoint', 'initialGasHeatingCheckpoint');
    return { ...rawInput, gasHeatingInstallation: installation, initialGasHeatingCheckpoint: checkpoint };
  })() : rawInput;
  const { building: actualBuilding, system, inertia, comfortProfile } = input;
  const shared = 'sharedHp' in input;
  const heatingOnly = 'heatingInstallation' in input ? input : undefined;
  const gasInput = 'gasHeatingInstallation' in input ? input : undefined;
  const sharedGasInput = 'sharedGasHeatingInstallation' in input ? input : undefined;
  const manualLogInput = 'manualLogHeatingInstallation' in input ? input : undefined;
  const pelletInput = 'pelletHeatingInstallation' in input ? input : undefined;
  const directTank = 'directJouleTank' in input;
  const cetTank = 'thermodynamicWaterHeater' in input;
  const separateTank = directTank || cetTank;
  // REQ-083/084: the air/air generator and its air emitter are one installed family.
  const airToAirDeclaration = 'airToAirHeatPump' in input ? input.airToAirHeatPump : undefined;
  const airEmitter = input.emitter.kind === 'SINGLE_NON_DUCTED_AIR' || isAirUnitWithHeaters(input.emitter);
  const ensembleDeclaration = input.comfortEnhancement !== 'NONE' && isDhCeilingFanEnsemble(input.comfortEnhancement)
    ? input.comfortEnhancement : undefined;
  const singleFan = input.comfortEnhancement !== 'NONE' && !isDhCeilingFanEnsemble(input.comfortEnhancement)
    ? input.comfortEnhancement : undefined;
  if ((airToAirDeclaration !== undefined) !== airEmitter || (airEmitter && shared)) {
    throw new Error('Annual DH air emission requires exactly its installed air/air heat pump, and the heat pump its air emitter.');
  }
  if (directTank && cetTank) throw new Error('Annual DH admits one separate ECS tank: direct-Joule or thermodynamic water heater, not both.');
  if (input.weather?.scenario !== 'Th-D' || input.weather.data.data.length !== 8760 ||
      input.weather.coldWaterTemperatureSource !== 'EXPLICIT_HOURLY') {
    throw new Error('Annual DH requires a complete explicit Th-D year.');
  }
  if (actualBuilding.zones.length !== 1 || actualBuilding.zones[0].groups.length !== 1) {
    throw new Error('Annual DH currently supports exactly one residential zone and one thermal group.');
  }
  const actualZone = actualBuilding.zones[0];
  const group = actualZone.groups[0];
  // AMB-180: the equipment of a home serves one house or one flat. Stoves stay with houses.
  const oneHome = isOneHome(actualZone);
  const airOfUnit = takesAirOfUnit(comfortProfile);
  // AMB-402: also for a thermostat. A fully automatic control has a temperature of its own and does not read this limit.
  const density = usesDhRule(comfortProfile, 'AIR_DENSITY_WITHOUT_HUMIDITY') ? 'OWN_HYPOTHESIS:AIR_DENSITY_WITHOUT_HUMIDITY' : undefined;
  const fansAtSetpoint = usesDhRule(comfortProfile, 'FANS_AT_SETPOINT');
  if (isForOneHouse(comfortProfile)) {
    if (actualZone.usage !== UsageType.SINGLE_FAMILY_HOUSE || system.usage !== 'INDIVIDUAL_HOUSE') {
      throw new Error('A comfortProfile with vent-air or tank-room requires an individual house. Collective housing is unsupported.');
    }
    if (system.kind !== 'FIXED_RESIDENTIAL_SINGLE_FLOW_EXTRACTION' && system.kind !== 'FIXED_RESIDENTIAL_DOUBLE_FLOW') {
      throw new Error('A comfortProfile with vent-air requires fixed single-flow extraction or double flow. Assessed hygro is unsupported.');
    }
  }
  // AMB-106: fans in several rooms are admitted wherever a single fan is.
  if (ensembleDeclaration !== undefined && (manualLogInput !== undefined || pelletInput !== undefined))
    throw new Error('Fans in several rooms require a home without a log or pellet stove.');
  const circuitResolution = shared ? resolveSiteHeatingCircuit(input.hydraulic, actualBuilding.location, input.siteAltitude) : undefined;
  const installationResolution = heatingOnly === undefined ? undefined
    : resolveHeatingOnlyAirWaterInstallation(heatingOnly.heatingInstallation, actualBuilding.location, input.siteAltitude);
  const gasPrepared = gasInput === undefined ? undefined : prepareGasRadiatorHeating(gasInput.gasHeatingInstallation, group.id);
  if (gasInput !== undefined && (!(((!directTank && !cetTank) && !directTank && !cetTank && ('domesticHotWater' in gasInput ? gasInput.domesticHotWater.kind : undefined) === 'SINGLE_DWELLING_INSTANTANEOUS_JOULE') ||
        (directTank && directTank && !cetTank && (!('domesticHotWater' in gasInput) || gasInput.domesticHotWater === undefined)) ||
        (cetTank && cetTank && !directTank && (!('domesticHotWater' in gasInput) || gasInput.domesticHotWater === undefined))) || !oneHome || (actualZone.isCooled && input.installedCooling?.kind !== 'INDEPENDENT_COOLING_ONLY') ||
      !isInstalledVentilation(system) ||
      (input.installedCooling !== undefined && input.installedCooling.kind !== 'INDEPENDENT_COOLING_ONLY') ||
      !sameHeatingOnlyEmitterDeclaration(gasPrepared!.installation.emitter, input.emitter) ||
      gasInput.ecsEmitter?.generationId === gasPrepared!.boiler.generationId)) throw new Error('Gas radiator DH requires actual uncooled MI/fixed SF or DF or assessed hygro/actual independent instantaneous, storage or CET ECS and exact owned radiator installation.');
  const sharedGasPrepared = sharedGasInput === undefined ? undefined : prepareBoilersOfGroup(sharedGasInput.sharedGasHeatingInstallation, group.id, { taps: sharedGasInput.ecsEmitter, mode: 'TH_D' });
  // REQ-106: a cooled zone is admitted beside the combi boiler with its independent split only (disabled, §13.5.3.1).
  const independentGasCooling = actualZone.isCooled ? input.installedCooling?.kind === 'INDEPENDENT_COOLING_ONLY'
    : input.installedCooling === undefined;
  if (sharedGasInput !== undefined && (!oneHome || !independentGasCooling ||
      !isInstalledVentilation(system) ||
      !sameHeatingOnlyEmitterDeclaration(sharedGasPrepared!.installation.emitter, input.emitter) || sharedGasInput.domesticHotWater.kind !== 'SINGLE_DWELLING_INSTANTANEOUS_SHARED_GAS' ||
      sharedGasInput.ecsEmitter?.generationId !== sharedGasPrepared!.boiler.generationId)) throw new Error('Shared gas DH requires exact common boiler/radiator/instantaneous ECS ownership in a fixed-SF/DF or assessed-hygro MI group, uncooled or cooled by its independent split only.');
  const standaloneGasPrepared = standaloneGasInput === undefined ? undefined : prepareStandaloneGasHotWater(standaloneGasInput.standaloneGasHotWaterInstallation, group.id);
  if (standaloneGasInput !== undefined && (!oneHome || !independentGasCooling ||
      !isInstalledVentilation(system) || input.emitter.kind !== 'CONVENTIONAL_SINGLE_JOULE' ||
      standaloneGasInput.directJouleHeatingInstallation.generator.kind !== 'DIRECT_JOULE' || standaloneGasInput.directJouleHeatingInstallation.generator.service !== 'HEATING' ||
      !Number.isFinite(standaloneGasInput.directJouleHeatingInstallation.generator.nominalPower) || standaloneGasInput.directJouleHeatingInstallation.generator.nominalPower <= 0 ||
      typeof standaloneGasInput.directJouleHeatingInstallation.generator.generatorId !== 'string' || !standaloneGasInput.directJouleHeatingInstallation.generator.generatorId.trim() ||
      typeof standaloneGasInput.directJouleHeatingInstallation.generator.generationId !== 'string' || !standaloneGasInput.directJouleHeatingInstallation.generator.generationId.trim() ||
      standaloneGasInput.directJouleHeatingInstallation.generator.groupId !== group.id || standaloneGasInput.directJouleHeatingInstallation.generator.generatorId === standaloneGasPrepared!.waterHeater.generatorId ||
      standaloneGasInput.directJouleHeatingInstallation.generator.generationId === standaloneGasPrepared!.waterHeater.generationId ||
      standaloneGasInput.ecsEmitter.generationId !== standaloneGasPrepared!.waterHeater.generationId || standaloneGasInput.ecsEmitter.groupId !== group.id ||
      standaloneGasInput.domesticHotWater.kind !== 'SINGLE_DWELLING_INSTANTANEOUS_STANDALONE_GAS')) {
    throw new Error('Standalone gas DH requires its actual dedicated104 owner, independent Joule heating and fixed-SF/DF or assessed-hygro MI group, uncooled or cooled by its independent split only.');
  }
  // REQ-106: the split beside the combi boiler or the standalone gas ECS house owns its own generator and generation.
  if (sharedGasPrepared !== undefined) requireIndependentCoolerBesideGas(input, [sharedGasPrepared.boiler]);
  if (standaloneGasInput !== undefined && standaloneGasPrepared !== undefined) {
    requireIndependentCoolerBesideGas(input, [standaloneGasInput.directJouleHeatingInstallation.generator, standaloneGasPrepared.waterHeater]);
  }
  if ((gasInput !== undefined || sharedGasInput !== undefined || standaloneGasInput !== undefined) &&
      hasNoAirInlets(system) && input.airInlets !== 'NONE') {
    throw new Error('Gas Th-D double-flow requires explicit airInlets NONE, matching the paired Th-C installation.');
  }
  const standaloneGasEcsDemand = standaloneGasInput === undefined ? undefined : prepareDhMiEcsDemand(standaloneGasInput.ecsEmitter);
  const radiatorInstallation = sharedGasPrepared === undefined ? gasPrepared?.installation : sharedGasPrepared.installation;
  const sharedGasEcsDemand = sharedGasInput === undefined ? undefined : prepareDhMiEcsDemand(sharedGasInput.ecsEmitter, sharedGasPrepared!.mainOutlets);
  const manualLogPrepared = manualLogInput === undefined ? undefined : prepareManualLogComplementaryHeating(manualLogInput.manualLogHeatingInstallation, group.id, group.area);
  if (manualLogInput !== undefined && (actualZone.usage !== UsageType.SINGLE_FAMILY_HOUSE || actualZone.isCooled ||
      input.comfortEnhancement !== 'NONE' || input.installedCooling !== undefined || !directTank || cetTank ||
      JSON.stringify(manualLogPrepared!.installation.emitter) !== JSON.stringify(input.emitter) ||
      Object.values(manualLogPrepared!.installation.generators).some(owner => owner.generationId === manualLogInput.ecsEmitter.generationId)))
    throw new Error('Manual log DH requires its exact uncooled MI heating and independent electric tank.');
  const pelletPrepared = pelletInput === undefined ? undefined : preparePelletComplementaryHeating(pelletInput.pelletHeatingInstallation, group.id, group.area);
  if (pelletInput !== undefined && (actualZone.usage !== UsageType.SINGLE_FAMILY_HOUSE || actualZone.isCooled ||
      input.comfortEnhancement !== 'NONE' || input.installedCooling !== undefined ||
      JSON.stringify(pelletPrepared!.installation.emitter) !== JSON.stringify(input.emitter) ||
      !(((!directTank && !cetTank) && ('domesticHotWater' in pelletInput ? pelletInput.domesticHotWater.kind : undefined) === 'SINGLE_DWELLING_INSTANTANEOUS_JOULE') ||
        (directTank && 'directJouleTank' in pelletInput && pelletInput.directJouleTank !== undefined) ||
        (cetTank && 'thermodynamicWaterHeater' in pelletInput && pelletInput.thermodynamicWaterHeater !== undefined)) ||
      [pelletPrepared!.installation.generators.stove, pelletPrepared!.installation.generators.electricB, pelletPrepared!.installation.generators.electricBath,
        ...(pelletPrepared!.installation.generators.electricO === undefined ? [] : [pelletPrepared!.installation.generators.electricO])]
        .some(owner => owner.generationId === pelletInput.ecsEmitter.generationId)))
    throw new Error('Pellet DH requires exact owned uncooled MI heating, selected independent ECS and real SF/DF ventilation declarations.');
  const pairedEmitter = input.emitter.kind === 'ORDINARY_JOULE_AND_WALL_RADIANT_TOWEL' ? input.emitter : undefined;
  const pairedJouleHeating = 'pairedJouleHeating' in input ? input.pairedJouleHeating : undefined;
  if ((pairedEmitter !== undefined) !== (pairedJouleHeating !== undefined)) throw new Error('Th-D paired Joule requires exactly both actual generator declarations with the named emitter pair.');
  if (pairedEmitter !== undefined) {
    if (!pairedJouleHeating || !oneHome || actualZone.isCooled ||
        input.system.kind !== 'FIXED_RESIDENTIAL_SINGLE_FLOW_EXTRACTION' || input.comfortEnhancement !== 'NONE' ||
        !('domesticHotWater' in input) || input.domesticHotWater.kind !== 'SINGLE_DWELLING_INSTANTANEOUS_JOULE') {
      throw new Error('Th-D paired Joule scope is one uncooled MI, fixed SF, instantaneous ECS and no ceiling/local fan.');
    }
    requirePairedJouleHeatingInstallation(pairedEmitter, pairedJouleHeating, group.id, group.area);
  }

  // REQ-084: each indoor unit serves at most 100 m² (A 18754). Together they must cover the group.
  if (airEmitter) requireAirEmission(input.emitter as DhAirGroupEmitterInput, airToAirDeclaration!, { id: group.id, area: group.area,
    climateZone: actualBuilding.location.climateZone }, 'Th-D air emitter');
  const coolingContext = prepareDhCoolingContext(actualZone, group.id, input.installedCooling,
    input.comfortEnhancement !== 'NONE');
  // REQ-074: only the installed shared HP path may retain this reversible
  // cooling service. Its heating/ECS generator still executes in Th-D.
  if (!shared && input.installedCooling?.kind === 'REVERSIBLE_SHARED_AIR_WATER_HP_COOLING') {
    throw new Error('Reversible shared HP cooling requires the actual shared heating/ECS annual route.');
  }
  // REQ-090: the reversible air/air cooling link belongs to the executed air emitter's own machine,
  // and a reversible machine is only admitted with that link (its cooling is actual, then disabled).
  const reversibleAirToAir = airToAirDeclaration?.kind === 'AIR_OUTDOOR_RECYCLED_AIR_REVERSIBLE';
  if ((input.installedCooling?.kind === 'REVERSIBLE_AIR_TO_AIR_HP_COOLING') !== reversibleAirToAir) {
    throw new Error('Reversible air/air cooling requires the actual reversible air/air heat pump, and that machine its cooling link.');
  }
  if (reversibleAirToAir) {
    const installed = input.installedCooling;
    if (installed?.kind !== 'REVERSIBLE_AIR_TO_AIR_HP_COOLING' ||
        installed.generatorId !== airToAirDeclaration.generatorId ||
        installed.generationId !== airToAirDeclaration.generationId ||
        installed.groupId !== airToAirDeclaration.groupId) {
      throw new Error('Reversible air/air cooling must name the executed air/air heat pump generator, generation and group.');
    }
  }
  // REQ-105: an independent cooler owns a separate generator and generation.
  // Th-D retains the installation and disables operation (§13.5.3.1, REQ-050).
  const independentSharedCooling = shared && input.installedCooling?.kind === 'INDEPENDENT_COOLING_ONLY';
  if (independentSharedCooling && 'sharedHp' in input && input.installedCooling?.kind === 'INDEPENDENT_COOLING_ONLY') {
    const installed = input.installedCooling;
    if (!('generator' in installed)) throw new Error('installedCooling.generator requires the full independent mono-service cooler beside the shared heat pump.');
    const system = input.sharedHp;
    const backups = [system.storage.productionType !== 0 ? system.storage.backup.generatorId : undefined, system.heatingBackup?.generatorId];
    if (installed.generator.generatorId === system.heatPump.generatorId || installed.generator.generationId === system.heatPump.generationId ||
        backups.includes(installed.generator.generatorId)) {
      throw new Error('installedCooling.generator must own a generator and generation distinct from the shared heat pump and its Joule backups.');
    }
    // ✅ Annexe III §13.5.3.1 disables the independent split. The ordinary shared
    // heating check below retains the installed hydronic floor or radiators.
  }
  if (shared && input.installedCooling !== undefined && !independentSharedCooling) {
    const installed = input.installedCooling;
    const system = 'sharedHp' in input ? input.sharedHp : undefined;
    if (installed.kind !== 'REVERSIBLE_SHARED_AIR_WATER_HP_COOLING' ||
        installed.generatorId !== system?.heatPump?.generatorId ||
        installed.generationId !== system?.heatPump?.generationId ||
        installed.groupId !== system?.heatPump?.groupId ||
        installed.generatorId !== system?.storage?.generatorId ||
        installed.generationId !== system?.storage?.generationId ||
        installed.storageAssemblyId !== system?.storage?.assemblyId) {
      throw new Error('Reversible cooling must belong to the executed shared heating/ECS generator and tank assembly.');
    }
    // REQ-096 scope: the REQ-074 link's floor also cools; radiators are admitted on the double-service house only.
    if ('emitter' in input && ['SINGLE_HYDRONIC_RADIATOR', 'HYDRONIC_RADIATORS_AND_ELECTRIC_EMITTER'].includes(input.emitter.kind)) {
      throw new Error('Reversible shared cooling is admitted with its floor only; radiators (REQ-096) serve the double-service house.');
    }
  }
  if (shared && input.installedCooling !== undefined && !independentSharedCooling && 'sharedHp' in input && input.sharedHp.storage.productionType !== 0) {
    throw new Error('REQ-094 integrated tank backup is admitted on the double-service route only.');
  }
  // REQ-093: Joule heating backup requires a double-service heat pump.
  if (shared && input.installedCooling !== undefined && !independentSharedCooling && 'sharedHp' in input && input.sharedHp.heatingBackup !== undefined) {
    throw new Error('The Joule heating backup (REQ-093) is admitted on the heating-only double-service shared route only; ' +
      'the reversible triple-service route (REQ-074) excludes this backup.');
  }
  // REQ-050: retain caller installation; every downstream consumer sees the
  // explicit §13.5 non-cooled context, without mutating the actual building.
  // These interface properties may be prototype getters (ZoneImpl/BuildingImpl),
  // so object spread alone would drop the actual area/volume values.
  const zone = { ...actualZone, area: actualZone.area, volume: actualZone.volume,
    isCooled: coolingContext.effective.isCooled };
  const building = { ...actualBuilding, heatedFloorArea: actualBuilding.heatedFloorArea,
    usefulFloorArea: actualBuilding.usefulFloorArea, zones: [zone] };
  const collective = zone.usage === UsageType.COLLECTIVE_HOUSING;
  requireResidentialDuctReferenceSurface(system, { partId: actualBuilding.id, declaration: actualBuilding.regulatoryReferenceSurface });
  if ((!collective && zone.usage !== UsageType.SINGLE_FAMILY_HOUSE) || !zone.isHeated || zone.isCooled ||
      !zone.dwellingInfo || (!collective && zone.dwellingInfo.numberOfDwellings !== 1) || system.groupId !== group.id ||
      (!shared && !separateTank && input.domesticHotWater?.groupId !== group.id)) {
    throw new Error('Annual DH requires explicitly authored heated residential dwellings and matching actual ventilation system.');
  }
  const instantaneousLength = !shared && !separateTank
    ? resolveEcsHeatedPipeLength(input.domesticHotWater, { group, usage: actualZone.usage }, input.ecsEmitter) : undefined;
  const instantaneousPipes = instantaneousLength === undefined ? undefined : prepareInstantaneousPipes(instantaneousLength.secondary);
  const usage = collective ? 'COLLECTIVE_HOUSING' : 'INDIVIDUAL_HOUSE';
  if (system.usage !== usage || (input.airInlets !== 'NONE' && input.airInlets?.usage !== usage)) {
    throw new Error('Annual DH zone, ventilation system and inlet usage must agree.');
  }
  if (input.comfortEnhancement !== 'NONE' && input.comfortEnhancement?.usage !== usage) {
    throw new Error('Annual DH zone and ceiling-fan usage must agree.');
  }
  const ecsKind = standaloneGasInput !== undefined ? 'SINGLE_DWELLING_INSTANTANEOUS_STANDALONE_GAS' : sharedGasInput !== undefined ? 'SINGLE_DWELLING_INSTANTANEOUS_SHARED_GAS' : collective && !(oneHome && 'domesticHotWater' in input && input.domesticHotWater?.kind === 'SINGLE_DWELLING_INSTANTANEOUS_JOULE') ? 'COLLECTIVE_IDENTICAL_NETWORKS_INSTANTANEOUS_JOULE' : 'SINGLE_DWELLING_INSTANTANEOUS_JOULE';
  if (!shared && !separateTank && input.domesticHotWater.kind !== ecsKind) {
    throw new Error('Annual DH requires the ECS topology for its actual residential usage.');
  }
  if (shared && (!oneHome ||
      !input.sharedHp || input.sharedHp.storage?.groupId !== group.id || input.sharedHp.emitter?.groupArea !== group.area ||
      (input.emitter.kind === 'HYDRONIC_RADIATORS_AND_ELECTRIC_EMITTER' && input.emitter.groupId !== group.id) ||
      !['SINGLE_HYDRONIC_UNDERFLOOR', 'SINGLE_HYDRONIC_RADIATOR', 'HYDRONIC_RADIATORS_AND_ELECTRIC_EMITTER'].includes(input.emitter.kind))) {
    throw new Error('Shared HP Th-D requires one effectively noncooled house or flat, matching actual hydronic (floor or radiator) and ECS group.');
  }
  const sharedAssembly = shared ? prepareHeatPumpsOfGroup(input.sharedHp, { group, usage: actualZone.usage },
      { groupId: group.id, generationId: circuitResolution!.circuit.generationId, emitter: hydronicMember(input.emitter), hydraulic: circuitResolution!.circuit }, undefined, { location: actualBuilding.location, altitude: input.siteAltitude }) : undefined;
  // REQ-083/088/089: two independent machines retain their installed products; §13.5 disables only cooling.
  const independentAirCooling = airToAirDeclaration?.kind === 'AIR_OUTDOOR_RECYCLED_AIR_HEATING' &&
    airEmitter && coolingContext.actual.installation?.kind === 'INDEPENDENT_COOLING_ONLY';
  if (independentAirCooling) {
    const installed = coolingContext.actual.installation;
    if (installed?.kind !== 'INDEPENDENT_COOLING_ONLY' || !('generator' in installed) || installed.generator === undefined || installed.generator.generatorId === airToAirDeclaration.generatorId ||
        installed.generator.generationId === airToAirDeclaration.generationId) throw new Error('Independent cooler must own a distinct generator and generation from the air/air heater.');
  }
  if (airToAirDeclaration !== undefined && (!oneHome || (input.installedCooling !== undefined && !reversibleAirToAir && !independentAirCooling) ||
      airToAirDeclaration.groupId !== group.id)) {
    throw new Error('Air/air heat pump Th-D requires one house or flat whose group owns the heat pump; cooling must be its own reversible machine or a genuinely independent mono-service split.');
  }
  const airToAir = airToAirDeclaration === undefined ? undefined
    : airToAirDeclaration.kind === 'AIR_OUTDOOR_RECYCLED_AIR_REVERSIBLE' ? prepareAirToAirReversible(airToAirDeclaration)
      : prepareAirToAirHeatPump(airToAirDeclaration);
  // REQ-050/076/082: §13.5.1 keeps actual inputs; §13.5.3.1 disables the independent cooler,
  // leaving the conventional Joule emitter and separate ECS tank unchanged. Cooling context has
  // already validated the actual owned link and its explicit absence of live dependencies.
  const independentJouleCooling = input.emitter.kind === 'CONVENTIONAL_SINGLE_JOULE' &&
    coolingContext.actual.installation?.kind === 'INDEPENDENT_COOLING_ONLY';
  // REQ-050/076/082/098: the admitted independent radiator/cooler keeps its actual separate tank
  // after the prescribed D reset; this predicate admits only the independent radiator families, never floor/shared cooling.
  const independentRadiatorCooling = (heatingOnly !== undefined || gasInput !== undefined) && input.emitter.kind === 'SINGLE_HYDRONIC_RADIATOR' &&
    (gasInput !== undefined || (heatingOnly !== undefined && ((directTank && directTank && !cetTank) ||
      (cetTank && cetTank && !directTank)))) &&
    coolingContext.actual.isCooled && coolingContext.effective.isCooled === false &&
    coolingContext.effective.airConditioning === 'DISABLED' &&
    coolingContext.actual.installation?.kind === 'INDEPENDENT_COOLING_ONLY' && 'generator' in coolingContext.actual.installation;
  if (directTank && (!oneHome || (input.installedCooling !== undefined && !reversibleAirToAir && !independentJouleCooling && !independentAirCooling && !independentRadiatorCooling) ||
      (input.emitter.kind !== 'CONVENTIONAL_SINGLE_JOULE' && !airEmitter && heatingOnly === undefined && gasPrepared === undefined && manualLogPrepared === undefined && pelletPrepared === undefined) ||
      input.directJouleTank.emitter?.groupArea !== group.area)) {
    throw new Error('Direct Joule tank Th-D requires one house or flat, uncooled, cooled by its own reversible air/air split, or conventional Joule with independent disabled cooling, and a matching actual group.');
  }
  const directAssembly = directTank ? prepareDhDirectJouleTankHour(input.directJouleTank, { group, usage: actualZone.usage }) : undefined;
  const cooledByOwnPump = heatingOnly !== undefined && input.installedCooling?.kind === 'REVERSIBLE_AIR_WATER_HP_COOLING';
  if (cetTank && (!oneHome || (input.installedCooling !== undefined && !cooledByOwnPump && !reversibleAirToAir && !independentJouleCooling && !independentAirCooling && !independentRadiatorCooling) ||
      (input.emitter.kind !== 'CONVENTIONAL_SINGLE_JOULE' && !airEmitter && heatingOnly === undefined && gasPrepared === undefined && manualLogPrepared === undefined && pelletPrepared === undefined) ||
      input.thermodynamicWaterHeater.emitter?.groupArea !== group.area)) {
    throw new Error('Thermodynamic water heater Th-D requires one house or flat, uncooled, cooled by its own reversible air/air split, or conventional Joule with independent disabled cooling, and a matching actual group.');
  }
  if (heatingOnly !== undefined) {
    const actual = installationResolution!.installation;
    const machine = prepareHeatingOnlyAirWaterInstallation(actual, group.id);
    const floor = heatingOnly.emitter.kind === 'SINGLE_HYDRONIC_UNDERFLOOR';
    const radiatorStorage = directTank;
    const radiatorCet = cetTank;
    const ecs = directTank ? input.directJouleTank : cetTank ? input.thermodynamicWaterHeater : undefined;
    const cooledFloor = floor && floorCooledBy(machine, actual.cooling !== undefined, input.installedCooling);
    const independentCooling = independentRadiatorCooling || cooledFloor;
    if ((!floor && !radiatorStorage && !radiatorCet) || !oneHome || actualZone.isCooled !== independentCooling ||
        (input.installedCooling !== undefined && !independentCooling) || (floor && input.comfortEnhancement !== 'NONE') ||
        (floor ? input.emitter.kind !== 'SINGLE_HYDRONIC_UNDERFLOOR' || !cetTank || directTank
          : input.emitter.kind !== 'SINGLE_HYDRONIC_RADIATOR' || (radiatorStorage ? !directTank || cetTank : !cetTank || directTank)) ||
        ecs === undefined || !sameHeatingOnlyEmitterDeclaration(actual.emitter, input.emitter) ||
        machine.generatorId === ecs.generator.generatorId || machine.generationId === ecs.generator.generationId ||
        (cetTank && input.thermodynamicWaterHeater.backup !== 'NONE' && machine.generatorId === input.thermodynamicWaterHeater.backup.generatorId)) {
      throw new Error('Heating-only hydronic DH requires its exact selected emitter/network and independent electric-storage or CET owners.');
    }
    const heatingBackup = captureHeatingOnlyRadiatorBackup(heatingOnly, !floor, 'heatingBackup');
    if (ecs !== undefined) requireHeatingOnlyRadiatorBackup(heatingBackup, machine, ecs, 'heatingBackup');
  }
  const airOfHeatPump = prepareAirOfHeatPump(shared ? input.sharedHp : undefined, input.system as DhInstalledVentilation);
  const extractedAirOf = prepareExtractedAirOf(cetTank ? input.thermodynamicWaterHeater : undefined, input.system as DhInstalledVentilation);
  const airOfTankPump = prepareAirOfTankPump(sharedGasInput?.sharedGasHeatingInstallation.tank?.heatPump, input.system as DhInstalledVentilation);
  const cetAssembly = cetTank ? prepareWaterHeatersHour(
    input.thermodynamicWaterHeater, 'TH_D', { group, usage: actualZone.usage },
    { room20C: usesDhRule(comfortProfile, 'TANK_ROOM_20C') }
  ) : undefined;
  if (manualLogPrepared !== undefined && directTank) {
    if (!sameHeatingOnlyEmitterDeclaration(input.directJouleTank.emitter, manualLogInput!.ecsEmitter) ||
        Object.values(manualLogPrepared.installation.generators).some(owner =>
          owner.generatorId === input.directJouleTank.generator.generatorId || owner.generationId === input.directJouleTank.generator.generationId))
      throw new Error('Every manual log heating owner must remain independent of the selected tank.');
  }
  if (pelletPrepared !== undefined) {
    const ecs = directTank ? input.directJouleTank : cetTank ? input.thermodynamicWaterHeater : undefined;
    if (ecs !== undefined) {
      const owners = [pelletPrepared.installation.generators.stove, pelletPrepared.installation.generators.electricB,
        pelletPrepared.installation.generators.electricBath,
        ...(pelletPrepared.installation.generators.electricO === undefined ? [] : [pelletPrepared.installation.generators.electricO])];
      if (!sameHeatingOnlyEmitterDeclaration(ecs.emitter, pelletInput!.ecsEmitter) || owners.some(owner =>
        owner.generatorId === ecs.generator.generatorId || owner.generationId === ecs.generator.generationId ||
        (cetTank && input.thermodynamicWaterHeater.backup !== 'NONE' && owner.generatorId === input.thermodynamicWaterHeater.backup.generatorId))) {
        throw new Error('Every actual pellet heating owner must remain independent of the selected ECS base and backup, with its matching ECS emitter.');
      }
    }
  }

  if (gasPrepared !== undefined) {
    const ecs = directTank ? input.directJouleTank : cetTank ? input.thermodynamicWaterHeater : undefined;
    if (ecs !== undefined && (ecs.generator.generatorId === gasPrepared.boiler.generatorId ||
        ecs.generator.generationId === gasPrepared.boiler.generationId || !sameHeatingOnlyEmitterDeclaration(ecs.emitter, gasInput!.ecsEmitter) ||
        (cetTank && input.thermodynamicWaterHeater.tank.productionType === 1 && input.thermodynamicWaterHeater.backup !== 'NONE' &&
          input.thermodynamicWaterHeater.backup.generatorId === gasPrepared.boiler.generatorId))) {
      throw new Error('Gas heating and its separate ECS tank/base/backup require distinct actual generation owners and the same ECS emitter.');
    }
  }
  if (shared && !isInstalledVentilation(system)) {
    throw new Error('Shared HP Th-D requires actual fixed SF/DF or assessed-hygro extraction.');
  }
  // The reversible triple-service model excludes double flow. This is a
  // model limitation, as REQ-074 imposes no ventilation rule. An independent
  // cooler is disabled in Th-D (§13.5.3.1, REQ-105), so the double-service
  // pump can still use double flow.
  if (shared && blowsAirIn(input.system) && input.installedCooling?.kind === 'REVERSIBLE_SHARED_AIR_WATER_HP_COOLING') {
    throw new Error('Shared HP double-flow is admitted on the double-service route only, not beside the reversible triple-service link.');
  }
  if (shared || separateTank || gasInput !== undefined || sharedGasInput !== undefined || standaloneGasInput !== undefined) {
    const sharedSystem = input.system;
    const year = 'assessedVentilationYear' in input ? input.assessedVentilationYear : undefined;
    if (sharedSystem.kind === 'ASSESSED_HYGRO_RESIDENTIAL_SINGLE_FLOW_EXTRACTION') {
      if (!('extract' in sharedSystem)) throw new Error('Assessed-hygro DH requires actual extraction assessment.');
      const assessment = sharedSystem.extract.assessment;
      if (!assessment?.id?.trim() || !year || year.assessmentId !== assessment.id ||
          year.applicability !== 'FULL_EVALUATED_YEAR' || !year.applicabilityReference?.trim() ||
          !year.fanPowerReference?.trim() || !assessment.inletCharacteristicReference?.trim() ||
          year.inletCharacteristicReference !== assessment.inletCharacteristicReference ||
          year.inletTopology !== (input.airInlets === 'NONE' ? 'NONE' : input.airInlets?.kind)) {
        throw new Error('Gas or stored-ECS Th-D assessed hygro requires one matching installed inlet/fan assessment for the full 8760-hour year.');
      }
    } else if (year !== undefined) {
      throw new Error('Fixed-flow gas or stored-ECS Th-D cannot claim an assessed-hygro ventilation year.');
    }
  }
  if (collective) {
    // REQ-056: source Eqs33–42 aggregate actual dwellings into the sole group.
    requireCollectiveDwellingAreaFraction(zone);
    if (zone.area !== group.area) throw new Error('Collective annual DH requires zone area equal to its sole group area.');
    if (!isInstalledVentilation(system) ||
        zone.isCooled !== false) {
      throw new Error('Collective annual DH requires actual fixed/assessed SF or declared-duct DF, effective non-cooled Th-D context and supported residential bay controls.');
    }
  }
  for (const bay of building.envelope.windows) {
    const venetian = bay.pmType === 'store_venitien';
    if (bay.hasSecondPM === true ||
        (bay.pmType !== undefined && (bay.hasSecondPM !== false ||
          (venetian ? !isSupportedVenetian(bay, building, 'manualVenetianOpticsThD')
            : !isSupportedShutter(bay))))) {
      throw new Error(venetian
        ? `Annual DH protected bay '${bay.id}' requires a Venetian blind with a complete control on a vertical window to the outside air, its factors for Th-D and explicit no PM2.`
        : `Annual DH protected bay '${bay.id}' requires one completely declared volet or roller blind, and explicit no PM2.`);
    }
  }
  // REQ-055/078: bounded shared composition reuses the same native DAY law and first-OFF heat lag.
  if (shared && singleFan !== undefined &&
      (singleFan.count !== 1 || singleFan.period !== 'DAY')) {
    throw new Error('Shared HP ceiling-fan composition requires one complete explicitly declared DAY fan.');
  }
  const fan = singleFan === undefined ? undefined : (() => {
    if (!ceilingFanEligibleInMode('Th-D', coolingContext.effective.isCooled)) {
      throw new Error('DH ceiling fan requires the effective non-cooled calculation context.');
    }
    if (coolingContext.actual.isCooled && (singleFan.count !== 1 || singleFan.period !== 'DAY')) {
      throw new Error('Actual AC plus fan composition currently requires one explicitly declared DAY fan.');
    }
    return prepareDhCeilingFan(singleFan, {
      groupId: group.id, area: group.area, volume: group.volume, airConditioned: coolingContext.effective.isCooled,
    });
  })();
  const fanEnsemble = ensembleDeclaration === undefined ? undefined : prepareDhCeilingFanEnsemble(ensembleDeclaration, {
    groupId: group.id, area: group.area, volume: group.volume, airConditioned: coolingContext.effective.isCooled });
  const hasManualShutters = building.envelope.windows.some(bay => bay.pmType !== undefined);
  const openingGroup = prepareDhBayOpenings(building, input.bayOpenings, comfortProfile === undefined ? undefined
    : { ...windowHypotheses(usesDhRule(comfortProfile, 'WINDOWS_AT_SETPOINT'), id => usesDhRule(comfortProfile, id)),
      ...openingHypotheses(id => usesDhRule(comfortProfile, id)) });
  const needsOperativePredecessor = hasManualShutters || openingGroup !== undefined || fan !== undefined || fanEnsemble !== undefined;
  const resolvedInertia = resolveDhGroupInertia(inertia);
  const groupDaily = resolveGroupDailyInertia(group);
  const declaredDaily = resolveGroupDailyInertia({ ...inertia.daily, id: group.id });
  // §5.21.3.3 admits custom class 0. The solar and thermal paths must consume
  // the same authored pair, not merely the same selector or heat capacity.
  if (inertia.area !== group.area || inertia.daily.inertiaClass !== group.inertiaClass ||
      declaredDaily.amqSurf !== groupDaily.amqSurf || declaredDaily.cmqSurf !== groupDaily.cmqSurf) {
    throw new Error('Annual DH requires matching group area and daily inertia declarations (class, Amq_surf and Cmq_surf).');
  }
  // AMB-047: prescribed extra-node starts are NOT stationary unknowns. They
  // remain fixed during all startup trials and advance once in the real year.
  const initialAdditional = (parameters: DhAdditionalInertiaParameters,
    kind: DhAdditionalInertiaKind): DhAdditionalInertiaStepInput =>
    parameters.capacityDifference === 0 && parameters.conductanceDifference === 0
      ? { kind: 'INACTIVE' }
      : { kind: 'ACTIVE', previousTemperature: DH_ADDITIONAL_INERTIA_INITIAL_TEMPERATURE,
        historyMean: initialDhAdditionalInertiaHistoryMean(kind) };
  const firstAdditional = { sequential: initialAdditional(resolvedInertia.sequential, 'sequential'),
    annual: initialAdditional(resolvedInertia.annual, 'annual') };
  const weather = input.weather.data;
  const controls = prepareResidentialDhHourlyControls({
    mode: SimulationMode.TH_D, weather, temperatureBasis: 'SITE_CORRECTED',
    zone, groupId: group.id,
  });
  const season = new SeasonAuthorizationThD({ topology: shared || heatingOnly !== undefined
    ? 'ISOLATED_SHARED_HP_HYDRONIC_GROUP' : 'ISOLATED_DIRECT_ELECTRIC_GROUP',
    areaM2: group.area, nbHOccRef: controls.nbHOccRef, hourlyControls: controls.hourlyControls,
    runningMeanC: runningMeanByDay(weather.data.map<number>(row => row.temperature), 0),
    seasonHour: dhSeasonHour(comfortProfile) });
  const integrator = new ModuleIntegrator(building, weather, undefined, CalculationMode.TH_D, comfortProfile, undefined, adultsOfZonePerM2);
  const geometry = prepareInfiltrationGeometry(building, input.windExposure,
    usesDhRule(comfortProfile, 'AIR_BETWEEN_STOREYS') ? 'OWN_HYPOTHESIS:AIR_BETWEEN_STOREYS' : undefined,
    usesDhRule(comfortProfile, 'ROOF_BY_SLOPE') ? 'OWN_HYPOTHESIS:ROOF_BY_SLOPE' : undefined).get(group.id);
  if (!geometry) throw new Error('Annual DH requires its own group infiltration geometry.');
  let airInlets: ZoneAirflowInput['airInlets'];
  if (input.airInlets === 'NONE') airInlets = 'none';
  else {
    const zoneHeight = zone.infiltrationGeometry === undefined ? group.height : zone.infiltrationGeometry.hZone;
    if (zoneHeight === undefined) throw new Error('Annual DH air inlets require the authored zone height.');
    airInlets = { ...input.airInlets, zoneHeight };
    validateExteriorAirInlets(airInlets);
    if (airInlets.groupId !== group.id) throw new Error('Annual DH air inlets must belong to the thermal group.');
  }
  const components = integrator.hasSolarizedBuffers() ? integrator.solarizedEnvelopeComponents(group.id) : buildGroupEnvelopeTransmission(building.envelope, group.id, new Set([group.id]), building.id);
  const transmission = HeatTransferCalculator.calculateExternalHeatTransfer(components);
  const initialMassSource = HeatTransferCalculator.calculateExteriorMassSource(
    wattsPerKelvin(transmission.HTH_k + transmission.HTH_pt), resolvedInertia.Hgmqs);
  const occupancyDensity = adultsOfZonePerM2 ?? OccupancyCalculator.calculateDensity(zone.usage, zone.area,
    zone.dwellingInfo.averageDwellingArea, zone.dwellingInfo.numberOfDwellings, zone.groups.length);
  const schedule = new ResidentialSchedule();

  const inLedger = (iteration: number) => recording?.ledger?.selects(iteration) === true;

  // Solar/lighting/scenario forcing is prepared ONCE per physical hour. Startup
  // evaluations never advance these producers or the source's season histories.
  const prepareHour = function* (iteration: number, previousDayMaxOperativeC: Celsius, previous?: { readonly airC: number; readonly operativeC: number }) {
    const climate = weather.getHour(iteration);
    const coldWaterTemperature = requireHourlyColdWaterTemperature(climate, 'Th-D ECS');
    const control = controls.hourlyControls[iteration];
    const authorization = season.getAuthorization();
    const saisonGpm = saisonGpmFromSeasonType(authorization.seasonType);
    if (hasManualShutters) integrator.setDhPrevDayMaxOperative(iteration + 1,
      new Map([[group.id, previousDayMaxOperativeC]]));
    if (previous !== undefined) integrator.setPrevHourOperative(new Map([[group.id, previous.operativeC]]));
    if (integrator.hasSolarizedBuffers()) {
      const startupOperative = integrator.solarizedStartupOperative(group.id);
      if (iteration === 0 && startupOperative === undefined || iteration > 0 && previous === undefined) throw new Error('Th-D buffer requires its own startup or actual previous operative endpoint.');
      integrator.prepareSolarizedBufferHour(iteration, climate, yield* groupsAroundSpaces({ groupId: group.id, previousEndHour: iteration,
        previousAirTemperatureC: iteration === 0 ? 19 : previous!.airC,
        previousOperativeTemperatureC: iteration === 0 ? startupOperative! : previous!.operativeC,
        occupied: control.zoneOccupied, residentialOrAccommodation: true,
        heatingAuthorized: authorization.heatingAuthorized, coolingAuthorized: authorization.coolingAuthorized }, integrator.sharesSolarizedBuffers()));
    }
    const currentTransmission = integrator.hasSolarizedBuffers() ? HeatTransferCalculator.calculateExternalHeatTransfer(integrator.solarizedEnvelopeComponents(group.id)) : transmission;
    const massSource = integrator.hasSolarizedBuffers() ? HeatTransferCalculator.calculateExteriorMassSource(wattsPerKelvin(currentTransmission.HTH_k + currentTransmission.HTH_pt), resolvedInertia.Hgmqs) : initialMassSource;
    const solar = integrator.calculateSolarGains(iteration, climate, new Map([[group.id, saisonGpm]]), {
      endHour: iteration + 1, adaptiveComfortPeriod: control.adaptivePeriod,
      rollingOutdoorTemperature: control.rollingOutdoorTemperatureKelvin,
    }, { observeBays: recording?.observeBays?.(iteration) === true || inLedger(iteration) }).byGroup.get(group.id);
    const internal = integrator.calculateInternalGains(iteration).byGroup.get(group.id);
    if (!solar || !internal) throw new Error(`Missing genuine DH gains at hour ${iteration + 1}.`);
    const glazingOverride = integrator.getHgesOverrideForGroup(group.id);
    const Hges = glazingOverride === undefined ? currentTransmission.HTH_b : glazingOverride;
    const context = `DH group '${group.id}', hour ${iteration + 1}`;
    const routing = { groupAreaRatio: 1,
      ...deriveInternalGainRoutingGeometry(solar.glazingArea, resolvedInertia.Hgis, resolvedInertia.Hgmqs, context),
      eq361SurfaceLossFactor: calculateEq361SurfaceLossFactor(solar.glazingArea, Hges, context), context };
    const routed = routeInternalRadiativeGains({ ...routing, radiativeZonePower: internal.radiative });
    // Eqs346–350 are linear. Secondary pipe recovery is signed (Eq1732),
    // whereas the ordinary internal-production helper requires nonnegative W.
    // A unit source gives the same routing coefficients without clipping or
    // widening that helper's physical input contract.
    const recoveryRouting = routeInternalRadiativeGains({ ...routing, radiativeZonePower: watts(1) });
    const time = scenarioTime(iteration);
    // ✅ §4.1 Eq40 / habitation scenario: 55g/h per awake equivalent occupant.
    // §8.3.3.1 excludes direct kitchen/WC extraction from group process gains.
    const moistureKgPerS = occupancyDensity * zone.area *
      schedule.getSchedule(time.dayOfYear, time.hourOfDay).occupancyRate * .055 / 3600;
    return { iteration, climate, coldWaterTemperature, control, legalHour: time.hourOfDay, solar, internal, routed, recoveryRouting, Hges, ...massSource, moistureKgPerS,
      shutterControl: { previousDayMaxOperativeC, saisonGpm },
      waterDraw: getResidentialDhWaterDraw(iteration, coldWaterTemperature, zone.usage),
      heatingAuthorized: authorization.heatingAuthorized };
  };
  type Forcing = HourOf<typeof prepareHour> & { openingExchange: DhBayOpeningExchange | undefined };
  /** The first half of an hour: the air that the ventilation moves, and what the balance of the zone needs to know. */
  const ventilate = (forcing: Forcing, previous: S) => {
    const hour = forcing.iteration + 1;
    const externalAir = createWeatherExternalAirState(forcing.climate, density);
    const previousAir = createBbioInternalAirState(kelvinToCelsius(previous.air), bbioCalculatedWater(previous.groupHumidity), density);
    const ventilation = ventilationDriver.calculate({ hour, groupId: group.id, externalAir,
      previousGroup: { endHour: hour - 1, air: previousAir },
      heatingAuthorized: forcing.heatingAuthorized }, previous);
    // Keep the actual volumes, thermal state and water history in every pressure solve,
    // including the stationary first-hour trials.
    const comparisonMassFlows = airOfUnit
      ? ventilationDriver.comparisonMassFlows('OWN_HYPOTHESIS:VENT_AIR', ventilation, previousAir) : undefined;
    const zoneAir: ZoneAirflowInput = { solvePurpose: 'INSTALLED_C_D', zoneId: zone.id, hour, hall: 'fictitious', airInlets,
      siteAltitude: input.siteAltitude, floorAboveGround: input.floorAboveGround, externalAir,
      windSpeed: metersPerSecond(CVENT_LOCAL_WIND_CORRECTION * forcing.climate.windSpeed),
      groups: [{ geometry, previous: { groupId: group.id, endHour: hour - 1, air: previousAir },
        mechanical: ventilation.pressureMechanical }] };
    return { hour, externalAir, previousAir, ventilation, request: { zone: zoneAir, comparisonMassFlows } satisfies AirBalanceRequest };
  };
  /** The second half, from the balance of air on. */
  const advance = function* (forcing: Forcing, previous: S,
    { hour, externalAir, previousAir, ventilation }: ReturnType<typeof ventilate>, { pressure, fromGroups }: AirOfHour,
    recoveredHeat: DhRecoveredWaterHeat, previousWaterDraw: boolean,
    additional: { sequential: DhAdditionalInertiaStepInput; annual: DhAdditionalInertiaStepInput },
    ceilingFanHeat: Watts | undefined, sharedPrevious: SharedHpDhCheckpoint | undefined,
    directPrevious: DhDirectJouleTankCheckpoint | undefined, cetPrevious: IndirectHpStorageCheckpoint | undefined,
    heatingOnlyPrevious: HeatingOnlyAirWaterThDFloorPredecessor | undefined, gasPrevious: GasDhHeatingCheckpoint | undefined, sharedGasPrevious: SharedGasDhHeatingCheckpoint & PlantMemory | undefined, standaloneGasPrevious: StandaloneGasDhHotWaterCheckpoint | undefined, pelletPrevious: PelletHeatingCheckpoint | undefined, manualLogPrevious: ManualLogHeatingCheckpoint | undefined, executeFiniteGeneration: boolean) {
    const flow = pressure.groups[0];
    const inlets = [
      ...ventilationDriver.supplyInlets(ventilation, flow.supplyMassFlow),
      ...flow.components.filter(part => part.massFlow > 0).map(part => ({
        id: part.id, path: 'infiltration' as const, massFlowKgPerS: part.massFlow, air: externalAir,
      })),
      // §5.6 Eqs171/173: direct-exterior passive streams bypass the DF exchanger.
      ...flow.passiveInlets.filter(part => part.massFlow > 0).map(part => ({
        id: `passive-${part.id}`, path: 'air-inlets' as const, massFlowKgPerS: part.massFlow, air: externalAir,
      })),
      // REQ-027 §5.13.1 excludes opening from pressure equilibrium. Eqs255–256
      // supply a separate exterior stream; actual humidity still enters both
      // sensible capacity and Eq829, despite Eq255's dry19°C density convention.
      ...(forcing.openingExchange === undefined ? [] : [{ id: 'manual-bay-opening', path: 'window-airing' as const,
        massFlowKgPerS: forcing.openingExchange.massFlowKgPerS, air: externalAir }]),
      // Eqs. 130 and 174: air of other groups of the zone, through the Hall.
      ...(fromGroups ?? []).map(entering => ({ ...entering, path: 'other-groups' as const })),
    ];
    // The Hall of a single group has no physical exchange. Keep the unallocated pressure
    // root residual visible; never invent a donor or turn it into an inlet.
    let heatCapacityFlow = 0;
    let enteringAirCorrectionW = 0;
    for (const inlet of inlets) {
      const capacity = inlet.massFlowKgPerS * (VENTILATION_CONSTANTS.AIR_SPECIFIC_HEAT +
        VENTILATION_CONSTANTS.WATER_VAPOR_SPECIFIC_HEAT * inlet.air.humidityRatio);
      heatCapacityFlow += capacity;
      enteringAirCorrectionW += capacity * (inlet.air.temperature - forcing.climate.temperature);
    }
    const generationRecovery = standaloneGasPrevious !== undefined ? standaloneGasPrevious.recoveredGenerationHeat : sharedGasPrevious === undefined ? gasPrevious?.recoveredGenerationHeat : sharedGasPrevious.recoveredGenerationHeat;
    const coldPipes = recoveredFromColdPipes(sharedPrevious?.storage);
    const recoveredRadiative = recoveredHeat.radiative + (generationRecovery === undefined ? 0 : generationRecovery.radiative) + coldPipes.radiative;
    const ordinaryAirGain = forcing.solar.direct + forcing.internal.convective + recoveredHeat.convective + (generationRecovery === undefined ? 0 : generationRecovery.convective) + coldPipes.convective + enteringAirCorrectionW;
    // REQ-055: §11.1 Eq2355/Table324/Eqs2364–2365 recover100% to air at h+1.
    // NONE preserves the original expression; active OFF hours retain prior heat.
    const airGain = ceilingFanHeat === undefined ? ordinaryAirGain : ordinaryAirGain + ceilingFanHeat;
    const thermal: DhSingleEmitterHeatingStepInput['thermal'] = { mode: SimulationMode.TH_D, groupId: group.id, endHour: hour,
      airConditioning: coolingContext.effective.airConditioning,
        inertia, previousDailyState: { endHour: hour - 1, air: previous.air, resolution: previous.resolution, mass: previous.mass },
        sequential: additional.sequential, annual: additional.annual,
        externalTemperature: celsiusToKelvin(forcing.climate.temperature),
        externalConductances: { Hgei: wattsPerKelvin(heatCapacityFlow), Hges: forcing.Hges, Hgem: forcing.Hgem,
          ...(forcing.eq339Coupling === undefined ? {} : { eq339Coupling: forcing.eq339Coupling }) },
        baseFluxes: { φi: watts(airGain),
          φs: watts(forcing.solar.diffuseShortwave + forcing.routed.surfaceRadiativePower +
            recoveredRadiative * forcing.recoveryRouting.surfaceRadiativePower),
          φmq: watts(forcing.solar.diffuseLongwave + forcing.routed.massRadiativePower +
            recoveredRadiative * forcing.recoveryRouting.massRadiativePower),
          φsl: watts(forcing.solar.fs2 + forcing.solar.ftvc), φsh: forcing.solar.envelopeRadiation } };
    if (shared && (sharedPrevious?.endHour !== hour - 1 ||
        sharedPrevious.heating.endHour !== hour - 1 || sharedPrevious.storage.endHour !== hour - 1)) {
      throw new Error('Shared HP Th-D requires one frozen contiguous heating/storage predecessor.');
    }
    const groundCooling = sharedAssembly?.offerCooling({ endHour: hour, previous: sharedPrevious?.storage.ground, heatingSeason: forcing.heatingAuthorized,
      setpoint: forcing.control.coolingSetpointKelvin, hydraulic: circuitResolution!.circuit });
    const plant = recording?.plant;
    const pumpDemand = !shared ? undefined : (beside: PlantBeside | undefined, known?: SharedDemand) => calculateSharedHpThDUnderfloorDemandHour({
      thermal, emitter: emittersOfPumps(input.sharedHp, input.emitter), heatingSetpoint: forcing.control.heatingSetpointKelvin,
      effectiveHeatingAuthorized: forcing.heatingAuthorized,
      hydraulic: circuitResolution!.circuit, generationControl: input.generationControl,
      ...(groundCooling === undefined ? {} : { groundCooling }),
      previous: sharedPrevious!.heating, outdoorAirC: forcing.climate.temperature, beside,
      unheatedBufferFactor: input.unheatedBufferFactor,
      radiativeRecoveryRouting: { glazingAreaM2: forcing.solar.glazingArea,
        eq361SurfaceLossFactor: calculateEq361SurfaceLossFactor(forcing.solar.glazingArea, forcing.Hges,
          `Th-D shared hydronic group (floor or radiators) ${group.id}, hour ${hour}`) },
    }, known);
    const drawing = { endHour: hour, coldWaterBasis: 'SITE_CORRECTED', coldWater: { endHour: hour, temperature: forcing.coldWaterTemperature } } as const;
    const ofPump = !shared || plant === undefined ? undefined : yield* askTogether<{ readonly demand: SharedDemand; readonly drawnWh: number; readonly water: AskedWater }>(plant, sharedPrevious!.storage.othersCarry,
      (beside, before) => {
        const demand = pumpDemand!(beside, before?.demand), { demand: { energyDemand }, secondary } = sharedAssembly!.askWater({ ...drawing, previous: sharedPrevious!.storage,
          outdoorAirC: forcing.climate.temperature, heatingDemand: demand, beside });
        return { demand, drawnWh: energyDemand, water: secondary };
      }, tellPlant(plant.homes, input.generationControl.distributionMaximumC, forcing.heatingAuthorized));
    const hydraulicDemand = ofPump === undefined ? pumpDemand?.(undefined) : ofPump.asked.demand;
    const heatingOnlyDemandBeside = (beside: PlantBeside | undefined, known?: HeatingOnlyDemand) => heatingOnly === undefined ? undefined : calculateHeatingOnlyAirWaterThDFloorDemandHour({
      thermal, emitter: emittersOfInstallation(heatingOnly.heatingInstallation, group.id), heatingSetpoint: forcing.control.heatingSetpointKelvin,
      effectiveHeatingAuthorized: forcing.heatingAuthorized, hydraulic: installationResolution!.installation.hydraulic, beside,
      generationControl: heatingOnly.heatingInstallation.generationControl, previous: heatingOnlyPrevious!,
      outdoorAirC: forcing.climate.temperature, unheatedBufferFactor: heatingOnly.heatingInstallation.unheatedBufferFactor,
      radiativeRecoveryRouting: { glazingAreaM2: forcing.solar.glazingArea,
        eq361SurfaceLossFactor: calculateEq361SurfaceLossFactor(forcing.solar.glazingArea, forcing.Hges, 'Th-D heating-only floor') } }, known);
    // AMB-348: the machine does not run in Th-D. Two zones only share what their common pipes lose.
    const ofHeatingPump = heatingOnly?.heatingInstallation.homes === undefined || plant === undefined ? undefined : yield* askTogether<HeatingOnlyDemand>(plant, undefined,
      (beside, before) => heatingOnlyDemandBeside(beside, before)!,
      demand => tellPlant(plant.homes, heatingOnly.heatingInstallation.generationControl.distributionMaximumC, forcing.heatingAuthorized)({ demand, drawnWh: 0, water: { pipeLoss: 0 } }));
    const heatingOnlyDemand = ofHeatingPump === undefined ? heatingOnlyDemandBeside(undefined) : ofHeatingPump.asked;
    const boilerDemand = (beside: PlantBeside | undefined, known?: SharedDemand) => radiatorInstallation === undefined ? undefined : calculateSharedHpThDUnderfloorDemandHour({
      thermal, emitter: sharedGasPrepared?.emitters ?? radiatorInstallation.emitter, heatingSetpoint: forcing.control.heatingSetpointKelvin, effectiveHeatingAuthorized: forcing.heatingAuthorized,
      hydraulic: radiatorInstallation.hydraulic, generationControl: radiatorInstallation.generationControl, previous: sharedGasPrevious === undefined ? gasPrevious!.hydraulic : sharedGasPrevious.hydraulic,
      outdoorAirC: forcing.climate.temperature, unheatedBufferFactor: radiatorInstallation.unheatedBufferFactor, beside,
      radiativeRecoveryRouting: { glazingAreaM2: forcing.solar.glazingArea, eq361SurfaceLossFactor: calculateEq361SurfaceLossFactor(forcing.solar.glazingArea, forcing.Hges, 'Th-D gas radiator') } }, known);
    // REQ-102: trials evaluate emission/secondary forcing with frozen histories, never generation.
    const sharedGasDraw = sharedGasEcsDemand?.evaluate({ groupId: group.id, emitterId: sharedGasEcsDemand.emitterId, ...drawing });
    const pipesBeside = (beside: PlantBeside | undefined, meanAirTemperature: SharedDemand['heating']['meanTemperatures']['air']) => instantaneousPipes!({
      hour, groupId: group.id, meanAirTemperature, drawOccurred: forcing.waterDraw, previousDraw: { endHour: hour - 1, occurred: previousWaterDraw } },
      forcing.climate.temperature, sharedGasDraw?.energyDemand, beside);
    const ofBoiler = sharedGasPrepared === undefined || plant === undefined ? undefined : yield* askTogether<{ readonly demand: SharedDemand; readonly drawnWh: number; readonly water: AskedWater }>(plant, sharedGasPrevious!.othersCarry,
      (beside, before) => {
        const demand = boilerDemand(beside, before?.demand)!;
        return { demand, drawnWh: sharedGasDraw!.energyDemand, water: pipesBeside(beside, demand.heating.meanTemperatures.air) };
      }, tellPlant(plant.homes, radiatorInstallation!.generationControl.distributionMaximumC, forcing.heatingAuthorized));
    const gasDemand = ofBoiler === undefined ? boilerDemand(undefined) : ofBoiler.asked.demand, beside = (ofPump ?? ofBoiler)?.beside;
    const gasStep = gasPrepared === undefined || gasDemand === undefined || !executeFiniteGeneration ? undefined : advanceGasRadiatorGeneration(gasPrepared.boiler, {
      generatorId: gasPrepared.boiler.generatorId, generationId: gasPrepared.boiler.generationId, groupId: group.id, endHour: hour, enabled: forcing.heatingAuthorized,
      requestedEnergyIncludingCarry: gasDemand.requestedHeatingIncludingCarry, waterTemperatureC: gasDemand.temperature.operatingWaterC,
      ambientTemperatureC: gasHeatingAmbient(gasPrepared.installation, forcing.heatingAuthorized, forcing.climate.temperature) }, gasPrevious!);
    const gasGeneration = gasStep?.generation;
    const nextGasHeatingCheckpoint: GasDhHeatingCheckpoint | undefined = gasGeneration === undefined || gasDemand === undefined ? undefined : {
      ...gasStep!.nextState,
      hydraulic: { ...gasDemand.nextHeatingStateBeforeGeneration, generationCarry: gasGeneration.remainingEnergy },
      undersizedHours: gasGeneration.remainingEnergy > 0 ? gasPrevious!.undersizedHours + 1 : 0, startupConvention: 'CALLER_AUTHORED_MODE_OWNED' };
    const heating = gasDemand !== undefined ? gasDemand.emission : shared ? hydraulicDemand!.emission : heatingOnlyDemand !== undefined ? heatingOnlyDemand.emission : calculateDhSingleEmitterHeatingStep({
      thermal, emitter: input.emitter, heatingSetpoint: forcing.control.heatingSetpointKelvin,
      restart: { kind: 'NOT_APPLICABLE_TH_D' }, effectiveHeatingAuthorized: forcing.heatingAuthorized,
    });
    const manualLogHeating = manualLogPrepared === undefined || !executeFiniteGeneration ? undefined : calculateManualLogComplementaryHeatingHour(manualLogPrepared, {
      endHour: hour, mode: 'TH_D', freshGroupRequest: heating.emitterEnergyRequest,
      heatingAuthorized: forcing.heatingAuthorized, groupRestartActive: false, previous: manualLogPrevious!,
    });
    const pelletHeating = pelletPrepared === undefined || !executeFiniteGeneration ? undefined : calculatePelletComplementaryHeatingHour(pelletPrepared, {
      endHour: hour, mode: 'TH_D', freshGroupRequest: heating.emitterEnergyRequest,
      heatingAuthorized: forcing.heatingAuthorized, groupRestartActive: false, previous: pelletPrevious!,
    });
    const moisture = calculateDhMoistureHour({ groupId: group.id, endHour: hour,
      previous: { groupId: group.id, endHour: hour - 1, humidity: previous.groupHumidity },
      volume: group.volume, previousAirDensity: densityWithVapour(previousAir),
      inlets: inlets.map(inlet => ({ id: inlet.id, massFlowKgPerS: inlet.massFlowKgPerS,
        humidityKgPerKg: inlet.air.humidityRatio })), internalProductionKgPerS: forcing.moistureKgPerS,
      // AMB-064: Th-D runs the §13.5.3.1 uncooled context (A 51560); no dehumidification in DH.
      dehumidification: 'NONE' });
    const state = ventilationDriver.nextState({ air: heating.thermal.finalState.air,
      resolution: heating.thermal.finalState.resolution, mass: heating.thermal.finalState.mass,
      groupHumidity: moisture.endpoint.humidity }, ventilation);
    const sharedHour = shared ? sharedAssembly!.evaluate({ endHour: hour,
      previous: sharedPrevious!.storage, coldWaterBasis: 'SITE_CORRECTED',
      coldWater: { endHour: hour, temperature: forcing.coldWaterTemperature },
      outdoorAirC: forcing.climate.temperature, heatingDemand: hydraulicDemand!, beside, requestWh: hydraulicDemand!.emission.emitterEnergyRequest, ...airOfHeatPump(previousAir, forcing.climate.temperature),
      heatingAuthorized: forcing.heatingAuthorized, ecsServiceAuthorized: true,
      ambientDispatch: { kind: 'TH_D_ISOLATED_SHARED_HP',
        effectiveHeatingAuthorized: forcing.heatingAuthorized } }) : undefined;
    if (directTank && (directPrevious?.endHour !== hour - 1 ||
        directPrevious.tank.endHour !== hour - 1)) {
      throw new Error('Direct Joule Th-D requires one frozen contiguous storage/controller predecessor.');
    }
    const directHour = directTank ? directAssembly!.evaluate({ endHour: hour, climate: forcing.climate, previous: directPrevious!,
      coldWaterBasis: 'SITE_CORRECTED', coldWater: { endHour: hour,
        temperature: forcing.coldWaterTemperature },
      meanAirTemperature: heating.thermal.meanTemperatures.air, outdoorAirC: forcing.climate.temperature }) : undefined;
    const cetHour = cetTank ? cetAssembly!.evaluate({ endHour: hour, previous: cetPrevious!,
      coldWaterBasis: 'SITE_CORRECTED', coldWater: { endHour: hour, temperature: forcing.coldWaterTemperature },
      meanAirTemperature: heating.thermal.meanTemperatures.air, outdoorAirC: forcing.climate.temperature,
      seasons: { heating: forcing.heatingAuthorized, cooling: false }, // Nothing cools in DH (p. 1399).
      ...extractedAirOf(previousAir, forcing.climate.temperature) }) : undefined;
    const domesticHotWater = shared ? sharedHour!.secondary : directTank ? directHour!.secondary :
      cetTank ? cetHour!.secondary :
      pipesBeside(beside, heating.thermal.meanTemperatures.air);
    const plantHeats = forcing.heatingAuthorized || beside?.other.heatingAuthorized === true;
    const sharedGasStep = sharedGasPrepared === undefined || gasDemand === undefined || !executeFiniteGeneration ? undefined : advanceBoilersOfGroup(sharedGasPrepared, {
      endHour: hour, heatingEnabled: plantHeats, ecsEnabled: true, fresh: { heatingWh: gasDemand.network.generationFreshRequest, hotWaterWh: sharedGasDraw!.energyDemand + domesticHotWater.pipeLoss,
        loopLossWh: loopLossOf(domesticHotWater), tapsWh: sharedGasDraw!.energyDemand },
      ...ambientsOf(sharedGasPrepared.installation, plantHeats, forcing.climate.temperature),
      heating: { requestedEnergyIncludingCarry: gasDemand.requestedHeatingIncludingCarry, waterTemperatureC: gasDemand.temperature.operatingWaterC },
      hotWaterCarryWh: sharedGasPrevious!.ecsRemainingEnergy, coldC: celsius(forcing.coldWaterTemperature), departureC: sharedGasInput!.domesticHotWater.distributionTemperature,
      ...airOfTankPump(previousAir, forcing.climate.temperature),
    }, { rooms: roomsAsk(gasDemand.emission), ifAllowed: roomsAsk(gasDemand.historyTrial), outdoorC: forcing.climate.temperature, restarting: false }, sharedGasPrevious!, beside);
    // AMB-164: one boiler, so one count for heating and hot water. A tank judges its own water.
    const sharedGasCount = sharedGasStep === undefined ? 0 : countUndersizedHours(sharedGasPrevious!.undersizedHours,
      [sharedGasStep.generation.heating.remainingEnergy, sharedGasStep.storage === undefined ? sharedGasStep.hotWater.remainingEnergy : 0, sharedGasStep.others?.heating.remainingEnergy ?? 0], false);
    const nextSharedGasHeatingCheckpoint: SharedGasDhHeatingCheckpoint & PlantMemory | undefined = sharedGasStep === undefined || gasDemand === undefined ? undefined : {
      ...sharedGasStep.nextState,
      hydraulic: { ...gasDemand.nextHeatingStateBeforeGeneration, generationCarry: sharedGasStep.generation.heating.remainingEnergy },
      undersizedHours: sharedGasCount,
      ecsRemainingEnergy: sharedGasStep.hotWater.remainingEnergy,
      ecsUndersizedHours: sharedGasCount,
      startupConvention: 'CALLER_AUTHORED_MODE_OWNED',
    };
    const standaloneGasDraw = standaloneGasEcsDemand?.evaluate({ groupId: group.id, emitterId: standaloneGasEcsDemand.emitterId,
      endHour: hour, coldWaterBasis: 'SITE_CORRECTED', coldWater: { endHour: hour, temperature: forcing.coldWaterTemperature } });
    const standaloneGasStep = standaloneGasPrepared === undefined || !executeFiniteGeneration ? undefined : standaloneGasHotWaterHour(standaloneGasPrepared.waterHeater, {
      generatorId: standaloneGasPrepared.waterHeater.generatorId, generationId: standaloneGasPrepared.waterHeater.generationId, groupId: group.id, endHour: hour,
      ecsEnabled: true, requestedEnergyIncludingCarry: wattHours(standaloneGasDraw!.energyDemand + domesticHotWater.pipeLoss + standaloneGasPrevious!.remainingEnergy),
      waterTemperatureC: standaloneGasPrepared.installation.operatingWaterC,
      ambientTemperatureC: standaloneGasGenerationAmbient(standaloneGasPrepared.installation, forcing.climate.temperature, forcing.iteration),
    }, standaloneGasPrevious!);
    const nextStandaloneGasHotWaterCheckpoint: StandaloneGasDhHotWaterCheckpoint | undefined = standaloneGasStep === undefined ? undefined : {
      ...standaloneGasStep.nextState, remainingEnergy: standaloneGasStep.generation.remainingEnergy,
      undersizedHours: standaloneGasStep.generation.remainingEnergy > 0 ? standaloneGasPrevious!.undersizedHours + 1 : 0,
      startupConvention: 'CALLER_AUTHORED_MODE_OWNED',
    };
    const nextSharedCheckpoint: SharedHpDhCheckpoint | undefined = sharedHour === undefined ? undefined : {
      endHour: hour, storage: sharedHour.checkpoint,
      heating: { ...hydraulicDemand!.nextHeatingStateBeforeGeneration,
        // REQ-093 Eq1034: the cascade's last remainder (the heat pump's without a declared backup).
        generationCarry: sharedHour.carryOfFirst ?? sharedHour.service.heatingCarry },
    };
    const heatSources: ComfortHeatSources | undefined = !inLedger(forcing.iteration) ? undefined : {
      previousMass: previous.mass, inlets, hotWater: recoveredHeat, coldPipes, generator: generationRecovery,
      heatingNetwork: (sharedPrevious?.heating ?? heatingOnlyPrevious ?? gasPrevious?.hydraulic ?? sharedGasPrevious?.hydraulic)?.recoveredHydraulicHeat,
      fanW: ceilingFanHeat };
    return { state, heating, moisture, ventilation, domesticHotWater, injectedRecoveredHeat: recoveredHeat,
      ...(heatSources === undefined ? {} : { heatSources }),
      ...(standaloneGasPrepared === undefined ? {} : { standaloneGasHotWater: { generation: standaloneGasStep?.generation, ecsDemand: standaloneGasDraw!,
        injectedGenerationRecovery: standaloneGasPrevious!.recoveredGenerationHeat }, nextStandaloneGasHotWaterCheckpoint }),
      ...(manualLogHeating === undefined ? {} : { manualLogHeating, nextManualLogHeatingCheckpoint: manualLogHeating.nextCheckpoint }),
      ...(pelletHeating === undefined ? {} : { pelletHeating, nextPelletHeatingCheckpoint: pelletHeating.nextCheckpoint }),
      ...(gasPrepared === undefined || gasDemand === undefined ? {} : { gasHeating: { demand: gasDemand, generation: gasGeneration,
        injectedGenerationRecovery: gasPrevious!.recoveredGenerationHeat, injectedHydraulicRecovery: gasPrevious!.hydraulic.recoveredHydraulicHeat },
        nextGasHeatingCheckpoint, seasonGasHeatingNeed: gasDemand.seasonUngatedGeneratorEntryNeed }),
      ...(sharedGasPrepared === undefined || gasDemand === undefined ? {} : { sharedGasHeating: { demand: gasDemand, generation: sharedGasStep?.generation, others: sharedGasStep?.others, ecsDemand: sharedGasDraw!,
        injectedGenerationRecovery: sharedGasPrevious!.recoveredGenerationHeat, injectedHydraulicRecovery: sharedGasPrevious!.hydraulic.recoveredHydraulicHeat }, nextSharedGasHeatingCheckpoint, seasonSharedGasHeatingNeed: wattHours(gasDemand.seasonUngatedGeneratorEntryNeed + (sharedGasStep?.others?.freshIfAllowed ?? 0)) }),
      ...(heatingOnlyDemand === undefined ? {} : { heatingOnlyDemand, nextHeatingOnlyCheckpoint: heatingOnlyDemand.nextHeatingStateBeforeGeneration,
        seasonHeatingOnlyNeed: heatingOnlyDemand.seasonUngatedGeneratorEntryNeed }),
      ...(sharedHour === undefined ? {} : { sharedHp: sharedHour, hydraulicDemand,
        seasonUngatedGeneratorEntryNeed: wattHours(hydraulicDemand!.seasonUngatedGeneratorEntryNeed + (sharedAssembly!.freshOfOthers?.(roomsAsk(hydraulicDemand!.historyTrial), forcing.climate.temperature, false) ?? 0)),
        nextSharedCheckpoint }),
      ...(directHour === undefined ? {} : { directJouleTank: directHour,
        nextDirectJouleTankCheckpoint: directHour.checkpoint }),
      ...(cetHour === undefined ? {} : { thermodynamicWaterHeater: cetHour,
        nextThermodynamicWaterHeaterCheckpoint: cetHour.checkpoint }),
      additionalInertiaInputs: additional,
      ...(ceilingFanHeat === undefined ? {} : { injectedCeilingFanHeat: ceilingFanHeat }),
      ...(hasManualShutters ? { shutters: { ...forcing.shutterControl, Hges: forcing.Hges } } : {}),
      ...(forcing.openingExchange === undefined ? {} : { bayOpenings: forcing.openingExchange }),
      airflow: flow, ...(fromGroups === undefined ? {} : { fromGroups }), heatCapacityFlow, enteringAirCorrectionW,
      pressureResidualKgPerS: pressure.massBalanceResidual };
  };
  // Prove zero actual first-hour exchange for every physical stationary trial:
  // source exterior closure, or explicit zero memory carried through the first
  // legal night hour. No controller history advances during those trials.
  const firstOpening = openingGroup?.zeroFlowStartup(celsiusToKelvin(weather.getHour(0).temperature));
  const firstForcing = { ...yield* prepareHour(0, DH_FIRST_DAY_PREVIOUS_MAX_OPERATIVE_C), openingExchange: firstOpening };
  const initialHeatingOnlyCheckpoint = heatingOnly === undefined ? undefined : (() => {
    const actual = heatingOnly.initialHeatingCheckpoint;
    if (!actual || actual.endHour !== 0 || actual.groupId !== group.id ||
        actual.generationId !== heatingOnly.heatingInstallation.generator.generationId ||
        !Number.isFinite(actual.recoveredHydraulicHeat?.convective) || !Number.isFinite(actual.recoveredHydraulicHeat?.radiative) ||
        actual.recoveredHydraulicHeat.convective < 0 || actual.recoveredHydraulicHeat.radiative < 0 ||
        Object.keys(actual).some(key => !['groupId', 'generationId', 'endHour', 'recoveredHydraulicHeat'].includes(key)) ||
        Object.keys(actual.recoveredHydraulicHeat).some(key => !['convective', 'radiative'].includes(key))) {
      throw new Error('Heating-only floor DH requires explicit owned hour0 physical recovery, no finite machine carry/water.');
    }
    return globalThis.structuredClone(actual);
  })();
  const initialManualLogHeatingCheckpoint = manualLogInput === undefined ? undefined : requireManualLogHeatingCheckpoint(
    manualLogInput.initialManualLogHeatingCheckpoint, manualLogPrepared!.installation, 0, 'TH_D');
  const initialPelletHeatingCheckpoint = pelletInput === undefined ? undefined : requirePelletHeatingCheckpoint(
    pelletInput.initialPelletHeatingCheckpoint, pelletPrepared!.installation, 0, 'TH_D');
  const initialGasHeatingCheckpoint = gasInput === undefined ? undefined : (() => {
    const actual = gasInput.initialGasHeatingCheckpoint;
    requireGasHeatingCheckpoint(actual, gasPrepared!.installation, 0);
    const hydraulic = actual.hydraulic;
    if (!hydraulic || hydraulic.endHour !== 0 || hydraulic.groupId !== group.id || hydraulic.generationId !== gasPrepared!.boiler.generationId ||
        !Number.isFinite(hydraulic.generationCarry) || hydraulic.generationCarry < 0 || !Number.isFinite(hydraulic.operatingWaterC) ||
        !Number.isFinite(hydraulic.recoveredHydraulicHeat?.convective) || !Number.isFinite(hydraulic.recoveredHydraulicHeat?.radiative) ||
        hydraulic.recoveredHydraulicHeat.convective < 0 || hydraulic.recoveredHydraulicHeat.radiative < 0 || actual.undersizedHours !== 0 || actual.startupConvention !== 'CALLER_AUTHORED_MODE_OWNED')
      throw new Error('Gas DH needs explicit owned hour0 hydraulic carry/water/network stock and undersizing counter.');
    celsius(hydraulic.operatingWaterC);
    return globalThis.structuredClone(actual);
  })();
  const initialSharedGasHeatingCheckpoint = sharedGasInput === undefined ? undefined : (() => {
    const actual = sharedGasInput.initialSharedGasHeatingCheckpoint;
    requireSharedGasHeatingCheckpoint(actual, sharedGasPrepared!.installation, 0);
    const hydraulic = actual.hydraulic;
    if (!hydraulic || hydraulic.endHour !== 0 || hydraulic.groupId !== group.id || hydraulic.generationId !== sharedGasPrepared!.boiler.generationId ||
        !Number.isFinite(hydraulic.generationCarry) || hydraulic.generationCarry < 0 || !Number.isFinite(hydraulic.operatingWaterC) ||
        !Number.isFinite(hydraulic.recoveredHydraulicHeat?.convective) || !Number.isFinite(hydraulic.recoveredHydraulicHeat?.radiative) ||
        hydraulic.recoveredHydraulicHeat.convective < 0 || hydraulic.recoveredHydraulicHeat.radiative < 0 ||
        !Number.isFinite(actual.ecsRemainingEnergy) || actual.ecsRemainingEnergy < 0 || actual.undersizedHours !== 0 || actual.ecsUndersizedHours !== 0 ||
        actual.startupConvention !== 'CALLER_AUTHORED_MODE_OWNED') throw new Error('Shared gas DH requires its actual mode-owned hour-zero hydraulic and both service stocks.');
    celsius(hydraulic.operatingWaterC); return globalThis.structuredClone(actual);
  })();
  const initialStandaloneGasHotWaterCheckpoint = standaloneGasInput === undefined ? undefined : (() => {
    const actual = standaloneGasInput.initialStandaloneGasHotWaterCheckpoint;
    requireStandaloneGasHotWaterCheckpoint(actual, standaloneGasPrepared!.installation, 0);
    if (!Number.isFinite(actual.remainingEnergy) || actual.remainingEnergy < 0 || !Number.isSafeInteger(actual.undersizedHours) || actual.undersizedHours < 0 ||
        actual.startupConvention !== 'CALLER_AUTHORED_MODE_OWNED') throw new Error('Standalone gas DH requires explicit mode-owned carry and counter startup.');
    return globalThis.structuredClone(actual);
  })();
  const initialSharedCheckpoint: SharedHpDhCheckpoint | undefined = shared ? (() => {
    const heating = input.initialHeatingCheckpoint;
    if (!heating || heating.endHour !== 0 || heating.groupId !== group.id ||
        heating.generationId !== sharedAssembly?.generationId || heating.generationCarry !== 0 ||
        heating.recoveredHydraulicHeat?.convective !== 0 || heating.recoveredHydraulicHeat.radiative !== 0 ||
        !Number.isFinite(heating.operatingWaterC)) {
      throw new Error('Shared HP Th-D requires an explicit hour0 heating predecessor with no earlier service/recovery.');
    }
    celsius(heating.operatingWaterC);
    const firstAmbient = indirectHpStorageAmbient(input.sharedHp.storage, {
      heatingAuthorized: firstForcing.heatingAuthorized, coolingAuthorized: false,
      outdoorAirC: firstForcing.climate.temperature });
    return Object.freeze({ endHour: 0, heating: Object.freeze({ ...heating }),
      storage: sharedAssembly!.initialCheckpoint(firstAmbient) });
  })() : undefined;
  const initialDirectCheckpoint = directTank ? directAssembly!.initialCheckpoint() : undefined;
  const initialCetCheckpoint = cetTank ? cetAssembly!.initialCheckpoint() : undefined;
  // AMB-039 / REQ-055: first operation is source-forced OFF. Its heat lag
  // therefore equals0 under the approved stationary boundary, not a regulatory seed.
  const startupFan = fan === undefined ? fanEnsemble : fan;
  const firstFanHeat = startupFan === undefined ? undefined : (() => {
    if (!startupFan.sourceForcesOff({ endHour: 1, groupId: group.id,
      inSeason: firstForcing.control.adaptivePeriod, zoneOccupied: firstForcing.control.zoneOccupied,
      legalHour: scenarioTime(0).hourOfDay })) {
      throw new Error('DH ceiling-fan startup requires source-forced first-hour OFF operation.');
    }
    return watts(0);
  })();
  // The Joule branch retains its frozen first-hour draw/recovery boundary:
  // occurrence stays at the first scenario cell and loss uses trial air.
  // The indirect-tank branch instead consumes its declared hour0 stored state;
  // both branches freeze these recovery predecessors across startup trials.
  const initialRecovery = (state: S): DhRecoveredWaterHeat => shared ? (() => {
    const { storage } = initialSharedCheckpoint!, parts = [tankOfHome(storage).recoveredForNextHour, storage.secondaryRecoveredForNextHour, recoveredFromOtherPumps(storage), recoveredFromBufferTank(storage)];
    return { convective: watts(parts.reduce((sum, part) => sum + part.convective, 0)), radiative: watts(parts.reduce((sum, part) => sum + part.radiative, 0)) };
  })() : directTank ? (() => {
    const secondary = calculateDhStorageSecondaryDistributionHour(directAssembly!.preparedSecondary, {
      hour: 1, groupId: group.id, meanAirTemperature: state.air,
      drawOccurred: firstForcing.waterDraw,
      previousDraw: { endHour: 0, occurred: firstForcing.waterDraw } });
    return { convective: watts(initialDirectCheckpoint!.tankRecoveredForNextHour.convective +
      secondary.recoveredForNextHour.convective),
    radiative: watts(initialDirectCheckpoint!.tankRecoveredForNextHour.radiative +
      secondary.recoveredForNextHour.radiative) };
  })() : cetTank ? (() => {
    const tanks = cetAssembly!.startRecovery(), pipes = cetAssembly!.firstPipeRecovery(state.air, firstForcing.waterDraw);
    return { convective: watts(tanks.convective + pipes.convective), radiative: watts(tanks.radiative + pipes.radiative) };
  })() : withWaterOfOthers(instantaneousPipes!({
    hour: 1, groupId: group.id, meanAirTemperature: state.air,
    drawOccurred: firstForcing.waterDraw, previousDraw: { endHour: 0, occurred: firstForcing.waterDraw },
  }, firstForcing.climate.temperature).recoveredForNextHour, sharedGasPrepared?.others?.atStart(state.air, firstForcing.waterDraw, firstForcing.climate.temperature));
  // The trials of the first hour, in which the group is always alone.
  const tryFirstHour = (state: S, recoveredHeat: DhRecoveredWaterHeat) => {
    const air = ventilate(firstForcing, state);
    return untold(advance(firstForcing, state, air, balanceAlone(air.request), recoveredHeat, firstForcing.waterDraw,
      firstAdditional, firstFanHeat, initialSharedCheckpoint, initialDirectCheckpoint, initialCetCheckpoint, initialHeatingOnlyCheckpoint, initialGasHeatingCheckpoint, initialSharedGasHeatingCheckpoint, initialStandaloneGasHotWaterCheckpoint, initialPelletHeatingCheckpoint, initialManualLogHeatingCheckpoint, false));
  };
  const startup = boundary.kind === 'STATIONARY'
    ? ventilationDriver.solveStartup(input.numericalStartupSeeds,
      state => tryFirstHour(state, initialRecovery(state)).state)
    : { state: Object.freeze({ ...boundary.state, groupHumidity: kilogramsPerKilogram(boundary.state.groupHumidity) }), provenance: 'engineering:declared-startup-sensitivity' as const };
  let state = startup.state;
  let recoveredHeat = initialRecovery(state);
  let previousWaterDraw = firstForcing.waterDraw;
  let sharedCheckpoint = initialSharedCheckpoint;
  let directCheckpoint = initialDirectCheckpoint;
  let cetCheckpoint = initialCetCheckpoint;
  let heatingOnlyCheckpoint = initialHeatingOnlyCheckpoint;
  let gasHeatingCheckpoint = initialGasHeatingCheckpoint;
  let sharedGasHeatingCheckpoint: SharedGasDhHeatingCheckpoint & PlantMemory | undefined = initialSharedGasHeatingCheckpoint;
  let standaloneGasHotWaterCheckpoint = initialStandaloneGasHotWaterCheckpoint;
  let manualLogHeatingCheckpoint = initialManualLogHeatingCheckpoint;
  let pelletHeatingCheckpoint = initialPelletHeatingCheckpoint;
  // REQ-024 Eq175 consumes the previous emission-corrected final operative
  // endpoint. Reconstruct endpoint0 from the accepted physical nodes; only
  // its active drift comes from the frozen first-hour emission evaluation.
  // Neither a new physical seed nor a stationary day-maximum is introduced.
  const operativeHistory = hasManualShutters ? new DhOperativeDayMaximum({ groupId: group.id, endsAt21Utc: usesDhRule(comfortProfile, 'SHUTTER_DAY_ENDS_AT_21_UTC') }) : undefined;
  const initialOperative = needsOperativePredecessor ? (() => {
    const network = new RCNetwork3Node(inertia.area, resolvedInertia.dailyCapacityPerArea);
    const airC = kelvinToCelsius(state.air);
    const radiantC = network.calculateMeanRadiantTemperature(kelvinToCelsius(state.resolution), airC);
    const emission = tryFirstHour(state, recoveredHeat).heating;
    return celsiusToKelvin(celsius(network.calculateOperativeTemperature(airC, radiantC) - emission.operativeDrift));
  })() : undefined;
  let previousOperative = initialOperative;
  let previousFanState = fan?.initialState;
  let previousEnsembleState = fanEnsemble?.initialState;
  let previousEnsembleHeat = ensembleDeclaration?.types.map(() => watts(0));
  let previousFanHeat = firstFanHeat;
  const radiantNetwork = startupFan === undefined ? undefined : new RCNetwork3Node(inertia.area, resolvedInertia.dailyCapacityPerArea);
  const inertiaHistory = new DhAdditionalInertiaHistory({ groupId: group.id, initialDailyMass: state.mass,
    rule: usesDhRule(comfortProfile, 'SLOW_STORAGE_STANDS_STILL') ? 'OWN_HYPOTHESIS:SLOW_STORAGE_STANDS_STILL' : undefined });
  let additional = firstAdditional;
  const nextAdditional = (result: DhAdditionalInertiaStepResult, kind: DhAdditionalInertiaKind,
    endHour: number): DhAdditionalInertiaStepInput => result.kind === 'INACTIVE'
    ? { kind: 'INACTIVE' }
    : { kind: 'ACTIVE', previousTemperature: result.finalTemperature,
      historyMean: inertiaHistory.getHistoryMean(kind, endHour) };
  type FanHour = ReturnType<NonNullable<typeof fan>['evaluate']> & {
    readonly rawComfortTemperature: Kelvin;
    readonly correctedComfortTemperature: Kelvin;
  };
  const hourly: Array<HourOf<typeof advance> & { readonly endHour: number;
    readonly heatingAuthorized: boolean; readonly ceilingFan?: FanHour;
    readonly ceilingFanEnsemble?: ReturnType<NonNullable<typeof fanEnsemble>['evaluate']> & {
      readonly rawComfortTemperature: Kelvin; readonly correctedComfortTemperature: Kelvin;
      readonly injectedTypeHeat: readonly Watts[] } }> = [];
  const dhHours: GroupDhHour[] = [];
  // Internal reference and sensitivity runs retain the full graph when called without options.
  const retainHourly = recording === undefined || recording.retainHourly;
  const onHour = recording?.onHour;
  const accumulator = createGroupDhAccumulator({ mode: SimulationMode.TH_D, groupId: group.id });
  for (let iteration = 0; iteration < 8760; iteration++) {
    let previousDayMax = DH_FIRST_DAY_PREVIOUS_MAX_OPERATIVE_C;
    if (operativeHistory !== undefined) {
      if (previousOperative === undefined) throw new Error('DH shutter history requires its actual operative predecessor.');
      previousDayMax = operativeHistory.advance({ groupId: group.id, endHour: iteration + 1,
        previous: { endHour: iteration, operativeTemperature: previousOperative } });
    }
    // Figure60: successful GPM precedes the PM1 air-passage cap. The first
    // solar pass stays frozen from startup; later passes execute once here.
    const prepared = iteration === 0 ? firstForcing : yield* prepareHour(iteration, previousDayMax, { airC: kelvinToCelsius(state.air), operativeC: kelvinToCelsius(previousOperative!) });
    let openingExchange: DhBayOpeningExchange | undefined;
    if (openingGroup !== undefined) {
      if (previousOperative === undefined) throw new Error('DH opening requires its actual operative predecessor.');
      const climate = weather.getHour(iteration);
      const control = controls.hourlyControls[iteration];
      const authorization = season.getAuthorization();
      openingExchange = openingGroup.advance({ groupId: group.id, endHour: iteration + 1,
        previousOperative: { endHour: iteration, temperature: previousOperative },
        previousAir: { endHour: iteration, temperature: state.air },
        outdoorTemperature: celsiusToKelvin(climate.temperature), windSpeed: metersPerSecond(climate.windSpeed),
        legalHour: scenarioTime(iteration).hourOfDay, occupied: control.zoneOccupied,
        isHeatingSeasonWithoutCooling: authorization.heatingAuthorized && !authorization.coolingAuthorized,
        occupiedCoolingSetpoint: control.occupiedCoolingSetpointKelvin,
        // AMB-048: controls always consume the raw limit, before fan sensation credit.
        rawComfortLimit: control.rawComfortTemperatureKelvin, adaptiveComfortPeriod: control.adaptivePeriod,
        pm1Closures: openingGroup.protectedBays.map(bay => integrator.getDhProtectedRprot(iteration + 1, group.id, bay)) });
    }
    const forcing = { ...prepared, openingExchange };
    let ceilingFan: FanHour | undefined;
    if (fan !== undefined) {
      if (previousOperative === undefined || previousFanState === undefined || radiantNetwork === undefined) {
        throw new Error('DH ceiling fan requires actual prior operative, physical and fan endpoints.');
      }
      const radiant = celsiusToKelvin(celsius(radiantNetwork.calculateMeanRadiantTemperature(
        kelvinToCelsius(state.resolution), kelvinToCelsius(state.air))));
      const produced = fan.evaluate({ endHour: iteration + 1, groupId: group.id,
        inSeason: forcing.control.adaptivePeriod, zoneOccupied: forcing.control.zoneOccupied,
        legalHour: scenarioTime(iteration).hourOfDay,
        occupiedCoolingSetpoint: forcing.control.occupiedCoolingSetpointKelvin,
        rawComfortLimit: fansAtSetpoint ? forcing.control.occupiedCoolingSetpointKelvin : forcing.control.rawComfortTemperatureKelvin,
        previousEndpoint: { groupId: group.id, endHour: iteration, operativeTemperature: previousOperative,
          airTemperature: state.air, radiantTemperature: radiant }, previousState: previousFanState });
      ceilingFan = { ...produced, rawComfortTemperature: forcing.control.rawComfortTemperatureKelvin,
        correctedComfortTemperature: kelvin(forcing.control.rawComfortTemperatureKelvin + produced.comfortCorrection) };
    }
    let ceilingFanEnsemble: NonNullable<typeof hourly[number]['ceilingFanEnsemble']> | undefined;
    if (fanEnsemble !== undefined) {
      if (previousOperative === undefined || previousEnsembleState === undefined || previousEnsembleHeat === undefined || radiantNetwork === undefined)
        throw new Error("DH fan ensemble requires actual group endpoints and each type's own history/heat lag.");
      const radiant = celsiusToKelvin(celsius(radiantNetwork.calculateMeanRadiantTemperature(
        kelvinToCelsius(state.resolution), kelvinToCelsius(state.air))));
      const produced = fanEnsemble.evaluate({ endHour: iteration + 1, groupId: group.id,
        inSeason: forcing.control.adaptivePeriod, zoneOccupied: forcing.control.zoneOccupied,
        legalHour: scenarioTime(iteration).hourOfDay, occupiedCoolingSetpoint: forcing.control.occupiedCoolingSetpointKelvin,
        rawComfortLimit: fansAtSetpoint ? forcing.control.occupiedCoolingSetpointKelvin : forcing.control.rawComfortTemperatureKelvin, previousState: previousEnsembleState,
        previousEndpoint: { groupId: group.id, endHour: iteration, operativeTemperature: previousOperative,
          airTemperature: state.air, radiantTemperature: radiant } });
      ceilingFanEnsemble = { ...produced, injectedTypeHeat: previousEnsembleHeat,
        rawComfortTemperature: forcing.control.rawComfortTemperatureKelvin,
        correctedComfortTemperature: kelvin(forcing.control.rawComfortTemperatureKelvin + produced.comfortCorrection) };
    }
    const air = ventilate(forcing, state);
    const balance = yield* airOfHour(air.request);
    const result = yield* advance(forcing, state, air, balance, recoveredHeat, previousWaterDraw, additional,
      previousFanHeat, sharedCheckpoint, directCheckpoint, cetCheckpoint, heatingOnlyCheckpoint, gasHeatingCheckpoint, sharedGasHeatingCheckpoint, standaloneGasHotWaterCheckpoint, pelletHeatingCheckpoint, manualLogHeatingCheckpoint, true);
    integrator.commitSolarizedBufferHour(iteration);
    if (ceilingFan !== undefined) {
      previousFanState = ceilingFan.state;
      previousFanHeat = ceilingFan.recoveredForNextHour;
    }
    if (ceilingFanEnsemble !== undefined) {
      previousEnsembleState = ceilingFanEnsemble.state;
      previousEnsembleHeat = ceilingFanEnsemble.types.map(type => type.recoveredForNextHour);
      previousFanHeat = ceilingFanEnsemble.recoveredForNextHour;
    }
    state = result.state;
    recoveredHeat = shared ? result.sharedHp!.recoveredForNextHour : directTank
      ? result.directJouleTank!.recoveredForNextHour : cetTank ? result.thermodynamicWaterHeater!.recoveredForNextHour
        : withWaterOfOthers(result.domesticHotWater.recoveredForNextHour, result.sharedGasHeating?.others?.fromWater);
    previousWaterDraw = result.domesticHotWater.drawOccurred;
    if (shared) sharedCheckpoint = result.nextSharedCheckpoint;
    if (directTank) directCheckpoint = result.nextDirectJouleTankCheckpoint;
    if (cetTank) cetCheckpoint = result.nextThermodynamicWaterHeaterCheckpoint;
    if (heatingOnly !== undefined) heatingOnlyCheckpoint = result.nextHeatingOnlyCheckpoint;
    if (manualLogInput !== undefined) {
      if (result.nextManualLogHeatingCheckpoint === undefined) throw new Error('Manual log DH actual hour lost its owner predecessor.');
      manualLogHeatingCheckpoint = result.nextManualLogHeatingCheckpoint;
    }
    if (pelletInput !== undefined) {
      if (result.nextPelletHeatingCheckpoint === undefined) throw new Error("Pellet DH actual hour lost its three-owner predecessor.");
      pelletHeatingCheckpoint = result.nextPelletHeatingCheckpoint;
    }
    if (gasInput !== undefined) {
      if (result.nextGasHeatingCheckpoint === undefined) throw new Error("Gas DH actual hour lost its finite predecessor.");
      gasHeatingCheckpoint = result.nextGasHeatingCheckpoint;
    }
    if (sharedGasInput !== undefined) {
      if (result.nextSharedGasHeatingCheckpoint === undefined) throw new Error("Shared gas DH actual hour lost its common two-service predecessor.");
      sharedGasHeatingCheckpoint = result.nextSharedGasHeatingCheckpoint;
    }
    if (standaloneGasInput !== undefined) {
      if (result.nextStandaloneGasHotWaterCheckpoint === undefined) throw new Error('Standalone gas DH actual hour lost its finite dedicated ECS predecessor.');
      standaloneGasHotWaterCheckpoint = result.nextStandaloneGasHotWaterCheckpoint;
    }
    previousOperative = result.heating.operativeTemperature;
    inertiaHistory.push({ groupId: group.id, endHour: iteration + 1, dailyMass: state.mass });
    if (iteration < 8759) additional = {
      sequential: nextAdditional(result.heating.thermal.sequential, 'sequential', iteration + 2),
      annual: nextAdditional(result.heating.thermal.annual, 'annual', iteration + 2),
    };
    const dh: GroupDhHour = {
      endHour: iteration + 1,
      operativeTemperature: result.heating.operativeTemperature,
      correctedComfortTemperature: ceilingFanEnsemble !== undefined ? ceilingFanEnsemble.correctedComfortTemperature
        : ceilingFan === undefined ? forcing.control.rawComfortTemperatureKelvin : ceilingFan.correctedComfortTemperature,
      zoneOccupied: forcing.control.zoneOccupied,
      adaptiveComfortPeriod: forcing.control.adaptivePeriod,
    };
    const contribution = accumulator.add(dh);
    if (retainHourly) {
      hourly.push({ ...result, endHour: dh.endHour, heatingAuthorized: forcing.heatingAuthorized,
        ...(ceilingFan === undefined ? {} : { ceilingFan }),
        ...(ceilingFanEnsemble === undefined ? {} : { ceilingFanEnsemble }) });
      dhHours.push(dh);
    }
    const seasonHeatingNeedWh = sharedGasInput !== undefined ? result.seasonSharedGasHeatingNeed!
      : gasInput !== undefined ? result.seasonGasHeatingNeed!
      : shared ? result.seasonUngatedGeneratorEntryNeed!
      : heatingOnly !== undefined ? result.seasonHeatingOnlyNeed! : result.heating.ungatedEmitterEnergyRequest;
    season.pushHour({ iteration, occupied: dh.zoneOccupied,
      thetaOpZeroPowerC: result.heating.thermal.behaviorLine.thetaSd0,
      qSysChWh: seasonHeatingNeedWh + heatOfCoils(result.ventilation) });
    if (onHour !== undefined) {
      onHour(comfortHour(forcing, result, dh, contribution, seasonHeatingNeedWh,
        ceilingFanEnsemble === undefined ? ceilingFan : ceilingFanEnsemble));
    }
    if (result.heatSources !== undefined) {
      comfortLedgerHour({ hour: iteration, outdoorC: forcing.climate.temperature, envelope: building.envelope,
        components: integrator.hasSolarizedBuffers() ? integrator.solarizedEnvelopeComponents(group.id) : components,
        dailyCapacity: resolvedInertia.dailyCapacity, Hgmqs: resolvedInertia.Hgmqs, forcing, heating: result.heating,
        sources: result.heatSources }).forEach(recording!.ledger!.emit);
    }
  }
  const heatedPipeLengthProvenance = instantaneousLength !== undefined ? instantaneousLength.provenance
    : sharedAssembly !== undefined ? sharedAssembly.heatedPipeLengthProvenance
    : directAssembly !== undefined ? directAssembly.heatedPipeLengthProvenance : cetAssembly?.heatedPipeLengthProvenance;
  const exteriorBaseTemperatureProvenance = circuitResolution?.provenance ?? installationResolution?.provenance;
  const outdoorLawConventionalProvenance = circuitResolution?.outdoorLawConventionalProvenance ?? installationResolution?.outdoorLawConventionalProvenance;
  return { ...accumulator.finish(),
    ...(exteriorBaseTemperatureProvenance === undefined ? {} : { exteriorBaseTemperatureProvenance }),
    ...(outdoorLawConventionalProvenance === undefined ? {} : { outdoorLawConventionalProvenance }),
    ...(sharedAssembly?.heatingEmitterTypologyProvenance === undefined && installationResolution?.heatingEmitterTypologyProvenance === undefined ? {}
      : { heatingEmitterTypologyProvenance: sharedAssembly?.heatingEmitterTypologyProvenance ?? installationResolution?.heatingEmitterTypologyProvenance }),
    ...(geometry.screeningProvenance === undefined ? {} : { screeningProvenance: geometry.screeningProvenance }),
    ...(heatedPipeLengthProvenance === undefined ? {} : { heatedPipeLengthProvenance }),
    startup, finalState: state, ...(integrator.hasSolarizedBuffers() ? { finalSolarizedBufferStates: integrator.solarizedBufferCheckpoint() } : {}), hourly, dhHours, coolingContext, calculationBasis: integrator.getDhCalculationBasis(),
    ...(shared ? { finalSharedHpCheckpoint: sharedCheckpoint,
      installedEquipment: { kind: 'SINGLE_GROUP_SHARED_HP_WITH_INDIRECT_ECS_STORAGE' as const,
        assemblyId: sharedAssembly!.assemblyId, generationId: sharedAssembly!.generationId,
        storageStandingLoss: sharedAssembly!.storageStandingLoss, chargeExchanger: sharedAssembly!.chargeExchanger,
        temperatureConvention: sharedAssembly!.temperatureConvention } } : {}),
    ...(directTank ? { finalDirectJouleTankCheckpoint: directCheckpoint,
      installedDirectJouleTank: { kind: 'SINGLE_HOUSE_ECS_ONLY_DIRECT_JOULE_TANK' as const,
        assemblyId: directAssembly!.assemblyId, generationId: directAssembly!.generationId,
        tankId: directAssembly!.tankId,
        ...(directAssembly!.standingLossProvenance === undefined ? {} : { standingLossProvenance: directAssembly!.standingLossProvenance }),
        controllerConvention: directAssembly!.controllerConvention,
        ambientConvention: directAssembly!.ambientConvention,
        reportEventCount: directCheckpoint!.reportEventCount,
        reportAlert: directCheckpoint!.reportEventCount > 24,
        belowSetpointHours: directCheckpoint!.belowSetpointHours, ...(directCheckpoint!.setpointAlert ? { setpointAlert: true as const } : {}) } } : {}),
    ...(cetTank ? { finalThermodynamicWaterHeaterCheckpoint: cetCheckpoint,
      installedThermodynamicWaterHeater: { kind: 'SINGLE_HOUSE_EXTERIOR_AIR_THERMODYNAMIC_WATER_HEATER' as const,
        assemblyId: cetAssembly!.assemblyId, generationId: cetAssembly!.generationId,
        generatorId: cetAssembly!.generatorId, tankId: cetAssembly!.tankId,
        condenser: cetAssembly!.condenser, condenserConvention: cetAssembly!.condenserConvention,
        controllerConvention: cetAssembly!.controllerConvention,
        ambientConvention: cetAssembly!.ambientConvention,
        reportEventCount: cetCheckpoint!.reportEventCount,
        reportAlert: cetCheckpoint!.reportEventCount > 24,
        belowSetpointHours: cetCheckpoint!.belowSetpointHours, ...(cetCheckpoint!.setpointAlert ? { setpointAlert: true as const } : {}),
        ...(cetAssembly!.others.length === 0 ? {} : { others: cetAssembly!.others.map((heater, i) => {
          const { reportEventCount, belowSetpointHours, setpointAlert } = tanksOfCheckpoint(cetCheckpoint!)[i + 1]!;
          return { assemblyId: heater.assemblyId, generationId: heater.generationId, generatorId: heater.generatorId, tankId: heater.tankId,
            condenser: heater.condenser, ambientConvention: heater.ambientConvention, reportEventCount, reportAlert: reportEventCount > 24, belowSetpointHours, ...(setpointAlert ? { setpointAlert } : {}) };
        }) }) } } : {}),
    ...(manualLogInput === undefined ? {} : { finalManualLogHeatingCheckpoint: manualLogHeatingCheckpoint, installedManualLogHeating: {
      installation: globalThis.structuredClone(manualLogPrepared!.installation), topology: residentialResultTopology(manualLogInput),
      thDRole: manualLogPrepared!.installation.emitter.electricOwnership.kind === 'COMMON_AB'
        ? 'FINITE_SEASONAL_THREE_OWNERS_WITH_OWNED_STATE' as const : 'FINITE_SEASONAL_FOUR_OWNERS_WITH_OWNED_STATE' as const } }),
    ...(pelletInput === undefined ? {} : { finalPelletHeatingCheckpoint: pelletHeatingCheckpoint, installedPelletHeating: {
      installation: globalThis.structuredClone(pelletPrepared!.installation), topology: residentialResultTopology(pelletInput), thDRole: pelletPrepared!.installation.generators.electricO === undefined
        ? 'FINITE_SEASONAL_THREE_OWNERS_WITH_OWNED_STATE' as const : 'FINITE_SEASONAL_FOUR_OWNERS_WITH_OWNED_STATE' as const } }),
    ...(standaloneGasInput === undefined ? {} : { finalStandaloneGasHotWaterCheckpoint: standaloneGasHotWaterCheckpoint,
      installedStandaloneGasHotWater: { installation: globalThis.structuredClone(standaloneGasPrepared!.installation), heatingGenerator: globalThis.structuredClone(standaloneGasInput.directJouleHeatingInstallation.generator), topology: residentialResultTopology(standaloneGasInput), thDRole: 'FINITE_SEASONAL_DEDICATED_GAS_ECS_WITH_OWNED_STATE' as const } }),
    ...(sharedGasInput === undefined ? {} : { finalSharedGasHeatingCheckpoint: sharedGasHeatingCheckpoint, installedSharedGasHeating: { installation: globalThis.structuredClone(sharedGasPrepared!.installation), topology: residentialResultTopology(sharedGasInput), thDRole: 'FINITE_SEASONAL_SHARED_BOILER_WITH_OWNED_SERVICES' as const } }),
    ...(gasInput === undefined ? {} : { finalGasHeatingCheckpoint: gasHeatingCheckpoint, installedGasHeating: {
      installation: globalThis.structuredClone(gasPrepared!.installation), topology: residentialResultTopology(gasInput), thDRole: 'FINITE_SEASONAL_BOILER_WITH_OWNED_STATE' as const } }),
    ...(heatingOnly === undefined ? {} : { finalHeatingOnlyCheckpoint: heatingOnlyCheckpoint,
      installedHeatingOnlyAirWater: { installation: globalThis.structuredClone(heatingOnly.heatingInstallation),
        ...(!('heatingBackup' in heatingOnly) || heatingOnly.heatingBackup === undefined ? {} : {
          heatingBackup: globalThis.structuredClone(heatingOnly.heatingBackup),
          heatingBackupThDRole: 'REQ-098:VALIDATED_INSTALLED_BACKUP_NO_FINITE_HEATING_GENERATION' as const }),
        topology: residentialResultTopology(heatingOnly), thDRole: heatingOnly.emitter.kind === 'SINGLE_HYDRONIC_UNDERFLOOR'
          ? 'REQ-098:PHYSICAL_FLOOR_ONLY_HEATING_MACHINE_NOT_EXECUTED' as const
          : 'REQ-098:PHYSICAL_HYDRONIC_ONLY_HEATING_MACHINE_NOT_EXECUTED' as const } }),
    ...(pairedEmitter === undefined || pairedJouleHeating === undefined ? {} : { installedPairedJouleHeating: { emitter: globalThis.structuredClone(pairedEmitter), ordinary: globalThis.structuredClone(pairedJouleHeating.ordinary), towel: globalThis.structuredClone(pairedJouleHeating.towel), thDRole: 'REQ-097:EQUIVALENT_EMISSION_ONLY_GENERATORS_NOT_EXECUTED' as const } }),
    ...(airToAir === undefined ? {} : { installedAirToAirHeatPump: {
      kind: airToAir.declaration.kind, generatorId: airToAir.generatorId, generationId: airToAir.generationId,
      groupId: airToAir.groupId, installation: globalThis.structuredClone(airToAir.declaration),
      emitter: globalThis.structuredClone(input.emitter),
      thDRole: 'REQ-048:EMITTER_ONLY_HEATING_GENERATOR_NOT_EXECUTED' as const } }),
    // AMB-055: only results with manual openable bays use this engineering convention.
    ...(openingGroup === undefined ? {} : { bayOpeningAbsenceMemoryConvention: DH_BAY_ABSENCE_MEMORY_CONVENTION,
      bayOpeningInitialMemory: openingGroup.initialMemory }),
    ...(initialOperative === undefined ? {} : { initialOperativeTemperature: initialOperative }) };
}
