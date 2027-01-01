import { resolveBayOpeningNoiseExposure } from '../core/ventilation/bay-noise-exposure.js';
import { resolveOpeningStackHeight } from '../core/ventilation/opening-stack-height.js';
import { requireBayOpeningFraction } from '../core/ventilation/bay-opening-fraction.js';
import { requireCollectiveDwellingAreaFraction } from '../core/internal-gains/collective-scenario.js';
import type { EngineeringAssumptionReport, NodeTemperatures, SimulationResults } from './types.js';
import type { BbioBayHour } from './bbio-hour.js';
import { bufferWindowsOf, openingHypotheses } from '../core/ventilation/opening-hypotheses.js';
import { bbioAirDensity, usesBbioRule, type BbioComparisonProfile } from './bbio-comparison.js';
import { usesEnergyRule, type EnergyComparisonProfile } from './energy-comparison.js';
import { shutterTemperatures } from '../core/solar/assumed-shutter-limits.js';
import { resolveDhCalculationBasis, usesDhRule, calculateDhOpaqueSolarGainForBasis,
  type DhCalculationBasis, type DhComparisonProfile } from './dh-comparison.js';
import { addFluxes, groupDaylight, noFluxes, requireWindowLights } from '../core/lighting/window-rooms.js';
import {
  isLargeRoom, roomLightingBaseWPerM2,
  roomLightingControlledWPerM2, validateRoomLighting, type RoomDaylight,
  type RoomLightingInput,
} from '../core/lighting/room-lighting.js';
import { installedLampsWPerM2 } from '../core/lighting/office-lamps.js';
import { validateNearMaskBayGeometry, EQ20_HEAD_CLEARANCE_ASSUMPTION, EQ20_HEAD_CLEARANCE_WARNING } from '../core/solar/near-mask.js';
import { validateAzimuthalMasks, type AzimuthalMask } from '../core/solar/azimuthal-mask.js';
import { hours } from '../utils/units.js';
import { calculateThermalBridgeRadiationByGroup, calculateDhThermalBridgeRadiationByGroup, describeThermalBridgeRadiation, type DescribeBridge } from '../core/solar/thermal-bridge-radiation.js';
import { SimulationMode } from '../core/modes/types.js';
import { computeDhManualShutterRprot } from '../core/solar/dh-manual-shutter.js';
import { hasVenetianControl, isSupportedShutter } from '../core/solar/shutter-support.js';
import type { DhAdaptiveComfortHour } from '../indicators/dh/comfort-inputs.js';
/**
 * Module integration for annual simulation
 * Connects all calculation modules in the correct sequence
 */

/*
 Implementation notes (source-shaped mode boundaries)
 - REQ-024/060: Th-B and Th-C require explicit assembled c-condition Sw1/Sw2/Sw3 plus
   the exterior-air b_solaire=1 contract. PM1 volet/store-enroulable support
   additionally requires explicit protected assembled components and luminous
   pair; Eq. 214 supplies their directional expansion.
 - The Annexe III §5.9 GPM control and Table 40 / Eq. 239 handoff are shared
   by the admitted mode-specific Th-B/Th-C/Th-D paths.
 - Th-D unprotected bays require explicit e components (Eq.224); opaque/bridge
   c/e selection consumes the same-hour adaptive-climate record (Eqs.291/302).
 - PM2: Luminous‑only diagnostic via computeRprot2LuminousOnly (no thermal effect).
 - Hges override: When a window declares assembled uValueWithPM (Uap), the
   direct Eq. 210/211 group Hges is exposed through a typed integrator map.
*/

import { opaqueSolarReductionFactor, opaqueColdSkyReductionFactor } from '../core/solar/opaque-surface-solar.js';
import { SolarizedBufferRuntime, type SolarizedBufferForcing } from '../core/building/solarized-buffer-runtime.js';
import type { SolarizedBufferBesideOthers, SolarizedBufferGroupHour, SolarizedBufferPlaneHour, SolarizedBufferState } from '../core/building/solarized-buffer.js';
import { thermalReductionFactor } from '../core/thermal-model/envelope-transmission.js';
import { Building, Orientation, Window, Zone, UsageType } from '../core/building/types.js';
import { resolveNonSolarizedBufferBay, type NonSolarizedBufferBayBoundary } from '../core/building/non-solarized-buffer-bay.js';
import type { EnvelopeOrientation, Floor, LinearThermalBridge, Roof, Wall } from '../core/building/types.js';
import { scenarioTime } from '../core/calendar/conventional-calendar.js';
import { RegulatoryReferenceSurfaceError, resolveBuildingRegulatoryReferenceSurface } from '../core/building/regulatory-reference-surface.js';
import { ThermalGroup } from '../core/types.js';
import { WeatherData as WeatherHour, AnnualWeatherData } from '../core/climate/types.js';
import { calculateColdSkyFluxDensity } from '../core/climate/cold-sky-radiation.js';
import { requireWeatherSolarAngles } from '../core/climate/weather-solar-angles.js';
import type { SurfaceIrradiance, WindowSolarGains } from '../core/solar/index.js';
import { fixedSurface, type FixedSurface } from '../core/solar/surface-irradiance.js';
import { maskFactors, prepareMaskedSurface, receivedBehindMasks, type MaskedSurface } from '../core/solar/masked-surface.js';
import {
  validateWindowRevealAndBareBayGeometry,
  validateWindowRevealNearMask,
  validateEquivalentContourMaskOwnership,
} from '../core/solar/reveal-near-mask.js';
import {
  TH_BCE_SOLAR_LOSS_FACTOR,
  computeProtectedBbioSolarGains,
  computeUnprotectedBbioSolarGains,
  requireBbioSwComponents,
  requireDhSwComponents,
  requireExteriorAirBaySolarProperties,
  type ExteriorAirBaySolarProperties,
  type SwComponents,
} from '../core/solar/sw-components.js';
import {
  orientationKey,
  orientationToRepositoryAzimuth,
} from '../core/solar/orientation-conventions.js';
import type { ProductWindowData } from '../core/solar/product-types.js';
import { getSolarDistributionCoefficients } from '../core/solar/solar-distribution-integration.js';
import {
  InternalGainsCalculator,
  InternalGainDistribution,
  InternalGainsConfig,
  ResidentialSchedule,
  OccupancyCalculator,
  splitInternalGains,
} from '../core/internal-gains/index.js';
import { hasRooms, hasSummer, isHome, useScenario, type UseWithRooms } from '../core/internal-gains/use-scenarios.js';
import {
  getThBCoolingSetpointForUsage,
  getThBSeasonSetpointsForUsage,
  isZoneOccupiedForUsage,
  occupancyForShutters,
  requireConventionalScenarioUsage,
  isResidentialUsage,
} from '../core/internal-gains/conventional-scenario.js';
import { bbioVentilationFlowsWithRooms } from '../core/ventilation/tertiary-bbio-ventilation.js';
import { VentilationCalculator, VentilationResults } from '../core/ventilation/index.js';
import {
  createSupplyAirStateFromExternal,
  createWeatherExternalAirState,
} from '../core/ventilation/air-state.js';
import {
  resolveAuthoredResidentialBbioVentilationFlows,
} from '../core/ventilation/residential-bbio-ventilation.js';
import { VENTILATION_CONSTANTS, type ResidentialBbioVentilationFlows } from '../core/ventilation/types.js';
import { requireZoneMoistAir, type GroupAirEndpoint } from '../core/ventilation/zone-airflow.js';
import type { DhMoistureInlet } from '../core/thermal-model/dh-moisture.js';
import type { DhBayOpeningPm1Closure } from '../core/ventilation/dh-bay-opening.js';
import {
  type BayPmAirPassageState,
  computeBayEffectiveMaximumOpening,
  requireRprotFraction,
  validateProtectedPmAirPassageDeclaration,
} from '../core/ventilation/pm-air-passage.js';
import {
  computeCpr,
  computeModExtManualThB,
  computeRouvThetaOpManualThB,
  computeSors,
  computeSurventilationFlow,
} from '../core/ventilation/bay-opening.js';
import { resolveSurventilationTraversant } from '../core/ventilation/surventilation-traversance.js';
import {
  prepareInfiltrationGeometry,
  type AirBetweenStoreys, type CrossingAsEntered, type RoofBySlope,
  solveGroupInfiltration,
  type GroupInfiltrationGeometry,
  type InfiltrationMechanicalTerms,
} from '../core/ventilation/infiltration-calculator.js';
import { calculateEnvelopePermeabilityReport, calculateZonePermeabilityAreaRecaps,
  type EnvelopePermeabilityReport, type ZonePermeabilityObservation } from './winter-envelope-losses.js';
import { BbioNeedsOutputError, resolveBbioGroupReferenceSurfaces } from './bbio-needs.js';
import type { GroupEnvelopeVolumeFlows } from './indicative-airflow.js';
import { CalculationMode } from '../utils/constants.js';
import { logger } from '../utils/logger.js';
import { THERMAL_CONSTANTS } from '../utils/constants.js';
import {
  calculateBayTransmission,
  declaredBayUValue,
} from '../core/thermal-model/envelope-transmission.js';
import {
  buildGroupInWindowVRBoxTransmission,
  resolveNonSolarizedBufferBays,
  resolveWindowBTherm,
} from '../core/thermal-model/envelope-transmission-adapter.js';
import { computeRprot2LuminousOnly } from '../core/solar/gpm-pm2.js';
import { blindFamilyOf, secondBlindLimit, type UsageWithBlinds } from '../core/solar/gpm-families.js';
import {
  computeManualRprot,
  computeAutoRprot,
  computeAutoVenetianRprot,
  resolveSaisonKey,
  IoccGpm,
  SaisonGpm,
  type AutoGpmThermalState,
  type AutoGpmResult,
  type ManualGpmResult,
} from '../core/solar/gpm-control.js';
import {
  BECL_B_NO_BUFFER_SPACE,
  CVENT_LOCAL_WIND_CORRECTION,
  GPM_FIRST_DAY_PREVIOUS_MAX_C,
  figure34UsageParameters,
} from '../core/solar/gpm-constants.js';
import { validateProductWindowData } from '../core/solar/product-validate.js';
// REQ-028: conventional Einat → C2 daylight chain (Annexe III §5.10.3.8,
// §7.1.3.3–§7.1.3.6)
import {
  BareBayLightTransmissionInputError,
  resolveWindowBareLightTransmissions,
  validateFixedProjectionOwnership,
  IntegratedBareBayLightTransmissions,
} from '../core/lighting/bare-bay-light-transmission.js';
import {
  luminousFluxes,
  c2Residential,
  computeC2AePae,
  ctrlEclEinat,
  ieclResidential,
  createDaylightAutonomyCounters,
  updateDaylightAutonomy,
  daylightAccessRates,
  tauxOccEinatSup,
  RESIDENTIAL_RATIO_ECL_NAT,
  RESIDENTIAL_FR_GRAD_ECL,
  RESIDENTIAL_C1,
  RESIDENTIAL_PECL_TOT_W_PER_M2,
  CREC_ECL_CONV,
  CREC_ECL_RAD,
  DaylightAutonomyCounters,
  WithPmLightTransmissions,
  resolveNonVenetianProtectedLightTransmissions,
} from '../core/lighting/einat.js';
import { deriveIlluminance } from '../core/climate/illuminance-derivation.js';
import { prepareManualVenetianOptics, prepareManualVenetianThDOptics, prepareSunTrackingOptics, manualVenetianProfileDegrees, resolveManualVenetianOptics, resolveSunTrackingOptics, slatProfileDegrees } from '../core/solar/manual-venetian-optics.js';
import {
  calculateOpaqueSurfaceColdSkyGain,
  calculateOpaqueSurfaceSolarGain,
  calculateSignedEnvelopeRadiation,
  resolveDeclaredEffectiveOpaqueBoundary,
} from '../core/solar/opaque-surface-solar.js';
import type { DeclaredEffectiveOpaqueBoundary, ExteriorOpaqueSolarProperties } from '../core/solar/opaque-surface-solar.js';
import type { DaylightAutonomyReport, NaturalVentilationOpeningTrace } from './types.js';
import {
  celsius,
  degrees,
  getRawValue,
  cubicMetersPerHour,
  metersPerSecond,
  squareMeters,
  radians,
  wattsPerKelvin,
  wattsPerSquareMeter,
  wattsPerSquareMeterKelvin,
  watts,
  Watts,
} from '../utils/units.js';
import type { WattsPerKelvin, WattsPerSquareMeterKelvin, CubicMetersPerHour, SquareMeters } from '../utils/units.js';
import { opaqueUValueAtRealInclination, type OpaqueSurfaceKind } from '../core/thermal-model/envelope-transmission-adapter.js';

export interface IntegratedHourlyInputs {
  hour: number;
  climate: WeatherHour;
  building: Building;
  previousTemperatures: Map<string, NodeTemperatures>;
}

/** The ventilation pass fills in opening for eligible bays before publication. */
type PendingBay = Omit<BbioBayHour, 'opening'> & { opening?: BbioBayHour['opening'] };

export interface SolarGainResult {
  /** Detached numbers for a selected Th-B hour, in envelope order. */
  bays?: PendingBay[];
  direct: Watts; // to air node (fsa*Fs1 + Fs3)
  diffuseShortwave: Watts; // to surface node ((1-fsa)*Fs1 · frld→frsd)
  diffuseLongwave: Watts; // to mass node ((1-fsa)*Fs1 · frmd)
  total: Watts; // total Fs1 used for interior distribution
  opaqueSolar: Watts; // raw Φ_sh_s^op from exterior opaque surfaces (Eq. 289)
  opaqueColdSky: Watts; // raw signed Φ_sh_vc^op group sum (Eqs. 297/285)
  bridgeSolar: Watts; // raw bridge solar group sum (Eqs. 300/308)
  bridgeColdSky: Watts; // raw signed bridge cold-sky group sum (Eqs. 306/309)
  envelopeRadiation: Watts; // all four Eq. 345 limbs, applied once through Eq. 344
  fs2: Watts; // Fs2 (to exterior equivalent temperature θes)
  fs3: Watts; // Fs3 (ventilated gap → air)
  glazingArea: number; // Abaies (m²) for eq. 361
  ftvc: Watts; // Ftvc (cold-sky longwave) added to φsl
}

export interface IntegratedSolarGains {
  byGroup: Map<string, SolarGainResult>;
  totalBuilding: Watts;
  /** Transient actual operands, present only after a successful opt-in whole solar pass. */
  baySolarTrace?: readonly BbioBaySolarTrace[];
}

/**
 * Actual Th-B exterior manual-PM1 volet operands; observation never recomputes optics/control.
 * @source ✅ Annexe III §3.2.3.17–18 corrected incident streams, §5.9 Eq.176/183/178
 * and manual Figure35, §5.10 Eqs.219–221. These are already computed production values.
 */
export interface BbioBaySolarTrace {
  readonly hour: number;
  readonly groupId: string;
  /** Position in the actual envelope.windows array; textual IDs may collide. */
  readonly bayIndex: number;
  readonly bayId: string;
  /** Actual corrected direct/diffuse/reflected/total plane irradiance, W/m². */
  readonly irradianceWPerM2: Readonly<SurfaceIrradiance>;
  /** Actual corrected direct/diffuse/reflected/total plane illuminance, lux. */
  readonly illuminanceLux: Readonly<SurfaceIrradiance>;
  readonly controller: Readonly<{
    /** Eq.176 Etp** in lux, after the actual masks. */
    etpLux: number;
    ioccGpm: IoccGpm;
    saisonGpm: SaisonGpm;
    /** Actual supplied °C operand; absence at startup is preserved, never invented. */
    prevDayMaxOperativeC: number | undefined;
    motorized: boolean;
    hasSecondPM: false;
    poccZ: number;
    /** Actual returned manual controller day flag and fractional shares, Eqs.183/178. */
    jour: boolean;
    partGpm: number;
    rprotOccupiedShare: number;
    rprotUnoccupiedShare: number;
    rprot: number;
  }>;
  /** Actual pre-distribution bay powers, W, Eqs.219–221. */
  readonly fs1: Watts;
  readonly fs2: Watts;
  readonly fs3: Watts;
}

export interface IntegratedInternalGains {
  byZone: Map<string, InternalGainDistribution>;
  /**
   * Hourly electrical lighting consumption already computed for the
   * §7.1.3.7 recoverable-gain path, before convective/radiative routing.
   * Transient observation only: callers may record it without retaining a
   * second 8760-hour series or reconstructing consumption from mixed gains.
   */
  lightingByZone: Map<string, Watts>;
  /** Group gains include that group's own lighting, before thermal-node routing. */
  byGroup: Map<string, InternalGainDistribution>;
  lightingByGroup: Map<string, Watts>;
  /**
   * REQ-087 / §4.7 Eq93: the group's equipment (« mobilier ») internal gain A·Qmax_proc·t_ch,
   * which is by convention its household-appliance electricity (A 3268). Transient observation
   * for the self-consumption balance; it is not an extra gain.
   */
  equipmentByGroup: Map<string, Watts>;
  totalBuilding: Watts;
}

/** One actual group's opening result, shared by the singleton and multi-group entries. */
export interface SingletonBbioOpeningResult {
  readonly hour: number;
  readonly groupId: string;
  readonly flowRate: CubicMetersPerHour;
  readonly controlTrace?: NaturalVentilationOpeningTrace;
}

export interface IntegratedVentilation {
  /** Same source-shaped entering streams used by ordinary residential Th-B, for its subsequent Eq834. */
  bbioMoistureInletsByGroup?: ReadonlyMap<string, readonly DhMoistureInlet[]>;
  byGroup: Map<string, VentilationResults>;
  /** Actual ordinary defect-solver volumes, without inventing a passive-inlet inventory. */
  defectVolumeFlowsByGroup?: ReadonlyMap<string, GroupEnvelopeVolumeFlows>;
  /** Final owned signed dry-air kg/s, copied from the actual defect solve for Eq2407 reporting only. */
  defectMassFlowsByGroup?: ReadonlyMap<string, readonly number[]>;
  /** Sum of gross hourly Eq. 333 Hgei coefficients. */
  totalHourlyAirRenewalCoefficient: WattsPerKelvin;
  /** Sum of the algebraically equivalent exterior-referenced RC adapters. */
  totalExteriorReferencedAirRenewalCoefficient: WattsPerKelvin;
  /** Sum of Eq. 382 Hvent outputs; present only for a Th-B invocation. */
  totalConventionalBbioHventCoefficient?: WattsPerKelvin;
  controlTraceByGroup?: ReadonlyMap<string, NaturalVentilationOpeningTrace>;
}

interface HourlyProtectedRprotSnapshot {
  hour: number;
  /** Object identity is the collision-free bay key; textual IDs need not be globally unique. */
  byBay: ReadonlyMap<Window, { readonly groupId: string; readonly rprot: number }>;
}

interface HourlyAutoGpmSnapshot {
  hour: number;
  byBay: ReadonlyMap<Window, AutoGpmThermalState>;
  /** Replaying this hour must use its original preceding-hour history. */
  previousByBay: ReadonlyMap<Window, AutoGpmThermalState>;
}

type WindowWithProduct = Window & { product?: ProductWindowData };

/** §3.1.3.5 / AMB-027: conventional files without illuminance supply
 * irradiance and elevation instead. Reject partial or corrupt pairs. */
function daylightIlluminance(weather: WeatherHour, hour: number) {
  const direct = weather.directNormalIlluminance;
  const diffuse = weather.diffuseHorizontalIlluminance;
  if (direct === undefined && diffuse === undefined) {
    const derived = deriveIlluminance(weather.directNormalRadiation, weather.diffuseHorizontalRadiation,
      getRawValue(weather.solarElevation) * 180 / Math.PI);
    return { direct: derived.directNormalIlluminance, diffuse: derived.diffuseHorizontalIlluminance };
  }
  if (direct === undefined || diffuse === undefined || !Number.isFinite(direct) || !Number.isFinite(diffuse) ||
      direct < 0 || diffuse < 0) {
    throw new RangeError(`Invalid direct/diffuse illuminance pair at hour ${hour}.`);
  }
  return { direct, diffuse };
}

/** What the windows of a group keep from one hour of the Bbio to the next. */
interface OpeningHistory {
  readonly hour: number;
  readonly ratio: number;
  readonly occupied: boolean;
  /** θop at the start of that hour, by which it went. */
  readonly operativeBefore: number;
}

/** The leaks of a comparison that lets air move between storeys. The published method has no such rule for homes. */
/** Our hypothesis WINDOWS_ALL_YEAR in the heating season: fully open at the cooling setpoint, and by everybody who is there. */
const windowsInHeatingSeason = (allYear: boolean) => allYear ? { heatingSeasonRiseC: 0 } : {};
const shareOfOpeners = (pocc: number, heatingSeason: boolean, allYear: boolean) => allYear && heatingSeason ? 1 : pocc;

function roofHypothesis(bbio: BbioComparisonProfile | undefined, comfort: DhComparisonProfile | undefined): RoofBySlope | undefined {
  return usesBbioRule(bbio, 'ROOF_BY_SLOPE') || usesDhRule(comfort, 'ROOF_BY_SLOPE') ? 'OWN_HYPOTHESIS:ROOF_BY_SLOPE' : undefined;
}

function crossingHypothesis(bbio: BbioComparisonProfile | undefined, comfort: DhComparisonProfile | undefined): CrossingAsEntered | undefined {
  return usesBbioRule(bbio, 'CROSSING_AS_ENTERED') || usesDhRule(comfort, 'CROSSING_AS_ENTERED') ? 'OWN_HYPOTHESIS:CROSSING_AS_ENTERED' : undefined;
}

/** Our hypothesis for automatic shutters whose temperature limits are assumed, in the profile of whichever figure is calculated. */
const takesAssumedShutterLimits = (bbio?: BbioComparisonProfile, comfort?: DhComparisonProfile, energy?: EnergyComparisonProfile) =>
  usesBbioRule(bbio, 'ASSUMED_SHUTTER_LIMITS') || usesDhRule(comfort, 'ASSUMED_SHUTTER_LIMITS') || usesEnergyRule(energy, 'ASSUMED_SHUTTER_LIMITS');
/** Our hypothesis BLIND_KEEPS_U_VALUE, for a Bbio or a DH. */
const blindKeepsUValue = (bbio: BbioComparisonProfile | undefined, comfort: DhComparisonProfile | undefined): boolean =>
  usesBbioRule(bbio, 'BLIND_KEEPS_U_VALUE') || usesDhRule(comfort, 'BLIND_KEEPS_U_VALUE');
/** Our hypothesis NO_HORIZON_ON_WALLS (AMB-365), in the profile of whichever figure is calculated. Thermal bridges and windows keep their horizon. */
const leavesWallsWithoutHorizon = (bbio?: BbioComparisonProfile, comfort?: DhComparisonProfile, energy?: EnergyComparisonProfile): boolean =>
  usesBbioRule(bbio, 'NO_HORIZON_ON_WALLS') || usesDhRule(comfort, 'NO_HORIZON_ON_WALLS') || usesEnergyRule(energy, 'NO_HORIZON_ON_WALLS');
/** Our hypothesis BRIDGE_HORIZONTAL_SUN (AMB-591), for Bbio and Cep. DH has its own basis. */
const bridgesUnderFlatSun = (bbio?: BbioComparisonProfile, energy?: EnergyComparisonProfile): boolean =>
  usesBbioRule(bbio, 'BRIDGE_HORIZONTAL_SUN') || usesEnergyRule(energy, 'BRIDGE_HORIZONTAL_SUN');
/** Our hypothesis WINDOW_FACTORS_BY_SEASON (AMB-541), for DH. */
const takesWindowFactorsBySeason = (mode: CalculationMode, comfort?: DhComparisonProfile): boolean =>
  mode === CalculationMode.TH_D && usesDhRule(comfort, 'WINDOW_FACTORS_BY_SEASON');
/** Our hypothesis LAMPS_WARM_NEXT_HOUR (AMB-540), in the profile of whichever figure is calculated. */
const lampsWarmNextHour = (bbio?: BbioComparisonProfile, comfort?: DhComparisonProfile, energy?: EnergyComparisonProfile): boolean =>
  usesBbioRule(bbio, 'LAMPS_WARM_NEXT_HOUR') || usesDhRule(comfort, 'LAMPS_WARM_NEXT_HOUR') || usesEnergyRule(energy, 'LAMPS_WARM_NEXT_HOUR');
/** Our hypothesis MEETING_ROOM_AT_500_LUX (AMB-363), in the profile of whichever figure is calculated. */
const keepsMeetingRooms = (bbio?: BbioComparisonProfile, comfort?: DhComparisonProfile, energy?: EnergyComparisonProfile): boolean =>
  usesBbioRule(bbio, 'MEETING_ROOM_AT_500_LUX') || usesDhRule(comfort, 'MEETING_ROOM_AT_500_LUX') || usesEnergyRule(energy, 'MEETING_ROOM_AT_500_LUX');
/** Our hypothesis ROOM_DAYLIGHT_DIVIDED_TWICE (AMB-510), in the profile of whichever figure is calculated. */
const roomDaylightOf = (bbio?: BbioComparisonProfile, comfort?: DhComparisonProfile, energy?: EnergyComparisonProfile): RoomDaylight | undefined =>
  usesBbioRule(bbio, 'ROOM_DAYLIGHT_DIVIDED_TWICE') || usesDhRule(comfort, 'ROOM_DAYLIGHT_DIVIDED_TWICE') || usesEnergyRule(energy, 'ROOM_DAYLIGHT_DIVIDED_TWICE')
    ? 'OWN_HYPOTHESIS:ROOM_DAYLIGHT_DIVIDED_TWICE' : undefined;
/** An automatic Venetian blind, the only kind that the two rules for blinds are about. */
const isAutomaticVenetian = (window: Window): boolean => window.pmType === 'store_venitien' && window.gpmControl === 'auto';

function airHypothesis(bbio: BbioComparisonProfile | undefined, comfort: DhComparisonProfile | undefined): AirBetweenStoreys | undefined {
  return usesBbioRule(bbio, 'AIR_BETWEEN_STOREYS') || usesDhRule(comfort, 'AIR_BETWEEN_STOREYS') ? 'OWN_HYPOTHESIS:AIR_BETWEEN_STOREYS' : undefined;
}

/** What a bay keeps all year. Behind a buffer that is not solarized it receives no sun and has no optical input. */
interface FixedBay {
  readonly context: string;
  readonly surface: FixedSurface;
  readonly uAp: ReturnType<typeof declaredBayUValue> | undefined;
  readonly inSun?: MaskedSurface;
  readonly optics?: { readonly baySolar: ExteriorAirBaySolarProperties; readonly components: SwComponents; readonly protectedComponents?: SwComponents;
    /** Of the bare window outside the adaptive comfort period. Only with WINDOW_FACTORS_BY_SEASON. */
    readonly outsideComfortPeriod?: SwComponents };
}

/** An opaque surface with one of the two ways to declare its exposure. */
interface OpaqueInSun {
  readonly declared: Wall | Roof | Floor;
  readonly context: string;
  readonly declaredEffective: DeclaredEffectiveOpaqueBoundary | undefined;
  readonly physicalSolar: ExteriorOpaqueSolarProperties;
  readonly uKBeta: WattsPerSquareMeterKelvin;
  readonly inSun: MaskedSurface;
}

interface GroupSurfaces {
  readonly windows: readonly Window[];
  readonly opaque: readonly OpaqueInSun[];
  readonly sunToNodes: ReturnType<typeof getSolarDistributionCoefficients>;
}

type NaturalOpeningInputs = ReturnType<ModuleIntegrator['readNaturalOpeningInputs']>;

export class ModuleIntegrator {
  /** REQ-023: hour-independent §5.6 leakage description per group. */
  private infiltrationGeometryByGroup: Map<string, GroupInfiltrationGeometry>;
  private readonly envelopePermeability: EnvelopePermeabilityReport;
  private hasWarnedAboutVentOverrides: boolean = false;
  private hasWarnedAboutInfiltrationMechanicalTerms: boolean = false;
  private surventilationInputsByGroup: ReadonlyMap<ThermalGroup, { traversant: boolean; httf: number }>;
  // Resolved in the constructor, so a malformed declaration fails before the year starts. The building of a run is
  // its own and does not change, so what follows from it alone is worked out once.
  private readonly bareLightTransmissionsByWindow: ReadonlyMap<
    Window,
    IntegratedBareBayLightTransmissions
  >;
  // REQ-024 / REQ-027: transactionally published after a complete successful
  // all-bay solar/GPM pass. Ventilation may consume only the exact same hour.
  private protectedRprotSnapshot: HourlyProtectedRprotSnapshot | undefined;
  private autoGpmSnapshot: HourlyAutoGpmSnapshot | undefined;
  // Annex III GPM: previous-day max operative per group (°C) for summer limb selection
  private prevDayMaxOperativeByGroup: Map<string, number> = new Map();
  private dhPrevDayMaxOperative: { endHour: number; byGroup: ReadonlyMap<string, number> } | undefined;
  // Annex III GPM: previous-hour FINAL operative per group (°C) — θop,fin(h−1)
  // for the automatic matrix's hysteresis columns (Figure 44)
  private prevHourOperativeByGroup: Map<string, number> = new Map();
  // Rouv_θop_man(h−1) per group, and what else the windows of the next hour go by: Figure 62 (REQ-027, §5.13.3.1.1). Instance state:
  // reset with each ModuleIntegrator (one per simulation run).
  private readonly ordinaryThBOpeningHistory = new Map<string, OpeningHistory>();
  /** The same for a zone with a declaration of shared air, whose windows are calculated apart from its leaks. */
  private readonly sharedAirOpeningHistory = new Map<string, OpeningHistory>();
  private lastSingletonOpeningHour: number | undefined;
  private readonly lastSharedZoneOpeningHour = new Map<string, number>();
  // REQ-028: the physical lighting path reads per-group snapshots below.
  // Keep the separate building reporting value for the current hour only.
  private currentDaylightC2?: { hour: number; value: number };
  private readonly shadingByBay = new Map<Window, { active: boolean; hours: number; events: number }>();
  // Zone C2 is reporting only. REQ-028 / §7.1.3.7 heat recovery consumes
  // each group's own daylight state from the same complete hourly pass.
  private daylightC2ByZone: Map<string, number> = new Map();
  private readonly solarizedBufferRuntime: SolarizedBufferRuntime;
  private solarizedBufferForcing: SolarizedBufferForcing | undefined;
  private residentialDaylightSnapshot: { hour: number; c2ByGroup: ReadonlyMap<string, number> } | undefined;
  private roomLightingSnapshot: { hour: number; controlledWPerM2ByGroup: ReadonlyMap<string, number> } | undefined;
  // §7.1.3.5: autonomie counters per group (reporting only)
  private daylightAutonomyByGroup: Map<string, DaylightAutonomyCounters> = new Map();
  // Eq. 210/211: current-hour group bay conductance when at least one bay
  // declares Uap. Kept as integrator state rather than an untyped property on
  // the authored ThermalGroup input.
  private hgesOverrideByGroup: Map<string, WattsPerKelvin> = new Map();
  // The window terms of that sum, for the ledger. The IN_WINDOW boxes in it do not change with the protection.
  private windowConductancesByGroup: Map<string, ReadonlyMap<Window, number>> = new Map();
  // §7.1.3.5: repeated stationary trials of one hour count once.
  private lastAutonomyHour: number | undefined;
  // AMB-043: preserve evidence per run even when warnings are not collected.
  private readonly eq20AssumptionComponents = new Set<string>();

  // What each bay, surface, bridge and group keeps all year, by the declaration that it comes from.
  private readonly fixedBays = new Map<Window, FixedBay>();
  private readonly surfacesInSun = new Map<object, MaskedSurface>();
  private readonly groupSurfaces = new Map<ThermalGroup, GroupSurfaces>();
  private readonly roomLightings = new Map<ThermalGroup, RoomLightingInput>();
  private readonly roomLightingBases = new Map<ThermalGroup, number>();
  private readonly bridgeDescriptions = new Map<LinearThermalBridge, ReturnType<DescribeBridge>>();
  /** Our hypotheses for automatic Venetian blinds. Both are false in the published method. */
  private readonly blindKeepsUValue: boolean;
  private readonly blindAsInBbio: boolean;
  /** Our hypothesis for automatic shutters whose temperature limits are assumed. False in the published method. */
  private readonly assumedShutterLimits: boolean;
  /** AMB-365: walls, roofs and floors get the sun as if no horizon stood before them. Trees are a mask of their own (§3.2.3.15) and stay. */
  private readonly wallsWithoutHorizon: boolean;
  private readonly bridgesUnderFlatSun: boolean;
  private readonly windowFactorsBySeason: boolean;
  /** W of the lamps of each group in this hour and the one before, by hour. Only with LAMPS_WARM_NEXT_HOUR. */
  private readonly lampsOfHours: Map<number, ReadonlyMap<string, Watts>> | undefined;
  private readonly summerSlats = new Map<object, ReturnType<typeof prepareManualVenetianThDOptics>>();
  private readonly slatCoefficients = new Map<object, ReturnType<typeof prepareManualVenetianOptics>>();
  private readonly sunTrackingSlats = new Map<object, ReturnType<typeof prepareSunTrackingOptics>>();
  private bufferedBays: ReadonlyMap<Window, NonSolarizedBufferBayBoundary> | undefined;
  private naturalOpeningInputs: NaturalOpeningInputs | undefined;
  private dhProtectionsChecked = false;

  private preparedOnce<Declared extends object, Prepared>(kept: Map<Declared, Prepared>, declared: Declared, prepare: () => Prepared): Prepared {
    let prepared = kept.get(declared);
    if (prepared === undefined) {
      prepared = prepare();
      kept.set(declared, prepared);
    }
    return prepared;
  }

  private readonly recordBridgeAssumption = (bridgeId: string): void =>
    this.recordEq20Assumption(`Linear bridge ${bridgeId}`);

  /** Beside a solarized buffer a bridge has the factors of the hour, so only a declared bridge keeps its description. */
  private readonly describeBridge = (bridge: LinearThermalBridge): ReturnType<DescribeBridge> =>
    this.solarizedBufferRuntime.ownsInterface(bridge.id) ? describeThermalBridgeRadiation(bridge)
      : this.preparedOnce(this.bridgeDescriptions, bridge, () => describeThermalBridgeRadiation(bridge));

  private recordEq20Assumption(component: string): void {
    const firstUse = this.eq20AssumptionComponents.size === 0;
    this.eq20AssumptionComponents.add(component);
    if (firstUse) logger.warn(EQ20_HEAD_CLEARANCE_WARNING, { buildingId: this.building.id, component });
  }

  getEngineeringAssumptions(): readonly EngineeringAssumptionReport[] {
    const reports: EngineeringAssumptionReport[] = [];
    if (this.eq20AssumptionComponents.size > 0) reports.push({
      id: EQ20_HEAD_CLEARANCE_ASSUMPTION,
      authority: 'ENGINEERING_ASSUMPTION',
      message: EQ20_HEAD_CLEARANCE_WARNING,
      affectedComponents: [...this.eq20AssumptionComponents].sort(),
    });
    if (this.solarizedBufferRuntime.active) {
      const bufferIds = this.solarizedBufferRuntime.prepared.map(buffer => buffer.declaration.id).sort();
      reports.push({
        id: 'AMB-072',
        authority: 'ENGINEERING_ASSUMPTION',
        message: 'The walls of a sunlit unheated space stay as they really were in the evening while people sleep, from 22 to 7 h, and open half while the temperature falls after an hour without anybody. A window behind it loses heat as outdoors while air passes through the open walls. Equations 103 to 105 and the text around them contradict each other here, so this is a reading and not an official correction.',
        affectedComponents: bufferIds,
      }, {
        id: 'AMB-073',
        authority: 'ENGINEERING_ASSUMPTION',
        message: 'Eq108 uses each original interface conductance to weight its linked group’s prior air temperature; Table19 retains the source first-hour air19 operand. The printed total-conductance numerator remains contrary evidence; this is an engineering correction, not an official erratum.',
        affectedComponents: bufferIds,
      });
    }
    return reports;
  }

  private readonly dhCalculationBasis: DhCalculationBasis;
  private readonly keepsMeetingRooms: boolean;
  private readonly roomDaylight: RoomDaylight | undefined;

  getDhCalculationBasis(): DhCalculationBasis {
    return { ...this.dhCalculationBasis };
  }

  constructor(
    private building: Building,
    private climateData: AnnualWeatherData,
    // Structural subset of VentilationConfig (@/core/ventilation/types):
    // only the fields ModuleIntegrator consumes for REQ-009 overrides/warnings
    private ventilationConfig?: { heatRecoveryEfficiency?: number; fanPower?: Watts },
    private mode: CalculationMode = CalculationMode.TH_B,
    comfortProfile?: DhComparisonProfile,
    /** Our own hypotheses for a Bbio comparison. Absent in the published method. */
    private readonly bbioProfile?: BbioComparisonProfile,
    /** Adults per m² of a zone of homes, when the building here has only one of its groups. */
    private readonly adultsOfZonePerM2?: number,
    /** Our own hypotheses for a comparison of the year of the equipment. Absent in the published method. */
    energyProfile?: EnergyComparisonProfile
  ) {
    // REQ-024: a buffer interface can retain EXTERIOR_AIR metadata; actual owner controls this exclusion.
    for (const bay of building.envelope.windows) {
      if (bay.pmType === 'store_venitien' && building.solarizedBuffers?.some(buffer => buffer.interfaceIds.includes(bay.id))) {
        throw new Error(`Manual Venetian ${bay.id}: buffer-facing optics remain separate.`);
      }
    }
    this.solarizedBufferRuntime = new SolarizedBufferRuntime(building, mode === CalculationMode.TH_B ? 'TH_B' : mode === CalculationMode.TH_C ? 'TH_C' : 'TH_D');
    this.dhCalculationBasis = resolveDhCalculationBasis(comfortProfile, building, mode);
    this.keepsMeetingRooms = keepsMeetingRooms(bbioProfile, comfortProfile, energyProfile);
    this.roomDaylight = roomDaylightOf(bbioProfile, comfortProfile, energyProfile);
    // Validate building configuration BEFORE proceeding
    this.surventilationInputsByGroup = this.validateBuilding(building);
    this.bareLightTransmissionsByWindow =
      this.resolveBareLightTransmissionsByWindow(building);
    this.validateRevealNearMasksByWindow(building);
    requireWindowLights(building);

    // Annexe III §1.3.2 / §4.3.3: Th-B is the regulatory SREF boundary.
    if (this.mode === CalculationMode.TH_B) {
      resolveBuildingRegulatoryReferenceSurface(building);
      // REQ-039: explicit office lighting locals are validated after the
      // SREF gate so a mixed-use building reports the canonical AMB-029 error
      // first, and never applied to Cep/DH.
      for (const zone of building.zones) {
        for (const group of zone.groups) {
          this.validateRoomLightingAuthoring(zone, group);
        }
      }
    }

    // Check for required coordinates for solar calculations
    if (!Number.isFinite(building.location.latitude) || !Number.isFinite(building.location.longitude)) {
      throw new Error(
        'Latitude and longitude must be explicit finite numbers for solar calculations. ' +
          'Supply the caller-declared building.location coordinates.'
      );
    }

    // REQ-023: explicit effective Q4 is shared within each zone (Table 21).
    // Prepare the Eq.150/Table29 geometry once; missing active inputs fail
    // before a year starts. Screening remains conventionally Normal.
    if (this.mode === CalculationMode.TH_B) for (const zone of building.zones) {
      if ((zone.usage === UsageType.SINGLE_FAMILY_HOUSE || zone.usage === UsageType.COLLECTIVE_HOUSING) &&
          zone.infiltrationGeometry === undefined) {
        throw new Error(`Zone '${zone.id}': ordinary residential Th-B requires explicit infiltrationGeometry ` +
          '(actual hZone, winterTraversant and the active pressureHeightBand); ceiling height cannot supply h_moy.');
      }
    }
    this.blindKeepsUValue = blindKeepsUValue(bbioProfile, comfortProfile);
    this.blindAsInBbio = usesDhRule(comfortProfile, 'BLIND_AS_IN_BBIO');
    this.bridgesUnderFlatSun = bridgesUnderFlatSun(bbioProfile, energyProfile);
    this.wallsWithoutHorizon = leavesWallsWithoutHorizon(bbioProfile, comfortProfile, energyProfile);
    this.windowFactorsBySeason = takesWindowFactorsBySeason(this.mode, comfortProfile);
    if (lampsWarmNextHour(bbioProfile, comfortProfile, energyProfile)) this.lampsOfHours = new Map();
    this.assumedShutterLimits = takesAssumedShutterLimits(bbioProfile, comfortProfile, energyProfile);
    this.infiltrationGeometryByGroup = prepareInfiltrationGeometry(building, 'average', airHypothesis(bbioProfile, comfortProfile), roofHypothesis(bbioProfile, comfortProfile),
      crossingHypothesis(bbioProfile, comfortProfile));
    const permeabilityOwners = new Set(building.zones.flatMap(zone => zone.groups.map(group => group.id)));
    const unknownPermeabilityOwner = [...building.envelope.walls, ...building.envelope.windows, ...building.envelope.roofs]
      .some(component => !permeabilityOwners.has(component.groupId));
    const permeabilityInputs = building.zones.map(zone => ({
      zoneId: zone.id,
      effectiveQ4PaSurf: building.envelope.q4PaSurf === undefined
        ? zone.effectiveQ4PaSurf : building.envelope.q4PaSurf,
      groups: zone.groups.map(group => {
        const prepared = this.infiltrationGeometryByGroup.get(group.id);
        return { groupId: group.id, permeabilityAreaM2:
          unknownPermeabilityOwner || prepared === undefined || prepared.zoneId !== zone.id ? undefined
            : prepared.surfaces.facadeAreaM2 + prepared.surfaces.roofAreaM2 };
      }),
    }));
    this.envelopePermeability = calculateEnvelopePermeabilityReport(permeabilityInputs);
    if (this.mode === CalculationMode.TH_B) {
      this.envelopePermeability.zoneAreas = this.preparePermeabilityAreaRecaps(permeabilityInputs);
    }
  }

  // Provide previous-day max operative temperatures (°C) per group for GPM limb selection
  public setPrevDayMaxOperative(map: Map<string, number>): void {
    this.prevDayMaxOperativeByGroup = map;
  }

  /** REQ-024: explicit same-hour/group Eq175 history; no missing-map bootstrap. */
  public setDhPrevDayMaxOperative(endHour: number, map: ReadonlyMap<string, number>): void {
    this.dhPrevDayMaxOperative = undefined;
    if (this.mode !== CalculationMode.TH_D || !Number.isSafeInteger(endHour) || endHour < 1 || endHour > 8760) {
      throw new Error('Th-D previous-day operative history requires an endHour within 1..8760.');
    }
    const byGroup = new Map<string, number>();
    for (const [groupId, value] of map) {
      if (!this.building.zones.some(zone => zone.groups.some(group => group.id === groupId)) ||
          !Number.isFinite(value) || value < -50 || value > 100) {
        throw new Error(`Th-D previous-day operative history has invalid group/temperature '${groupId}': ${value}.`);
      }
      byGroup.set(groupId, value);
    }
    this.dhPrevDayMaxOperative = { endHour, byGroup };
  }

  // Provide previous-hour FINAL operative temperatures (°C) per group —
  // θop,fin(h−1) for the automatic GPM matrix (REQ-024, Figure 44)
  public setPrevHourOperative(map: Map<string, number>): void {
    this.prevHourOperativeByGroup = map;
  }

  private requireDhPrevDayMax(hour: number, groupId: string, context: string): number {
    const history = this.dhPrevDayMaxOperative;
    const previousDayMax = history?.byGroup.get(groupId);
    if (history?.endHour !== hour + 1 || previousDayMax === undefined) {
      throw new Error(`${context}: requires same-hour/group Th-D previous-day operative maximum.`);
    }
    return previousDayMax;
  }

  /** AMB-083: the hysteresis branch of each automatic bay after the last calculated hour, by bay ID. */
  public automaticShutterBranches(): Readonly<Record<string, AutoGpmThermalState>> {
    return Object.fromEntries([...this.autoGpmSnapshot?.byBay ?? []].map(([bay, state]) => [bay.id, { ...state }]));
  }

  /** Continues from the branches of a checkpoint whose last hour ended at `endHour`. */
  public restoreAutomaticShutterBranches(endHour: number, branches: Readonly<Record<string, AutoGpmThermalState>>): void {
    const byBay = new Map<Window, AutoGpmThermalState>();
    for (const [id, state] of Object.entries(branches)) {
      const bay = this.building.envelope.windows.find(window => window.id === id);
      if (bay?.gpmControl !== 'auto' || (state?.limb !== 'high' && state?.limb !== 'low') || typeof state.controller !== 'string') {
        throw new Error(`Automatic shutter memory of bay '${id}' does not belong to an automatic bay of this building.`);
      }
      byBay.set(bay, state);
    }
    this.autoGpmSnapshot = { hour: endHour - 1, byBay, previousByBay: new Map() };
  }

  /**
   * Validate building has all required properties for simulation
   * @throws Error with descriptive message if validation fails
   */
  private validateBuilding(building: Building): ReadonlyMap<ThermalGroup, { traversant: boolean; httf: number }> {
    resolveBayOpeningNoiseExposure(building);

    // Table 43 is a whole-building construction boundary: resolve every
    // group's δtrav_surv before any hourly calculation can mutate integrator
    // state. In particular, an invalid later group cannot hide behind a
    // missing temperature or make validation depend on group order.
    const surventilationInputsByGroup = new Map<ThermalGroup, { traversant: boolean; httf: number }>();
    for (const zone of building.zones) {
      for (const group of zone.groups) {
        surventilationInputsByGroup.set(
          group,
          { traversant: resolveSurventilationTraversant(zone.usage, group),
            httf: resolveOpeningStackHeight(zone.usage, group, this.openingRules()) }
        );
      }
    }

    // Check windows have required properties
    const windows = building.envelope.windows;
    const hasWindows = windows.length > 0;

    if (hasWindows) {
      for (const window of windows) {
        validateProtectedPmAirPassageDeclaration(
          window,
          `Building '${building.id}', group '${window.groupId}', bay '${window.id}'`
        );


        if (!window.groupId) {
          throw new Error(
            `Window '${window.id}' requires an explicit thermal groupId for solar gains.`
          );
        }
      }
    }

    // Check zones have correct usage types
    for (const zone of building.zones) {
      if (typeof zone.usage === 'string') {
        throw new Error(
          `Zone has string usage type '${zone.usage}'. ` +
            `This causes incorrect internal gains calculation. ` +
            `Use UsageType enum: UsageType.SINGLE_FAMILY_HOUSE = ${UsageType.SINGLE_FAMILY_HOUSE}`
        );
      }
    }


    return surventilationInputsByGroup;
  }

  /** REQ-101: prepare shared forcing once from the complete previous-group snapshot. */
  public prepareSolarizedBufferHour(hour: number, weather: WeatherHour, groups: readonly SolarizedBufferGroupHour[]): void {
    if (!this.solarizedBufferRuntime.active) return;
    const angles = requireWeatherSolarAngles(weather, `buffer hour ${hour}`);
    const { direct: directLux, diffuse: diffuseLux } = daylightIlluminance(weather, hour);
    const planesByBuffer = new Map<string, readonly SolarizedBufferPlaneHour[]>();
    for (const prepared of this.solarizedBufferRuntime.prepared) {
      const planes = prepared.declaration.planes.map(plane => {
        const context = `Buffer '${prepared.declaration.id}', plane '${plane.id}', hour ${hour}`;
        const { baySolar, bareLight, revealNearMask } = plane.environment;
        const inSun = this.preparedOnce(this.surfacesInSun, plane, () => {
          const solar = requireExteriorAirBaySolarProperties(baySolar, context);
          validateNearMaskBayGeometry(solar.nearMasks, bareLight, revealNearMask, context);
          return prepareMaskedSurface({ inclination: degrees(plane.inclinationDegrees), reveal: revealNearMask,
            surface: { azimuth: plane.azimuthDegrees * Math.PI / 180, tilt: plane.inclinationDegrees * Math.PI / 180 },
            azimuthalMasks: solar.azimuthalMasks, nearMasks: solar.nearMasks,
            onHeadClearance: () => this.recordEq20Assumption(`Buffer plane ${plane.id}`) }, context);
        });
        const factors = maskFactors(inSun, angles, hours(hour), context);
        const irradiance = receivedBehindMasks(weather.directNormalRadiation, weather.diffuseHorizontalRadiation, angles, inSun, factors, context);
        const illuminance = receivedBehindMasks(directLux, diffuseLux, angles, inSun, factors, context);
        return { planeId: plane.id, directWattsPerM2: irradiance.direct, diffuseWattsPerM2: irradiance.diffuse,
          reflectedWattsPerM2: irradiance.reflected, illuminanceLux: illuminance.total };
      });
      planesByBuffer.set(prepared.declaration.id, planes);
    }
    this.solarizedBufferForcing = this.solarizedBufferRuntime.prepareHour({ endHour: hour + 1, legalHour: scenarioTime(hour).hourOfDay,
      exteriorTemperatureC: getRawValue(weather.temperature), localWindMetersPerSecond: CVENT_LOCAL_WIND_CORRECTION * getRawValue(weather.windSpeed), groups, planesByBuffer });
  }
  public commitSolarizedBufferHour(hour: number): void {
    if (!this.solarizedBufferRuntime.active) return;
    if (this.solarizedBufferForcing?.endHour !== hour + 1) throw new Error('Buffer commit requires the same complete physical hour.');
    this.solarizedBufferRuntime.commit(this.solarizedBufferForcing);
  }
  public solarizedBufferCheckpoint(): readonly SolarizedBufferState[] { return this.solarizedBufferRuntime.checkpoint(); }
  public restoreSolarizedBufferCheckpoint(states: readonly SolarizedBufferState[], endHour: number): void { this.solarizedBufferRuntime.restore(states, endHour); }
  public solarizedStartupOperative(groupId: string): number | undefined { return this.solarizedBufferRuntime.startupOperativeForGroup(groupId); }
  public hasSolarizedBuffers(): boolean { return this.solarizedBufferRuntime.active; }
  /** Whether one of them also touches a group of another study (AMB-371). */
  public sharesSolarizedBuffers(): boolean { return this.solarizedBufferRuntime.prepared.some(({ declaration }: { readonly declaration: SolarizedBufferBesideOthers }) => (declaration.beside?.length ?? 0) > 0); }
  public solarizedEnvelopeComponents(groupId: string) {
    return this.solarizedBufferRuntime.groupComponents(groupId, this.solarizedBufferForcing);
  }

  /** Names a bay in the messages about its declaration, which is the same at every hour. */
  private bayContext(window: Window, groupId: string): string {
    return `Building '${this.building.id}', group '${groupId}', bay '${window.id}', ` +
      `mode ${this.mode === CalculationMode.TH_B ? 'Th-B' : this.mode === CalculationMode.TH_D ? 'Th-D' : 'Th-C'}`;
  }

  private resolveBufferedBays(): ReadonlyMap<Window, NonSolarizedBufferBayBoundary> {
    return this.bufferedBays ??= resolveNonSolarizedBufferBays(this.building, this.mode,
      id => this.solarizedBufferRuntime.ownsInterface(id));
  }

  private resolveBareLightTransmissionsByWindow(
    building: Building
  ): ReadonlyMap<Window, IntegratedBareBayLightTransmissions> {
    const resolved = new Map<Window, IntegratedBareBayLightTransmissions>();
    for (const window of building.envelope.windows) {
      try {
        const fixedProjection = validateFixedProjectionOwnership(window, `Window '${window.id}'`);
        if (fixedProjection && this.mode !== CalculationMode.TH_B) {
          throw new Error('Fixed-projection optics currently require Th-B; other modes lack the integrated solar consumer.');
        }
        if (resolveNonSolarizedBufferBay(window) !== undefined) continue;
        if (window.bareLight === undefined) {
          throw new BareBayLightTransmissionInputError('MISSING_INPUT', 'Explicit bareLight source is required for an exterior bay.');
        }
        if (window.bareLight?.kind === 'unavailable') {
          throw new BareBayLightTransmissionInputError(
            'MISSING_INPUT',
            `Bare-baie light source is unavailable: ${window.bareLight.reason}`
          );
        }
        resolved.set(
          window,
          resolveWindowBareLightTransmissions({
            source: window.bareLight,
            revealNearMask: window.revealNearMask,
            nearMasks: window.baySolar?.nearMasks,
            orientation: window.orientation,
            inclination: window.inclination,
          })
        );
      } catch (error) {
        if (error instanceof Error) {
          error.message =
            `Building '${building.id}', group '${window.groupId}', bay '${window.id}' ` +
            `window.bareLight: ` +
            error.message;
        }
        throw error;
      }
    }
    return resolved;
  }

  /** REQ-039: offices and teaching author lighting locals; habitation retains its convention. */
  private validateRoomLightingAuthoring(zone: Zone, group: ThermalGroup): void {
    const context = `group '${group.id}' of zone '${zone.id}'`;
    if (hasRooms(zone.usage)) {
      validateRoomLighting(group.roomLighting, zone.usage, context);
    } else if ((zone.usage === UsageType.SINGLE_FAMILY_HOUSE || zone.usage === UsageType.COLLECTIVE_HOUSING)
      && group.roomLighting !== undefined) {
      throw new Error(`${context}: roomLighting must be omitted for homes; habitation lighting is conventional.`);
    }
  }

  /** REQ-040: nonuniform horizons need an authored azimuth even on a flat surface. */
  private validateHorizonOrientation(orientation: EnvelopeOrientation, masks: readonly AzimuthalMask[], context: string): void {
    validateAzimuthalMasks(masks, context);
    if (orientation === Orientation.HORIZONTAL && masks.some(mask => mask.horizon.some(angle => angle !== mask.horizon[0]))) {
      throw new Error(`${context}: a horizon that is not the same all round counts its sectors from the direction of the surface. Give this flat surface a direction in degrees or a compass point instead of HORIZONTAL (Annexe III p. 233, Note 2).`);
    }
  }

  private validateRevealNearMasksByWindow(building: Building): void {
    for (const window of building.envelope.windows) {
      try {
        if (resolveNonSolarizedBufferBay(window) !== undefined) continue;
        if (window.revealNearMask === undefined || window.bareLight === undefined) {
          throw new Error(`Window '${window.id}' requires explicit revealNearMask and bareLight for an exterior bay.`);
        }
        validateWindowRevealNearMask(
          window.revealNearMask,
          window.inclination,
          `Window '${window.id}'`
        );
        validateWindowRevealAndBareBayGeometry(
          window.revealNearMask,
          window.bareLight,
          `Window '${window.id}'`
        );
        validateEquivalentContourMaskOwnership(window.revealNearMask, window.baySolar?.nearMasks, `Window '${window.id}'`);
      } catch (error) {
        if (error instanceof Error) {
          error.message =
            `Building '${building.id}', group '${window.groupId}', bay '${window.id}' ` +
            `window.revealNearMask: ${error.message}`;
        }
        throw error;
      }
    }
  }

  /** The first hour of a Th-D year refuses a mobile protection that it cannot calculate. */
  private checkDhProtections(): void {
    if (this.dhProtectionsChecked) return;
    for (const window of this.building.envelope.windows) {
      if (window.pmType === undefined && window.hasSecondPM !== true) continue;
      const zone = this.building.zones.find(candidate => candidate.groups.some(group => group.id === window.groupId));
      const context = `Bay '${window.id}': Th-D solar mobile-protection`;
      const venetian = window.pmType === 'store_venitien';
      if (zone === undefined || !(isHome(zone.usage) || hasSummer(zone.usage)) ||
          window.hasSecondPM !== false || !(venetian ? hasVenetianControl(window) : isSupportedShutter(window))) {
        throw new Error(`${context} supports only a shutter, roller blind or Venetian blind of a home, an office or teaching, with a complete control, as PM1, with explicit no PM2.`);
      }
      requireBayOpeningFraction(window.aouvMaxFraction, context);
      validateProtectedPmAirPassageDeclaration(window, context);
      requireDhSwComponents(window.assembledSolarFactors, context);
      if (venetian) {
        this.checkDhVenetian(window, context);
      } else {
        requireDhSwComponents(window.protectedAssembledSolarFactors, `${context} with PM1 in place`);
        if (window.protectedLightTransmission === undefined) throw new Error(`${context} requires explicit integrated protected luminous pair.`);
        resolveNonVenetianProtectedLightTransmissions(window.protectedLightTransmission, context);
      }
      if (window.uValueWithPM === undefined) throw new Error(`${context} requires explicit assembled Uap (uValueWithPM).`);
      declaredBayUValue(window.uValueWithPM, context);
    }
    for (const window of this.resolveBufferedBays().keys()) {
      if (window.pmType !== undefined) throw new Error(`Bay '${window.id}': Th-D manual shutters require exterior-air exposure.`);
    }
    this.dhProtectionsChecked = true;
  }

  private checkDhVenetian(window: Window, context: string): void {
    if (window.inclination !== 90 || window.baySolar?.exposure !== 'EXTERIOR_AIR' || window.nonSolarizedBuffer !== undefined ||
        this.building.solarizedBuffers?.some(buffer => buffer.interfaceIds.includes(window.id))) {
      throw new Error(`${context}: a Venetian blind requires a vertical actual exterior-air bay, excluding buffer interfaces.`);
    }
    if (window.manualVenetianOpticsThD === undefined) throw new Error(`${context} requires separately declared assembled E90° products.`);
    prepareManualVenetianThDOptics(window.manualVenetianOpticsThD);
  }

  /** A protected bay needs a second protection excluded and every value that its closed part uses. */
  private checkProtectedBay(window: Window, buffer: NonSolarizedBufferBayBoundary | undefined, context: string): void {
    if ((this.mode === CalculationMode.TH_B || window.pmType === 'store_venitien') && window.pmType !== undefined) {
      if (window.hasSecondPM !== false) {
        throw new Error(
          `${context}: supported PM1 runtime requires hasSecondPM=false explicitly; ` +
            'PM2 has separate Eq. 234 luminous semantics.'
        );
      }
      if (window.uValueWithPM === undefined) {
        throw new Error(
          `${context}: protected PM1 requires explicit assembled Uap (uValueWithPM) ` +
            'for Eqs. 210 and 222; product/scalar fallbacks are not accepted.'
        );
      }
      if (buffer === undefined && window.pmType !== 'store_venitien' && window.protectedLightTransmission === undefined) {
        throw new Error(
          `${context}: protected PM1 requires explicit integrated Tli_ap/Tlid_ap ` +
            'bay pair, including when the current Rprot is zero.'
        );
      }
      if (window.protectedLightTransmission !== undefined) {
        resolveNonVenetianProtectedLightTransmissions(
          window.protectedLightTransmission,
          `${context} protected luminous pair`
        );
      }
      if (window.pmType === 'store_enroulable' && typeof window.pmStoreIsExterior !== 'boolean') {
        throw new Error(
          `${context}: store enroulable requires explicit Prot_ext (pmStoreIsExterior) ` +
            'for its source-defined wind branch.'
        );
      }
    }
  }

  /** Uap, the U-value of the bay with its protection closed, for the Ftvc and the Hges of Eqs. 210 and 222. */
  private protectedUValue(window: Window) {
    const rawWindowUap = window.uValueWithPM;
    const rawProductUap = (window as WindowWithProduct).product?.uValueWithPM;
    // Validate each authored source before comparing them. Comparing raw
    // values first lets NaN poison the tolerance and silently lose an
    // explicitly invalid product value to a valid window value.
    const windowUap =
      rawWindowUap === undefined
        ? undefined
        : declaredBayUValue(rawWindowUap, `Window ${window.id} window-source Uap`);
    const productUap =
      rawProductUap === undefined
        ? undefined
        : declaredBayUValue(rawProductUap, `Window ${window.id} product-source Uap`);
    if (windowUap !== undefined && productUap !== undefined) {
      const sourceTolerance =
        Number.EPSILON * Math.max(1, Math.abs(windowUap), Math.abs(productUap));
      if (Math.abs(windowUap - productUap) > sourceTolerance) {
        throw new Error(
          `Window ${window.id} declares conflicting assembled Uap values: ` +
            `window=${windowUap}, product=${productUap}. Keep one authoritative value.`
        );
      }
    }
    return windowUap !== undefined ? windowUap : productUap;
  }

  private fixedBay(window: Window, groupId: string, buffer: NonSolarizedBufferBayBoundary | undefined): FixedBay {
    return this.preparedOnce(this.fixedBays, window, () => {
      const context = this.bayContext(window, groupId);
      this.checkProtectedBay(window, buffer, context);
      const surface = fixedSurface({ azimuth: (this.orientationToAzimuth(window.orientation) * Math.PI) / 180, tilt: (window.inclination * Math.PI) / 180 });
      const bay = { context, surface, uAp: this.protectedUValue(window) };
      if (buffer !== undefined) return bay;
      if (window.revealNearMask === undefined || window.bareLight === undefined) {
        throw new Error(`${context}: exterior bay requires revealNearMask and bareLight.`);
      }
      // REQ-040: the same source mask acts on both shortwave streams.
      const baySolar = requireExteriorAirBaySolarProperties(window.baySolar, context), { azimuthalMasks, nearMasks } = baySolar;
      this.validateHorizonOrientation(window.orientation, azimuthalMasks, `Window '${window.id}'`);
      validateNearMaskBayGeometry(nearMasks, window.bareLight, window.revealNearMask, context);
      // REQ-060: Th-C consumes explicit c-condition products, like Th-B (Eq223).
      const factorsOf = this.mode === CalculationMode.TH_D ? requireDhSwComponents : requireBbioSwComponents;
      return { ...bay,
        inSun: prepareMaskedSurface({ surface, inclination: window.inclination, reveal: window.revealNearMask, azimuthalMasks, nearMasks,
          onHeadClearance: () => this.recordEq20Assumption(`Bay ${window.id}`) }, context),
        optics: { baySolar, components: factorsOf(window.assembledSolarFactors, context),
          ...(this.windowFactorsBySeason ? { outsideComfortPeriod: requireBbioSwComponents(window.assembledSolarFactors, context) } : {}),
          ...(window.pmType === undefined || window.pmType === 'store_venitien' ? {}
            : { protectedComponents: factorsOf(window.protectedAssembledSolarFactors, `${context} with PM1 in place`) }) } };
    });
  }

  private surfacesOf(group: ThermalGroup): GroupSurfaces {
    return this.preparedOnce(this.groupSurfaces, group, () => {
      const { windows, walls, roofs, floors } = this.building.envelope;
      const own = <Surface extends { groupId: string }>(surfaces: readonly Surface[]) => surfaces.filter(surface => surface.groupId === group.id);
      return {
        windows: own(windows),
        // The kind fixes Incl_k for the §5.17.3.4 U_k,β of Eq. 297 (REQ-038), so it is never inferred from optional keys.
        opaque: [
          ...own(walls).map(wall => this.opaqueInSun(wall, 'Wall')),
          ...own(roofs).map(roof => this.opaqueInSun(roof, 'Roof')),
          ...own(floors).filter(floor => floor.declaredEffectiveBoundary !== undefined).map(floor => this.opaqueInSun(floor, 'Floor'))
        ].filter(surface => surface !== undefined),
        // REQ-018: Eqs. 346, 351 and 352. Abaies takes the bays of this group only (Annexe III §5.21 Tableau 52).
        sunToNodes: getSolarDistributionCoefficients(this.building, group)
      };
    });
  }

  /**
   * An opaque surface that the sun and the sky can reach. The colour class and the exposure must be declared: a missing one
   * fails at the first hour, even at night. A surface that is explicitly not exposed takes no part in the hours.
   */
  private opaqueInSun(declared: Wall | Roof | Floor, kind: OpaqueSurfaceKind): OpaqueInSun | undefined {
    const context = `${kind} ${declared.id}`;
    const authoredSolar = 'opaqueSolar' in declared ? declared.opaqueSolar : undefined;
    const declaredEffective = resolveDeclaredEffectiveOpaqueBoundary({
      declaredEffectiveBoundary: declared.declaredEffectiveBoundary,
      opaqueSolar: authoredSolar,
      bFactor: declared.bFactor,
      atticBFactor: 'atticBFactor' in declared ? declared.atticBFactor : undefined,
      context,
    });
    // Eq. 297 « Qer* · U_k_β / h_e » consumes the §5.17.3.4 U_k,β, the same
    // value Eq. 295 uses (REQ-038); Formula 259 keeps the declared
    // Th-Bat U_p (Annexe IV §4.3.1.3.1 « déterminée selon le §4.3.1.2 »).
    const uKBeta = wattsPerSquareMeterKelvin(opaqueUValueAtRealInclination(declared, kind));
    if (declaredEffective === undefined) {
      if (this.solarizedBufferRuntime.ownsInterface(declared.id)) {
        throw new Error(`${context}: solarized opaque interfaces require explicit Table48 declared-effective physical factors.`);
      }
      if (authoredSolar === undefined) {
        throw new Error(
          `${context} requires an explicit opaqueSolar exposure declaration for REQ-032. ` +
            `Exterior surfaces need either Table 48 declared factors or a Table 66 color class, plus b_solaire; ` +
            `non-exposed surfaces need an explicit reason.`
        );
      }
      if (authoredSolar.exposure === 'NOT_EXPOSED') {
        calculateOpaqueSurfaceColdSkyGain({ area: declared.area, uKBeta, coldSkyFluxDensity: wattsPerSquareMeter(0), exposure: authoredSolar, context });
        return undefined;
      }
      if ('isInterior' in declared && declared.isInterior) {
        throw new Error(`${context} cannot be both isInterior and opaqueSolar.exposure='EXTERIOR'.`);
      }
      if ('underAttic' in declared && declared.underAttic) {
        throw new Error(`${context} cannot be both underAttic and opaqueSolar.exposure='EXTERIOR'.`);
      }
    }
    if (declared.orientation === undefined) {
      throw new Error(`${context} requires a valid orientation for opaque-surface solar gains.`);
    }
    const solar = declaredEffective ?? authoredSolar as ExteriorOpaqueSolarProperties;
    this.validateHorizonOrientation(declared.orientation, solar.azimuthalMasks, context);
    const tilt = ('inclination' in declared && kind !== 'Floor' ? declared.inclination : 180) * Math.PI / 180;
    return { declared, context, declaredEffective, physicalSolar: authoredSolar as ExteriorOpaqueSolarProperties, uKBeta,
      inSun: prepareMaskedSurface({ surface: { azimuth: (this.orientationToAzimuth(declared.orientation) * Math.PI) / 180, tilt },
        inclination: degrees(tilt * 180 / Math.PI),
        azimuthalMasks: this.wallsWithoutHorizon ? solar.azimuthalMasks.filter(({ kind }) => kind === 'deciduous') : solar.azimuthalMasks, nearMasks: solar.nearMasks,
        onHeadClearance: () => this.recordEq20Assumption(context) }, context) };
  }

  /**
   * Calculate all solar gains for current hour
   *
   * @param seasons Group-scoped or explicitly uniform Saison_GPM (Annexe III §5.9.3.2.6) mapped from the
   *   season-determination sheet by the caller. REQUIRED when any window
   *   declares a protection mobile (pmType) — the GPM matrices are selected
   *   by season. Callers without shaded windows may omit it.
   */
  calculateSolarGains(
    hour: number,
    weather: WeatherHour,
    seasons?: SaisonGpm | ReadonlyMap<string, SaisonGpm>,
    dhClimate?: DhAdaptiveComfortHour,
    diagnostics?: { readonly baySolarTrace?: boolean; readonly observeBays?: boolean }
  ): IntegratedSolarGains {
    // Rprot is hour-keyed and therefore cannot survive a failed attempt for a
    // different hour. Hges, by contrast, is replaced only at the atomic commit
    // below so a failed recomputation cannot expose a partially built map.
    this.protectedRprotSnapshot = undefined;
    const autoSnapshot = this.autoGpmSnapshot;
    const previousAutoByBay: ReadonlyMap<Window, AutoGpmThermalState> =
      autoSnapshot?.hour === hour - 1 ? autoSnapshot.byBay
        : autoSnapshot?.hour === hour ? autoSnapshot.previousByBay
          : new Map();
    const pendingAutoByBay = new Map<Window, AutoGpmThermalState>();
    this.currentDaylightC2 = undefined;
    this.daylightC2ByZone = new Map();
    this.residentialDaylightSnapshot = undefined;
    this.roomLightingSnapshot = undefined;
    // Diagnostic scope is explicit: no fabricated operands for other modes/controllers/buffers.
    // Disabled tracing allocates neither the array nor any per-bay trace objects.
    const baySolarTrace: BbioBaySolarTrace[] | undefined = diagnostics?.baySolarTrace === true ? [] : undefined;
    if (baySolarTrace !== undefined && (
      this.mode !== CalculationMode.TH_B ||
      this.building.zones.some(zone => zone.usage !== UsageType.SINGLE_FAMILY_HOUSE) ||
      this.building.envelope.windows.some(window =>
        window.nonSolarizedBuffer !== undefined || window.pmType !== 'volet' ||
        window.gpmControl !== 'manual' || typeof window.pmMotorized !== 'boolean' ||
        window.hasSecondPM !== false || window.baySolar?.exposure !== 'EXTERIOR_AIR')
    )) {
      throw new Error('Bay solar trace supports only Th-B single-family exterior manual PM1 volets with explicit motorization and PM2 absence.');
    }
    // DH consumers must not recover a prior-hour/failed-retry conductance.
    if (this.mode === CalculationMode.TH_D) this.hgesOverrideByGroup = new Map();
    // REQ-046: use the climate producer's actual UTC-day adaptive flag,
    // never Th-B season authorization or a guessed calendar interval.
    if (this.mode === CalculationMode.TH_D) {
      if (!Number.isInteger(hour) || hour < 0 || hour >= 8760 ||
          dhClimate?.endHour !== hour + 1 || typeof dhClimate.adaptiveComfortPeriod !== 'boolean') {
        throw new Error(`Th-D solar hour ${hour} requires a same-hour DH adaptive-comfort climate record.`);
      }
      this.checkDhProtections();
    } else if (dhClimate !== undefined) {
      throw new Error('DH adaptive-comfort climate is only valid for a Th-D solar calculation.');
    }
    const bufferedBays = this.resolveBufferedBays();
    const pendingResidentialDaylight = new Map<string, number>();
    const pendingRoomLighting = new Map<string, number>();

    // REQ-034: validate the official Gamma/Psi carrier before publishing any
    // hourly state. The returned immutable pair is the only solar geometry
    // consumed by the regulatory annual surface path below.
    const weatherSolarAngles = requireWeatherSolarAngles(weather, `at hour ${hour}`);
    const bridgeArguments = [
      this.building.envelope.linearThermalBridges.map(bridge => {
        const buffer = this.solarizedBufferRuntime.resultForInterface(bridge.id, hour + 1);
        if (buffer === undefined) return bridge;
        if (bridge.radiation?.mode !== 'DETAILED') throw new Error(`Solarized bridge '${bridge.id}' requires actual detailed receiving geometry.`);
        const actual = bridge.radiation;
        if (actual.throughSoil !== undefined) throw new Error(`Solarized bridge '${bridge.id}' cannot simultaneously represent an exterior receiving soil surface.`);
        const geometry = { mode: 'DETAILED' as const, annexAzimuth: actual.annexAzimuth, inclination: actual.inclination, masks: actual.masks,
          exposure: { kind: 'SOLARIZED_BUFFER' as const, bufferId: buffer.bufferId, bSolar: buffer.solarFactor } };
        if (actual.planarSurface !== undefined) return { ...bridge, bFactor: buffer.thermalFactor, radiation: { ...geometry, planarSurface: actual.planarSurface } };
        if (actual.sfC === undefined) throw new Error(`Solarized bridge '${bridge.id}' requires its actual declared or planar source factor.`);
        return { ...bridge, bFactor: buffer.thermalFactor, radiation: { ...geometry, sfC: actual.sfC, ...(actual.sfE === undefined ? {} : { sfE: actual.sfE }) } };
      }),
      new Set(this.building.zones.flatMap((zone) => zone.groups.map((group) => group.id))),
      weather,
      weatherSolarAngles,
      hours(hour),
    ] as const;
    const bridgeRadiationByGroup = this.mode === CalculationMode.TH_D
      ? calculateDhThermalBridgeRadiationByGroup(
          ...bridgeArguments, dhClimate!.adaptiveComfortPeriod, this.recordBridgeAssumption,
          this.dhCalculationBasis.kind === 'OWN_HYPOTHESES' &&
          usesDhRule(this.dhCalculationBasis.profile, 'BRIDGE_HORIZONTAL_SUN')
            ? 'OWN_HYPOTHESIS:BRIDGE_SUN' : undefined,
          this.describeBridge
        )
      : calculateThermalBridgeRadiationByGroup(...bridgeArguments, this.recordBridgeAssumption,
          this.bridgesUnderFlatSun ? 'OWN_HYPOTHESIS:BRIDGE_SUN' : undefined, this.describeBridge);

    // WeatherData requires both radiation fields. Validate them before any
    // consumer (including the daylight derivation) so a malformed record
    // cannot become an implicit zero-radiation hour.
    const directRadiation = weather.directNormalRadiation;
    const diffuseRadiation = weather.diffuseHorizontalRadiation;
    if (!Number.isFinite(directRadiation) || directRadiation < 0) {
      throw new Error(`Invalid direct radiation at hour ${hour}: ${String(directRadiation)}`);
    }
    if (!Number.isFinite(diffuseRadiation) || diffuseRadiation < 0) {
      throw new Error(`Invalid diffuse radiation at hour ${hour}: ${String(diffuseRadiation)}`);
    }

    const pendingProtectedRprot = new Map<Window, { readonly groupId: string; readonly rprot: number }>();
    const pendingHgesOverrideByGroup = new Map<string, WattsPerKelvin>();
    const pendingWindowConductances = new Map<string, ReadonlyMap<Window, number>>();
    // §4.1.3.1 / REQ-037: scenario lookups (GPM i_occ, Iecl) read the
    // LEGAL-time coordinate; the solar/weather chain below stays on the UTC
    // iteration `hour`.
    const { dayOfYear, hourOfDay } = scenarioTime(hour);

    const solarGainsByGroup = new Map<string, SolarGainResult>();
    // Accumulate building-level solar gains using branded units internally
    let totalSolarRaw = 0; // W (Fs1 + raw opaque Eq. 289 + bridge Eq. 300 solar)

    // ------------------------------------------------------------------
    // REQ-028: natural-illuminance inputs EDn/Edi for the luminous chain.
    // Prefer the weather record's explicit fields (the CSV loader derives
    // them at load time); otherwise apply the SAME §3.1.3.5 derivation
    // inline (the RE2020 files carry no illuminance columns, so both paths
    // are the identical spec calculation — see AMB-027 for the γ unit).
    // ------------------------------------------------------------------
    const { direct: eDnLux, diffuse: eDiLux } = daylightIlluminance(weather, hour);
    // REQ-028: building-level area-weighted CTRLecl_einat accumulator
    let daylightC2Num = 0; // Σ C2·A_gr over residential groups
    let daylightC2Den = 0; // Σ A_gr over residential groups
    // §7.1.3.5: count each hour at most once (init/stabilization re-runs
    // of the same hour must not inflate the counters)
    const countAutonomyThisCall = this.lastAutonomyHour !== hour;
    this.lastAutonomyHour = hour;

    // Process each thermal group
    for (const zone of this.building.zones) {
      // Zone-level reporting aggregate; never redistributed as group heat.
      let zoneC2Num = 0;
      let zoneC2Den = 0;
      for (const group of zone.groups) {
        let groupSolarGainFs1 = 0; // W
        let groupOpaqueSolarGain = 0; // W, raw Eq. 289
        let groupOpaqueColdSkyGain = 0; // W, signed Eq. 285 sum of Eq. 297
        let groupFs2 = 0; // W
        let groupFs3 = 0; // W
        let groupGlazingArea = 0; // m²
        let groupFtvc = 0; // W
        // REQ-028: luminous fluxes FIt1/FIt2/FIt3 (lumen) accumulated over
        // the group's baies (Tableau 76 architecture: baies compute fluxes,
        // éclairage consumes them), by Type_baie. It is 2 (VN) for every
        // baie but those of a sports hall (AMB-501).
        const lightFluxes = noFluxes();

        // Get windows for this group from building envelope
        const { windows: groupWindows, opaque: groupOpaqueSurfaces, sunToNodes } = this.surfacesOf(group);
        const bays: PendingBay[] | undefined = diagnostics?.observeBays === true ? [] : undefined;

        // Calculate gains for each window in the group
        // IN_WINDOW roller-shutter boxes contribute Uc*Ac to the bay path
        // independently of the protection state. Seed the override with the
        // same source-shaped terms used by the annual adapter so activating
        // Uap on any window cannot make them disappear.
        let groupHgesOverride = buildGroupInWindowVRBoxTransmission(
          this.solarizedBufferRuntime.projectEnvelope(this.solarizedBufferForcing),
          group.id
        ).reduce(
          (sum, component) => sum + getRawValue(calculateBayTransmission(component)),
          0
        );
        const windowConductances = new Map<Window, number>();
        let groupHasUap = false; // Override only attached when a window declares uValueWithPM
        for (const window of groupWindows) {
          const buffer = bufferedBays.get(window);
          const bay = this.fixedBay(window, group.id, buffer);
          const bayContext = bay.context;
          const thBSolarContext = `${bayContext}, hour ${hour}`;
          const solarizedBuffer = this.solarizedBufferRuntime.resultForInterface(window.id, hour + 1);
          let irradiance: SurfaceIrradiance;
          let illuminance: SurfaceIrradiance;
          if (bay.inSun === undefined) {
            // ✅ Eqs.112/113: incident streams after the non-solarized buffer.
            // No exterior mask or optical input is fabricated for this zero branch.
            irradiance = { direct: 0, diffuse: 0, reflected: 0, total: 0 };
            illuminance = { direct: 0, diffuse: 0, reflected: 0, total: 0 };
          } else {
            // REQ-028 / REQ-033 / REQ-034 / REQ-040: Eqs. 12–25 with the official Gamma/Psi pair. The irradiance feeds
            // the gains; the illuminance feeds the shading law (Etp**) and the luminous fluxes FIt1/2/3 of the Einat chain.
            const factors = maskFactors(bay.inSun, weatherSolarAngles, hours(hour), thBSolarContext);
            irradiance = receivedBehindMasks(directRadiation, diffuseRadiation, weatherSolarAngles, bay.inSun, factors, thBSolarContext);
            illuminance = receivedBehindMasks(eDnLux, eDiLux, weatherSolarAngles, bay.inSun, factors, thBSolarContext);
            if (solarizedBuffer !== undefined) {
              irradiance = { direct: irradiance.direct * solarizedBuffer.solarFactor, diffuse: irradiance.diffuse * solarizedBuffer.solarFactor,
                reflected: irradiance.reflected * solarizedBuffer.solarFactor, total: irradiance.total * solarizedBuffer.solarFactor };
              illuminance = { direct: illuminance.direct * solarizedBuffer.lightFactor, diffuse: illuminance.diffuse * solarizedBuffer.lightFactor,
                reflected: illuminance.reflected * solarizedBuffer.lightFactor, total: illuminance.total * solarizedBuffer.lightFactor };
            }
          }
          let venetianOptics: ReturnType<typeof resolveManualVenetianOptics> | undefined;
          if (window.pmType === 'store_venitien') {
            if (!hasVenetianControl(window) || window.hasSecondPM !== false || window.inclination !== 90) {
              throw new Error(`${thBSolarContext}: a Venetian blind requires a complete control (by hand, or automatic with its clock and the limits that Table 33 gives no value for), explicit PM2=false and a vertical bay.`);
            }
            if (window.baySolar?.exposure !== 'EXTERIOR_AIR' || window.nonSolarizedBuffer !== undefined ||
                this.building.solarizedBuffers?.some(buffer => buffer.interfaceIds.includes(window.id))) {
              throw new Error(`${thBSolarContext}: manual Venetian requires an actual exterior-air bay; buffer-facing optics remain separate.`);
            }
            if (window.protectedAssembledSolarFactors !== undefined || window.protectedLightTransmission !== undefined) {
              throw new Error(`${thBSolarContext}: Venetian products cannot coexist with non-Venetian protected scalar factors.`);
            }
            let contourIntegration: 'INCLUDED' | 'SEPARATE_HOURLY';
            const asInBbio = this.blindAsInBbio && isAutomaticVenetian(window);
            if (this.mode === CalculationMode.TH_D && !asInBbio) {
              if (window.manualVenetianOpticsThD === undefined) throw new Error(`${thBSolarContext}: manual Venetian requires separately declared E90° products.`);
              const summer = window.manualVenetianOpticsThD;
              venetianOptics = this.preparedOnce(this.summerSlats, summer, () => prepareManualVenetianThDOptics(summer));
              contourIntegration = window.manualVenetianOpticsThD.contourIntegration;
            } else {
              const modeProducts = this.mode === CalculationMode.TH_B ? window.manualVenetianOptics : window.manualVenetianOpticsThC;
              if (modeProducts === undefined) throw new Error(`${thBSolarContext}: manual Venetian requires complete directional solar/luminous products declared for this mode.`);
              contourIntegration = modeProducts.contourIntegration;
              const bayAzimuth = bay.surface.annexAzimuth;
              if (modeProducts.kind === 'SUN_TRACKING_BAY') {
                if (window.gpmControl !== 'auto') throw new Error(`${thBSolarContext}: slats that follow the sun belong to an automatic Venetian blind (p. 234).`);
                venetianOptics = resolveSunTrackingOptics(this.preparedOnce(this.sunTrackingSlats, modeProducts, () => prepareSunTrackingOptics(modeProducts)),
                  slatProfileDegrees(weatherSolarAngles.gamma, weatherSolarAngles.psi, bayAzimuth));
              } else {
                // ✅ Eqs12–16: inactive direct streams have no angular contribution.
                const profile = irradiance.direct > 0 || illuminance.direct > 0
                  ? manualVenetianProfileDegrees(weatherSolarAngles.gamma, weatherSolarAngles.psi, bayAzimuth) : 0;
                venetianOptics = resolveManualVenetianOptics(
                  this.preparedOnce(this.slatCoefficients, modeProducts, () => prepareManualVenetianOptics(modeProducts)), profile);
              }
            }
            if (contourIntegration === 'INCLUDED' &&
                (window.revealNearMask?.kind !== 'none' || window.baySolar?.nearMasks.some(mask => mask.depth > 0))) {
              throw new Error(`${thBSolarContext}: included Venetian contour cannot be applied again by a contiguous reveal or contour-inclusive equivalent mask.`);
            }
          } else if (window.manualVenetianOptics !== undefined || window.manualVenetianOpticsThC !== undefined || window.manualVenetianOpticsThD !== undefined) {
            throw new Error(`${thBSolarContext}: manualVenetianOptics belongs only to a Venetian bay.`);
          }

          // Calculate window solar gains
          // ----------------------------------------------------------------
          // REQ-024: Movable solar protections (GPM) — Annexe III §5.9.
          // Th-B PM1 requires explicit protected Sw and luminous inputs.
          // All three modes use this control to publish per-bay state for Eq. 239.
          // ----------------------------------------------------------------
          const product = (window as WindowWithProduct).product;
          if (product !== undefined && hour === 0) {
            if (product === null || typeof product !== 'object') throw new Error(`${thBSolarContext}: invalid product declaration.`);
            const errors = validateProductWindowData(product);
            if (errors.length) throw new Error(`${thBSolarContext}: ${errors.join(', ')}`);
          }

          let rprot = 0; // Aggregated Rprot,b; 0 = no protection mobile declared
          // REQ-028: Rprot2,b — 2nd (anti-glare) protection closure over the
          // unshaded part of PM1, luminous-only (§5.9.3.5); 0 when absent.
          let rprot2Lum = 0;
          // Automatic-management shares for the Hges Eq. 211 split (manual
          // management and unshaded windows leave this undefined and use the
          // aggregate-Rprot Eq. 210 path).
          let autoGpmShares: { partGpm: number; derogShare: number; autoShare: number } | undefined;
          let tracedController: BbioBaySolarTrace['controller'] | undefined;
          if (window.pmType !== undefined) {
            if (window.gpmControl !== 'manual' && window.gpmControl !== 'auto') {
              throw new Error(
                `Window ${window.id}: pmType='${window.pmType}' requires gpmControl ` +
                  `('manual' or 'auto') — Type-GPM is a required Annexe III input (§5.9.2).`
              );
            }
            if (window.gpmControl === 'manual' && window.pmType !== 'store_venitien' && window.pmMotorized === undefined) {
              throw new Error(
                `Window ${window.id}: manual gpmControl requires pmMotorized — the manual ` +
                  `matrices differ between motorized and non-motorized management ` +
                  `(Annexe III §5.9.3.2.5).`
              );
            }
            if (window.gpmControl === 'auto' && window.gpmClockType === undefined) {
              throw new Error(
                `Window ${window.id}: automatic gpmControl requires gpmClockType ` +
                  `(Type_horl, §5.9.2: 0 = no day/night distinction, 1 = crepuscular ` +
                  `clock) — it has no conventional value.`
              );
            }
            if (window.gpmControl === 'auto' && (
              window.gpmAutoController === undefined || (window.pmType !== 'store_venitien' && typeof window.pmDetecPres !== 'boolean') ||
              typeof window.hasSecondPM !== 'boolean'
            )) {
              throw new Error(`${thBSolarContext}: automatic management requires authored gpmAutoController thresholds and explicit pmDetecPres/hasSecondPM; Table 33 supplies no device defaults.`);
            }
            // Refuses a use whose family of tables (Figures 34 to 47) is not transcribed.
            blindFamilyOf(zone.usage);
            // §5.9.2 consumes Saison^gr. A scalar is an explicit uniform
            // standalone-call input; the annual driver supplies a group map.
            const saisonGpm = typeof seasons === 'string' ? seasons : seasons?.get(group.id);
            if (saisonGpm === undefined) {
              throw new Error(
                `calculateSolarGains: saisonGpm for group ${group.id} is required when windows declare ` +
                  `protections mobiles — map it from the season-determination sheet ` +
                  `with saisonGpmFromSeasonType() (Annexe III §5.9.3.2.6).`
              );
            }
            // Etp* per Eq. (12)–(16) on this bay (computed above for the
            // Einat chain); Etp** = becl,b × Etp* (Eq. 176).
            const etpLux = buffer === undefined ? BECL_B_NO_BUFFER_SPACE * illuminance.total : buffer.bEcl;

            const ioccGpm: IoccGpm = occupancyForShutters(zone.usage, dayOfYear, hourOfDay);

            // Pocc[z] / Pderog[z] per Figure 34 (REQ-024); unknown usage fails fast
            const figure34 = figure34UsageParameters(zone.usage);
            const poccZ = figure34.pocc;

            // Vvent,c = Cvent × Vent (§3.2.3.8, Cvent = 0.9 conventional)
            const vventC = CVENT_LOCAL_WIND_CORRECTION * getRawValue(weather.windSpeed);

            let jour: boolean;
            if (this.mode === CalculationMode.TH_D && window.gpmControl === 'manual') {
              let gpm: ManualGpmResult;
              if (window.pmType === 'store_venitien') {
                // ✅ Eq205/Table34 uses the actual D adaptive flag, no Type-PM3 hot gate.
                gpm = computeManualRprot({ pmType: 'store_venitien', mode: CalculationMode.TH_D,
                  usage: zone.usage as UsageWithBlinds,
                  hasSecondPM: false, etpLux, ioccGpm, saisonGpm,
                  adaptiveComfortPeriod: dhClimate!.adaptiveComfortPeriod,
                  windSpeedMs: vventC, storeIsExterior: window.pmStoreIsExterior });
              } else {
                const previousDayMax = this.requireDhPrevDayMax(hour, group.id, thBSolarContext);
                gpm = computeDhManualShutterRprot({
                  mode: SimulationMode.TH_D, usage: zone.usage as UsageWithBlinds,
                  pmType: window.pmType, gpmControl: 'manual', pmMotorized: window.pmMotorized!, hasSecondPM: false,
                  storeIsExterior: window.pmStoreIsExterior, windSpeedMs: vventC,
                  etpLux, ioccGpm, saisonGpm,
                  adaptiveComfortPeriod: dhClimate!.adaptiveComfortPeriod,
                  previousDayMaxOperativeC: celsius(previousDayMax) });
              }
              rprot = gpm.rprot;
              jour = gpm.jour;
            } else if (window.gpmControl === 'auto') {
              // REQ-024 §5.9.3.4.1.1/§5.9.3.4.2.1: automatic management.
              // Pderog[z] per Figure 34; Table 33 controller settings are
              // explicitly authored. Figure 31 history is per bay, not group.
              const pderogZ = figure34.pderog;
              let gpm: AutoGpmResult;
              try {
                gpm = window.pmType === 'store_venitien' ? { ...computeAutoVenetianRprot({
                  usage: zone.usage,
                  typeHorl: window.gpmClockType!, daySchedule: window.gpmDaySchedule, legalHour: hourOfDay,
                  etpLux, ioccZone: ioccGpm === 1, saisonGpm, storeIsExterior: window.pmStoreIsExterior!, windSpeedMs: vventC, poccZ, pderogZ,
                  eclimAutoLux: window.gpmAutoController!.eclimAutoLux, vventlimAutoMs: window.gpmAutoController!.vventlimAutoMs,
                  ...(this.mode === CalculationMode.TH_D && !this.blindAsInBbio ? { adaptiveComfortPeriod: dhClimate!.adaptiveComfortPeriod } : {}),
                }), thermalState: undefined } : computeAutoRprot({
                  pmType: window.pmType, usage: zone.usage,
                  detecPres: window.pmDetecPres!,
                  hasSecondPM: window.hasSecondPM!,
                  typeHorl: window.gpmClockType!,
                  daySchedule: window.gpmDaySchedule,
                  // REQ-037: legal time at the start of the step. The clock itself takes the end (AMB-158).
                  legalHour: hourOfDay,
                  etpLux,
                  // iocc_zone: occupied ⇔ i_occ_gpm = 1 (day/night inoccupation
                  // and vacations are both "inoccupation" for the auto matrix)
                  ioccZone: ioccGpm === 1,
                  saisonGpm,
                  // Table33 Jour_année is the climate day (Table1/§3.1.3),
                  // distinct from the legal scenario date used for occupancy.
                  prevDayMaxOperativeC: Math.floor(hour / 24) === 0
                    ? GPM_FIRST_DAY_PREVIOUS_MAX_C
                    : this.mode === CalculationMode.TH_D ? this.requireDhPrevDayMax(hour, group.id, thBSolarContext)
                      : this.prevDayMaxOperativeByGroup.get(group.id),
                  startsYear: hour === 0,
                  ...(this.mode === CalculationMode.TH_D ? { adaptiveComfortPeriod: dhClimate!.adaptiveComfortPeriod } : {}),
                  prevHourOperativeC: this.prevHourOperativeByGroup.get(group.id),
                  windSpeedMs: vventC,
                  storeIsExterior: window.pmStoreIsExterior,
                  poccZ,
                  pderogZ,
                  eclimAutoLux: window.gpmAutoController!.eclimAutoLux,
                  ...shutterTemperatures(window.gpmAutoController!, this.assumedShutterLimits),
                  vventlimAutoMs: window.gpmAutoController!.vventlimAutoMs,
                  previousThermalState: previousAutoByBay.get(window),
                });
              } catch (error) {
                throw Object.assign(new Error(
                  `Window ${window.id}, group ${group.id}, hour ${hour}: ` +
                    (error instanceof Error ? error.message : String(error))
                ), { cause: error });
              }
              if (gpm.thermalState !== undefined) pendingAutoByBay.set(window, gpm.thermalState);
              rprot = gpm.rprot;
              // The second protection belongs to the share of people (Eq. 234), who go by the light (AMB-219).
              jour = gpm.derogationJour;
              autoGpmShares = {
                partGpm: gpm.partGpm,
                derogShare: gpm.rprotDerogationShare,
                autoShare: gpm.rprotAutoShare,
              };
            } else {
              const gpm = window.pmType === 'store_venitien' ? computeManualRprot({
                pmType: 'store_venitien', mode: this.mode as CalculationMode.TH_B | CalculationMode.TH_C,
                usage: zone.usage as UsageWithBlinds,
                hasSecondPM: false, etpLux, ioccGpm, saisonGpm,
                windSpeedMs: vventC, storeIsExterior: window.pmStoreIsExterior,
              }) : computeManualRprot({
                pmType: window.pmType, usage: zone.usage,
                motorized: window.pmMotorized!,
                hasSecondPM: window.hasSecondPM === true,
                etpLux,
                ioccGpm,
                saisonGpm,
                prevDayMaxOperativeC: this.prevDayMaxOperativeByGroup.get(group.id),
                windSpeedMs: vventC,
                storeIsExterior: window.pmStoreIsExterior,
                poccZ,
              });
              rprot = gpm.rprot;
              jour = gpm.jour;
              if (baySolarTrace !== undefined) {
                tracedController = {
                  etpLux, ioccGpm, saisonGpm,
                  prevDayMaxOperativeC: this.prevDayMaxOperativeByGroup.get(group.id),
                  motorized: window.pmMotorized!, hasSecondPM: false, poccZ,
                  jour: gpm.jour, partGpm: gpm.partGpm,
                  rprotOccupiedShare: gpm.rprotOccupiedShare,
                  rprotUnoccupiedShare: gpm.rprotUnoccupiedShare, rprot: gpm.rprot,
                };
              }
            }

            // Build the hour snapshot off to the side. Publication happens
            // only after every later bay/group validation and calculation in
            // this calculateSolarGains call succeeds.
            pendingProtectedRprot.set(
              window,
              { groupId: group.id, rprot: requireRprotFraction(
                rprot,
                `calculateSolarGains hour ${hour}, group '${group.id}', bay '${window.id}' Rprot`
              ) }
            );

            // PM2 anti-glare ratio (luminous-only, §5.9.3.5) for the lighting path.
            // Applies to the unshaded portion of PM1; no thermal effect. Under
            // automatic management the Ecl2 thresholds come from the derogation
            // rows of Figure 35/38 ("idem avec ou sans détecteur").
            if (window.hasSecondPM === true && ioccGpm === 1 && jour) {
              const ecl2 = secondBlindLimit(zone.usage, window, resolveSaisonKey(
                saisonGpm,
                this.prevDayMaxOperativeByGroup.get(group.id)
              ));
              const rprot2 = computeRprot2LuminousOnly(etpLux, { occupied: true, ecl2 });
              if (rprot2 === undefined || !Number.isFinite(rprot2)) {
                throw new Error(`${thBSolarContext}: PM2 needs a valid Ecl2 threshold for this branch.`);
              }
              rprot2Lum = rprot2;
            }
          }

          // ------------------------------------------------------------
          // REQ-028: luminous fluxes FIt1/FIt2/FIt3 transmitted to the
          // group by this baie (§5.10.3.8.2 Eq. 231–234), accumulated per
          // group per Type_baie for the Einat chain.
          // ------------------------------------------------------------
          const bareLightTransmissions = this.bareLightTransmissionsByWindow.get(window);
          if (buffer === undefined && bareLightTransmissions === undefined) {
            throw new Error(
              `Internal invariant: building '${this.building.id}', group '${group.id}', ` +
                `bay '${window.id}' has no prevalidated Formules 210–211 transmission.`
            );
          }
          // Eq. 234: the 2nd protection applies ONLY to the part_GPM share
          // whose PM1 is not down ("uniquement pour les baies appartenant à
          // part_GPM"). Manual management has a single share (part_GPM = 1)
          // so Rprot2 passes through; automatic management splits PM1 into
          // derogation (= part_GPM) and automatic shares, so the equivalent
          // single-pair input is
          //   Rprot2_eff = part_GPM·(1 − Rprot1_derog)·Rprot2 / (1 − Rprot)
          // which makes the reduced form exact:
          //   pm2 share (1−Rprot)·Rprot2_eff = part·(1−R1_derog)·Rprot2, and
          //   bare share (1−Rprot)·(1−Rprot2_eff)
          //     = part·(1−R1_derog)·(1−Rprot2) + (1−part)·(1−R1_auto). ✓
          // (Rprot2_eff ≤ 1 since part·(1−R1_derog) ≤ 1−Rprot.)
          const rprot2ForFlux =
            autoGpmShares !== undefined && rprot2Lum > 0
              ? rprot < 1
                ? (autoGpmShares.partGpm * (1 - autoGpmShares.derogShare) * rprot2Lum) /
                  (1 - rprot)
                : 0 // PM1 fully closed: no unshaded part for PM2 to act on
              : rprot2Lum;
          // ✅ Eqs.113/231–233: exact zero flux, without invented optical inputs.
          const fluxes = buffer !== undefined ? { fit1: 0, fit2: 0, fit3: 0 } : luminousFluxes({
            areaM2: window.area,
            becl: BECL_B_NO_BUFFER_SPACE,
            rprot,
            rprot2: rprot2ForFlux,
            bare: bareLightTransmissions!,
            withPm: rprot > 0 ? venetianOptics !== undefined ? venetianOptics.light : this.resolveWithPmLightTransmissions(window) : undefined,
            erp: illuminance.direct,
            efp: illuminance.diffuse,
            errp: illuminance.reflected,
          });
          addFluxes(lightFluxes, window.lights, fluxes);

          let gains: WindowSolarGains;

          if (buffer !== undefined) {
            // ✅ Eqs.112/219–221: transmitted components are zero, not the optics.
            gains = { Fs1: watts(0), Fs2: watts(0), Fs3: watts(0), total: watts(0) };
          } else {
            // REQ-060: Th-C consumes explicit c-condition products, like Th-B (Eq223).
            const { protectedComponents, baySolar, outsideComfortPeriod } = bay.optics!;
            const components = dhClimate?.adaptiveComfortPeriod === false && outsideComfortPeriod !== undefined ? outsideComfortPeriod : bay.optics!.components;
            if (venetianOptics !== undefined) {
              // ✅ Eqs219–221: distinct direct/diffuse/reflected protected factors;
              // the actual incident streams above already carry each mask once.
              const protectedFlux = (key: 'sw1' | 'sw2' | 'sw3') =>
                irradiance.direct * venetianOptics.directSolar[key] +
                irradiance.diffuse * venetianOptics.diffuseSolar[key] +
                irradiance.reflected * venetianOptics.reflectedSolar[key];
              const blendedFlux = (key: 'sw1' | 'sw2' | 'sw3') =>
                window.area * baySolar.bSolar * ((1 - rprot) * components[key] * irradiance.total + rprot * protectedFlux(key));
              const fs1 = blendedFlux('sw1') * (1 - TH_BCE_SOLAR_LOSS_FACTOR);
              const fs2 = blendedFlux('sw2'), fs3 = blendedFlux('sw3');
              gains = { Fs1: watts(fs1), Fs2: watts(fs2), Fs3: watts(fs3), total: watts(fs1 + fs2 + fs3) };
            } else gains = window.pmType === undefined
              ? computeUnprotectedBbioSolarGains(
                  {
                    area: window.area,
                    incidentSolar: wattsPerSquareMeter(irradiance.total),
                    components,
                    baySolar,
                    solarLossFactor: TH_BCE_SOLAR_LOSS_FACTOR,
                  },
                  bayContext
                )
              : computeProtectedBbioSolarGains(
                  {
                    area: window.area,
                    incidentSolar: wattsPerSquareMeter(irradiance.total),
                    bareComponents: components,
                    protectedComponents: protectedComponents!,
                    rprot,
                    baySolar,
                    solarLossFactor: TH_BCE_SOLAR_LOSS_FACTOR,
                  },
                  bayContext
                );
          }

          // Validate solar gains
          if (
            !gains ||
            !Number.isFinite(getRawValue(gains.Fs1)) ||
            !Number.isFinite(getRawValue(gains.Fs2)) ||
            !Number.isFinite(getRawValue(gains.Fs3)) ||
            !Number.isFinite(getRawValue(gains.total))
          ) {
            throw new Error(
              `Invalid solar gains for window ${window.id} at hour ${hour}. ` +
                'The group bay transmission cannot be assembled from a partial window set.'
            );
          }

          if (gains.Fs1 < 0 || gains.total < 0) {
            throw new RangeError(`${thBSolarContext}: negative bay gains (Fs1=${gains.Fs1}, total=${gains.total}) W.`);
          }
          groupSolarGainFs1 += getRawValue(gains.Fs1);
          if (baySolarTrace !== undefined) {
            if (tracedController === undefined) {
              throw new Error(`Bay '${window.id}' at hour ${hour}: missing actual manual controller trace.`);
            }
            baySolarTrace.push({
              hour, groupId: group.id,
              bayIndex: this.building.envelope.windows.indexOf(window), bayId: window.id,
              irradianceWPerM2: { ...irradiance }, illuminanceLux: { ...illuminance },
              controller: tracedController, fs1: gains.Fs1, fs2: gains.Fs2, fs3: gains.Fs3,
            });
          }
          groupFs2 += getRawValue(gains.Fs2);
          groupFs3 += getRawValue(gains.Fs3);
          groupGlazingArea += window.area;

          const { uAp } = bay;

          // Eq. 222 consumes the shared Eq. 17 Qer* owner. Eq. 17 has no
          // day/night gate: the same signed sky exchange applies at every
          // timestep. REQ-036
          const qerStar = calculateColdSkyFluxDensity({
            skyTemperature: weather.skyTemperature,
            exteriorTemperature: weather.temperature,
            inclination: radians(bay.surface.tilt),
            context: `for window ${window.id} at hour ${hour}`,
          });

          // Ftvc_b = Ab · [(1 − Rprot)·Usp/he + Rprot·Uap/he] · Qer*.
          // When Rprot is non-zero the equation requires a declared Uap;
          // absence is not converted into an invented Uap=Usp fallback.
          const he = THERMAL_CONSTANTS.h_e; // 25 W/(m²·K)
          const Usp = getRawValue(window.uValue);
          if ((rprot > 0 || (this.mode === CalculationMode.TH_B && window.pmType !== undefined)) && uAp === undefined) {
            throw new Error(
              `Window ${window.id} has Rprot=${rprot} but no declared assembled Uap; ` +
                'Eq. 222 cannot be evaluated.'
            );
          }
          const scaling =
            ((1 - rprot) * Usp + (uAp === undefined ? 0 : rprot * getRawValue(uAp))) / he;
          // Gate Ftvc with buffer flag (IdET=1 ⇒ 0)
          const isBuffered = buffer !== undefined || solarizedBuffer !== undefined;
          let bayFtvc = 0;
          if (!isBuffered) {
            bayFtvc = window.area * scaling * getRawValue(qerStar);
            groupFtvc += bayFtvc;
          }

          // Direct declared-U Hges assembly. Eq. 210 consumes Usp/Uap as
          // supplied; it does not authorize stripping an internal film.
          //
          // - Manual management: Eq. (210) — convex blend with the aggregate
          //   Rprot,b (Rprot is the share of protections FULLY closed).
          // - Automatic management: Eq. (211) — the derogation share blends
          //   like Eq. 210, but the automatic share only earns Uap when its
          //   Rprot1_auto is EXACTLY 1 (Note 3 §5.10.3.5.2: in automatic
          //   management Rprot is the covered FRACTION of each bay — a
          //   partially covered bay keeps Usp).
          {
            // Effective "Uap weight" for the U blend: Eq. 210 uses the
            // aggregate Rprot; Eq. 211 uses part·Rprot_derog + (1−part)·
            // (Rprot_auto === 1 ? 1 : 0).
            // autoShare is a Figure 44 table value. clamp01 preserves 1
            // exactly, so the comparison identifies complete coverage.
            const rprotForU = this.blindKeepsUValue && isAutomaticVenetian(window) ? 0 : autoGpmShares
              ? autoGpmShares.partGpm * autoGpmShares.derogShare +
                (1 - autoGpmShares.partGpm) * (autoGpmShares.autoShare >= 1 ? 1 : 0)
              : rprot;
            const transmissionWK = getRawValue(
              calculateBayTransmission({
                kind: 'bay',
                id: window.id,
                area: window.area,
                uSp: declaredBayUValue(window.uValue, `Window ${window.id} Usp`),
                uAp,
                uApFraction: rprotForU,
                bTherm: solarizedBuffer === undefined ? resolveWindowBTherm(window) : thermalReductionFactor(this.solarizedBufferRuntime.bayThermalFactor(solarizedBuffer), `Solarized bay ${window.id}`),
              })
            );
            groupHgesOverride += transmissionWK;
            windowConductances.set(window, transmissionWK);
            if (bays) {
              bays.push({
                bayIndex: this.building.envelope.windows.indexOf(window), bayId: window.id,
                orientation: window.orientation, areaM2: window.area,
                irradianceWm2: irradiance.total, illuminanceLux: illuminance.total,
                fs1W: gains.Fs1, fs2W: gains.Fs2, fs3W: gains.Fs3, ftvcW: bayFtvc, transmissionWK,
                ...(window.pmType !== undefined && window.gpmControl !== undefined ? {
                  shade: {
                    type: window.pmType, control: window.gpmControl, rprot, uApShare: rprotForU,
                    ...(window.hasSecondPM === true ? { rprot2ForLight: rprot2ForFlux } : {}),
                  },
                } : {}),
              });
            }
            if (uAp !== undefined) {
              groupHasUap = true;
            }
          }
        }

        // Attach the group-level Hges override (Eq. 210) only when at least
        // one window declares Uap. The override replaces the group's whole
        // bay conductance, so every bay above contributes through Eq. 210.
        if (groupHasUap) {
          if (!Number.isFinite(groupHgesOverride)) {
            throw new Error(
              `Group ${group.id} exact Eq. 210 Hges=${groupHgesOverride} W/K must be finite.`
            );
          }
          pendingHgesOverrideByGroup.set(group.id, wattsPerKelvin(groupHgesOverride));
          pendingWindowConductances.set(group.id, windowConductances);
        } else {
          pendingHgesOverrideByGroup.delete(group.id);
        }

        // ------------------------------------------------------------
        // REQ-032: opaque-surface solar gains (Eq. 288-292)
        // ------------------------------------------------------------
        const directOpaqueRadiation = getRawValue(weather.directNormalRadiation);
        const diffuseOpaqueRadiation = getRawValue(weather.diffuseHorizontalRadiation);
        if (!Number.isFinite(directOpaqueRadiation) || directOpaqueRadiation < 0) {
          throw new Error(
            `Invalid direct radiation at hour ${hour}: ${directOpaqueRadiation}; ` +
              `cannot calculate opaque-surface solar gains.`
          );
        }
        if (!Number.isFinite(diffuseOpaqueRadiation) || diffuseOpaqueRadiation < 0) {
          throw new Error(
            `Invalid diffuse radiation at hour ${hour}: ${diffuseOpaqueRadiation}; ` +
              `cannot calculate opaque-surface solar gains.`
          );
        }

        for (const { declared, context, declaredEffective, physicalSolar, uKBeta, inSun } of groupOpaqueSurfaces) {
          const bufferResult = this.solarizedBufferRuntime.resultForInterface(declared.id, hour + 1);
          const solar = declaredEffective === undefined ? physicalSolar
            : bufferResult === undefined ? declaredEffective
              : { ...declaredEffective, bTherm: bufferResult.thermalFactor, bSolar: opaqueSolarReductionFactor(bufferResult.solarFactor, context), bVoute: opaqueColdSkyReductionFactor(0, context) };
          const opaqueQerStar = calculateColdSkyFluxDensity({
            skyTemperature: weather.skyTemperature,
            exteriorTemperature: weather.temperature,
            inclination: radians(inSun.surface.tilt),
            context,
          });
          groupOpaqueColdSkyGain += getRawValue(
            calculateOpaqueSurfaceColdSkyGain({
              area: declared.area,
              uKBeta,
              coldSkyFluxDensity: opaqueQerStar,
              exposure: solar,
              context,
            })
          );
          const irradiance = receivedBehindMasks(directOpaqueRadiation, diffuseOpaqueRadiation, weatherSolarAngles, inSun,
            maskFactors(inSun, weatherSolarAngles, hours(hour), context), context);
          const opaqueSolarInput = {
              area: declared.area,
              uKBeta: declared.uValue,
              irradiance: wattsPerSquareMeter(irradiance.total),
              solar,
              simulationTime: hours(hour),
              context,
          };
          groupOpaqueSolarGain += getRawValue(this.mode === CalculationMode.TH_D
            ? calculateDhOpaqueSolarGainForBasis(opaqueSolarInput, dhClimate!.adaptiveComfortPeriod, this.dhCalculationBasis)
            : calculateOpaqueSurfaceSolarGain(opaqueSolarInput));
        }

        // ------------------------------------------------------------
        // REQ-028: group Einat (Eqs. 783 and 784) and CTRLecl_einat
        // ------------------------------------------------------------
        // §7.1.3.3: Aeclnat2 = Σ_l A_gr·Ratio_local,l·Ratioecl_nat,l — the
        // residential convention is a single local with Ratio_local = 1 and
        // Ratioecl_nat = 1 (§7.1.3.6.2); a group without baies has no
        // daylight access (Aeclnat2 = 0 → Einat = 0 per the §7.1.3.4 note).
        // Bureaux (REQ-039): Aeclnat2 = A_gr · Σ_l Ratio_local,l · Ratioecl_nat,l
        // with each project's explicit lighting-local area/daylight shares
        // (§7.1.2 integration parameters; separate from ch.15 gain ratios).
        const isResidentialZone =
          zone.usage === UsageType.SINGLE_FAMILY_HOUSE ||
          zone.usage === UsageType.COLLECTIVE_HOUSING;
        const roomLighting = hasRooms(zone.usage)
          ? this.requireRoomLighting(group, zone.usage) : undefined;
        const daylight = groupDaylight(lightFluxes, getRawValue(group.area), groupWindows.length > 0, roomLighting !== undefined
          ? { input: roomLighting } : RESIDENTIAL_RATIO_ECL_NAT);
        const einat2 = daylight.others;
        if (roomLighting !== undefined) {
          // §7.1.3.6: local C2 branches precede the power sum. Only the
          // final reporting factor is weighted by unattenuated lighting power.
          const context = `Group '${group.id}'`;
          const baseWPerM2 = this.preparedOnce(this.roomLightingBases, group, () => roomLightingBaseWPerM2(roomLighting, zone.usage, context));
          // Th-C and Th-D take the installed lamps, in this hour and with their control. Th-B multiplies by the timetable later.
          const controlledWPerM2 = this.mode === CalculationMode.TH_B ? roomLightingControlledWPerM2(roomLighting, zone.usage, daylight, context, this.roomDaylight)
            : installedLampsWPerM2(roomLighting, zone.usage, einat2, useScenario(zone.usage).lighting(dayOfYear, hourOfDay), context, this.roomDaylight);
          pendingRoomLighting.set(group.id, controlledWPerM2);
          const groupAreaM2 = getRawValue(group.area);
          daylightC2Num += controlledWPerM2 * groupAreaM2;
          daylightC2Den += baseWPerM2 * groupAreaM2;
          zoneC2Num += controlledWPerM2 * groupAreaM2;
          zoneC2Den += baseWPerM2 * groupAreaM2;

          if (countAutonomyThisCall) {
            let counters = this.daylightAutonomyByGroup.get(group.id);
            if (!counters) {
              counters = createDaylightAutonomyCounters();
              this.daylightAutonomyByGroup.set(group.id, counters);
            }
            updateDaylightAutonomy(counters, {
              iecl: useScenario(zone.usage).lighting(dayOfYear, hourOfDay),
              jourAstro: getRawValue(weather.solarElevation) > 0,
              einatTotal: daylight.large + einat2, // Eq. 785
            });
          }
        } else if (isResidentialZone) {
          // §7.1.3.6.4 with the residential conventions (Ratioecl_nat = 1,
          // fr_Grad_Ecl = 0): CTRLecl_einat ≡ C2(Einat(2)) on the
          // residential Tableau-79 curve (§7.1.3.6.2).
          const c2Pair = computeC2AePae({
            einat: einat2,
            ratioEclNat: RESIDENTIAL_RATIO_ECL_NAT,
            frGradEcl: RESIDENTIAL_FR_GRAD_ECL,
            c2: c2Residential,
          });
          const c2 = ctrlEclEinat(RESIDENTIAL_RATIO_ECL_NAT, c2Pair);
          pendingResidentialDaylight.set(group.id, c2);
          const groupAreaM2 = getRawValue(group.area);
          daylightC2Num += c2 * groupAreaM2;
          daylightC2Den += groupAreaM2;
          zoneC2Num += c2 * groupAreaM2;
          zoneC2Den += groupAreaM2;

          // §7.1.3.5: autonomie counters (reporting only), each hour once
          if (countAutonomyThisCall) {
            let counters = this.daylightAutonomyByGroup.get(group.id);
            if (!counters) {
              counters = createDaylightAutonomyCounters();
              this.daylightAutonomyByGroup.set(group.id, counters);
            }
            updateDaylightAutonomy(counters, {
              iecl: ieclResidential(dayOfYear, hourOfDay),
              // Jour_astro > 0 ⇔ sun above the horizon
              jourAstro: getRawValue(weather.solarElevation) > 0,
              einatTotal: einat2, // Einat(0) = Einat(1) = 0: no grand volume
            });
          }
        }

        if (groupSolarGainFs1 < 0) {
          throw new Error(
            `NEGATIVE SOLAR GAIN DETECTED: groupSolarGainFs1=${groupSolarGainFs1} at hour=${hour}, group=${group.id}, windowCount=${groupWindows.length}`
          );
        }

        // Create result with distribution
        // REQ-005 / REQ-018: Solar gain distribution to thermal nodes
        // This is the AUTHORITATIVE implementation of solar distribution

        // REQ-018: Eqs. 346/351/352 geometry-based fractions (fsa fixed, f_rld
        // and f_rmd from Atparois, Amq, Abaies). There is no fixed-fraction
        // fallback: missing geometry fails fast (NO SILENT DEFAULTS).
        // The building is passed whole and the integration selects this
        // group's bays by their declared groupId (Annexe III §5.21 Tableau 52
        // Abaies is group-scoped).
        const { fsa, frsd, frmd } = sunToNodes;
        // The three solar fractions must conserve the full gain.
        const fractionSum = fsa + frsd + frmd;
        if (!Number.isFinite(fractionSum) || Math.abs(fractionSum - 1.0) > 0.0001) {
          throw new Error(
            `Solar gain distribution fractions violate energy conservation: ` +
              `fsa=${fsa} + frsd=${frsd} + frmd=${frmd} = ${fractionSum} (expected 1.0)`
          );
        }

        // Use branded units internally for safety, then expose numbers
        const directW: Watts = watts(groupSolarGainFs1 * fsa + groupFs3); // φi includes fsa·Fs1 + Fs3
        const diffuseSWw: Watts = watts(groupSolarGainFs1 * frsd);
        const diffuseLWw: Watts = watts(groupSolarGainFs1 * frmd);
        const totalW: Watts = watts(groupSolarGainFs1);

        // Ftvc is the sum of longwave cold-sky exchange across unbuffered bays.
        const ftvcW = watts(groupFtvc);
        const opaqueSolarW = watts(groupOpaqueSolarGain);
        const opaqueColdSkyW = watts(groupOpaqueColdSkyGain);
        const bridges = bridgeRadiationByGroup.get(group.id);
        if (bridges === undefined) {
          throw new Error(`Group ${group.id} is missing its Eq. 308/309 bridge radiation result.`);
        }
        const signedEnvelopeForcing = calculateSignedEnvelopeRadiation(
          watts(opaqueSolarW + bridges.solar),
          watts(opaqueColdSkyW + bridges.coldSky),
          `Group ${group.id} at hour ${hour}`
        );

        const result: SolarGainResult = {
          direct: directW,
          diffuseShortwave: diffuseSWw,
          diffuseLongwave: diffuseLWw,
          total: totalW,
          opaqueSolar: opaqueSolarW,
          opaqueColdSky: opaqueColdSkyW,
          bridgeSolar: bridges.solar,
          bridgeColdSky: bridges.coldSky,
          envelopeRadiation: signedEnvelopeForcing,
          fs2: watts(groupFs2),
          fs3: watts(groupFs3),
          glazingArea: groupGlazingArea,
          ftvc: ftvcW,
        };
        if (bays) result.bays = bays;

        // Validate solar gain distribution (including Fs3 for ventilated glazing)
        // REQ-018: Solar gain distribution - should use area-based calculation per equations 349-352
        const distributionSum =
          getRawValue(directW) + getRawValue(diffuseSWw) + getRawValue(diffuseLWw);
        const expected = getRawValue(totalW) + getRawValue(result.fs3);
        if (!Number.isFinite(distributionSum) || !Number.isFinite(expected) || Math.abs(distributionSum - expected) > 0.001) {
          throw new Error(
            `Solar gain distribution error for group ${group.id}: sum=${distributionSum}, expected=${expected}`
          );
        }

        solarGainsByGroup.set(group.id, result);
        totalSolarRaw += groupSolarGainFs1 + groupOpaqueSolarGain + bridges.solar;
      }

      // Reporting C2 is area-weighted in habitation and power-weighted in
      // offices. Both heat paths retain the owning group's lighting watts.
      if (zoneC2Den > 0) {
        this.daylightC2ByZone.set(zone.id, zoneC2Num / zoneC2Den);
      }
    }

    // Completed group lighting Wh drives Bbio. This additional diagnostic
    // uses base power weights for offices and group area for residential.
    if (daylightC2Den > 0) {
      this.currentDaylightC2 = { hour, value: daylightC2Num / daylightC2Den };
    }

    // Atomic commit point: do not move this earlier. A later throw must leave
    // no same-hour Rprot state available to natural ventilation.
    this.protectedRprotSnapshot = {
      hour,
      byBay: new Map(pendingProtectedRprot),
    };
    if (this.mode === CalculationMode.TH_B && countAutonomyThisCall) {
      this.recordShading(pendingProtectedRprot);
    }
    this.autoGpmSnapshot = { hour, byBay: pendingAutoByBay, previousByBay: previousAutoByBay };
    this.hgesOverrideByGroup = pendingHgesOverrideByGroup;
    this.windowConductancesByGroup = pendingWindowConductances;
    this.residentialDaylightSnapshot = { hour, c2ByGroup: pendingResidentialDaylight };
    this.roomLightingSnapshot = { hour, controlledWPerM2ByGroup: pendingRoomLighting };

    return {
      byGroup: solarGainsByGroup,
      totalBuilding: watts(totalSolarRaw),
      ...(baySolarTrace !== undefined ? { baySolarTrace } : {}),
    };
  }

  /** Resolve the source-shaped PM1 luminous input for the active mode. */
  private resolveWithPmLightTransmissions(window: WindowWithProduct): WithPmLightTransmissions {
    if (
      (window.pmType === 'volet' || window.pmType === 'store_enroulable')
    ) {
      if (window.protectedLightTransmission === undefined) {
        throw new Error(
          `Window ${window.id}: deployed PM1 requires explicit integrated protected ` +
            'Tli_ap/Tlid_ap bay pair; a volet is not assumed opaque (Eq. 214).'
        );
      }
      return resolveNonVenetianProtectedLightTransmissions(
        window.protectedLightTransmission,
        `Window ${window.id} protected luminous pair`
      );
    }
    const declared = window.product?.lightTransmissionsWithPM;
    if (!declared) {
      throw new Error(
        `Window ${window.id}: protection mobile '${window.pmType}' is deployed ` +
          `(Rprot > 0) but no with-protection luminous transmissions are declared. ` +
          `Provide product.lightTransmissionsWithPM (Tlii_ap_dir, Tlid_ap_dir, ` +
          `Tld_ap_dif, Tlii_ap_ref, Tlid_ap_ref) — they have no conventional value ` +
          `(§5.10.2 nomenclature; REQ-028).`
      );
    }
    return declared;
  }

  /** REQ-024/027: Eq239 consumes the actual successful same-hour GPM result. */
  getDhProtectedRprot(endHour: number, groupId: string, bay: Window): DhBayOpeningPm1Closure {
    if (this.mode !== CalculationMode.TH_D || !Number.isInteger(endHour) || endHour < 1 || endHour > 8760) {
      throw new Error('DH protected opening requires Th-D and physical endHour within1..8760.');
    }
    if (!this.building.envelope.windows.includes(bay) || bay.groupId !== groupId || bay.pmType === undefined ||
        !this.building.zones.some(zone => zone.groups.some(group => group.id === groupId))) {
      throw new Error('DH protected opening requires its actual protected Window object and owning group.');
    }
    return Object.freeze({ endHour, groupId, bay,
      rprot: this.requireSameHourProtectedRprot(endHour - 1, groupId, bay) });
  }

  /** REQ-060: actual same-hour Th-C PM1 output, from the source-shaped solar pass. */
  getThCProtectedRprot(endHour: number, groupId: string, bay: Window): DhBayOpeningPm1Closure {
    if (this.mode !== CalculationMode.TH_C || !Number.isInteger(endHour) || endHour < 1 || endHour > 8760 ||
        !this.building.envelope.windows.includes(bay) || bay.groupId !== groupId || bay.pmType === undefined) {
      throw new Error('Th-C protected opening requires its actual protected bay, group and hour.');
    }
    return Object.freeze({ endHour, groupId, bay,
      rprot: this.requireSameHourProtectedRprot(endHour - 1, groupId, bay) });
  }

  private requireSameHourProtectedRprot(hour: number, groupId: string, window: Window): number {
    const snapshot = this.protectedRprotSnapshot;
    const availableHour = snapshot === undefined ? 'none' : String(snapshot.hour);
    if (snapshot === undefined || snapshot.hour !== hour) {
      throw new Error(
        `Natural ventilation requires same-hour Rprot for group '${groupId}', bay ` +
          `'${window.id}': requested hour ${hour}, available snapshot hour ${availableHour}. ` +
          `Run a complete successful calculateSolarGains(${hour}, ...) pass first.`
      );
    }
    const produced = snapshot.byBay.get(window);
    if (produced === undefined) {
      throw new Error(
        `Natural ventilation Rprot snapshot hour ${hour} has no state for group '${groupId}', ` +
          `bay '${window.id}'. Bay state is keyed by object identity; partial or cross-bay state ` +
          `cannot be reused.`
      );
    }
    if (produced.groupId !== groupId) {
      throw new Error(`Natural ventilation Rprot for bay '${window.id}' belongs to producing group '${produced.groupId}', not '${groupId}'.`);
    }
    return requireRprotFraction(
      produced.rprot,
      `Natural ventilation hour ${hour}, group '${groupId}', bay '${window.id}' Rprot`
    );
  }

  /** Retrieve the current building diagnostic without allocating a year. */
  getCurrentDaylightC2(hour: number): number {
    const current = this.currentDaylightC2;
    if (current?.hour !== hour || !Number.isFinite(current.value)) {
      throw new Error(`Missing building daylight factor for hour ${hour}.`);
    }
    return current.value;
  }

  /** Reporting threshold only. The physical solver always uses actual Rprot. */
  private recordShading(pending: ReadonlyMap<Window, { readonly rprot: number }>): void {
    for (const [window, { rprot }] of pending) {
      let counters = this.shadingByBay.get(window);
      if (counters === undefined) {
        counters = { active: false, hours: 0, events: 0 };
        this.shadingByBay.set(window, counters);
      }
      const active = rprot > 0.01;
      if (active) {
        counters.hours++;
        if (!counters.active) counters.events++;
      }
      counters.active = active;
    }
  }

  getGpmDiagnostics(): SimulationResults['gpmDiagnostics'] {
    const byOrientation: SimulationResults['gpmDiagnostics']['gpmActivationByOrientation'] = {};
    let totalActiveHours = 0;
    for (const window of this.building.envelope.windows) {
      const key = orientationKey(window.orientation);
      if (byOrientation[key] === undefined) byOrientation[key] = { hours: 0, events: 0, count: 0 };
      const entry = byOrientation[key];
      entry.count++;
      const counters = this.shadingByBay.get(window);
      if (counters !== undefined) {
        entry.hours += counters.hours;
        entry.events += counters.events;
        totalActiveHours += counters.hours;
      }
    }
    return { gpmActivationByOrientation: byOrientation, totalActiveHours };
  }

  /**
   * REQ-028 / §7.1.3.7: current-hour zone C2 for the lighting heat-gain
   * coupling. Defined only after calculateSolarGains ran for the hour.
   */
  getDaylightC2ForZone(zoneId: string): number | undefined {
    return this.daylightC2ByZone.get(zoneId);
  }

  /** Capture Eq.2393's owned SREF once, separately from Q4 and physical integration area. */
  private preparePermeabilityAreaRecaps(
    observations: readonly ZonePermeabilityObservation[]
  ): NonNullable<EnvelopePermeabilityReport['zoneAreas']> {
    try {
      const groups = resolveBbioGroupReferenceSurfaces(this.building);
      const surfaces = new Map<string, SquareMeters>(this.building.zones.map(zone => [zone.id,
        squareMeters(zone.groups.reduce((sum, group) => sum + groups.get(group.id)!.value, 0)),
      ]));
      return calculateZonePermeabilityAreaRecaps(observations, surfaces);
    } catch (error) {
      // Known missing/invalid reporting operands preserve raw physical execution.
      // Their recap is explicitly unavailable; unrelated programming faults still throw.
      if (error instanceof BbioNeedsOutputError || error instanceof RegulatoryReferenceSurfaceError) {
        return calculateZonePermeabilityAreaRecaps(observations, undefined);
      }
      throw error;
    }
  }

  /** Detached static Eqs.2400–2401 readback and the separately owned Th-B Eq.2393 recaps. */
  getEnvelopePermeability(): EnvelopePermeabilityReport {
    return globalThis.structuredClone(this.envelopePermeability);
  }

  /** Current-hour direct Eq. 210/211 bay conductance for one thermal group. */
  getHgesOverrideForGroup(groupId: string): WattsPerKelvin | undefined {
    return this.hgesOverrideByGroup.get(groupId);
  }

  /** The same conductance window by window. */
  getWindowConductancesForGroup(groupId: string): ReadonlyMap<Window, number> | undefined {
    return this.windowConductancesByGroup.get(groupId);
  }

  /**
   * §7.1.3.5: autonomie en lumière naturelle per group (reporting only).
   */
  getDaylightAutonomyReports(): DaylightAutonomyReport[] {
    const reports: DaylightAutonomyReport[] = [];
    for (const zone of this.building.zones) {
      for (const group of zone.groups) {
        const counters = this.daylightAutonomyByGroup.get(group.id);
        if (!counters) continue;
        const hasWindows = this.building.envelope.windows.some((w) => w.groupId === group.id);
        // Residential single-local convention: Ratio_local = 1 and
        // Ratioecl_nat = 1 when the group has baies, 0 otherwise (§7.1.3.3).
        // Bureaux (REQ-039): retain every authored local area/daylight share
        // so receiving-area reporting matches the hourly flux chain.
        const lightingLocals = hasRooms(zone.usage)
          ? this.requireRoomLighting(group, zone.usage).locals.map(local => ({
            ratioLocal: local.areaRatio, ratioEclNat: hasWindows ? local.daylightAccessRatio : 0, large: isLargeRoom(local.type),
          }))
          : [{ ratioLocal: 1, ratioEclNat: hasWindows ? RESIDENTIAL_RATIO_ECL_NAT : 0, large: false }];
        const daylitM2 = (large: boolean) => getRawValue(group.area) * lightingLocals.reduce((sum, local) => local.large === large ? sum + local.ratioLocal * local.ratioEclNat : sum, 0);
        const access = daylightAccessRates({
          aeclnat01M2: daylitM2(true), aeclnat0M2: 0,
          aeclnat2M2: daylitM2(false),
          aGrM2: getRawValue(group.area), locals: lightingLocals,
        });
        reports.push({
          groupId: group.id,
          counters: { ...counters },
          tauxOccEinatSup: tauxOccEinatSup(counters),
          access,
        });
      }
    }
    return reports;
  }

  /**
   * Calculate all internal gains for current hour
   */
  calculateInternalGains(hour: number, _isWeekday: boolean = true): IntegratedInternalGains {
    const internalGainsByZone = new Map<string, InternalGainDistribution>();
    const lightingByZone = new Map<string, Watts>();
    const internalGainsByGroup = new Map<string, InternalGainDistribution>();
    const lightingByGroup = new Map<string, Watts>();
    const equipmentByGroup = new Map<string, Watts>();
    let totalInternal = 0; // W

    // §4.1.3.1 / REQ-037: ch. 15 scenarios are described in legal time —
    // iteration 0 is scenario cell 2, with the DST transitions at 1895/1896
    // and 7031/7032.
    const { dayOfYear, hourOfDay } = scenarioTime(hour);

    for (const zone of this.building.zones) {
      // Usage dispatch (Annexe III ch. 15, one scenario family per Tableau 4
      // usage). Offices and teaching have a mix of rooms, evaluated per m²;
      // every other non-residential usage fails fast inside the guard.
      const scenarioUsage = requireConventionalScenarioUsage(zone.usage, `Zone '${zone.id}'`);
      if (hasRooms(scenarioUsage)) {
        let convective = 0;
        let radiative = 0;
        let lighting = 0;
        for (const group of zone.groups) {
          const gains = this.calculateGainsOfRooms(group, scenarioUsage, hour, dayOfYear, hourOfDay);
          internalGainsByGroup.set(group.id, gains.distribution);
          lightingByGroup.set(group.id, gains.lighting);
          equipmentByGroup.set(group.id, gains.equipment);
          convective += getRawValue(gains.distribution.convective);
          radiative += getRawValue(gains.distribution.radiative);
          lighting += getRawValue(gains.lighting);
          totalInternal += gains.total;
        }
        internalGainsByZone.set(zone.id, { convective: watts(convective), radiative: watts(radiative) });
        lightingByZone.set(zone.id, watts(lighting));
        continue;
      }

      // Habitation keeps its zone's occupant/equipment scenario and density;
      // lighting consumption and recovery belong to each thermal group.
      const schedule = new ResidentialSchedule();

      // ✅ §4.1.3.6.3.1: MI has one dwelling local; collective has dwelling
      // and circulation locals. Require its Eq.33/34 partition before N_adeq.
      const dwellingAreaFraction = scenarioUsage === UsageType.COLLECTIVE_HOUSING
        ? requireCollectiveDwellingAreaFraction(zone)
        : 1;

      // AMB-006: Eq. 32 requires explicit dwelling area and count.
      // Neither a single dwelling nor the zone area can be inferred.
      const dwellingInfo = zone.dwellingInfo;
      if (dwellingInfo === undefined || dwellingInfo === null) {
        throw new Error(`Zone '${zone.id}' requires explicit dwellingInfo.averageDwellingArea and dwellingInfo.numberOfDwellings for occupancy.`);
      }
      if (scenarioUsage === UsageType.SINGLE_FAMILY_HOUSE) {
        if (!Number.isFinite(dwellingInfo.averageDwellingArea) || dwellingInfo.averageDwellingArea <= 0) {
          throw new Error(`Zone '${zone.id}' requires explicit positive finite dwellingInfo.averageDwellingArea for occupancy.`);
        }
        if (!Number.isInteger(dwellingInfo.numberOfDwellings) || dwellingInfo.numberOfDwellings <= 0) {
          throw new Error(`Zone '${zone.id}' requires explicit positive integer dwellingInfo.numberOfDwellings for occupancy.`);
        }
      }
      const occupancyDensity = this.adultsOfZonePerM2 ?? OccupancyCalculator.calculateDensity(
        zone.usage,
        zone.area,
        dwellingInfo.averageDwellingArea,
        dwellingInfo.numberOfDwellings,
        zone.groups.length
      );

      const config: InternalGainsConfig = {
        schedule,
        occupancy: {
          density: occupancyDensity, // N_adeq-derived (AMB-006)
          heatGainAwake: 90, // W/person — Q_max_occ (§2.1.1.2); sleep = 0.7 × 90 via t_occ
          // 🔧 This rounded value is unused in the Th-B moisture balance.
          // Eq. 40 uses a separate 0.055 kg/h per awake occupant (§2.1.1.2).
          humidityAwake: 0.06, // kg/h/person
        },
        equipment: {
          // Q_max_proc (Eq. 41) — REQ-007: the unoccupied 1.14 W/m² value is
          // the schedule's t_ch low state (0.2) × nominal
          // REQ-007: Eq.41 sums dwelling 5.7 W/m² and circulation 0 W/m².
          // Eq.42 then applies Rat_gr=A_gr/A_z once: the equivalent density
          // below is multiplied by group.area, independently of lighting.
          powerDensityNominal: 5.7 * dwellingAreaFraction,
        },
        lighting: {
          // REQ-028 / REQ-008: §7.1.1 explicitly covers B, C and D.
          // Its residential §7.1.3.6.2 repeats Pecl_tot=1 W/m²; §7.1.3.7
          // recovers Fecl=Crec_ecl*C_ECL_GR. Thus DH follows the detailed
          // all-mode rule directly, not a borrowed Th-B power convention.
          // REQ-008 records the contrary Annexe II summary value (1.4).
          powerDensity: RESIDENTIAL_PECL_TOT_W_PER_M2,
          convectiveFraction: CREC_ECL_CONV, // ✅ §7.1.3.7 Crec_ecl_conv
          radiativeFraction: CREC_ECL_RAD, // ✅ §7.1.3.7 Crec_ecl_rad
        },
      };

      // REQ-028 / §7.1.3.6.2 and §7.1.3.7: calculate C_ECL_GR and its
      // recoverable heat with the group's own C2, then sum zone outputs.
      // An absent or stale solar pass does not establish Einat = 0.
      let convective = 0;
      let radiative = 0;
      let lighting = 0;
      for (const group of zone.groups) {
        const snapshot = this.residentialDaylightSnapshot;
        const c2 = snapshot?.c2ByGroup.get(group.id);
        if (snapshot === undefined || snapshot.hour !== hour || c2 === undefined) {
          throw new Error(`Group '${group.id}': residential lighting requires a complete solar/daylight pass for the same hour ${hour}.`);
        }
        const lightingFactor = ieclResidential(dayOfYear, hourOfDay) * RESIDENTIAL_C1 * c2;
        const calculator = new InternalGainsCalculator(config, group.area);
        const gains = calculator.calculateGains(dayOfYear, hourOfDay, { lightingFactor });
        const distribution = calculator.distributeGains(gains);
        internalGainsByGroup.set(group.id, distribution);
        lightingByGroup.set(group.id, gains.lighting);
        equipmentByGroup.set(group.id, gains.equipment);
        convective += getRawValue(distribution.convective);
        radiative += getRawValue(distribution.radiative);
        lighting += getRawValue(gains.lighting);
        totalInternal += getRawValue(gains.total);
      }
      internalGainsByZone.set(zone.id, { convective: watts(convective), radiative: watts(radiative) });
      lightingByZone.set(zone.id, watts(lighting));
    }

    this.takeLampsOfHourBefore(hour, internalGainsByGroup, lightingByGroup);
    return {
      byZone: internalGainsByZone,
      lightingByZone,
      byGroup: internalGainsByGroup,
      lightingByGroup,
      equipmentByGroup,
      totalBuilding: watts(totalInternal),
    };
  }

  /**
   * AMB-540, our hypothesis LAMPS_WARM_NEXT_HOUR: the lamps give their heat to the rooms in the next hour, as the systems do (§11.1).
   * Only the heat of the groups moves. The electricity stays in its hour. Nothing comes before the first hour, which is at night.
   */
  private takeLampsOfHourBefore(hour: number, gains: Map<string, InternalGainDistribution>, lamps: ReadonlyMap<string, Watts>): void {
    const hours = this.lampsOfHours;
    if (hours === undefined) return;
    hours.set(hour, lamps);
    hours.delete(hour - 2);
    const before = hours.get(hour - 1);
    if (before === undefined && hour > 0) throw new Error(`The heat of the lamps needs those of hour ${hour - 1}.`);
    for (const [id, { convective, radiative }] of gains) {
      const moved = getRawValue(before?.get(id) ?? watts(0)) - getRawValue(lamps.get(id)!);
      gains.set(id, { convective: watts(getRawValue(convective) + moved * CREC_ECL_CONV), radiative: watts(getRawValue(radiative) + moved * CREC_ECL_RAD) });
    }
  }

  /**
   * REQ-039: ch.15 occupant/equipment scenarios keep their conventional
   * per-m² values. §7.1 lighting keeps the owning group's actual local power
   * sum. §7.1.3.7 recovery is split before REQ-035 node routing.
   */
  private calculateGainsOfRooms(
    group: ThermalGroup, usage: UseWithRooms, hour: number, dayOfYear: number, hourOfDay: number
  ): { distribution: InternalGainDistribution; lighting: Watts; equipment: Watts; total: number } {
    const areaM2 = getRawValue(group.area);
    const perM2 = useScenario(usage).gains(dayOfYear, hourOfDay);
    this.requireRoomLighting(group, usage);
    const snapshot = this.roomLightingSnapshot;
    const controlledWPerM2 = snapshot?.controlledWPerM2ByGroup.get(group.id);
    if (snapshot === undefined || snapshot.hour !== hour || controlledWPerM2 === undefined) {
      throw new Error(`Group '${group.id}': lighting requires a complete solar/daylight pass for the same hour ${hour}.`);
    }
    const occupancy = perM2.occupantsWPerM2 * areaM2;
    const equipment = perM2.equipmentWPerM2 * areaM2;
    const lighting = (this.mode === CalculationMode.TH_B ? useScenario(usage).lighting(dayOfYear, hourOfDay) : 1) * controlledWPerM2 * areaM2;
    const total = occupancy + equipment + lighting;
    const distribution = splitInternalGains(
      { occupancy: watts(occupancy), equipment: watts(equipment), lighting: watts(lighting), total: watts(total) },
      CREC_ECL_CONV, CREC_ECL_RAD
    );
    return { distribution, lighting: watts(lighting), equipment: watts(equipment), total };
  }

  private requireRoomLighting(group: ThermalGroup, usage: UsageType): RoomLightingInput {
    return this.preparedOnce(this.roomLightings, group, () => {
      const { roomLighting } = group;
      validateRoomLighting(roomLighting, usage, `Group '${group.id}'`);
      // AMB-363. In offices the two editions differ in the light of a meeting room alone.
      return usage === UsageType.OFFICE && roomLighting.edition === 'FROM_MAY_2026' && this.keepsMeetingRooms
        ? { ...roomLighting, edition: 'BEFORE_MAY_2026' } : roomLighting;
    });
  }

  /**
   * Resolve conventional Bbio supply/extract flows for one group.
   *
   * The residential application boundary supplies one already-Dugd-weighted
   * conventional hygiene flow per g,s. The FAQ/source-chain and CYPE-backed
   * adapter expands it to corrected Annexe III §6.2's four internal fields;
   * the lower-level unequal-flow contract remains available outside this
   * authoring path. This method does not read declared actual-system flows or
   * air-inlet metadata.
   *
   * Offices and teaching (REQ-039): Annexe III §6.2.3.1.3 Eqs 399/402 (occupied, for offices 4
   * m³/h/m² × SREF^gr on both the extract and the supply bouche) and Eqs
   * 405/408 (unoccupied, max(60 ; 0,42 × SREF^gr)), selected hourly by the
   * ch. 15 ventilation indicator Ivent (§4.1.3.6.7 Eq. 45; §6.2.3.2.2.1 Eqs
   * 400–402 with Crdbnr = 1 for Bbio, §6.2.3.2.1). The Th-B conventional
   * system is the constant-flow double-flux of Annexe II §5.2.1 (REQ-009),
   * so supply = extract. SREF^gr is the group's declared SU (§6.2.2
   * nomenclature; §13.1.3.1 Eqs2377–2378), never an Eq27 floor-area share.
   */
  private resolveConventionalBbioVentilationFlows(
    zone: Zone,
    group: ThermalGroup,
    dayOfYear: number,
    hourOfDay: number
  ): ResidentialBbioVentilationFlows {
    const isResidential =
      zone.usage === UsageType.SINGLE_FAMILY_HOUSE ||
      zone.usage === UsageType.COLLECTIVE_HOUSING;

    if (isResidential) {
      return resolveAuthoredResidentialBbioVentilationFlows(
        group.id,
        group.residentialBbioVentilationSystems
      );
    }

    if (hasRooms(zone.usage)) {
      return bbioVentilationFlowsWithRooms(zone.usage, group.id, this.groupReferenceSurfaceM2(group), dayOfYear, hourOfDay);
    }

    throw new Error(
      `No conventional Bbio ventilation flow for usage ${zone.usage} (zone '${zone.id}'). ` +
        `Annexe III §6.2.3.1.3 defines Bbio flows by usage; those of offices and teaching are here. Residential requires one explicit positive, ` +
        `already-Dugd-weighted g,s hygiene scalar at the public boundary; the residential ` +
        `Bbio authoring bridge expands it to corrected Annexe III §6.2 component inputs. ` +
        `Unsupported usages must not be silently defaulted.`
    );
  }

  /**
   * REQ-039: corrected §6.2.2 names SREF^gr « Surface de référence du groupe ».
   * The explicit partition enforces §13.1.3.1's parent sum. Only a
   * sole group may inherit the whole parent SU. Physical group.area is separate.
   */
  private groupReferenceSurfaceM2(group: ThermalGroup): number {
    const surface = resolveBbioGroupReferenceSurfaces(this.building).get(group.id);
    if (surface === undefined) throw new Error(`Group '${group.id}' has no owned regulatory reference surface.`);
    return getRawValue(surface.value);
  }

  /** A flat window without a direction has no azimuth, and so no sector (AMB-622). */
  private openingAzimuth(orientation: EnvelopeOrientation): number | undefined {
    return orientation === Orientation.HORIZONTAL ? undefined : this.orientationToAzimuth(orientation);
  }

  private openingRules() {
    return openingHypotheses(id => usesBbioRule(this.bbioProfile, id));
  }

  /** REQ-027 / AMB-023/025: validate the complete bay inventory before history advances. */
  private prepareNaturalOpeningInputs(): NaturalOpeningInputs {
    return this.naturalOpeningInputs ??= this.readNaturalOpeningInputs();
  }

  private readNaturalOpeningInputs() {
    const bufferedBays = this.resolveBufferedBays();
    const noiseByBay = resolveBayOpeningNoiseExposure(this.building);
    // REQ-027 / AMB-025: validate every bay before any group can advance
    // hysteresis state, even with no temperature or no opening this hour.
    // Metadata ingestion may retain missing inputs; active calculation cannot.
    const openingFractions = new Map<Window, number>();
    for (const window of this.building.envelope.windows) {
      if (window.type === 'door') continue; // §5.13.1: hors portes d'accès.
      openingFractions.set(window, requireBayOpeningFraction(
        window.aouvMaxFraction,
        `Building '${this.building.id}', group '${window.groupId}', bay '${window.id}'`
      ));
    }
    return { bufferedBays, noiseByBay, openingFractions };
  }

  /** Apply the Th-B opening law independently of the leakage pressure solver. */
  private calculateGroupNaturalOpening(
    hour: number, weather: WeatherHour, zone: Zone, group: ThermalGroup, groupTemp: NodeTemperatures,
    seasonalAuthorization: { heatingAuthorized: boolean; coolingAuthorized: boolean },
    inputs: NaturalOpeningInputs, collectControlTrace: boolean,
    history: 'NO_OPENING_HISTORY' | 'FIRST_SOURCE_TRANSITION' | 'OWNED_PREDECESSOR',
    ordinaryHistory?: {
      previous: OpeningHistory | undefined;
      pending: Map<string, OpeningHistory>;
    }
  ): { flowRate: CubicMetersPerHour; controlTrace?: NaturalVentilationOpeningTrace } {
    const { bufferedBays, noiseByBay, openingFractions } = inputs;
    const { dayOfYear, hourOfDay } = scenarioTime(hour);
    const controlTraceByGroup = collectControlTrace ? new Map<string, NaturalVentilationOpeningTrace>() : undefined;
    const openingContext = zone.groups.length === 1 ? 'Singleton Bbio' : 'Shared-zone Bbio';
    if (history !== 'NO_OPENING_HISTORY') {
      if (!Number.isFinite(weather.windSpeed) || weather.windSpeed < 0 || !Number.isFinite(groupTemp.operative)) {
        throw new Error(`${openingContext} openings require actual finite wind and prior operative temperature.`);
      }
      for (const bay of this.building.envelope.windows) {
        if (bay.groupId === group.id && bay.type !== 'door' && !Number.isFinite(bay.inclination)) {
          throw new Error(`${openingContext} opening bay '${bay.id}' requires its actual inclination.`);
        }
      }
    }
    // ------------------------------------------------------------------
    // REQ-027: Surventilation naturelle par ouverture des baies — Th-B
    // law per Annexe III §5.13.3.1.1/.1.2 (Eq. 240 with the Th-B
    // substitutions), flow per §5.13.3.2 (Eq. 251-254).
    // Rouv(h) = iocc(h) · Pocc · Cpr(h) · Mod_ext_man(h) · Rouv_θop_man(h)
    // ------------------------------------------------------------------
    const groupWindows = this.building.envelope.windows.filter((w) => w.groupId === group.id);
    const bufferWindows = bufferWindowsOf(group, this.openingRules());
    if (!bufferWindows.length && !groupWindows.some(bay => bay.type !== 'door' &&
        !bufferedBays.has(bay) && !this.solarizedBufferRuntime.ownsInterface(bay.id) &&
        openingFractions.get(bay)! > 0)) {
      const geometry = this.surventilationInputsByGroup.get(group);
      if (geometry === undefined) throw new Error(`Missing prevalidated opening geometry for group '${group.id}'.`);
      // §5.13.3.1 evaluates the controller only for an actual exterior opening.
      return { flowRate: cubicMetersPerHour(0), ...(collectControlTrace ? { controlTrace: {
        naturalVentilationFlow: cubicMetersPerHour(0), openingStackHeightM: geometry.httf,
        bayOpenings: [], aouvRequested: squareMeters(0), aouvTotal: squareMeters(0), pmCapHitCount: 0,
      } } : {}) };
    }
    // Eq. 238: Aouvmax,b = Ab × Rouvmax,b. Table 44 selection belongs
    // to explicit upstream authoring; missing/unknown inputs never select .4.

    // iocc from the explicit Eq. 49 ZONE occupancy query (Tableau 41 /
    // §4.1.3.6.11) of the zone's usage family — habitation
    // (getResidentialZoneOccupancy, the query behind
    // ResidentialSchedule.isZoneOccupied) or Bureaux (REQ-039) — never
    // inferred from the Eq. 37/38 effective gain factor.
    const occupied = isZoneOccupiedForUsage(
      requireConventionalScenarioUsage(zone.usage, `Zone '${zone.id}'`),
      dayOfYear,
      hourOfDay
    );
    const iocc = occupied ? 1 : 0;
    // Our hypothesis WINDOWS_WITH_BOTH_SEASONS (AMB-620): the text has the limits of the heating season only while cooling is not authorised.
    const isHeatingSeasonWithoutCooling = seasonalAuthorization.heatingAuthorized &&
      (!seasonalAuthorization.coolingAuthorized || usesBbioRule(this.bbioProfile, 'WINDOWS_WITH_BOTH_SEASONS'));

    // Pocc — §5.9.3.2.4 definition, values from Figure 34 (REQ-027/REQ-024);
    // Tableau 41's « 0,5 » row is P_derog_ouv, not Pocc. Unknown usage fails fast.
    const poccOuv = shareOfOpeners(figure34UsageParameters(zone.usage).pocc, isHeatingSeasonWithoutCooling, usesBbioRule(this.bbioProfile, 'WINDOWS_ALL_YEAR'));

    // The supplied group state is the actual previous endpoint, including
    // the explicit fixed start at hour zero. No GPM history is needed here.
    const thetaOpPrev = groupTemp.operative;
    if (!Number.isFinite(thetaOpPrev)) {
      throw new Error(`${openingContext} group '${group.id}' hour ${hour} requires finite prior operative temperature.`);
    }
    // ✅ θiifr+ of the use: Eqs. 242/243 use the setpoint in occupation, not the reduced one of the hour.
    const usage = requireConventionalScenarioUsage(zone.usage, `Zone '${zone.id}'`);
    const THETA_IIFR_C: number = getThBSeasonSetpointsForUsage(usage).cooling;

    // Mod_ext_man(h) — Figure 61 with §5.13.3.1.2 Th-B substitutions
    // (0 outside the cooling-authorization period, which subsumes
    // REQ-031's heating-season window closure). 🔧 AMB-580: p. 263 prints
    // θiifr without the plus sign, the setpoint of this hour.
    const allYear = usesBbioRule(this.bbioProfile, 'WINDOWS_ALL_YEAR');
    const modExt = computeModExtManualThB(
      weather.temperature,
      thetaOpPrev,
      getThBCoolingSetpointForUsage(usage, dayOfYear, hourOfDay),
      seasonalAuthorization.coolingAuthorized || (allYear && 'GENERAL_RULE')
    );

    // Rouv_θop_man(h) — Figure 62 hysteresis with per-group state, evaluated
    // in every occupied hour including the night (AMB-042 Option 3)
    // θop(h−2) is the temperature that the hour before went by.
    const before = ordinaryHistory === undefined ? this.sharedAirOpeningHistory.get(group.id) : ordinaryHistory.previous;
    const returnToCoolingRoom = usesBbioRule(this.bbioProfile, 'WINDOWS_ON_RETURN') && before !== undefined && !before.occupied && thetaOpPrev < before.operativeBefore;
    const transition = (prevRatio: number) => computeRouvThetaOpManualThB({
      thetaOpPrevC: thetaOpPrev, prevRatio, occupied, returnToCoolingRoom,
      thetaIifrC: THETA_IIFR_C, isHeatingSeasonWithoutCooling, ...windowsInHeatingSeason(allYear),
    });
    let rouvTheta: number;
    if (history === 'FIRST_SOURCE_TRANSITION') {
      // AMB-042: the hourly law supplies no initial ratio. Its monotone image
      // of [0,1] must collapse at the first actual transition, before masks.
      const fromZero = transition(0), fromOne = transition(1);
      if (fromZero !== fromOne) throw new Error(
        `${openingContext} group '${group.id}' hour ${hour} is missing opening-memory predecessor: first Figure62 transition depends on the prior ratio (${fromZero}..${fromOne}).`
      );
      rouvTheta = fromZero;
    } else if (history === 'OWNED_PREDECESSOR') {
      const predecessor = before?.ratio;
      if (predecessor === undefined || !Number.isFinite(predecessor) || predecessor < 0 || predecessor > 1) {
        throw new Error(`${openingContext} group '${group.id}' hour ${hour} has no owned opening-memory predecessor.`);
      }
      rouvTheta = transition(predecessor);
    } else {
      // A raw component call cannot invent a Th-C or Th-D opening history.
      // Those modes own separate controllers on their annual paths.
      throw new Error(`Group '${group.id}' requires mode-specific opening management.`);
    }
    const successor: OpeningHistory = { hour, ratio: rouvTheta, occupied, operativeBefore: thetaOpPrev };
    if (ordinaryHistory === undefined) this.sharedAirOpeningHistory.set(group.id, successor);
    else ordinaryHistory.pending.set(group.id, successor);

    // Table 40 and Eq. 239 limit the equivalent opening area of each bay.
    // Rouv is re-scaled to preserve the requested section up to the cap:
    // Aouv,b = MIN(Rouv·Aouvmax,b ; Aouvmax_ac_PM,b).
    const openings: Array<{ azimuthDeg: number | undefined; tiltDeg: number; areaM2: number }> = [];
    const bayOpenings: NaturalVentilationOpeningTrace['bayOpenings'][number][] = [];
    let aouvTotal = 0;
    let aouvRequested = 0;
    let pmCapHitCount = 0;
    for (const w of groupWindows) {
      if (w.type === 'door') continue; // §5.13.1: not bays
      if (bufferedBays.has(w) || this.solarizedBufferRuntime.ownsInterface(w.id)) continue; // ✅ §5.13.1: only bays directly to outdoors contribute.
      const area = Number(w.area);
      const bayPath = `Building '${this.building.id}', group '${group.id}', bay '${w.id}'`;
      const rmax = openingFractions.get(w);
      if (rmax === undefined) {
        throw new Error(`${bayPath} has no prevalidated maximum opening fraction.`);
      }
      if (rmax === 0) continue; // §5.13.3.1: only Est_Ouvrable = 1 computes Rouv.
      const noiseZone = noiseByBay.get(w);
      if (noiseZone === undefined) {
        throw new Error(`${bayPath} has no prevalidated opening noise exposure.`);
      }
      // REQ-027 / AMB-023: own-bay Table 42 exposure, then Eq. 240.
      const cpr = computeCpr(hourOfDay, noiseZone, isHeatingSeasonWithoutCooling, occupied);
      const rouv = iocc * poccOuv * cpr * modExt * rouvTheta;
      const aouvMax = squareMeters(area * rmax);
      validateProtectedPmAirPassageDeclaration(w, bayPath);
      let pmState: BayPmAirPassageState;
      if (w.pmType === undefined) {
        pmState = { kind: 'no-protection' };
      } else {
        const pmClass = w.pmAirPassageClass;
        if (pmClass === undefined) {
          // The validator above always throws first; retain a local
          // narrowing guard so runtime mutation cannot reach Eq. 239.
          throw new Error(`${bayPath}.pmAirPassageClass (raw Typo_PM) is required.`);
        }
        pmState = {
          kind: 'protected',
          rprot: this.requireSameHourProtectedRprot(hour, group.id, w),
          pmClass,
        };
      }
      const aouvMaxAcPm = computeBayEffectiveMaximumOpening(aouvMax, pmState);
      const aouvRequestedB = rouv * aouvMax;
      const aouvB = Math.min(aouvRequestedB, aouvMaxAcPm);
      if (controlTraceByGroup) {
        bayOpenings.push({
          bayIndex: this.building.envelope.windows.indexOf(w),
          bayId: w.id,
          noiseZone,
          cpr,
          rouv,
          aouvMax,
          aouvRequested: squareMeters(aouvRequestedB),
          aouvTotal: squareMeters(aouvB),
        });
        aouvRequested += aouvRequestedB;
        if (aouvRequestedB > aouvMaxAcPm) pmCapHitCount++;
      }
      if (aouvB > 0) {
        openings.push({
          azimuthDeg: this.openingAzimuth(w.orientation),
          tiltDeg: w.inclination !== undefined ? Number(w.inclination) : 90,
          areaM2: aouvB,
        });
        aouvTotal += aouvB;
      }
    }

    // Our hypothesis WINDOWS_TO_UNHEATED_SPACES. They have no shutter here, and stand in the totals of a trace, not in its list of bays.
    for (const { area, aouvMaxFraction, orientation, inclination, noiseZone } of bufferWindows) {
      const open = iocc * poccOuv * computeCpr(hourOfDay, noiseZone, isHeatingSeasonWithoutCooling, occupied) * modExt * rouvTheta * area * aouvMaxFraction;
      if (open > 0) openings.push({ azimuthDeg: this.openingAzimuth(orientation), tiltDeg: inclination, areaM2: open });
      aouvTotal += open;
      aouvRequested += open;
    }

    // δtrav_surv — Table 43, prevalidated for every group at construction.
    // Collective housing consumes the explicit group-authored Boolean;
    // supported conventional usages cannot carry an override.
    const openingInputs = this.surventilationInputsByGroup.get(group);
    if (openingInputs === undefined) {
      throw new Error(
        `Missing prevalidated §5.13 opening inputs for group '${group.id}' (${group.name}).`
      );
    }
    const { traversant, httf } = openingInputs, { limitInSectorBefore, roofWindowsInSectors } = this.openingRules();
    const sors = traversant ? computeSors(openings, limitInSectorBefore, roofWindowsInSectors) : 0;

    // Vvent,c = Cvent × Vent (§3.2.3.8, Cvent = 0.9 conventional), the
    // same local wind correction the GPM law uses.
    if (!Number.isFinite(weather.windSpeed) || weather.windSpeed < 0) {
      throw new RangeError(`Invalid opening wind speed for group '${group.id}' at hour ${hour}.`);
    }
    const vventC = CVENT_LOCAL_WIND_CORRECTION * weather.windSpeed;

    // |θext(h) − θi,fin(h−1)|: groupTemp holds the previous solve's state
    const dTheta = Math.abs(weather.temperature - groupTemp.interior);

    const naturalVentFlow = computeSurventilationFlow(
      aouvTotal,
      sors,
      vventC,
      httf,
      dTheta,
      traversant
    );

    if (controlTraceByGroup) {
      controlTraceByGroup.set(group.id, {
        naturalVentilationFlow: cubicMetersPerHour(naturalVentFlow),
        openingStackHeightM: httf,
        bayOpenings,
        aouvRequested: squareMeters(aouvRequested),
        aouvTotal: squareMeters(aouvTotal),
        pmCapHitCount,
      });
    }
    return { flowRate: cubicMetersPerHour(naturalVentFlow),
      ...(controlTraceByGroup === undefined ? {} : { controlTrace: controlTraceByGroup.get(group.id)! }) };
  }

  /** Actual no-Hall singleton opening producer; called once per real hour after solar/GPM. */
  calculateSingletonBbioOpening(
    hour: number, weather: WeatherHour, temperatures: ReadonlyMap<string, NodeTemperatures>,
    authorizations: ReadonlyMap<string, { heatingAuthorized: boolean; coolingAuthorized: boolean }>,
    collectControlTrace: boolean
  ): SingletonBbioOpeningResult {
    const zone = this.building.zones[0];
    if (this.mode !== CalculationMode.TH_B || this.building.zones.length !== 1 || zone.groups.length !== 1 ||
        hour !== (this.lastSingletonOpeningHour === undefined ? 0 : this.lastSingletonOpeningHour + 1)) {
      throw new Error('Singleton Bbio opening production requires one real group and contiguous actual hours from0.');
    }
    const group = zone.groups[0];
    const thermal = temperatures.get(group.id), authorization = authorizations.get(group.id);
    if (thermal === undefined || authorization === undefined || typeof authorization.heatingAuthorized !== 'boolean' ||
        typeof authorization.coolingAuthorized !== 'boolean') throw new Error('Singleton Bbio opening is missing its actual thermal/season predecessor.');
    const result = this.calculateGroupNaturalOpening(hour, weather, zone, group, thermal, authorization,
      this.prepareNaturalOpeningInputs(), collectControlTrace,
      this.lastSingletonOpeningHour === undefined ? 'FIRST_SOURCE_TRANSITION' : 'OWNED_PREDECESSOR');
    this.lastSingletonOpeningHour = hour;
    return { hour, groupId: group.id, ...result };
  }

  /** Each actual opening owner, once after solar/GPM; no leakage pressure calculation. */
  calculateSharedZoneBbioOpenings(
    hour: number, weather: WeatherHour, temperatures: ReadonlyMap<string, NodeTemperatures>,
    authorizations: ReadonlyMap<string, { heatingAuthorized: boolean; coolingAuthorized: boolean }>,
    collectControlTrace: boolean, zone: Zone = this.building.zones[0]
  ): readonly SingletonBbioOpeningResult[] {
    const lastHour = this.lastSharedZoneOpeningHour.get(zone.id);
    if (this.mode !== CalculationMode.TH_B || !this.building.zones.includes(zone) || zone.groups.length < 2 ||
        (!isResidentialUsage(zone.usage) && !hasRooms(zone.usage)) ||
        hour !== (lastHour === undefined ? 0 : lastHour + 1)) {
      throw new Error('Shared-zone Bbio opening production requires one complete zone of homes, offices or teaching and contiguous actual hours from0.');
    }
    const inputs = this.prepareNaturalOpeningInputs();
    const owners = new Set<string>();
    for (const [bay, fraction] of inputs.openingFractions) {
      if (fraction === 0 || inputs.bufferedBays.has(bay) || this.solarizedBufferRuntime.ownsInterface(bay.id)) continue;
      if (this.isElsewhere(bay.groupId, [zone])) continue;
      if (!zone.groups.some(group => group.id === bay.groupId)) throw new Error(`Opening bay '${bay.id}' has no actual source-zone group owner.`);
      owners.add(bay.groupId);
    }
    for (const group of zone.groups) if (bufferWindowsOf(group, this.openingRules()).length) owners.add(group.id);
    const groups = zone.groups.filter(group => owners.has(group.id)).map(group => {
      const thermal = temperatures.get(group.id), authorization = authorizations.get(group.id);
      if (thermal === undefined || authorization === undefined || typeof authorization.heatingAuthorized !== 'boolean' ||
          typeof authorization.coolingAuthorized !== 'boolean') {
        throw new Error(`Shared-zone Bbio opening group '${group.id}' is missing its actual thermal/season predecessor.`);
      }
      return { group, thermal, authorization };
    });
    const history = lastHour === undefined ? 'FIRST_SOURCE_TRANSITION' : 'OWNED_PREDECESSOR';
    const results = groups.map(({ group, thermal, authorization }) => ({ hour, groupId: group.id,
      ...this.calculateGroupNaturalOpening(hour, weather, zone, group, thermal, authorization, inputs, collectControlTrace, history) }));
    this.lastSharedZoneOpeningHour.set(zone.id, hour);
    return results;
  }

  /** Whether the group is in a zone of the building other than these. */
  private isElsewhere(groupId: string, zones: readonly Zone[]): boolean {
    return this.building.zones.some(zone => !zones.includes(zone) && zone.groups.some(group => group.id === groupId));
  }

  /** Apply each group's seasonal opening law when calculating ventilation. `zones` leaves out those whose groups share their air. */
  calculateVentilation(
    hour: number,
    weather: WeatherHour,
    temperatures: Map<string, NodeTemperatures>,
    authorizations: { heatingAuthorized: boolean; coolingAuthorized: boolean }
      | ReadonlyMap<string, { heatingAuthorized: boolean; coolingAuthorized: boolean }>,
    collectControlTrace?: boolean,
    bbioPreviousAir?: ReadonlyMap<string, GroupAirEndpoint>,
    zones: readonly Zone[] = this.building.zones
  ): IntegratedVentilation {
    const ordinaryBbio = this.mode === CalculationMode.TH_B;
    if (ordinaryBbio) {
      const owners = zones.flatMap(zone => zone.groups.map(group => group.id));
      if (bbioPreviousAir === undefined || bbioPreviousAir.size !== owners.length || new Set(owners).size !== owners.length) {
        throw new Error('Ordinary Th-B ventilation requires exactly all actual owned Eq132 predecessors.');
      }
      for (const groupId of owners) {
        const previous = bbioPreviousAir.get(groupId);
        const thermal = temperatures.get(groupId);
        if (previous === undefined || previous === null || previous.groupId !== groupId || previous.endHour !== hour || thermal === undefined ||
            previous.air === undefined || previous.air === null || previous.air.temperature !== thermal.interior) {
          throw new Error(`Ordinary Th-B group '${groupId}' requires its actual same-hour humidity/thermal predecessor.`);
        }
        requireZoneMoistAir(previous.air, 'internal');
        if (hour === 0 && previous.air.humidityRatioProvenance !== 'generic-nonnegative-kg-per-kg') {
          throw new Error(`Ordinary Th-B group '${groupId}' requires a nonnegative caller-owned first humidity, not a calculated continuation at endHour0.`);
        }
      }
    } else if (bbioPreviousAir !== undefined) {
      throw new Error('The water of an ordinary Th-B cannot activate a Th-C/Th-D moisture policy.');
    }
    const bbioMoistureInletsByGroup = ordinaryBbio ? new Map<string, readonly DhMoistureInlet[]>() : undefined;
    const openingInputs = this.prepareNaturalOpeningInputs();
    const openingOwners = new Set<string>();
    const pendingOpeningHistory = new Map<string, OpeningHistory>();
    if (this.mode === CalculationMode.TH_B) {
      const groupIds = new Set(zones.flatMap(zone => zone.groups.map(group => group.id)));
      for (const [bay, fraction] of openingInputs.openingFractions) {
        if (fraction === 0 || openingInputs.bufferedBays.has(bay) || this.solarizedBufferRuntime.ownsInterface(bay.id)) continue;
        if (this.isElsewhere(bay.groupId, zones)) continue;
        if (!groupIds.has(bay.groupId)) throw new Error(`Opening bay '${bay.id}' has no actual group owner.`);
        openingOwners.add(bay.groupId);
      }
      for (const { groups } of zones) for (const group of groups) if (bufferWindowsOf(group, this.openingRules()).length) openingOwners.add(group.id);
      for (const groupId of openingOwners) {
        const thermal = temperatures.get(groupId);
        if (thermal === undefined || !Number.isFinite(thermal.interior) || !Number.isFinite(thermal.operative)) {
          throw new Error(`Th-B opening group '${groupId}' requires its actual thermal predecessor.`);
        }
        const authorization = 'get' in authorizations ? authorizations.get(groupId) : authorizations;
        if (authorization === undefined) throw new Error(`Missing seasonal authorization for group '${groupId}'.`);
        if (typeof authorization.heatingAuthorized !== 'boolean' || typeof authorization.coolingAuthorized !== 'boolean') {
          throw new Error(`Th-B opening group '${groupId}' requires actual Boolean seasonal authorizations.`);
        }
        const previous = this.ordinaryThBOpeningHistory.get(groupId);
        if (previous === undefined && hour !== 0) {
          throw new Error(`Th-B opening group '${groupId}' requires complete history starting at hour 0.`);
        }
        if (previous !== undefined && previous.hour !== hour - 1) {
          throw new Error(`Th-B opening group '${groupId}' requires contiguous hours: expected ${previous.hour + 1}, received ${hour}.`);
        }
      }
    }
    const ventilationByGroup = new Map<string, VentilationResults>();
    const defectVolumeFlowsByGroup = new Map<string, GroupEnvelopeVolumeFlows>();
    const defectMassFlowsByGroup = new Map<string, readonly number[]>();
    const controlTraceByGroup =
      collectControlTrace === true ? new Map<string, NaturalVentilationOpeningTrace>() : undefined;
    let totalHourlyAirRenewalCoefficient = wattsPerKelvin(0);
    let totalExteriorReferencedAirRenewalCoefficient = wattsPerKelvin(0);
    let totalConventionalBbioHventCoefficient = wattsPerKelvin(0);

    // §4.1.3.1 / REQ-037: the Eq. 49 occupancy mask and the §5.13 « hlég »
    // bands (Tableau 42 Cpr) are legal-time quantities — one coordinate for
    // both. The Th-B Figure 62 hysteresis runs in every occupied hour
    // (AMB-042 Option 3), so the 7h < hlég < 23h window no longer gates it.
    const { dayOfYear, hourOfDay } = scenarioTime(hour);

    for (const zone of zones) {
      for (const group of zone.groups) {
        const seasonalAuthorization = 'get' in authorizations
          ? authorizations.get(group.id) : authorizations;
        if (seasonalAuthorization === undefined) {
          throw new Error(`Missing seasonal authorization for group '${group.id}'.`);
        }
        const groupTemp = temperatures.get(group.id);
        if (groupTemp === undefined) {
          throw new Error(`Missing thermal predecessor for ventilation group '${group.id}' at hour ${hour}.`);
        }

        // Th-B resolves conventional supply and extract separately for
        // each group (AMB-005/019, REQ-009/017/030). The Cep/DH input
        // here represents one whole-building supply flow for one group.

        // Mode coefficient Cd/Cdep. Bbio: Cdep_BBio = 1 (Eq. 414). Cep/DH:
        // Cdep = 1.30 (Tableau 58).
        const CdOrCdep = this.mode === CalculationMode.TH_B ? 1.0 : 1.3;

        // Cfr — coefficient de fuite du réseau. For Bbio, Tableau 59 sets
        // Kres = 0 ("Cas de l'aération et du BBio"), so network leakage
        // (Eqs 419-420) is exactly zero and Cfr = 1 (Eqs 2558/2559). No
        // duct-surface model is carried here (AcondRep = 0). The explicit
        // Kres = 0 records the regulatory reason.
        const Kres = 0; // m³/(s·m²) sous 1 Pa — Tableau 59, Bbio/aération row
        const AcondRep = 0; // m² — no duct-surface model in the Bbio path
        const dP = 0; // Pa — leakage is zero at Kres=0 regardless of dP

        // A whole-building value cannot establish a distribution across groups.
        let weightedSupplyFlow: number;
        let weightedExtractFlow: number | undefined;
        if (this.mode === CalculationMode.TH_B) {
          const resolved = this.resolveConventionalBbioVentilationFlows(
            zone,
            group,
            dayOfYear,
            hourOfDay
          );
          weightedSupplyFlow = getRawValue(resolved.supply);
          weightedExtractFlow = getRawValue(resolved.extract);
        } else {
          const declared = this.building.envelope?.mechanicalVentilationFlow;
          if (declared === undefined || !isFinite(declared) || declared <= 0) {
            throw new Error(
              `Cep/DH (mode ${this.mode}) requires a positive finite declared mechanical ` +
                `ventilation flow (envelope.mechanicalVentilationFlow). ` +
                `Received ${declared}. The Bbio conventional flow ` +
                `applies only to Th-B.`
            );
          }
          const totalGroups = this.building.zones.reduce((n, z) => n + z.groups.length, 0);
          if (totalGroups > 1) {
            throw new Error(
              `Declared whole-building mechanical ventilation flow (${declared} m³/h) cannot be ` +
                `distributed across ${totalGroups} thermal groups. Cep/DH ` +
                `requires a single group for a whole-building ` +
                `ventilation declaration.`
            );
          }
          // The declaration contains no independent extract flow.
          weightedSupplyFlow = declared; // m³/h
          weightedExtractFlow = undefined;
        }

        // Eqs. 419–420 yield zero duct leakage for Kres = 0, hence Cfr = 1.
        const leakageFlow = 3600 * Kres * AcondRep * Math.pow(dP, 2 / 3); // m³/h
        const Cfr =
          AcondRep > 0 && weightedSupplyFlow > 0
            ? Math.max(1.0, 1 + leakageFlow / (CdOrCdep * weightedSupplyFlow))
            : 1.0;

        const supplyHygieneRate = CdOrCdep * Cfr * weightedSupplyFlow;
        const extractHygieneRate =
          weightedExtractFlow === undefined
            ? undefined
            : CdOrCdep * Cfr * weightedExtractFlow;

        const ordinaryHistory = openingOwners.has(group.id)
          ? { previous: this.ordinaryThBOpeningHistory.get(group.id), pending: pendingOpeningHistory } : undefined;
        const history = ordinaryHistory === undefined ? 'NO_OPENING_HISTORY'
          : ordinaryHistory.previous === undefined ? 'FIRST_SOURCE_TRANSITION' : 'OWNED_PREDECESSOR';
        const opening = this.calculateGroupNaturalOpening(hour, weather, zone, group, groupTemp,
          seasonalAuthorization, openingInputs, collectControlTrace === true, history, ordinaryHistory);
        const naturalVentFlow = getRawValue(opening.flowRate);
        if (controlTraceByGroup && opening.controlTrace) controlTraceByGroup.set(group.id, opening.controlTrace);

        // REQ-020: humidityRatio is already in kg/kg. Input conversion
        // from we0 in g/kg occurs once, before the thermal step.
        const externalAir = createWeatherExternalAirState(weather, bbioAirDensity(this.bbioProfile, zone.usage));

        // ------------------------------------------------------------------
        // REQ-023: Annexe III §5.6 leakage balance (Eqs. 135–137, 151, 161,
        // 167) solved for P_ib with the five Tableau 29 defects.
        // ------------------------------------------------------------------
        const infiltrationGeometry = this.infiltrationGeometryByGroup.get(group.id);
        if (infiltrationGeometry === undefined) {
          throw new Error(
            `Missing §5.6 infiltration geometry for group ${group.id}. ` +
              'Infiltration is calculation-critical and cannot default to 0 m³/h.'
          );
        }

        // Eq. 167 uses separately weighted Th-B supply and extract (Cd/Cfr).
        // Supply air leaves the Eq. 133 exchanger at ε = 0.5 (REQ-009)
        // with exterior humidity (§6.1 Eq. 381). The Cep/DH input here
        // lacks extract flow, so its mechanical balance is unavailable.
        let infiltrationMechanicalTerms: InfiltrationMechanicalTerms;
        if (this.mode === CalculationMode.TH_B) {
          if (extractHygieneRate === undefined) {
            throw new Error(
              `Internal residential Bbio topology error for group '${group.id}': ` +
                'Eq. 167 needs the separately resolved extract flow and it is absent.'
            );
          }
          const thBSupplyTemperature = VentilationCalculator.calculateSupplyTemperature(
            externalAir.temperature,
            celsius(groupTemp.interior),
            VENTILATION_CONSTANTS.THB_HEAT_RECOVERY_EFFICIENCY
          );
          infiltrationMechanicalTerms = {
            kind: 'explicit',
            supplyFlow: cubicMetersPerHour(supplyHygieneRate),
            supplyAir: createSupplyAirStateFromExternal(thBSupplyTemperature, externalAir),
            extractFlow: cubicMetersPerHour(extractHygieneRate),
          };
        } else {
          infiltrationMechanicalTerms = {
            kind: 'unavailable',
            reason:
              `Cep/DH mode ${this.mode} declares a whole-building supply flow and no extract ` +
              'flow. The Eq. 167 mechanical balance is unavailable.',
          };
          if (!this.hasWarnedAboutInfiltrationMechanicalTerms) {
            logger.warn(
              `Infiltration (REQ-023): ${infiltrationMechanicalTerms.reason} The leakage ` +
                'balance is solved with the envelope defects only — not the Eq. 167 balance.'
            );
            this.hasWarnedAboutInfiltrationMechanicalTerms = true;
          }
        }

        // AMB-165: this balance has no term for the air inlets of the project.
        const infiltration = solveGroupInfiltration({
          geometry: infiltrationGeometry,
          externalAir,
          indoorTemp: celsius(groupTemp.interior),
          ...(ordinaryBbio ? { indoorAir: bbioPreviousAir!.get(group.id)!.air } : {}),
          // V_ventc — « Vitesse du vent au pas de temps h » (§5.6.2 Tableau 21) is
          // the §3.2 output Vvent,c = Cvent × Vent, Cvent = 0,9 conventional
          // (§3.2.3.8; §3.1.3.9 gives Vent(h) as the weather-file wind). Same
          // correction the §5.13 surventilation law and the GPM wind rule apply.
          windSpeed: metersPerSecond(
            CVENT_LOCAL_WIND_CORRECTION * getRawValue(weather.windSpeed)
          ),
          mechanical: infiltrationMechanicalTerms,
        });
        // §5.6.3.10.1: the entering leakage Q_v,def,entr feeds the air-renewal
        // streams. The nominal 4 Pa flow does not enter the balance.
        const effectiveGroupInfiltration = infiltration.enteringFlow;
        defectVolumeFlowsByGroup.set(group.id, {
          leakageEnteringM3PerH: infiltration.enteringFlow,
          leakageLeavingM3PerH: infiltration.leavingFlow,
        });
        // Preserve every signed Eq161 donor-density result; volumes cannot recover this operand.
        defectMassFlowsByGroup.set(group.id, infiltration.components.map(component => component.massFlow));

        // REQ-009: Th-B fixes epsilon=0.5 inside
        // VentilationCalculator.calculateThBVentilation. Project-system
        // efficiency remains an explicit Cep/DH input and cannot select the
        // Th-B convention.
        if (this.mode === CalculationMode.TH_B && !this.hasWarnedAboutVentOverrides) {
          const overrides: string[] = [];

          if (this.ventilationConfig?.heatRecoveryEfficiency !== undefined) {
            overrides.push(
              `actualHeatRecoveryEfficiency=${this.ventilationConfig.heatRecoveryEfficiency}`
            );
          }

          // Check for non-zero fan power
          if (
            this.ventilationConfig?.fanPower &&
            getRawValue(this.ventilationConfig.fanPower) !== 0
          ) {
            overrides.push(`fanPower=${getRawValue(this.ventilationConfig.fanPower)}W`);
          }

          if (overrides.length > 0) {
            logger.warn(
              'Th-B convention applied: explicit conventional supply/extract flows, ' +
                'epsilon=0.5, fan_power=0W; ' +
                `project inputs ignored per REQ-009: ${overrides.join(', ')}`
            );
            this.hasWarnedAboutVentOverrides = true;
          }
        }

        const additionalFlows = {
          natural: cubicMetersPerHour(naturalVentFlow),
          infiltration: effectiveGroupInfiltration,
        };
        let ventResult: VentilationResults;
        if (this.mode === CalculationMode.TH_B) {
          if (extractHygieneRate === undefined) {
            throw new Error(
              `Internal residential Bbio topology error for group '${group.id}': ` +
                'the separately resolved extract flow disappeared before calculation.'
            );
          }
          ventResult = VentilationCalculator.calculateThBVentilation(
            {
              supply: cubicMetersPerHour(supplyHygieneRate),
              extract: cubicMetersPerHour(extractHygieneRate),
            },
            externalAir,
            celsius(groupTemp.interior),
            additionalFlows
          );
          if (bbioMoistureInletsByGroup !== undefined) {
            // Reuse the actual stream operator with the same named operands as the heat pass;
            // never reconstruct mass from Hgei, infer donor water, or reuse an aggregate volume.
            const state = VentilationCalculator.calculateVentilationState({
              flowRate: cubicMetersPerHour(supplyHygieneRate), extractFlowRate: cubicMetersPerHour(extractHygieneRate),
              heatRecoveryEfficiency: VENTILATION_CONSTANTS.THB_HEAT_RECOVERY_EFFICIENCY,
            }, externalAir, celsius(groupTemp.interior), additionalFlows);
            bbioMoistureInletsByGroup.set(group.id,
              [state.mechanicalVentilation, state.naturalVentilation, state.infiltration]
                .filter(stream => stream.massFlow > 0)
                .map(stream => ({ id: stream.type, massFlowKgPerS: stream.massFlow, humidityKgPerKg: stream.humidityRatio })));
          }
        } else {
          const configuredEfficiency = this.ventilationConfig?.heatRecoveryEfficiency;
          if (configuredEfficiency === undefined) {
            throw new Error(
              `Cep/DH mode ${this.mode} requires ventilationConfig.heatRecoveryEfficiency; ` +
                'a regulatory system parameter cannot default to 0.7.'
            );
          }
          ventResult = VentilationCalculator.calculateVentilation(
            {
              flowRate: cubicMetersPerHour(supplyHygieneRate),
              heatRecoveryEfficiency: configuredEfficiency,
            },
            externalAir,
            celsius(groupTemp.interior),
            additionalFlows
          );
        }

        ventilationByGroup.set(group.id, ventResult);
        totalHourlyAirRenewalCoefficient = wattsPerKelvin(
          getRawValue(totalHourlyAirRenewalCoefficient) +
            getRawValue(ventResult.hourlyAirRenewalCoefficient)
        );
        totalExteriorReferencedAirRenewalCoefficient = wattsPerKelvin(
          getRawValue(totalExteriorReferencedAirRenewalCoefficient) +
            getRawValue(ventResult.exteriorReferencedAirRenewalCoefficient)
        );
        if (this.mode === CalculationMode.TH_B) {
          if (ventResult.conventionalBbioHventCoefficient === undefined) {
            throw new Error(
              `Missing Eq. 382 Hvent output for Th-B ventilation group '${group.id}'.`
            );
          }
          totalConventionalBbioHventCoefficient = wattsPerKelvin(
            getRawValue(totalConventionalBbioHventCoefficient) +
              getRawValue(ventResult.conventionalBbioHventCoefficient)
          );
        }
      }
    }

    const result: IntegratedVentilation = {
      ...(bbioMoistureInletsByGroup === undefined ? {} : { bbioMoistureInletsByGroup }),
      byGroup: ventilationByGroup,
      defectVolumeFlowsByGroup,
      defectMassFlowsByGroup,
      totalHourlyAirRenewalCoefficient,
      totalExteriorReferencedAirRenewalCoefficient,
      ...(this.mode === CalculationMode.TH_B
        ? { totalConventionalBbioHventCoefficient }
        : {}),
    };
    if (controlTraceByGroup) result.controlTraceByGroup = controlTraceByGroup;
    // A later group, air-state conversion or pressure/ventilation refusal must
    // not publish any opening successor from this failed pass.
    for (const [groupId, successor] of pendingOpeningHistory) this.ordinaryThBOpeningHistory.set(groupId, successor);
    return result;
  }

  /**
   * Get weather data for specific hour
   */
  getWeatherForHour(hour: number): WeatherHour {
    // Use the getHour method from AnnualWeatherData
    return this.climateData.getHour(hour);
  }

  /**
   * Convert a compass label or explicit Annex azimuth to north-origin degrees
   */
  private orientationToAzimuth(orientation: EnvelopeOrientation): number {
    if (orientation === Orientation.HORIZONTAL) {
      // Azimuth is geometrically irrelevant for a horizontal surface, but an
      // explicit value keeps the solar-surface contract total.
      return 0;
    }
    return orientationToRepositoryAzimuth(orientation);
  }
}
