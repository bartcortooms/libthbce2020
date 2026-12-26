// The garage of a drawn plan: where it stands, what it covers, and what is assumed of it. It is unheated and stands on the
// ground against one wall, or in the hollow corner of an L.
import { L } from './i18n.ts'
import { along, boxOf, cm, ends, indexOf, lengthOf, metres, openingsOf, outward, reach } from './plan-house.ts'
import { beyond, overGarage } from './plan-upper.ts'
import type { Floor, Garage, GarageOpening, Plan, XY } from './plan-house.ts'

/** One car, along the end of a house: nobody said it, so it is drawn as a guess. */
export const usualGarage = { w: 6, d: 3.5, height: 2.5 }
export const garageLimits = { w: [2, 12], d: [2, 12], height: [2, 4] } as const
const within = (value: number, [least, most]: readonly [number, number]) => value >= least && value <= most
/** Under one slope: how high it can be against the house, and how much it rises for each metre where nobody said it. */
export const highLimits = [2.2, 6] as const
const usualRise = 0.3
export const highOf = (garage: Garage) => garage.high ?? cm(heightOf(garage) + garage.d * usualRise)
export const openingLimits = { w: [0.3, 6], h: [0.3, 3.5], sill: [0, 3] } as const
export const garageOpeningFits = ({ side, at, w, h, sill }: GarageOpening) =>
  side < 4 && at >= 0 && within(w, openingLimits.w) && within(h, openingLimits.h) && within(sill, openingLimits.sill)
export const garageFits = ({ w, d, height = usualGarage.height, high, openings = [] }: Garage) =>
  within(w, garageLimits.w) &&
  within(d, garageLimits.d) &&
  within(height, garageLimits.height) &&
  (high === undefined || (within(high, highLimits) && high > height)) &&
  openings.every(garageOpeningFits)
export const sideLength = ({ w, d }: Garage, side: number) => (side % 2 ? w : d)
/** How high its walls are at each of its corners: at the house on the left, the two far ones, at the house on the right. */
export function topsOf(garage: Garage, height = heightOf(garage)) {
  const high = garage.roof === 'lean' ? highOf(garage) : height
  return [high, height, height, high]
}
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
  // Its doors and windows stay within their wall.
  for (const item of garage.openings ?? [])
    item.at = cm(Math.max(0, Math.min(item.at, sideLength(garage, item.side) - item.w)))
}
/** Why one of its doors or windows cannot be there, in words. */
function openingTrouble(floor: Plan, garage: Garage, corners: XY[]) {
  const { openings = [] } = garage,
    tops = topsOf(garage)
  for (const [i, { side, at, w, h, sill }] of openings.entries()) {
    const long = sideLength(garage, side),
      top = (u: number) => tops[side] + ((tops[(side + 1) % 4] - tops[side]) * u) / long
    if (at + w > long + 1e-6)
      return L('Cette ouverture dépasserait du mur du garage.', 'This opening would go past the wall of the garage.')
    if (sill + h > Math.min(top(at), top(at + w)) + 1e-6)
      return L('Cette ouverture monterait plus haut que le mur du garage.', 'This opening would be higher than the wall of the garage.') // prettier-ignore
    if (openings.some((other, k) => k < i && other.side === side && other.at < at + w && other.at + other.w > at))
      return L(
        'Deux ouvertures du garage seraient au même endroit.',
        'Two openings of the garage would be in one place.'
      )
    const [a, b] = [corners[side], corners[(side + 1) % 4]],
      spot = (u: number) => [0, 1].map(axis => a[axis] + ((b[axis] - a[axis]) * u) / long),
      [p, q] = [spot(at), spot(at + w)],
      behind = floor.pts.some((_, k) => {
        const wall = boxOf(ends(floor, k)),
          flat = (axis: 0 | 1, low: number, high: number) =>
            Math.min(p[axis], q[axis]) < high + 0.005 && Math.max(p[axis], q[axis]) > low - 0.005,
          over = Math.max(
            Math.min(Math.max(p[0], q[0]), wall.x1) - Math.max(Math.min(p[0], q[0]), wall.x0),
            Math.min(Math.max(p[1], q[1]), wall.y1) - Math.max(Math.min(p[1], q[1]), wall.y0)
          )
        return over > 0.005 && flat(0, wall.x0, wall.x1) && flat(1, wall.y0, wall.y1)
      })
    if (behind) return L('Cette ouverture serait contre la maison.', 'This opening would be against the house.')
  }
}
/** Why one slope from the house cannot stand beside an upper floor, in words. */
function leanTrouble(floor: Plan, garage: Garage, corners: XY[], ceiling: number) {
  if (overGarage(floor) > 1e-6)
    return L(
      'Des pièces de l’étage sont sur le garage : son toit ne peut pas monter contre la maison.',
      'Rooms of the upper floor stand on the garage: its roof cannot rise against the house.'
    )
  const high = highOf(garage) - ceiling - storeyGap,
    level = floor.upper ?? floor,
    hidden = openingsOf(floor).some(({ floor: own, opening }) => {
      if (own !== level || opening.level !== 'two' || opening.sill >= high) return false
      const [from, to] = coveredBy(own, indexOf(own, opening.wall), corners) ?? [0, 0]
      return opening.at < to && opening.at + opening.w > from
    })
  if (hidden)
    return L(
      'Une fenêtre de l’étage serait derrière le toit du garage.',
      'A window of the upper floor would be behind the roof of the garage.'
    )
}
/** The floor between the storeys, in metres: a garage can go up to the rooms above it. */
const storeyGap = 0.3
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
  const wrong = openingTrouble(floor, garage, corners)
  if (wrong || !upstairs) return wrong
  if (overGarage(floor) > 1e-6 && garage.height !== undefined && garage.height < ceiling - 1e-6)
    return L(
      `Sous des pièces, le garage monte au moins jusqu’à leur plancher : ${metres(ceiling)} m.`,
      `Under rooms, the garage goes up to their floor at least: ${metres(ceiling)} m.`
    )
  const most = ceiling + storeyGap
  if (heightOf(garage) > most + 1e-6)
    return L(
      'Le garage monterait le long de l’étage : la page ne le calcule pas.',
      'The garage would rise along the upper floor: the page does not calculate that.'
    )
  if (garage.roof === 'lean') return leanTrouble(floor, garage, corners, ceiling)
  if (garage.roof === 'sloped')
    return L(
      'Le toit en pente du garage monterait le long de l’étage : la page ne le calcule pas.',
      'The sloped roof of the garage would rise along the upper floor: the page does not calculate that.'
    )
}
/**
 * What the calculation asks of the garage. Its free walls and its roof follow from the drawing. The ridge of a sloped roof
 * runs away from the house: the gable at the far end is a wall more, the one at the house has the house behind it. What lies
 * under rooms of the upper floor is no roof. One slope from the house has its higher wall there. `against` is how high the
 * garage covers the wall of the ground floor: what it covers of an upper floor is counted as outdoors.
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
    high = roof === 'lean' ? highOf(garage) : height,
    slope = roof === 'flat' ? 0 : roof === 'lean' ? (high - height) / d : Math.tan((main.pitch * Math.PI) / 180),
    against = main.upstairs ? Math.min(high, Math.max(height, main.ceiling + storeyGap)) : high,
    home = indexOf(floor, garage.wall),
    // The area of its walls that the house covers.
    touched = floor.pts.reduce((sum, _, i) => {
      const [from, to] = coveredBy(floor, i) ?? [0, 0]
      return sum + (to - from) * (i === home ? high : (high + height) / 2)
    }, 0),
    open = above ? beyond(cornersOf(floor)!, floor.upper!.pts) : w * d,
    walls = (w + d) * (high + height) - touched,
    outerM2 = walls + open * Math.hypot(1, slope) + (roof === 'sloped' ? (w * w * slope) / 4 : 0)
  return { height, high, against, roof, slope, insulated: garage.insulated ?? false, outerM2 }
}
