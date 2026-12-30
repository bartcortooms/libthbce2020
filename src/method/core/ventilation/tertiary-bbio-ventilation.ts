/** The conventional ventilation of a group that is not a home, in Bbio. */
import { UsageType } from '../building/types.js';
import { getBureauxVentilationIndicator } from '../internal-gains/bureaux-scenario.js';
import { cubicMetersPerHour } from '../../utils/units.js';
import { getTertiaryConventionalFlows } from './conventional-ventilation-flows.js';
import type { ResidentialBbioVentilationFlows } from './types.js';

/**
 * ✅ Annexe III §6.2.3.1.3 Eqs 399 and 402 in occupied hours and Eqs 405 and 408 in the others, chosen by Ivent (§4.1.3.6.7 Eq. 45). As much is
 * blown in as drawn out (Annexe II §5.2.1). Each group has its own terminals, so the least flow of 60 m³/h holds for each. The area is the
 * reference surface of the group.
 */
export function officeBbioVentilationFlows(groupId: string, referenceAreaM2: number, dayOfYear: number, hourOfDay: number): ResidentialBbioVentilationFlows {
  const { qMaxOccupied, qMinUnoccupied } = getTertiaryConventionalFlows('office', referenceAreaM2);
  const flow = cubicMetersPerHour(getBureauxVentilationIndicator(dayOfYear, hourOfDay) ? qMaxOccupied : qMinUnoccupied);
  return { systemId: 'conventional-bureaux-th-b', groupId, supply: flow, extract: flow };
}

/** Whether the Bbio of a zone of this use has the ventilation above, and so none of a dwelling. */
export const hasOfficeBbioVentilation = (usage: UsageType): boolean => usage === UsageType.OFFICE;
