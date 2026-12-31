// The roof of one pitch over any right-angled outline, with gables or hips: for a picture and for a file, not for the calculation.
// At a place the roof is as high as half the largest square around it that fits in the outline. A gable wall does not
// count for that square: its wing is taken as longer, and the roof is cut off again at the wall.
export type PlanXY = readonly [number, number]
/** A height that changes evenly over the plan: a·x + b·y + c. */
export type Slope = [a: number, b: number, c: number]
type Points = readonly PlanXY[]
type Box = [x0: number, x1: number, y0: number, y1: number]

const at = <Item>(list: readonly Item[], i: number) => list[(i + list.length) % list.length]!
const way = (a: PlanXY, b: PlanXY): PlanXY => [Math.sign(b[0] - a[0]), Math.sign(b[1] - a[1])]
const long = (a: PlanXY, b: PlanXY) => Math.hypot(b[0] - a[0], b[1] - a[1])
const turn = (pts: Points, i: number) => {
  const a = way(at(pts, i - 1), at(pts, i)), b = way(at(pts, i), at(pts, i + 1))
  return a[0] * b[1] - a[1] * b[0]
}
export const heightAt = ([a, b, c]: Slope, [x, y]: PlanXY) => a * x + b * y + c

/** Whether an upright box lies in the outline. */
export function holdsBox(pts: Points, [x0, x1, y0, y1]: Box): boolean {
  const e = 1e-6, x = (x0 + x1) / 2, y = (y0 + y1) / 2
  let within = false
  for (const [i, [ax, ay]] of pts.entries()) {
    const [bx, by] = at(pts, i + 1)
    if (Math.min(ax, bx) < x1 - e && Math.max(ax, bx) > x0 + e && Math.min(ay, by) < y1 - e && Math.max(ay, by) > y0 + e) return false
    if (ay > y !== by > y && x < ax) within = !within
  }
  return within
}
/** The walls with a gable over them, by the rule that the library calculates with (AMB-576). */
export function gablesIn(pts: Points): number[] {
  if (pts.length === 4) return long(pts[0]!, pts[1]!) >= long(pts[1]!, pts[2]!) ? [1, 3] : [0, 2]
  const first = pts.findIndex((_, i) => turn(pts, i) < 0), found: number[] = []
  for (let k = 0; k < pts.length; k++) {
    const i = (first + k) % pts.length, a = at(pts, i), b = at(pts, i + 1), [x, y] = way(a, b), w = long(a, b), c: PlanXY = [b[0] - y * w, b[1] + x * w]
    if (turn(pts, i) < 0 || turn(pts, (i + 1) % pts.length) < 0) continue
    if (found.at(-1) === (i + pts.length - 1) % pts.length) continue
    if (holdsBox(pts, [Math.min(a[0], c[0]), Math.max(a[0], c[0]), Math.min(a[1], c[1]), Math.max(a[1], c[1])])) found.push(i)
  }
  return found
}
/** The outline with each wall moved out by its own distance. */
export const grown = (pts: Points, by: (i: number) => number): PlanXY[] => pts.map((p, i) => {
  const before = (i + pts.length - 1) % pts.length, [ax, ay] = way(at(pts, before), p), [bx, by_] = way(p, at(pts, i + 1))
  return [p[0] + ay * by(before) + by_ * by(i), p[1] - ax * by(before) - bx * by(i)]
})
/** The outline over which the slopes are those of the roof: past each gable it goes on. */
export const pastGables = (pts: Points, isGable: (i: number) => boolean, eavesM: number) => grown(pts, i => isGable(i) ? long(at(pts, i), at(pts, i + 1)) + 2 : eavesM)

const ascending = (values: readonly number[]) => [...new Set(values)].sort((a, b) => a - b)
const pairs = (values: readonly number[]) => {
  const list = ascending(values)
  return list.flatMap((a, i) => list.slice(i + 1).map((b): [number, number] => [a, b]))
}
/** The largest upright boxes in an outline. */
function boxesIn(pts: Points): Box[] {
  const all = pairs(pts.map(([x]) => x)).flatMap(([x0, x1]) =>
    pairs(pts.map(([, y]) => y)).flatMap(([y0, y1]) => holdsBox(pts, [x0, x1, y0, y1]) ? [[x0, x1, y0, y1] as Box] : []))
  return all.filter(a => !all.some(b => b !== a && b[0] <= a[0] && b[1] >= a[1] && b[2] <= a[2] && b[3] >= a[3]))
}
/** Each side of a box as a slope: metres in from it. */
const sidesOf = ([x0, x1, y0, y1]: Box): Slope[] => [[1, 0, -x0], [-1, 0, x1], [0, 1, -y0], [0, -1, y1]]
const lerp = (p: PlanXY, q: PlanXY, t: number): PlanXY => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]

/** The boxes between these lines. */
export function gridBoxes(x: readonly number[], y: readonly number[]): Box[] {
  const xs = ascending(x), ys = ascending(y)
  return xs.slice(1).flatMap((x1, i) => ys.slice(1).map((y1, k): Box => [xs[i]!, x1, ys[k]!, y1]))
}
/** The corners of a box, anticlockwise. */
export const cornersOf = ([x0, x1, y0, y1]: Box): PlanXY[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]
/** Cuts convex pieces along a line, where a slope is 0. */
export const cutAlong = (cells: PlanXY[][], line: Slope): PlanXY[][] => cells.flatMap(cell => {
  const sides = cell.map(p => heightAt(line, p))
  if (sides.every(d => d < 1e-7) || sides.every(d => d > -1e-7)) return [cell]
  const half = (sign: number) => cell.flatMap((p, i) => {
    const d = sides[i]! * sign, e = at(sides, i + 1) * sign, here = d > -1e-7 ? [p] : []
    return (d > 1e-7 && e < -1e-7) || (d < -1e-7 && e > 1e-7) ? [...here, lerp(p, at(cell, i + 1), d / (d - e))] : here
  })
  return [half(1), half(-1)]
})
export const middleOf = (cell: Points): PlanXY => [0, 1].map(axis => cell.reduce((sum, p) => sum + p[axis]!, 0) / cell.length) as [number, number]

const name = ([x, y]: PlanXY) => Math.round(x * 1e4) + ' ' + Math.round(y * 1e4)
/** The outlines of touching pieces together. */
function joined(cells: PlanXY[][]): PlanXY[][] {
  const edges = new Map<string, { from: PlanXY, to: PlanXY }>()
  for (const cell of cells) for (const [i, from] of cell.entries()) {
    const to = at(cell, i + 1), [a, b] = [name(from), name(to)]
    if (a === b) continue
    if (edges.has(b + '>' + a)) edges.delete(b + '>' + a)
    else edges.set(a + '>' + b, { from, to })
  }
  const rings: PlanXY[][] = []
  while (edges.size) {
    const [key, first] = [...edges][0]!, ring = [first.from]
    edges.delete(key)
    let { to } = first
    while (name(to) !== name(ring[0]!)) {
      ring.push(to)
      const next = [...edges].find(([, { from }]) => name(from) === name(to))
      if (!next) break
      edges.delete(next[0])
      ;({ to } = next[1])
    }
    // Corners where it goes straight on are left out.
    rings.push(ring.filter((p, i) => {
      const [a, b] = [at(ring, i - 1), at(ring, i + 1)]
      return Math.abs((p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0])) > 1e-6
    }))
  }
  return rings
}

/** The slopes of a roof at 45° over `cover`: each with its plane and its outlines. `whole` is where they start, from `pastGables`. */
export function roofPlanes(cover: Points, whole: Points): { plane: Slope, outlines: PlanXY[][] }[] {
  const boxes = boxesIn(whole).map(sidesOf)
  const planes = [...new Map(boxes.flat().map(plane => [plane.map(v => v.toFixed(4)).join(), plane])).values()]
  const planeAt = (p: PlanXY) => {
    let best = -Infinity, found = planes[0]!
    for (const box of boxes) {
      const low = box.reduce((a, b) => heightAt(b, p) < heightAt(a, p) ? b : a), high = heightAt(low, p)
      if (high > best + 1e-7) [best, found] = [high, low]
    }
    return planes.find(plane => plane.every((v, i) => Math.abs(v - found[i]!) < 1e-4))!
  }
  let cells = gridBoxes(cover.map(([x]) => x), cover.map(([, y]) => y)).filter(box => holdsBox(cover, box)).map(cornersOf)
  planes.forEach((p, i) => {
    for (const q of planes.slice(i + 1)) cells = cutAlong(cells, [p[0] - q[0], p[1] - q[1], p[2] - q[2]])
  })
  const over = new Map<Slope, PlanXY[][]>()
  for (const cell of cells) {
    const plane = planeAt(middleOf(cell))
    over.set(plane, [...over.get(plane) ?? [], cell])
  }
  return [...over].map(([plane, list]) => ({ plane, outlines: joined(list) }))
}
