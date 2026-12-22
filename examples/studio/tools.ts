// Time, motion and lettering shared by the pictures.
import { s } from './dom.ts'
import { legalOffset, monthStart } from './i18n.ts'

/** Legal day (0–364) and hour (0–23) of a row of the weather year, and back. The rows count in UTC, people do not. */
export const legal = hour => {
  const at = (hour + legalOffset(hour) + 8760) % 8760
  return [Math.floor(at / 24), at % 24]
}
export const rowOf = (day, clock) => {
  const raw = day * 24 + clock
  return Math.max(0, Math.min(8759, raw - legalOffset(raw - 1)))
}
export const monthOfDay = day => {
  let month = 0
  while (month < 11 && day * 24 >= monthStart(month + 1)) month++
  return month
}
export const daysOf = month => [monthStart(month) / 24, (month === 11 ? 8760 : monthStart(month + 1)) / 24]
/** Three days around an hour: the first day, and its first row. */
export const windowOf = hour => {
  const first = Math.max(0, Math.min(362, legal(hour)[0] - 1))
  return [first, rowOf(first, 0)]
}

export const sum = (series, from = 0, to = 8760) => {
  let total = 0
  if (series) for (let i = from; i < to; i++) total += series[i]
  return total
}
/** Row of the largest value, or undefined when nothing is positive. */
export function top(series) {
  let best = -1
  if (series)
    for (let i = 0; i < series.length; i++) if (series[i] > 0 && (best < 0 || series[i] > series[best])) best = i
  return best < 0 ? undefined : best
}

const quiet = () => matchMedia('(prefers-reduced-motion: reduce)').matches
/** Runs step(0…1) over a duration, or goes straight to the end when the reader asked for less motion. */
export function animate(duration, step, done) {
  let frame
  if (quiet()) {
    step(1)
    done?.()
    return () => {}
  }
  const start = performance.now()
  const tick = now => {
    const t = Math.min(1, Math.max(0, (now - start) / duration))
    step(t)
    if (t < 1) frame = requestAnimationFrame(tick)
    else done?.()
  }
  frame = requestAnimationFrame(tick)
  return () => cancelAnimationFrame(frame)
}
export const ease = t => 1 - (1 - t) ** 3

export const text = (x, y, content, cls, anchor = 'start') =>
  s('text' + (cls ? '.' + cls.split(' ').join('.') : ''), { x, y, 'text-anchor': anchor }, content)

/** Pushes label centres apart, keeping their order and staying inside [low, high]. */
export function spread(items, low, high) {
  items.forEach((item, i) => {
    item.at = Math.max(item.at, i ? items[i - 1].at + (items[i - 1].room + item.room) / 2 : low + item.room / 2)
  })
  const last = items.at(-1)
  if (!last || last.at + last.room / 2 <= high) return
  last.at = high - last.room / 2
  for (let i = items.length - 2; i >= 0; i--)
    items[i].at = Math.min(items[i].at, items[i + 1].at - (items[i].room + items[i + 1].room) / 2)
}
