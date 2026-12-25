// A heat pump on the ground: the ways to use it, and the floor that the ground can cool in summer. The machine, the probe
// and the ground are the round values of the library's own example. The method has no default for them.
import { exampleGroundCooling } from '../../dist/index.js'
import type { Heat } from './types.ts'

/** One choice in the list: what it heats, and whether it also cools, is asked under it. */
export const grounds = ['ground', 'ground-floor', 'ground-cooled'] as const
export type Ground = (typeof grounds)[number]
export const isGround = (heat: Heat): heat is Ground => (grounds as readonly Heat[]).includes(heat)
/** The probe and the ground of every house with such a heat pump. */
export const probe = (() => {
  const { minimumGroundC, maximumGroundC, totalLengthM } = exampleGroundCooling().installation.hp.groundSource
  return { minimumGroundC, maximumGroundC, totalLengthM }
})()
/** The floor of the example, whose pipes take up the heat of the rooms. */
const exampleFloorM2 = 76

interface Cooled {
  hp?: {
    groundCooling?: {
      floor: { exchangeWPerK: number; exchangeAtLowFlowWPerK: number; nominalFlowM3PerHour: number }
      exchanger: { exchangeWPerK: number; groundFlowM3PerHour: number }
      pump: { powerW: number }
    }
  }
}
/** The floor that the ground cools, with its water, its exchanger and its pump, for a slab of another size. In place. */
export function coolSlab(installation: object, slabM2: number) {
  const cooling = (installation as Cooled).hp?.groundCooling
  if (!cooling) return
  const scale = (part: object, ...keys: string[]) => {
    const values = part as Record<string, number>
    for (const key of keys) values[key] = Number(((values[key] * slabM2) / exampleFloorM2).toFixed(3))
  }
  scale(cooling.floor, 'exchangeWPerK', 'exchangeAtLowFlowWPerK', 'nominalFlowM3PerHour')
  scale(cooling.exchanger, 'exchangeWPerK', 'groundFlowM3PerHour')
  scale(cooling.pump, 'powerW')
}
/**
 * What the cooled floor does to DH in the library's own example, with its probe and with ground as warm in summer as it can
 * be near the surface. Without temperatures the floor is not cooled. A test calculates these again.
 */
export const libraryExample: readonly { groundC?: readonly [winter: number, summer: number]; dh: number }[] = [
  { dh: 1765 },
  { groundC: [probe.minimumGroundC, probe.maximumGroundC], dh: 201 },
  { groundC: [5, 17], dh: 1194 }
]
