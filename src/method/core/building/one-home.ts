import { UsageType, type Zone } from './types.js';

/** One house, or one flat of collective housing. The equipment of Th-D and Th-C belongs to one home (AMB-180). */
export const isOneHome = (zone: Pick<Zone, 'usage' | 'dwellingInfo'>): boolean =>
  (zone.usage === UsageType.SINGLE_FAMILY_HOUSE || zone.usage === UsageType.COLLECTIVE_HOUSING) &&
  zone.dwellingInfo?.numberOfDwellings === 1;

/** The name that ventilation and fans give to the usage of a home. */
export const homeUsage = (zone: Pick<Zone, 'usage'>) =>
  zone.usage === UsageType.COLLECTIVE_HOUSING ? 'COLLECTIVE_HOUSING' as const : 'INDIVIDUAL_HOUSE' as const;
