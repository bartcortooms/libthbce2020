// Which rules the page calculates with: those that official results seem to follow, as far as we know them, or the text as
// it was published (docs/official-results.md). One choice holds for every figure and picture, and for every house.
import type { Rules } from './types.ts'

const key = 'atelier.rules',
  usual: Rules = 'closest'
let chosen: Rules = usual
try {
  if (localStorage.getItem(key) === 'text') chosen = 'text'
} catch {
  /* storage can be unavailable from disk */
}
export const rules = () => chosen
export const otherRules = (): Rules => (chosen === 'text' ? 'closest' : 'text')
export function keepRules(value: Rules) {
  chosen = value
  try {
    if (value === usual) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
  } catch {
    /* optional */
  }
}
/** What the name of a year says about its rules. The usual ones need no word. */
export const mark = (own: Rules = chosen) => (own === usual ? '' : ' rules=' + own)
