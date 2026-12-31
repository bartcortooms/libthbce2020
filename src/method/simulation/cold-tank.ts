import { recordDiagnostic } from '../validation/invariants/invariant-violation-log.js';

/** P. 1162: hours in a row below the set temperature before the method gives its message. */
const LONGEST_COLD_HOURS = 168;
/** The mark of a tank that was once too cold for too long. It stays until the end of the year. */
export const coldAlert = (before: { readonly setpointAlert?: true }, belowSetpointHours: number): { readonly setpointAlert?: true } =>
  before.setpointAlert || belowSetpointHours > LONGEST_COLD_HOURS ? { setpointAlert: true } : {};

/**
 * ✅ §9.14.3.2.4 and Eq. 1959, p. 1162: the message of the method, which the results carry (AMB-290). It comes once for each such period.
 * `tank` begins the sentence. `belowSetpointHours` counts the hours in a row in which the tank ended below its set temperature.
 */
export function reportColdTank(tank: string, belowSetpointHours: number, setTemperature = '55 °C'): void {
  if (belowSetpointHours === LONGEST_COLD_HOURS + 1) recordDiagnostic('warn', `${tank} stayed below ${setTemperature} for more than 168 hours in a row. The method gives an error message then: the tank can be too small for the homes, or its heaters may not run at the right hours (Annexe III Eq. 1959, AMB-290).`);
}
