/**
 * The highest Cep and Cep,nr of restaurants, sports halls and school canteens, for permits from 1 May 2026. That of homes is in the calculators of their maxima.
 * @source ✅ Annexe à l'article R.172-4, II.II and III.II.13 to 16 and 25 to 28: the table of the means, and Mcgéo of each use. Mccombles, Mcsurf_moy, Mcsurf_tot, Mccat and, from July 2026, McHSP are 0.
 * The edition from 1 May 2026 and the one from 1 July 2026 have the same values (AMB-646, AMB-643 and AMB-662).
 */
import { UsageType } from '../building/types.js';
import { getAltitudeBand } from './climate-zones.js';
import { add, decimal, multiply, project } from './bbio-dh-precision.js';
import { placeInZones } from './bbio-ceilings-of-uses.js';
import type { AltitudeBand } from './types.js';

interface Means {
  /** Cep_maxmoyen and Cep,nr_maxmoyen, in kWh of primary energy for each m² and year. */
  readonly cep: number;
  readonly cepNr: number;
  /** Mcgéo, one list of the eight climate zones for each band of altitude. It counts for both. */
  readonly geography: Record<AltitudeBand, readonly number[]>;
}
const ceilings: Partial<Record<UsageType, Means>> = {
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

export interface EnergyCeilingOfUse { readonly base: number; readonly maximum: number; readonly geography: number }

/** Undefined for a use that is not in this file. */
export function cepCeilingsOfUse(usage: UsageType, { climateZone, altitude }: { readonly climateZone: string; readonly altitude: number }): Readonly<Record<'cep' | 'cepNr', EnergyCeilingOfUse>> | undefined {
  const found = ceilings[usage];
  if (found === undefined) return undefined;
  const geography = found.geography[getAltitudeBand(altitude)][placeInZones(climateZone)]!;
  const of = (base: number) => ({ base, geography, maximum: project(multiply(decimal(base), add(decimal(1), decimal(geography)))) });
  return { cep: of(found.cep), cepNr: of(found.cepNr) };
}
