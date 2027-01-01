/** The conventional ventilation of a group that is not a home, in Bbio. */
import { UsageType } from '../building/types.js';
import { useScenario, type UseWithRooms } from '../internal-gains/use-scenarios.js';
import { cubicMetersPerHour } from '../../utils/units.js';
import { getTertiaryConventionalFlows, type TertiaryVentilationUsage } from './conventional-ventilation-flows.js';
import type { ResidentialBbioVentilationFlows } from './types.js';

const rowOfTable: Record<UseWithRooms, TertiaryVentilationUsage> = {
  [UsageType.OFFICE]: 'office', [UsageType.PRIMARY_EDUCATION]: 'primary_education', [UsageType.SECONDARY_EDUCATION_DAY]: 'secondary_education',
  [UsageType.HIGHER_EDUCATION]: 'higher_education', [UsageType.SCHOOL_CANTEEN_ONE_MEAL]: 'school_canteen', [UsageType.SCHOOL_CANTEEN_THREE_MEALS]: 'school_canteen', [UsageType.SPORTS_FACILITY]: 'sports_facility',
  [UsageType.RESTAURANT_ALL_DAY]: 'restaurant', [UsageType.RESTAURANT_ONE_MEAL]: 'restaurant', [UsageType.RESTAURANT_TWO_MEALS_SEVEN_DAYS]: 'restaurant', [UsageType.RESTAURANT_TWO_MEALS_SIX_DAYS]: 'restaurant', [UsageType.PRIVATE_SPORTS_FACILITY]: 'sports_facility', [UsageType.SHOP]: 'shop', [UsageType.LIBRARY]: 'library', [UsageType.DAY_NURSERY]: 'day_nursery', [UsageType.CHANGING_ROOMS]: 'changing_rooms',
  [UsageType.HOTEL_DAY]: 'hotel_day', [UsageType.LARGE_HOTEL_DAY]: 'large_hotel_day', [UsageType.HEALTH_DAY]: 'health_day', [UsageType.AIRPORT]: 'airport',
  [UsageType.INDUSTRY_THREE_SHIFTS]: 'industry', [UsageType.INDUSTRY_DAY]: 'industry',
  [UsageType.HOTEL_NIGHT]: 'hotel_night', [UsageType.LARGE_HOTEL_NIGHT]: 'large_hotel_night', [UsageType.CARE_HOME]: 'care_home', [UsageType.HEALTH_NIGHT]: 'health_night'
};

/**
 * ✅ Annexe III §6.2.3.1.3 Eqs 399 and 402 in occupied hours and Eqs 405 and 408 in the others, chosen by Ivent (§4.1.3.6.7 Eq. 45). As much is
 * blown in as drawn out (Annexe II §5.2.1). Each group has its own terminals, so the least flow of 60 m³/h holds for each. The area is the
 * reference surface of the group (AMB-019).
 */
export function bbioVentilationFlowsWithRooms(usage: UseWithRooms, groupId: string, referenceAreaM2: number, dayOfYear: number, hourOfDay: number): ResidentialBbioVentilationFlows {
  const { qMaxOccupied, qMinUnoccupied } = getTertiaryConventionalFlows(rowOfTable[usage], referenceAreaM2);
  const flow = cubicMetersPerHour(useScenario(usage).isVentilated(dayOfYear, hourOfDay) ? qMaxOccupied : qMinUnoccupied);
  return { systemId: 'conventional-bureaux-th-b', groupId, supply: flow, extract: flow };
}
