/**
 * The highest DH allowed for offices, schools, higher education, school canteens and sports halls.
 * ✅ @source Annexe R.172-4, Chapter III.IV.3 to 5, 7 and 25 to 27. The values of offices and schools are the same in every edition since 1 July 2022. Uses 7 and 25 to 27 are in it since 1 May 2026 (AMB-487, AMB-646, AMB-643).
 */
import { degreeHours } from '../../../utils/units.js';
import { UsageType } from '../../building/types.js';
import type { UseWithSummer } from '../../internal-gains/use-scenarios.js';
import { ClimateZone } from '../types.js';
import { BBIO_DH_PRECISION_POLICY, decimal } from '../bbio-dh-precision.js';
import { residentialEdition } from '../residential-edition.js';
import type { ResidentialDhMaximumRaw } from './dh-maximum-raw.js';

export interface OfficeDhMaximumInput {
  /** Omit for offices. */
  readonly usage?: UseWithSummer;
  readonly partId: string;
  readonly permitDepositDate: string;
  readonly climateZone: ClimateZone;
  readonly airConditioned: boolean;
  /** Category of external constraint of Chapter V. A building of category 3 has no maximum: the annexe says so for offices, use 7 and canteens, and gives none for schools and sports halls. Without a category the maximum is not known. */
  readonly category?: 1 | 2 | 3;
}
export type OfficeDhMaximum = ResidentialDhMaximumRaw;

/** ✅ Arrêté of 4 August 2021, art. 51 II: offices and schools start on 1 July 2022, half a year after homes. Décret 2026-16 adds uses 7 and 25 to 27. Then the values for category 1, for category 1 with cooling in H2d and H3, and for category 2. */
const SCHOOL = { name: 'SCHOOL', words: 'schools', firstDay: '2022-07-01', values: [900, 1800, 2200] } as const;
const ROWS = {
  [UsageType.OFFICE]: { name: 'OFFICE', words: 'offices', firstDay: '2022-07-01', values: [1150, 2400, 2600] },
  [UsageType.PRIMARY_EDUCATION]: SCHOOL,
  [UsageType.SECONDARY_EDUCATION_DAY]: SCHOOL,
  [UsageType.HIGHER_EDUCATION]: { name: 'HIGHER_EDUCATION', words: 'higher education', firstDay: '2026-05-01', values: [900, 2200, 2400] },
  [UsageType.SCHOOL_CANTEEN_ONE_MEAL]: { name: 'SCHOOL_CANTEEN_ONE_MEAL', words: 'school canteens', firstDay: '2026-05-01', values: [40, 170, 170] },
  [UsageType.SCHOOL_CANTEEN_THREE_MEALS]: { name: 'SCHOOL_CANTEEN_THREE_MEALS', words: 'school canteens', firstDay: '2026-05-01', values: [260, 650, 650] },
  [UsageType.SPORTS_FACILITY]: { name: 'SPORTS_HALL', words: 'sports halls', firstDay: '2026-05-01', values: [2000, 4600, 5000] },
} as const satisfies Record<UseWithSummer, unknown>;

/** Undefined where the table has no maximum, or where the category is not known. */
export function calculateOfficeDhMaximum({ usage = UsageType.OFFICE, partId, permitDepositDate, climateZone, airConditioned, category }: OfficeDhMaximumInput): OfficeDhMaximum | undefined {
  const edition = residentialEdition(permitDepositDate), { name, words, firstDay, values: [ordinary, cooledSouth, noisy] } = ROWS[usage];
  if (edition === undefined || permitDepositDate < firstDay) throw new Error(`The DH maximum of ${words} needs a real filing date from ${firstDay} in YYYY-MM-DD form.`);
  if (category === undefined) return undefined;
  if (![1, 2, 3].includes(category)) throw new Error(`The DH maximum of ${words} needs a Chapter V category 1, 2 or 3.`);
  if (category === 3) return undefined;
  const cooledInTheSouth = airConditioned && (climateZone === ClimateZone.H2d || climateZone === ClimateZone.H3);
  const [row, maximum] = category === 2 ? [`${name}_CATEGORY_2`, noisy] as const
    : cooledInTheSouth ? [`${name}_CATEGORY_1_HOT_COOLED`, cooledSouth] as const : [`${name}_CATEGORY_1`, ordinary] as const;
  return Object.freeze({ partId, edition, permitDepositDate, row, dhMaxRaw: degreeHours(maximum), exactThreshold: decimal(maximum), precisionPolicy: BBIO_DH_PRECISION_POLICY });
}
