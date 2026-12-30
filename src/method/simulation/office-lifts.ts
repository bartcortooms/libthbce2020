/** The lifts of offices in the year of Th-C (Annexe III §10.1, AMB-421). */
import { HOURS_PER_YEAR, scenarioTime } from '../core/calendar/conventional-calendar.js';
import { BUREAUX_OCCUPANT_HEAT_W, getBureauxInternalGainsPerM2, getBureauxMovement } from '../core/internal-gains/bureaux-scenario.js';
import { prepareOfficeLifts, type Lift } from '../core/lifts.js';

/** A lift that serves these offices only. `floors` counts the floors above the lowest stop, from 2 up. */
export type OfficeLift = Omit<Lift, 'zones'>;

let mostPeople: number | undefined;
/** Eq. 2280: the most people at one moment of the year, for each m² of useful area. */
const mostPeoplePerM2 = () => mostPeople ??= Array.from({ length: HOURS_PER_YEAR }, (_, iteration) => {
  const { dayOfYear, hourOfDay } = scenarioTime(iteration);
  return getBureauxInternalGainsPerM2(dayOfYear, hourOfDay).occupantsWPerM2 / BUREAUX_OCCUPANT_HEAT_W;
}).reduce((most, people) => Math.max(most, people), 0);

/** Wh of electricity of all lifts together in an hour, by its index in the year. */
export function prepareLiftsOfOffices(lifts: readonly OfficeLift[], areaM2: number): (iteration: number) => number {
  const { hour } = prepareOfficeLifts(lifts.map(lift => ({ ...lift, zones: ['offices'] })), areaM2 * mostPeoplePerM2(), iteration => {
    const { dayOfYear, hourOfDay } = scenarioTime(iteration);
    return getBureauxMovement(dayOfYear, hourOfDay);
  });
  return iteration => hour(iteration).liftsWh;
}
