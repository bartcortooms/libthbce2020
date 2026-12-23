// The time on screen: the year, a season, a month, three days or one hour. One control chooses it, the year under the
// picture (strip.ts), and the three figures share it. Here is what it means and how it moves, without a drawing.
import { L, dayLabel, monthNames, stamp, upper } from './i18n.ts'
import { monthsIn } from './budget.ts'
import { jumps } from './jumps.ts'
import { around, daysOf, legal, monthOfDay, windowOf } from './tools.ts'
import type { Figure, Period, Run, Tab, View } from './types.ts'

/** How much of the year is on screen, from the widest to the closest. */
export const widths = ['year', 'season', 'month', 'days', 'hour'] as const
export type Width = (typeof widths)[number]
/** Where the page stands in the year. */
export type Moment = Pick<View, 'near' | 'period' | 'hour'>
type Move = Partial<Moment>

export const widthOf = ({ near, period }: Moment): Width =>
  near === 2
    ? 'hour'
    : near === 1
      ? 'days'
      : typeof period === 'number'
        ? 'month'
        : period === 'year'
          ? period
          : 'season'
export const monthOfHour = (hour: number) => monthOfDay(legal(hour)[0])
/** May belongs to neither season of the picture. It leads to the summer that follows. */
const seasonAt = (month: number): Period => (monthsIn('winter').includes(month) ? 'winter' : 'summer')

/** The hour worth opening among some legal days: where most is needed, too hot or bought. */
export function peakIn(run: Run, fig: Tab, has: (day: number) => boolean) {
  const { need, summer, energy } = run.curves,
    reads: ((hour: number) => number)[] =
      fig === 'dh' && summer
        ? [i => summer.excess[i], i => summer.felt[i]]
        : fig === 'cep' && energy
          ? [i => energy.bought[i]]
          : need
            ? [i => need.heating[i] + need.cooling[i], i => need.air[i]]
            : []
  for (const read of reads) {
    let best: number | undefined
    for (let i = 0; i < 8760; i++) if (has(legal(i)[0]) && read(i) > (best === undefined ? 0 : read(best))) best = i
    if (best !== undefined) return best
  }
  return Array.from({ length: 8760 }, (_, i) => i).find(i => has(legal(i)[0]) && legal(i)[1] === 12)!
}

/** Another width around the moment on screen: the hour chosen before stays when it is within what is shown. */
export function toWidth(width: Width, now: Moment, run: Run, fig: Tab): Move {
  if (width === 'year') return { near: 0, period: 'year' }
  const { near, period, hour } = now,
    months = monthsIn(near ? 'year' : period),
    here =
      hour !== undefined && months.includes(monthOfHour(hour))
        ? hour
        : months.length === 12
          ? jumps(run, fig)[0][1]
          : peakIn(run, fig, day => months.includes(monthOfDay(day)))
  if (width === 'days' || width === 'hour') return { near: width === 'days' ? 1 : 2, hour: here }
  const month = monthOfHour(here)
  return { near: 0, period: width === 'month' ? month : seasonAt(month) }
}
/** One step closer (1) or wider (−1). */
export function toNext(way: 1 | -1, now: Moment, run: Run, fig: Tab): Move {
  const width = widths[widths.indexOf(widthOf(now)) + way]
  return width ? toWidth(width, now, run, fig) : {}
}
/** The same width, one step later (1) or earlier (−1). From the whole year it is a step into its first or last month. */
export function shifted(way: 1 | -1, now: Moment): Move {
  const { period, hour } = now
  switch (widthOf(now)) {
    case 'year':
      return { period: way > 0 ? 0 : 11 }
    case 'season':
      return { period: period === 'winter' ? 'summer' : 'winter' }
    case 'month':
      return { period: ((period as number) + way + 12) % 12 }
    case 'days':
      return { hour: around(hour! + way * 24) }
    case 'hour':
      return { hour: around(hour! + way) }
  }
}
/** Whether a legal day is in what is shown. */
export const covers = (now: Moment, day: number) => daysShown(now).some(([first, end]) => day >= first && day < end)
/** What is shown moved to a day, at the width it has. */
export function movedTo(hour: number, now: Moment): Move {
  const width = widthOf(now),
    month = monthOfHour(hour)
  return width === 'month' ? { period: month } : width === 'season' ? { period: seasonAt(month) } : { hour }
}
/**
 * The width that some days ask for, when an edge of the frame is dragged. `days` is below zero when one edge has passed
 * the other. The bounds lie well between the widths, so that a finger does not have to be exact.
 */
export const widthFor = (days: number): Width =>
  days < 0 ? 'hour' : days < 14 ? 'days' : days < 75 ? 'month' : days < 250 ? 'season' : 'year'
/** What is shown between two days of the year, the first and the one after the last. */
export function toDays(from: number, to: number, now: Moment, run: Run, fig: Figure): Move {
  const width = widthFor(to - from),
    [low, high] = [Math.min(from, to), Math.max(from, to)],
    middle = Math.max(0, Math.min(364, Math.floor((low + high) / 2)))
  if (width === 'year') return { near: 0, period: 'year' }
  if (width === 'month' || width === 'season') {
    const month = monthOfDay(middle)
    return { near: 0, period: width === 'month' ? month : seasonAt(month) }
  }
  const { hour } = now,
    held = hour !== undefined && now.near && Math.abs(legal(hour)[0] - middle) <= 14
  return {
    near: width === 'days' ? 1 : 2,
    hour: held ? hour : peakIn(run, fig, day => Math.abs(day - middle) <= 7)
  }
}

/** The days on screen, from one to before another. The winter stands at both ends of the year. */
export function daysShown(now: Moment): [first: number, end: number][] {
  const { near, period, hour } = now
  if (near === 1) return [[windowOf(hour!)[0], windowOf(hour!)[0] + 3]]
  if (near === 2) return [[legal(hour!)[0], legal(hour!)[0] + 1]]
  const out: [number, number][] = []
  for (const month of monthsIn(period)) {
    const [first, end] = daysOf(month),
      last = out.at(-1)
    if (last?.[1] === first) last[1] = end
    else out.push([first, end])
  }
  return out
}
/** What is on screen, in words. */
export function timeWords(now: Moment) {
  const { period, hour } = now
  switch (widthOf(now)) {
    case 'year':
      return L('L’année entière', 'The whole year')
    case 'season':
      return period === 'winter'
        ? L('L’hiver, d’octobre à avril', 'Winter, October to April')
        : L('L’été, de juin à septembre', 'Summer, June to September')
    case 'month':
      return upper(monthNames()[period as number])
    case 'days': {
      const [first] = windowOf(hour!),
        [from, to] = [first, first + 2].map(dayLabel),
        // 10 au 12 août, 30 août au 1er septembre
        same = monthOfDay(first) === monthOfDay(first + 2)
      return L(`Du ${same ? from.split(' ')[0] : from} au ${to}`, `${same ? from.split(' ')[0] : from} to ${to}`)
    }
    case 'hour':
      return stamp(hour!, true).replace(' · ', ', ')
  }
}
/** « en août », « d’octobre à avril »: a part of the year in a sentence. */
export const during = (period: Exclude<Period, 'year'>) =>
  typeof period === 'number'
    ? L('en ' + monthNames()[period], 'in ' + monthNames()[period])
    : period === 'winter'
      ? L('d’octobre à avril', 'from October to April')
      : L('de juin à septembre', 'from June to September')
