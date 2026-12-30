/** The lifts of offices and teaching in the year of Th-C (Annexe III §10.1, AMB-421 and AMB-489). */
import { UsageType } from '../core/building/types.js';
import { HOURS_PER_YEAR, scenarioTime } from '../core/calendar/conventional-calendar.js';
import { useScenario, type UseWithSummer } from '../core/internal-gains/use-scenarios.js';
import { prepareOfficeLifts, TRIPS_OF_USE, type Lift } from '../core/lifts.js';

/** A lift that serves this zone only. `floors` counts the floors above the lowest stop, from 2 up. */
export type OfficeLift = Omit<Lift, 'zones'>;

const mostPeople = new Map<UseWithSummer, number>();
/** Eq. 2280: the most people at one moment of the year, for each m² of useful area. */
function mostPeoplePerM2(usage: UseWithSummer): number {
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

/** Wh of electricity of all lifts together in an hour, by its index in the year. */
export function prepareLiftsOfOffices(lifts: readonly OfficeLift[], areaM2: number, usage: UseWithSummer = UsageType.OFFICE): (iteration: number) => number {
  const { movement } = useScenario(usage);
  const { hour } = prepareOfficeLifts(lifts.map(lift => ({ ...lift, zones: ['offices'] })), areaM2 * mostPeoplePerM2(usage), iteration => {
    const { dayOfYear, hourOfDay } = scenarioTime(iteration);
    return movement(dayOfYear, hourOfDay);
  }, TRIPS_OF_USE[usage]);
  return iteration => hour(iteration).liftsWh;
}
