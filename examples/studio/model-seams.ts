// The junctions of a house as strips on its model. Each is as wide as the window that loses the same over its length, so it has
// the colour of the windows and its area tells how much it loses. A junction stands where it can be seen: that of the slab on
// the plinth, and that of the eaves on the edge of the roof. What a joined house or a garage hides is not drawn.
import { EAVES, SLAB, normal, polygonArea } from './house-measures.ts'
import { lerp, partsOf } from './model-parts.ts'
import { wingsOf } from './model.ts'
import type { Bench, Vec } from './model-parts.ts'
import type { Massing, Point, Seam } from './model.ts'

/** From one place along a wall to another, in metres from its first corner. */
type Stretch = readonly [from: number, to: number]
/** One wall in plan, seen from outside. `off` is a place along it, before it by some metres and at some height. */
interface Side {
  edge: number
  length: number
  way: Vec
  open: Stretch[]
  off: (along: number, before: number, z: number) => Vec
}
/** How far a strip stands before what it lies on, so that the two do not run through each other. */
const proud = 0.015
const near = 0.02
const some = ([from, to]: Stretch) => to - from > near

function sidesOf(massing: Massing): Side[] {
  const { footprint, first = 0 } = massing,
    orient = polygonArea(footprint) >= 0 ? 1 : -1
  return footprint.map((a, i) => {
    const b = footprint[(i + 1) % footprint.length],
      length = Math.hypot(b[0] - a[0], b[1] - a[1]),
      out = normal(a, b, orient)
    return {
      edge: first + i,
      length,
      way: [...out, 0],
      open: partsOf(massing, first + i, length)[0],
      off(along, before, z) {
        const [x, y] = lerp(a, b, along / length)
        return [x + out[0] * before, y + out[1] * before, z]
      }
    }
  })
}
/** Where a place in plan is, seen from a wall: along it, and before it. */
function seenFrom({ off, way }: Side, [x, y]: Point): [along: number, before: number] {
  const [ax, ay] = off(0, 0, 0),
    [bx, by] = off(1, 0, 0),
    [dx, dy] = [x - ax, y - ay]
  return [dx * (bx - ax) + dy * (by - ay), dx * way[0] + dy * way[1]]
}
/** The part of a wall along which the line from one place to another runs. */
function shared(side: Side, a: Point, b: Point): Stretch | undefined {
  const [[u, v], [s, t]] = [seenFrom(side, a), seenFrom(side, b)]
  if (Math.abs(v) > near || Math.abs(t) > near) return
  const part: Stretch = [Math.max(0, Math.min(u, s)), Math.min(side.length, Math.max(u, s))]
  return some(part) ? part : undefined
}
const along = (side: Side, outline: Point[]) =>
  outline.flatMap((a, i) => {
    const part = shared(side, a, outline[(i + 1) % outline.length])
    return part ? [part] : []
  })
const both = (list: Stretch[], other: Stretch[]) =>
  list.flatMap(([a, b]) => other.map(([c, d]): Stretch => [Math.max(a, c), Math.min(b, d)])).filter(some)
const without = (list: Stretch[], other: Stretch[]) =>
  other.reduce(
    (rest, [c, d]) =>
      rest
        .flatMap(([a, b]): Stretch[] => [
          [a, Math.min(b, c)],
          [Math.max(a, d), b]
        ])
        .filter(some),
    list
  )

export function putSeams(bench: Bench, massing: Massing) {
  const { seams, upper, height, lower, floors = [] } = massing
  if (!seams) return
  const pen = penOf(bench, seams),
    sides = sidesOf(massing)
  for (const side of sides) for (const part of side.open) pen.flat('wallFloor', side, part)
  corners(pen, massing, sides, 0, height)
  leaned(pen, massing, sides, 'garage')
  leaned(pen, massing, sides, 'sunspace')
  if (!upper) {
    for (const side of sides)
      for (const part of side.open) for (const z of floors) pen.middle('intermediateFloor', side, part, z)
    return head(pen, massing, sides, 0)
  }
  const above = sidesOf({ ...upper, ...joinedOf(massing) })
  for (const side of sides) {
    const under = along(side, upper.footprint)
    for (const part of both(side.open, under)) pen.middle('intermediateFloor', side, part, height)
    // Under the upper floor the garage hides it.
    for (const part of without(side.open, under))
      if (!holds(upper.footprint, middleOf(side, part))) lowEdge(pen, massing, side, part)
  }
  for (const side of above)
    for (const part of without(side.open, along(side, massing.footprint)))
      if (holds(massing.footprint, middleOf(side, part))) pen.up('roofStep', side, part, height + (lower?.rise ?? 0))
      else pen.up('garageCeilingEdge', side, part, height)
  corners(pen, { ...upper, ...joinedOf(massing) }, above, height, upper.height)
  head(pen, upper, above, height)
}
/** The joined houses of a smaller upper floor may stand with those of the house below. */
const joinedOf = ({ upper, joined, joinedSpan }: Massing): Partial<Massing> => {
  const own = upper?.joined ?? joined,
    spans = upper?.joinedSpan ?? joinedSpan
  return { ...(own ? { joined: own } : {}), ...(spans ? { joinedSpan: spans } : {}) }
}
const middleOf = ({ off }: Side, [from, to]: Stretch): Point => {
  const [x, y] = off((from + to) / 2, 0, 0)
  return [x, y]
}
/** Whether a place lies within an outline. */
function holds(outline: Point[], [x, y]: Point) {
  let inside = false
  outline.forEach(([ax, ay], i) => {
    const [bx, by] = outline[(i + 1) % outline.length]
    if (ay > y !== by > y && x < ax + ((y - ay) / (by - ay)) * (bx - ax)) inside = !inside
  })
  return inside
}

type Pen = ReturnType<typeof penOf>
/** Draws strips of the width that each junction has. One without a width is left out. */
function penOf(bench: Bench, seams: NonNullable<Massing['seams']>) {
  const add = (kind: Seam, points: Vec[], way: Vec) => bench.add('bridge:' + kind, 'seam', points, way, { plain: true })
  /** An upright strip before a wall. */
  function strip(kind: Seam, { off, way }: Side, [from, to]: Stretch, [low, high]: Stretch, before = proud) {
    if (seams[kind])
      add(kind, [off(from, before, low), off(to, before, low), off(to, before, high), off(from, before, high)], way)
  }
  const wide = (kind: Seam) => seams[kind] ?? 0
  return {
    add,
    wide,
    strip,
    up: (kind: Seam, side: Side, part: Stretch, z: number, before?: number) =>
      strip(kind, side, part, [z, z + wide(kind)], before),
    middle: (kind: Seam, side: Side, part: Stretch, z: number) =>
      strip(kind, side, part, [z - wide(kind) / 2, z + wide(kind) / 2]),
    /** On the plinth, at the foot of the wall. */
    flat(kind: Seam, { off }: Side, [from, to]: Stretch) {
      const deep = wide(kind)
      if (deep)
        add(kind, [off(from, 0, proud), off(to, 0, proud), off(to, deep, proud), off(from, deep, proud)], [0, 0, 1])
    }
  }
}

/** The corners of a volume, half on each wall. Against a joined house the whole strip stands on the wall that is free. */
function corners(pen: Pen, massing: Massing, sides: Side[], base: number, height: number) {
  const { joined = [], joinedSpan } = massing,
    tall: Stretch = [base, base + height],
    upright = (kind: Seam, side: Side, end: boolean, wide = pen.wide(kind)) =>
      pen.strip(kind, side, end ? [side.length - wide, side.length] : [0, wide], tall),
    /** How far a joined house goes past this end of our wall: below 0 it stops before it. */
    past = ({ edge, length }: Side, end: boolean) => {
      if (!joined.includes(edge)) return
      const [from, to] = joinedSpan?.get(edge) ?? [0, length]
      return end ? to - length : -from
    }
  sides.forEach((one, i) => {
    const other = sides[(i + 1) % sides.length],
      far = other.off(other.length, 0, 0),
      kind = seenFrom(one, [far[0], far[1]])[1] < 0 ? 'outsideCorner' : 'insideCorner',
      meets = [past(one, true), past(other, false)].map(over => (over !== undefined && over > -near ? over : undefined))
    if (meets[0] !== undefined && meets[1] !== undefined) return
    if (meets[0] === undefined && meets[1] === undefined) {
      upright(kind, one, true, pen.wide(kind) / 2)
      return upright(kind, other, false, pen.wide(kind) / 2)
    }
    const over = meets[0] ?? meets[1]!
    upright(
      over > near ? 'partyWallRecess' : 'partyWallCorner',
      meets[0] === undefined ? one : other,
      meets[0] === undefined
    )
  })
  // Where a joined house stops along our wall.
  const wide = pen.wide('partyWallStep')
  for (const side of sides) {
    if (!joined.includes(side.edge)) continue
    const [from, to] = joinedSpan?.get(side.edge) ?? [0, side.length]
    if (from > near) pen.strip('partyWallStep', side, [Math.max(0, from - wide), from], tall)
    if (to < side.length - near) pen.strip('partyWallStep', side, [to, Math.min(side.length, to + wide)], tall)
  }
}

/** The edge of the roof: along the eaves on the roof itself, and on the wall below a gable or up along it. */
function head(pen: Pen, massing: Massing, sides: Side[], base: number) {
  const { height, ridge, attic, openGables } = massing,
    top = base + height
  for (const side of sides)
    for (const part of side.open) {
      if (ridge === undefined) pen.up('wallRoof', side, part, top, EAVES + proud)
      else if (!endsRoof(massing, side))
        pen.up('wallRoof', side, part, top - EAVES * climbOf(massing) + 0.02, EAVES + proud)
      else if (attic && !openGables?.includes(side.edge)) pen.middle('wallRoof', side, part, top)
      else raked(pen, side, part, top, ridge - height)
    }
  if (ridge !== undefined && !attic) crown(pen, massing, sides, base)
}
/** Metres that the slopes rise for each metre in plan. */
function climbOf({ gables, footprint, pitch, ridge = 0, height, ridgeAxis }: Massing) {
  if (gables || footprint.length > 4) return pitch ?? 0
  const across = footprint.map(point => point[ridgeAxis === 'x' ? 1 : 0])
  return (2 * (ridge - height)) / (Math.max(...across) - Math.min(...across))
}
/** Whether the roof ends over this wall in a gable. */
function endsRoof({ gables, first = 0, footprint, ridgeAxis }: Massing, side: Side) {
  if (gables) return gables.includes(side.edge - first)
  const alongX = Math.abs(side.way[0]) < 0.5
  if (footprint.length === 4) return alongX !== (ridgeAxis === 'x')
  const { corner, ends, widths } = wingsOf(footprint),
    // A wing along x ends in a wall across it, as wide as the wing.
    middle = side.off(side.length / 2, 0, 0)
  return ([0, 1] as const).some(
    axis =>
      alongX !== (axis === 0) &&
      Math.abs(middle[axis] - ends[axis]) < near &&
      Math.abs(Math.abs(middle[1 - axis] - corner[1 - axis]) - widths[axis] / 2) < near
  )
}
/** Along both slopes of a gable with rooms behind it. */
function raked(pen: Pen, side: Side, [from, to]: Stretch, top: number, rise: number) {
  const half = side.length / 2,
    wide = pen.wide('wallRoof') * Math.hypot(1, rise / half),
    spot = (u: number, down: number) => side.off(u, proud, top + rise * (1 - Math.abs(u / half - 1)) - down)
  if (!wide) return
  for (const [u, w] of [
    [from, Math.min(to, half)],
    [Math.max(from, half), to]
  ])
    if (w - u > near) pen.add('wallRoof', [spot(u, wide), spot(w, wide), spot(w, 0), spot(u, 0)], side.way)
}
/** Along the ridge, half on each slope. */
function crown(pen: Pen, massing: Massing, sides: Side[], base: number) {
  if (massing.footprint.length > 4 || !pen.wide('ridge')) return
  const climb = climbOf(massing),
    flat = pen.wide('ridge') / 2 / Math.hypot(1, climb)
  for (const side of sides) {
    if (endsRoof(massing, side)) continue
    const deep = (massing.ridge! - massing.height) / climb,
      put = (u: number, by: number) => side.off(u, -deep + by, base + massing.ridge! + SLAB - by * climb + proud),
      way: Vec = [side.way[0] * climb, side.way[1] * climb, 1]
    pen.add('ridge', [put(0, flat), put(side.length, flat), put(side.length, 0), put(0, 0)], way)
  }
}

/** The edge of a lower roof over the ground floor: flat, on the wall under it, or along its eaves and across its ends. */
function lowEdge(pen: Pen, { height, lower, upper }: Massing, side: Side, part: Stretch) {
  if (lower?.rise === undefined)
    return pen.strip('lowerWallRoof', side, part, [height - pen.wide('lowerWallRoof'), height])
  const deep = Math.min(...upper!.footprint.map(point => -seenFrom(side, point)[1]))
  if (deep > near) pen.up('lowerWallRoof', side, part, height - (EAVES * lower.rise) / deep + 0.02, EAVES + proud)
  // At its ends the ceiling meets the wall under the slope.
  else pen.middle('lowerWallRoof', side, part, height)
}

/** The outline of a garage or a sunspace on the wall of the house, just outside it. */
function leaned(pen: Pen, massing: Massing, sides: Side[], what: 'garage' | 'sunspace') {
  const { garage } = massing,
    volume = massing[what]
  if (!volume) return
  const [a, , , d] = volume.corners,
    [edge, top] =
      what === 'garage' ? (['garageEdge', 'garageTop'] as const) : (['sunspaceEdge', 'sunspaceTop'] as const),
    wide = pen.wide(edge),
    // A roof with two slopes ends in a gable against the house, which hides that line.
    pitched = what === 'garage' && garage!.slope > 0 && garage!.high === undefined,
    high = (what === 'garage' ? garage!.high : undefined) ?? volume.height,
    roof = high + (what === 'garage' ? SLAB : 0)
  for (const side of sides) {
    const part = shared(side, a, d)
    if (!part) continue
    const [from, to] = part
    if (from > wide) pen.strip(edge, side, [from - wide, from], [0, high])
    if (to < side.length - wide) pen.strip(edge, side, [to, to + wide], [0, high])
    if (!pitched) pen.up(top, side, part, roof)
  }
}
