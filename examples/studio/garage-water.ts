// A hot water tank that stands in the garage: the same machine as in the house, with colder air around it.
import type { Water } from './types.ts'

const inside = { 'heat-pump-garage': 'heat-pump', 'tank-garage': 'tank' } as const
export type InGarage = keyof typeof inside
export const inGarage = (water: Water): water is InGarage => Object.hasOwn(inside, water)
/** The machine itself, wherever it stands. */
export const machineOf = (water: Water) => (inGarage(water) ? inside[water] : water)
/** The same machine in the garage, for the two that can stand there. */
export const garaged = (water: Water): Water | undefined =>
  (Object.keys(inside) as InGarage[]).find(key => inside[key] === water)
/** The pipe from the tank to the house that runs in the garage, in m. The method has no default. A value of our own. */
export const garagePipeM = 3
/** Puts the tank of a declaration in its garage, in place. */
export function toGarage(installation: object) {
  const { domesticHotWater: tank } = installation as {
    domesticHotWater: { location?: string; secondary: { outsidePipe?: unknown } }
  }
  tank.location = 'GARAGE'
  tank.secondary.outsidePipe = { length: garagePipeM }
}
