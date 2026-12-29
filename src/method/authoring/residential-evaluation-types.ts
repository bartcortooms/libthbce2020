import type { EnergyComparisonBasis } from '../simulation/energy-comparison.js';
import type { BbioComparisonBasis, BbioComparisonProfile } from '../simulation/bbio-comparison.js';
import type { ResidentialDhManualLogComplementaryAnnualInput } from '../simulation/annual-dh.js';
import type { ResidentialManualLogComplementaryThCAnnualInput } from '../simulation/annual-thc.js';
import type { ManualLogComplementaryHeatingInstallation, ManualLogHeatingCheckpoint } from '../simulation/manual-log-complementary-heating.js';
import type { ResidentialDhStandaloneGasHotWaterAnnualInput } from '../simulation/annual-dh.js';
import type { ResidentialStandaloneGasHotWaterThCAnnualInput } from '../simulation/annual-thc.js';
import type { StandaloneGasHotWaterInstallation } from '../simulation/standalone-gas-hot-water.js';
import type { DirectJouleGenerator } from '../core/generation/direct-joule.js';
import type { ResidentialDhSharedGasRadiatorAnnualInput } from '../simulation/annual-dh.js';
import type { ResidentialSharedGasRadiatorThCAnnualInput } from '../simulation/annual-thc.js';
import type { SharedGasRadiatorHeatingInstallation } from '../simulation/shared-gas-radiator-heating.js';
import type { ResidentialDhPelletComplementaryAnnualInput } from '../simulation/annual-dh.js';
import type { ResidentialPelletComplementaryThCAnnualInput } from '../simulation/annual-thc.js';
import type { PelletComplementaryHeatingInstallation } from '../simulation/pellet-complementary-heating.js';
import type { ResidentialDhGasRadiatorAnnualInput } from '../simulation/annual-dh.js';
import type { ResidentialGasRadiatorThCAnnualInput } from '../simulation/annual-thc.js';
import type { GasRadiatorHeatingInstallation } from '../simulation/gas-radiator-heating.js';
import type { PlanarBridgeJunctionAssociation } from './planar-bridge-authoring.js';
import type { ResidentialDhHeatingOnlyAirWaterHydronicAnnualInput } from '../simulation/annual-dh.js';
import type { ResidentialHeatingOnlyAirWaterHydronicThCAnnualInput } from '../simulation/annual-thc.js';
import type { ResidentialDhPairedJouleTowelAnnualInput } from '../simulation/annual-dh.js';
import type { ResidentialPairedJouleThCAnnualInput } from '../simulation/annual-thc.js';
import type { Building, Zone } from '../core/building/types.js';
import type { Meters, SquareMeterKelvinPerWatt } from '../utils/units.js';
import type { EngineeringAssumptionReport } from '../simulation/types.js';
import type { EnvelopePermeabilityReport, ZoneLinearBridgeLengthRecap, ZoneEnvelopeSurfaceRecap, WinterDefectLossReport } from '../simulation/winter-envelope-losses.js';
import type { BbioSimulationResult } from '../indicators/bbio/types.js';
import type { SharedZoneBbioDeclaration, SharedZoneBbioResult } from '../simulation/shared-zone-bbio.js';
import type { BbioInitialHumidity, OrdinaryBbioMoistureResult } from '../simulation/ordinary-bbio-moisture.js';
import type { IndicativeAirflowReport } from '../simulation/indicative-airflow.js';
import type { RegulatoryInput, BbioThresholdResult } from '../core/regulatory/types.js';
import type { ResidentialDhMaximumInput, ResidentialDhMaximumRaw } from '../core/regulatory/calculators/dh-maximum-raw.js';
import type { ResidentialMiMaximaInput, ResidentialMiMaximaRaw } from '../core/regulatory/calculators/residential-mi-maxima-raw.js';
import type { ResidentialCollectiveMaximaInput, ResidentialCollectiveMaximaRaw } from '../core/regulatory/calculators/residential-collective-maxima-raw.js';
import type { ResidentialDhAnnualInput, ResidentialDhExtractionAnnualInput, ResidentialDhSharedHpAnnualInput,
  ResidentialDhDirectJouleTankExtractionAnnualInput, ResidentialDhDirectJouleTankDoubleFlowAnnualInput,
  ResidentialDhThermodynamicWaterHeaterExtractionAnnualInput, ResidentialDhThermodynamicWaterHeaterDoubleFlowAnnualInput,
  ResidentialDhAirToAirHeatingAnnualInput,
  simulateResidentialDhInstallation } from '../simulation/annual-dh.js';
import type { DhResidentialExtractionSystem } from '../core/ventilation/dh-single-flow.js';
import type { BbioWeatherYear, DhWeatherYear, ThCWeatherYear } from '../weather.js';
import type { ResidentialThCAnnualInput, ResidentialSharedThCAnnualInput, ResidentialThermodynamicWaterHeaterThCAnnualInput,
  ResidentialAirToAirHeatingThCAnnualInput, ResidentialCooledAirToAirThCAnnualInput, ResidentialThCAnnualResult,
  ResidentialSharedThCAnnualResult } from '../simulation/annual-thc.js';
import type { DhInstalledDeclaredCoolingOnlyService, DhInstalledReversibleAirToAirHpCooling } from '../simulation/dh-cooling-context.js';
import type { CarrierCepConversion, ElectricCepPhotovoltaic } from '../indicators/cep/residential-carrier-cep.js';
import type { DhCeilingFanInstallation } from '../core/thermal-model/dh-ceiling-fan-ensemble.js';
import type { CrawlSpaceInput } from '../core/building/crawl-space-input.js';
import type { SlabOnGroundDeclaration, SlabSoilConductivityDeclaration, SlabSoilConductivityProvenance } from '../core/building/slab-soil-conductivity.js';
import type { UnheatedBufferLossInput } from '../core/building/unheated-buffer-reduction.js';
import type { AtticBFactorSelectorInput } from '../core/building/attic-b-factor.js';
import type { ResidentialInstallationGraph } from '../composition/installation-graph.js';

/** Plain physical input records, excluding calculated getters and class methods. */
export type ResidentialBuildingDeclaration = Omit<Building, 'zones' | 'heatedFloorArea' | 'usefulFloorArea'> & {
  zones: Array<Omit<Zone, 'area' | 'volume'>>;
};
/** Omit distributed over each member of a union (plain Omit keeps only common keys). */
type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
export interface ResidentialEquipment {
  /** `HEAT_PUMP` is the REQ-083/084 heating-only non-ducted air/air heat pump with a separate hot-water system. */
  heating: 'MANUAL_LOG_PRINCIPAL_ELECTRIC' | 'PELLET_COMPLEMENTARY_ELECTRIC' | 'GAS_CONDENSING' | 'GAS_BOILER' | 'WOOD_BOILER' | 'HEAT_NETWORK' | 'AIR_WATER_HEATING' | 'DIRECT_JOULE' | 'HEAT_PUMP' | 'HEAT_PUMP_DOUBLE_SERVICE' | 'HEAT_PUMP_TRIPLE_SERVICE' | 'OTHER';
  ventilation: 'FIXED_SINGLE_FLOW' | 'FIXED_DOUBLE_FLOW' | 'FIXED_SUPPLY_FLOW' | 'HYGRO_SINGLE_FLOW' | 'OTHER';
  domesticHotWater: 'INSTANTANEOUS_GAS_WATER_HEATER' | 'INSTANTANEOUS_GAS_BOILER' | 'GAS_BOILER_STORAGE' | 'INSTANTANEOUS_WOOD_BOILER' | 'WOOD_BOILER_STORAGE' | 'INSTANTANEOUS_HEAT_NETWORK' | 'HEAT_NETWORK_STORAGE' | 'INSTANTANEOUS_JOULE' | 'DIRECT_JOULE_STORAGE' | 'SOLAR_STORAGE' | 'HEAT_PUMP_STORAGE' | 'HEAT_PUMP_DOUBLE_SERVICE' | 'HEAT_PUMP_TRIPLE_SERVICE' | 'OTHER';
  /**
   * `REVERSIBLE_AIR_TO_AIR_HP_COOLING` (REQ-090) is the `HEAT_PUMP` machine declared reversible
   * (Sys_Thermo_Rev = 2) and cooling the whole house through its non-ducted indoor units.
   */
  cooling: 'NONE' | 'INDEPENDENT_COOLING_ONLY' | 'REVERSIBLE_SHARED_AIR_WATER_HP_COOLING' |
    'REVERSIBLE_AIR_TO_AIR_HP_COOLING' | 'REVERSIBLE_AIR_WATER_HP_COOLING' | 'OTHER';
  ceilingFans: 'NONE' | 'CEILING_FAN';
}
export type ResidentialEquipmentService = keyof ResidentialEquipment;
export type ResidentialEvaluationScenario =
  | { kind: 'ACTUAL'; id: string }
  | { kind: 'REFERENCE_EQUIPMENT'; id: string; equipment: ResidentialEquipment;
      /** Exactly one explanation for every service differing from actual equipment. */
      deviations: Array<{ service: ResidentialEquipmentService; reason: string }> };
export type ResidentialDhDeclarations = DistributiveOmit<ResidentialDhManualLogComplementaryAnnualInput, 'building' | 'weather'> | DistributiveOmit<ResidentialDhStandaloneGasHotWaterAnnualInput, 'building' | 'weather'> | DistributiveOmit<ResidentialDhSharedGasRadiatorAnnualInput, 'building' | 'weather'> | DistributiveOmit<ResidentialDhPelletComplementaryAnnualInput, 'building' | 'weather'> | DistributiveOmit<ResidentialDhGasRadiatorAnnualInput, 'building' | 'weather'>
  | DistributiveOmit<ResidentialDhHeatingOnlyAirWaterHydronicAnnualInput, 'building' | 'weather'>
  | Omit<ResidentialDhPairedJouleTowelAnnualInput, 'building' | 'weather'>
  | Omit<ResidentialDhAnnualInput, 'building' | 'weather'>
  | Omit<ResidentialDhExtractionAnnualInput<DhResidentialExtractionSystem>, 'building' | 'weather'>
  | ResidentialSharedDhDeclarations
  | Omit<ResidentialDhDirectJouleTankExtractionAnnualInput, 'building' | 'weather'>
  | Omit<ResidentialDhDirectJouleTankDoubleFlowAnnualInput, 'building' | 'weather'>
  | Omit<ResidentialDhThermodynamicWaterHeaterExtractionAnnualInput, 'building' | 'weather'>
  | Omit<ResidentialDhThermodynamicWaterHeaterDoubleFlowAnnualInput, 'building' | 'weather'>
  | DistributiveOmit<ResidentialDhAirToAirHeatingAnnualInput, 'building' | 'weather'>;
/** Preserve each gas family's actual four-state extraction or five-state DF startup contract. */
export type ResidentialGasRadiatorDhDeclarations = DistributiveOmit<ResidentialDhGasRadiatorAnnualInput, 'building' | 'weather'>;
export type ResidentialGasRadiatorThCDeclarations = DistributiveOmit<ResidentialGasRadiatorThCAnnualInput, 'building' | 'weather'>;
export type ResidentialSharedGasRadiatorDhDeclarations = DistributiveOmit<ResidentialDhSharedGasRadiatorAnnualInput, 'building' | 'weather'>;
export type ResidentialStandaloneGasHotWaterDhDeclarations = DistributiveOmit<ResidentialDhStandaloneGasHotWaterAnnualInput, 'building' | 'weather'>;
/** Preserve the shared SF/DF startup contract when attaching the caller's building and weather. */
export type ResidentialSharedDhDeclarations = DistributiveOmit<ResidentialDhSharedHpAnnualInput, 'building' | 'weather'>;
export type ResidentialIndicator = 'BBIO' | 'DH' | 'FINAL_ENERGY' | 'CEP' | 'CEP_NR';
/** REQ-071: caller-established, already assembled 2026 Th-Bat route; not product certification. */
export interface ResidentialCepFinishedValues2026 {
  /**
   * AMB-232: the U-values, thermal bridges, reductions b, solar factors and inertia of the building are taken as given.
   * Nobody checked that they follow the Th-Bat rules of 29 April 2026. The report of Cep repeats this.
   */
  kind: 'FINISHED_VALUES_NOT_CHECKED_2026';
  appliesToPartId: string;
  /** Where the values come from. */
  source: string;
}
export interface ResidentialCepAssembledEnvelope2026 {
  kind: 'DECLARED_ASSEMBLED_ENVELOPE_2026';
  thBatEdition: '2026-04-29';
  appliesToPartId: string;
  source: string;
  /** Ground `uValue` has the §4.3.1.2.2 equivalent-Ue meaning, never raw slab U. */
  groundFloorUe: Array<
    { floorId: string; inputPath: string; meaning: 'ASSEMBLED_EQUIVALENT_UE' } |
    { floorId: string; inputPath: string; meaning: 'DERIVED_EQUIVALENT_UE';
      integratedEmitterFloorId: string; slab: SlabOnGroundDeclaration; basementDepth?: Meters } |
    /**
     * REQ-079: explicitly elected ordinary non-integrated, unheated continuous
     * slab with Table 62 DOWNWARD films; no emitter binding exists or is inferred.
     */
    { floorId: string; inputPath: string; meaning: 'DERIVED_NON_INTEGRATED_EQUIVALENT_UE';
      physicalElection: 'ORDINARY_NON_INTEGRATED_UNHEATED_CONTINUOUS_SLAB'; slab: SlabOnGroundDeclaration;
      /** AMB-102: z of §4.3.1.2.2.1.4, for a floor below the soil around it. Ue then comes from Formulas 29 and 30. */
      basementDepth?: Meters } |
    /** AMB-295 and AMB-296: a floor over a ventilated crawl space, with b = 1. `integratedEmitterFloorId` only with heating pipes in it. */
    { floorId: string; inputPath: string; meaning: 'DERIVED_CRAWL_SPACE_EQUIVALENT_UE'; integratedEmitterFloorId?: string;
      crawlSpace: Omit<CrawlSpaceInput, 'soilConductivity'> & { soilConductivity: SlabSoilConductivityDeclaration } }
  >;
  /** AMB-102: parts of walls with soil against them. Their Ue (Formulas 32 and 33) takes the slab and the depth z of the one ground floor. */
  buriedWalls?: { wallId: string; wallPath: string; layerResistance: SquareMeterKelvinPerWatt }[];
  /** Closed ordinary-roof admission: two centred equal-eave slopes over heated rooms. Beside them other rooms may lie under an attic (AMB-144). */
  occupiedGableRoof?: {
    kind: 'CENTRED_EQUAL_EAVE_FULLY_HEATED';
    slopes: [{ roofId: string; roofPath: string; construction: 'ORDINARY_DECLARED_ASSEMBLED';
      uValueMeaning: 'UPWARD_FLOW_INCL_K_2' },
      { roofId: string; roofPath: string; construction: 'ORDINARY_DECLARED_ASSEMBLED';
      uValueMeaning: 'UPWARD_FLOW_INCL_K_2' }];
  };
  /** Optional for the flat-roof route; mandatory for each selected non-solarized attic roof. */
  nonSolarizedAttics?: Array<({ roofId: string; roofPath: string; atticId: string;
    solarized: false; dhwHeatRejection: 0;
    /** AMB-093: walls of a higher heated level with this attic behind them. Its areas Aiu contain them. */
    walls?: { wallId: string; wallPath: string }[];
    /** AMB-144: junctions between two surfaces that both give on this attic. They take its b (Annexe IV §1.4.1). */
    bridges?: { bridgeId: string; bridgePath: string }[] } & (
    { method?: 'EXPLICIT_LOSSES'; losses: UnheatedBufferLossInput; table?: never } |
    { method: 'DEFAULT_TABLE'; table: Omit<AtticBFactorSelectorInput, 'buildingId' | 'atticId'>; losses?: never }
  ))>;
  /** AMB-094/101: an unheated space on the ground, whose walls and ceiling towards the heated rooms share one table reduction. */
  nonSolarizedSpaces?: { spaceId: string; kind: 'GARAGE'; solarized: false; dhwHeatRejection: 0; method: 'DEFAULT_TABLE';
    table: Omit<AtticBFactorSelectorInput, 'buildingId' | 'atticId'>; walls: { wallId: string; wallPath: string }[];
    /** AMB-101: heated rooms above it. */
    floors?: { floorId: string; floorPath: string }[] }[];
  /**
   * REQ-071/028/033/041: one entry per bay carrying equivalent contour-inclusive masks. The caller
   * declares that the bay's c/e Sw were assembled on the Th-Bat 2026 §3.3.2.3.2 « débords latéraux
   * et/ou surplombs » branch (Fbati = 1). Actual overhangs use Tableau39 row1; lateral-only bare solar
   * factors retain the separately declared Table39 placement/Ks reading and luminous Table52 K selection.
   * A bay with a manual volet requires `protectedFactorBasis`. Its
   * protected c/e Sw (Formules 177/179) and protected light (Formules 212/213) sit on the same branch and
   * rows, i.e. the product S_ws1..3 and {TL_ws, TL_ws_dif}, with exterior PM in place independently selecting
   * Friv1 on lateral-only bays, not a second contour-corrected triple.
   */
  /** REQ-032: actual non-integrated factor-plane ownership, independently of Eq298 integration. */
  planarBridgeJunctions?: PlanarBridgeJunctionAssociation[];
  equivalentMaskBays?: Array<{ windowId: string; windowPath: string;
    /** REQ-071: physical lateral-only geometry owns Fbati once; bare Table39 incidence uses its own Ks, not luminous K. */
    solarFactorBasis: 'AVEC_SURPLOMBS_FBATI_FRIV_1' | 'FIXED_SHADE_IN_FACTORS_FRIV_1' | {
      kind: 'LATERAL_ONLY_FBATI_1_TABLE_39';
      glazingPosition: 'NEAR_INTERIOR' | 'OTHER';
      /** AnnexeIV Formula201 d_pext: actual glazing plane to exterior opaque plane; zero is the explicit exterior limit. */
      glazingToExteriorPlaneM: number;
    };
    /** Exterior PM in place selects the all-one Table39/52 row without inventing a physical overhang. */
    protectedFactorBasis?: 'AVEC_SURPLOMBS_FBATI_FRIV_1' | 'FIXED_SHADE_IN_FACTORS_FRIV_1' | 'EXTERIOR_PM_IN_PLACE_FBATI_FRIV_1' }>;
}
/** House metadata and regulatory elections, independent of any equipment request representation. */
export interface ResidentialHouseRequest {
  id: string;
  permitDepositDate: string;
  building: ResidentialBuildingDeclaration;
  requestedIndicators: ResidentialIndicator[];
  actualEquipment: ResidentialEquipment;
  scenario: ResidentialEvaluationScenario;
  /** Caller assumptions are reported, never manufactured or certified by this adapter. */
  assumptions: ResidentialAssumption[];
  bbio?: { initialization: { mode: 'fixed'; fixed: { air: 'setpoint' | number; mass: number } };
    /** Runtime-required for ordinary Bbio; absence preserves an incomplete request for other indicators, never supplies water. */
    initialHumidity?: BbioInitialHumidity;
    /** One zone with several groups, or a list with an entry for each such zone of flats. Its groups have their humidity here, the others in `initialHumidity`. */
    sharedZoneBbio?: SharedZoneBbioDeclaration;
    /** Our own hypothesis in place of a published rule. Omit it for the published method. */
    comparisonProfile?: BbioComparisonProfile };
  /** Caller-established residential Cep scope for the filing date. */
  cep?: { edition: ResidentialMiMaximaInput['edition']; partId: string;
    applicability: 'ORDINARY_NEW_METROPOLITAN_RESIDENTIAL_FULL_R172_4';
    /** Category 2 only for the house cooled by its reversible split in H2d/H3, below 400 m, BR2/BR3 (REQ-090). */
    constraint: { basis: 'CHAPTER_V_ESTABLISHED'; category: 1 | 2 };
    thermalInputRoute?: ResidentialCepAssembledEnvelope2026 | ResidentialCepFinishedValues2026 };
  /** Optional, independently evaluated limits; never a compliance verdict. */
  limits?: { bbio?: RegulatoryInput; dh?: ResidentialDhMaximumInput; maxima?: ResidentialMiMaximaInput | ResidentialCollectiveMaximaInput };
}
/** Physical Th-C declarations accepted by the compiled annual engines, without building/weather dependencies. */
export type ResidentialThCDeclarations = DistributiveOmit<ResidentialManualLogComplementaryThCAnnualInput, 'building' | 'weather'> | Omit<ResidentialStandaloneGasHotWaterThCAnnualInput, 'building' | 'weather'> | Omit<ResidentialSharedGasRadiatorThCAnnualInput, 'building' | 'weather'> | DistributiveOmit<ResidentialPelletComplementaryThCAnnualInput, 'building' | 'weather'> | ResidentialGasRadiatorThCDeclarations |
    DistributiveOmit<ResidentialHeatingOnlyAirWaterHydronicThCAnnualInput, 'building' | 'weather'> |
    Omit<ResidentialPairedJouleThCAnnualInput, 'building' | 'weather'> |
    Omit<ResidentialThCAnnualInput, 'building' | 'weather'> |
    Omit<ResidentialThermodynamicWaterHeaterThCAnnualInput, 'building' | 'weather'> |
    Omit<ResidentialAirToAirHeatingThCAnnualInput, 'building' | 'weather'> |
    /** REQ-090: the reversible split's cooled group (REQ-089 `cooling` block and both generator slots). */
    Omit<ResidentialCooledAirToAirThCAnnualInput, 'building' | 'weather'> |
    Omit<ResidentialSharedThCAnnualInput, 'building' | 'weather'>;
/** One caller-owned assumption or source claim, addressed by the request path it qualifies. */
export interface ResidentialAssumption {
  inputPath: string;
  description: string;
  basis: 'CALLER_ASSUMPTION' | 'SOURCE_DECLARATION';
  source: string;
  componentId?: string;
}
/** An assumption that points to no declared value on the request, or a declared value that contradicts the drawn house. */
export interface ResidentialAssumptionWarning {
  inputPath: string;
  /** `OPENING_HEIGHT_NOT_THAT_OF_THE_WINDOWS`: the height is used as declared, and `message` says what the text asks for (AMB-238). */
  reason: 'ADDRESSES_NOTHING' | 'OPENING_HEIGHT_NOT_THAT_OF_THE_WINDOWS';
  message?: string;
}
/**
 * The installation graph declares the equipment once for the house.
 * A graph with only a dh section can compute Bbio and DH. Final energy and Cep require Th-C.
 */
export interface ResidentialComposedEvaluationRequest extends ResidentialHouseRequest {
  installation: ResidentialInstallationGraph;
}
/** Sorted component bindings used by this indicator. */
export interface ResidentialCombination {
  signature: string;
}
export interface ResidentialEvaluationWeather {
  /** Loaded outside evaluation through the public weather entry; not JSON transports. */
  bbio?: BbioWeatherYear & { provenance: { source: string; id: string } };
  dh?: DhWeatherYear & { provenance: { source: string; id: string } };
  thc?: ThCWeatherYear & { provenance: { source: string; id: string } };
}
export interface ResidentialUnsupportedReason {
  code: 'MISSING_INPUT' | 'UNSUPPORTED_RESIDENTIAL_SCOPE' | 'INVALID_DECLARATION' |
    'SCENARIO_DEVIATIONS_MISMATCH' | 'EQUIPMENT_SCENARIO_MISMATCH' |
    'DH_EQUIPMENT_UNSUPPORTED' | 'FINAL_ENERGY_EQUIPMENT_UNSUPPORTED' | 'WEATHER_MISMATCH' |
    'CEP_NOT_IMPLEMENTED' | 'CEP_EDITION_UNSUPPORTED' | 'CEP_SOURCE_BOUNDARY_UNRESOLVED' | 'CEP_INPUT_MISMATCH' |
    'BBIO_LIMIT_EDITION_UNSUPPORTED' | 'RESIDENTIAL_MAXIMA_EDITION_UNSUPPORTED';
  inputPaths: string[];
  message: string;
}
export interface ResidentialUnsupported {
  status: 'unsupported';
  reasons: ResidentialUnsupportedReason[];
}
export type ResidentialOutcome<T> = { status: 'computed'; value: T } | ResidentialUnsupported |
  { status: 'execution_error'; error: { name: string; message: string } };
/**
 * An indicator outcome. A computed one lists the caller assumptions (basis CALLER_ASSUMPTION) whose
 * input path lies in the indicator's dependency set, and, for DH, FINAL_ENERGY and Cep, the combination.
 */
export type ResidentialIndicatorOutcome<T> = { status: 'computed'; value: T; assumptionsUsed: ResidentialAssumption[];
  combination?: ResidentialCombination } | ResidentialUnsupported |
  { status: 'execution_error'; error: { name: string; message: string } };
export interface ResidentialBbioValue {
  needsOutputs: BbioSimulationResult['needsOutputs'];
  /** Actual zone-owned Eq.2393 area/SREF recaps, independent of installed equipment. */
  permeabilityAreaRecaps: NonNullable<EnvelopePermeabilityReport['zoneAreas']>;
  /** Actual Eq.2399 linear lengths; zero psi does not remove declared length. */
  linearBridgeLengthRecaps: ZoneLinearBridgeLengthRecap[];
  /** Actual Eqs.2388–2392 zone-owned geometry and only the defined SREF ratios. */
  envelopeSurfaceRecaps: ZoneEnvelopeSurfaceRecap[];
  /** Actual owned annual occupied-hour volume means, with independent missing-family status. */
  indicativeAirflow: IndicativeAirflowReport;
  /** Actual signed owned defect-mass Eq2407 winter means, independent of all other recap families. */
  winterDefectLosses: WinterDefectLossReport;
  /** Actual explicit-start moist annual summary; AMB-039 and any actual Hall's AMB-078 disclosures remain separate. */
  sharedZoneBbio?: SharedZoneBbioResult | readonly SharedZoneBbioResult[];
  /** Actual detached ordinary Bbio successors under the caller-owned engineering start. */
  ordinaryBbioMoisture?: OrdinaryBbioMoistureResult;
  unit: 'points';
  componentUnit: 'kWh/m²/year';
  energyUnit: 'Wh';
  total: number;
  components: BbioSimulationResult['components'];
  weightedComponents: BbioSimulationResult['weightedComponents'];
  annualEnergy: BbioSimulationResult['annualEnergy'];
  referenceSurface: BbioSimulationResult['referenceSurface'];
  thermalBridgeRatio: BbioSimulationResult['thermalBridgeRatio'];
  /** Actual engine-owned disclosures; omitted when empty, separate from caller assumptionsUsed. */
  engineeringAssumptions?: readonly EngineeringAssumptionReport[];
  /** Only when the calculation used our own hypothesis in place of a published rule. */
  comparison?: BbioComparisonBasis;
  calculationBasis: 'TH_B_CONVENTIONAL_EQUIPMENT';
  weather: NonNullable<ResidentialEvaluationWeather['bbio']>['provenance'] & { scenario: 'Th-BC' };
}
type DhResult = ReturnType<typeof simulateResidentialDhInstallation>;
type SharedDhResult = ReturnType<typeof simulateResidentialDhInstallation>;
type DirectTankDhResult = ReturnType<typeof simulateResidentialDhInstallation>;
type ThermodynamicWaterHeaterDhResult = ReturnType<typeof simulateResidentialDhInstallation>;
type AirToAirDhResult = ReturnType<typeof simulateResidentialDhInstallation>;
export interface ResidentialDhValue {
  /** REQ-107: actual final mode-owned finite manual-log stocks returned by the Th-D run. */
  finalManualLogHeatingCheckpoint?: ManualLogHeatingCheckpoint;
  /** REQ-099: actual independently executed finite seasonal Th-D boiler installation. */
  /** REQ-107: actual manual log installation executed with independent mode-owned finite owners. */
  installedManualLogHeating?: { installation: ManualLogComplementaryHeatingInstallation; topology: 'MANUAL_LOG_STOVE_PRINCIPAL_ELECTRIC_SEPARATE_STORAGE_ECS'; thDRole: 'FINITE_SEASONAL_THREE_OWNERS_WITH_OWNED_STATE' | 'FINITE_SEASONAL_FOUR_OWNERS_WITH_OWNED_STATE' };
  installedPelletHeating?: { installation: PelletComplementaryHeatingInstallation; topology: import('../simulation/pellet-complementary-heating.js').PelletComplementaryTopology; thDRole: 'FINITE_SEASONAL_THREE_OWNERS_WITH_OWNED_STATE' | 'FINITE_SEASONAL_FOUR_OWNERS_WITH_OWNED_STATE' };
  installedStandaloneGasHotWater?: { installation: StandaloneGasHotWaterInstallation; heatingGenerator: DirectJouleGenerator; topology: 'DIRECT_JOULE_WITH_STANDALONE_INSTANTANEOUS_GAS_ECS'; thDRole: 'FINITE_SEASONAL_DEDICATED_GAS_ECS_WITH_OWNED_STATE' };
  installedSharedGasHeating?: { installation: SharedGasRadiatorHeatingInstallation; topology: 'SHARED_NATURAL_GAS_CONDENSING_RADIATORS_INSTANTANEOUS_ECS' | 'WOOD_BOILER_RADIATORS_AND_ECS' | 'HEAT_NETWORK_SUBSTATION_RADIATORS_AND_ECS'; thDRole: 'FINITE_SEASONAL_SHARED_BOILER_WITH_OWNED_SERVICES' };
  installedGasHeating?: { installation: GasRadiatorHeatingInstallation;
    topology: 'NATURAL_GAS_CONDENSING_RADIATORS_INSTANTANEOUS_ELECTRIC_ECS' | 'NATURAL_GAS_CONDENSING_RADIATORS_SEPARATE_ELECTRIC_STORAGE_ECS' | 'NATURAL_GAS_CONDENSING_RADIATORS_SEPARATE_THERMODYNAMIC_ECS'; thDRole: 'FINITE_SEASONAL_BOILER_WITH_OWNED_STATE' };
  heatingEmitterTypologyProvenance?: DhResult['heatingEmitterTypologyProvenance'];
  heatedPipeLengthProvenance?: DhResult['heatedPipeLengthProvenance'];
  exteriorBaseTemperatureProvenance?: DhResult['exteriorBaseTemperatureProvenance'];
  outdoorLawConventionalProvenance?: DhResult['outdoorLawConventionalProvenance'];
  screeningProvenance?: DhResult['screeningProvenance'];
  installedPairedJouleHeating?: NonNullable<DhResult['installedPairedJouleHeating']>;
  unit: '°C·h';
  groupId: string;
  degreeHours: number;
  hoursAtOrAboveComfort: number;
  hoursAtOrAboveComfortPlusOneDegree: number;
  hoursAtOrAboveComfortPlusTwoDegrees: number;
  calculationBasis: DhResult['calculationBasis'];
  startupProvenance: DhResult['startup']['provenance'];
  coolingContext: DhResult['coolingContext'];
  bayOpeningAbsenceMemoryConvention?: DhResult['bayOpeningAbsenceMemoryConvention'];
  bayOpeningInitialMemory?: DhResult['bayOpeningInitialMemory'];
  executedEquipment: ResidentialEquipment;
  /** Actual Th-D fan product; operation and DH remain in the raw Th-D year. */
  installedCeilingFan?: DhCeilingFanInstallation;
  weather: NonNullable<ResidentialEvaluationWeather['dh']>['provenance'] & { scenario: 'Th-D' };
  /** Present only when the actual shared floor/tank Th-D engine executed. */
  installedSharedSystem?: NonNullable<SharedDhResult['installedEquipment']>;
  /** Present only when the actual separate direct-Joule ECS tank executes. */
  installedDirectJouleTank?: NonNullable<DirectTankDhResult['installedDirectJouleTank']>;
  /** Present only when the actual separate exterior-air thermodynamic water heater executes. */
  installedThermodynamicWaterHeater?: NonNullable<ThermodynamicWaterHeaterDhResult['installedThermodynamicWaterHeater']>;
  /** REQ-098: actual physical floor/circuit, with heating machine echoed rather than executed in DH. */
  installedHeatingOnlyAirWater?: NonNullable<ReturnType<typeof simulateResidentialDhInstallation>['installedHeatingOnlyAirWater']>;
  /** Present only when the air/air emitter executes (its generator is echoed, REQ-048). */
  installedAirToAirHeatPump?: NonNullable<AirToAirDhResult['installedAirToAirHeatPump']>;
}
export type ResidentialThCValue = (ResidentialThCAnnualResult | ResidentialSharedThCAnnualResult) &
  { executedEquipment: ResidentialEquipment;
    /** Only when the year of the equipment used our own hypotheses in place of published rules. */
    comparison?: EnergyComparisonBasis };
export interface ResidentialCepValue {
  /** Only when the year of the equipment used our own hypotheses in place of published rules. */
  comparison?: EnergyComparisonBasis;
  pairedIndependentAirConditioner?: { thc: NonNullable<ResidentialThCAnnualResult['executedCooledGroup']>;
    dhCooling: DhInstalledDeclaredCoolingOnlyService; thDRole: 'DECLARATION_ONLY_AC_DISABLED' };
  pairedHeatingOnlyAirWater?: { thc: NonNullable<ResidentialThCAnnualResult['executedHeatingOnlyAirWater']>;
    dh: NonNullable<ResidentialDhValue['installedHeatingOnlyAirWater']> };
  pairedJouleHeating?: { thc: NonNullable<ResidentialThCAnnualResult['executedPairedJouleHeating']>; dh: NonNullable<DhResult['installedPairedJouleHeating']> };
  indicator: 'CEP' | 'CEP_NR';
  unit: 'kWhep/m²/year';
  total: number;
  byCarrier: CarrierCepConversion['primary']['cep' | 'cepNr']['byCarrier'];
  edition: { id: ResidentialMiMaximaInput['edition']; permitDepositDate: string;
    applicability: 'ORDINARY_NEW_METROPOLITAN_RESIDENTIAL_FULL_R172_4'; category: 1 | 2 };
  /** Echoed caller route for a later edition; source strings are declarations, not verified certificates. */
  thermalInputRoute?: ResidentialCepAssembledEnvelope2026 | ResidentialCepFinishedValues2026;
  /** Source-only actual floor-bound soil resolution; entered outputs omit this key. */
  soilConductivityProvenance?: SlabSoilConductivityProvenance[];
  referenceSurface: CarrierCepConversion['referenceSurface'];
  physicalFinal: CarrierCepConversion['physicalFinal'];
  coolingForfait: CarrierCepConversion['coolingForfait'];
  regulatoryFinal: CarrierCepConversion['regulatoryFinal'];
  rawDh: { groupId: string; degreeHours: number; calculationBasis: ResidentialDhValue['calculationBasis'];
    startupProvenance: ResidentialDhValue['startupProvenance'];
    coolingContext: ResidentialDhValue['coolingContext'] };
  conditionalOrigins: { thc: ResidentialThCAnnualResult['conditionalOrigin'];
    heatingScenarioTail: ResidentialThCAnnualResult['heatingScenarioTail']['provenance'] };
  weather: { thc: ResidentialThCAnnualResult['weather']; dh: ResidentialDhValue['weather'] };
  executedVentilation: ResidentialThCAnnualResult['executedVentilation'];
  executedEquipment: ResidentialEquipment;
  /** REQ-078: identical actual fan in Th-D and Th-C, each with its own season (AMB-049). */
  pairedCeilingFan?: { dh: DhCeilingFanInstallation;
    thc: NonNullable<ResidentialThCAnnualResult['executedCeilingFan']> };
  /** REQ-070: full executed Th-C declaration and corroborating actual Th-D owner. */
  pairedSharedSystem?: { thc: ResidentialSharedThCAnnualResult['executedSharedSystem'];
    dh: NonNullable<SharedDhResult['installedEquipment']> };
  /** REQ-076: actual same installed separate tank across physical Th-C and Th-D. */
  pairedDirectJouleTank?: { thc: NonNullable<ResidentialThCAnnualResult['executedDirectJouleTank']>;
    dh: NonNullable<DirectTankDhResult['installedDirectJouleTank']> };
  /** REQ-080–082: the same installed thermodynamic water heater across physical Th-C and Th-D. */
  pairedThermodynamicWaterHeater?: { thc: NonNullable<ResidentialThCAnnualResult['executedThermodynamicWaterHeater']>;
    dh: NonNullable<ThermodynamicWaterHeaterDhResult['installedThermodynamicWaterHeater']> };
  /** REQ-083/084: the same installed air/air heat pump and air emitter across physical Th-C and Th-D. */
  pairedAirToAirHeatPump?: { thc: NonNullable<ResidentialThCAnnualResult['executedAirToAirHeatPump']>;
    dh: NonNullable<AirToAirDhResult['installedAirToAirHeatPump']> };
  /**
   * REQ-090: the one reversible split across modes — the Th-C cooled group (both slots, cooling
   * emitter and programming), the Th-D echoed generator and air emitter, and the Th-D cooling link
   * kept as provenance while the effective Th-D context is uncooled (§13.5.3.1).
   */
  pairedReversibleAirToAirHeatPump?: { thc: NonNullable<ResidentialThCAnnualResult['executedCooledGroup']>;
    dh: NonNullable<AirToAirDhResult['installedAirToAirHeatPump']>; dhCooling: DhInstalledReversibleAirToAirHpCooling };
  /**
   * REQ-086/087: the executed building PV fields and their annual balance (kWh/m² SHAB). Self-consumed
   * energy lowers the imported posts; export is reported with no sign, factor or cap (Art. 9, J 159).
   */
  pairedPhotovoltaic?: { thc: NonNullable<ResidentialThCAnnualResult['executedPhotovoltaic']>;
    balance: ElectricCepPhotovoltaic };
  pairedGasHeating?: { readonly thc: NonNullable<ResidentialThCAnnualResult['executedGasHeating']>;
    readonly dh: NonNullable<ResidentialDhValue['installedGasHeating']> };
  pairedSharedGasHeating?: { readonly thc: NonNullable<ResidentialThCAnnualResult['executedSharedGasHeating']>;
    readonly dh: NonNullable<ResidentialDhValue['installedSharedGasHeating']> };
  pairedStandaloneGasHotWater?: { readonly thc: NonNullable<ResidentialThCAnnualResult['executedStandaloneGasHotWater']>;
    readonly dh: NonNullable<ResidentialDhValue['installedStandaloneGasHotWater']> };
  pairedManualLogHeating?: { readonly thc: NonNullable<ResidentialThCAnnualResult['executedManualLogHeating']>;
    readonly dh: NonNullable<ResidentialDhValue['installedManualLogHeating']> };
  pairedPelletHeating?: { readonly thc: NonNullable<ResidentialThCAnnualResult['executedPelletHeating']>;
    readonly dh: NonNullable<ResidentialDhValue['installedPelletHeating']> };
  calculationBasis: 'CONDITIONAL_CARRIER_MI_CEP';
}

export type ResidentialComputedCepValue = ResidentialCepValue;

/** Library version or an explicit caller-supplied build identity. */
export type ResidentialEngineIdentity = { source: 'LIBRARY'; packageVersion: string } | {
  source: 'CALLER_BUILD_MANIFEST';
  packageVersion: string;
  revision: string;
};
export interface ResidentialEvaluationResult {
  engine: ResidentialEngineIdentity;
  requestId: string;
  actualEquipment: ResidentialEquipment;
  scenario: ResidentialEvaluationScenario;
  assumptions: ResidentialHouseRequest['assumptions'];
  /** Unresolved assumption paths in request order. Warnings leave indicator outcomes intact. */
  assumptionWarnings: ResidentialAssumptionWarning[];
  bbio?: ResidentialIndicatorOutcome<ResidentialBbioValue>;
  dh?: ResidentialIndicatorOutcome<ResidentialDhValue>;
  finalEnergy?: ResidentialIndicatorOutcome<ResidentialThCValue>;
  cep?: ResidentialIndicatorOutcome<ResidentialComputedCepValue>;
  cepNr?: ResidentialIndicatorOutcome<ResidentialComputedCepValue>;
  limits: { bbio?: ResidentialOutcome<BbioThresholdResult>; dh?: ResidentialOutcome<ResidentialDhMaximumRaw>;
    maxima?: ResidentialOutcome<ResidentialMiMaximaRaw | ResidentialCollectiveMaximaRaw> };
}
