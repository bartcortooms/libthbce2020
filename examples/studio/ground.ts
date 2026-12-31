// A heat pump on the ground: the ways to use it, and the floor that the ground can cool in summer. The machine, the probe
// and the ground are the round values of the library's own example. The method has no default for them.
import { exampleGroundCooling } from '../../dist/index.js'
import type { Heat } from './types.ts'

/** What it heats, and whether it also cools the floor. */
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
      floor: {
        exchangeWPerK: number
        exchangeAtLowFlowWPerK: number
        nominalFlowM3PerHour: number
        shareFromBelow: number
      }
      exchanger: { exchangeWPerK: number; groundFlowM3PerHour: number }
      pump: { powerW: number }
    }
  }
}
/**
 * The floors that the ground cools, with their water, exchanger and pump, for another area than that of the example. `below`
 * turns the heat from under the floor of the example into that of all floors together. In place.
 */
export function coolFloors(installation: object, floorM2: number, below = (share: number) => share) {
  const cooling = (installation as Cooled).hp?.groundCooling
  if (!cooling) return
  const scale = (part: object, ...keys: string[]) => {
    const values = part as Record<string, number>
    for (const key of keys) values[key] = Number(((values[key] * floorM2) / exampleFloorM2).toFixed(3))
  }
  scale(cooling.floor, 'exchangeWPerK', 'exchangeAtLowFlowWPerK', 'nominalFlowM3PerHour')
  scale(cooling.exchanger, 'exchangeWPerK', 'groundFlowM3PerHour')
  scale(cooling.pump, 'powerW')
  cooling.floor.shareFromBelow = below(cooling.floor.shareFromBelow)
}
/**
 * What the cooled floor does to DH in the library's own example, with its probe and with ground as warm in summer as it can
 * be near the surface. Without temperatures the floor is not cooled. A test calculates these again.
 */
export const libraryExample: readonly { groundC?: readonly [winter: number, summer: number]; dh: number }[] = [
  { dh: 1770 },
  { groundC: [probe.minimumGroundC, probe.maximumGroundC], dh: 200 },
  { groundC: [5, 17], dh: 1196 }
]
