// The measures of the house in the pictures: its plinth, its eaves, and outlines that grow or carry a roof. In metres.
import { wingsOf } from './model.ts'
import type { Massing, Point } from './model.ts'

/** A corner in plan with its height. */
export type Corner = readonly [Point, number]
export const PLINTH = 0.4,
  PLINTH_DEPTH = 0.3 // ground slab: margin beyond the walls and visible thickness
export const EAVES = 0.4,
  VERGE = 0.3,
  SLAB = 0.24 // roof overhang at the eaves and gable ends, roof thickness
export const REVEAL = 0.2 // window set back from the wall face

export function polygonArea(points: Point[]) {
  let area = 0
  for (let i = 0; i < points.length; i++) {
    const [x1, y1] = points[i],
      [x2, y2] = points[(i + 1) % points.length]
    area += x1 * y2 - x2 * y1
  }
  return area / 2
}

/** Interior areas for a compact rectangle. Drawn plans use inspectDrawing's loss areas. */
export function measure(massing: Massing) {
  const { footprint, height, windows, ridge, ridgeAxis } = massing
  const walls = footprint.map(([x, y], i) => {
    const [a, b] = footprint[(i + 1) % footprint.length]
    const length = Math.hypot(a - x, b - y)
    const alongRidge = ridge !== undefined && (ridgeAxis === 'x' ? Math.abs(b - y) < 1e-9 : Math.abs(a - x) < 1e-9)
    const gable = ridge !== undefined && !alongRidge && !massing.attic ? (length * (ridge - height)) / 2 : 0
    const glazed = windows.filter(bay => bay.edge === i).reduce((sum, bay) => sum + bay.areaM2, 0)
    return length * height + gable - glazed
  })
  const area = Math.abs(polygonArea(footprint))
  return { walls, floor: area, roof: area }
}

/** Outward unit normal of edge a→b for a polygon of the given orientation (1 counter-clockwise). */
export function normal(a: Point, b: Point, orient: number): Point {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    length = Math.hypot(dx, dy) || 1
  return [(orient * dy) / length, (-orient * dx) / length]
}

/** Grow a polygon by a distance with mitred corners. */
export function offset(points: Point[], distance: number, orient: number) {
  return points.map((p, i): Point => {
    const prev = points[(i + points.length - 1) % points.length],
      next = points[(i + 1) % points.length]
    const n1 = normal(prev, p, orient),
      n2 = normal(p, next, orient)
    let mx = n1[0] + n2[0],
      my = n1[1] + n2[1]
    const length = Math.hypot(mx, my)
    if (length < 1e-9) [mx, my] = n1
    else {
      mx /= length
      my /= length
    }
    const scale = Math.min(3, 1 / Math.max(1e-3, mx * n1[0] + my * n1[1]))
    return [p[0] + mx * distance * scale, p[1] + my * distance * scale]
  })
}

/** One plane of the roof over an L, or a free gable, as corners on the drawing. */
export interface Plane {
  corners: Corner[]
  /** The way down, in plan. A gable has none: it faces the way of its wing. */
  down?: Point
  /** The wider wing is the first one. */
  wing: 0 | 1
}
/** Whether an edge of the outline runs between these two corners. */
export function isEdge(footprint: Point[], i: number, p: Point, q: Point) {
  const near = (one: Point, other: Point) => Math.hypot(one[0] - other[0], one[1] - other[1]) < 1e-6,
    [a, b] = [footprint[i], footprint[(i + 1) % footprint.length]]
  return (near(a, p) && near(b, q)) || (near(a, q) && near(b, p))
}
/**
 * Two ridges over an L with one pitch: a hip over the outer corner, a valley over the inner one, and a gable at the end
 * of each wing. `u` runs from the outer corner along the wider wing, `w` along the other one.
 */
export function overWings(footprint: Point[], height: number, pitch: number): Plane[] {
  const { corner, ends, widths } = wingsOf(footprint),
    // The wing along x is the wider one, or the axes change places.
    along = widths[0] >= widths[1] ? 0 : 1,
    [a, b] = along ? [widths[1], widths[0]] : widths,
    sign = [Math.sign(ends[0] - corner[0]), Math.sign(ends[1] - corner[1])],
    long = Math.abs(ends[along] - corner[along]),
    short = Math.abs(ends[1 - along] - corner[1 - along]),
    plan = (u: number, w: number): Point =>
      along ? [corner[0] + sign[0] * w, corner[1] + sign[1] * u] : [corner[0] + sign[0] * u, corner[1] + sign[1] * w],
    way = (u: number, w: number): Point => (along ? [sign[0] * w, sign[1] * u] : [sign[0] * u, sign[1] * w]),
    at = (u: number, w: number, over: number): Corner => [plan(u, w), height + over * pitch],
    e = EAVES,
    [U, W] = [long + VERGE, short + VERGE],
    top = at(a / 2, a / 2, a / 2),
    meet = at(b / 2, a - b / 2, b / 2),
    valley = at(b + e, a + e, -e)
  return [
    { wing: 1, corners: [at(0, short, 0), at(b, short, 0), at(b / 2, short, b / 2)] },
    { wing: 1, corners: [at(-e, W, -e), at(-e, -e, -e), top, meet, at(b / 2, W, b / 2)], down: way(-1, 0) },
    { wing: 1, corners: [valley, at(b + e, W, -e), at(b / 2, W, b / 2), meet], down: way(1, 0) },
    { wing: 0, corners: [at(long, 0, 0), at(long, a, 0), at(long, a / 2, a / 2)] },
    { wing: 0, corners: [at(-e, -e, -e), at(U, -e, -e), at(U, a / 2, a / 2), top], down: way(0, -1) },
    { wing: 0, corners: [at(U, a + e, -e), valley, meet, top, at(U, a / 2, a / 2)], down: way(0, 1) }
  ]
}
