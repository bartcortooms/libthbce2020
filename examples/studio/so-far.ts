// While the year adds up: how far it has come, for the parts of the left column that say it.
import { useEffect, useState } from 'preact/hooks'
import type { VNode } from 'preact'
import type { Figure } from './types.ts'

export interface SoFar {
  fig: Figure
  /** From the first of January to this day, in full for the headline, and short for the tab. */
  dates: string
  until: string
  value: string
  /** The part of the year's figure that is reached. */
  share: number
}
let now: SoFar | undefined
const listeners = new Set<(sum: SoFar | undefined) => void>()
export function tellSoFar(sum: SoFar | undefined) {
  now = sum
  for (const hear of listeners) hear(sum)
}
/** A part that is drawn again with every step of the sum. With `fig` it only hears of that figure. */
export function Adding({ fig, draw }: { fig?: Figure; draw: (sum: SoFar | undefined) => VNode }) {
  const [sum, hear] = useState(now)
  useEffect(() => {
    listeners.add(hear)
    return () => void listeners.delete(hear)
  }, [])
  return draw(sum && (!fig || sum.fig === fig) ? sum : undefined)
}
