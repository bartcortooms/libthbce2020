// The pergola in the pictures: posts at its free corners, a beam round it, and what lies on it.
import type { Massing, Point } from './model.ts'
import type { Glazed } from './sunspace-frame.ts'

type Spot = [x: number, y: number, z: number]
const post = 0.12,
  beam = 0.16
/** How much of each step along its depth is open, and how long a step is, in metres. */
const open = { slats: [0.6, 0.36], leaves: [0.25, 0.5], none: [0.8, 0.75], full: [0, 1], cloth: [0, 1] } as const

/** Its cover first, then the beams and the posts, from `base` up. */
export function pergolaFrame(
  { corners, height, cover }: NonNullable<Massing['pergolas']>[number],
  base: number
): Glazed[] {
  const [a, b, , d] = corners,
    deep = Math.hypot(b[0] - a[0], b[1] - a[1]),
    wide = Math.hypot(d[0] - a[0], d[1] - a[1]),
    away: Point = [(b[0] - a[0]) / deep, (b[1] - a[1]) / deep],
    along: Point = [(d[0] - a[0]) / wide, (d[1] - a[1]) / wide],
    at = (u: number, v: number, z: number): Spot => [
      a[0] + along[0] * u + away[0] * v,
      a[1] + along[1] * u + away[1] * v,
      z
    ],
    flat = (points: Spot[], holes: Spot[][] = []): Glazed => ({ points, holes }),
    [share, length] = open[cover],
    count = share ? Math.max(1, Math.round((deep - post) / length)) : 0,
    step = (deep - post) / Math.max(1, count),
    top = height + beam,
    [left, right] = [post, wide - post],
    upright = (from: [number, number], to: [number, number], low: number, high: number) =>
      flat([at(...from, low), at(...to, low), at(...to, high), at(...from, high)])
  return [
    flat(
      [at(0, 0, top), at(wide, 0, top), at(wide, deep, top), at(0, deep, top)],
      Array.from({ length: count }, (_, i) => {
        const [from, to] = [post + i * step, post + i * step + step * share]
        return [at(left, from, top), at(right, from, top), at(right, to, top), at(left, to, top)]
      })
    ),
    upright([0, 0], [0, deep], height, top),
    upright([wide, 0], [wide, deep], height, top),
    upright([0, deep], [wide, deep], height, top),
    // Each post by its two outer faces.
    ...[0, wide].flatMap((u, i) => [
      upright([u, deep - post], [u, deep], base, height),
      upright([i ? u - post : u, deep], [i ? u : u + post, deep], base, height)
    ])
  ]
}
