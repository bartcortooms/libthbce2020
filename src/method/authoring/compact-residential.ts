import { isPelletComplementaryTopology } from '../simulation/pellet-complementary-heating.js';
import { independentlyCooledFamily, type ComposedFamily, type ComposedRequestOutcome } from './compose-residential-request.js';
import { sameDeclaration } from './residential-evaluation-house.js';
import { authoredCompactGraph } from './compact-composed-house.js';
import { sharedTankWeather } from './compact-shared-tank.js';
import { validStartupTemperature, validateCompactStartup } from './compact-startup.js';
import { productRecord, validatePumpMode } from './compact-pump.js';
import { authorSolarTank, validateSolarHotWater, type CompactSolarHotWater } from './compact-solar-water.js';
import { isRecord, named, positive, nonnegative, rejectUnknownFields, validateCompactInput, serviceNames, type NeedWithExpertReason } from './compact-input.js';
import { THC_HOUSE_STATE_KEYS } from '../composition/installation-graph.js';
import { captureThCSeasonalNetworkConnections, ThCSeasonalNetworkInputError, type ResidentialThCSeasonalNetworkConnections } from '../simulation/thc-seasonal-network-scope.js';
import { isDhCeilingFanEnsemble } from '../core/thermal-model/dh-ceiling-fan-ensemble.js';
import type { ManualLogStoveWithElectricPrincipalComponent, AirToAirHeatPumpComponent, IndependentAirToAirCoolerComponent, InstallationComponent, ReversibleAirToAirHeatPumpComponent, SharedAirWaterHeatPumpComponent, HeatingOnlyAirWaterHeatPumpComponent, ThermodynamicWaterHeaterComponent, VentilationComponent, InstalledCeilingFanComponent, ResidentialHouseDeclarations, ResidentialHouseThCDeclarations } from '../composition/installation-graph.js';
import { captureOwnedField, OwnDataInputError } from '../core/own-data.js';
import { type PreparedHouseAssembly } from './residential-house.js';
import { authorCompactStandaloneGasHotWater, type CompactStandaloneGasHotWaterInput } from './compact-standalone-gas-hot-water.js';
import { authorCompactSharedGasRadiator, type CompactSharedGasRadiatorInput } from './compact-shared-gas-radiator.js';
import { authorCompactManualLog, isCompactManualLog, type CompactManualLogInput } from './compact-manual-log.js';
import { authorCompactPelletComplementary, type CompactPelletComplementaryInput } from './compact-pellet-complementary.js';
import { authorCompactGasRadiator, type CompactGasRadiatorInput } from './compact-gas-radiator.js';
import { type CompactPlanarBridge } from './planar-bridge-authoring.js';
import { resolveFixedSfPeakDuration, FixedSfPeakDurationInputError, type FixedSfPeakDuration, type FixedSfPeakDurationProvenance } from '../core/ventilation/fixed-sf-peak-duration.js';
import { isSourceHeatingEmitterTypology, HeatingEmitterTypologyInputError, type HeatingEmitterTypologyProvenance, type HydronicHeatingHeatPumpDeclaration } from '../core/generation/heating-emitter-typology.js';
import { resolveSharedHeatPump } from '../core/generation/shared-ground-heat-pump.js';
import { groundPumpAssumptions, layoutOfSharedPump, sharedPumpDeclaration, validateGroundCoolingOfHouse, validateGroundPump, type CompactGroundInput } from './compact-ground-pump.js';
import { resolveSiteExteriorBaseTemperature, SiteExteriorBaseTemperatureInputError, type SiteExteriorBaseTemperatureProvenance } from '../core/climate/site-base-temperature.js';
import { UsageType, type Location, type Window, type BuildingBayNoiseExposure } from '../core/building/types.js';
import type { ThermalGroup } from '../core/types.js';
import { type AtticBFactorSelectorInput } from '../core/building/attic-b-factor.js';
import type { UnheatedBufferLossInput } from '../core/building/unheated-buffer-reduction.js';
import { type SlabOnGroundDeclaration, type SlabSoilConductivityProvenance } from '../core/building/slab-soil-conductivity.js';
import { type OpaqueSurfaceColorClass } from '../core/solar/opaque-surface-solar.js';
import { BAHIA_V12_EXTENDED_ROWS } from './bahia-extended-rows.js';
import { authorDeclaredHygro, declaredHygroAssumptions, DECLARED_HYGRO, isDeclaredHygro, refuseDeclaredHygroInlets, validateDeclaredHygro,
  type CompactDeclaredHygroVentilation } from './compact-declared-hygro.js';
import { authorCompactDoubleFlow, validateCompactDoubleFlow, type CompactFixedDoubleFlowVentilation } from './compact-double-flow.js';
import { authorSupplyFlow, isSupplyFlow, SUPPLY_FLOW, supplyFlowAssumptions, validateSupplyFlow, type CompactSupplyFlowVentilation } from './compact-supply-flow.js';
import { authorExtractedAir, extractedAirAssumptions, validateExtractedAir, type CompactExtractedAir } from './compact-extracted-air.js';
import { authorSeveralExtractions, placeSeveralExtractions, severalExtractionAssumptions, severalOf, validateSeveralExtractions,
  type CompactSeveralExtractions } from './compact-several-extractions.js';
import type { DhAssessedHygroExtractionSystem, DhSingleFlowExtractionSystem } from '../core/ventilation/dh-single-flow.js';
import { blowsAirIn, previousSupply } from '../core/ventilation/dh-supply-flow.js';
import { calculateFixedResidentialMouth, type FixedResidentialMouthInput } from '../core/ventilation/residential-installed-mouth.js';
import { classifyGroupLossSurfaces, type InfiltrationScreeningDeclaration, type InfiltrationScreeningProvenance, type InfiltrationPressureHeightBand } from '../core/ventilation/infiltration-calculator.js';
import { deriveResidentialBbioHygieneFlows, type ResidentialDwellingWetRoomInventory } from '../core/ventilation/conventional-ventilation-flows.js';
import { assessNonDuctedAirServedAreaEntries, nonDuctedAirServedAreaSumIssue, type DhSingleJouleEmitterInput, resolveDhSingleHydronicRadiatorEmitter, DH_HEATING_TEMPORAL_CONTROL_KEYS, resolveDhSingleJouleTemporalVariation, type DhTable88Shutoff, type DhPresenceDetection, type DhSingleUnderfloorEmitterInput, type DhSingleHydronicRadiatorEmitterInput, type DhSharedHpHydronicEmitterInput } from '../core/thermal-model/dh-heating-emission.js';
import { validResidualFlow, resolveSiteHeatingCircuit, resolveHeatingOutdoorLawSettings, assertHeatingTable96Applicability, HeatingOutdoorLawInputError, type HeatingOutdoorLawConventionalProvenance, hydronicRadiatorCircuitStrayKeys, type UnderfloorHydraulicCircuitDeclaration, type HydronicRadiatorHydraulicCircuitDeclaration, type SharedHpGroupHydraulicCircuitDeclaration } from '../core/thermal-model/underfloor-hydraulic-hour.js';
import type { HydraulicHeatingGenerationControl } from '../core/generation/hydraulic-heating-temperature.js';
import type { SharedAirWaterHeatPumpDeclaration } from '../core/generation/shared-air-water-heat-pump.js';
import { compactInstalledFans, validateCompactCeilingFan, captureCompactCeilingFanEnsemble, type CapturedCeilingFanEnsemble, type CompactCeilingFan, type CompactCeilingFanEnsemble } from './compact-ceiling-fan.js';
import { DhCeilingFanEnsembleInputError, type DhCeilingFanInstallation } from '../core/thermal-model/dh-ceiling-fan-ensemble.js';
import { authorAirUnitWithHeaters, hasRoomHeaters, roomHeaterPaths, roomHeaterSources, validateAirUnitWithHeaters, type CompactAirUnitAuthored, type CompactAirUnitRooms, type CompactRoomsWithOwnUnits,
  type CompactLivingRoomUnit, type CompactRoomHeaters } from './compact-air-unit-with-heaters.js';
import { validateCompactAirToAirPlacement, type CompactAirToAirTwoStoreyPlacement } from './compact-air-to-air-placement.js';
import { prepareIntegratedTankJouleBackup, type IntegratedTankJouleBackup } from '../core/thermal-model/indirect-tank-joule-backup.js';
import { assessSharedHpJouleHeatingBackup, type SharedHpJouleHeatingBackupDeclaration } from '../core/generation/shared-hp-joule-heating-backup.js';
import type { DirectJouleGenerator } from '../core/generation/direct-joule.js';
import { resolveRadiatorsWithElectricEmission, type DhSharedHpGroupEmitterInput, type PairedJouleTowelEmitterInput,
  type RadiatorsWithElectricEmitterInput } from '../core/thermal-model/dh-heating-emission.js';
import { authorCompactPairedJouleHeating, nativeJouleTemporalControl, requireCompactPairedJouleInitial, type CompactPairedJouleHeating, type CompactPairedJouleInitial, type CompactPairedJouleTemporalControl } from './compact-paired-joule.js';
import { AIR_TO_AIR_ROUTE_LITERALS, AIR_TO_AIR_INSTALLATION, authorCompactAirToAir, validateCompactAirToAir, type CompactAirToAirAuthored, type CompactAirToAirEmitter, type CompactAirToAirHeatPump } from './compact-air-to-air.js';
import type { IndirectHpStorageSystem } from '../core/thermal-model/dh-indirect-hp-storage.js';
import type { DhMiEcsDemandEmitter, FullShareEcsEmitter } from '../core/thermal-model/dh-ecs-demand.js';
import { resolveEcsHeatedPipeLength, type DhDomesticHotWaterDeclaration, type DhStorageSecondaryDistributionDeclaration, type EcsHeatedLengthProvenance } from '../core/thermal-model/dh-domestic-hot-water.js';
import { resolveJouleTankStandingLoss, JouleTankLossInputError, type JouleTankStandingLossProvenance, type DhDirectJouleStorageSystem } from '../core/thermal-model/dh-joule-storage.js';
import type { DhGroupInertiaInput } from '../core/thermal-model/dh-inertia.js';
import { residentialEdition, uses2026Envelope } from '../core/regulatory/residential-edition.js';
import { compactLimits, validateCompactEdition, type CompactLimits } from './compact-edition.js';
import { SharedChargeExchangerInputError, resolveSharedChargeExchanger, indirectHpStorageAmbient } from '../core/thermal-model/dh-indirect-hp-storage.js';
import { prepareResidentialSharedHpConnectedHour } from '../simulation/residential-shared-hp-connected-hour.js';
import { resolveHeatingOnlyAirWaterInstallation, prepareHeatingOnlyAirWaterInstallation, type HeatingOnlyAirWaterInstallationDeclaration, type HeatingOnlyAirWaterRadiatorInstallationDeclaration } from '../simulation/heating-only-air-water-thd-floor-demand-hour.js';
import type { ResidentialSharedHpStorageSystem } from '../simulation/residential-shared-hp-storage-hour.js';
import { AIR_OF_UNHEATED_SPACE, tankPlaceIssue, tankPosition, type TankPlace, type TankSecondaryDeclaration } from '../core/thermal-model/tank-place.js';
import { prepareDirectJouleTankHour, type DhDirectJouleTankSystem, type ElectricTankSystem } from '../simulation/dh-direct-joule-tank-hour.js';
import { prepareThermodynamicWaterHeaterHour, type ThermodynamicWaterHeaterSystem, type ThermodynamicWaterHeaterCondenserCorrection } from '../simulation/thermodynamic-water-heater-tank-hour.js';
import type { StandingLossDeclaration, ThermodynamicWaterHeaterStorageSystem } from '../core/thermal-model/dh-indirect-hp-storage.js';
import type { ThermodynamicWaterHeaterGenerator } from '../core/generation/ecs-only-air-heat-pump.js';
import type { AirWaterHeatPumpEcsConventionalProduct, AirWaterHeatPumpEcsMeasuredPivotProduct, EcsOperatingLimits } from '../core/generation/air-water-ecs-matrix.js';
import type { IdleRatioInput } from '../core/generation/heating-thermodynamic-matrix.js';
import { IDCET_IDLE_RATIO_PAIRS, idcetIdleRatioIssue } from '../core/generation/ecs-only-air-heat-pump.js';
import { CET_FAMILY_STRUCTURE, CET_METHOD_CONVENTIONS } from './reference-installations.js';
import { validateCompactPhotovoltaic, withCompactGraphPhotovoltaic, type CompactPhotovoltaic, type CompactPhotovoltaicProvenance } from './compact-photovoltaic.js';
import { assessAirToAirCoolingDeclaration, type AirToAirCoolingGenerator } from '../core/generation/air-to-air-cooling.js';
import { assessThCCoolingEmitter, type ThCSingleAirCoolingEmitterInput } from '../core/thermal-model/thc-cooling-emission.js';
import type { ThCCoolingProgramming, ThCHeatingProgrammingDeclaration } from '../simulation/thc-hourly-controls.js';
import type { ResidentialHouseRequest, ResidentialEvaluationWeather, ResidentialCepAssembledEnvelope2026, ResidentialBuildingDeclaration, ResidentialComposedEvaluationRequest, ResidentialEquipment, ResidentialEquipmentService } from './residential-evaluation-types.js';
import { celsius, celsiusToKelvin, cubicMeters, cubicMetersPerHour, kilogramsPerKilogram, kilogramsPerCubicMeter, meters, wattHours, watts, type WattsPerKelvin } from '../utils/units.js';
import {
  captureCompactEnvelope, buildCompactEnvelope, compactShab, compactMainRooms,
  HP_INSTALLATION, HEATING_ONLY_INSTALLATION, OVERHANG_OPAQUE_WALL_DISPOSITION,
} from './compact-envelope.js';
export { OVERHANG_OPAQUE_WALL_DISPOSITION } from './compact-envelope.js';

type FourFacades = 'NORTH' | 'EAST' | 'SOUTH' | 'WEST';
type Basis = 'ACTUAL_DECLARATION' | 'REFERENCE_EQUIPMENT';
type WindowType = Pick<Window, 'uValue' | 'assembledSolarFactors' | 'bareLight' | 'revealNearMask' |
  'aouvMaxFraction' | 'openingType' | 'pmType' | 'pmAirPassageClass' | 'gpmControl' |
  'gpmClockType' | 'gpmDaySchedule' | 'gpmAutoController' | 'pmDetecPres' | 'pmStoreIsExterior' |
  'pmMotorized' | 'uValueWithPM' | 'protectedAssembledSolarFactors' | 'protectedLightTransmission' |
  'manualVenetianOptics' | 'manualVenetianOpticsThC' | 'manualVenetianOpticsThD'> & {
  hasSecondPM: false; source: string; basis: Basis;
};
type Site = Location & { timeZone: number };
type RemoveOwner<T, K extends PropertyKey> = T extends unknown ? Omit<T, Extract<keyof T, K>> : never;
export type HpTechnical = {
  heating: RemoveOwner<SharedAirWaterHeatPumpDeclaration['heating'], 'generatorId' | 'generationId' | 'groupId' | 'service'>;
  ecs: SharedAirWaterHeatPumpDeclaration['ecs'];
  source: string; basis: Basis;
};
/** REQ-094: complete caller tank-element geometry/control; identities and the admitted Rdim1 belong to the adapter. */
export type CompactSharedTankBackup = Omit<IntegratedTankJouleBackup, 'kind' | 'generatorId' | 'identicalGenerators'>;
type TankOwnerKeys = 'assemblyId' | 'tankId' | 'groupId' | 'generationId' | 'generatorId';
type TankTechnical = RemoveOwner<Extract<IndirectHpStorageSystem, { productionType: 0 }>, TankOwnerKeys> |
  (RemoveOwner<Extract<IndirectHpStorageSystem, { kind: 'INDIRECT_SHARED_HP_ECS_TANK_WITH_INTEGRATED_JOULE' }>, TankOwnerKeys | 'backup'> & { backup: CompactSharedTankBackup });
type SecondaryTechnical = Omit<DhStorageSecondaryDistributionDeclaration, 'groupId' | 'networkId' | 'storageAssemblyId'>;
type TankSecondaryTechnical = Omit<TankSecondaryDeclaration, 'groupId' | 'networkId' | 'storageAssemblyId'>;
type EcsEmitterTechnical = Omit<FullShareEcsEmitter, 'emitterId' | 'groupId' | 'generationId' | 'secondaryNetworkId' | 'groupArea' | 'usage'>;
type HydraulicTechnical = Omit<UnderfloorHydraulicCircuitDeclaration, 'groupId' | 'groupCircuitId' | 'intergroupId' | 'generationId'>;
type FloorEmitterTechnical = Pick<DhSingleUnderfloorEmitterInput, 'floorInertia' | 'ceilingBand' | 'temporalControl'> &
  { internalResistanceM2KPerW: number;
    /**
     * Two storeys only (refused on one, and on the direct-Joule family): the integrated ground slab is the
     * group's sole heating emitter, with no emitter on the upper storey. ✅ Annexe III §8.1.3.1.8 (A 18182)
     * Rats = served useful area / A_gr, and Eqs 796–797 (A 18176–18199) Rat_eff = Rat_em / Σ Rat_em, so a
     * sole emitter has Rat_eff = 1 for any Rats ≤ 1; the engine's `servedAreaRatio: 1` stands for Rat_eff,
     * not Rats. Engine limit: one underfloor emitter per group, so upper-storey heated floors are not modelled.
     */
    storeyPlacement?: 'GROUND_SLAB_ONLY' };
export interface CompactOrdinaryRoofSlope {
  construction: 'ORDINARY_DECLARED_ASSEMBLED'; uValue: number;
  colorClass: OpaqueSurfaceColorClass; source: string;
}
export type CompactLostAtticDeclaration = { id: string; source: string; solarized: false; dhwHeatRejection: 0 } & (
  { method?: 'DEFAULT_TABLE'; selector: Omit<AtticBFactorSelectorInput, 'buildingId' | 'atticId'>; losses?: never } |
  { method: 'EXPLICIT_LOSSES'; losses: UnheatedBufferLossInput; selector?: never }
);
type CompactRoofChoice =
  | { roofBoundary: { kind: 'LOST_ATTIC' };
      ceiling: { uValue: number; source: string };
      attic: CompactLostAtticDeclaration;
      roof?: never }
  | { roofBoundary: { kind: 'EXTERIOR_FLAT_ROOF' };
      roof: { construction: 'ORDINARY_DECLARED_ASSEMBLED'; uValue: number;
        colorClass: OpaqueSurfaceColorClass; source: string };
      ceiling?: never; attic?: never }
  | { roofBoundary: { kind: 'OCCUPIED_GABLE' };
      roof: { slopes: [CompactOrdinaryRoofSlope, CompactOrdinaryRoofSlope];
        construction?: never; uValue?: never; colorClass?: never; source?: never };
      ceiling?: never; attic?: never };
/**
 * REQ-028/033/041. Declare one equivalent head per bay with an overhang.
 * ✅ Annexe IV §3.3.2.3.2 and §3.3.3.2.2 (Th-Bat 29 April 2026 printed pp. 205, 221): a vertical bay
 * with « débords latéraux et/ou surplombs » is described once, by « masques proches verticaux et
 * horizontaux équivalents », « englobant l'impact du tableau des baies » (Sw, §3.3.2.3.2) and
 * « englobant l'impact du contour des baies » (TL, §3.3.3.2.2), with Fbati = 1; Tableaux 39/52
 * « avec surplombs » give Friv = 1. The text gives no rule turning a depth or a reveal into the
 * equivalent, so d_hm and d_hp are caller inputs; h_p and l_p are the bay's own height and width
 * (Annexe III Tableau 2 hp_b/lp_b), taken from the type's product-TLw integration geometry.
 */
export interface CompactEquivalentHeadBay {
  /** Index into `envelope.windows`. */
  windowIndex: number;
  /**
   * AMB-095. From the outer face of the wall to the glazing, metres, positive. The library then puts the reveal in the masks,
   * and the depths below run from the outer face of the wall. Without it they are used as they are.
   */
  revealDepthM?: number;
  /** d_hm: equivalent head depth (Annexe III Tableau 2), metres, positive. */
  headDepthM: number;
  /** d_hp: distance between the bay head and the equivalent head, metres, nonnegative (AMB-043). */
  headClearanceM: number;
  /** Equivalent lateral masks: none, or the reveal cheeks as zero-gap vertical fins. */
  cheeks: 'NONE' | { leftDepthM: number; rightDepthM: number };
  /** The type's c/e Sw were assembled on the « avec surplombs » rows (Fbati = Friv = 1). */
  swBasis: 'AVEC_SURPLOMBS';
  /**
   * REQ-071. This field is required only for a bay type with a shutter or roller blind.
   * ✅ Annexe IV Formules 177/179 (A4:5452/5471) and 212/213 (A4:6020–6021) apply to the protected part the
   * same Fbati (§3.3.2.3.2 A4:5652–5664; §3.3.3.2.2 A4:6155–6167, « englobant l'impact du contour ») and
   * Friv (Tableau 39 A4:5945 / Tableau 52 A4:6391, « … et/ou avec protection mobile extérieure en place
   * et/ou avec surplombs … ») as to the bare part: on an overhang bay both are 1, so the type's
   * protectedAssembledSolarFactors.c/.e are the product S^C/E_ws1..3 and its protectedLightTransmission is
   * {TL_ws, TL_ws_dif}. A protected triple assembled for a no-overhang type may carry the solar contour Fbati
   * (Tableaux 29/30; 1 only when d_pext < 5 cm or Ks > 25, §3.3.2.3.2 A4:5670), and a protected light pair the
   * light contour Fbati (Tableaux 44/45; 1 only when e < 5 cm, §3.3.3.2.2 A4:6130); either would then count
   * the contour twice.
   */
  protectedBasis?: 'AVEC_SURPLOMBS';
}
export type CompactExternalShading =
  | { kind: 'NO_EXTERNAL_MASKS'; source: string }
  | { kind: 'EQUIVALENT_HEAD_MASKS'; source: string; bays: CompactEquivalentHeadBay[] };
type CompactEnvelope = CompactRoofChoice & {
  externalShading: CompactExternalShading;
  wall: { uValue: number; colorClass: OpaqueSurfaceColorClass; source: string };
  slab: Omit<SlabOnGroundDeclaration, 'area' | 'perimeter' | 'surfaceConditions' | 'insulation'> &
    { insulation: { kind: 'CONTINUOUS' }; source: string;
      /**
       * REQ-079. Direct Joule, air/air and shared-pump radiator systems require
       * an ordinary continuous slab (Table 62 downward films). Integrated
       * underfloor heating uses upward films and excludes this option.
       */
      physicalElection?: { kind: 'ORDINARY_NON_INTEGRATED_UNHEATED_CONTINUOUS_SLAB'; source: string } };
  windowTypes: Record<string, WindowType>;
  windows: Array<{ facade: FourFacades; typeId: string; areaM2: number }>;
  bridges: Array<{ psiValue: number; lengthM: number; sfC: number; sfE: number; source: string } | CompactPlanarBridge>;
  /**
   * REQ-085, two storeys only: the intermediate-floor/exterior-wall junction bridge. The caller declares its
   * per-junction Ψ (Annexe IV A4 470, « le coefficient de transmission linéique du pont thermique de liaison
   * entre un plancher intermédiaire et un mur »), the independent Sf-c/e and the source; the length is the
   * interior perimeter (A4 7890). §1.4.2's mean Ψ9 (A4 456, Eq. 2) coincides with it only for a single
   * uniform junction. Refused on a one-storey house.
   */
  intermediateFloorJunction?: CompactIntermediateFloorJunction;
};
export interface CompactIntermediateFloorJunction {
  /** Ψ of the junction, W/(m·K), nonnegative, caller-declared (no default). */
  psiValue: number;
  /** Simplified Sf-c and Sf-e of the junction, each in [0, 1]. */
  sfC: number; sfE: number;
  source: string;
}
/**
 * One storey of a two-storey compact house: its interior height, slab face to slab face (Annexe IV §1.3.5,
 * A4 401). Interior fittings follow A4 421: a « faux plafond, plancher technique » is included when the
 * wall's thermal resistance is kept in the fitted part, « Sinon la dimension intérieure doit s'arrêter au
 * niveau des aménagements ».
 */
export interface CompactStoreyLevel { interiorHeightM: number }
type CompactGeometryCommon = { basis: 'ACTUAL_DECLARATION' | 'REFERENCE_HOUSE'; source: string;
  widthM: number; depthM: number; shabM2: number; floorAboveGroundM: number; mainRooms: number };
/** One storey: `heightM` is the interior height of the single level. */
export interface CompactOneStoreyGeometry extends CompactGeometryCommon {
  kind?: never; storeys: 1; heightM: number;
  levels?: never; intermediateFloor?: never;
  /** Required by residential Th-B; validated/forwarded when declared, never inferred from heightM. */
  pressureHeightBand?: CompactTwoStoreyGeometry['pressureHeightBand'];
}
/**
 * REQ-085. One heated group covers a ground floor and a full upper storey of equal interior footprint.
 * `levels` are [ground floor, upper storey]; the intermediate floor's thickness enters h_zone only.
 * `pressureHeightBand` is the caller's Tableau 23 h_moy band (REQ-023: never inferred from h_zone).
 */
export interface CompactTwoStoreyGeometry extends CompactGeometryCommon {
  kind?: never; storeys: 2;
  levels: [CompactStoreyLevel, CompactStoreyLevel];
  intermediateFloor: { thicknessM: number };
  pressureHeightBand: { band: InfiltrationPressureHeightBand; source: string };
  heightM?: never;
}
/** Fully heated centred gable, actual interior boundary; SHAB and rooms stay floor declarations. */
export interface CompactOccupiedGableGeometry extends Omit<CompactGeometryCommon, 'shabM2' | 'mainRooms'> {
  kind: 'OCCUPIED_GABLE'; storeys: 2;
  ridgeAxis: 'NORTH_SOUTH' | 'EAST_WEST';
  ground: { interiorHeightM: number; shabM2: number; mainRooms: number; source: string };
  upper: { eavesHeightM: number; ridgeHeightM: number; shabM2: number; mainRooms: number; source: string };
  intermediateFloor: { thicknessM: number };
  pressureHeightBand: { band: InfiltrationPressureHeightBand; source: string };
  shabM2?: never; mainRooms?: never; heightM?: never; levels?: never;
}
/** One actual heated gable level; no fictitious ground or intermediate floor. */
export interface CompactOneLevelOccupiedGableGeometry extends Omit<CompactGeometryCommon, 'shabM2' | 'mainRooms'> {
  kind: 'OCCUPIED_GABLE'; storeys: 1; ridgeAxis: 'NORTH_SOUTH' | 'EAST_WEST';
  level: { eavesHeightM: number; ridgeHeightM: number; shabM2: number; mainRooms: number; source: string };
  pressureHeightBand: { band: InfiltrationPressureHeightBand; source: string };
  ground?: never; upper?: never; intermediateFloor?: never; shabM2?: never; mainRooms?: never; heightM?: never; levels?: never;
}
export type CompactGeometry = CompactOneStoreyGeometry | CompactTwoStoreyGeometry | CompactOccupiedGableGeometry | CompactOneLevelOccupiedGableGeometry;
type CompactInitialCommon = {
  hourZeroConvention: { kind: 'EMPTY_SHUTTER_HISTORY_HEATING_AUTHORIZED'; source: string };
  bayOpeningRatio: number;
  thC: { airC: number; resolutionC: number; massC: number; operativeC: number;
    humidityKgPerKg: number; origin: string; previousSupplyDensityKgPerM3?: number };
  thDStartupSeeds: Array<{ airC: number; resolutionC: number; massC: number; humidityKgPerKg: number; previousSupplyDensityKgPerM3?: number }>;
  bbioMassC: number;
  heatingScenarioTail: { selectors: Array<-1 | 0 | 1>; source: string };
};

interface CompactResidentialCommonInput<G extends CompactGeometry = CompactGeometry> {
  /** Explicit Table90 connection choice for all generations serving this one group, including ECS-only owners. */
  seasonalNetworkConnections: ResidentialThCSeasonalNetworkConnections;
  /** One actual manual DAY fan on an admitted family; mode eligibility is separate and omission preserves absence. */
  ceilingFan?: CompactCeilingFan;
  /** Fans in several rooms, by day, by night or both, wherever `ceilingFan` is admitted (AMB-106). Never beside `ceilingFan`. */
  ceilingFanEnsemble?: CompactCeilingFanEnsemble;
  id: string;
  permitDepositDate: string;
  scenario: { kind: 'ACTUAL'; id: string } | { kind: 'REFERENCE_EQUIPMENT'; id: string;
    actualEquipment: ResidentialEquipment;
    deviations: Array<{ service: ResidentialEquipmentService; reason: string }> };
  /** Physical compilation supplied by the house authoring seam before envelope/products are assembled. */
  physicalHouse?: PreparedHouseAssembly;
  /** Physical rectangle preset (interior dimensions) and its storeys. SHAB is a separate regulatory input. */
  geometry: G;
  site: Site;
  noiseZone: BuildingBayNoiseExposure;
  windExposure: InfiltrationScreeningDeclaration;
  openingStackHeight: NonNullable<ThermalGroup['openingStackHeight']>;
  q4PaSurf: number;
  /**
   * `levelBasis: 'WORST_LEVEL'` is required on two storeys and refused on one: the declared values are those
   * of the level with the lowest daily inertia class (Annexe IV Th-I « Retenir … la classe d'inertie du niveau
   * le plus défavorisé »). It is an election, not an engine input, and is not forwarded.
   */
  inertia: Omit<DhGroupInertiaInput, 'area'> & { daily: { inertiaClass: number }; levelBasis?: 'WORST_LEVEL' };
  envelope: CompactEnvelope;
  /** REQ-086/087. One optional photovoltaic field and inverter. Omission selects no local production. */
  photovoltaic?: CompactPhotovoltaic;
  /** Opt in to same-part raw Bbio, Cep, Cep,nr and DH maxima. */
  limits?: CompactLimits;
}

/** CCFAT GS14V §4.22 assessed equivalent, actual EH/C21/B21/W13 installation. */
export interface CompactAssessedHygroVentilation {
  kind: 'ASSESSED_HYGRO_B_F4';
  profile: 'BAHIA_V12_HYGRO_B_F4_1BATH_1WC_PREMIUM_MW';
  optionalElectrofilter: 'ABSENT';
  wetRoomInventory: ResidentialDwellingWetRoomInventory;
  basis: Basis;
  certification: 'CERTIFIED_HYGRO_COVERED_BY_ASSESSMENT'; certificationReference: string;
  installedCompositionReference: string; applicabilityReference: string;
  controlReference: string; fanBaseW: number; fanPeakW: number; fanPowerReference: string;
  /** ✅ §6.2 Table59: actual installed network class, independent of mouth/product assessment. */
  leakageClass: DhAssessedHygroExtractionSystem['extract']['leakageClass'];
  ducts: DhAssessedHygroExtractionSystem['extract']['ducts'];
}

/** ✅ ATec14.5/17-2266_V12 Table31a p54/Table31b p55; Table17 p29 selects Cdep2.
 * PDF SHA256 e1f60795f1c9128fc0f89baa4873f792fd5c683c980ba52d2b85544e532ba967.
 * Table21 p45 fixes actual mouths; raw peak is §6.2.3.1.1 Qtemp plus actual hygiene,
 * not a Table31a cell. Smea/r=1 uses the delivered CCFAT GS14V rev03 §4.22 equivalent.
 * Wet counts: combined baths, separate baths, other wet rooms, separate WCs.
 * Three Table31b extensions stand here, the others in bahia-extended-rows.ts (AMB-132): F5 +B21/+W13 gives Q+10.8/Smea−6.2;
 * F6/F7 +W13 gives Q+5.4/Smea−3.3, Cdep unchanged. No arbitrary extra-room generator.
 */
const BAHIA_V12_HYGRO_ROWS = {
  BAHIA_V12_HYGRO_B_F2_1BATHWC_PREMIUM_MW: { mainRooms: 2, wetCounts: [1, 0, 0, 0],
    mouths: ['C36', 'BW21'], equivalentFlow: 39.6, cdep2: 1.06, smea: 52.3, peak: 120 },
  BAHIA_V12_HYGRO_B_F2_1BATH_1WC_PREMIUM_MW: { mainRooms: 2, wetCounts: [0, 1, 0, 1],
    mouths: ['C36', 'B21', 'W13'], equivalentFlow: 40, cdep2: 1.12, smea: 51.4, peak: 135 },
  BAHIA_V12_HYGRO_B_F3_1BATHWC_PREMIUM_MW: { mainRooms: 3, wetCounts: [1, 0, 0, 0],
    mouths: ['C21', 'BW21'], equivalentFlow: 56.8, cdep2: 1.05, smea: 72.2, peak: 165 },
  BAHIA_V12_HYGRO_B_F3_1BATH_1WC_PREMIUM_MW: { mainRooms: 3, wetCounts: [0, 1, 0, 1],
    mouths: ['C21', 'B21', 'W13'], equivalentFlow: 57.9, cdep2: 1.09, smea: 71, peak: 195 },
  BAHIA_V12_HYGRO_B_F4_1BATHWC_PREMIUM_MW: { mainRooms: 4, wetCounts: [1, 0, 0, 0],
    mouths: ['C21', 'BW21'], equivalentFlow: 60.2, cdep2: 1.04, smea: 102.3, peak: 165 },
  BAHIA_V12_HYGRO_B_F4_1BATH_1WC_PREMIUM_MW: { mainRooms: 4, wetCounts: [0, 1, 0, 1],
    mouths: ['C21', 'B21', 'W13'], equivalentFlow: 61, cdep2: 1.09, smea: 101.1, peak: 195 },
  BAHIA_V12_HYGRO_B_F5_1BATHWC_PREMIUM_MW: { mainRooms: 5, wetCounts: [1, 0, 0, 0],
    mouths: ['C21', 'BW21'], equivalentFlow: 62.9, cdep2: 1.04, smea: 131.2, peak: 165 },
  BAHIA_V12_HYGRO_B_F5_1BATH_1WC_PREMIUM_MW: { mainRooms: 5, wetCounts: [0, 1, 0, 1],
    mouths: ['C21', 'B21', 'W13'], equivalentFlow: 63.7, cdep2: 1.08, smea: 129.5, peak: 195 },
  BAHIA_V12_HYGRO_B_F6_1BATH_1WC_1SDE_PREMIUM_MW: { mainRooms: 6, wetCounts: [0, 1, 1, 1],
    mouths: ['C21', 'B21', 'W13', 'B23'], equivalentFlow: 99.7, cdep2: 1.06, smea: 151.2, peak: 210 },
  BAHIA_V12_HYGRO_B_F6_2BATHWC_PREMIUM_MW: { mainRooms: 6, wetCounts: [2, 0, 0, 0],
    mouths: ['C21', 'BW22', 'BW22'], equivalentFlow: 116.1, cdep2: 1.05, smea: 143.5, peak: 235 },
  BAHIA_V12_HYGRO_B_F6_1BATHWC_1BATH_1WC_PREMIUM_MW: { mainRooms: 6, wetCounts: [1, 1, 0, 1],
    mouths: ['C21', 'BW22', 'B21', 'W13'], equivalentFlow: 99.6, cdep2: 1.07, smea: 152.2, peak: 245 },
  BAHIA_V12_HYGRO_B_F6_2BATH_1WC_PREMIUM_MW: { mainRooms: 6, wetCounts: [0, 2, 0, 1],
    mouths: ['C21', 'B21', 'B23', 'W13'], equivalentFlow: 99.3, cdep2: 1.07, smea: 152.6, peak: 225 },
  BAHIA_V12_HYGRO_B_F7_2BATHWC_PREMIUM_MW: { mainRooms: 7, wetCounts: [2, 0, 0, 0],
    mouths: ['C21', 'BW22', 'BW22'], equivalentFlow: 118.6, cdep2: 1.04, smea: 172.9, peak: 235 },
  BAHIA_V12_HYGRO_B_F7_1BATHWC_1BATH_1WC_PREMIUM_MW: { mainRooms: 7, wetCounts: [1, 1, 0, 1],
    mouths: ['C21', 'BW22', 'B21', 'W13'], equivalentFlow: 102.2, cdep2: 1.07, smea: 182.6, peak: 245 },
  BAHIA_V12_HYGRO_B_F7_2BATH_1WC_PREMIUM_MW: { mainRooms: 7, wetCounts: [0, 2, 0, 1],
    mouths: ['C21', 'B21', 'B23', 'W13'], equivalentFlow: 101.9, cdep2: 1.07, smea: 183, peak: 225 },
  BAHIA_V12_HYGRO_B_F5_2BATH_2WC_PREMIUM_MW: { mainRooms: 5, wetCounts: [0, 2, 0, 2],
    mouths: ['C21', 'B21', 'B21', 'W13', 'W13'], equivalentFlow: 74.5, cdep2: 1.08, smea: 123.3, peak: 255 },
  BAHIA_V12_HYGRO_B_F6_2BATH_2WC_PREMIUM_MW: { mainRooms: 6, wetCounts: [0, 2, 0, 2],
    mouths: ['C21', 'B21', 'B23', 'W13', 'W13'], equivalentFlow: 104.7, cdep2: 1.07, smea: 149.3, peak: 255 },
  BAHIA_V12_HYGRO_B_F7_2BATH_2WC_PREMIUM_MW: { mainRooms: 7, wetCounts: [0, 2, 0, 2],
    mouths: ['C21', 'B21', 'B23', 'W13', 'W13'], equivalentFlow: 107.3, cdep2: 1.07, smea: 179.7, peak: 255 },
  ...BAHIA_V12_EXTENDED_ROWS,
} as const;
export type CompactBahiaV12HygroProfile = keyof typeof BAHIA_V12_HYGRO_ROWS;
type BahiaV12HygroRow = (typeof BAHIA_V12_HYGRO_ROWS)[CompactBahiaV12HygroProfile];
/** Actual non-shower room classification; a supplied SHOWER use remains precisely unsupported. */
export type CompactBahiaV12SdeDeclaration = {
  actualUse: 'OTHER' | 'SHOWER'; classificationReference: string;
  hasWaterPoint: boolean; hasDrain: boolean; extractionInstalled: boolean; onlyWaterHeater: boolean;
  /** A caller claim cannot positively admit an unevidenced shower/SdE assessment. */
  assessmentEligibility?: { kind: 'FORMALLY_ASSESSED_SHOWER_SDE'; source: string };
} & ({ category: 'OTHER_WATER_POINT_OR_DRAIN' | 'LAUNDRY' | 'DRYING'; priorVentilation?: never } |
  { category: 'CELLAR'; priorVentilation: 'VENTILATED' | 'UNVENTILATED' });
interface CompactBahiaV12HygroCommon extends Omit<CompactAssessedHygroVentilation, 'kind' | 'profile'> {
  kind: 'ASSESSED_HYGRO_B_BAHIA_V12';
  control: { kind: 'INDEPENDENT_TIMED_KITCHEN_AND_WC'; source: string };
  composition: { extractor: 'EasyHOME HYGRO COMPACT Premium MW';
    mouths: readonly ('C36' | 'C21' | 'B21' | 'B23' | 'W13' | 'BW21' | 'BW22')[];
    livingRoomEhCount: 1; actualBedroomCount: number; bedroomEhCount: number };
}
/** Closed actual assessment configurations; electrofilter, inventory and physical operands stay explicit. */
export type CompactBahiaV12HygroVentilation = CompactBahiaV12HygroCommon & (
  { profile: Exclude<CompactBahiaV12HygroProfile, 'BAHIA_V12_HYGRO_B_F6_1BATH_1WC_1SDE_PREMIUM_MW'>; sde?: never } |
  { profile: 'BAHIA_V12_HYGRO_B_F6_1BATH_1WC_1SDE_PREMIUM_MW'; sde: CompactBahiaV12SdeDeclaration });
/** REQ-093: one optional heating-only Joule element; adapter owns identities and cascade literals. */
export type CompactSharedHeatingBackup = Pick<SharedHpJouleHeatingBackupDeclaration,
  'nominalPowerW' | 'heatingPriority' | 'source' | 'basis'>;
export interface CompactSharedHeatPumpInstallation {
  kind: 'SHARED_AIR_WATER_HP_UNDERFLOOR_INDIRECT_TANK';
  hp: HpTechnical; tank: TankTechnical & { source: string; basis: Basis };
  secondary: SecondaryTechnical; ecsEmitter: EcsEmitterTechnical;
  floorEmitter: FloorEmitterTechnical; hydraulic: HydraulicTechnical;
  heatingBackup?: CompactSharedHeatingBackup;
  /** Separate mono-service split with its own generation. The shared pump only heats the home and water. */
  cooling?: CompactIndependentAirConditioner;
  generationControl: HydraulicHeatingGenerationControl;
  heatingProgramming: ThCHeatingProgrammingDeclaration;
  unheatedBufferFactor: number;
  source: string;
}
/** Shared outdoor-air/water HP, integrated underfloor slab, indirect tank, independently selected ventilation. */
export interface CompactSharedHeatPumpInput<G extends CompactGeometry = CompactGeometry>
  extends CompactResidentialCommonInput<G> {
  ventilation: CompactVentilation;
  installation: CompactSharedHeatPumpInstallation;
  initial: CompactInitialCommon & { operatingWaterC: number };
}

/** `servedAreaRatio` is the share of the floor area this emitter heats; the radiators heat the rest. */
export type CompactElectricEmitterBesideRadiators = Pick<RadiatorsWithElectricEmitterInput['electric'],
  'convectionCategory' | 'spatialClass' | 'ceilingBand' | 'temporalControl' | 'servedAreaRatio'> &
  { nominalPowerW: number; source: string; basis: Basis };

/** REQ-096. Radiator installations require their own explicit discriminator. */
export interface CompactSharedRadiatorInstallation extends Omit<CompactSharedHeatPumpInstallation,
  'kind' | 'floorEmitter' | 'hydraulic'> {
  kind: 'SHARED_AIR_WATER_HP_RADIATOR_INDIRECT_TANK';
  radiatorEmitter: Pick<DhSingleHydronicRadiatorEmitterInput, 'spatialClass' | 'ceilingBand' | 'temporalControl'> &
    { source: string; basis: Basis };
  /** AMB-089: one electric emitter in the rooms without a radiator, with a Joule generator of its own. Omit it when there is none. */
  electricEmitter?: CompactElectricEmitterBesideRadiators;
  hydraulic: Omit<HydronicRadiatorHydraulicCircuitDeclaration, 'groupId' | 'groupCircuitId' | 'intergroupId' | 'generationId'>;
  floorEmitter?: never;
}
export interface CompactSharedRadiatorInput<G extends CompactGeometry = CompactGeometry>
  extends CompactResidentialCommonInput<G> {
  ventilation: CompactVentilation;
  installation: CompactSharedRadiatorInstallation;
  initial: CompactInitialCommon & { operatingWaterC: number };
}
type CompactSharedHydronicInput = CompactSharedHeatPumpInput | CompactSharedRadiatorInput;

/** Fixed-rate single-flow extraction from caller product/installation data; no assessed hygro flow. */
export interface CompactFixedSingleFlowVentilation {
  kind: 'FIXED_SINGLE_FLOW';
  /** Actual dwelling wet rooms: the conventional Bbio hygiene flow's source inventory. */
  wetRoomInventory: ResidentialDwellingWetRoomInventory;
  basis: Basis;
  productReference: string;
  extract: { baseFlowM3PerHour: number; peakFlowM3PerHour: number;
    overrun: FixedResidentialMouthInput['overrun']; leakageClass: FixedResidentialMouthInput['leakageClass'];
    ducts: FixedResidentialMouthInput['ducts']; flowReference: string };
  fans: { baseW: number; peakW: number; peakHoursPerWeek: FixedSfPeakDuration; reference: string };
  inlets: { kind: 'FIXED_EXTERIOR'; moduleM3PerHour: number; reverseFlowFactor: number; reference: string };
}
/** Ventilation is selected independently of the heating and hot-water systems. */
export type CompactSingleFlowVentilation = CompactFixedSingleFlowVentilation | CompactAssessedHygroVentilation | CompactBahiaV12HygroVentilation |
  CompactDeclaredHygroVentilation;
export type CompactVentilation = CompactSingleFlowVentilation | CompactFixedDoubleFlowVentilation | CompactSeveralExtractions | CompactSupplyFlowVentilation;
type CompactDirectJouleGeneratorTechnical = { nominalPowerW: number; source: string };
type CompactDirectJouleConvectionCategory = Exclude<DhSingleJouleEmitterInput['convectionCategory'],
  'FLOOR_OR_LOW_TEMPERATURE_RADIANT'>;
type CompactJouleTankDeclaration<T = DhDirectJouleStorageSystem> = T extends DhDirectJouleStorageSystem
  ? Omit<T, 'kind' | 'tankId' | 'groupId' | 'generationId'> & { source: string; basis: Basis } : never;
export type CompactDirectJouleHotWater =
  | { kind: 'INSTANTANEOUS'; generator: CompactDirectJouleGeneratorTechnical;
      distribution: Omit<DhDomesticHotWaterDeclaration, 'kind' | 'groupId'>;
      tank?: never; secondary?: never; controller?: never }
  | { kind: 'STORAGE'; generator: CompactDirectJouleGeneratorTechnical;
      secondary: TankSecondaryTechnical;
      tank: CompactJouleTankDeclaration;
      controller: ElectricTankSystem['controller'];
      location: ElectricTankSystem['location']; backup: ElectricTankSystem['backup'];
      distribution?: never }
  | CompactThermodynamicWaterHeater;
/**
 * REQ-080–082. IdCET outputs for a non-ducted water heater on outdoor air or on extracted ventilation air
 * (§9.22.3.5 « Les sorties d'IdCET et les entrées de Th-BCE », A:47409–47535).
 * The COP and Pabs pivot, identified with the tank UA_s, is at 45 °C water with outdoor air at 7 °C (Figure 126) or
 * extracted air at 20 °C (Figure 127).
 * Confirm the air source and ducting (Eqs. 1405, 1442). IdCET sets Fonc_compr = 2
 * (A:47518–47519). This installation has one unit per house (Rdim = 1).
 */
export interface CompactThermodynamicWaterHeaterGenerator {
  /** EXTRACT_AIR takes the heat from the extracted ventilation air (AMB-171). It needs `extractedAir`. */
  upstreamSource: 'EXTERIOR_AIR' | 'EXTRACT_AIR';
  extractedAir?: CompactExtractedAir;
  /** With extracted air: the machine adds no fan power to that of the ventilation (AMB-175). */
  ducting: 'NON_DUCTED';
  performance: AirWaterHeatPumpEcsMeasuredPivotProduct['performance'];
  /**
   * Lim_θ of the installed product (the IdCET test run's « 0 » is an identification condition, not an input).
   * With extracted air `minimumOutdoorAirC` is the lowest temperature of that air.
   */
  limits: EcsOperatingLimits;
  /** Taux from the test's I_aux (§9.22.3.5.1–2, A:47413–47470): SOURCE_DEFAULT (0,02), or the pivot's status with ratio 0. */
  idleRatio: IdleRatioInput;
  /** i_hivernal by meaning; only year-round operation is admitted for a type 0 tank without backup. */
  seasonalOperation: 'ALL_YEAR';
  source: string; basis: Basis;
}
/**
 * IdCET includes the tank UA_s in its triplet (« De fait, la valeur de UA_S est
 * certifiée », A:47106–47110). Declare the CERTIFIED or JUSTIFIED loss coefficient.
 * The domestic hot-water tank has an integrated condenser. It stands where the water heater stands.
 */
export interface CompactThermodynamicWaterHeaterTank {
  volume: ThermodynamicWaterHeaterStorageSystem['volume'];
  maximumTemperature: ThermodynamicWaterHeaterStorageSystem['maximumTemperature'];
  condenser: { relativeHeight: number };
  standingLossStatus: 'CERTIFIED' | 'JUSTIFIED';
  standingLossCoefficient: WattsPerKelvin;
  source: string; basis: Basis;
}
/**
 * IdCET water heater with a separate tank assembly for hot water.
 * CET_METHOD_CONVENTIONS supplies the thermostat hysteresis (δθbase = 2 °C,
 * Eq. 2262), Fonc_compr and the AMB-063 condenser correction.
 */
export interface CompactMeasuredThermodynamicWaterHeater {
  kind: 'HEAT_PUMP_STORAGE';
  /** Select NONE when no element is installed. Otherwise declare the complete type 1 backup. */
  location: TankPlace; backup: 'NONE' | CompactSharedTankBackup;
  secondary: TankSecondaryTechnical;
  generator: CompactThermodynamicWaterHeaterGenerator;
  tank: CompactThermodynamicWaterHeaterTank;
  /** z_base of the thermostat and the base programming; the IdCET test run's values are hints only. */
  controller: Pick<ThermodynamicWaterHeaterStorageSystem['controller'], 'baseSensorZone' | 'programming'>;
  distribution?: never;
}
/** REQ-080–082: generic §8.23 ECS pivot; actual compressor control is not inferred from IdCET. */
export interface CompactGenericThermodynamicWaterHeaterGenerator
  extends Omit<CompactThermodynamicWaterHeaterGenerator, 'performance'> {
  performance: AirWaterHeatPumpEcsConventionalProduct['performance'];
  compressorControl: 'ON_OFF';
  /** Generic §8.23.3.6.1 idle status is independent of pivot status and IdCET I_aux linkage. */
  idleRatio: IdleRatioInput;
}
export type CompactGenericThermodynamicWaterHeaterTank =
  Omit<CompactThermodynamicWaterHeaterTank, 'standingLossStatus' | 'standingLossCoefficient'> & StandingLossDeclaration;
/** Controller attribution stays at the compact boundary, outside the closed native controller. */
export type CompactGenericThermodynamicWaterHeaterController = ThermodynamicWaterHeaterStorageSystem['controller'] & {
  source: string; basis: Basis;
};
export interface CompactGenericThermodynamicWaterHeater
  extends Omit<CompactMeasuredThermodynamicWaterHeater, 'generator' | 'tank' | 'controller'> {
  generator: CompactGenericThermodynamicWaterHeaterGenerator;
  tank: CompactGenericThermodynamicWaterHeaterTank;
  controller: CompactGenericThermodynamicWaterHeaterController;
  condenserCorrection: ThermodynamicWaterHeaterCondenserCorrection;
}
export type CompactThermodynamicWaterHeater = CompactMeasuredThermodynamicWaterHeater | CompactGenericThermodynamicWaterHeater;
function isGenericCompactCet(input: CompactThermodynamicWaterHeater): input is CompactGenericThermodynamicWaterHeater {
  return input.generator.performance.kind === 'SOURCE_DEFAULT_COP' || input.generator.performance.kind === 'DECLARED_COP';
}
/** REQ-088/089: distinct full-share mono-service cooler; every technical operand is caller-declared. */
type CompactCoolerProduct<T = AirToAirCoolingGenerator> = T extends AirToAirCoolingGenerator
  ? Omit<T, 'generatorId' | 'generationId' | 'groupId'> : never;
export interface CompactIndependentAirConditioner {
  generator: CompactCoolerProduct;
  emitter: ThCSingleAirCoolingEmitterInput;
  programming: ThCCoolingProgramming;
  source: string;
  basis: Basis;
}
export interface CompactDirectJouleInstallation {
  kind: 'DIRECT_JOULE';
  source: string;
  basis: Basis;
  cooling?: CompactIndependentAirConditioner;
  /** REQ-097: omission preserves the original single emitter; selection requires the complete ordinary/towel pair. */
  pairedHeating?: CompactPairedJouleHeating;
  /**
   * REQ-104: single emission takes the original Table 87 shutoff string or a SOURCE_DEFAULT / CERTIFIED (≥ 0.2 K) /
   * JUSTIFIED (+0.5 K) status; paired emission requires the status record.
   */
  emitter: Pick<DhSingleJouleEmitterInput, 'ceilingBand'> & {
    temporalControl: DhTable88Shutoff | CompactPairedJouleTemporalControl;
    convectionCategory: CompactDirectJouleConvectionCategory;
    /** Annexe III §8.1.3.1.2 class A (heated floor) is refused with the unheated-slab election. */
    spatialClass: Exclude<DhSingleJouleEmitterInput['spatialClass'], 'A'>;
    /** AMB-183: heating that follows the presence of people in every room. Left out, there is none. */
    presenceDetection?: DhPresenceDetection; source: string };
  heatingGenerator: CompactDirectJouleGeneratorTechnical;
  heatingProgramming: ThCHeatingProgrammingDeclaration;
  ecsEmitter: EcsEmitterTechnical;
  domesticHotWater: CompactDirectJouleHotWater | CompactSolarHotWater;
}
/** Direct-Joule emitters, separate hot water, independently selected ventilation, elected non-integrated slab. */
export interface CompactDirectJouleInput<G extends CompactGeometry = CompactGeometry>
  extends CompactResidentialCommonInput<G> {
  ventilation: CompactVentilation;
  installation: CompactDirectJouleInstallation;
  initial: CompactInitialCommon & { operatingWaterC?: never; pairedJouleHeating?: CompactPairedJouleInitial };
}
/**
 * Non-ducted air/air heat pump with separate hot water, independent ventilation
 * and a non-integrated slab. An optional heatPump.cooling record declares
 * a reversible pump whose indoor units cool the whole house.
 */
export interface CompactAirToAirInstallation {
  kind: typeof AIR_TO_AIR_INSTALLATION;
  source: string;
  basis: Basis;
  heatPump: CompactAirToAirHeatPump;
  /** REQ-088/089: a separately owned mono cooler beside the heating-only machine. */
  cooling?: CompactIndependentAirConditioner;
  emitter: CompactAirToAirEmitter;
  rooms?: never;
  electricHeaters?: never;
  heatingProgramming: ThCHeatingProgrammingDeclaration;
  ecsEmitter: EcsEmitterTechnical;
  domesticHotWater: CompactDirectJouleHotWater;
}
/** AMB-110 to AMB-115: one air unit in the living room, or one in every main room, and electric heaters in the rooms that no unit heats alone. */
export interface CompactAirUnitWithHeatersInstallation extends Omit<CompactAirToAirInstallation, 'emitter' | 'rooms' | 'electricHeaters'> {
  emitter: CompactLivingRoomUnit;
  rooms: CompactAirUnitRooms | CompactRoomsWithOwnUnits;
  electricHeaters: CompactRoomHeaters;
}
export interface CompactAirToAirInput<G extends CompactGeometry = CompactGeometry>
  extends CompactResidentialCommonInput<G> {
  ventilation: CompactVentilation;
  installation: CompactAirToAirInstallation | CompactAirUnitWithHeatersInstallation;
  initial: CompactInitialCommon & { operatingWaterC?: never };
}
/** REQ-098: keep the native heating performance/compressor union; no double-service ECS operands. */
export type CompactHeatingOnlyAirWaterGenerator = RemoveOwner<HydronicHeatingHeatPumpDeclaration,
  'generatorId' | 'generationId' | 'groupId' | 'service'> & { source: string; basis: Basis };
export interface CompactHeatingOnlyAirWaterInstallation {
  kind: 'HEATING_ONLY_AIR_WATER_HP_UNDERFLOOR_SEPARATE_CET';
  heatingGenerator: CompactHeatingOnlyAirWaterGenerator;
  floorEmitter: FloorEmitterTechnical;
  hydraulic: HydraulicTechnical;
  generationControl: HydraulicHeatingGenerationControl;
  heatingProgramming: ThCHeatingProgrammingDeclaration;
  unheatedBufferFactor: number;
  ecsEmitter: EcsEmitterTechnical;
  /** Annexe III §9.14.3.1.1, Table 291. Explicit base alone or base with integrated Joule backup. */
  domesticHotWater: CompactThermodynamicWaterHeater;
  source: string;
  basis: Basis;
}
/** REQ-098: actual independent mode predecessors; no finite heating-machine state in Th-D. */
export interface CompactHeatingOnlyAirWaterInitial {
  thC: { remainingEnergyWh: number; undersizedHours: 0; operatingWaterC: number;
    recoveredHydraulicHeatWh: { convective: number; radiative: number }; source: string };
  thD: { recoveredHydraulicHeatWh: { convective: number; radiative: number }; source: string };
}
export interface CompactHeatingOnlyAirWaterInput<G extends CompactGeometry = CompactGeometry>
  extends CompactResidentialCommonInput<G> {
  ventilation: CompactFixedSingleFlowVentilation | CompactSeveralExtractions;
  ceilingFan?: never;
  installation: CompactHeatingOnlyAirWaterInstallation;
  initial: CompactInitialCommon & { heating: CompactHeatingOnlyAirWaterInitial; operatingWaterC?: never; pairedJouleHeating?: never };
}
/** REQ-096/098: wall radiators use the whole declared network, never an integrated floor. */
interface CompactHeatingOnlyRadiatorInstallationCommon extends Omit<CompactHeatingOnlyAirWaterInstallation,
  'kind' | 'floorEmitter' | 'hydraulic' | 'domesticHotWater'> {
  /** REQ-093. The heating generation owns the four-field electric backup declaration. */
  heatingBackup?: CompactSharedHeatingBackup;
  /** Independently owned mono-service DX split; the radiator machine remains heating-only. */
  cooling?: CompactIndependentAirConditioner;
  radiatorEmitter: CompactSharedRadiatorInstallation['radiatorEmitter'];
  hydraulic: CompactSharedRadiatorInstallation['hydraulic'];
  floorEmitter?: never;
}
export interface CompactHeatingOnlyRadiatorStorageInstallation extends CompactHeatingOnlyRadiatorInstallationCommon {
  kind: 'HEATING_ONLY_AIR_WATER_HP_RADIATORS_SEPARATE_ELECTRIC_STORAGE';
  domesticHotWater: Extract<CompactDirectJouleHotWater, { kind: 'STORAGE' }>;
}
export interface CompactHeatingOnlyRadiatorCetInstallation extends CompactHeatingOnlyRadiatorInstallationCommon {
  kind: 'HEATING_ONLY_AIR_WATER_HP_RADIATORS_SEPARATE_CET';
  domesticHotWater: CompactThermodynamicWaterHeater;
}
interface CompactHeatingOnlyRadiatorInputCommon<G extends CompactGeometry> extends CompactResidentialCommonInput<G> {
  ventilation: CompactVentilation;
  ceilingFan?: CompactCeilingFan;
  initial: CompactInitialCommon & { heating: CompactHeatingOnlyAirWaterInitial; operatingWaterC?: never; pairedJouleHeating?: never };
}
export interface CompactHeatingOnlyRadiatorStorageInput<G extends CompactGeometry = CompactGeometry>
  extends CompactHeatingOnlyRadiatorInputCommon<G> {
  installation: CompactHeatingOnlyRadiatorStorageInstallation;
}
export interface CompactHeatingOnlyRadiatorCetInput<G extends CompactGeometry = CompactGeometry>
  extends CompactHeatingOnlyRadiatorInputCommon<G> {
  installation: CompactHeatingOnlyRadiatorCetInstallation;
}
export type CompactHeatingOnlyRadiatorInput = CompactHeatingOnlyRadiatorStorageInput | CompactHeatingOnlyRadiatorCetInput;
export type CompactResidentialConstructionInput = CompactSharedHeatPumpInput | CompactSharedRadiatorInput | CompactDirectJouleInput | CompactAirToAirInput | CompactHeatingOnlyAirWaterInput | CompactHeatingOnlyRadiatorInput;

/** Caller assumptions refer to fields on the assembled request. */
export interface CompactCallerAssumptions {
  assumptions?: ResidentialHouseRequest['assumptions'];
}
/** What the assembly works with. A house with a ground-source heat pump is brought into this form first. */
export type CompactAssembledInput = (CompactResidentialConstructionInput | CompactStandaloneGasHotWaterInput | CompactSharedGasRadiatorInput | CompactGasRadiatorInput | CompactPelletComplementaryInput | CompactManualLogInput) & CompactCallerAssumptions;
export type CompactResidentialInput = CompactAssembledInput | (CompactGroundInput & CompactCallerAssumptions);

export interface CompactResidentialProvenance {
  kind: 'COMPACT_RECTANGLE_HEATING_ONLY_AIR_WATER_RADIATORS_SEPARATE_STORAGE' | 'COMPACT_RECTANGLE_HEATING_ONLY_AIR_WATER_RADIATORS_SEPARATE_CET' | 'PHYSICAL_HOUSE_SINGLE_GROUP' | 'COMPACT_RECTANGLE_STANDALONE_GAS_ECS' | 'COMPACT_RECTANGLE_SHARED_GAS_CONDENSING_RADIATORS' | 'COMPACT_RECTANGLE_PELLET_COMPLEMENTARY_ELECTRIC' | 'COMPACT_RECTANGLE_MANUAL_LOG_PRINCIPAL_ELECTRIC' | 'COMPACT_RECTANGLE_GAS_CONDENSING_RADIATORS' | 'COMPACT_RECTANGLE_HEATING_ONLY_AIR_WATER_SEPARATE_CET' | 'COMPACT_RECTANGLE_OCCUPIED_GABLE' | 'COMPACT_RECTANGLE_OCCUPIED_GABLE_DIRECT_JOULE' |
    'COMPACT_RECTANGLE_OCCUPIED_GABLE_AIR_TO_AIR' | 'COMPACT_RECTANGLE_ONE_STOREY_LOST_ATTIC' | 'COMPACT_RECTANGLE_ONE_STOREY_EXTERIOR_FLAT_ROOF' |
    'COMPACT_RECTANGLE_ONE_STOREY_LOST_ATTIC_DIRECT_JOULE' |
    'COMPACT_RECTANGLE_ONE_STOREY_EXTERIOR_FLAT_ROOF_DIRECT_JOULE' |
    'COMPACT_RECTANGLE_TWO_STOREY_LOST_ATTIC' | 'COMPACT_RECTANGLE_TWO_STOREY_EXTERIOR_FLAT_ROOF' |
    'COMPACT_RECTANGLE_TWO_STOREY_LOST_ATTIC_DIRECT_JOULE' |
    'COMPACT_RECTANGLE_TWO_STOREY_EXTERIOR_FLAT_ROOF_DIRECT_JOULE' |
    'COMPACT_RECTANGLE_ONE_STOREY_LOST_ATTIC_AIR_TO_AIR' | 'COMPACT_RECTANGLE_ONE_STOREY_EXTERIOR_FLAT_ROOF_AIR_TO_AIR' |
    'COMPACT_RECTANGLE_TWO_STOREY_LOST_ATTIC_AIR_TO_AIR' | 'COMPACT_RECTANGLE_TWO_STOREY_EXTERIOR_FLAT_ROOF_AIR_TO_AIR';
  sourceDerivations: Array<{ inputPath: string; outputPath: string; rule: string }>;
  actualDeclarations: string[];
  referenceHouse: string[];
  referenceEquipment: string[];
  callerConventions: string[];
  /**
   * Present only on two storeys: values this route fixes where the text defines none (REQ-085 group volume).
   * They are not caller inputs, so they are kept apart from `callerConventions`.
   */
  routeConventions?: string[];
  /** CET conventions with their source references and authority for HEAT_PUMP_STORAGE. */
  methodConventions?: ReadonlyArray<{ outputPaths: readonly string[]; election: string; anchors: readonly string[];
    authority: 'REGULATORY_TEXT' | 'ENGINEERING_ASSUMPTION' }>;
  /** Photovoltaic field and inverter IDs, selected statuses and their sources. */
  photovoltaic?: CompactPhotovoltaicProvenance;
  /** Present only for the explicit single-mouth Table57 duration election. */
  fixedSfPeakDuration?: FixedSfPeakDurationProvenance;
  /** Conventions and source references for the air/air machine and its indoor units. */
  airToAirConventions?: CompactAirToAirAuthored['conventions'];
  /** Present only with two-storey air/air: exact caller floor/area/unit association, not a second thermal state. */
  airToAirPlacement?: CompactAirToAirTwoStoreyPlacement;
  /** Equivalent head masks identify affected bays and their engineering assumption. */
  externalShading?: { kind: 'EQUIVALENT_HEAD_MASKS'; engineeringAssumptions: ['AMB-043'];
    opaqueWallDisposition: typeof OVERHANG_OPAQUE_WALL_DISPOSITION;
    bays: Array<{ windowIndex: number; outputPath: string;
      physicalInstallation: 'overhang' | 'lateral-and-overhang' }> };
}
type CompactRoofDerived = { roofKind: 'LOST_ATTIC'; atticB: number } |
  { roofKind: 'EXTERIOR_FLAT_ROOF'; atticB?: never } |
  { roofKind: 'OCCUPIED_GABLE'; atticB?: never; slopeAreaM2: number; inclinationDegrees: number;
    slopeFacades: [FourFacades, FourFacades] };
/** REQ-085. Derived dimensions for a two-storey house. */
export interface CompactTwoStoreyDerived {
  /** Σ interior storey heights, or ground + eaves for occupied gables; intermediate-floor band excluded. */
  wallHeightM: number;
  /** Gable-only triangular rise above the equal eaves; wallHeightM is ground + eaves. */
  gableRiseM?: number;
  /** Gross interior facet areas before openings; occupied gable ends include their triangular faces. */
  grossWallAreasM2: Record<FourFacades, number>;
  /** Physical heated-air volume; includes the triangular roof prism on occupied gables (route convention). */
  volumeM3: number;
  /** Intermediate-floor junction length: the interior perimeter (Annexe IV A4 7890). */
  intermediateFloorJunctionLengthM: number;
  /** A:4384 lowest to highest point of the heated zone, intermediate floor included. */
  hZoneM: number;
}
export type CompactAuthoringRefusalCode = 'MISSING_FACT' | 'INVALID_GEOMETRY' | 'INVALID_DECLARATION' |
  'CONFLICTING_DECLARATION' | 'UNSUPPORTED_TOPOLOGY' | 'SOURCE_STATUS_REQUIRED' | 'ASSEMBLY_DECLARATION_REFUSED';
export interface CompactAuthoringReason { inputPath: string; message: string; code?: CompactAuthoringRefusalCode; componentId?: string }

/** A serializable house and installation graph, or refusals addressed to the caller's input fields. */
export type CompactResidentialResult =
  | { status: 'authored'; request: CompactComposedRequest; provenance: CompactResidentialProvenance; derived: CompactResidentialDerived }
  | { status: 'invalid'; reasons: CompactAuthoringReason[] };
/** Both annual modes share the installation graph. */
export type CompactComposedRequest = ResidentialComposedEvaluationRequest & { dh?: never; thc?: never };
/** Specialized heating families return a graph and their derivations. */
export type CompactNativeFamilyResult =
  | { status: 'authored'; graph: ComposedRequestOutcome; provenance: CompactResidentialProvenance; derived: CompactResidentialDerived }
  | { status: 'invalid'; reasons: CompactAuthoringReason[] };
/** The house's derived values of an authored compact request, on either route. */
export type CompactResidentialDerived = { soilConductivityProvenance?: SlabSoilConductivityProvenance; heatingEmitterTypologyProvenance?: HeatingEmitterTypologyProvenance; screeningProvenance?: InfiltrationScreeningProvenance; outdoorLawConventionalProvenance?: HeatingOutdoorLawConventionalProvenance; exteriorBaseTemperatureProvenance?: SiteExteriorBaseTemperatureProvenance; heatedPipeLengthProvenance?: EcsHeatedLengthProvenance; footprintM2: number; perimeterM: number; slabUe: number; bbioHygieneFlowM3PerHour: number } &
        { assessedFlowM3PerHour?: number; assessedPeakM3PerHour?: number; assessedBaseM3PerHour?: number } &
        ({ slabElection?: never } |
         { slabElection: 'ORDINARY_NON_INTEGRATED_UNHEATED_CONTINUOUS_SLAB';
           domesticHotWater: CompactDirectJouleHotWater['kind'] | CompactSolarHotWater['kind'];
           /** On air/air installations the heatPump.cooling record selects reversible operation. */
           airToAir?: 'HEATING_ONLY' | 'REVERSIBLE_COOLING' }) &
        CompactRoofDerived & { twoStorey?: CompactTwoStoreyDerived };

const isBasis = (value: unknown) => value === 'ACTUAL_DECLARATION' || value === 'REFERENCE_EQUIPMENT';
/**
 * ✅ Guide RE2020 (16 May 2025, lines 1661–1674): « Un bâtiment qui n'est ni de catégorie 2, ni de catégorie 3 est de
 * catégorie 1 ». A house is never category 3 (« local situé dans une zone à usage de bureaux »), and category 2 needs a
 * cooled local on an H2d/H3 site below 400 m with BR2/BR3 bays; a cooled house on such a site must declare
 * limits.maxima (refused otherwise), so without maxima the Cep category is derived as 1, never assumed.
 */
const CEP_CATEGORY_WITHOUT_MAXIMA = 1 as const;
const CEP_CATEGORY_DERIVATION = 'Guide RE2020 lines 1661–1674: neither category 2 (a cooled house on an H2d/H3 site below ' +
  '400 m with BR2/BR3 bays, which must declare limits.maxima) nor category 3 (offices only), so category 1';
const selectedEquipment: ResidentialEquipment = { heating: 'HEAT_PUMP_DOUBLE_SERVICE',
  domesticHotWater: 'HEAT_PUMP_DOUBLE_SERVICE', ventilation: 'HYGRO_SINGLE_FLOW',
  cooling: 'NONE', ceilingFans: 'NONE' };
const directJouleEquipment = (hotWater: CompactDirectJouleHotWater['kind'] | CompactSolarHotWater['kind']): ResidentialEquipment => ({
  heating: 'DIRECT_JOULE', ventilation: 'FIXED_SINGLE_FLOW',
  // The public labels of the three admitted hot-water installations (HEAT_PUMP_STORAGE: the separate CET, REQ-080–082).
  domesticHotWater: hotWater === 'SOLAR_STORAGE' ? 'SOLAR_STORAGE' : hotWater === 'STORAGE' ? 'DIRECT_JOULE_STORAGE'
    : hotWater === 'HEAT_PUMP_STORAGE' ? 'HEAT_PUMP_STORAGE' : 'INSTANTANEOUS_JOULE',
  cooling: 'NONE', ceilingFans: 'NONE' });
/** REQ-083/090. Both variants use a heat pump. Only the reversible variant provides cooling. */
const airToAirEquipment = (hotWater: CompactDirectJouleHotWater['kind'], cooled: boolean): ResidentialEquipment => ({
  ...directJouleEquipment(hotWater), heating: 'HEAT_PUMP', cooling: cooled ? 'REVERSIBLE_AIR_TO_AIR_HP_COOLING' : 'NONE' });
const assessmentId = 'BAHIA-14.5/17-2266_V12-HYGRO_B-F4-1SdB-1WC-PREMIUM_MW';
const HEATING_ONLY_RADIATOR_STORAGE = 'HEATING_ONLY_AIR_WATER_HP_RADIATORS_SEPARATE_ELECTRIC_STORAGE';
const HEATING_ONLY_RADIATOR_CET = 'HEATING_ONLY_AIR_WATER_HP_RADIATORS_SEPARATE_CET';
function isHeatingOnlyInstallationKind(kind: unknown): boolean {
  return kind === HEATING_ONLY_INSTALLATION || kind === HEATING_ONLY_RADIATOR_STORAGE || kind === HEATING_ONLY_RADIATOR_CET;
}
function isCompactHeatingOnlyRadiator(input: CompactResidentialConstructionInput): input is CompactHeatingOnlyRadiatorInput {
  return input?.installation?.kind === HEATING_ONLY_RADIATOR_STORAGE || input?.installation?.kind === HEATING_ONLY_RADIATOR_CET;
}
function isCompactHeatingOnlyAirWater(input: CompactResidentialConstructionInput): input is CompactHeatingOnlyAirWaterInput {
  return input?.installation?.kind === HEATING_ONLY_INSTALLATION;
}
const RADIATOR_INSTALLATION = 'SHARED_AIR_WATER_HP_RADIATOR_INDIRECT_TANK';
const HP_VENTILATION = 'ASSESSED_HYGRO_B_F4';

const BAHIA_VENTILATION = 'ASSESSED_HYGRO_B_BAHIA_V12';
function isCompactAssessedHygro(v: CompactVentilation): v is CompactAssessedHygroVentilation | CompactBahiaV12HygroVentilation {
  return v.kind === HP_VENTILATION || v.kind === BAHIA_VENTILATION;
}
function compactBahiaRow(profile: unknown): BahiaV12HygroRow | undefined {
  if (typeof profile !== 'string' || !Object.hasOwn(BAHIA_V12_HYGRO_ROWS, profile)) return undefined;
  return BAHIA_V12_HYGRO_ROWS[profile as CompactBahiaV12HygroProfile];
}
/** REQ-061: source-complete closed rows; no implicit control, room category or installed fan power. */
function validateCompactBahiaHygro(input: CompactResidentialConstructionInput,
  need: (condition: boolean, inputPath: string, message: string) => void): void {
  const v = input?.ventilation;
  if (v?.kind !== BAHIA_VENTILATION) return;
  need(isRecord(v), 'ventilation', 'Declare one BAHIA ventilation record, not an array or scalar.');
  if (!isRecord(v)) return;
  const closed = (value: Record<string, unknown>, keys: readonly string[], path: string) => {
    for (const key of Object.keys(value)) need(keys.includes(key), `${path}.${key}`, 'Unknown closed BAHIA declaration field; no operand is ignored.');
  };
  closed(v, ['kind', 'profile', 'optionalElectrofilter', 'wetRoomInventory', 'basis', 'certification',
    'certificationReference', 'installedCompositionReference', 'applicabilityReference', 'controlReference',
    'fanBaseW', 'fanPeakW', 'fanPowerReference', 'leakageClass', 'ducts',
    'control', 'composition', 'sde'], 'ventilation');
  const row = compactBahiaRow(v.profile);
  need(row !== undefined, 'ventilation.profile', 'Select one of the sourced BAHIA V12 Hygro B Premium MW configurations (docs/ventilation.md). For another layout, declare the values of its evaluation with the kind ASSESSED_HYGRO.');
  if (row !== undefined) {
    need(compactMainRooms(input?.geometry) === row.mainRooms, 'geometry.mainRooms', 'Actual main-room count must match the selected assessment profile.');
    const inventory = v.wetRoomInventory;
    need(isRecord(inventory), 'ventilation.wetRoomInventory', 'Declare every actual wet-room count, including explicit zero.');
    if (isRecord(inventory)) {
      const keys = ['numberOfMainRooms', 'numberOfBathroomsWithWc', 'numberOfBathroomsWithoutWc', 'numberOfOtherWetRooms', 'numberOfSeparateWcs'];
      closed(inventory, keys, 'ventilation.wetRoomInventory');
      const expected = [row.mainRooms, ...row.wetCounts];
      keys.forEach((key, index) => need(Number.isInteger(inventory[key]) && inventory[key] === expected[index],
        `ventilation.wetRoomInventory.${key}`, 'Declare the actual integer count required by this profile; a shower cannot be relabelled as another wet room.'));
    }
  }
  need(v.optionalElectrofilter === 'ABSENT', 'ventilation.optionalElectrofilter', 'Explicitly select the assessed no-electrofilter extractor.');
  need(v.certification === 'CERTIFIED_HYGRO_COVERED_BY_ASSESSMENT' && named(v.certificationReference),
    'ventilation.certificationReference', 'Declare actual assessment-covered component certification and its attributable evidence.');
  for (const field of ['installedCompositionReference', 'applicabilityReference', 'controlReference',
    'fanPowerReference'] as const)
    need(named(v[field]), `ventilation.${field}`, 'An attributable actual installation or honestly elected reference basis is required.');
  for (const field of ['fanBaseW', 'fanPeakW'] as const)
    need(positive(v[field]), `ventilation.${field}`, 'Declare a finite positive physical operand; no fan curve extrapolation or nominal-power split is supplied.');
  need(isRecord(v.ducts), 'ventilation.ducts', 'Declare the actual duct/leakage route and required native reception evidence.');
  need(['A', 'B', 'C', 'DEFAULT'].includes(v.leakageClass), 'ventilation.leakageClass',
    'Declare the installed Table59 network class A, B, C or explicitly elect DEFAULT; BAHIA certification does not choose it.');
  need(isBasis(v.basis), 'ventilation.basis', 'Elect actual or reference equipment explicitly; neither election automatically certifies an installation.');
  need(isRecord(v.control), 'ventilation.control', 'Declare the actual independent timed kitchen/WC control arrangement.');
  if (isRecord(v.control)) {
    closed(v.control, ['kind', 'source'], 'ventilation.control');
    need(v.control.kind === 'INDEPENDENT_TIMED_KITCHEN_AND_WC' && named(v.control.source), 'ventilation.control',
      'This closed source scope elects independent timed controls and Table57 Dugd7; linked controls require another attributed rule.');
  }
  need(isRecord(v.composition), 'ventilation.composition', 'Declare the actual extractor, mouths and living-room/bedroom EH arrangement.');
  if (isRecord(v.composition)) {
    const c = v.composition;
    closed(c, ['extractor', 'mouths', 'livingRoomEhCount', 'actualBedroomCount', 'bedroomEhCount'], 'ventilation.composition');
    need(c.extractor === 'EasyHOME HYGRO COMPACT Premium MW', 'ventilation.composition.extractor', 'Select the exact Table17 Cdep2 extractor.');
    need(c.livingRoomEhCount === 1, 'ventilation.composition.livingRoomEhCount', 'Table21 requires one actual living-room EH inlet; additional doubled-EH F2 is outside this scope.');
    need(typeof c.actualBedroomCount === 'number' && Number.isInteger(c.actualBedroomCount) && c.actualBedroomCount >= 0, 'ventilation.composition.actualBedroomCount',
      'Declare actual bedroom count from the installation/layout reference; do not infer it from floor area or F-number.');
    if (row !== undefined) need(typeof c.actualBedroomCount === 'number' && c.actualBedroomCount + 1 <= row.mainRooms, 'ventilation.composition.actualBedroomCount',
      'Declared bedrooms plus the required actual living room cannot exceed the selected profile main-room count; bedroom count remains caller-authored.');
    need(Number.isInteger(c.bedroomEhCount) && c.bedroomEhCount === c.actualBedroomCount, 'ventilation.composition.bedroomEhCount',
      'Table21 requires one actual EH per declared actual bedroom.');
    need(Array.isArray(c.mouths) && c.mouths.every(mouth => typeof mouth === 'string'), 'ventilation.composition.mouths', 'Declare every actual installed mouth, preserving multiplicity.');
    if (row !== undefined && Array.isArray(c.mouths) && c.mouths.every(mouth => typeof mouth === 'string')) {
      const actual = [...c.mouths].sort(), expected = [...row.mouths].sort();
      need(actual.length === expected.length && actual.every((mouth, index) => mouth === expected[index]), 'ventilation.composition.mouths',
        'Actual component multiset must match Table21/31b; kitchen is separate from the maximum four sanitary connections.');
    }
  }
  const special = v.profile === 'BAHIA_V12_HYGRO_B_F6_1BATH_1WC_1SDE_PREMIUM_MW';
  if (!special) { need(v.sde === undefined, 'ventilation.sde', 'SdE classification belongs only to the special F6 assessment row.'); return; }
  const sde = v.sde;
  need(isRecord(sde), 'ventilation.sde', 'The special F6 row requires explicit assessment category and actual sanitary use.');
  if (!isRecord(sde)) return;
  closed(sde, ['category', 'actualUse', 'classificationReference', 'hasWaterPoint', 'hasDrain', 'extractionInstalled',
    'onlyWaterHeater', 'priorVentilation', 'assessmentEligibility'], 'ventilation.sde');
  // ✅ AnnexA.1 p43 excludes salle de bains from SdE. No applicable reviewed positive shower evidence exists.
  need(sde.actualUse === 'OTHER', 'ventilation.sde.actualUse',
    'SHOWER SdE applicability is unsupported without independently reviewed applicable assessment evidence; a caller eligibility/source string does not admit it. Use actual bathroom profiles when applicable.');
  need(sde.assessmentEligibility === undefined, 'ventilation.sde.assessmentEligibility', 'Caller-written shower eligibility cannot unlock this unevidenced source arm.');
  need(named(sde.classificationReference), 'ventilation.sde.classificationReference', 'Attribute the actual AnnexA.1 room classification.');
  for (const field of ['hasWaterPoint', 'hasDrain', 'extractionInstalled', 'onlyWaterHeater'] as const)
    need(typeof sde[field] === 'boolean', `ventilation.sde.${field}`, 'Declare the actual physical predicate explicitly.');
  need(sde.extractionInstalled === true, 'ventilation.sde.extractionInstalled', 'An optional uninstalled cellar extraction cannot be counted as an installed assessed mouth.');
  need(sde.onlyWaterHeater === false, 'ventilation.sde.onlyWaterHeater', 'AnnexA.1 excludes a room equipped exclusively with a water heater.');
  need(['OTHER_WATER_POINT_OR_DRAIN', 'LAUNDRY', 'CELLAR', 'DRYING'].includes(sde.category), 'ventilation.sde.category', 'Select a supported non-shower AnnexA.1 SdE category.');
  if (sde.category === 'OTHER_WATER_POINT_OR_DRAIN') need(sde.hasWaterPoint === true || sde.hasDrain === true,
    'ventilation.sde', 'This AnnexA.1 category requires an actual water point or drain.');
  if (sde.category === 'CELLAR') need(sde.priorVentilation === 'VENTILATED' || sde.priorVentilation === 'UNVENTILATED',
    'ventilation.sde.priorVentilation', 'Declare prior cellar ventilation: previously ventilated requires extraction, previously unventilated permits the explicitly installed election.');
  else need(sde.priorVentilation === undefined, 'ventilation.sde.priorVentilation', 'Prior ventilation is a cellar-specific source predicate.');
}

const NON_INTEGRATED_SLAB = 'ORDINARY_NON_INTEGRATED_UNHEATED_CONTINUOUS_SLAB';
const heatingPrograms = ['FIXED_CLOCK', 'CLOCK_WITH_ROOM_CONTROL', 'OPTIMIZER'];
const jouleConvection = ['AIR_HEATING', 'WALL_RADIANT', 'WALL_OR_CEILING_PANELS', 'CEILING_OR_INFRARED'];

/** REQ-061: the named assessed ventilation profile keeps its exact product/inventory scope. */
function validateAssessedHygroVentilation(input: CompactResidentialConstructionInput & { ventilation: CompactAssessedHygroVentilation },
  need: (condition: boolean, inputPath: string, message: string) => void): void {
  const v = input?.ventilation;
  if (isRecord(v)) for (const key of Object.keys(v)) need(['kind', 'profile', 'optionalElectrofilter', 'wetRoomInventory', 'basis',
    'certification', 'certificationReference', 'installedCompositionReference', 'applicabilityReference', 'controlReference',
    'fanBaseW', 'fanPeakW', 'fanPowerReference', 'leakageClass', 'ducts'].includes(key),
  `ventilation.${key}`, 'Unknown assessed ventilation field; no caller operand is ignored.');
  need(['A', 'B', 'C', 'DEFAULT'].includes(v?.leakageClass), 'ventilation.leakageClass',
    'Declare the installed Table59 network class A, B, C or explicitly elect DEFAULT; BAHIA certification does not choose it.');
  need(compactMainRooms(input?.geometry) === 4, 'geometry.mainRooms',
    'The selected BAHIA V12 F4/1 bathroom/1 WC assessment applies to four main rooms.');
  need(input?.ventilation?.profile === 'BAHIA_V12_HYGRO_B_F4_1BATH_1WC_PREMIUM_MW',
    'ventilation.profile', 'Select the supported assessed Hygro B F4 product configuration.');
  need(input?.ventilation?.optionalElectrofilter === 'ABSENT', 'ventilation.optionalElectrofilter',
    'The selected no-electrofilter fan profile must be explicit.');
  const wetRooms = input?.ventilation?.wetRoomInventory;
  need(wetRooms?.numberOfMainRooms === 4 && wetRooms.numberOfBathroomsWithWc === 0 &&
    wetRooms.numberOfBathroomsWithoutWc === 1 && wetRooms.numberOfOtherWetRooms === 0 &&
    wetRooms.numberOfSeparateWcs === 1, 'ventilation.wetRoomInventory',
  'Declare the exact selected F4 inventory: one bathroom without WC, one separate WC and zero combined/other wet rooms.');
  need(input?.ventilation?.certification === 'CERTIFIED_HYGRO_COVERED_BY_ASSESSMENT' &&
    named(input?.ventilation?.certificationReference), 'ventilation.certificationReference',
    'The caller must explicitly declare assessment-covered component certification and its evidence.');
  for (const field of ['installedCompositionReference', 'applicabilityReference',
    'controlReference', 'fanPowerReference'] as const)
    need(named(input?.ventilation?.[field]), `ventilation.${field}`, 'An attributable reference is required.');
  for (const field of ['fanBaseW', 'fanPeakW'] as const)
    need(positive(input?.ventilation?.[field]), `ventilation.${field}`, 'A sourced positive physical operand is required.');
  need(input?.ventilation?.ducts !== undefined, 'ventilation.ducts', 'Declare the actual duct/leakage route.');
  need(isBasis(input?.ventilation?.basis), 'ventilation.basis', 'Declare actual or reference assessed ventilation equipment.');
}

/** REQ-098. The JSON input requires each operand as an own enumerable property. */
function validateHeatingOnlyAirWaterFamily(input: CompactHeatingOnlyAirWaterInput | CompactHeatingOnlyRadiatorInput,
  need: (condition: boolean, inputPath: string, message: string) => void,
  reasons: Array<{ inputPath: string; message: string }>): void {
  const closed = (value: unknown, path: string, required: readonly string[], optional?: readonly string[]) => {
    need(isRecord(value), path, 'Declare the complete separate heating/CET record.');
    if (!isRecord(value)) return undefined;
    const allowed = optional === undefined ? required : [...required, ...optional];
    for (const key of required) need(Object.hasOwn(value, key), `${path}.${key}`, 'Declare this own field explicitly.');
    for (const key of Reflect.ownKeys(value)) {
      const at = typeof key === 'string' ? `${path}.${key}` : path;
      need(typeof key === 'string' && allowed.includes(key), at, `Unknown separate heating/CET field ${String(key)}.`);
      need(Object.prototype.propertyIsEnumerable.call(value, key), at,
        'Compact declaration fields must be enumerable so JSON transport preserves their meaning.');
    }
    return value;
  };
  const array = (value: unknown, path: string, matrix: boolean): void => {
    need(Array.isArray(value), path, 'Declare an explicit ordered array.');
    if (!Array.isArray(value)) return;
    for (const key of Reflect.ownKeys(value)) if (key !== 'length') need(typeof key === 'string' &&
      /^(0|[1-9][0-9]*)$/.test(key) && Number(key) < value.length &&
      Object.prototype.propertyIsEnumerable.call(value, key), typeof key === 'string' ? `${path}[${key}]` : path,
    'Only own enumerable array coordinates are admitted.');
    for (let index = 0; index < value.length; index++) {
      need(Object.hasOwn(value, index), `${path}[${index}]`, 'Array holes and inherited coordinates are refused.');
      if (matrix) array(value[index], `${path}[${index}]`, false);
    }
  };
  const choice = (value: unknown, path: string): void => {
    if (typeof value === 'object' && value !== null) closed(value, path, ['kind']);
  };
  const radiator = isCompactHeatingOnlyRadiator(input);
  closed(input, 'input', ['id', 'permitDepositDate', 'scenario', 'seasonalNetworkConnections', 'geometry', 'site', 'noiseZone', 'windExposure',
    'openingStackHeight', 'q4PaSurf', 'inertia', 'envelope', 'ventilation', 'installation', 'initial'],
  ['photovoltaic', 'limits', 'physicalHouse', 'assumptions', ...(radiator ? ['ceilingFan', 'ceilingFanEnsemble'] : [])]);
  if (!radiator) need(input.ventilation?.kind === 'FIXED_SINGLE_FLOW', 'ventilation.kind',
    'The existing separate floor/CET arm requires fixed single-flow extraction.');
  const i = closed(input.installation, 'installation', ['kind', 'heatingGenerator', radiator ? 'radiatorEmitter' : 'floorEmitter', 'hydraulic',
    'generationControl', 'heatingProgramming', 'unheatedBufferFactor', 'ecsEmitter', 'domesticHotWater', 'source', 'basis'], radiator ? ['heatingBackup', 'cooling'] : []);
  if (radiator && i?.heatingBackup !== undefined) {
    const backup = closed(i.heatingBackup, 'installation.heatingBackup', ['nominalPowerW', 'heatingPriority', 'source', 'basis']);
    if (backup) {
      closed(backup.heatingPriority, 'installation.heatingBackup.heatingPriority', ['heatPump', 'backup']);
      need(positive(backup.nominalPowerW), 'installation.heatingBackup.nominalPowerW', 'Declare finite positive aggregate backup power in W.');
      need(named(backup.source) && isBasis(backup.basis), 'installation.heatingBackup', 'Attribute the declared backup and basis.');
    }
  }
  if (!i) return;
  if (radiator && isCompactHeatingOnlyRadiator(input)) {
    validateCompactIndependentCooling(input, i.cooling, need, reasons);
    if (input.scenario?.kind === 'REFERENCE_EQUIPMENT') need(input.scenario.actualEquipment?.cooling ===
      (i.cooling === undefined ? 'NONE' : 'INDEPENDENT_COOLING_ONLY'), 'scenario.actualEquipment.cooling',
      'Actual cooling must match the independently declared radiator-house cooler.');
  }
  need(named(i.source) && isBasis(i.basis), 'installation', 'Attribute the actual installation and its basis.');
  need(unitInterval(i.unheatedBufferFactor), 'installation.unheatedBufferFactor', 'Declare the actual finite buffer factor in [0, 1].');
  if (radiator) validateElectedSlab(input, 'heating-only radiators', need);
  else need(input.envelope?.slab?.physicalElection === undefined, 'envelope.slab.physicalElection',
    'The integrated heated floor uses the existing upward-film slab route, not an ordinary unheated-slab election.');
  const product = i.heatingGenerator;
  const hasPerformance = isRecord(product) && Object.hasOwn(product, 'performance');
  const grid = ['airTemperaturesC', 'meanWaterTemperaturesC', 'cop', 'absorbedPowerW', 'performanceStatus'];
  const generator = closed(product, 'installation.heatingGenerator', ['kind', 'identicalMachines', 'idleRatio', 'compressor', 'limits',
    'source', 'basis', ...(hasPerformance ? ['performance'] : grid)]);
  if (generator) {
    need(generator.kind === 'AIR_OUTDOOR_WATER_HEATING', 'installation.heatingGenerator.kind', 'Declare the actual exclusively heating exterior-air/water product.');
    need(named(generator.source) && isBasis(generator.basis), 'installation.heatingGenerator', 'Attribute the heating product and its basis.');
    const perf = generator.performance;
    if (hasPerformance) {
      const kind = isRecord(perf) ? perf.kind : undefined;
      closed(perf, 'installation.heatingGenerator.performance', kind === 'SOURCE_COMPLETE_MEASURED_HEATING'
        ? ['kind', 'downstreamSelectionCount', 'upstreamSelectionCount', ...grid, 'nominalHeatingPowerAt7W', 'measurementProvenance']
        : kind === 'DECLARED_COP' ? ['kind', 'declaredCopPivot', 'absorbedPowerPivotW', 'nominalHeatingPowerAt7W']
          : ['kind', 'absorbedPowerPivotW', 'nominalHeatingPowerAt7W']);
      if (isRecord(perf) && kind === 'SOURCE_COMPLETE_MEASURED_HEATING') {
        closed(perf.measurementProvenance, 'installation.heatingGenerator.performance.measurementProvenance', ['source', 'basis']);
        for (const key of grid) array(perf[key], `installation.heatingGenerator.performance.${key}`, !key.endsWith('TemperaturesC'));
      }
    } else for (const key of grid) array(generator[key], `installation.heatingGenerator.${key}`, !key.endsWith('TemperaturesC'));
    const idle = generator.idleRatio;
    closed(idle, 'installation.heatingGenerator.idleRatio', isRecord(idle) && idle.status === 'SOURCE_DEFAULT' ? ['status'] : ['status', 'ratio']);
    const compressor = generator.compressor;
    closed(compressor, 'installation.heatingGenerator.compressor', isRecord(compressor) && compressor.kind === 'VARIABLE'
      ? ['kind', 'emitterTypology', 'continuous'] : ['kind', 'emitterTypology']);
    if (isRecord(compressor)) {
      choice(compressor.emitterTypology, 'installation.heatingGenerator.compressor.emitterTypology');
      if (compressor.kind === 'VARIABLE') closed(compressor.continuous, 'installation.heatingGenerator.compressor.continuous',
        isRecord(compressor.continuous) && compressor.continuous.status === 'SOURCE_DEFAULT' ? ['status']
          : ['status', 'minimumLoadingRatio', 'copRatioAtMinimum']);
    }
    const limits = generator.limits;
    // Native full heating declarations allow explicit inactive limits with selector NONE; retain them exactly.
    closed(limits, 'installation.heatingGenerator.limits', isRecord(limits) && limits.selector === 'NONE' ? ['selector']
      : ['selector', 'minimumOutdoorAirC', 'maximumDepartureWaterC'],
    isRecord(limits) && limits.selector === 'NONE' ? ['minimumOutdoorAirC', 'maximumDepartureWaterC'] : undefined);
  }
  const emitterPath = radiator ? 'installation.radiatorEmitter' : 'installation.floorEmitter';
  const floor = radiator
    ? closed(i.radiatorEmitter, emitterPath, ['spatialClass', 'ceilingBand', 'temporalControl', 'source', 'basis'])
    : closed(i.floorEmitter, emitterPath, ['floorInertia', 'ceilingBand', 'temporalControl', 'internalResistanceM2KPerW'], ['storeyPlacement']);
  if (radiator && floor) need(named(floor.source) && isBasis(floor.basis), emitterPath, 'Attribute the actual radiator declaration.');
  if (floor) {
    const temporal = floor.temporalControl;
    const keys = isRecord(temporal) && temporal.status === 'CERTIFIED' ? DH_HEATING_TEMPORAL_CONTROL_KEYS.CERTIFIED
      : isRecord(temporal) && temporal.status === 'JUSTIFIED' ? DH_HEATING_TEMPORAL_CONTROL_KEYS.JUSTIFIED
        : DH_HEATING_TEMPORAL_CONTROL_KEYS.SOURCE_DEFAULT;
    closed(temporal, `${emitterPath}.temporalControl`, keys);
  }
  const hydraulic = closed(i.hydraulic, 'installation.hydraulic', ['groupType', 'intergroupType', 'function', 'flowControl',
    'temperatureControl', 'nominalEmitterDropK', 'nominalFlowM3PerHour', 'pumpControl', 'groupPumpPowerW', radiator ? 'network' : 'feeder', 'intergroup',
    ...(isRecord(i.hydraulic) && i.hydraulic.flowControl === 'VARIABLE' ? ['residualFlowM3PerHour'] : [])]);
  if (hydraulic) {
    const control = hydraulic.temperatureControl;
    closed(control, 'installation.hydraulic.temperatureControl', isRecord(control) && control.kind === 'CONSTANT_RETURN'
      ? ['kind', 'designReturnC'] : isRecord(control) && control.kind === 'OUTDOOR_MODULATED'
        ? ['kind', 'designDepartureC', 'minimumDepartureC', 'baseOutdoorC', 'limitOutdoorC'] : ['kind', 'designDepartureC']);
    if (isRecord(control)) for (const key of ['minimumDepartureC', 'baseOutdoorC', 'limitOutdoorC'])
      choice(control[key], `installation.hydraulic.temperatureControl.${key}`);
    if (radiator) {
      const network = closed(hydraulic.network, 'installation.hydraulic.network',
        ['kind', 'heatedLengthM', 'heatedLinearUWattsPerMK', 'unheatedLengthM', 'unheatedLinearUWattsPerMK', 'declarationReference']);
      need(named(network?.declarationReference), 'installation.hydraulic.network.declarationReference',
        'Attribute the actual whole radiator-network take-off explicitly.');
    }
    else closed(hydraulic.feeder, 'installation.hydraulic.feeder', ['heatedLengthM', 'heatedLinearUWattsPerMK', 'unheatedLengthM', 'unheatedLinearUWattsPerMK']);
    closed(hydraulic.intergroup, 'installation.hydraulic.intergroup', ['kind', 'heatedLengthM', 'unheatedLengthM', 'pumpPowerW']);
  }
  closed(i.generationControl, 'installation.generationControl', isRecord(i.generationControl) && i.generationControl.kind === 'CONSTANT'
    ? ['kind', 'constantWaterC', 'distributionMaximumC', 'generatorMaximumC'] : ['kind', 'distributionMaximumC', 'generatorMaximumC']);
  const programming = closed(i.heatingProgramming, 'installation.heatingProgramming', ['kind', 'exteriorBaseTemperature']);
  if (programming) choice(programming.exteriorBaseTemperature, 'installation.heatingProgramming.exteriorBaseTemperature');
  const emitter = closed(i.ecsEmitter, 'installation.ecsEmitter', ['kind', 'servedAreaShare', 'servedDwellingCount', 'mixingShares', 'applianceClass', 'greywaterRecovery']);
  if (emitter) closed(emitter.mixingShares, 'installation.ecsEmitter.mixingShares', ['ordinary', 'economic', 'timed']);

  const hotWater = input.installation.domesticHotWater;
  if (radiator) need(hotWater?.kind === (input.installation.kind === HEATING_ONLY_RADIATOR_STORAGE ? 'STORAGE' : 'HEAT_PUMP_STORAGE'),
    `${CET_PATH}.kind`, 'The selected radiator topology must match its independently installed ECS assembly.');
  need(isRecord(i.domesticHotWater) && (hotWater.kind === 'HEAT_PUMP_STORAGE' || radiator && hotWater.kind === 'STORAGE'), CET_PATH,
    'Declare the complete selected separate storage tank or exterior-air CET.');
  if (radiator) validateSeparateHotWaterAndControls(input, need, reasons);
  if (isRecord(i.domesticHotWater) && hotWater.kind === 'HEAT_PUMP_STORAGE') {
    validateThermodynamicWaterHeater(hotWater, input.ventilation, need, reasons);
    const generic = isRecord(hotWater.generator) && isRecord(hotWater.generator.performance) && isGenericCompactCet(hotWater);
    closed(hotWater, CET_PATH, [...CET_KEYS[''], ...(generic ? ['condenserCorrection'] : [])]);
    closed(hotWater.generator, `${CET_PATH}.generator`, [...cetGeneratorKeys(hotWater.generator), ...(generic ? ['compressorControl'] : [])]);
    const p = hotWater.generator?.performance;
    closed(p, `${CET_PATH}.generator.performance`, p?.kind === 'SOURCE_DEFAULT_COP' ? ['kind', 'absorbedPowerPivotW']
      : p?.kind === 'DECLARED_COP' ? ['kind', 'declaredCopPivot', 'absorbedPowerPivotW'] : CET_KEYS['generator.performance']);
    const idle = hotWater.generator?.idleRatio;
    closed(idle, `${CET_PATH}.generator.idleRatio`, idle?.status === 'SOURCE_DEFAULT' ? ['status'] : ['status', 'ratio']);
    const limits = hotWater.generator?.limits;
    closed(limits, `${CET_PATH}.generator.limits`, limits?.selector === 'NONE' ? ['selector'] : ['selector', 'minimumOutdoorAirC', 'maximumDownstreamWaterC']);
    closed(hotWater.tank, `${CET_PATH}.tank`, hotWater.tank?.standingLossStatus === 'SOURCE_DEFAULT_OTHER_TANK'
      ? CET_KEYS.tank.filter(key => key !== 'standingLossCoefficient') : CET_KEYS.tank);
    closed(hotWater.tank?.condenser, `${CET_PATH}.tank.condenser`, CET_KEYS['tank.condenser']);
    closed(hotWater.controller, `${CET_PATH}.controller`, [...CET_KEYS.controller, ...(generic ? ['hysteresis', 'source', 'basis'] : [])]);
    if (generic) {
      const hysteresis = hotWater.controller?.hysteresis;
      closed(hysteresis, `${CET_PATH}.controller.hysteresis`, hysteresis?.status === 'ENTERED' ? ['status', 'kelvin'] : ['status']);
      closed(hotWater.condenserCorrection, `${CET_PATH}.condenserCorrection`, hotWater.condenserCorrection?.kind === 'DECLARED_PRODUCT_UA'
        ? ['kind', 'status', 'transferCoefficient', 'source'] : ['kind']);
    }
    const secondary = closed(hotWater.secondary, `${CET_PATH}.secondary`, CET_KEYS.secondary);
    if (secondary) choice(secondary.heatedPipeLength, `${CET_PATH}.secondary.heatedPipeLength`);
    const backupOperand: unknown = hotWater.backup;
    const backup = backupOperand === 'NONE' ? undefined : closed(backupOperand, `${CET_PATH}.backup`, ['nominalPowerW', 'zone', 'sensorZone', 'relativeHeight', 'programming', 'hysteresis', 'heatedFraction', 'source', 'basis']);
    if (backup) need(['PERMANENT', 'NIGHT_ONLY', 'DAY_ONLY'].includes(backup.programming as string),
      `${CET_PATH}.backup.programming`, 'Say when the element may run: PERMANENT, NIGHT_ONLY or DAY_ONLY.');
    if (backup) for (const key of ['hysteresis', 'heatedFraction']) {
      const selection = backup[key];
      closed(selection, `${CET_PATH}.backup.${key}`, isRecord(selection) && selection.status === 'ENTERED'
        ? ['status', key === 'hysteresis' ? 'kelvin' : 'fraction'] : ['status']);
    }
  }
  const initial = closed(input.initial, 'initial', ['hourZeroConvention', 'bayOpeningRatio', 'thC', 'thDStartupSeeds', 'bbioMassC', 'heatingScenarioTail', 'heating']);
  if (!initial) return;
  closed(initial.hourZeroConvention, 'initial.hourZeroConvention', ['kind', 'source']);
  closed(initial.thC, 'initial.thC', ['airC', 'resolutionC', 'massC', 'operativeC', 'humidityKgPerKg', 'origin'],
    radiator ? ['previousSupplyDensityKgPerM3'] : undefined);
  closed(initial.heatingScenarioTail, 'initial.heatingScenarioTail', ['selectors', 'source']);
  if (isRecord(initial.heatingScenarioTail)) array(initial.heatingScenarioTail.selectors, 'initial.heatingScenarioTail.selectors', false);
  array(initial.thDStartupSeeds, 'initial.thDStartupSeeds', false);
  if (Array.isArray(initial.thDStartupSeeds)) for (const [index, seed] of initial.thDStartupSeeds.entries())
    closed(seed, `initial.thDStartupSeeds[${index}]`, ['airC', 'resolutionC', 'massC', 'humidityKgPerKg'],
      radiator ? ['previousSupplyDensityKgPerM3'] : undefined);
  const heating = closed(initial.heating, 'initial.heating', ['thC', 'thD']);
  if (heating) for (const mode of ['thC', 'thD']) {
    const path = `initial.heating.${mode}`;
    const state = closed(heating[mode], path, mode === 'thC'
      ? ['remainingEnergyWh', 'undersizedHours', 'operatingWaterC', 'recoveredHydraulicHeatWh', 'source'] : ['recoveredHydraulicHeatWh', 'source']);
    if (!state) continue;
    need(named(state.source), `${path}.source`, "Attribute this mode's actual hydraulic predecessor.");
    if (mode === 'thC') {
      need(nonnegative(state.remainingEnergyWh), `${path}.remainingEnergyWh`, 'Declare finite nonnegative heating carry.');
      need(state.undersizedHours === 0, `${path}.undersizedHours`, 'Explicit hour0 counter must be0 under the native contiguous-state contract.');
      need(validStartupTemperature(state.operatingWaterC),
        `${path}.operatingWaterC`, 'Declare the actual prior operating water in the Celsius physical domain.');
    }
    const recovery = closed(state.recoveredHydraulicHeatWh, `${path}.recoveredHydraulicHeatWh`, ['convective', 'radiative']);
    if (recovery) for (const key of ['convective', 'radiative']) need(nonnegative(recovery[key]), `${path}.recoveredHydraulicHeatWh.${key}`,
      'Declare finite nonnegative actual predecessor recovery in Wh.');
  }
}

/** Validate the selected shared machine's technical records before assigning adapter-owned identities. */
function validateCompactSharedHeatPumpProducts(value: unknown, need: NeedWithExpertReason): void {
  if (validateGroundPump(value, need)) return;
  const closed = productRecord(need);
  const hp = closed(value, 'installation.hp', ['heating', 'ecs', 'source', 'basis']);
  if (hp === undefined) return;
  need(named(hp.source), 'installation.hp.source', 'Attribute the declared shared heat-pump product.');
  need(isBasis(hp.basis), 'installation.hp.basis', 'Declare actual or reference heat-pump equipment explicitly.');
  validatePumpMode(hp.heating, 'installation.hp.heating', 'heating', need);
  validatePumpMode(hp.ecs, 'installation.hp.ecs', 'ecs', need);
}

/** AMB-089: the radiators, and the electric emitter beside them when the house has one. */
function radiatorsWithElectric(i: Pick<CompactSharedRadiatorInstallation, 'radiatorEmitter' | 'electricEmitter'>,
  electric: CompactElectricEmitterBesideRadiators, buildingId: string, groupId: string): RadiatorsWithElectricEmitterInput {
  const { spatialClass, ceilingBand, temporalControl } = i.radiatorEmitter;
  const { nominalPowerW, basis: _basis, ...declared } = electric;
  void _basis;
  return { kind: 'HYDRONIC_RADIATORS_AND_ELECTRIC_EMITTER', groupId, radiators: { spatialClass, ceilingBand, temporalControl },
    electric: { ...declared, emitterId: `${buildingId}-electric-emitter`,
      generator: { kind: 'DIRECT_JOULE', service: 'HEATING', groupId, generatorId: `${buildingId}-electric-emitter-joule`,
        generationId: `${buildingId}-electric-emitter-generation`, nominalPower: watts(nominalPowerW) } } };
}
function validateElectricEmitterBesideRadiators(i: CompactSharedRadiatorInstallation, need: NeedWithExpertReason): void {
  if (i.electricEmitter === undefined) return;
  const path = 'installation.electricEmitter', electric: unknown = i.electricEmitter;
  need(isRecord(electric) && named(electric.source) && isBasis(electric.basis), path,
    'Declare and attribute the electric emitter beside the radiators, or omit it when there is none.', { code: 'INVALID_DECLARATION' });
  if (!isRecord(electric) || !isRecord(i.radiatorEmitter)) return;
  try { resolveRadiatorsWithElectricEmission(radiatorsWithElectric(i, i.electricEmitter, 'compact', 'validation')); }
  catch (error) { need(false, path, String(error), { code: 'INVALID_DECLARATION' }); }
}

/** Refusals owned by the shared-HP hydraulic installation, independent of ventilation. */
function validateSharedHeatPumpFamily(input: CompactSharedHydronicInput,
  fans: boolean, need: NeedWithExpertReason): void {
  validateCompactSharedHeatPumpProducts(input?.installation?.hp, need);
  validateGroundCoolingOfHouse(input, fans, need);
  const suppliedBackup: unknown = input?.installation?.heatingBackup;
  need(suppliedBackup === undefined || isRecord(suppliedBackup), 'installation.heatingBackup',
    'A supplied heating backup must be one declaration object; omit the field only when no backup is installed.');
  const tank: unknown = input?.installation?.tank;
  need(isRecord(tank) && named(tank.source), 'installation.tank', 'Declare indirect tank, charge, losses and source.');
  if (isRecord(tank)) {
    try { resolveSharedChargeExchanger(tank.chargeExchanger, tank.volume); }
    catch (error) {
      if (!(error instanceof SharedChargeExchangerInputError)) throw error;
      need(false, `installation.tank.${error.field}`, error.message);
    }
    need((tank.productionType === 0 && tank.kind === 'BASE_ONLY_INDIRECT_SHARED_HP_ECS_TANK' && tank.backup === 'NONE') ||
      (tank.productionType === 1 && tank.kind === 'INDIRECT_SHARED_HP_ECS_TANK_WITH_INTEGRATED_JOULE'),
    'installation.tank', 'Elect the explicit matching base-only/type0 or integrated-Joule/type1 tank declaration.');
    if (tank.productionType === 1) {
      const backup = tank.backup;
      need(isRecord(backup), 'installation.tank.backup', 'Type1 requires a complete tank Joule declaration object; null, arrays and scalar values are refused.');
      if (isRecord(backup)) {
        const keys = ['nominalPowerW', 'zone', 'sensorZone', 'relativeHeight', 'programming', 'hysteresis', 'heatedFraction', 'source', 'basis'];
        for (const key of Object.keys(backup)) need(keys.includes(key), `installation.tank.backup.${key}`,
          'Unknown compact tank-backup field; setpoints are source-fixed and element identities belong to the adapter.');
        try {
          const declaredTank = input.installation.tank;
          if (declaredTank.productionType === 1) prepareIntegratedTankJouleBackup({ ...declaredTank.backup,
            kind: 'INTEGRATED_TANK_JOULE_BACKUP', generatorId: 'compact-validation-tank-joule', identicalGenerators: 1 },
          'compact-validation-heat-pump');
        } catch (error) { need(false, 'installation.tank.backup', String(error)); }
      }
    }
  }
  const radiator = input?.installation?.kind === RADIATOR_INSTALLATION;
  const fields = ['kind', 'hp', 'tank', 'secondary', 'ecsEmitter', 'hydraulic', 'generationControl',
    'heatingProgramming', 'unheatedBufferFactor', 'source', 'heatingBackup', 'cooling',
    ...(radiator ? ['radiatorEmitter', 'electricEmitter'] : ['floorEmitter'])];
  rejectUnknownFields(input.installation, 'installation', fields, need);
  // REQ-105: the same independent air/air cooler can serve either hydronic heating installation.
  // The floor remains a heating emitter. Neither the system nor its cooling link is reversible.
  const cooling = input.installation?.cooling;
  const coolingReasons: Array<{ inputPath: string; message: string }> = [];
  validateCompactIndependentCooling(input, cooling, need, coolingReasons);
  for (const reason of coolingReasons) need(false, reason.inputPath, reason.message);
  // An uncooled reference floor uses the scenario deviations declared below.
  if ((radiator || cooling !== undefined) && input.scenario?.kind === 'REFERENCE_EQUIPMENT') {
    need(input.scenario.actualEquipment?.cooling === (cooling === undefined ? 'NONE' : 'INDEPENDENT_COOLING_ONLY'),
      'scenario.actualEquipment.cooling', 'Selected and actual independent cooling must agree with the physical installation.');
  }
  if (cooling !== undefined) need(input.ceilingFan === undefined, 'ceilingFan', 'The cooled shared heat-pump house admits no ceiling fan yet.');
  if (radiator) {
    validateElectedSlab(input, 'radiators', need);
    const i = input.installation;
    if (i.kind !== RADIATOR_INSTALLATION) return;
    const emitter = i.radiatorEmitter;
    need(isRecord(emitter) && named(emitter.source) && isBasis(emitter.basis), 'installation.radiatorEmitter', 'Declare and attribute the radiator emitter and its basis.',
      { code: emitter === undefined ? 'MISSING_FACT'
        : !isRecord(emitter) || (emitter.source !== undefined && typeof emitter.source !== 'string') ||
          (emitter.basis !== undefined && !isBasis(emitter.basis)) ? 'INVALID_DECLARATION' : 'MISSING_FACT' });
    if (isRecord(emitter)) {
      for (const key of Object.keys(emitter)) need(['spatialClass', 'ceilingBand', 'temporalControl', 'source', 'basis'].includes(key),
        `installation.radiatorEmitter.${key}`, 'Unknown compact radiator-emitter field.', { code: 'INVALID_DECLARATION' });
      try { resolveDhSingleHydronicRadiatorEmitter({ kind: 'SINGLE_HYDRONIC_RADIATOR', spatialClass: emitter.spatialClass,
        ceilingBand: emitter.ceilingBand, temporalControl: emitter.temporalControl, servedAreaRatio: 1, servedEnergyRatio: 1,
        presenceDetection: 'NONE', localFans: 'NONE', backLoss: 'NONE' }); }
      catch (error) { need(false, 'installation.radiatorEmitter', String(error)); }
    }
    validateElectricEmitterBesideRadiators(i, need);
    need(i.hp?.heating?.compressor?.emitterTypology === 2 || isSourceHeatingEmitterTypology(i.hp?.heating?.compressor?.emitterTypology), 'installation.hp.heating.compressor.emitterTypology',
      'Tableau216 radiator typology is 2; declare the actual heat-pump compressor operands.');
    if (isRecord(i.hydraulic)) for (const id of ['groupId', 'groupCircuitId', 'intergroupId', 'generationId'])
      need(!Object.hasOwn(i.hydraulic, id), `installation.hydraulic.${id}`, 'Hydraulic identities belong to the compact adapter.');
    for (const path of hydronicRadiatorCircuitStrayKeys(i.hydraulic))
      need(false, `installation.hydraulic.${path}`, 'Unknown radiator hydraulic field; floor feeders do not describe a whole radiator network.');
    const network = i.hydraulic?.network;
    need(network?.kind === 'WHOLE_RADIATOR_NETWORK' && named(network?.declarationReference), 'installation.hydraulic.network',
      'Declare the whole radiator network and its source; §8.8 supplies no network geometry default.');
    for (const key of ['heatedLengthM', 'heatedLinearUWattsPerMK', 'unheatedLengthM', 'unheatedLinearUWattsPerMK'] as const)
      need(nonnegative(network?.[key]), `installation.hydraulic.network.${key}`, 'Declare the finite nonnegative whole-network operand.');
  }
  else {
    need(input?.envelope?.slab?.physicalElection === undefined, 'envelope.slab.physicalElection',
      'The shared-HP underfloor slab is an integrated-heating floor (Table 62 upward films); it cannot elect the ordinary non-integrated slab.');
  }
  need(input?.installation !== undefined && named(input.installation.source),
    'installation', 'Declare one shared physical installation and its source.');
  need(named(input?.installation?.hp?.source) && isBasis(input?.installation?.hp?.basis),
    'installation.hp', 'Declare shared HP performance source and both services.');
  need(isRecord(input?.installation?.secondary) && isRecord(input?.installation?.ecsEmitter) &&
    isRecord(input.installation.kind === RADIATOR_INSTALLATION ? input.installation.radiatorEmitter : input.installation.floorEmitter) &&
    isRecord(input?.installation?.hydraulic) && isRecord(input?.installation?.generationControl) &&
    nonnegative(input?.installation?.unheatedBufferFactor) && input.installation.unheatedBufferFactor <= 1,
  'installation', 'Declare complete ECS, floor, hydraulic and control operands once.');
  need(validStartupTemperature(input?.initial?.operatingWaterC), 'initial.operatingWaterC',
    'Declare the prior circuit-water temperature in °C between -50 and 100.');
  need((input?.installation as { domesticHotWater?: unknown } | undefined)?.domesticHotWater === undefined,
    'installation.domesticHotWater', 'The shared-HP family serves hot water from its double-service pump through the indirect tank; ' +
    'a separate hot-water installation (Joule or HEAT_PUMP_STORAGE thermodynamic water heater) belongs to the direct-Joule family.');
}

/** REQ-104. Preserve the declared shut-off option or temporal control status. */
function requireCompactSingleJouleTemporalControl(value: unknown): DhSingleJouleEmitterInput['temporalControl'] {
  if (value === 'TOTAL_SHUTOFF' || value === 'NO_TOTAL_SHUTOFF') return value;
  if (isRecord(value)) return nativeJouleTemporalControl(value as CompactPairedJouleTemporalControl);
  throw new Error('Single Joule requires its explicit TOTAL_SHUTOFF or NO_TOTAL_SHUTOFF control or a temporal status record.');
}
/** REQ-104. Check the single Joule emitter's δθvt declaration, including the 0.2 K floor. */
function compactSingleJouleTemporalIssue(value: unknown): string | undefined {
  try { resolveDhSingleJouleTemporalVariation(value); return undefined; }
  catch (error) { return error instanceof Error ? error.message : String(error); }
}

/** Refusals owned by the direct-Joule family; every product operand is a caller declaration. */
function validateDirectJouleFamily(input: CompactDirectJouleInput,
  need: NeedWithExpertReason,
  reasons: Array<{ inputPath: string; message: string }>): void {
  validateElectedSlab(input, 'direct Joule', need);
  const i = input?.installation;
  need(named(i?.source) && isBasis(i?.basis), 'installation', 'Declare one direct-Joule installation, its basis and source.');
  rejectUnknownFields(i, 'installation', ['kind', 'source', 'basis', 'emitter', 'heatingGenerator', 'heatingProgramming',
    'ecsEmitter', 'domesticHotWater', 'pairedHeating', 'cooling'], need);
  rejectUnknownFields(i?.heatingGenerator, 'installation.heatingGenerator', ['nominalPowerW', 'source'], need);
  const emitter = i?.emitter;
  rejectUnknownFields(emitter, 'installation.emitter',
    ['convectionCategory', 'spatialClass', 'ceilingBand', 'temporalControl', 'presenceDetection', 'source'], need);
  need(emitter?.presenceDetection === undefined || emitter.presenceDetection === 'NONE' ||
    (emitter.presenceDetection === 'ROOM_BY_ROOM' && i?.pairedHeating === undefined), 'installation.emitter.presenceDetection',
    'Presence detection is NONE or ROOM_BY_ROOM, and only without a separate towel heater.');
  need((emitter?.convectionCategory as string | undefined) !== 'FLOOR_OR_LOW_TEMPERATURE_RADIANT', 'installation.emitter.convectionCategory',
    'A floor or low-temperature radiant Joule emitter is an integrated-heating floor; this family elects an unheated slab.');
  need(jouleConvection.includes(emitter?.convectionCategory as string), 'installation.emitter.convectionCategory',
    'Select the conventional Joule emitter Table 85 convection category explicitly.');
  need((emitter?.spatialClass as string | undefined) !== 'A', 'installation.emitter.spatialClass',
    'Annexe III §8.1.3.1.2 class A is a heated floor (« plancher chauffant »), contradicting the elected unheated slab (Table 62 Nota).');
  need(['B1', 'B2', 'B3', 'C'].includes(emitter?.spatialClass as string), 'installation.emitter.spatialClass',
    'Select the emitter spatial variation class B1, B2, B3 or C explicitly.');
  need(['BELOW_4', 'FROM_4_TO_BELOW_6', 'FROM_6_TO_BELOW_8', 'ABOVE_8'].includes(emitter?.ceilingBand as string),
    'installation.emitter.ceilingBand', 'Select the emitter ceiling-height band explicitly.');
  const temporalIssue = i?.pairedHeating !== undefined ? undefined : compactSingleJouleTemporalIssue(emitter?.temporalControl);
  need(temporalIssue === undefined, 'installation.emitter.temporalControl', `Select the emitter temporal control explicitly: ${temporalIssue}`);
  need(named(emitter?.source), 'installation.emitter.source', 'Attribute the emitter declaration.',
    { code: emitter !== undefined && (!isRecord(emitter) ||
      (emitter.source !== undefined && typeof emitter.source !== 'string')) ? 'INVALID_DECLARATION' : 'MISSING_FACT' });
  need(positive(i?.heatingGenerator?.nominalPowerW) && named(i?.heatingGenerator?.source),
    'installation.heatingGenerator', 'Declare the sourced positive installed heating Joule power.',
    { code: i?.heatingGenerator?.nominalPowerW === undefined || !named(i?.heatingGenerator?.source) ? 'MISSING_FACT' : 'INVALID_DECLARATION' });
  validateSeparateHotWaterAndControls(input, need, reasons);
  // REQ-097: reuse the native closed pair and owner validation; no extra equipment is silently discarded.
  if (i?.pairedHeating !== undefined) {
    need(input.ventilation?.kind === 'FIXED_SINGLE_FLOW', 'ventilation.kind', 'Paired Joule/towel authoring admits fixed single-flow ventilation only.');
    need(i.domesticHotWater?.kind === 'INSTANTANEOUS', 'installation.domesticHotWater.kind', 'Paired Joule/towel authoring admits separate instantaneous Joule ECS only.');
    need(i.cooling === undefined, 'installation.cooling', 'Paired Joule/towel authoring is uncooled.');
    need(input.ceilingFan === undefined, 'ceilingFan', 'Paired Joule/towel authoring has no ceiling fan.');
    try { authorCompactPairedJouleHeating(i, `${input.id}-part`, `${input.id}-part-group`, compactShab(input.geometry)); }
    catch (error) { reasons.push({ inputPath: 'installation.pairedHeating', message: String(error) }); }
    try { requireCompactPairedJouleInitial(input.initial?.pairedJouleHeating); }
    catch (error) { reasons.push({ inputPath: 'initial.pairedJouleHeating', message: String(error) }); }
  } else need(input.initial?.pairedJouleHeating === undefined, 'initial.pairedJouleHeating', 'A single emitter has no towel generation predecessor.');
  const actual = input.scenario?.kind === 'REFERENCE_EQUIPMENT' ? input.scenario.actualEquipment?.cooling : undefined;
  if (actual !== undefined) need(actual === (i?.cooling === undefined ? 'NONE' : 'INDEPENDENT_COOLING_ONLY'),
    'scenario.actualEquipment.cooling', 'Selected and actual independent cooling must agree; the physical declaration decides i_clim.');
  validateCompactIndependentCooling(input, i?.cooling, need, reasons);
}

/** REQ-088/089: the same explicit cooler declaration beside either admitted independent heater. */
function validateCompactIndependentCooling(input: CompactDirectJouleInput | CompactAirToAirInput | CompactHeatingOnlyRadiatorInput | CompactSharedHydronicInput, coolingValue: unknown,
  need: (condition: boolean, inputPath: string, message: string) => void,
  reasons: Array<{ inputPath: string; message: string }>): void {
  if (coolingValue !== undefined) {
    const cooling: unknown = coolingValue;
    need(isRecord(cooling), 'installation.cooling', 'Declare the complete independent cooler.');
    if (isRecord(cooling)) {
      for (const key of Object.keys(cooling).filter(key => !['generator', 'emitter', 'programming', 'source', 'basis'].includes(key)))
        need(false, `installation.cooling.${key}`, 'Independent cooler declaration is closed.');
      need(named(cooling.source) && (cooling.basis === 'ACTUAL_DECLARATION' || cooling.basis === 'REFERENCE_EQUIPMENT'),
        'installation.cooling.source', 'Attribute the actual cooler and its declaration basis.');
      if (isRecord(cooling.generator)) {
        need(cooling.generator.kind === 'AIR_OUTDOOR_RECYCLED_AIR_COOLING',
          'installation.cooling.generator.kind', 'This distinct cooler must be the mono-service cooling-only machine (Table145).');
        for (const key of ['generatorId', 'generationId', 'groupId'])
          need(!(key in cooling.generator), `installation.cooling.generator.${key}`, 'The adapter owns the distinct cooler identity.');
        reasons.push(...assessAirToAirCoolingDeclaration({ ...cooling.generator,
          generatorId: 'compact-cooler', generationId: 'compact-cooling-generation', groupId: 'compact-group' })
          .map(issue => ({ inputPath: `installation.cooling.generator${issue.inputPath}`, message: issue.message })));
      } else need(false, 'installation.cooling.generator', 'Supply the full mono-service cooler product.');
      reasons.push(...assessThCCoolingEmitter(cooling.emitter).map(issue => ({
        inputPath: `installation.cooling.emitter${issue.inputPath}`, message: issue.message })));
      if (isRecord(cooling.emitter) && Array.isArray(cooling.emitter.servedAreasM2)) {
        const issue = nonDuctedAirServedAreaSumIssue(cooling.emitter.servedAreasM2, compactShab(input.geometry));
        if (issue !== undefined) need(false, 'installation.cooling.emitter.servedAreasM2', issue.message);
      }
      need(isRecord(cooling.programming) && Object.keys(cooling.programming).length === 1 &&
        ['FIXED_CLOCK', 'CLOCK_WITH_ROOM_CONTROL', 'NO_CLOCK'].includes(String(cooling.programming.kind)),
        'installation.cooling.programming', 'Declare the cooling programming explicitly (Table93).');
    }
  }
}

/**
 * REQ-084. Indoor units must cover the whole group (A_gr = SHAB).
 * Check the per-unit limit of 100 m² (A 18754) before checking the sum.
 */
function refuseUncoveredAirToAirGroup(input: CompactAirToAirInput, reasons: Array<{ inputPath: string; message: string }>): void {
  const areas: unknown = (input?.installation?.emitter as { servedAreasM2?: unknown } | undefined)?.servedAreasM2;
  const shab: unknown = compactShab(input?.geometry);
  // validateCompactAirToAir reports malformed entries individually. Sum valid lists only.
  if (assessNonDuctedAirServedAreaEntries(areas, 'HEATING').length > 0 || !positive(shab)) return;
  const issue = nonDuctedAirServedAreaSumIssue(areas as number[], shab as number);
  if (issue !== undefined) reasons.push({ inputPath: 'installation.emitter.servedAreasM2', message: issue.message });
}

const AIR_TO_AIR_INSTALLATION_KEYS = ['kind', 'source', 'basis', 'heatPump', 'emitter', 'heatingProgramming', 'ecsEmitter',
  'domesticHotWater', 'cooling', 'rooms', 'electricHeaters'];
/**
 * Check the air/air installation keys and units, sharing the direct-Joule
 * checks for the slab, heating programme, water emitter and separate hot water.
 */
function validateAirToAirFamily(input: CompactAirToAirInput,
  need: (condition: boolean, inputPath: string, message: string) => void,
  reasons: Array<{ inputPath: string; message: string }>): void {
  validateElectedSlab(input, 'an air/air heat pump', need);
  const i: unknown = input?.installation;
  need(isRecord(i) && named(i.source) && isBasis(i.basis), 'installation',
    'Declare one air/air installation, its basis and source.');
  if (!isRecord(i)) return;
  for (const key of Object.keys(i).filter(key => !AIR_TO_AIR_INSTALLATION_KEYS.includes(key)))
    reasons.push({ inputPath: `installation.${key}`, message: key === 'heatingGenerator'
      ? 'The air/air heat pump is the heating generator: declare it at installation.heatPump.'
      : key === 'floorEmitter' || key === 'hydraulic' ? 'The air/air family heats through its indoor units; it has no hydraulic floor.'
        : 'Unknown air/air installation field.' });
  if (hasRoomHeaters(i)) validateAirUnitWithHeaters(i, input.geometry, need, reasons);
  else validateUnitsServingAllRooms(input, i, need, reasons);
  validateSeparateHotWaterAndControls(input, need, reasons);
  const heatPump = i.heatPump;
  const cooled = isRecord(heatPump) && heatPump.cooling !== undefined;
  need(!(cooled && i.cooling !== undefined), 'installation.cooling', 'A reversible machine and a separately selected cooler are competing cooling installations.');
  validateCompactIndependentCooling(input, i.cooling, need, reasons);
  const actualCoolingKind = i.cooling !== undefined ? 'INDEPENDENT_COOLING_ONLY' : cooled ? 'REVERSIBLE_AIR_TO_AIR_HP_COOLING' : 'NONE';
  // REQ-090: the actual cooling decides i_clim, the §13.5 DH context and the air-conditioned limits, so the elected
  // reference cannot differ from the actual installation on cooling.
  const scenario: unknown = input?.scenario;
  const actualCooling = isRecord(scenario) && scenario.kind === 'REFERENCE_EQUIPMENT' && isRecord(scenario.actualEquipment)
    ? scenario.actualEquipment.cooling : undefined;
  if (actualCooling !== undefined) need(actualCooling === actualCoolingKind,
    'scenario.actualEquipment.cooling', i.cooling !== undefined
      ? 'The declared independent mono-service cooler requires actual cooling INDEPENDENT_COOLING_ONLY beside the heating-only air/air machine.'
      : cooled
      ? 'The installation declares installation.heatPump.cooling (the reversible machine cooling the whole house): the actual ' +
        'cooling is REVERSIBLE_AIR_TO_AIR_HP_COOLING (REQ-090); it decides i_clim, the DH context and the air-conditioned limits.'
      : 'A heating-only air/air pump (no installation.heatPump.cooling) is an uncooled house: the actual cooling is NONE; ' +
        'declare installation.heatPump.cooling for the reversible machine cooling the whole house (REQ-090).');
}

/** The indoor units heat every room, with no other emitter. */
function validateUnitsServingAllRooms(input: CompactAirToAirInput, i: Record<string, unknown>, need: (condition: boolean, inputPath: string, message: string) => void, reasons: Array<{ inputPath: string; message: string }>): void {
  validateCompactAirToAir(i.heatPump, i.emitter, need, reasons);
  refuseUncoveredAirToAirGroup(input, reasons);
  const emitter: unknown = i.emitter;
  reasons.push(...validateCompactAirToAirPlacement(isRecord(emitter) ? emitter.twoStoreyPlacement : undefined,
    input.geometry, isRecord(emitter) ? emitter.servedAreasM2 : undefined, isRecord(emitter) ? emitter.ceilingBand : undefined));
}

/**
 * REQ-079 slab election, shared by the direct-Joule and air/air families
 * (neither has an integrated floor emitter).
 */
function validateElectedSlab(input: CompactResidentialConstructionInput, family: string,
  need: (condition: boolean, inputPath: string, message: string) => void): void {
  const election = input?.envelope?.slab?.physicalElection;
  need(election?.kind === NON_INTEGRATED_SLAB && named(election?.source), 'envelope.slab.physicalElection',
    `Explicitly elect and source the ordinary non-integrated, unheated continuous slab (REQ-079); ${family} never implies it.`);
}

/** Fixed single-flow physical declarations apply to each equipment family. */
function validateFixedSingleFlowVentilation(input: CompactResidentialConstructionInput & { ventilation: CompactFixedSingleFlowVentilation },
  need: (condition: boolean, inputPath: string, message: string) => void,
  reasons: Array<{ inputPath: string; message: string }>): void {
  const v = input?.ventilation;
  need(isBasis(v?.basis), 'ventilation.basis', 'Declare whether the fixed single-flow product is actual or reference equipment.');
  need(named(v?.productReference), 'ventilation.productReference',
    'Declare the fixed single-flow product attributable reference.');
  const wetRooms = v?.wetRoomInventory;
  need(wetRooms !== undefined && wetRooms !== null && typeof wetRooms === 'object' &&
    wetRooms.numberOfMainRooms === compactMainRooms(input?.geometry), 'ventilation.wetRoomInventory',
  'Declare the actual dwelling wet-room inventory with the same main-room count as geometry.mainRooms.');
  if (wetRooms !== undefined && wetRooms !== null && typeof wetRooms === 'object') try {
    deriveResidentialBbioHygieneFlows(wetRooms);
  } catch (error) { reasons.push({ inputPath: 'ventilation.wetRoomInventory', message: String(error) }); }
  const extract = v?.extract;
  need(positive(extract?.baseFlowM3PerHour) && positive(extract?.peakFlowM3PerHour), 'ventilation.extract',
    'Declare sourced positive fixed extraction base and peak flows.');
  need(extract?.baseFlowM3PerHour === extract?.peakFlowM3PerHour, 'ventilation.extract',
    'The fixed-rate installed extraction mouth requires independently declared equal base and peak flows.');
  need(extract?.overrun === 'UNCERTIFIED' || extract?.overrun === 'CERTIFIED_AUTOREGULATING',
    'ventilation.extract.overrun', 'Select the Table 58 overrun certification branch explicitly.');
  need(['A', 'B', 'C', 'DEFAULT'].includes(extract?.leakageClass as string), 'ventilation.extract.leakageClass',
    'Select the Table 59 network leakage class explicitly.');
  need(extract?.ducts !== undefined && extract?.ducts !== null, 'ventilation.extract.ducts',
    'Declare the actual duct/leakage route.');
  need(named(extract?.flowReference), 'ventilation.extract.flowReference', 'An attributable flow reference is required.');
  const fanRecord = v === undefined || v === null ? undefined : Object.getOwnPropertyDescriptor(v, 'fans');
  const fans = fanRecord !== undefined && 'value' in fanRecord ? fanRecord.value as CompactFixedSingleFlowVentilation['fans'] : undefined;
  need(positive(fans?.baseW), 'ventilation.fans.baseW', 'A sourced positive base fan power is required.');
  need(positive(fans?.peakW), 'ventilation.fans.peakW', 'A sourced positive peak fan power is required.');
  try {
    const durationOperand = fans === undefined || fans === null ? undefined : Object.getOwnPropertyDescriptor(fans, 'peakHoursPerWeek');
    if (!fanRecord?.enumerable || !('value' in fanRecord) ||
        !durationOperand?.enumerable || !('value' in durationOperand))
      throw new FixedSfPeakDurationInputError('', 'The duration requires own enumerable stable fan data for JSON transport.');
    const duration = durationOperand.value;
    resolveFixedSfPeakDuration(duration, { kind: 'FIXED_RESIDENTIAL_SINGLE_FLOW_EXTRACTION',
      usage: 'INDIVIDUAL_HOUSE', groupId: 'compact-check', systemId: 'compact-check',
      fans: { peakHoursPerWeek: duration },
      extract: { groupId: 'compact-check', systemId: 'compact-check', mouthId: 'compact-check',
        usage: 'INDIVIDUAL_HOUSE', systemKind: 'SINGLE_FLOW', direction: 'EXTRACT' } });
  } catch (error) {
    if (!(error instanceof FixedSfPeakDurationInputError)) throw error;
    reasons.push({ inputPath: `ventilation.fans.peakHoursPerWeek${error.operand}`, message: error.message });
  }
  need(named(fans?.reference), 'ventilation.fans.reference', 'An attributable fan-power reference is required.');
  const inlets = v?.inlets;
  need(inlets?.kind === 'FIXED_EXTERIOR' && positive(inlets?.moduleM3PerHour) &&
    nonnegative(inlets?.reverseFlowFactor) && inlets!.reverseFlowFactor <= 1 && named(inlets?.reference),
  'ventilation.inlets', 'Declare sourced fixed exterior inlets: positive total module and explicit reverse-flow factor in [0,1].');
  if (positive(extract?.baseFlowM3PerHour) && positive(extract?.peakFlowM3PerHour) &&
      extract?.ducts !== undefined && extract?.ducts !== null) try {
    calculateFixedResidentialMouth({ groupId: 'compact-check', systemId: 'compact-check', mouthId: 'compact-check',
      usage: 'INDIVIDUAL_HOUSE', systemKind: 'SINGLE_FLOW', direction: 'EXTRACT',
      baseFlow: cubicMetersPerHour(extract.baseFlowM3PerHour), peakFlow: cubicMetersPerHour(extract.peakFlowM3PerHour),
      overrun: extract.overrun, leakageClass: extract.leakageClass, ducts: extract.ducts });
  } catch (error) { reasons.push({ inputPath: 'ventilation.extract', message: String(error) }); }
}

/** The full-share ECS emitter and separate hot water for a single dwelling. */
function validateSeparateHotWaterAndControls(input: CompactDirectJouleInput | CompactAirToAirInput | CompactHeatingOnlyRadiatorInput,
  need: (condition: boolean, inputPath: string, message: string) => void,
  reasons: Array<{ inputPath: string; message: string }>): void {
  const i = input?.installation;
  need(isRecord(i?.ecsEmitter),
    'installation.ecsEmitter', 'Declare the full-share single-house ECS emitter.');
  const hotWater = i?.domesticHotWater;
  if (hotWater?.kind === 'SOLAR_STORAGE') { validateSolarHotWater(hotWater, need); return; }
  need(hotWater?.kind === 'INSTANTANEOUS' || hotWater?.kind === 'STORAGE' || hotWater?.kind === 'HEAT_PUMP_STORAGE',
    'installation.domesticHotWater.kind',
    'Explicitly select instantaneous or separate stored Joule hot water, or the separate thermodynamic water heater (HEAT_PUMP_STORAGE).');
  if (hotWater?.kind === 'INSTANTANEOUS' || hotWater?.kind === 'STORAGE') {
    rejectUnknownFields(hotWater, 'installation.domesticHotWater', hotWater.kind === 'INSTANTANEOUS'
      ? ['kind', 'generator', 'distribution']
      : ['kind', 'generator', 'location', 'backup', 'secondary', 'tank', 'controller'], need);
    rejectUnknownFields(hotWater.generator, 'installation.domesticHotWater.generator', ['nominalPowerW', 'source'], need);
    need(positive(hotWater?.generator?.nominalPowerW) && named(hotWater?.generator?.source),
      'installation.domesticHotWater.generator', 'Declare the sourced positive installed ECS Joule power.');
  }
  if (hotWater?.kind === 'HEAT_PUMP_STORAGE') validateThermodynamicWaterHeater(hotWater, input.ventilation, need, reasons);
  else if (hotWater?.kind === 'INSTANTANEOUS') {
    need(isRecord(hotWater.distribution), 'installation.domesticHotWater.distribution',
    'Declare the instantaneous ECS distribution.');
    for (const field of ['tank', 'secondary', 'controller'] as const)
      need(hotWater[field] === undefined, `installation.domesticHotWater.${field}`,
        'Instantaneous hot water cannot also declare a storage tank, secondary or controller.');
  } else if (hotWater?.kind === 'STORAGE') {
    const tank = hotWater.tank;
    need(tank !== undefined && tank !== null && named(tank.source) && isBasis(tank.basis), 'installation.domesticHotWater.tank',
    'Stored hot water requires a separate sourced tank declaration with actual volume, product maximum and explicit loss status.');
    if (tank !== undefined && tank !== null) try { resolveJouleTankStandingLoss(tank); }
    catch (error) {
      if (!(error instanceof JouleTankLossInputError)) throw error;
      need(false, `installation.domesticHotWater.tank.${error.operand}`, error.message);
    }
    if (tank !== undefined && tank !== null) need(tankMaximumInRange(tank.maximumTemperature),
      'installation.domesticHotWater.tank.maximumTemperature', TANK_MAXIMUM_MESSAGE);
    need(isRecord(hotWater.secondary), 'installation.domesticHotWater.secondary',
      'Declare the direct storage secondary distribution.');
    if (isRecord(hotWater.secondary)) need(hotWater.secondary.identicalNetworks === 1,
      'installation.domesticHotWater.secondary.identicalNetworks', ONE_NETWORK_MESSAGE);
    need(isRecord(hotWater.controller), 'installation.domesticHotWater.controller',
      'Declare the tank thermostat sensor zone, programming and hysteresis status.');
    needTankPlace(hotWater, need);
    need(hotWater.backup === 'NONE', 'installation.domesticHotWater.backup', 'The selected separate tank has no backup.');
    need(hotWater.distribution === undefined, 'installation.domesticHotWater.distribution',
      'Stored hot water cannot also declare an instantaneous distribution.');
  }
  need(input?.initial?.operatingWaterC === undefined, 'initial.operatingWaterC',
    'A direct-Joule house has no hydraulic circuit-water state.');
}

const CET_PATH = 'installation.domesticHotWater';
/** AMB-116 and AMB-117: the place of the tank, and the pipe outside the heated volume that goes with it. */
function needTankPlace({ location, secondary }: { location: unknown; secondary: unknown }, need: NeedWithExpertReason): void {
  const issue = tankPlaceIssue(location, isRecord(secondary) ? secondary.outsidePipe : undefined);
  if (issue !== undefined && (isRecord(secondary) || issue.field.startsWith('location'))) need(false, `${CET_PATH}.${issue.field}`, issue.message);
}
/**
 * 🔧 The direct storage calculation supports one secondary network per dwelling
 * for Joule and thermodynamic water heaters. Report other counts at the input path.
 */
const ONE_NETWORK_MESSAGE = 'Declare identicalNetworks: 1 — the single-dwelling direct storage secondary is one network ' +
  '(the DH storage secondary hour refuses any other count); several identical networks are outside this route.';
/**
 * ✅ The tank table gives « θmax | Température maximale du ballon | °C | 0 | 100 »
 * (A:40271). Section 9.9.3.2.1 sets « au premier pas de temps … θbz(h-1)=50 °C »
 * (A:40421). 🔧 Both storage models require θmax ≥ 50 °C to allow that initial state.
 * The compact input expresses the product maximum in kelvin.
 */
const TANK_MAXIMUM_C = { min: 50, max: 100 } as const;
const tankMaximumInRange = (value: unknown) => typeof value === 'number' && Number.isFinite(value) &&
  value >= celsiusToKelvin(celsius(TANK_MAXIMUM_C.min)) && value <= celsiusToKelvin(celsius(TANK_MAXIMUM_C.max));
const TANK_MAXIMUM_MESSAGE = `Declare the product maximum tank temperature in kelvin within [${
  celsiusToKelvin(celsius(TANK_MAXIMUM_C.min))}, ${celsiusToKelvin(celsius(TANK_MAXIMUM_C.max))}] K ` +
  `(${TANK_MAXIMUM_C.min}–${TANK_MAXIMUM_C.max} °C): not above the printed θmax maximum of 100 °C (A:40271), and not ` +
  'below the 50 °C initial water the engine\'s tank hours require (an engine limit, narrower than the printed minimum 0 °C). ' +
  'It has no conventional value.';
/** Record each IdCET convention against both Th-C and Th-D outputs. */
const CET_METHOD_CONVENTION_PROVENANCE = ([['hysteresis', 'tank.controller.hysteresis'],
  ['compressorControl', 'generator.compressorControl'], ['condenserCorrection', 'condenserCorrection']] as const)
  .map(([name, path]) => {
    const entry = CET_METHOD_CONVENTIONS[name];
    return { outputPaths: [`thc.thermodynamicWaterHeater.${path}`, `dh.thermodynamicWaterHeater.${path}`],
      election: entry.election, anchors: entry.anchors, authority: entry.authority };
  });
/**
 * Explain why IdCET conventions and the single-machine count are fixed.
 * Generic §8.23 declarations supply their own control and correction choices.
 */
const CET_FIXED_BY_METHOD: Readonly<Record<string, string>> = {
  [`${CET_PATH}.condenserCorrection`]: 'The route applies the accepted AMB-063 decision D condenser correction ' +
    '(UAhx = 6·Vtot W/K) for IdCET. A generic product declaration can supply an attributable condenser UA.',
  [`${CET_PATH}.controller.hysteresis`]: 'δθbase = 2 °C is the IdCET output to Th-BCE (Sorties table A:46833; Eq. 2262, ' +
    'A:47529–47534); the route writes it.',
  [`${CET_PATH}.generator.compressorControl`]: 'Fonc_compr = 2 (on/off cycles) is the IdCET output to Th-BCE ' +
    '(A:46826, A:47518–47519); the route writes it.',
  [`${CET_PATH}.generator.identicalMachines`]: 'Rdim = 1 is a family literal (one unit); the route writes it.',
};
/** The assembler supplies equipment kinds, service assignments and identifiers. */
const CET_ROUTE_WRITTEN: Readonly<Record<string, readonly string[]>> = {
  generator: ['kind', 'service', 'ecs', 'generatorId', 'generationId', 'groupId'],
  tank: ['kind', 'productionType', 'storageService', 'backup', 'connection', 'position', 'assemblyId', 'tankId',
    'groupId', 'generationId', 'generatorId'],
  secondary: ['groupId', 'networkId', 'storageAssemblyId'],
};
const CET_KEYS = {
  '': ['kind', 'location', 'backup', 'secondary', 'generator', 'tank', 'controller'],
  secondary: ['kind', 'heatedPipeLength', 'pipeInternalDiameter', 'identicalNetworks', 'distributionTemperature',
    'outsidePipe', 'primaryNetwork', 'greywaterRecovery', 'drawSchedule'],
  generator: ['upstreamSource', 'ducting', 'performance', 'limits', 'idleRatio', 'seasonalOperation', 'source', 'basis'],
  'generator.performance': ['kind', 'status', 'copPivot', 'absorbedPowerPivotW'],
  tank: ['volume', 'maximumTemperature', 'condenser', 'standingLossStatus', 'standingLossCoefficient', 'source', 'basis'],
  'tank.condenser': ['relativeHeight'],
  controller: ['baseSensorZone', 'programming'],
} as const satisfies Readonly<Record<string, readonly string[]>>;

/** A machine on extracted air has one field more. */
const cetGeneratorKeys = (generator: unknown): readonly string[] => isRecord(generator) && generator.upstreamSource === 'EXTRACT_AIR'
  ? [...CET_KEYS.generator, 'extractedAir'] : CET_KEYS.generator;

/**
 * REQ-080–082. Check the separate heat pump water heater. Each product field
 * must be present at its own path. Reject overrides of fixed conventions.
 */
function validateThermodynamicWaterHeater(hotWater: CompactThermodynamicWaterHeater, ventilation: CompactVentilation,
  need: NeedWithExpertReason,
  reasons: Array<{ inputPath: string; message: string }>): void {
  const generic = isRecord(hotWater.generator) && isRecord(hotWater.generator.performance) &&
    ['SOURCE_DEFAULT_COP', 'DECLARED_COP'].includes(hotWater.generator.performance.kind as string);
  const closed = (record: Record<string, unknown>, at: keyof typeof CET_KEYS) => {
    const path = at === '' ? CET_PATH : `${CET_PATH}.${at}`;
    const allowed: readonly string[] = generic && at === '' ? [...CET_KEYS[at], 'condenserCorrection']
      : at === 'generator' ? [...cetGeneratorKeys(record), ...(generic ? ['compressorControl'] : [])]
        : generic && at === 'generator.performance' ? (record.kind === 'SOURCE_DEFAULT_COP'
          ? ['kind', 'absorbedPowerPivotW'] : ['kind', 'declaredCopPivot', 'absorbedPowerPivotW'])
          : generic && at === 'controller' ? [...CET_KEYS[at], 'hysteresis', 'source', 'basis']
            : generic && at === 'tank' && record.standingLossStatus === 'SOURCE_DEFAULT_OTHER_TANK'
              ? CET_KEYS[at].filter(key => key !== 'standingLossCoefficient') : CET_KEYS[at];
    if (generic) for (const key of allowed) need(Object.hasOwn(record, key), `${path}.${key}`, 'Declare this own field explicitly.');
    for (const key of (generic ? Reflect.ownKeys(record) : Object.keys(record))
      .filter(key => typeof key !== 'string' || !allowed.includes(key))) {
      const keyPath = typeof key === 'string' ? `${path}.${key}` : path;
      reasons.push({ inputPath: keyPath, message: typeof key !== 'string' ? `Unknown thermodynamic water heater symbol field ${String(key)}.` : CET_FIXED_BY_METHOD[keyPath] ??
        (CET_ROUTE_WRITTEN[at]?.includes(key) ? 'The thermodynamic water heater family fixes this literal or wiring; the route writes it.'
          : key === 'distribution' ? 'A thermodynamic water heater cannot also declare an instantaneous distribution.'
            : at === 'tank' && key === 'controller' ? `Declare the thermostat at ${CET_PATH}.controller.`
              : 'Unknown thermodynamic water heater field.') });
    }
  };
  closed(hotWater as unknown as Record<string, unknown>, '');
  needTankPlace(hotWater, need);
  // REQ-095 / AMB-066: the identified CET base is unchanged; an installed element uses REQ-094's native contract.
  const backup: unknown = hotWater.backup;
  need(backup === 'NONE' || isRecord(backup), `${CET_PATH}.backup`,
    'Attest backup NONE only when no element is installed, or declare a complete type1 Joule element object.');
  if (isRecord(backup)) {
    const keys = ['nominalPowerW', 'zone', 'sensorZone', 'relativeHeight', 'programming', 'hysteresis', 'heatedFraction', 'source', 'basis'];
    for (const key of (generic ? Reflect.ownKeys(backup) : Object.keys(backup)))
      need(typeof key === 'string' && keys.includes(key), typeof key === 'string' ? `${CET_PATH}.backup.${key}` : `${CET_PATH}.backup`,
      typeof key === 'string' ? 'Unknown compact CET backup field; source-fixed setpoints and element identities belong to the adapter.'
        : `Unknown compact CET backup symbol field ${String(key)}.`);
    if (generic) for (const field of ['hysteresis', 'heatedFraction'] as const) {
      const selection = backup[field], path = `${CET_PATH}.backup.${field}`;
      need(isRecord(selection), path, 'Declare the complete backup control selection.');
      if (isRecord(selection)) {
        const keys = selection.status === 'ENTERED' ? ['status', field === 'hysteresis' ? 'kelvin' : 'fraction'] : ['status'];
        for (const key of keys) need(Object.hasOwn(selection, key), `${path}.${key}`, 'Declare this own field explicitly.');
        for (const key of Reflect.ownKeys(selection)) need(typeof key === 'string' && keys.includes(key),
          typeof key === 'string' ? `${path}.${key}` : path, `Unknown backup ${field} field ${String(key)}.`);
      }
    }
    try {
      if (hotWater.backup !== 'NONE') prepareIntegratedTankJouleBackup({ ...hotWater.backup,
        kind: 'INTEGRATED_TANK_JOULE_BACKUP', generatorId: 'compact-validation-cet-joule', identicalGenerators: 1 },
      'compact-validation-cet-base');
    } catch (error) { need(false, `${CET_PATH}.backup`, String(error)); }
  }

  const secondary: unknown = hotWater.secondary;
  need(isRecord(secondary), `${CET_PATH}.secondary`, 'Declare the direct storage secondary distribution.');
  if (isRecord(secondary)) {
    closed(secondary, 'secondary');
    need(secondary.kind === 'SINGLE_DWELLING_DIRECT_STORAGE_SECONDARY_ECS', `${CET_PATH}.secondary.kind`,
      'Select the single-dwelling direct storage secondary.');
    need(nonnegative(secondary.heatedPipeLength) || (isRecord(secondary.heatedPipeLength) &&
      secondary.heatedPipeLength.kind === 'SOURCE_EQ1730' && Object.keys(secondary.heatedPipeLength).length === 1),
    `${CET_PATH}.secondary.heatedPipeLength`, 'Declare a finite nonnegative entered length or exact SOURCE_EQ1730 election.');
    need(positive(secondary.pipeInternalDiameter), `${CET_PATH}.secondary.pipeInternalDiameter`, 'Declare a finite positive secondary diameter.');
    need(secondary.identicalNetworks === 1, `${CET_PATH}.secondary.identicalNetworks`, ONE_NETWORK_MESSAGE);
    need(Number.isFinite(secondary.distributionTemperature), `${CET_PATH}.secondary.distributionTemperature`,
      'Declare the secondary distribution temperature; it has no conventional value on this route.');
    for (const field of ['primaryNetwork', 'greywaterRecovery'] as const)
      need(secondary[field] === 'NONE', `${CET_PATH}.secondary.${field}`, 'Only NONE is admitted on this route.');
    need(secondary.drawSchedule === 'RESIDENTIAL_CONVENTIONAL_POSITIVE_DEMAND', `${CET_PATH}.secondary.drawSchedule`,
      'Select the residential conventional draw schedule.');
  }

  const generator: unknown = hotWater.generator;
  need(isRecord(generator), `${CET_PATH}.generator`, 'Declare the thermodynamic water heater product record (IdCET outputs).');
  if (isRecord(generator)) {
    closed(generator, 'generator');
    need(generator.upstreamSource === 'EXTERIOR_AIR' || generator.upstreamSource === 'EXTRACT_AIR', `${CET_PATH}.generator.upstreamSource`,
      'Select outdoor air (EXTERIOR_AIR, Eq. 1405) or extracted ventilation air (EXTRACT_AIR, Eq. 1407); ambient-air and ground or water sources are not calculated. ' + AIR_OF_UNHEATED_SPACE);
    validateExtractedAir(generator, ventilation, need);
    need(generator.ducting === 'NON_DUCTED', `${CET_PATH}.generator.ducting`,
      'Attest a non-ducted unit (Eq1442); ducted upstream auxiliaries are not modelled.');
    const performance = generator.performance;
    need(isRecord(performance), `${CET_PATH}.generator.performance`,
      'Declare the IdCET pivot { kind: MEASURED_PIVOT, status, copPivot, absorbedPowerPivotW } at 45 °C water with outdoor air at 7 °C (Figure 126) or extracted air at 20 °C (Figure 127).');
    if (isRecord(performance)) {
      closed(performance, 'generator.performance');
      need(generic || performance.kind === 'MEASURED_PIVOT', `${CET_PATH}.generator.performance.kind`,
        'Select MEASURED_PIVOT, SOURCE_DEFAULT_COP or DECLARED_COP; full measured grids are outside this compact carrier.');
      if (generic) {
        if (performance.kind === 'DECLARED_COP') need(positive(performance.declaredCopPivot),
          `${CET_PATH}.generator.performance.declaredCopPivot`, 'Declare the finite positive manufacturer COP at 45 °C water with outdoor air at 7 °C or extracted air at 20 °C.');
      } else {
        need(performance.status === 'CERTIFIED' || performance.status === 'JUSTIFIED', `${CET_PATH}.generator.performance.status`,
          'Declare the pivot status CERTIFIED or JUSTIFIED.', { code: 'SOURCE_STATUS_REQUIRED' });
        need(positive(performance.copPivot), `${CET_PATH}.generator.performance.copPivot`, 'Declare the finite positive IdCET pivot COP.');
      }
      need(positive(performance.absorbedPowerPivotW), `${CET_PATH}.generator.performance.absorbedPowerPivotW`,
        'Declare the finite positive actual pivot absorbed power in W.');
    }
    if (generic) need(generator.compressorControl === 'ON_OFF', `${CET_PATH}.generator.compressorControl`,
      'Attest the actual ON_OFF compressor; variable operation is outside this admission.');
    const limits = generator.limits;
    need(isRecord(limits) && ['NONE', 'EITHER', 'BOTH'].includes(limits.selector as string), `${CET_PATH}.generator.limits`,
      'Declare Lim_θ of the installed product: selector NONE, or EITHER/BOTH with both limit temperatures.');
    if (isRecord(limits)) {
      const limitKeys = limits.selector === 'NONE' ? ['selector'] : ['selector', 'minimumOutdoorAirC', 'maximumDownstreamWaterC'];
      if (generic) for (const key of limitKeys) need(Object.hasOwn(limits, key), `${CET_PATH}.generator.limits.${key}`, 'Declare this own field explicitly.');
      for (const key of (generic ? Reflect.ownKeys(limits) : Object.keys(limits))
        .filter(key => typeof key !== 'string' || !limitKeys.includes(key)))
        reasons.push({ inputPath: typeof key === 'string' ? `${CET_PATH}.generator.limits.${key}` : `${CET_PATH}.generator.limits`, message: limits.selector === 'NONE'
          ? `Selector NONE takes no other field; remove ${String(key)}, or select EITHER or BOTH with both limit temperatures.`
          : 'Unknown operating-limit field.' });
      if (limits.selector === 'EITHER' || limits.selector === 'BOTH')
        for (const field of ['minimumOutdoorAirC', 'maximumDownstreamWaterC'] as const)
          need(Number.isFinite(limits[field]), `${CET_PATH}.generator.limits.${field}`, 'Declare the finite limit temperature.');
    }
    const idle = generator.idleRatio;
    const measuredIdle = isRecord(idle) && (idle.status === 'CERTIFIED' || idle.status === 'JUSTIFIED');
    need(isRecord(idle) && (measuredIdle || idle.status === 'SOURCE_DEFAULT'), `${CET_PATH}.generator.idleRatio`,
      generic ? 'Declare generic idle ratio: SOURCE_DEFAULT or CERTIFIED/JUSTIFIED with a finite ratio in [0, 1] (§8.23.3.6.1).' :
      'Declare Taux with its status: SOURCE_DEFAULT (0,02, Eq2250) when the test reports no auxiliaries (I_aux = 0), or ' +
      'CERTIFIED or JUSTIFIED with ratio 0 (Eq2251) when it includes them (I_aux = 1).');
    if (isRecord(idle)) {
      if (generic) for (const key of measuredIdle ? ['status', 'ratio'] : ['status'])
        need(Object.hasOwn(idle, key), `${CET_PATH}.generator.idleRatio.${key}`, 'Declare this own field explicitly.');
      for (const key of (generic ? Reflect.ownKeys(idle) : Object.keys(idle))
        .filter(key => typeof key !== 'string' || !(measuredIdle ? ['status', 'ratio'] : ['status']).includes(key)))
        reasons.push({ inputPath: typeof key === 'string' ? `${CET_PATH}.generator.idleRatio.${key}` : `${CET_PATH}.generator.idleRatio`,
          message: measuredIdle || key !== 'ratio' ? (generic ? `Unknown idle-ratio field ${String(key)}.` : 'Unknown idle-ratio field.')
            : generic ? 'The SOURCE_DEFAULT Taux carries no ratio; §8.23.3.6.1 fixes Taux = 0,02.'
              : `The SOURCE_DEFAULT Taux carries no ratio; Eq2250 fixes 0,02. ${IDCET_IDLE_RATIO_PAIRS}` });
      // REQ-081 / §9.22.3.5.1–2: an IdCET unit's certified or justified Taux is 0 with the pivot's status.
      const pivotStatus = isRecord(performance) ? performance.status : undefined;
      const issue = !generic && measuredIdle && (pivotStatus === 'CERTIFIED' || pivotStatus === 'JUSTIFIED')
        ? idcetIdleRatioIssue(idle as { status: string; ratio?: unknown }, pivotStatus) : undefined;
      if (measuredIdle && !issue) need(unitInterval(idle.ratio), `${CET_PATH}.generator.idleRatio.ratio`, 'Declare Taux in [0, 1].');
      if (issue) reasons.push({ inputPath: `${CET_PATH}.generator.idleRatio.${issue.field}`, message: issue.message });
    }
    need(generator.seasonalOperation === 'ALL_YEAR', `${CET_PATH}.generator.seasonalOperation`,
      'Declare the season by meaning; only ALL_YEAR is admitted on this compact route.');
    need(named(generator.source), `${CET_PATH}.generator.source`, 'Attribute the product record.');
    need(isBasis(generator.basis), `${CET_PATH}.generator.basis`, 'Declare whether the unit is actual or reference equipment.');
  }

  const tank: unknown = hotWater.tank;
  need(isRecord(tank), `${CET_PATH}.tank`, 'Declare the integrated tank: volume, product maximum, condenser height, UA_s and its status.');
  if (isRecord(tank)) {
    closed(tank, 'tank');
    need(positive(tank.volume), `${CET_PATH}.tank.volume`, 'Declare the finite positive tank volume (the IdCET assembly Vtot), litres.');
    need(tankMaximumInRange(tank.maximumTemperature), `${CET_PATH}.tank.maximumTemperature`, TANK_MAXIMUM_MESSAGE);
    const condenser = tank.condenser;
    need(isRecord(condenser), `${CET_PATH}.tank.condenser`, 'Declare the condenser relative height (h_rel_ech_base).');
    if (isRecord(condenser)) {
      closed(condenser, 'tank.condenser');
      need(unitInterval(condenser.relativeHeight), `${CET_PATH}.tank.condenser.relativeHeight`,
        'Declare the condenser relative height in [0, 1].');
    }
    const electedLoss = generic && tank.standingLossStatus === 'SOURCE_DEFAULT_OTHER_TANK';
    need(electedLoss || tank.standingLossStatus === 'CERTIFIED' || tank.standingLossStatus === 'JUSTIFIED', `${CET_PATH}.tank.standingLossStatus`,
      generic ? 'Select CERTIFIED/JUSTIFIED with entered UA_s, or coefficient-free SOURCE_DEFAULT_OTHER_TANK (Tableau 282).' :
      'UA_s belongs to the IdCET triplet, whose status is « Statut_donnée_UA=0 » or « =1 » only (§9.22.3.5.2, A:47442–47443, ' +
      'A:47460–47462). Declare CERTIFIED or JUSTIFIED. The Tableau 282 default requires a generic product declaration.');
    if (!electedLoss) need(nonnegative(tank.standingLossCoefficient), `${CET_PATH}.tank.standingLossCoefficient`,
      'Declare the finite nonnegative UA_s (W/K) of the IdCET triplet.');
    need(named(tank.source), `${CET_PATH}.tank.source`, 'Attribute the tank declaration.');
    need(isBasis(tank.basis), `${CET_PATH}.tank.basis`, 'Declare whether the tank is actual or reference equipment.');
  }

  const controller: unknown = hotWater.controller;
  need(isRecord(controller), `${CET_PATH}.controller`, 'Declare the base thermostat sensor zone and programming.');
  if (isRecord(controller)) {
    closed(controller, 'controller');
    need([1, 2, 3, 4].includes(controller.baseSensorZone as number), `${CET_PATH}.controller.baseSensorZone`,
      'Declare the thermostat base sensor zone 1–4.');
    need(['PERMANENT', 'NIGHT_ONLY', 'DAY_ONLY'].includes(controller.programming as string), `${CET_PATH}.controller.programming`,
      'Declare the base programming PERMANENT, NIGHT_ONLY or DAY_ONLY.');
    if (generic) {
      need(named(controller.source), `${CET_PATH}.controller.source`, 'Attribute the actual controller declaration.');
      need(isBasis(controller.basis), `${CET_PATH}.controller.basis`, 'Declare the controller basis.');
      const hysteresis = controller.hysteresis;
      need(isRecord(hysteresis), `${CET_PATH}.controller.hysteresis`, 'Declare ENTERED hysteresis or explicitly elect SOURCE_DEFAULT_2K.');
      if (isRecord(hysteresis)) {
        const keys = hysteresis.status === 'ENTERED' ? ['status', 'kelvin'] : ['status'];
        for (const key of keys) need(Object.hasOwn(hysteresis, key), `${CET_PATH}.controller.hysteresis.${key}`, 'Declare this own field explicitly.');
        for (const key of Reflect.ownKeys(hysteresis)) need(typeof key === 'string' && keys.includes(key),
          typeof key === 'string' ? `${CET_PATH}.controller.hysteresis.${key}` : `${CET_PATH}.controller.hysteresis`,
          `Unknown hysteresis field ${String(key)}.`);
        need(hysteresis.status === 'SOURCE_DEFAULT_2K' || (hysteresis.status === 'ENTERED' && nonnegative(hysteresis.kelvin) &&
          (hysteresis.kelvin as number) <= 20), `${CET_PATH}.controller.hysteresis`, 'Select SOURCE_DEFAULT_2K or an entered hysteresis in [0, 20] K.');
      }
    }
  }
  if (generic) {
    const correction: unknown = 'condenserCorrection' in hotWater ? hotWater.condenserCorrection : undefined;
    need(isRecord(correction), `${CET_PATH}.condenserCorrection`, 'Explicitly elect AMB_063_CONVENTIONAL_UAHX or declare product UA with status and source.');
    if (isRecord(correction)) {
      const keys = correction.kind === 'DECLARED_PRODUCT_UA' ? ['kind', 'status', 'transferCoefficient', 'source'] : ['kind'];
      for (const key of keys) need(Object.hasOwn(correction, key), `${CET_PATH}.condenserCorrection.${key}`, 'Declare this own field explicitly.');
      for (const key of Reflect.ownKeys(correction)) need(typeof key === 'string' && keys.includes(key),
        typeof key === 'string' ? `${CET_PATH}.condenserCorrection.${key}` : `${CET_PATH}.condenserCorrection`,
        `Unknown condenser correction field ${String(key)}.`);
      need(correction.kind === 'AMB_063_CONVENTIONAL_UAHX' || correction.kind === 'DECLARED_PRODUCT_UA', `${CET_PATH}.condenserCorrection.kind`, 'Select an admitted condenser correction.');
      if (correction.kind === 'DECLARED_PRODUCT_UA') {
        need(correction.status === 'CERTIFIED' || correction.status === 'JUSTIFIED', `${CET_PATH}.condenserCorrection.status`, 'Declare product UA status CERTIFIED or JUSTIFIED.');
        need(positive(correction.transferCoefficient), `${CET_PATH}.condenserCorrection.transferCoefficient`, 'Declare finite positive product UA in W/K; its status is attribution without a multiplier.');
        need(named(correction.source), `${CET_PATH}.condenserCorrection.source`, 'Attribute the product condenser UA.');
      }
    }
  }
}

const unitInterval = (value: unknown) => nonnegative(value) && (value as number) <= 1;

/**
 * A solarized buffer excludes an independent split paired with a shared heat pump,
 * a combi boiler or electric heating and a standalone gas water heater.
 */
export function declaresIndependentCoolerBesideSharedOrGasEcs(input: CompactResidentialInput): boolean {
  const installation = input.installation as { kind?: unknown; cooling?: unknown } | undefined;
  return installation?.cooling !== undefined && (installation.kind === HP_INSTALLATION || installation.kind === RADIATOR_INSTALLATION || isCompactSharedGasRadiator(input) ||
    isCompactStandaloneGasHotWater(input));
}
function isCompactStandaloneGasHotWater(input: CompactResidentialInput): input is CompactStandaloneGasHotWaterInput {
  const installation = input == null ? undefined : Object.getOwnPropertyDescriptor(input, 'installation');
  if (!installation || !('value' in installation) || installation.value === null || typeof installation.value !== 'object') return false;
  const kind = Object.getOwnPropertyDescriptor(installation.value, 'kind');
  return kind !== undefined && 'value' in kind && kind.value === 'DIRECT_JOULE_WITH_STANDALONE_INSTANTANEOUS_GAS_ECS';
}
function isCompactSharedGasRadiator(input: CompactResidentialInput): input is CompactSharedGasRadiatorInput {
  const installation = input == null ? undefined : Object.getOwnPropertyDescriptor(input, 'installation');
  if (!installation || !('value' in installation) || installation.value === null || typeof installation.value !== 'object') return false;
  const kind = Object.getOwnPropertyDescriptor(installation.value, 'kind');
  return kind !== undefined && 'value' in kind && kind.value === 'SHARED_NATURAL_GAS_CONDENSING_RADIATORS_INSTANTANEOUS_ECS';
}
function isCompactGasRadiator(input: CompactResidentialInput): input is CompactGasRadiatorInput {
  const installation = input == null ? undefined : Object.getOwnPropertyDescriptor(input, 'installation');
  if (!installation || !('value' in installation) || installation.value === null || typeof installation.value !== 'object') return false;
  const kind = Object.getOwnPropertyDescriptor(installation.value, 'kind');
  return kind !== undefined && 'value' in kind && ['NATURAL_GAS_CONDENSING_RADIATORS_INSTANTANEOUS_ELECTRIC_ECS',
    'NATURAL_GAS_CONDENSING_RADIATORS_SEPARATE_ELECTRIC_STORAGE_ECS',
    'NATURAL_GAS_CONDENSING_RADIATORS_SEPARATE_THERMODYNAMIC_ECS'].includes(kind.value);
}
function isCompactPelletComplementary(input: CompactResidentialInput): input is CompactPelletComplementaryInput {
  const installation = input == null ? undefined : Object.getOwnPropertyDescriptor(input, 'installation');
  if (!installation || !('value' in installation) || installation.value === null || typeof installation.value !== 'object') return false;
  const kind = Object.getOwnPropertyDescriptor(installation.value, 'kind');
  return kind !== undefined && 'value' in kind && isPelletComplementaryTopology(kind.value);
}
/**
 * Author the explicit evaluation request of a compact house. The caller's own `assumptions[]`
 * (same shape as the request's) are appended to the authored request's assumptions unchanged.
 *
 * The shared heat pump uses the first Th-BC outdoor temperature for its connected Th-C tank.
 * A Th-D-only study can omit that year. Each requested indicator checks its own weather at evaluation.
 * The optional photovoltaic block is validated separately and adds one component to the graph.
 */
export function authorCompactResidential(input: CompactResidentialInput,
  weather: ResidentialEvaluationWeather): CompactResidentialResult {
  const reasons = validateCompactInput(input);
  if (reasons.length > 0) return { status: 'invalid', reasons };
  // A heat pump on the ground has the layout of one on outdoor air.
  const layout = layoutOfSharedPump(input);
  if ('reason' in layout) return { status: 'invalid', reasons: [layout.reason] };
  input = layout.input;
  try {
    const seasonalNetworkConnections = captureThCSeasonalNetworkConnections(input, 'seasonalNetworkConnections');
    input = Object.create(Object.getPrototypeOf(input), { ...Object.getOwnPropertyDescriptors(input),
      seasonalNetworkConnections: { value: seasonalNetworkConnections, enumerable: true, writable: true, configurable: true } }) as CompactAssembledInput;
  } catch (error) {
    if (error instanceof ThCSeasonalNetworkInputError) return { status: 'invalid', reasons: [{
      inputPath: error.inputPath, code: 'INVALID_DECLARATION', message: error.message }] };
    throw error;
  }
  const descriptor = Object.getOwnPropertyDescriptor(input, 'assumptions');
  const callerAssumptions = descriptor === undefined ? undefined
    : globalThis.structuredClone(descriptor.value as ResidentialHouseRequest['assumptions']);
  const placed = placeSeveralExtractions(input.ventilation);
  if ('reasons' in placed) return { status: 'invalid', reasons: placed.reasons };
  if (placed.ventilation !== input.ventilation) input = { ...input, ventilation: placed.ventilation } as CompactAssembledInput;
  const authored = authorCompactResidentialFamily(input, weather);
  if (authored.status !== 'authored') return authored;
  const composed = completeNativeComposed(authored.graph, callerAssumptions);
  if (composed.status !== 'composed') return { status: 'invalid', reasons: [{ inputPath: 'installation', code: 'UNSUPPORTED_TOPOLOGY',
    message: `This house requires an installation graph: ${composed.reason}` }] };
  return { status: 'authored', request: composed.request, provenance: authored.provenance, derived: authored.derived };
}

/** Caller claims use the native request addresses and are appended after authoring claims. */
function completeNativeComposed(native: ComposedRequestOutcome,
  callerAssumptions: ResidentialHouseRequest['assumptions'] | undefined): ComposedRequestOutcome {
  if (native.status !== 'composed' || callerAssumptions === undefined) return native;
  const modeClaim = callerAssumptions.find(claim => /^(?:dh|thc)(?:\.|\[|$)/.test(claim.inputPath));
  if (modeClaim !== undefined) return { status: 'unsupported', family: native.family,
    reason: `Caller claim ${modeClaim.inputPath} requires an installation graph address.` };
  const assumptions = [...native.request.assumptions];
  for (const claim of callerAssumptions) if (!assumptions.some(existing => sameDeclaration(existing, claim))) assumptions.push(claim);
  return { ...native, request: { ...native.request, assumptions } };
}
function authorCompactResidentialFamily(input: CompactAssembledInput,
  weather: ResidentialEvaluationWeather): CompactNativeFamilyResult {
  // Inspect selected heat-pump and assessed ventilation records before reading their values.
  // Leave descriptors on unrelated fields intact.
  if (isRecord(input)) {
    const descriptors: PropertyDescriptorMap = Object.getOwnPropertyDescriptors(input);
    for (const key of ['installation', 'ventilation'] as const) {
      const descriptor = descriptors[key];
      if ((descriptor === undefined && key in input) || (descriptor !== undefined &&
          (!descriptor.enumerable || !Object.hasOwn(descriptor, 'value'))))
        return { status: 'invalid', reasons: [{ inputPath: key, message: 'Equipment selection requires original enumerable own data.' }] };
      if (descriptor === undefined || !isRecord(descriptor.value)) continue;
      const record = descriptor.value;
      const kind = Object.getOwnPropertyDescriptor(record, 'kind');
      if ((kind === undefined && 'kind' in record) || (kind !== undefined &&
          (!kind.enumerable || !Object.hasOwn(kind, 'value'))))
        return { status: 'invalid', reasons: [{ inputPath: `${key}.kind`, message: 'Equipment kind requires original enumerable own data.' }] };
      if (key === 'installation' && (kind?.value === HP_INSTALLATION || kind?.value === RADIATOR_INSTALLATION)) {
        try {
          const installed = Object.getOwnPropertyDescriptors(record);
          const hp = captureOwnedField<HpTechnical>(record, 'hp', 'installation.hp');
          installed.hp = { ...installed.hp, value: hp };
          descriptors.installation = { ...descriptor, value: Object.create(Object.getPrototypeOf(record), installed) };
        } catch (error) { return { status: 'invalid', reasons: [{ inputPath: error instanceof OwnDataInputError ? error.inputPath : 'installation.hp', message: String(error) }] }; }
      }
      if (key === 'ventilation' && (kind?.value === HP_VENTILATION || kind?.value === BAHIA_VENTILATION || kind?.value === DECLARED_HYGRO)) {
        try { descriptors.ventilation = { ...descriptor, value: captureOwnedField(input, key, key) }; }
        catch (error) { return { status: 'invalid', reasons: [{ inputPath: error instanceof OwnDataInputError ? error.inputPath : 'ventilation', message: String(error) }] }; }
      }
    }
    input = Object.create(Object.getPrototypeOf(input), descriptors) as CompactAssembledInput;
  }
  if (isCompactStandaloneGasHotWater(input)) return authorCompactStandaloneGasHotWater(input, weather, authorCompactHouse);
  if (isCompactManualLog(input)) return authorCompactManualLog(input, weather, authorCompactHouse);
  if (isCompactPelletComplementary(input)) return authorCompactPelletComplementary(input, weather, authorCompactHouse);
  if (isCompactSharedGasRadiator(input)) return authorCompactSharedGasRadiator(input, weather, authorCompactHouse);
  if (isCompactGasRadiator(input)) return authorCompactGasRadiator(input, weather, authorCompactHouse);
  // REQ-078/086. Capture original radiator equipment records before copying or reading weather.
  if (isCompactHeatingOnlyRadiator(input)) {
    const descriptors = Object.getOwnPropertyDescriptors(input);
    // REQ-093: inspect the optional nested backup before any validator/JSON access.
    const installationDescriptor = descriptors.installation;
    const installation = input.installation;
    const coolingDescriptor = Object.getOwnPropertyDescriptor(installation, 'cooling');
    if ((coolingDescriptor === undefined && 'cooling' in installation) || (coolingDescriptor !== undefined &&
        (!coolingDescriptor.enumerable || !Object.hasOwn(coolingDescriptor, 'value'))))
      return { status: 'invalid', reasons: [{ inputPath: 'installation.cooling', message: 'Installed cooling requires original enumerable own data.' }] };
    if (coolingDescriptor !== undefined && coolingDescriptor.value !== undefined) {
      try {
        const installedDescriptors = Object.getOwnPropertyDescriptors(installation);
        installedDescriptors.cooling = { ...coolingDescriptor, value: captureOwnedField(installation, 'cooling', 'installation.cooling') };
        descriptors.installation = { ...installationDescriptor, value: Object.create(Object.getPrototypeOf(installation), installedDescriptors) };
      } catch (error) { return { status: 'invalid', reasons: [{ inputPath: 'installation.cooling', message: String(error) }] }; }
    }
    const backupDescriptor = Object.getOwnPropertyDescriptor(installation, 'heatingBackup');
    if ((backupDescriptor === undefined && 'heatingBackup' in installation) || (backupDescriptor !== undefined &&
        (!backupDescriptor.enumerable || !Object.hasOwn(backupDescriptor, 'value'))))
      return { status: 'invalid', reasons: [{ inputPath: 'installation.heatingBackup',
        message: 'Installed heating backup requires original enumerable own data.' }] };
    if (backupDescriptor !== undefined && backupDescriptor.value !== undefined) {
      try {
        const installedDescriptors = Object.getOwnPropertyDescriptors(descriptors.installation.value);
        installedDescriptors.heatingBackup = { ...backupDescriptor,
          value: captureOwnedField(installation, 'heatingBackup', 'installation.heatingBackup') };
        descriptors.installation = { ...installationDescriptor,
          value: Object.create(Object.getPrototypeOf(installation), installedDescriptors) };
      } catch (error) { return { status: 'invalid', reasons: [{ inputPath: 'installation.heatingBackup', message: String(error) }] }; }
    }
    for (const key of ['ceilingFan', 'photovoltaic'] as const) {
      const descriptor = Object.getOwnPropertyDescriptor(input, key);
      if ((descriptor === undefined && key in input) || (descriptor !== undefined &&
          (!descriptor.enumerable || !Object.hasOwn(descriptor, 'value'))))
        return { status: 'invalid', reasons: [{ inputPath: key, message: 'Installed companion requires original enumerable own data.' }] };
      if (descriptor !== undefined && descriptor.value !== undefined) {
        try { descriptors[key] = { ...descriptor, value: captureOwnedField(input, key, key) }; }
        catch (error) { return { status: 'invalid', reasons: [{ inputPath: key, message: String(error) }] }; }
      }
    }
    input = Object.create(Object.getPrototypeOf(input), descriptors) as CompactHeatingOnlyRadiatorInput;
  }
  const photovoltaic: unknown = (input as { photovoltaic?: unknown } | undefined)?.photovoltaic;
  const pvReasons = photovoltaic === undefined ? [] : validateCompactPhotovoltaic(photovoltaic);
  // The shared heat pump and ordinary families own their components; PV is placed on that graph only.
  const house = authorCompactHouse(input, weather);
  if (house.status === 'invalid') return pvReasons.length === 0 ? house : { status: 'invalid', reasons: [...house.reasons, ...pvReasons] };
  if (pvReasons.length > 0) return { status: 'invalid', reasons: pvReasons };
  if (photovoltaic === undefined) return house;
  if (house.graph === undefined) throw new Error('Compact authoring must emit its installation graph before photovoltaic placement.');
  const native = withCompactGraphPhotovoltaic({ graph: house.graph, provenance: house.provenance }, photovoltaic as CompactPhotovoltaic);
  return { ...house, graph: native.graph, provenance: native.provenance };
}

/** Th-C and Th-D share the selected fixed or assessed ventilation declaration. */
function authorCompactFixedSingleFlow(v: CompactFixedSingleFlowVentilation, buildingId: string, groupId: string) {
  const systemId = `${buildingId}-fixed-sf`;
  const system: DhSingleFlowExtractionSystem = { kind: 'FIXED_RESIDENTIAL_SINGLE_FLOW_EXTRACTION',
    groupId, systemId, usage: 'INDIVIDUAL_HOUSE',
    extract: { groupId, systemId, mouthId: `${systemId}-extract`, usage: 'INDIVIDUAL_HOUSE',
      systemKind: 'SINGLE_FLOW', direction: 'EXTRACT',
      baseFlow: cubicMetersPerHour(v.extract.baseFlowM3PerHour), peakFlow: cubicMetersPerHour(v.extract.peakFlowM3PerHour),
      overrun: v.extract.overrun, leakageClass: v.extract.leakageClass, ducts: v.extract.ducts },
    fans: { extractBaseW: v.fans.baseW, extractPeakW: v.fans.peakW, peakHoursPerWeek: v.fans.peakHoursPerWeek },
    extras: { mechanicalSupply: 'NONE', heatRecovery: 'NONE', exhaustAirRecovery: 'NONE',
      climaticWell: 'NONE', hydraulicWell: 'NONE', mechanicalOverventilation: 'NONE', recirculation: 'NONE' } };
  const airInlets = { kind: 'fixed-exterior' as const, usage: 'INDIVIDUAL_HOUSE' as const, groupId,
    module: cubicMetersPerHour(v.inlets.moduleM3PerHour), reverseFlowFactor: v.inlets.reverseFlowFactor };
  const several = severalOf(v), installed = several === undefined ? system : authorSeveralExtractions(system, several, buildingId);
  return { systemId: installed.systemId, system: installed, airInlets, assessedVentilationYear: undefined };
}
function authorCompactAssessedHygro(v: CompactAssessedHygroVentilation, buildingId: string, groupId: string) {
  // ✅ BAHIA V12 Table31a F4/1SdB/1WC; Table17 Premium MW=Cdep2.
  // ✅ Annexe III §6.2/Table57/Article3: C21 135 + bathroom30 + W13 30; independent timed Dugd7.
  const assessedFlow = 61, assessedPeak = 195, dugd = 7;
  const assessedBase = (168 * assessedFlow - dugd * assessedPeak) / (168 - dugd);
  // F4/1SdB/1WC explicitly excludes combined bathrooms and other wet rooms.
  const systemId = `${buildingId}-hygro`;
  const inletReference = 'CCFAT GS14V/VMC-SF-HYGRO rev03 §4.21–4.22; BAHIA V12 Table31a F4 Hygro B Smea=101.1/r=1';
  const system: DhAssessedHygroExtractionSystem = {
    kind: 'ASSESSED_HYGRO_RESIDENTIAL_SINGLE_FLOW_EXTRACTION', systemId, groupId,
    usage: 'INDIVIDUAL_HOUSE',
    extract: { groupId, systemId, mouthId: `${systemId}-extract`, usage: 'INDIVIDUAL_HOUSE',
      systemKind: 'SINGLE_FLOW', direction: 'EXTRACT', leakageClass: v.leakageClass, ducts: v.ducts,
      assessment: { id: assessmentId, certification: v.certification,
        equivalentFlow: cubicMetersPerHour(assessedFlow), peakFlow: cubicMetersPerHour(assessedPeak),
        peakHoursPerWeek: dugd, overrunFactor: 1.09,
        installedCompositionReference: v.installedCompositionReference,
        durationReference: v.controlReference, inletCharacteristicReference: inletReference } },
    fans: { extractBaseW: v.fanBaseW, extractPeakW: v.fanPeakW, peakHoursPerWeek: dugd },
    extras: { mechanicalSupply: 'NONE', heatRecovery: 'NONE', exhaustAirRecovery: 'NONE',
      climaticWell: 'NONE', hydraulicWell: 'NONE', mechanicalOverventilation: 'NONE', recirculation: 'NONE' },
  };
  const assessedVentilationYear = { assessmentId, applicability: 'FULL_EVALUATED_YEAR' as const,
    applicabilityReference: v.applicabilityReference, fanPowerReference: v.fanPowerReference,
    inletCharacteristicReference: inletReference, inletTopology: 'fixed-exterior' as const };
  const airInlets = { kind: 'fixed-exterior' as const, usage: 'INDIVIDUAL_HOUSE' as const, groupId,
    module: cubicMetersPerHour(101.1), reverseFlowFactor: 1 };
  return { systemId, system, airInlets, assessedVentilationYear,
    assessed: { assessedFlowM3PerHour: assessedFlow, assessedPeakM3PerHour: assessedPeak, assessedBaseM3PerHour: assessedBase } };
}

/** REQ-061: transport the exact closed row into the existing native assessed SF contract. */
function authorCompactBahiaHygro(v: CompactBahiaV12HygroVentilation, buildingId: string, groupId: string) {
  const row = compactBahiaRow(v.profile);
  if (row === undefined) throw new Error('Validated BAHIA profile lost its source row.');
  // ✅ §6.2/Table57: explicitly independent timed controls elect7h; note3 linked controls are refused.
  const dugd = 7, assessedFlow = row.equivalentFlow, assessedPeak = row.peak;
  const assessedBase = (168 * assessedFlow - dugd * assessedPeak) / (168 - dugd);
  const systemId = `${buildingId}-hygro`;
  const selectedAssessmentId = `BAHIA-14.5/17-2266_V12:${v.kind}:${v.profile}`;
  const inletReference = `CCFAT GS14V/VMC-SF-HYGRO rev03 §4.21–4.22; BAHIA V12 ${v.profile} Smea=${row.smea}/r=1`;
  const system: DhAssessedHygroExtractionSystem = {
    kind: 'ASSESSED_HYGRO_RESIDENTIAL_SINGLE_FLOW_EXTRACTION', systemId, groupId, usage: 'INDIVIDUAL_HOUSE',
    extract: { groupId, systemId, mouthId: `${systemId}-extract`, usage: 'INDIVIDUAL_HOUSE',
      systemKind: 'SINGLE_FLOW', direction: 'EXTRACT', leakageClass: v.leakageClass, ducts: v.ducts,
      assessment: { id: selectedAssessmentId, certification: v.certification,
        equivalentFlow: cubicMetersPerHour(assessedFlow), peakFlow: cubicMetersPerHour(assessedPeak),
        peakHoursPerWeek: dugd, overrunFactor: row.cdep2,
        installedCompositionReference: v.installedCompositionReference,
        durationReference: `${v.controlReference}; ${v.control.kind}: ${v.control.source}`,
        inletCharacteristicReference: inletReference } },
    fans: { extractBaseW: v.fanBaseW, extractPeakW: v.fanPeakW, peakHoursPerWeek: dugd },
    extras: { mechanicalSupply: 'NONE', heatRecovery: 'NONE', exhaustAirRecovery: 'NONE',
      climaticWell: 'NONE', hydraulicWell: 'NONE', mechanicalOverventilation: 'NONE', recirculation: 'NONE' },
  };
  return { systemId, system,
    airInlets: { kind: 'fixed-exterior' as const, usage: 'INDIVIDUAL_HOUSE' as const, groupId,
      module: cubicMetersPerHour(row.smea), reverseFlowFactor: 1 },
    assessedVentilationYear: { assessmentId: selectedAssessmentId, applicability: 'FULL_EVALUATED_YEAR' as const,
      applicabilityReference: v.applicabilityReference, fanPowerReference: v.fanPowerReference,
      inletCharacteristicReference: inletReference, inletTopology: 'fixed-exterior' as const },
    assessed: { assessedFlowM3PerHour: assessedFlow, assessedPeakM3PerHour: assessedPeak, assessedBaseM3PerHour: assessedBase } };
}
function authorSelectedCompactHygro(v: CompactAssessedHygroVentilation | CompactBahiaV12HygroVentilation | CompactDeclaredHygroVentilation,
  buildingId: string, groupId: string) {
  if (isDeclaredHygro(v)) return authorDeclaredHygro(v, buildingId, groupId);
  return v.kind === BAHIA_VENTILATION ? authorCompactBahiaHygro(v, buildingId, groupId)
    : authorCompactAssessedHygro(v, buildingId, groupId);
}
/** The ventilation after `placeSeveralExtractions`: a list of systems has become its first one, with the list beside it. */
const oneSystem = <V extends CompactVentilation>(v: V) => v as Exclude<V, CompactSeveralExtractions>;
function authorCompactVentilation(v: Exclude<CompactVentilation, CompactSeveralExtractions>, buildingId: string, groupId: string) {
  return v.kind === 'FIXED_SINGLE_FLOW' ? authorCompactFixedSingleFlow(v, buildingId, groupId)
    : v.kind === 'FIXED_DOUBLE_FLOW' ? authorCompactDoubleFlow(v, buildingId, groupId)
    : isSupplyFlow(v) ? authorSupplyFlow(v, buildingId, groupId)
      : authorSelectedCompactHygro(v, buildingId, groupId);
}
function compactBahiaSourceDerivations(v: CompactVentilation) {
  if (v.kind !== BAHIA_VENTILATION) return [];
  return [{ inputPath: 'ventilation.profile', outputPath: 'dh.system.extract.assessment',
    rule: `${v.kind}/${v.profile}: BAHIA V12 Table31a/31b/17/21; actual component multiset; CCFAT §4.22 Smea/r equivalent; independent Table57 Dugd7` },
  ...(v.sde === undefined ? [] : [{ inputPath: 'ventilation.sde',
    outputPath: 'building.zones[0].groups[0].residentialBbioVentilationSystems[0].hygieneFlow',
    rule: `BAHIA V12 AnnexA.1 non-shower ${v.sde.category}; actual OTHER hygiene, not bathroom/shower; ${v.sde.classificationReference}` }])];
}
/** Attribute the BAHIA selection to its assessment and any SdE hygiene flow it determines. */
function compactBahiaCallerAssumptions(v: CompactVentilation, graphPaths: { ventilation: string }): ReadonlyArray<readonly [string, string] | readonly [string, string, string]> {
  if (v.kind !== BAHIA_VENTILATION) return [];
  return [[`${graphPaths.ventilation}.system.extract.assessment.id`, `Caller explicitly selected ${v.kind}/${v.profile}`, `Explicit compact input or selected initial convention: dh.system.extract.assessment.id.`],
    [`${graphPaths.ventilation}.system.extract.assessment.installedCompositionReference`, v.installedCompositionReference, `Explicit compact input or selected initial convention: dh.system.extract.assessment.installedCompositionReference.`],
    [`${graphPaths.ventilation}.system.extract.assessment.durationReference`, v.control.source, `Explicit compact input or selected initial convention: dh.system.extract.assessment.durationReference.`],
    ...(v.sde === undefined ? [] : [['building.zones[0].groups[0].residentialBbioVentilationSystems[0].hygieneFlow',
      v.sde.classificationReference] as const])];
}

/** REQ-080–082/095. Build the measured or generic CET with the selected backup. */
function authorCompactCet(hotWater: CompactThermodynamicWaterHeater, buildingId: string, groupId: string,
  ecsEmitter: DhMiEcsDemandEmitter): ThermodynamicWaterHeaterSystem {
  const ecsGenerationId = `${buildingId}-ecs-generation`, networkId = `${buildingId}-ecs-network`;
  const assemblyId = `${buildingId}-ecs-tank-assembly`;
  const generic = isGenericCompactCet(hotWater);
  const controller = { baseSensorZone: hotWater.controller.baseSensorZone, programming: hotWater.controller.programming,
    hysteresis: generic ? hotWater.controller.hysteresis : CET_METHOD_CONVENTIONS.hysteresis.value };
  const loss: StandingLossDeclaration = hotWater.tank.standingLossStatus === 'SOURCE_DEFAULT_OTHER_TANK'
    ? { standingLossStatus: hotWater.tank.standingLossStatus }
    : { standingLossStatus: hotWater.tank.standingLossStatus, standingLossCoefficient: hotWater.tank.standingLossCoefficient };
  const condenserCorrection = generic ? hotWater.condenserCorrection : CET_METHOD_CONVENTIONS.condenserCorrection.value;
  const { extractedAir, limits } = hotWater.generator;
  const ecs: ThermodynamicWaterHeaterGenerator['ecs'] = extractedAir !== undefined
    ? { kind: 'AIR_EXTRACT_WATER_ECS', service: 'ECS', limits, performance: hotWater.generator.performance }
    : generic ? { kind: 'AIR_OUTDOOR_WATER_ECS', service: 'ECS', limits, performance: hotWater.generator.performance }
      : { kind: 'AIR_OUTDOOR_WATER_ECS', service: 'ECS', limits, performance: hotWater.generator.performance };
  const owner = { generatorId: `${buildingId}-ecs-cet`, generationId: ecsGenerationId, groupId };
  const cetGenerator: ThermodynamicWaterHeaterGenerator = { kind: 'EXTERIOR_AIR_THERMODYNAMIC_WATER_HEATER', ...owner,
    service: 'ECS', upstreamSource: hotWater.generator.upstreamSource, ducting: hotWater.generator.ducting,
    ...(extractedAir === undefined ? {} : { extractedAir: authorExtractedAir(extractedAir, buildingId) }),
    identicalMachines: CET_FAMILY_STRUCTURE.identicalMachines, // Family literal: one unit per house.
    ecs,
    idleRatio: hotWater.generator.idleRatio, compressorControl: generic ? hotWater.generator.compressorControl : CET_METHOD_CONVENTIONS.compressorControl.value,
    seasonalOperation: hotWater.generator.seasonalOperation };
  if (hotWater.backup === 'NONE') {
    return { kind: 'SINGLE_HOUSE_EXTERIOR_AIR_THERMODYNAMIC_WATER_HEATER', assemblyId,
      emitter: ecsEmitter,
      secondary: { ...hotWater.secondary, kind: 'SINGLE_DWELLING_DIRECT_STORAGE_SECONDARY_ECS', groupId,
        networkId, storageAssemblyId: assemblyId },
      tank: { kind: 'BASE_ONLY_THERMODYNAMIC_WATER_HEATER_TANK', ...owner, assemblyId, tankId: `${buildingId}-ecs-tank`,
        productionType: 0, storageService: 'ECS_ONLY', backup: hotWater.backup, connection: 'INTEGRATED_CONDENSER',
        volume: hotWater.tank.volume, maximumTemperature: hotWater.tank.maximumTemperature,
        condenser: { relativeHeight: hotWater.tank.condenser.relativeHeight },
        controller, position: tankPosition(hotWater.location), ...loss },
      generator: cetGenerator, location: hotWater.location, backup: hotWater.backup,
      condenserCorrection };
  } else {
    const backup: IntegratedTankJouleBackup = { ...hotWater.backup, kind: 'INTEGRATED_TANK_JOULE_BACKUP',
      generatorId: `${buildingId}-ecs-cet-joule-backup`, identicalGenerators: 1 };
    return { kind: 'SINGLE_HOUSE_EXTERIOR_AIR_THERMODYNAMIC_WATER_HEATER', assemblyId,
      emitter: ecsEmitter,
      secondary: { ...hotWater.secondary, kind: 'SINGLE_DWELLING_DIRECT_STORAGE_SECONDARY_ECS', groupId,
        networkId, storageAssemblyId: assemblyId },
      tank: { kind: 'THERMODYNAMIC_WATER_HEATER_TANK_WITH_INTEGRATED_JOULE', ...owner, assemblyId, tankId: `${buildingId}-ecs-tank`,
        productionType: 1, storageService: 'ECS_ONLY', backup, connection: 'INTEGRATED_CONDENSER',
        volume: hotWater.tank.volume, maximumTemperature: hotWater.tank.maximumTemperature,
        condenser: { relativeHeight: hotWater.tank.condenser.relativeHeight },
        controller, position: tankPosition(hotWater.location), ...loss },
      generator: cetGenerator, location: hotWater.location, backup,
      condenserCorrection };
  }
}

function authorCompactHouse(input: CompactResidentialConstructionInput,
  weather: ResidentialEvaluationWeather, manualLog?: ManualLogStoveWithElectricPrincipalComponent): CompactNativeFamilyResult {
  // A log stove and the principal electric emitters are one declared heating installation.
  // The direct Joule authoring path supplies their real electric product and independent tank.
  if (manualLog !== undefined && (input.installation.kind !== 'DIRECT_JOULE' ||
      input.installation.domesticHotWater.kind !== 'STORAGE' || input.installation.cooling !== undefined)) {
    return { status: 'invalid', reasons: [{ inputPath: 'installation',
      message: 'A manual log installation requires its principal electric heating and separate storage water heater.' }] };
  }
  const facts = captureCompactEnvelope(input);
  if (facts.status === 'invalid') return facts;
  const { geometry, screening, selectedAttic, need, reasons } = facts;
  const installation = input?.installation;
  if (isRecord(installation)) {
    const floorEmitter = installation.floorEmitter;
    const integratedFloor = installation.kind === HP_INSTALLATION || installation.kind === HEATING_ONLY_INSTALLATION;
    if (integratedFloor) need(isRecord(floorEmitter), 'installation.floorEmitter', 'Declare the integrated floor-emitter record.',
      { code: floorEmitter === undefined ? 'MISSING_FACT' : 'INVALID_DECLARATION' });
    else need(floorEmitter === undefined, 'installation.floorEmitter', 'This family has no integrated floor emitter.',
      { code: 'INVALID_DECLARATION' });
    if (isRecord(floorEmitter)) for (const key of Object.keys(floorEmitter))
      need(['floorInertia', 'ceilingBand', 'temporalControl', 'internalResistanceM2KPerW', 'storeyPlacement'].includes(key),
        `installation.floorEmitter.${key}`, 'Unknown compact floor-emitter field.', { code: 'INVALID_DECLARATION' });
  }
  if (reasons.length > 0) return { status: 'invalid', reasons };
  let ensembleInput: CapturedCeilingFanEnsemble | undefined;
  const ensembleDescriptor = input === undefined || input === null ? undefined : Object.getOwnPropertyDescriptor(input, 'ceilingFanEnsemble');
  if (ensembleDescriptor !== undefined || (input !== undefined && input !== null && 'ceilingFanEnsemble' in input)) {
    if (!ensembleDescriptor || !ensembleDescriptor.enumerable || !('value' in ensembleDescriptor))
      return { status: 'invalid', reasons: [{ inputPath: 'ceilingFanEnsemble', message: 'Ensemble selection requires stable own enumerable data.' }] };
    try { ensembleInput = captureCompactCeilingFanEnsemble(ensembleDescriptor.value); }
    catch (error) { return { status: 'invalid', reasons: [{ inputPath: error instanceof DhCeilingFanEnsembleInputError ? error.inputPath : 'ceilingFanEnsemble', message: String(error) }] }; }
  }
  const installationKind = input?.installation?.kind as string | undefined;
  const ventilationKind = input?.ventilation?.kind as string | undefined;
  const knownInstallation = installationKind === HP_INSTALLATION || installationKind === RADIATOR_INSTALLATION || installationKind === 'DIRECT_JOULE' ||
    installationKind === AIR_TO_AIR_INSTALLATION || isHeatingOnlyInstallationKind(installationKind);
  let exteriorBaseTemperatureProvenance: SiteExteriorBaseTemperatureProvenance | undefined;
  let outdoorLawConventionalProvenance: HeatingOutdoorLawConventionalProvenance | undefined;
  let exteriorBaseTemperatureInputPath = 'installation.heatingProgramming.exteriorBaseTemperature';
  const declaredInstallation = input?.installation;
  if (declaredInstallation !== null && typeof declaredInstallation === 'object') {
    const check = (control: unknown, eligible: boolean, path: string): void => {
      try { assertHeatingTable96Applicability(control, eligible); }
      catch (error) {
        if (!(error instanceof HeatingOutdoorLawInputError)) throw error;
        reasons.push({ inputPath: `${path}.${error.operand}`, message: error.message });
      }
    };
    check(declaredInstallation.heatingProgramming, false, 'installation.heatingProgramming');
    if ('hydraulic' in declaredInstallation && isRecord(declaredInstallation.hydraulic)) {
      const { flowControl, residualFlowM3PerHour, nominalFlowM3PerHour } = declaredInstallation.hydraulic;
      if (flowControl === 'VARIABLE') {
        need(validResidualFlow(residualFlowM3PerHour, nominalFlowM3PerHour), 'installation.hydraulic.residualFlowM3PerHour',
          'Declare a finite nonnegative minimum flow no greater than the positive nominal flow.');
      } else {
        need(residualFlowM3PerHour === undefined, 'installation.hydraulic.residualFlowM3PerHour',
          'Only variable flow accepts a minimum flow.');
      }
    }
    if ('hydraulic' in declaredInstallation) check(declaredInstallation.hydraulic?.temperatureControl,
      (installationKind === HP_INSTALLATION || installationKind === RADIATOR_INSTALLATION || isHeatingOnlyInstallationKind(installationKind)) &&
        declaredInstallation.hydraulic?.temperatureControl?.kind === 'OUTDOOR_MODULATED', 'installation.hydraulic.temperatureControl');
  }

  if (knownInstallation) {
    const programming = declaredInstallation.heatingProgramming;
    need(heatingPrograms.includes(programming?.kind), 'installation.heatingProgramming.kind',
      'Select fixed clock, clock with room control, or optimizer.');
    if (isRecord(programming)) for (const key of Object.keys(programming)) {
      need(key === 'kind' || key === 'exteriorBaseTemperature', 'installation.heatingProgramming.' + key,
        'Unknown heating programming field.');
    }
    try {
      const resolved = resolveSiteExteriorBaseTemperature(programming?.exteriorBaseTemperature, input.site);
      need(resolved.baseTemperature < 15, 'installation.heatingProgramming.exteriorBaseTemperature',
        'Heating programming requires an exterior base temperature below 15 °C.');
      exteriorBaseTemperatureProvenance = resolved.provenance;
    } catch (error) { reasons.push({ inputPath: error instanceof SiteExteriorBaseTemperatureInputError &&
      (error.operand === 'department' || error.operand === 'altitude') ? `site.${error.operand}`
        : 'installation.heatingProgramming.exteriorBaseTemperature', message: String(error) }); }
  }
  if (declaredInstallation !== null && typeof declaredInstallation === 'object' && 'hydraulic' in declaredInstallation &&
      declaredInstallation.hydraulic?.temperatureControl?.kind === 'OUTDOOR_MODULATED') {
    try { outdoorLawConventionalProvenance = resolveHeatingOutdoorLawSettings(declaredInstallation.hydraulic.temperatureControl).provenance; }
    catch (error) { reasons.push({ inputPath: error instanceof HeatingOutdoorLawInputError
      ? `installation.hydraulic.temperatureControl.${error.operand}` : 'installation.hydraulic.temperatureControl', message: String(error) }); }
    try {
      const resolved = resolveSiteExteriorBaseTemperature(declaredInstallation.hydraulic.temperatureControl.baseOutdoorC, input.site);
      if (exteriorBaseTemperatureProvenance === undefined && resolved.provenance !== undefined) {
        exteriorBaseTemperatureProvenance = resolved.provenance;
        exteriorBaseTemperatureInputPath = 'installation.hydraulic.temperatureControl.baseOutdoorC';
      }
    } catch (error) { reasons.push({ inputPath: error instanceof SiteExteriorBaseTemperatureInputError &&
      (error.operand === 'department' || error.operand === 'altitude') ? `site.${error.operand}`
        : 'installation.hydraulic.temperatureControl.baseOutdoorC', message: String(error) }); }
  }
  need(knownInstallation, 'installation.kind',
    'Explicitly select the shared air/water HP underfloor or radiator family, the direct-Joule family or the air/air heat pump family.', { code: 'UNSUPPORTED_TOPOLOGY' });
  // Both keep the density of the blown-in air from hour to hour.
  const blown = ventilationKind === 'FIXED_DOUBLE_FLOW' || ventilationKind === SUPPLY_FLOW;
  need(ventilationKind === HP_VENTILATION || ventilationKind === BAHIA_VENTILATION || ventilationKind === DECLARED_HYGRO || ventilationKind === 'FIXED_SINGLE_FLOW' || blown, 'ventilation.kind',
    'Explicitly select assessed Hygro B F4, a closed BAHIA V12 Hygro B profile, a humidity-controlled system with your own assessed values, fixed single-flow, fixed double-flow, or supply ventilation without extraction (FIXED_SUPPLY_FLOW).', { code: 'UNSUPPORTED_TOPOLOGY' });
  const hpFamily = installationKind === HP_INSTALLATION || installationKind === RADIATOR_INSTALLATION;
  const jouleFamily = installationKind === 'DIRECT_JOULE';
  const airFamily = installationKind === AIR_TO_AIR_INSTALLATION;
  const separateHeatingFamily = isHeatingOnlyInstallationKind(installationKind);
  // A reversible air/air pump declares cooling on the pump itself.
  const declaredHeatPump: unknown = installationKind === AIR_TO_AIR_INSTALLATION
    ? (input.installation as { heatPump?: unknown }).heatPump : undefined;
  // An independent split declares cooling on the installation (REQ-090 category).
  const cooledDeclared = (isRecord(declaredHeatPump) && declaredHeatPump.cooling !== undefined) ||
    ((jouleFamily || airFamily || isCompactHeatingOnlyRadiator(input) || hpFamily) &&
      (input.installation as { cooling?: unknown }).cooling !== undefined);
  if (ensembleInput !== undefined) {
    need(input.ceilingFan === undefined, 'ceilingFan', 'Select singular fan or separate room/type ensemble, never both.', { code: 'CONFLICTING_DECLARATION' });
    // The houses without any fan: a limit of these calculations, not a rule of §8.32 (AMB-106).
    need(!(hpFamily && cooledDeclared), 'ceilingFanEnsemble', 'The cooled shared heat-pump house admits no ceiling fan yet.', { code: 'UNSUPPORTED_TOPOLOGY' });
    need(!isCompactHeatingOnlyAirWater(input), 'ceilingFanEnsemble', 'The heating-only heat pump on a heated floor admits no ceiling fan yet.', { code: 'UNSUPPORTED_TOPOLOGY' });
    need(!jouleFamily || (input.installation as CompactDirectJouleInstallation).pairedHeating === undefined,
      'ceilingFanEnsemble', 'Paired Joule/towel authoring has no ceiling fan.', { code: 'UNSUPPORTED_TOPOLOGY' });
  }
  const declaredFan: unknown = input?.ceilingFan;
  if (declaredFan !== undefined) {
    reasons.push(...validateCompactCeilingFan(declaredFan));
  }
  need(named(input?.id), 'id', 'Name the evaluated house.');
  const edition = residentialEdition(input.permitDepositDate);
  if (edition === undefined) return { status: 'invalid', reasons: [{ inputPath: 'permitDepositDate',
    message: 'Compact Cep authoring requires a real permit filing date in YYYY-MM-DD format from 2022-01-01.' }] };
  validateCompactEdition(input, edition, geometry?.kind === 'OCCUPIED_GABLE', cooledDeclared, need);
  if (ventilationKind === HP_VENTILATION)
    validateAssessedHygroVentilation(input as CompactResidentialConstructionInput & { ventilation: CompactAssessedHygroVentilation }, need);
  if (ventilationKind === BAHIA_VENTILATION) validateCompactBahiaHygro(input, need);
  if (isDeclaredHygro(input.ventilation)) reasons.push(...validateDeclaredHygro(input.ventilation, compactMainRooms(input.geometry), compactShab(input.geometry)));
  // ✅ Corrected §6.2 Eq421: conventional duct SHAB belongs to this actual dwelling.
  if (input.ventilation !== undefined && input.ventilation !== null && isCompactAssessedHygro(input.ventilation) && input.ventilation.ducts?.kind === 'CONVENTIONAL_SINGLE_MOUTH') {
    need(input.ventilation.ducts.dwellingShab === compactShab(input.geometry), 'ventilation.ducts.dwellingShab',
      'Conventional duct dwellingShab must equal the actual geometry SHAB.');
  }
  const severalSystems = severalOf(input.ventilation);
  if (severalSystems !== undefined) reasons.push(...validateSeveralExtractions(severalSystems, compactShab(input.geometry), one => {
    const found: Array<{ inputPath: string; message: string }> = [];
    validateFixedSingleFlowVentilation({ ...input, ventilation: one } as CompactResidentialConstructionInput & { ventilation: CompactFixedSingleFlowVentilation },
      (condition, inputPath, message) => { if (!condition) found.push({ inputPath, message }); }, found);
    return found;
  }));
  if (severalSystems === undefined && input.ventilation?.kind === 'FIXED_SINGLE_FLOW' && input.ventilation.extract?.ducts?.kind === 'CONVENTIONAL_SINGLE_MOUTH') {
    need(input.ventilation.extract.ducts.dwellingShab === compactShab(input.geometry), 'ventilation.extract.ducts.dwellingShab',
      'Conventional duct dwellingShab must equal the actual geometry SHAB.');
  }
  if (ventilationKind === 'FIXED_SINGLE_FLOW' && severalSystems === undefined)
    validateFixedSingleFlowVentilation(input as CompactResidentialConstructionInput & { ventilation: CompactFixedSingleFlowVentilation }, need, reasons);
  if (ventilationKind === 'FIXED_DOUBLE_FLOW') reasons.push(...validateCompactDoubleFlow(input.ventilation as CompactFixedDoubleFlowVentilation, compactMainRooms(input.geometry), compactShab(input.geometry)));
  if (isSupplyFlow(input.ventilation)) reasons.push(...validateSupplyFlow(input.ventilation, compactMainRooms(input.geometry), compactShab(input.geometry)));
  if (hpFamily) validateSharedHeatPumpFamily(input as CompactSharedHydronicInput, declaredFan !== undefined || ensembleInput !== undefined, need);
  if (jouleFamily) validateDirectJouleFamily(input as CompactDirectJouleInput, need, reasons);
  if (airFamily) validateAirToAirFamily(input as CompactAirToAirInput, need, reasons);
  if (isCompactHeatingOnlyAirWater(input) || isCompactHeatingOnlyRadiator(input)) validateHeatingOnlyAirWaterFamily(input, need, reasons);
  if (!jouleFamily) {
    need(!isRecord(input.installation) || !('pairedHeating' in input.installation), 'installation.pairedHeating', 'The ordinary/towel pair belongs only to the DIRECT_JOULE family.');
    need(!isRecord(input.initial) || !('pairedJouleHeating' in input.initial), 'initial.pairedJouleHeating', 'This family has no paired Joule generation predecessor.');
  }
  validateCompactStartup(input.initial, {
    separateHeating: separateHeatingFamily,
    blown,
  }, need);
  if (reasons.length) return { status: 'invalid', reasons };

  const selected = input;
  const fans = compactInstalledFans(selected.ceilingFan, ensembleInput);
  // Native component positions owned by this authorer: one shared machine or two independent service owners,
  // followed by an optional independent cooler, ventilation and the optional fan.
  const monoServiceHeating = isCompactHeatingOnlyAirWater(selected) || isCompactHeatingOnlyRadiator(selected);
  const separateServices = monoServiceHeating || selected.installation.kind === 'DIRECT_JOULE' || selected.installation.kind === AIR_TO_AIR_INSTALLATION;
  const storedHotWater = 'domesticHotWater' in selected.installation && selected.installation.domesticHotWater.kind !== 'INSTANTANEOUS';
  const pairedHeating = selected.installation.kind === 'DIRECT_JOULE' && selected.installation.pairedHeating !== undefined;
  const independentSplit = 'cooling' in selected.installation && selected.installation.cooling !== undefined;
  const heatingPath = 'installation.components[0]', hotWaterPath = separateServices ? 'installation.components[1]' : heatingPath;
  const ventilationIndex = (separateServices ? 2 : 1) + (independentSplit ? 1 : 0);
  const graphPaths = { heating: heatingPath, hotWater: hotWaterPath,
    heatingEmitter: `${heatingPath}${monoServiceHeating ? '.installation.emitter' : '.emitter'}`,
    heatingGenerator: `${heatingPath}${monoServiceHeating ? '.installation.generator' : pairedHeating ? '.generators.ordinary' : '.generator'}`,
    hotWaterGenerator: `${hotWaterPath}${storedHotWater ? '.system.generator' : '.generator'}`,
    hotWaterEmitter: `${hotWaterPath}${storedHotWater ? '.system.emitter' : '.emitter'}`,
    hotWaterDeclaration: `${hotWaterPath}${storedHotWater ? '.kind' : '.declaration'}`,
    heatingCarry: `${heatingPath}.start.thc.carry`, heatingCounter: `${heatingPath}.start.thc.undersizedHours`,
    ecsCarry: `${hotWaterPath}.start.thc.carry`, ecsCounter: `${hotWaterPath}.start.thc.undersizedHours`,
    cooling: selected.installation.kind === AIR_TO_AIR_INSTALLATION && selected.installation.heatPump.cooling !== undefined
      ? heatingPath : `installation.components[${separateServices ? 2 : 1}]`,
    ventilation: `installation.components[${ventilationIndex}]`, fan: `installation.components[${ventilationIndex + 1}]` };
  const ELECTROFILTER_ABSENT = [`${graphPaths.ventilation}.system.extract`, 'Caller explicitly selected ABSENT',
  'Explicit compact input ventilation.optionalElectrofilter: the assessed extractor has no optional electrofilter; the element is ' +
  'absent, so the claim names its extract record.'] as const;

  const g = geometry, e = selected.envelope;
  const scenario = selected.scenario;
  const reference = scenario.kind === 'REFERENCE_EQUIPMENT';
  const cooled = (selected.installation.kind === AIR_TO_AIR_INSTALLATION && (selected.installation.heatPump.cooling !== undefined || selected.installation.cooling !== undefined)) ||
    (selected.installation.kind === 'DIRECT_JOULE' && selected.installation.cooling !== undefined) ||
    (isCompactHeatingOnlyRadiator(selected) && selected.installation.cooling !== undefined) ||
    ((selected.installation.kind === HP_INSTALLATION || selected.installation.kind === RADIATOR_INSTALLATION) && selected.installation.cooling !== undefined);
  const familyInstallationEquipment = selected.installation.kind === 'DIRECT_JOULE'
    ? { ...directJouleEquipment(selected.installation.domesticHotWater.kind),
      ...(cooled ? { cooling: 'INDEPENDENT_COOLING_ONLY' as const } : {}) }
    : selected.installation.kind === AIR_TO_AIR_INSTALLATION
      ? { ...airToAirEquipment(selected.installation.domesticHotWater.kind, selected.installation.heatPump.cooling !== undefined), ...(selected.installation.cooling === undefined ? {} : { cooling: 'INDEPENDENT_COOLING_ONLY' as const }) } : isCompactHeatingOnlyAirWater(selected) || isCompactHeatingOnlyRadiator(selected)
        ? { ...directJouleEquipment(selected.installation.domesticHotWater.kind), heating: 'AIR_WATER_HEATING' as const,
          ...(cooled ? { cooling: 'INDEPENDENT_COOLING_ONLY' as const } : {}) }
        : { ...selectedEquipment, ...(cooled ? { cooling: 'INDEPENDENT_COOLING_ONLY' as const } : {}) };
  const familyEquipment: ResidentialEquipment = { ...familyInstallationEquipment,
    ...(manualLog === undefined ? {} : { heating: 'MANUAL_LOG_PRINCIPAL_ELECTRIC' as const }),
    ventilation: selected.ventilation.kind === 'FIXED_SINGLE_FLOW' || selected.ventilation.kind === 'FIXED_DOUBLE_FLOW' ||
      selected.ventilation.kind === SUPPLY_FLOW ? selected.ventilation.kind : 'HYGRO_SINGLE_FLOW',
    ...(fans.installed ? { ceilingFans: 'CEILING_FAN' as const } : {}) };
  const equipmentBases = selected.installation.kind !== HP_INSTALLATION && selected.installation.kind !== RADIATOR_INSTALLATION
    ? [selected.ventilation.basis, selected.installation.basis,
      ...(selected.installation.kind === 'DIRECT_JOULE' && selected.installation.cooling !== undefined ? [selected.installation.cooling.basis] : []),
      ...(isCompactHeatingOnlyRadiator(selected) && selected.installation.cooling !== undefined ? [selected.installation.cooling.basis] : []),
      ...fans.bases,
      ...(selected.installation.kind === AIR_TO_AIR_INSTALLATION ? [selected.installation.heatPump.basis,
        ...Object.values(selected.installation.electricHeaters ?? {}).map(({ basis }) => basis)] : []),
      ...(isCompactHeatingOnlyRadiator(selected) && selected.installation.heatingBackup !== undefined ? [selected.installation.heatingBackup.basis] : []),
      ...(isCompactHeatingOnlyAirWater(selected) || isCompactHeatingOnlyRadiator(selected) ? [selected.installation.heatingGenerator.basis,
        ...(selected.installation.domesticHotWater.kind === 'HEAT_PUMP_STORAGE' && isGenericCompactCet(selected.installation.domesticHotWater)
          ? [selected.installation.domesticHotWater.controller.basis] : [])] : []),
      ...(selected.installation.domesticHotWater.kind === 'SOLAR_STORAGE'
        ? [selected.installation.domesticHotWater.kit.basis, selected.installation.domesticHotWater.tank.basis] : []),
      ...(selected.installation.domesticHotWater.kind === 'STORAGE' ? [selected.installation.domesticHotWater.tank.basis]
        : selected.installation.domesticHotWater.kind === 'HEAT_PUMP_STORAGE'
          ? [selected.installation.domesticHotWater.generator.basis, selected.installation.domesticHotWater.tank.basis,
            ...(selected.installation.domesticHotWater.backup === 'NONE' ? [] : [selected.installation.domesticHotWater.backup.basis])] : [])]
    : [selected.ventilation.basis, selected.installation.hp.basis, selected.installation.tank.basis,
      ...fans.bases,
      ...(selected.installation.kind === RADIATOR_INSTALLATION ? [selected.installation.radiatorEmitter.basis] : []),
      ...(selected.installation.cooling !== undefined ? [selected.installation.cooling.basis] : []),
      ...(selected.installation.heatingBackup === undefined ? [] : [selected.installation.heatingBackup.basis]),
      ...(selected.installation.tank.productionType === 1 ? [selected.installation.tank.backup.basis] : [])];
  need(reference || [...equipmentBases,
    ...Object.values(e.windowTypes).map(type => type.basis)].every(basis => basis === 'ACTUAL_DECLARATION'),
  'scenario', 'Reference equipment values require a REFERENCE_EQUIPMENT scenario.');
  if (scenario.kind === 'REFERENCE_EQUIPMENT') {
    const actual = scenario.actualEquipment;
    need(actual !== undefined && serviceNames.every(service => named(actual?.[service])),
      'scenario.actualEquipment', 'Declare every actual equipment family separately from selected reference equipment.');
    need(Array.isArray(scenario.deviations), 'scenario.deviations', 'Explain every changed equipment family.');
    if (actual !== undefined && actual !== null && Array.isArray(scenario.deviations)) {
      const changed = serviceNames.filter(service => actual[service] !== familyEquipment[service]);
      need(scenario.deviations.length === changed.length &&
        changed.every(service => scenario.deviations.some(deviation =>
          deviation?.service === service && named(deviation.reason))), 'scenario.deviations',
      'Explain exactly the actual-to-reference service differences.');
    }
  }
  const assumptions: ResidentialHouseRequest['assumptions'] = [{ inputPath: 'installation.house.thc.seasonalNetworkConnections',
    basis: 'CALLER_ASSUMPTION', source: selected.seasonalNetworkConnections.source,
    description: 'Explicit uniform Table90 connection choice for every generation serving the single group, including ECS-only owners.' }];

  const assembly = buildCompactEnvelope(selected, facts, {
    heatFlow: installationKind === HP_INSTALLATION || installationKind === HEATING_ONLY_INSTALLATION ? 'UPWARD' : 'DOWNWARD',
    wetRoomInventory: selected.ventilation.wetRoomInventory, edition, assumptions,
  });
  if (assembly.status === 'invalid') return assembly;
  const { footprint, perimeter, shab, occupied, physicalPitch, pitched, volume, twoStorey, groupArea, sourceBridges,
    buildingId, groupId, zoneId, floorId, roofId, occupiedRoofComponentId, atticB, floor, soilResolution, rawSlab,
    windows, planarBridgeJunctions, bbioHygiene, zonePressure, group, building, equivalentMaskBays, shadingDerivations,
    shadingProvenance, includeEnvelopeRoute, source, sourceEnvelope } = assembly;
  const inletRefusal = refuseDeclaredHygroInlets(selected.ventilation, selected.q4PaSurf, () => classifyGroupLossSurfaces(building(group('check'), false), groupId));
  if (inletRefusal.length > 0) return { status: 'invalid', reasons: inletRefusal };
  const bayIds = windows.filter(bay => bay.aouvMaxFraction !== undefined && bay.aouvMaxFraction > 0).map(bay => bay.id);
  const protectedBays = windows.filter(bay => bayIds.includes(bay.id) && bay.pmType !== undefined);
  if (protectedBays.length !== 0 && protectedBays.length !== bayIds.length)
    return { status: 'invalid', reasons: [{ inputPath: 'envelope.windows', message: 'Openable bays need one supported uniform PM1 opening topology.' }] };
  const bayOpenings = bayIds.length === 0 ? 'NONE' as const : { kind: protectedBays.length === 0 ? 'MANUAL_UNPROTECTED' as const :
    'MANUAL_WITH_PM1' as const, groupId, bayIds, hygienicWindowAeration: 'NONE' as const };
  // REQ-027. Table 41 gives no initial ratio. Use the caller's initial.bayOpeningRatio
  // for every openable bay in the Th-D declaration and in the Th-C checkpoint.
  // installedBayDeclaration compares the physical bays independently of that state.
  const dhBayOpenings = bayOpenings === 'NONE' ? bayOpenings : { ...bayOpenings,
    initialTemperatureOnlyRatios: bayIds.map(bayId => ({ bayId, ratio: selected.initial.bayOpeningRatio })) };
  const temperature = selected.initial.thC;
  const bayStartupAssumptions = bayIds.length === 0 ? []
    : [[`installation.house.dh.bayOpenings.initialTemperatureOnlyRatios`, temperature.origin, `Explicit compact input or selected initial convention: dh.bayOpenings.initialTemperatureOnlyRatios.`] as const];
  const thermal = { endHour: 0, air: celsiusToKelvin(celsius(temperature.airC)),
    resolution: celsiusToKelvin(celsius(temperature.resolutionC)),
    mass: celsiusToKelvin(celsius(temperature.massC)) };
  const installed = authorCompactVentilation(oneSystem(selected.ventilation), buildingId, groupId);
  const numericalStartupSeeds = selected.initial.thDStartupSeeds.map(seed => ({
    air: celsiusToKelvin(celsius(seed.airC)), resolution: celsiusToKelvin(celsius(seed.resolutionC)),
    mass: celsiusToKelvin(celsius(seed.massC)), groupHumidity: kilogramsPerKilogram(seed.humidityKgPerKg),
    ...(blown ? { previousSupplyDensity: kilogramsPerCubicMeter(seed.previousSupplyDensityKgPerM3!) } : {}) }));
  const configurationId = `${buildingId}-thc`;
  // The worst-level election is checked above and is not an engine input (Annexe IV Th-I §6.1.2).
  const { levelBasis: _levelBasis, ...inertiaInput } = selected.inertia;
  void _levelBasis;
  const inertia: DhGroupInertiaInput = { ...inertiaInput, area: groupArea };
  const heatingScenarioTail = { selectors: selected.initial.heatingScenarioTail.selectors,
    provenance: { source: selected.initial.heatingScenarioTail.source, id: `${buildingId}-tail` } };
  const checkpointCommon = <T extends object>(connected: T) => ({ kind: 'CALLER_AUTHORED_START' as const,
    origin: { id: `${buildingId}-initial`, description: temperature.origin },
    state: { configurationId, buildingId, groupId, endHour: 0, thermal, ...connected,
      ...(blowsAirIn(installed.system) ? { previousSupply: previousSupply(installed.system, 0, kilogramsPerCubicMeter(temperature.previousSupplyDensityKgPerM3!)) } : {}),
      humidity: kilogramsPerKilogram(temperature.humidityKgPerKg),
      operativeTemperature: celsiusToKelvin(celsius(temperature.operativeC)),
      openingStates: bayIds.map(bayId => ({ groupId, bayId, endHour: 0,
        interval: { lower: selected.initial.bayOpeningRatio, upper: selected.initial.bayOpeningRatio } })),
      shutterHistory: { previousMaximumC: celsius(0), currentMaximumC: 'EMPTY' as const } } });
  const nativeHouse = (checkpoint: (Omit<ResidentialHouseThCDeclarations['initialCheckpoint'], 'state'> & { state: object }) | undefined,
    programming: ResidentialHouseThCDeclarations['heatingProgramming'],
    dhInertia: NonNullable<ResidentialHouseDeclarations['dh']>['inertia'],
    seeds: NonNullable<ResidentialHouseDeclarations['dh']>['numericalStartupSeeds']): ResidentialHouseDeclarations => {
    const dh: NonNullable<ResidentialHouseDeclarations['dh']> = {
      inertia: dhInertia, siteAltitude: selected.site.altitude, floorAboveGround: meters(g.floorAboveGroundM), windExposure: selected.windExposure,
      bayOpenings: dhBayOpenings, numericalStartupSeeds: seeds };
    if (checkpoint === undefined) return { dh };
    return { dh, thc: { configurationId, siteAltitude: selected.site.altitude, floorAboveGround: meters(g.floorAboveGroundM), windExposure: selected.windExposure,
      seasonalNetworkConnections: selected.seasonalNetworkConnections,
      bayOpenings, heatingProgramming: programming, heatingScenarioTail,
      installedUses: { parkingLighting: 'NONE', commonAreaLighting: 'NONE', parkingVentilation: 'NONE', occupantMobility: 'NONE', ecsCirculation: 'NONE', electricalStorage: 'NONE' },
      initialCheckpoint: { kind: checkpoint.kind, origin: checkpoint.origin,
        seasonHistory: checkpoint.seasonHistory,
        state: Object.fromEntries(THC_HOUSE_STATE_KEYS.filter(key => (checkpoint.state as Record<string, unknown>)[key] !== undefined)
        .map(key => [key, globalThis.structuredClone((checkpoint.state as Record<string, unknown>)[key])])) as ResidentialHouseThCDeclarations['initialCheckpoint']['state'] } } };
  };
  const nativeVentilation = (declaration: { system: VentilationComponent['system']; airInlets: VentilationComponent['airInlets'];
    assessedVentilationYear?: Extract<VentilationComponent, { kind: 'ASSESSED_HYGRO_SINGLE_FLOW_VENTILATION' }>['assessedVentilationYear'] }): VentilationComponent => {
    const { system, airInlets, assessedVentilationYear } = declaration;
    if (system.kind === 'FIXED_RESIDENTIAL_DOUBLE_FLOW') return { id: 'ventilation', kind: 'FIXED_DOUBLE_FLOW_VENTILATION', system, airInlets };
    if (system.kind === 'FIXED_RESIDENTIAL_SINGLE_FLOW_SUPPLY') return { id: 'ventilation', kind: 'FIXED_SUPPLY_FLOW_VENTILATION', system, airInlets };
    if (system.kind === 'ASSESSED_HYGRO_RESIDENTIAL_SINGLE_FLOW_EXTRACTION') return { id: 'ventilation', kind: 'ASSESSED_HYGRO_SINGLE_FLOW_VENTILATION', system, airInlets,
      ...(assessedVentilationYear === undefined ? {} : { assessedVentilationYear }) };
    return { id: 'ventilation', kind: 'FIXED_SINGLE_FLOW_VENTILATION', system, airInlets };
  };
  const nativeFan = (fan: DhCeilingFanInstallation | undefined): InstalledCeilingFanComponent | undefined => fan === undefined ? undefined
    : isDhCeilingFanEnsemble(fan) ? { id: 'ceiling-fans', kind: 'CEILING_FAN_ENSEMBLE', fan }
      : { id: 'ceiling-fans', kind: 'CEILING_FAN', fan };
  const several = severalOf(selected.ventilation);
  const fixedDurationProvenance = selected.ventilation.kind === 'FIXED_SINGLE_FLOW' && several === undefined
    ? resolveFixedSfPeakDuration(selected.ventilation.fans.peakHoursPerWeek,
      authorCompactFixedSingleFlow(selected.ventilation, buildingId, groupId).system).provenance : undefined;
  const durationProvenance = fixedDurationProvenance === undefined ? {} : { fixedSfPeakDuration: fixedDurationProvenance };
  // Each of several systems has its own references.
  const ventilationClaims = [...supplyFlowAssumptions(selected.ventilation, graphPaths.ventilation),
    ...severalExtractionAssumptions(selected.ventilation, installed.system, graphPaths.ventilation)];
  const waterHeater = 'domesticHotWater' in selected.installation ? selected.installation.domesticHotWater : undefined;
  const waterHeaterClaims = waterHeater?.kind === 'HEAT_PUMP_STORAGE' ? extractedAirAssumptions(waterHeater.generator, graphPaths.hotWater) : [];
  const callerAssumptions = (entries: ReadonlyArray<readonly [string, string] | readonly [string, string, string]>) => {
    for (const [path, reference, description] of [...entries.filter(([path]) => ventilationClaims.length === 0 || !path.startsWith(`${graphPaths.ventilation}.system`)), ...ventilationClaims])
      assumptions.push({ inputPath: path, basis: 'CALLER_ASSUMPTION', source: reference,
        description: description ?? `Explicit compact input or selected initial convention: ${path}.` });
    for (const [inputPath, source, description] of waterHeaterClaims) assumptions.push({ inputPath, basis: 'CALLER_ASSUMPTION', source, description });
    if (twoStorey !== undefined) assumptions.push({ inputPath: 'building.zones[0].infiltrationGeometry.pressureHeightBand',
      basis: 'CALLER_ASSUMPTION', source: twoStorey.band.source,
      description: 'Explicit compact input: the Tableau 23 h_moy band of the two-storey zone (REQ-023).' });
    if (twoStorey === undefined && zonePressure !== undefined) assumptions.push({ inputPath: 'building.zones[0].infiltrationGeometry.pressureHeightBand',
      basis: 'CALLER_ASSUMPTION', source: zonePressure.band.source, description: 'Explicit source pressure-height band of the zone, not inferred from ceiling, ridge or floor elevation.' });
    if (selected.limits?.maxima.ceilingHeight !== undefined)
      source('limits.maxima.ceilingHeight', buildingId, selected.limits.maxima.ceilingHeight.source);
  };
  const assemble = (evaluated: { building: ResidentialBuildingDeclaration;
    routeSource: string; groundFloorUe: ResidentialCepAssembledEnvelope2026['groundFloorUe'] }):
    ResidentialHouseRequest => ({ id: selected.id,
    permitDepositDate: selected.permitDepositDate, building: evaluated.building,
    requestedIndicators: ['BBIO', 'DH', 'FINAL_ENERGY', 'CEP', 'CEP_NR'],
    actualEquipment: scenario.kind === 'REFERENCE_EQUIPMENT' ? scenario.actualEquipment : familyEquipment,
    scenario: scenario.kind === 'REFERENCE_EQUIPMENT' ? { kind: 'REFERENCE_EQUIPMENT', id: scenario.id,
      equipment: familyEquipment, deviations: scenario.deviations } :
      { kind: 'ACTUAL', id: scenario.id }, assumptions,
    bbio: { initialization: { mode: 'fixed', fixed: { air: 'setpoint', mass: selected.initial.bbioMassC } } },
    ...compactLimits(selected, edition, buildingId, compactShab(g), cooled),
    cep: { edition, partId: buildingId,
      applicability: 'ORDINARY_NEW_METROPOLITAN_RESIDENTIAL_FULL_R172_4',
      // The established category of limits.maxima; without it, the derived CEP_CATEGORY_WITHOUT_MAXIMA (checked above).
      constraint: { basis: 'CHAPTER_V_ESTABLISHED',
        category: selected.limits === undefined ? CEP_CATEGORY_WITHOUT_MAXIMA : selected.limits.maxima.constraint.category },
      ...(!includeEnvelopeRoute ? {} : { thermalInputRoute: {
        kind: 'DECLARED_ASSEMBLED_ENVELOPE_2026', thBatEdition: '2026-04-29',
        appliesToPartId: buildingId, source: !uses2026Envelope(edition)
          ? 'Pre-May 2026 planar junction ownership only. ' + evaluated.routeSource : evaluated.routeSource,
        groundFloorUe: evaluated.groundFloorUe,
        nonSolarizedAttics: e.roofBoundary.kind === 'LOST_ATTIC'
          ? [{ roofId, roofPath: 'building.envelope.roofs[0]', atticId: selectedAttic!.id,
            solarized: false, dhwHeatRejection: 0,
            ...(selectedAttic!.method === 'EXPLICIT_LOSSES' ? { method: 'EXPLICIT_LOSSES' as const, losses: selectedAttic!.losses }
              : { method: 'DEFAULT_TABLE' as const, table: selectedAttic!.selector }) }]
          : [],
        ...(occupied === undefined ? {} : { occupiedGableRoof: { kind: 'CENTRED_EQUAL_EAVE_FULLY_HEATED' as const,
          slopes: [0, 1].map(index => ({ roofId: occupiedRoofComponentId(index), roofPath: `building.envelope.roofs[${index}]`,
            construction: 'ORDINARY_DECLARED_ASSEMBLED' as const, uValueMeaning: 'UPWARD_FLOW_INCL_K_2' as const })) as
            NonNullable<ResidentialCepAssembledEnvelope2026['occupiedGableRoof']>['slopes'] } }),
        ...(equivalentMaskBays.length === 0 ? {} : { equivalentMaskBays }),
        ...(planarBridgeJunctions.length === 0 ? {} : { planarBridgeJunctions }),
      } satisfies ResidentialCepAssembledEnvelope2026 }) } });
  const roofDerived: CompactRoofDerived = e.roofBoundary.kind === 'LOST_ATTIC'
    ? { roofKind: 'LOST_ATTIC' as const, atticB: atticB! } : pitched === undefined
      ? { roofKind: 'EXTERIOR_FLAT_ROOF' as const } : { roofKind: 'OCCUPIED_GABLE' as const, ...pitched };
  const planarBridgeDerivations = [...sourceBridges].map(([index, bridge]) => ({
    inputPath: `envelope.bridges[${index}].solar`, outputPath: `building.envelope.linearThermalBridges[${index}].radiation.planarSurface`,
    rule: bridge.solar.factor.kind === 'CALCULATED'
      ? 'REQ-032 Annexe IV Formula274: independent C coefficient and actual plane absorptivity; Formula275/Table79 equal-film C/E estimate; raw declaration retained'
      : 'REQ-032 Annexe IV §5.2.4 explicit optional Psi-C <=0.08 neglect; thermal Psi/length retained' }));
  const atticDerivation = e.roofBoundary.kind === 'LOST_ATTIC' ? [{ inputPath: selectedAttic!.method === 'EXPLICIT_LOSSES' ? 'envelope.attic.losses' : 'envelope.attic.selector',
    outputPath: 'building.envelope.roofs[0].declaredEffectiveBoundary.bTherm',
    rule: selectedAttic!.method === 'EXPLICIT_LOSSES' ? 'Th-Bat §1.5.1 Formulas4–6 complete prior H/Q loss balance b' : 'Th-Bat §1.5.2 Table 2–5/Table 6 selected b' }] : [];
  const windowBases = (basis: Basis) => Object.entries(e.windowTypes).filter(([, type]) => type.basis === basis)
    .map(([key]) => `envelope.windowTypes.${key}`);
  const referenceHouse = g.basis === 'REFERENCE_HOUSE' ? ['geometry', 'envelope.externalShading',
    'envelope.wall', e.roofBoundary.kind === 'LOST_ATTIC' ? 'envelope.ceiling' : 'envelope.roof',
    'envelope.slab', 'envelope.bridges', ...(twoStorey === undefined ? [] : ['envelope.intermediateFloorJunction'])] : [];
  // REQ-085/023. Only two-storey houses need intermediate-floor and storey derivations.
  const gableDerivations = occupied === undefined ? [] : [
    { inputPath: 'geometry', outputPath: 'building.envelope.walls',
      rule: 'Annexe IV §1.3.5 interior heated-boundary dimensions: rectangular eave walls plus heated triangular gable ends; intermediate-floor band excluded' },
    { inputPath: 'geometry', outputPath: 'building.envelope.roofs',
      rule: 'Centred equal-eave geometry: each slope L × sqrt((S/2)^2 + (ridge−eaves)^2), beta = atan(2 × (ridge−eaves)/S); cardinal normal follows ridgeAxis' },
    { inputPath: 'envelope.roof.slopes', outputPath: 'building.envelope.roofs',
      rule: 'Annexe III Table48/Formula287 classify the actual inclination; §5.17.3.4 removes declared Roof Incl_k=2 films (0.14), then reassembles U_k_beta through the existing native roof path' },
    { inputPath: occupied.storeys === 1 ? 'geometry.level.shabM2' : 'geometry.ground.shabM2 + geometry.upper.shabM2', outputPath: 'building.zones[0].groups[0].area',
      rule: 'REQ-007 actual SHAB sum; neither physical volume nor headroom derives habitable area or regulatory HSP' },
    { inputPath: occupied.storeys === 1 ? 'geometry.level.mainRooms' : 'geometry.ground.mainRooms + geometry.upper.mainRooms', outputPath: 'building.zones[0].dwellingInfo.numberOfMainRooms',
      rule: 'Sum caller-declared actual floor room counts; no inferred room inventory' },
    { inputPath: 'geometry', outputPath: 'building.zones[0].groups[0].volume',
      rule: occupied.storeys === 1
        ? 'REQ-085 physical heated-air route convention: S × L × eaves + S × L × (ridge−eaves)/2 for one actual heated level'
        : 'REQ-085 physical heated-air route convention: S × L × (ground+eaves) + S × L × (ridge−eaves)/2, excludes intermediate floor' }];
  const storeyDerivations = twoStorey === undefined ? gableDerivations : [
    ...gableDerivations,
    { inputPath: occupied === undefined ? 'geometry.levels' : 'geometry', outputPath: 'building.envelope.walls',
      rule: occupied === undefined ? 'REQ-085 Annexe IV §1.3.5 (A4 400–401, 421): facet interior length × Σ interior storey heights, intermediate-floor band excluded'
        : 'REQ-085 Annexe IV §1.3.5: each actual rectangular eave facade or rectangular-plus-triangular gable facade, intermediate-floor band excluded' },
    { inputPath: 'envelope.intermediateFloorJunction', outputPath: `building.envelope.linearThermalBridges[${e.bridges.length}]`,
      rule: 'REQ-085 Annexe IV per-junction Ψ (A4 470) over its interior-dimension length (A4 7890): perimeter 2 × (widthM + depthM)' },
    { inputPath: 'geometry.intermediateFloor.thicknessM', outputPath: 'building.zones[0].infiltrationGeometry.hZone',
      rule: occupied === undefined ? 'REQ-023 Annexe III §5.6 h_zone = ground storey + intermediate floor + upper storey (defect heights min(h_zone, 3) for housing)'
        : 'REQ-023 Annexe III §5.6 lowest-to-highest zone extent = ground height + intermediate-floor thickness + upper ridge height; actual pressure band remains separate' },
    { inputPath: 'geometry.pressureHeightBand', outputPath: 'building.zones[0].infiltrationGeometry.pressureHeightBand',
      rule: 'REQ-023 caller Tableau 23 h_moy band; Table 22 fixes individual housing to winter-traversant' }];
  const storeyConventions = twoStorey === undefined && physicalPitch === undefined && occupied === undefined ? {}
    : { routeConventions: ['building.zones[0].groups[0].volume'] };
  const storeyDerived = twoStorey === undefined ? {} : { twoStorey: twoStorey.derived };

  if (isCompactHeatingOnlyAirWater(selected)) {
    const i = selected.installation, v = oneSystem(selected.ventilation), hotWater = i.domesticHotWater;
    const { systemId, system, airInlets } = authorCompactFixedSingleFlow(v, buildingId, groupId);
    const generationId = `${buildingId}-heating-generation`, generatorId = `${buildingId}-heating-air-water-hp`;
    const ecsGenerationId = `${buildingId}-ecs-generation`, networkId = `${buildingId}-ecs-network`;
    const { source: productSource, basis: productBasis, ...technical } = globalThis.structuredClone(i.heatingGenerator);
    const generator: HydronicHeatingHeatPumpDeclaration = { ...technical, generatorId, generationId, groupId, service: 'HEATING' };
    const emitter: DhSingleUnderfloorEmitterInput = { kind: 'SINGLE_HYDRONIC_UNDERFLOOR', integratedFloorId: floorId,
      floorInertia: i.floorEmitter.floorInertia, ceilingBand: i.floorEmitter.ceilingBand,
      temporalControl: globalThis.structuredClone(i.floorEmitter.temporalControl),
      servedAreaRatio: 1, servedEnergyRatio: 1, presenceDetection: 'NONE', localFans: 'NONE',
      backLoss: { boundary: 'EXTERIOR_OR_UNHEATED', internalResistanceM2KPerW: i.floorEmitter.internalResistanceM2KPerW,
        equivalentFloorUValueWPerM2K: floor.uValue } };
    const heatingInstallation: HeatingOnlyAirWaterInstallationDeclaration = { generator, emitter,
      hydraulic: { ...globalThis.structuredClone(i.hydraulic), groupId, generationId,
        groupCircuitId: `${buildingId}-hydraulic-group`, intergroupId: `${buildingId}-hydraulic-intergroup` },
      generationControl: globalThis.structuredClone(i.generationControl), unheatedBufferFactor: i.unheatedBufferFactor,
      source: i.source, basis: i.basis };
    let heatingResolution: ReturnType<typeof resolveHeatingOnlyAirWaterInstallation>;
    try {
      heatingResolution = resolveHeatingOnlyAirWaterInstallation(heatingInstallation, selected.site, selected.site.altitude);
      prepareHeatingOnlyAirWaterInstallation(heatingResolution.installation, groupId);
    } catch (error) {
      const at = error instanceof HeatingEmitterTypologyInputError && error.operand.startsWith('compressor.')
        ? `installation.heatingGenerator.${error.operand}` : 'installation';
      return { status: 'invalid', reasons: [{ inputPath: at, message: String(error) }] };
    }
    const ecsEmitter: DhMiEcsDemandEmitter = { ...globalThis.structuredClone(i.ecsEmitter), kind: 'FULL_SHARE_SINGLE_HOUSE_ECS_EMITTER',
      emitterId: `${buildingId}-ecs-emitter`, groupId, generationId: ecsGenerationId,
      secondaryNetworkId: networkId, usage: UsageType.SINGLE_FAMILY_HOUSE, groupArea };
    const thermodynamicWaterHeater = authorCompactCet(globalThis.structuredClone(hotWater), buildingId, groupId, ecsEmitter);
    let cetStart: ReturnType<ReturnType<typeof prepareThermodynamicWaterHeaterHour>['initialCheckpoint']>;
    let heatedPipeLengthProvenance: EcsHeatedLengthProvenance | undefined;
    try {
      heatedPipeLengthProvenance = resolveEcsHeatedPipeLength(thermodynamicWaterHeater.secondary,
        { group: group(systemId), usage: UsageType.SINGLE_FAMILY_HOUSE }, ecsEmitter).provenance;
      cetStart = prepareThermodynamicWaterHeaterHour(thermodynamicWaterHeater, 'TH_C',
        { group: group(systemId), usage: UsageType.SINGLE_FAMILY_HOUSE }).initialCheckpoint();
      // REQ-098/AMB-062: validate the independent mode-owned source start, never transplant the Th-C successor.
      prepareThermodynamicWaterHeaterHour(thermodynamicWaterHeater, 'TH_D',
        { group: group(systemId), usage: UsageType.SINGLE_FAMILY_HOUSE }).initialCheckpoint();
    } catch (error) { return { status: 'invalid', reasons: [{ inputPath: CET_PATH, message: String(error) }] }; }
    const start = selected.initial.heating;
    const recovery = (value: { convective: number; radiative: number }) =>
      ({ convective: wattHours(value.convective), radiative: wattHours(value.radiative) });
    const baseCheckpoint = checkpointCommon({});
    const thcCheckpoint = { ...baseCheckpoint, seasonHistory: [], state: { ...baseCheckpoint.state,
      recoveredWaterHeat: cetStart.recoveredForNextHour, thermodynamicWaterHeater: cetStart, previousWaterDraw: cetStart.previousDrawOccurred,
      carry: { heating: { generatorId, generationId, remainingEnergy: wattHours(start.thC.remainingEnergyWh) },
        ecs: { generatorId: thermodynamicWaterHeater.generator.generatorId, generationId: ecsGenerationId,
          remainingEnergy: cetStart.unservedDrawCarry } },
      heatingHydraulic: { groupId, generationId, endHour: 0, operatingWaterC: celsius(start.thC.operatingWaterC),
        recoveredHydraulicHeat: recovery(start.thC.recoveredHydraulicHeatWh) },
      effectiveHeating: { utcDay: 0, authorized: true }, restartHeatingTarget: celsius(0),
      undersizedHours: { heating: start.thC.undersizedHours, ecs: 0 } } };
    const heatingComponent: HeatingOnlyAirWaterHeatPumpComponent = { id: 'heating', kind: 'HEATING_ONLY_AIR_WATER_HEAT_PUMP',
      installation: globalThis.structuredClone(heatingInstallation), distribution: 'REAL_UNDERFLOOR_HYDRAULIC_TYPE_1',
      start: { thc: { carry: thcCheckpoint.state.carry.heating, undersizedHours: thcCheckpoint.state.undersizedHours.heating,
        heatingHydraulic: thcCheckpoint.state.heatingHydraulic },
        dh: { groupId, generationId, endHour: 0, recoveredHydraulicHeat: recovery(start.thD.recoveredHydraulicHeatWh) } } };
    const hotWaterComponent: ThermodynamicWaterHeaterComponent = { id: 'hot-water', kind: 'THERMODYNAMIC_WATER_HEATER',
      system: globalThis.structuredClone(thermodynamicWaterHeater), start: { thc: { carry: thcCheckpoint.state.carry.ecs,
        undersizedHours: thcCheckpoint.state.undersizedHours.ecs, thermodynamicWaterHeater: cetStart } } };
    sourceEnvelope(() => {
      for (const field of ['area', 'perimeter', 'wallThickness', 'soilConductivity', 'effectiveFloorResistance', 'insulation.kind', 'surfaceConditions.heatFlow'])
        source(`cep.thermalInputRoute.groundFloorUe[0].slab.${field}`, floorId,
          field === 'soilConductivity' && soilResolution.provenance !== undefined ? soilResolution.provenance.source : e.slab.source);
    });
    callerAssumptions([['building.location', selected.site.department], ['building.envelope', g.source],
      [`${graphPaths.ventilation}.system`, v.productReference, `Explicit compact input or selected initial convention: dh.system.`], [`${graphPaths.ventilation}.system.extract`, v.extract.flowReference, `Explicit compact input or selected initial convention: dh.system.extract.`], [`${graphPaths.ventilation}.system.fans`, v.fans.reference, `Explicit compact input or selected initial convention: dh.system.fans.`], [`${graphPaths.ventilation}.airInlets`, v.inlets.reference, `Explicit compact input or selected initial convention: dh.airInlets.`],
      [`${graphPaths.heating}.installation`, i.source, `Explicit compact input or selected initial convention: thc.heatingInstallation.`], [`${graphPaths.heating}.installation`, i.source, `Explicit compact input or selected initial convention: dh.heatingInstallation.`],
      [`${graphPaths.heatingGenerator}`, productSource, `Explicit compact input or selected initial convention: thc.generators.heating.`], [`${graphPaths.heating}.installation.generator`, productSource, `Explicit compact input or selected initial convention: dh.heatingInstallation.generator.`],
      [`${graphPaths.hotWaterGenerator}`, hotWater.generator.source, `Explicit compact input or selected initial convention: thc.generators.ecs.`], [`${graphPaths.hotWater}.system.generator`, hotWater.generator.source, `Explicit compact input or selected initial convention: dh.thermodynamicWaterHeater.generator.`],
      [`${graphPaths.hotWater}.system.tank`, hotWater.tank.source, `Explicit compact input or selected initial convention: thc.thermodynamicWaterHeater.tank.`], [`${graphPaths.hotWater}.system.tank`, hotWater.tank.source, `Explicit compact input or selected initial convention: dh.thermodynamicWaterHeater.tank.`],
      ...(hotWater.backup === 'NONE' ? [] : [
        [`${graphPaths.hotWater}.system.backup`, hotWater.backup.source, `Explicit compact input or selected initial convention: thc.thermodynamicWaterHeater.backup.`] as const,
        [`${graphPaths.hotWater}.system.tank.backup`, hotWater.backup.source, `Explicit compact input or selected initial convention: thc.thermodynamicWaterHeater.tank.backup.`] as const,
        [`${graphPaths.hotWater}.system.backup`, hotWater.backup.source, `Explicit compact input or selected initial convention: dh.thermodynamicWaterHeater.backup.`] as const,
        [`${graphPaths.hotWater}.system.tank.backup`, hotWater.backup.source, `Explicit compact input or selected initial convention: dh.thermodynamicWaterHeater.tank.backup.`] as const]),
      ...(isGenericCompactCet(hotWater) ? [[`${graphPaths.hotWater}.system.tank.controller`, hotWater.controller.source, `Explicit compact input or selected initial convention: thc.thermodynamicWaterHeater.tank.controller.`] as const,
        [`${graphPaths.hotWater}.system.tank.controller`, hotWater.controller.source, `Explicit compact input or selected initial convention: dh.thermodynamicWaterHeater.tank.controller.`] as const,
        ...(hotWater.condenserCorrection.kind === 'DECLARED_PRODUCT_UA' ? [
          [`${graphPaths.hotWater}.system.condenserCorrection`, hotWater.condenserCorrection.source, `Explicit compact input or selected initial convention: thc.thermodynamicWaterHeater.condenserCorrection.`] as const,
          [`${graphPaths.hotWater}.system.condenserCorrection`, hotWater.condenserCorrection.source, `Explicit compact input or selected initial convention: dh.thermodynamicWaterHeater.condenserCorrection.`] as const] : [])] : []),
      [`installation.house.thc.initialCheckpoint`, temperature.origin, `Explicit compact input or selected initial convention: thc.initialCheckpoint.`], [`installation.house.thc.initialCheckpoint.state`, selected.initial.hourZeroConvention.source, `Explicit compact input or selected initial convention: thc.initialCheckpoint.state.`],
      [`${graphPaths.heatingCarry}`, start.thC.source, `Explicit compact input or selected initial convention: thc.initialCheckpoint.state.carry.heating.`], [`${graphPaths.heatingCounter}`, start.thC.source, `Explicit compact input or selected initial convention: thc.initialCheckpoint.state.undersizedHours.heating.`],
      [`${graphPaths.heating}.start.thc.heatingHydraulic`, start.thC.source, `Explicit compact input or selected initial convention: thc.initialCheckpoint.state.heatingHydraulic.`], [`${graphPaths.heating}.start.dh`, start.thD.source, `Explicit compact input or selected initial convention: dh.initialHeatingCheckpoint.`],
      [`installation.house.dh.numericalStartupSeeds`, temperature.origin, `Explicit compact input or selected initial convention: dh.numericalStartupSeeds.`], ...bayStartupAssumptions]);
    const request = assemble({ building: building(group(systemId), false),
      routeSource: hotWater.backup === 'NONE' ? 'Compact heating-only air/water floor and independent base-only CET'
        : 'Compact separate heating-only air/water floor and independent ordinary type1 CET; existing envelope route',
      groundFloorUe: [{ floorId, inputPath: 'building.envelope.floors[0].uValue', meaning: 'DERIVED_EQUIVALENT_UE', integratedEmitterFloorId: floorId, slab: rawSlab }] });
    const attributed = (basis: Basis) => [i.basis === basis ? 'installation' : '', productBasis === basis ? 'installation.heatingGenerator' : '',
      v.basis === basis ? 'ventilation' : '', hotWater.generator.basis === basis ? `${CET_PATH}.generator` : '',
      hotWater.tank.basis === basis ? `${CET_PATH}.tank` : '', hotWater.backup !== 'NONE' && hotWater.backup.basis === basis ? `${CET_PATH}.backup` : '',
      ...(isGenericCompactCet(hotWater) && hotWater.controller.basis === basis ? [`${CET_PATH}.controller`] : []), ...windowBases(basis)].filter(Boolean);
    // REQ-098: author the heating-only floor and its separate CET once as native components.
    return { status: 'authored', graph: authoredCompactGraph(request, 'HEATING_ONLY_AIR_WATER_HP_CET',
      { house: nativeHouse(thcCheckpoint, i.heatingProgramming, inertia, numericalStartupSeeds), components: [heatingComponent, hotWaterComponent],
        services: { HEATING: heatingComponent.id, DOMESTIC_HOT_WATER: hotWaterComponent.id } }, nativeVentilation({ system, airInlets }), undefined),
      derived: { footprintM2: footprint, perimeterM: perimeter, ...roofDerived, slabUe: floor.uValue, bbioHygieneFlowM3PerHour: bbioHygiene, ...storeyDerived,
        ...(soilResolution.provenance === undefined ? {} : { soilConductivityProvenance: soilResolution.provenance }),
        ...(screening.provenance === undefined ? {} : { screeningProvenance: screening.provenance }),
        ...(heatingResolution.heatingEmitterTypologyProvenance === undefined ? {} : { heatingEmitterTypologyProvenance: heatingResolution.heatingEmitterTypologyProvenance }),
        ...(outdoorLawConventionalProvenance === undefined ? {} : { outdoorLawConventionalProvenance }),
        ...(exteriorBaseTemperatureProvenance === undefined ? {} : { exteriorBaseTemperatureProvenance }),
        ...(heatedPipeLengthProvenance === undefined ? {} : { heatedPipeLengthProvenance }) },
      provenance: { kind: 'COMPACT_RECTANGLE_HEATING_ONLY_AIR_WATER_SEPARATE_CET',
        sourceDerivations: [{ inputPath: 'geometry', outputPath: 'building.envelope', rule: 'Explicit rectangle facade areas and slab/perimeter' },
          ...storeyDerivations, ...atticDerivation, ...planarBridgeDerivations, ...shadingDerivations,
          { inputPath: 'envelope.slab', outputPath: 'building.envelope.floors[0].uValue', rule: 'Existing integrated-floor continuous Ue, Table62 upward' },
          { inputPath: 'installation.heatingGenerator', outputPath: 'thc.heatingInstallation.generator', rule: 'REQ-098 actual mono-service declaration; existing REQ-063 preparation, raw performance retained' },
          { inputPath: 'installation.domesticHotWater', outputPath: 'thc.initialCheckpoint.state.thermodynamicWaterHeater', rule: 'REQ-082/AMB-062 independent mode-owned conventional CET start' },
          ...(heatingResolution.heatingEmitterTypologyProvenance === undefined ? [] : [{ inputPath: 'installation.heatingGenerator.compressor.emitterTypology',
            outputPath: 'thc.heatingEmitterTypologyProvenance', rule: heatingResolution.heatingEmitterTypologyProvenance.source }]),
          ...(exteriorBaseTemperatureProvenance === undefined ? [] : [{ inputPath: exteriorBaseTemperatureInputPath, outputPath: 'thc.exteriorBaseTemperatureProvenance', rule: exteriorBaseTemperatureProvenance.source }]),
          ...(outdoorLawConventionalProvenance === undefined ? [] : [{ inputPath: 'installation.hydraulic.temperatureControl', outputPath: 'thc.outdoorLawConventionalProvenance', rule: 'Annexe III §8.7 Table95' }]),
          ...(heatedPipeLengthProvenance === undefined ? [] : [{ inputPath: `${CET_PATH}.secondary.heatedPipeLength`, outputPath: 'dh.heatedPipeLengthProvenance', rule: heatedPipeLengthProvenance.source }]),
          ...(isGenericCompactCet(hotWater) ? [
            { inputPath: `${CET_PATH}.generator.performance`, outputPath: 'thc.thermodynamicWaterHeater.generator.ecs', rule: 'REQ-080 §8.23.3.1 Figures 126–127/Tables 178–182: existing raw-pivot preparation once' },
            { inputPath: `${CET_PATH}.generator.idleRatio`, outputPath: 'thc.thermodynamicWaterHeater.generator.idleRatio', rule: 'REQ-081 §8.23.3.6.1: independent idle-status preparation once' },
            ...(hotWater.tank.standingLossStatus === 'SOURCE_DEFAULT_OTHER_TANK' ? [{ inputPath: `${CET_PATH}.tank`, outputPath: 'thc.thermodynamicWaterHeater.tank', rule: 'REQ-082 §9.9.3.1/Table282/Eq1768: OTHER loss from actual volume, no entered coefficient' }] : [])] : [])],
        actualDeclarations: [...(g.basis === 'ACTUAL_DECLARATION' ? ['geometry'] : []), ...attributed('ACTUAL_DECLARATION')], referenceHouse,
        referenceEquipment: attributed('REFERENCE_EQUIPMENT'), callerConventions: ['initial.thC', 'initial.thDStartupSeeds', 'initial.bayOpeningRatio',
          'initial.hourZeroConvention', 'initial.heatingScenarioTail', 'initial.heating.thC', 'initial.heating.thD'], ...storeyConventions, ...shadingProvenance, ...durationProvenance,
        methodConventions: isGenericCompactCet(hotWater) ? [
          ...(hotWater.controller.hysteresis.status === 'SOURCE_DEFAULT_2K' ? [{ outputPaths: ['thc.thermodynamicWaterHeater.tank.controller.hysteresis', 'dh.thermodynamicWaterHeater.tank.controller.hysteresis'],
            election: 'SOURCE_DEFAULT_2K', anchors: ['Annexe III §9.10.3.2 (A41141–41142)'], authority: 'REGULATORY_TEXT' as const }] : []),
          ...(hotWater.condenserCorrection.kind === 'AMB_063_CONVENTIONAL_UAHX' ? [{ outputPaths: ['thc.thermodynamicWaterHeater.condenserCorrection', 'dh.thermodynamicWaterHeater.condenserCorrection'],
            election: 'AMB_063_CONVENTIONAL_UAHX', anchors: CET_METHOD_CONVENTIONS.condenserCorrection.anchors, authority: CET_METHOD_CONVENTIONS.condenserCorrection.authority }] : [])]
          : CET_METHOD_CONVENTION_PROVENANCE } };
  }

  if (isCompactHeatingOnlyRadiator(selected)) {
    const i = selected.installation, v = oneSystem(selected.ventilation), hotWater = i.domesticHotWater;
    const selectedCooler = i.cooling;
    const independentCooler = selectedCooler === undefined ? undefined : {
      ...globalThis.structuredClone(selectedCooler.generator), generatorId: `${buildingId}-independent-cooler`,
      generationId: `${buildingId}-cooling-generation`, groupId } satisfies AirToAirCoolingGenerator;
    const independentCooling = independentCooler === undefined || selectedCooler === undefined ? undefined : {
      thc: { emitter: globalThis.structuredClone(selectedCooler.emitter),
        programming: globalThis.structuredClone(selectedCooler.programming), distribution: 'FICTITIOUS_LOSSLESS_ID_TYPE_0' as const },
      installedCooling: { kind: 'INDEPENDENT_COOLING_ONLY' as const, systemId: `${buildingId}-independent-cooling`, zoneId, groupId,
        generator: globalThis.structuredClone(independentCooler), dependencies: { heating: 'NONE' as const,
          ventilation: 'NONE' as const, recirculation: 'NONE' as const, dehumidification: 'NONE' as const, recoveredHeat: 'NONE' as const } },
      checkpoint: { carry: { generatorId: independentCooler.generatorId, generationId: independentCooler.generationId,
        remainingEnergy: wattHours(AIR_TO_AIR_ROUTE_LITERALS.coolingZeroCarry.value.remainingEnergy) },
        effective: globalThis.structuredClone(AIR_TO_AIR_ROUTE_LITERALS.coolingYearStart.value.effective),
        restartTarget: celsius(AIR_TO_AIR_ROUTE_LITERALS.coolingYearStart.value.restartTarget),
        undersizedHours: AIR_TO_AIR_ROUTE_LITERALS.coolingZeroCarry.value.undersizedHours } };
    const authoredVentilation = authorCompactVentilation(v, buildingId, groupId);
    const { systemId, system, airInlets, assessedVentilationYear } = authoredVentilation;
    const generationId = `${buildingId}-heating-generation`, generatorId = `${buildingId}-heating-air-water-hp`;
    const ecsGenerationId = `${buildingId}-ecs-generation`, networkId = `${buildingId}-ecs-network`;
    const assemblyId = `${buildingId}-ecs-tank-assembly`;
    const { source: productSource, basis: productBasis, ...technical } = globalThis.structuredClone(i.heatingGenerator);
    const generator: HydronicHeatingHeatPumpDeclaration = { ...technical, generatorId, generationId, groupId, service: 'HEATING' };
    const emitter: DhSingleHydronicRadiatorEmitterInput = { kind: 'SINGLE_HYDRONIC_RADIATOR',
      spatialClass: i.radiatorEmitter.spatialClass, ceilingBand: i.radiatorEmitter.ceilingBand,
      temporalControl: globalThis.structuredClone(i.radiatorEmitter.temporalControl), servedAreaRatio: 1, servedEnergyRatio: 1,
      presenceDetection: 'NONE', localFans: 'NONE', backLoss: 'NONE' };
    const heatingBackup: SharedHpJouleHeatingBackupDeclaration | undefined = i.heatingBackup === undefined ? undefined : {
      ...globalThis.structuredClone(i.heatingBackup), kind: 'DIRECT_JOULE_HEATING_BACKUP', service: 'HEATING',
      generatorId: `${buildingId}-heating-joule-backup`, generationId, groupId, identicalGenerators: 1, generationManagement: 'CASCADE' };
    if (heatingBackup !== undefined) {
      const refused = assessSharedHpJouleHeatingBackup(heatingBackup, generator);
      if (refused.length > 0) return { status: 'invalid', reasons: refused.map(issue => ({
        inputPath: `installation.heatingBackup${issue.inputPath}`, message: issue.message })) };
    }
    const heatingInstallation: HeatingOnlyAirWaterRadiatorInstallationDeclaration = { generator, emitter,
      hydraulic: { ...globalThis.structuredClone(i.hydraulic), groupId, generationId,
        groupCircuitId: `${buildingId}-hydraulic-group`, intergroupId: `${buildingId}-hydraulic-intergroup` },
      generationControl: globalThis.structuredClone(i.generationControl), unheatedBufferFactor: i.unheatedBufferFactor,
      source: i.source, basis: i.basis };
    let heatingResolution: ReturnType<typeof resolveHeatingOnlyAirWaterInstallation>;
    try {
      heatingResolution = resolveHeatingOnlyAirWaterInstallation(heatingInstallation, selected.site, selected.site.altitude);
      prepareHeatingOnlyAirWaterInstallation(heatingResolution.installation, groupId);
    } catch (error) { return { status: 'invalid', reasons: [{ inputPath: 'installation', message: String(error) }] }; }
    const ecsEmitter: DhMiEcsDemandEmitter = { ...globalThis.structuredClone(i.ecsEmitter), kind: 'FULL_SHARE_SINGLE_HOUSE_ECS_EMITTER',
      emitterId: `${buildingId}-ecs-emitter`, groupId, generationId: ecsGenerationId,
      secondaryNetworkId: networkId, usage: UsageType.SINGLE_FAMILY_HOUSE, groupArea };
    const recovery = (value: { convective: number; radiative: number }) =>
      ({ convective: wattHours(value.convective), radiative: wattHours(value.radiative) });
    const start = selected.initial.heating;
    const baseCheckpoint = checkpointCommon({});
    const heatingState = {
      ...(independentCooling === undefined ? {} : { cooling: independentCooling.checkpoint }),
      heatingHydraulic: { groupId, generationId, endHour: 0, operatingWaterC: celsius(start.thC.operatingWaterC),
        recoveredHydraulicHeat: recovery(start.thC.recoveredHydraulicHeatWh) },
      effectiveHeating: { utcDay: 0, authorized: true }, restartHeatingTarget: celsius(0),
      undersizedHours: { heating: start.thC.undersizedHours, ecs: 0 } };
    const { fan: ceilingFan, refused: refusedFan } = fans.author(`${buildingId}-ceiling-fan`, { groupId, area: groupArea, volume: cubicMeters(volume) });
    if (refusedFan !== undefined) return { status: 'invalid', reasons: [refusedFan] };
    const cHeatingCarry = { generatorId, generationId, remainingEnergy: wattHours(start.thC.remainingEnergyWh) };
    let houseCheckpoint: ResidentialHouseThCDeclarations['initialCheckpoint'];
    let hotWaterComponent: InstallationComponent;
    let dhSeeds: NonNullable<ResidentialHouseDeclarations['dh']>['numericalStartupSeeds'];
    let heatedPipeLengthProvenance: EcsHeatedLengthProvenance | undefined;
    try {
      if (hotWater.kind === 'STORAGE') {
        const ecsGenerator: DirectJouleGenerator = { kind: 'DIRECT_JOULE', generatorId: `${buildingId}-ecs-joule`,
          generationId: ecsGenerationId, groupId, service: 'ECS', nominalPower: watts(hotWater.generator.nominalPowerW) };
        const directJouleTank: DhDirectJouleTankSystem = {
          kind: 'SINGLE_HOUSE_ECS_ONLY_DIRECT_JOULE_TANK', assemblyId, location: hotWater.location,
          backup: hotWater.backup, emitter: ecsEmitter,
          secondary: { ...globalThis.structuredClone(hotWater.secondary), kind: 'SINGLE_DWELLING_DIRECT_STORAGE_SECONDARY_ECS',
            groupId, networkId, storageAssemblyId: assemblyId },
          tank: { kind: 'BASE_ONLY_DIRECT_JOULE_ECS_TANK', tankId: `${buildingId}-ecs-tank`, groupId,
            generationId: ecsGenerationId, volume: hotWater.tank.volume, maximumTemperature: hotWater.tank.maximumTemperature,
            ...(hotWater.tank.lossStatus === 'SOURCE_DEFAULT_TABLE_283_JOULE'
              ? { lossStatus: hotWater.tank.lossStatus, orientation: hotWater.tank.orientation }
              : { lossStatus: hotWater.tank.lossStatus, lossCoefficient: hotWater.tank.lossCoefficient }) },
          generator: ecsGenerator, controller: globalThis.structuredClone(hotWater.controller) };
        const prepared = prepareDirectJouleTankHour(directJouleTank, 'TH_C', { group: group(systemId), usage: UsageType.SINGLE_FAMILY_HOUSE });
        const tankStart = prepared.initialCheckpoint();
        // REQ-076/AMB-062: validate the separately owned D constructor; no C successor is transplanted.
        prepareDirectJouleTankHour(directJouleTank, 'TH_D', { group: group(systemId), usage: UsageType.SINGLE_FAMILY_HOUSE }).initialCheckpoint();
        heatedPipeLengthProvenance = resolveEcsHeatedPipeLength(directJouleTank.secondary,
          { group: group(systemId), usage: UsageType.SINGLE_FAMILY_HOUSE }, ecsEmitter).provenance;
        houseCheckpoint = { ...baseCheckpoint, seasonHistory: [], state: { ...baseCheckpoint.state,
          effectiveHeating: heatingState.effectiveHeating, restartHeatingTarget: heatingState.restartHeatingTarget,
          recoveredWaterHeat: tankStart.tankRecoveredForNextHour, previousWaterDraw: false } };
        hotWaterComponent = { id: 'hot-water', kind: 'DIRECT_JOULE_TANK_HOT_WATER', system: directJouleTank,
          start: { thc: { carry: { generatorId: ecsGenerator.generatorId, generationId: ecsGenerationId, remainingEnergy: wattHours(0) },
            undersizedHours: 0, directJouleTank: tankStart } } };
        dhSeeds = blowsAirIn(system) ? selected.initial.thDStartupSeeds.map(seed => {
          if (typeof seed.previousSupplyDensityKgPerM3 !== 'number' || !positive(seed.previousSupplyDensityKgPerM3))
            throw new Error('Declare the Th-D density of the blown-in air before the start.');
          return { air: celsiusToKelvin(celsius(seed.airC)), resolution: celsiusToKelvin(celsius(seed.resolutionC)),
            mass: celsiusToKelvin(celsius(seed.massC)), groupHumidity: kilogramsPerKilogram(seed.humidityKgPerKg),
            previousSupplyDensity: kilogramsPerCubicMeter(seed.previousSupplyDensityKgPerM3) };
        }) : numericalStartupSeeds;
      } else {
        const thermodynamicWaterHeater = authorCompactCet(globalThis.structuredClone(hotWater), buildingId, groupId, ecsEmitter);
        const cetStart = prepareThermodynamicWaterHeaterHour(thermodynamicWaterHeater, 'TH_C',
          { group: group(systemId), usage: UsageType.SINGLE_FAMILY_HOUSE }).initialCheckpoint();
        prepareThermodynamicWaterHeaterHour(thermodynamicWaterHeater, 'TH_D',
          { group: group(systemId), usage: UsageType.SINGLE_FAMILY_HOUSE }).initialCheckpoint();
        heatedPipeLengthProvenance = resolveEcsHeatedPipeLength(thermodynamicWaterHeater.secondary,
          { group: group(systemId), usage: UsageType.SINGLE_FAMILY_HOUSE }, ecsEmitter).provenance;
        houseCheckpoint = { ...baseCheckpoint, seasonHistory: [], state: { ...baseCheckpoint.state,
          effectiveHeating: heatingState.effectiveHeating, restartHeatingTarget: heatingState.restartHeatingTarget,
          recoveredWaterHeat: cetStart.recoveredForNextHour, previousWaterDraw: cetStart.previousDrawOccurred } };
        hotWaterComponent = { id: 'hot-water', kind: 'THERMODYNAMIC_WATER_HEATER', system: thermodynamicWaterHeater,
          start: { thc: { carry: { generatorId: thermodynamicWaterHeater.generator.generatorId, generationId: ecsGenerationId,
            remainingEnergy: cetStart.unservedDrawCarry }, undersizedHours: 0, thermodynamicWaterHeater: cetStart } } };
        dhSeeds = blowsAirIn(system) ? selected.initial.thDStartupSeeds.map(seed => {
          if (typeof seed.previousSupplyDensityKgPerM3 !== 'number' || !positive(seed.previousSupplyDensityKgPerM3))
            throw new Error('Declare the Th-D density of the blown-in air before the start.');
          return { air: celsiusToKelvin(celsius(seed.airC)), resolution: celsiusToKelvin(celsius(seed.resolutionC)),
            mass: celsiusToKelvin(celsius(seed.massC)), groupHumidity: kilogramsPerKilogram(seed.humidityKgPerKg),
            previousSupplyDensity: kilogramsPerCubicMeter(seed.previousSupplyDensityKgPerM3) };
        }) : numericalStartupSeeds;
      }
    } catch (error) { return { status: 'invalid', reasons: [{ inputPath: CET_PATH, message: String(error) }] }; }
    sourceEnvelope(() => {
      if (e.slab.physicalElection !== undefined) source('cep.thermalInputRoute.groundFloorUe[0].physicalElection', floorId, e.slab.physicalElection.source);
      for (const field of ['area', 'perimeter', 'wallThickness', 'soilConductivity', 'effectiveFloorResistance', 'insulation.kind', 'surfaceConditions.heatFlow'])
        source(`cep.thermalInputRoute.groundFloorUe[0].slab.${field}`, floorId,
          field === 'soilConductivity' && soilResolution.provenance !== undefined ? soilResolution.provenance.source : e.slab.source);
    });
    const storedPath = hotWater.kind === 'STORAGE' ? 'directJouleTank' : 'thermodynamicWaterHeater';
    callerAssumptions([
      ...(selectedCooler === undefined ? [] : [[`${graphPaths.cooling}.cooling`, selectedCooler.source, `Explicit compact input or selected initial convention: thc.cooling.`] as const,
        [`${graphPaths.cooling}.generator`, selectedCooler.source, `Explicit compact input or selected initial convention: thc.generators.cooling.`] as const, [`${graphPaths.cooling}.generator`, selectedCooler.source, `Explicit compact input or selected initial convention: dh.installedCooling.generator.`] as const,
        [`${graphPaths.cooling}.start.thc.cooling`, selected.initial.hourZeroConvention.source, `Explicit compact input or selected initial convention: thc.initialCheckpoint.state.cooling.`] as const]),
      ...(i.heatingBackup === undefined ? [] : [[`${graphPaths.heating}.heatingBackup`, i.heatingBackup.source, `Explicit compact input or selected initial convention: thc.heatingBackup.`] as const, [`${graphPaths.heating}.heatingBackup`, i.heatingBackup.source, `Explicit compact input or selected initial convention: dh.heatingBackup.`] as const]),
['building.location', selected.site.department], ['building.envelope', g.source],
      ...declaredHygroAssumptions(v, graphPaths.ventilation),
      [`${graphPaths.ventilation}.system`, 'productReference' in v ? v.productReference : v.certificationReference, `Explicit compact input or selected initial convention: dh.system.`],
      [`${graphPaths.heating}.installation`, i.source, `Explicit compact input or selected initial convention: thc.heatingInstallation.`], [`${graphPaths.heating}.installation`, i.source, `Explicit compact input or selected initial convention: dh.heatingInstallation.`],
      [`${graphPaths.heatingEmitter}`, i.radiatorEmitter.source, `Explicit compact input or selected initial convention: thc.emitter.`], [`${graphPaths.heatingEmitter}`, i.radiatorEmitter.source, `Explicit compact input or selected initial convention: dh.emitter.`],
      [`${graphPaths.heatingGenerator}`, productSource, `Explicit compact input or selected initial convention: thc.generators.heating.`], [`${graphPaths.heating}.installation.generator`, productSource, `Explicit compact input or selected initial convention: dh.heatingInstallation.generator.`],
      [`${graphPaths.hotWaterGenerator}`, hotWater.generator.source, `Explicit compact input or selected initial convention: thc.generators.ecs.`], [`${graphPaths.hotWater}.system.generator`, hotWater.generator.source, `Explicit compact input or selected initial convention: dh.${storedPath}.generator.`],
      [`${graphPaths.hotWater}.system.tank`, hotWater.tank.source, `Explicit compact input or selected initial convention: thc.${storedPath}.tank.`], [`${graphPaths.hotWater}.system.tank`, hotWater.tank.source, `Explicit compact input or selected initial convention: dh.${storedPath}.tank.`],
      ...(hotWater.kind === 'HEAT_PUMP_STORAGE' && hotWater.backup !== 'NONE' ? [
        [`${graphPaths.hotWater}.system.backup`, hotWater.backup.source, `Explicit compact input or selected initial convention: thc.${storedPath}.backup.`] as const, [`${graphPaths.hotWater}.system.backup`, hotWater.backup.source, `Explicit compact input or selected initial convention: dh.${storedPath}.backup.`] as const] : []),
      ...(hotWater.kind === 'HEAT_PUMP_STORAGE' && isGenericCompactCet(hotWater) ? [
        [`${graphPaths.hotWater}.system.controller`, hotWater.controller.source, `Explicit compact input or selected initial convention: thc.${storedPath}.controller.`] as const, [`${graphPaths.hotWater}.system.controller`, hotWater.controller.source, `Explicit compact input or selected initial convention: dh.${storedPath}.controller.`] as const,
        ...(hotWater.condenserCorrection.kind === 'DECLARED_PRODUCT_UA' ? [
          [`${graphPaths.hotWater}.system.condenserCorrection`, hotWater.condenserCorrection.source, `Explicit compact input or selected initial convention: thc.${storedPath}.condenserCorrection.`] as const,
          [`${graphPaths.hotWater}.system.condenserCorrection`, hotWater.condenserCorrection.source, `Explicit compact input or selected initial convention: dh.${storedPath}.condenserCorrection.`] as const] : [])] : []),
      [`installation.house.thc.initialCheckpoint`, temperature.origin, `Explicit compact input or selected initial convention: thc.initialCheckpoint.`], [`installation.house.thc.initialCheckpoint.state`, selected.initial.hourZeroConvention.source, `Explicit compact input or selected initial convention: thc.initialCheckpoint.state.`],
      [`${graphPaths.heating}.start.thc.heatingHydraulic`, start.thC.source, `Explicit compact input or selected initial convention: thc.initialCheckpoint.state.heatingHydraulic.`], [`${graphPaths.heatingCarry}`, start.thC.source, `Explicit compact input or selected initial convention: thc.initialCheckpoint.state.carry.heating.`],
      [`${graphPaths.heating}.start.dh`, start.thD.source, `Explicit compact input or selected initial convention: dh.initialHeatingCheckpoint.`], [`installation.house.dh.numericalStartupSeeds`, temperature.origin, `Explicit compact input or selected initial convention: dh.numericalStartupSeeds.`], ...bayStartupAssumptions,
      ...fans.claims(graphPaths.fan)]);
    const request = assemble({ building: building(group(systemId), cooled),
      routeSource: 'Independent heating-only air/water radiators and separately owned stored ECS; ordinary non-integrated slab',
      groundFloorUe: [{ floorId, inputPath: 'building.envelope.floors[0].uValue', meaning: 'DERIVED_NON_INTEGRATED_EQUIVALENT_UE',
        physicalElection: NON_INTEGRATED_SLAB, slab: rawSlab }] });
    const attributed = (basis: Basis) => [i.basis === basis ? 'installation' : '',
      ...(i.heatingBackup?.basis === basis ? ['installation.heatingBackup'] : []),
      ...(selectedCooler?.basis === basis ? ['installation.cooling'] : []),
      productBasis === basis ? 'installation.heatingGenerator' : '', i.radiatorEmitter.basis === basis ? 'installation.radiatorEmitter' : '',
      v.basis === basis ? 'ventilation' : '', hotWater.tank.basis === basis ? `${CET_PATH}.tank` : '',
      ...(hotWater.kind === 'HEAT_PUMP_STORAGE' ? [hotWater.generator.basis === basis ? `${CET_PATH}.generator` : '',
        hotWater.backup !== 'NONE' && hotWater.backup.basis === basis ? `${CET_PATH}.backup` : '',
        isGenericCompactCet(hotWater) && hotWater.controller.basis === basis ? `${CET_PATH}.controller` : ''] : []),
      ...fans.declared(basis), ...windowBases(basis)].filter(Boolean);
    // Bind radiator heating, stored hot water and any independent split separately.
    const heatingComponent: HeatingOnlyAirWaterHeatPumpComponent = { id: 'heating', kind: 'HEATING_ONLY_AIR_WATER_HEAT_PUMP',
      installation: globalThis.structuredClone(heatingInstallation), ...(heatingBackup === undefined ? {} : { heatingBackup }),
      distribution: 'REAL_RADIATOR_HYDRAULIC_TYPE_1', start: { thc: { carry: cHeatingCarry,
        undersizedHours: start.thC.undersizedHours, heatingHydraulic: heatingState.heatingHydraulic },
        dh: { groupId, generationId, endHour: 0, recoveredHydraulicHeat: recovery(start.thD.recoveredHydraulicHeatWh) } } };
    const cooler: IndependentAirToAirCoolerComponent | undefined = independentCooling === undefined || independentCooler === undefined ? undefined : {
      id: 'cooler', kind: 'INDEPENDENT_AIR_TO_AIR_COOLER', generator: globalThis.structuredClone(independentCooler),
      cooling: globalThis.structuredClone(independentCooling.thc),
      coolingLink: (({ generator: _product, ...link }) => { void _product; return globalThis.structuredClone(link); })(independentCooling.installedCooling),
      start: { thc: { cooling: globalThis.structuredClone(independentCooling.checkpoint) } } };
    const uncooled: ComposedFamily = hotWater.kind === 'STORAGE' ? 'HEATING_ONLY_AIR_WATER_HP_TANK' : 'HEATING_ONLY_AIR_WATER_HP_CET';
    const family = cooler === undefined ? uncooled : independentlyCooledFamily(uncooled);
    if (family === undefined) throw new Error(`No graph family for ${uncooled} with an independent cooler.`);
    return { status: 'authored', graph: authoredCompactGraph(request, family,
      { house: nativeHouse(houseCheckpoint, i.heatingProgramming, inertia, dhSeeds),
        components: cooler === undefined ? [heatingComponent, hotWaterComponent] : [heatingComponent, hotWaterComponent, cooler],
        services: { HEATING: heatingComponent.id, DOMESTIC_HOT_WATER: hotWaterComponent.id, ...(cooler === undefined ? {} : { COOLING: cooler.id }) } },
      nativeVentilation({ system, airInlets, assessedVentilationYear }), nativeFan(ceilingFan)),
      derived: { footprintM2: footprint, perimeterM: perimeter, ...roofDerived, slabUe: floor.uValue,
        bbioHygieneFlowM3PerHour: bbioHygiene, ...storeyDerived,
        ...(heatedPipeLengthProvenance === undefined ? {} : { heatedPipeLengthProvenance }),
        ...(heatingResolution.heatingEmitterTypologyProvenance === undefined ? {} : { heatingEmitterTypologyProvenance: heatingResolution.heatingEmitterTypologyProvenance }) },
      provenance: { kind: hotWater.kind === 'STORAGE' ? 'COMPACT_RECTANGLE_HEATING_ONLY_AIR_WATER_RADIATORS_SEPARATE_STORAGE'
          : 'COMPACT_RECTANGLE_HEATING_ONLY_AIR_WATER_RADIATORS_SEPARATE_CET',
        sourceDerivations: [...storeyDerivations, ...atticDerivation, ...planarBridgeDerivations, ...shadingDerivations,
          { inputPath: 'envelope.slab', outputPath: 'building.envelope.floors[0].uValue', rule: 'Ordinary explicitly non-integrated slab, Table62 downward films; wall radiators have no Eq795 floor back-loss binding' },
          { inputPath: 'installation.heatingGenerator', outputPath: 'thc.heatingInstallation.generator', rule: 'REQ-098 mono-service source owns its full authorized hour independently of ECS charging' },
          ...(heatingBackup === undefined ? [] : [{ inputPath: 'installation.heatingBackup', outputPath: 'thc.heatingBackup',
            rule: 'REQ-093 same-generation Joule owns its full heating hour; only the last cascade remainder carries. D retains both machine declarations under bounded REQ-098 physical-only heating.' }]),
          { inputPath: 'installation.radiatorEmitter', outputPath: 'thc.emitter', rule: 'REQ-096 actual declared radiator class/control and whole-network hydraulic geometry' },
          { inputPath: CET_PATH, outputPath: `thc.${storedPath}`, rule: 'Existing separate ECS assembly and independently owned C/D conventional constructors' }],
        actualDeclarations: [...(g.basis === 'ACTUAL_DECLARATION' ? ['geometry'] : []), ...attributed('ACTUAL_DECLARATION')],
        referenceEquipment: attributed('REFERENCE_EQUIPMENT'),
        referenceHouse, callerConventions: ['initial.thC', 'initial.thDStartupSeeds', 'initial.hourZeroConvention', 'initial.heating.thC', 'initial.heating.thD'],
        ...storeyConventions, ...shadingProvenance, ...durationProvenance } };
  }

  if (selected.installation.kind === 'DIRECT_JOULE' || selected.installation.kind === AIR_TO_AIR_INSTALLATION) {
    const authoredVentilation = authorCompactVentilation(oneSystem(selected.ventilation), buildingId, groupId);
    const v = oneSystem(selected.ventilation), i = selected.installation, hotWater = i.domesticHotWater;
    const joule = i.kind === 'DIRECT_JOULE' ? i : undefined, air = i.kind === AIR_TO_AIR_INSTALLATION ? i : undefined;
    const storage = hotWater.kind === 'STORAGE', cetSelected = hotWater.kind === 'HEAT_PUMP_STORAGE';
    const { systemId } = authoredVentilation;
    // Expand the air/air pump and its indoor units, including any reversible cooling.
    let airAuthored: CompactAirUnitAuthored | undefined;
    if (air !== undefined) {
      const owner = { generatorId: `${buildingId}-air-to-air-hp`, generationId: `${buildingId}-heating-generation`, groupId, zoneId,
        systemId: `${buildingId}-reversible-cooling` };
      const outcome = air.rooms === undefined ? authorCompactAirToAir(air.heatPump, air.emitter, owner)
        : authorAirUnitWithHeaters(air, owner, { id: buildingId, areaM2: shab, site: selected.site });
      if ('reasons' in outcome) return { status: 'invalid', reasons: outcome.reasons };
      airAuthored = outcome.authored;
    }
    const paired = joule?.pairedHeating === undefined ? undefined
      : authorCompactPairedJouleHeating(joule, buildingId, groupId, shab);
    const emitter: DhSingleJouleEmitterInput | CompactAirUnitAuthored['emitter'] | PairedJouleTowelEmitterInput = paired !== undefined ? paired.emitter : joule !== undefined
      ? { kind: 'CONVENTIONAL_SINGLE_JOULE',
        convectionCategory: joule.emitter.convectionCategory, spatialClass: joule.emitter.spatialClass,
        ceilingBand: joule.emitter.ceilingBand, temporalControl: requireCompactSingleJouleTemporalControl(joule.emitter.temporalControl),
        servedAreaRatio: 1, servedEnergyRatio: 1, presenceDetection: joule.emitter.presenceDetection ?? 'NONE', localFans: 'NONE', backLoss: 'NONE' }
      : airAuthored!.emitter;
    const heatingGenerator: DirectJouleGenerator | CompactAirToAirAuthored['generator'] = joule !== undefined
      ? { kind: 'DIRECT_JOULE', generatorId: `${buildingId}-heating-joule`,
        generationId: `${buildingId}-heating-generation`, groupId, service: 'HEATING',
        nominalPower: watts(joule.heatingGenerator.nominalPowerW) }
      : airAuthored!.generator;
    const selectedCooler = i.cooling;
    const independentCooler = selectedCooler === undefined ? undefined : {
      ...globalThis.structuredClone(selectedCooler.generator), generatorId: `${buildingId}-independent-cooler`,
      generationId: `${buildingId}-cooling-generation`, groupId } satisfies AirToAirCoolingGenerator;
    const independentCooling = independentCooler === undefined || selectedCooler === undefined ? undefined : {
      thc: { emitter: globalThis.structuredClone(selectedCooler.emitter),
        programming: globalThis.structuredClone(selectedCooler.programming), distribution: 'FICTITIOUS_LOSSLESS_ID_TYPE_0' as const },
      installedCooling: { kind: 'INDEPENDENT_COOLING_ONLY' as const, systemId: `${buildingId}-independent-cooling`, zoneId, groupId,
        generator: globalThis.structuredClone(independentCooler), dependencies: { heating: 'NONE' as const,
          ventilation: 'NONE' as const, recirculation: 'NONE' as const, dehumidification: 'NONE' as const, recoveredHeat: 'NONE' as const } },
      checkpoint: { carry: { generatorId: independentCooler.generatorId, generationId: independentCooler.generationId,
        remainingEnergy: wattHours(AIR_TO_AIR_ROUTE_LITERALS.coolingZeroCarry.value.remainingEnergy) },
        effective: globalThis.structuredClone(AIR_TO_AIR_ROUTE_LITERALS.coolingYearStart.value.effective),
        restartTarget: celsius(AIR_TO_AIR_ROUTE_LITERALS.coolingYearStart.value.restartTarget),
        undersizedHours: AIR_TO_AIR_ROUTE_LITERALS.coolingZeroCarry.value.undersizedHours } };
    const cooledGroup = independentCooling === undefined ? airAuthored?.cooled : independentCooling;
    const ecsGenerationId = `${buildingId}-ecs-generation`;
    const ecsGenerator: DirectJouleGenerator | undefined = hotWater.kind === 'HEAT_PUMP_STORAGE' ? undefined
      : { kind: 'DIRECT_JOULE', generatorId: `${buildingId}-ecs-joule`, generationId: ecsGenerationId, groupId, service: 'ECS',
        nominalPower: watts(hotWater.generator.nominalPowerW) };
    const networkId = `${buildingId}-ecs-network`, assemblyId = `${buildingId}-ecs-tank-assembly`;
    const ecsEmitter: DhMiEcsDemandEmitter = { ...i.ecsEmitter, kind: 'FULL_SHARE_SINGLE_HOUSE_ECS_EMITTER',
      emitterId: `${buildingId}-ecs-emitter`, groupId, generationId: ecsGenerationId,
      secondaryNetworkId: networkId, usage: UsageType.SINGLE_FAMILY_HOUSE, groupArea };
    // REQ-080–082. IdCET uses CET_METHOD_CONVENTIONS. Generic §8.23 declarations
    // supply explicit control, loss and condenser choices.
    let thermodynamicWaterHeater: ThermodynamicWaterHeaterSystem | undefined;
    if (hotWater.kind === 'HEAT_PUMP_STORAGE') {
      thermodynamicWaterHeater = authorCompactCet(hotWater, buildingId, groupId, ecsEmitter);
    }
    const directJouleTank: DhDirectJouleTankSystem | undefined = hotWater.kind === 'SOLAR_STORAGE'
      ? authorSolarTank(hotWater, { buildingId, groupId }, ecsEmitter, ecsGenerator!) : hotWater.kind === 'STORAGE' ? {
      kind: 'SINGLE_HOUSE_ECS_ONLY_DIRECT_JOULE_TANK', assemblyId, location: hotWater.location,
      backup: hotWater.backup, emitter: ecsEmitter,
      secondary: { ...hotWater.secondary, kind: 'SINGLE_DWELLING_DIRECT_STORAGE_SECONDARY_ECS', groupId,
        networkId, storageAssemblyId: assemblyId },
      tank: { kind: 'BASE_ONLY_DIRECT_JOULE_ECS_TANK', tankId: `${buildingId}-ecs-tank`, groupId,
        generationId: ecsGenerationId, volume: hotWater.tank.volume,
        maximumTemperature: hotWater.tank.maximumTemperature,
        ...(hotWater.tank.lossStatus === 'SOURCE_DEFAULT_TABLE_283_JOULE'
          ? { lossStatus: hotWater.tank.lossStatus, orientation: hotWater.tank.orientation }
          : { lossCoefficient: hotWater.tank.lossCoefficient, lossStatus: hotWater.tank.lossStatus }) },
      generator: ecsGenerator!, controller: hotWater.controller } : undefined;
    const instantaneous: DhDomesticHotWaterDeclaration | undefined = hotWater.kind === 'INSTANTANEOUS'
      ? { ...hotWater.distribution, kind: 'SINGLE_DWELLING_INSTANTANEOUS_JOULE', groupId } : undefined;
    let heatedPipeLengthProvenance: EcsHeatedLengthProvenance | undefined;
    try {
      const secondaryDeclaration = instantaneous !== undefined ? instantaneous : directJouleTank !== undefined
        ? directJouleTank.secondary : thermodynamicWaterHeater!.secondary;
      heatedPipeLengthProvenance = resolveEcsHeatedPipeLength(secondaryDeclaration,
        { group: group(systemId), usage: UsageType.SINGLE_FAMILY_HOUSE }, ecsEmitter).provenance;
    } catch (error) { return { status: 'invalid', reasons: [{ inputPath: 'installation.domesticHotWater', message: String(error) }] }; }
    // REQ-073/076 and AMB-062: the tank's hour zero is the source-owned conventional start.
    let tankStart: ReturnType<ReturnType<typeof prepareDirectJouleTankHour>['initialCheckpoint']> | undefined;
    let standingLossProvenance: JouleTankStandingLossProvenance | undefined;
    if (directJouleTank !== undefined) try {
      const preparedTank = prepareDirectJouleTankHour(directJouleTank, 'TH_C', { group: group(systemId), usage: UsageType.SINGLE_FAMILY_HOUSE });
      tankStart = preparedTank.initialCheckpoint();
      standingLossProvenance = preparedTank.standingLossProvenance;
    } catch (error) { return { status: 'invalid', reasons: [{ inputPath: 'installation.domesticHotWater', message: String(error) }] }; }
    // REQ-082/REQ-076 and AMB-062: the CET tank's hour zero is the same source-owned conventional start (Th-C ambient).
    let cetStart: ReturnType<ReturnType<typeof prepareThermodynamicWaterHeaterHour>['initialCheckpoint']> | undefined;
    if (thermodynamicWaterHeater !== undefined) try {
      cetStart = prepareThermodynamicWaterHeaterHour(thermodynamicWaterHeater, 'TH_C', { group: group(systemId), usage: UsageType.SINGLE_FAMILY_HOUSE }).initialCheckpoint();
    } catch (error) { return { status: 'invalid', reasons: [{ inputPath: 'installation.domesticHotWater', message: String(error) }] }; }
    const zero = { convective: watts(0), radiative: watts(0) };
    const initialCheckpoint = checkpointCommon({});
    const pairedStart = paired === undefined || !('pairedJouleHeating' in selected.initial) ? undefined : selected.initial.pairedJouleHeating;
    if (paired !== undefined) requireCompactPairedJouleInitial(pairedStart);
    const thcCheckpoint = { ...initialCheckpoint, state: { ...initialCheckpoint.state,
      recoveredWaterHeat: tankStart !== undefined ? tankStart.tankRecoveredForNextHour
        : cetStart !== undefined ? cetStart.recoveredForNextHour : zero,
      previousWaterDraw: false, ...(tankStart === undefined ? {} : { directJouleTank: tankStart }),
      ...(cetStart === undefined ? {} : { thermodynamicWaterHeater: cetStart }),
      ...(cooledGroup === undefined ? {} : { cooling: cooledGroup.checkpoint }),
      carry: { heating: paired !== undefined && pairedStart !== undefined
        ? { generatorId: paired.ordinary.generatorId, generationId: paired.ordinary.generationId, remainingEnergy: wattHours(pairedStart.ordinary.remainingEnergyWh) }
        : joule !== undefined ? { ...heatingGenerator, remainingEnergy: wattHours(0) }
        : { generatorId: heatingGenerator.generatorId, generationId: heatingGenerator.generationId, remainingEnergy: wattHours(0) },
        ecs: ecsGenerator !== undefined ? { ...ecsGenerator, remainingEnergy: wattHours(0) }
          : { generatorId: thermodynamicWaterHeater!.generator.generatorId, generationId: ecsGenerationId,
            remainingEnergy: wattHours(cetStart!.unservedDrawCarry) } },
      effectiveHeating: { utcDay: 0, authorized: true }, restartHeatingTarget: celsius(0),
      ...(paired === undefined || pairedStart === undefined ? {} : { towelHeating: { generatorId: paired.towel.generatorId, generationId: paired.towel.generationId,
        remainingEnergy: wattHours(pairedStart.towel.remainingEnergyWh), undersizedHours: pairedStart.towel.undersizedHours } }),
      undersizedHours: { heating: pairedStart === undefined ? 0 : pairedStart.ordinary.undersizedHours, ecs: 0 } }, seasonHistory: [] };
    const { fan: ceilingFan, refused: refusedFan } = fans.author(`${buildingId}-ceiling-fan`, { groupId, area: groupArea, volume: cubicMeters(volume) });
    if (refusedFan !== undefined) return { status: 'invalid', reasons: [refusedFan] };
    const evaluatedBuilding = building(group(systemId), cooled);
    sourceEnvelope(() => {
      // REQ-079: the election and every slab operand carry exactly one exact-path source claim.
      source('cep.thermalInputRoute.groundFloorUe[0].physicalElection', floorId, e.slab.physicalElection!.source);
      for (const field of ['area', 'perimeter', 'wallThickness', 'soilConductivity',
        'effectiveFloorResistance', 'insulation.kind', 'surfaceConditions.heatFlow'])
        source(`cep.thermalInputRoute.groundFloorUe[0].slab.${field}`, floorId, field === 'soilConductivity' && soilResolution.provenance !== undefined
          ? soilResolution.provenance.source : e.slab.source);
    });
    callerAssumptions([['building.location', selected.site.department],
      ['building.envelope', g.source],
      ...compactBahiaCallerAssumptions(v, graphPaths), ...declaredHygroAssumptions(v, graphPaths.ventilation),
      ...(isDeclaredHygro(v) || isSupplyFlow(v) ? [] : v.kind === 'FIXED_SINGLE_FLOW' ? [[`${graphPaths.ventilation}.system`, v.productReference, `Explicit compact input or selected initial convention: dh.system.`], [`${graphPaths.ventilation}.system.extract`, v.extract.flowReference, `Explicit compact input or selected initial convention: dh.system.extract.`],
        [`${graphPaths.ventilation}.system.fans`, v.fans.reference, `Explicit compact input or selected initial convention: dh.system.fans.`], [`${graphPaths.ventilation}.airInlets`, v.inlets.reference, `Explicit compact input or selected initial convention: dh.airInlets.`]] as const : v.kind === 'FIXED_DOUBLE_FLOW'
        ? [[`${graphPaths.ventilation}.system`, v.productReference, `Explicit compact input or selected initial convention: dh.system.`], [`${graphPaths.ventilation}.system.supply`, v.supply.reference, `Explicit compact input or selected initial convention: dh.system.supply.`], [`${graphPaths.ventilation}.system.extract`, v.extract.reference, `Explicit compact input or selected initial convention: dh.system.extract.`],
          [`${graphPaths.ventilation}.system.fans`, v.fans.reference, `Explicit compact input or selected initial convention: dh.system.fans.`], [`${graphPaths.ventilation}.system.exchanger`, v.exchanger.reference, `Explicit compact input or selected initial convention: dh.system.exchanger.`],
          [`${graphPaths.ventilation}.system.ductAmbientReductionFactor`, v.ductAmbientReference, `Explicit compact input or selected initial convention: dh.system.ductAmbientReductionFactor.`],
          [`${graphPaths.ventilation}.airInlets`, v.productReference, `Explicit compact input or selected initial convention: dh.airInlets.`],
          [`installation.house.thc.initialCheckpoint.state.previousSupply`, temperature.origin, `Explicit compact input or selected initial convention: thc.initialCheckpoint.state.previousSupply.`]] as const :
        [[`${graphPaths.ventilation}.system.extract.assessment.certification`, v.certificationReference, `Explicit compact input or selected initial convention: dh.system.extract.assessment.certification.`],
          ELECTROFILTER_ABSENT] as const),
      ['building.zones[0].groups[0].residentialBbioVentilationSystems[0].hygieneFlow',
        'Arrêté 24 March 1982 Articles3–4; FAQ RE2020-006 Dugd14; caller wet-room inventory'],
      ...(joule !== undefined ? [[`${graphPaths.heatingEmitter}`, joule.emitter.source, `Explicit compact input or selected initial convention: dh.emitter.`] as const,
        [`${graphPaths.heatingGenerator}`, joule.heatingGenerator.source, `Explicit compact input or selected initial convention: thc.generators.heating.`] as const] : []),
      ...(joule?.pairedHeating === undefined || pairedStart === undefined ? [] : [
        [`${graphPaths.heatingEmitter}.rooms`, joule.pairedHeating.source, `Explicit compact input or selected initial convention: dh.emitter.rooms.`] as const,
        [`${graphPaths.heatingEmitter}`, joule.pairedHeating.source, `Explicit compact input or selected initial convention: thc.emitter.`] as const,
        [`${graphPaths.heatingEmitter}.towel`, joule.pairedHeating.towel.emitter.source, `Explicit compact input or selected initial convention: dh.emitter.towel.`] as const,
        [`${graphPaths.heating}.generators.towel`, joule.pairedHeating.towel.generator.source, `Explicit compact input or selected initial convention: thc.towelGenerator.`] as const,
        [`${graphPaths.heatingCarry}`, pairedStart.ordinary.source, `Explicit compact input or selected initial convention: thc.initialCheckpoint.state.carry.heating.`] as const,
        [`${graphPaths.heating}.start.thc.towelHeating`, pairedStart.towel.source, `Explicit compact input or selected initial convention: thc.initialCheckpoint.state.towelHeating.`] as const]),
      ...(air !== undefined ? [[`${graphPaths.heatingEmitter}`, air.emitter.source, `Explicit compact input or selected initial convention: dh.emitter.`] as const, [`${graphPaths.heatingGenerator}`, air.heatPump.source, `Explicit compact input or selected initial convention: thc.generators.heating.`] as const,
        [`${graphPaths.heating}.generator`, air.heatPump.source, `Explicit compact input or selected initial convention: dh.airToAirHeatPump.`] as const,
        ...roomHeaterSources(air, graphPaths.heatingEmitter)] : []),
      ...(air?.heatPump.cooling !== undefined ? [[`${graphPaths.cooling}.generator`, air.heatPump.source, `Explicit compact input or selected initial convention: thc.generators.cooling.`] as const,
        [`${graphPaths.cooling}.cooling`, air.heatPump.cooling.source, `Explicit compact input or selected initial convention: thc.cooling.`] as const, [`${graphPaths.cooling}.coolingLink`, air.heatPump.cooling.source, `Explicit compact input or selected initial convention: dh.installedCooling.`] as const] : []),
      ...(selectedCooler === undefined ? [] : [[`${graphPaths.cooling}.generator`, selectedCooler.source, `Explicit compact input or selected initial convention: thc.generators.cooling.`] as const,
        [`${graphPaths.cooling}.cooling`, selectedCooler.source, `Explicit compact input or selected initial convention: thc.cooling.`] as const, [`${graphPaths.cooling}.generator`, selectedCooler.source, `Explicit compact input or selected initial convention: dh.installedCooling.generator.`] as const,
        [`${graphPaths.cooling}.start.thc.cooling`, selected.initial.hourZeroConvention.source, `Explicit compact input or selected initial convention: thc.initialCheckpoint.state.cooling.`] as const]),
      ...(hotWater.kind === 'HEAT_PUMP_STORAGE'
        ? [[`${graphPaths.hotWaterGenerator}`, hotWater.generator.source, `Explicit compact input or selected initial convention: thc.generators.ecs.`] as const,
          [`${graphPaths.hotWater}.system.tank`, hotWater.tank.source, `Explicit compact input or selected initial convention: thc.thermodynamicWaterHeater.tank.`] as const,
          ...(isGenericCompactCet(hotWater) ? [
            [`${graphPaths.hotWater}.system.generator`, hotWater.generator.source, `Explicit compact input or selected initial convention: dh.thermodynamicWaterHeater.generator.`] as const,
            [`${graphPaths.hotWater}.system.tank`, hotWater.tank.source, `Explicit compact input or selected initial convention: dh.thermodynamicWaterHeater.tank.`] as const,
            [`${graphPaths.hotWater}.system.tank.controller`, hotWater.controller.source, `Explicit compact input or selected initial convention: thc.thermodynamicWaterHeater.tank.controller.`] as const,
            [`${graphPaths.hotWater}.system.tank.controller`, hotWater.controller.source, `Explicit compact input or selected initial convention: dh.thermodynamicWaterHeater.tank.controller.`] as const,
            ...(hotWater.condenserCorrection.kind === 'DECLARED_PRODUCT_UA' ? [
              [`${graphPaths.hotWater}.system.condenserCorrection`, hotWater.condenserCorrection.source, `Explicit compact input or selected initial convention: thc.thermodynamicWaterHeater.condenserCorrection.`] as const,
              [`${graphPaths.hotWater}.system.condenserCorrection`, hotWater.condenserCorrection.source, `Explicit compact input or selected initial convention: dh.thermodynamicWaterHeater.condenserCorrection.`] as const] : [])] : []),
          ...(hotWater.backup === 'NONE' ? [] : [
            [`${graphPaths.hotWater}.system.backup`, hotWater.backup.source, `Explicit compact input or selected initial convention: thc.thermodynamicWaterHeater.backup.`] as const,
            [`${graphPaths.hotWater}.system.tank.backup`, hotWater.backup.source, `Explicit compact input or selected initial convention: thc.thermodynamicWaterHeater.tank.backup.`] as const,
            [`${graphPaths.hotWater}.system.backup`, hotWater.backup.source, `Explicit compact input or selected initial convention: dh.thermodynamicWaterHeater.backup.`] as const,
            [`${graphPaths.hotWater}.system.tank.backup`, hotWater.backup.source, `Explicit compact input or selected initial convention: dh.thermodynamicWaterHeater.tank.backup.`] as const])]
        : [[`${graphPaths.hotWaterGenerator}`, hotWater.generator.source, `Explicit compact input or selected initial convention: thc.generators.ecs.`] as const]),
      ...(hotWater.kind === 'STORAGE' || hotWater.kind === 'SOLAR_STORAGE' ? [[`${graphPaths.hotWater}.system`, hotWater.kind === 'STORAGE' ? hotWater.tank.source : hotWater.kit.source, `Explicit compact input or selected initial convention: thc.directJouleTank.`] as const] : []),
      ...fans.claims(graphPaths.fan),
      [`installation.house.thc.initialCheckpoint`, temperature.origin, `Explicit compact input or selected initial convention: thc.initialCheckpoint.`],
      [`installation.house.thc.initialCheckpoint.state`, selected.initial.hourZeroConvention.source, `Explicit compact input or selected initial convention: thc.initialCheckpoint.state.`],
      [`installation.house.dh.numericalStartupSeeds`, temperature.origin, `Explicit compact input or selected initial convention: dh.numericalStartupSeeds.`], ...bayStartupAssumptions]);
    const request = assemble({ building: evaluatedBuilding,
      routeSource: e.roofBoundary.kind === 'LOST_ATTIC'
        ? selectedAttic?.method === 'EXPLICIT_LOSSES' ? 'Compact selected complete H/Q attic loss balance and elected non-integrated continuous ground slab'
          : 'Compact selected Table attic and elected non-integrated continuous ground slab'
        : 'Compact declared ordinary exterior roof and elected non-integrated continuous ground slab',
      groundFloorUe: [{ floorId, inputPath: 'building.envelope.floors[0].uValue',
        meaning: 'DERIVED_NON_INTEGRATED_EQUIVALENT_UE', physicalElection: NON_INTEGRATED_SLAB, slab: rawSlab }] });
    /** Declare each independently owned service once, using the prepared products and native starts above. */
    const composeSeparateHotWater = (): ComposedRequestOutcome => {
      const state = thcCheckpoint.state, clone = globalThis.structuredClone;
      const heatingStart = { carry: clone(state.carry.heating), undersizedHours: state.undersizedHours.heating };
      const ecsStart = { carry: clone(state.carry.ecs), undersizedHours: state.undersizedHours.ecs };
      const distribution = 'FICTITIOUS_LOSSLESS_ID_TYPE_0' as const;
      let heating: InstallationComponent;
      if (manualLog !== undefined) heating = clone(manualLog);
      else if (airAuthored !== undefined) {
        const machine = clone(airAuthored.generator), units = clone(airAuthored.emitter);
        heating = airAuthored.cooled === undefined
          ? { id: 'air-to-air-heat-pump', kind: 'AIR_TO_AIR_HEAT_PUMP', generator: machine as AirToAirHeatPumpComponent['generator'],
            emitter: units, distribution, start: { thc: heatingStart } }
          : { id: 'air-to-air-heat-pump', kind: 'REVERSIBLE_AIR_TO_AIR_HEAT_PUMP', generator: machine as ReversibleAirToAirHeatPumpComponent['generator'],
            emitter: units as ReversibleAirToAirHeatPumpComponent['emitter'], distribution, cooling: clone(airAuthored.cooled.thc), coolingLink: clone(airAuthored.cooled.installedCooling),
            start: { thc: { ...heatingStart, cooling: clone(airAuthored.cooled.checkpoint) } } };
      } else if (paired !== undefined) {
        if (state.towelHeating === undefined) return { status: 'unsupported', reason: 'The paired towel declares its own Th-C start.' };
        heating = { id: 'heating', kind: 'PAIRED_JOULE_TOWEL_HEATING', generators: { ordinary: clone(paired.ordinary), towel: clone(paired.towel) },
          emitter: clone(paired.emitter), distribution, start: { thc: { ...heatingStart, towelHeating: clone(state.towelHeating) } } };
      } else {
        heating = { id: 'heating', kind: 'DIRECT_JOULE_HEATING', generator: clone(heatingGenerator as DirectJouleGenerator),
          emitter: clone(emitter as DhSingleJouleEmitterInput), distribution, start: { thc: heatingStart } };
      }
      let hotWaterComponent: InstallationComponent;
      if (directJouleTank !== undefined && tankStart !== undefined) {
        hotWaterComponent = { id: 'hot-water', kind: 'DIRECT_JOULE_TANK_HOT_WATER', system: clone(directJouleTank),
          start: { thc: { ...ecsStart, directJouleTank: clone(tankStart) } } };
      } else if (thermodynamicWaterHeater !== undefined && cetStart !== undefined) {
        hotWaterComponent = { id: 'hot-water', kind: 'THERMODYNAMIC_WATER_HEATER', system: clone(thermodynamicWaterHeater),
          start: { thc: { ...ecsStart, thermodynamicWaterHeater: clone(cetStart) } } };
      } else if (instantaneous !== undefined && ecsGenerator !== undefined) {
        hotWaterComponent = { id: 'hot-water', kind: 'INSTANTANEOUS_JOULE_HOT_WATER', generator: clone(ecsGenerator),
          declaration: clone(instantaneous), emitter: clone(ecsEmitter), start: { thc: ecsStart } };
      } else return { status: 'unsupported', reason: 'The selected hot water declares its generator and start.' };
      // REQ-097 scope: the paired towel is executed beside instantaneous Joule hot water only.
      if (heating.kind === 'PAIRED_JOULE_TOWEL_HEATING' && hotWaterComponent.kind !== 'INSTANTANEOUS_JOULE_HOT_WATER') {
        return { status: 'unsupported', reason: 'The paired Joule towel is composed beside instantaneous Joule hot water only.' };
      }
      const heatingFamily = heating.kind === 'AIR_TO_AIR_HEAT_PUMP' ? 'AIR_TO_AIR_HP' : heating.kind === 'REVERSIBLE_AIR_TO_AIR_HEAT_PUMP'
        ? 'REVERSIBLE_AIR_TO_AIR_HP' : heating.kind === 'PAIRED_JOULE_TOWEL_HEATING' ? 'PAIRED_JOULE_TOWEL' : 'DIRECT_JOULE';
      const uncooledFamily: ComposedFamily = heating.kind === 'MANUAL_LOG_STOVE_WITH_ELECTRIC_PRINCIPAL' ? 'MANUAL_LOG_STOVE_TANK'
        : hotWaterComponent.kind === 'DIRECT_JOULE_TANK_HOT_WATER' && heatingFamily !== 'PAIRED_JOULE_TOWEL'
        ? `${heatingFamily}_TANK` : hotWaterComponent.kind === 'THERMODYNAMIC_WATER_HEATER' && heatingFamily !== 'PAIRED_JOULE_TOWEL'
          ? `${heatingFamily}_CET` : heatingFamily;
      // The independent split supplies cooling only and requires a family without cooling.
      const cooler: IndependentAirToAirCoolerComponent | undefined = independentCooling === undefined || independentCooler === undefined ? undefined : {
        id: 'cooler', kind: 'INDEPENDENT_AIR_TO_AIR_COOLER', generator: clone(independentCooler), cooling: clone(independentCooling.thc),
        coolingLink: (({ generator: _product, ...link }) => { void _product; return clone(link); })(independentCooling.installedCooling),
        start: { thc: { cooling: clone(independentCooling.checkpoint) } } };
      const family = cooler === undefined ? uncooledFamily : independentlyCooledFamily(uncooledFamily);
      if (family === undefined) return { status: 'unsupported', reason: `No independent cooler is composed beside ${uncooledFamily}.` };
      return authoredCompactGraph(request, family, { house: nativeHouse(thcCheckpoint, i.heatingProgramming, inertia, numericalStartupSeeds),
        components: cooler === undefined ? [heating, hotWaterComponent] : [heating, hotWaterComponent, cooler],
        services: { HEATING: heating.id, DOMESTIC_HOT_WATER: hotWaterComponent.id,
          ...(heating.kind === 'REVERSIBLE_AIR_TO_AIR_HEAT_PUMP' ? { COOLING: heating.id } : cooler === undefined ? {} : { COOLING: cooler.id }) } }, nativeVentilation(authoredVentilation), nativeFan(ceilingFan));
    };
    return { status: 'authored', graph: composeSeparateHotWater(),
      derived: { ...(soilResolution.provenance === undefined ? {} : { soilConductivityProvenance: soilResolution.provenance }), ...(screening?.provenance === undefined ? {} : { screeningProvenance: screening.provenance }), ...(outdoorLawConventionalProvenance === undefined ? {} : { outdoorLawConventionalProvenance }), ...(exteriorBaseTemperatureProvenance === undefined ? {} : { exteriorBaseTemperatureProvenance }), footprintM2: footprint, perimeterM: perimeter, ...roofDerived, slabUe: floor.uValue,
        ...('assessed' in authoredVentilation ? authoredVentilation.assessed : {}),
        bbioHygieneFlowM3PerHour: bbioHygiene, slabElection: NON_INTEGRATED_SLAB,
        domesticHotWater: hotWater.kind, ...storeyDerived,
        ...(heatedPipeLengthProvenance === undefined ? {} : { heatedPipeLengthProvenance }),
        ...(air === undefined ? {} : { airToAir: airAuthored?.cooled !== undefined ? 'REVERSIBLE_COOLING' as const : 'HEATING_ONLY' as const }) },
      provenance: { kind: occupied !== undefined ? (air !== undefined ? 'COMPACT_RECTANGLE_OCCUPIED_GABLE_AIR_TO_AIR' : 'COMPACT_RECTANGLE_OCCUPIED_GABLE_DIRECT_JOULE') : air !== undefined
        ? (g.storeys === 1
          ? (e.roofBoundary.kind === 'LOST_ATTIC' ? 'COMPACT_RECTANGLE_ONE_STOREY_LOST_ATTIC_AIR_TO_AIR'
            : 'COMPACT_RECTANGLE_ONE_STOREY_EXTERIOR_FLAT_ROOF_AIR_TO_AIR')
          : (e.roofBoundary.kind === 'LOST_ATTIC' ? 'COMPACT_RECTANGLE_TWO_STOREY_LOST_ATTIC_AIR_TO_AIR'
            : 'COMPACT_RECTANGLE_TWO_STOREY_EXTERIOR_FLAT_ROOF_AIR_TO_AIR'))
        : g.storeys === 1
        ? (e.roofBoundary.kind === 'LOST_ATTIC' ? 'COMPACT_RECTANGLE_ONE_STOREY_LOST_ATTIC_DIRECT_JOULE'
          : 'COMPACT_RECTANGLE_ONE_STOREY_EXTERIOR_FLAT_ROOF_DIRECT_JOULE')
        : (e.roofBoundary.kind === 'LOST_ATTIC' ? 'COMPACT_RECTANGLE_TWO_STOREY_LOST_ATTIC_DIRECT_JOULE'
          : 'COMPACT_RECTANGLE_TWO_STOREY_EXTERIOR_FLAT_ROOF_DIRECT_JOULE'),
      sourceDerivations: [
        ...(standingLossProvenance === undefined ? [] : [{ inputPath: 'installation.domesticHotWater.tank', outputPath: 'thc.executedDirectJouleTank.standingLossProvenance', rule: standingLossProvenance.source }]),
        ...(screening?.provenance === undefined ? [] : [{ inputPath: 'windExposure', outputPath: 'thc.screeningProvenance', rule: screening.provenance.source }]),
        ...(outdoorLawConventionalProvenance === undefined ? [] : Object.keys(outdoorLawConventionalProvenance).map(field => ({
          inputPath: `installation.hydraulic.temperatureControl.${field}`, outputPath: `thc.outdoorLawConventionalProvenance.${field}`, rule: 'Annexe III §8.7 Table95' }))),
        ...(exteriorBaseTemperatureProvenance === undefined ? [] : [{ inputPath: exteriorBaseTemperatureInputPath,
          outputPath: 'thc.exteriorBaseTemperatureProvenance', rule: exteriorBaseTemperatureProvenance.source }]),
        ...(heatedPipeLengthProvenance === undefined ? [] : [{ inputPath: 'installation.domesticHotWater',
          outputPath: 'dh.heatedPipeLengthProvenance', rule: heatedPipeLengthProvenance.source }]),
        { inputPath: 'geometry', outputPath: 'building.envelope', rule: 'Explicit rectangle facade areas and slab/perimeter' },
        ...storeyDerivations,
        ...atticDerivation, ...planarBridgeDerivations,
        { inputPath: 'envelope.slab', outputPath: 'building.envelope.floors[0].uValue',
          rule: 'REQ-079 elected ordinary non-integrated slab: Th-Bat §4.3.1.2.2.2.1 continuous Ue, Table 62 downward' },
        ...(v.kind === HP_VENTILATION ? [{ inputPath: 'ventilation.profile', outputPath: 'dh.system.extract.assessment',
          rule: 'BAHIA V12 Table31a/17; CCFAT §4.22 assessed inlet equivalent; §6.2 Dugd7' }] : []),
        ...compactBahiaSourceDerivations(v),
        { inputPath: 'ventilation.wetRoomInventory',
          outputPath: 'building.zones[0].groups[0].residentialBbioVentilationSystems[0].hygieneFlow',
          rule: 'Arrêté 24 March 1982 Articles 3–4; FAQ RE2020-006 Dugd14' },
        ...(storage ? [{ inputPath: 'installation.domesticHotWater',
          outputPath: 'thc.initialCheckpoint.state.directJouleTank',
          rule: 'REQ-073/REQ-076 conventional separate-tank start (Th-C ambient)' }] : []),
        ...(hotWater.kind === 'SOLAR_STORAGE' ? [{ inputPath: 'installation.domesticHotWater.kit', outputPath: 'thc.directJouleTank.kit',
          rule: 'Annexe III §9.23.3.3, Eqs. 2263 to 2273: values of the loop and the tank from the test of the kit' }] : []),
        ...(cetSelected ? [{ inputPath: 'installation.domesticHotWater',
          outputPath: 'thc.initialCheckpoint.state.thermodynamicWaterHeater',
          rule: 'REQ-082/REQ-076 and AMB-062 conventional CET tank start (Th-C ambient)' }] : []),
        ...(hotWater.kind === 'HEAT_PUMP_STORAGE' && isGenericCompactCet(hotWater) ? [{
          inputPath: 'installation.domesticHotWater.generator.performance', outputPath: 'thc.thermodynamicWaterHeater.generator.ecs',
          rule: 'REQ-080 §8.23.3.1 Figures 126–127/Tables 178–182: existing native preparation completes the explicitly selected raw pivot once' }, {
          inputPath: 'installation.domesticHotWater.generator.idleRatio', outputPath: 'thc.thermodynamicWaterHeater.generator.idleRatio',
          rule: 'REQ-081 §8.23.3.6.1: existing native preparation applies the separately selected idle status once' },
          ...(hotWater.tank.standingLossStatus === 'SOURCE_DEFAULT_OTHER_TANK' ? [{
            inputPath: 'installation.domesticHotWater.tank', outputPath: 'thc.thermodynamicWaterHeater.tank',
            rule: 'REQ-082 §9.9.3.1/Tableau282/Eq1768: existing native preparation derives OTHER_TANK loss from actual volume; no entered coefficient' }] : [])] : []),
        // Record how the air/air category was determined when no maxima were requested.
        ...(air === undefined || selected.limits !== undefined ? [] : [{ inputPath: 'site', outputPath: 'cep.constraint.category',
          rule: CEP_CATEGORY_DERIVATION }]),
        ...(air === undefined ? [] : [{ inputPath: 'installation.heatPump.cooling', outputPath: 'thc.generators.heating.kind',
          rule: cooled ? 'Tableau 146 (A 27176–27183): the cooling record selects the reversible machine, declared once in ' +
            'the Th-C heating and cooling slots and in dh.airToAirHeatPump (REQ-090)'
            : 'Tableau 145: without a cooling record the machine is the non-reversible heating-only pump (REQ-083)' }]),
        ...(cooled ? [{ inputPath: 'installation.emitter.ceilingBand', outputPath: 'thc.cooling.emitter.ceilingBand',
          rule: 'The cooling emitter is the same indoor units in the same rooms (REQ-089/090)' },
        { inputPath: 'installation.heatPump.compressor.kind', outputPath: 'thc.generators.cooling.cooling.compressor.kind',
          rule: 'Fonc_compr is one per machine, the same in both modes (REQ-088)' }] : []),
        ...fans.derivations,
        ...shadingDerivations],
      actualDeclarations: [g.basis === 'ACTUAL_DECLARATION' ? 'geometry' : '',
        v.basis === 'ACTUAL_DECLARATION' ? 'ventilation' : '',
        i.basis === 'ACTUAL_DECLARATION' ? 'installation' : '',
        ...fans.declared('ACTUAL_DECLARATION'),
        air?.heatPump.basis === 'ACTUAL_DECLARATION' ? 'installation.heatPump' : '', ...roomHeaterPaths(air, 'ACTUAL_DECLARATION'),
        hotWater.kind === 'HEAT_PUMP_STORAGE' && hotWater.generator.basis === 'ACTUAL_DECLARATION'
          ? 'installation.domesticHotWater.generator' : '',
        hotWater.kind !== 'INSTANTANEOUS' && hotWater.tank.basis === 'ACTUAL_DECLARATION' ? 'installation.domesticHotWater.tank' : '',
        hotWater.kind === 'SOLAR_STORAGE' && hotWater.kit.basis === 'ACTUAL_DECLARATION' ? 'installation.domesticHotWater.kit' : '',
        ...(hotWater.kind === 'HEAT_PUMP_STORAGE' && isGenericCompactCet(hotWater) && hotWater.controller.basis === 'ACTUAL_DECLARATION'
          ? ['installation.domesticHotWater.controller'] : []),
        ...(hotWater.kind === 'HEAT_PUMP_STORAGE' && hotWater.backup !== 'NONE' && hotWater.backup.basis === 'ACTUAL_DECLARATION'
          ? ['installation.domesticHotWater.backup'] : []),
        ...windowBases('ACTUAL_DECLARATION')].filter(Boolean),
      referenceHouse,
      referenceEquipment: [i.basis === 'REFERENCE_EQUIPMENT' ? 'installation' : '',
        ...fans.declared('REFERENCE_EQUIPMENT'),
        air?.heatPump.basis === 'REFERENCE_EQUIPMENT' ? 'installation.heatPump' : '', ...roomHeaterPaths(air, 'REFERENCE_EQUIPMENT'),
        hotWater.kind === 'HEAT_PUMP_STORAGE' && hotWater.generator.basis === 'REFERENCE_EQUIPMENT'
          ? 'installation.domesticHotWater.generator' : '',
        hotWater.kind !== 'INSTANTANEOUS' && hotWater.tank.basis === 'REFERENCE_EQUIPMENT' ? 'installation.domesticHotWater.tank' : '',
        hotWater.kind === 'SOLAR_STORAGE' && hotWater.kit.basis === 'REFERENCE_EQUIPMENT' ? 'installation.domesticHotWater.kit' : '',
        ...(hotWater.kind === 'HEAT_PUMP_STORAGE' && isGenericCompactCet(hotWater) && hotWater.controller.basis === 'REFERENCE_EQUIPMENT'
          ? ['installation.domesticHotWater.controller'] : []),
        ...(hotWater.kind === 'HEAT_PUMP_STORAGE' && hotWater.backup !== 'NONE' && hotWater.backup.basis === 'REFERENCE_EQUIPMENT'
          ? ['installation.domesticHotWater.backup'] : []),
        v.basis === 'REFERENCE_EQUIPMENT' ? 'ventilation' : '',
        ...windowBases('REFERENCE_EQUIPMENT')].filter(Boolean),
      callerConventions: ['initial.thC', 'initial.thDStartupSeeds', 'initial.bayOpeningRatio',
        'initial.hourZeroConvention', 'initial.heatingScenarioTail'], ...storeyConventions, ...shadingProvenance, ...durationProvenance,
      ...(cetSelected && hotWater.kind === 'HEAT_PUMP_STORAGE' ? { methodConventions: isGenericCompactCet(hotWater)
        ? [
          ...(hotWater.controller.hysteresis.status === 'SOURCE_DEFAULT_2K' ? [{
            outputPaths: ['thc.thermodynamicWaterHeater.tank.controller.hysteresis', 'dh.thermodynamicWaterHeater.tank.controller.hysteresis'],
            election: 'SOURCE_DEFAULT_2K', anchors: ['Annexe III §9.10.3.2, Eq1813 and default hysteresis paragraph (A:41141–41142)'], authority: 'REGULATORY_TEXT' as const }] : []),
          ...(hotWater.condenserCorrection.kind === 'AMB_063_CONVENTIONAL_UAHX' ? [{
            outputPaths: ['thc.thermodynamicWaterHeater.condenserCorrection', 'dh.thermodynamicWaterHeater.condenserCorrection'],
            election: 'AMB_063_CONVENTIONAL_UAHX', anchors: CET_METHOD_CONVENTIONS.condenserCorrection.anchors,
            authority: CET_METHOD_CONVENTIONS.condenserCorrection.authority }] : [])]
        : CET_METHOD_CONVENTION_PROVENANCE } : {}),
      ...(airAuthored === undefined ? {} : { airToAirConventions: airAuthored.conventions }),
      ...(air?.emitter.twoStoreyPlacement === undefined ? {} : { airToAirPlacement: globalThis.structuredClone(air.emitter.twoStoreyPlacement) }) } };
  }

  const hp = selected as CompactSharedHydronicInput;
  const v = oneSystem(hp.ventilation), i = hp.installation;
  const radiator = i.kind === RADIATOR_INSTALLATION;
  const generationId = `${buildingId}-generation`, generatorId = `${buildingId}-hp`;
  const assemblyId = `${buildingId}-assembly`, networkId = `${buildingId}-ecs-network`;
  const authoredVentilation = authorCompactVentilation(v, buildingId, groupId);
  const { systemId, system, airInlets, assessedVentilationYear } = authoredVentilation;
  const hpGroup = group(systemId);
  // The split owns a separate machine and generation beside the heating and hot-water pump.
  const selectedCooler = i.cooling;
  const hpBuilding = building(hpGroup, selectedCooler !== undefined);
  const independentCooler = selectedCooler === undefined ? undefined : {
    ...globalThis.structuredClone(selectedCooler.generator), generatorId: `${buildingId}-independent-cooler`,
    generationId: `${buildingId}-cooling-generation`, groupId } satisfies AirToAirCoolingGenerator;
  const independentCooling = independentCooler === undefined || selectedCooler === undefined ? undefined : {
    thc: { emitter: globalThis.structuredClone(selectedCooler.emitter),
      programming: globalThis.structuredClone(selectedCooler.programming), distribution: 'FICTITIOUS_LOSSLESS_ID_TYPE_0' as const },
    installedCooling: { kind: 'INDEPENDENT_COOLING_ONLY' as const, systemId: `${buildingId}-independent-cooling`, zoneId, groupId,
      generator: globalThis.structuredClone(independentCooler), dependencies: { heating: 'NONE' as const,
        ventilation: 'NONE' as const, recirculation: 'NONE' as const, dehumidification: 'NONE' as const, recoveredHeat: 'NONE' as const } },
    checkpoint: { carry: { generatorId: independentCooler.generatorId, generationId: independentCooler.generationId,
      remainingEnergy: wattHours(AIR_TO_AIR_ROUTE_LITERALS.coolingZeroCarry.value.remainingEnergy) },
      effective: globalThis.structuredClone(AIR_TO_AIR_ROUTE_LITERALS.coolingYearStart.value.effective),
      restartTarget: celsius(AIR_TO_AIR_ROUTE_LITERALS.coolingYearStart.value.restartTarget),
      undersizedHours: AIR_TO_AIR_ROUTE_LITERALS.coolingZeroCarry.value.undersizedHours } };
  if (i.hp.ecs !== null && typeof i.hp.ecs === 'object' && 'compressor' in i.hp.ecs) {
    const compressor = i.hp.ecs.compressor;
    if (compressor !== null && typeof compressor === 'object' && 'emitterTypology' in compressor &&
        compressor.emitterTypology !== null && typeof compressor.emitterTypology === 'object' &&
        'kind' in compressor.emitterTypology && compressor.emitterTypology.kind === 'SOURCE_HEATING_EMITTER_TYPOLOGY') {
      return { status: 'invalid', reasons: [{ inputPath: 'installation.hp.ecs.compressor.emitterTypology',
        message: 'The source typology choice applies only to the actual hydronic heating emitter.' }] };
    }
  }
  const heatPump = sharedPumpDeclaration(i.hp, { groupId, generationId, generatorId });
  // Type1 native closure excludes adapter tank metadata; the backup retains its own source/basis.
  const nativeType1Tank = (tank: Extract<CompactSharedHeatPumpInstallation['tank'], { productionType: 1 }>) => {
    const { source: _tankSource, basis: _tankBasis, ...native } = tank;
    void _tankSource; void _tankBasis;
    return native;
  };
  const sharedSystem: ResidentialSharedHpStorageSystem = { kind: 'SINGLE_GROUP_SHARED_HP_WITH_INDIRECT_ECS_STORAGE',
    emitter: { ...i.ecsEmitter, kind: 'FULL_SHARE_SINGLE_HOUSE_ECS_EMITTER', emitterId: `${buildingId}-ecs-emitter`,
      groupId, generationId, secondaryNetworkId: networkId, usage: UsageType.SINGLE_FAMILY_HOUSE,
      groupArea: hpGroup.area },
    secondary: { ...i.secondary, kind: 'SINGLE_DWELLING_DIRECT_STORAGE_SECONDARY_ECS', groupId,
      networkId, storageAssemblyId: assemblyId },
    storage: i.tank.productionType === 1
      ? { ...nativeType1Tank(i.tank), kind: 'INDIRECT_SHARED_HP_ECS_TANK_WITH_INTEGRATED_JOULE', assemblyId,
        tankId: `${buildingId}-tank`, groupId, generationId, generatorId,
        backup: { ...i.tank.backup, kind: 'INTEGRATED_TANK_JOULE_BACKUP', identicalGenerators: 1,
          generatorId: `${buildingId}-tank-joule-backup` } }
      : { ...i.tank, kind: 'BASE_ONLY_INDIRECT_SHARED_HP_ECS_TANK', assemblyId,
        tankId: `${buildingId}-tank`, groupId, generationId, generatorId }, heatPump,
    ...(i.heatingBackup === undefined ? {} : { heatingBackup: {
      ...i.heatingBackup, kind: 'DIRECT_JOULE_HEATING_BACKUP' as const, service: 'HEATING' as const,
      identicalGenerators: 1 as const, generationManagement: 'CASCADE' as const,
      generatorId: `${buildingId}-heating-backup`, groupId, generationId } }) };
  const emitter: DhSharedHpHydronicEmitterInput = i.kind === RADIATOR_INSTALLATION
    ? { kind: 'SINGLE_HYDRONIC_RADIATOR', spatialClass: i.radiatorEmitter.spatialClass,
      ceilingBand: i.radiatorEmitter.ceilingBand, temporalControl: i.radiatorEmitter.temporalControl,
      servedAreaRatio: 1, servedEnergyRatio: 1, presenceDetection: 'NONE', localFans: 'NONE', backLoss: 'NONE' }
    : { kind: 'SINGLE_HYDRONIC_UNDERFLOOR',
    integratedFloorId: floorId, floorInertia: i.floorEmitter.floorInertia,
    ceilingBand: i.floorEmitter.ceilingBand, temporalControl: i.floorEmitter.temporalControl,
    servedAreaRatio: 1, servedEnergyRatio: 1, presenceDetection: 'NONE', localFans: 'NONE',
    backLoss: { boundary: 'EXTERIOR_OR_UNHEATED',
      internalResistanceM2KPerW: i.floorEmitter.internalResistanceM2KPerW,
      equivalentFloorUValueWPerM2K: floor.uValue } };
  const groupEmitter: DhSharedHpGroupEmitterInput = i.kind !== RADIATOR_INSTALLATION || i.electricEmitter === undefined ? emitter
    : radiatorsWithElectric(i, i.electricEmitter, buildingId, groupId);
  const hydraulic: SharedHpGroupHydraulicCircuitDeclaration = { ...i.hydraulic, groupId,
    groupCircuitId: `${buildingId}-hydraulic-group`, intergroupId: `${buildingId}-hydraulic-intergroup`, generationId };
  let heatingResolution: ReturnType<typeof resolveSharedHeatPump>;
  let resolvedHydraulic: ReturnType<typeof resolveSiteHeatingCircuit>['circuit'];
  try {
    resolvedHydraulic = resolveSiteHeatingCircuit(hydraulic, selected.site, selected.site.altitude).circuit;
    heatingResolution = resolveSharedHeatPump(heatPump,
      { groupId, generationId, emitter, hydraulic: resolvedHydraulic });
  } catch (error) {
    const inputPath = error instanceof HeatingEmitterTypologyInputError
      ? error.operand.startsWith('compressor.') ? `installation.hp.heating.${error.operand}`
        : error.operand.startsWith('emitter') ? `installation.${i.kind === RADIATOR_INSTALLATION ? 'radiatorEmitter' : 'floorEmitter'}${error.operand.slice('emitter'.length)}`
          : `installation.${error.operand}` : 'installation.hydraulic';
    return { status: 'invalid', reasons: [{ inputPath, message: String(error) }] };
  }
  if (i.heatingBackup !== undefined) {
    const technicalKeys = ['nominalPowerW', 'heatingPriority', 'source', 'basis'];
    const stray = isRecord(i.heatingBackup) ? Object.keys(i.heatingBackup).filter(key => !technicalKeys.includes(key)) : [];
    const issues = assessSharedHpJouleHeatingBackup(sharedSystem.heatingBackup, heatingResolution.product);
    if (stray.length > 0 || issues.length > 0) return { status: 'invalid', reasons: [
      ...stray.map(key => ({ inputPath: `installation.heatingBackup.${key}`, message: 'Unknown compact heating-backup field; identities and cascade literals belong to the adapter.' })),
      ...issues.map(issue => ({ inputPath: `installation.heatingBackup${issue.inputPath}`, message: issue.message }))] };
  }
  const heatingStart = { groupId, generationId, endHour: 0, thermal,
    recoveredHydraulicHeat: { convective: wattHours(0), radiative: wattHours(0) },
    generationCarry: wattHours(0), operatingWaterC: celsius(hp.initial.operatingWaterC) };
  let heatedPipeLengthProvenance: EcsHeatedLengthProvenance | undefined;
  try { heatedPipeLengthProvenance = resolveEcsHeatedPipeLength(sharedSystem.secondary,
    { group: hpGroup, usage: UsageType.SINGLE_FAMILY_HOUSE }, sharedSystem.emitter).provenance; }
  catch (error) { return { status: 'invalid', reasons: [{ inputPath: 'installation.secondary', message: String(error) }] }; }
  // Only the shared tank needs weather during assembly. A Th-D-only graph has no Th-C checkpoint.
  const tankWeather = sharedTankWeather(weather, selected.site);
  if (tankWeather.status === 'invalid') return tankWeather;
  let connected: ReturnType<ReturnType<typeof prepareResidentialSharedHpConnectedHour>['initialCheckpoint']> | undefined;
  let chargeExchanger: ReturnType<typeof resolveSharedChargeExchanger>;
  try {
    const preparedConnected = prepareResidentialSharedHpConnectedHour(sharedSystem, { group: hpGroup, usage: UsageType.SINGLE_FAMILY_HOUSE },
      { groupId, generationId, emitter, hydraulic: resolvedHydraulic });
    chargeExchanger = preparedConnected.chargeExchanger;
    if (tankWeather.status === 'available') {
      const ambient = indirectHpStorageAmbient(sharedSystem.storage,
        { heatingAuthorized: true, coolingAuthorized: false, outdoorAirC: tankWeather.outdoorAirC });
      connected = preparedConnected.initialCheckpoint(ambient, heatingStart, groupEmitter);
    }
  }
  catch (error) { return { status: 'invalid', reasons: [{ inputPath: 'installation', message: String(error) }] }; }
  const sharedCheckpoint = connected === undefined ? undefined : checkpointCommon({ connected });
  const thcCheckpoint = sharedCheckpoint === undefined ? undefined : { ...sharedCheckpoint, state: { ...sharedCheckpoint.state,
    effectiveHeating: { utcDay: 0, authorized: true }, restartHeatingTarget: celsius(0),
    undersizedHours: { heating: 0, ecs: 0 },
    ...(independentCooling === undefined ? {} : { cooling: independentCooling.checkpoint }) }, seasonHistory: [] };
  // REQ-055/078: transport the actual installed fans; shared native modes retain their own source gates/history.
  const { fan: ceilingFan, refused: refusedFan } = fans.author(`${buildingId}-ceiling-fan`, { groupId, area: hpGroup.area, volume: cubicMeters(volume) });
  if (refusedFan !== undefined) return { status: 'invalid', reasons: [refusedFan] };
  const sharedDhSeeds = blowsAirIn(system)
    ? numericalStartupSeeds.map((seed, index) => ({ ...seed,
      // REQ-051/052: each caller density was checked before assembly; retain the fifth coordinate.
      previousSupplyDensity: kilogramsPerCubicMeter(hp.initial.thDStartupSeeds[index].previousSupplyDensityKgPerM3!) }))
    : numericalStartupSeeds;
  sourceEnvelope(() => {
    if (radiator) source('cep.thermalInputRoute.groundFloorUe[0].physicalElection', floorId, e.slab.physicalElection!.source);
    for (const field of ['area', 'perimeter', 'wallThickness', 'soilConductivity',
      'effectiveFloorResistance', 'insulation.kind', 'surfaceConditions.heatFlow'])
      source(`cep.thermalInputRoute.groundFloorUe[0].slab.${field}`, floorId, field === 'soilConductivity' && soilResolution.provenance !== undefined
          ? soilResolution.provenance.source : e.slab.source);
  });
  callerAssumptions([['building.location', selected.site.department],
    ['building.envelope', g.source],
    ...compactBahiaCallerAssumptions(v, graphPaths), ...declaredHygroAssumptions(v, graphPaths.ventilation),
    ...(isDeclaredHygro(v) || isSupplyFlow(v) ? [] : isCompactAssessedHygro(v) ? [[`${graphPaths.ventilation}.system.extract.assessment.certification`, v.certificationReference, `Explicit compact input or selected initial convention: dh.system.extract.assessment.certification.`],
      ELECTROFILTER_ABSENT] as const : v.kind === 'FIXED_DOUBLE_FLOW'
      ? [[`${graphPaths.ventilation}.system`, v.productReference, `Explicit compact input or selected initial convention: dh.system.`], [`${graphPaths.ventilation}.system.supply`, v.supply.reference, `Explicit compact input or selected initial convention: dh.system.supply.`], [`${graphPaths.ventilation}.system.extract`, v.extract.reference, `Explicit compact input or selected initial convention: dh.system.extract.`],
        [`${graphPaths.ventilation}.system.fans`, v.fans.reference, `Explicit compact input or selected initial convention: dh.system.fans.`], [`${graphPaths.ventilation}.system.exchanger`, v.exchanger.reference, `Explicit compact input or selected initial convention: dh.system.exchanger.`],
        [`${graphPaths.ventilation}.system.ductAmbientReductionFactor`, v.ductAmbientReference, `Explicit compact input or selected initial convention: dh.system.ductAmbientReductionFactor.`], [`${graphPaths.ventilation}.airInlets`, v.productReference, `Explicit compact input or selected initial convention: dh.airInlets.`],
        [`installation.house.thc.initialCheckpoint.state.previousSupply`, temperature.origin, `Explicit compact input or selected initial convention: thc.initialCheckpoint.state.previousSupply.`]] as const :
      [[`${graphPaths.ventilation}.system`, v.productReference, `Explicit compact input or selected initial convention: dh.system.`], [`${graphPaths.ventilation}.system.extract`, v.extract.flowReference, `Explicit compact input or selected initial convention: dh.system.extract.`],
        [`${graphPaths.ventilation}.system.fans`, v.fans.reference, `Explicit compact input or selected initial convention: dh.system.fans.`], [`${graphPaths.ventilation}.airInlets`, v.inlets.reference, `Explicit compact input or selected initial convention: dh.airInlets.`]] as const),
    ['building.zones[0].groups[0].residentialBbioVentilationSystems[0].hygieneFlow',
      v.kind === 'ASSESSED_HYGRO_B_F4'
        ? 'Arrêté 24 March 1982 Articles3–4; FAQ RE2020-006 Dugd14; selected F4/1SdB/1WC inventory'
        : 'Arrêté 24 March 1982 Articles3–4; FAQ RE2020-006 Dugd14; caller wet-room inventory'],
    [`${graphPaths.heating}.system.heatPump`, i.hp.source, `Explicit compact input or selected initial convention: thc.sharedSystem.heatPump.`], ...groundPumpAssumptions(i.hp, `${graphPaths.heating}.system`), [`${graphPaths.heating}.system.storage`, i.tank.source, `Explicit compact input or selected initial convention: thc.sharedSystem.storage.`],
    [`${graphPaths.heating}.system.storage.chargeExchanger`, chargeExchanger.source, `Explicit compact input or selected initial convention: thc.sharedSystem.storage.chargeExchanger.`],
    [`${graphPaths.heating}.system.storage.chargeExchanger`, chargeExchanger.source, `Explicit compact input or selected initial convention: dh.sharedHp.storage.chargeExchanger.`],
    ...fans.claims(graphPaths.fan),
    ...(i.tank.productionType === 1 ? [[`${graphPaths.heating}.system.storage.backup`, i.tank.backup.source, `Explicit compact input or selected initial convention: thc.sharedSystem.storage.backup.`],
      [`${graphPaths.heating}.system.storage.backup`, i.tank.backup.source, `Explicit compact input or selected initial convention: dh.sharedHp.storage.backup.`]] as const : []),
    ...(i.kind === RADIATOR_INSTALLATION ? [[`${graphPaths.heatingEmitter}`, i.radiatorEmitter.source, `Explicit compact input or selected initial convention: thc.emitter.`], [`${graphPaths.heatingEmitter}`, i.radiatorEmitter.source, `Explicit compact input or selected initial convention: dh.emitter.`]] as const : []),
    ...(i.kind !== RADIATOR_INSTALLATION || i.electricEmitter === undefined ? [] : (['thc', 'dh'] as const).map(mode =>
      [`${graphPaths.heatingEmitter}.electric`, i.electricEmitter!.source, `Explicit compact input or selected initial convention: ${mode}.emitter.electric.`] as const)),
    ...(i.heatingBackup === undefined ? [] : [[`${graphPaths.heating}.system.heatingBackup`, i.heatingBackup.source, `Explicit compact input or selected initial convention: thc.sharedSystem.heatingBackup.`], [`${graphPaths.heating}.system.heatingBackup`, i.heatingBackup.source, `Explicit compact input or selected initial convention: dh.sharedHp.heatingBackup.`]] as const),
    ...(selectedCooler === undefined ? [] : [[`${graphPaths.cooling}.cooling`, selectedCooler.source, `Explicit compact input or selected initial convention: thc.cooling.`] as const,
      [`${graphPaths.cooling}.generator`, selectedCooler.source, `Explicit compact input or selected initial convention: thc.coolingGenerator.`] as const, [`${graphPaths.cooling}.generator`, selectedCooler.source, `Explicit compact input or selected initial convention: dh.installedCooling.generator.`] as const,
      [`${graphPaths.cooling}.start.thc.cooling`, hp.initial.hourZeroConvention.source, `Explicit compact input or selected initial convention: thc.initialCheckpoint.state.cooling.`] as const]),
    [`installation.house.thc.initialCheckpoint`, temperature.origin, `Explicit compact input or selected initial convention: thc.initialCheckpoint.`],
    [`installation.house.thc.initialCheckpoint.state`, hp.initial.hourZeroConvention.source, `Explicit compact input or selected initial convention: thc.initialCheckpoint.state.`],
    [`installation.house.dh.numericalStartupSeeds`, temperature.origin, `Explicit compact input or selected initial convention: dh.numericalStartupSeeds.`], ...bayStartupAssumptions]);
  const sharedRequest = assemble({ building: hpBuilding,
    routeSource: e.roofBoundary.kind === 'LOST_ATTIC'
      ? selectedAttic?.method === 'EXPLICIT_LOSSES' ? 'Compact selected complete H/Q attic loss balance and derived continuous ground slab'
        : 'Compact selected Table attic and derived continuous ground slab'
      : 'Compact declared ordinary exterior roof and derived continuous ground slab',
    groundFloorUe: [{ floorId, inputPath: 'building.envelope.floors[0].uValue',
      ...(radiator ? { meaning: 'DERIVED_NON_INTEGRATED_EQUIVALENT_UE' as const, physicalElection: NON_INTEGRATED_SLAB }
        : { meaning: 'DERIVED_EQUIVALENT_UE' as const, integratedEmitterFloorId: floorId }), slab: rawSlab }] });
  return { status: 'authored', graph: composeSharedHeatPump(),
    derived: { ...(soilResolution.provenance === undefined ? {} : { soilConductivityProvenance: soilResolution.provenance }), ...(heatingResolution.provenance === undefined ? {} : { heatingEmitterTypologyProvenance: heatingResolution.provenance }), ...(screening?.provenance === undefined ? {} : { screeningProvenance: screening.provenance }), ...(outdoorLawConventionalProvenance === undefined ? {} : { outdoorLawConventionalProvenance }), ...(exteriorBaseTemperatureProvenance === undefined ? {} : { exteriorBaseTemperatureProvenance }), footprintM2: footprint, perimeterM: perimeter, ...roofDerived, slabUe: floor.uValue,
      ...('assessed' in authoredVentilation ? authoredVentilation.assessed : {}), bbioHygieneFlowM3PerHour: bbioHygiene, ...storeyDerived,
      ...(heatedPipeLengthProvenance === undefined ? {} : { heatedPipeLengthProvenance }) },
    provenance: { kind: occupied !== undefined ? 'COMPACT_RECTANGLE_OCCUPIED_GABLE' : g.storeys === 1
      ? (e.roofBoundary.kind === 'LOST_ATTIC' ? 'COMPACT_RECTANGLE_ONE_STOREY_LOST_ATTIC' : 'COMPACT_RECTANGLE_ONE_STOREY_EXTERIOR_FLAT_ROOF')
      : (e.roofBoundary.kind === 'LOST_ATTIC' ? 'COMPACT_RECTANGLE_TWO_STOREY_LOST_ATTIC' : 'COMPACT_RECTANGLE_TWO_STOREY_EXTERIOR_FLAT_ROOF'),
      sourceDerivations: [
        ...(heatingResolution.provenance === undefined ? [] : [{ inputPath: 'installation.hp.heating.compressor.emitterTypology', outputPath: 'thc.heatingEmitterTypologyProvenance', rule: 'Annexe III §8.23.2; §8.23.3.6.2 Table216' }]),
        ...(screening?.provenance === undefined ? [] : [{ inputPath: 'windExposure', outputPath: 'thc.screeningProvenance', rule: screening.provenance.source }]),
        ...(outdoorLawConventionalProvenance === undefined ? [] : Object.keys(outdoorLawConventionalProvenance).map(field => ({
          inputPath: `installation.hydraulic.temperatureControl.${field}`, outputPath: `thc.outdoorLawConventionalProvenance.${field}`, rule: 'Annexe III §8.7 Table95' }))),
        ...(exteriorBaseTemperatureProvenance === undefined ? [] : [{ inputPath: exteriorBaseTemperatureInputPath,
          outputPath: 'thc.exteriorBaseTemperatureProvenance', rule: exteriorBaseTemperatureProvenance.source }]),
        ...(heatedPipeLengthProvenance === undefined ? [] : [{ inputPath: 'installation.secondary.heatedPipeLength',
          outputPath: 'dh.heatedPipeLengthProvenance', rule: heatedPipeLengthProvenance.source }]),
        { inputPath: 'geometry', outputPath: 'building.envelope', rule: 'Explicit rectangle facade areas and slab/perimeter' },
        ...storeyDerivations,
        ...atticDerivation, ...planarBridgeDerivations,
        { inputPath: 'envelope.slab', outputPath: 'building.envelope.floors[0].uValue',
          rule: radiator ? 'REQ-079 explicitly elected ordinary slab: continuous Ue, Table 62 downward'
            : 'Th-Bat §4.3.1.2.2.2.1 continuous Ue, Table 62 upward' },
        ...(v.kind === 'ASSESSED_HYGRO_B_F4' ? [{ inputPath: 'ventilation.profile', outputPath: 'dh.system.extract.assessment',
          rule: 'BAHIA V12 Table31a/17; CCFAT §4.22 assessed inlet equivalent; §6.2 Dugd7' }] : []),
        ...compactBahiaSourceDerivations(v),
        ...shadingDerivations],
      actualDeclarations: [g.basis === 'ACTUAL_DECLARATION' ? 'geometry' : '',
        v.basis === 'ACTUAL_DECLARATION' ? 'ventilation' : '',
        i.hp.basis === 'ACTUAL_DECLARATION' ? 'installation.hp' : '',
        i.tank.basis === 'ACTUAL_DECLARATION' ? 'installation.tank' : '',
        ...fans.declared('ACTUAL_DECLARATION'),
        ...(i.tank.productionType === 1 && i.tank.backup.basis === 'ACTUAL_DECLARATION' ? ['installation.tank.backup'] : []),
        ...(i.kind === RADIATOR_INSTALLATION && i.radiatorEmitter.basis === 'ACTUAL_DECLARATION' ? ['installation.radiatorEmitter'] : []),
        ...(i.kind === RADIATOR_INSTALLATION && i.electricEmitter?.basis === 'ACTUAL_DECLARATION' ? ['installation.electricEmitter'] : []),
        ...(i.heatingBackup?.basis === 'ACTUAL_DECLARATION' ? ['installation.heatingBackup'] : []),
        ...(selectedCooler?.basis === 'ACTUAL_DECLARATION' ? ['installation.cooling'] : []),
        ...windowBases('ACTUAL_DECLARATION')].filter(Boolean),
      referenceHouse,
      referenceEquipment: [i.hp.basis === 'REFERENCE_EQUIPMENT' ? 'installation.hp' : '',
        i.tank.basis === 'REFERENCE_EQUIPMENT' ? 'installation.tank' : '',
        ...fans.declared('REFERENCE_EQUIPMENT'),
        ...(i.tank.productionType === 1 && i.tank.backup.basis === 'REFERENCE_EQUIPMENT' ? ['installation.tank.backup'] : []),
        ...(i.kind === RADIATOR_INSTALLATION && i.radiatorEmitter.basis === 'REFERENCE_EQUIPMENT' ? ['installation.radiatorEmitter'] : []),
        ...(i.kind === RADIATOR_INSTALLATION && i.electricEmitter?.basis === 'REFERENCE_EQUIPMENT' ? ['installation.electricEmitter'] : []),
        ...(i.heatingBackup?.basis === 'REFERENCE_EQUIPMENT' ? ['installation.heatingBackup'] : []),
        ...(selectedCooler?.basis === 'REFERENCE_EQUIPMENT' ? ['installation.cooling'] : []),
        v.basis === 'REFERENCE_EQUIPMENT' ? 'ventilation' : '',
        ...windowBases('REFERENCE_EQUIPMENT')].filter(Boolean),
      callerConventions: ['initial.thC', 'initial.thDStartupSeeds', 'initial.bayOpeningRatio',
        'initial.hourZeroConvention', 'initial.operatingWaterC',
        'initial.heatingScenarioTail'], ...storeyConventions, ...shadingProvenance, ...durationProvenance } };

  /** The shared machine owns both services and keeps the independent cooler beside it. */
  function composeSharedHeatPump(): ComposedRequestOutcome {
    const family: ComposedFamily = independentCooling === undefined || independentCooler === undefined ? 'SHARED_AIR_WATER_HP'
      : 'SHARED_AIR_WATER_HP_INDEPENDENT_COOLER';
    const heatPumpComponent: SharedAirWaterHeatPumpComponent = { id: 'shared-heat-pump', kind: 'SHARED_AIR_WATER_HEAT_PUMP',
      system: globalThis.structuredClone(sharedSystem), emitter: globalThis.structuredClone(groupEmitter),
      distribution: radiator ? 'DECLARED_TYPE1_RADIATOR_HYDRAULIC' : 'DECLARED_TYPE1_UNDERFLOOR_HYDRAULIC',
      hydraulic: globalThis.structuredClone(hydraulic), generationControl: globalThis.structuredClone(i.generationControl),
      unheatedBufferFactor: i.unheatedBufferFactor,
      start: { ...(connected === undefined ? {} : { thc: { connected: globalThis.structuredClone(connected), undersizedHours: { heating: 0, ecs: 0 } } }),
        dh: globalThis.structuredClone(heatingStart) } };
    // The disabled cooler's actual Th-D link survives even in the absence of a Th-C start.
    const cooler = independentCooling === undefined || independentCooler === undefined ? undefined : {
      id: 'cooler', kind: 'INDEPENDENT_AIR_TO_AIR_COOLER' as const, generator: globalThis.structuredClone(independentCooler),
      ...(connected === undefined ? {} : { cooling: globalThis.structuredClone(independentCooling.thc) }),
      coolingLink: (({ generator: _product, ...link }) => { void _product; return globalThis.structuredClone(link); })(independentCooling.installedCooling),
      start: connected === undefined ? {} : { thc: { cooling: globalThis.structuredClone(independentCooling.checkpoint) } } } satisfies IndependentAirToAirCoolerComponent;
    if (connected === undefined) {
      // Remove only author-generated claims for omitted mode records. Caller claims are appended separately.
      sharedRequest.assumptions = sharedRequest.assumptions.filter(({ inputPath }) =>
        !inputPath.startsWith('installation.house.thc.') && inputPath !== graphPaths.cooling + '.cooling' &&
        !inputPath.startsWith(graphPaths.cooling + '.start.thc.'));
    }
    // Source claims already address the house and native component owners, preserving their authored order.
    return authoredCompactGraph(sharedRequest, family,
      { house: nativeHouse(thcCheckpoint, i.heatingProgramming, { ...inertiaInput, area: hpGroup.area }, sharedDhSeeds), components: cooler === undefined ? [heatPumpComponent] : [heatPumpComponent, cooler],
        services: { HEATING: heatPumpComponent.id, DOMESTIC_HOT_WATER: heatPumpComponent.id, ...(cooler === undefined ? {} : { COOLING: cooler.id }) } }, nativeVentilation({ system, airInlets, assessedVentilationYear }), nativeFan(ceilingFan));
  }
}
