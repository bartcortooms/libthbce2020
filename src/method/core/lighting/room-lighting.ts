/**
 * Explicit lighting locals of offices, teaching, canteens, shops, sports halls, libraries, crèches, changing rooms, hotels, health establishments, residential care, airports and industry, Annexe III §7.1.
 *
 * The project integration ratios in §7.1.2 / §7.1.3.3 are distinct from
 * ch.15's conventional occupant/equipment scenario shares (REQ-039).
 * The input explicitly distinguishes complete group-area authoring from a
 * source-attributed declared collection. Neither fills or renormalises area;
 * the latter does not certify the physical coverage of the whole group.
 */
import type { AnnexEdition } from '../regulatory/annex-edition.js';
import { isSportsUse, UsageType } from '../building/types.js';
import { c2Generic, computeC2AePae, ctrlEclEinat } from './einat.js';
import type { OfficeLamps } from './office-lamps.js';

export type OfficeRoomType = 'OFFICE' | 'MEETING_ROOM' | 'CIRCULATION' | 'SANITARY';
/** The rooms of the uses in the library. Which of them a use has follows from Tableau 78. */
export type RoomLightingLocalType = OfficeRoomType | 'CLASSROOM' | 'LECTURE_HALL' | 'COMPUTER_ROOM' | 'LIBRARY' | 'REST_ROOM' | 'STAFF_ROOM' | 'MULTIPURPOSE_ROOM'
  | 'RESTAURANT' | 'KITCHEN' | 'SERVICE_ROOM' | 'SPORTS_HALL' | 'SHOWERS' | 'SALES_AREA' | 'LARGE_SALES_AREA' | 'PLAYROOM'
  | 'BREAKFAST_ROOM' | 'BAR' | 'PRODUCTION_AREA' | 'WAITING_ROOM' | 'PASSENGER_AREA' | 'SHOP' | 'SECURITY_CHECK' | 'PRODUCTION_HALL' | 'BEDROOM' | 'COMMON_ROOM' | 'CARE_ROOM';

/** ✅ §7.1.3.3 (p. 482): of the rooms here, only the hall of a sports building, a sales area of more than 300 m² and the production hall of industry count as a large volume (AMB-664 and AMB-670). */
export const isLargeRoom = (type: RoomLightingLocalType): boolean => type === 'SPORTS_HALL' || type === 'LARGE_SALES_AREA' || type === 'PRODUCTION_HALL';
export const hasLargeRoom = (locals: readonly Pick<RoomLightingLocal, 'type'>[]): boolean => locals.some(({ type }) => isLargeRoom(type));

export interface RoomLightingLocal {
  readonly id: string;
  readonly type: RoomLightingLocalType;
  /** A_local / A_group, §7.1.3.6 Eq.787. */
  readonly areaRatio: number;
  /** Ratio_ecl_nat,l, §7.1.3.6.5; no conventional value. */
  readonly daylightAccessRatio: number;
  /** The installed lamps. Summer comfort needs them. The Bbio takes conventional lamps and does not read them. The bedrooms of a hotel and of residential care have conventional lamps everywhere, so leave them out there. */
  readonly lamps?: OfficeLamps;
}

/** Which edition of Tableau 78 holds, by the date of the permit. It changes the light of a meeting room of offices (AMB-363) and the installed lamps of a rest room in a primary school (AMB-491). */
export type RoomLightEdition = AnnexEdition;
/** The uses whose rows of Tableau 78 changed in 2026. */
export const USES_WITH_LIGHT_BY_EDITION: ReadonlySet<UsageType> = new Set([UsageType.OFFICE, UsageType.PRIMARY_EDUCATION]);

/**
 * REQ-039: the area scope travels with the locals through every consumer.
 * Chapter 7 sums declared local contributions; it does not prescribe a
 * complement or normalization when their fractions total less than one.
 */
export type RoomLightingInput = { readonly edition?: RoomLightEdition } & (
  | { readonly kind: 'COMPLETE_GROUP_AREA'; readonly locals: readonly RoomLightingLocal[] }
  | {
      readonly kind: 'DECLARED_LOCAL_COLLECTION';
      readonly locals: readonly RoomLightingLocal[];
      /** Attributable source for the complete declared list, not physical-area certification. */
      readonly evidenceRef: string;
    });

interface RoomParameters { readonly eiRefLux: number; readonly c1: number }

/** @source ✅ Annexe III §7.1.3.6.3, Tableau 78, rows of use 3 in the editions before 2026: Eiref, and C1 for Gest_ecl=2. */
export const BUREAUX_LIGHTING_PARAMETERS = {
  OFFICE: { eiRefLux: 500, c1: 0.85 },
  MEETING_ROOM: { eiRefLux: 500, c1: 0.65 },
  CIRCULATION: { eiRefLux: 100, c1: 0.75 },
  SANITARY: { eiRefLux: 200, c1: 0.65 },
} as const satisfies Record<OfficeRoomType, RoomParameters>;

/** @source ✅ The same rows in the edition of 2026 (p. 488), which prints 50 lux for a meeting room. This is probably a misprint (AMB-363). */
const BUREAUX_LIGHTING_PARAMETERS_OF_2026 = { ...BUREAUX_LIGHTING_PARAMETERS, MEETING_ROOM: { eiRefLux: 50, c1: 0.65 } } as const satisfies Record<OfficeRoomType, RoomParameters>;

type RoomRows = Readonly<Partial<Record<RoomLightingLocalType, RoomParameters>>>;

/** @source ✅ Annexe III of 2026, Tableau 78 (p. 488), rows of use 7: Eiref, and C1 for Gest_ecl=2, which §7.1.3.1 fixes for Bbio. A study file numbers these rooms in the order of chapter 15 (AMB-473). */
const HIGHER_EDUCATION_LIGHTING_PARAMETERS: RoomRows = {
  CLASSROOM: { eiRefLux: 300, c1: 0.90 },
  LECTURE_HALL: { eiRefLux: 300, c1: 0.75 },
  COMPUTER_ROOM: { eiRefLux: 300, c1: 0.90 },
  LIBRARY: { eiRefLux: 500, c1: 0.75 },
  OFFICE: { eiRefLux: 500, c1: 0.85 },
  MEETING_ROOM: { eiRefLux: 300, c1: 0.75 },
  CIRCULATION: { eiRefLux: 100, c1: 0.55 },
  SANITARY: { eiRefLux: 200, c1: 0.65 },
};

/** @source ✅ Annexe III, Tableau 78 (p. 488), rows of use 4, for Gest_ecl=2. The editions of 2021 and 2026 have the same values here (AMB-478). */
const PRIMARY_EDUCATION_LIGHTING_PARAMETERS: RoomRows = {
  CLASSROOM: { eiRefLux: 300, c1: 0.90 },
  OFFICE: { eiRefLux: 500, c1: 0.85 },
  MEETING_ROOM: { eiRefLux: 300, c1: 0.75 },
  REST_ROOM: { eiRefLux: 300, c1: 0.75 },
  CIRCULATION: { eiRefLux: 100, c1: 0.55 },
  SANITARY: { eiRefLux: 200, c1: 0.65 },
};

/** @source ✅ Annexe III, Tableau 78 (p. 488), rows of use 5, for Gest_ecl=2. MULTIPURPOSE_ROOM is « Salle de conférence / Salle polyvalente ». */
const SECONDARY_EDUCATION_LIGHTING_PARAMETERS: RoomRows = {
  CLASSROOM: { eiRefLux: 300, c1: 0.90 },
  MEETING_ROOM: { eiRefLux: 300, c1: 0.75 },
  COMPUTER_ROOM: { eiRefLux: 300, c1: 0.90 },
  MULTIPURPOSE_ROOM: { eiRefLux: 300, c1: 0.75 },
  OFFICE: { eiRefLux: 500, c1: 0.85 },
  LIBRARY: { eiRefLux: 500, c1: 0.75 },
  STAFF_ROOM: { eiRefLux: 300, c1: 0.75 },
  CIRCULATION: { eiRefLux: 100, c1: 0.55 },
  SANITARY: { eiRefLux: 200, c1: 0.65 },
};

/** @source ✅ Annexe III of 2026, Tableau 78, rows of uses 13 to 16 (p. 489), 26 and 27 (p. 490), for Gest_ecl=2. SERVICE_ROOM is « Local service ». */
const RESTAURANT_LIGHTING_PARAMETERS: RoomRows = {
  RESTAURANT: { eiRefLux: 200, c1: 1.00 },
  KITCHEN: { eiRefLux: 200, c1: 1.00 },
  SERVICE_ROOM: { eiRefLux: 200, c1: 0.05 },
};

/** @source ✅ Annexe III of 2026, Tableau 78 (pp. 490 and 491), rows of uses 25 and 28. Chapter 15 calls the toilets « Sanitaires vestiaires » (AMB-500). */
const SPORTS_FACILITY_LIGHTING_PARAMETERS: RoomRows = {
  SPORTS_HALL: { eiRefLux: 300, c1: 0.85 },
  CIRCULATION: { eiRefLux: 100, c1: 0.75 },
  SANITARY: { eiRefLux: 200, c1: 0.65 },
  SHOWERS: { eiRefLux: 200, c1: 0.65 },
  SERVICE_ROOM: { eiRefLux: 200, c1: 0.05 },
};

/** @source ✅ Annexe III of 2026, Tableau 78 (pp. 489 and 490), rows of use 17. SALES_AREA is « Aire de vente (inférieure à 300 m²) » (AMB-664). */
const SHOP_LIGHTING_PARAMETERS: RoomRows = {
  SANITARY: { eiRefLux: 200, c1: 0.65 },
  SHOWERS: { eiRefLux: 200, c1: 0.65 },
  LARGE_SALES_AREA: { eiRefLux: 300, c1: 1.00 },
  SALES_AREA: { eiRefLux: 300, c1: 1.00 },
  CIRCULATION: { eiRefLux: 300, c1: 1.00 },
  SERVICE_ROOM: { eiRefLux: 200, c1: 0.05 },
};

/** @source ✅ Annexe III of 2026, Tableau 78 (p. 488), rows of use 6. LIBRARY is « Centre de documentation » and MULTIPURPOSE_ROOM « Salle multi-fonctions » (AMB-666). */
const LIBRARY_LIGHTING_PARAMETERS: RoomRows = {
  CIRCULATION: { eiRefLux: 100, c1: 0.75 },
  OFFICE: { eiRefLux: 500, c1: 0.85 },
  SANITARY: { eiRefLux: 200, c1: 0.65 },
  SERVICE_ROOM: { eiRefLux: 200, c1: 0.05 },
  MEETING_ROOM: { eiRefLux: 300, c1: 0.75 },
  LIBRARY: { eiRefLux: 500, c1: 0.75 },
  MULTIPURPOSE_ROOM: { eiRefLux: 300, c1: 0.75 },
};

/** @source ✅ The same table (p. 489), rows of use 12 (AMB-666). */
const DAY_NURSERY_LIGHTING_PARAMETERS: RoomRows = {
  OFFICE: { eiRefLux: 500, c1: 0.85 },
  CIRCULATION: { eiRefLux: 100, c1: 0.55 },
  MEETING_ROOM: { eiRefLux: 500, c1: 0.75 },
  PLAYROOM: { eiRefLux: 300, c1: 0.90 },
  REST_ROOM: { eiRefLux: 300, c1: 0.75 },
  SANITARY: { eiRefLux: 200, c1: 0.65 },
};

/** @source ✅ The same table (p. 489), rows of use 18. It prints « 0?75 » and « 0?7 » for circulation (AMB-666). */
const CHANGING_ROOMS_LIGHTING_PARAMETERS: RoomRows = {
  SHOWERS: { eiRefLux: 200, c1: 0.65 },
  SANITARY: { eiRefLux: 200, c1: 0.65 },
  CIRCULATION: { eiRefLux: 100, c1: 0.75 },
};

/** @source ✅ The same table (p. 489), rows of use 10. An office has less here than in any other use (AMB-668). */
const HOTEL_DAY_LIGHTING_PARAMETERS: RoomRows = {
  OFFICE: { eiRefLux: 500, c1: 0.75 },
  CIRCULATION: { eiRefLux: 100, c1: 0.75 },
  SANITARY: { eiRefLux: 200, c1: 0.65 },
  BREAKFAST_ROOM: { eiRefLux: 200, c1: 1.00 },
};

/** @source ✅ The same table (p. 489), rows of use 11. MEETING_ROOM is « salle de séminaires réunion » (AMB-668). */
const LARGE_HOTEL_DAY_LIGHTING_PARAMETERS: RoomRows = {
  OFFICE: { eiRefLux: 500, c1: 0.85 },
  CIRCULATION: { eiRefLux: 100, c1: 0.75 },
  SANITARY: { eiRefLux: 200, c1: 0.65 },
  BREAKFAST_ROOM: { eiRefLux: 200, c1: 1.00 },
  MEETING_ROOM: { eiRefLux: 500, c1: 0.75 },
  BAR: { eiRefLux: 200, c1: 1.00 },
};

/** @source ✅ The same table (p. 490), rows of use 21. PRODUCTION_AREA is « Aire de production » and WAITING_ROOM « Salle d'attente et de consultation » (AMB-668). */
const HEALTH_DAY_LIGHTING_PARAMETERS: RoomRows = {
  MEETING_ROOM: { eiRefLux: 500, c1: 0.65 },
  SHOWERS: { eiRefLux: 200, c1: 0.65 },
  SANITARY: { eiRefLux: 200, c1: 0.65 },
  CIRCULATION: { eiRefLux: 200, c1: 1.00 },
  OFFICE: { eiRefLux: 500, c1: 0.85 },
  PRODUCTION_AREA: { eiRefLux: 500, c1: 0.95 },
  WAITING_ROOM: { eiRefLux: 500, c1: 1.00 },
};

/** @source ✅ The same table (p. 490), rows of use 22. PASSENGER_AREA is « Espace voyageurs », SHOP « Commerces » and SECURITY_CHECK « Inspection filtrage » (AMB-668). */
const AIRPORT_LIGHTING_PARAMETERS: RoomRows = {
  PASSENGER_AREA: { eiRefLux: 200, c1: 1.00 },
  CIRCULATION: { eiRefLux: 150, c1: 0.75 },
  SHOP: { eiRefLux: 300, c1: 1.00 },
  OFFICE: { eiRefLux: 500, c1: 0.85 },
  SANITARY: { eiRefLux: 200, c1: 0.65 },
  SECURITY_CHECK: { eiRefLux: 500, c1: 1.00 },
};

/** @source ✅ The same table (pp. 490 and 491), rows of uses 23 and 24. PRODUCTION_HALL is « Aire de production », a room of large volume in industry only (p. 482, AMB-670). */
const INDUSTRY_LIGHTING_PARAMETERS: RoomRows = {
  OFFICE: { eiRefLux: 500, c1: 0.85 },
  PRODUCTION_HALL: { eiRefLux: 300, c1: 1.00 },
  CIRCULATION: { eiRefLux: 100, c1: 0.75 },
  SANITARY: { eiRefLux: 200, c1: 0.65 },
  SHOWERS: { eiRefLux: 200, c1: 0.65 },
  SERVICE_ROOM: { eiRefLux: 200, c1: 0.05 },
};

/** @source ✅ The same table (p. 488), rows of uses 8 and 9. The toilets of use 9 have 150 lux, and 0.95 with a switch and a clock (AMB-672). */
const HOTEL_NIGHT_LIGHTING_PARAMETERS: RoomRows = {
  BEDROOM: { eiRefLux: 70, c1: 0.55 },
  CIRCULATION: { eiRefLux: 100, c1: 0.75 },
  SANITARY: { eiRefLux: 200, c1: 0.65 },
  SERVICE_ROOM: { eiRefLux: 200, c1: 0.05 },
};
const LARGE_HOTEL_NIGHT_LIGHTING_PARAMETERS: RoomRows = { ...HOTEL_NIGHT_LIGHTING_PARAMETERS, SANITARY: { eiRefLux: 150, c1: 0.95 } };

/** @source ✅ The same table (p. 490), rows of uses 19 and 20. COMMON_ROOM is « Salle commune », CARE_ROOM « Salle de soins » and WAITING_ROOM « Salle d'attente, de consultation » (AMB-674). */
const CARE_HOME_LIGHTING_PARAMETERS: RoomRows = {
  BEDROOM: { eiRefLux: 70, c1: 1.00 },
  CIRCULATION: { eiRefLux: 200, c1: 1.00 },
  SERVICE_ROOM: { eiRefLux: 200, c1: 0.05 },
  SANITARY: { eiRefLux: 200, c1: 0.65 },
  COMMON_ROOM: { eiRefLux: 500, c1: 0.75 },
  OFFICE: { eiRefLux: 500, c1: 0.85 },
};
const HEALTH_NIGHT_LIGHTING_PARAMETERS: RoomRows = {
  BEDROOM: { eiRefLux: 70, c1: 1.00 },
  SHOWERS: { eiRefLux: 200, c1: 0.65 },
  SANITARY: { eiRefLux: 200, c1: 0.65 },
  CIRCULATION: { eiRefLux: 200, c1: 1.00 },
  CARE_ROOM: { eiRefLux: 500, c1: 1.00 },
  OFFICE: { eiRefLux: 500, c1: 0.85 },
  WAITING_ROOM: { eiRefLux: 500, c1: 1.00 },
  PRODUCTION_AREA: { eiRefLux: 500, c1: 0.95 },
};

const parametersByUse: Partial<Record<UsageType, RoomRows>> = {
  [UsageType.SPORTS_FACILITY]: SPORTS_FACILITY_LIGHTING_PARAMETERS,
  [UsageType.PRIVATE_SPORTS_FACILITY]: SPORTS_FACILITY_LIGHTING_PARAMETERS,
  [UsageType.SHOP]: SHOP_LIGHTING_PARAMETERS,
  [UsageType.LIBRARY]: LIBRARY_LIGHTING_PARAMETERS,
  [UsageType.DAY_NURSERY]: DAY_NURSERY_LIGHTING_PARAMETERS,
  [UsageType.CHANGING_ROOMS]: CHANGING_ROOMS_LIGHTING_PARAMETERS,
  [UsageType.HOTEL_DAY]: HOTEL_DAY_LIGHTING_PARAMETERS,
  [UsageType.LARGE_HOTEL_DAY]: LARGE_HOTEL_DAY_LIGHTING_PARAMETERS,
  [UsageType.HEALTH_DAY]: HEALTH_DAY_LIGHTING_PARAMETERS,
  [UsageType.AIRPORT]: AIRPORT_LIGHTING_PARAMETERS,
  [UsageType.CARE_HOME]: CARE_HOME_LIGHTING_PARAMETERS,
  [UsageType.HEALTH_NIGHT]: HEALTH_NIGHT_LIGHTING_PARAMETERS,
  [UsageType.HOTEL_NIGHT]: HOTEL_NIGHT_LIGHTING_PARAMETERS,
  [UsageType.LARGE_HOTEL_NIGHT]: LARGE_HOTEL_NIGHT_LIGHTING_PARAMETERS,
  [UsageType.INDUSTRY_THREE_SHIFTS]: INDUSTRY_LIGHTING_PARAMETERS,
  [UsageType.INDUSTRY_DAY]: INDUSTRY_LIGHTING_PARAMETERS,
  [UsageType.RESTAURANT_ALL_DAY]: RESTAURANT_LIGHTING_PARAMETERS,
  [UsageType.RESTAURANT_ONE_MEAL]: RESTAURANT_LIGHTING_PARAMETERS,
  [UsageType.RESTAURANT_TWO_MEALS_SEVEN_DAYS]: RESTAURANT_LIGHTING_PARAMETERS,
  [UsageType.RESTAURANT_TWO_MEALS_SIX_DAYS]: RESTAURANT_LIGHTING_PARAMETERS,
  [UsageType.PRIMARY_EDUCATION]: PRIMARY_EDUCATION_LIGHTING_PARAMETERS,
  [UsageType.SECONDARY_EDUCATION_DAY]: SECONDARY_EDUCATION_LIGHTING_PARAMETERS,
  [UsageType.HIGHER_EDUCATION]: HIGHER_EDUCATION_LIGHTING_PARAMETERS,
  [UsageType.SCHOOL_CANTEEN_ONE_MEAL]: RESTAURANT_LIGHTING_PARAMETERS,
  [UsageType.SCHOOL_CANTEEN_THREE_MEALS]: RESTAURANT_LIGHTING_PARAMETERS,
};

/** Whether a building of this use can have a room of large volume. */
export const canHaveLargeRooms = (usage: UsageType): boolean => isSportsUse(usage) || [UsageType.SHOP, UsageType.INDUSTRY_THREE_SHIFTS, UsageType.INDUSTRY_DAY].includes(usage);

/** The light that the rooms of offices need (Eiref), by the edition that holds for the permit. */
export const officeRoomsOf = (edition: RoomLightEdition | undefined): Readonly<Record<OfficeRoomType, RoomParameters>> =>
  edition === 'FROM_MAY_2026' ? BUREAUX_LIGHTING_PARAMETERS_OF_2026 : BUREAUX_LIGHTING_PARAMETERS;

/** The rooms of a use and the light that they need. */
export function roomsOf(usage: UsageType, edition: RoomLightEdition | undefined, context: string): RoomRows {
  const rows: RoomRows | undefined = usage === UsageType.OFFICE ? officeRoomsOf(edition) : parametersByUse[usage];
  if (rows === undefined) throw new Error(`${context}: usage ${String(usage)} has no rooms here. Its rows of Annexe III Tableau 78 come first.`);
  return rows;
}

function parametersOf({ id, type }: RoomLightingLocal, usage: UsageType, context: string, edition: RoomLightEdition | undefined): RoomParameters {
  const rows = roomsOf(usage, edition, context);
  const found = typeof type === 'string' && Object.hasOwn(rows, type) ? rows[type] : undefined;
  if (found === undefined) throw new Error(`${context}, local '${id}': unsupported lighting type ${String(type)} for usage ${String(usage)}.`);
  return found;
}

/** AMB-362. How far the shares of a declared collection may add up above the whole floor, because each was rounded where it was written down. */
export const lightShareSlack = 0.005;

function validateRoom(local: RoomLightingLocal, ids: Set<string>, usage: UsageType, context: string, edition: RoomLightEdition | undefined): void {
  if (local === null || typeof local !== 'object' || typeof local.id !== 'string' || local.id.trim() === '' || ids.has(local.id)) {
    throw new Error(`${context}: each lighting local requires a unique nonempty id.`);
  }
  ids.add(local.id);
  parametersOf(local, usage, context, edition);
  for (const [name, value] of [['areaRatio', local.areaRatio], ['daylightAccessRatio', local.daylightAccessRatio]] as const) {
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 1) {
      throw new Error(`${context}, local '${local.id}': ${name} must be explicitly finite in [0,1]; received ${String(value)}.`);
    }
  }
}

export function validateRoomLighting(
  input: RoomLightingInput | undefined,
  usage: UsageType,
  context: string
): asserts input is RoomLightingInput {
  if (input === null || typeof input !== 'object' || !Array.isArray(input.locals) || input.locals.length === 0) {
    throw new Error(`${context}: roomLighting requires an explicit nonempty local collection and area scope (Annexe III §7.1).`);
  }
  if (input.kind !== 'COMPLETE_GROUP_AREA' && input.kind !== 'DECLARED_LOCAL_COLLECTION') {
    throw new Error(`${context}: roomLighting requires an explicit supported area scope.`);
  }
  if (input.kind === 'DECLARED_LOCAL_COLLECTION' &&
      (typeof input.evidenceRef !== 'string' || input.evidenceRef.trim() === '')) {
    throw new Error(`${context}: a declared lighting collection requires an attributable evidenceRef.`);
  }
  if (input.edition !== undefined && (!USES_WITH_LIGHT_BY_EDITION.has(usage) || !['BEFORE_MAY_2026', 'FROM_MAY_2026'].includes(input.edition))) {
    throw new Error(`${context}: roomLighting.edition is BEFORE_MAY_2026 or FROM_MAY_2026, for offices and primary schools only.`);
  }
  const locals = input.locals;
  const ids = new Set<string>();
  let areaRatioSum = 0;
  for (const local of locals) {
    validateRoom(local, ids, usage, context, input.edition);
    areaRatioSum += local.areaRatio;
  }
  // These aggregate limits define the supported input scopes, not an extra
  // chapter-7 equation. Positive total area keeps the power-weighted reporting
  // denominator defined; individual zero-area declarations remain intact.
  // Only summation roundoff is tolerated at the unit-area boundary, and the rounding of printed shares in a declared collection (AMB-362).
  const roundoff = Number.EPSILON * locals.length;
  const most = input.kind === 'DECLARED_LOCAL_COLLECTION' ? 1 + lightShareSlack : 1 + roundoff;
  if (areaRatioSum <= 0 || areaRatioSum > most) {
    throw new Error(`${context}: lighting areaRatio total ${areaRatioSum} is outside the supported positive, non-overlapping group-area scope (0,1].`);
  }
  if (input.kind === 'COMPLETE_GROUP_AREA' && areaRatioSum < 1 - roundoff) {
    throw new Error(`${context}: lighting areaRatio values sum to ${areaRatioSum}; COMPLETE_GROUP_AREA requires a partition of 1 without normalisation.`);
  }
}

/** ✅ §7.1.3.3: the share of the group that daylight reaches, in its rooms of large volume (Aeclnat01 or Aeclnat0) or in the others (Aeclnat2). `input` has passed `validateRoomLighting`. */
export function daylitAreaRatio(input: RoomLightingInput, large: boolean): number {
  return input.locals.reduce((sum, local) => isLargeRoom(local.type) === large ? sum + local.areaRatio * local.daylightAccessRatio : sum, 0);
}

/** §7.1.3.1 Eq.782 and Table78 C1, before daylight/occupation control. */
export function roomLightingBaseWPerM2(input: RoomLightingInput, usage: UsageType, context: string): number {
  validateRoomLighting(input, usage, context);
  return input.locals.reduce((sum, local) => {
    const parameters = parametersOf(local, usage, context, input.edition);
    return sum + local.areaRatio * (2 * parameters.eiRefLux / 100) * parameters.c1;
  }, 0);
}

/**
 * Our hypothesis ROOM_DAYLIGHT_DIVIDED_TWICE (AMB-510): what the daylight of a room is multiplied by. With s the share of the group that
 * daylight reaches, Eq. 784 has divided by s once. This divides by s again, as a sentence of p. 484 prints, and takes the share of the room.
 * Nothing changes where daylight reaches every room.
 */
export type RoomDaylight = 'OWN_HYPOTHESIS:ROOM_DAYLIGHT_DIVIDED_TWICE';
export function roomDaylightFactor(input: RoomLightingInput, usage: UsageType, hypothesis: RoomDaylight | undefined): (local: RoomLightingLocal) => number {
  // No study shows what it does where a hall and other rooms each have their own daylight.
  if (hypothesis === undefined || isSportsUse(usage) || hasLargeRoom(input.locals)) return () => 1;
  const reached = daylitAreaRatio(input, false);
  return ({ daylightAccessRatio }) => reached > 0 ? daylightAccessRatio / reached : 1;
}

/**
 * §7.1.3.6 Eqs786/787: sum the locally controlled powers. Rooms of large volume share Einat(0) + Einat(1), the
 * others Einat(2). Each local retains its §7.1.3.6.6 ratio branch, which prints the same steps for both (pp. 494 and 495).
 * A passage room or toilet with hardly any daylight is lit in full for every use (AMB-477).
 * @source ✅ §7.1.3.1 « Sinon »: Grad_ecl=1, fr_Grad_Ecl=1, Pecl_aux=0.
 * The returned W/m² still needs ch.15 Iecl(h) and the owning group's area. `input` has passed `validateRoomLighting`.
 */
export function roomLightingControlledWPerM2(
  input: RoomLightingInput, usage: UsageType, daylight: { readonly large: number; readonly others: number }, context: string, hypothesis?: RoomDaylight
): number {
  for (const einat of [daylight.large, daylight.others]) {
    if (!Number.isFinite(einat) || einat < 0) throw new Error(`${context}: Einat must be finite and nonnegative; received ${einat}.`);
  }
  const factorOf = roomDaylightFactor(input, usage, hypothesis);
  return input.locals.reduce((sum, local) => {
    const parameters = parametersOf(local, usage, context, input.edition);
    const c2Pair = computeC2AePae({
      einat: (isLargeRoom(local.type) ? daylight.large : daylight.others) * factorOf(local),
      ratioEclNat: local.daylightAccessRatio,
      frGradEcl: 1,
      c2: (e) => c2Generic(e, 1),
    });
    const control = ctrlEclEinat(local.daylightAccessRatio, c2Pair);
    return sum + local.areaRatio * (2 * parameters.eiRefLux / 100) * parameters.c1 * control;
  }, 0);
}
