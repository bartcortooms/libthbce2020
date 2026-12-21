/**
 * Residential temperature setpoints per REQ-004
 * @source Annexe III, Section 2.1.1.3 (standard AC) and Section 8.31.3 (geocooling)
 */

import { celsius, type Celsius } from './units.js';

/**
 * Temperature setpoints for residential buildings
 * REQ-004: Conventional setpoints from regulatory tables
 * AMB-008: Clarification on cooling setpoints (26°C for standard AC, 28°C for geocooling)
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
  geocooling: {
    /** Geocooling activation threshold - REQ-004, AMB-008
     * @source Annexe III, Section 8.31.3.2.3
     */
    comfort: celsius(28),
  },
} as const;

/**
 * Gets the cooling comfort setpoint based on system type
 * @param systemType - 'standard' for conventional AC, 'geocooling' for passive cooling
 * @returns The appropriate cooling setpoint in Celsius
 */
export function getCoolingComfortSetpoint(
  systemType: 'standard' | 'geocooling' = 'standard'
): Celsius {
  if (systemType === 'geocooling') {
    return RESIDENTIAL_SETPOINTS.geocooling.comfort;
  }
  return RESIDENTIAL_SETPOINTS.cooling.comfort;
}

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
  // AMB-008: ordinary normal cooling is 26°C, independently of geocooling.
  return RESIDENTIAL_SETPOINTS.cooling.comfort;
}

/**
 * Gets a system-specific comfort constant, without selecting an hourly
 * occupation/absence/restart state or establishing a supported Cep/DH route.
 * @param mode - 'heating' or 'cooling'
 * @param systemType - The actual cooling system type installed
 * @returns The system-specific comfort constant
 */
export function getOperationalSetpoint(
  mode: 'heating' | 'cooling',
  systemType: 'standard' | 'geocooling' = 'standard'
): Celsius {
  if (mode === 'heating') {
    return RESIDENTIAL_SETPOINTS.heating.comfort;
  }
  return getCoolingComfortSetpoint(systemType);
}
