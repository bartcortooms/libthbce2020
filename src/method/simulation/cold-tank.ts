import { recordDiagnostic } from '../validation/invariants/invariant-violation-log.js';

/**
 * ✅ §9.14.3.2.4 and Eq. 1959, p. 1162: the message of the method, which the results carry (AMB-290). It comes once for each such period.
 * `tank` begins the sentence. `belowSetpointHours` counts the hours in a row in which the tank ended below 55 °C.
 */
export function reportColdTank(tank: string, belowSetpointHours: number): void {
  if (belowSetpointHours === 169) recordDiagnostic('warn', `${tank} stayed below 55 °C for more than 168 hours in a row. The method gives an error message then: the tank can be too small for the homes, or its heaters may not run at the right hours (Annexe III Eq. 1959, AMB-290).`);
}
