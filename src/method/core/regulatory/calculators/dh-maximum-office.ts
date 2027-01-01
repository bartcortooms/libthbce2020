/**
 * The highest DH allowed for offices, schools, higher education, restaurants, school canteens, sports halls, shops, libraries, crèches, changing rooms, the day parts of hotels and health establishments, airports and industry.
 * ✅ @source Annexe R.172-4, Chapter III.IV.3 to 7, 8 to 28. The values of offices and schools are the same in every edition since 1 July 2022. The others are in it since 1 May 2026 (AMB-487, AMB-646, AMB-643, AMB-662, AMB-664, AMB-666, AMB-668, AMB-670, AMB-672, AMB-674).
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
  /** Category of external constraint of Chapter V. A building of category 3 has no maximum: the annexe says so for offices, use 7, restaurants, shops, canteens, libraries, crèches, hotels, health establishments by day and airports, and gives none for schools, sports halls, changing rooms and industry. Without a category the maximum is not known. */
  readonly category?: 1 | 2 | 3;
}
export type OfficeDhMaximum = ResidentialDhMaximumRaw;

/** ✅ Arrêté of 4 August 2021, art. 51 II: offices and schools start on 1 July 2022, half a year after homes. Décret 2026-16 adds the others. Then the values for category 1, for category 1 with cooling in H2d and H3, and for category 2. */
const SCHOOL = { name: 'SCHOOL', words: 'schools', firstDay: '2022-07-01', values: [900, 1800, 2200] } as const;
const ROWS = {
  [UsageType.OFFICE]: { name: 'OFFICE', words: 'offices', firstDay: '2022-07-01', values: [1150, 2400, 2600] },
  [UsageType.PRIMARY_EDUCATION]: SCHOOL,
  [UsageType.SECONDARY_EDUCATION_DAY]: SCHOOL,
  [UsageType.HIGHER_EDUCATION]: { name: 'HIGHER_EDUCATION', words: 'higher education', firstDay: '2026-05-01', values: [900, 2200, 2400] },
  [UsageType.SCHOOL_CANTEEN_ONE_MEAL]: { name: 'SCHOOL_CANTEEN_ONE_MEAL', words: 'school canteens', firstDay: '2026-05-01', values: [40, 170, 170] },
  [UsageType.SCHOOL_CANTEEN_THREE_MEALS]: { name: 'SCHOOL_CANTEEN_THREE_MEALS', words: 'school canteens', firstDay: '2026-05-01', values: [260, 650, 650] },
  [UsageType.SPORTS_FACILITY]: { name: 'SPORTS_HALL', words: 'sports halls', firstDay: '2026-05-01', values: [2000, 4600, 5000] },
  [UsageType.RESTAURANT_ALL_DAY]: { name: 'RESTAURANT_ALL_DAY', words: 'restaurants', firstDay: '2026-05-01', values: [2500, 5000, 5000] },
  [UsageType.RESTAURANT_ONE_MEAL]: { name: 'RESTAURANT_ONE_MEAL', words: 'restaurants', firstDay: '2026-05-01', values: [250, 650, 650] },
  [UsageType.RESTAURANT_TWO_MEALS_SEVEN_DAYS]: { name: 'RESTAURANT_TWO_MEALS_SEVEN_DAYS', words: 'restaurants', firstDay: '2026-05-01', values: [1600, 3500, 3500] },
  [UsageType.RESTAURANT_TWO_MEALS_SIX_DAYS]: { name: 'RESTAURANT_TWO_MEALS_SIX_DAYS', words: 'restaurants', firstDay: '2026-05-01', values: [1250, 2500, 2500] },
  [UsageType.SHOP]: { name: 'SHOP', words: 'shops', firstDay: '2026-05-01', values: [3300, 8000, 9500] },
  [UsageType.LIBRARY]: { name: 'LIBRARY', words: 'libraries', firstDay: '2026-05-01', values: [900, 2200, 2400] },
  [UsageType.DAY_NURSERY]: { name: 'DAY_NURSERY', words: 'crèches', firstDay: '2026-05-01', values: [550, 1600, 1600] },
  [UsageType.CHANGING_ROOMS]: { name: 'CHANGING_ROOMS', words: 'changing rooms', firstDay: '2026-05-01', values: [1000, 2200, 2200] },
  [UsageType.HOTEL_NIGHT]: { name: 'HOTEL_NIGHT', words: 'hotels', firstDay: '2026-05-01', values: [300, 700, 1000] },
  [UsageType.LARGE_HOTEL_NIGHT]: { name: 'LARGE_HOTEL_NIGHT', words: 'hotels', firstDay: '2026-05-01', values: [300, 700, 1000] },
  [UsageType.CARE_HOME]: { name: 'CARE_HOME', words: 'residential care', firstDay: '2026-05-01', values: [900, 2400, 2600] },
  [UsageType.HEALTH_NIGHT]: { name: 'HEALTH_NIGHT', words: 'health establishments', firstDay: '2026-05-01', values: [900, 2400, 2600] },
  [UsageType.HOTEL_DAY]: { name: 'HOTEL_DAY', words: 'hotels', firstDay: '2026-05-01', values: [1300, 3300, 3400] },
  [UsageType.LARGE_HOTEL_DAY]: { name: 'LARGE_HOTEL_DAY', words: 'hotels', firstDay: '2026-05-01', values: [1300, 3300, 3400] },
  [UsageType.HEALTH_DAY]: { name: 'HEALTH_DAY', words: 'health establishments', firstDay: '2026-05-01', values: [1250, 3000, 3300] },
  [UsageType.AIRPORT]: { name: 'AIRPORT', words: 'airports', firstDay: '2026-05-01', values: [12100, 21500, 21500] },
  [UsageType.INDUSTRY_THREE_SHIFTS]: { name: 'INDUSTRY_THREE_SHIFTS', words: 'industry', firstDay: '2026-05-01', values: [3200, 8000, 8000] },
  [UsageType.INDUSTRY_DAY]: { name: 'INDUSTRY_DAY', words: 'industry', firstDay: '2026-05-01', values: [900, 2200, 2200] },
  [UsageType.PRIVATE_SPORTS_FACILITY]: { name: 'PRIVATE_SPORTS_HALL', words: 'private sports buildings', firstDay: '2026-05-01', values: [2000, 4600, 5000] },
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
