// The roof of one pitch over any right-angled outline, with gables or hips.
// At a place the roof is as high as half the largest square around it that fits in the outline. A gable wall does not
// count for that square: its wing is taken as longer, and the roof is cut off again at the wall.
import { EAVES, VERGE } from './house-measures.ts'
import type { Point } from './model.ts'

interface Slope {
  /** Corners in plan with their height above the walls, for a pitch of 1. */
  corners: [Point, number][]
}
const at = <Item>(list: readonly Item[], i: number) => list[(i + list.length) % list.length]
const way = (a: Point, b: Point): Point => [Math.sign(b[0] - a[0]), Math.sign(b[1] - a[1])]
const long = (a: Point, b: Point) => Math.hypot(b[0] - a[0], b[1] - a[1])
const turn = (pts: readonly Point[], i: number) => {
  const a = way(at(pts, i - 1), pts[i]),
    b = way(pts[i], at(pts, i + 1))
  return a[0] * b[1] - a[1] * b[0]
}
type Box = [x0: number, x1: number, y0: number, y1: number]
/** Whether an upright box lies in the outline. */
function holds(pts: readonly Point[], [x0, x1, y0, y1]: Box) {
  const e = 1e-6,
    x = (x0 + x1) / 2,
    y = (y0 + y1) / 2
  let within = false
  for (const [i, [ax, ay]] of pts.entries()) {
    const [bx, by] = at(pts, i + 1)
    if (Math.min(ax, bx) < x1 - e && Math.max(ax, bx) > x0 + e && Math.min(ay, by) < y1 - e && Math.max(ay, by) > y0 + e) return false // prettier-ignore
    if (ay > y !== by > y && x < ax) within = !within
  }
  return within
}
/** The walls with a gable over them, by the rule that the library calculates with (AMB-576). */
export function gablesIn(pts: readonly Point[]): number[] {
  if (pts.length === 4) return long(pts[0], pts[1]) >= long(pts[1], pts[2]) ? [1, 3] : [0, 2]
  const first = pts.findIndex((_, i) => turn(pts, i) < 0),
    found: number[] = []
  for (let k = 0; k < pts.length; k++) {
    const i = (first + k) % pts.length,
      [a, b] = [pts[i], at(pts, i + 1)],
      [x, y] = way(a, b),
      w = long(a, b),
      c: Point = [b[0] - y * w, b[1] + x * w]
    if (turn(pts, i) < 0 || turn(pts, (i + 1) % pts.length) < 0) continue
    if (found.at(-1) === (i + pts.length - 1) % pts.length) continue
    if (holds(pts, [Math.min(a[0], c[0]), Math.max(a[0], c[0]), Math.min(a[1], c[1]), Math.max(a[1], c[1])])) found.push(i) // prettier-ignore
  }
  return found
}
/** The outline with each wall moved out by its own distance. */
const grown = (pts: readonly Point[], by: (i: number) => number) =>
  pts.map((p, i): Point => {
    const before = (i + pts.length - 1) % pts.length,
      [ax, ay] = way(pts[before], p),
      [bx, by_] = way(p, at(pts, i + 1))
    return [p[0] + ay * by(before) + by_ * by(i), p[1] - ax * by(before) - bx * by(i)]
  })
const pairs = (values: number[]) => {
  const list = [...new Set(values)].toSorted((a, b) => a - b)
  return list.flatMap((a, i) => list.slice(i + 1).map((b): [number, number] => [a, b]))
}
/** The largest upright boxes in an outline. */
function boxesIn(pts: readonly Point[]): Box[] {
  const all = pairs(pts.map(([x]) => x)).flatMap(([x0, x1]) =>
    pairs(pts.map(([, y]) => y)).flatMap(([y0, y1]) => (holds(pts, [x0, x1, y0, y1]) ? [[x0, x1, y0, y1] as Box] : []))
  )
  return all.filter(a => !all.some(b => b !== a && b[0] <= a[0] && b[1] >= a[1] && b[2] <= a[2] && b[3] >= a[3]))
}
/** Each side of a box as a slope: metres in from it. */
const sidesOf = ([x0, x1, y0, y1]: Box): [number, number, number][] => [[1, 0, -x0], [-1, 0, x1], [0, 1, -y0], [0, -1, y1]] // prettier-ignore
type Plane = [number, number, number]
const rise = ([a, b, c]: Plane, [x, y]: Point) => a * x + b * y + c
const lerp = (p: Point, q: Point, t: number): Point => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]
/** Cuts convex pieces along a line. */
const cutAlong = (cells: Point[][], line: Plane) =>
  cells.flatMap(cell => {
    const sides = cell.map(p => rise(line, p))
    if (sides.every(d => d < 1e-7) || sides.every(d => d > -1e-7)) return [cell]
    const half = (sign: number) =>
      cell.flatMap((p, i) => {
        const [d, e] = [sides[i] * sign, at(sides, i + 1) * sign],
          here = d > -1e-7 ? [p] : []
        return (d > 1e-7 && e < -1e-7) || (d < -1e-7 && e > 1e-7)
          ? [...here, lerp(p, at(cell, i + 1), d / (d - e))]
          : here
      })
    return [half(1), half(-1)]
  })
const name = ([x, y]: Point) => Math.round(x * 1e4) + ' ' + Math.round(y * 1e4)
/** The outlines of touching pieces together. */
function joined(cells: Point[][]): Point[][] {
  const edges = new Map<string, { from: Point; to: Point }>()
  for (const cell of cells)
    for (const [i, from] of cell.entries()) {
      const to = at(cell, i + 1),
        [a, b] = [name(from), name(to)]
      if (a === b) continue
      if (edges.has(b + '>' + a)) edges.delete(b + '>' + a)
      else edges.set(a + '>' + b, { from, to })
    }
  const rings: Point[][] = []
  while (edges.size) {
    const [key, first] = [...edges][0],
      ring = [first.from]
    edges.delete(key)
    let { to } = first
    while (name(to) !== name(ring[0])) {
      ring.push(to)
      const next = [...edges].find(([, { from }]) => name(from) === name(to))
      if (!next) break
      edges.delete(next[0])
      ;({ to } = next[1])
    }
    // Corners where it goes straight on are left out.
    rings.push(
      ring.filter((p, i) => {
        const [a, b] = [at(ring, i - 1), at(ring, i + 1)]
        return Math.abs((p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0])) > 1e-6
      })
    )
  }
  return rings
}
const made = new Map<string, { slopes: Slope[]; top: number }>()
export function roofOver(pts: readonly Point[], gables: readonly number[]) {
  const key = JSON.stringify([pts, gables]),
    known = made.get(key)
  if (known) return known
  const isGable = (i: number) => gables.includes(i),
    cover = grown(pts, i => (isGable(i) ? VERGE : EAVES)),
    whole = grown(pts, i => (isGable(i) ? long(pts[i], at(pts, i + 1)) + 2 : EAVES)),
    boxes = boxesIn(whole).map(sidesOf),
    planes = [...new Map(boxes.flat().map(plane => [plane.map(v => v.toFixed(4)).join(), plane])).values()],
    xs = [...new Set(cover.map(([x]) => x))].toSorted((a, b) => a - b),
    ys = [...new Set(cover.map(([, y]) => y))].toSorted((a, b) => a - b)
  let cells = xs.slice(1).flatMap((x1, i) =>
    ys.slice(1).flatMap((y1, k): Point[][] => {
      const [x0, y0] = [xs[i], ys[k]]
      return holds(cover, [x0, x1, y0, y1]) ? [[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]] : [] // prettier-ignore
    })
  )
  planes.forEach((p, i) => {
    for (const q of planes.slice(i + 1)) cells = cutAlong(cells, [p[0] - q[0], p[1] - q[1], p[2] - q[2]])
  })
  const over = new Map<Plane, Point[][]>(),
    planeAt = (p: Point) => {
      let best = -Infinity,
        found = planes[0]
      for (const box of boxes) {
        const low = box.reduce((a, b) => (rise(b, p) < rise(a, p) ? b : a)),
          high = rise(low, p)
        if (high > best + 1e-7) [best, found] = [high, low]
      }
      return planes.find(plane => plane.every((v, i) => Math.abs(v - found[i]) < 1e-4))!
    }
  for (const cell of cells) {
    const middle: Point = [0, 1].map(axis => cell.reduce((sum, p) => sum + p[axis], 0) / cell.length) as [
        number,
        number
      ],
      plane = planeAt(middle)
    over.set(plane, [...(over.get(plane) ?? []), cell])
  }
  const slopes = [...over].flatMap(([plane, list]) =>
      joined(list).map(ring => ({ corners: ring.map((p): [Point, number] => [p, rise(plane, p) - EAVES]) }))
    ),
    result = { slopes, top: Math.max(...slopes.flatMap(({ corners }) => corners.map(([, z]) => z))) }
  if (made.size > 60) made.delete(made.keys().next().value!)
  made.set(key, result)
  return result
}
