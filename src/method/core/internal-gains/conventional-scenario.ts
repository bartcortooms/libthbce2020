/**
 * Usage dispatch for the Th-B conventional scenarios (Annexe III ch. 15).
 *
 * Two usage families are transcribed: the habitation family (maison
 * individuelle et accolée, logement collectif — one shared scenario, ch. 15
 * « ZONE - idem que pour les maisons individuelles ») and Bureaux (usage 3,
 * REQ-039). Primary and secondary education (Table 4 usages 4 and 5) require
 * separate ch. 15 schedules and are unsupported.
 *
 * All hourly functions take the LEGAL-time scenario coordinate of
 * `scenarioTime(iteration)` (§4.1.3.1 / REQ-037).
 */

import { UsageType } from '../building/types.js';
import {
  getResidentialThBCoolingSetpoint,
  getResidentialThBHeatingSetpoint,
} from '../thermal-model/residential-thb-heating-setpoint.js';
import { RESIDENTIAL_SETPOINTS } from '../../utils/residential-setpoints.js';
import type { Celsius } from '../../utils/units.js';
import { hasRooms, useScenario, type UseWithRooms } from './use-scenarios.js';
import { getResidentialZoneOccupancy, isVacationDay, RESIDENTIAL_ZONE_OCCUPANCY_MATRIX } from './schedule-matrices.js';

/** Usages whose ch. 15 conventional scenario is transcribed for Th-B. */
export type ConventionalScenarioUsage =
  | UsageType.SINGLE_FAMILY_HOUSE
  | UsageType.COLLECTIVE_HOUSING
  | UseWithRooms;

export function isResidentialUsage(usage: UsageType): boolean {
  return usage === UsageType.SINGLE_FAMILY_HOUSE || usage === UsageType.COLLECTIVE_HOUSING;
}

/**
 * Narrow a zone usage to a transcribed scenario family or fail fast.
 *
 * @param context caller-supplied location for the error message (zone id …)
 */
export function requireConventionalScenarioUsage(
  usage: UsageType,
  context: string
): ConventionalScenarioUsage {
  if (usage === UsageType.SINGLE_FAMILY_HOUSE || usage === UsageType.COLLECTIVE_HOUSING || hasRooms(usage)) return usage;
  throw new Error(
    `${context}: no Th-B conventional scenario is transcribed for usage ${String(usage)}. ` +
      'Annexe III ch. 15 tabulates one scenario family per Tableau 4 usage. Transcribe the usage’s ' +
      'ch. 15 tables (tools/timetables.py) before simulating it: do not borrow another family.'
  );
}

/**
 * Zone occupancy indicator Iocc_zone (Eq. 49) for a transcribed usage.
 * Control consumers (natural-ventilation iocc, §4.6 season authorization,
 * Nb_h_occ_ref) MUST use this — never the Eq. 37/38 effective gain factor.
 */
export function isZoneOccupiedForUsage(
  usage: ConventionalScenarioUsage,
  dayOfYear: number,
  hourOfDay: number
): boolean {
  return hasRooms(usage)
    ? useScenario(usage).isOccupied(dayOfYear, hourOfDay)
    : getResidentialZoneOccupancy(dayOfYear, hourOfDay);
}

/**
 * i_occ_gpm for shutters and blinds (Annexe III §4.1.3.6.12, Eqs. 50 to 53, p. 62): 1 somebody is there, 0 out during the day, −1 away
 * for the night or on holiday. Eq. 52 gives 0 to an absence from hour 7 or later until hour 22 or earlier of one day, with people before
 * and after it. A home has one on weekdays, and a canteen with three meals from 15 to 16 h (AMB-483). Offices, teaching, sports halls and the other canteen
 * have none: once empty, they stay so until the next morning at least (AMB-360).
 */
export function occupancyForShutters(usage: UsageType, dayOfYear: number, hourOfDay: number): -1 | 0 | 1 {
  let year = shutterTimetables.get(usage);
  if (year === undefined) shutterTimetables.set(usage, year = []);
  return year[24 * dayOfYear + hourOfDay] ??= readOccupancyForShutters(usage, dayOfYear, hourOfDay);
}
/** Each use has one timetable for every building, so each hour of it is looked up once. */
const shutterTimetables = new Map<UsageType, (-1 | 0 | 1)[]>();

function readOccupancyForShutters(usage: UsageType, dayOfYear: number, hourOfDay: number): -1 | 0 | 1 {
  const known = requireConventionalScenarioUsage(usage, 'Shutters and blinds');
  if (isZoneOccupiedForUsage(known, dayOfYear, hourOfDay)) return 1;
  if (!hasRooms(known)) return isVacationDay(dayOfYear) ? -1 : 0;
  const people = (hours: readonly number[]) => hours.some(hour => isZoneOccupiedForUsage(known, dayOfYear, hour));
  const hours = Array.from({ length: 24 }, (_, hour) => hour);
  // The text counts from 1: its hours 7 to 22 are 6 to 21 here. The hour before may be 5, and the one after 22.
  return hourOfDay >= 6 && hourOfDay <= 21 && people(hours.slice(5, hourOfDay)) && people(hours.slice(hourOfDay + 1, 23)) ? 0 : -1;
}

/**
 * Nb_h_occ_ref (§4.6 Eq. 66): zone-occupied hours of the conventional
 * reference week — 132 h for the habitation family (4 × 16 + 20 + 2 × 24),
 * 50 h for Bureaux (5 × 10).
 */
export function referenceWeekOccupiedHours(usage: ConventionalScenarioUsage): number {
  if (hasRooms(usage)) return useScenario(usage).occupiedHoursOfWeek();
  let hours = 0;
  for (const row of RESIDENTIAL_ZONE_OCCUPANCY_MATRIX) {
    for (const cell of row) hours += cell;
  }
  return hours;
}

/** θich(h) per Eq. 30 for a transcribed usage (REQ-004/REQ-012 residential, REQ-039 Bureaux). */
export function getThBHeatingSetpointForUsage(
  usage: ConventionalScenarioUsage,
  dayOfYear: number,
  hourOfDay: number
): Celsius {
  return hasRooms(usage)
    ? useScenario(usage).heatingSetpoint(dayOfYear, hourOfDay)
    : getResidentialThBHeatingSetpoint(dayOfYear, hourOfDay);
}

/** θifr(h) per Eq. 30 for a transcribed usage. */
export function getThBCoolingSetpointForUsage(
  usage: ConventionalScenarioUsage,
  dayOfYear: number,
  hourOfDay: number
): Celsius {
  return hasRooms(usage)
    ? useScenario(usage).coolingSetpoint(dayOfYear, hourOfDay)
    : getResidentialThBCoolingSetpoint(dayOfYear, hourOfDay);
}

/**
 * Normal (occupied) heating and cooling targets used by the §4.6 season
 * authorization sheet (Eq. 60/61 discomfort thresholds, REQ-026):
 * habitation 19 / 26 °C (REQ-004/REQ-012, AMB-008 standard cooling),
 * Bureaux 19 / 26 °C (REQ-039 « normal » row). Routed by usage so a change
 * to one family's constants can never silently apply to the other.
 */
export function getThBSeasonSetpointsForUsage(usage: ConventionalScenarioUsage): {
  heating: Celsius;
  cooling: Celsius;
} {
  return hasRooms(usage)
    ? useScenario(usage).normalSetpoints()
    : { heating: RESIDENTIAL_SETPOINTS.heating.comfort, cooling: RESIDENTIAL_SETPOINTS.cooling.comfort };
}

/**
 * The single scenario usage of a building's zones. Th-B is a single-usage
 * boundary (Annexe III §1.3.2 / AMB-029: mixed use is not assimilated);
 * distinct zone usages fail fast with the offending zones listed.
 */
export function resolveBuildingScenarioUsage(
  zones: ReadonlyArray<{ id: string; usage: UsageType }>
): ConventionalScenarioUsage {
  if (zones.length === 0) {
    throw new Error('Cannot resolve a conventional scenario usage: the building has no zones.');
  }
  const usages = new Set(zones.map((zone) => zone.usage));
  if (usages.size > 1) {
    const rendered = zones.map((zone) => `${zone.id}=${String(zone.usage)}`).join(', ');
    throw new Error(
      `Mixed-use conventional scenarios are not supported: distinct zone usages are ${rendered}. ` +
        'The §4.6 season authorization and the ch. 15 scenario selection need one usage family per building.'
    );
  }
  return requireConventionalScenarioUsage(zones[0].usage, `Zone '${zones[0].id}'`);
}
