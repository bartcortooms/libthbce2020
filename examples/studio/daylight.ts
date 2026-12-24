// Where the sun stands over the house of a run, for the light on the model. The calculation reads the sun of its own
// weather years, which the page computes with the same function: see examples/weather/sun.ts.
import { sun } from '../weather/sun.ts'
import { stamp } from './i18n.ts'
import { siteOfDeclaration } from './model.ts'
import { daysOf, isRange, lengthOf, rowOf, startOf } from './tools.ts'
import type { Sun } from './model-view.ts'
import type { Period, Run } from './types.ts'

const place = ({ house }: Pick<Run, 'house'>) => {
  const { latitude = 46.6, longitude = 2.4 } = siteOfDeclaration(house) as { latitude?: number; longitude?: number }
  return [latitude, longitude] as const
}
/** The sun at an hour of the year in UTC. */
export const sunAt = (run: Pick<Run, 'house'>, utc: number): Sun => [...sun(...place(run), utc), utc]
/** The way of the sun over a legal day, from hour to hour while it is up. */
export function pathOf(run: Pick<Run, 'house'>, day: number): Sun[] {
  const from = startOf(day)
  return Array.from({ length: 97 }, (_, i) => sunAt(run, from + i / 4)).filter(([height]) => height > 0)
}
/** The two days a season is lit by: the solstices, at one hour of the sun. By the clock that is 15 h, and 16 h in summer. */
const solstices = { winter: [354, 15], summer: [171, 16] } as const
export type Season = keyof typeof solstices
export function solstice(run: Pick<Run, 'house'>, season: Season) {
  const [day, clock] = solstices[season],
    row = rowOf(day, clock)
  return { sun: sunAt(run, row), row, words: stamp(row) }
}
/** The light for a part of the year: that of the day in its middle, in the afternoon. */
export function sunOf(run: Pick<Run, 'house'>, period: Period) {
  if (period === 'winter' || period === 'summer' || period === 'year')
    return solstice(run, period === 'summer' ? 'summer' : 'winter')
  const day = isRange(period)
      ? (period.first + Math.floor(lengthOf(period) / 2)) % 365
      : Math.floor((daysOf(period)[0] + daysOf(period)[1]) / 2),
    row = rowOf(day, 15)
  return { sun: sunAt(run, row), row, words: stamp(row) }
}
