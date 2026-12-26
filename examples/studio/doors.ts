// The doors in the picture of a house: the entrance door of a plan, and the one of its garage, which the page places. They
// are only looked at. The calculation spreads the entrance door over the walls (own-house.ts), so a wall keeps its whole
// area here too, and the door is laid on it.
import { normal, polygonArea } from './house-measures.ts'
import type { Door, Massing, Point } from './model.ts'

/** The leaves of a door, one above the other: one for people, four panels for a car. In metres along the edge and up. */
export function leavesOf({ start, width, height, garage }: Door) {
  const count = garage ? 4 : 1,
    each = height / count
  return Array.from({ length: count }, (_, i) => [start, i * each, start + width, (i + 1) * each] as const)
}
/** How wide a border the door has around it, in metres. */
export const border = 0.09

const lengthOf = ([a, b]: readonly [Point, Point]) => Math.hypot(b[0] - a[0], b[1] - a[1])
/** Whether two parallel edges lie against each other over some length. */
function touches([a, b]: readonly [Point, Point], [p, q]: readonly [Point, Point]) {
  const size = lengthOf([a, b]),
    t = [(b[0] - a[0]) / size, (b[1] - a[1]) / size],
    from = ([x, y]: Point) => [(x - a[0]) * t[0] + (y - a[1]) * t[1], (y - a[1]) * t[0] - (x - a[0]) * t[1]],
    [one, other] = [from(p), from(q)]
  return (
    Math.max(Math.abs(one[1]), Math.abs(other[1])) < 0.01 &&
    Math.min(size, Math.max(one[0], other[0])) - Math.max(0, Math.min(one[0], other[0])) > 0.05
  )
}
/**
 * The doors of the garage. Where nobody said them, the page places one for a car: on a short side that stands free, the one that looks the same way as
 * the entrance door, or else the front of the house. A garage too narrow for a car gets none.
 */
export function garageDoor({ garage, footprint, doors = [] }: Massing): Door[] {
  if (!garage) return []
  if (garage.openings)
    return garage.openings.flatMap(({ kind, side, at, w, h }) =>
      kind === 'window'
        ? []
        : [{ edge: side, start: at, width: w, height: h, ...(kind === 'gate' ? { garage: true } : {}) }]
    )
  const { corners, height } = garage,
    edges = corners.map((a, i) => [a, corners[(i + 1) % corners.length]] as const),
    orient = polygonArea(corners) >= 0 ? 1 : -1,
    home = footprint.map((a, i) => [a, footprint[(i + 1) % footprint.length]] as const),
    ways = [...doors.map(({ edge }) => normal(...home[edge], polygonArea(footprint) >= 0 ? 1 : -1)), [0, -1] as Point],
    free = edges
      .map((edge, i) => ({ i, long: lengthOf(edge), way: normal(...edge, orient) }))
      .filter(({ i }) => !home.some(wall => touches(edges[i], wall))),
    least = Math.min(...free.map(({ long }) => long)),
    ends = free.filter(({ long }) => long < least + 0.01),
    chosen =
      ways
        .map(way => ends.find(item => item.way[0] * way[0] + item.way[1] * way[1] > 0.99))
        .find(item => item !== undefined) ?? ends[0],
    width = chosen && Math.min(chosen.long - 0.7, chosen.long >= 5.5 ? 4.8 : 2.4)
  if (!chosen || width! < 1.7) return []
  return [
    {
      edge: chosen.i,
      start: (chosen.long - width!) / 2,
      width: width!,
      height: Math.min(2.1, height - 0.3),
      garage: true
    }
  ]
}
