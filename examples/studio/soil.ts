// The ground that stands against a house, as it is drawn: level for some way, then falling at one in one. It runs on round
// a corner where the next wall has as much of it, and along the garage from the wall where the two meet.
type Spot = readonly [number, number]
type Vec3 = [number, number, number]
/** How far the ground stays level before it falls. */
export const LEVEL = 1.5

/** Ground against one wall, on the right hand of whoever goes from `from` to `to`. */
export interface Strip {
  /** The number of its wall, or −1 along the garage. */
  edge: number
  from: Spot
  to: Spot
  height: number
  /** The way out of the strip that it meets at that end. Without one it ends there. */
  before?: Spot
  after?: Spot
}
const wayOf = ({ from, to }: Pick<Strip, 'from' | 'to'>): Spot => {
  const length = Math.hypot(to[0] - from[0], to[1] - from[1])
  return [(to[0] - from[0]) / length, (to[1] - from[1]) / length]
}
export const outOf = (strip: Pick<Strip, 'from' | 'to'>): Spot => {
  const [x, y] = wayOf(strip)
  return [y, -x]
}
const same = (a: Spot, b: Spot) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6

/** The strips against the walls of a counterclockwise outline that have ground, and against the garage beside them. */
export function stripsOf(outline: readonly Spot[], heights: readonly number[], garage?: readonly Spot[]): Strip[] {
  const strips = outline.flatMap((a, edge): Strip[] => {
    const height = heights[edge]
    if (!height) return []
    const b = outline[(edge + 1) % outline.length],
      wall = { from: a, to: b },
      [t, o] = [wayOf(wall), outOf(wall)],
      length = Math.hypot(b[0] - a[0], b[1] - a[1]),
      at = (u: number, v = 0): Spot => [a[0] + t[0] * u + o[0] * v, a[1] + t[1] * u + o[1] * v],
      us = (garage ?? []).map(([x, y]) => (x - a[0]) * t[0] + (y - a[1]) * t[1]),
      vs = (garage ?? []).map(([x, y]) => (x - a[0]) * o[0] + (y - a[1]) * o[1]),
      [first, last, deep] = [Math.min(...us), Math.max(...us), Math.max(...vs)]
    if (!garage || Math.abs(Math.min(...vs)) > 1e-6 || last < 1e-6 || first > length - 1e-6)
      return [{ edge, ...wall, height }]
    return [
      ...(first > 1e-6
        ? [
            { edge, from: a, to: at(first), height },
            { edge: -1, from: at(first), to: at(first, deep), height }
          ]
        : []),
      ...(last < length - 1e-6
        ? [
            { edge: -1, from: at(last, deep), to: at(last), height },
            { edge, from: at(last), to: b, height }
          ]
        : [])
    ]
  })
  const meets = (one: Strip, other: Strip) => same(one.to, other.from) && Math.abs(one.height - other.height) < 1e-6
  return strips.map(strip => {
    const [before, after] = [strips.find(other => meets(other, strip)), strips.find(other => meets(strip, other))]
    return { ...strip, ...(before && { before: outOf(before) }), ...(after && { after: outOf(after) }) }
  })
}
/** The end of a strip, some way out: on the line between two strips where it meets another one. */
function outAt(strip: Strip, end: 'from' | 'to', v: number): Spot {
  const [x, y] = strip[end],
    out = outOf(strip),
    next = end === 'from' ? strip.before : strip.after
  return [x + v * (out[0] + (next?.[0] ?? 0)), y + v * (out[1] + (next?.[1] ?? 0))]
}
/** The strip as it is seen from above, up to some way out. */
export const bandOf = (strip: Strip, v: number): Spot[] => [
  strip.from,
  strip.to,
  outAt(strip, 'to', v),
  outAt(strip, 'from', v)
]
/** The surfaces of a strip above a level, each with the way it faces. */
export function banksOf(strip: Strip, low: number): { points: Vec3[]; facing: Vec3 }[] {
  const { height } = strip,
    fall = height - low,
    [t, out] = [wayOf(strip), outOf(strip)],
    up = ([x, y]: Spot, z: number): Vec3 => [x, y, z],
    ends = (['from', 'to'] as const).map(end => {
      const side = end === 'from' ? -1 : 1,
        met = end === 'from' ? strip.before : strip.after,
        [x, y] = outAt(strip, end, LEVEL + fall),
        past = (p: Spot): Spot => [p[0] + t[0] * side * fall, p[1] + t[1] * side * fall]
      return {
        side,
        met,
        wall: strip[end],
        brow: outAt(strip, end, LEVEL),
        foot: met ? ([x, y] as Spot) : past([x, y]),
        past
      }
    }),
    [a, b] = ends
  return [
    { points: [up(a.wall, height), up(b.wall, height), up(b.brow, height), up(a.brow, height)], facing: [0, 0, 1] },
    { points: [up(a.brow, height), up(b.brow, height), up(b.foot, low), up(a.foot, low)], facing: [...out, 1] },
    // Where it ends it falls that way too, and shows its side beyond the corner of the wall.
    ...ends
      .filter(({ met }) => !met)
      .flatMap(({ side, wall, brow, foot, past }): { points: Vec3[]; facing: Vec3 }[] => [
        {
          points: [up(wall, height), up(brow, height), up(foot, low), up(past(wall), low)],
          facing: [t[0] * side, t[1] * side, 1]
        },
        { points: [up(wall, height), up(past(wall), low), up(wall, low)], facing: [-out[0], -out[1], 0] }
      ])
  ]
}
