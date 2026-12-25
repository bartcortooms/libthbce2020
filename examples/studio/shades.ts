// What stands out of a wall above a window or beside it: a roof edge, a balcony or a canopy, and upright fins. The
// calculation takes them as endless. The picture gives them a size, just past the window.
import type { Point } from './model.ts'

/** How far a shade stands out of the wall, and how far it is from the edge of the window, in metres. */
export interface Shade {
  out: number
  gap: number
}
/** Left and right as seen from outside. */
export interface Shades {
  over?: Shade
  left?: Shade
  right?: Shade
}
export const shadeSides = ['over', 'left', 'right'] as const
export type ShadeSide = (typeof shadeSides)[number]
/** What the page starts from when somebody adds one: assumptions of the form, to be typed over. */
export const typicalShade: Record<ShadeSide, Shade> = {
  over: { out: 0.8, gap: 0.3 },
  left: { out: 0.5, gap: 0.1 },
  right: { out: 0.5, gap: 0.1 }
}
/** The deepest and the farthest that the page takes. */
export const mostShade: Shade = { out: 5, gap: 5 }
export const shadeFits = ({ out, gap }: Shade) =>
  out >= 0.05 && out <= mostShade.out && gap >= 0 && gap <= mostShade.gap

/** The same in the words of the library, for an opening of a shape. One without depth is not there. */
export const declaredShades = ({ over, left, right }: Shades) => {
  const fin = (shade?: Shade) => shade && { depthM: shade.out, besideM: shade.gap },
    [one, other] = [fin(left), fin(right)]
  return {
    ...(over ? { overhang: { depthM: over.out, aboveM: over.gap } } : {}),
    ...((one ?? other) ? { fins: { ...(one ? { left: one } : {}), ...(other ? { right: other } : {}) } } : {})
  }
}
interface Declared {
  overhang?: { depthM: number; aboveM: number }
  fins?: { left?: { depthM: number; besideM: number }; right?: { depthM: number; besideM: number } }
}
export function shadesOf({ overhang, fins }: Declared): { shades?: Shades } {
  const shades: Shades = {}
  if (overhang?.depthM) shades.over = { out: overhang.depthM, gap: overhang.aboveM }
  if (fins?.left?.depthM) shades.left = { out: fins.left.depthM, gap: fins.left.besideM }
  if (fins?.right?.depthM) shades.right = { out: fins.right.depthM, gap: fins.right.besideM }
  return Object.keys(shades).length ? { shades } : {}
}

/** An upright block: its outline in the plan, counterclockwise, and between which heights. */
export interface Block {
  outline: Point[]
  low: number
  high: number
}
const FIN = 0.1, // how thick a fin is drawn
  SLAB = 0.12, // and an overhang
  PAST = 0.15 // how far an overhang goes past the window, or past the fin beside it
interface Shaded {
  start: number
  width: number
  sill: number
  height: number
  shades?: Shades
}
/** The blocks of one window on the wall from `a` to `b`, seen from outside from left to right, with its way out. */
export function blocksOf({ start, width, sill, height, shades }: Shaded, a: Point, b: Point, out: Point): Block[] {
  if (!shades) return []
  const { over, left, right } = shades,
    length = Math.hypot(b[0] - a[0], b[1] - a[1]),
    [x, y] = [(b[0] - a[0]) / length, (b[1] - a[1]) / length],
    spot = (along: number, away: number): Point => [a[0] + x * along + out[0] * away, a[1] + y * along + out[1] * away],
    block = (from: number, to: number, depth: number, low: number, high: number): Block => ({
      outline: [spot(from, depth), spot(to, depth), spot(to, 0), spot(from, 0)],
      ...{ low, high }
    }),
    end = start + width,
    head = sill + height,
    under = head + (over?.gap ?? 0),
    [first, last] = [left ? start - left.gap - FIN : start, right ? end + right.gap + FIN : end]
  return [
    ...(left ? [block(first, first + FIN, left.out, sill, under)] : []),
    ...(right ? [block(last - FIN, last, right.out, sill, under)] : []),
    ...(over ? [block(first - PAST, last + PAST, over.out, under, under + SLAB)] : [])
  ]
}
