/**
 * Conventional Bbio ventilation flow rates
 *
 * For housing, Annexe II §5.2.1 and FAQ RE2020-006 refer to the arrêté du
 * 24 mars 1982 relatif à l'aération des logements, amended 28 octobre 1983.
 * Use the larger of the Article 4 total minimum and the sum of service-room
 * base flows. For peak flow, replace the reduced kitchen flow with the Article 3
 * grand débit. FAQ RE2020-006 weights that pair with Dugd = 14 h/week.
 *
 * For offices, schools and universities, Th-BCE 2020 Annexe III
 * §6.2.3.1.3 « Cas du Bbio », Eqs. 399, 402, 405 and 408 with Table 56-1, gives the
 * occupied maximum and unoccupied minimum flows as functions of SREF.
 */

import {
  type CubicMetersPerHour,
  cubicMetersPerHour,
  getRawValue,
} from '../../utils/units.js';
import { weightResidentialBbioBasePeakFlow } from './residential-bbio-ventilation.js';

// ---------------------------------------------------------------------------
// Residential — arrêté du 24 mars 1982 (mod. 28 octobre 1983)
// ---------------------------------------------------------------------------

export interface ResidentialConventionalFlows {
  /** Base (réduit) whole-dwelling extract flow (m³/h) — arrêté Article 4. */
  Qbase: number;
  /** Kitchen "grand débit" terminal flow (m³/h) — arrêté Article 3. */
  Qpointe: number;
}

/**
 * Actual inventory of one ordinary dwelling with one conventional kitchen.
 * Every count is required; zero explicitly denotes an absent room category.
 *
 * REQ-017 / AMB-018: Article 3/4 rates cover 1–7 main rooms. T1 with a
 * bathroom/shower plus a separate WC is refused because counts cannot identify
 * the optional contiguous shared outlet. Other wet rooms exclude WCs already
 * counted in either WC category. No area or installed-system proxy is used.
 */
export interface ResidentialDwellingWetRoomInventory {
  readonly numberOfMainRooms: number;
  readonly numberOfBathroomsWithWc: number;
  readonly numberOfBathroomsWithoutWc: number;
  readonly numberOfOtherWetRooms: number;
  readonly numberOfSeparateWcs: number;
}

/** Residential Bbio hygiene-flow construction for one dwelling. */
export interface ResidentialBbioHygieneFlows {
  /** Whole-dwelling base flow after the Article 4 total-flow floor. */
  base: CubicMetersPerHour;
  /** Whole-system kitchen-boost peak, with all other outlets retained at base. */
  peak: CubicMetersPerHour;
  /** FAQ-006 Dugd-weighted conventional fresh-air flow, without rounding. */
  weighted: CubicMetersPerHour;
}

/**
 * Conventional residential flows keyed on the number of "pièces principales".
 *
 * Qbase: arrêté Article 4 "débit total minimal d'air extrait" (tabulated 1..7).
 * Qpointe uses the Article 3 kitchen grand débit. The « 5 pièces et plus »
 * row gives 135 m³/h, including dwellings with six or seven principal rooms.
 */
/** @source ✅ Arrêté du 24 mars 1982, Art. 4 total and Art. 3 kitchen grand débit. */
const RESIDENTIAL_FLOWS: Record<number, ResidentialConventionalFlows> = {
  1: { Qbase: 35, Qpointe: 75 },
  2: { Qbase: 60, Qpointe: 90 },
  3: { Qbase: 75, Qpointe: 105 },
  4: { Qbase: 90, Qpointe: 120 },
  5: { Qbase: 105, Qpointe: 135 },
  6: { Qbase: 120, Qpointe: 135 }, // Qpointe capped: arrêté Art. 3 "5 pièces et plus"
  7: { Qbase: 135, Qpointe: 135 }, // Qpointe capped: arrêté Art. 3 "5 pièces et plus"
};

/** @source ✅ Arrêté du 24 mars 1982, Art. 4 reduced kitchen flow. */
const REDUCED_KITCHEN_FLOW: Record<number, number> = {
  1: 20,
  2: 30,
  3: 45,
  4: 45,
  5: 45,
  6: 45,
  7: 45,
};

/** @source ✅ Arrêté du 24 mars 1982, Art. 3 bathroom/shower flow. */
const BATHROOM_OR_SHOWER_FLOW: Record<number, number> = {
  1: 15,
  2: 15,
  3: 30,
  4: 30,
  5: 30,
  6: 30,
  7: 30,
};

/** @source ✅ Arrêté du 24 mars 1982, Art. 3 unique-WC flow. */
const UNIQUE_SEPARATE_WC_FLOW: Record<number, number> = {
  1: 15,
  2: 15,
  3: 15,
  4: 30,
  5: 30,
  6: 30,
  7: 30,
};

/** @source ✅ Arrêté du 24 mars 1982, Art. 3 multiple-WC flow. */
const MULTIPLE_SEPARATE_WC_FLOW = 15;

/** @source ✅ Arrêté du 24 mars 1982, Art. 3 other-wet-room flow. */
const OTHER_WET_ROOM_FLOW = 15;

/** @source ✅ Arrêté du 24 mars 1982, Art. 4 table ends at 7 main rooms. */
export const MAX_TABULATED_MAIN_ROOMS = 7;

/**
 * Conventional residential extract flows for a dwelling with the given number
 * of main rooms ("pièces principales"), per the arrêté du 24 mars 1982.
 *
 * Fails fast (no silent extrapolation) for:
 *  - non-integer / non-positive room counts, and
 *  - room counts above the arrêté's tabulated maximum (7); the arrêté has no
 *    "et plus" total row, so > 7 rooms has no regulatory value.
 */
export function getResidentialConventionalFlows(
  numberOfMainRooms: number
): ResidentialConventionalFlows {
  if (!Number.isInteger(numberOfMainRooms) || numberOfMainRooms < 1) {
    throw new Error(
      `Number of main rooms must be a positive integer, got ${numberOfMainRooms}. ` +
        `Residential conventional flows (arrêté du 24 mars 1982) are keyed on the ` +
        `count of pièces principales.`
    );
  }
  if (numberOfMainRooms > MAX_TABULATED_MAIN_ROOMS) {
    throw new Error(
      `No conventional flow for a dwelling with ${numberOfMainRooms} main rooms: ` +
        `the arrêté du 24 mars 1982 (Article 4) tabulates the débit total minimal ` +
        `only up to ${MAX_TABULATED_MAIN_ROOMS} pièces principales, with no "et plus" ` +
        `row. Extrapolating beyond it is not source-backed — supply a modelled value.`
    );
  }
  return RESIDENTIAL_FLOWS[numberOfMainRooms];
}

function requireNonNegativeInteger(value: number, field: string): number {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error(
      `${field} must be a non-negative safe integer, got ${value}. ` +
        'Residential Bbio hygiene flows are derived from an explicit dwelling inventory.'
    );
  }
  return value;
}

/**
 * Derive the conventional residential Bbio fresh-air flow for one dwelling.
 *
 * Articles 3 and 4 of the arrêté du 24 mars 1982 supply the room-terminal
 * rates and whole-dwelling floor. Pleiades' residential flow calculator
 * illustrates their combination. FAQ RE2020-006 supplies Dugd = 14 h/week.
 *
 * Actual counts follow Article 3's combined/multiple-WC classification.
 * The unsupported T1 shared-outlet subset must use an independently sourced
 * scalar. This is not a dwelling-design compliance or aggregation calculator.
 *
 * The returned weighted value is exact and is not rounded to the integer
 * display used by the Pleiades screenshot.
 */
export function deriveResidentialBbioHygieneFlows(
  inventory: ResidentialDwellingWetRoomInventory
): ResidentialBbioHygieneFlows {
  if (typeof inventory !== 'object' || inventory === null || Array.isArray(inventory)) {
    throw new Error('Residential Bbio hygiene flow requires an explicit dwelling inventory record.');
  }
  const { numberOfMainRooms } = inventory;
  const tableFlows = getResidentialConventionalFlows(numberOfMainRooms);
  const bathroomsWithWc = requireNonNegativeInteger(
    inventory.numberOfBathroomsWithWc,
    'numberOfBathroomsWithWc'
  );
  const bathroomsWithoutWc = requireNonNegativeInteger(
    inventory.numberOfBathroomsWithoutWc,
    'numberOfBathroomsWithoutWc'
  );
  const otherWetRooms = requireNonNegativeInteger(
    inventory.numberOfOtherWetRooms,
    'numberOfOtherWetRooms'
  );
  const separateWcs = requireNonNegativeInteger(
    inventory.numberOfSeparateWcs,
    'numberOfSeparateWcs'
  );
  const bathrooms = requireNonNegativeInteger(
    bathroomsWithWc + bathroomsWithoutWc,
    'totalBathroomCount'
  );
  requireNonNegativeInteger(bathrooms + otherWetRooms + separateWcs, 'totalWetRoomCount');
  const totalWcs = requireNonNegativeInteger(bathroomsWithWc + separateWcs, 'totalWcCount');
  // AMB-018 / REQ-017: Article 3 permits one shared outlet for contiguous T1
  // bathroom/WC rooms. Counts do not establish whether that option is used.
  if (numberOfMainRooms === 1 && bathrooms > 0 && separateWcs > 0) {
    throw new Error(
      'T1 bathroom/shower plus separate WC requires an explicit shared-outlet choice ' +
        'that this inventory cannot identify. Supply an independently sourced, ' +
        'already-Dugd-weighted hygieneFlow at the public boundary.'
    );
  }

  const separateWcRate =
    totalWcs === 1
      ? UNIQUE_SEPARATE_WC_FLOW[numberOfMainRooms]
      : MULTIPLE_SEPARATE_WC_FLOW;
  const serviceRoomBase =
    REDUCED_KITCHEN_FLOW[numberOfMainRooms] +
    bathrooms * BATHROOM_OR_SHOWER_FLOW[numberOfMainRooms] +
    otherWetRooms * OTHER_WET_ROOM_FLOW +
    separateWcs * separateWcRate;
  const base = cubicMetersPerHour(Math.max(tableFlows.Qbase, serviceRoomBase));
  const peak = cubicMetersPerHour(
    getRawValue(base) -
      REDUCED_KITCHEN_FLOW[numberOfMainRooms] +
      tableFlows.Qpointe
  );

  const weighted = weightResidentialBbioBasePeakFlow(base, peak);
  if (![base, peak, weighted].every(Number.isFinite)) {
    throw new Error('Residential Bbio inventory produced a non-finite hygiene flow.');
  }
  return { base, peak, weighted };
}

/**
 * Sum of the Article 3 flows that the outlets of these wet rooms must be able to reach, with the kitchen boosted.
 * No Article 4 total: that is a floor for the normal flow. The inventory must pass `deriveResidentialBbioHygieneFlows`.
 * @source ✅ Arrêté du 24 mars 1982, Art. 3
 */
export function residentialOutletPeakFlow(rooms: ResidentialDwellingWetRoomInventory): number {
  const { numberOfMainRooms, numberOfBathroomsWithWc, numberOfBathroomsWithoutWc, numberOfOtherWetRooms, numberOfSeparateWcs } = rooms;
  const wcFlow = numberOfBathroomsWithWc + numberOfSeparateWcs === 1 ? UNIQUE_SEPARATE_WC_FLOW[numberOfMainRooms] : MULTIPLE_SEPARATE_WC_FLOW;
  return RESIDENTIAL_FLOWS[numberOfMainRooms].Qpointe +
    (numberOfBathroomsWithWc + numberOfBathroomsWithoutWc) * BATHROOM_OR_SHOWER_FLOW[numberOfMainRooms] +
    numberOfOtherWetRooms * OTHER_WET_ROOM_FLOW + numberOfSeparateWcs * wcFlow;
}

// ---------------------------------------------------------------------------
// Tertiary — Th-BCE 2020 Annexe III §6.2.3.1.3 (Cas du Bbio), Eqs 399, 402, 405 and 408
// ---------------------------------------------------------------------------

/** Tertiary usages with in-method conventional Bbio flows (§6.2.3.1.3). */
export type TertiaryVentilationUsage = 'office' | 'primary_education' | 'secondary_education' | 'higher_education' | 'restaurant' | 'school_canteen' | 'sports_facility' | 'shop' | 'library' | 'day_nursery' | 'changing_rooms' | 'hotel_day' | 'large_hotel_day' | 'health_day' | 'airport' | 'industry' | 'hotel_night' | 'large_hotel_night' | 'care_home' | 'health_night';

export interface TertiaryConventionalFlows {
  /** Occupied (Ivent = vrai) flow q_max (m³/h) — Eqs 399 and 402. */
  qMaxOccupied: number;
  /** Unoccupied (Ivent = faux) flow q_min (m³/h) — Eqs 405 and 408. */
  qMinUnoccupied: number;
}

/**
 * Per-usage conventional Bbio flow coefficients (Annexe III §6.2.3.1.3):
 *  - occupied rate (m³/h/m² of SREF): Eqs 399 and 402, Table 56-1,
 *  - unoccupied floor 60 m³/h and per-m² rate: Eqs 405 and 408, Table 56-1,
 *    q_min = max(60 ; rate · SREF).
 */
const TERTIARY_FLOW_COEFFS: Record<
  TertiaryVentilationUsage,
  { occupiedRate: number; unoccupiedRate: number }
> = {
  office: { occupiedRate: 4.0, unoccupiedRate: 0.42 }, // Table 56-1
  primary_education: { occupiedRate: 7.2, unoccupiedRate: 0.38 }, // Table 56-1
  secondary_education: { occupiedRate: 4.7, unoccupiedRate: 0.38 }, // Table 56-1
  higher_education: { occupiedRate: 7.4, unoccupiedRate: 0.6 }, // Table 56-1
  restaurant: { occupiedRate: 10, unoccupiedRate: 0.5 }, // Table 56-1, uses 13 to 16
  school_canteen: { occupiedRate: 8, unoccupiedRate: 0.3 }, // Table 56-1, uses 26 and 27
  shop: { occupiedRate: 3.7, unoccupiedRate: 0 }, // Table 56-1, use 17: likewise 60 m³/h without people
  library: { occupiedRate: 5.6, unoccupiedRate: 0.46 }, // Table 56-1, use 6
  day_nursery: { occupiedRate: 4.7, unoccupiedRate: 0.75 }, // Table 56-1, use 12
  changing_rooms: { occupiedRate: 6.7, unoccupiedRate: 6.7 }, // Table 56-1 (p. 335), use 18: as much at night
  hotel_day: { occupiedRate: 8, unoccupiedRate: 0 }, // Table 56-1, use 10: 60 m³/h without people
  large_hotel_day: { occupiedRate: 7, unoccupiedRate: 0 }, // Table 56-1, use 11: the same
  health_day: { occupiedRate: 4.5, unoccupiedRate: 0 }, // Table 56-1, use 21: the same
  airport: { occupiedRate: 4, unoccupiedRate: 0.3 }, // Table 56-1, use 22
  industry: { occupiedRate: 3.1, unoccupiedRate: 0 }, // Table 56-1, uses 23 and 24: 60 m³/h without people
  hotel_night: { occupiedRate: 3, unoccupiedRate: 3 }, // Table 56-1, use 8
  large_hotel_night: { occupiedRate: 2, unoccupiedRate: 2.2 }, // Table 56-1, use 9: more without people, as printed (AMB-672)
  care_home: { occupiedRate: 4.5, unoccupiedRate: 4.5 }, // Table 56-1, use 19
  health_night: { occupiedRate: 4.5, unoccupiedRate: 4.5 }, // Table 56-1, use 20
  sports_facility: { occupiedRate: 3, unoccupiedRate: 0 }, // Table 56-1, uses 25 and 28: 60 m³/h without people, whatever the area
};

/**
 * Conventional Bbio tertiary flows for a group of the given usage and SREF
 * (surface de référence, m²), per Annexe III §6.2.3.1.3 Eqs 399, 402, 405 and 408.
 *
 * Fails fast for any usage without an in-method §6.2.3.1.3 provision (only
 * bureaux / enseignement primaire / enseignement secondaire are defined).
 */
export function getTertiaryConventionalFlows(
  usage: TertiaryVentilationUsage,
  sref: number
): TertiaryConventionalFlows {
  if (!(usage in TERTIARY_FLOW_COEFFS)) {
    throw new Error(
      `No conventional Bbio ventilation flow for tertiary usage '${usage}': ` +
        `Annexe III §6.2.3.1.3 (Eqs 399, 402, 405 and 408) has flows here only for bureaux, ` +
        `enseignement primaire, secondaire and universitaire.`
    );
  }
  if (!(sref > 0) || !isFinite(sref)) {
    throw new Error(`SREF must be a positive finite area (m²), got ${sref}`);
  }
  const { occupiedRate, unoccupiedRate } = TERTIARY_FLOW_COEFFS[usage];
  return {
    qMaxOccupied: occupiedRate * sref,
    qMinUnoccupied: Math.max(60, unoccupiedRate * sref),
  };
}
