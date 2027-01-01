import { recordDiagnostic } from '../validation/invariants/invariant-violation-log.js';

/** P. 393: the warmest air that a coil can blow, °C. */
const WARMEST_C = 60;
/** P. 394: how much warmer than its water a cold coil is, K (Eq. 604). */
const COIL_ABOVE_WATER_K = 2;
/** Pp. 393 and 394: hours in a row beyond a limit before the method gives its message. */
const LONGEST_HOURS = 6;
/** One side of a unit whose coil had to go beyond its limit for more than six hours in a row. */
export interface BeyondLimit { readonly limitC: number; /** All such hours of the year. */ readonly hours: number; readonly longestInARow: number }
export interface SuppliedAirBeyondLimits { readonly warm?: BeyondLimit; readonly cold?: BeyondLimit }

/**
 * ✅ Eqs. 597 and 605, pp. 393 and 394: the message of the method for a unit that is too small for the rooms, which the results carry (AMB-658).
 * It comes once for each such period, and the year goes on. An hour in which the coil does not work ends the row.
 */
export function watchSuppliedAir(coilWaterC: number | undefined) {
  const side = (limitC: number, message: string) => {
    let hours = 0, row = 0, longestInARow = 0;
    return { count(isBeyond: boolean) {
      row = isBeyond ? row + 1 : 0;
      if (isBeyond) hours++;
      longestInARow = Math.max(longestInARow, row);
      if (row === LONGEST_HOURS + 1) recordDiagnostic('warn', message);
    }, get found(): BeyondLimit | undefined { return longestInARow > LONGEST_HOURS ? { limitC, hours, longestInARow } : undefined; } };
  };
  const coldestC = coilWaterC === undefined ? -Infinity : coilWaterC + COIL_ABOVE_WATER_K, words = 'for more than 6 hours in a row. The method gives an error message then: its airflow or its coil can be too small for the rooms';
  const warm = side(WARMEST_C, `The ventilation unit had to blow air above ${WARMEST_C} °C ${words} (Annexe III Eq. 597, AMB-658).`), cold = side(coldestC, `The ventilation unit had to blow air colder than its coil, at ${coldestC} °C, ${words} (Annexe III Eq. 605, AMB-658).`);
  return { count(hour: { readonly warmAirC?: number; readonly coldAirC?: number } | undefined) {
    warm.count(hour?.warmAirC !== undefined && hour.warmAirC > WARMEST_C);
    cold.count(hour?.coldAirC !== undefined && hour.coldAirC < coldestC);
  },
  /** Undefined when neither side gave the message. */
  get found(): SuppliedAirBeyondLimits | undefined { return warm.found || cold.found ? { ...(warm.found && { warm: warm.found }), ...(cold.found && { cold: cold.found }) } : undefined; } };
}
