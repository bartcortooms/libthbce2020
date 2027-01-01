/**
 * The lamps of offices and teaching as they are installed. The Bbio takes conventional lamps instead (§7.1.3.1).
 * @source ✅ Annexe III §7.1.3.2.3 (pp. 481–482), §7.1.3.6.1–.6 with Tables 78 and 79, Eqs. 782, 786–788.
 */
import type { AnnexEdition } from '../regulatory/annex-edition.js';
import { c2Generic, computeC2AePae, ctrlEclEinat, type GradEcl } from './einat.js';
import { UsageType } from '../building/types.js';
import { isLargeRoom, roomDaylightFactor, type RoomDaylight, roomsOf, type RoomLightingInput, type RoomLightingLocal, type RoomLightingLocalType } from './room-lighting.js';

/** Codes of the control by presence, Gest_ecl of Table 78. */
export type PresenceControl = 0 | 1 | 2 | 3 | 4;
/** Codes of the control by daylight, Grad_ecl of Table 79: 0 none, 1 by hand, 2 dimmed, 3 off above a threshold, 4 off and on again. */
export type DaylightControl = 0 | 1 | 2 | 3 | 4;

export interface OfficeLamps {
  /** Pecl_tot, W per m² of these rooms. */
  readonly powerWPerM2: number;
  /** Pecl_aux, W per m² that the control uses even when the lamps are off. */
  readonly controlPowerWPerM2: number;
  /** Gest_ecl: 0 none, 1 a switch, 2 a clock, 3 and 4 a detector. */
  readonly presenceControl: PresenceControl;
  readonly daylightControl: DaylightControl;
  /** Fr_Grad_ecl = 2: the part that daylight reaches has a control of its own. */
  readonly separateDaylightControl: boolean;
  /** Rooms of the type OFFICE in offices only: the light that the project asks for, and what the fixed lamps use for it. */
  readonly desk?: { readonly illuminanceLux: number; readonly wattsPerM2PerLux: number };
}

type Factors = readonly [number, number, number, number, number];
type FactorsOfRooms = Readonly<Partial<Record<RoomLightingLocalType, Factors>>>;
const AS_IN_CLASSROOMS: Factors = [1, 0.95, 0.9, 0.85, 0.75], AS_IN_MEETINGS: Factors = [1, 0.8, 0.75, 0.7, 0.6], NEVER_LESS: Factors = [1, 1, 1, 1, 1];
const inTeaching = { CLASSROOM: AS_IN_CLASSROOMS, OFFICE: [1, 0.9, 0.85, 0.8, 0.7], MEETING_ROOM: AS_IN_MEETINGS, CIRCULATION: [1, 0.6, 0.55, 0.5, 0.4], SANITARY: [1, 0.7, 0.65, 0.6, 0.5] } as const satisfies FactorsOfRooms;

/** ✅ No way to switch the lamps lowers them where people eat and cook (pp. 489 and 490). */
const IN_RESTAURANTS: FactorsOfRooms = { RESTAURANT: [1, 1, 1, 1, 1], KITCHEN: [1, 1, 1, 1, 1], SERVICE_ROOM: [1, 0.06, 0.05, 0.04, 0.02] };

const IN_SPORTS: FactorsOfRooms = { SPORTS_HALL: [1, 0.9, 0.85, 0.8, 0.7], CIRCULATION: [1, 0.8, 0.75, 0.7, 0.6], SANITARY: [1, 0.7, 0.65, 0.6, 0.5], SHOWERS: [1, 0.7, 0.65, 0.6, 0.5], SERVICE_ROOM: [1, 0.06, 0.05, 0.04, 0.02] };

const IN_SHOPS: FactorsOfRooms = { SANITARY: [1, 0.7, 0.65, 0.6, 0.5], SHOWERS: [1, 0.7, 0.65, 0.6, 0.5], LARGE_SALES_AREA: [1, 1, 1, 1, 1], SALES_AREA: [1, 1, 1, 1, 1], CIRCULATION: [1, 1, 1, 1, 1], SERVICE_ROOM: [1, 0.06, 0.05, 0.04, 0.02] };

const IN_INDUSTRY: FactorsOfRooms = { OFFICE: inTeaching.OFFICE, PRODUCTION_HALL: NEVER_LESS, CIRCULATION: AS_IN_MEETINGS, SANITARY: inTeaching.SANITARY, SHOWERS: inTeaching.SANITARY, SERVICE_ROOM: [1, 0.06, 0.05, 0.04, 0.02] };

const IN_HOTELS: FactorsOfRooms = { BEDROOM: [1, 0.6, 0.55, 0.5, 0.4], CIRCULATION: AS_IN_MEETINGS, SANITARY: inTeaching.SANITARY, SERVICE_ROOM: [1, 0.06, 0.05, 0.04, 0.02] };

/** ✅ Table 78 (pp. 488 to 491), rows of uses 3 to 7, 8 to 28, column C1 by Gest_ecl. */
const PRESENCE_FACTORS: Partial<Record<UsageType, FactorsOfRooms>> = {
  [UsageType.OFFICE]: { OFFICE: [1, 0.9, 0.85, 0.8, 0.7], MEETING_ROOM: [1, 0.7, 0.65, 0.6, 0.5], CIRCULATION: [1, 0.8, 0.75, 0.7, 0.6], SANITARY: [1, 0.7, 0.65, 0.6, 0.5] },
  // The edition of 2026 prints 0.60 for a switch in a rest room, less than for a switch with a clock. We follow the print from the day on which it holds (AMB-485, AMB-491).
  [UsageType.PRIMARY_EDUCATION]: { ...inTeaching, REST_ROOM: [1, 0.6, 0.75, 0.7, 0.6] },
  [UsageType.SECONDARY_EDUCATION_DAY]: { ...inTeaching, COMPUTER_ROOM: AS_IN_CLASSROOMS, MULTIPURPOSE_ROOM: AS_IN_MEETINGS, LIBRARY: AS_IN_MEETINGS, STAFF_ROOM: AS_IN_MEETINGS },
  [UsageType.HIGHER_EDUCATION]: { ...inTeaching, COMPUTER_ROOM: AS_IN_CLASSROOMS, LECTURE_HALL: AS_IN_MEETINGS, LIBRARY: AS_IN_MEETINGS },
  [UsageType.SPORTS_FACILITY]: IN_SPORTS, [UsageType.PRIVATE_SPORTS_FACILITY]: IN_SPORTS,
  [UsageType.SHOP]: IN_SHOPS,
  [UsageType.LIBRARY]: { CIRCULATION: AS_IN_MEETINGS, SANITARY: inTeaching.SANITARY, SERVICE_ROOM: [1, 0.06, 0.05, 0.04, 0.02], OFFICE: inTeaching.OFFICE, MEETING_ROOM: AS_IN_MEETINGS, LIBRARY: AS_IN_MEETINGS, MULTIPURPOSE_ROOM: AS_IN_MEETINGS },
  [UsageType.DAY_NURSERY]: { OFFICE: inTeaching.OFFICE, CIRCULATION: inTeaching.CIRCULATION, MEETING_ROOM: AS_IN_MEETINGS, PLAYROOM: AS_IN_CLASSROOMS, REST_ROOM: AS_IN_MEETINGS, SANITARY: inTeaching.SANITARY },
  [UsageType.CHANGING_ROOMS]: { SHOWERS: inTeaching.SANITARY, SANITARY: inTeaching.SANITARY, CIRCULATION: AS_IN_MEETINGS },
  [UsageType.HOTEL_DAY]: { OFFICE: AS_IN_MEETINGS, CIRCULATION: AS_IN_MEETINGS, SANITARY: inTeaching.SANITARY, BREAKFAST_ROOM: NEVER_LESS },
  [UsageType.LARGE_HOTEL_DAY]: { OFFICE: inTeaching.OFFICE, CIRCULATION: AS_IN_MEETINGS, SANITARY: inTeaching.SANITARY, BREAKFAST_ROOM: NEVER_LESS, MEETING_ROOM: AS_IN_MEETINGS, BAR: NEVER_LESS },
  [UsageType.HEALTH_DAY]: { MEETING_ROOM: [1, 0.7, 0.65, 0.6, 0.5], SHOWERS: inTeaching.SANITARY, SANITARY: inTeaching.SANITARY, CIRCULATION: NEVER_LESS, OFFICE: inTeaching.OFFICE, PRODUCTION_AREA: [1, 1, 0.95, 0.9, 0.8], WAITING_ROOM: NEVER_LESS },
  [UsageType.AIRPORT]: { PASSENGER_AREA: NEVER_LESS, CIRCULATION: [1, 1, 0.75, 0.7, 0.6], SHOP: NEVER_LESS, OFFICE: inTeaching.OFFICE, SANITARY: inTeaching.SANITARY, SECURITY_CHECK: NEVER_LESS },
  [UsageType.HOTEL_NIGHT]: IN_HOTELS, [UsageType.LARGE_HOTEL_NIGHT]: { ...IN_HOTELS, SANITARY: [1, 1, 0.95, 0.9, 0.8] },
  [UsageType.CARE_HOME]: { BEDROOM: NEVER_LESS, CIRCULATION: NEVER_LESS, SERVICE_ROOM: [1, 0.06, 0.05, 0.04, 0.02], SANITARY: inTeaching.SANITARY, COMMON_ROOM: AS_IN_MEETINGS, OFFICE: inTeaching.OFFICE },
  [UsageType.HEALTH_NIGHT]: { BEDROOM: NEVER_LESS, SHOWERS: inTeaching.SANITARY, SANITARY: inTeaching.SANITARY, CIRCULATION: NEVER_LESS, CARE_ROOM: NEVER_LESS, OFFICE: inTeaching.OFFICE, WAITING_ROOM: NEVER_LESS, PRODUCTION_AREA: [1, 1, 0.95, 0.9, 0.8] },
  [UsageType.INDUSTRY_THREE_SHIFTS]: IN_INDUSTRY, [UsageType.INDUSTRY_DAY]: IN_INDUSTRY,
  [UsageType.RESTAURANT_ALL_DAY]: IN_RESTAURANTS, [UsageType.RESTAURANT_ONE_MEAL]: IN_RESTAURANTS, [UsageType.RESTAURANT_TWO_MEALS_SEVEN_DAYS]: IN_RESTAURANTS, [UsageType.RESTAURANT_TWO_MEALS_SIX_DAYS]: IN_RESTAURANTS, [UsageType.SCHOOL_CANTEEN_ONE_MEAL]: IN_RESTAURANTS, [UsageType.SCHOOL_CANTEEN_THREE_MEALS]: IN_RESTAURANTS,
};

/** ✅ §7.1.3.2.3 (p. 481): an office with less than this may need lamps on the desks. W/m². */
const DESK_LAMP_LIMIT = 10;
/** ✅ §7.1.3.2.3 (p. 482): Eff_ecl_mob, W/m² of a desk lamp for each lux. */
const DESK_LAMP_WATTS_PER_LUX = 0.01;

/** ✅ §7.1.3.2.2 (p. 481): the least that counts in the sales areas of shops, whatever the project has. W/m². */
const LEAST_IN_SALES_AREAS = 4.5;

const isCode = (value: unknown): boolean => Number.isInteger(value) && Number(value) >= 0 && Number(value) <= 4;
const isAmount = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0;

/** @internal */
export const lampFactorsOf = (usage: UsageType, type: RoomLightingLocalType, edition?: AnnexEdition): Factors | undefined =>
  edition === 'BEFORE_MAY_2026' && usage === UsageType.PRIMARY_EDUCATION && type === 'REST_ROOM' ? AS_IN_MEETINGS : PRESENCE_FACTORS[usage]?.[type];

/** ✅ §7.1.3.2.3 (p. 481) adds lamps on the desks only where the building and the room are both offices. */
const hasDesks = (usage: UsageType, { type }: RoomLightingLocal) => usage === UsageType.OFFICE && type === 'OFFICE';

/**
 * ✅ P. 473: the lighting of the bedrooms of these uses is conventional for the Bbio and for the Cep. No page prints values for the Cep, so these are those of the
 * Bbio (§7.1.3.1, p. 481): 2 W/m² for each 100 of the 70 lux, a switch with a clock, and daylight controlled by hand (AMB-672). It does not name hospitals at night, whose bedrooms have the lamps of the project (AMB-674).
 */
const BEDROOM_LAMPS: OfficeLamps = { powerWPerM2: 1.4, controlPowerWPerM2: 0, presenceControl: 2, daylightControl: 1, separateDaylightControl: false };
export const hasConventionalLamps = (usage: UsageType, type: RoomLightingLocalType): boolean => type === 'BEDROOM' && (usage === UsageType.HOTEL_NIGHT || usage === UsageType.LARGE_HOTEL_NIGHT || usage === UsageType.CARE_HOME);

export function requireLamps(local: RoomLightingLocal, usage: UsageType, context: string): OfficeLamps {
  const where = `${context}, local '${local.id}'`, lamps = local.lamps;
  if (lampFactorsOf(usage, local.type) === undefined) throw new Error(`${where}: the installed lamps are not calculated for rooms of the type ${String(local.type)} in this use.`);
  if (hasConventionalLamps(usage, local.type)) {
    if (lamps !== undefined) throw new Error(`${where}: leave out the lamps of these bedrooms. The method fixes them (Annexe III p. 473).`);
    return BEDROOM_LAMPS;
  }
  if (lamps === undefined || lamps === null) throw new Error(`${where}: summer comfort and consumption need the installed lamps (Annexe III §7.1.3.2).`);
  if (!isAmount(lamps.powerWPerM2) || !isAmount(lamps.controlPowerWPerM2)) throw new Error(`${where}: lamps need a finite nonnegative power and control power in W/m².`);
  if (!isCode(lamps.presenceControl) || !isCode(lamps.daylightControl) || typeof lamps.separateDaylightControl !== 'boolean') {
    throw new Error(`${where}: lamps need presenceControl and daylightControl from 0 to 4, and separateDaylightControl.`);
  }
  if (hasDesks(usage, local) !== (lamps.desk !== undefined)) throw new Error(`${where}: rooms of the type OFFICE in offices, and only these, declare lamps.desk.`);
  if (lamps.desk !== undefined && (!isAmount(lamps.desk.illuminanceLux) || !isAmount(lamps.desk.wattsPerM2PerLux))) {
    throw new Error(`${where}: lamps.desk needs a finite nonnegative illuminanceLux and wattsPerM2PerLux.`);
  }
  return lamps;
}

/** Pecl_tot with the desk lamps that people add where the fixed lamps give too little light (p. 482). W/m². */
export function installedLampPower(lamps: OfficeLamps): number {
  const { powerWPerM2: power, desk } = lamps;
  if (desk === undefined || power >= DESK_LAMP_LIMIT || (power > 0 && power >= desk.illuminanceLux * desk.wattsPerM2PerLux)) return power;
  const given = power === 0 ? 0 : power / desk.wattsPerM2PerLux;
  return power + (desk.illuminanceLux - given) * DESK_LAMP_WATTS_PER_LUX;
}

/** Pecl_tot of a room: that of the project with the lamps on the desks, and at least 4.5 W/m² in the sales areas of a shop (AMB-664). */
export const lampPowerIn = ({ type }: RoomLightingLocal, lamps: OfficeLamps): number => type === 'SALES_AREA' || type === 'LARGE_SALES_AREA' ? Math.max(LEAST_IN_SALES_AREAS, lamps.powerWPerM2) : installedLampPower(lamps);

/** ✅ §7.1.3.2: a control without a detector or a light sensor uses no power of its own. */
const controlPower = (lamps: OfficeLamps): number => lamps.presenceControl <= 2 && lamps.daylightControl <= 1 ? 0 : lamps.controlPowerWPerM2;

/**
 * W per m² of the group in this hour, with the control included. Eq. 787 takes the larger of lamps and control.
 * A room of large volume has the daylight Einat(0) + Einat(1), and every other room Einat(2) (Eqs. 783 and 784, p. 483).
 * The printed division by 1000 is left out: the result is in Wh for one hour, so in W (AMB-385).
 */
export function installedLampsWPerM2(input: RoomLightingInput, usage: UsageType, daylightIn: { readonly large: number; readonly others: number }, lightingIndicator: number, context: string, hypothesis?: RoomDaylight): number {
  for (const einat of [daylightIn.large, daylightIn.others]) if (!isAmount(einat)) throw new Error(`${context}: Einat must be finite and nonnegative; received ${einat}.`);
  const rooms = roomsOf(usage, input.edition, context), factorOf = roomDaylightFactor(input, usage, hypothesis);
  return input.locals.reduce((sum, local) => {
    const lamps = requireLamps(local, usage, context), grad: GradEcl = lamps.daylightControl;
    const daylight = ctrlEclEinat(local.daylightAccessRatio, computeC2AePae({ einat: (isLargeRoom(local.type) ? daylightIn.large : daylightIn.others) * factorOf(local), ratioEclNat: local.daylightAccessRatio,
      frGradEcl: lamps.separateDaylightControl ? 2 : 1, c2: light => c2Generic(light, grad, rooms[local.type]!.eiRefLux) }));
    // A half hour with light uses half of it (AMB-664).
    const present = lightingIndicator * lampFactorsOf(usage, local.type, input.edition)![lamps.presenceControl];
    return sum + Math.max(lampPowerIn(local, lamps) * present * daylight, controlPower(lamps)) * local.areaRatio;
  }, 0);
}
