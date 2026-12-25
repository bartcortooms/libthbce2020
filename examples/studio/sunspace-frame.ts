// The sunspace in the pictures: a frame of thin bars whose panes are left open, so that the windows behind stay in sight.
import type { Massing, Point } from './model.ts'

type Spot = [x: number, y: number, z: number]
export interface Glazed {
  points: Spot[]
  holes: Spot[][]
}
/** The width of a bar, and about that of a pane, in metres. */
const bar = 0.07,
  pane = 1
const mix = (a: Spot, b: Spot, t: number) => a.map((value, i) => value + (b[i] - value) * t) as Spot
const apart = (a: Spot, b: Spot) => Math.hypot(...a.map((value, i) => value - b[i]))
/** One plane by its foot and its head, both from the same end, with a row of panes. */
function glazed(foot: [Spot, Spot], head: [Spot, Spot]): Glazed {
  const long = apart(...foot),
    count = Math.max(1, Math.round(long / pane)),
    step = (long - bar) / count,
    at = (t: number, up: number) => {
      const [low, high] = [mix(...foot, t), mix(...head, t)],
        tall = apart(low, high)
      return mix(low, high, up ? 1 - bar / tall : bar / tall)
    }
  return {
    points: [foot[0], foot[1], head[1], head[0]],
    holes: Array.from({ length: count }, (_, i) => {
      const [from, to] = [(bar + i * step) / long, ((i + 1) * step) / long]
      return [at(from, 0), at(to, 0), at(to, 1), at(from, 1)]
    })
  }
}
/** Its two ends, its front and its roof, from `base` up. */
export function frameOf({ corners, height, front }: NonNullable<Massing['sunspace']>, base: number): Glazed[] {
  const [a, b, c, d] = corners,
    on = ([x, y]: Point, z: number): Spot => [x, y, z]
  return [
    glazed([on(a, base), on(b, base)], [on(a, height), on(b, front)]),
    glazed([on(c, base), on(d, base)], [on(c, front), on(d, height)]),
    glazed([on(b, base), on(c, base)], [on(b, front), on(c, front)]),
    glazed([on(b, front), on(c, front)], [on(a, height), on(d, height)])
  ]
}
