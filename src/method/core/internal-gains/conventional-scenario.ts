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
  getBureauxThBCoolingSetpoint,
  getBureauxThBHeatingSetpoint,
} from '../thermal-model/bureaux-thb-setpoint.js';
import {
  getResidentialThBCoolingSetpoint,
  getResidentialThBHeatingSetpoint,
} from '../thermal-model/residential-thb-heating-setpoint.js';
import { RESIDENTIAL_SETPOINTS } from '../../utils/residential-setpoints.js';
import type { Celsius } from '../../utils/units.js';
import {
  BUREAUX_REFERENCE_WEEK_OCCUPIED_HOURS,
  BUREAUX_SETPOINTS,
  getBureauxLightingIndicator,
  getBureauxVentilationIndicator,
  getBureauxZoneOccupancy,
} from './bureaux-scenario.js';
import { getResidentialZoneOccupancy, isVacationDay, RESIDENTIAL_ZONE_OCCUPANCY_MATRIX } from './schedule-matrices.js';

/** Usages whose ch. 15 conventional scenario is transcribed for Th-B. */
export type ConventionalScenarioUsage =
  | UsageType.SINGLE_FAMILY_HOUSE
  | UsageType.COLLECTIVE_HOUSING
  | UsageType.OFFICE;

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
  switch (usage) {
    case UsageType.SINGLE_FAMILY_HOUSE:
    case UsageType.COLLECTIVE_HOUSING:
    case UsageType.OFFICE:
      return usage;
    default:
      throw new Error(
        `${context}: no Th-B conventional scenario is transcribed for usage ${String(usage)}. ` +
          'Annexe III ch. 15 tabulates one scenario family per Tableau 4 usage; only the ' +
          'habitation family (1, 2) and Bureaux (3) are implemented. Transcribe the usage’s ' +
          'ch. 15 tables (REQ-039 pattern) before simulating it — do not borrow another family.'
      );
  }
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
  return usage === UsageType.OFFICE
    ? getBureauxZoneOccupancy(dayOfYear, hourOfDay)
    : getResidentialZoneOccupancy(dayOfYear, hourOfDay);
}

/**
 * i_occ_gpm for shutters and blinds (Annexe III §4.1.3.6.12, Eqs. 50 to 53, p. 62): 1 somebody is there, 0 out during the day, −1 away
 * for the night or on holiday. Eq. 52 gives 0 to an absence from hour 7 or later until hour 22 or earlier of one day, with people before
 * and after it. A home has one on weekdays. An office has none: it is empty from the evening to the morning and at weekends (AMB-360).
 */
export function occupancyForShutters(usage: UsageType, dayOfYear: number, hourOfDay: number): -1 | 0 | 1 {
  const known = requireConventionalScenarioUsage(usage, 'Shutters and blinds');
  if (isZoneOccupiedForUsage(known, dayOfYear, hourOfDay)) return 1;
  return known === UsageType.OFFICE || isVacationDay(dayOfYear) ? -1 : 0;
}

/**
 * Nb_h_occ_ref (§4.6 Eq. 66): zone-occupied hours of the conventional
 * reference week — 132 h for the habitation family (4 × 16 + 20 + 2 × 24),
 * 50 h for Bureaux (5 × 10).
 */
export function referenceWeekOccupiedHours(usage: ConventionalScenarioUsage): number {
  if (usage === UsageType.OFFICE) return BUREAUX_REFERENCE_WEEK_OCCUPIED_HOURS;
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
  return usage === UsageType.OFFICE
    ? getBureauxThBHeatingSetpoint(dayOfYear, hourOfDay)
    : getResidentialThBHeatingSetpoint(dayOfYear, hourOfDay);
}

/** θifr(h) per Eq. 30 for a transcribed usage. */
export function getThBCoolingSetpointForUsage(
  usage: ConventionalScenarioUsage,
  dayOfYear: number,
  hourOfDay: number
): Celsius {
  return usage === UsageType.OFFICE
    ? getBureauxThBCoolingSetpoint(dayOfYear, hourOfDay)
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
  return usage === UsageType.OFFICE
    ? { heating: BUREAUX_SETPOINTS.heating.normal, cooling: BUREAUX_SETPOINTS.cooling.normal }
    : { heating: RESIDENTIAL_SETPOINTS.heating.comfort, cooling: RESIDENTIAL_SETPOINTS.cooling.comfort };
}

/**
 * Ventilation indicator I_vent (Eq. 45) — only defined here for Bureaux,
 * whose §6.2.3.1.3 Bbio flows are selected hourly by it (Eqs 400–402).
 * The residential Bbio flows are the Dugd-weighted g,s scalar (REQ-017)
 * and do not consume I_vent.
 */
export function getBureauxIvent(dayOfYear: number, hourOfDay: number): boolean {
  return getBureauxVentilationIndicator(dayOfYear, hourOfDay);
}

/** Lighting indicator I_ecl (Eq. 54) for Bureaux (§7.1.3.6.2 CTRLecl_occ gate). */
export function getBureauxIecl(dayOfYear: number, hourOfDay: number): 0 | 1 {
  return getBureauxLightingIndicator(dayOfYear, hourOfDay);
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
