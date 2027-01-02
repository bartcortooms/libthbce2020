/**
 * Envelope-leakage (perméabilité à l'air) aeraulics for Bbio — Annexe III
 * §5.6 « C_VEN débits d'air » (fiche 5.6, arrêté du 4 août 2021).
 *
 * REQ-023. Implemented source-exactly from the fiche text:
 *
 * - §5.6.3.1.5 loss-surface classification (façade vs. toit by inclination
 *   from the vertical) and Eq. 140 group ratios Rat_f^g / Rat_t^g;
 * - §5.6.3.3.1 Eq. 150 zone permeability coefficients and Tableau 29 group
 *   distribution: four façade defects (windward/leeward × z_b/z_h) plus one
 *   roof defect at z_t when the zone touches a roof;
 * - §5.6.3.1.4 δ_permea_verticale and the §5.6.3.3.1 « Hauteur des défauts
 *   d'étanchéité » altitudes z_b, z_h, z_t;
 * - §5.6.3.1.2 Eqs. 135–137 component pressure differences with Cp from
 *   §5.6.3.1.3 Tableaux 23/24 (winter traversance, idécrantage = 1);
 * - §5.6.3.3.2 Eq. 151 power law and §5.6.3.4.4 Eq. 161 mass flows;
 * - §5.6.3.4.2 Eqs. 156/157 mechanical mass flows and §5.6.3.5 Eq. 167
 *   zone mass balance solved for P_ib;
 * - §5.6.3.10.1 entering / leaving leakage totals.
 *
 * Sign convention, §5.6.1: « Les débits d'air entrant dans un groupe ou une
 * zone sont considérés positifs, les débits sortant sont négatifs. »
 *
 * AMB-039. Residential Th-B supplies the Eq. 132 predecessor before Eqs. 137,
 * 156 and 167. The dry approximation is separate and cannot initialize humidity.
 */
import { hasRooms, isHome } from '../internal-gains/use-scenarios.js';
import { Building, peopleSleepIn, UsageType } from '../building/types.js';
import type { ThermalGroup } from '../types.js';
import {
  HUMIDITY_AWARE_REFERENCE_TEMPERATURE_C,
  RHO_REF_KG_PER_M3,
  type HumidityAwareAirState,
  createInternalAirStateFromPrevious,
  isZoneAirDensityConvention,
} from './air-state.js';
import {
  CubicMetersPerHour,
  cubicMetersPerHour,
  getRawValue,
  Temperature,
  Velocity,
} from '../../utils/units.js';

/**
 * §5.6.3.1.5: « Une façade est une paroi opaque ou une baie dont
 * l'inclinaison par rapport à la verticale est inférieure à 30°. […] Un toit
 * est une paroi opaque ou une baie dont l'inclinaison par rapport à la
 * verticale est supérieure à 30°. »
 * @source ✅ Annexe III §5.6.3.1.5
 */
export const FACADE_MAX_INCLINATION_FROM_VERTICAL_DEG = 30;

/**
 * Eq. 151 exponent and the 4 Pa reference pressure of Eq. 150:
 * C_def = A · Q4Pa_surf / 4^(2/3).
 * @source ✅ Annexe III §5.6.3.3.1 Eq. 150, §5.6.3.3.2 Eq. 151
 */
export const PERMEABILITY_FLOW_EXPONENT = 2 / 3;
export const PERMEABILITY_REFERENCE_PRESSURE_PA = 4;

/**
 * §5.6.3.1.4 vertical-transfer indicator caps and §5.6.3.3.1 height
 * fractions: z_b = 0.25·min(h_zone, cap), z_h = 0.75·min(h_zone, cap),
 * z_t = min(h_zone, cap) with cap = 15 m (δ = 1) or 3 m (δ = 0).
 * @source ✅ Annexe III §5.6.3.1.4, §5.6.3.3.1 « Hauteur des défauts d'étanchéité »
 */
export const DEFECT_HEIGHT_CAP_VERTICAL_TRANSFER_M = 15;
export const DEFECT_HEIGHT_CAP_NO_VERTICAL_TRANSFER_M = 3;
export const DEFECT_LOW_HEIGHT_FRACTION = 0.25;
export const DEFECT_HIGH_HEIGHT_FRACTION = 0.75;

/** Eqs. 136/137 hydrostatic term g·z·ρ. @source ✅ Annexe III §5.6.2 nomenclature — g « Pesanteur » 9.81 m/s² */
const GRAVITY_M_PER_S2 = 9.81;

/**
 * §5.6.3.1.3 Tableau 23 rows for h_moy < 15 m, traversant zones; roof column
 * for β > 80° per the table note « Conventionnellement, pour les zones
 * traversantes, on considèrera un toit avec inclinaison β par rapport à la
 * verticale supérieure à 80° quel que soit l'usage considéré ».
 * « L'écrantage de la zone est fixée conventionnellement à "normal"
 * (idécrantage = 1) », i.e. the 'average' row is the Bbio row.
 * The conventional roof column applies regardless of the actual roof slope.
 * @source ✅ Annexe III §5.6.3.1.3 Tableau 23
 */
export const TABLE_23_PRESSURE_COEFFICIENTS_H_MOY_BELOW_15_M = {
  exposed: { windward: 0.5, leeward: -0.7, roof: -0.7 }, // Ouvert
  average: { windward: 0.25, leeward: -0.5, roof: -0.6 }, // Normal (idécrantage = 1)
  sheltered: { windward: 0.05, leeward: -0.3, roof: -0.5 }, // Ecranté
} as const;
const TABLE_23_H_MOY_ROW_LIMIT_M = 15;

export type InfiltrationWindExposure = keyof typeof TABLE_23_PRESSURE_COEFFICIENTS_H_MOY_BELOW_15_M;
/** ✅ §5.6.3.1.3 (A4583/J8623–8625): regulatory zone screening is fixed Normal. */
export type InfiltrationScreeningDeclaration = 'average' | { readonly kind: 'SOURCE_NORMAL_SCREENING' };
export interface InfiltrationScreeningProvenance {
  readonly choice: 'SOURCE_NORMAL_SCREENING'; readonly resolvedExposure: 'average';
  readonly source: 'Annexe III §5.6.3.1.3';
}
/** 🔧 Typed transport boundary; the printed-row diagnostic helpers retain their independent selectors. */
export class InfiltrationScreeningInputError extends Error {
  readonly code: 'MISSING_INPUT' | 'INVALID_DECLARATION';
  constructor(missing: boolean, message: string) {
    super(message); this.name = 'InfiltrationScreeningInputError'; this.code = missing ? 'MISSING_INPUT' : 'INVALID_DECLARATION';
  }
}
export function resolveRegulatoryInfiltrationScreening(declaration: InfiltrationScreeningDeclaration): {
  readonly exposure: 'average'; readonly provenance?: InfiltrationScreeningProvenance;
} {
  if (declaration === 'average') return { exposure: declaration };
  if (declaration === undefined || declaration === null) throw new InfiltrationScreeningInputError(true,
    'Regulatory windExposure requires entered average or the explicit SOURCE_NORMAL_SCREENING choice.');
  if (typeof declaration !== 'object' || Array.isArray(declaration) || Reflect.ownKeys(declaration).length !== 1 ||
      !Object.hasOwn(declaration, 'kind') || declaration.kind !== 'SOURCE_NORMAL_SCREENING') {
    throw new InfiltrationScreeningInputError(false,
      'Regulatory windExposure is fixed Normal (§5.6.3.1.3): enter average or exactly { kind: SOURCE_NORMAL_SCREENING }; sheltered/exposed are diagnostic table rows only.');
  }
  return { exposure: 'average', provenance: Object.freeze({ choice: 'SOURCE_NORMAL_SCREENING',
    resolvedExposure: 'average', source: 'Annexe III §5.6.3.1.3' }) };
}

export type InfiltrationPressureHeightBand = 'BELOW_15_M' | 'FROM_15_TO_50_M' | 'ABOVE_50_M';

/** @source ✅ Annexe III §5.6.3.1.3 Tableau 23, strict 15 < h_moy < 50 m, conventional roof β > 80°. */
export const TABLE_23_PRESSURE_COEFFICIENTS_H_MOY_15_TO_50_M = {
  exposed: { windward: 0.65, leeward: -0.7, roof: -0.7 },
  average: { windward: 0.45, leeward: -0.5, roof: -0.6 },
  sheltered: { windward: 0.25, leeward: -0.3, roof: -0.5 },
} as const;

/** @source ✅ Annexe III §5.6.3.1.3 Tableau 23: above 50 m only the Ouvert row is printed. */
const TABLE_23_PRESSURE_COEFFICIENTS_H_MOY_ABOVE_50_M_EXPOSED = { windward: 0.8, leeward: -0.7, roof: -0.7 } as const;

/** @source ✅ Annexe III §5.6.3.1.3 Tableau 24: no height, shielding or roof-inclination selector. */
export const TABLE_24_PRESSURE_COEFFICIENTS = { windward: 0.05, leeward: -0.05, roof: 0 } as const;

export interface PressureCoefficients {
  /** C_p,v — façades au vent */
  windward: number;
  /** C_p,s — façades sous le vent */
  leeward: number;
  /** C_p,t — toit */
  roof: number;
}

/** §5.6.3.1.5 loss surfaces of one group (m²). */
export interface GroupLossSurfaces {
  /** A_f^g — sum of façade areas */
  facadeAreaM2: number;
  /** A_t^g — sum of roof areas */
  roofAreaM2: number;
}

/** Tableau 29 defect coefficients of one group, m³/(h·Pa^(2/3)). */
export interface GroupDefectCoefficients {
  /** C_def_façade,vb^g = ¼·Rat_f^g·C_def_façade^zone (windward, z_b) */
  facadeWindwardLow: number;
  /** C_def_façade,vh^g = ¼·Rat_f^g·C_def_façade^zone (windward, z_h) */
  facadeWindwardHigh: number;
  /** C_def_façade,sb^g = ¼·Rat_f^g·C_def_façade^zone (leeward, z_b) */
  facadeLeewardLow: number;
  /** C_def_façade,sh^g = ¼·Rat_f^g·C_def_façade^zone (leeward, z_h) */
  facadeLeewardHigh: number;
  /** C_def_toit^g = Rat_t^g·C_def_toit^zone; undefined when the zone has no roof */
  roof: number | undefined;
}

export interface DefectHeights {
  /** §5.6.3.1.4 δ_permea_verticale */
  deltaPermeaVerticale: 0 | 1;
  /** z_b (m) */
  low: number;
  /** z_h (m) */
  high: number;
  /** z_t (m) */
  roof: number;
  /** Our hypothesis of air between storeys leaves the air inlets of homes where p. 149 has them without it. Absent: as the leaks. */
  inletsBelow3M?: true;
}

/** Static (non-hourly) aeraulic description of one group. */
export interface GroupInfiltrationGeometry {
  readonly screeningProvenance?: InfiltrationScreeningProvenance;
  groupId: string;
  zoneId: string;
  surfaces: GroupLossSurfaces;
  /** Rat_f^g and Rat_t^g (Eq. 140) */
  facadeRatio: number;
  roofRatio: number;
  coefficients: GroupDefectCoefficients;
  heights: DefectHeights;
  pressureCoefficients: PressureCoefficients;
}

export type InfiltrationDefectId =
  | 'facade-windward-low'
  | 'facade-windward-high'
  | 'facade-leeward-low'
  | 'facade-leeward-high'
  | 'roof';

export interface InfiltrationDefectFlow {
  id: InfiltrationDefectId;
  /** z_comp (m) */
  heightM: number;
  /** Cp used in Eq. 136 */
  pressureCoefficient: number;
  /** C_def^g of this defect, m³/(h·Pa^(2/3)) */
  coefficient: number;
  /** ΔP_comp = P_ext,comp − P_int,comp (Pa), Eq. 135 */
  deltaPressurePa: number;
  /** q_v,def(ΔP) (m³/h), Eq. 151; positive entering, negative leaving */
  volumeFlow: number;
  /** q_m = ρ·q_v (kg/s), Eq. 161 */
  massFlow: number;
}

/**
 * Eq. 167 mechanical terms of the group.
 *
 * `explicit`: q_spec_soufflé and q_spec_repris with the Eq. 133 supply-air
 * state, as the Th-B residential topology resolves them.
 *
 * `unavailable` indicates that no separate extract flow was supplied. The
 * resulting leakage-only balance cannot satisfy the full Eq. 167 contract.
 * Callers must report the missing terms and exclude this option from Th-B.
 */
export type InfiltrationMechanicalTerms =
  | {
      kind: 'explicit';
      /** q_spec_soufflé^g (m³/h), after Cd/Cfr */
      supplyFlow: CubicMetersPerHour;
      /** Eq. 133 state of the supplied air (T_air_soufflé, ω_air_soufflé) */
      supplyAir: HumidityAwareAirState<'supply'>;
      /** q_spec_repris^g (m³/h), after Cd/Cfr */
      extractFlow: CubicMetersPerHour;
    }
  | {
      /** REQ-054: actual SF extraction, with no mechanical supply circuit. */
      kind: 'extraction-only';
      extractFlow: CubicMetersPerHour;
      supplyFlow?: never;
      supplyAir?: never;
    }
  | { kind: 'unavailable'; reason: string };

export interface GroupInfiltrationInput {
  geometry: GroupInfiltrationGeometry;
  /** Eq. 131 exterior state (temperature, humidity, density) */
  externalAir: HumidityAwareAirState<'external'>;
  /** θ_i,g,fin of the previous timestep (°C) */
  indoorTemp: Temperature;
  /** Actual Eq132 state; required upstream for ordinary residential Th-B, never inferred here. */
  indoorAir?: HumidityAwareAirState<'internal'>;
  /** V_ventc — « Vitesse du vent au pas de temps h » (m/s), §5.6.2 */
  windSpeed: Velocity;
  mechanical: InfiltrationMechanicalTerms;
}

export interface GroupInfiltrationResult {
  /** P_ib solved from Eq. 167 (Pa) */
  pibPa: number;
  /** ρ_ext (kg/m³), Eq. 131 */
  externalDensity: number;
  /** Actual Eq132 density when supplied; otherwise the separately retained dry approximation (kg/m³). */
  indoorDensity: number;
  /** Q_v,def,entr^g = Σ max(q_v,def, 0) (m³/h), §5.6.3.10.1 */
  enteringFlow: CubicMetersPerHour;
  /**
   * Q_v,def,sort^g = Σ min(q_v,def, 0) (m³/h), §5.6.3.10.1. Signed per §5.6.1
   * (≤ 0, leaving), hence a plain number rather than the non-negative brand.
   */
  leavingFlow: number;
  /** Which Eq. 167 mechanical limb was formed; 'unavailable' is NOT the Eq. 167 balance */
  mechanicalKind: InfiltrationMechanicalTerms['kind'];
  /** q_m,spec_soufflé − q_m,spec_repris signed per §5.6.1 (kg/s); 0 when unavailable */
  mechanicalNetMassFlow: number;
  components: InfiltrationDefectFlow[];
}

// ---------------------------------------------------------------------------
// §5.6.3.1.5 — loss surfaces
// ---------------------------------------------------------------------------

function requireFiniteInclination(
  value: unknown,
  what: string
): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(
      `${what} has no finite inclination. Annexe III §5.6.3.1.5 classifies every envelope ` +
        `element as façade or toit by its inclination from the vertical; an explicit ` +
        `inclination (degrees from horizontal) is required, none may be assumed.`
    );
  }
  return value;
}

/**
 * Classify one envelope element by §5.6.3.1.5.
 *
 * Model inclinations are measured from the horizontal (90° = vertical), the
 * fiche measures from the vertical: β = 90° − inclination.
 */
export function classifyLossSurface(
  inclinationFromHorizontalDeg: number,
  what: string
): 'facade' | 'roof' {
  const beta = 90 - requireFiniteInclination(inclinationFromHorizontalDeg, what);
  if (beta < FACADE_MAX_INCLINATION_FROM_VERTICAL_DEG) return 'facade';
  if (beta > FACADE_MAX_INCLINATION_FROM_VERTICAL_DEG) return 'roof';
  throw new Error(
    `${what} is inclined exactly ${FACADE_MAX_INCLINATION_FROM_VERTICAL_DEG}° from the ` +
      `vertical. Annexe III §5.6.3.1.5 defines façades as « inférieure à 30° » and toits as ` +
      `« supérieure à 30° » and does not assign the boundary; declare the element ` +
      `unambiguously.`
  );
}

/**
 * A_f^g and A_t^g of one group (§5.6.3.1.5).
 *
 * Walls, bays and roofs are classified by inclination. All bottom floors,
 * including those exposed directly to outside air, are excluded before that
 * classification. Their transmission and solar boundaries are independent.
 * REQ-023: §5.7.2 Table31 excludes bottom floors from A_toit,perm; official
 * FAQ RE2020 153 confirms that calculations use Q4Pa_surf × A_Tbat with
 * A_Tbat excluding bottom floors, even when they are loss surfaces.
 * @source 📋 FAQ RE2020 141/153 (27 June 2024), Annexe III §5.7.2 Table31
 * https://rt-re-batiment.developpement-durable.gouv.fr/faq-re2020-153-pourquoi-les-surfaces-de-plancher-a823.html
 */
export function classifyGroupLossSurfaces(building: Pick<Building, 'envelope'>, groupId: string): GroupLossSurfaces {
  let facadeAreaM2 = 0;
  let roofAreaM2 = 0;
  const add = (cls: 'facade' | 'roof', area: number) => {
    if (cls === 'facade') facadeAreaM2 += area;
    else roofAreaM2 += area;
  };
  const envelope = building.envelope;
  if (!envelope) {
    throw new Error('Building envelope is required to classify §5.6.3.1.5 loss surfaces.');
  }
  for (const wall of envelope.walls) {
    if (wall.groupId !== groupId) continue;
    add(classifyLossSurface(wall.inclination, `Wall '${wall.id}'`), getRawValue(wall.area));
  }
  for (const window of envelope.windows) {
    if (window.groupId !== groupId) continue;
    add(classifyLossSurface(window.inclination, `Window '${window.id}'`), getRawValue(window.area));
  }
  for (const roof of envelope.roofs) {
    if (roof.groupId !== groupId) continue;
    add(classifyLossSurface(roof.inclination, `Roof '${roof.id}'`), getRawValue(roof.area));
  }
  return { facadeAreaM2, roofAreaM2 };
}

// ---------------------------------------------------------------------------
// §5.6.3.3.1 — Eq. 150 and Tableau 29
// ---------------------------------------------------------------------------

/**
 * Eq. 150 zone coefficients:
 *   C_def_façade^zone = Σ_g A_f^g·Q4Pa_surf^g / 4^(2/3)
 *   C_def_toit^zone   = Σ_g A_t^g·Q4Pa_surf^g / 4^(2/3)
 *
 * @param groups per-group surfaces with the group's Q4Pa_surf^g (m³/(h·m²))
 */
export function calculateZonePermeabilityCoefficients(
  groups: ReadonlyArray<{ surfaces: GroupLossSurfaces; q4PaSurf: number }>
): { facade: number; roof: number } {
  const denominator = Math.pow(PERMEABILITY_REFERENCE_PRESSURE_PA, PERMEABILITY_FLOW_EXPONENT);
  let facade = 0;
  let roof = 0;
  for (const { surfaces, q4PaSurf } of groups) {
    if (!Number.isFinite(q4PaSurf) || q4PaSurf < 0) {
      throw new Error(
        `Eq. 150 requires a finite non-negative Q4Pa_surf per group; received ${q4PaSurf}.`
      );
    }
    facade += (surfaces.facadeAreaM2 * q4PaSurf) / denominator;
    roof += (surfaces.roofAreaM2 * q4PaSurf) / denominator;
  }
  return { facade, roof };
}

/**
 * Tableau 29 distribution of the zone coefficients onto one group:
 *   C_def_façade,{vb,vh,sb,sh}^g = ¼·Rat_f^g·C_def_façade^zone
 *   C_def_toit^g = Rat_t^g·C_def_toit^zone (only when the zone touches a roof)
 * with Rat_f^g = A_f^g / A_f^zone and Rat_t^g = A_t^g / A_t^zone (Eq. 140).
 */
export function distributeGroupDefectCoefficients(
  zoneCoefficients: { facade: number; roof: number },
  zoneSurfaces: GroupLossSurfaces,
  groupSurfaces: GroupLossSurfaces
): { facadeRatio: number; roofRatio: number; coefficients: GroupDefectCoefficients } {
  // A zone without any surface of a class has C_def^zone = 0 for that class
  // (Eq. 150), so its Rat^g·C^zone products vanish whatever Rat^g would be;
  // the ratio is taken as 0 there rather than 0/0. A zone without roof
  // surface has no roof defect at all (Tableau 27; §5.6.3.3.2 « quatre s'il
  // ne possède pas de toit »).
  const zoneHasFacade = zoneSurfaces.facadeAreaM2 > 0;
  const zoneHasRoof = zoneSurfaces.roofAreaM2 > 0;
  const facadeRatio = zoneHasFacade ? groupSurfaces.facadeAreaM2 / zoneSurfaces.facadeAreaM2 : 0;
  const roofRatio = zoneHasRoof ? groupSurfaces.roofAreaM2 / zoneSurfaces.roofAreaM2 : 0;
  const quarter = 0.25 * facadeRatio * zoneCoefficients.facade;
  return {
    facadeRatio,
    roofRatio,
    coefficients: {
      facadeWindwardLow: quarter,
      facadeWindwardHigh: quarter,
      facadeLeewardLow: quarter,
      facadeLeewardHigh: quarter,
      roof: zoneHasRoof ? roofRatio * zoneCoefficients.roof : undefined,
    },
  };
}

// ---------------------------------------------------------------------------
// §5.6.3.1.4 and §5.6.3.3.1 — defect heights
// ---------------------------------------------------------------------------

/** Our own hypothesis, for a comparison only: a home is treated like any other use in Eq. 138. */
export type AirBetweenStoreys = 'OWN_HYPOTHESIS:AIR_BETWEEN_STOREYS';
/** Our own hypothesis, for a comparison only: Table 23 is read at the slope of the roof, which the note under it rules out. */
export type RoofBySlope = 'OWN_HYPOTHESIS:ROOF_BY_SLOPE';
/** Our own hypothesis (AMB-627): air crosses flats in winter where the study file says so, also where it does not in summer. */
export type CrossingAsEntered = 'OWN_HYPOTHESIS:CROSSING_AS_ENTERED';
/** Our own hypothesis (AMB-679): in a use where nobody sleeps the leak of the roof stands at the top of the zone, as Tables 28 and 29 print it. */
export type RoofLeakAtZoneHeight = 'OWN_HYPOTHESIS:ROOF_LEAK_AT_ZONE_HEIGHT';
/** Table 23, « Normal », roof columns 60°–80° and 30°–60° from the vertical. They are the same in both height rows. */
const ROOF_60_TO_80_DEG = -0.5, ROOF_30_TO_60_DEG = -0.2;

/** The roof column of a crossed zone by the mean slope of all its roof surfaces, by area. Undefined for a flat one, or without a roof. */
function roofCoefficientBySlope({ envelope }: Building, zone: Building['zones'][number]): number | undefined {
  const own = new Set(zone.groups.map(({ id }) => id));
  let area = 0, weighted = 0;
  for (const surface of [...envelope.walls, ...envelope.windows, ...envelope.roofs]) {
    if (!own.has(surface.groupId) || classifyLossSurface(surface.inclination, `Surface '${surface.id}'`) !== 'roof') continue;
    const each = getRawValue(surface.area);
    area += each;
    weighted += each * surface.inclination;
  }
  const fromVertical = area > 0 ? 90 - weighted / area : 90;
  // A roof of exactly 10° counts as flat, also when the mean is a rounding error away from it.
  if (fromVertical > 80 - 1e-9) return undefined;
  return fromVertical > 60 ? ROOF_60_TO_80_DEG : ROOF_30_TO_60_DEG;
}

/**
 * §5.6.3.1.4: « Si i_hebergement = 1 (usage d'habitation ou d'hébergement)
 * ou h_zone < 3 (m), alors δ_permea_verticale = 0 […] Sinon
 * δ_permea_verticale = 1 ». Our hypothesis lets air pass in homes alone (AMB-366). i_hebergement = 1 for homes, hotels at night and the two kinds of health establishments with beds (§4.1.3.2
 * Tableau 4), so they are δ = 0 at every h_zone, including heights ≥ 3 m.
 */
export function resolveVerticalPermeabilityIndicator(usage: UsageType, zoneHeightM: number, hypothesis?: AirBetweenStoreys): 0 | 1 {
  const isHebergement = peopleSleepIn(usage) && !(hypothesis !== undefined && isHome(usage));
  return isHebergement || zoneHeightM < DEFECT_HEIGHT_CAP_NO_VERTICAL_TRANSFER_M ? 0 : 1;
}

/**
 * §5.6.3.3.1 « Hauteur des défauts d'étanchéité »:
 *   δ = 1: z_b = z + h_plancher + 0.25·min(h_zone, 15), z_h = … + 0.75·min(h_zone, 15),
 *          z_t = … + min(h_zone, 15)
 *   δ = 0: same with min(h_zone, 3)
 *
 * The common offset z + h_plancher (site reference and floor altitude) is
 * omitted: P_ib holds at the floor of the zone, so heights start there
 * (AMB-170). For a single group the offset would only move P_ib.
 *
 * Tables 28 and 29 of the same pages print the roof at h_zone, without the cap
 * of the list. Our hypotheses take that reading: `hypothesis` in homes (AMB-366), and `roofLeak` where
 * nobody sleeps (AMB-679). It only differs above 15 m. They move the leaks alone: the air inlets keep the heights of p. 149.
 */
export function resolveDefectHeights(usage: UsageType, zoneHeightM: number, hypothesis?: AirBetweenStoreys, roofLeak?: RoofLeakAtZoneHeight): DefectHeights {
  if (!Number.isFinite(zoneHeightM) || zoneHeightM <= 0) {
    throw new Error(
      `Defect heights (§5.6.3.3.1) require a finite positive h_zone; received ${zoneHeightM}.`
    );
  }
  const deltaPermeaVerticale = resolveVerticalPermeabilityIndicator(usage, zoneHeightM, hypothesis);
  const cap =
    deltaPermeaVerticale === 1
      ? DEFECT_HEIGHT_CAP_VERTICAL_TRANSFER_M
      : DEFECT_HEIGHT_CAP_NO_VERTICAL_TRANSFER_M;
  const h = Math.min(zoneHeightM, cap);
  const airOfHome = hypothesis !== undefined && isHome(usage) && deltaPermeaVerticale === 1;
  const atTheTop = airOfHome || (roofLeak !== undefined && !isHome(usage) && deltaPermeaVerticale === 1);
  return {
    deltaPermeaVerticale,
    low: DEFECT_LOW_HEIGHT_FRACTION * h,
    high: DEFECT_HIGH_HEIGHT_FRACTION * h,
    roof: atTheTop ? zoneHeightM : h,
    ...(airOfHome ? { inletsBelow3M: true as const } : {}),
  };
}

// ---------------------------------------------------------------------------
// §5.6.3.1.3 — Cp
// ---------------------------------------------------------------------------

/**
 * REQ-023: Table 22 fixes the supported non-collective usages to traversant.
 * Collective housing requires both summer traversance and undercut internal
 * doors (§5.6.3.1.3). The explicit winter declaration owns that conjunction;
 * neither a summer group flag nor missing input supplies it.
 */
/** ✅ Table 22 (p. 144): air crosses no hotel at night and no care home, and it crosses the night part of a health establishment (AMB-674). Flats say it themselves. */
const NOT_CROSSED: ReadonlySet<UsageType> = new Set([UsageType.HOTEL_NIGHT, UsageType.LARGE_HOTEL_NIGHT, UsageType.CARE_HOME]);
export const airCrossesInWinter = (usage: UsageType): boolean => !NOT_CROSSED.has(usage);

export function resolveWinterInfiltrationTraversance(usage: UsageType, declared: boolean | undefined): boolean {
  if (declared !== undefined && typeof declared !== 'boolean') {
    throw new Error('Winter infiltration traversance requires a boolean declaration.');
  }
  if (usage === UsageType.COLLECTIVE_HOUSING) {
    if (declared === undefined) {
      throw new Error('Collective housing requires explicit winterTraversant for §5.6.3.1.3; summer traversance alone is insufficient.');
    }
    return declared;
  }
  if (usage !== UsageType.SINGLE_FAMILY_HOUSE && !hasRooms(usage)) {
    throw new Error(`Table 22 winter traversance is not supported for usage ${String(usage)}.`);
  }
  const crossed = airCrossesInWinter(usage);
  if (declared !== undefined && declared !== crossed) {
    throw new Error(`Table 22 fixes winterTraversant=${crossed} for usage ${usage}; a ${declared} declaration contradicts the convention.`);
  }
  return crossed;
}

/**
 * REQ-023: Table 24 has one fixed non-traversant row. Table 23 consumes a
 * separately authored h_moy band, never the defect-placement h_zone. The
 * band FROM_15_TO_50_M denotes the printed strict interval, not its endpoints.
 */
export function resolveInfiltrationPressureCoefficients(
  exposure: InfiltrationWindExposure,
  winterTraversant: boolean,
  pressureHeightBand?: InfiltrationPressureHeightBand
): PressureCoefficients {
  if (typeof winterTraversant !== 'boolean') {
    throw new Error('Pressure coefficients require an explicit boolean winterTraversant.');
  }
  if (!winterTraversant) return { ...TABLE_24_PRESSURE_COEFFICIENTS };
  if (exposure !== 'exposed' && exposure !== 'average' && exposure !== 'sheltered') {
    throw new Error(`Tableau 23 requires a valid shielding category; received ${String(exposure)}.`);
  }
  if (pressureHeightBand === 'BELOW_15_M') {
    return { ...TABLE_23_PRESSURE_COEFFICIENTS_H_MOY_BELOW_15_M[exposure] };
  }
  if (pressureHeightBand === 'FROM_15_TO_50_M') {
    return { ...TABLE_23_PRESSURE_COEFFICIENTS_H_MOY_15_TO_50_M[exposure] };
  }
  if (pressureHeightBand === 'ABOVE_50_M') {
    if (exposure === 'exposed') return { ...TABLE_23_PRESSURE_COEFFICIENTS_H_MOY_ABOVE_50_M_EXPOSED };
    throw new Error('Tableau 23 h_moy > 50 m prints only Ouvert; no Normal or Ecranté row is established. The conventional Normal row cannot borrow Ouvert.');
  }
  throw new Error('Traversant infiltration requires a valid Tableau 23 pressureHeightBand; h_zone cannot supply h_moy.');
}

/**
 * REQ-023. The one-storey declaration supports the low-rise row only.
 * The h_zone guard limits its scope. Explicit geometry supplies h_moy separately.
 */
function resolveLowRisePressureCoefficients(exposure: InfiltrationWindExposure, zoneHeightM: number): PressureCoefficients {
  if (zoneHeightM >= TABLE_23_H_MOY_ROW_LIMIT_M) {
    throw new Error('Infiltration geometry requires an explicit pressureHeightBand for h_zone >= 15 m.');
  }
  return { ...TABLE_23_PRESSURE_COEFFICIENTS_H_MOY_BELOW_15_M[exposure] };
}

// ---------------------------------------------------------------------------
// Static geometry per group
// ---------------------------------------------------------------------------

function requireGroupHeight(group: ThermalGroup): number {
  const height = group.height === undefined ? undefined : getRawValue(group.height);
  if (typeof height !== 'number' || !Number.isFinite(height) || height <= 0) {
    throw new Error(
      `Thermal group '${group.id}' has no finite positive height. Annexe III §5.6.3.3.1 ` +
        `places the leakage defects at fractions of h_zone; an explicit group height is ` +
        `required and none may be assumed.`
    );
  }
  return height;
}

/** What the zone declares, or what its study file says where the rule asks for it. */
const crossingIn = (geometry: Building['zones'][number]['infiltrationGeometry'], rule: CrossingAsEntered | undefined): boolean | undefined =>
  rule !== undefined && geometry?.crossedInFile === true ? true : geometry?.winterTraversant;

/**
 * Build the hour-independent aeraulic description of every group.
 *
 * REQ-023: §5.6.2 Table 21 requires the same effective Q4Pa_surf for all
 * groups of one zone. Separate zones may differ. Explicit uniform envelope
 * authoring and complete zone authoring are mutually exclusive input routes.
 *
 * Explicit geometry separates the defect-placement h_zone from the pressure
 * band’s h_moy. The one-storey declaration uses the group ceiling height
 * and supports only low-rise buildings (REQ-023).
 */
export function prepareInfiltrationGeometry(
  building: Building,
  declaration: InfiltrationScreeningDeclaration,
  hypothesis?: AirBetweenStoreys,
  roofRule?: RoofBySlope,
  crossingRule?: CrossingAsEntered,
  roofLeak?: RoofLeakAtZoneHeight
): Map<string, GroupInfiltrationGeometry> {
  const screening = resolveRegulatoryInfiltrationScreening(declaration);
  const exposure = screening.exposure;
  const uniformQ4 = building.envelope.q4PaSurf;
  if (uniformQ4 !== undefined && building.zones.some(zone => zone.effectiveQ4PaSurf !== undefined)) {
    throw new Error('Infiltration requires either uniform envelope.q4PaSurf or effectiveQ4PaSurf on every zone; mixed authoring is ambiguous.');
  }
  const byGroup = new Map<string, GroupInfiltrationGeometry>();
  for (const zone of building.zones) {
    const q4PaSurf = uniformQ4 === undefined ? zone.effectiveQ4PaSurf : uniformQ4;
    if (q4PaSurf === undefined || !Number.isFinite(q4PaSurf) || q4PaSurf < 0) {
      throw new Error(
        `Zone '${zone.id}' requires a finite non-negative Q4Pa_surf; received ${String(q4PaSurf)}. ` +
        'Author uniform envelope.q4PaSurf or effectiveQ4PaSurf on every zone; no regulatory value is defaulted.'
      );
    }
    const groupSurfaces = zone.groups.map((group) => ({
      group,
      surfaces: classifyGroupLossSurfaces(building, group.id),
    }));
    const zoneSurfaces: GroupLossSurfaces = groupSurfaces.reduce(
      (sum, { surfaces }) => ({
        facadeAreaM2: sum.facadeAreaM2 + surfaces.facadeAreaM2,
        roofAreaM2: sum.roofAreaM2 + surfaces.roofAreaM2,
      }),
      { facadeAreaM2: 0, roofAreaM2: 0 }
    );
    const zoneCoefficients = calculateZonePermeabilityCoefficients(
      groupSurfaces.map(({ surfaces }) => ({ surfaces, q4PaSurf }))
    );
    const slopedRoof = roofRule === undefined ? undefined : roofCoefficientBySlope(building, zone);
    for (const { group, surfaces } of groupSurfaces) {
      const explicitGeometry = zone.infiltrationGeometry;
      if (explicitGeometry !== undefined) {
        if (typeof explicitGeometry.winterTraversant !== 'boolean') {
          throw new Error(`Zone '${zone.id}' explicit infiltration geometry requires boolean winterTraversant.`);
        }
      }
      const winterTraversant = resolveWinterInfiltrationTraversance(zone.usage, crossingIn(explicitGeometry, crossingRule));
      const zoneHeightM = explicitGeometry === undefined
        ? requireGroupHeight(group)
        : getRawValue(explicitGeometry.hZone);
      if (!Number.isFinite(zoneHeightM) || zoneHeightM <= 0) {
        throw new Error(`Zone '${zone.id}' hZone must be finite and positive for §5.6 defect placement.`);
      }
      const { facadeRatio, roofRatio, coefficients } = distributeGroupDefectCoefficients(
        zoneCoefficients,
        zoneSurfaces,
        surfaces
      );
      const pressureCoefficients = explicitGeometry === undefined
        ? resolveLowRisePressureCoefficients(exposure, zoneHeightM)
        : resolveInfiltrationPressureCoefficients(exposure, winterTraversant, explicitGeometry.pressureHeightBand);
      if (winterTraversant && slopedRoof !== undefined) pressureCoefficients.roof = slopedRoof;
      byGroup.set(group.id, {
        ...(screening.provenance === undefined ? {} : { screeningProvenance: screening.provenance }),
        groupId: group.id,
        zoneId: zone.id,
        surfaces,
        facadeRatio,
        roofRatio,
        coefficients,
        heights: resolveDefectHeights(zone.usage, zoneHeightM, hypothesis, roofLeak),
        pressureCoefficients,
      });
    }
  }
  return byGroup;
}

/**
 * REQ-023: Eq.150 / Tableau29 leakage capacity at the 4 Pa test pressure.
 * This diagnostic sums the group's actual defect coefficients; it is not
 * the weather-driven entering flow or a floor-area allocation of a total.
 * @source ✅ Annexe III §5.6.3.3.1 Eq.150 / Tableau29 and §5.6.3.3.2 Eq.151
 */
export function calculateNominalGroupInfiltration(geometry: GroupInfiltrationGeometry): CubicMetersPerHour {
  const c = geometry.coefficients;
  let coefficient = c.facadeWindwardLow + c.facadeWindwardHigh + c.facadeLeewardLow + c.facadeLeewardHigh;
  if (c.roof !== undefined) coefficient += c.roof;
  return cubicMetersPerHour(coefficient * PERMEABILITY_REFERENCE_PRESSURE_PA ** PERMEABILITY_FLOW_EXPONENT);
}

// ---------------------------------------------------------------------------
// Hourly balance — Eqs. 135–137, 151, 156/157, 161, 167
// ---------------------------------------------------------------------------

/**
 * Isolated indoor-density approximation standing in for Eq. 132.
 *
 * Eq. 132: ρ_int^g = ρ_ref·(273 + θ_ref)/(273 + θ_i,g,fin) × (1 + ω_i,g)/(1 +
 * ω_i,g·M_a/M_w). The humidity factor needs ω_i,g from §8.3.3.3 Eq. 834,
 * whose normative initial state remains unresolved (AMB-039). Residential
 * Th-B supplies that state separately. The dry approximation below evaluates
 * the temperature factor alone (ω_i,g = 0).
 */
export function indoorDensityDryApproximation(indoorTempC: number): number {
  if (!Number.isFinite(indoorTempC)) {
    throw new Error(`Indoor temperature must be finite for Eq. 132; received ${indoorTempC}.`);
  }
  // Use the Eq. 131 reference density and 19 °C temperature.
  return (
    (RHO_REF_KG_PER_M3 * (273 + HUMIDITY_AWARE_REFERENCE_TEMPERATURE_C)) / (273 + indoorTempC)
  );
}

function requireExternalEq131(externalAir: HumidityAwareAirState<'external'>): void {
  if (
    externalAir.role !== 'external' ||
    externalAir.sourceEquation !== '131' ||
    !isZoneAirDensityConvention(externalAir.densityConvention)
  ) {
    throw new Error('Infiltration requires an Annexe III §5.6 Eq. 131 external-air state.');
  }
}

/** Eq. 151: q_v,def(ΔP) = sgn(ΔP)·C_def^g·|ΔP|^(2/3). */
export function permeabilityFlow(coefficient: number, deltaPressurePa: number): number {
  return (
    Math.sign(deltaPressurePa) *
    coefficient *
    Math.pow(Math.abs(deltaPressurePa), PERMEABILITY_FLOW_EXPONENT)
  );
}

interface LeakageDefect {
  id: InfiltrationDefectId;
  heightM: number;
  cp: number;
  coefficient: number;
  /** Eq. 136 P_ext,comp; independent of P_ib, so evaluated once per hour. */
  exteriorPressure: number;
  /** The ρ_int·g·z_comp term of Eq. 137; independent of P_ib. */
  interiorHead: number;
}

/** The hour's fixed operands of the Eq. 167 balance, everything but P_ib. */
interface LeakageBalanceState {
  defects: readonly LeakageDefect[];
  rhoExt: number;
  rhoInt: number;
  mechanicalNetMassFlow: number;
}

/** The hour's leakage defect with its P_ib-independent Eq. 136/137 operands. */
function leakageDefect(
  id: InfiltrationDefectId,
  heightM: number,
  cp: number,
  coefficient: number,
  dynamicPressure: number,
  rhoExt: number,
  rhoInt: number
): LeakageDefect {
  return {
    id,
    heightM,
    cp,
    coefficient,
    exteriorPressure: cp * dynamicPressure - GRAVITY_M_PER_S2 * heightM * rhoExt, // Eq. 136
    interiorHead: rhoInt * GRAVITY_M_PER_S2 * heightM, // Eq. 137 hydrostatic term
  };
}

/** Eq. 135 ΔP_comp = P_ext,comp (Eq. 136) − P_int,comp (Eq. 137) at zone pressure `pib`. */
function defectDeltaPressure(defect: LeakageDefect, pib: number): number {
  const pInt = pib - defect.interiorHead; // Eq. 137
  return defect.exteriorPressure - pInt; // Eq. 135
}

/** Eq. 161 q_m = ρ·q_v, in kg/s. */
function defectMassFlow(state: LeakageBalanceState, deltaPressurePa: number, volumeFlow: number): number {
  // §5.6.3.4.4: both extractions print the density rule without its
  // inequality; entering (ΔP > 0) at ρ_ext / leaving at ρ_int is the
  // reading consistent with §5.6.1 and with mass conservation.
  const rho = deltaPressurePa > 0 ? state.rhoExt : state.rhoInt;
  return (rho * volumeFlow) / 3600; // Eq. 161
}

/**
 * Evaluate the Eq. 167 residual Σ q_m,def + q_m,mech at zone pressure `pib`.
 * Sum in the same order as the reported components without allocating
 * per-defect records at each bisection step.
 */
function leakageBalance(state: LeakageBalanceState, pib: number): number {
  let sum = 0;
  for (const defect of state.defects) {
    const deltaPressurePa = defectDeltaPressure(defect, pib);
    sum += defectMassFlow(state, deltaPressurePa, permeabilityFlow(defect.coefficient, deltaPressurePa)); // Eq. 151
  }
  return sum + state.mechanicalNetMassFlow;
}

/**
 * Bisection midpoints whose decision is known without evaluating Eq. 167.
 * `positiveThrough`: every midpoint ≤ it evaluates to a residual > 0;
 * `negativeFrom`: every midpoint ≥ it evaluates to a residual < 0.
 */
interface CertifiedLeakageSigns {
  positiveThrough: number;
  negativeFrom: number;
}

/** Nothing certified: every midpoint is evaluated. @source 🔧 numerical-method setting, not a physical or regulatory value */
const NO_CERTIFIED_SIGNS: CertifiedLeakageSigns = { positiveThrough: -Infinity, negativeFrom: Infinity };

/**
 * Safeguarded-Newton steps spent locating the root before certifying around it.
 * @source 🔧 numerical-method setting; P_ib is bit-identical for any value (it only changes how many evaluations are skipped)
 */
const ROOT_LOCATION_STEPS = 30;
/**
 * Widening attempts for the certified bracket around the located root.
 * @source 🔧 numerical-method setting; P_ib is bit-identical for any value (it only changes how many evaluations are skipped)
 */
const CERTIFICATION_ATTEMPTS = 6;

/**
 * Upper bound on |computed − exact| of leakageBalance for any P_ib with
 * |P_ib| ≤ pibMagnitude, where "exact" is real arithmetic on the same stored
 * double operands.
 *
 * Per defect, ΔP = P_ext − (P_ib − head) costs two roundings, so its error is
 * below δ = 4·eps·D with D = |P_ext| + |head| + |P_ib| (a 4× margin). As
 * x ↦ |x|^(2/3) is subadditive, an error δ in ΔP moves |ΔP|^(2/3) by at most
 * δ^(2/3); a ρ_ext/ρ_int choice flipped by that error only happens where
 * |ΔP| ≤ δ, i.e. on terms bounded by K·(2δ)^(2/3) each, so 4·K·δ^(2/3) covers
 * both effects, with K = max(ρ)·|C|/3600. Math.pow and the three products
 * add a few ulps relative to the term (8·eps·K·D^(2/3)), and the n + 1
 * additions of the sum at most (n + 2)·eps times the summed magnitudes. The
 * result carries a further 16× safety factor.
 *
 * The bound assumes Math.pow is accurate to a few units in the last place.
 * ECMAScript leaves this precision implementation-dependent. Larger errors
 * could invalidate the sign guarantee in certifyLeakageSigns.
 */
function leakageBalanceErrorBound(state: LeakageBalanceState, pibMagnitude: number): number {
  const eps = Number.EPSILON;
  const rhoMax = Math.max(state.rhoExt, state.rhoInt);
  let termErrors = 0;
  let magnitudes = Math.abs(state.mechanicalNetMassFlow);
  for (const defect of state.defects) {
    const k = (rhoMax * Math.abs(defect.coefficient)) / 3600;
    const d = Math.abs(defect.exteriorPressure) + Math.abs(defect.interiorHead) + pibMagnitude;
    const dPow = Math.pow(d, PERMEABILITY_FLOW_EXPONENT);
    termErrors += 4 * k * Math.pow(4 * eps * d, PERMEABILITY_FLOW_EXPONENT) + 8 * eps * k * dPow;
    magnitudes += k * dPow;
  }
  return 16 * (termErrors + (state.defects.length + 2) * eps * magnitudes);
}

/** Eq. 167 residual and its P_ib derivative −Σ (2/3)·q_m/ΔP; guidance only, never a decision. */
function leakageBalanceWithSlope(state: LeakageBalanceState, pib: number): { residual: number; slope: number } {
  let residual = state.mechanicalNetMassFlow;
  let slope = 0;
  for (const defect of state.defects) {
    const deltaPressurePa = defectDeltaPressure(defect, pib);
    const massFlow = defectMassFlow(state, deltaPressurePa, permeabilityFlow(defect.coefficient, deltaPressurePa));
    residual += massFlow;
    slope -= deltaPressurePa === 0
      ? (defect.coefficient === 0 ? 0 : Infinity)
      : (PERMEABILITY_FLOW_EXPONENT * massFlow) / deltaPressurePa;
  }
  return { residual, slope };
}

/**
 * Certify the residual sign away from the root to skip redundant Eq. 167
 * evaluations. Bisection still uses the same midpoints and decisions.
 *
 * The exact residual is strictly decreasing in P_ib. If the COMPUTED residual
 * at x exceeds 2E (E from leakageBalanceErrorBound), the exact one there
 * exceeds E, hence so does the exact one at every midpoint m ≤ x, and the
 * computed residual at m is > 0: the decision is known. Symmetrically below
 * −2E. A few safeguarded Newton steps locate the root; certification then
 * evaluates leakageBalance itself at points on either side. When anything
 * fails to certify (a kink at the root, non-finite operands), no decision is
 * skipped on that side.
 */
function certifyLeakageSigns(state: LeakageBalanceState, lo: number, hi: number): CertifiedLeakageSigns {
  // Monotonicity needs positive densities and non-negative coefficients.
  if (!(state.rhoExt > 0 && state.rhoInt > 0) || state.defects.some((defect) => !(defect.coefficient >= 0))) {
    return NO_CERTIFIED_SIGNS;
  }
  const bound = leakageBalanceErrorBound(state, Math.max(Math.abs(lo), Math.abs(hi)));
  if (!Number.isFinite(bound)) return NO_CERTIFIED_SIGNS;

  let below = lo;
  let above = hi;
  let root = 0.5 * (lo + hi);
  let slope = NaN;
  for (let step = 0; step < ROOT_LOCATION_STEPS; step++) {
    const probe = leakageBalanceWithSlope(state, root);
    slope = probe.slope;
    if (probe.residual > 0) below = root;
    else above = root;
    if (Math.abs(probe.residual) <= bound) break;
    let next = root - probe.residual / probe.slope;
    if (!(next > below && next < above)) next = 0.5 * (below + above);
    root = next;
  }

  const width = (8 * bound) / Math.abs(slope);
  if (!(width > 0 && Number.isFinite(width))) return NO_CERTIFIED_SIGNS;
  let positiveThrough = -Infinity;
  let negativeFrom = Infinity;
  for (let attempt = 0, scale = 1; attempt < CERTIFICATION_ATTEMPTS; attempt++, scale *= 4) {
    if (positiveThrough === -Infinity) {
      const x = Math.max(lo, root - scale * width);
      if (leakageBalance(state, x) > 2 * bound) positiveThrough = x;
    }
    if (negativeFrom === Infinity) {
      const x = Math.min(hi, root + scale * width);
      if (leakageBalance(state, x) < -2 * bound) negativeFrom = x;
    }
    if (positiveThrough !== -Infinity && negativeFrom !== Infinity) break;
  }
  return { positiveThrough, negativeFrom };
}

/**
 * Solve the group's §5.6 leakage balance for one hour.
 *
 * ΔP_comp = P_ext,comp − P_int,comp (Eq. 135) with
 *   P_ext,comp = ½·Cp·ρ_ext·V_ventc² − g·z_comp·ρ_ext (Eq. 136)
 *   P_int,comp = P_ib − ρ_int·g·z_comp (Eq. 137)
 * q_v,def(ΔP) from Eq. 151, q_m = ρ·q_v (Eq. 161) with ρ = ρ_ext when the
 * flow enters (ΔP > 0) and ρ = ρ_int when it leaves (§5.6.3.4.4), and
 * Eq. 167 « Σ_groupe [Σ q_m,def(ΔP) + Σ q_m,EA(ΔP)] + q_m,spec_soufflé +
 * q_m,spec_repris = 0 » solved for P_ib. Bbio has no air inlets on this path
 * (q_m,EA = 0), and the supported model has one group per zone pressure.
 */
export function solveGroupInfiltration(input: GroupInfiltrationInput): GroupInfiltrationResult {
  const { geometry, externalAir, mechanical } = input;
  if (mechanical.kind === 'extraction-only') {
    throw new Error('Extraction-only mechanical terms require solveZoneAirflow and a genuine preceding Eq132 state.');
  }
  requireExternalEq131(externalAir);
  const rhoExt = getRawValue(externalAir.density);
  let rhoInt: number;
  if (input.indoorAir === undefined) {
    // This approximation requires a separate upstream check for the Th-B humidity state.
    rhoInt = indoorDensityDryApproximation(getRawValue(input.indoorTemp));
  } else {
    const checked = createInternalAirStateFromPrevious(input.indoorTemp, input.indoorAir);
    if (input.indoorAir.temperature !== input.indoorTemp || input.indoorAir.density !== checked.density) {
      throw new Error('Infiltration Eq132 state must retain the actual thermal predecessor and its humidity-derived density.');
    }
    rhoInt = getRawValue(checked.density);
  }
  const wind = getRawValue(input.windSpeed);
  if (!Number.isFinite(wind) || wind < 0) {
    throw new Error(`V_ventc must be a finite non-negative wind speed; received ${wind}.`);
  }
  const dynamicPressure = 0.5 * rhoExt * wind * wind;

  // Eqs. 156/157 with the §5.6.1 sign convention (entering positive).
  let mechanicalNetMassFlow = 0;
  if (mechanical.kind === 'explicit') {
    const supply = getRawValue(mechanical.supplyFlow);
    const extract = getRawValue(mechanical.extractFlow);
    if (!Number.isFinite(supply) || supply < 0 || !Number.isFinite(extract) || extract < 0) {
      throw new Error(
        `Eq. 167 mechanical terms require finite non-negative q_spec_soufflé/q_spec_repris; ` +
          `received supply=${supply}, extract=${extract} m³/h.`
      );
    }
    if (mechanical.supplyAir.role !== 'supply' || mechanical.supplyAir.sourceEquation !== '133') {
      throw new Error('Eq. 157 requires an Annexe III §5.6 Eq. 133 supply-air state.');
    }
    const rhoSupply = getRawValue(mechanical.supplyAir.density);
    const qmSupply = (rhoSupply * supply) / 3600; // Eq. 157
    const qmExtract = (rhoInt * extract) / 3600; // Eq. 156
    mechanicalNetMassFlow = qmSupply - qmExtract;
  }

  const { coefficients, heights, pressureCoefficients } = geometry;
  const hourDefect = (id: InfiltrationDefectId, heightM: number, cp: number, coefficient: number) =>
    leakageDefect(id, heightM, cp, coefficient, dynamicPressure, rhoExt, rhoInt);
  const defects: LeakageDefect[] = [
    hourDefect('facade-windward-low', heights.low, pressureCoefficients.windward, coefficients.facadeWindwardLow),
    hourDefect('facade-windward-high', heights.high, pressureCoefficients.windward, coefficients.facadeWindwardHigh),
    hourDefect('facade-leeward-low', heights.low, pressureCoefficients.leeward, coefficients.facadeLeewardLow),
    hourDefect('facade-leeward-high', heights.high, pressureCoefficients.leeward, coefficients.facadeLeewardHigh),
  ];
  if (coefficients.roof !== undefined) {
    defects.push(hourDefect('roof', heights.roof, pressureCoefficients.roof, coefficients.roof));
  }

  const state: LeakageBalanceState = { defects, rhoExt, rhoInt, mechanicalNetMassFlow };

  // Eqs151/167: without any prepared leakage conductance or inlet law,
  // the explicit mechanical balance is constant in P_ib. Zero admits every
  // pressure; nonzero admits none. The unavailable C/D limb is separate.
  if (mechanical.kind === 'explicit' && defects.every(defect => defect.coefficient === 0)) {
    if (!Number.isFinite(mechanicalNetMassFlow)) {
      throw new Error(
        `Eq. 167 requires a finite stored mechanical mass balance for group '${geometry.groupId}'; ` +
          `received ${mechanicalNetMassFlow} kg/s.`
      );
    }
    if (mechanicalNetMassFlow === 0) {
      throw new Error(
        `Eq. 167 cannot determine a unique pressure for group '${geometry.groupId}': ` +
          'all prepared leakage coefficients and the stored mechanical mass balance are zero.'
      );
    }
    throw new Error(
      `Eq. 167 has no root for group '${geometry.groupId}': all prepared leakage coefficients are zero ` +
        `and the stored mechanical mass balance is ${mechanicalNetMassFlow} kg/s.`
    );
  }

  // With positive prepared leakage conductance, Eq. 167 is strictly decreasing
  // in P_ib (every ΔP_comp = … − P_ib), so a sign-changing bracket has one root.
  // Expand geometrically and fail
  // loudly if none is found: no fallback pressure may be assumed.
  let lo = -100;
  let hi = 100;
  let fLo = leakageBalance(state, lo);
  let fHi = leakageBalance(state, hi);
  for (let k = 0; k < 20 && !(fLo >= 0 && fHi <= 0); k++) {
    lo *= 2;
    hi *= 2;
    fLo = leakageBalance(state, lo);
    fHi = leakageBalance(state, hi);
  }
  if (!(fLo >= 0 && fHi <= 0)) {
    throw new Error(
      `Eq. 167 has no root in [${lo}, ${hi}] Pa (f(lo)=${fLo}, f(hi)=${fHi} kg/s) for group ` +
        `'${geometry.groupId}'; the zone pressure cannot be resolved.`
    );
  }
  // Bisection to 1e-9 Pa. Decisions certifyLeakageSigns has proven are taken
  // without evaluating; every other midpoint is evaluated as before.
  const certified = certifyLeakageSigns(state, lo, hi);
  for (let iter = 0; iter < 200 && hi - lo > 1e-9; iter++) {
    const mid = 0.5 * (lo + hi);
    if (mid <= certified.positiveThrough) {
      lo = mid;
    } else if (mid >= certified.negativeFrom) {
      hi = mid;
    } else if (leakageBalance(state, mid) > 0) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  const pibPa = 0.5 * (lo + hi);
  const components = defects.map((defect): InfiltrationDefectFlow => {
    const deltaPressurePa = defectDeltaPressure(defect, pibPa);
    const volumeFlow = permeabilityFlow(defect.coefficient, deltaPressurePa); // Eq. 151
    return {
      id: defect.id,
      heightM: defect.heightM,
      pressureCoefficient: defect.cp,
      coefficient: defect.coefficient,
      deltaPressurePa,
      volumeFlow,
      massFlow: defectMassFlow(state, deltaPressurePa, volumeFlow),
    };
  });
  let entering = 0;
  let leaving = 0;
  for (const c of components) {
    if (c.volumeFlow > 0) entering += c.volumeFlow;
    else leaving += c.volumeFlow;
  }
  return {
    pibPa,
    externalDensity: rhoExt,
    indoorDensity: rhoInt,
    enteringFlow: cubicMetersPerHour(entering),
    leavingFlow: leaving,
    mechanicalKind: mechanical.kind,
    mechanicalNetMassFlow,
    components,
  };
}
