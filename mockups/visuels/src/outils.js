import { s } from '../../../examples/studio/dom.js'
import { legalOffset, monthStart } from '../../../examples/studio/i18n.js'

export const teintes = { chauffage: '#d9482f', froid: '#257de0', soleil: '#f2a600', chaud: '#f47230', ressentie: '#b8450f', eau: '#e0659a', lumiere: '#f2a600', air: '#00a383', aux: '#6a4ce2', encre: '#17202b', gris: '#8a94a3' }
/** Legal day (0–364) and hour (0–23) of a row of the weather year, and back. */
export const legal = hour => { const at = (hour + legalOffset(hour) + 8760) % 8760; return [Math.floor(at / 24), at % 24] }
export const rowOf = (day, clock) => { const raw = day * 24 + clock; return Math.max(0, Math.min(8759, raw - legalOffset(raw - 1))) }
export const monthOfDay = day => { let month = 0; while (month < 11 && day * 24 >= monthStart(month + 1)) month++; return month }
export const sum = (series, from = 0, to = 8760) => { let total = 0; for (let i = from; i < to; i++) total += series[i]; return total }
export const quiet = () => matchMedia('(prefers-reduced-motion: reduce)').matches
export const text = (x, y, content, cls, anchor = 'start') => s('text' + (cls ? '.' + cls.split(' ').join('.') : ''), { x, y, 'text-anchor': anchor }, content)

/** Runs step(0…1) over a duration, or jumps to the end when less motion is asked for. */
export function animate(duration, step, done) {
  let frame
  if (quiet()) { step(1); done?.(); return () => {} }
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

/** Pushes label centres apart, keeping their order and staying inside [low, high]. */
export function spread(items, low, high) {
  for (let i = 0; i < items.length; i++) items[i].at = Math.max(items[i].at, i ? items[i - 1].at + (items[i - 1].room + items[i].room) / 2 : low + items[i].room / 2)
  const last = items.at(-1)
  if (last && last.at + last.room / 2 > high) {
    last.at = high - last.room / 2
    for (let i = items.length - 2; i >= 0; i--) items[i].at = Math.min(items[i].at, items[i + 1].at - (items[i].room + items[i + 1].room) / 2)
  }
}
