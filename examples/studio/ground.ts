// A heat pump on the ground and the ways to use it. The machine, the probe
// and the ground are the round values of the library's own example. The method has no default for them.
import { exampleGroundCooling } from '../../dist/index.js'
import type { Heat } from './types.ts'

/** One choice in the list: what it heats is asked under it. */
export const grounds = ['ground', 'ground-floor'] as const
export type Ground = (typeof grounds)[number]
export const isGround = (heat: Heat): heat is Ground => (grounds as readonly Heat[]).includes(heat)
/** The probe and the ground of every house with such a heat pump. */
export const probe = (() => {
  const { minimumGroundC, maximumGroundC, totalLengthM } = exampleGroundCooling().installation.hp.groundSource
  return { minimumGroundC, maximumGroundC, totalLengthM }
})()
