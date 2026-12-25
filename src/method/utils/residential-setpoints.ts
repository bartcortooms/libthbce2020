/**
 * Residential temperature setpoints per REQ-004
 * @source Annexe III, Section 2.1.1.3 (cooling). Section 8.31.3 takes the same values for cooling with the ground (AMB-138)
 */

import { celsius, type Celsius } from './units.js';

/**
 * Temperature setpoints for residential buildings
 * REQ-004: Conventional setpoints from regulatory tables
 * AMB-008: 26°C for cooling in homes, not the 28°C that p. 978 recalls
 */
export const RESIDENTIAL_SETPOINTS = {
  heating: {
    /** Heating comfort setpoint - REQ-004 */
    comfort: celsius(19),
    /** Heating reduced setpoint (<48h) - REQ-004 */
    reducedShort: celsius(16),
    /** Heating reduced setpoint (>48h) - REQ-004 */
    reducedLong: celsius(16),
  },
  cooling: {
    /** Standard AC comfort setpoint - REQ-004, AMB-008 */
    comfort: celsius(26),
    /** Cooling reduced setpoint (<48h) - REQ-004 */
    reducedShort: celsius(30),
    /** Cooling reduced setpoint (>48h) - REQ-004 */
    reducedLong: celsius(30),
  },
} as const;

/**
 * Gets the normal (comfort) constant for Bbio calculations.
 * Eq. 30 hourly normal/reduced selection belongs to the conventional-scenario
 * selectors; this helper does not replace their 26/30 °C cooling targets.
 * @param mode - 'heating' or 'cooling'
 * @returns The normal comfort constant
 */
export function getBbioSetpoint(mode: 'heating' | 'cooling'): Celsius {
  if (mode === 'heating') {
    return RESIDENTIAL_SETPOINTS.heating.comfort;
  }
  // AMB-008: normal cooling is 26°C.
  return RESIDENTIAL_SETPOINTS.cooling.comfort;
}
