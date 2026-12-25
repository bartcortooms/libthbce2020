// The ground outside, where it stands higher than the floor inside: a house built into a slope. It is said wall by wall.
import { L } from './i18n.ts'
import { coveredBy } from './plan-garage.ts'
import { indexOf, metres, reach } from './plan-house.ts'
import type { Floor } from './plan-house.ts'

/** From the floor inside to the underside of the slab. Nobody is asked for it. */
export const slabM = 0.25
/** The parts of the outer walls with soil against them, from the left end of each wall. The garage takes its own part. */
export function soilOn(floor: Floor, joined: (i: number) => boolean) {
  return floor.walls.flatMap(({ soil }, i) => {
    if (!soil || joined(i)) return []
    const [from, to] = reach(floor, i),
      [start, end] = coveredBy(floor, i) ?? [from, from],
      parts = [
        [from, start],
        [Math.max(from, end), to]
      ].filter(([a, b]) => b - a > 0.05)
    return parts.length ? [{ wall: i, height: soil, parts }] : []
  })
}
/** Why the page cannot calculate this soil, in words. */
export function soilTrouble(floor: Floor, joined: (i: number) => boolean, ceiling: number) {
  for (const { wall, height } of soilOn(floor, joined)) {
    if (height > ceiling + 1e-6)
      return L(
        `La terre monte au plus jusqu’au plafond (${metres(ceiling)} m).`,
        `The soil goes up to the ceiling at most (${metres(ceiling)} m).`
      )
    if (
      floor.openings.some(
        item => item.level === 'ground' && indexOf(floor, item.wall) === wall && item.sill < height - 1e-6
      )
    )
      return L(
        'Une fenêtre ou une porte de ce mur serait sous la terre.',
        'A window or a door of this wall would be below the soil.'
      )
  }
}
