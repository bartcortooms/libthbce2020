// By day or in the evening: the look of the page follows the computer until the visitor chooses one.
import { wear } from './color.ts'
import type { Look } from './color.ts'

const dark = () => globalThis.matchMedia?.('(prefers-color-scheme: dark)')
let chosen: Look | undefined
try {
  const saved = localStorage.getItem('studio.look')
  if (saved === 'day' || saved === 'night') chosen = saved
} catch {
  /* storage can be unavailable from disk */
}
export const look = (): Look => chosen ?? (dark()?.matches ? 'night' : 'day')
/** The stylesheet and the drawings take the colours of the look. What stands on the page has to be drawn again. */
export function dress() {
  wear(look())
  document.documentElement.dataset.look = look()
}
export function setLook(value: Look) {
  chosen = value
  try {
    localStorage.setItem('studio.look', value)
  } catch {
    /* optional */
  }
  dress()
}
export const onLookChange = (act: () => void) => dark()?.addEventListener('change', act)
