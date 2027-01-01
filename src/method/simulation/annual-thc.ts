import { requireHourlyColdWaterTemperature } from '../core/climate/weather-source-boundary.js';
import { tankOfHome } from './homes-on-heat-pump.js';
import { recoveredFromBufferTank, type HeatingBufferHour } from '../core/thermal-model/heating-buffer-tank.js';
import { coolingWaterHour, type CoolingWaterHour } from './cooling-with-water.js';
import { addBoilerBackup, beginBoilerBackup, recoveredFromBoiler, type BoilerBackupPeriod } from './boiler-behind-heat-pump.js';
import { recordEnergyHour, type EnergyTrace, type FlatsOfZone } from './energy-hour.js';
import { yearAlone, type GroupYear } from './shared-zone-dh.js';
import { prepareAirWaterHeatingTrace } from './air-water-heating-hour.js';
export type { AirWaterHeatingHour, EnergyHour, EnergyService, EnergyTrace, StorageHour } from './energy-hour.js';
import type { ExtractedAirHour } from '../core/ventilation/extracted-air.js';
import type { ThCHeatingStepResult } from '../core/thermal-model/thc-heating-step.js';
import type { ResidentialFuelAnnualEnergy } from '../indicators/cep/residential-carrier-cep.js';
import { residentialResultTopology } from './residential-result-topology.js';
import { withInvariantViolationScope } from '../validation/invariants/invariant-violation-log.js';
import { captureHeatingOnlyRadiatorBackup, requireHeatingOnlyRadiatorBackup } from './heating-only-radiator-backup.js';
import { captureRadiatorCoolingField, captureRadiatorIndependentMode, requireRadiatorCoolerOwners } from './heating-only-radiator-cooling.js';
import type { StandaloneGasHotWaterInstallation } from './standalone-gas-hot-water.js';
import type { ResidentialStandaloneGasHotWaterThCConfiguration } from './residential-thc-hour.js';
type ResidentialStandaloneNaturalGasAnnualEnergy = ResidentialFuelAnnualEnergy<'NATURAL_GAS', 'ecs'>;
import type { calculateInstantaneousNaturalGasWaterHeaterHour } from '../core/generation/instantaneous-natural-gas-water-heater.js';
import { recoveredFromColdPipes } from './residential-shared-hp-storage-hour.js';
import { owedByOtherPumps, recoveredFromOtherPumps } from './unlike-heat-pumps.js';
import { addedSorts, countOtherHomes, owedToOtherHomes, type SortOfHomesEnergy } from './unlike-homes.js';
import { accountOf, addedAccount, boughtBy, type SharedGasRadiatorHeatingInstallation } from './shared-gas-radiator-heating.js';
type ResidentialSharedNaturalGasAnnualEnergy = ResidentialFuelAnnualEnergy<'NATURAL_GAS', 'heating' | 'ecs'>;
import type { SharedBoilerHour } from '../core/generation/shared-natural-gas-condensing-boiler.js';
import { captureSolarizedBufferData, SolarizedBufferInputError } from '../core/building/solarized-buffer.js';
import { captureOwnedField } from '../core/own-data.js';
import type { ManualLogHeatingOwnerPredecessor, calculateManualLogComplementaryHeatingHour } from './manual-log-complementary-heating.js';
import { captureResidentialManualLogThCConfiguration, type ResidentialManualLogComplementaryThCConfiguration } from './residential-thc-hour.js';
import type { PelletHeatingOwnerPredecessor, calculatePelletComplementaryHeatingHour } from './pellet-complementary-heating.js';
import { captureResidentialPelletThCConfiguration, type ResidentialPelletComplementaryThCConfiguration } from './residential-thc-hour.js';
type ResidentialWoodAnnualEnergy = ResidentialFuelAnnualEnergy<'WOOD', 'heating'>;
import type { prepareIndirectHpStorage, IndirectHpStorageCheckpoint } from '../core/thermal-model/dh-indirect-hp-storage.js';
import type { sampleSharedEcsFullLoadPoint } from '../core/generation/shared-air-water-heat-pump.js';
import { prepareDhMiEcsDemand } from '../core/thermal-model/dh-ecs-demand.js';
import { ceilingFanLedger, executedCeilingFan, type ThCCeilingFanLedger } from './thc-ceiling-fans.js';
import { captureHouseCeilingFans, type HouseCeilingFans, type GasRadiatorHeatingInstallation } from './gas-radiator-heating.js';
import type { ResidentialGasRadiatorInstantaneousThCConfiguration, ResidentialGasRadiatorStorageThCConfiguration, ResidentialGasRadiatorCetThCConfiguration, ResidentialSharedGasRadiatorThCConfiguration } from './residential-thc-hour.js';
import type { calculateNaturalGasCondensingBoilerHour } from '../core/generation/natural-gas-condensing-boiler.js';
type ResidentialNaturalGasAnnualEnergy = ResidentialFuelAnnualEnergy<'NATURAL_GAS', 'heating'>;
import type { ResidentialHeatingOnlyAirWaterThCConfiguration, ResidentialHeatingOnlyAirWaterRadiatorStorageThCConfiguration, ResidentialHeatingOnlyAirWaterRadiatorCetThCConfiguration } from './residential-thc-hour.js';
import type { calculateAirWaterHeatPumpHour } from '../core/generation/air-water-heat-pump.js';
import type { ResidentialPairedJouleThCConfiguration } from './residential-thc-hour.js';
import type { calculatePairedJouleTowelGenerationHour } from './paired-joule-towel-generation-hour.js';
/** REQ-062: conditional physical Th-C year; §13.3 annual forfait is not applied. */
import { prepareResidentialThCSequence, captureHydronicPhotovoltaic, heatingOnlyFloorInstalled, heatingOnlyRadiatorStorageInstalled, assessResidentialCooledCheckpoint, type ResidentialThCConfiguration, type ResidentialThCCheckpoint,
  type ResidentialThCState, type ResidentialThermodynamicWaterHeaterThCConfiguration,
  type ResidentialAirToAirHeatingThCConfiguration, type ResidentialCooledAirToAirThCConfiguration,
  assessResidentialCooledThC, ThCCooledGroupDeclarationError, validThCAssessedVentilationYear } from './residential-thc-hour.js';
import { directJouleAmbientConvention } from './dh-direct-joule-tank-hour.js';
import { tankControllerConvention, resolveThermodynamicWaterHeaterCondenser, waterHeaterAmbientConvention, type OtherWaterHeater, type ThermodynamicWaterHeaterSystem } from './thermodynamic-water-heater-tank-hour.js';
import { tanksOfCheckpoint, type WaterHeaterHour } from './water-heaters-hour.js';
import { type ResidentialSharedThCConfiguration, type ResidentialSharedThCCheckpoint, type prepareResidentialSharedThCSequence,
  type ResidentialSharedThCState } from './residential-thc-shared-hour.js';
import { residentialThCScenario } from './thc-hourly-controls.js';
import { captureThCSeasonalNetworkConnections, ThCSeasonalNetworkInputError } from './thc-seasonal-network-scope.js';
import type { ThCWeatherYear } from '../weather.js';
import { isAirUnitWithHeaters, resolveAirUnitWithHeaters } from '../core/thermal-model/air-unit-with-heaters.js';
import { accumulateRadiatorsWithComputers, type RadiatorsWithComputersHour, type RadiatorsWithComputersPeriod } from '../core/generation/radiators-with-computers.js';
import { accumulateAirUnitHeaters, airUnitHeatersOpening, type AirUnitHeatersLedger, type AirUnitHeatersPeriod } from './air-unit-heaters-hour.js';
import { kelvinToCelsius, wattHours, type WattHours } from '../utils/units.js';
import { CET_STORAGE_LABEL, SHARED_LABEL, resolveIndirectHpStandingLoss } from '../core/thermal-model/dh-indirect-hp-storage.js';
import { validateCeilingFanInstallation } from '../core/thermal-model/dh-ceiling-fan.js';
import { captureDhCeilingFanEnsemble, isDhCeilingFanEnsemble, type DhCeilingFanInstallation, type DhCeilingFanEnsemble } from '../core/thermal-model/dh-ceiling-fan-ensemble.js';
import { CarParkDeclarationError, prepareCarParks, type CarParkHour, type CarParkInstallation } from '../core/car-park.js';
import type { HotWaterLoopHour } from '../core/thermal-model/hot-water-loop.js';
import type { VentilationCoilsHour } from '../core/ventilation/dh-double-flow.js';
import type { SharedHeatingPipesHour } from '../core/thermal-model/shared-heating-pipes.js';
import { usesEnergyRule } from './energy-comparison.js';
import { commonPartsLight } from '../core/common-parts-light.js';
import type { AnnexEdition } from '../core/regulatory/annex-edition.js';
import { LiftDeclarationError, prepareLifts, type LiftHour, type LiftInstallation } from '../core/lifts.js';
import { homeUsage } from '../core/building/one-home.js';
import { UsageType } from '../core/building/types.js';
import { addSolarPeriod, solarPeriodOfHour, type SolarWaterHeaterPeriod } from './solar-period.js';
import { resolveBuildingRegulatoryReferenceSurface } from '../core/building/regulatory-reference-surface.js';
import { calculatePhotovoltaicFieldHour, prepareBuildingPhotovoltaic, PhotovoltaicDeclarationError,
  type BuildingPhotovoltaicInstallation, type PreparedPhotovoltaicField } from '../core/generation/photovoltaic-field.js';
import { accumulatePhotovoltaicPeriod, beginPhotovoltaicPeriod, calculateBuildingSelfConsumptionHour, photovoltaicAnnualRates, shareOfPanels,
  type PhotovoltaicBalanceHour, type PhotovoltaicPeriod, type ZoneOnPanels } from './photovoltaic-self-consumption.js';

/** What a sequence gives for one hour. */
type HourOf<Prepare extends (...given: never) => { advance: (...given: never) => Generator<unknown, unknown, never> }> =
  ReturnType<ReturnType<Prepare>['advance']> extends Generator<unknown, infer Hour, never> ? Hour : never;
/** Installed uses outside the admitted model must be expressly absent. */
export interface ResidentialThCInstalledUses {
  readonly ceilingFans: 'NONE' | 'CEILING_FAN';
  /** §10.4: CAR_PARK exactly when `carParks` describes the car parks of the project. */
  readonly parkingLighting: 'NONE' | 'CAR_PARK';
  /** §7.2: HALLS_AND_STAIRS exactly for flats. The method knows the light from their area alone. */
  readonly commonAreaLighting: 'NONE' | 'HALLS_AND_STAIRS';
  /** §10.3: CAR_PARK exactly when one of `carParks` is ventilated. */
  readonly parkingVentilation: 'NONE' | 'CAR_PARK';
  readonly carParks?: CarParkInstallation;
  /** §10.1: LIFTS exactly when `lifts` describes the lifts of the building. Only for flats. */
  readonly occupantMobility: 'NONE' | 'LIFTS';
  readonly lifts?: LiftInstallation;
  readonly ecsCirculation: 'NONE';
  /** REQ-086/087: building-level grid-connected PV fields, declared in `photovoltaic`. */
  readonly localElectricityProduction: 'NONE' | 'PHOTOVOLTAIC';
  readonly electricalStorage: 'NONE';
}
export interface ResidentialThCAnnualInput extends ResidentialThCConfiguration {
  readonly weather: ThCWeatherYear & { readonly provenance: { readonly source: string; readonly id: string } };
  readonly initialCheckpoint: ResidentialThCCheckpoint;
  /** Cells at UTC iterations8760…8765, not an inferred annual wrap. No result depends on them (AMB-317). */
  readonly heatingScenarioTail: { readonly selectors: readonly (-1 | 0 | 1)[];
    readonly provenance: { readonly source: string; readonly id: string } };
  readonly installedUses: ResidentialThCInstalledUses;
  /** REQ-078, AMB-049: actual installed product. It runs in the cooling season that the group would have with cooling. */
  readonly ceilingFan?: DhCeilingFanInstallation;
  /** REQ-086/087: present exactly when `installedUses.localElectricityProduction` is PHOTOVOLTAIC. */
  readonly photovoltaic?: BuildingPhotovoltaicInstallation;
}
/** REQ-080–082: the direct-Joule house with a separate indoor exterior-air CET. */
export interface ResidentialThermodynamicWaterHeaterThCAnnualInput extends ResidentialThermodynamicWaterHeaterThCConfiguration {
  readonly weather: ResidentialThCAnnualInput['weather'];
  readonly initialCheckpoint: ResidentialThCCheckpoint;
  readonly heatingScenarioTail: ResidentialThCAnnualInput['heatingScenarioTail'];
  readonly installedUses: ResidentialThCInstalledUses;
  readonly ceilingFan?: DhCeilingFanInstallation;
  readonly photovoltaic?: BuildingPhotovoltaicInstallation;
}
/** REQ-083/084: the direct-family house heated by a heating-only non-ducted air/air heat pump. */
export interface ResidentialAirToAirHeatingThCAnnualInput extends ResidentialAirToAirHeatingThCConfiguration {
  readonly weather: ResidentialThCAnnualInput['weather'];
  readonly initialCheckpoint: ResidentialThCCheckpoint;
  readonly heatingScenarioTail: ResidentialThCAnnualInput['heatingScenarioTail'];
  readonly installedUses: ResidentialThCInstalledUses;
  readonly ceilingFan?: DhCeilingFanInstallation;
  readonly photovoltaic?: BuildingPhotovoltaicInstallation;
}
/**
 * REQ-089/090: annual Th-C inputs for a cooled group, including reversible splits.
 * AMB-056: retain installed fans and check operating eligibility separately by mode.
 */
export interface ResidentialCooledAirToAirThCAnnualInput extends ResidentialCooledAirToAirThCConfiguration {
  readonly weather: ResidentialThCAnnualInput['weather'];
  readonly initialCheckpoint: ResidentialThCCheckpoint;
  readonly heatingScenarioTail: ResidentialThCAnnualInput['heatingScenarioTail'];
  readonly installedUses: ResidentialThCInstalledUses;
  readonly ceilingFan?: DhCeilingFanInstallation;
  readonly photovoltaic?: BuildingPhotovoltaicInstallation;
}
/** REQ-097: public named pair, fixed SF and independent instantaneous ECS only. */
export interface ResidentialPairedJouleThCAnnualInput extends ResidentialPairedJouleThCConfiguration {
  readonly weather: ResidentialThCAnnualInput['weather'];
  readonly initialCheckpoint: ResidentialThCCheckpoint;
  readonly heatingScenarioTail: ResidentialThCAnnualInput['heatingScenarioTail'];
  readonly installedUses: ResidentialThCInstalledUses;
  readonly ceilingFan?: undefined;
  readonly photovoltaic?: BuildingPhotovoltaicInstallation;
}
/** REQ-098/087: heating-only floor and separate CET, with optional building PV on the electric ledger. */
export interface ResidentialHeatingOnlyAirWaterThCAnnualInput extends ResidentialHeatingOnlyAirWaterThCConfiguration {
  readonly weather: ResidentialThCAnnualInput['weather'];
  readonly initialCheckpoint: ResidentialThCCheckpoint;
  readonly heatingScenarioTail: ResidentialThCAnnualInput['heatingScenarioTail'];
  readonly installedUses: ResidentialThCInstalledUses;
  readonly ceilingFan?: undefined;
  readonly photovoltaic?: BuildingPhotovoltaicInstallation;
}
interface ResidentialGasRadiatorThCAnnualFields {
  readonly weather: ResidentialThCAnnualInput['weather'];
  readonly initialCheckpoint: ResidentialThCCheckpoint;
  readonly heatingScenarioTail: ResidentialThCAnnualInput['heatingScenarioTail'];
  readonly installedUses: ResidentialThCInstalledUses;
  readonly ceilingFan?: HouseCeilingFans;
  /** REQ-086/087: building PV affects only the electric hourly ledger. */
  readonly photovoltaic?: BuildingPhotovoltaicInstallation;
}
/** REQ-098/096/076: independently finite heating-only radiator and separate electric storage. */
export interface ResidentialHeatingOnlyAirWaterRadiatorStorageThCAnnualInput extends ResidentialHeatingOnlyAirWaterRadiatorStorageThCConfiguration {
  readonly weather: ResidentialThCAnnualInput['weather'];
  readonly initialCheckpoint: ResidentialThCCheckpoint;
  readonly heatingScenarioTail: ResidentialThCAnnualInput['heatingScenarioTail'];
  readonly installedUses: ResidentialThCInstalledUses;
  readonly ceilingFan?: HouseCeilingFans;
  readonly photovoltaic?: BuildingPhotovoltaicInstallation;
}
/** REQ-098/096/080–082/095: independently finite radiator heating and actual CET type0/type1. */
export interface ResidentialHeatingOnlyAirWaterRadiatorCetThCAnnualInput extends ResidentialHeatingOnlyAirWaterRadiatorCetThCConfiguration {
  readonly weather: ResidentialThCAnnualInput['weather'];
  readonly initialCheckpoint: ResidentialThCCheckpoint;
  readonly heatingScenarioTail: ResidentialThCAnnualInput['heatingScenarioTail'];
  readonly installedUses: ResidentialThCInstalledUses;
  readonly ceilingFan?: HouseCeilingFans;
  readonly photovoltaic?: BuildingPhotovoltaicInstallation;
}
export type ResidentialHeatingOnlyAirWaterHydronicThCAnnualInput = ResidentialHeatingOnlyAirWaterThCAnnualInput |
  ResidentialHeatingOnlyAirWaterRadiatorStorageThCAnnualInput | ResidentialHeatingOnlyAirWaterRadiatorCetThCAnnualInput |
  ResidentialCooledAirWaterRadiatorStorageThCAnnualInput | ResidentialCooledAirWaterRadiatorCetThCAnnualInput;
/** Radiator and ECS declarations remain required when the group also has cooling. */
export interface ResidentialCooledAirWaterRadiatorStorageThCAnnualInput extends ResidentialHeatingOnlyAirWaterRadiatorStorageThCAnnualInput {
  readonly cooling: import('./residential-thc-hour.js').ThCCooledGroupDeclaration;
  readonly generators: ResidentialHeatingOnlyAirWaterRadiatorStorageThCAnnualInput['generators'] & {
    readonly cooling: import('../core/generation/air-to-air-cooling.js').AirToAirCoolingGenerator };
}
export interface ResidentialCooledAirWaterRadiatorCetThCAnnualInput extends ResidentialHeatingOnlyAirWaterRadiatorCetThCAnnualInput {
  readonly cooling: import('./residential-thc-hour.js').ThCCooledGroupDeclaration;
  readonly generators: ResidentialHeatingOnlyAirWaterRadiatorCetThCAnnualInput['generators'] & {
    readonly cooling: import('../core/generation/air-to-air-cooling.js').AirToAirCoolingGenerator };
}
export interface ResidentialGasRadiatorInstantaneousThCAnnualInput extends Omit<ResidentialGasRadiatorInstantaneousThCConfiguration, 'weather'>, ResidentialGasRadiatorThCAnnualFields {}
export interface ResidentialGasRadiatorStorageThCAnnualInput extends Omit<ResidentialGasRadiatorStorageThCConfiguration, 'weather'>, ResidentialGasRadiatorThCAnnualFields {}
export interface ResidentialGasRadiatorCetThCAnnualInput extends Omit<ResidentialGasRadiatorCetThCConfiguration, 'weather'>, ResidentialGasRadiatorThCAnnualFields {}
export interface ResidentialCooledGasRadiatorInstantaneousThCAnnualInput extends ResidentialGasRadiatorInstantaneousThCAnnualInput {
  readonly cooling: import('./residential-thc-hour.js').ThCCooledGroupDeclaration;
  readonly generators: ResidentialGasRadiatorInstantaneousThCAnnualInput['generators'] & { readonly cooling: import('../core/generation/air-to-air-cooling.js').AirToAirCoolingGenerator };
}
export interface ResidentialCooledGasRadiatorStorageThCAnnualInput extends ResidentialGasRadiatorStorageThCAnnualInput {
  readonly cooling: import('./residential-thc-hour.js').ThCCooledGroupDeclaration;
  readonly generators: ResidentialGasRadiatorStorageThCAnnualInput['generators'] & { readonly cooling: import('../core/generation/air-to-air-cooling.js').AirToAirCoolingGenerator };
}
export interface ResidentialCooledGasRadiatorCetThCAnnualInput extends ResidentialGasRadiatorCetThCAnnualInput {
  readonly cooling: import('./residential-thc-hour.js').ThCCooledGroupDeclaration;
  readonly generators: ResidentialGasRadiatorCetThCAnnualInput['generators'] & { readonly cooling: import('../core/generation/air-to-air-cooling.js').AirToAirCoolingGenerator };
}
export type ResidentialGasRadiatorThCAnnualInput = ResidentialGasRadiatorInstantaneousThCAnnualInput |
  ResidentialGasRadiatorStorageThCAnnualInput | ResidentialGasRadiatorCetThCAnnualInput | ResidentialCooledGasRadiatorInstantaneousThCAnnualInput |
  ResidentialCooledGasRadiatorStorageThCAnnualInput | ResidentialCooledGasRadiatorCetThCAnnualInput;
export interface ResidentialSharedGasRadiatorThCAnnualInput extends ResidentialSharedGasRadiatorThCConfiguration {
  readonly weather: ResidentialThCAnnualInput['weather'];
  readonly initialCheckpoint: ResidentialThCCheckpoint;
  readonly heatingScenarioTail: ResidentialThCAnnualInput['heatingScenarioTail'];
  readonly installedUses: ResidentialThCInstalledUses;
  readonly ceilingFan?: HouseCeilingFans;
  /** REQ-086/087: building PV affects only the electric hourly ledger. */
  readonly photovoltaic?: BuildingPhotovoltaicInstallation;
}
export interface ResidentialStandaloneGasHotWaterThCAnnualInput extends ResidentialStandaloneGasHotWaterThCConfiguration {
  readonly weather: ResidentialThCAnnualInput['weather'];
  readonly initialCheckpoint: ResidentialThCCheckpoint;
  readonly heatingScenarioTail: ResidentialThCAnnualInput['heatingScenarioTail'];
  readonly installedUses: ResidentialThCInstalledUses;
  readonly ceilingFan?: HouseCeilingFans;
  /** REQ-086/087: building PV affects only the electric hourly ledger. */
  readonly photovoltaic?: BuildingPhotovoltaicInstallation;
}
/** REQ-106: a separate REQ-088 mono-service split cools the combi boiler house. */
export interface ResidentialCooledSharedGasRadiatorThCAnnualInput extends ResidentialSharedGasRadiatorThCAnnualInput {
  readonly cooling: import('./residential-thc-hour.js').ThCCooledGroupDeclaration;
  readonly generators: ResidentialSharedGasRadiatorThCAnnualInput['generators'] & { readonly cooling: import('../core/generation/air-to-air-cooling.js').AirToAirCoolingGenerator };
}
/** REQ-106: a separate REQ-088 split cools a house with Joule heating and standalone gas ECS. */
export interface ResidentialCooledStandaloneGasHotWaterThCAnnualInput extends ResidentialStandaloneGasHotWaterThCAnnualInput {
  readonly cooling: import('./residential-thc-hour.js').ThCCooledGroupDeclaration;
  readonly generators: ResidentialStandaloneGasHotWaterThCAnnualInput['generators'] & { readonly cooling: import('../core/generation/air-to-air-cooling.js').AirToAirCoolingGenerator };
}
interface ResidentialPelletComplementaryThCAnnualFields {
  readonly weather: ResidentialThCAnnualInput['weather'];
  readonly initialCheckpoint: ResidentialThCCheckpoint;
  readonly heatingScenarioTail: ResidentialThCAnnualInput['heatingScenarioTail'];
  readonly installedUses: ResidentialThCInstalledUses;
  readonly ceilingFan?: undefined;
  readonly photovoltaic?: BuildingPhotovoltaicInstallation;
}
type PelletAnnualFor<T> = T extends ResidentialPelletComplementaryThCConfiguration
  ? Omit<T, 'weather'> & ResidentialPelletComplementaryThCAnnualFields : never;
export type ResidentialPelletComplementaryThCAnnualInput = PelletAnnualFor<ResidentialPelletComplementaryThCConfiguration>;
/** REQ-107: the log family owns its actual tank and full-year physical predecessor. */
export type ResidentialManualLogComplementaryThCAnnualInput = Omit<ResidentialManualLogComplementaryThCConfiguration, 'weather'> & {
  readonly weather: ResidentialThCAnnualInput['weather'];
  readonly initialCheckpoint: ResidentialThCCheckpoint;
  readonly heatingScenarioTail: ResidentialThCAnnualInput['heatingScenarioTail'];
  readonly installedUses: ResidentialThCInstalledUses;
  readonly ceilingFan?: undefined;
  readonly photovoltaic?: BuildingPhotovoltaicInstallation;
};
/** The edition of the annex by the date of the permit, for the trips of the lifts (AMB-491). Omit for that of 2026. */
export interface OfPermit { readonly edition?: AnnexEdition }
type DirectFamilyThCAnnualInput = ResidentialThCAnnualInput | ResidentialThermodynamicWaterHeaterThCAnnualInput |
  ResidentialAirToAirHeatingThCAnnualInput | ResidentialCooledAirToAirThCAnnualInput | ResidentialPairedJouleThCAnnualInput | ResidentialHeatingOnlyAirWaterHydronicThCAnnualInput | ResidentialGasRadiatorThCAnnualInput | ResidentialSharedGasRadiatorThCAnnualInput | ResidentialCooledSharedGasRadiatorThCAnnualInput | ResidentialPelletComplementaryThCAnnualInput | ResidentialManualLogComplementaryThCAnnualInput | ResidentialStandaloneGasHotWaterThCAnnualInput |
  ResidentialCooledStandaloneGasHotWaterThCAnnualInput;
export interface ResidentialSharedThCAnnualInput extends ResidentialSharedThCConfiguration {
  readonly weather: ThCWeatherYear & { readonly provenance: { readonly source: string; readonly id: string } };
  readonly initialCheckpoint: ResidentialSharedThCCheckpoint;
  readonly heatingScenarioTail: ResidentialThCAnnualInput['heatingScenarioTail'];
  readonly installedUses: ResidentialThCInstalledUses;
  /** REQ-078, AMB-049: the same actual fans as in Th-D. */
  readonly ceilingFan?: DhCeilingFanInstallation;
  readonly photovoltaic?: BuildingPhotovoltaicInstallation;
}
export class ResidentialThCAnnualInputError extends Error {
  constructor(readonly inputPaths: string[], message: string) { super(message); this.name = 'ResidentialThCAnnualInputError'; }
}
function requireInput(condition: boolean, paths: string[], message: string): asserts condition {
  if (!condition) throw new ResidentialThCAnnualInputError(paths, message);
}
/** The canonical Th-C electricity posts; `ThCElectricityUses` is keyed by exactly this list. */
export const THC_ELECTRICITY_USES = ['heating', 'cooling', 'ecs', 'lighting', 'ventilationAuxiliary', 'distributionAuxiliary',
  'occupantMobility'] as const;
const uses = THC_ELECTRICITY_USES;
export type ThCElectricityUses = Record<typeof uses[number], WattHours>;
type Service = 'heating' | 'ecs';
interface RecoveryEnergy { convective: WattHours; radiative: WattHours }
export interface ThCServicePeriod {
  freshDemand: WattHours;
  suppliedEnergy: WattHours;
  openingRemainder: WattHours;
  closingRemainder: WattHours;
}
/** REQ-097: named generation ledgers, never a fabricated aggregate generator. */
export interface PairedJouleHeatingPeriod {
  ordinary: { generatorId: string; generationId: string; freshDemand: WattHours; requestedEnergy: WattHours; suppliedEnergy: WattHours;
    consumedEnergy: WattHours; openingRemainder: WattHours; closingRemainder: WattHours; shortUndersizingHours: number; longUndersizingHours: number };
  towel: PairedJouleHeatingPeriod['ordinary'];
}
export interface GasHeatingPeriod {
  supplied: WattHours; thermalLoss: WattHours; auxiliary: WattHours; componentAmbient: WattHours; pump: WattHours;
  authorizedHours: number; activeHours: number; idleHours: number; disabledHours: number;
  generationRecovery: ThCPeriodEnergy['recovery']; hydraulicRecovery: ThCPeriodEnergy['recovery']; ecsRecovery: ThCPeriodEnergy['recovery'];
}
/** REQ-100: real owner ledgers, with group service separately reconciled. */
export interface PelletOwnerServicePeriod {
  generatorId: string; generationId: string; freshDemand: WattHours; requestedEnergy: WattHours; suppliedEnergy: WattHours;
  consumedElectricity: WattHours; openingRemainder: WattHours; closingRemainder: WattHours; shortUndersizingHours: number; longUndersizingHours: number;
}
export interface PelletHeatingPeriod {
  stove: PelletOwnerServicePeriod & { woodEnergy: WattHours; thermalLossEnergy: WattHours; auxiliaryEnergy: WattHours; componentAmbientEnergy: WattHours };
  electricB: PelletOwnerServicePeriod;
  electricBath: PelletOwnerServicePeriod;
  electricO?: PelletOwnerServicePeriod;
}
/** REQ-107: each actual manual-log owner has its own period and closing stock. */
export interface ManualLogOwnerServicePeriod {
  generatorId: string; generationId: string; freshDemand: WattHours; requestedEnergy: WattHours; suppliedEnergy: WattHours;
  consumedElectricity: WattHours; openingRemainder: WattHours; closingRemainder: WattHours; shortUndersizingHours: number; longUndersizingHours: number;
}
export interface ManualLogHeatingPeriod {
  stove: ManualLogOwnerServicePeriod & { woodEnergy: WattHours; thermalLossEnergy: WattHours; auxiliaryEnergy: WattHours; componentAmbientEnergy: WattHours };
  electricBath: ManualLogOwnerServicePeriod;
  electricAB?: ManualLogOwnerServicePeriod;
  electricA?: ManualLogOwnerServicePeriod;
  electricB?: ManualLogOwnerServicePeriod;
}
/**
 * Physical Th-C heating need, additive over the hours of one group.
 * ✅ Annexe III §8.1.3.6–.9, Eqs. 810/824 and §13.4.3.1.2 Eq. 2498.
 * The §8 energy requested by the emitter (Q_sys_ch^em) is the corresponding §13
 * emitter input (Q_req,ch^em). §4.6.3.1.3 identifies Q_sys_ch at emission and
 * distinguishes generation-entry need including distribution losses (Eq. 2499).
 */
export interface HeatingNeed {
  /** Useful room heat after effective seasonal authorisation. */
  readonly usefulRoomWh: WattHours;
  /** Integrated floor back loss (Eq. 795), zero for the other supported emitters. */
  readonly floorBackLossWh: WattHours;
  /** Useful room heat plus back loss. This is the O_B_Ch numerator before unit and area conversion (Eq. 2418). */
  readonly emitterRequestWh: WattHours;
}

/** Read the one actual group solve before apportioning demand among generators. */
function heatingNeed(heating: ThCHeatingStepResult, endHour: number): HeatingNeed {
  const { usefulRoomEnergy: usefulRoomWh, floorBackLoss: floorBackLossWh, emitterEnergyRequest: emitterRequestWh } = heating;
  if (![usefulRoomWh, floorBackLossWh, emitterRequestWh].every(value => Number.isFinite(value) && value >= 0)) {
    throw new Error(`Invalid Th-C heating need at end hour ${endHour}. Expected finite nonnegative room, back loss and emitter energies.`);
  }
  return { usefulRoomWh, floorBackLossWh, emitterRequestWh };
}

export interface ThCPeriodEnergy {
  wood?: ResidentialWoodAnnualEnergy;
  pelletHeating?: PelletHeatingPeriod;
  manualLogHeating?: ManualLogHeatingPeriod;
  standaloneGas?: ResidentialStandaloneNaturalGasAnnualEnergy;
  standaloneGasHotWater?: { supplied: WattHours; thermalLoss: WattHours; auxiliary: WattHours; componentAmbient: WattHours;
    activeHours: number; idleHours: number;
    generationRecovery: { opening: RecoveryEnergy; produced: RecoveryEnergy; injected: RecoveryEnergy; closing: RecoveryEnergy };
    ecsRecovery: { opening: RecoveryEnergy; produced: RecoveryEnergy; injected: RecoveryEnergy; closing: RecoveryEnergy } };
  sharedGas?: ResidentialSharedNaturalGasAnnualEnergy;
  /** In place of `sharedGas`: heat from a district heating network (AMB-251). */
  networkHeat?: ResidentialFuelAnnualEnergy<'NETWORK_HEAT', 'heating' | 'ecs'>;
  /** In place of `sharedGas`: the wood of a boiler for heating and hot water (AMB-280). A stove has `wood`. */
  sharedWood?: ResidentialFuelAnnualEnergy<'WOOD', 'heating' | 'ecs'>;
  sharedGasHeating?: GasHeatingPeriod;
  gas?: ResidentialNaturalGasAnnualEnergy;
  gasHeating?: GasHeatingPeriod;
  startHour: number;
  endHour: number;
  hours: number;
  electricity: { carrier: 'ELECTRICITY'; consumed: ThCElectricityUses; imported: ThCElectricityUses;
    totalConsumed: WattHours; totalImported: WattHours };
  heatingNeed: HeatingNeed;
  services: Record<Service, ThCServicePeriod>;
  pairedJouleHeating?: PairedJouleHeatingPeriod;
  ecsWaterDemand: WattHours;
  /** ✅ Eq1694, output Eqs2420/2429: uncorrected pedagogical ECS need (Wh). */
  ecsGrossPedagogicalNeed: WattHours;
  ecsPipeLoss: WattHours;
  recovery: { opening: RecoveryEnergy; produced: RecoveryEnergy; injected: RecoveryEnergy; closing: RecoveryEnergy };
  /** AMB-049: already inside the electricity for ventilation. All of it warms the group in the next hour. Zero in a cooled group. */
  ceilingFan?: { motorElectricity: WattHours; recoveredHeat: WattHours };
  /** Present only for the indirect tank; charge shortage is diagnostic, never an extra carry. */
  tankCharge?: { controllerRequest: WattHours; suppliedCharge: WattHours; unservedChargeDiagnostic: WattHours;
    deliveredDraw: WattHours; signedStandingLoss: WattHours; capSink: WattHours; storedEnergyChange: WattHours };
  /** Only with a buffer tank for heating (AMB-632). `supplied` is the heat of the heat pump and `delivered` that of the circuit. `longestOwed`: the most hours in a row with heat owed, counted from zero when the heating restarts (Eq. 1059). Above 72 the Cep is too low. */
  bufferTank?: BufferTankLedger & { hoursOwed: number; longestOwed: number; mostOwed: WattHours };
  /** REQ-080/081 CET generator ledger: ECS electricity = compressor + cycling + auxiliary (idle included). */
  thermodynamicWaterHeater?: ThermodynamicWaterHeaterPeriod;
  /** REQ-083 air/air heating ledger: heating electricity = compressor + cycling + auxiliary (idle included). */
  airToAirHeatPump?: AirToAirHeatPumpPeriod;
  /** REQ-098: actual heating-only HP and hydraulic component recovery, booked once. */
  independentCetRecovery?: ThCPeriodEnergy['recovery'];
  heatingOnlyAirWater?: { supplied: WattHours; consumed: WattHours; compressor: WattHours; cycling: WattHours;
    auxiliary: WattHours; idleAuxiliary: WattHours; pump: WattHours;
    recovery: { opening: RecoveryEnergy; produced: RecoveryEnergy; injected: RecoveryEnergy; closing: RecoveryEnergy } };
  /** REQ-087: present only with declared PV; `electricity.imported` is then Σ hourly Eq2535 values. */
  photovoltaic?: PhotovoltaicPeriod;
  /** The house's share of the car parks, already inside the lighting and ventilation posts. */
  carParks?: CarParkHour;
  /** The light of halls and stairs, already inside the lighting post. Only for flats. */
  commonParts?: { readonly lightingWh: number };
  /** AMB-435: the electric coils of balanced ventilation, already inside the electricity for heating. */
  ventilationCoils?: VentilationCoilsHour;
  /** The home's share of the lifts, which is the whole mobility post. */
  lifts?: LiftHour;
  /** AMB-195: the hot water loop. Its losses are inside `ecsPipeLoss` and its pump inside the distribution post. */
  hotWaterLoop?: HotWaterLoopHour;
  /** AMB-218: the heating pipes that homes share. Their losses are inside what the plant is asked for, and their pump inside the distribution post. */
  sharedHeatingPipes?: SharedHeatingPipesHour;
  /** REQ-089: present only for a cooled group; `electricity.consumed.cooling` equals its `consumed`. */
  cooling?: ThCCoolingPeriod;
  /** REQ-093: physical backup ledger plus the source-counted account whose `consumed` is inside `heating`. */
  heatingBackup?: SharedHeatingBackupPeriod;
  /** AMB-227: the gas boiler behind the heat pump, with its gas in `boilerBackupGas`. */
  boilerBackup?: BoilerBackupPeriod['details'];
  boilerBackupGas?: BoilerBackupPeriod['gas'];
  /** AMB-089: heat asked of and supplied by the electric emitter beside the radiators; `consumed` is inside `heating`. */
  electricEmitter?: { fresh: WattHours; supplied: WattHours; consumed: WattHours };
  /** Only for homes of one group with different equipment (AMB-372): what each sort gave and used. */
  sortsOfHomes?: readonly SortOfHomesEnergy[];
  /** AMB-115: the electric heaters beside an air unit, already inside the heating service. The unit has `airToAirHeatPump`. */
  electricHeaters?: AirUnitHeatersPeriod;
  /** AMB-332: the radiators with computers. All but `uncounted` is already inside the heating service and its electricity. */
  radiatorsWithComputers?: RadiatorsWithComputersPeriod;
  /** REQ-094: the second heater in the tank. `consumed` is electricity and is included once in ECS electricity. For a boiler it is that of its fan and pump. */
  integratedTankBackup?: { requested: WattHours; supplied: WattHours; consumed: WattHours; saturatedHours: number };
  /** Only with a solar water heater. The pump and the element are inside `electricity.consumed.ecs`. */
  solarWaterHeater?: SolarWaterHeaterPeriod;
}
/** REQ-093: Joule backup Wh, Eqs. 1065–1070. It rests while the heating restarts (AMB-081). */
export interface SharedHeatingBackupPeriod {
  /** Σ Q_req at the backup: the heat pump's remainder in the hours it was called (in season, A:23818). */
  requested: WattHours;
  supplied: WattHours;
  /** Q_cons = Q_fou (Eq1067). */
  consumed: WattHours;
  calledHours: number;
  /** Called hours ending at P_ngen with a remainder left, i.e. the Eq1034 carry passes the backup. */
  saturatedHours: number;
}
/** REQ-093: one hour of the backup. Off-season it is not called and books nothing. */
export interface SharedHeatingBackupHourLedger {
  readonly called: boolean;
  readonly requested: WattHours;
  readonly supplied: WattHours;
  readonly consumed: WattHours;
  readonly remaining: WattHours;
  readonly loadingRatio: number;
}
/** REQ-089: the cooling service and cooling-generator ledger of a period (Wh, magnitudes). */
export interface ThCCoolingPeriod {
  /** Σ fresh |Q_req_gen_fr| = |Q_sys_fr| on the lossless fictitious network (no latent load, AMB-064). */
  freshDemand: WattHours;
  supplied: WattHours;
  /** Eq1015 carry entering and leaving the period. */
  openingRemainder: WattHours;
  closingRemainder: WattHours;
  /**
   * Diagnostics of the disabled cooling generator (A 23486), whose whole request is reported and carried (Eq1028):
   * the hours disabled with a pending carry (> 0) and the largest such carry. The carry is a stock, so it is not
   * summed over hours; the hourly `ineffectiveRequest` is that hour's pending carry.
   */
  hoursDisabledWithPendingCarry: number;
  maxPendingCarryWh: WattHours;
  consumed: WattHours;
  compressor: WattHours;
  cycling: WattHours;
  /** All Waux0 booked to the cooling post, operating or idle. */
  auxiliary: WattHours;
  /** The Eq1324 part of `auxiliary`: hours with no supplied cooling. */
  idleAuxiliary: WattHours;
  /** Eq1334 heat rejected to outdoor air (positive; diagnostic only). */
  sourceExchange: WattHours;
  authorizedHours: number;
  operatingHours: number;
  idleHours: number;
  /** Authorised hours with a positive request whose (θext, θi,moy) lies outside §8.23.3.7.3 limits. */
  hoursOutsideLimitsWithRequest: number;
  /** Eq1062 longest run of consecutive undersized hours, and the hours beyond the Eqs1063–1064 6 h / 72 h thresholds. */
  maximumConsecutiveUndersizedHours: number;
  shortUndersizingHours: number;
  longUndersizingHours: number;
  /** Supplied / consumed over the period; null without supplied cooling. */
  effectiveEer: number | null;
}
/** REQ-089: one hour of the cooled group. */
export interface ThCCoolingHourLedger {
  readonly seasonType: 'COOLING' | 'MID' | 'HEATING' | 'MIXED';
  readonly effectiveCoolingAuthorized: boolean;
  readonly relaunchTarget: number;
  readonly correctedCoolingSetpointC: number;
  readonly freshDemand: WattHours;
  readonly requested: WattHours;
  readonly supplied: WattHours;
  readonly remaining: WattHours;
  readonly ineffectiveRequest: WattHours;
  readonly consumed: WattHours;
  readonly compressor: WattHours;
  readonly cycling: WattHours;
  readonly auxiliary: WattHours;
  readonly sourceExchange: WattHours;
  readonly authorized: boolean;
  readonly idleOnly: boolean;
  readonly outsideLimits: boolean;
  readonly loadingRatio: number;
  readonly upstreamAirC: number;
  readonly downstreamAirC: number;
  readonly fullLoadEer: number;
  readonly undersizedHours: number;
  readonly shortUndersizing: boolean;
  readonly longUndersizing: boolean;
  /** AMB-262, only with ducted indoor units: their fans, already inside the ventilation, and the cold that dries the air, inside `freshDemand`. */
  readonly indoorUnits?: { readonly fanElectricity: WattHours; readonly dryingEnergy: WattHours };
}
export interface AirToAirHeatPumpPeriod {
  supplied: WattHours;
  consumed: WattHours;
  compressor: WattHours;
  cycling: WattHours;
  /** All Waux0 booked in authorised hours, operating or idle. */
  auxiliary: WattHours;
  /** The Eq1324 part of `auxiliary`: authorised hours with no supplied heat. */
  idleAuxiliary: WattHours;
  /** Eq1332 signed upstream exchange (exterior air; diagnostic only). */
  sourceExchange: WattHours;
  authorizedHours: number;
  operatingHours: number;
  idleHours: number;
  /** Authorised hours with a positive request whose (θext, θi,moy) lies outside §8.23.3.7.3 limits. */
  hoursOutsideLimitsWithRequest: number;
  /** Supplied / consumed over the period; null without supplied heat. */
  effectiveCop: number | null;
  /**
   * REQ-089, reversible machine only: hours with the heating mode disabled (A 23561) and a pending carry (> 0), and the
   * largest such carry (a stock, never summed over hours; Eq1028 carries it).
   */
  hoursDisabledWithPendingCarry?: number;
  maxPendingCarryWh?: WattHours;
}
export interface AirToAirHeatPumpHourLedger {
  readonly supplied: WattHours;
  readonly consumed: WattHours;
  readonly compressor: WattHours;
  readonly cycling: WattHours;
  readonly auxiliary: WattHours;
  readonly sourceExchange: WattHours;
  readonly authorized: boolean;
  readonly idleOnly: boolean;
  readonly outsideLimits: boolean;
  readonly requested: WattHours;
  readonly loadingRatio: number;
  readonly upstreamAirC: number;
  readonly downstreamAirC: number;
  readonly fullLoadCop: number;
  /** REQ-089, reversible machine only: the request of a disabled heating mode, i.e. this hour's pending carry (diagnostic). */
  readonly ineffectiveRequest?: WattHours;
}
export interface PhotovoltaicHour extends PhotovoltaicBalanceHour {
  readonly fields: readonly { readonly fieldId: string; readonly production: WattHours; readonly dcPowerW: number;
    readonly lim: 0 | 1; readonly moduleC: number; readonly effectiveIrradiance: number }[];
}
export interface ThermodynamicWaterHeaterPeriod {
  suppliedCharge: WattHours;
  consumed: WattHours;
  compressor: WattHours;
  cycling: WattHours;
  /** All Waux0 booked in called hours, charging or idle. */
  auxiliary: WattHours;
  /** The Eq1324 part of `auxiliary`: called hours with no supplied charge (REQ-081). */
  idleAuxiliary: WattHours;
  calledHours: number;
  chargingHours: number;
  idleHours: number;
  /** Hours with a positive controller request whose air or corrected θaval lies outside §8.23.3.7.3 limits. */
  hoursOutsideLimitsWithRequest: number;
  /** Only with extracted air as the source: hours with heat in which the flow of the air limits the power (AMB-173). */
  hoursLimitedByExtractedAir?: number;
  /** Mean Eq1299 LR over charging hours; null without charge. */
  meanLoadingRatioWhileCharging: number | null;
  loadingRatioSum: number;
  /** Supplied / consumed over the period; null without charge. */
  effectiveCop: number | null;
  /** AMB-063 correction applied in charging hours. */
  maximumCorrectionK: number;
  correctionKSum: number;
  /** Only with several sorts of water heaters, or another number of tanks than homes: what each did (AMB-193). */
  heaters?: WaterHeaterPeriod[];
}
/** One sort of water heater over the period, for the mean home. */
export interface WaterHeaterPeriod extends Pick<WaterHeaterHour, 'assemblyId' | 'tanksPerHome' | 'volumeLitres'> {
  deliveredDrawWh: number;
  baseChargeWh: number;
  backupChargeWh?: number;
  consumedWh: number;
  signedStandingLossWh: number;
}
export interface ThermodynamicWaterHeaterHourLedger {
  /** Only with several sorts of water heaters, or another number of tanks than homes (AMB-193). */
  readonly heaters?: readonly WaterHeaterHour[];
  /** With `heaters`: the power at rest of the sorts that heat nothing in this hour. */
  readonly idleAuxiliary?: WattHours;
  readonly suppliedCharge: WattHours;
  readonly consumed: WattHours;
  readonly compressor: WattHours;
  readonly cycling: WattHours;
  readonly auxiliary: WattHours;
  readonly called: boolean;
  readonly idleOnly: boolean;
  readonly loadingRatio: number;
  readonly effectiveCop: number | null;
  readonly exchangerViewC: number;
  readonly correctionK: number;
  readonly downstreamWaterC: number;
  readonly outsideLimits: boolean;
  readonly requested: WattHours;
  /** Only with extracted air as the source: the air in front of the machine, and whether its flow limits the heat (AMB-173). */
  readonly extractedAir?: ExtractedAirHour & { readonly limitsHeat: boolean };
}
export interface ResidentialThCHour {
  readonly wood?: ResidentialWoodAnnualEnergy;
  readonly pelletHeating?: ReturnType<typeof calculatePelletComplementaryHeatingHour>;
  readonly manualLogHeating?: ReturnType<typeof calculateManualLogComplementaryHeatingHour>;
  readonly standaloneGas?: ResidentialStandaloneNaturalGasAnnualEnergy;
  readonly standaloneGasHotWater?: { generation: ReturnType<typeof calculateInstantaneousNaturalGasWaterHeaterHour>;
    producedGenerationRecovery: RecoveryEnergy; injectedGenerationRecovery: RecoveryEnergy;
    producedEcsRecovery: RecoveryEnergy; injectedEcsRecovery: RecoveryEnergy };
  readonly sharedGas?: ResidentialSharedNaturalGasAnnualEnergy;
  readonly networkHeat?: ResidentialFuelAnnualEnergy<'NETWORK_HEAT', 'heating' | 'ecs'>;
  readonly sharedWood?: ResidentialFuelAnnualEnergy<'WOOD', 'heating' | 'ecs'>;
  readonly sharedGasHeating?: Omit<NonNullable<ResidentialThCHour['gasHeating']>, 'generation'> & { generation: SharedBoilerHour };
  readonly gas?: ResidentialNaturalGasAnnualEnergy;
  readonly gasHeating?: { generation: ReturnType<typeof calculateNaturalGasCondensingBoilerHour>; pump: WattHours;
    producedGenerationRecovery: RecoveryEnergy; injectedGenerationRecovery: RecoveryEnergy;
    producedHydraulicRecovery: RecoveryEnergy; injectedHydraulicRecovery: RecoveryEnergy;
    producedEcsRecovery: RecoveryEnergy; injectedEcsRecovery: RecoveryEnergy };
  readonly endHour: number;
  readonly month: number;
  /** Wh consumed; imported is identical without PV, else in `photovoltaic.imported` (Eq2535). */
  readonly electricity: ThCElectricityUses;
  /** The house's share of the car parks, already inside `electricity.lighting` and `electricity.ventilationAuxiliary`. */
  readonly carParks?: CarParkHour;
  /** The light of halls and stairs, already inside `electricity.lighting`. Only for flats. */
  readonly commonParts?: { readonly lightingWh: number };
  /** AMB-435: the electric coils of balanced ventilation, already inside `electricity.heating`. */
  readonly ventilationCoils?: VentilationCoilsHour;
  /** The home's share of the lifts, which is the whole of `electricity.occupantMobility`. */
  readonly lifts?: LiftHour;
  /** AMB-195: present only with a hot water loop. */
  readonly hotWaterLoop?: HotWaterLoopHour;
  /** AMB-218: present only with heating pipes that homes share. */
  readonly sharedHeatingPipes?: SharedHeatingPipesHour;
  readonly heatingNeed: HeatingNeed;
  readonly services: Record<Service, { freshDemand: WattHours; requestedEnergy: WattHours;
    suppliedEnergy: WattHours; remainingEnergy: WattHours }>;
  readonly pairedJouleHeating?: ReturnType<typeof calculatePairedJouleTowelGenerationHour>;
  readonly heatingOnlyAirWater?: { generation: ReturnType<typeof calculateAirWaterHeatPumpHour>;
    operatingWaterC: number; pump: WattHours; cetProducedRecovery: RecoveryEnergy; cetInjectedRecovery: RecoveryEnergy; producedRecovery: RecoveryEnergy; injectedRecovery: RecoveryEnergy };
  readonly coolingWater?: CoolingWaterHour;
  readonly ecsWaterDemand: WattHours;
  /** ✅ Eq1694: reporting only; excludes pipe losses and never feeds generation. */
  readonly ecsGrossPedagogicalNeed: WattHours;
  readonly ecsPipeLoss: WattHours;
  readonly producedRecovery: RecoveryEnergy;
  readonly injectedRecovery: RecoveryEnergy;
  readonly ceilingFan?: ThCCeilingFanLedger;
  readonly thermal: ResidentialThCState['thermal'];
  readonly operativeTemperature: ResidentialThCState['operativeTemperature'];
  readonly humidity: ResidentialThCState['humidity'];
  readonly effectiveHeatingAuthorized: boolean;
  readonly restartHeatingTarget: ResidentialThCState['restartHeatingTarget'];
  readonly undersizing: HourOf<typeof prepareResidentialThCSequence>['undersizing'];
  readonly tankCharge?: NonNullable<ThCPeriodEnergy['tankCharge']>;
  readonly bufferTank?: HeatingBufferHour;
  readonly thermodynamicWaterHeater?: ThermodynamicWaterHeaterHourLedger;
  readonly airToAirHeatPump?: AirToAirHeatPumpHourLedger;
  /** REQ-086/087: present only with declared PV; `electricity` stays the consumed ledger. */
  readonly photovoltaic?: PhotovoltaicHour;
  /** REQ-089: present only for a cooled group. */
  readonly cooling?: ThCCoolingHourLedger;
  /** REQ-093: present only with a declared shared-generation Joule heating backup. */
  readonly heatingBackup?: SharedHeatingBackupHourLedger;
  /** AMB-227: the gas boiler behind the heat pump. */
  readonly boilerBackup?: NonNullable<HourOf<typeof prepareResidentialSharedThCSequence>['connected']['boilerBackup']>;
  readonly solarWaterHeater?: Readonly<SolarWaterHeaterPeriod>;
  readonly integratedTankBackup?: { requested: WattHours; supplied: WattHours; consumed: WattHours; remaining: WattHours };
  /** AMB-089: present only with an electric emitter beside the radiators. */
  readonly sortsOfHomes?: readonly SortOfHomesEnergy[];
  readonly electricEmitter?: { readonly fresh: WattHours; readonly requested: WattHours; readonly supplied: WattHours;
    readonly consumed: WattHours; readonly remaining: WattHours };
  /** AMB-115: present only with electric heaters beside an air unit. */
  readonly electricHeaters?: AirUnitHeatersLedger;
  /** AMB-332: present only with radiators that heat with computers. */
  readonly radiatorsWithComputers?: RadiatorsWithComputersHour;
  readonly shared?: { readonly generationAmbient: number; readonly ecsRuntimeFraction: number;
    readonly heatingAvailableFraction: number; readonly commonIdleDiagnostic: WattHours;
    readonly chargeTemperature: ReturnType<ReturnType<typeof prepareIndirectHpStorage>['chargeTemperature']>;
    readonly uncorrectedEcsPoint: ReturnType<typeof sampleSharedEcsFullLoadPoint> };
}

const same = (period: ThCPeriodEnergy) => period;
/** The period of a home that takes heat from a network (AMB-251) or burns wood (AMB-280) in place of gas. */
function buyingInPlaceOfGas({ kind }: { readonly kind: string }): (period: ThCPeriodEnergy) => ThCPeriodEnergy {
  const none = wattHours(0);
  if (kind !== 'HEAT_NETWORK_SUBSTATION' && kind !== 'WOOD_BOILER') return same;
  return ({ sharedGas: _none, ...period }) => {
    void _none;
    return { ...period, ...(kind === 'WOOD_BOILER' ? { sharedWood: accountOf('WOOD', none, none, none) } : { networkHeat: accountOf('NETWORK_HEAT', none, none, none) }) };
  };
}

// ✅ Non-leap conventional weather-year months, independent of scenario weeks/DST.
const monthHours = [744, 672, 744, 720, 744, 720, 744, 744, 720, 744, 720, 744] as const;
const absentUses: readonly (keyof ResidentialThCInstalledUses)[] = ['ecsCirculation', 'electricalStorage'];
function requireProvenance(value: { readonly source: string; readonly id: string } | undefined, path: string) {
  requireInput(typeof value?.source === 'string' && value.source.trim().length > 0 &&
    typeof value.id === 'string' && value.id.trim().length > 0, [path], 'Th-C year requires named source and id provenance.');
}
function validateYear(input: DirectFamilyThCAnnualInput | ResidentialSharedThCAnnualInput): number[] {
  requireInput(validThCAssessedVentilationYear(input),
    ['system.extract.assessment', 'assessedVentilationYear', 'airInlets'],
    'Th-C assessed hygro requires one identified installed assessment and actual inlet/fan basis applicable to the full evaluated year.');
  requireInput(input?.initialCheckpoint?.kind === 'CALLER_AUTHORED_START' &&
    input.initialCheckpoint.state?.endHour === 0 && input.initialCheckpoint.seasonHistory?.length === 0,
    ['initialCheckpoint'], 'A complete annual Th-C result requires an explicit hour0 checkpoint, not a resumed partial year.');
  requireInput(input.weather?.scenario === 'Th-BC' && input.weather.coldWaterTemperatureSource === 'EXPLICIT_HOURLY' &&
    typeof input.weather.data?.getHour === 'function' && input.weather.data.data.length === 8760,
    ['weather'], 'Th-C year requires8760 actual Th-BC hours with explicit hourly Teau.');
  requireProvenance(input.weather.provenance, 'weather.provenance');
  const site = input.weather.data.location; const buildingSite = input.building?.location;
  requireInput(site !== undefined && buildingSite !== undefined && site.zone === buildingSite.climateZone &&
    site.altitude === buildingSite.altitude && site.latitude === buildingSite.latitude && site.longitude === buildingSite.longitude &&
    input.siteAltitude === buildingSite.altitude, ['weather.data.location', 'building.location', 'siteAltitude'],
  'Th-C weather and pressure calculation must belong to the declared building site.');
  requireInput(Array.isArray(input.heatingScenarioTail?.selectors) && input.heatingScenarioTail.selectors.length === 6 &&
    input.heatingScenarioTail.selectors.every(value => value === -1 || value === 0 || value === 1),
  ['heatingScenarioTail.selectors'], 'Th-C year requires six explicit beyond-year heating selectors.');
  requireProvenance(input.heatingScenarioTail.provenance, 'heatingScenarioTail.provenance');
  for (const key of absentUses) requireInput(input.installedUses?.[key] === 'NONE', [`installedUses.${key}`],
    `Th-C annual family requires explicit NONE for ${key}; installed unsupported loads are not zeroed.`);
  requireInput(input.installedUses?.ceilingFans === 'NONE' || input.installedUses?.ceilingFans === 'CEILING_FAN',
    ['installedUses.ceilingFans'], 'Th-C year requires an explicit installed ceiling-fan selection.');
  requireInput(input.installedUses?.localElectricityProduction === 'NONE' || input.installedUses?.localElectricityProduction === 'PHOTOVOLTAIC',
    ['installedUses.localElectricityProduction'],
    'Th-C annual family requires explicit NONE or PHOTOVOLTAIC local production; other producers are not zeroed.');
  const months: number[] = [];
  for (let month = 0; month < 12; month++) for (let index = 0; index < monthHours[month]; index++) months.push(month + 1);
  for (let hour = 0; hour < 8760; hour++) {
    const row = input.weather.data.getHour(hour);
    requireInput(row?.hour === hour && row.month === months[hour] &&
      typeof row.coldWaterTemperature === 'number' && Number.isFinite(row.coldWaterTemperature),
      [`weather.data[${hour}]`], `Th-C weather row${hour} requires matching UTC hour/month and finite explicit Teau.`);
  }
  return months;
}
/** REQ-086/087: the declared building PV fields, or none; the selection and the declaration must agree. */
function preparePhotovoltaic(input: DirectFamilyThCAnnualInput | ResidentialSharedThCAnnualInput):
  readonly PreparedPhotovoltaicField[] | undefined {
  const selected = input.installedUses.localElectricityProduction === 'PHOTOVOLTAIC';
  requireInput(selected === (input.photovoltaic !== undefined), ['installedUses.localElectricityProduction', 'photovoltaic'],
    'Th-C local production selection requires exactly its building photovoltaic declaration.');
  if (!selected) return undefined;
  // REQ-090: PV reads the hourly ledger, including actual cooling in a cooled group (REQ-089).
  const asks = (id: 'INVERTER_CURVE_POINTS' | 'PANEL_TILT_AS_RADIANS') => usesEnergyRule(input.comparisonProfile, id);
  try { return prepareBuildingPhotovoltaic(input.photovoltaic!, { listedLoads: asks('INVERTER_CURVE_POINTS'), degreesAsRadians: asks('PANEL_TILT_AS_RADIANS') }); }
  catch (error) {
    if (error instanceof PhotovoltaicDeclarationError) {
      throw new ResidentialThCAnnualInputError([`photovoltaic${error.inputPath}`], error.message);
    }
    throw error;
  }
}
/** Σ Pond of the building fields (Eq2524) and the Eqs2527–2535 balance for one Th-C hour. */
/** §§10.3 and 10.4: the house's share of the car parks of its project, or none. */
function prepareHouseCarParks({ installedUses, building, comparisonProfile }: DirectFamilyThCAnnualInput | ResidentialSharedThCAnnualInput) {
  const { carParks, parkingLighting, parkingVentilation } = installedUses;
  requireInput(parkingLighting === (carParks === undefined ? 'NONE' : 'CAR_PARK'), ['installedUses.parkingLighting', 'installedUses.carParks'],
    'Th-C car park lighting selection requires exactly the declared car parks.');
  const ventilated = carParks?.parks?.some(park => park?.ventilation !== 'NONE') === true;
  requireInput(parkingVentilation === (ventilated ? 'CAR_PARK' : 'NONE'), ['installedUses.parkingVentilation', 'installedUses.carParks'],
    'Th-C car park ventilation selection requires exactly a ventilated car park.');
  if (carParks === undefined) return undefined;
  const own = globalThis.structuredClone(carParks);
  try { return prepareCarParks(own, Number(resolveBuildingRegulatoryReferenceSurface(building).surface.value), usesEnergyRule(comparisonProfile, 'CAR_PARK_DETECTED_ALL_DAY')); }
  catch (error) {
    if (error instanceof CarParkDeclarationError) throw new ResidentialThCAnnualInputError([`installedUses.carParks${error.inputPath}`], error.message);
    throw error;
  }
}
/** §7.2, Eqs. 791–793: the light of halls and stairs, only for flats. */
function prepareCommonPartsLight({ installedUses, building, comparisonProfile }: DirectFamilyThCAnnualInput | ResidentialSharedThCAnnualInput) {
  const flats = building.zones[0]?.usage === UsageType.COLLECTIVE_HOUSING;
  requireInput(installedUses.commonAreaLighting === (flats ? 'HALLS_AND_STAIRS' : 'NONE'), ['installedUses.commonAreaLighting'],
    'Th-C counts the light of halls and stairs exactly for flats (§7.2): declare HALLS_AND_STAIRS for flats and NONE for a house.');
  if (!flats || usesEnergyRule(comparisonProfile, 'NO_HALL_LIGHT')) return undefined;
  const area = Number(resolveBuildingRegulatoryReferenceSurface(building).surface.value);
  return (iteration: number) => commonPartsLight(area, iteration);
}
/** §10.1: the home's share of the lifts of its building, or none. */
function prepareHomeLifts({ installedUses, building, edition, comparisonProfile }: (DirectFamilyThCAnnualInput | ResidentialSharedThCAnnualInput) & OfPermit, flatsOfZone?: FlatsOfZone) {
  const { lifts, occupantMobility } = installedUses, zone = building.zones[0]!, flats = flatsOfZone ?? zone.dwellingInfo;
  requireInput(occupantMobility === (lifts === undefined ? 'NONE' : 'LIFTS'), ['installedUses.occupantMobility', 'installedUses.lifts'],
    'Th-C mobility selection requires exactly the declared lifts. Escalators are not calculated.');
  if (lifts === undefined) return undefined;
  requireInput(zone.usage === UsageType.COLLECTIVE_HOUSING, ['installedUses.lifts'], 'Table 310 has no trips for the lift of a house (§10.1).');
  const own = globalThis.structuredClone(lifts), area = own.zones?.find(({ id }) => id === zone.id)?.averageDwellingArea;
  // Equal but for rounding: the area can be a mean over groups.
  requireInput(area === undefined || Math.abs(area - (flats?.averageDwellingArea ?? Number.NaN)) <= 1e-9 * area, ['installedUses.lifts.zones', 'building.zones[0].dwellingInfo.averageDwellingArea'],
    'The mean area of the flats is the same in the lifts and in the zone.');
  try { return prepareLifts(own, zone.id, edition, usesEnergyRule(comparisonProfile, 'LIFT_TRIPS') ? 'OWN_HYPOTHESIS:LIFT_TRIPS' : undefined); }
  catch (error) {
    if (error instanceof LiftDeclarationError) throw new ResidentialThCAnnualInputError([`installedUses.lifts${error.inputPath}`], error.message);
    throw error;
  }
}
interface SharedUsesHour { readonly ventilationCoils?: VentilationCoilsHour; readonly carParks?: CarParkHour; readonly lifts?: LiftHour; readonly commonParts?: { readonly lightingWh: number }; readonly hotWaterLoop?: HotWaterLoopHour; readonly sharedHeatingPipes?: SharedHeatingPipesHour }
/** What a home uses in the shared parts of its building or project. */
function prepareSharedUses(input: DirectFamilyThCAnnualInput | ResidentialSharedThCAnnualInput, flatsOfZone?: FlatsOfZone) {
  const carParks = prepareHouseCarParks(input), light = prepareCommonPartsLight(input), lifts = prepareHomeLifts(input, flatsOfZone);
  return (iteration: number): SharedUsesHour => ({ ...(carParks === undefined ? {} : { carParks: carParks.hour(iteration) }),
    ...(light === undefined ? {} : { commonParts: { lightingWh: light(iteration) } }),
    ...(lifts === undefined ? {} : { lifts: lifts.hour(iteration) }) });
}
/** What the pipes between a shared plant and the home lose. Their pump is still to be added for hot water only: the heating circuit has counted its own. */
const pipesOfBuilding = ({ loop }: { readonly loop?: HotWaterLoopHour, readonly pipeLoss?: WattHours }, network: { readonly sharedPipes?: SharedHeatingPipesHour } | undefined): Pick<SharedUsesHour, 'hotWaterLoop' | 'sharedHeatingPipes'> => ({
  ...(loop === undefined ? {} : { hotWaterLoop: loop }), ...(network?.sharedPipes === undefined ? {} : { sharedHeatingPipes: network.sharedPipes }) });
/** AMB-435: the coils in balanced ventilation, when it has any. */
const coilsOf = (ventilation: object): Pick<SharedUsesHour, 'ventilationCoils'> => {
  const { coils } = ventilation as { readonly coils?: VentilationCoilsHour };
  return coils === undefined ? {} : { ventilationCoils: coils };
};
/** Eqs. 2510 and 2511: the light counts as lighting and the fans as ventilation. The lifts are the whole mobility post. Eqs. 1750 and 2505: the pump of a hot water loop counts as distribution. */
function withSharedUses(electricity: ThCElectricityUses, { carParks, commonParts, hotWaterLoop, lifts, ventilationCoils: coils }: SharedUsesHour): ThCElectricityUses {
  // A coil is a generation of its own that heats with electricity (§8.11, Eq. 940, and §8.18).
  const warmed = coils === undefined ? electricity : { ...electricity, heating: wattHours(electricity.heating + coils.frostWh + coils.preheatingWh) };
  const pumped = hotWaterLoop === undefined ? warmed : { ...warmed, distributionAuxiliary: wattHours(electricity.distributionAuxiliary + hotWaterLoop.pumpWh) };
  const moved = lifts === undefined ? pumped : { ...pumped, occupantMobility: wattHours(lifts.liftsWh) };
  const lit = commonParts === undefined ? moved : { ...moved, lighting: wattHours(moved.lighting + commonParts.lightingWh) };
  return carParks === undefined ? lit : { ...lit, lighting: wattHours(lit.lighting + carParks.lightingWh),
    ventilationAuxiliary: wattHours(lit.ventilationAuxiliary + carParks.ventilationWh) };
}
/** The pipes of the building in one more hour. */
const addedPipes = (sum: HotWaterLoopHour | undefined, hour: HotWaterLoopHour): HotWaterLoopHour => ({
  insideLossWh: (sum?.insideLossWh ?? 0) + hour.insideLossWh, outsideLossWh: (sum?.outsideLossWh ?? 0) + hour.outsideLossWh, pumpWh: (sum?.pumpWh ?? 0) + hour.pumpWh });
function accumulateSharedUses(period: ThCPeriodEnergy, { carParks, commonParts, lifts, hotWaterLoop, sharedHeatingPipes, ventilationCoils: coils }: SharedUsesHour): void {
  if (coils !== undefined) period.ventilationCoils = { frostWh: (period.ventilationCoils?.frostWh ?? 0) + coils.frostWh, preheatingWh: (period.ventilationCoils?.preheatingWh ?? 0) + coils.preheatingWh };
  if (hotWaterLoop !== undefined) period.hotWaterLoop = addedPipes(period.hotWaterLoop, hotWaterLoop);
  if (sharedHeatingPipes !== undefined) period.sharedHeatingPipes = addedPipes(period.sharedHeatingPipes, sharedHeatingPipes);
  accumulateCarParks(period, carParks);
  if (lifts !== undefined) period.lifts = { liftsWh: (period.lifts?.liftsWh ?? 0) + lifts.liftsWh };
  if (commonParts !== undefined) period.commonParts = { lightingWh: (period.commonParts?.lightingWh ?? 0) + commonParts.lightingWh };
}
function accumulateCarParks(period: ThCPeriodEnergy, hour: CarParkHour | undefined): void {
  if (hour !== undefined) period.carParks = { lightingWh: (period.carParks?.lightingWh ?? 0) + hour.lightingWh,
    ventilationWh: (period.carParks?.ventilationWh ?? 0) + hour.ventilationWh };
}
function photovoltaicHour(fields: readonly PreparedPhotovoltaicField[], weather: ThCWeatherYear, endHour: number,
  consumed: ThCElectricityUses, householdAppliances: WattHours, homes: number, panels: ZoneOnPanels | undefined): PhotovoltaicHour {
  const share = shareOfPanels(THC_ELECTRICITY_USES.reduce<number>((sum, use) => sum + consumed[use], householdAppliances), endHour, homes, panels);
  const iteration = endHour - 1;
  const row = weather.data.getHour(iteration);
  const fieldHours = fields.map(field => ({ fieldId: field.declaration.fieldId, hour: calculatePhotovoltaicFieldHour(field, iteration, row) }));
  const production = wattHours(fieldHours.reduce((sum, entry) => sum + entry.hour.production, 0) * share);
  return { ...calculateBuildingSelfConsumptionHour({ endHour, consumed, householdAppliances, production }),
    fields: fieldHours.map(({ fieldId, hour }) => ({ fieldId, production: wattHours(hour.production * share), dcPowerW: hour.dcPowerW, lim: hour.lim,
      moduleC: hour.moduleC, effectiveIrradiance: hour.effectiveIrradiance })) };
}
function withPhotovoltaic<T extends ThCPeriodEnergy>(period: T, selected: boolean): T {
  return selected ? { ...period, photovoltaic: beginPhotovoltaicPeriod() } : period;
}
function zeroUses(): ThCElectricityUses {
  // Empty sums; cooling/distribution/mobility remain zero only for the admitted topology.
  return { heating: wattHours(0), cooling: wattHours(0), ecs: wattHours(0), lighting: wattHours(0),
    ventilationAuxiliary: wattHours(0), distributionAuxiliary: wattHours(0), occupantMobility: wattHours(0) };
}
function recovery(value: { readonly convective: number; readonly radiative: number }): RecoveryEnergy {
  // Complete one-hour steps: source recovery power in W ×1h gives ledger Wh.
  return { convective: wattHours(value.convective), radiative: wattHours(value.radiative) };
}
function beginPeriod(startHour: number, previous: ResidentialThCState, withCeilingFan: boolean,
  withHeatPump: boolean, tanksOfOthers?: readonly number[]): ThCPeriodEnergy {
  const withCet = previous.thermodynamicWaterHeater !== undefined;
  const ordinaryPeriod = beginPeriodWithoutHeatPump(startHour, previous, withCeilingFan, withCet, tanksOfOthers);
  // REQ-095: backup sensor history exists exactly when the prepared CET owns an integrated element.
  const tanks = previous.thermodynamicWaterHeater === undefined ? [] : tanksOfCheckpoint(previous.thermodynamicWaterHeater);
  const period = tanks.every(tank => tank.olderBackupSensorTemperature === undefined) ? ordinaryPeriod
    : { ...ordinaryPeriod, integratedTankBackup: { requested: wattHours(0), supplied: wattHours(0), consumed: wattHours(0), saturatedHours: 0 } };
  return withHeatPump ? { ...period, airToAirHeatPump: { supplied: wattHours(0), consumed: wattHours(0),
    compressor: wattHours(0), cycling: wattHours(0), auxiliary: wattHours(0), idleAuxiliary: wattHours(0),
    sourceExchange: wattHours(0), authorizedHours: 0, operatingHours: 0, idleHours: 0,
    hoursOutsideLimitsWithRequest: 0, effectiveCop: null } } : period;
}
function beginPeriodWithoutHeatPump(startHour: number, previous: ResidentialThCState, withCeilingFan: boolean,
  withCet: boolean, tanksOfOthers?: readonly number[]): ThCPeriodEnergy {
  const log = previous.manualLogHeating;
  const logOpening = log === undefined ? undefined : (() => {
    if (log.electricAB !== undefined) return wattHours(log.stove.remainingEnergy + log.electricBath.remainingEnergy + log.electricAB.remainingEnergy);
    if (log.electricA === undefined || log.electricB === undefined) throw new Error('Distinct log principal owners require both actual predecessor stocks.');
    return wattHours(log.stove.remainingEnergy + log.electricBath.remainingEnergy + log.electricA.remainingEnergy + log.electricB.remainingEnergy);
  })();
  const owed = owedToOtherHomes(previous.sharedGasHeating?.unlikeHomes, tanksOfOthers);
  const period = beginPeriodFromOpening(startHour, logOpening !== undefined ? logOpening : previous.pelletHeating !== undefined
    ? wattHours(previous.pelletHeating.stove.remainingEnergy + previous.pelletHeating.electricB.remainingEnergy + previous.pelletHeating.electricBath.remainingEnergy + (previous.pelletHeating.electricO === undefined ? 0 : previous.pelletHeating.electricO.remainingEnergy))
    : previous.towelHeating === undefined ? wattHours(previous.carry.heating.remainingEnergy + airUnitHeatersOpening(previous.electricHeaters) + (previous.electricEmitter?.remainingEnergy ?? 0) + owed.heating)
    : wattHours(previous.carry.heating.remainingEnergy + previous.towelHeating.remainingEnergy),
    wattHours(previous.carry.ecs.remainingEnergy + owed.ecs), previous.standaloneGasHotWater !== undefined ? {
      convective: wattHours(previous.recoveredWaterHeat.convective + previous.standaloneGasHotWater.recoveredGenerationHeat.convective),
      radiative: wattHours(previous.recoveredWaterHeat.radiative + previous.standaloneGasHotWater.recoveredGenerationHeat.radiative) }
      : previous.heatingHydraulic === undefined ? previous.recoveredWaterHeat : {
      convective: wattHours(previous.recoveredWaterHeat.convective + previous.heatingHydraulic.recoveredHydraulicHeat.convective + (previous.sharedGasHeating !== undefined ? previous.sharedGasHeating.recoveredGenerationHeat.convective : previous.gasHeating === undefined ? 0 : previous.gasHeating.recoveredGenerationHeat.convective)),
      radiative: wattHours(previous.recoveredWaterHeat.radiative + previous.heatingHydraulic.recoveredHydraulicHeat.radiative + (previous.sharedGasHeating !== undefined ? previous.sharedGasHeating.recoveredGenerationHeat.radiative : previous.gasHeating === undefined ? 0 : previous.gasHeating.recoveredGenerationHeat.radiative)) }, previous.directJouleTank !== undefined || withCet);
  if (previous.heatingHydraulic !== undefined && previous.gasHeating === undefined && previous.sharedGasHeating === undefined) {
    const initial = recovery(previous.heatingHydraulic.recoveredHydraulicHeat);
    const water = recovery(previous.recoveredWaterHeat);
    period.independentCetRecovery = { opening: water, produced: recovery({ convective: 0, radiative: 0 }),
      injected: recovery({ convective: 0, radiative: 0 }), closing: recovery(water) };
    period.heatingOnlyAirWater = { supplied: wattHours(0), consumed: wattHours(0), compressor: wattHours(0), cycling: wattHours(0),
      auxiliary: wattHours(0), idleAuxiliary: wattHours(0), pump: wattHours(0),
      recovery: { opening: initial, produced: recovery({ convective: 0, radiative: 0 }),
        injected: recovery({ convective: 0, radiative: 0 }), closing: recovery(initial) } };
  }
  if (previous.pelletHeating !== undefined) {
    const begin = (carry: PelletHeatingOwnerPredecessor): PelletOwnerServicePeriod => ({ generatorId: carry.generatorId, generationId: carry.generationId,
      freshDemand: wattHours(0), requestedEnergy: wattHours(0), suppliedEnergy: wattHours(0), consumedElectricity: wattHours(0),
      openingRemainder: carry.remainingEnergy, closingRemainder: carry.remainingEnergy, shortUndersizingHours: 0, longUndersizingHours: 0 });
    period.wood = { carrier: 'WOOD', consumed: { heating: wattHours(0) }, imported: { heating: wattHours(0) }, totalConsumed: wattHours(0), totalImported: wattHours(0) };
    period.pelletHeating = { stove: { ...begin(previous.pelletHeating.stove), woodEnergy: wattHours(0), thermalLossEnergy: wattHours(0), auxiliaryEnergy: wattHours(0), componentAmbientEnergy: wattHours(0) },
      electricB: begin(previous.pelletHeating.electricB), electricBath: begin(previous.pelletHeating.electricBath),
      ...(previous.pelletHeating.electricO === undefined ? {} : { electricO: begin(previous.pelletHeating.electricO) }) };
  }
  if (log !== undefined) {
    const begin = (carry: ManualLogHeatingOwnerPredecessor): ManualLogOwnerServicePeriod => ({ generatorId: carry.generatorId, generationId: carry.generationId,
      freshDemand: wattHours(0), requestedEnergy: wattHours(0), suppliedEnergy: wattHours(0), consumedElectricity: wattHours(0),
      openingRemainder: carry.remainingEnergy, closingRemainder: carry.remainingEnergy, shortUndersizingHours: 0, longUndersizingHours: 0 });
    if (log.electricAB === undefined && (log.electricA === undefined || log.electricB === undefined)) throw new Error('Distinct log period requires actual A and B owners.');
    period.wood = { carrier: 'WOOD', consumed: { heating: wattHours(0) }, imported: { heating: wattHours(0) }, totalConsumed: wattHours(0), totalImported: wattHours(0) };
    period.manualLogHeating = { stove: { ...begin(log.stove), woodEnergy: wattHours(0), thermalLossEnergy: wattHours(0), auxiliaryEnergy: wattHours(0), componentAmbientEnergy: wattHours(0) },
      electricBath: begin(log.electricBath), ...(log.electricAB === undefined ? { electricA: begin(log.electricA!), electricB: begin(log.electricB!) } : { electricAB: begin(log.electricAB) }) };
  }
  if (previous.gasHeating !== undefined) {
    const stock = (opening: RecoveryEnergy) => ({ opening, produced: recovery({ convective: 0, radiative: 0 }), injected: recovery({ convective: 0, radiative: 0 }), closing: recovery(opening) });
    period.gas = { carrier: 'NATURAL_GAS', consumed: { heating: wattHours(0) }, imported: { heating: wattHours(0) }, totalConsumed: wattHours(0), totalImported: wattHours(0) };
    period.gasHeating = { supplied: wattHours(0), thermalLoss: wattHours(0), auxiliary: wattHours(0), componentAmbient: wattHours(0), pump: wattHours(0),
      authorizedHours: 0, activeHours: 0, idleHours: 0, disabledHours: 0,
      generationRecovery: stock(recovery(previous.gasHeating.recoveredGenerationHeat)),
      hydraulicRecovery: stock(recovery(previous.heatingHydraulic!.recoveredHydraulicHeat)), ecsRecovery: stock(recovery(previous.recoveredWaterHeat)) };
  }
  if (previous.standaloneGasHotWater !== undefined) {
    const stock = (opening: RecoveryEnergy) => ({ opening, produced: recovery({ convective: 0, radiative: 0 }), injected: recovery({ convective: 0, radiative: 0 }), closing: recovery(opening) });
    period.standaloneGas = { carrier: 'NATURAL_GAS', consumed: { ecs: wattHours(0) }, imported: { ecs: wattHours(0) }, totalConsumed: wattHours(0), totalImported: wattHours(0) };
    period.standaloneGasHotWater = { supplied: wattHours(0), thermalLoss: wattHours(0), auxiliary: wattHours(0), componentAmbient: wattHours(0), activeHours: 0, idleHours: 0,
      generationRecovery: stock(recovery(previous.standaloneGasHotWater.recoveredGenerationHeat)), ecsRecovery: stock(recovery(previous.recoveredWaterHeat)) };
  }
  if (previous.sharedGasHeating !== undefined) {
    const stock = (opening: RecoveryEnergy) => ({ opening, produced: recovery({ convective: 0, radiative: 0 }), injected: recovery({ convective: 0, radiative: 0 }), closing: recovery(opening) });
    period.sharedGas = accountOf('NATURAL_GAS', wattHours(0), wattHours(0), wattHours(0));
    period.sharedGasHeating = { supplied: wattHours(0), thermalLoss: wattHours(0), auxiliary: wattHours(0), componentAmbient: wattHours(0), pump: wattHours(0), authorizedHours: 0, activeHours: 0, idleHours: 0, disabledHours: 0,
      generationRecovery: stock(recovery(previous.sharedGasHeating.recoveredGenerationHeat)), hydraulicRecovery: stock(recovery(previous.heatingHydraulic!.recoveredHydraulicHeat)), ecsRecovery: stock(recovery(previous.recoveredWaterHeat)) };
  }
  if (previous.towelHeating !== undefined) {
    const ordinary = previous.carry.heating, towel = previous.towelHeating;
    const begin = (carry: typeof ordinary) => ({ generatorId: carry.generatorId, generationId: carry.generationId,
      freshDemand: wattHours(0), requestedEnergy: wattHours(0), suppliedEnergy: wattHours(0), consumedEnergy: wattHours(0),
      openingRemainder: carry.remainingEnergy, closingRemainder: carry.remainingEnergy, shortUndersizingHours: 0, longUndersizingHours: 0 });
    period.pairedJouleHeating = { ordinary: begin(ordinary), towel: begin(towel) };
  }
  const withFan = withCeilingFan ? { ...period, ceilingFan: { motorElectricity: wattHours(0), recoveredHeat: wattHours(0) } } : period;
  return withCet ? { ...withFan, thermodynamicWaterHeater: { suppliedCharge: wattHours(0), consumed: wattHours(0),
    compressor: wattHours(0), cycling: wattHours(0), auxiliary: wattHours(0), idleAuxiliary: wattHours(0),
    calledHours: 0, chargingHours: 0, idleHours: 0, hoursOutsideLimitsWithRequest: 0,
    meanLoadingRatioWhileCharging: null, loadingRatioSum: 0, effectiveCop: null,
    maximumCorrectionK: 0, correctionKSum: 0 } } : withFan;
}
function accumulateAirToAirHeatPump(period: AirToAirHeatPumpPeriod, row: AirToAirHeatPumpHourLedger) {
  period.supplied = wattHours(period.supplied + row.supplied);
  period.consumed = wattHours(period.consumed + row.consumed);
  period.compressor = wattHours(period.compressor + row.compressor);
  period.cycling = wattHours(period.cycling + row.cycling);
  period.auxiliary = wattHours(period.auxiliary + row.auxiliary);
  period.sourceExchange = wattHours(period.sourceExchange + row.sourceExchange);
  if (row.idleOnly) { period.idleAuxiliary = wattHours(period.idleAuxiliary + row.auxiliary); period.idleHours++; }
  if (row.authorized) period.authorizedHours++;
  if (row.supplied > 0) period.operatingHours++;
  if (row.authorized && row.requested > 0 && row.outsideLimits) period.hoursOutsideLimitsWithRequest++;
  period.effectiveCop = period.supplied > 0 ? period.supplied / period.consumed : null;
  if ((period.hoursDisabledWithPendingCarry === undefined) !== (row.ineffectiveRequest === undefined) ||
      (period.maxPendingCarryWh === undefined) !== (row.ineffectiveRequest === undefined)) {
    throw new Error('Th-C air/air heating period and hour must agree on the reversible diagnostic.');
  }
  // A disabled mode supplies nothing, so its hourly request is the pending carry (Eq1028).
  if (!row.authorized && row.ineffectiveRequest !== undefined && row.ineffectiveRequest > 0 &&
      period.hoursDisabledWithPendingCarry !== undefined && period.maxPendingCarryWh !== undefined) {
    period.hoursDisabledWithPendingCarry++;
    period.maxPendingCarryWh = wattHours(Math.max(period.maxPendingCarryWh, row.ineffectiveRequest));
  }
}
function beginCoolingPeriod(carry: WattHours): ThCCoolingPeriod {
  return { freshDemand: wattHours(0), supplied: wattHours(0), openingRemainder: carry, closingRemainder: carry,
    hoursDisabledWithPendingCarry: 0, maxPendingCarryWh: wattHours(0), consumed: wattHours(0), compressor: wattHours(0), cycling: wattHours(0),
    auxiliary: wattHours(0), idleAuxiliary: wattHours(0), sourceExchange: wattHours(0), authorizedHours: 0,
    operatingHours: 0, idleHours: 0, hoursOutsideLimitsWithRequest: 0, maximumConsecutiveUndersizedHours: 0,
    shortUndersizingHours: 0, longUndersizingHours: 0, effectiveEer: null };
}
/** REQ-089: the cooled group's period, opened from the predecessor's Eq1015 carry; a reversible machine's heating diagnostic. */
function withCooling<T extends ThCPeriodEnergy>(period: T, previous: Pick<ResidentialThCState, 'cooling'>, reversible: boolean): T {
  if (previous.cooling === undefined) return period;
  const heatPump = period.airToAirHeatPump;
  if (reversible && heatPump === undefined) throw new Error('Th-C reversible machine requires its air/air heating ledger.');
  return { ...period, cooling: beginCoolingPeriod(previous.cooling.carry.remainingEnergy),
    ...(reversible && heatPump !== undefined ? { airToAirHeatPump: { ...heatPump,
      hoursDisabledWithPendingCarry: 0, maxPendingCarryWh: wattHours(0) } } : {}) };
}
/** REQ-089: the cooled group's hour as booked, read from either Th-C engine's `cooledGroup` result (slot or connected). */
type CooledGroupHour = Pick<NonNullable<HourOf<typeof prepareResidentialSharedThCSequence>['cooledGroup']>,
  'seasonType' | 'effectiveCooling' | 'relaunch' | 'emission' | 'freshDemand' | 'generation' | 'undersizing' | 'indoorUnits'>;
function coolingHourLedger(cooledGroup: CooledGroupHour): ThCCoolingHourLedger {
  return {
    seasonType: cooledGroup.seasonType, effectiveCoolingAuthorized: cooledGroup.effectiveCooling.authorized,
    relaunchTarget: cooledGroup.relaunch.target,
    correctedCoolingSetpointC: kelvinToCelsius(cooledGroup.emission.correctedCoolingSetpoint),
    freshDemand: cooledGroup.freshDemand, requested: cooledGroup.generation.requestedEnergy,
    supplied: cooledGroup.generation.suppliedEnergy, remaining: cooledGroup.generation.remainingEnergy,
    ineffectiveRequest: cooledGroup.generation.ineffectiveRequestEnergy, consumed: cooledGroup.generation.consumedEnergy,
    compressor: cooledGroup.generation.compressorEnergy, cycling: cooledGroup.generation.cyclingEnergy,
    auxiliary: cooledGroup.generation.auxiliaryEnergy, sourceExchange: cooledGroup.generation.sourceExchangeEnergy,
    authorized: cooledGroup.generation.authorized, idleOnly: cooledGroup.generation.idleOnly,
    outsideLimits: cooledGroup.generation.outsideLimits, loadingRatio: cooledGroup.generation.loadingRatio,
    upstreamAirC: cooledGroup.generation.upstreamAirC, downstreamAirC: cooledGroup.generation.downstreamAirC,
    fullLoadEer: cooledGroup.generation.fullLoadPerformance, undersizedHours: cooledGroup.undersizing.consecutiveHours,
    shortUndersizing: cooledGroup.undersizing.shortThresholdExceeded, longUndersizing: cooledGroup.undersizing.longThresholdExceeded,
    ...(cooledGroup.indoorUnits === undefined ? {} : { indoorUnits: { ...cooledGroup.indoorUnits } }) };
}
/** What the result says of one sort of water heater, and of its tank at the end of the year. */
const waterHeaterEcho = (heater: ThermodynamicWaterHeaterSystem | OtherWaterHeater, room20C: boolean) => ({ condenser: resolveThermodynamicWaterHeaterCondenser(heater),
  ambientConvention: waterHeaterAmbientConvention(heater, 'TH_C', room20C),
  controllerConvention: tankControllerConvention(heater.tank.productionType),
  idleConvention: 'REQ-081:PROGRAMMED_HOURS_BOOK_WAUX0_TO_ECS' as const,
  storageStandingLoss: resolveIndirectHpStandingLoss(heater.tank, CET_STORAGE_LABEL) });
const tankEcho = ({ reportEventCount, setpointAlert }: IndirectHpStorageCheckpoint) => ({ reportEventCount, reportAlert: reportEventCount > 24, ...(setpointAlert ? { setpointAlert } : {}) });
/** REQ-089: the executed cooled group's echo, the same on either Th-C engine. */
function executedCooledGroup(cooling: import('./residential-thc-hour.js').ThCCooledGroupDeclaration,
  generator: import('../core/generation/air-to-air-cooling.js').AirToAirCoolingGenerator | import('../core/generation/air-to-air-cooling.js').AirToAirReversibleGenerator) {
  return {
    scope: 'REQ-089:COOLED_TH_C_GROUP' as const,
    generator: globalThis.structuredClone(generator),
    emitter: globalThis.structuredClone(cooling.emitter),
    programming: globalThis.structuredClone(cooling.programming),
    distribution: 'REQ-089:FICTITIOUS_LOSSLESS_NO_AUXILIARY_ID_TYPE_0' as const,
    latentLoad: 'AMB-064:NONE_GEST_VCV_0_NO_DEHUMIDIFICATION' as const,
    temperatureConvention: 'REQ-089:EQ1405_THETA_EXT_AND_EQ1013_GROUP_MEAN_AIR' as const,
    // Eq. 841, p. 555. The text keeps the older number.
    seasonConvention: 'REQ-089:TH_B_EQ87_90_WITH_MG_BFR_ON_Q_REQ_GEN_FR_AND_EQ842_AT_UTC_DAY_START' as const,
    carryConvention: 'REQ-088:EQ1028_REPORTED_REQUEST_CARRIED' as const };
}
function accumulateCooling(period: ThCCoolingPeriod, row: ThCCoolingHourLedger) {
  for (const key of ['freshDemand', 'supplied', 'consumed', 'compressor', 'cycling', 'auxiliary', 'sourceExchange'] as const) {
    period[key] = wattHours(period[key] + row[key]);
  }
  if (!row.authorized && row.remaining > 0) {
    period.hoursDisabledWithPendingCarry++;
    period.maxPendingCarryWh = wattHours(Math.max(period.maxPendingCarryWh, row.remaining));
  }
  period.closingRemainder = row.remaining;
  if (row.idleOnly) { period.idleAuxiliary = wattHours(period.idleAuxiliary + row.auxiliary); period.idleHours++; }
  if (row.authorized) period.authorizedHours++;
  if (row.supplied > 0) period.operatingHours++;
  if (row.authorized && row.requested > 0 && row.outsideLimits) period.hoursOutsideLimitsWithRequest++;
  period.maximumConsecutiveUndersizedHours = Math.max(period.maximumConsecutiveUndersizedHours, row.undersizedHours);
  if (row.shortUndersizing) period.shortUndersizingHours++;
  if (row.longUndersizing) period.longUndersizingHours++;
  period.effectiveEer = period.supplied > 0 ? period.supplied / period.consumed : null;
}
function accumulateWaterHeaters(period: ThermodynamicWaterHeaterPeriod, heaters: readonly WaterHeaterHour[]) {
  period.heaters ??= heaters.map(({ assemblyId, tanksPerHome, volumeLitres, backupChargeWh }) => ({ assemblyId, tanksPerHome, volumeLitres,
    deliveredDrawWh: 0, baseChargeWh: 0, ...(backupChargeWh === undefined ? {} : { backupChargeWh: 0 }), consumedWh: 0, signedStandingLossWh: 0 }));
  for (const [i, sum] of period.heaters.entries()) {
    for (const key of ['deliveredDrawWh', 'baseChargeWh', 'consumedWh', 'signedStandingLossWh'] as const) sum[key] += heaters[i]![key];
    if (sum.backupChargeWh !== undefined) sum.backupChargeWh += heaters[i]!.backupChargeWh ?? 0;
  }
}
function accumulateThermodynamicWaterHeater(period: ThermodynamicWaterHeaterPeriod, row: ThermodynamicWaterHeaterHourLedger) {
  period.suppliedCharge = wattHours(period.suppliedCharge + row.suppliedCharge);
  period.consumed = wattHours(period.consumed + row.consumed);
  period.compressor = wattHours(period.compressor + row.compressor);
  period.cycling = wattHours(period.cycling + row.cycling);
  period.auxiliary = wattHours(period.auxiliary + row.auxiliary);
  if (row.idleAuxiliary !== undefined) period.idleAuxiliary = wattHours(period.idleAuxiliary + row.idleAuxiliary);
  else if (row.idleOnly) period.idleAuxiliary = wattHours(period.idleAuxiliary + row.auxiliary);
  if (row.heaters !== undefined) accumulateWaterHeaters(period, row.heaters);
  if (row.called) period.calledHours++;
  if (row.idleOnly) period.idleHours++;
  if (row.requested > 0 && row.outsideLimits) period.hoursOutsideLimitsWithRequest++;
  if (row.extractedAir !== undefined) period.hoursLimitedByExtractedAir = (period.hoursLimitedByExtractedAir ?? 0) +
    (row.suppliedCharge > 0 && row.extractedAir.limitsHeat ? 1 : 0);
  if (row.suppliedCharge > 0) {
    period.chargingHours++;
    period.loadingRatioSum += row.loadingRatio;
    period.correctionKSum += row.correctionK;
    period.maximumCorrectionK = Math.max(period.maximumCorrectionK, row.correctionK);
  }
  period.meanLoadingRatioWhileCharging = period.chargingHours > 0 ? period.loadingRatioSum / period.chargingHours : null;
  period.effectiveCop = period.suppliedCharge > 0 ? period.suppliedCharge / period.consumed : null;
}
function beginPeriodFromOpening(startHour: number, heatingCarry: WattHours, ecsDrawCarry: WattHours,
  previousRecovery: { readonly convective: number; readonly radiative: number }, withTank = false): ThCPeriodEnergy {
  const service = (name: Service): ThCServicePeriod => ({ freshDemand: wattHours(0), suppliedEnergy: wattHours(0),
    openingRemainder: name === 'heating' ? heatingCarry : ecsDrawCarry,
    closingRemainder: name === 'heating' ? heatingCarry : ecsDrawCarry });
  return { startHour, endHour: startHour - 1, hours: 0,
    heatingNeed: { usefulRoomWh: wattHours(0), floorBackLossWh: wattHours(0), emitterRequestWh: wattHours(0) },
    electricity: { carrier: 'ELECTRICITY', consumed: zeroUses(), imported: zeroUses(), totalConsumed: wattHours(0), totalImported: wattHours(0) },
    services: { heating: service('heating'), ecs: service('ecs') }, ecsWaterDemand: wattHours(0), ecsGrossPedagogicalNeed: wattHours(0), ecsPipeLoss: wattHours(0),
    recovery: { opening: recovery(previousRecovery), closing: recovery(previousRecovery),
      produced: { convective: wattHours(0), radiative: wattHours(0) }, injected: { convective: wattHours(0), radiative: wattHours(0) } },
    ...(withTank ? { tankCharge: beginTankCharge() } : {}) };
}
const beginTankCharge = (): NonNullable<ThCPeriodEnergy['tankCharge']> => ({ controllerRequest: wattHours(0), suppliedCharge: wattHours(0),
  unservedChargeDiagnostic: wattHours(0), deliveredDraw: wattHours(0),
  signedStandingLoss: wattHours(0), capSink: wattHours(0), storedEnergyChange: wattHours(0) });
interface BufferTankLedger { supplied: WattHours; delivered: WattHours; standingLoss: WattHours; aboveMaximum: WattHours; storedChange: WattHours }
const beginBufferTank = (): NonNullable<ThCPeriodEnergy['bufferTank']> => ({ supplied: wattHours(0), delivered: wattHours(0), standingLoss: wattHours(0), aboveMaximum: wattHours(0), storedChange: wattHours(0), hoursOwed: 0, longestOwed: 0, mostOwed: wattHours(0) });
function accumulateBufferTank({ bufferTank: period }: ThCPeriodEnergy, { bufferTank: hour }: ResidentialThCHour): void {
  if ((period === undefined) !== (hour === undefined)) throw new Error('Th-C period and hour must agree on the buffer tank for heating.');
  if (period === undefined || hour === undefined) return;
  period.supplied = wattHours(period.supplied + hour.suppliedWh); period.delivered = wattHours(period.delivered + hour.deliveredWh);
  period.standingLoss = wattHours(period.standingLoss + hour.lossWh); period.aboveMaximum = wattHours(period.aboveMaximum + hour.aboveMaximumWh);
  period.storedChange = wattHours(period.storedChange + hour.storedChangeWh);
  if (hour.owedWh > 0) period.hoursOwed++;
  period.longestOwed = Math.max(period.longestOwed, hour.owedHours);
  period.mostOwed = wattHours(Math.max(period.mostOwed, hour.owedWh));
}
function accumulate(period: ThCPeriodEnergy, row: ResidentialThCHour) {
  accumulateBufferTank(period, row);
  if ((period.wood === undefined) !== (row.wood === undefined) || (period.pelletHeating === undefined) !== (row.pelletHeating === undefined) || (period.manualLogHeating === undefined) !== (row.manualLogHeating === undefined)) throw new Error('Wood period/hour must retain wood and every actual heating owner.');
  if (period.wood !== undefined && row.wood !== undefined && period.pelletHeating !== undefined && row.pelletHeating !== undefined) {
    const fuel = wattHours(period.wood.consumed.heating + row.wood.consumed.heating);
    period.wood = { carrier: 'WOOD', consumed: { heating: fuel }, imported: { heating: fuel }, totalConsumed: fuel, totalImported: fuel };
    if ((period.pelletHeating.electricO === undefined) !== (row.pelletHeating.electricO === undefined))
      throw new Error('Distinct outside-electric owner must persist across each period/hour');
    const roles: readonly ('stove' | 'electricB' | 'electricBath' | 'electricO')[] = row.pelletHeating.electricO === undefined
      ? ['stove', 'electricB', 'electricBath'] : ['stove', 'electricB', 'electricBath', 'electricO'];
    for (const role of roles) {
      const target = period.pelletHeating[role], actual = row.pelletHeating[role];
      if (!target || !actual) throw new Error('Actual selected heating owner cannot be omitted');
      if (target.generatorId !== actual.generation.generatorId || target.generationId !== actual.generation.generationId) throw new Error('Pellet period changed an actual heating owner.');
      target.freshDemand = wattHours(target.freshDemand + actual.freshDemand);
      target.requestedEnergy = wattHours(target.requestedEnergy + actual.generation.requestedEnergy);
      target.suppliedEnergy = wattHours(target.suppliedEnergy + actual.generation.suppliedEnergy);
      const electricity = role === 'stove' ? row.pelletHeating.stove.generation.auxiliaryEnergy
        : role === 'electricB' ? row.pelletHeating.electricB.generation.consumedEnergy : role === 'electricBath' ? row.pelletHeating.electricBath.generation.consumedEnergy
          : (() => { if (!row.pelletHeating.electricO) throw new Error('Actual outside-electric owner required'); return row.pelletHeating.electricO.generation.consumedEnergy; })();
      target.consumedElectricity = wattHours(target.consumedElectricity + electricity);
      target.closingRemainder = actual.generation.remainingEnergy;
      if (actual.undersizing.shortThresholdExceeded) target.shortUndersizingHours++;
      if (actual.undersizing.longThresholdExceeded) target.longUndersizingHours++;
    }
    for (const key of ['woodEnergy', 'thermalLossEnergy', 'auxiliaryEnergy', 'componentAmbientEnergy'] as const) {
      period.pelletHeating.stove[key] = wattHours(period.pelletHeating.stove[key] + row.pelletHeating.stove.generation[key]);
    }
  }

  if (period.manualLogHeating !== undefined && row.manualLogHeating !== undefined) {
    if (period.wood === undefined || row.wood === undefined) throw new Error('Manual log period requires its actual wood ledger.');
    const target = period.manualLogHeating, actual = row.manualLogHeating;
    const fuel = wattHours(period.wood.consumed.heating + row.wood.consumed.heating);
    period.wood = { carrier: 'WOOD', consumed: { heating: fuel }, imported: { heating: fuel }, totalConsumed: fuel, totalImported: fuel };
    for (const role of ['electricAB', 'electricA', 'electricB'] as const) {
      if ((target[role] === undefined) !== (actual[role] === undefined)) throw new Error(`Manual log period changed selected principal owner ${role}.`);
    }
    const add = (owner: ManualLogOwnerServicePeriod, hour: typeof actual.stove | typeof actual.electricBath, electricity: WattHours) => {
      if (owner.generatorId !== hour.generation.generatorId || owner.generationId !== hour.generation.generationId)
        throw new Error('Manual log period changed an actual heating owner.');
      owner.freshDemand = wattHours(owner.freshDemand + hour.freshDemand);
      owner.requestedEnergy = wattHours(owner.requestedEnergy + hour.generation.requestedEnergy);
      owner.suppliedEnergy = wattHours(owner.suppliedEnergy + hour.generation.suppliedEnergy);
      owner.consumedElectricity = wattHours(owner.consumedElectricity + electricity);
      owner.closingRemainder = hour.generation.remainingEnergy;
      if (hour.undersizing.shortThresholdExceeded) owner.shortUndersizingHours++;
      if (hour.undersizing.longThresholdExceeded) owner.longUndersizingHours++;
    };
    add(target.stove, actual.stove, actual.stove.generation.auxiliaryEnergy);
    add(target.electricBath, actual.electricBath, actual.electricBath.generation.consumedEnergy);
    if (target.electricAB !== undefined && actual.electricAB !== undefined) add(target.electricAB, actual.electricAB, actual.electricAB.generation.consumedEnergy);
    else {
      if (target.electricA === undefined || target.electricB === undefined || actual.electricA === undefined || actual.electricB === undefined)
        throw new Error('Distinct log period requires both actual principal owners.');
      add(target.electricA, actual.electricA, actual.electricA.generation.consumedEnergy);
      add(target.electricB, actual.electricB, actual.electricB.generation.consumedEnergy);
    }
    for (const key of ['woodEnergy', 'thermalLossEnergy', 'auxiliaryEnergy', 'componentAmbientEnergy'] as const)
      target.stove[key] = wattHours(target.stove[key] + actual.stove.generation[key]);
  }

  if ((period.gas === undefined) !== (row.gas === undefined) || (period.gasHeating === undefined) !== (row.gasHeating === undefined)) throw new Error('Gas carrier and component period/hour mismatch.');
  if (period.gas !== undefined && row.gas !== undefined && period.gasHeating !== undefined && row.gasHeating !== undefined) {
    const target = period.gasHeating, actual = row.gasHeating, machine = actual.generation;
    const heatingGas = wattHours(period.gas.consumed.heating + row.gas.consumed.heating);
    period.gas = { carrier: 'NATURAL_GAS', consumed: { heating: heatingGas }, imported: { heating: heatingGas },
      totalConsumed: heatingGas, totalImported: heatingGas };
    target.supplied = wattHours(target.supplied + machine.suppliedEnergy); target.thermalLoss = wattHours(target.thermalLoss + machine.thermalLossEnergy);
    target.auxiliary = wattHours(target.auxiliary + machine.auxiliaryEnergy); target.componentAmbient = wattHours(target.componentAmbient + machine.componentAmbientEnergy); target.pump = wattHours(target.pump + actual.pump);
    if (machine.enabled) { target.authorizedHours++; if (machine.suppliedEnergy > 0) target.activeHours++; else target.idleHours++; } else target.disabledHours++;
    for (const [name, produced, injected] of [
      ['generationRecovery', actual.producedGenerationRecovery, actual.injectedGenerationRecovery],
      ['hydraulicRecovery', actual.producedHydraulicRecovery, actual.injectedHydraulicRecovery],
      ['ecsRecovery', actual.producedEcsRecovery, actual.injectedEcsRecovery],
    ] as const) {
      for (const part of ['convective', 'radiative'] as const) { target[name].produced[part] = wattHours(target[name].produced[part] + produced[part]); target[name].injected[part] = wattHours(target[name].injected[part] + injected[part]); target[name].closing[part] = produced[part]; }
    }
  }
  if ((period.sharedGas === undefined) !== (row.sharedGas === undefined) || (period.networkHeat === undefined) !== (row.networkHeat === undefined) || (period.sharedWood === undefined) !== (row.sharedWood === undefined) ||
      (period.sharedGasHeating === undefined) !== (row.sharedGasHeating === undefined)) throw new Error('Shared gas hour/period ownership mismatch.');
  if (period.sharedGas !== undefined && row.sharedGas !== undefined) period.sharedGas = addedAccount(period.sharedGas, row.sharedGas);
  if (period.networkHeat !== undefined && row.networkHeat !== undefined) period.networkHeat = addedAccount(period.networkHeat, row.networkHeat);
  if (period.sharedWood !== undefined && row.sharedWood !== undefined) period.sharedWood = addedAccount(period.sharedWood, row.sharedWood);
  if (period.sharedGasHeating !== undefined && row.sharedGasHeating !== undefined) {
    const target = period.sharedGasHeating, actual = row.sharedGasHeating, machine = actual.generation;
    target.supplied = wattHours(target.supplied + machine.suppliedEnergy); target.thermalLoss = wattHours(target.thermalLoss + machine.thermalLossEnergy);
    target.auxiliary = wattHours(target.auxiliary + machine.auxiliaryEnergy); target.componentAmbient = wattHours(target.componentAmbient + machine.componentAmbientEnergy); target.pump = wattHours(target.pump + actual.pump);
    if (machine.heating.enabled) { target.authorizedHours++; if (machine.heating.suppliedEnergy > 0) target.activeHours++; else target.idleHours++; } else target.disabledHours++;
    for (const [name, produced, injected] of [['generationRecovery', actual.producedGenerationRecovery, actual.injectedGenerationRecovery], ['hydraulicRecovery', actual.producedHydraulicRecovery, actual.injectedHydraulicRecovery], ['ecsRecovery', actual.producedEcsRecovery, actual.injectedEcsRecovery]] as const) {
      for (const part of ['convective', 'radiative'] as const) { target[name].produced[part] = wattHours(target[name].produced[part] + produced[part]); target[name].injected[part] = wattHours(target[name].injected[part] + injected[part]); target[name].closing[part] = produced[part]; }
    }
  }
  if ((period.standaloneGas === undefined) !== (row.standaloneGas === undefined) || (period.standaloneGasHotWater === undefined) !== (row.standaloneGasHotWater === undefined)) throw new Error('Standalone gas ECS hour/period ownership mismatch.');
  if (period.standaloneGas !== undefined && row.standaloneGas !== undefined && period.standaloneGasHotWater !== undefined && row.standaloneGasHotWater !== undefined) {
    const ecs = wattHours(period.standaloneGas.consumed.ecs + row.standaloneGas.consumed.ecs);
    period.standaloneGas = { carrier: 'NATURAL_GAS', consumed: { ecs }, imported: { ecs }, totalConsumed: ecs, totalImported: ecs };
    const target = period.standaloneGasHotWater, actual = row.standaloneGasHotWater, machine = actual.generation;
    target.supplied = wattHours(target.supplied + machine.suppliedEnergy); target.thermalLoss = wattHours(target.thermalLoss + machine.thermalLossEnergy);
    target.auxiliary = wattHours(target.auxiliary + machine.auxiliaryEnergy); target.componentAmbient = wattHours(target.componentAmbient + machine.componentAmbientEnergy);
    if (machine.suppliedEnergy > 0) target.activeHours++; else target.idleHours++;
    for (const [name, produced, injected] of [['generationRecovery', actual.producedGenerationRecovery, actual.injectedGenerationRecovery], ['ecsRecovery', actual.producedEcsRecovery, actual.injectedEcsRecovery]] as const) {
      for (const part of ['convective', 'radiative'] as const) { target[name].produced[part] = wattHours(target[name].produced[part] + produced[part]); target[name].injected[part] = wattHours(target[name].injected[part] + injected[part]); target[name].closing[part] = produced[part]; }
    }
  }
  period.endHour = row.endHour; period.hours++;
  if (row.sortsOfHomes !== undefined) period.sortsOfHomes = addedSorts(period.sortsOfHomes, row.sortsOfHomes);
  accumulateSharedUses(period, row);
  // Eqs. 2418/2427. Count the group once even with a second emitter, a backup or an unresolved generator request.
  period.heatingNeed = {
    usefulRoomWh: wattHours(period.heatingNeed.usefulRoomWh + row.heatingNeed.usefulRoomWh),
    floorBackLossWh: wattHours(period.heatingNeed.floorBackLossWh + row.heatingNeed.floorBackLossWh),
    emitterRequestWh: wattHours(period.heatingNeed.emitterRequestWh + row.heatingNeed.emitterRequestWh),
  };
  if ((period.photovoltaic === undefined) !== (row.photovoltaic === undefined)) {
    throw new Error('Th-C period and hour must agree on the installed local photovoltaic production.');
  }
  for (const use of uses) {
    period.electricity.consumed[use] = wattHours(period.electricity.consumed[use] + row.electricity[use]);
    period.electricity.totalConsumed = wattHours(period.electricity.totalConsumed + row.electricity[use]);
    if (row.photovoltaic === undefined) {
      period.electricity.imported[use] = period.electricity.consumed[use];
    } else {
      // REQ-087 Eq2535: monthly and annual imports are sums of the hourly per-post imports (Eqs2463/2474).
      period.electricity.imported[use] = wattHours(period.electricity.imported[use] + row.photovoltaic.imported[use]);
      period.electricity.totalImported = wattHours(period.electricity.totalImported + row.photovoltaic.imported[use]);
    }
  }
  if (row.photovoltaic === undefined) period.electricity.totalImported = period.electricity.totalConsumed;
  else accumulatePhotovoltaicPeriod(period.photovoltaic!, row.photovoltaic);
  if ((period.heatingOnlyAirWater === undefined) !== (row.heatingOnlyAirWater === undefined)) throw new Error('Heating-only hydraulic period/hour ledger mismatch.');
  if (period.heatingOnlyAirWater !== undefined && row.heatingOnlyAirWater !== undefined) {
    const target = period.heatingOnlyAirWater, actual = row.heatingOnlyAirWater, machine = actual.generation;
    target.supplied = wattHours(target.supplied + machine.suppliedEnergy); target.consumed = wattHours(target.consumed + machine.consumedEnergy);
    target.compressor = wattHours(target.compressor + machine.compressorEnergy); target.cycling = wattHours(target.cycling + machine.cyclingEnergy);
    target.auxiliary = wattHours(target.auxiliary + machine.auxiliaryEnergy); target.pump = wattHours(target.pump + actual.pump);
    if (machine.suppliedEnergy === 0) target.idleAuxiliary = wattHours(target.idleAuxiliary + machine.auxiliaryEnergy);
    for (const component of ['convective', 'radiative'] as const) {
      target.recovery.produced[component] = wattHours(target.recovery.produced[component] + actual.producedRecovery[component]);
      target.recovery.injected[component] = wattHours(target.recovery.injected[component] + actual.injectedRecovery[component]);
      target.recovery.closing[component] = actual.producedRecovery[component];
      if (!period.independentCetRecovery) throw new Error('Independent CET recovery component ledger missing.');
      period.independentCetRecovery.produced[component] = wattHours(period.independentCetRecovery.produced[component] + actual.cetProducedRecovery[component]);
      period.independentCetRecovery.injected[component] = wattHours(period.independentCetRecovery.injected[component] + actual.cetInjectedRecovery[component]);
      period.independentCetRecovery.closing[component] = actual.cetProducedRecovery[component];
    }
  }
  if ((period.pairedJouleHeating === undefined) !== (row.pairedJouleHeating === undefined)) throw new Error('Paired Joule period/hour must retain both real generation ledgers.');
  if (period.pairedJouleHeating !== undefined && row.pairedJouleHeating !== undefined) {
    for (const role of ['ordinary', 'towel'] as const) {
      const target = period.pairedJouleHeating[role], actual = row.pairedJouleHeating[role];
      if (target.generatorId !== actual.generation.generatorId || target.generationId !== actual.generation.generationId) throw new Error('Paired Joule period generation ownership changed.');
      target.freshDemand = wattHours(target.freshDemand + actual.freshDemand);
      for (const key of ['requestedEnergy', 'suppliedEnergy', 'consumedEnergy'] as const) target[key] = wattHours(target[key] + actual.generation[key]);
      target.closingRemainder = actual.generation.remainingEnergy;
      if (actual.undersizing.shortThresholdExceeded) target.shortUndersizingHours++;
      if (actual.undersizing.longThresholdExceeded) target.longUndersizingHours++;
    }
  }
  for (const name of ['heating', 'ecs'] as const) {
    period.services[name].freshDemand = wattHours(period.services[name].freshDemand + row.services[name].freshDemand);
    period.services[name].suppliedEnergy = wattHours(period.services[name].suppliedEnergy + row.services[name].suppliedEnergy);
    period.services[name].closingRemainder = row.services[name].remainingEnergy;
  }
  period.ecsWaterDemand = wattHours(period.ecsWaterDemand + row.ecsWaterDemand);
  period.ecsGrossPedagogicalNeed = wattHours(period.ecsGrossPedagogicalNeed + row.ecsGrossPedagogicalNeed);
  period.ecsPipeLoss = wattHours(period.ecsPipeLoss + row.ecsPipeLoss);
  for (const component of ['convective', 'radiative'] as const) {
    period.recovery.produced[component] = wattHours(period.recovery.produced[component] + row.producedRecovery[component]);
    period.recovery.injected[component] = wattHours(period.recovery.injected[component] + row.injectedRecovery[component]);
    period.recovery.closing[component] = row.producedRecovery[component];
  }
  if (period.ceilingFan !== undefined && row.ceilingFan !== undefined) {
    period.ceilingFan.motorElectricity = wattHours(period.ceilingFan.motorElectricity + row.ceilingFan.motorElectricity);
    period.ceilingFan.recoveredHeat = wattHours(period.ceilingFan.recoveredHeat + row.ceilingFan.recoveredHeat);
  } else if (period.ceilingFan !== undefined || row.ceilingFan !== undefined) {
    throw new Error('Th-C period and hour must agree on the installed ceiling-fan topology.');
  }
  if (period.tankCharge !== undefined && row.tankCharge !== undefined) {
    for (const key of ['controllerRequest', 'suppliedCharge', 'unservedChargeDiagnostic', 'deliveredDraw',
      'signedStandingLoss', 'capSink', 'storedEnergyChange'] as const) {
      period.tankCharge[key] = wattHours(period.tankCharge[key] + row.tankCharge[key]);
    }
  } else if (period.tankCharge !== undefined || row.tankCharge !== undefined) {
    throw new Error('Th-C period and hour must agree on the installed tank topology.');
  }
  if (period.thermodynamicWaterHeater !== undefined && row.thermodynamicWaterHeater !== undefined) {
    accumulateThermodynamicWaterHeater(period.thermodynamicWaterHeater, row.thermodynamicWaterHeater);
  } else if (period.thermodynamicWaterHeater !== undefined || row.thermodynamicWaterHeater !== undefined) {
    throw new Error('Th-C period and hour must agree on the installed thermodynamic water heater topology.');
  }
  if (period.airToAirHeatPump !== undefined && row.airToAirHeatPump !== undefined) {
    accumulateAirToAirHeatPump(period.airToAirHeatPump, row.airToAirHeatPump);
  } else if (period.airToAirHeatPump !== undefined || row.airToAirHeatPump !== undefined) {
    throw new Error('Th-C period and hour must agree on the installed air/air heat pump topology.');
  }
  if (period.cooling !== undefined && row.cooling !== undefined) accumulateCooling(period.cooling, row.cooling);
  else if (period.cooling !== undefined || row.cooling !== undefined) {
    throw new Error('Th-C period and hour must agree on the cooled group.');
  }
  if (row.integratedTankBackup !== undefined) {
    if (period.integratedTankBackup === undefined) throw new Error('Th-C period requires the declared integrated tank backup.');
    for (const key of ['requested', 'supplied', 'consumed'] as const) {
      period.integratedTankBackup[key] = wattHours(period.integratedTankBackup[key] + row.integratedTankBackup[key]);
    }
    if (row.integratedTankBackup.remaining > 0) period.integratedTankBackup.saturatedHours++;
  } else if (period.integratedTankBackup !== undefined) throw new Error('Th-C hour requires the declared integrated tank backup.');
  addSolarPeriod(period, row.solarWaterHeater);
  addBoilerBackup(period, row.boilerBackup);
  accumulateElectricEmitter(period, row);
  accumulateAirUnitHeaters(period, row);
  accumulateRadiatorsWithComputers(period, row);
  if (period.heatingBackup !== undefined && row.heatingBackup !== undefined) {
    const backup = period.heatingBackup; const hour = row.heatingBackup;
    backup.requested = wattHours(backup.requested + hour.requested);
    backup.supplied = wattHours(backup.supplied + hour.supplied);
    backup.consumed = wattHours(backup.consumed + hour.consumed);
    if (hour.called) backup.calledHours++;
    if (hour.called && hour.remaining > 0) backup.saturatedHours++;
  } else if (period.heatingBackup !== undefined || row.heatingBackup !== undefined) {
    throw new Error('Th-C period and hour must agree on the declared shared heating backup.');
  }
}

/** AMB-349: the heating of the water and of the electric heaters beside it, as one service. */
function withElectric(freshDemand: WattHours, water: { readonly requestedEnergy: WattHours; readonly suppliedEnergy: WattHours; readonly remainingEnergy: WattHours },
  electric: { readonly requested: WattHours; readonly supplied: WattHours; readonly remaining: WattHours }) {
  return { freshDemand, requestedEnergy: wattHours(water.requestedEnergy + electric.requested), suppliedEnergy: wattHours(water.suppliedEnergy + electric.supplied),
    remainingEnergy: wattHours(water.remainingEnergy + electric.remaining) };
}

/** AMB-089: the electric emitter's part of the heating service, already inside the service and its electricity. */
function accumulateElectricEmitter(period: ThCPeriodEnergy, row: ResidentialThCHour): void {
  if ((period.electricEmitter === undefined) !== (row.electricEmitter === undefined)) {
    throw new Error('Th-C period and hour must agree on the electric emitter beside the radiators.');
  }
  if (period.electricEmitter === undefined || row.electricEmitter === undefined) return;
  for (const key of ['fresh', 'supplied', 'consumed'] as const) {
    period.electricEmitter[key] = wattHours(period.electricEmitter[key] + row.electricEmitter[key]);
  }
}

/** REQ-086/087 provenance of the executed fields and the annual rates (Eq2485); export is reported, never credited. */
function executedPhotovoltaic(installation: BuildingPhotovoltaicInstallation, fields: readonly PreparedPhotovoltaicField[],
  annual: ThCPeriodEnergy) {
  return {
    installation: globalThis.structuredClone(installation),
    fields: fields.map(field => ({ fieldId: field.declaration.fieldId, calculationValues: { ...field.calculation },
      stcEfficiency: field.stcEfficiency, ambientExchangeU1: field.u1, rearConfinement: field.rearConfinement,
      lowLightCorrection: field.lowLightCorrection, acNominalPowerW: field.acNominalPowerW,
      acNominalPowerBasis: field.acNominalPowerBasis })),
    // Hourly MIN over all uses including Eq93 appliances; per-post (1 − TAP) imports (Eqs2527–2535).
    balance: 'REQ-087:HOURLY_EQ2527_MIN_ALL_USES_WITH_EQ93_APPLIANCES_EQ2535_PER_POST' as const,
    exportTreatment: 'REPORTED_NOT_CREDITED_ARRETE_ART9_J159' as const,
    readings: { peakPowerForStcEfficiencyAndDefaultAcNominal: 'REQ-086:STATUS_CORRECTED_CALCULATION_VALUE' as const,
      opticalFactor: 'REQ-086:FOPT_2012_PRINTING_1_OVER_COS_MINUS_1' as const, windSpeed: 'NOT_USED_NO_EQUATION' as const },
    annualRates: photovoltaicAnnualRates(annual.photovoltaic!),
  };
}

/** REQ-078/AMB-056: validate actual installation independently of mode operating eligibility. */
function validateInstalledCeilingFan(input: DirectFamilyThCAnnualInput | ResidentialSharedThCAnnualInput): { selected: boolean; ensemble?: DhCeilingFanEnsemble } {
  requireInput(!('towelGenerator' in input) || (input.installedUses.ceilingFans === 'NONE' && input.ceilingFan === undefined), ['ceilingFan', 'installedUses.ceilingFans'], 'Paired Joule heating requires explicit absence of a ceiling fan.');
  const fanSelected = input.installedUses.ceilingFans === 'CEILING_FAN';
  requireInput(fanSelected === (input.ceilingFan !== undefined),
    ['installedUses.ceilingFans', 'ceilingFan'], 'Th-C fan selection requires exactly its actual installed product declaration.');
  if (input.ceilingFan !== undefined) {
    const zone = input.building.zones[0]; const group = zone?.groups[0];
    requireInput(zone !== undefined && typeof zone.isCooled === 'boolean' && group !== undefined,
    ['building.zones[0]', 'ceilingFan'], 'Th-C ceiling fans need the one group that they serve.');
    const usage = homeUsage(zone);
    if (isDhCeilingFanEnsemble(input.ceilingFan)) {
      let captured: DhCeilingFanEnsemble;
      // Check the ensemble’s own data before reading usage or diagnostic fields.
      try { captured = captureDhCeilingFanEnsemble(input.ceilingFan, { groupId: group.id, area: group.area, volume: group.volume }); }
      catch (error) { throw new ResidentialThCAnnualInputError(
        [error instanceof Error && 'inputPath' in error ? String(error.inputPath) : 'ceilingFan'],
        error instanceof Error ? error.message : String(error)); }
      requireInput(captured.usage === usage, ['building.zones[0]', 'ceilingFan'], 'Th-C zone and ceiling-fan usage must agree.');
      return { selected: fanSelected, ensemble: captured };
    }
    requireInput(input.ceilingFan?.usage === 'INDIVIDUAL_HOUSE' && usage === 'INDIVIDUAL_HOUSE', ['building.zones[0]', 'ceilingFan'],
      'Th-C ceiling-fan source gate supports one actual individual-house group.');
    try {
      if (zone.isCooled && (input.ceilingFan.count !== 1 || input.ceilingFan.period !== 'DAY')) {
        throw new Error('Actual AC plus fan composition currently requires one explicitly declared DAY fan.');
      }
      validateCeilingFanInstallation(input.ceilingFan, { groupId: group.id, area: group.area,
        volume: group.volume });
    } catch (error) {
      throw new ResidentialThCAnnualInputError(['ceilingFan'],
        error instanceof Error ? error.message : 'Invalid actual ceiling-fan declaration.');
    }
  }
  return { selected: fanSelected };
}

/** REQ-101: validate solarized buffer history before resuming the annual simulation. */
function requireSolarizedAnnualCheckpointData(input: DirectFamilyThCAnnualInput | ResidentialSharedThCAnnualInput): void {
  if (!input || !input.building || !('solarizedBuffers' in input.building)) return;
  const bufferDescriptor = Object.getOwnPropertyDescriptor(input.building, 'solarizedBuffers');
  if (bufferDescriptor === undefined || !bufferDescriptor.enumerable || !('value' in bufferDescriptor))
    throw new ResidentialThCAnnualInputError(['building.solarizedBuffers'], 'building.solarizedBuffers requires enumerable own data.');
  let owner: unknown = input;
  let path = '';
  try {
    for (const key of ['initialCheckpoint', 'state', 'solarizedBuffers']) {
      path = path === '' ? key : `${path}.${key}`;
      if (owner === null || typeof owner !== 'object') return;
      const descriptor = Object.getOwnPropertyDescriptor(owner, key);
      if (descriptor === undefined && !(key in owner)) return;
      if (descriptor === undefined || !descriptor.enumerable || !('value' in descriptor))
        throw new SolarizedBufferInputError(`${path} requires enumerable own data before buffer history cloning.`);
      owner = descriptor.value;
    }
    captureSolarizedBufferData(owner, path);
  } catch (error) {
    if (error instanceof SolarizedBufferInputError) throw new ResidentialThCAnnualInputError([path], error.message);
    throw error;
  }
}

/**
 * REQ-106: for a combi boiler or standalone gas ECS installation, check
 * the REQ-089 cooling block, cooler, zone, owners and checkpoint before
 * reading weather. Uncooled houses omit both cooling and generators.cooling.
 */
function requireAnnualCooledGasGroup(input: ResidentialSharedGasRadiatorThCAnnualInput | ResidentialStandaloneGasHotWaterThCAnnualInput,
  checkpoint: ResidentialThCCheckpoint): void {
  if (!('cooling' in input) || input.cooling === undefined) return;
  const cooled = input as ResidentialCooledSharedGasRadiatorThCAnnualInput | ResidentialCooledStandaloneGasHotWaterThCAnnualInput;
  const refused = assessResidentialCooledThC(cooled);
  if (refused !== undefined) throw new ResidentialThCAnnualInputError([...refused.inputPaths], refused.message);
  const checkpointRefusal = assessResidentialCooledCheckpoint(checkpoint.state, cooled.generators.cooling);
  if (checkpointRefusal !== undefined) throw new ResidentialThCAnnualInputError([...checkpointRefusal.inputPaths], checkpointRefusal.message);
}

/** @source ✅ §13.4 Eqs2497–2518, §13.2 Eqs2431–2443/2463–2475; REQ-062. */
function* directYear(input: DirectFamilyThCAnnualInput, trace?: EnergyTrace) {
  if ('manualLogHeatingInstallation' in input) {
    captureOwnedField(input, 'manualLogHeatingInstallation', 'manualLogHeatingInstallation');
    const checkpoint = captureOwnedField<ResidentialThCCheckpoint>(input, 'initialCheckpoint', 'initialCheckpoint');
    const captured = captureResidentialManualLogThCConfiguration(input);
    input = { ...captured, initialCheckpoint: checkpoint };
  }
  if ('heatingInstallation' in input) {
    input = captureRadiatorIndependentMode(input, 'cooling');
    if ('cooling' in input && input.cooling !== undefined) {
      const refused = assessResidentialCooledThC(input);
      if (refused !== undefined) throw refused;
    }
  }
  if ('pelletHeatingInstallation' in input) {
    captureOwnedField(input, 'pelletHeatingInstallation', 'pelletHeatingInstallation');
    const checkpoint = captureOwnedField<ResidentialThCCheckpoint>(input, 'initialCheckpoint', 'initialCheckpoint');
    const captured = captureResidentialPelletThCConfiguration(input);
    input = { ...captured, initialCheckpoint: checkpoint };
  }

  let capturedGasFan: HouseCeilingFans | undefined;
  if ('gasHeatingInstallation' in input || 'sharedGasHeatingInstallation' in input || 'standaloneGasHotWaterInstallation' in input) {
    capturedGasFan = captureHouseCeilingFans(input, 'ceilingFan');
  }
  requireSolarizedAnnualCheckpointData(input);
  if ('heatingInstallation' in input) {
    // Validate all selected descriptors before branch-correlated snapshots; the prepared sequence owns their detached data.
    captureOwnedField(input, 'heatingInstallation', 'heatingInstallation');
    captureOwnedField(input, 'emitter', 'emitter');
    captureOwnedField(input, 'generators', 'generators');
    const initialCheckpoint = captureOwnedField<ResidentialThCCheckpoint>(input, 'initialCheckpoint', 'initialCheckpoint');
    captureOwnedField(input, 'system', 'system');
    const airInlets = captureOwnedField<ResidentialThCConfiguration['airInlets']>(input, 'airInlets', 'airInlets');
    let assessedVentilationYear: ResidentialThCConfiguration['assessedVentilationYear'];
    if ('assessedVentilationYear' in input) {
      const descriptor = Object.getOwnPropertyDescriptor(input, 'assessedVentilationYear');
      if (!descriptor || !descriptor.enumerable || !('value' in descriptor)) throw new Error('assessedVentilationYear requires enumerable own data.');
      if (descriptor.value !== undefined) assessedVentilationYear = captureOwnedField<NonNullable<ResidentialThCConfiguration['assessedVentilationYear']>>(input, 'assessedVentilationYear', 'assessedVentilationYear');
    }
    const radiator = input.emitter.kind !== 'SINGLE_HYDRONIC_UNDERFLOOR';
    const companionData: { cooling?: import('./residential-thc-hour.js').ThCCooledGroupDeclaration; ceilingFan?: HouseCeilingFans; photovoltaic?: BuildingPhotovoltaicInstallation; heatingBackup?: import('../core/generation/shared-hp-joule-heating-backup.js').SharedHpJouleHeatingBackupDeclaration } = {};
    const cooling = captureRadiatorCoolingField<import('./residential-thc-hour.js').ThCCooledGroupDeclaration>(input, 'cooling', radiator, 'cooling');
    if (cooling !== undefined) companionData.cooling = cooling;
    const heatingBackup = captureHeatingOnlyRadiatorBackup(input, radiator, 'heatingBackup');
    if (heatingBackup !== undefined) companionData.heatingBackup = heatingBackup;
    if (radiator) {
      const fan = captureHouseCeilingFans(input, 'ceilingFan');
      if (fan !== undefined) companionData.ceilingFan = fan;
    }
    const pv = captureHydronicPhotovoltaic(input, (path, message) => new ResidentialThCAnnualInputError([path], message));
    if (pv !== undefined) companionData.photovoltaic = pv;
    const domesticHotWater = captureOwnedField<typeof input.domesticHotWater>(input, 'domesticHotWater', 'domesticHotWater');
    const selectedProduct = domesticHotWater.kind === 'DIRECT_JOULE_STORAGE' ? 'directJouleTank' : 'thermodynamicWaterHeater';
    if (heatingBackup !== undefined) {
      const installation = captureOwnedField<ResidentialHeatingOnlyAirWaterHydronicThCAnnualInput['heatingInstallation']>(input, 'heatingInstallation', 'heatingInstallation');
      const ecs = selectedProduct === 'directJouleTank' ? captureOwnedField<NonNullable<ResidentialHeatingOnlyAirWaterRadiatorStorageThCAnnualInput['directJouleTank']>>(input, selectedProduct, selectedProduct)
        : captureOwnedField<ResidentialHeatingOnlyAirWaterRadiatorCetThCAnnualInput['thermodynamicWaterHeater']>(input, selectedProduct, selectedProduct);
      requireHeatingOnlyRadiatorBackup(heatingBackup, installation.generator, ecs, 'heatingBackup');
    }
    const absentForeignOwners: string[] = [];
    for (const key of ['directJouleTank', 'thermodynamicWaterHeater', 'sharedSystem', 'sharedHp', 'airToAirHeatPump', 'gasHeatingInstallation', 'sharedGasHeatingInstallation', 'standaloneGasHotWaterInstallation', 'pelletHeatingInstallation', 'manualLogHeatingInstallation', 'cooling', 'ceilingFan', 'ceilingFanEnsemble', 'towelGenerator']) {
      if (key === selectedProduct || (radiator && (key === 'ceilingFan' || key === 'cooling'))) continue;
      if (key in input) {
        const descriptor = Object.getOwnPropertyDescriptor(input, key);
        if (!descriptor || !descriptor.enumerable || !('value' in descriptor) || descriptor.value !== undefined) throw new Error(`Heating-only annual foreign physical owner ${key} is not ignored.`);
        absentForeignOwners.push(key);
      }
    }

    // The predicate narrows the original declaration; its detached capture has the same discriminant.
    if (heatingOnlyRadiatorStorageInstalled(input)) {
      const directJouleTank = captureOwnedField<NonNullable<typeof input.directJouleTank>>(input, 'directJouleTank', 'directJouleTank');
      input = { ...input, ...companionData, initialCheckpoint, directJouleTank, system: captureOwnedField<typeof input.system>(input, 'system', 'system'), domesticHotWater: domesticHotWater as typeof input.domesticHotWater,
        airInlets, ...(assessedVentilationYear === undefined ? {} : { assessedVentilationYear }) };
    } else if (heatingOnlyFloorInstalled(input)) {
      const thermodynamicWaterHeater = captureOwnedField<ResidentialHeatingOnlyAirWaterThCAnnualInput['thermodynamicWaterHeater']>(input, 'thermodynamicWaterHeater', 'thermodynamicWaterHeater');
      // prepareThermodynamicWaterHeaterHour checks both assembly and tank for the selected Table 291 configuration.
      input = { ...input, ...(pv === undefined ? {} : { photovoltaic: pv }), initialCheckpoint, thermodynamicWaterHeater,
        system: captureOwnedField<typeof input.system>(input, 'system', 'system'), domesticHotWater: domesticHotWater as typeof input.domesticHotWater,
        airInlets, ...(assessedVentilationYear === undefined ? {} : { assessedVentilationYear }) };
    } else {
      const thermodynamicWaterHeater = captureOwnedField<typeof input.thermodynamicWaterHeater>(input, 'thermodynamicWaterHeater', 'thermodynamicWaterHeater');
      input = { ...input, ...companionData, initialCheckpoint, thermodynamicWaterHeater, system: captureOwnedField<typeof input.system>(input, 'system', 'system'), domesticHotWater: domesticHotWater as typeof input.domesticHotWater,
        airInlets, ...(assessedVentilationYear === undefined ? {} : { assessedVentilationYear }) };
    }
    for (const key of absentForeignOwners) Reflect.deleteProperty(input, key);
  }
  if ('standaloneGasHotWaterInstallation' in input) {
    input = captureRadiatorIndependentMode(input, 'cooling');
    const installation = captureOwnedField<StandaloneGasHotWaterInstallation>(input, 'standaloneGasHotWaterInstallation', 'standaloneGasHotWaterInstallation');
    const checkpoint = captureOwnedField<ResidentialThCCheckpoint>(input, 'initialCheckpoint', 'initialCheckpoint');
    requireAnnualCooledGasGroup(input, checkpoint);
    const generators = captureOwnedField<ResidentialStandaloneGasHotWaterThCAnnualInput['generators']>(input, 'generators', 'generators');
    const emitter = captureOwnedField<ResidentialStandaloneGasHotWaterThCAnnualInput['emitter']>(input, 'emitter', 'emitter');
    const ecsEmitter = captureOwnedField<ResidentialStandaloneGasHotWaterThCAnnualInput['ecsEmitter']>(input, 'ecsEmitter', 'ecsEmitter');
    const domesticHotWater = captureOwnedField<ResidentialStandaloneGasHotWaterThCAnnualInput['domesticHotWater']>(input, 'domesticHotWater', 'domesticHotWater');
    input = { ...input, ...(capturedGasFan === undefined ? {} : { ceilingFan: capturedGasFan }), standaloneGasHotWaterInstallation: installation, initialCheckpoint: checkpoint, generators, emitter, ecsEmitter, domesticHotWater };
  }
  if ('sharedGasHeatingInstallation' in input) {
    input = captureRadiatorIndependentMode(input, 'cooling');
    const installation = captureOwnedField<SharedGasRadiatorHeatingInstallation>(input, 'sharedGasHeatingInstallation', 'sharedGasHeatingInstallation');
    const checkpoint = captureOwnedField<ResidentialThCCheckpoint>(input, 'initialCheckpoint', 'initialCheckpoint');
    requireAnnualCooledGasGroup(input, checkpoint);
    const generators = captureOwnedField<ResidentialSharedGasRadiatorThCAnnualInput['generators']>(input, 'generators', 'generators');
    const emitter = captureOwnedField<ResidentialSharedGasRadiatorThCAnnualInput['emitter']>(input, 'emitter', 'emitter');
    const ecsEmitter = captureOwnedField<ResidentialSharedGasRadiatorThCAnnualInput['ecsEmitter']>(input, 'ecsEmitter', 'ecsEmitter');
    const domesticHotWater = captureOwnedField<ResidentialSharedGasRadiatorThCAnnualInput['domesticHotWater']>(input, 'domesticHotWater', 'domesticHotWater');
    input = { ...input, ...(capturedGasFan === undefined ? {} : { ceilingFan: capturedGasFan }), sharedGasHeatingInstallation: installation, initialCheckpoint: checkpoint, generators, emitter, ecsEmitter, domesticHotWater };
  }
  if ('gasHeatingInstallation' in input) {
    input = captureRadiatorIndependentMode(input, 'cooling');
    const installation = captureOwnedField<GasRadiatorHeatingInstallation>(input, 'gasHeatingInstallation', 'gasHeatingInstallation');
    const checkpoint = captureOwnedField<ResidentialThCCheckpoint>(input, 'initialCheckpoint', 'initialCheckpoint');
    if ('cooling' in input && input.cooling !== undefined) {
      // REQ-088/089/099: annual validation must finish before validateYear touches weather.
      const refused = assessResidentialCooledThC(input);
      if (refused !== undefined) throw new ResidentialThCAnnualInputError([...refused.inputPaths], refused.message);
      const checkpointRefusal = assessResidentialCooledCheckpoint(checkpoint.state, input.generators.cooling);
      if (checkpointRefusal !== undefined) throw new ResidentialThCAnnualInputError([...checkpointRefusal.inputPaths], checkpointRefusal.message);
      const ecs = input.domesticHotWater.kind === 'DIRECT_JOULE_STORAGE'
        ? captureOwnedField<ResidentialGasRadiatorStorageThCAnnualInput['directJouleTank']>(input, 'directJouleTank', 'directJouleTank')
        : input.domesticHotWater.kind === 'THERMODYNAMIC_WATER_HEATER'
          ? captureOwnedField<ResidentialGasRadiatorCetThCAnnualInput['thermodynamicWaterHeater']>(input, 'thermodynamicWaterHeater', 'thermodynamicWaterHeater') : { generator: input.generators.ecs };
      requireRadiatorCoolerOwners(input.generators.cooling, installation.generator, undefined, ecs, 'generators.cooling');
    }
    input = { ...input, ...(capturedGasFan === undefined ? {} : { ceilingFan: capturedGasFan }), gasHeatingInstallation: installation, initialCheckpoint: checkpoint };
  }
  const months = validateYear(input);
  const hydraulicInput = 'heatingInstallation' in input ? input : undefined;
  const gasInput = 'gasHeatingInstallation' in input ? input : undefined;
  const sharedGasInput = 'sharedGasHeatingInstallation' in input ? input : undefined;
  const standaloneGasInput = 'standaloneGasHotWaterInstallation' in input ? input : undefined;
  const pelletInput = 'pelletHeatingInstallation' in input ? input : undefined;
  const manualLogInput = 'manualLogHeatingInstallation' in input ? input : undefined;
  requireInput(hydraulicInput === undefined || hydraulicInput.emitter.kind !== 'SINGLE_HYDRONIC_UNDERFLOOR' ||
    (input.installedUses.ceilingFans === 'NONE' && input.ceilingFan === undefined),
    ['installedUses.ceilingFans', 'ceilingFan'], 'Heating-only floor with a separate CET admits no installed fan.');
  requireInput(pelletInput === undefined || (input.installedUses.ceilingFans === 'NONE' && input.ceilingFan === undefined),
    ['installedUses.ceilingFans', 'ceilingFan'], 'Pellet heating admits its explicitly declared PV, with no installed fan.');
  requireInput(manualLogInput === undefined || (input.installedUses.ceilingFans === 'NONE' && input.ceilingFan === undefined),
    ['installedUses.ceilingFans', 'ceilingFan'], 'Manual log heating admits declared PV with no installed fan.');
  // REQ-089/AMB-056: preserve actual cooling; installed fans are validated separately from operation.
  const cooled = 'cooling' in input && input.cooling !== undefined ? input : undefined;
  requireInput(cooled !== undefined || !Object.hasOwn(input.generators, 'cooling'), ['generators.cooling'],
    'REQ-089: a cooling generator requires its declared cooled group (`cooling`); it is never ignored.');
  const coolsWithWater = 'heatingInstallation' in input && input.heatingInstallation.cooling !== undefined;
  if (cooled !== undefined) {
    const refused = assessResidentialCooledThC(cooled);
    if (refused !== undefined) throw new ResidentialThCAnnualInputError([...refused.inputPaths], refused.message);
  }
  const validatedFan = validateInstalledCeilingFan(input), fanSelected = validatedFan.selected;
  let sequence: ReturnType<typeof prepareResidentialThCSequence>;
  try { sequence = prepareResidentialThCSequence(input, input.initialCheckpoint, trace); }
  catch (error) {
    // REQ-089: cooled-group and cooled-checkpoint refusals keep their own paths.
    if (error instanceof ThCCooledGroupDeclarationError) throw new ResidentialThCAnnualInputError([...error.inputPaths], error.message);
    throw error;
  }
  const declaredEnsemble = validatedFan.ensemble;
  const grossEcsDemand = prepareDhMiEcsDemand(input.ecsEmitter);
  const airWater = trace?.onHour === undefined || hydraulicInput === undefined ? undefined
    : prepareAirWaterHeatingTrace(hydraulicInput.heatingInstallation.generator, hydraulicInput.heatingInstallation.hydraulic.flowControl);
  const hourly: ResidentialThCHour[] = [];
  const finalLookaheads: Array<{ endHour: number; selectors: readonly (-1 | 0 | 1)[] }> = [];
  const monthly: Array<ThCPeriodEnergy & { month: number }> = [];
  // REQ-089: a reversible machine's heating is booked in the same air/air heating ledger as today.
  const heatPumpSelected = input.generators.heating.kind === 'AIR_OUTDOOR_RECYCLED_AIR_HEATING' ||
    input.generators.heating.kind === 'AIR_OUTDOOR_RECYCLED_AIR_REVERSIBLE';
  const photovoltaic = preparePhotovoltaic(input), sharedUses = prepareSharedUses(input, trace?.flatsOfZone);
  const pvSelected = photovoltaic !== undefined;
  const reversibleSelected = input.generators.heating.kind === 'AIR_OUTDOOR_RECYCLED_AIR_REVERSIBLE';
  const withHeatingBackup = (period: ThCPeriodEnergy): ThCPeriodEnergy => hydraulicInput === undefined ||
    !('heatingBackup' in hydraulicInput) || hydraulicInput.heatingBackup === undefined ? period : { ...period,
      heatingBackup: { requested: wattHours(0), supplied: wattHours(0), consumed: wattHours(0), calledHours: 0, saturatedHours: 0 } };
  const withElectricPeriod = (period: ThCPeriodEnergy): ThCPeriodEnergy => hydraulicInput?.heatingInstallation.electricEmitter === undefined ? period
    : { ...period, electricEmitter: { fresh: wattHours(0), supplied: wattHours(0), consumed: wattHours(0) } };
  // AMB-221: the state has no tank behind the boiler before the first hour, so the installation says whether there is one.
  const buying = sharedGasInput === undefined ? same : buyingInPlaceOfGas(sharedGasInput.sharedGasHeatingInstallation.generator);
  const beginOwnPeriod = (startHour: number, state: ResidentialThCState, ceilingFan: boolean, heatPump: boolean): ThCPeriodEnergy => ({ ...buying(withElectricPeriod(beginPeriod(startHour, state, ceilingFan, heatPump, sharedGasInput?.sharedGasHeatingInstallation.unlikeHomes?.tanks?.map(item => item.tanksPerHome)))),
    ...(sharedGasInput?.sharedGasHeatingInstallation.tank === undefined ? {} : { tankCharge: beginTankCharge() }),
    ...(sharedGasInput?.sharedGasHeatingInstallation.tank?.heatPump && { integratedTankBackup: { requested: wattHours(0), supplied: wattHours(0), consumed: wattHours(0), saturatedHours: 0 } }) });
  const annual = withHeatingBackup(withCooling(withPhotovoltaic(beginOwnPeriod(1, input.initialCheckpoint.state, fanSelected, heatPumpSelected), pvSelected),
    input.initialCheckpoint.state, reversibleSelected));
  let previous = input.initialCheckpoint.state;
  for (let endHour = 1; endHour <= 8760; endHour++) {
    const month = months[endHour - 1];
    if (monthly.length !== month) {
      monthly.push({ ...withHeatingBackup(withCooling(withPhotovoltaic(beginOwnPeriod(endHour, previous, fanSelected, heatPumpSelected), pvSelected), previous,
        reversibleSelected)), month });
    }
    const heatingScenarioLookahead = Array.from({ length: 7 }, (_, offset) => {
      const iteration = endHour - 1 + offset;
      return iteration < 8760 ? residentialThCScenario(iteration).selector : input.heatingScenarioTail.selectors[iteration - 8760];
    });
    if (endHour >= 8755) finalLookaheads.push({ endHour, selectors: [...heatingScenarioLookahead] });
    const result = yield* sequence.advance({ endHour, heatingScenarioLookahead });
    const besideWater = result.electricHour;
    const others = countOtherHomes(result.sharedGasHeatingHour?.otherHomes);
    const service = (name: Service) => others.ofService(name, name === 'heating' && besideWater !== undefined ? withElectric(result.freshGenerationDemand.heating, result.heatingCascade ?? result.generation.heating, besideWater)
      : name === 'heating' && result.heatingCascade !== undefined
      ? { freshDemand: result.freshGenerationDemand.heating, requestedEnergy: result.heatingCascade.requestedEnergy,
        suppliedEnergy: result.heatingCascade.suppliedEnergy, remainingEnergy: result.heatingCascade.remainingEnergy }
      : name === 'heating' && result.manualLogHeating !== undefined ? result.manualLogHeating.groupService : name === 'heating' && result.pelletHeating !== undefined ? result.pelletHeating.groupService : name === 'heating' && 'pairedJouleHeating' in result && result.pairedJouleHeating !== undefined
      ? result.pairedJouleHeating.groupService : name === 'heating' && result.heatersHour !== undefined ? {
        freshDemand: result.freshGenerationDemand.heating,
        requestedEnergy: wattHours(result.generation.heating.requestedEnergy + result.heatersHour.requested),
        suppliedEnergy: wattHours(result.generation.heating.suppliedEnergy + result.heatersHour.supplied),
        remainingEnergy: wattHours(result.generation.heating.remainingEnergy + result.heatersHour.remaining) } : ({ freshDemand: result.freshGenerationDemand[name],
      requestedEnergy: result.generation[name].requestedEnergy, suppliedEnergy: result.generation[name].suppliedEnergy,
      remainingEnergy: result.generation[name].remainingEnergy }));
    const tank = result.storageHour;
    const cetHour = result.thermodynamicWaterHeaterHour;
    const solarWaterHeater = solarPeriodOfHour(tank);
    const waterHour = result.heatingOnlyAirWaterHour;
    const gasHour = result.gasHeatingHour;
    const sharedGasHour = result.sharedGasHeatingHour, boilers = sharedGasHour === undefined ? undefined : others.generationOf(sharedGasHour.generation);
    const boilerPump = sharedGasHour === undefined ? undefined : wattHours(sharedGasHour.demand.distributionAuxiliaryElectricity + others.pump);
    const sorts = sharedGasHour === undefined ? undefined : others.sorts(sharedGasHour.generation, sharedGasHour.demand.distributionAuxiliaryElectricity);
    const storage = tank ?? sharedGasHour?.storage; // Its own tank, or its part of the one behind a shared boiler (AMB-221).
    const standaloneGasHour = result.standaloneGasHotWaterHour;
    const hpHour = result.airToAirHeatPumpHour;
    const cooledGroup = 'cooledGroup' in result ? result.cooledGroup : undefined;
    if ((cooledGroup === undefined) !== (cooled === undefined && !coolsWithWater)) throw new Error('Th-C cooled group hour must follow the declared cooled group.');
    const reversibleHeating = cooledGroup?.reversibleHour?.heating;
    if (heatPumpSelected !== (hpHour !== undefined || reversibleHeating !== undefined)) {
      throw new Error('Th-C air/air heat pump hour must follow the selected heating generator.');
    }
    const coolingRow = cooledGroup === undefined ? undefined : coolingHourLedger(cooledGroup);
    // REQ-089: the cooling post is the cooling mode's Eq1327 Pabs_LR × Rdim (compressor + cycling + its Waux0);
    // a reversible machine books heating and cooling to separate posts, Waux0 once (A 30025–30028).
    const secondHeater = cetHour?.tank.integratedBackup ?? sharedGasHour?.storage?.tank.integratedBackup;
    const sharedHour: SharedUsesHour = { ...sharedUses(endHour - 1), ...pipesOfBuilding(result.water, (sharedGasHour ?? gasHour ?? waterHour)?.demand.network), ...coilsOf(result.ventilation) };
    const electricity: ThCElectricityUses = withSharedUses({ ...result.electricity, heating: wattHours(result.electricity.heating + others.electricity.heating), ecs: wattHours(result.electricity.ecs + others.electricity.ecs),
      cooling: coolingRow === undefined ? wattHours(0) : coolingRow.consumed, distributionAuxiliary: boilerPump !== undefined ? boilerPump : gasHour !== undefined ? gasHour.demand.distributionAuxiliaryElectricity : waterHour === undefined ? wattHours(0) : wattHours(waterHour.demand.distributionAuxiliaryElectricity + (result.coolingWater?.pumpWh ?? 0)),
      occupantMobility: wattHours(0) }, sharedHour);
    const weatherHour = input.weather.data.getHour(endHour - 1);
    const row: ResidentialThCHour = { endHour, month, electricity, ...sharedHour, heatingNeed: heatingNeed(result.heating, endHour),
      ...(result.heatingBackup === undefined ? {} : { heatingBackup: { called: result.heatingBackup.called,
        requested: result.heatingBackup.called ? result.heatingBackup.requestedEnergy : wattHours(0),
        supplied: result.heatingBackup.suppliedEnergy, consumed: result.heatingBackup.consumedEnergy,
        remaining: result.heatingBackup.remainingEnergy, loadingRatio: result.heatingBackup.loadingRatio } }),
      ...(standaloneGasHour === undefined ? {} : { standaloneGas: { carrier: 'NATURAL_GAS' as const, consumed: { ecs: standaloneGasHour.generation.gasEnergy }, imported: { ecs: standaloneGasHour.generation.gasEnergy }, totalConsumed: standaloneGasHour.generation.gasEnergy, totalImported: standaloneGasHour.generation.gasEnergy },
        standaloneGasHotWater: { generation: standaloneGasHour.generation,
          producedGenerationRecovery: recovery(result.nextState.standaloneGasHotWater!.recoveredGenerationHeat), injectedGenerationRecovery: recovery(standaloneGasHour.injectedGenerationRecovery),
          producedEcsRecovery: recovery(result.nextState.recoveredWaterHeat), injectedEcsRecovery: recovery(result.injectedRecoveredWaterHeat) } }),
      ...(sorts === undefined ? {} : { sortsOfHomes: sorts }),
      ...(sharedGasHour === undefined || boilers === undefined || boilerPump === undefined ? {} : { ...boughtBy(boilers),
        sharedGasHeating: { generation: boilers, pump: boilerPump,
          producedGenerationRecovery: recovery(result.nextState.sharedGasHeating!.recoveredGenerationHeat), injectedGenerationRecovery: recovery(sharedGasHour.injectedGenerationRecovery),
          producedHydraulicRecovery: recovery(result.nextState.heatingHydraulic!.recoveredHydraulicHeat), injectedHydraulicRecovery: recovery(sharedGasHour.injectedHydraulicRecovery),
          producedEcsRecovery: recovery(result.nextState.recoveredWaterHeat), injectedEcsRecovery: recovery(result.injectedRecoveredWaterHeat) } }),
      ...(gasHour === undefined ? {} : { gas: { carrier: 'NATURAL_GAS' as const, consumed: { heating: gasHour.generation.gasEnergy }, imported: { heating: gasHour.generation.gasEnergy }, totalConsumed: gasHour.generation.gasEnergy, totalImported: gasHour.generation.gasEnergy },
        gasHeating: { generation: gasHour.generation, pump: gasHour.demand.distributionAuxiliaryElectricity,
          producedGenerationRecovery: recovery(result.nextState.gasHeating!.recoveredGenerationHeat), injectedGenerationRecovery: recovery(gasHour.injectedGenerationRecovery),
          producedHydraulicRecovery: recovery(result.nextState.heatingHydraulic!.recoveredHydraulicHeat), injectedHydraulicRecovery: recovery(gasHour.injectedHydraulicRecovery),
          producedEcsRecovery: recovery(result.nextState.recoveredWaterHeat), injectedEcsRecovery: recovery(result.injectedRecoveredWaterHeat) } }),
      ...(result.coolingWater === undefined ? {} : { coolingWater: coolingWaterHour(result.coolingWater) }),
      ...(waterHour === undefined ? {} : { heatingOnlyAirWater: {
        generation: waterHour.generation, operatingWaterC: waterHour.demand.temperature.operatingWaterC,
        pump: waterHour.demand.distributionAuxiliaryElectricity,
        cetProducedRecovery: recovery(result.nextState.recoveredWaterHeat), cetInjectedRecovery: recovery(result.injectedRecoveredWaterHeat),
        producedRecovery: recovery(waterHour.demand.nextHeatingStateBeforeGeneration.recoveredHydraulicHeat),
        injectedRecovery: recovery(waterHour.injectedRecovery) } }),
      services: { heating: service('heating'), ecs: tank === undefined ? service('ecs') : {
        freshDemand: tank.service.drawFresh, requestedEnergy: tank.service.drawRequestedIncludingCarry,
        suppliedEnergy: tank.service.drawDelivered, remainingEnergy: tank.service.drawCarry } },
      ecsWaterDemand: wattHours(result.demand.energyDemand + others.drawn), ecsGrossPedagogicalNeed: grossEcsDemand.evaluateGrossPedagogicalEnergyDemand({ groupId: grossEcsDemand.groupId,
        emitterId: grossEcsDemand.emitterId, endHour, coldWaterBasis: 'SITE_CORRECTED',
        coldWater: { endHour, temperature: requireHourlyColdWaterTemperature(weatherHour, 'Th-C annual ECS report') } }), ecsPipeLoss: wattHours(result.water.pipeLoss + others.pipeLoss),
      producedRecovery: standaloneGasHour !== undefined ? {
        convective: wattHours(result.nextState.recoveredWaterHeat.convective + result.nextState.standaloneGasHotWater!.recoveredGenerationHeat.convective),
        radiative: wattHours(result.nextState.recoveredWaterHeat.radiative + result.nextState.standaloneGasHotWater!.recoveredGenerationHeat.radiative) } : sharedGasHour !== undefined ? {
        convective: wattHours(result.nextState.recoveredWaterHeat.convective + result.nextState.heatingHydraulic!.recoveredHydraulicHeat.convective + result.nextState.sharedGasHeating!.recoveredGenerationHeat.convective),
        radiative: wattHours(result.nextState.recoveredWaterHeat.radiative + result.nextState.heatingHydraulic!.recoveredHydraulicHeat.radiative + result.nextState.sharedGasHeating!.recoveredGenerationHeat.radiative) } : gasHour !== undefined ? {
        convective: wattHours(result.nextState.recoveredWaterHeat.convective + result.nextState.heatingHydraulic!.recoveredHydraulicHeat.convective + result.nextState.gasHeating!.recoveredGenerationHeat.convective),
        radiative: wattHours(result.nextState.recoveredWaterHeat.radiative + result.nextState.heatingHydraulic!.recoveredHydraulicHeat.radiative + result.nextState.gasHeating!.recoveredGenerationHeat.radiative) } : waterHour === undefined ? recovery(result.nextState.recoveredWaterHeat) : {
        convective: wattHours(result.nextState.recoveredWaterHeat.convective + waterHour.demand.nextHeatingStateBeforeGeneration.recoveredHydraulicHeat.convective),
        radiative: wattHours(result.nextState.recoveredWaterHeat.radiative + waterHour.demand.nextHeatingStateBeforeGeneration.recoveredHydraulicHeat.radiative) },
      injectedRecovery: standaloneGasHour !== undefined ? {
        convective: wattHours(result.injectedRecoveredWaterHeat.convective + standaloneGasHour.injectedGenerationRecovery.convective),
        radiative: wattHours(result.injectedRecoveredWaterHeat.radiative + standaloneGasHour.injectedGenerationRecovery.radiative) } : sharedGasHour !== undefined ? {
        convective: wattHours(result.injectedRecoveredWaterHeat.convective + sharedGasHour.injectedHydraulicRecovery.convective + sharedGasHour.injectedGenerationRecovery.convective),
        radiative: wattHours(result.injectedRecoveredWaterHeat.radiative + sharedGasHour.injectedHydraulicRecovery.radiative + sharedGasHour.injectedGenerationRecovery.radiative) } : gasHour !== undefined ? {
        convective: wattHours(result.injectedRecoveredWaterHeat.convective + gasHour.injectedHydraulicRecovery.convective + gasHour.injectedGenerationRecovery.convective),
        radiative: wattHours(result.injectedRecoveredWaterHeat.radiative + gasHour.injectedHydraulicRecovery.radiative + gasHour.injectedGenerationRecovery.radiative) } : waterHour === undefined ? recovery(result.injectedRecoveredWaterHeat) : {
        convective: wattHours(result.injectedRecoveredWaterHeat.convective + waterHour.injectedRecovery.convective),
        radiative: wattHours(result.injectedRecoveredWaterHeat.radiative + waterHour.injectedRecovery.radiative) },
      ...ceilingFanLedger(declaredEnsemble ?? input.ceilingFan, result.ceilingFans),
      ...(storage === undefined ? {} : { tankCharge: {
        controllerRequest: storage.service.ecsControllerChargeRequest, suppliedCharge: storage.service.ecsSuppliedCharge,
        unservedChargeDiagnostic: storage.service.ecsUnservedChargeDiagnostic, deliveredDraw: storage.service.drawDelivered,
        signedStandingLoss: storage.tank.standingLossEnergy, capSink: storage.tank.capRemovedEnergy,
        storedEnergyChange: storage.tank.storedEnergyChange } }),
      ...(secondHeater === undefined ? {} : { integratedTankBackup: {
        requested: secondHeater.requestedEnergy, supplied: secondHeater.suppliedEnergy,
        consumed: secondHeater.consumedEnergy, remaining: secondHeater.remainingEnergy } }),
      ...(solarWaterHeater === undefined ? {} : { solarWaterHeater }),
      ...(cetHour === undefined ? {} : { thermodynamicWaterHeater: {
        suppliedCharge: cetHour.machine.suppliedEnergy, consumed: cetHour.machine.consumedEnergy,
        compressor: cetHour.machine.compressorEnergy, cycling: cetHour.machine.cyclingEnergy,
        auxiliary: cetHour.machine.auxiliaryEnergy, called: cetHour.machine.called, idleOnly: cetHour.machine.idleOnly,
        loadingRatio: cetHour.machine.loadingRatio, effectiveCop: cetHour.machine.effectiveCop,
        exchangerViewC: cetHour.machine.condenser.exchangerViewC, correctionK: cetHour.machine.condenser.correctionK,
        downstreamWaterC: cetHour.machine.condenser.downstreamWaterC,
        outsideLimits: cetHour.machine.outsideLimits, requested: cetHour.machine.requestedEnergy,
        ...(cetHour.machine.extractedAir === undefined ? {} : { extractedAir: cetHour.machine.extractedAir }),
        ...(cetHour.heaters === undefined ? {} : { heaters: cetHour.heaters, idleAuxiliary: cetHour.idleAuxiliary }) } }),
      ...(hpHour === undefined ? {} : { airToAirHeatPump: {
        supplied: hpHour.suppliedEnergy, consumed: hpHour.consumedEnergy, compressor: hpHour.compressorEnergy,
        cycling: hpHour.cyclingEnergy, auxiliary: hpHour.auxiliaryEnergy, sourceExchange: hpHour.sourceExchangeEnergy,
        authorized: hpHour.heatingAuthorized, idleOnly: hpHour.idleOnly, outsideLimits: hpHour.outsideLimits,
        requested: hpHour.requestedEnergy, loadingRatio: hpHour.loadingRatio, upstreamAirC: hpHour.upstreamAirC,
        downstreamAirC: hpHour.downstreamAirC, fullLoadCop: hpHour.fullLoadCop } }),
      ...(reversibleHeating === undefined ? {} : { airToAirHeatPump: {
        supplied: reversibleHeating.suppliedEnergy, consumed: reversibleHeating.consumedEnergy,
        compressor: reversibleHeating.compressorEnergy, cycling: reversibleHeating.cyclingEnergy,
        auxiliary: reversibleHeating.auxiliaryEnergy, sourceExchange: reversibleHeating.sourceExchangeEnergy,
        authorized: reversibleHeating.authorized, idleOnly: reversibleHeating.idleOnly,
        outsideLimits: reversibleHeating.outsideLimits, requested: reversibleHeating.requestedEnergy,
        loadingRatio: reversibleHeating.loadingRatio, upstreamAirC: reversibleHeating.upstreamAirC,
        downstreamAirC: reversibleHeating.downstreamAirC, fullLoadCop: reversibleHeating.fullLoadPerformance,
        ineffectiveRequest: reversibleHeating.ineffectiveRequestEnergy } }),
      ...(result.heatersHour === undefined ? {} : { electricHeaters: result.heatersHour.ledger }),
      ...(besideWater === undefined ? {} : { electricEmitter: { fresh: besideWater.fresh, requested: besideWater.requested, supplied: besideWater.supplied, consumed: besideWater.consumed, remaining: besideWater.remaining } }),
      ...('withComputers' in result.generation.heating ? { radiatorsWithComputers: result.generation.heating.withComputers } : {}),
      ...(coolingRow === undefined ? {} : { cooling: coolingRow }),
      ...(photovoltaic === undefined ? {} : { photovoltaic: photovoltaicHour(photovoltaic, input.weather, endHour,
        electricity, result.householdAppliances, input.photovoltaic!.homes ?? 1, trace?.panels) }),
      ...(result.manualLogHeating === undefined ? {} : { manualLogHeating: result.manualLogHeating,
        wood: { carrier: 'WOOD' as const, consumed: { heating: result.manualLogHeating.consumedWood }, imported: { heating: result.manualLogHeating.consumedWood },
          totalConsumed: result.manualLogHeating.consumedWood, totalImported: result.manualLogHeating.consumedWood } }),
      ...(result.pelletHeating === undefined ? {} : { pelletHeating: result.pelletHeating,
        wood: { carrier: 'WOOD' as const, consumed: { heating: result.pelletHeating.consumedWood }, imported: { heating: result.pelletHeating.consumedWood },
          totalConsumed: result.pelletHeating.consumedWood, totalImported: result.pelletHeating.consumedWood } }),
      ...(!('pairedJouleHeating' in result) || result.pairedJouleHeating === undefined ? {} : { pairedJouleHeating: result.pairedJouleHeating }),
      thermal: result.heating.finalState, operativeTemperature: result.heating.operativeTemperature, humidity: result.moisture.endpoint.humidity,
      effectiveHeatingAuthorized: result.effectiveHeating.authorized, restartHeatingTarget: result.relaunch.target, undersizing: result.undersizing };
    accumulate(monthly[month - 1], row); accumulate(annual, row);
    recordEnergyHour(trace, hourly, row, weatherHour.temperature, result.heating, storage,
      airWater?.(waterHour, result.effectiveHeating.authorized), result.otherGroups);
    previous = result.nextState;
  }
  return { calculationBasis: 'CONDITIONAL_PHYSICAL_TH_C_FINAL_ENERGY' as const, unit: 'Wh' as const,
    ...(sequence.exteriorBaseTemperatureProvenance === undefined ? {} : { exteriorBaseTemperatureProvenance: sequence.exteriorBaseTemperatureProvenance }),
    ...(sequence.heatingEmitterTypologyProvenance === undefined ? {} : { heatingEmitterTypologyProvenance: sequence.heatingEmitterTypologyProvenance }),
    ...(sequence.outdoorLawConventionalProvenance === undefined ? {} : { outdoorLawConventionalProvenance: sequence.outdoorLawConventionalProvenance }),
    ...(sequence.screeningProvenance === undefined ? {} : { screeningProvenance: sequence.screeningProvenance }),
    ...(sequence.heatedPipeLengthProvenance === undefined ? {} : { heatedPipeLengthProvenance: sequence.heatedPipeLengthProvenance }),
    scope: 'SELECTED_PHYSICAL_REGULATORY_POSTS_EXCLUDING_MOBILIER' as const,
    regulatoryCoolingForfait: { status: 'NOT_APPLIED' as const, source: 'Annexe III §13.3',
      reason: 'DH-dependent annual postprocessing remains separate; this physical sum is not complete regulatory Cef.' },
    conditionalOrigin: { ...input.initialCheckpoint.origin },
    bayOpeningConvention: 'engineering:AMB-055:temperature-only-memory-carry' as const,
    weather: { ...input.weather.provenance, scenario: 'Th-BC' as const, coldWaterTemperatureSource: 'EXPLICIT_HOURLY' as const },
    heatingScenarioTail: globalThis.structuredClone(input.heatingScenarioTail), finalLookaheads,
    installedUses: { ...input.installedUses },
    ...(manualLogInput === undefined ? {} : { executedManualLogHeating: { installation: globalThis.structuredClone(manualLogInput.manualLogHeatingInstallation),
      topology: residentialResultTopology(manualLogInput), source: manualLogInput.manualLogHeatingInstallation.generators.electricAB === undefined
        ? 'REQ-107:FOUR_FINITE_HEATING_OWNERS_SEPARATE_ELECTRIC_TANK' as const
        : 'REQ-107:THREE_FINITE_HEATING_OWNERS_SEPARATE_ELECTRIC_TANK' as const } }),
    ...(pelletInput === undefined ? {} : { executedPelletHeating: { installation: globalThis.structuredClone(pelletInput.pelletHeatingInstallation),
      topology: residentialResultTopology(pelletInput), source: pelletInput.pelletHeatingInstallation.generators.electricO === undefined
        ? 'REQ-100:THREE_FINITE_HEATING_OWNERS_SEPARATE_ELECTRIC_ECS' as const
        : 'REQ-100:FOUR_FINITE_HEATING_OWNERS_SEPARATE_ELECTRIC_ECS' as const } }),
    ...(standaloneGasInput === undefined ? {} : { executedStandaloneGasHotWater: { installation: globalThis.structuredClone(standaloneGasInput.standaloneGasHotWaterInstallation), heatingGenerator: globalThis.structuredClone(standaloneGasInput.generators.heating), topology: residentialResultTopology(standaloneGasInput), source: 'REQ-103:STANDALONE_TYPE104_INSTANTANEOUS_GAS_ECS' as const } }),
    ...(sharedGasInput === undefined ? {} : { executedSharedGasHeating: { installation: globalThis.structuredClone(sharedGasInput.sharedGasHeatingInstallation), topology: residentialResultTopology(sharedGasInput), source: 'REQ-102:COORDINATED_SHARED_GAS_INSTANTANEOUS_ECS' as const } }),
    ...(gasInput === undefined ? {} : { executedGasHeating: { installation: globalThis.structuredClone(gasInput.gasHeatingInstallation), topology: residentialResultTopology(gasInput), source: 'REQ-099:FINITE_HEATING_ONLY_GAS_SEPARATE_ELECTRIC_ECS' as const } }),
    ...(hydraulicInput === undefined ? {} : { executedHeatingOnlyAirWater: {
      installation: globalThis.structuredClone(hydraulicInput.heatingInstallation),
      ...(!('heatingBackup' in hydraulicInput) || hydraulicInput.heatingBackup === undefined ? {}
        : { heatingBackup: globalThis.structuredClone(hydraulicInput.heatingBackup) }),
      topology: residentialResultTopology(hydraulicInput), availableFraction: 1 as const,
      source: 'REQ-098:EXCLUSIVE_HEATING_NO_SHARED_ECS_TIME_REDUCTION' as const } }),
    ...executedCeilingFan(declaredEnsemble ?? input.ceilingFan, input.building.zones[0].isCooled, annual.ceilingFan),
    ...(!('towelGenerator' in input) || input.emitter.kind !== 'ORDINARY_JOULE_AND_WALL_RADIANT_TOWEL' ? {} : { executedPairedJouleHeating: { emitter: globalThis.structuredClone(input.emitter), ordinary: globalThis.structuredClone(input.generators.heating), towel: globalThis.structuredClone(input.towelGenerator) } }),
    ...(input.directJouleTank === undefined ? {} : { executedDirectJouleTank: {
      installation: globalThis.structuredClone(input.directJouleTank),
      ...(sequence.standingLossProvenance === undefined ? {} : { standingLossProvenance: sequence.standingLossProvenance }),
      ambientConvention: directJouleAmbientConvention(input.directJouleTank.location, 'TH_C', input.directJouleTank.kind !== 'SINGLE_HOUSE_SOLAR_TANK' && usesEnergyRule(input.comparisonProfile, 'TANK_ROOM_20C')),
      controllerConvention: 'AMB-062:PROGRAMMING_AND_EQ1813_AND_EQ1814' as const,
      reportEventCount: previous.directJouleTank!.reportEventCount,
      reportAlert: previous.directJouleTank!.reportEventCount > 24, ...(previous.directJouleTank!.setpointAlert ? { setpointAlert: true as const } : {}) } }),
    ...(input.thermodynamicWaterHeater === undefined ? {} : { executedThermodynamicWaterHeater: {
      installation: globalThis.structuredClone(input.thermodynamicWaterHeater),
      ...waterHeaterEcho(input.thermodynamicWaterHeater, usesEnergyRule(input.comparisonProfile, 'TANK_ROOM_20C')),
      ...tankEcho(previous.thermodynamicWaterHeater!),
      ...(input.thermodynamicWaterHeater.others === undefined ? {} : { others: input.thermodynamicWaterHeater.others.map((heater, i) => ({
        assemblyId: heater.assemblyId, ...waterHeaterEcho(heater, usesEnergyRule(input.comparisonProfile, 'TANK_ROOM_20C')), ...tankEcho(tanksOfCheckpoint(previous.thermodynamicWaterHeater!)[i + 1]!) })) }) } }),
    ...(photovoltaic === undefined ? {} : { executedPhotovoltaic: executedPhotovoltaic(input.photovoltaic!, photovoltaic, annual) }),
    ...(input.generators.heating.kind !== 'AIR_OUTDOOR_RECYCLED_AIR_HEATING' ? {} : { executedAirToAirHeatPump: {
      installation: globalThis.structuredClone(input.generators.heating),
      emitter: globalThis.structuredClone(input.emitter),
      ...(isAirUnitWithHeaters(input.emitter) ? { heatingShares: resolveAirUnitWithHeaters(input.emitter).shares } : {}),
      // Eqs. 872, 873 and 920. The text keeps the older numbers.
      distribution: 'REQ-084:FICTITIOUS_LOSSLESS_NO_AUXILIARY_EQ873_EQ874_EQ921' as const,
      upstreamAuxiliary: 'REQ-083:NONE_NON_DUCTED_EQ1442' as const,
      // Eq. 898. The text keeps the older number.
      temperatureConvention: 'REQ-083:EQ1405_THETA_EXT_AND_EQ899_GROUP_MEAN_AIR' as const,
      idleConvention: 'REQ-083:WAUX0_WHILE_AUT_CH_AUTHORISED' as const } }),
    ...(cooled === undefined ? {} : { executedCooledGroup: executedCooledGroup(cooled.cooling, cooled.generators.cooling) }),
    executedVentilation: {
      kind: input.system.kind, systemId: input.system.systemId,
      fans: globalThis.structuredClone(input.system.fans),
      ...('otherSystems' in input.system ? { otherSystems: globalThis.structuredClone(input.system.otherSystems) } : {}),
      airInlets: globalThis.structuredClone(input.airInlets),
      ...(input.system.kind === 'ASSESSED_HYGRO_RESIDENTIAL_SINGLE_FLOW_EXTRACTION'
        ? { assessment: globalThis.structuredClone(input.system.extract.assessment),
          assessedYear: globalThis.structuredClone(input.assessedVentilationYear!) } : {}),
    },
    hourly, monthly, annual, finalCheckpoint: sequence.checkpoint() };
}
function sharedRecovery(previous: ResidentialSharedThCState) {
  const hydraulic = previous.connected.heating.recoveredHydraulicHeat;
  const tank = tankOfHome(previous.connected.storage).recoveredForNextHour;
  const secondary = previous.connected.storage.secondaryRecoveredForNextHour;
  const cold = recoveredFromColdPipes(previous.connected.storage), boiler = recoveredFromBoiler(previous.connected.storage), others = recoveredFromOtherPumps(previous.connected.storage), buffer = recoveredFromBufferTank(previous.connected.storage);
  return { convective: hydraulic.convective + tank.convective + secondary.convective + cold.convective + boiler.convective + others.convective + buffer.convective,
    radiative: hydraulic.radiative + tank.radiative + secondary.radiative + cold.radiative + boiler.radiative + others.radiative + buffer.radiative };
}
function sharedPeriod(startHour: number, previous: ResidentialSharedThCState, { heatingBackup, boilerBackup, bufferTank }: ResidentialSharedThCAnnualInput['sharedSystem'], withFan: boolean): ThCPeriodEnergy {
  const electric = previous.connected.electric, owed = owedByOtherPumps(previous.connected.storage);
  const period = beginPeriodFromOpening(startHour, wattHours(previous.connected.heating.generationCarry + owed.heating + (electric?.remainingEnergy ?? 0)),
    wattHours(tankOfHome(previous.connected.storage).unservedDrawCarry + owed.ecs), sharedRecovery(previous), true);
  if (bufferTank !== undefined) period.bufferTank = beginBufferTank();
  if (electric !== undefined) period.electricEmitter = { fresh: wattHours(0), supplied: wattHours(0), consumed: wattHours(0) };
  const fanPeriod = withFan ? { ...period, ceilingFan: { motorElectricity: wattHours(0), recoveredHeat: wattHours(0) } } : period;
  if (boilerBackup !== undefined) {
    const { gas, details } = beginBoilerBackup();
    return { ...fanPeriod, boilerBackup: details, boilerBackupGas: gas };
  }
  return heatingBackup !== undefined ? { ...fanPeriod, heatingBackup: { requested: wattHours(0), supplied: wattHours(0),
    consumed: wattHours(0),
    calledHours: 0, saturatedHours: 0 } } : fanPeriod;
}

/** REQ-068: one actual connected machine per hour; source-counted electricity and separate physical service ledgers. */
function* sharedYear(input: ResidentialSharedThCAnnualInput, trace?: EnergyTrace) {
  requireSolarizedAnnualCheckpointData(input);
  const months = validateYear(input);
  const validatedFan = validateInstalledCeilingFan(input), fanSelected = validatedFan.selected;
  const declaredEnsemble = validatedFan.ensemble;
  requireInput(input.ceilingFan === undefined || isDhCeilingFanEnsemble(input.ceilingFan) || (input.ceilingFan.count === 1 &&
    input.ceilingFan.period === 'DAY'),
  ['ceilingFan.count', 'ceilingFan.period'],
    'Shared HP ceiling-fan composition admits one explicitly declared DAY fan or an ensemble.');
  const cooled = input.cooling === undefined ? undefined
    : input as ResidentialSharedThCAnnualInput & Required<Pick<ResidentialSharedThCAnnualInput, 'cooling' | 'coolingGenerator'>>;
  let sequence: ReturnType<typeof prepareResidentialSharedThCSequence>;
  try { sequence = prepareResidentialThCSequence(input, input.initialCheckpoint, trace); }
  catch (error) {
    // REQ-089: cooled-group and cooled-checkpoint refusals keep their own paths.
    if (error instanceof ThCCooledGroupDeclarationError) throw new ResidentialThCAnnualInputError([...error.inputPaths], error.message);
    throw error;
  }
  const start = sequence.checkpoint().state, grossEcsDemand = prepareDhMiEcsDemand(input.sharedSystem.emitter);
  // The detail of one machine. With heat pumps of several sorts there is no such one (AMB-431).
  const airWater = trace?.onHour === undefined || input.sharedSystem.unlikeHomes !== undefined ? undefined
    : prepareAirWaterHeatingTrace(input.sharedSystem.heatPump.heating, input.hydraulic.flowControl);
  const hourly: ResidentialThCHour[] = [];
  const finalLookaheads: Array<{ endHour: number; selectors: readonly (-1 | 0 | 1)[] }> = [];
  const monthly: Array<ThCPeriodEnergy & { month: number }> = [];
  const photovoltaic = preparePhotovoltaic(input), sharedUses = prepareSharedUses(input, trace?.flatsOfZone);
  const pvSelected = photovoltaic !== undefined;
  const tankBackupPeriod = (period: ThCPeriodEnergy): ThCPeriodEnergy => input.sharedSystem.storage.productionType === 0 ? period :
    { ...period, integratedTankBackup: { requested: wattHours(0), supplied: wattHours(0), consumed: wattHours(0), saturatedHours: 0 } };
  const annual = withCooling(tankBackupPeriod(withPhotovoltaic(sharedPeriod(1, start, input.sharedSystem, fanSelected), pvSelected)),
    start, false);
  let previous = start;
  for (let endHour = 1; endHour <= 8760; endHour++) {
    const month = months[endHour - 1];
    if (monthly.length !== month) {
      monthly.push({ ...withCooling(tankBackupPeriod(withPhotovoltaic(sharedPeriod(endHour, previous, input.sharedSystem, fanSelected), pvSelected)),
        previous, false), month });
    }
    const heatingScenarioLookahead = Array.from({ length: 7 }, (_, offset) => {
      const iteration = endHour - 1 + offset;
      return iteration < 8760 ? residentialThCScenario(iteration).selector : input.heatingScenarioTail.selectors[iteration - 8760];
    });
    if (endHour >= 8755) finalLookaheads.push({ endHour, selectors: [...heatingScenarioLookahead] });
    const result = yield* sequence.advance({ endHour, heatingScenarioLookahead });
    const connected = result.connected;
    const service = connected.service;
    const cooledGroup = 'cooledGroup' in result ? result.cooledGroup : undefined;
    if ((cooledGroup === undefined) !== (cooled === undefined)) throw new Error('Shared Th-C cooled group hour must follow the declared cooled group.');
    const coolingRow = cooledGroup === undefined ? undefined : coolingHourLedger(cooledGroup);
    // REQ-089: the cooling post is the cooler's Eq1327 Pabs_LR × Rdim (compressor + cycling + its Waux0).
    const sharedHour = { ...sharedUses(endHour - 1), ...pipesOfBuilding(connected.secondary, connected.heatingDemand.network), ...coilsOf(result.ventilation) };
    const electricity: ThCElectricityUses = withSharedUses({ ...result.electricity,
      cooling: coolingRow === undefined ? wattHours(0) : coolingRow.consumed, occupantMobility: wattHours(0) }, sharedHour);
    const weatherHour = input.weather.data.getHour(endHour - 1);
    const row: ResidentialThCHour = { endHour, month, electricity, ...sharedHour, heatingNeed: heatingNeed(result.heating, endHour),
      ...(coolingRow === undefined ? {} : { cooling: coolingRow }),
      services: {
        heating: { freshDemand: service.heatingFresh, requestedEnergy: service.heatingRequestedIncludingCarry,
          suppliedEnergy: service.heatingSupplied, remainingEnergy: service.heatingCarry },
        ecs: { freshDemand: service.drawFresh, requestedEnergy: service.drawRequestedIncludingCarry,
          suppliedEnergy: service.drawDelivered, remainingEnergy: service.drawCarry },
      },
      ecsWaterDemand: connected.demand.energyDemand, ecsGrossPedagogicalNeed: grossEcsDemand.evaluateGrossPedagogicalEnergyDemand({ groupId: grossEcsDemand.groupId,
        emitterId: grossEcsDemand.emitterId, endHour, coldWaterBasis: 'SITE_CORRECTED',
        coldWater: { endHour, temperature: requireHourlyColdWaterTemperature(weatherHour, 'Th-C annual ECS report') } }), ecsPipeLoss: connected.secondary.pipeLoss,
      ...ceilingFanLedger(declaredEnsemble ?? input.ceilingFan, result.ceilingFans),
      producedRecovery: recovery(sharedRecovery(result.nextState)),
      injectedRecovery: recovery({ convective: connected.injectedPreviousStorageRecovery.convective +
        previous.connected.heating.recoveredHydraulicHeat.convective,
      radiative: connected.injectedPreviousStorageRecovery.radiative +
        previous.connected.heating.recoveredHydraulicHeat.radiative }),
      tankCharge: { controllerRequest: service.ecsControllerChargeRequest, suppliedCharge: service.ecsSuppliedCharge,
        unservedChargeDiagnostic: service.ecsUnservedChargeDiagnostic, deliveredDraw: service.drawDelivered,
        signedStandingLoss: connected.tank.standingLossEnergy, capSink: connected.tank.capRemovedEnergy,
        storedEnergyChange: connected.tank.storedEnergyChange },
      ...(connected.tank.integratedBackup === undefined ? {} : { integratedTankBackup: {
        requested: connected.tank.integratedBackup.requestedEnergy, supplied: connected.tank.integratedBackup.suppliedEnergy,
        consumed: connected.tank.integratedBackup.consumedEnergy, remaining: connected.tank.integratedBackup.remainingEnergy } }),
      shared: { generationAmbient: connected.ambient, ecsRuntimeFraction: connected.machine.ecsRuntimeFraction,
        heatingAvailableFraction: connected.machine.heatingAvailableFraction,
        commonIdleDiagnostic: connected.machine.commonIdleAuxiliaryEnergy,
        chargeTemperature: connected.chargeTemperature, uncorrectedEcsPoint: connected.uncorrectedEcsPoint },
      ...(photovoltaic === undefined ? {} : { photovoltaic: photovoltaicHour(photovoltaic, input.weather, endHour,
        electricity, result.householdAppliances, input.photovoltaic!.homes ?? 1, trace?.panels) }),
      ...(connected.heatingBackup === undefined ? {} : { heatingBackup: { called: connected.heatingBackup.called,
        requested: connected.heatingBackup.called ? connected.heatingBackup.requestedEnergy : wattHours(0),
        supplied: connected.heatingBackup.suppliedEnergy, consumed: connected.heatingBackup.consumedEnergy,
        remaining: connected.heatingBackup.remainingEnergy, loadingRatio: connected.heatingBackup.loadingRatio } }),
      ...(connected.boilerBackup === undefined ? {} : { boilerBackup: connected.boilerBackup }),
      ...(connected.bufferTank === undefined ? {} : { bufferTank: connected.bufferTank }),
      ...(connected.electricEmitter === undefined ? {} : { electricEmitter: { fresh: connected.electricEmitter.fresh,
        requested: connected.electricEmitter.requested, supplied: connected.electricEmitter.supplied,
        consumed: connected.electricEmitter.consumed, remaining: connected.electricEmitter.remaining } }),
      ...(connected.sortsOfHomes === undefined ? {} : { sortsOfHomes: connected.sortsOfHomes }),
      thermal: result.heating.finalState, operativeTemperature: result.heating.operativeTemperature,
      humidity: result.moisture.endpoint.humidity, effectiveHeatingAuthorized: result.effectiveHeating.authorized,
      restartHeatingTarget: result.relaunch.target, undersizing: result.undersizing };
    accumulate(monthly[month - 1], row); accumulate(annual, row);
    recordEnergyHour(trace, hourly, row, weatherHour.temperature, result.heating, connected,
      airWater?.(connected, result.effectiveHeating.authorized), result.otherGroups);
    previous = result.nextState;
  }
  return { calculationBasis: 'CONDITIONAL_PHYSICAL_TH_C_FINAL_ENERGY' as const, unit: 'Wh' as const,
    ...(sequence.exteriorBaseTemperatureProvenance === undefined ? {} : { exteriorBaseTemperatureProvenance: sequence.exteriorBaseTemperatureProvenance }),
    ...(sequence.heatingEmitterTypologyProvenance === undefined ? {} : { heatingEmitterTypologyProvenance: sequence.heatingEmitterTypologyProvenance }),
    ...(sequence.outdoorLawConventionalProvenance === undefined ? {} : { outdoorLawConventionalProvenance: sequence.outdoorLawConventionalProvenance }),
    ...(sequence.screeningProvenance === undefined ? {} : { screeningProvenance: sequence.screeningProvenance }),
    ...(sequence.heatedPipeLengthProvenance === undefined ? {} : { heatedPipeLengthProvenance: sequence.heatedPipeLengthProvenance }),
    topology: 'SHARED_HP_HYDRONIC_INDIRECT_ECS' as const,
    scope: 'SELECTED_PHYSICAL_REGULATORY_POSTS_EXCLUDING_MOBILIER' as const,
    regulatoryCoolingForfait: { status: 'NOT_APPLIED' as const, source: 'Annexe III §13.3',
      reason: 'DH-dependent annual postprocessing remains separate; this physical sum is not complete regulatory Cef.' },
    conditionalOrigin: { ...input.initialCheckpoint.origin },
    bayOpeningConvention: 'engineering:AMB-055:temperature-only-memory-carry' as const,
    weather: { ...input.weather.provenance, scenario: 'Th-BC' as const, coldWaterTemperatureSource: 'EXPLICIT_HOURLY' as const },
    heatingScenarioTail: globalThis.structuredClone(input.heatingScenarioTail), finalLookaheads,
    installedUses: { ...input.installedUses },
    ...executedCeilingFan(declaredEnsemble ?? input.ceilingFan, cooled !== undefined, annual.ceilingFan),
    ...(photovoltaic === undefined ? {} : { executedPhotovoltaic: executedPhotovoltaic(input.photovoltaic!, photovoltaic, annual) }),
    ...(cooled === undefined ? {} : { executedCooledGroup: executedCooledGroup(cooled.cooling, cooled.coolingGenerator) }),
    executedVentilation: {
      kind: input.system.kind, systemId: input.system.systemId,
      fans: globalThis.structuredClone(input.system.fans),
      ...('otherSystems' in input.system ? { otherSystems: globalThis.structuredClone(input.system.otherSystems) } : {}),
      airInlets: globalThis.structuredClone(input.airInlets),
      ...(input.system.kind === 'ASSESSED_HYGRO_RESIDENTIAL_SINGLE_FLOW_EXTRACTION'
        ? { assessment: globalThis.structuredClone(input.system.extract.assessment),
          assessedYear: globalThis.structuredClone(input.assessedVentilationYear!) } : {}),
    },
    executedSharedSystem: {
      storage: globalThis.structuredClone(input.sharedSystem.storage),
      storageStandingLoss: resolveIndirectHpStandingLoss(input.sharedSystem.storage, SHARED_LABEL),
      secondary: globalThis.structuredClone(input.sharedSystem.secondary),
      ecsEmitter: globalThis.structuredClone(input.sharedSystem.emitter),
      heatPump: globalThis.structuredClone(input.sharedSystem.heatPump),
      ...(input.sharedSystem.heatingBackup === undefined ? {}
        : { heatingBackup: globalThis.structuredClone(input.sharedSystem.heatingBackup) }),
      ...(input.sharedSystem.boilerBackup === undefined ? {} : { boilerBackup: globalThis.structuredClone(input.sharedSystem.boilerBackup) }),
      ...(input.sharedSystem.bufferTank === undefined ? {} : { bufferTank: globalThis.structuredClone(input.sharedSystem.bufferTank) }),
      heatingEmitter: globalThis.structuredClone(input.emitter),
      hydraulic: globalThis.structuredClone(input.hydraulic),
      generationControl: globalThis.structuredClone(input.generationControl),
      chargeExchanger: sequence.chargeExchanger, temperatureConvention: sequence.temperatureConvention,
    },
    hourly, monthly, annual, finalCheckpoint: sequence.checkpoint() };
}

type ResultOf<Year extends (...given: never) => Generator<unknown, unknown, never>> = ReturnType<Year> extends Generator<unknown, infer Result, never> ? Result : never;
export type ResidentialThCAnnualResult = ResultOf<typeof directYear>;
export type ResidentialSharedThCAnnualResult = ResultOf<typeof sharedYear>;
type ResidentialThCAnnualFactory = {
  (input: ResidentialSharedThCAnnualInput, trace?: EnergyTrace): ResidentialSharedThCAnnualResult;
  (input: DirectFamilyThCAnnualInput, trace?: EnergyTrace): ResidentialThCAnnualResult;
};
/** The Th-C year of one group, hour by hour. Every hour it asks for the balance of the air of its zone, and goes on with the answer. */
export function* residentialThCYear(input: DirectFamilyThCAnnualInput | ResidentialSharedThCAnnualInput, trace?: EnergyTrace):
  GroupYear<ResidentialThCAnnualResult | ResidentialSharedThCAnnualResult> {
  try { captureThCSeasonalNetworkConnections(input, 'seasonalNetworkConnections'); }
  catch (error) {
    if (error instanceof ThCSeasonalNetworkInputError)
      throw new ResidentialThCAnnualInputError([error.inputPath], error.message);
    throw error;
  }
  if (input && 'manualLogHeatingInstallation' in input) return yield* directYear(input, trace);
  if (input && 'pelletHeatingInstallation' in input) return yield* directYear(input, trace);
  if (input && 'heatingInstallation' in input) {
      captureOwnedField(input, 'heatingInstallation', 'heatingInstallation');
  }
  if (input && 'sharedGasHeatingInstallation' in input) return yield* directYear(input, trace);
  if (input && 'gasHeatingInstallation' in input) return yield* directYear(captureRadiatorIndependentMode(input, 'cooling'), trace);
  if (input && 'sharedSystem' in input) return yield* sharedYear(input, trace);
  return yield* directYear(input as DirectFamilyThCAnnualInput, trace);
}
/** The year of a group that is alone in its zone. Summarize advisory RC-network violations once per kind for each Th-C year. */
export const simulateResidentialThC = ((input: DirectFamilyThCAnnualInput | ResidentialSharedThCAnnualInput, trace?: EnergyTrace) =>
  withInvariantViolationScope('Th-C annual year', () => yearAlone(residentialThCYear(input, trace)))) as ResidentialThCAnnualFactory;
