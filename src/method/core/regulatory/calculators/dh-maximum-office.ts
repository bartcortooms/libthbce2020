/**
 * The highest DH allowed for an office building.
 * ✅ @source Annexe R.172-4, Chapter III.IV.3, table of the offices. The values are the same in every edition since 1 July 2022.
 */
import { degreeHours } from '../../../utils/units.js';
import { ClimateZone } from '../types.js';
import { BBIO_DH_PRECISION_POLICY, decimal } from '../bbio-dh-precision.js';
import { residentialEdition } from '../residential-edition.js';
import type { ResidentialDhMaximumRaw } from './dh-maximum-raw.js';

export interface OfficeDhMaximumInput {
  readonly partId: string;
  readonly permitDepositDate: string;
  readonly climateZone: ClimateZone;
  readonly airConditioned: boolean;
  /** Category of external constraint of Chapter V. An office of category 3 has no maximum. */
  readonly category: 1 | 2 | 3;
}
export type OfficeDhMaximum = ResidentialDhMaximumRaw;

/** ✅ Arrêté of 4 August 2021, art. 51 II: offices start on 1 July 2022, half a year after homes. */
const FIRST_DAY = '2022-07-01';

/** Undefined where the table has no maximum. */
export function calculateOfficeDhMaximum({ partId, permitDepositDate, climateZone, airConditioned, category }: OfficeDhMaximumInput): OfficeDhMaximum | undefined {
  const edition = residentialEdition(permitDepositDate);
  if (edition === undefined || permitDepositDate < FIRST_DAY) throw new Error('The DH maximum of offices needs a real filing date from 2022-07-01 in YYYY-MM-DD form.');
  if (![1, 2, 3].includes(category)) throw new Error('The DH maximum of offices needs a Chapter V category 1, 2 or 3.');
  if (category === 3) return undefined;
  const cooledInTheSouth = airConditioned && (climateZone === ClimateZone.H2d || climateZone === ClimateZone.H3);
  const [row, maximum] = category === 2 ? ['OFFICE_CATEGORY_2', 2600] as const
    : cooledInTheSouth ? ['OFFICE_CATEGORY_1_HOT_COOLED', 2400] as const : ['OFFICE_CATEGORY_1', 1150] as const;
  return Object.freeze({ partId, edition, permitDepositDate, row, dhMaxRaw: degreeHours(maximum), exactThreshold: decimal(maximum), precisionPolicy: BBIO_DH_PRECISION_POLICY });
}
