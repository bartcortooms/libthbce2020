// The scale model as flat pieces of card in metres: x runs east, y north and z up, before the house is turned on its plot.
// Every piece says which part of the heat balance it belongs to, and looks outwards. model-view.ts lights and draws them.
import { frameOf } from './sunspace-frame.ts'
import { pergolaFrame } from './pergola-frame.ts'
import { border, garageDoor, leavesOf } from './doors.ts'
import { blocksOf } from './shades.ts'
import {
  EAVES,
  normal,
  offset,
  isEdge,
  overWings,
  PLINTH,
  PLINTH_DEPTH,
  polygonArea,
  REVEAL,
  SLAB,
  VERGE
} from './house-measures.ts'
import { wingsOf } from './model.ts'
import { along, inside, lengthOf, next, outward, prev } from './plan-house.ts'
import { stepsOf, turns } from './plan-upper.ts'
import { banksOf } from './soil.ts'
import type { Corner } from './house-measures.ts'
import { edgeOf, type Bay, type Door, type Massing, type Point, type Screen, type Skylight } from './model.ts'
import type { Floor } from './plan-house.ts'

export type Vec = [x: number, y: number, z: number]
/**
 * What a piece is made of. A `face` and a `glass` take the colour of what they lose; the others are white card, whatever
 * the house loses.
 */
export type Stuff = 'face' | 'glass' | 'trim' | 'reveal' | 'frame' | 'shutter' | 'door' | 'neutral' | 'soil' | 'seam'
export interface Piece {
  /** The part of the house, such as `wall:0` or `window:3`. Without one the piece cannot be pointed at. */
  id: string | undefined
  stuff: Stuff
  /** Counterclockwise seen from outside. */
  points: Vec[]
  holes?: Vec[][]
  /** Nobody said this of the house: it is drawn in grey. */
  guess?: boolean
  /** The shutter of a window: its foot comes down as it closes, and goes `aside` by so much for each metre on a slope. */
  falls?: { from: number; to: number; aside?: Point }
  /** A leaf of a window: it turns inwards about its hinge, `way` 1 or -1, or slides by so much. */
  leaf?: { hinge: Vec; way: number } | { slide: Vec }
  /** The number of what takes its sun. */
  veil?: number
  /** Without a line around it: it goes on in the piece beside it. */
  plain?: boolean
}
export interface Course {
  id: string
  points: [Vec, Vec]
}
export interface Model {
  pieces: Piece[]
  /** Fine lines on a face: the floors behind a wall, the rows of tiles. */
  courses: Course[]
  /** The middle of the footprint, how far the house reaches from it, and how high it is. */
  centre: Point
  radius: number
  top: number
  /** Joined houses that are not in line with ours: their shadow, and the lines they begin with. */
  beside: Piece[]
  stubs: Course['points'][]
  veils: Veil[]
  /** The colours of its walls and roofs, where somebody chose them. */
  tones?: NonNullable<Massing['tones']>
}
/**
 * What takes the sun of one side, as the calculation counts it: a wall without end, parallel to that side. It stands where
 * `out` · place = `limit`. The windows and walls of its own side are in its shade, and no others.
 */
export interface Veil extends Pick<Screen, 'height' | 'leaves'> {
  out: Point
  /** Where the side itself stands, on the same measure. */
  side: number
  limit: number
}
function veilsOf(massing: Massing): (Veil & { edge: number })[] {
  const { screens = [], footprint } = massing,
    orient = polygonArea(footprint) >= 0 ? 1 : -1
  return screens.map(({ edge, distance, ...rest }) => {
    const [a, b] = edgeOf(massing, edge),
      out = normal(a, b, orient),
      side = a[0] * out[0] + a[1] * out[1]
    return { ...rest, edge, out, side, limit: side + distance }
  })
}
/** Tells every piece what stands before it: that of its own wall, or of the wall below its slope. */
function putVeils(pieces: Piece[], massing: Massing) {
  const veils = veilsOf(massing),
    openings = [...massing.windows, ...(massing.skylights ?? [])]
  if (veils.length)
    for (const piece of pieces) {
      const [kind, number] = piece.id?.split(':') ?? [],
        edge =
          kind === 'wall' ? Number(number) : kind === 'window' ? openings.find(({ index }) => index === Number(number))?.edge : undefined, // prettier-ignore
        [x, y] = facing(piece.points),
        flat = Math.hypot(x, y)
      const i = veils.findIndex(veil =>
        edge === undefined ? flat > 0.05 && (x * veil.out[0] + y * veil.out[1]) / flat > 0.999 : veil.edge === edge
      )
      if (i >= 0) piece.veil = i
    }
  return veils
}
/** The houses that are joined to ours, just off its wall: they cast a shadow. */
function besideOf({ beside = [] }: Massing) {
  const bench = new Bench()
  for (const { corners, height } of beside) {
    const [a, b, c, d] = corners,
      deep = Math.hypot(b[0] - a[0], b[1] - a[1])
    bench.slab(undefined, 'neutral', [lerp(a, b, 0.01 / deep), b, c, lerp(d, c, 0.01 / deep)], -PLINTH_DEPTH, height)
  }
  return bench.pieces
}
/** Only their beginning is drawn: where they stand against ours, and the first metres from there. */
const stubsOf = ({ beside = [] }: Massing) =>
  beside.flatMap(({ corners: [a, b, c, d], height }) => {
    const part = 2.2 / Math.hypot(b[0] - a[0], b[1] - a[1]),
      ends: [Point, Point][] = [
        [a, lerp(a, b, part)],
        [d, lerp(d, c, part)]
      ],
      [low, high] = [-PLINTH_DEPTH, height],
      along = ends.flatMap(([from, to]) => [low, high].map((z): Course['points'] => [at(from, z), at(to, z)]))
    return [
      ...along,
      ...ends.map(([p]): Course['points'] => [at(p, low), at(p, high)]),
      [at(a, high), at(d, high)] as Course['points']
    ]
  })

const lerp = (a: Point, b: Point, t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
const at = ([x, y]: Point, z: number): Vec => [x, y, z]
const minus = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
/** The normal of a flat outline, by Newell's sum: it holds for a concave one as well. */
export function facing(points: readonly Vec[]): Vec {
  const n: Vec = [0, 0, 0]
  points.forEach((a, i) => {
    const b = points[(i + 1) % points.length]
    n[0] += (a[1] - b[1]) * (a[2] + b[2])
    n[1] += (a[2] - b[2]) * (a[0] + b[0])
    n[2] += (a[0] - b[0]) * (a[1] + b[1])
  })
  const size = Math.hypot(...n) || 1
  return [n[0] / size, n[1] / size, n[2] / size]
}
/** The outline so that it looks towards `way`. */
const towards = (points: Vec[], way: Vec) => (dot(facing(points), way) < 0 ? points.toReversed() : points)
const up: Vec = [0, 0, 1],
  down: Vec = [0, 0, -1]

/** Everything that stands up from one outline to another height. */
class Bench {
  pieces: Piece[] = []
  courses: Course[] = []
  add(id: string | undefined, stuff: Stuff, points: Vec[], way: Vec, more: Partial<Piece> = {}) {
    this.pieces.push({ id, stuff, points: towards(points, way), ...more })
  }
  /** A slab: an outline with a thickness. */
  slab(id: string | undefined, stuff: Stuff, outline: Point[], low: number, high: number, more: Partial<Piece> = {}) {
    const orient = polygonArea(outline) >= 0 ? 1 : -1
    outline.forEach((a, i) => {
      const b = outline[(i + 1) % outline.length],
        n = normal(a, b, orient)
      this.add(id, 'trim', [at(a, low), at(b, low), at(b, high), at(a, high)], [...n, 0], more)
    })
    this.add(
      id,
      stuff,
      outline.map(p => at(p, high)),
      up,
      more
    )
    this.add(
      id,
      'trim',
      outline.map(p => at(p, low)),
      down,
      more
    )
  }
  /** A roof plane with its thickness, laid on `corners`. */
  plane(id: string | undefined, stuff: Stuff, corners: readonly Corner[], more: Partial<Piece> = {}, holes?: Vec[][]) {
    const under = corners.map(([p, z]) => at(p, z)),
      over = corners.map(([p, z]) => at(p, z + SLAB)),
      middle = over.reduce<Vec>((acc, p) => [acc[0] + p[0], acc[1] + p[1], acc[2] + p[2]], [0, 0, 0]),
      centre: Vec = [middle[0] / over.length, middle[1] / over.length, middle[2] / over.length]
    this.add(id, stuff, over, up, { ...more, ...(holes?.length ? { holes } : {}) })
    this.add(id, 'trim', under, down, more)
    over.forEach((a, i) => {
      const j = (i + 1) % over.length,
        b = over[j],
        side = [under[i], under[j], b, a],
        way = minus([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], centre)
      this.add(id, 'trim', side, way, more)
    })
  }
}

/** One wall with its openings. The glass sits back in each of them, behind a frame and under its shutter. */
function putWall(bench: Bench, massing: Massing, a: Point, b: Point, edge: number, base: number, orient: number) {
  const { height, ridge, attic, guess, windows, tops } = massing,
    out = normal(a, b, orient),
    way: Vec = [...out, 0],
    length = Math.hypot(b[0] - a[0], b[1] - a[1]),
    id = 'wall:' + edge,
    gable = isGable(massing, a, b),
    lost = attic && !massing.openGables?.includes(edge),
    climbs = gable && !lost ? ridge! - height : 0,
    /** The wall from one place along it to another, under the gable. */
    part = (from: number, to: number): Vec[] => {
      const rise = (u: number) =>
          tops
            ? tops[edge] - height + ((tops[(edge + 1) % tops.length] - tops[edge]) * u) / length
            : climbs * (1 - Math.abs((2 * u) / length - 1)),
        top = (u: number) => at(lerp(a, b, u / length), base + height + rise(u)),
        peak = climbs && from < length / 2 && to > length / 2 ? [top(length / 2)] : []
      return [at(lerp(a, b, from / length), base), at(lerp(a, b, to / length), base), top(to), ...peak, top(from)]
    },
    [open, covered] = partsOf(massing, edge, length)
  // A wall against a heated neighbour loses nothing: it stays neutral, and cannot be pointed at.
  for (const [from, to] of covered) bench.add(undefined, 'neutral', part(from, to), way)
  if (gable && lost)
    bench.add(
      undefined,
      'neutral',
      [at(b, base + height), at(lerp(a, b, 0.5), base + ridge!), at(a, base + height)],
      way
    )
  const more = guess?.walls?.has(edge) ? { guess: true } : {},
    own = windows.filter(bay => bay.edge === edge)
  for (const [from, to] of open) {
    const holes = own
      .filter(({ start, width }) => start + width / 2 > from && start + width / 2 < to)
      .map(bay => openingOf(bay, a, b, length, base))
    bench.add(id, 'face', part(from, to), way, { ...more, ...(holes.length ? { holes } : {}) })
    for (const z of massing.floors ?? [])
      bench.courses.push({
        id,
        points: [at(lerp(a, b, from / length), base + z), at(lerp(a, b, to / length), base + z)]
      })
  }
  for (const bay of own) {
    putWindow(bench, bay, openingOf(bay, a, b, length, base), out, massing, guess?.windows?.has(bay.index))
    for (const { outline, low, high } of blocksOf(bay, a, b, out))
      bench.slab('window:' + bay.index, 'trim', outline, base + low, base + high)
  }
  putDoors(bench, massing.doors, a, b, edge, base, out)
}
/** A door laid on its wall: a border, and the leaves a little behind the face of it. */
function putDoor(bench: Bench, door: Door, id: string, spot: (u: number, v: number, out: number) => Vec, way: Vec) {
  const more = door.guess ? { guess: true } : {},
    box = (u0: number, v0: number, u1: number, v1: number, out: number) => [
      ...[spot(u0, v0, out), spot(u1, v0, out), spot(u1, v1, out), spot(u0, v1, out)]
    ],
    { start, width, height } = door,
    end = start + width,
    proud = 0.05
  for (const leaf of leavesOf(door)) bench.add(id, 'door', box(...leaf, 0.015), way, more)
  bench.add(
    id,
    'trim',
    [
      ...[spot(start - border, 0, proud), spot(start, 0, proud), spot(start, height, proud), spot(end, height, proud)],
      ...[spot(end, 0, proud), spot(end + border, 0, proud)],
      ...[spot(end + border, height + border, proud), spot(start - border, height + border, proud)]
    ],
    way,
    more
  )
  // The handle, on the side of the lock.
  if (!door.garage) bench.add(id, 'reveal', box(end - 0.2, 1, end - 0.07, 1.06, 0.04), way, { ...more, plain: true })
}
function putDoors(bench: Bench, doors: Door[] = [], a: Point, b: Point, edge: number, base: number, out: Point) {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]),
    spot = (u: number, v: number, by: number): Vec => {
      const [x, y] = lerp(a, b, u / length)
      return [x + out[0] * by, y + out[1] * by, base + v]
    }
  for (const door of doors) if (door.edge === edge) putDoor(bench, door, 'wall:' + edge, spot, [...out, 0])
}
type Stretch = readonly [from: number, to: number]
/** The stretches of a wall that stand outdoors, and those that a joined house covers. */
function partsOf({ joined, joinedSpan }: Massing, edge: number, length: number): [open: Stretch[], covered: Stretch[]] {
  if (!joined?.includes(edge)) return [[[0, length]], []]
  const [start, end] = joinedSpan?.get(edge) ?? [0, length],
    [from, to] = [Math.max(0, start), Math.min(length, end)],
    real = (list: Stretch[]) => list.filter(([one, other]) => other - one > 1e-6)
  return [
    real([
      [0, from],
      [to, length]
    ]),
    real([[from, to]])
  ]
}
/** The four corners of an opening in the plane of its wall: low left, low right, high right, high left. */
function openingOf({ start, width, sill, height }: Bay, a: Point, b: Point, length: number, base: number): Vec[] {
  const [p, q] = [lerp(a, b, start / length), lerp(a, b, (start + width) / length)]
  return [at(p, base + sill), at(q, base + sill), at(q, base + sill + height), at(p, base + sill + height)]
}
function putWindow(
  bench: Bench,
  bay: Bay,
  hole: Vec[],
  out: Point,
  { shutters, opens }: Pick<Massing, 'shutters' | 'opens'>,
  guess = false
) {
  const id = 'window:' + bay.index,
    way: Vec = [...out, 0],
    back = (p: Vec, by: number): Vec => [p[0] - out[0] * by, p[1] - out[1] * by, p[2]],
    more = guess ? { guess } : {},
    pane = hole.map(p => back(p, REVEAL)),
    middle: Vec = [(hole[0][0] + hole[2][0]) / 2, (hole[0][1] + hole[2][1]) / 2, (hole[0][2] + hole[2][2]) / 2]
  // The four sides of the opening look at its middle.
  hole.forEach((p, i) => {
    const q = hole[(i + 1) % 4],
      side: Vec = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2]
    bench.add(id, 'reveal', [p, q, back(q, REVEAL), back(p, REVEAL)], minus(middle, side), more)
  })
  if (opens) putLeaves(bench, bay, hole, out, more)
  else {
    bench.add(id, 'glass', pane, way, { ...more, plain: true })
    putFrame(bench, bay, hole, out, more)
  }
  if (!shutters) return
  // Open, a shutter shows its first slats under the lintel.
  const front = hole.map(corner => back(corner, 0.07))
  bench.add(id, 'shutter', front, way, { ...more, falls: { from: hole[2][2], to: hole[0][2] } })
}
/** The frame, with one leaf for each metre or so. */
function putFrame(bench: Bench, bay: Bay, hole: Vec[], out: Point, more: Partial<Piece>) {
  const id = 'window:' + bay.index,
    way: Vec = [...out, 0],
    back = (p: Vec, by: number): Vec => [p[0] - out[0] * by, p[1] - out[1] * by, p[2]]
  const [p, q, , r] = hole.map(corner => back(corner, REVEAL - 0.03)),
    leaves = Math.min(4, Math.max(1, Math.round(bay.width / 0.95))),
    bar = 0.055,
    share = bar / bay.width,
    tall = bar / bay.height,
    spot = (u: number, v: number): Vec => [
      p[0] + (q[0] - p[0]) * u,
      p[1] + (q[1] - p[1]) * u,
      p[2] + (r[2] - p[2]) * v
    ],
    put = (u0: number, u1: number, v0: number, v1: number) =>
      bench.add(id, 'frame', [spot(u0, v0), spot(u1, v0), spot(u1, v1), spot(u0, v1)], way, { ...more, plain: true })
  put(0, 1, 0, tall)
  put(0, 1, 1 - tall, 1)
  for (let i = 0; i <= leaves; i++) {
    const centre = Math.min(1 - share / 2, Math.max(share / 2, i / leaves))
    put(centre - share / 2, centre + share / 2, tall, 1 - tall)
  }
}
/** Each leaf with its own glass and frame, so that it can move. Up to two turn inwards; the leaves of a wider window slide. */
function putLeaves(bench: Bench, bay: Bay, hole: Vec[], out: Point, more: Partial<Piece>) {
  const id = 'window:' + bay.index,
    way: Vec = [...out, 0],
    [a, b, , d] = hole,
    leaves = Math.min(4, Math.max(1, Math.round(bay.width / 0.95))),
    slides = bay.width > 2.2,
    bar = 0.055,
    spot = (u: number, v: number, deep: number): Vec => [
      a[0] + ((b[0] - a[0]) * u) / bay.width - out[0] * deep,
      a[1] + ((b[1] - a[1]) * u) / bay.width - out[1] * deep,
      a[2] + ((d[2] - a[2]) * v) / bay.height
    ]
  for (let i = 0; i < leaves; i++) {
    const [u0, u1] = [(i * bay.width) / leaves, ((i + 1) * bay.width) / leaves],
      left = i < leaves / 2,
      deep = REVEAL + (slides && !left ? 0.05 : 0),
      leaf: Piece['leaf'] = slides
        ? { slide: left ? minus(spot((bay.width * Math.floor(leaves / 2)) / leaves, 0, 0), a) : [0, 0, 0] }
        : { hinge: spot(left ? 0 : bay.width, 0, REVEAL), way: left ? 1 : -1 },
      put = (stuff: Stuff, x0: number, x1: number, y0: number, y1: number, by: number) =>
        bench.add(id, stuff, [spot(x0, y0, by), spot(x1, y0, by), spot(x1, y1, by), spot(x0, y1, by)], way, {
          ...more,
          plain: true,
          leaf
        })
    put('glass', u0, u1, 0, bay.height, deep)
    put('frame', u0, u1, 0, bar, deep - 0.03)
    put('frame', u0, u1, bay.height - bar, bay.height, deep - 0.03)
    put('frame', u0, u0 + bar, bar, bay.height - bar, deep - 0.03)
    put('frame', u1 - bar, u1, bar, bay.height - bar, deep - 0.03)
  }
}
const isGable = ({ ridge, ridgeAxis, footprint }: Massing, a: Point, b: Point) =>
  ridge !== undefined &&
  footprint.length === 4 &&
  (ridgeAxis === 'x' ? Math.abs(b[1] - a[1]) > 1e-9 : Math.abs(b[0] - a[0]) > 1e-9)

/** A flat roof, two slopes, or those over an L. */
function putRoof(bench: Bench, massing: Massing, base: number) {
  const { footprint, height, ridge, ridgeAxis, guess } = massing,
    orient = polygonArea(footprint) >= 0 ? 1 : -1,
    more = guess?.roof ? { guess: true } : {}
  if (ridge === undefined)
    return bench.slab('roof', 'face', offset(footprint, EAVES, orient), base + height, base + height + SLAB, more)
  if (footprint.length > 4) return putWings(bench, massing, base, more)
  const [xs, ys] = [0, 1].map(axis => footprint.map(point => point[axis])),
    across = ridgeAxis === 'x',
    [u, w] = across ? [xs, ys] : [ys, xs],
    [u0, u1, w0, w1] = [Math.min(...u), Math.max(...u), Math.min(...w), Math.max(...w)],
    middle = (w0 + w1) / 2,
    low = height - (EAVES * (ridge - height)) / ((w1 - w0) / 2 || 1),
    put = (a: number, b: number): Point => (across ? [a, b] : [b, a])
  for (const [i, foot] of [w0 - EAVES, w1 + EAVES].entries()) {
    const corners: Corner[] = [
      [put(u0 - VERGE, foot), base + low],
      [put(u1 + VERGE, foot), base + low],
      [put(u1 + VERGE, middle), base + ridge],
      [put(u0 - VERGE, middle), base + ridge]
    ]
    // The slope over the wall that its windows are measured from.
    const own = (massing.skylights ?? []).filter(({ edge }) => {
        const over = w[edge] + w[(edge + 1) % w.length]
        return over < 2 * middle === (i === 0)
      }),
      holes = own.map(item => putSkylight(bench, massing, item, base, (ridge - height) / ((w1 - w0) / 2)))
    bench.plane('roof:' + i, 'face', corners, more, holes)
    tiles(bench, 'roof:' + i, corners, holes, across ? 0 : 1)
  }
}
/** A window in the plane of the roof, that climbs `rise` for each metre in plan. Gives its opening in the tiles. */
function putSkylight(bench: Bench, massing: Massing, item: Skylight, base: number, rise: number) {
  const { index, edge, start, width, from, to } = item,
    { footprint, height, guess, shutters } = massing,
    [a, b] = [footprint[edge], footprint[(edge + 1) % footprint.length]],
    length = Math.hypot(b[0] - a[0], b[1] - a[1]),
    out = normal(a, b, polygonArea(footprint) >= 0 ? 1 : -1),
    id = 'window:' + index,
    more = guess?.windows?.has(index) ? { guess: true } : {},
    /** Metres along the wall below, from it into the house, and under the tiles. */
    spot = (u: number, v: number, deep = 0): Vec => {
      const [x, y] = lerp(a, b, u / length)
      return [x - out[0] * v, y - out[1] * v, base + height + v * rise + SLAB - deep]
    },
    box = (u0: number, u1: number, v0: number, v1: number, deep = 0) => [
      spot(u0, v0, deep),
      spot(u1, v0, deep),
      spot(u1, v1, deep),
      spot(u0, v1, deep)
    ],
    [left, right] = [start, start + width],
    hole = box(left, right, from, to),
    pane = box(left, right, from, to, 0.1),
    middle = spot(start + width / 2, (from + to) / 2),
    bar = 0.06,
    // The same width of frame along the slope, seen in plan.
    flat = bar / Math.hypot(1, rise)
  hole.forEach((p, i) => {
    const j = (i + 1) % 4,
      q = hole[j],
      side: Vec = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2]
    bench.add(id, 'reveal', [p, q, pane[j], pane[i]], minus(middle, side), more)
  })
  bench.add(id, 'glass', pane, up, { ...more, plain: true })
  for (const [u0, u1, v0, v1] of [
    [left, right, from, from + flat],
    [left, right, to - flat, to],
    [left, left + bar, from + flat, to - flat],
    [right - bar, right, from + flat, to - flat]
  ])
    bench.add(id, 'frame', box(u0, u1, v0, v1, 0.07), up, { ...more, plain: true })
  if (shutters) {
    const front = box(left, right, from, to, 0.03)
    bench.add(id, 'shutter', front, up, {
      ...more,
      falls: { from: front[2][2], to: front[0][2], aside: [out[0] / rise, out[1] / rise] }
    })
  }
  return hole
}
/** Rows of tiles, along the eaves and up to the windows between them. */
function tiles(bench: Bench, id: string, [a, b, c, d]: Corner[], holes: Vec[][] = [], axis = 0) {
  const run = Math.hypot(d[0][0] - a[0][0], d[0][1] - a[0][1]),
    rows = Math.floor(run / 0.42)
  for (let i = 1; i <= rows; i++) {
    const t = (i * 0.42) / run,
      row = ([p, z]: Corner, [q, top]: Corner): Vec => at(lerp(p, q, t), z + (top - z) * t + SLAB + 0.004)
    const [p, q] = [row(a, d), row(b, c)],
      // Where this row meets a window, as shares of its length.
      cuts = holes
        .filter(hole => hole[0][2] < p[2] && p[2] < hole[2][2])
        .map(hole => hole.map(point => (point[axis] - p[axis]) / (q[axis] - p[axis])))
        .map(shares => [Math.min(...shares), Math.max(...shares)])
        .toSorted((one, other) => one[0] - other[0]),
      ends = [0, ...cuts.flat(), 1],
      on = (share: number): Vec => [p[0] + (q[0] - p[0]) * share, p[1] + (q[1] - p[1]) * share, p[2]]
    for (let k = 0; k < ends.length; k += 2) bench.courses.push({ id, points: [on(ends[k]), on(ends[k + 1])] })
  }
}
function putWings(bench: Bench, massing: Massing, base: number, more: Partial<Piece>) {
  const { footprint, height, first = 0 } = massing,
    planes = overWings(footprint, height, massing.pitch!),
    { corner } = wingsOf(footprint)
  planes
    .filter(({ down }) => down)
    .forEach(({ corners }, i) =>
      bench.plane(
        'roof:' + i,
        'face',
        corners.map(([p, z]): Corner => [p, z + base]),
        more
      )
    )
  for (const { corners } of planes.filter(plane => !plane.down)) {
    const [p, q] = [corners[0][0], corners[1][0]],
      way: Vec = p[0] === q[0] ? [p[0] - corner[0], 0, 0] : [0, p[1] - corner[1], 0],
      open = massing.openGables?.find(edge => isEdge(footprint, edge - first, p, q))
    bench.add(
      open === undefined ? undefined : 'wall:' + open,
      open === undefined ? 'neutral' : 'face',
      corners.map(([point, z]) => at(point, z + base)),
      way
    )
  }
}

/** What covers the ground floor beside a smaller upper one. */
function putLower(bench: Bench, massing: Massing, upper: NonNullable<Massing['upper']>) {
  const { footprint, height, lower, guess } = massing,
    more = guess?.lower ? { guess: true } : {}
  bench.add(
    lower?.rise === undefined ? 'roof:low' : undefined,
    lower?.rise === undefined ? 'face' : 'neutral',
    footprint.map(p => at(p, height)),
    up,
    more
  )
  if (lower?.rise === undefined) return
  const floor: Floor = { pts: upper.footprint, walls: [], openings: [] },
    steps = stepsOf(floor, footprint),
    count = floor.pts.length,
    { rise } = lower
  let number = 0
  steps.forEach((list, i) => {
    const a = floor.pts[i],
      t = along(floor, i),
      o = outward(floor, i),
      length = lengthOf(floor, i),
      spot = (u: number, v: number): Point => [a[0] + t[0] * u + o[0] * v, a[1] + t[1] * u + o[1] * v]
    for (const { from, to, depth } of list) {
      // Round an outside corner the slope goes on as far as the one beside it.
      const further = (end: boolean) => {
          const corner = end ? to > length - 0.005 : from < 0.005,
            beside = steps[end ? next(i, count) : prev(i, count)]
          if (!corner || inside(floor, end ? next(i, count) : i) || !turns(floor, steps, i, end)) return 0
          return (end ? beside[0] : beside.at(-1)!).depth + EAVES
        },
        eaves = height - (EAVES * rise) / depth
      bench.plane(
        'roof:low:' + number++,
        'face',
        [
          [spot(from, 0), height + rise],
          [spot(from - further(false), depth + EAVES), eaves],
          [spot(to + further(true), depth + EAVES), eaves],
          [spot(to, 0), height + rise]
        ],
        more
      )
      for (const [u, side, open] of [
        [from, -1, !further(false)],
        [to, 1, !further(true)]
      ] as const)
        if (open)
          bench.add(
            undefined,
            'neutral',
            [at(spot(u, 0), height), at(spot(u, depth), height), at(spot(u, 0), height + rise)],
            [t[0] * side, t[1] * side, 0]
          )
    }
  })
}
/** One slope, from the house down to the far wall and a little further. */
function putLean(bench: Bench, [a, b, c, d]: Point[], high: number, low: number) {
  const deep = Math.hypot(b[0] - a[0], b[1] - a[1]),
    wide = Math.hypot(d[0] - a[0], d[1] - a[1]),
    // Metres past the walls: to the left and to the right, and down the slope.
    spot = (from: Point, to: Point, side: number, past: number): Corner => {
      const [x, y] = lerp(from, to, 1 + past / deep)
      return [
        [x + ((d[0] - a[0]) * side) / wide, y + ((d[1] - a[1]) * side) / wide],
        low - ((high - low) * past) / deep
      ]
    }
  bench.plane('roof', 'face', [
    spot(a, b, -VERGE, -deep),
    spot(a, b, -VERGE, EAVES),
    spot(d, c, VERGE, EAVES),
    spot(d, c, VERGE, -deep)
  ])
}
/** An unheated garage: it stands with the house and has no part in its balance. */
function putGarage(bench: Bench, massing: Massing) {
  const { garage, guess, height: floor } = massing,
    { corners, slope, under, high, openings = [] } = garage!,
    height = under ? Math.min(garage!.height, floor) : garage!.height,
    [a, , , d] = corners,
    wide = Math.hypot(a[0] - d[0], a[1] - d[1]),
    own = new Bench(),
    body: Massing = {
      ...{ footprint: corners, faces: [], height, schematic: false, rotation: 0, doors: garageDoor(massing) },
      windows: openings.flatMap(({ kind, side, at: start, w, h, sill }, index) =>
        kind === 'window' ? [{ index, edge: side, start, width: w, sill, height: h, areaM2: w * h }] : []
      ),
      ...(high === undefined ? {} : { tops: [high, height, height, high] }),
      ...(slope && high === undefined
        ? {
            ridge: height + (wide / 2) * slope,
            // The ridge runs away from the house.
            ridgeAxis: Math.abs(a[0] - d[0]) > Math.abs(a[1] - d[1]) ? ('y' as const) : ('x' as const),
            attic: true
          }
        : {})
    }
  putVolume(own, body, 0)
  // With rooms on it, it ends at their floor, without eaves.
  if (under)
    own.add(
      undefined,
      'face',
      corners.map(p => at(p, height)),
      up
    )
  else if (high !== undefined) putLean(own, corners, high, height)
  else putRoof(own, body, 0)
  for (const piece of own.pieces)
    bench.pieces.push({
      ...piece,
      id: undefined,
      stuff: piece.stuff === 'face' ? 'neutral' : piece.stuff === 'glass' ? 'reveal' : piece.stuff,
      ...(guess?.garage ? { guess: true } : {})
    })
}
/** An unheated sunspace: its frame. What the house loses behind it is drawn on the house. */
function putSunspace(bench: Bench, { sunspace, guess }: Massing) {
  const [a, b] = sunspace!.corners,
    away: Vec = [b[0] - a[0], b[1] - a[1], 0],
    ways: Vec[] = [[a[0] - sunspace!.corners[3][0], a[1] - sunspace!.corners[3][1], 0], [0, 0, 0], away, up]
  ways[1] = ways[0].map(value => -value) as Vec
  frameOf(sunspace!, -PLINTH_DEPTH).forEach(({ points, holes }, i) =>
    bench.add(undefined, 'frame', points, ways[i], { holes, ...(guess?.sunspace ? { guess: true } : {}) })
  )
}
/** A pergola: its cover, its beams and its posts. */
function putPergola(bench: Bench, pergola: NonNullable<Massing['pergolas']>[number]) {
  const [a, b, , d] = pergola.corners,
    away: Vec = [b[0] - a[0], b[1] - a[1], 0],
    left: Vec = [a[0] - d[0], a[1] - d[1], 0],
    right = left.map(value => -value) as Vec,
    ways = [up, left, right, away, left, away, right, away]
  pergolaFrame(pergola, -PLINTH_DEPTH).forEach(({ points, holes }, i) =>
    bench.add(undefined, 'frame', points, ways[i], { holes, ...(pergola.guess ? { guess: true } : {}) })
  )
}
/** The ground against the walls. */
function putSoil(bench: Bench, { soil = [] }: Massing) {
  for (const { points, facing } of soil.flatMap(strip => banksOf(strip, -PLINTH_DEPTH)))
    bench.add(undefined, 'soil', points, facing)
}
function putVolume(bench: Bench, massing: Massing, base: number) {
  const { footprint, first = 0 } = massing,
    orient = polygonArea(footprint) >= 0 ? 1 : -1
  footprint.forEach((a, i) =>
    putWall(bench, massing, a, footprint[(i + 1) % footprint.length], first + i, base, orient)
  )
}

/**
 * The junctions as strips on the house. A strip is as wide as the window that loses the same, so it has the colour of one and
 * its area tells how much. That of the slab lies on the plinth, and that of an eaves on the edge of the roof: the places where
 * they are would not be seen.
 */
function putSeams(bench: Bench, massing: Massing, base: number, { foot, head }: { foot: boolean; head: boolean }) {
  const { footprint, height, ridge, seams, floors = [], first = 0, attic } = massing
  if (!seams) return
  const count = footprint.length,
    orient = polygonArea(footprint) >= 0 ? 1 : -1,
    proud = 0.015,
    put = (kind: string, points: Vec[], way: Vec) => bench.add('bridge:' + kind, 'seam', points, way, { plain: true }),
    { wallFloor = 0, wallRoof = 0, intermediateFloor = 0, outsideCorner = 0, insideCorner = 0 } = seams
  footprint.forEach((a, i) => {
    const b = footprint[(i + 1) % count],
      length = Math.hypot(b[0] - a[0], b[1] - a[1]),
      out = normal(a, b, orient),
      way: Vec = [...out, 0],
      off = (u: number, by: number, z: number): Vec => {
        const [x, y] = lerp(a, b, u / length)
        return [x + out[0] * by, y + out[1] * by, base + z]
      },
      /** An upright strip before this wall. */
      strip = (kind: string, [u0, u1]: Stretch, z0: number, z1: number, by = proud) =>
        put(kind, [off(u0, by, z0), off(u1, by, z0), off(u1, by, z1), off(u0, by, z1)], way)
    for (const part of partsOf(massing, first + i, length)[0]) {
      const [u0, u1] = part
      if (foot && wallFloor)
        put(
          'wallFloor',
          [off(u0, 0, proud), off(u1, 0, proud), off(u1, wallFloor, proud), off(u0, wallFloor, proud)],
          up
        )
      if (intermediateFloor)
        for (const z of floors) strip('intermediateFloor', part, z - intermediateFloor / 2, z + intermediateFloor / 2)
      if (!head || !wallRoof || massing.tops) continue
      if (ridge === undefined) strip('wallRoof', part, height, height + wallRoof, EAVES + proud)
      else if (count === 4 && !isGable(massing, a, b)) {
        const low =
          height - (EAVES * (ridge - height)) / (Math.hypot(...minus(at(footprint[(i + 2) % 4], 0), at(b, 0))) / 2)
        strip('wallRoof', part, low + 0.02, low + 0.02 + wallRoof, EAVES + proud)
      } else if (attic) strip('wallRoof', part, height - wallRoof / 2, height + wallRoof / 2)
      else if (count === 4) {
        const peak = off(length / 2, proud, ridge),
          ends = [off(0, proud, height), off(length, proud, height)]
        for (const end of ends)
          put(
            'wallRoof',
            [end, peak, [peak[0], peak[1], peak[2] - wallRoof * 1.3], [end[0], end[1], end[2] - wallRoof * 1.3]],
            way
          )
      }
    }
    // The corner at `b`, on both of its walls. It is left out where a joined house begins.
    const c = footprint[(i + 2) % count],
      turn = orient * ((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])),
      wide = turn > 0 ? outsideCorner : insideCorner,
      kind = turn > 0 ? 'outsideCorner' : 'insideCorner'
    if (!wide || massing.joined?.some(edge => edge === first + i || edge === first + ((i + 1) % count))) return
    strip(kind, [length - wide / 2, length], 0, height)
    const side = normal(b, c, orient),
      far = lerp(b, c, wide / 2 / Math.hypot(c[0] - b[0], c[1] - b[1])),
      over = ([x, y]: Point, z: number): Vec => [x + side[0] * proud, y + side[1] * proud, base + z]
    put(kind, [over(b, 0), over(far, 0), over(far, height), over(b, height)], [...side, 0])
  })
}

/** Every piece of a house. */
export function modelOf(massing: Massing): Model {
  const { footprint, height, upper, garage } = massing,
    bench = new Bench(),
    orient = polygonArea(footprint) >= 0 ? 1 : -1,
    // The windows of a smaller upper floor are listed with those below.
    main = upper ? { ...massing, windows: massing.windows.filter(bay => bay.edge < footprint.length) } : massing
  bench.slab('floor', 'face', offset(footprint, PLINTH, orient), -PLINTH_DEPTH, 0)
  putVolume(bench, main, 0)
  if (upper) {
    const { shutters, guess } = massing,
      above = {
        ...upper,
        ...(shutters ? { shutters } : {}),
        ...(guess ? { guess } : {}),
        ...(massing.opens ? { opens: true } : {}),
        ...(massing.seams ? { seams: massing.seams } : {})
      }
    if (massing.lower) putLower(bench, massing, upper)
    putVolume(bench, above, height)
    putRoof(bench, above, height)
    putSeams(bench, { ...massing, floors: [height] }, 0, { foot: true, head: false })
    putSeams(bench, above, height, { foot: false, head: true })
  } else {
    putRoof(bench, massing, 0)
    putSeams(bench, massing, 0, { foot: true, head: true })
  }
  if (garage) putGarage(bench, massing)
  if (massing.sunspace) putSunspace(bench, massing)
  for (const pergola of massing.pergolas ?? []) putPergola(bench, pergola)
  putSoil(bench, massing)
  const [xs, ys] = [0, 1].map(axis => footprint.map(point => point[axis])),
    centre: Point = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2],
    all = bench.pieces.flatMap(({ points }) => points),
    veils = putVeils(bench.pieces, massing)
  return {
    pieces: bench.pieces,
    courses: bench.courses,
    centre,
    veils,
    ...(massing.tones ? { tones: massing.tones } : {}),
    beside: besideOf(massing),
    stubs: stubsOf(massing),
    radius: Math.max(...all.map(([x, y]) => Math.hypot(x - centre[0], y - centre[1]))),
    top: Math.max(...all.map(([, , z]) => z))
  }
}
/** The area of a flat outline without its holes, in m²: a test compares it with what the calculation counts. */
export function areaOf({ points, holes = [] }: Piece) {
  const size = (outline: Vec[]) => {
    const [origin] = outline
    let total: Vec = [0, 0, 0]
    for (let i = 1; i < outline.length - 1; i++) {
      const part = cross(minus(outline[i], origin), minus(outline[i + 1], origin))
      total = [total[0] + part[0], total[1] + part[1], total[2] + part[2]]
    }
    return Math.hypot(...total) / 2
  }
  return size(points) - holes.reduce((acc, hole) => acc + size(hole), 0)
}
