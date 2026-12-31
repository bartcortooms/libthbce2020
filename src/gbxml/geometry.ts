// Plane geometry for the reader. Lengths in metres. Every tolerance here is our own choice.
import type { XY, XYZ } from './types.js'

export const degrees = (radians: number) => (radians * 180) / Math.PI
export const turnOf = (angle: number) => { const turn = ((angle % 360) + 360) % 360; return turn > 359.9999 ? 0 : turn }
export const dot = (a: XY, b: XY) => a[0] * b[0] + a[1] * b[1]
/** The largest and the smallest without spreading a long list over arguments. */
export const least = (values: Iterable<number>) => { let out = Infinity; for (const value of values) out = Math.min(out, value); return out }
export const most = (values: Iterable<number>) => { let out = -Infinity; for (const value of values) out = Math.max(out, value); return out }
export const total = (values: Iterable<number>) => { let out = 0; for (const value of values) out += value; return out }

export interface Plane { normal: XYZ; areaM2: number }
/** The unit normal by the right-hand rule, and the area (Newell). Measured from the first point, so that a drawing far from its origin keeps its precision. */
export function planeOf(points: readonly XYZ[]): Plane {
  const [o] = points, sum: XYZ = [0, 0, 0]
  if (!o) return { normal: sum, areaM2: 0 }
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length]!, [a, b, c] = [p[0] - o[0], p[1] - o[1], p[2] - o[2]], [d, e, f] = [q[0] - o[0], q[1] - o[1], q[2] - o[2]]
    sum[0] += (b * f - c * e) / 2
    sum[1] += (c * d - a * f) / 2
    sum[2] += (a * e - b * d) / 2
  })
  const areaM2 = Math.hypot(...sum)
  return { normal: areaM2 ? [sum[0] / areaM2, sum[1] / areaM2, sum[2] / areaM2] : sum, areaM2 }
}
export const flat = (points: readonly XYZ[]): XY[] => points.map(([x, y]) => [x, y])
/** Positive when the outline runs anticlockwise. */
export function signedArea(points: readonly XY[]): number {
  const { normal, areaM2 } = planeOf(points.map(([x, y]) => [x, y, 0]))
  return normal[2] * areaM2
}
export const middleOf = (points: readonly XY[]): XY => [total(points.map(([x]) => x)) / points.length, total(points.map(([, y]) => y)) / points.length]

/** The part of a polygon between two heights. */
export function between(points: readonly XYZ[], low: number, high: number): XYZ[] {
  const cut = (list: readonly XYZ[], inside: (z: number) => boolean, at: number) => list.flatMap((p, i) => {
    const q = list[(i + 1) % list.length]!, out: XYZ[] = inside(p[2]) ? [p] : []
    if (inside(p[2]) !== inside(q[2]) && p[2] !== at && q[2] !== at) {
      const share = (at - p[2]) / (q[2] - p[2])
      out.push([p[0] + share * (q[0] - p[0]), p[1] + share * (q[1] - p[1]), at])
    }
    return out
  })
  const above = Number.isFinite(low) ? cut(points, z => z >= low, low) : points
  return Number.isFinite(high) ? cut(above, z => z <= high, high) : [...above]
}

export function contains(outline: readonly XY[], [x, y]: XY): boolean {
  let inside = false
  outline.forEach(([ax, ay], i) => {
    const [bx, by] = outline[(i + 1) % outline.length]!
    if (ay > y !== by > y && x < ax + ((y - ay) / (by - ay)) * (bx - ax)) inside = !inside
  })
  return inside
}
/** Corners nearer than this are one. */
const snapM = 0.02
/** More corners than this are not joined: the work grows with their square. */
const mostCorners = 600
/**
 * The outlines round polygons that lie side by side: an edge that two of them share, in opposite directions, is none. They run
 * anticlockwise, the largest first. A hole is not among them, so compare the areas.
 */
export function outlinesOf(polygons: readonly (readonly XY[])[]): XY[][] {
  const corners: XY[] = [], numbered: number[][] = []
  for (const points of polygons) {
    const own: number[] = []
    for (const point of points) {
      const near = corners.findIndex(([x, y]) => Math.hypot(x - point[0], y - point[1]) < snapM)
      own.push(near < 0 ? corners.push(point) - 1 : near)
      if (corners.length > mostCorners) return []
    }
    numbered.push(signedArea(points) < 0 ? own.reverse() : own)
  }
  const edges = new Map<number, number[]>(), add = (a: number, b: number) => {
    const back = edges.get(b), at = back?.indexOf(a) ?? -1
    if (at >= 0) back!.splice(at, 1)
    else edges.set(a, [...(edges.get(a) ?? []), b])
  }
  for (const own of numbered) own.forEach((a, i) => {
    const b = own[(i + 1) % own.length]!
    if (a === b) return
    const stops = [a, ...cornersOn(corners, a, b), b]
    for (let k = 1; k < stops.length; k++) add(stops[k - 1]!, stops[k]!)
  })
  return loopsOf(edges).map(loop => straight(loop.map(i => corners[i]!))).map(points => ({ points, size: signedArea(points) }))
    .filter(({ size }) => size > 0.01).sort((a, b) => b.size - a.size).map(({ points }) => points)
}
/** The corners on the way from one to another, in order. */
function cornersOn(corners: readonly XY[], a: number, b: number): number[] {
  const [p, q] = [corners[a]!, corners[b]!], long = Math.hypot(q[0] - p[0], q[1] - p[1]), u: XY = [(q[0] - p[0]) / long, (q[1] - p[1]) / long]
  return corners.flatMap((c, i) => {
    const d: XY = [c[0] - p[0], c[1] - p[1]], along = dot(d, u)
    return i !== a && i !== b && along > 0 && along < long && Math.abs(d[0] * u[1] - d[1] * u[0]) < snapM ? [{ i, along }] : []
  }).sort((one, other) => one.along - other.along).map(({ i }) => i)
}
function loopsOf(edges: Map<number, number[]>): number[][] {
  const loops: number[][] = []
  for (const start of edges.keys()) while (edges.get(start)?.length) {
    const loop = [start]
    for (let at = edges.get(start)!.pop(); at !== undefined && at !== start; at = edges.get(at)?.pop()) loop.push(at)
    loops.push(loop)
  }
  return loops
}
/** Without the corners at which the outline does not turn. */
const straight = (points: readonly XY[]): XY[] => points.filter((p, i) => {
  const [a, b] = [points.at(i - 1)!, points[(i + 1) % points.length]!], long = Math.hypot(b[0] - a[0], b[1] - a[1])
  return long < 1e-6 || Math.abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) / long > 0.002
})
