/** The uses that have rooms, an own timetable and the airflows of Tableau 56-1: offices, teaching and school canteens. Homes are not among them. */
import { UsageType } from '../building/types.js';
import { getBureauxThBCoolingSetpoint, getBureauxThBHeatingSetpoint } from '../thermal-model/bureaux-thb-setpoint.js';
import { BUREAUX_REFERENCE_WEEK_OCCUPIED_HOURS, BUREAUX_SETPOINTS, getBureauxInternalGainsPerM2, getBureauxLightingIndicator,
  getBureauxVentilationIndicator, getBureauxZoneOccupancy } from './bureaux-scenario.js';
import { USE_4, USE_5, USE_7, USE_26, USE_27 } from './teaching-timetables.js';
import { scenarioOf, type UseScenario } from './use-timetables.js';

/** Offices keep their own transcription, which rounds a few shares otherwise than the workbook (AMB-472). */
const offices: UseScenario = {
  occupiedHoursOfWeek: () => BUREAUX_REFERENCE_WEEK_OCCUPIED_HOURS,
  normalSetpoints: () => ({ heating: BUREAUX_SETPOINTS.heating.normal, cooling: BUREAUX_SETPOINTS.cooling.normal }),
  isOccupied: (day, hour) => getBureauxZoneOccupancy(day, hour),
  heatingSetpoint: (day, hour) => getBureauxThBHeatingSetpoint(day, hour),
  coolingSetpoint: (day, hour) => getBureauxThBCoolingSetpoint(day, hour),
  isVentilated: (day, hour) => getBureauxVentilationIndicator(day, hour),
  lighting: (day, hour) => getBureauxLightingIndicator(day, hour),
  gains: (day, hour) => getBureauxInternalGainsPerM2(day, hour)
};

const scenarios = {
  [UsageType.OFFICE]: offices,
  // No study has checked these two (AMB-471). In July and August only the people and equipment of their rooms are halved (AMB-480).
  [UsageType.PRIMARY_EDUCATION]: scenarioOf(USE_4),
  [UsageType.SECONDARY_EDUCATION_DAY]: scenarioOf(USE_5),
  [UsageType.HIGHER_EDUCATION]: scenarioOf(USE_7),
  // Nor these (AMB-483).
  [UsageType.SCHOOL_CANTEEN_ONE_MEAL]: scenarioOf(USE_26),
  [UsageType.SCHOOL_CANTEEN_THREE_MEALS]: scenarioOf(USE_27)
} as const satisfies Partial<Record<UsageType, UseScenario>>;

/** A use with rooms: not a home. */
export type UseWithRooms = keyof typeof scenarios;

export const hasRooms = (usage: UsageType): usage is UseWithRooms => Object.hasOwn(scenarios, usage);

export function useScenario(usage: UsageType): UseScenario {
  if (!hasRooms(usage)) throw new Error(`Usage ${String(usage)} has no timetable here. Its tables of Annexe III chapter 15 come first: do not borrow those of another use.`);
  return scenarios[usage];
}
