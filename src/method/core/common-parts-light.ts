// The light of halls and stairs in a block of flats (§7.2, Eqs. 791–794, pp. 502–503). See AMB-182.
import { conventionalMonthWeek, scenarioTime } from './calendar/conventional-calendar.js'

/** @source ✅ Eq. 791 and Table 80: W for each m² of reference area. */
const POWER_W_PER_M2 = 2.19
/** @source ✅ Official scenarios workbook, sheet LC, rows 13–17: how much people move about on weekdays, by legal hour. */
const WEEKDAY = [0, 0, 0, 0, 0, 0, 0, 0.3, 0.1, 0.05, 0.05, 0.1, 0.15, 0.05, 0.05, 0.05, 0.1, 0.2, 0.1, 0.05, 0.05, 0.05, 0, 0]
/** @source ✅ Official scenarios workbook, sheet LC, rows 18–19: the same on Saturday and Sunday. */
const WEEKEND = [0, 0, 0, 0, 0, 0, 0, 0.2, 0.2, 0.1, 0.1, 0.1, 0.15, 0.05, 0.05, 0.05, 0.1, 0.1, 0.1, 0.1, 0.05, 0.05, 0, 0]

/** @source ✅ Sheet LC, rows 23–27: every week counts in full but the last one of December. */
function weekCounts(dayOfYear: number): boolean {
  const week = conventionalMonthWeek(dayOfYear)
  return week === undefined || week.month !== 12 || week.weekOfMonth !== 4
}

/** Eq. 31, Uk: how much people of flats move about in one hour of the UTC year. The lifts follow it too (§10.1). */
export function movementOfOccupants(iteration: number): number {
  const { dayOfYear, dayOfWeek, hourOfDay } = scenarioTime(iteration)
  return weekCounts(dayOfYear) ? (dayOfWeek < 5 ? WEEKDAY : WEEKEND)[hourOfDay]! : 0
}

/** Eqs. 792 and 793. Wh in one hour of the UTC year for flats with this reference area. */
export function commonPartsLight(referenceAreaM2: number, iteration: number): number {
  return POWER_W_PER_M2 * referenceAreaM2 * movementOfOccupants(iteration)
}
