/** The uses that have rooms, an own timetable and the airflows of Tableau 56-1: offices, teaching, restaurants, school canteens, sports halls, shops, libraries, crèches, changing rooms, the day parts of hotels and health establishments, airports and industry. Homes are not among them. */
import { UsageType } from '../building/types.js';
import { getBureauxThBCoolingSetpoint, getBureauxThBHeatingSetpoint } from '../thermal-model/bureaux-thb-setpoint.js';
import { BUREAUX_HOT_WATER_LITRES_PER_M2_WEEK, BUREAUX_OCCUPANT_HEAT_W, BUREAUX_REFERENCE_WEEK_OCCUPIED_HOURS, BUREAUX_SETPOINTS, getBureauxHotWaterFactors, getBureauxInternalGainsPerM2, getBureauxLightingIndicator, getBureauxMovement, getBureauxSetpointScenario,
  getBureauxVentilationIndicator, getBureauxZoneOccupancy } from './bureaux-scenario.js';
import { USE_4, USE_5, USE_7, USE_13, USE_14, USE_15, USE_16, USE_25, USE_26, USE_27, USE_28, USE_17, USE_6, USE_12, USE_18, USE_10, USE_11, USE_21, USE_22, USE_23, USE_24, USE_8, USE_9, USE_19, USE_20 } from './teaching-timetables.js';
import { scenarioOf, type UseScenario } from './use-timetables.js';

/** Offices keep their own transcription, which rounds a few shares otherwise than the workbook (AMB-472). */
const offices: UseScenario = {
  occupiedHoursOfWeek: () => BUREAUX_REFERENCE_WEEK_OCCUPIED_HOURS,
  normalSetpoints: () => ({ heating: BUREAUX_SETPOINTS.heating.normal, cooling: BUREAUX_SETPOINTS.cooling.normal }),
  isOccupied: (day, hour) => getBureauxZoneOccupancy(day, hour),
  heatingSetpoint: (day, hour) => getBureauxThBHeatingSetpoint(day, hour),
  coolingSetpoint: (day, hour) => getBureauxThBCoolingSetpoint(day, hour),
  heatingState: (day, hour) => getBureauxSetpointScenario(day, hour),
  coolingState: (day, hour) => getBureauxSetpointScenario(day, hour),
  people: (day, hour) => getBureauxInternalGainsPerM2(day, hour).occupantsWPerM2 / BUREAUX_OCCUPANT_HEAT_W,
  movement: (day, hour) => getBureauxMovement(day, hour),
  isVentilated: (day, hour) => getBureauxVentilationIndicator(day, hour),
  lighting: (day, hour) => getBureauxLightingIndicator(day, hour),
  gains: (day, hour) => getBureauxInternalGainsPerM2(day, hour),
  hotWaterLitresPerM2AndWeek: BUREAUX_HOT_WATER_LITRES_PER_M2_WEEK,
  hotWaterFactors: getBureauxHotWaterFactors
};

const scenarios = {
  [UsageType.OFFICE]: offices,
  // No study has checked these two (AMB-471). In July and August only the people and equipment of their rooms are halved (AMB-480).
  [UsageType.PRIMARY_EDUCATION]: scenarioOf(USE_4),
  [UsageType.SECONDARY_EDUCATION_DAY]: scenarioOf(USE_5),
  [UsageType.HIGHER_EDUCATION]: scenarioOf(USE_7),
  // Nor these (AMB-483, AMB-500).
  [UsageType.SPORTS_FACILITY]: scenarioOf(USE_25),
  [UsageType.SCHOOL_CANTEEN_ONE_MEAL]: scenarioOf(USE_26),
  [UsageType.SCHOOL_CANTEEN_THREE_MEALS]: scenarioOf(USE_27),
  // Nor these (AMB-662).
  [UsageType.RESTAURANT_ALL_DAY]: scenarioOf(USE_13),
  [UsageType.RESTAURANT_ONE_MEAL]: scenarioOf(USE_14),
  [UsageType.RESTAURANT_TWO_MEALS_SEVEN_DAYS]: scenarioOf(USE_15),
  [UsageType.RESTAURANT_TWO_MEALS_SIX_DAYS]: scenarioOf(USE_16),
  [UsageType.PRIVATE_SPORTS_FACILITY]: scenarioOf(USE_28),
  // Nor these (AMB-664, AMB-666, AMB-668, AMB-670, AMB-672 and AMB-674).
  [UsageType.SHOP]: scenarioOf(USE_17),
  [UsageType.LIBRARY]: scenarioOf(USE_6),
  [UsageType.DAY_NURSERY]: scenarioOf(USE_12),
  [UsageType.CHANGING_ROOMS]: scenarioOf(USE_18),
  [UsageType.HOTEL_DAY]: scenarioOf(USE_10), [UsageType.LARGE_HOTEL_DAY]: scenarioOf(USE_11), [UsageType.HEALTH_DAY]: scenarioOf(USE_21), [UsageType.AIRPORT]: scenarioOf(USE_22),
  [UsageType.INDUSTRY_THREE_SHIFTS]: scenarioOf(USE_23), [UsageType.INDUSTRY_DAY]: scenarioOf(USE_24),
  [UsageType.HOTEL_NIGHT]: scenarioOf(USE_8), [UsageType.LARGE_HOTEL_NIGHT]: scenarioOf(USE_9), [UsageType.CARE_HOME]: scenarioOf(USE_19), [UsageType.HEALTH_NIGHT]: scenarioOf(USE_20)
} as const satisfies Partial<Record<UsageType, UseScenario>>;

/** The uses that have a DH here besides homes. */
export type UseWithSummer = UsageType.OFFICE | UsageType.PRIMARY_EDUCATION | UsageType.SECONDARY_EDUCATION_DAY | UsageType.HIGHER_EDUCATION
  | UsageType.SCHOOL_CANTEEN_ONE_MEAL | UsageType.SCHOOL_CANTEEN_THREE_MEALS | UsageType.SPORTS_FACILITY
  | UsageType.RESTAURANT_ALL_DAY | UsageType.RESTAURANT_ONE_MEAL | UsageType.RESTAURANT_TWO_MEALS_SEVEN_DAYS | UsageType.RESTAURANT_TWO_MEALS_SIX_DAYS | UsageType.PRIVATE_SPORTS_FACILITY | UsageType.SHOP
  | UsageType.LIBRARY | UsageType.DAY_NURSERY | UsageType.CHANGING_ROOMS | UsageType.HOTEL_DAY | UsageType.LARGE_HOTEL_DAY | UsageType.HEALTH_DAY | UsageType.AIRPORT | UsageType.INDUSTRY_THREE_SHIFTS | UsageType.INDUSTRY_DAY | UsageType.HOTEL_NIGHT | UsageType.LARGE_HOTEL_NIGHT | UsageType.CARE_HOME | UsageType.HEALTH_NIGHT;
const withSummer: ReadonlySet<UsageType> = new Set<UseWithSummer>([UsageType.OFFICE, UsageType.PRIMARY_EDUCATION, UsageType.SECONDARY_EDUCATION_DAY, UsageType.HIGHER_EDUCATION,
  UsageType.SCHOOL_CANTEEN_ONE_MEAL, UsageType.SCHOOL_CANTEEN_THREE_MEALS, UsageType.SPORTS_FACILITY,
  UsageType.RESTAURANT_ALL_DAY, UsageType.RESTAURANT_ONE_MEAL, UsageType.RESTAURANT_TWO_MEALS_SEVEN_DAYS, UsageType.RESTAURANT_TWO_MEALS_SIX_DAYS, UsageType.PRIVATE_SPORTS_FACILITY, UsageType.SHOP,
  UsageType.LIBRARY, UsageType.DAY_NURSERY, UsageType.CHANGING_ROOMS, UsageType.HOTEL_DAY, UsageType.LARGE_HOTEL_DAY, UsageType.HEALTH_DAY, UsageType.AIRPORT, UsageType.INDUSTRY_THREE_SHIFTS, UsageType.INDUSTRY_DAY, UsageType.HOTEL_NIGHT, UsageType.LARGE_HOTEL_NIGHT, UsageType.CARE_HOME, UsageType.HEALTH_NIGHT]);
export const hasSummer = (usage: UsageType): usage is UseWithSummer => withSummer.has(usage);
export const isHome = (usage: UsageType): usage is UsageType.SINGLE_FAMILY_HOUSE | UsageType.COLLECTIVE_HOUSING => usage === UsageType.SINGLE_FAMILY_HOUSE || usage === UsageType.COLLECTIVE_HOUSING;

/** A use with rooms: not a home. */
export type UseWithRooms = keyof typeof scenarios;

export const hasRooms = (usage: UsageType): usage is UseWithRooms => Object.hasOwn(scenarios, usage);

export function useScenario(usage: UsageType): UseScenario {
  if (!hasRooms(usage)) throw new Error(`Usage ${String(usage)} has no timetable here. Its tables of Annexe III chapter 15 come first: do not borrow those of another use.`);
  return scenarios[usage];
}
