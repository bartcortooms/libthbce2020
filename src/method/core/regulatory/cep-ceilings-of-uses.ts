/**
 * The highest Cep and Cep,nr of every use but homes: offices and schools for permits from 1 July 2022, the others from 1 May 2026. That of homes is in the calculators of their maxima.
 * @source ✅ Annexe à l'article R.172-4, II.II and III.II.3 to 28: the table of the means, and Mcgéo, Mcsurf_tot and Mccat of each use. Mccombles, Mcsurf_moy and, from July 2026, McHSP are 0.
 * The edition from 1 May 2026 and the one from 1 July 2026 have the same values, and offices and schools those of 2022 (AMB-678, AMB-479, AMB-474, AMB-646, AMB-643, AMB-662, AMB-664, AMB-666, AMB-668, AMB-670, AMB-672 and AMB-674).
 */
import { UsageType } from '../building/types.js';
import { getAltitudeBand } from './climate-zones.js';
import { add, decimal, multiply, project } from './bbio-dh-precision.js';
import { areaTermOf, placeInZones, requireCategory, type AreaTerm, type PlaceOfCeiling } from './bbio-ceilings-of-uses.js';
import type { AltitudeBand } from './types.js';

interface Means {
  /** Cep_maxmoyen and Cep,nr_maxmoyen, in kWh of primary energy for each m² and year. */
  readonly cep: number;
  readonly cepNr: number;
  /** Mcgéo, one list of the eight climate zones for each band of altitude. It counts for both. */
  readonly geography: Record<AltitudeBand, readonly number[]>;
  /** Mccat in category 3, one number for all climate zones or one for each. */
  readonly noise?: number | readonly number[];
  /** Mccat in category 2. Only schools have it, whose table has no category 3. */
  readonly noiseInCategory2?: number;
  /** Mcsurf_tot. The text divides it by Cep,nr_maxmoyen for both. */
  readonly area?: AreaTerm | readonly AreaTerm[];
  /** The same for a building on a classed heat network with a permit before 2028. Only industry by day has it (p. 56, AMB-670). */
  readonly areaOnClassedNetwork?: AreaTerm;
}
/** III.II.4, one table for both schools (AMB-479). Mcsurf_tot is 12.5 − 0.025 × Sref, which reaches 0 at 500 m². */
const SCHOOL: Pick<Means, 'geography' | 'area' | 'noiseInCategory2'> = {
  geography: {
    '<400m': [0.05, 0.15, 0.1, -0.05, 0, -0.05, 0.4, 0.3],
    '400-800m': [0.3, 0.3, 0.3, 0.15, 0.2, 0.1, 0.3, 0.1],
    '>800m': [0.6, 0.6, 0.6, 0.45, 0.5, 0.35, 0.35, 0.15],
  },
  noiseInCategory2: 0.05, area: { amount: 12.5, perM2: 0.025, upToM2: 500 },
};
const ceilings: Partial<Record<UsageType, Means>> = {
  // III.II.3 (AMB-678). Mccat is 0 in every category.
  [UsageType.OFFICE]: {
    cep: 85, cepNr: 75,
    geography: {
      '<400m': [0.05, 0.1, 0.1, 0, 0, 0, 0.15, 0.15],
      '400-800m': [0.2, 0.25, 0.2, 0.15, 0.15, 0.05, 0.1, -0.05],
      '>800m': [0.35, 0.4, 0.35, 0.35, 0.3, 0.2, 0.25, 0.1],
    },
    area: [{ amount: 18, perM2: 0.032, upToM2: 500 }, { amount: 6, perM2: 0.008, upToM2: 1500, beyond: -6 }],
  },
  [UsageType.PRIMARY_EDUCATION]: { cep: 72, cepNr: 65, ...SCHOOL },
  [UsageType.SECONDARY_EDUCATION_DAY]: { cep: 72, cepNr: 63, ...SCHOOL },
  // III.II.7 (AMB-474).
  [UsageType.HIGHER_EDUCATION]: {
    cep: 112, cepNr: 102,
    geography: {
      '<400m': [0.05, 0.1, 0.1, -0.05, 0, 0, 0.2, 0.15],
      '400-800m': [0.1, 0.15, 0.15, 0, 0.05, 0, 0.1, 0.05],
      '>800m': [0.2, 0.2, 0.2, 0.1, 0.1, 0.1, 0.1, 0],
    },
    noise: [0, 0, 0, 0, 0, 0, 0.05, 0.05],
  },
  [UsageType.RESTAURANT_ALL_DAY]: {
    cep: 578, cepNr: 282,
    geography: {
      '<400m': [0, 0.05, 0.1, -0.05, 0, 0.05, 0.2, 0.15],
      '400-800m': [0.1, 0.1, 0.1, 0, 0.05, 0.05, 0.15, 0.05],
      '>800m': [0.2, 0.2, 0.15, 0.1, 0.15, 0.1, 0.15, 0.05],
    },
  },
  [UsageType.RESTAURANT_ONE_MEAL]: {
    cep: 275, cepNr: 132,
    geography: {
      '<400m': [0.1, 0.1, 0.05, 0, 0, -0.05, 0.05, -0.05],
      '400-800m': [0.25, 0.25, 0.2, 0.15, 0.2, 0.05, 0.1, 0],
      '>800m': [0.4, 0.4, 0.35, 0.35, 0.35, 0.2, 0.2, 0.05],
    },
  },
  [UsageType.RESTAURANT_TWO_MEALS_SEVEN_DAYS]: {
    cep: 446, cepNr: 219,
    geography: {
      '<400m': [0.05, 0.1, 0.05, -0.05, 0, 0, 0.15, 0.1],
      '400-800m': [0.1, 0.1, 0.1, 0.05, 0.05, 0.05, 0.1, 0.05],
      '>800m': [0.15, 0.2, 0.15, 0.1, 0.15, 0.05, 0.1, 0.05],
    },
  },
  [UsageType.RESTAURANT_TWO_MEALS_SIX_DAYS]: {
    cep: 412, cepNr: 214,
    geography: {
      '<400m': [0.05, 0.1, 0.1, -0.05, 0, 0, 0.1, 0.05],
      '400-800m': [0.15, 0.2, 0.15, 0.1, 0.1, 0.05, 0.1, 0],
      '>800m': [0.3, 0.3, 0.25, 0.2, 0.25, 0.15, 0.15, 0.05],
    },
  },
  [UsageType.LIBRARY]: {
    cep: 105, cepNr: 93,
    geography: {
      '<400m': [0.1, 0.15, 0.1, -0.05, 0, -0.05, 0.15, 0.05],
      '400-800m': [0.25, 0.3, 0.2, 0.1, 0.15, 0.05, 0.1, 0],
      '>800m': [0.5, 0.45, 0.4, 0.35, 0.35, 0.2, 0.2, 0.05],
    },
    noise: [0.05, 0.05, 0.05, 0.05, 0.05, 0.1, 0.2, 0.3],
  },
  [UsageType.DAY_NURSERY]: {
    cep: 182, cepNr: 150,
    geography: {
      '<400m': [0.1, 0.1, 0.1, 0, 0, -0.05, 0.05, -0.05],
      '400-800m': [0.25, 0.25, 0.25, 0.2, 0.2, 0.1, 0.1, 0],
      '>800m': [0.45, 0.4, 0.4, 0.35, 0.35, 0.25, 0.25, 0.15],
    },
    noise: [0, 0.05, 0.05, 0, 0.05, 0.05, 0.2, 0.25],
  },
  [UsageType.CHANGING_ROOMS]: {
    cep: 306, cepNr: 242,
    geography: {
      '<400m': [0.05, 0.1, 0.05, 0, 0, -0.05, 0, -0.05],
      '400-800m': [0.15, 0.15, 0.15, 0.1, 0.15, 0.05, 0.05, -0.05],
      '>800m': [0.3, 0.3, 0.3, 0.25, 0.25, 0.15, 0.15, 0.05],
    },
  },
  [UsageType.HOTEL_DAY]: {
    cep: 252, cepNr: 235,
    geography: {
      '<400m': [0.05, 0.1, 0.1, -0.05, 0, 0.05, 0.15, 0.1],
      '400-800m': [0.1, 0.15, 0.15, 0, 0.05, 0.05, 0.15, 0.1],
      '>800m': [0.2, 0.2, 0.2, 0.1, 0.15, 0.1, 0.15, 0.05],
    },
  },
  [UsageType.LARGE_HOTEL_DAY]: {
    cep: 281, cepNr: 234,
    geography: {
      '<400m': [0.05, 0.1, 0.1, 0, 0, 0, 0.1, 0.1],
      '400-800m': [0.1, 0.15, 0.15, 0.05, 0.05, 0.05, 0.1, 0.05],
      '>800m': [0.2, 0.25, 0.2, 0.15, 0.15, 0.1, 0.15, 0.05],
    },
  },
  [UsageType.HEALTH_DAY]: {
    cep: 180, cepNr: 165,
    geography: {
      '<400m': [0.05, 0.1, 0.1, -0.05, 0, -0.05, 0.1, 0.1],
      '400-800m': [0.15, 0.15, 0.15, 0.1, 0.1, 0.05, 0.15, 0.1],
      '>800m': [0.3, 0.35, 0.3, 0.25, 0.25, 0.15, 0.2, 0.2],
    },
    area: { amount: 49, perM2: 0.026, aboveM2: 2000, upToM2: 5000, beyond: -78 },
  },
  [UsageType.AIRPORT]: {
    cep: 253, cepNr: 191,
    geography: {
      '<400m': [-0.05, 0, 0.05, -0.05, 0, 0, 0.1, 0.1],
      '400-800m': [-0.05, 0, 0.05, -0.1, 0.1, 0.2, 0.25, 0],
      '>800m': [0.05, 0.1, -0.05, 0, 0.05, 0.15, 0.15, 0],
    },
  },
  [UsageType.INDUSTRY_THREE_SHIFTS]: {
    cep: 365, cepNr: 290,
    geography: {
      '<400m': [0.05, 0.05, 0.1, -0.05, 0, 0.05, 0.15, 0.15],
      '400-800m': [0.05, 0.05, 0.1, 0, 0.05, 0.05, 0.1, 0.1],
      '>800m': [0.1, 0.15, 0.15, 0.05, 0.1, 0.05, 0.1, 0.05],
    },
    area: { amount: 15, perM2: 0.003, upToM2: 5000 },
  },
  [UsageType.INDUSTRY_DAY]: {
    cep: 116, cepNr: 94,
    geography: {
      '<400m': [0.05, 0.1, 0.1, -0.05, 0, 0, 0.2, 0.15],
      '400-800m': [0.15, 0.15, 0.2, 0.05, 0.1, 0.05, 0.15, 0.1],
      '>800m': [0.25, 0.3, 0.3, 0.2, 0.2, 0.1, 0.2, 0.1],
    },
    area: { amount: 265, perM2: 0.053, upToM2: 5000 }, areaOnClassedNetwork: { amount: 365, perM2: 0.073, upToM2: 5000 },
  },
  [UsageType.HOTEL_NIGHT]: {
    cep: 144, cepNr: 121,
    geography: {
      '<400m': [0.1, 0.1, 0.1, 0, 0, 0, 0.05, 0],
      '400-800m': [0.2, 0.25, 0.2, 0.1, 0.15, 0.1, 0.15, 0.05],
      '>800m': [0.35, 0.35, 0.35, 0.25, 0.25, 0.2, 0.25, 0.1],
    },
  },
  [UsageType.LARGE_HOTEL_NIGHT]: {
    cep: 138, cepNr: 118,
    geography: {
      '<400m': [0.1, 0.1, 0.1, 0, 0, 0, 0.05, 0],
      '400-800m': [0.2, 0.25, 0.2, 0.1, 0.15, 0.1, 0.15, 0.05],
      '>800m': [0.35, 0.35, 0.35, 0.25, 0.25, 0.2, 0.25, 0.1],
    },
    area: { amount: 81, perM2: 0.081, upToM2: 1000 },
  },
  [UsageType.CARE_HOME]: {
    cep: 252, cepNr: 190,
    geography: {
      '<400m': [0.1, 0.1, 0.05, 0, 0, -0.05, 0, -0.05],
      '400-800m': [0.25, 0.25, 0.2, 0.15, 0.15, 0.1, 0.1, -0.05],
      '>800m': [0.4, 0.4, 0.35, 0.3, 0.35, 0.2, 0.25, 0.1],
    },
  },
  [UsageType.HEALTH_NIGHT]: {
    cep: 302, cepNr: 274,
    geography: {
      '<400m': [0.05, 0.05, 0.1, 0, 0, 0.05, 0.1, 0.1],
      '400-800m': [0.05, 0.1, 0.1, 0.05, 0.05, 0.05, 0.1, 0.05],
      '>800m': [0.1, 0.15, 0.15, 0.1, 0.1, 0.1, 0.1, 0.05],
    },
  },
  [UsageType.SHOP]: {
    cep: 182, cepNr: 163,
    geography: {
      '<400m': [0, 0.05, 0.1, -0.05, 0, 0.05, 0.2, 0.2],
      '400-800m': [0, 0.1, 0.1, -0.05, 0.05, 0.05, 0.15, 0.15],
      '>800m': [0.05, 0.1, 0.1, 0, 0.05, 0.05, 0.1, 0.1],
    },
    noise: 0.05, area: { amount: 113, perM2: 0.226, upToM2: 500 },
  },
  [UsageType.PRIVATE_SPORTS_FACILITY]: {
    cep: 148, cepNr: 112,
    geography: {
      '<400m': [0, 0.1, 0.05, -0.1, 0, 0.05, 0.35, 0.25],
      '400-800m': [0, 0.05, 0.05, -0.05, 0, -0.05, 0.15, 0.05],
      '>800m': [0.05, 0.1, 0.05, 0, 0.05, 0, 0.1, -0.05],
    },
  },
  [UsageType.SPORTS_FACILITY]: {
    cep: 116, cepNr: 94,
    geography: {
      '<400m': [0, 0.1, 0.1, -0.1, 0, 0, 0.4, 0.25],
      '400-800m': [0.05, 0.1, 0.05, -0.05, 0, -0.05, 0.2, 0.05],
      '>800m': [0.1, 0.15, 0.1, 0.05, 0.1, 0, 0.1, 0],
    },
  },
  [UsageType.SCHOOL_CANTEEN_ONE_MEAL]: {
    cep: 251, cepNr: 119,
    geography: {
      '<400m': [0.1, 0.1, 0.05, 0, 0, -0.05, -0.05, -0.15],
      '400-800m': [0.25, 0.25, 0.2, 0.2, 0.2, 0.1, 0.05, -0.05],
      '>800m': [0.45, 0.45, 0.4, 0.35, 0.4, 0.25, 0.2, 0.1],
    },
  },
  [UsageType.SCHOOL_CANTEEN_THREE_MEALS]: {
    cep: 329, cepNr: 153,
    geography: {
      '<400m': [0.05, 0.1, 0.05, 0, 0, 0, 0, -0.05],
      '400-800m': [0.2, 0.2, 0.15, 0.1, 0.15, 0.05, 0.05, 0],
      '>800m': [0.3, 0.35, 0.3, 0.25, 0.25, 0.2, 0.15, 0.1],
    },
  },
};

/** Whether the category of external constraints changes the Cep maxima. In a school it does, and not its Bbio. */
export const categoryCountsForCep = (usage: UsageType): boolean => ceilings[usage]?.noise !== undefined || ceilings[usage]?.noiseInCategory2 !== undefined;
export interface EnergyCeilingOfUse { readonly base: number; readonly maximum: number; readonly geography: number; readonly noise: number; readonly area: number }

/** Whether the area changes the Cep maxima. In a hotel at night with 3 to 5 stars it does, and not its Bbio. */
export const areaCountsForCep = (usage: UsageType): boolean => ceilings[usage]?.area !== undefined;
/** Whether a heat network changes the maxima of a use, and until which permit. */
export const networkCounts = (usage: UsageType, permitDepositDate: string): boolean => ceilings[usage]?.areaOnClassedNetwork !== undefined && permitDepositDate < '2028-01-01';

/** Undefined for a use that is not in this file. `onClassedNetwork` is for a permit before 2028. */
export function cepCeilingsOfUse(usage: UsageType, { climateZone, altitude, category, areaM2, onClassedNetwork = false }: PlaceOfCeiling & { readonly onClassedNetwork?: boolean }): Readonly<Record<'cep' | 'cepNr', EnergyCeilingOfUse>> | undefined {
  const found = ceilings[usage];
  if (found === undefined) return undefined;
  requireCategory(usage, categoryCountsForCep(usage), category);
  const place = placeInZones(climateZone), geography = found.geography[getAltitudeBand(altitude)][place]!;
  const noise = category === 2 ? found.noiseInCategory2 ?? 0 : category !== 3 ? 0 : typeof found.noise === 'object' ? found.noise[place]! : found.noise ?? 0, area = areaTermOf(onClassedNetwork ? found.areaOnClassedNetwork ?? found.area : found.area, found.cepNr, areaM2, usage);
  const factor = add(add(add(decimal(1), decimal(geography)), decimal(noise)), area);
  const of = (base: number) => ({ base, geography, noise, area: project(area), maximum: project(multiply(decimal(base), factor)) });
  return { cep: of(found.cep), cepNr: of(found.cepNr) };
}
