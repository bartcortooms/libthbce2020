/** The lifts of offices and teaching in the year of Th-C (Annexe III §10.1, AMB-421 and AMB-489). */
import { UsageType } from '../core/building/types.js';
import { HOURS_PER_YEAR, scenarioTime } from '../core/calendar/conventional-calendar.js';
import type { AnnexEdition } from '../core/regulatory/annex-edition.js';
import { useScenario, type UseWithSummer } from '../core/internal-gains/use-scenarios.js';
import { prepareOfficeLifts, tripsOf, type Lift, type LiftTrips } from '../core/lifts.js';

/** A lift that serves this zone only, with all of its groups. `floors` counts the floors above the lowest stop, from 2 up. */
export type OfficeLift = Omit<Lift, 'zones'>;

const mostPeople = new Map<UseWithSummer, number>();
/** Eq. 2280: the most people at one moment of the year, for each m² of useful area. */
export function mostPeoplePerM2(usage: UseWithSummer): number {
  const known = mostPeople.get(usage);
  if (known !== undefined) return known;
  const { people } = useScenario(usage);
  let most = 0;
  for (let iteration = 0; iteration < HOURS_PER_YEAR; iteration++) {
    const { dayOfYear, hourOfDay } = scenarioTime(iteration);
    most = Math.max(most, people(dayOfYear, hourOfDay));
  }
  mostPeople.set(usage, most);
  return most;
}

/** Wh of electricity of all lifts together in an hour, by its index in the year. `areaM2` is that of the whole zone. */
export function prepareLiftsOfOffices(lifts: readonly OfficeLift[], areaM2: number, usage: UseWithSummer = UsageType.OFFICE, edition?: AnnexEdition, rule?: LiftTrips): (iteration: number) => number {
  const { movement } = useScenario(usage);
  const { hour } = prepareOfficeLifts(lifts.map(lift => ({ ...lift, zones: ['offices'] })), areaM2 * mostPeoplePerM2(usage), iteration => {
    const { dayOfYear, hourOfDay } = scenarioTime(iteration);
    return movement(dayOfYear, hourOfDay);
  }, tripsOf(usage, edition), rule);
  return iteration => hour(iteration).liftsWh;
}

/** The part of one group in the lifts of its zone, by floor area (AMB-493). */
export function liftsOfGroup(lifts: readonly OfficeLift[] | undefined, areaM2: number, zoneAreaM2 = areaM2, usage?: UseWithSummer, edition?: AnnexEdition, closest = false): (iteration: number) => number {
  if (lifts === undefined) return () => 0;
  const hour = prepareLiftsOfOffices(lifts, zoneAreaM2, usage, edition, closest ? 'OWN_HYPOTHESIS:LIFT_TRIPS' : undefined), share = areaM2 / zoneAreaM2;
  return iteration => share * hour(iteration);
}
