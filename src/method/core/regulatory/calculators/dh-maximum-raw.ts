/**
 * REQ-059. Raw residential DH maximum, before comparison with the calculated DH.
 * ✅ @source Annexe R.172-4, Chapters I-VI/X/XI, II-IV, III-IV and V-II.
 * Filing dates follow décrets 2021-1004 art. 1, 2024-1258 art. 3,
 * 2026-16 art. 6 and 2026-200 art. 3.
 */
import { degreeHours, squareMeters, type DegreeHours, type SquareMeters } from '../../../utils/units.js';
import { BuildingUsage, ClimateZone } from '../types.js';
import { decimal, divide, multiply, subtract, compare, BBIO_DH_PRECISION_POLICY,
  type ExactRegulatoryValue } from '../bbio-dh-precision.js';

// Distinguish the regulatory usage and climate-zone labels from the weather API.
export { BuildingUsage as ResidentialDhMaximumUsage, ClimateZone as ResidentialDhMaximumClimateZone } from '../types.js';

/** DH-only editions: these tags confer no Bbio/Cep edition support. */
export type ResidentialDhMaximumEdition =
  | 'BEFORE_RETEX_2024'
  | 'RETEX_2024'
  | 'GTM_2026'
  | 'RIVATON_2026';

export interface ResidentialDhMaximumInput {
  readonly partId: string;
  readonly edition: ResidentialDhMaximumEdition;
  /** Actual permit-deposit date, strict Gregorian YYYY-MM-DD. */
  readonly permitDepositDate: string;
  /** Caller-established scope, not a legal-applicability inference. */
  readonly applicability: {
    readonly partId: string;
    readonly kind: 'ORDINARY_NEW_METROPOLITAN_RESIDENTIAL_FULL_R172_4';
  };
  readonly usage: BuildingUsage.MAISON_INDIVIDUELLE | BuildingUsage.LOGEMENT_COLLECTIF;
  readonly climateZone: ClimateZone;
  readonly airConditioned: boolean;
  /** Actual Chapter V classification; neither comfort C1/C2 nor a CE enum. */
  readonly constraint: {
    readonly partId: string;
    readonly basis: 'CHAPTER_V_ESTABLISHED';
    readonly category: 1 | 2;
  };
  /** Required only for area-dependent collective rows; no scenario-area proxy. */
  readonly dwellings?: {
    readonly partId: string;
    readonly habitableReferenceArea: SquareMeters;
    readonly count: number;
  };
}

export type ResidentialDhMaximumRow = 'MI_CATEGORY_1' | 'MI_CATEGORY_2' |
  'COLLECTIVE_CATEGORY_1_CONSTANT' | 'COLLECTIVE_CATEGORY_1_HOT_COOLED' |
  'COLLECTIVE_CATEGORY_2' |
  /** Of dh-maximum-office.ts. */
  'OFFICE_CATEGORY_1' | 'OFFICE_CATEGORY_1_HOT_COOLED' | 'OFFICE_CATEGORY_2' |
  'SCHOOL_CATEGORY_1' | 'SCHOOL_CATEGORY_1_HOT_COOLED' | 'SCHOOL_CATEGORY_2' |
  'HIGHER_EDUCATION_CATEGORY_1' | 'HIGHER_EDUCATION_CATEGORY_1_HOT_COOLED' | 'HIGHER_EDUCATION_CATEGORY_2' |
  `${'SCHOOL_CANTEEN_ONE_MEAL' | 'SCHOOL_CANTEEN_THREE_MEALS' | 'SPORTS_HALL' | 'PRIVATE_SPORTS_HALL' | 'SHOP' | 'LIBRARY' | 'DAY_NURSERY' | 'CHANGING_ROOMS' | 'HOTEL_DAY' | 'LARGE_HOTEL_DAY' | 'HEALTH_DAY' | 'AIRPORT' | 'INDUSTRY_THREE_SHIFTS' | 'INDUSTRY_DAY' | 'HOTEL_NIGHT' | 'LARGE_HOTEL_NIGHT' | 'CARE_HOME' | 'HEALTH_NIGHT' | 'RESTAURANT_ALL_DAY' | 'RESTAURANT_ONE_MEAL' | 'RESTAURANT_TWO_MEALS_SEVEN_DAYS' | 'RESTAURANT_TWO_MEALS_SIX_DAYS'}_CATEGORY_${'1' | '1_HOT_COOLED' | '2'}`;

export interface ResidentialDhMaximumRaw {
  readonly partId: string;
  readonly edition: ResidentialDhMaximumEdition;
  readonly permitDepositDate: string;
  readonly row: ResidentialDhMaximumRow;
  readonly dhMaxRaw: DegreeHours;
  readonly exactThreshold: ExactRegulatoryValue;
  readonly precisionPolicy: typeof BBIO_DH_PRECISION_POLICY;
  readonly meanDwellingArea?: SquareMeters;
}

/**
 * ✅ @source Decrees 2021-1004 Art1, 2024-1258 Art3, 2026-16 Art6,
 * 2026-200 Art3: applicability date boundaries, not engine release dates.
 */
const EDITION_DATES = Object.freeze({
  BEFORE_RETEX_2024: ['2022-01-01', '2024-12-31'],
  RETEX_2024: ['2025-01-01', '2026-04-30'],
  GTM_2026: ['2026-05-01', '2026-06-30'],
  RIVATON_2026: ['2026-07-01', null],
} as const);

function validateDate(value: string): void {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new Error('DH maximum requires a real permit-deposit date in YYYY-MM-DD form.');
  }
  const [year, month, day] = value.split('-').map(Number);
  // Gregorian civil-calendar validation, no Date rollover or local-time conversion.
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (year < 1 || month < 1 || month > 12 || day < 1 || day > days[month - 1]) {
    throw new Error(`Invalid Gregorian permit-deposit date: ${value}.`);
  }
}

/**
 * Calculate the unrounded source maximum for one explicitly established part.
 * The applicability declaration excludes temporary construction, extensions,
 * surélévation, pre-1-Oct-2021 contract exclusions and alternative result routes.
 * Category certification (including room/noise/altitude facts) belongs upstream;
 * this boundary checks the necessary AC/climate facts it actually receives.
 * No actual DH result, rounding policy or compliance verdict is consumed/returned.
 */
export function calculateResidentialDhMaximumRaw(input: ResidentialDhMaximumInput): ResidentialDhMaximumRaw {
  const { partId } = input;
  if (typeof partId !== 'string' || partId.trim().length === 0) throw new Error('DH maximum requires a nonempty partId.');
  if (input.applicability?.partId !== partId ||
    input.applicability.kind !== 'ORDINARY_NEW_METROPOLITAN_RESIDENTIAL_FULL_R172_4') {
    throw new Error('DH maximum requires explicit same-part established ordinary full-R172-4 applicability.');
  }
  validateDate(input.permitDepositDate);
  if (!Object.prototype.hasOwnProperty.call(EDITION_DATES, input.edition)) throw new Error('Unsupported explicit DH-only edition.');
  const [first, last] = EDITION_DATES[input.edition];
  if (input.permitDepositDate < first || (last !== null && input.permitDepositDate > last)) {
    throw new Error('Permit-deposit date is outside the selected DH-only edition interval.');
  }
  if (input.usage !== BuildingUsage.MAISON_INDIVIDUELLE && input.usage !== BuildingUsage.LOGEMENT_COLLECTIF) {
    throw new Error('DH maximum supports only individual or collective residential usage.');
  }
  if (!Object.values(ClimateZone).includes(input.climateZone)) throw new Error('DH maximum requires an actual climate zone.');
  if (typeof input.airConditioned !== 'boolean') throw new Error('DH maximum requires explicit airConditioned Boolean.');
  if (input.constraint?.partId !== partId || input.constraint.basis !== 'CHAPTER_V_ESTABLISHED' ||
    (input.constraint.category !== 1 && input.constraint.category !== 2)) {
    throw new Error('DH maximum requires same-part established Chapter V category 1 or 2.');
  }
  const hot = input.climateZone === ClimateZone.H2d || input.climateZone === ClimateZone.H3;
  const category = input.constraint.category;
  if (category === 2 && (!input.airConditioned || !hot)) {
    throw new Error('Chapter V category 2 contradicts the supplied AC/climate facts.');
  }
  let mean: SquareMeters | undefined;
  let exactMean: ExactRegulatoryValue | undefined;
  if (input.dwellings !== undefined) {
    const { habitableReferenceArea, count } = input.dwellings;
    if (input.dwellings.partId !== partId || !Number.isFinite(habitableReferenceArea) || habitableReferenceArea <= 0 ||
      !Number.isSafeInteger(count) || count <= 0) {
      throw new Error('DH maximum requires same-part positive finite habitable Sref and positive safe integer NL.');
    }
    mean = squareMeters(habitableReferenceArea / count);
    exactMean = divide(decimal(habitableReferenceArea), decimal(count));
    if (!Number.isFinite(mean) || mean <= 0) throw new Error('Derived habitable mean dwelling area is not representable.');
  }
  let row: ResidentialDhMaximumRow;
  let maximum: number;
  let exactThreshold: ExactRegulatoryValue;
  // ✅ @source Annexe R172-4 Chapter III-IV, all four named editions: MI rows.
  if (input.usage === BuildingUsage.MAISON_INDIVIDUELLE) {
    row = category === 1 ? 'MI_CATEGORY_1' : 'MI_CATEGORY_2';
    maximum = category === 1 ? 1250 : 1850;
    exactThreshold = decimal(maximum);
  } else if (category === 1 && !(input.airConditioned && hot)) {
    // ✅ @source Chapter III-IV, LC category 1 outside cooled H2d/H3: 1250 °C.h.
    row = 'COLLECTIVE_CATEGORY_1_CONSTANT';
    maximum = 1250;
    exactThreshold = decimal(1250);
  } else {
    if (mean === undefined || exactMean === undefined) throw new Error('Area-dependent collective DH maximum requires explicit same-part Sref and NL.');
    // ✅ @source Chapter III-IV, LC rows: boundaries 20/60 m², exact linear expressions.
    if (category === 1) {
      row = 'COLLECTIVE_CATEGORY_1_HOT_COOLED';
      maximum = mean <= 20 ? 1600 : mean <= 60 ? 1700 - 5 * mean : 1400;
      exactThreshold = compare(exactMean, decimal(20)) <= 0 ? decimal(1600)
        : compare(exactMean, decimal(60)) <= 0 ? subtract(decimal(1700), multiply(decimal(5), exactMean)) : decimal(1400);
    } else {
      row = 'COLLECTIVE_CATEGORY_2';
      maximum = mean <= 20 ? 2600 : mean <= 60 ? 2850 - 12.5 * mean : 2100;
      exactThreshold = compare(exactMean, decimal(20)) <= 0 ? decimal(2600)
        : compare(exactMean, decimal(60)) <= 0 ? subtract(decimal(2850), multiply(decimal(12.5), exactMean)) : decimal(2100);
    }
  }
  return Object.freeze({ partId, edition: input.edition, permitDepositDate: input.permitDepositDate,
    row, dhMaxRaw: degreeHours(maximum), exactThreshold, precisionPolicy: BBIO_DH_PRECISION_POLICY,
    ...(mean === undefined ? {} : { meanDwellingArea: mean }) });
}
