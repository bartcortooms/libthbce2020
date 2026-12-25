// The garage of a drawn plan: where it stands, what it covers, and what is assumed of it. It is unheated and stands on the
// ground against one wall, or in the hollow corner of an L.
import { L } from './i18n.ts'
import { along, boxOf, cm, ends, indexOf, lengthOf, metres, outward, reach } from './plan-house.ts'
import { beyond, overGarage } from './plan-upper.ts'
import type { Floor, Garage, Plan, XY } from './plan-house.ts'

/** One car, along the end of a house: nobody said it, so it is drawn as a guess. */
export const usualGarage = { w: 6, d: 3.5, height: 2.5 }
export const garageLimits = { w: [2, 12], d: [2, 12], height: [2, 4] } as const
const within = (value: number, [least, most]: readonly [number, number]) => value >= least && value <= most
export const garageFits = ({ w, d, height = usualGarage.height }: Garage) =>
  within(w, garageLimits.w) && within(d, garageLimits.d) && within(height, garageLimits.height)
export const heightOf = ({ height }: Garage) => height ?? usualGarage.height

/** The corners of what stands against a wall, clockwise from where it leaves that wall. */
export function placedOn(floor: Floor, item: Pick<Garage, 'wall' | 'at' | 'w' | 'd'> | undefined): XY[] | undefined {
  const i = item ? indexOf(floor, item.wall) : -1
  if (!item || i < 0) return
  const [a] = ends(floor, i),
    t = along(floor, i),
    o = outward(floor, i),
    at = (u: number, v: number): XY => [cm(a[0] + t[0] * u + o[0] * v), cm(a[1] + t[1] * u + o[1] * v)],
    { at: from, w, d } = item
  return [at(from, 0), at(from, d), at(from + w, d), at(from + w, 0)]
}
export const cornersOf = (floor: Floor) => placedOn(floor, floor.garage)
/** The part of a wall that has the garage before it, from the left end of the wall. */
export function coveredBy(floor: Floor, i: number, corners = cornersOf(floor)): [from: number, to: number] | undefined {
  if (!corners) return
  const [a] = ends(floor, i),
    t = along(floor, i),
    o = outward(floor, i),
    us = corners.map(([x, y]) => (x - a[0]) * t[0] + (y - a[1]) * t[1]),
    vs = corners.map(([x, y]) => (x - a[0]) * o[0] + (y - a[1]) * o[1]),
    from = Math.max(0, Math.min(...us)),
    to = Math.min(lengthOf(floor, i), Math.max(...us))
  return Math.abs(Math.min(...vs)) < 0.005 && to - from > 0.005 ? [cm(from), cm(to)] : undefined
}
/** The garage stays before its wall. One that is wider than the wall goes past its ends. */
export function settleGarage(floor: Floor) {
  const { garage } = floor
  if (!garage) return
  const i = indexOf(floor, garage.wall)
  if (i < 0) return void delete floor.garage
  const spare = lengthOf(floor, i) - garage.w
  garage.at = cm(Math.max(Math.min(0, spare), Math.min(garage.at, Math.max(0, spare))))
}
/** Why the page cannot calculate this garage, in words. */
export function garageTrouble(floor: Plan, joined: (i: number) => boolean, ceiling: number, upstairs: boolean) {
  const { garage } = floor,
    corners = cornersOf(floor)
  if (!garage || !corners) return
  const { x0, x1, y0, y1 } = boxOf(corners),
    enters = floor.pts.some((_, i) => {
      const wall = boxOf(ends(floor, i))
      return wall.x0 < x1 - 0.005 && wall.x1 > x0 + 0.005 && wall.y0 < y1 - 0.005 && wall.y1 > y0 + 0.005
    })
  if (enters) return L('Le garage entrerait dans la maison.', 'The garage would stand in the house.')
  const covered = floor.pts.map((_, i) => coveredBy(floor, i)),
    home = indexOf(floor, garage.wall),
    [first, last] = reach(floor, home),
    [from, to] = covered[home] ?? [0, 0]
  if (Math.min(to, last) - Math.max(from, first) < 0.4)
    return L('Le garage ne toucherait plus la maison.', 'The garage would no longer touch the house.')
  if (covered.some((span, i) => span && joined(i)))
    return L(
      'Ce côté touche la maison voisine : il n’y a pas de place pour un garage.',
      'This side touches the neighbour’s house: there is no place for a garage.'
    )
  if (!upstairs) return
  if (overGarage(floor) > 1e-6 && garage.height !== undefined && garage.height < ceiling - 1e-6)
    return L(
      `Sous des pièces, le garage monte au moins jusqu’à leur plancher : ${metres(ceiling)} m.`,
      `Under rooms, the garage goes up to their floor at least: ${metres(ceiling)} m.`
    )
  const most = ceiling + 0.3
  if (heightOf(garage) > most + 1e-6)
    return L(
      'Le garage monterait le long de l’étage : la page ne le calcule pas.',
      'The garage would rise along the upper floor: the page does not calculate that.'
    )
  if (garage.roof === 'sloped')
    return L(
      'Le toit en pente du garage monterait le long de l’étage : la page ne le calcule pas.',
      'The sloped roof of the garage would rise along the upper floor: the page does not calculate that.'
    )
}
/**
 * What the calculation asks of the garage. Its free walls and its roof follow from the drawing. The ridge of a sloped roof
 * runs away from the house: the gable at the far end is a wall more, the one at the house has the house behind it. What lies
 * under rooms of the upper floor is no roof.
 */
export function garageFacts(
  floor: Plan,
  main: { roof: 'flat' | 'sloped'; pitch: number; ceiling: number; upstairs: boolean }
) {
  const garage = floor.garage!,
    { w, d } = garage,
    above = main.upstairs ? overGarage(floor) : 0,
    height = garage.height ?? (above ? Math.max(usualGarage.height, main.ceiling) : usualGarage.height),
    roof = garage.roof ?? main.roof,
    slope = roof === 'flat' ? 0 : Math.tan((main.pitch * Math.PI) / 180),
    touched = floor.pts.reduce((sum, _, i) => {
      const [from, to] = coveredBy(floor, i) ?? [0, 0]
      return sum + to - from
    }, 0),
    open = above ? beyond(cornersOf(floor)!, floor.upper!.pts) : w * d,
    outerM2 = (2 * (w + d) - touched) * height + open * Math.hypot(1, slope) + (w * w * slope) / 4
  return { height, roof, slope, insulated: garage.insulated ?? false, outerM2 }
}
