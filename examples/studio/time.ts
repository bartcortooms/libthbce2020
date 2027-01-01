// The time on screen: the year, a season, a month, three days, one hour or any days between two. One control chooses it,
// the year under the picture (strip.ts), and the three figures share it. Here is what it means and how it moves, without
// a drawing.
import { L, dayLabel, monthNames, stamp, upper } from './i18n.ts'
import { monthsIn } from './budget.ts'
import { jumps } from './jumps.ts'
import { around, daysOf, holds, isRange, legal, lengthOf, monthOfDay, windowOf } from './tools.ts'
import type { Figure, Period, Range, Run, View } from './types.ts'

/** The lengths that have a button, from the widest to the closest, with the fewest days each has. */
const lengths = { year: 365, season: 122, month: 28, days: 3, hour: 0 }
export type Width = keyof typeof lengths
const widths = Object.keys(lengths) as Width[]
/** Where the page stands in the year. */
export type Moment = Pick<View, 'near' | 'period' | 'hour'> & Partial<Pick<View, 'hourOf'>>
type Move = Partial<Moment>

/** Up to this many days the hours are drawn one by one. Beyond it an hour is too thin to be read or chosen. */
const mostHourly = 7

/** The days whose hours are drawn: some that were chosen, or three around the hour. */
export function daysDrawn({ period, hour }: Pick<Moment, 'period' | 'hour'>): Range {
  if (isRange(period) && lengthOf(period) <= mostHourly && holds(period, legal(hour!)[0])) return period
  const [first] = windowOf(hour!)
  return { first, last: first + 2 }
}
/** Whether the hours of days chosen freely are drawn. */
export const isDrawn = (now: Moment) => now.near === 1 && now.hour !== undefined && daysDrawn(now) === now.period
/** The days on screen when both ends were chosen freely. */
const chosen = (now: Moment) => {
  const days = now.near === 1 ? daysDrawn(now) : now.near ? undefined : now.period
  return isRange(days) && (!now.near || days === now.period) ? days : undefined
}
/** The button that what is shown answers to: none for days chosen freely. */
export const widthOf = (now: Moment): Width | undefined =>
  now.near === 2
    ? 'hour'
    : chosen(now)
      ? undefined
      : now.near === 1
        ? 'days'
        : typeof now.period === 'number'
          ? 'month'
          : now.period === 'year'
            ? 'year'
            : 'season'

/** The days on screen, as they follow one another. The winter goes over the end of the year. */
export function rangeOf(now: Moment): Range {
  const { near, period, hour } = now
  if (near === 1) return daysDrawn(now)
  if (near === 2) return { first: legal(hour!)[0], last: legal(hour!)[0] }
  if (isRange(period)) return period
  if (period === 'winter') return { first: daysOf(9)[0], last: daysOf(3)[1] - 1 }
  const months = monthsIn(period)
  return { first: daysOf(months[0])[0], last: daysOf(months.at(-1)!)[1] - 1 }
}
/** The same as pieces of the year, from one day to before another. */
export function daysShown(now: Moment): [first: number, end: number][] {
  const { first, last } = rangeOf(now)
  return first <= last
    ? [[first, last + 1]]
    : [
        [0, last + 1],
        [first, 365]
      ]
}
export const covers = (now: Moment, day: number) => holds(rangeOf(now), day)

/** The hour worth opening among some legal days: where most is needed, too hot or bought. */
export function peakIn(run: Run, fig: Figure, has: (day: number) => boolean) {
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
/** The hour chosen before when it is in these days, and their peak otherwise. */
const hourIn = (days: Range, { hour }: Moment, run: Run, fig: Figure) =>
  hour !== undefined && holds(days, legal(hour)[0]) ? hour : peakIn(run, fig, day => holds(days, day))

const monthOfHour = (hour: number) => monthOfDay(legal(hour)[0])
/** May belongs to neither season of the picture. It leads to the summer that follows. */
const seasonAt = (month: number): Period => (monthsIn('winter').includes(month) ? 'winter' : 'summer')
const named: Exclude<Period, Range>[] = ['year', 'winter', 'summer', 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
/**
 * Shows these days. Days that are those of a button are shown as from that button. `totals` keeps the picture of the
 * totals for a few days too: while an edge is dragged the picture does not change to and fro.
 */
export function showDays(days: Range, now: Moment, run: Run, fig: Figure, totals = false): Move {
  const length = lengthOf(days),
    name = named.find(period => {
      const { first, last } = rangeOf({ near: 0, period, hour: undefined })
      return first === days.first && last === days.last
    })
  if (length === 365 || name !== undefined) return { near: 0, period: name ?? 'year' }
  if (totals || length > mostHourly) return { near: 0, period: days }
  if (length === 3 && days.first <= days.last) {
    const middle = days.first + 1
    return { near: 1, period: 'year', hour: hourIn({ first: middle, last: middle }, now, run, fig) }
  }
  return { near: 1, period: days, hour: hourIn(days, now, run, fig) }
}

/** Whether DH has something to show in a moment: degrees too many, or in a year without any an hour that it counts. */
export function countsIn({ curves: { summer } }: Run, moment: Moment) {
  if (!summer) return true
  const days = rangeOf(moment),
    counted = summer.excess.some(excess => excess > 0) ? summer.excess : summer.counted
  return counted.some((value, hour) => value > 0 && holds(days, legal(hour)[0]))
}
/** What a button shows around an hour. */
const aroundHour = (width: Exclude<Width, 'year'>, hour: number): Move => {
  if (width === 'days' || width === 'hour') return { near: width === 'days' ? 1 : 2, period: 'year', hour }
  const month = monthOfHour(hour)
  return { near: 0, period: width === 'month' ? month : seasonAt(month) }
}
/**
 * The days of a button around the moment on screen: the hour chosen before stays when it is within what is shown. From the
 * whole year DH goes to its peak where that hour was looked at in another figure and DH has nothing around it.
 */
export function toWidth(width: Width, now: Moment, run: Run, fig: Figure): Move {
  if (width === 'year') return { near: 0, period: 'year' }
  const { near, period } = now,
    shown = rangeOf(now),
    whole = lengthOf(shown) === 365
  if (near) return aroundHour(width, now.hour!)
  const peak = () => aroundHour(width, jumps(run, fig)[0][1])
  if (whole && (now.hour === undefined || period !== 'year')) return peak()
  const move = aroundHour(width, hourIn(shown, now, run, fig))
  return whole && fig === 'dh' && now.hourOf !== 'dh' && !countsIn(run, { ...now, ...move }) ? peak() : move
}
/** The next button that looks closer (1) or wider (−1). */
export function toNext(way: 1 | -1, now: Moment, run: Run, fig: Figure): Move {
  const width = widthOf(now),
    length = lengthOf(rangeOf(now)),
    next = width
      ? widths[widths.indexOf(width) + way]
      : way > 0
        ? widths.find(id => lengths[id] < length)
        : widths.findLast(id => lengths[id] > length)
  return next ? toWidth(next, now, run, fig) : {}
}

const turned = ({ first, last }: Range, days: number): Range => ({
  first: (first + days + 365) % 365,
  last: (last + days + 365) % 365
})
/** What is shown, some days later or earlier. Its length stays, and it goes on over the end of the year. */
export function movedBy(days: number, now: Moment, run: Run, fig: Figure, totals = false): Move {
  const { near, hour } = now
  if (!days || widthOf(now) === 'year') return {}
  if (near === 2 || (near === 1 && widthOf(now))) return { hour: around(hour! + 24 * days) }
  const range = turned(rangeOf(now), days)
  return near ? { period: range, hour: around(hour! + 24 * days) } : showDays(range, now, run, fig, totals)
}
/** The days by which the arrows move what is shown: its own length, or one day where the hours are drawn. */
export const stepOf = (now: Moment) => (now.near ? 1 : lengthOf(rangeOf(now)))
/** One step later (1) or earlier (−1). From the whole year it is a step into its first or last month. */
export function shifted(way: 1 | -1, now: Moment, run: Run, fig: Figure): Move {
  const { period, hour } = now
  switch (widthOf(now)) {
    case 'year':
      return { period: way > 0 ? 0 : 11 }
    case 'season':
      return { period: period === 'winter' ? 'summer' : 'winter' }
    case 'month':
      return { period: ((period as number) + way + 12) % 12 }
    case 'hour':
      return { hour: around(hour! + way) }
    default:
      return movedBy(way * stepOf(now), now, run, fig)
  }
}
/** What is shown moved to an hour that lies elsewhere: a month to that month, chosen days to the days around it. */
export function movedTo(hour: number, now: Moment, run: Run, fig: Figure): Move {
  const width = widthOf(now),
    month = monthOfHour(hour)
  if (width === 'month' || width === 'season') return { period: width === 'month' ? month : seasonAt(month) }
  if (width) return { hour }
  const { first, last } = rangeOf(now),
    length = lengthOf({ first, last }),
    start = (legal(hour)[0] - Math.floor(length / 2) + 365) % 365,
    days = { first: start, last: (start + length - 1) % 365 }
  return now.near ? { period: days, hour } : showDays(days, now, run, fig)
}

/** One end of the days on screen. */
export type Edge = 'start' | 'end'
/**
 * The days when one edge goes to a place in the year, counted in days from its start. The other edge stays, and one
 * day is the least. Over the end of the year the edge that reaches it stops there.
 */
export function withEdge(edge: Edge, place: number, { first, last }: Range): Range {
  const over = first > last,
    low = edge === 'start' ? (over ? last + 1 : 0) : over ? 0 : first + 1,
    high = edge === 'start' ? (over ? 365 : last) : over ? first : 365,
    at = Math.max(low, Math.min(high, place))
  if (edge === 'start') return at === 365 ? { first: 0, last } : { first: at, last }
  return at === 0 ? { first, last: 364 } : { first, last: at - 1 }
}
/**
 * The edge of a day nearest to a place in the year. The first of a month draws the edge a little, by less than a day:
 * the day before and the day after it can still be reached.
 */
export function edgeAt(place: number) {
  const month = monthOfDay(Math.max(0, Math.min(364, Math.round(place)))),
    first = daysOf(month).find(day => Math.abs(place - day) < 0.8)
  return first ?? Math.round(place)
}

const counts = () => [
  '',
  L('un', 'one'),
  L('deux', 'two'),
  L('trois', 'three'),
  L('quatre', 'four'),
  L('cinq', 'five'),
  L('six', 'six'),
  L('sept', 'seven')
]
/** « trois jours »: the days whose hours are drawn. */
export const daysCount = (count: number) => counts()[count] + L(' jour', ' day') + (count > 1 ? 's' : '')
/** « Ces trois jours », the subject of a sentence. */
export const theseDays = (count: number) =>
  count > 1 ? L('Ces ', 'These ') + daysCount(count) : L('Cette journée', 'This day')
/** « 10 au 12 août », « 30 août au 1er septembre », « 5 mars ». */
function dates({ first, last }: Range) {
  const [from, to] = [first, last].map(dayLabel)
  if (first === last) return from
  return (first < last && monthOfDay(first) === monthOfDay(last) ? from.split(' ')[0] : from) + L(' au ', ' to ') + to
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
    case 'hour':
      return stamp(hour!, true).replace(' · ', ', ')
    default:
      return daysWords(rangeOf(now))
  }
}
/** « Du 10 au 12 août », « Le 5 mars ». */
export const daysWords = (days: Range) => (days.first === days.last ? L('Le ', '') : L('Du ', '')) + dates(days)
/** « en août », « d’octobre à avril », « du 3 au 17 avril »: a part of the year in a sentence. */
export const during = (period: Exclude<Period, 'year'>) =>
  isRange(period)
    ? (period.first === period.last ? L('le ', 'on ') : L('du ', 'from ')) + dates(period)
    : typeof period === 'number'
      ? L('en ' + monthNames()[period], 'in ' + monthNames()[period])
      : period === 'winter'
        ? L('d’octobre à avril', 'from October to April')
        : L('de juin à septembre', 'from June to September')
