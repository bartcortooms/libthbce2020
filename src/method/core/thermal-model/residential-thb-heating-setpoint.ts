/**
 * Residential Th-B heating and cooling targets selected from the
 * conventional scenario.
 *
 * REQ-004 / REQ-012: Annexe III §2.1.1.3 supplies 19/16 °C heating and
 * 26/30 °C cooling setpoints (confort / réduit). Equation 30 (§4.1.3.6.1)
 * selects the reduced value whenever the ch. 15 weekly scenario is 0
 * (« réduc de moins de 48 h »: weekday daytime absence, Figure 1) or the
 * annual scenario is −1 (« réduction de plus de 48 h »: days 358–364).
 * §8.1.3.3.2 Eq. 802 then sets θic to that hour's θich / θifr, so the Th-B
 * need is evaluated against the reduced target in reduced hours.
 */

import { getResidentialSetpointScenario } from '../internal-gains/schedule-matrices.js';
import { RESIDENTIAL_SETPOINTS } from '../../utils/residential-setpoints.js';
import type { Celsius } from '../../utils/units.js';

/**
 * Both arguments are the LEGAL-time scenario coordinate of
 * `scenarioTime(iteration)` (§4.1.3.1 / REQ-037): legal day 1 … 366 (366 is
 * the trailing hour of iteration 8759) and legal start hour 0 … 23.
 */
function requireConventionalHour(dayOfYear: number, hourOfDay: number, what: string): void {
  if (!Number.isInteger(dayOfYear) || dayOfYear < 1 || dayOfYear > 366) {
    throw new RangeError(
      `Residential Th-B ${what} setpoint requires an integer legal day from 1 to 366; received ${String(dayOfYear)}.`
    );
  }
  if (!Number.isInteger(hourOfDay) || hourOfDay < 0 || hourOfDay > 23) {
    throw new RangeError(
      `Residential Th-B ${what} setpoint requires an integer legal hour of day from 0 to 23; received ${String(hourOfDay)}.`
    );
  }
}

/** θich(h) per Eq. 30: 19 °C normal, 16 °C réduit court (< 48 h) or long. */
export function getResidentialThBHeatingSetpoint(dayOfYear: number, hourOfDay: number): Celsius {
  requireConventionalHour(dayOfYear, hourOfDay, 'heating');
  switch (getResidentialSetpointScenario(dayOfYear, hourOfDay)) {
    case 1:
      return RESIDENTIAL_SETPOINTS.heating.comfort;
    case 0:
      return RESIDENTIAL_SETPOINTS.heating.reducedShort;
    case -1:
      return RESIDENTIAL_SETPOINTS.heating.reducedLong;
  }
}

/** θifr(h) per Eq. 30: 26 °C normal, 30 °C réduit court (< 48 h) or long. */
export function getResidentialThBCoolingSetpoint(dayOfYear: number, hourOfDay: number): Celsius {
  requireConventionalHour(dayOfYear, hourOfDay, 'cooling');
  switch (getResidentialSetpointScenario(dayOfYear, hourOfDay)) {
    case 1:
      return RESIDENTIAL_SETPOINTS.cooling.comfort;
    case 0:
      return RESIDENTIAL_SETPOINTS.cooling.reducedShort;
    case -1:
      return RESIDENTIAL_SETPOINTS.cooling.reducedLong;
  }
}
