// Time, motion and lettering shared by the pictures.
import { s, type Child } from './dom.ts'
import { legalOffset, monthStart } from './i18n.ts'
import { still } from './screen.ts'
import type { Range, Series } from './types.ts'

/** Legal day (0–364) and hour (0–23) of a row of the weather year, and back. The rows count in UTC, people do not. */
export const legal = (hour: number): [day: number, clock: number] => {
  const at = (hour + legalOffset(hour) + 8760) % 8760
  return [Math.floor(at / 24), at % 24]
}
export const rowOf = (day: number, clock: number) => {
  const raw = day * 24 + clock
  return around(raw - legalOffset(raw - 1))
}
/** The year has no edge: its last row is the first legal hour of 1 January. */
export const around = (row: number) => (row + 8760) % 8760
/** The first row of a legal day, counted on from it: −1 for 1 January, whose first hour is the last row. */
export const startOf = (day: number) => day * 24 - legalOffset(day * 24 - 1)
export const monthOfDay = (day: number) => {
  let month = 0
  while (month < 11 && day * 24 >= monthStart(month + 1)) month++
  return month
}
export const daysOf = (month: number): [first: number, end: number] => [
  monthStart(month) / 24,
  (month === 11 ? 8760 : monthStart(month + 1)) / 24
]
/** Three days around an hour: the first day, and its first row, which can be −1. */
export const windowOf = (hour: number): [day: number, row: number] => {
  const first = Math.max(0, Math.min(362, legal(hour)[0] - 1))
  return [first, startOf(first)]
}

/** The rows can start before the year: see `startOf`. */
export const sum = (series: Series | undefined, from = 0, to = 8760) => {
  let total = 0
  if (series) for (let i = from; i < to; i++) total += series[around(i)]
  return total
}
/** Days and not a name, a month or a list of months. */
export const isRange = (value: unknown): value is Range =>
  typeof value === 'object' && value !== null && 'first' in value
export const lengthOf = ({ first, last }: Range) => ((last - first + 365) % 365) + 1
export const holds = (range: Range, day: number) => (day - range.first + 365) % 365 < lengthOf(range)
export const daysIn = (range: Range) => Array.from({ length: lengthOf(range) }, (_, i) => (range.first + i) % 365)
/** The rows of these days, from one to before another. They can start before the year and end after it, as `sum` takes them. */
export const rowsIn = ({ first, last }: Range) => ({
  from: startOf(first),
  to: startOf(last + 1) + (last < first ? 8760 : 0)
})
/** The same over whole legal months, from 0. */
export const sumOfMonths = (series: Series | undefined, months: number[]) => {
  let total = 0
  if (series) for (let i = 0; i < 8760; i++) if (months.includes(monthOfDay(legal(i)[0]))) total += series[i]
  return total
}
/** Row of the largest value, or undefined when nothing is positive. */
export function top(series: Series | undefined) {
  let best = -1
  if (series)
    for (let i = 0; i < series.length; i++) if (series[i] > 0 && (best < 0 || series[i] > series[best])) best = i
  return best < 0 ? undefined : best
}

/** Runs step(0…1) over a duration, or goes straight to the end when the reader asked for less motion. */
export function animate(duration: number, step: (share: number) => void, done?: () => void) {
  let frame: number
  if (still()) {
    step(1)
    done?.()
    return () => {}
  }
  const start = performance.now()
  const tick = (now: number) => {
    const t = Math.min(1, Math.max(0, (now - start) / duration))
    step(t)
    if (t < 1) frame = requestAnimationFrame(tick)
    else done?.()
  }
  frame = requestAnimationFrame(tick)
  return () => cancelAnimationFrame(frame)
}
export const ease = (t: number) => 1 - (1 - t) ** 3

export const text = (
  x: number,
  y: number,
  content: Child,
  cls?: string,
  anchor: 'start' | 'middle' | 'end' = 'start'
) => s('text' + (cls ? '.' + cls.split(' ').join('.') : ''), { x, y, 'text-anchor': anchor }, content)

/** Pushes label centres apart, keeping their order and staying inside [low, high]. */
export function spread(items: { at: number; room: number }[], low: number, high: number) {
  items.forEach((item, i) => {
    item.at = Math.max(item.at, i ? items[i - 1].at + (items[i - 1].room + item.room) / 2 : low + item.room / 2)
  })
  const last = items.at(-1)
  if (!last || last.at + last.room / 2 <= high) return
  last.at = high - last.room / 2
  for (let i = items.length - 2; i >= 0; i--)
    items[i].at = Math.min(items[i].at, items[i + 1].at - (items[i].room + items[i + 1].room) / 2)
}
