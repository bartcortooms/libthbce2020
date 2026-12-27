import { HOURS_PER_DAY } from '../calendar/conventional-calendar.js';

/**
 * θrm, the running mean of the outdoor temperature, for each UTC day of a series of hours (Annexe III §4.5.3.2.1, Eq. 57, p. 76):
 * 0 °C on the first day, then 0.8 of the day before and 0.2 of the mean outdoor temperature of the day before.
 * `zero` is 0 °C on the scale of the temperatures. The incremental means keep that scale.
 */
export function runningMeanByDay<T extends number>(outdoor: readonly T[], zero: T): T[] {
  const means: T[] = [zero];
  for (let day = 1; day * HOURS_PER_DAY < outdoor.length; day += 1) {
    const from = (day - 1) * HOURS_PER_DAY;
    let mean: number = outdoor[from]!;
    for (let hour = 1; hour < HOURS_PER_DAY; hour += 1) mean += (outdoor[from + hour]! - mean) / (hour + 1);
    const before: number = means[day - 1]!;
    means.push(before + 0.2 * (mean - before) as T);
  }
  return means;
}
