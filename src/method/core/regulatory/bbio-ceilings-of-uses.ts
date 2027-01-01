/**
 * The highest Bbio of the uses that came with décret 2026-16, for permits from 1 May 2026. That of homes, offices and schools is in `BbioMaxCalculator`.
 * @source ✅ Annexe à l'article R.172-4, II.I and III.I: the table of the means, and Mbgéo, Mbsurf_tot and Mbbruit of each use. Their other coefficients are 0.
 */
import { UsageType } from '../building/types.js';
import { getAltitudeBand } from './climate-zones.js';
import { add, BBIO_DH_PRECISION_POLICY, decimal, divide, multiply, project, report, subtract, type ExactRegulatoryValue } from './bbio-dh-precision.js';
import type { AltitudeBand, BbioThresholdResult, ClimateZone } from './types.js';

/** The day of the first permit with a maximum of Bbio, for each use that is not a home. ✅ Décrets 2022-305 and 2026-16. */
export const FIRST_PERMITS: Partial<Record<UsageType, string>> = {
  [UsageType.OFFICE]: '2022-07-01', [UsageType.PRIMARY_EDUCATION]: '2022-07-01', [UsageType.SECONDARY_EDUCATION_DAY]: '2022-07-01', [UsageType.HIGHER_EDUCATION]: '2026-05-01',
  [UsageType.SCHOOL_CANTEEN_ONE_MEAL]: '2026-05-01', [UsageType.SCHOOL_CANTEEN_THREE_MEALS]: '2026-05-01', [UsageType.SPORTS_FACILITY]: '2026-05-01',
  [UsageType.RESTAURANT_ALL_DAY]: '2026-05-01', [UsageType.RESTAURANT_ONE_MEAL]: '2026-05-01', [UsageType.RESTAURANT_TWO_MEALS_SEVEN_DAYS]: '2026-05-01', [UsageType.RESTAURANT_TWO_MEALS_SIX_DAYS]: '2026-05-01', [UsageType.PRIVATE_SPORTS_FACILITY]: '2026-05-01', [UsageType.SHOP]: '2026-05-01',
  [UsageType.LIBRARY]: '2026-05-01', [UsageType.DAY_NURSERY]: '2026-05-01', [UsageType.CHANGING_ROOMS]: '2026-05-01',
  [UsageType.HOTEL_DAY]: '2026-05-01', [UsageType.LARGE_HOTEL_DAY]: '2026-05-01', [UsageType.HEALTH_DAY]: '2026-05-01', [UsageType.AIRPORT]: '2026-05-01', [UsageType.HOTEL_NIGHT]: '2026-05-01', [UsageType.LARGE_HOTEL_NIGHT]: '2026-05-01', [UsageType.CARE_HOME]: '2026-05-01', [UsageType.HEALTH_NIGHT]: '2026-05-01', [UsageType.INDUSTRY_THREE_SHIFTS]: '2026-05-01', [UsageType.INDUSTRY_DAY]: '2026-05-01',
};

const ZONES = ['H1a', 'H1b', 'H1c', 'H2a', 'H2b', 'H2c', 'H2d', 'H3'];
/** @internal The place of a climate zone in the lists of these tables. */
export function placeInZones(climateZone: string): number {
  const place = ZONES.indexOf(climateZone);
  if (place < 0) throw new Error(`Unknown climate zone: ${climateZone}`);
  return place;
}
/** Mbsurf_tot or Mcsurf_tot: (amount − perM2 × Sref) / `of` up to an area of `upToM2`, and `beyond` / `of` above it. Nothing counts up to `aboveM2`. Both are 0 when left out. */
export interface AreaTerm { readonly amount: number; readonly perM2: number; readonly upToM2: number; readonly aboveM2?: number; readonly beyond?: number }
/** @internal Without the term for a use that has none. Of several, the first that reaches the area counts. Sref is the area of all parts with this use. */
export function areaTermOf(terms: AreaTerm | readonly AreaTerm[] | undefined, of: number, areaM2: number | undefined, usage: UsageType): ExactRegulatoryValue {
  if (terms === undefined) return decimal(0);
  if (areaM2 === undefined || !(areaM2 > 0) || !Number.isFinite(areaM2)) throw new Error(`The maxima of usage ${usage} depend on its useful area in m²; received ${String(areaM2)}.`);
  const steps = [terms].flat() as readonly AreaTerm[], term = steps.find(({ upToM2 }) => areaM2 <= upToM2) ?? steps.at(-1)!;
  if (areaM2 <= (term.aboveM2 ?? 0)) return decimal(0);
  return divide(areaM2 > term.upToM2 ? decimal(term.beyond ?? 0) : subtract(decimal(term.amount), multiply(decimal(term.perM2), decimal(areaM2))), decimal(of));
}
interface Ceiling {
  /** Bbio_maxmoyen, in points. */
  readonly mean: number;
  /** Mbgéo, in the order of `ZONES`. */
  readonly geography: Record<AltitudeBand, readonly number[]>;
  /** Mbbruit for category 3 of external constraints. It is 0 for each noise class, and without this list for every building. */
  readonly noise?: readonly number[];
  readonly area?: AreaTerm;
}
/** III.I.17 (AMB-664). A shop of up to 500 m² may need more, and so may one in category 3. */
const SHOP: Ceiling = {
  mean: 170,
  geography: {
    '<400m': [0.05, 0.1, 0.15, -0.05, 0, 0.05, 0.3, 0.25],
    '400-800m': [0.1, 0.2, 0.2, 0, 0.1, 0, 0.25, 0.2],
    '>800m': [0.2, 0.3, 0.25, 0.15, 0.2, 0.1, 0.25, 0.2],
  },
  noise: [0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2],
  area: { amount: 47.5, perM2: 0.095, upToM2: 500 },
};
/** III.I.25 and 28, one table for both (AMB-503 and AMB-662). */
const SPORTS: Ceiling = {
  mean: 94,
  geography: {
    '<400m': [0, 0.1, 0.25, -0.15, 0, 0.1, 0.55, 0.55],
    '400-800m': [0, 0.05, 0.15, -0.15, -0.05, -0.05, 0.4, 0.3],
    '>800m': [0.05, 0.1, 0.15, -0.05, 0, -0.05, 0.25, 0.15],
  },
};
const ceilings: Partial<Record<UsageType, Ceiling>> = {
  [UsageType.SPORTS_FACILITY]: SPORTS, [UsageType.PRIVATE_SPORTS_FACILITY]: SPORTS, [UsageType.SHOP]: SHOP,
  // III.I.7 (AMB-474).
  [UsageType.HIGHER_EDUCATION]: {
    mean: 122,
    geography: {
      '<400m': [0.1, 0.2, 0.2, -0.05, 0, 0, 0.2, 0.2],
      '400-800m': [0.3, 0.35, 0.35, 0.1, 0.2, 0.05, 0.25, 0.15],
      '>800m': [0.5, 0.6, 0.5, 0.3, 0.4, 0.2, 0.25, 0.15],
    },
    noise: [0.1, 0.05, 0.1, 0.1, 0.15, 0.2, 0.1, 0.15],
  },
  // III.I.6 (AMB-666).
  [UsageType.LIBRARY]: {
    mean: 117,
    geography: {
      '<400m': [0.05, 0.2, 0.25, -0.1, 0, 0, 0.3, 0.2],
      '400-800m': [0.2, 0.3, 0.3, 0, 0.1, 0, 0.25, 0.15],
      '>800m': [0.4, 0.5, 0.4, 0.15, 0.3, 0.1, 0.25, 0.15],
    },
    noise: [0.15, 0.1, 0.1, 0.15, 0.15, 0.2, 0.1, 0.15],
  },
  // III.I.12 (AMB-666). The first row prints « 0, » for H2b, which is 0 in every other table of this row.
  [UsageType.DAY_NURSERY]: {
    mean: 139,
    geography: {
      '<400m': [0.1, 0.15, 0.1, 0, 0, -0.1, 0.1, 0],
      '400-800m': [0.25, 0.3, 0.25, 0.15, 0.2, 0.05, 0.1, 0.05],
      '>800m': [0.45, 0.5, 0.4, 0.4, 0.4, 0.25, 0.25, 0.15],
    },
    noise: [0.05, 0.1, 0.15, 0.1, 0.15, 0.2, 0.25, 0.3],
  },
  // III.I.18 (AMB-666).
  [UsageType.CHANGING_ROOMS]: {
    mean: 225,
    geography: {
      '<400m': [0.05, 0.1, 0.1, -0.05, 0, -0.1, 0, -0.1],
      '400-800m': [0.3, 0.3, 0.25, 0.2, 0.25, 0.05, 0.1, 0],
      '>800m': [0.55, 0.55, 0.5, 0.45, 0.5, 0.3, 0.25, 0.15],
    },
  },
  // III.I.10 (AMB-668).
  [UsageType.HOTEL_DAY]: {
    mean: 134,
    geography: {
      '<400m': [0.1, 0.15, 0.25, -0.1, 0, 0, 0.35, 0.25],
      '400-800m': [0.25, 0.3, 0.35, 0.05, 0.15, 0.05, 0.3, 0.15],
      '>800m': [0.45, 0.55, 0.5, 0.3, 0.35, 0.2, 0.35, 0.15],
    },
    noise: [0.3, 0.3, 0.3, 0.3, 0.3, 0.3, 0.3, 0.3],
  },
  // III.I.11 (AMB-668).
  [UsageType.LARGE_HOTEL_DAY]: {
    mean: 163,
    geography: {
      '<400m': [0.05, 0.15, 0.2, -0.1, 0, -0.05, 0.25, 0.1],
      '400-800m': [0.25, 0.3, 0.3, 0.1, 0.15, 0.05, 0.25, 0.1],
      '>800m': [0.45, 0.5, 0.45, 0.3, 0.35, 0.2, 0.3, 0.15],
    },
    noise: [0.3, 0.3, 0.3, 0.3, 0.3, 0.3, 0.3, 0.3],
  },
  // III.I.21 (AMB-668).
  [UsageType.HEALTH_DAY]: {
    mean: 133,
    geography: {
      '<400m': [0.05, 0.15, 0.2, -0.05, 0, 0, 0.25, 0.2],
      '400-800m': [0.15, 0.2, 0.2, 0.05, 0.05, 0, 0.2, 0.1],
      '>800m': [0.25, 0.3, 0.25, 0.15, 0.2, 0.1, 0.15, 0.1],
    },
    area: { amount: 22, perM2: 0.008, upToM2: 2000 },
  },
  // III.I.22 (AMB-668).
  [UsageType.AIRPORT]: {
    mean: 248,
    geography: {
      '<400m': [0.05, 0.1, 0.15, -0.05, 0, 0.05, 0.2, 0.2],
      '400-800m': [0.1, 0.15, 0.2, 0, 0.1, 0.05, 0.2, 0.15],
      '>800m': [0.05, 0.15, -0.05, 0, 0.1, 0.25, 0.25, 0.05],
    },
  },
  // III.I.23 and 24 (AMB-670).
  [UsageType.INDUSTRY_THREE_SHIFTS]: {
    mean: 257,
    geography: {
      '<400m': [0.05, 0.05, 0.1, -0.05, 0, 0.05, 0.25, 0.25],
      '400-800m': [0.05, 0.1, 0.1, 0, 0.05, 0.05, 0.2, 0.15],
      '>800m': [0.1, 0.15, 0.15, 0.05, 0.1, 0.05, 0.2, 0.1],
    },
    area: { amount: 50, perM2: 0.01, upToM2: 5000 },
  },
  [UsageType.INDUSTRY_DAY]: {
    mean: 69,
    geography: {
      '<400m': [0.1, 0.15, 0.25, -0.05, 0, 0.05, 0.4, 0.35],
      '400-800m': [0.2, 0.25, 0.3, 0.05, 0.1, 0.05, 0.4, 0.3],
      '>800m': [0.35, 0.4, 0.45, 0.2, 0.25, 0.15, 0.35, 0.25],
    },
    area: { amount: 65, perM2: 0.013, upToM2: 5000 },
  },
  // III.I.8 and 9 (AMB-672).
  [UsageType.HOTEL_NIGHT]: {
    mean: 76,
    geography: {
      '<400m': [0.15, 0.2, 0.2, 0, 0, -0.1, 0, -0.15],
      '400-800m': [0.45, 0.45, 0.4, 0.25, 0.3, 0.15, 0.15, -0.05],
      '>800m': [0.75, 0.8, 0.7, 0.6, 0.6, 0.4, 0.4, 0.15],
    },
    noise: [0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05],
  },
  [UsageType.LARGE_HOTEL_NIGHT]: {
    mean: 76,
    geography: {
      '<400m': [0.15, 0.2, 0.2, 0, 0, -0.1, 0, -0.15],
      '400-800m': [0.45, 0.45, 0.4, 0.25, 0.3, 0.15, 0.15, -0.05],
      '>800m': [0.75, 0.75, 0.65, 0.6, 0.6, 0.4, 0.4, 0.15],
    },
    noise: [0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05],
  },
  // III.I.19 and 20 (AMB-674).
  [UsageType.CARE_HOME]: {
    mean: 174,
    geography: {
      '<400m': [0.1, 0.15, 0.15, -0.05, 0, -0.05, 0.05, -0.05],
      '400-800m': [0.25, 0.3, 0.25, 0.15, 0.15, 0.1, 0.1, -0.05],
      '>800m': [0.45, 0.5, 0.45, 0.3, 0.35, 0.25, 0.2, 0.05],
    },
  },
  [UsageType.HEALTH_NIGHT]: {
    mean: 164,
    geography: {
      '<400m': [0.05, 0.15, 0.2, -0.05, 0, 0, 0.2, 0.1],
      '400-800m': [0.25, 0.3, 0.3, 0.15, 0.2, 0.1, 0.25, 0.1],
      '>800m': [0.45, 0.5, 0.45, 0.35, 0.4, 0.25, 0.35, 0.2],
    },
  },
  // III.I.13 (AMB-662).
  [UsageType.RESTAURANT_ALL_DAY]: {
    mean: 245,
    geography: {
      '<400m': [0.05, 0.1, 0.2, -0.05, 0, 0.05, 0.25, 0.15],
      '400-800m': [0.15, 0.2, 0.25, 0.05, 0.1, 0.05, 0.25, 0.15],
      '>800m': [0.3, 0.35, 0.35, 0.2, 0.25, 0.15, 0.3, 0.15],
    },
  },
  // III.I.14 (AMB-662).
  [UsageType.RESTAURANT_ONE_MEAL]: {
    mean: 100,
    geography: {
      '<400m': [0.1, 0.15, 0.2, 0, 0, -0.05, 0.2, 0.1],
      '400-800m': [0.3, 0.35, 0.3, 0.2, 0.2, 0.05, 0.2, 0.15],
      '>800m': [0.55, 0.55, 0.5, 0.45, 0.45, 0.25, 0.3, 0.2],
    },
  },
  // III.I.15 (AMB-662).
  [UsageType.RESTAURANT_TWO_MEALS_SEVEN_DAYS]: {
    mean: 206,
    geography: {
      '<400m': [0.05, 0.1, 0.15, -0.05, 0, 0, 0.15, 0.1],
      '400-800m': [0.2, 0.25, 0.25, 0.1, 0.15, 0.05, 0.2, 0.1],
      '>800m': [0.35, 0.4, 0.35, 0.25, 0.3, 0.15, 0.25, 0.15],
    },
  },
  // III.I.16 (AMB-662).
  [UsageType.RESTAURANT_TWO_MEALS_SIX_DAYS]: {
    mean: 177,
    geography: {
      '<400m': [0.05, 0.15, 0.15, -0.05, 0, 0, 0.2, 0.1],
      '400-800m': [0.2, 0.25, 0.25, 0.05, 0.15, 0.05, 0.2, 0.15],
      '>800m': [0.35, 0.4, 0.35, 0.25, 0.3, 0.15, 0.3, 0.2],
    },
  },
  // III.I.26 and III.I.27 (AMB-484).
  [UsageType.SCHOOL_CANTEEN_ONE_MEAL]: {
    mean: 76,
    geography: {
      '<400m': [0.15, 0.2, 0.15, -0.05, 0, -0.05, 0.1, 0.1],
      '400-800m': [0.35, 0.4, 0.35, 0.2, 0.25, 0.1, 0.2, 0.1],
      '>800m': [0.65, 0.65, 0.6, 0.5, 0.55, 0.35, 0.35, 0.25],
    },
  },
  [UsageType.SCHOOL_CANTEEN_THREE_MEALS]: {
    mean: 116,
    geography: {
      '<400m': [0.1, 0.15, 0.15, -0.05, 0, -0.05, 0.1, 0.1],
      '400-800m': [0.3, 0.35, 0.3, 0.15, 0.2, 0.1, 0.2, 0.1],
      '>800m': [0.55, 0.55, 0.5, 0.45, 0.45, 0.3, 0.35, 0.2],
    },
  },
};

export interface PlaceOfCeiling { readonly climateZone: string; readonly altitude: number; readonly category?: number; /** The useful area of all parts with this use. Only some uses need it. */ readonly areaM2?: number }
export interface CeilingOfUse { readonly base: number; readonly exact: ExactRegulatoryValue; readonly geography: number; readonly noise: number; readonly area: number }

/** Which facts beside the place change the maxima of a use in this file. */
export const categoryCounts = (usage: UsageType): boolean => ceilings[usage]?.noise !== undefined;
export const areaCounts = (usage: UsageType): boolean => ceilings[usage]?.area !== undefined;

/** @internal The category of external constraints, where it changes a maximum. */
export function requireCategory(usage: UsageType, counts: boolean, category: number | undefined): void {
  if (counts && category !== 1 && category !== 2 && category !== 3) throw new Error(`constraintCategory must be 1, 2 or 3 for usage ${usage}; received ${String(category)}.`);
}

/** Undefined for a use that is not in this file. */
export function bbioCeilingOfUse(usage: UsageType, { climateZone, altitude, category, areaM2 }: PlaceOfCeiling): CeilingOfUse | undefined {
  const found = ceilings[usage];
  if (found === undefined) return undefined;
  const place = placeInZones(climateZone);
  requireCategory(usage, found.noise !== undefined, category);
  const geography = found.geography[getAltitudeBand(altitude)][place]!, noise = category === 3 ? found.noise?.[place] ?? 0 : 0;
  const area = areaTermOf(found.area, found.mean, areaM2, usage);
  return { base: found.mean, geography, noise, area: project(area), exact: multiply(decimal(found.mean), add(add(add(decimal(1), decimal(geography)), decimal(noise)), area)) };
}

/** The same in the form of the other ceilings of the parts of a building. */
export function bbioThresholdOfUse(usage: UsageType, place: PlaceOfCeiling & { readonly climateZone: ClimateZone }, area: { readonly surfaceRef: number; readonly sameUsageReferenceSurface: number }): BbioThresholdResult | undefined {
  const found = bbioCeilingOfUse(usage, { ...place, areaM2: area.sameUsageReferenceSurface });
  if (found === undefined) return undefined;
  const { base, exact, geography, noise, area: ofArea } = found;
  return { bbioMax: report(exact), exactThreshold: exact, precisionPolicy: BBIO_DH_PRECISION_POLICY, value: project(exact),
    coefficients: { geographic: geography, combles: 0, surfaceMoy: 0, surfaceTot: ofArea, noise },
    details: { baseValue: base, formula: `${base} × (1 + ${geography} + ${ofArea === 0 ? '' : `${ofArea} + `}${noise})`, climateZone: place.climateZone, altitude: place.altitude, ...area, sumCoefficients: geography + ofArea + noise } };
}
