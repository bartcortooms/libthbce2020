/** The lifts of offices and teaching in the year of Th-C (Annexe III §10.1, AMB-421 and AMB-489). */
import { UsageType } from '../core/building/types.js';
import { scenarioTime } from '../core/calendar/conventional-calendar.js';
import type { AnnexEdition } from '../core/regulatory/annex-edition.js';
import { useScenario, type UseWithSummer } from '../core/internal-gains/use-scenarios.js';
import { mostPeoplePerM2, prepareLifts, prepareOfficeLifts, tripsOf, type Lift, type LiftInstallation, type LiftTrips } from '../core/lifts.js';

/** A lift that serves this zone only, with all of its groups. `floors` counts the floors above the lowest stop, from 2 up. */
export type OfficeLift = Omit<Lift, 'zones'>;

export { mostPeoplePerM2 };

/** Wh of electricity of all lifts together in an hour, by its index in the year. `areaM2` is that of the whole zone. */
export function prepareLiftsOfOffices(lifts: readonly OfficeLift[], areaM2: number, usage: UseWithSummer = UsageType.OFFICE, edition?: AnnexEdition, rule?: LiftTrips): (iteration: number) => number {
  const { movement } = useScenario(usage);
  const { hour } = prepareOfficeLifts(lifts.map(lift => ({ ...lift, zones: ['offices'] })), areaM2 * mostPeoplePerM2(usage), iteration => {
    const { dayOfYear, hourOfDay } = scenarioTime(iteration);
    return movement(dayOfYear, hourOfDay);
  }, tripsOf(usage, edition), rule);
  return iteration => hour(iteration).liftsWh;
}

/** Whether the lifts of a zone are given with all zones that they serve, because another use takes them too (AMB-652). */
export const isOfSeveralUses = (lifts: readonly OfficeLift[] | LiftInstallation | undefined): lifts is LiftInstallation => lifts !== undefined && !Array.isArray(lifts);

/** The part of one group in the lifts of its zone, by floor area (AMB-493). */
export function liftsOfGroup(lifts: readonly OfficeLift[] | LiftInstallation | undefined, { id: zoneId, usage }: { readonly id: string; readonly usage: UseWithSummer }, areaM2: number, zoneAreaM2 = areaM2, edition?: AnnexEdition, closest = false): (iteration: number) => number {
  if (lifts === undefined) return () => 0;
  const rule = closest ? 'OWN_HYPOTHESIS:LIFT_TRIPS' : undefined, share = areaM2 / zoneAreaM2;
  if (isOfSeveralUses(lifts)) {
    const { hour } = prepareLifts(lifts, zoneId, edition, rule);
    return iteration => share * hour(iteration).liftsWh;
  }
  const hour = prepareLiftsOfOffices(lifts, zoneAreaM2, usage, edition, rule);
  return iteration => share * hour(iteration);
}
