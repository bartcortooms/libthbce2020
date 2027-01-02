/**
 * REQ-086: one building-level, grid-connected photovoltaic field and its own inverter
 * (Annexe III ch. 12, S1_PV_installation / S2_PV_global / C_PV_capteur / C_PV_onduleurs,
 * A 49547–49970; J 53723–54139). Hourly electricity delivered to the grid side of the
 * inverter, `Pond` (W over the one-hour step, so Wh).
 *
 * Interpretations used for this field (REQ-086)
 * - Apply the calculation values of Pc, μ and NOCT (A 49749–49781) throughout,
 *   including Eq. 2366 for ηstc. The default of PACnom takes Pc as it was entered (AMB-237).
 * - Certified values are entered directly (A 49751), giving a multiplier of 1.
 *   Section 8.23.3.1 (A 27084) likewise applies no pivot correction.
 * - For Fopt the 2020 printing sets « −1 » inside the denominator of
 *   1/cos(…) (A 49867), which diverges at normal incidence; the Th-BCE 2012 printing (same method,
 *   p. 1135) prints 1 − 0,05·(1/cos(MIN(87,x)·π/180) − 1). The 2012 form is implemented.
 * - « Vent » is an input of Tableaux 325/327 but enters no equation; it is not read.
 * - Near masks do not apply to a PV sensor at any tilt (§3.2 A 1083–1085 lists only vertical opaque
 *   walls, thermal bridges, bays and buffer-space glazing); only far masks act, on the
 *   direct component (§3.2.3.13–16 Eqs22–25).
 */
import type { WeatherData } from '../climate/types.js';
import { requireWeatherSolarAngles } from '../climate/weather-solar-angles.js';
import { calculateWeatherIncidenceCosine, calculateWeatherSurfaceIrradiance } from '../solar/surface-irradiance.js';
import { calculateAzimuthalMaskDirectFactor, validateAzimuthalMasks, type AzimuthalMask } from '../solar/azimuthal-mask.js';
import { annexAzimuthDegrees, orientationToRepositoryAzimuth } from '../solar/orientation-conventions.js';
import { hours, radians, wattHours, type WattHours } from '../../utils/units.js';

// ── Conventional constants (Tableaux 326, 327, 329, 330; Eqs2368–2369) ─────────────────

/** ✅ Tableau 327 « τα … Conv. 0.9 » (A 49735). */
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §12.3.2, Tableau327 (A49735): τα=0.9; dimensionless transmission-absorption coefficient.
 */
export const PV_TAU_ALPHA = 0.9;
/** ✅ Tableau 327 « Fm Coefficient de perte par connectique et missmatch … 0.97 » (A 49736). */
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §12.3.2, Tableau327 (A49736): Fm=0.97; dimensionless connection/mismatch loss factor.
 */
export const PV_CONNECTION_MISMATCH_FACTOR = 0.97;
/** ✅ Eq2368 « U2 = 5 W/m².K » (A 49800); Tableau 327 Conv. 5. */
export const PV_SKY_EXCHANGE_U2 = 5;
/** ✅ Tableau 327 « ΔTc,r … Conv. −13 °C » (A 49707). */
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §12.3.2, Tableau327 (A49707): ΔTc,r=-13°C, a temperature difference, not an absolute Kelvin temperature.
 */
export const PV_REFERENCE_SKY_DELTA_C = -13;
/** ✅ Eq2369 Fr = (1 + cos 30°)/2 (A 49808). */
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §12.3.3.1, Eq2369 (A49808): Fr=(1+cos(30°))/2; dimensionless derived factor.
 * Degrees are converted to radians for Math.cos; this is not an independently prescribed decimal.
 */
export const PV_REFERENCE_SKY_FACTOR = (1 + Math.cos(30 * Math.PI / 180)) / 2;
/** Our own hypotheses, for a comparison only: see the register in official-differences.ts. The published method has none. */
export interface PanelHypotheses {
  /** INVERTER_CURVE_POINTS */
  readonly listedLoads?: boolean;
  /** PANEL_TILT_AS_RADIANS */
  readonly degreesAsRadians?: boolean;
}
const REFERENCE_SKY_FACTOR_IN_RADIANS = (1 + Math.cos(30)) / 2;
/** ✅ Tableau 326 « alb Albédo du sol pour le rayonnement solaire … 0,2 » (A 49644). */
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §12.2.2, Tableau326 (A49644): alb=0.2; dimensionless ground albedo.
 */
export const PV_GROUND_ALBEDO = 0.2;
/** ✅ Tableau 330 « ηONDBASE Rendement électrique par défaut … 0.9 » (A 49930). */
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §12.4.2, Tableau330 (A49930): ηONDBASE=0.9, dimensionless.
 * Used only by the explicitly selected NO_INFORMATION efficiency route (§12.4.3 case1).
 */
export const PV_INVERTER_BASE_EFFICIENCY = 0.9;
/** ✅ §12.4.3 « LIM = 0 si PPV > 1.15 PAC NOM » (A 49969). */
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §12.4.3 (A49969): LIM=0 if PPV>1.15 PACNOM, else1.
 * Dimensionless input-power ratio; the printed condition is strict, so equality remains admitted.
 */
export const PV_INVERTER_SHUTDOWN_RATIO = 1.15;
/** ✅ §12.4.3 « P_AC NOM = 0.8 × N × Pc » when the user does not know it (A 49945). */
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §12.4.3 (A49945): PACNOM=0.8×N×Pc when PACnom is unknown.
 * Use this multiplier only for SOURCE_DEFAULT, with Pc as it was entered (AMB-237).
 */
export const PV_DEFAULT_AC_NOMINAL_FRACTION = 0.8;
/** ✅ §12.4.3 case 1/2 break point « ηOND(0.2) » (A 49955, 49961). */
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §12.4.3 cases1/2 (A49955/49961): ηOND(0.2)=ηONDBASE or ηEU.
 * Dimensionless load-ratio breakpoint in the two printed piecewise-linear curves.
 */
export const PV_INVERTER_KNEE_RATIO = 0.2;
/** ✅ §12.4.3 case 3 « Xi = [0.05, 0.1, 0.25, 0.50, 0.75, 1] comme demandé par CEI61683 » (A 49964). */
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §12.4.3 case3 (A49964): mandatory Xi=[0.05,0.1,0.25,0.50,0.75,1].
 * Dimensionless load ratios for measured ηi; extra points remain allowed by the existing declaration contract.
 */
export const PV_INVERTER_REQUIRED_CURVE_RATIOS = Object.freeze([0.05, 0.1, 0.25, 0.5, 0.75, 1] as const);
/** ✅ Eq2372 « Max(1 10^-4, G) » (A 49843; 2012 printing « Max(110−4, G) »). */
export const PV_LOG_IRRADIANCE_FLOOR = 1e-4;
/** ✅ Fopt « MIN(87, x) » (A 49867). */
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §12.3.3.2, Fopt (A49867–49868): MIN(87,x), with x in degrees.
 * The 2020 method specifies the cap. The denominator follows Th-BCE 2012 p. 1135 (REQ-086).
 */
export const PV_OPTICAL_ANGLE_CAP_DEG = 87;
/** ✅ Fopt coefficient « 0.05 » (A 49867). */
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §12.3.3.2, Fopt (A49867): dimensionless coefficient0.05.
 * The denominator follows Th-BCE 2012 p. 1135 (REQ-086).
 */
export const PV_OPTICAL_LOSS_COEFFICIENT = 0.05;
/** ✅ Eq22 « Si cos(φ) ≥ 10^-5 » (A 1587). */
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §3.2.3.13.1, Eq22 branch (A1587): cos(φ)≥10^-5.
 * Dimensionless threshold for the vertical far-mask direct-ray calculation; no angular-unit conversion is implied.
 */
const VERTICAL_MASK_COS_THRESHOLD = 1e-5;

export type PhotovoltaicTechnology = 'MONOCRYSTALLINE_SILICON' | 'MULTICRYSTALLINE_SILICON' | 'CDTE' | 'CIS' |
  'AMORPHOUS_SILICON' | 'OTHER';
/**
 * @source 🔧 Engineering API spelling of the six categories in Arrêté du 4 août 2021, Annexe III §12.3.3.1, Tableau328 (A49744–49748).
 * Mono-/multi-crystalline Si, CdTe, CIS, amorphous Si and other; strings are representation labels, not prescribed regulatory identifiers or quantities.
 */
const TECHNOLOGIES: readonly PhotovoltaicTechnology[] = ['MONOCRYSTALLINE_SILICON', 'MULTICRYSTALLINE_SILICON',
  'CDTE', 'CIS', 'AMORPHOUS_SILICON', 'OTHER'];

/**
 * ✅ Tableau 329 (A 49784): Γ « source ND », default 0.07 / 0.07 / 0.00 / 0.07 / 0.00 / 0.07 for
 * mono-Si / multi-Si / CdTe / CIS / a-Si / autre; only these conventional values exist.
 */
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §12.3.3.1, Tableau329 (A49784): Γ source ND; conventional values
 * mono-Si/multi-Si/CdTe/CIS/amorphous-Si/other =0.07/0.07/0/0.07/0/0.07, dimensionless.
 * English keys map Tableau328 categories; they do not establish manufacturer-specific performance.
 */
export const PV_LOW_LIGHT_CORRECTION: Readonly<Record<PhotovoltaicTechnology, number>> = Object.freeze({
  MONOCRYSTALLINE_SILICON: 0.07, MULTICRYSTALLINE_SILICON: 0.07, CDTE: 0, CIS: 0.07, AMORPHOUS_SILICON: 0, OTHER: 0.07,
});
/** ✅ A 49776: μ_util_min 0,00425 / 0,00433 / 0,00208 / 0,00325 / 0,00175 / 0,00433 °C⁻¹. */
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §12.3.3.1 (A49776): μ_util_min for mono-Si/multi-Si/CdTe/CIS/amorphous-Si/other
 * =0.00425/0.00433/0.00208/0.00325/0.00175/0.00433 °C^-1 (equivalently K^-1 for temperature increments).
 * Apply only to DECLARED or SOURCE_DEFAULT values.
 */
export const PV_MU_UTIL_MIN: Readonly<Record<PhotovoltaicTechnology, number>> = Object.freeze({
  MONOCRYSTALLINE_SILICON: 0.00425, MULTICRYSTALLINE_SILICON: 0.00433, CDTE: 0.00208, CIS: 0.00325,
  AMORPHOUS_SILICON: 0.00175, OTHER: 0.00433,
});
/** ✅ A 49778 « NOCT_util_min = 40 °C ». */
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §12.3.3.1 (A49778): NOCT_util_min=40°C, absolute Celsius temperature.
 * Apply only to DECLARED or SOURCE_DEFAULT values.
 */
export const PV_NOCT_UTIL_MIN_C = 40;
/** ✅ §12.3.3.1 status multipliers, A 49749–49771; certified « saisie directe » ×1 (A 49751). */
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §12.3.3.1 (A49751–49769): certified direct entry ×1; justified Pc×0.9;
 * declared Pc×0.8; default entered Pc×0.8. Dimensionless multipliers on watts; Pc remains required on every route.
 */
const PC_FACTOR = { CERTIFIED: 1, JUSTIFIED: 0.9, DECLARED: 0.8, SOURCE_DEFAULT: 0.8 } as const;
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §12.3.3.1 (A49751–49764): certified direct entry ×1; justified μ/NOCT×1.10;
 * declared μ/NOCT×1.20 before their printed Max floors. Dimensionless multipliers on μ (K^-1) and NOCT (°C);
 * separate branches preserve each quantity’s own status and floors.
 */
const MU_NOCT_FACTOR = { CERTIFIED: 1, JUSTIFIED: 1.1, DECLARED: 1.2 } as const;
/** ✅ A 49769–49771: the default route uses 1,20 × the util_min value. */
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §12.3.3.1 (A49769–49771): default μ=1.20×μ_util_min and NOCT=1.20×NOCT_util_min.
 * Dimensionless multiplier, used only when the corresponding quantity explicitly elects SOURCE_DEFAULT.
 */
const DEFAULT_ROUTE_FACTOR = 1.2;
/** ✅ §12.3.3.2 « Définition de CT »: free back 1, confined back 2, other 1,5; « Valeur par défaut : δ=2 » (A 49881–49884). */
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §12.3.3.2, definition of CT (A49881–49884): free rear1, confined rear2, other1.5;
 * printed default2. Dimensionless CT values; SOURCE_DEFAULT_CONFINED explicitly elects that source route.
 * English keys are engineering labels for the printed cases.
 */
const REAR_CONFINEMENT = { FREE_BACK: 1, CONFINED_BACK: 2, OTHER: 1.5, SOURCE_DEFAULT_CONFINED: 2 } as const;
export type PhotovoltaicRearConfinement = keyof typeof REAR_CONFINEMENT;

// ── Declaration ──────────────────────────────────────────────────────────────────────

/** Pc « saisie » with its status; the default route still requires the entered value (A 49768). */
export interface PhotovoltaicPeakPower {
  readonly status: 'CERTIFIED' | 'JUSTIFIED' | 'DECLARED' | 'SOURCE_DEFAULT';
  readonly valueW: number;
}
export type PhotovoltaicTemperatureCoefficient =
  | { readonly status: 'CERTIFIED' | 'JUSTIFIED' | 'DECLARED'; readonly perKelvin: number }
  | { readonly status: 'SOURCE_DEFAULT' };
export type PhotovoltaicNoct =
  | { readonly status: 'CERTIFIED' | 'JUSTIFIED' | 'DECLARED'; readonly valueC: number }
  | { readonly status: 'SOURCE_DEFAULT' };
/** Eq22 far mask by a vertical plane; the field is small relative to it (§3.2.3.13.1). */
export interface PhotovoltaicVerticalFarMask {
  /** d_E, m. */
  readonly distanceM: number;
  /** hp_E above the field centre, m. */
  readonly heightAboveFieldCentreM: number;
}
export type PhotovoltaicFarMasks =
  | { readonly kind: 'NO_FAR_MASK'; readonly source: string }
  | { readonly kind: 'DECLARED'; readonly azimuthalMasks: readonly AzimuthalMask[];
      readonly verticalPlanes: readonly PhotovoltaicVerticalFarMask[] };
export type PhotovoltaicInverterEfficiency =
  | { readonly kind: 'NO_INFORMATION' }
  | { readonly kind: 'EUROPEAN'; readonly etaEu: number }
  | { readonly kind: 'MEASURED_CURVE'; readonly points: readonly { readonly loadRatio: number; readonly efficiency: number }[] };
export interface PhotovoltaicInverter {
  readonly inverterId: string;
  readonly acNominalPower: { readonly kind: 'DECLARED'; readonly valueW: number } | { readonly kind: 'SOURCE_DEFAULT' };
  readonly efficiency: PhotovoltaicInverterEfficiency;
}
export interface PhotovoltaicField {
  readonly fieldId: string;
  /** Plain PV modules only; PVT, TWIDO, R-Sun and R-Volt are other components. */
  readonly moduleKind: 'PHOTOVOLTAIC_MODULES';
  readonly technology: PhotovoltaicTechnology;
  /** N. */
  readonly moduleCount: number;
  readonly peakPower: PhotovoltaicPeakPower;
  readonly temperatureCoefficient: PhotovoltaicTemperatureCoefficient;
  readonly noct: PhotovoltaicNoct;
  /** S « Surface ensoleillée du module en œuvre », m² per module. */
  readonly moduleSunlitAreaM2: number;
  readonly rearConfinement: PhotovoltaicRearConfinement;
  /** β, 0° horizontal facing up … 90° vertical (Tableau 326). */
  readonly tiltDeg: number;
  /** α, Tableau 326: 0° South, 90° West, 180° North, 270° East (the Annexe §3.2.2 convention). */
  readonly azimuthDeg: number;
  readonly farMasks: PhotovoltaicFarMasks;
  /** One inverter per field (S1_PV_installation assembly). */
  readonly inverter: PhotovoltaicInverter;
}
export interface BuildingPhotovoltaicInstallation {
  readonly kind: 'BUILDING_PHOTOVOLTAIC';
  /**
   * `BUILDING_SUPPORTED`: on the building or on something built onto it (Annexe II §3.7.2, p. 50). `PROJECT_OF_ONE_BUILDING`: any other panels of a project.
   * They are shared out by what each building uses, so the only building has them all (Eq. 2525, AMB-682). Those of a project with more buildings are not calculated.
   */
  readonly attribution: 'BUILDING_SUPPORTED' | 'PROJECT_OF_ONE_BUILDING';
  /** J 2014: only grid-connected installations. */
  readonly gridConnection: 'GRID_CONNECTED';
  /** J 2014: only installations in the building permit. */
  readonly buildingPermit: 'IN_BUILDING_PERMIT';
  /**
   * How many homes the building has. Required from 2 homes up (AMB-224): the fields are those of the whole building, and each
   * hour of theirs is set against the electricity of all its homes. In a building of two zones, count the homes of both.
   */
  readonly homes?: number;
  readonly fields: readonly PhotovoltaicField[];
}

export class PhotovoltaicDeclarationError extends Error {
  constructor(readonly inputPath: string, readonly kind: 'MISSING_INPUT' | 'UNSUPPORTED_SCOPE' | 'INVALID_DECLARATION',
    message: string) {
    super(message);
    this.name = 'PhotovoltaicDeclarationError';
  }
}
const refuse = (path: string, kind: PhotovoltaicDeclarationError['kind'], message: string) =>
  new PhotovoltaicDeclarationError(path, kind, message);
const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

/**
 * @source 🔧 Engineering closed input-key contract for BuildingPhotovoltaicInstallation; unitless API labels.
 * Annexe III §12.3.1 supplies field/inverter assembly; Annexe II §3.7.2 (J2014/2026) supplies grid/permit and building attribution scope.
 * The source does not prescribe these TypeScript names, metadata labels, or the closed-key admission mechanism.
 */
const INSTALLATION_KEYS = ['kind', 'attribution', 'gridConnection', 'buildingPermit', 'fields'] as const;
/**
 * @source 🔧 Engineering closed input-key contract for PhotovoltaicField; unitless API labels.
 * Annexe III Tableaux326/327/328 and §12.3.1 supply the physical operands/categories and field/inverter assembly.
 * Field IDs/module-kind labels and these TypeScript spellings are representation choices, not regulatory numeric parameters.
 */
const FIELD_KEYS = ['fieldId', 'moduleKind', 'technology', 'moduleCount', 'peakPower', 'temperatureCoefficient', 'noct',
  'moduleSunlitAreaM2', 'rearConfinement', 'tiltDeg', 'azimuthDeg', 'farMasks', 'inverter'] as const;
/**
 * @source 🔧 Engineering closed input-key contract for PhotovoltaicInverter; unitless API labels.
 * Annexe III Tableau330 / §12.4.3 supply PACnom (W) and the three dimensionless efficiency routes.
 * Inverter IDs and these TypeScript spellings are representation choices, not source-mandated identifiers.
 */
const INVERTER_KEYS = ['inverterId', 'acNominalPower', 'efficiency'] as const;
/**
 * @source 🔧 Engineering closed input-key contract for PhotovoltaicVerticalFarMask; unitless API labels.
 * Annexe III Tableau326 and §3.2.3.13.1 Eq22 supply dE and hpE (both metres).
 * These TypeScript spellings and closed-key rejection are engineering representation/admission choices.
 */
const VERTICAL_PLANE_KEYS = ['distanceM', 'heightAboveFieldCentreM'] as const;
/**
 * @source 🔧 Engineering closed input-key contract for measured inverter points; unitless API labels.
 * Annexe III §12.4.3 case3 supplies dimensionless Xi and ηi and linear interpolation/extrapolation.
 * loadRatio/efficiency are engineering spellings; the source does not prescribe this object shape.
 */
const CURVE_POINT_KEYS = ['loadRatio', 'efficiency'] as const;
/**
 * @source 🔧 Engineering branch-specific closed input-key contract; unitless API labels, not a regulatory parameter table.
 * Annexe III §12.3.3.1 supplies Pc/μ/NOCT status alternatives; §12.4.3 supplies PACnom/efficiency alternatives;
 * §§3.2.3.13–15 supply vertical/azimuthal/deciduous far-mask operands. Numeric units live on the explicit declaration fields.
 * NO_FAR_MASK provenance, English discriminants and rejection of extra keys are engineering admission choices; no missing physical input is defaulted.
 */
const BRANCH_KEYS = {
  peakPower: { CERTIFIED: ['status', 'valueW'], JUSTIFIED: ['status', 'valueW'], DECLARED: ['status', 'valueW'],
    SOURCE_DEFAULT: ['status', 'valueW'] },
  temperatureCoefficient: { CERTIFIED: ['status', 'perKelvin'], JUSTIFIED: ['status', 'perKelvin'],
    DECLARED: ['status', 'perKelvin'], SOURCE_DEFAULT: ['status'] },
  noct: { CERTIFIED: ['status', 'valueC'], JUSTIFIED: ['status', 'valueC'], DECLARED: ['status', 'valueC'],
    SOURCE_DEFAULT: ['status'] },
  farMasks: { NO_FAR_MASK: ['kind', 'source'], DECLARED: ['kind', 'azimuthalMasks', 'verticalPlanes'] },
  azimuthalMask: { permanent: ['kind', 'horizon'], deciduous: ['kind', 'horizon', 'vegetationStart', 'vegetationEnd'] },
  acNominalPower: { DECLARED: ['kind', 'valueW'], SOURCE_DEFAULT: ['kind'] },
  efficiency: { NO_INFORMATION: ['kind'], EUROPEAN: ['kind', 'etaEu'], MEASURED_CURVE: ['kind', 'points'] },
} as const satisfies Record<string, Record<string, readonly string[]>>;

interface Issues { stray: PhotovoltaicDeclarationError[]; missing: PhotovoltaicDeclarationError[] }

/** A near mask is a stray key with its own source reason: A 1085 limits near masks to vertical walls and bays. */
function strayKey(path: string, key: string, label: string): PhotovoltaicDeclarationError {
  if (key === 'nearMasks' || key === 'nearMask') {
    return refuse(`${path}.${key}`, 'UNSUPPORTED_SCOPE', '« Les masques proches ne sont applicables que sur les parois opaques, ' +
      'les ponts thermiques, les baies et les parois vitrées d\'espace tampon verticaux » (Annexe III §3.2, A 1085): ' +
      'a photovoltaic field takes far masks only.');
  }
  return refuse(`${path}.${key}`, 'INVALID_DECLARATION', `Undeclared ${label} key; no operand of another branch is ignored.`);
}
function closedKeys(path: string, value: Record<string, unknown>, allowed: readonly string[], label: string, issues: Issues) {
  issues.stray.push(...Object.keys(value).filter(key => !allowed.includes(key)).map(key => strayKey(path, key, label)));
  issues.missing.push(...allowed.filter(key => value[key] === undefined).map(key => refuse(`${path}.${key}`, 'MISSING_INPUT',
    `Supply ${key} explicitly; it has no conventional value.`)));
}
function branch(path: string, value: unknown, discriminant: string,
  branches: Readonly<Record<string, readonly string[]>>, issues: Issues): Record<string, unknown> | undefined {
  if (!isRecord(value)) {
    issues.missing.push(value === undefined ? refuse(path, 'MISSING_INPUT', 'Supply this declaration explicitly; it has no conventional value.')
      : refuse(path, 'INVALID_DECLARATION', 'This declaration must be an object.'));
    return undefined;
  }
  const selected = value[discriminant];
  const allowed = typeof selected === 'string' && Object.hasOwn(branches, selected) ? branches[selected] : undefined;
  if (allowed === undefined) {
    issues.missing.push(refuse(`${path}.${discriminant}`, selected === undefined ? 'MISSING_INPUT' : 'INVALID_DECLARATION',
      `Declare ${discriminant} explicitly as one of ${Object.keys(branches).join(', ')}.`));
    return undefined;
  }
  closedKeys(path, value, allowed, `${discriminant} ${String(selected)}`, issues);
  return value;
}

function structuralIssues(value: unknown): { stray: PhotovoltaicDeclarationError[]; scope: PhotovoltaicDeclarationError[];
  missing: PhotovoltaicDeclarationError[] } {
  const issues: Issues = { stray: [], missing: [] };
  const scope: PhotovoltaicDeclarationError[] = [];
  if (!isRecord(value)) return { stray: [], scope: [], missing: [refuse('', 'MISSING_INPUT', 'Supply the building photovoltaic installation.')] };
  const { homes, ...required } = value;
  if (homes !== undefined && !(Number.isInteger(homes) && (homes as number) >= 1)) {
    issues.missing.push(refuse('.homes', 'INVALID_DECLARATION', 'Give the number of homes of the building, from 1 up.'));
  }
  closedKeys('', required, INSTALLATION_KEYS, 'photovoltaic installation', issues);
  if (value.kind !== undefined && value.kind !== 'BUILDING_PHOTOVOLTAIC') {
    scope.push(refuse('.kind', 'INVALID_DECLARATION', 'Declare kind BUILDING_PHOTOVOLTAIC.'));
  }
  if (value.attribution !== undefined && value.attribution !== 'BUILDING_SUPPORTED' && value.attribution !== 'PROJECT_OF_ONE_BUILDING') {
    scope.push(refuse('.attribution', 'UNSUPPORTED_SCOPE', 'Only a field « supportée par le bâtiment ou par un élément constructif ayant ' +
      'une continuité physique structurelle avec le bâtiment » (J 2026), or one of a project with this building alone, is admitted; fields that several buildings share by Eq2525 are outside this slice.'));
  }
  if (value.gridConnection !== undefined && value.gridConnection !== 'GRID_CONNECTED') {
    scope.push(refuse('.gridConnection', 'UNSUPPORTED_SCOPE', '« Les installations solaires photovoltaïques indépendantes ne sont pas prises ' +
      'en compte, la méthode de calcul ne vise que les installations photovoltaïques connectées au réseau électrique » (J 2014).'));
  }
  if (value.buildingPermit !== undefined && value.buildingPermit !== 'IN_BUILDING_PERMIT') {
    scope.push(refuse('.buildingPermit', 'UNSUPPORTED_SCOPE', 'Only installations « prévues dans le permis de construire » are taken into account (J 2014).'));
  }
  if (value.fields !== undefined && (!Array.isArray(value.fields) || value.fields.length === 0)) {
    issues.missing.push(refuse('.fields', 'INVALID_DECLARATION', 'Declare at least one photovoltaic field.'));
  }
  const fields = Array.isArray(value.fields) ? value.fields : [];
  fields.forEach((field: unknown, index) => {
    const path = `.fields[${index}]`;
    if (!isRecord(field)) { issues.missing.push(refuse(path, 'INVALID_DECLARATION', 'A photovoltaic field must be an object.')); return; }
    closedKeys(path, field, FIELD_KEYS, 'photovoltaic field', issues);
    if (field.moduleKind !== undefined && field.moduleKind !== 'PHOTOVOLTAIC_MODULES') {
      scope.push(refuse(`${path}.moduleKind`, 'UNSUPPORTED_SCOPE', 'Only plain photovoltaic modules (ch. 12) are admitted; hybrid PVT, ' +
        'TWIDO (§16.22, PV feeding ECS) and R-Sun/R-Volt (§16 Titre V) components are outside this slice.'));
    }
    branch(`${path}.peakPower`, field.peakPower, 'status', BRANCH_KEYS.peakPower, issues);
    branch(`${path}.temperatureCoefficient`, field.temperatureCoefficient, 'status', BRANCH_KEYS.temperatureCoefficient, issues);
    branch(`${path}.noct`, field.noct, 'status', BRANCH_KEYS.noct, issues);
    const masks = branch(`${path}.farMasks`, field.farMasks, 'kind', BRANCH_KEYS.farMasks, issues);
    if (masks?.kind === 'DECLARED') {
      if (Array.isArray(masks.azimuthalMasks)) masks.azimuthalMasks.forEach((mask: unknown, maskIndex) =>
        branch(`${path}.farMasks.azimuthalMasks[${maskIndex}]`, mask, 'kind', BRANCH_KEYS.azimuthalMask, issues));
      if (Array.isArray(masks.verticalPlanes)) masks.verticalPlanes.forEach((plane: unknown, planeIndex) => {
        const planePath = `${path}.farMasks.verticalPlanes[${planeIndex}]`;
        if (isRecord(plane)) closedKeys(planePath, plane, VERTICAL_PLANE_KEYS, 'vertical far mask', issues);
        else issues.missing.push(refuse(planePath, 'INVALID_DECLARATION', 'A vertical far mask must be an object.'));
      });
    }
    const inverter = field.inverter;
    if (isRecord(inverter)) {
      closedKeys(`${path}.inverter`, inverter, INVERTER_KEYS, 'inverter', issues);
      branch(`${path}.inverter.acNominalPower`, inverter.acNominalPower, 'kind', BRANCH_KEYS.acNominalPower, issues);
      const efficiency = branch(`${path}.inverter.efficiency`, inverter.efficiency, 'kind', BRANCH_KEYS.efficiency, issues);
      if (efficiency?.kind === 'MEASURED_CURVE' && Array.isArray(efficiency.points)) efficiency.points.forEach((point: unknown, pointIndex) => {
        const pointPath = `${path}.inverter.efficiency.points[${pointIndex}]`;
        if (isRecord(point)) closedKeys(pointPath, point, CURVE_POINT_KEYS, 'inverter curve point', issues);
        else issues.missing.push(refuse(pointPath, 'INVALID_DECLARATION', 'An inverter curve point must be an object.'));
      });
    } else if (inverter !== undefined) {
      issues.missing.push(refuse(`${path}.inverter`, 'INVALID_DECLARATION', 'The inverter must be an object.'));
    }
  });
  return { stray: issues.stray, scope, missing: dedupe(issues.missing) };
}
function dedupe(list: PhotovoltaicDeclarationError[]): PhotovoltaicDeclarationError[] {
  const seen = new Set<string>();
  return list.filter(issue => (seen.has(issue.inputPath) ? false : (seen.add(issue.inputPath), true)));
}

// ── Preparation ──────────────────────────────────────────────────────────────────────

export interface PhotovoltaicCalculationValues {
  /** Status-corrected Pc (W) used by Eqs2366, 2372 and the PACnom default. */
  readonly peakPowerW: number;
  /** Status-corrected μ (K⁻¹). */
  readonly temperatureCoefficientPerK: number;
  /** Status-corrected NOCT (°C). */
  readonly noctC: number;
}

/**
 * ✅ A 49749–49781 status rules. Certified: « La saisie directe de la valeur certifiée » (A 49751), ×1.
 * Justified: 0,9·Pc, 1,10·μ, 1,10·NOCT. Declared: 0,8·Pc, Max(1,20·μ; μ_util_min),
 * Max(1,20·NOCT; NOCT_util_min). Default: 0,8·Pc saisie, 1,20·μ_util_min, 1,20·NOCT_util_min.
 */
export function photovoltaicCalculationValues(field: Pick<PhotovoltaicField, 'technology' | 'peakPower' |
  'temperatureCoefficient' | 'noct'>): PhotovoltaicCalculationValues {
  const muMin = PV_MU_UTIL_MIN[field.technology];
  const mu = field.temperatureCoefficient;
  const noct = field.noct;
  const temperatureCoefficientPerK = mu.status === 'SOURCE_DEFAULT' ? DEFAULT_ROUTE_FACTOR * muMin
    : mu.status === 'DECLARED' ? Math.max(MU_NOCT_FACTOR.DECLARED * mu.perKelvin, muMin)
      : MU_NOCT_FACTOR[mu.status] * mu.perKelvin;
  const noctC = noct.status === 'SOURCE_DEFAULT' ? DEFAULT_ROUTE_FACTOR * PV_NOCT_UTIL_MIN_C
    : noct.status === 'DECLARED' ? Math.max(MU_NOCT_FACTOR.DECLARED * noct.valueC, PV_NOCT_UTIL_MIN_C)
      : MU_NOCT_FACTOR[noct.status] * noct.valueC;
  return { peakPowerW: PC_FACTOR[field.peakPower.status] * field.peakPower.valueW, temperatureCoefficientPerK, noctC };
}

/** ✅ Eq2366 ηstc = Pc/(S·1000). */
export function photovoltaicStcEfficiency(peakPowerW: number, moduleSunlitAreaM2: number): number {
  return peakPowerW / (moduleSunlitAreaM2 * 1000);
}
/** ✅ Eq2367 U1 = (1/Ct)·[τα·800/(NOCT−20) − Fr·U2·(NOCT − ΔTc,r − 20)/(NOCT−20)]. */
export function photovoltaicAmbientExchangeU1(noctC: number, rearConfinement: number, referenceSkyFactor = PV_REFERENCE_SKY_FACTOR): number {
  return (1 / rearConfinement) * (PV_TAU_ALPHA * 800 / (noctC - 20) -
    referenceSkyFactor * PV_SKY_EXCHANGE_U2 * (noctC - PV_REFERENCE_SKY_DELTA_C - 20) / (noctC - 20));
}
/** ✅ Eq2370 F = (1 + cos β)/2. */
export function photovoltaicSkyFactor(tiltDeg: number): number {
  return (1 + Math.cos(tiltDeg * Math.PI / 180)) / 2;
}
/** ✅ Eq2373 Tm = [U1·Text + F·U2·Tciel + G·(τα − ηstc)]/(U1 + F·U2). */
export function photovoltaicModuleTemperature(input: { u1: number; skyFactor: number; outdoorC: number; skyC: number;
  irradiance: number; stcEfficiency: number }): number {
  const denominator = input.u1 + input.skyFactor * PV_SKY_EXCHANGE_U2;
  return input.u1 * input.outdoorC / denominator + input.skyFactor * PV_SKY_EXCHANGE_U2 * input.skyC / denominator +
    input.irradiance * (PV_TAU_ALPHA - input.stcEfficiency) / denominator;
}
/** ✅ Eq2372 Pmpp = Pc·G/1000·Max(0, 1 + Γ·Ln(Max(1e-4, G)/1000))·(1 − μ(Tm − 25)). */
export function photovoltaicMppPower(input: { peakPowerW: number; irradiance: number; moduleC: number;
  lowLightCorrection: number; temperatureCoefficientPerK: number }): number {
  const lowLight = Math.max(0, 1 + input.lowLightCorrection *
    Math.log(Math.max(PV_LOG_IRRADIANCE_FLOOR, input.irradiance) / 1000));
  return input.peakPowerW * input.irradiance / 1000 * lowLight * (1 - input.temperatureCoefficientPerK * (input.moduleC - 25));
}
/** Fopt(x) = 1 − 0,05·(1/cos(MIN(87, x)·π/180) − 1), the 2012 printing (REQ-086 reading). */
export function photovoltaicOpticalFactor(angleDeg: number): number {
  return 1 - PV_OPTICAL_LOSS_COEFFICIENT * (1 / Math.cos(Math.min(PV_OPTICAL_ANGLE_CAP_DEG, angleDeg) * Math.PI / 180) - 1);
}
/** ✅ θ1 = 59.7 − 0.13888·β + 0.001497·β² (A 49872). */
export function photovoltaicSkyDiffuseAngle(tiltDeg: number): number {
  return 59.7 - 0.13888 * tiltDeg + 0.001497 * tiltDeg ** 2;
}
/** ✅ θ2 = 90 − 0.5788·β + 0.002693·β² (A 49876). */
export function photovoltaicGroundDiffuseAngle(tiltDeg: number): number {
  return 90 - 0.5788 * tiltDeg + 0.002693 * tiltDeg ** 2;
}
/** ✅ G = Fopt(θ)·Drp* + Fopt(θ1)·Dfp* + Fopt(θ2)·Rrp* (A 49862). */
export function photovoltaicEffectiveIrradiance(input: { incidenceDeg: number; tiltDeg: number; direct: number;
  diffuse: number; reflected: number }): number {
  return photovoltaicOpticalFactor(input.incidenceDeg) * input.direct +
    photovoltaicOpticalFactor(photovoltaicSkyDiffuseAngle(input.tiltDeg)) * input.diffuse +
    photovoltaicOpticalFactor(photovoltaicGroundDiffuseAngle(input.tiltDeg)) * input.reflected;
}

export type PreparedInverterCurve = readonly { readonly ratio: number; readonly efficiency: number }[];
/**
 * ✅ §12.4.3 ηOND by linear inter- and extrapolation through ηOND(0) = 0 and the case points:
 * case 1 (0.2, ηONDBASE), (1, ηONDBASE); case 2 (0.2, ηEU), (1, ηEU); case 3 the measured Xi.
 */
export function photovoltaicInverterCurve(efficiency: PhotovoltaicInverterEfficiency): PreparedInverterCurve {
  if (efficiency.kind === 'NO_INFORMATION') return Object.freeze([{ ratio: 0, efficiency: 0 },
    { ratio: PV_INVERTER_KNEE_RATIO, efficiency: PV_INVERTER_BASE_EFFICIENCY }, { ratio: 1, efficiency: PV_INVERTER_BASE_EFFICIENCY }]);
  if (efficiency.kind === 'EUROPEAN') return Object.freeze([{ ratio: 0, efficiency: 0 },
    { ratio: PV_INVERTER_KNEE_RATIO, efficiency: efficiency.etaEu }, { ratio: 1, efficiency: efficiency.etaEu }]);
  return Object.freeze([{ ratio: 0, efficiency: 0 },
    ...efficiency.points.map(point => ({ ratio: point.loadRatio, efficiency: point.efficiency }))]);
}
/** The loads that case 3 of §12.4.3 lists for a measured curve. */
const LISTED_LOADS = [0.05, 0.1, 0.25, 0.5, 0.75, 1];
/** Our own hypothesis: a curve that nobody measured is also read at those loads alone, with straight lines between them. */
function atListedLoads({ kind }: PhotovoltaicInverterEfficiency, curve: PreparedInverterCurve): PreparedInverterCurve {
  if (kind !== 'NO_INFORMATION' && kind !== 'EUROPEAN') return curve;
  return Object.freeze([curve[0]!, ...LISTED_LOADS.map(ratio => ({ ratio, efficiency: photovoltaicInverterEfficiency(curve, ratio) }))]);
}
/** Piecewise-linear ηOND(x), extrapolated from the last segment beyond the last point. */
export function photovoltaicInverterEfficiency(curve: PreparedInverterCurve, loadRatio: number): number {
  let upper = curve.findIndex(point => point.ratio >= loadRatio);
  if (upper === 0) return curve[0].efficiency;
  if (upper === -1) upper = curve.length - 1;
  const low = curve[upper - 1]; const high = curve[upper];
  return low.efficiency + (high.efficiency - low.efficiency) * (loadRatio - low.ratio) / (high.ratio - low.ratio);
}
/**
 * ✅ Eq2374 Pond = Ppv·ηOND(Ppv/PACnom)·LIM(Ppv/PACnom), LIM = 0 if Ppv > 1.15·PACnom else 1 (applied to
 * Ppv, not Pond). LIM is evaluated on its printed argument, the ratio, so that Ppv = 1.15·PACnom exactly
 * keeps LIM = 1 without the round-off of the product 1.15 × PACnom.
 */
export function photovoltaicInverterOutput(curve: PreparedInverterCurve, dcPowerW: number, acNominalPowerW: number) {
  const loadRatio = dcPowerW / acNominalPowerW;
  const lim: 0 | 1 = loadRatio > PV_INVERTER_SHUTDOWN_RATIO ? 0 : 1;
  const efficiency = photovoltaicInverterEfficiency(curve, loadRatio);
  return { loadRatio, efficiency, lim, acPowerW: dcPowerW * efficiency * lim };
}
/**
 * ✅ Eq22 (§3.2.3.13.1): φ = ψ' − α; if cos φ ≥ 1e-5 and hpE > 0, dhE = dE·tan γ/cos φ,
 * lit (1) if dhE > hpE and shaded (0) if dhE < hpE; otherwise 1. Equality is read as shade,
 * as §3.2.3.14.1 « si γ est supérieur … éclairé, sinon il est à l'ombre » (REQ-086).
 */
export function photovoltaicVerticalFarMaskFactor(plane: PhotovoltaicVerticalFarMask, relativeSolarAzimuth: number,
  solarHeight: number): 0 | 1 {
  const cosPhi = Math.cos(relativeSolarAzimuth);
  if (!(cosPhi >= VERTICAL_MASK_COS_THRESHOLD) || !(plane.heightAboveFieldCentreM > 0)) return 1;
  const reached = plane.distanceM * Math.tan(solarHeight) / cosPhi;
  return reached > plane.heightAboveFieldCentreM ? 1 : 0;
}

const preparedBrand: unique symbol = Symbol('prepared-photovoltaic-field');
export interface PreparedPhotovoltaicField {
  readonly [preparedBrand]: true;
  readonly declaration: PhotovoltaicField;
  readonly calculation: PhotovoltaicCalculationValues;
  readonly stcEfficiency: number;
  readonly rearConfinement: number;
  readonly u1: number;
  readonly skyFactor: number;
  readonly lowLightCorrection: number;
  readonly acNominalPowerW: number;
  readonly acNominalPowerBasis: 'DECLARED' | 'SOURCE_DEFAULT_0_8_N_PC_AS_ENTERED';
  readonly inverterCurve: PreparedInverterCurve;
  /** Eq. 7 uses a clockwise azimuth from north in radians at this interface. */
  readonly repositoryAzimuthRad: number;
  /** Annexe convention α (clockwise from south, radians) for φ = ψ − α. */
  readonly annexAzimuthRad: number;
}

function finite(path: string, value: unknown, min: number, max: number, errors: PhotovoltaicDeclarationError[], label: string,
  exclusiveMin = false): value is number {
  if (typeof value !== 'number' || !Number.isFinite(value) || (exclusiveMin ? value <= min : value < min) || value > max) {
    errors.push(refuse(path, 'INVALID_DECLARATION', `${label} must be finite in ${exclusiveMin ? '(' : '['}${min}, ${max}]; received ${String(value)}.`));
    return false;
  }
  return true;
}

/** Value-level checks of a structurally admitted field, each at its own path. */
function valueIssues(field: PhotovoltaicField, path: string): PhotovoltaicDeclarationError[] {
  const errors: PhotovoltaicDeclarationError[] = [];
  if (typeof field.fieldId !== 'string' || !field.fieldId.trim()) errors.push(refuse(`${path}.fieldId`, 'INVALID_DECLARATION', 'Name the field.'));
  if (!TECHNOLOGIES.includes(field.technology)) errors.push(refuse(`${path}.technology`, 'INVALID_DECLARATION',
    `Declare the Tableau 328 technology as one of ${TECHNOLOGIES.join(', ')}.`));
  if (!Number.isSafeInteger(field.moduleCount) || field.moduleCount < 1) errors.push(refuse(`${path}.moduleCount`, 'INVALID_DECLARATION',
    'N must be a positive integer (Tableau 327 min 1).'));
  // Tableau 327 prints « Conv. 0 » for Pc, but A 49768 makes the entry mandatory: a positive value is required.
  finite(`${path}.peakPower.valueW`, field.peakPower.valueW, 0, Infinity, errors, 'Pc (W)', true);
  if (field.temperatureCoefficient.status !== 'SOURCE_DEFAULT') {
    finite(`${path}.temperatureCoefficient.perKelvin`, field.temperatureCoefficient.perKelvin, 0, 0.006, errors, 'μ (Tableau 327, K⁻¹)');
  }
  if (field.noct.status !== 'SOURCE_DEFAULT') finite(`${path}.noct.valueC`, field.noct.valueC, 40, 90, errors, 'NOCT (Tableau 327, °C)');
  finite(`${path}.moduleSunlitAreaM2`, field.moduleSunlitAreaM2, 0, Infinity, errors, 'S (m²)', true);
  if (!Object.hasOwn(REAR_CONFINEMENT, field.rearConfinement)) errors.push(refuse(`${path}.rearConfinement`, 'INVALID_DECLARATION',
    `Declare CT as one of ${Object.keys(REAR_CONFINEMENT).join(', ')}.`));
  finite(`${path}.tiltDeg`, field.tiltDeg, 0, 90, errors, 'β (Tableau 326, 0 horizontal … 90 vertical)');
  finite(`${path}.azimuthDeg`, field.azimuthDeg, 0, 360, errors, 'α (Tableau 326)');
  const masks = field.farMasks;
  if (masks.kind === 'NO_FAR_MASK') {
    if (typeof masks.source !== 'string' || !masks.source.trim()) errors.push(refuse(`${path}.farMasks.source`, 'MISSING_INPUT',
      'An absent far mask is an explicit sourced declaration.'));
  } else {
    if (!Array.isArray(masks.azimuthalMasks) || !Array.isArray(masks.verticalPlanes) ||
      masks.azimuthalMasks.length + masks.verticalPlanes.length === 0) {
      errors.push(refuse(`${path}.farMasks`, 'INVALID_DECLARATION',
        'DECLARED far masks need at least one azimuthal or vertical mask; declare NO_FAR_MASK with its source otherwise.'));
    } else {
      try { validateAzimuthalMasks(masks.azimuthalMasks, 'Photovoltaic field'); }
      catch (error) { errors.push(refuse(`${path}.farMasks.azimuthalMasks`, 'INVALID_DECLARATION', error instanceof Error ? error.message : String(error))); }
      masks.verticalPlanes.forEach((plane, index) => {
        finite(`${path}.farMasks.verticalPlanes[${index}].distanceM`, plane.distanceM, 0, Infinity, errors, 'dE (m)');
        finite(`${path}.farMasks.verticalPlanes[${index}].heightAboveFieldCentreM`, plane.heightAboveFieldCentreM, 0, Infinity, errors, 'hpE (m)');
      });
    }
  }
  const inverter = field.inverter;
  if (typeof inverter.inverterId !== 'string' || !inverter.inverterId.trim()) {
    errors.push(refuse(`${path}.inverter.inverterId`, 'INVALID_DECLARATION', 'Name the inverter.'));
  }
  if (inverter.acNominalPower.kind === 'DECLARED') {
    finite(`${path}.inverter.acNominalPower.valueW`, inverter.acNominalPower.valueW, 0, Infinity, errors, 'PACnom (W)', true);
  }
  const efficiency = inverter.efficiency;
  if (efficiency.kind === 'EUROPEAN') finite(`${path}.inverter.efficiency.etaEu`, efficiency.etaEu, 0, 1, errors, 'ηEU (Tableau 330)', true);
  if (efficiency.kind === 'MEASURED_CURVE') errors.push(...curveIssues(efficiency.points, `${path}.inverter.efficiency.points`));
  return errors;
}
function curveIssues(points: readonly { readonly loadRatio: number; readonly efficiency: number }[],
  path: string): PhotovoltaicDeclarationError[] {
  if (!Array.isArray(points)) return [refuse(path, 'INVALID_DECLARATION', 'A measured inverter curve is an array of points.')];
  const errors: PhotovoltaicDeclarationError[] = [];
  points.forEach((point, index) => {
    finite(`${path}[${index}].loadRatio`, point.loadRatio, 0, Infinity, errors, 'Xi', true);
    finite(`${path}[${index}].efficiency`, point.efficiency, 0, 1, errors, 'ηi');
  });
  if (errors.length > 0) return errors;
  if (!points.every((point, index) => index === 0 || point.loadRatio > points[index - 1].loadRatio)) {
    return [refuse(path, 'INVALID_DECLARATION', 'Measured inverter points must have strictly increasing Xi.')];
  }
  const missing = PV_INVERTER_REQUIRED_CURVE_RATIOS.filter(ratio => !points.some(point => point.loadRatio === ratio));
  if (missing.length > 0) {
    return [refuse(path, 'INVALID_DECLARATION', `Case 3 requires at least « Xi = [0.05, 0.1, 0.25, 0.50, 0.75, 1] comme demandé ` +
      `par CEI61683 » (A 49964); missing ${missing.join(', ')}.`)];
  }
  // Engineering admission guards (not printed rules): strictly increasing Xi above, and ηOND, « le rendement
  // total » (A 49949), staying a ratio in [0,1] up to the LIM threshold, where extrapolation may be used.
  const atThreshold = photovoltaicInverterEfficiency(photovoltaicInverterCurve({ kind: 'MEASURED_CURVE', points }), PV_INVERTER_SHUTDOWN_RATIO);
  if (!(atThreshold >= 0 && atThreshold <= 1)) {
    return [refuse(path, 'INVALID_DECLARATION', `The measured curve extrapolates to ηOND(1.15) = ${atThreshold}, outside [0, 1].`)];
  }
  return [];
}

/**
 * Pure family admission before any simulation. Returns every refusal of the first failing stage
 * (every stray key at every level; else every scope refusal; else every missing key; else every
 * value refusal), each at its own path relative to the installation. Empty admits.
 */
export function assessBuildingPhotovoltaicInstallation(value: unknown): readonly PhotovoltaicDeclarationError[] {
  const structural = structuralIssues(value);
  if (structural.stray.length > 0) return structural.stray;
  if (structural.scope.length > 0) return structural.scope;
  if (structural.missing.length > 0) return structural.missing;
  const installation = value as BuildingPhotovoltaicInstallation;
  const errors = installation.fields.flatMap((field, index) => valueIssues(field, `.fields[${index}]`));
  for (const key of ['fieldId', 'inverterId'] as const) {
    const ids = installation.fields.map(field => key === 'fieldId' ? field.fieldId : field.inverter.inverterId);
    if (new Set(ids).size !== ids.length) errors.push(refuse('.fields', 'INVALID_DECLARATION', `Each field needs a distinct ${key}.`));
  }
  return errors;
}

/** Prepare an admitted field; throws the first refusal of `assessBuildingPhotovoltaicInstallation`. */
export function prepareBuildingPhotovoltaic(value: BuildingPhotovoltaicInstallation, hypotheses: PanelHypotheses = {}): readonly PreparedPhotovoltaicField[] {
  const [first] = assessBuildingPhotovoltaicInstallation(value);
  if (first !== undefined) throw first;
  return Object.freeze(value.fields.map((field, index) => preparePhotovoltaicField(field, index, hypotheses)));
}

function preparePhotovoltaicField(field: PhotovoltaicField, index: number, { listedLoads, degreesAsRadians }: PanelHypotheses): PreparedPhotovoltaicField {
  const calculation = photovoltaicCalculationValues(field);
  const rearConfinement = REAR_CONFINEMENT[field.rearConfinement];
  const u1 = photovoltaicAmbientExchangeU1(calculation.noctC, rearConfinement, degreesAsRadians ? REFERENCE_SKY_FACTOR_IN_RADIANS : undefined);
  const curve = photovoltaicInverterCurve(field.inverter.efficiency);
  // Unreachable within the admitted NOCT bounds (calculation NOCT 40–108 °C keeps U1 > 0); kept as a loud guard.
  if (!(u1 > 0)) {
    throw new PhotovoltaicDeclarationError(`.fields[${index}].noct`, 'INVALID_DECLARATION', `Eq2367 gives U1 = ${u1} W/m²K, not positive.`);
  }
  // AMB-237: §12.4.3 inherits N and Pc from the settings of the field, before the margin of p. 1349.
  const acNominalPowerW = field.inverter.acNominalPower.kind === 'DECLARED' ? field.inverter.acNominalPower.valueW
    : PV_DEFAULT_AC_NOMINAL_FRACTION * field.moduleCount * field.peakPower.valueW;
  // Tableau 326 α (0 S, 90 W, 180 N, 270 E) is the Annexe §3.2.2 clockwise-from-south azimuth;
  // convert to clockwise from north for Eq. 7 by taking (α + 180) mod 360.
  const repositoryAzimuthDeg = orientationToRepositoryAzimuth(annexAzimuthDegrees(field.azimuthDeg));
  return Object.freeze({
    [preparedBrand]: true as const, declaration: globalThis.structuredClone(field), calculation,
    stcEfficiency: photovoltaicStcEfficiency(calculation.peakPowerW, field.moduleSunlitAreaM2),
    rearConfinement, u1, skyFactor: degreesAsRadians ? (1 + Math.cos(field.tiltDeg)) / 2 : photovoltaicSkyFactor(field.tiltDeg),
    lowLightCorrection: PV_LOW_LIGHT_CORRECTION[field.technology], acNominalPowerW,
    acNominalPowerBasis: field.inverter.acNominalPower.kind === 'DECLARED' ? 'DECLARED' as const
      : 'SOURCE_DEFAULT_0_8_N_PC_AS_ENTERED' as const,
    inverterCurve: listedLoads ? atListedLoads(field.inverter.efficiency, curve) : curve,
    repositoryAzimuthRad: repositoryAzimuthDeg * Math.PI / 180,
    annexAzimuthRad: (field.azimuthDeg % 360) * Math.PI / 180,
  });
}

export interface PhotovoltaicFieldHour {
  readonly incidenceDeg: number;
  readonly farMaskDirectFactor: 0 | 1;
  /** Drp*, Dfp*, Rrp* (W/m²) after far masks (§3.2.3.17). */
  readonly direct: number;
  readonly diffuse: number;
  readonly reflected: number;
  /** G (W/m²). */
  readonly effectiveIrradiance: number;
  readonly moduleC: number;
  readonly mppPowerW: number;
  /** Ppv (W), Eq2371. */
  readonly dcPowerW: number;
  readonly loadRatio: number;
  readonly inverterEfficiency: number;
  readonly lim: 0 | 1;
  /** Pond over the one-hour step (Wh), Eq2374. */
  readonly production: WattHours;
}

/** One field in one conventional weather hour (iteration = Th-C endHour − 1). */
export function calculatePhotovoltaicFieldHour(field: PreparedPhotovoltaicField, iteration: number,
  weather: Pick<WeatherData, 'temperature' | 'skyTemperature' | 'directNormalRadiation' | 'diffuseHorizontalRadiation' |
    'solarElevation' | 'solarAzimuth'>): PhotovoltaicFieldHour {
  const tiltDeg = field.declaration.tiltDeg;
  // Revalidate the Gamma/Psi pair at the hourly boundary like every other §3.2 surface caller.
  const angles = requireWeatherSolarAngles(weather, `for photovoltaic field '${field.declaration.fieldId}' at hour ${iteration}`);
  const surface = { tilt: tiltDeg * Math.PI / 180, azimuth: field.repositoryAzimuthRad };
  const incident = calculateWeatherSurfaceIrradiance(weather.directNormalRadiation, weather.diffuseHorizontalRadiation,
    angles, surface, PV_GROUND_ALBEDO);
  const incidenceDeg = Math.acos(calculateWeatherIncidenceCosine(angles, surface)) * 180 / Math.PI;
  const relativeSolarAzimuth = angles.psi - field.annexAzimuthRad;
  const masks = field.declaration.farMasks;
  let farMaskDirectFactor: 0 | 1 = 1; // ✅ §3.2.3: factors start at 1; only described masks act.
  if (masks.kind === 'DECLARED') {
    const azimuthal = calculateAzimuthalMaskDirectFactor({ masks: masks.azimuthalMasks,
      relativeSolarAzimuth: radians(relativeSolarAzimuth), solarHeight: angles.gamma,
      simulationTime: hours(iteration + 1), context: `Photovoltaic field '${field.declaration.fieldId}' at hour ${iteration}` });
    const vertical = masks.verticalPlanes.every(plane =>
      photovoltaicVerticalFarMaskFactor(plane, relativeSolarAzimuth, angles.gamma) === 1);
    farMaskDirectFactor = azimuthal === 1 && vertical ? 1 : 0;
  }
  const direct = incident.direct * farMaskDirectFactor;
  const effectiveIrradiance = photovoltaicEffectiveIrradiance({ incidenceDeg, tiltDeg, direct,
    diffuse: incident.diffuse, reflected: incident.reflected });
  const moduleC = photovoltaicModuleTemperature({ u1: field.u1, skyFactor: field.skyFactor, outdoorC: weather.temperature,
    skyC: weather.skyTemperature, irradiance: effectiveIrradiance, stcEfficiency: field.stcEfficiency });
  const mppPowerW = photovoltaicMppPower({ peakPowerW: field.calculation.peakPowerW, irradiance: effectiveIrradiance, moduleC,
    lowLightCorrection: field.lowLightCorrection, temperatureCoefficientPerK: field.calculation.temperatureCoefficientPerK });
  // ✅ Eq2371 Ppv = Pmpp(G, Tm)·N·Fm.
  const dcPowerW = mppPowerW * field.declaration.moduleCount * PV_CONNECTION_MISMATCH_FACTOR;
  const inverter = photovoltaicInverterOutput(field.inverterCurve, dcPowerW, field.acNominalPowerW);
  if (!Number.isFinite(inverter.acPowerW) || inverter.acPowerW < 0) {
    throw new Error(`Photovoltaic field '${field.declaration.fieldId}' hour ${iteration}: Pond = ${inverter.acPowerW} W is not a finite nonnegative power ` +
      `(G ${effectiveIrradiance}, Tm ${moduleC}); the declared μ/NOCT give a nonphysical module temperature.`);
  }
  return { incidenceDeg, farMaskDirectFactor, direct, diffuse: incident.diffuse, reflected: incident.reflected,
    effectiveIrradiance, moduleC, mppPowerW, dcPowerW, loadRatio: inverter.loadRatio,
    inverterEfficiency: inverter.efficiency, lim: inverter.lim, production: wattHours(inverter.acPowerW) };
}
