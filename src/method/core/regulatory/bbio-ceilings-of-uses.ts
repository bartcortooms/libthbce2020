/**
 * The highest Bbio of the uses that came with décret 2026-16, for permits from 1 May 2026. That of homes, offices and schools is in `BbioMaxCalculator`.
 * @source ✅ Annexe à l'article R.172-4, II.I and III.I: the table of the means, and Mbgéo and Mbbruit of each use. Their other coefficients are 0.
 */
import { UsageType } from '../building/types.js';
import { getAltitudeBand } from './climate-zones.js';
import { add, BBIO_DH_PRECISION_POLICY, decimal, multiply, project, report, type ExactRegulatoryValue } from './bbio-dh-precision.js';
import type { AltitudeBand, BbioThresholdResult, ClimateZone } from './types.js';

/** The day of the first permit with a maximum of Bbio, for each use that is not a home. ✅ Décrets 2022-305 and 2026-16. */
export const FIRST_PERMITS: Partial<Record<UsageType, string>> = {
  [UsageType.OFFICE]: '2022-07-01', [UsageType.PRIMARY_EDUCATION]: '2022-07-01', [UsageType.SECONDARY_EDUCATION_DAY]: '2022-07-01', [UsageType.HIGHER_EDUCATION]: '2026-05-01',
  [UsageType.SCHOOL_CANTEEN_ONE_MEAL]: '2026-05-01', [UsageType.SCHOOL_CANTEEN_THREE_MEALS]: '2026-05-01', [UsageType.SPORTS_FACILITY]: '2026-05-01',
  [UsageType.RESTAURANT_ALL_DAY]: '2026-05-01', [UsageType.RESTAURANT_ONE_MEAL]: '2026-05-01', [UsageType.RESTAURANT_TWO_MEALS_SEVEN_DAYS]: '2026-05-01', [UsageType.RESTAURANT_TWO_MEALS_SIX_DAYS]: '2026-05-01', [UsageType.PRIVATE_SPORTS_FACILITY]: '2026-05-01',
};

const ZONES = ['H1a', 'H1b', 'H1c', 'H2a', 'H2b', 'H2c', 'H2d', 'H3'];
/** @internal The place of a climate zone in the lists of these tables. */
export function placeInZones(climateZone: string): number {
  const place = ZONES.indexOf(climateZone);
  if (place < 0) throw new Error(`Unknown climate zone: ${climateZone}`);
  return place;
}
interface Ceiling {
  /** Bbio_maxmoyen, in points. */
  readonly mean: number;
  /** Mbgéo, in the order of `ZONES`. */
  readonly geography: Record<AltitudeBand, readonly number[]>;
  /** Mbbruit for category 3 of external constraints. It is 0 for each noise class, and without this list for every building. */
  readonly noise?: readonly number[];
}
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
  [UsageType.SPORTS_FACILITY]: SPORTS, [UsageType.PRIVATE_SPORTS_FACILITY]: SPORTS,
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

export interface PlaceOfCeiling { readonly climateZone: string; readonly altitude: number; readonly category?: number }
export interface CeilingOfUse { readonly base: number; readonly exact: ExactRegulatoryValue; readonly geography: number; readonly noise: number }

/** Undefined for a use that is not in this file. */
export function bbioCeilingOfUse(usage: UsageType, { climateZone, altitude, category }: PlaceOfCeiling): CeilingOfUse | undefined {
  const found = ceilings[usage];
  if (found === undefined) return undefined;
  const place = placeInZones(climateZone);
  if (found.noise && category !== 1 && category !== 2 && category !== 3) throw new Error(`constraintCategory must be 1, 2 or 3 for usage ${usage}; received ${String(category)}.`);
  const geography = found.geography[getAltitudeBand(altitude)][place]!, noise = category === 3 ? found.noise?.[place] ?? 0 : 0;
  return { base: found.mean, geography, noise, exact: multiply(decimal(found.mean), add(add(decimal(1), decimal(geography)), decimal(noise))) };
}

/** The same in the form of the other ceilings of the parts of a building. */
export function bbioThresholdOfUse(usage: UsageType, place: PlaceOfCeiling & { readonly climateZone: ClimateZone }, area: { readonly surfaceRef: number; readonly sameUsageReferenceSurface: number }): BbioThresholdResult | undefined {
  const found = bbioCeilingOfUse(usage, place);
  if (found === undefined) return undefined;
  const { base, exact, geography, noise } = found;
  return { bbioMax: report(exact), exactThreshold: exact, precisionPolicy: BBIO_DH_PRECISION_POLICY, value: project(exact),
    coefficients: { geographic: geography, combles: 0, surfaceMoy: 0, surfaceTot: 0, noise },
    details: { baseValue: base, formula: `${base} × (1 + ${geography} + ${noise})`, climateZone: place.climateZone, altitude: place.altitude, ...area, sumCoefficients: geography + noise } };
}
