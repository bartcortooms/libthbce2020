// The plan of a described house: one outline with walls at right angles, and openings on the walls. No drawing here.
// It is seen from above with the front at the bottom: x runs to the right, y to the back, in metres, outside.
import type { Shades } from './shades.ts'
import { fixed, L } from './i18n.ts'

export type XY = readonly [x: number, y: number]
export interface Wall {
  id: string
  /** The visitor typed this length or pulled this wall. Without it the length is a guess, and is drawn as one. */
  given?: boolean
  /** A joined house stands against it. */
  joined?: boolean
  /** How high the ground outside stands against it, above the floor inside. Only on the ground floor. */
  soil?: number
  /** Its U in W/(m²·K), where it is not that of the other walls. */
  u?: number
}
export type OpeningKind = 'window' | 'bay' | 'door' | 'roof'
/** The ground floor, a full upper floor, and rooms under the slopes. A house keeps the windows of all three. */
export type Level = 'ground' | 'two' | 'slopes'
export const levels: readonly Level[] = ['ground', 'two', 'slopes']
export interface Opening {
  id: string
  wall: string
  level: Level
  kind: OpeningKind
  /** From the left end of the wall, seen from outside. */
  at: number
  w: number
  /** Of a roof window, along the slope. */
  h: number
  /** Its lower edge above the floor, also in a slope. */
  sill: number
  /** What shades it from above and from its sides. Nobody assumes any: a window has them when somebody says so. */
  shades?: Shades
  /** Its glazing, where it is not that of the other windows. */
  pane?: PaneKey
  assumed?: boolean
}
/** An unheated garage against a wall of the ground floor. What nobody said of it is assumed in plan-garage.ts. */
export interface Garage {
  wall: string
  /** From the left end of the wall, seen from outside, along the wall and away from it. */
  at: number
  w: number
  d: number
  /** Its place and size are a guess. */
  assumed?: boolean
  height?: number
  /** `lean` is one slope, down from the house. `sloped` has a ridge that runs away from it. */
  roof?: 'flat' | 'sloped' | 'lean'
  /** How high it is against the house, under one slope. */
  high?: number
  insulated?: boolean
  /** For the picture alone: the calculation takes the garage as one unheated space. Without them the page places a door. */
  openings?: GarageOpening[]
}
/** What a garage has in one of its walls, in metres. */
export interface GarageOpening {
  kind: 'window' | 'door' | 'gate'
  /** Counted from the wall on the left where it leaves the house: 0 left, 1 far end, 2 right, 3 on the side of the house. */
  side: number
  /** From the left end of that wall, seen from outside. */
  at: number
  w: number
  h: number
  sill: number
}
/** An unheated glazed space against a wall of the ground floor. What nobody said of it is assumed in plan-sunspace.ts. */
export interface Sunspace {
  wall: string
  /** From the left end of the wall, seen from outside, along the wall and away from it. */
  at: number
  w: number
  d: number
  /** Its place and size are a guess. */
  assumed?: boolean
  height?: number
  /** Outside blinds on its sides and its roof. */
  blinds?: boolean
}
/** What lies on a pergola: slats, a solid roof, a cloth that stays out, or plants that count as always in leaf or as none. */
export type Cover = 'slats' | 'full' | 'cloth' | 'leaves' | 'none'
/** A flat cover before the windows of a wall of the ground floor. What nobody said of it is assumed in plan-pergola.ts. */
export interface Pergola {
  wall: string
  /** From the left end of the wall, seen from outside, along the wall and away from it. */
  at: number
  w: number
  d: number
  /** Its place and size are a guess. */
  assumed?: boolean
  height?: number
  cover?: Cover
}
/** The roof beside a smaller upper floor. What nobody said of it is assumed in plan-upper.ts. */
export interface LowerRoof {
  kind?: 'flat' | 'attic'
  /** How far it rises against the wall of the upper floor, from the ceiling below. */
  rise?: number
  /** U of its insulation, in W/(m²·K). */
  u?: number
}
/** Rooms of the top floor without a ceiling, from a gable to some metres into the house. */
export interface OpenRooms {
  /** The gable, a wall of the floor that the roof lies on. */
  wall: string
  /** From the outer face of the gable. */
  far: number
  assumed?: boolean
}
/** The wall of index i goes from corner i to the next one, counterclockwise. */
export interface Floor {
  pts: XY[]
  walls: Wall[]
  openings: Opening[]
  garage?: Garage
  sunspace?: Sunspace
  /** Each before a wall of its own or beside another one, never two over one place. */
  pergolas?: Pergola[]
  /** How thick the outer walls are, for whoever said so. Both floors have the same. */
  thick?: number
}
/** The ground floor, with what stands on it and against it. */
/** A second or a third kind of glazing: see panes.ts. */
export type PaneKey = 'B' | 'C'
export interface Pane {
  /** Uw of the bare window, in W/(m²·K). */
  u: number
  /** Sw and TLw. Without them those of the other windows count. */
  solar?: number
  light?: number
}
export interface Plan extends Floor {
  panes?: Partial<Record<PaneKey, Pane>>
  /** An upper floor smaller than the ground floor, in the same coordinates. It holds the openings of the level `two`. */
  upper?: Floor
  lower?: LowerRoof
  open?: OpenRooms
  /** The levels whose openings the visitor changed. Those of the others are assumed again for every house. */
  placed: Level[]
}
/** What stands on a wall or against it, from a place along the wall. */
const standing = ({ openings, garage, sunspace, pergolas = [] }: Floor) => [
  ...openings,
  ...(garage ? [garage] : []),
  ...(sunspace ? [sunspace] : []),
  ...pergolas
]
export type Against = 'garage' | 'sunspace' | 'pergola'
/** What stands against the house: the garage, the sunspace, or the pergola with this number. */
export const againstOf = (floor: Floor, kind: Against, at = 0) =>
  kind === 'pergola' ? floor.pergolas?.[at] : floor[kind]
/** The floor that a level has its walls from. */
export const floorOf = (plan: Plan, level: Level | undefined): Floor => (level === 'two' && plan.upper) || plan
/** The openings of every level, each with the floor it stands on. */
export const openingsOf = (plan: Plan) =>
  [plan, ...(plan.upper ? [plan.upper] : [])].flatMap(floor => floor.openings.map(opening => ({ floor, opening })))
/** Outside to inside of a wall that nobody measured. The example houses have the same. */
export const wallM = 0.35
export const thickOf = (floor?: Pick<Floor, 'thick'>) => floor?.thick ?? wallM
/** The outer walls that the page takes: from a light one with its insulation to one of old stone. A choice of ours. */
export const thickLimits = [0.15, 0.6] as const
export const thickFits = (metresThick: number) =>
  metresThick >= thickLimits[0] - 1e-9 && metresThick <= thickLimits[1] + 1e-9

/** Says to the visitor why a change was not made. */
export class Refused extends Error {}
const gap = 0.45
/** The value nearest to the one that was wanted, by steps from the one that there is, which works. */
export function nearest(now: number, wanted: number, works: (value: number) => boolean, step = 0.01) {
  const all = Math.ceil(Math.abs(wanted - now) / step - 1e-6)
  let near = 0,
    far = all
  const at = (count: number) => Number((now + Math.sign(wanted - now) * count * step).toFixed(3))
  for (;;) {
    while (far - near > 1) {
      const middle = Math.floor((near + far) / 2)
      if (works(at(middle))) near = middle
      else far = middle
    }
    // Beyond a small gap it can work again: a wall upstairs stands well back from the one below, or right above it.
    let over = near + 2
    while (over < all && over <= near + gap / step && !works(at(over))) over++
    if (over >= all || over > near + gap / step) return at(near)
    near = over
    far = all
  }
}
export const refuse = (words: string): never => {
  throw new Refused(words)
}
export const metres = (value: number) => fixed(value, 2)
export const cm = (value: number) => Math.round(value * 100) / 100
export const next = (i: number, count: number) => (i + 1) % count
export const prev = (i: number, count: number) => (i + count - 1) % count

// ---- Reading a plan
type Outline = Pick<Plan, 'pts' | 'thick'>
export const ends = ({ pts }: Outline, i: number): [XY, XY] => [pts[i], pts[next(i, pts.length)]]
export function lengthOf(plan: Outline, i: number) {
  const [a, b] = ends(plan, i)
  return cm(Math.hypot(b[0] - a[0], b[1] - a[1]))
}
/** The way along a wall, one metre long. */
export function along(plan: Outline, i: number): XY {
  const [a, b] = ends(plan, i)
  return [Math.sign(b[0] - a[0]), Math.sign(b[1] - a[1])]
}
export function outward(plan: Outline, i: number): XY {
  const [x, y] = along(plan, i)
  return [y, -x]
}
export const indexOf = ({ walls }: Pick<Plan, 'walls'>, id: string) => walls.findIndex(wall => wall.id === id)
/** Whether the plan turns inwards at a corner. */
export function inside(plan: Outline, i: number) {
  const a = along(plan, prev(i, plan.pts.length)),
    b = along(plan, i)
  return a[0] * b[1] - a[1] * b[0] < 0
}
/** A wall of the missing corner of an L. */
export const inner = (plan: Outline, i: number) => inside(plan, i) || inside(plan, next(i, plan.pts.length))
/** The side of the house that a wall belongs to, for somebody who stands in front of it. */
export function sideOf(plan: Outline, i: number) {
  const [x, y] = outward(plan, i)
  return y < 0 ? 'front' : y > 0 ? 'back' : x > 0 ? 'right' : 'left'
}
export const areaOf = (pts: readonly XY[]) =>
  pts.reduce((sum, [x, y], i) => {
    const [u, v] = pts[next(i, pts.length)]
    return sum + x * v - u * y
  }, 0) / 2
/** The corners between the inside faces of the walls. */
export const innerOf = (plan: Outline): XY[] =>
  plan.pts.map(([x, y], i) => {
    const a = outward(plan, prev(i, plan.pts.length)),
      b = outward(plan, i)
    return [x - (a[0] + b[0]) * thickOf(plan), y - (a[1] + b[1]) * thickOf(plan)]
  })
export const boxOf = (pts: readonly XY[]) => {
  const xs = pts.map(([x]) => x),
    ys = pts.map(([, y]) => y)
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }
}
/** Where an opening can begin and end: not in the thickness of the wall next to it. */
export function reach(plan: Outline, i: number): [from: number, to: number] {
  const thick = thickOf(plan)
  return [inside(plan, i) ? 0 : thick, cm(lengthOf(plan, i) - (inside(plan, next(i, plan.pts.length)) ? 0 : thick))]
}
/**
 * The lengths that are known: the given ones, and the last of each direction, which follows from the others because the
 * outline closes.
 */
export function known(plan: Pick<Floor, 'pts' | 'walls'>): boolean[] {
  const list = plan.walls.map(({ given }) => Boolean(given))
  for (const axis of [0, 1]) {
    const same = plan.walls.map((_, i) => i).filter(i => along(plan, i)[axis]),
      open = same.filter(i => !list[i])
    if (open.length === 1) list[open[0]] = true
  }
  return list
}
/** A length that followed from the others stays known when they change. */
const settleKnown = (plan: Floor) =>
  known(plan).forEach((sure, i) => {
    if (sure) plan.walls[i].given = true
  })
/** The five lengths and the corner by which the short questions describe the same outline. */
export function measuresOf(plan: Outline) {
  const { x0, x1, y0, y1 } = boxOf(plan.pts),
    width = cm(x1 - x0),
    depth = cm(y1 - y0),
    hollow = plan.pts.length === 6 ? plan.pts.findIndex((_, i) => inside(plan, i)) : -1
  if (hollow < 0) return { width, depth, corner: 'none' as const, cutWidth: undefined, cutDepth: undefined }
  const [x, y] = plan.pts[hollow],
    // The rectangle around the house has one corner that is no corner of the house.
    isCorner = (a: number, b: number) => plan.pts.some(point => point[0] === a && point[1] === b),
    corner: 'front-right' | 'back-right' | 'back-left' | 'front-left' = !isCorner(x1, y0)
      ? 'front-right'
      : !isCorner(x1, y1)
        ? 'back-right'
        : !isCorner(x0, y1)
          ? 'back-left'
          : 'front-left'
  return {
    width,
    depth,
    corner,
    cutWidth: cm(corner.endsWith('right') ? x1 - x : x - x0),
    cutDepth: cm(corner.startsWith('front') ? y - y0 : y1 - y)
  }
}

// ---- Changing the outline
/** Gives the outer walls a thickness. The outside measures stay, and the rooms give way. */
export function setThick(plan: Plan, metresThick: number) {
  if (!thickFits(metresThick))
    refuse(
      L(
        `La page prend des murs extérieurs de ${thickLimits[0] * 100} à ${thickLimits[1] * 100} cm.`,
        `The page takes outer walls of ${thickLimits[0] * 100} to ${thickLimits[1] * 100} cm.`
      )
    )
  for (const floor of [plan, ...(plan.upper ? [plan.upper] : [])]) floor.thick = cm(metresThick)
}
const longest = 40,
  /** The shortest piece of wall, beside a corner. The text of a plan holds none that is shorter. */
  shortest = 0.1,
  /** The narrowest wing outside. */
  wing = 2
/** The narrowest wing: a room of 1.30 m, and never less than 2 m outside. */
export const narrowest = (plan: Outline) => Math.max(wing, 1.3 + 2 * thickOf(plan))
/** The least distance between two walls that face each other, across the rooms or across a court, and which walls. */
export function closest(plan: Outline, across: 'rooms' | 'court') {
  const count = plan.pts.length
  let far = Infinity,
    between: [number, number] | undefined
  for (let i = 0; i < count; i++)
    for (let j = 0; j < count; j++) {
      const [o, p] = [outward(plan, i), outward(plan, j)]
      if (o[0] !== -p[0] || o[1] !== -p[1]) continue
      const [a, b] = [boxOf(ends(plan, i)), boxOf(ends(plan, j))],
        off = ((b.x0 - a.x0) * o[0] + (b.y0 - a.y0) * o[1]) * (across === 'rooms' ? -1 : 1),
        over = o[0] ? Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) : Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)
      if (off > 0 && over > 1e-6 && off < far) [far, between] = [off, [i, j]]
    }
  return { far, between }
}
/** Two inside corners that nearly touch across the rooms: the house would be cut in two there. */
function pinched(plan: Outline) {
  const hollow = plan.pts.flatMap((p, i) => {
    const [a, b] = [outward(plan, prev(i, plan.pts.length)), outward(plan, i)]
    return inside(plan, i) ? [{ p, away: [a[0] + b[0], a[1] + b[1]] }] : []
  })
  return hollow.some(({ p, away }) =>
    hollow.some(other => {
      const far = [0, 1].map(axis => (p[axis] - other.p[axis]) * away[axis])
      return (
        other.away.every((way, axis) => way === -away[axis]) &&
        Math.min(...far) > -1e-6 &&
        Math.max(...far) < narrowest(plan) - 1e-6
      )
    })
  )
}
/** Two walls that do not follow each other meet. */
function crosses(plan: Outline) {
  const { pts } = plan,
    count = pts.length,
    box = (i: number) => boxOf(ends(plan, i))
  for (let i = 0; i < count; i++)
    for (let j = i + 2; j < count; j++) {
      if (i === 0 && j === count - 1) continue
      const [a, b] = [box(i), box(j)]
      if (a.x0 <= b.x1 + 1e-6 && b.x0 <= a.x1 + 1e-6 && a.y0 <= b.y1 + 1e-6 && b.y0 <= a.y1 + 1e-6) return true
    }
  return false
}
/** The most walls of a floor that the library calculates. */
export const mostWalls = 24
/** A wall that runs back along the one before it. */
const turnsBack = (plan: Outline) =>
  plan.pts.some((_, i) => {
    const [[ax, ay], [bx, by]] = [along(plan, prev(i, plan.pts.length)), along(plan, i)]
    return ax * bx + ay * by < 0
  })
/** Refuses an outline that the page does not calculate. It takes any with right angles and room inside. */
export function sound(plan: Outline, leastM2 = 20) {
  const { width, depth, cutWidth = 0, cutDepth = 0 } = measuresOf(plan)
  if (plan.pts.length > mostWalls)
    refuse(
      L(
        `La page calcule une maison de ${mostWalls} murs au plus.`,
        `The page calculates a house of ${mostWalls} walls at most.`
      )
    )
  if (Math.max(width, depth) > longest)
    refuse(L(`Un mur mesure ${longest} m au plus.`, `A wall is ${longest} m long at most.`))
  if (plan.pts.some((_, i) => lengthOf(plan, i) < shortest - 1e-6))
    refuse(
      L(
        `Il resterait un bout de mur de moins de ${metres(shortest)} m.`,
        `A piece of wall of less than ${metres(shortest)} m would be left.`
      )
    )
  if (plan.pts.length > 6 && closest(plan, 'court').far < 1 - 1e-6)
    refuse(
      L('Il resterait moins de 1 m entre deux murs, dehors.', 'Less than 1 m would be left between two walls, outside.')
    )
  if (
    Math.min(width - cutWidth, depth - cutDepth) < narrowest(plan) ||
    (plan.pts.length > 6 && closest(plan, 'rooms').far < narrowest(plan) - 1e-6) ||
    areaOf(plan.pts) < leastM2 ||
    turnsBack(plan) ||
    pinched(plan) ||
    crosses(plan)
  )
    refuse(L('Il resterait trop peu de place à l’intérieur.', 'Too little room would be left inside.'))
}
/** Every wall keeps its way: a wall pulled past its neighbour would turn round. */
const keepWay = (plan: Floor, was: readonly XY[]) =>
  plan.pts.forEach((_, i) => {
    const [x, y] = along(plan, i)
    if (x === -was[i][0] && y === -was[i][1] && (x || y))
      refuse(L('Ce mur irait au-delà du mur suivant.', 'This wall would go past the next one.'))
  })
/** Takes out corners where the plan no longer turns, with the walls that have no length left. */
export function tidy(plan: Floor) {
  for (let i = 0; i < plan.pts.length && plan.pts.length > 4; i++)
    if (lengthOf(plan, i) < 0.005) {
      plan.pts.splice(i, 1)
      const [gone] = plan.walls.splice(i, 1)
      plan.openings = plan.openings.filter(({ wall }) => wall !== gone.id)
      if (plan.garage?.wall === gone.id) delete plan.garage
      if (plan.sunspace?.wall === gone.id) delete plan.sunspace
      if (plan.pergolas) plan.pergolas = plan.pergolas.filter(({ wall }) => wall !== gone.id)
      i = -1
    }
  for (let i = 0; i < plan.pts.length && plan.pts.length > 4; i++) {
    const before = prev(i, plan.pts.length),
      a = along(plan, before),
      b = along(plan, i)
    if (a[0] !== b[0] || a[1] !== b[1]) continue
    const shift = lengthOf(plan, before),
      kept = plan.walls[before],
      gone = plan.walls[i]
    for (const item of standing(plan))
      if (item.wall === gone.id) Object.assign(item, { wall: kept.id, at: cm(item.at + shift) })
    if (!gone.given) delete kept.given
    plan.pts.splice(i, 1)
    plan.walls.splice(i, 1)
    i = -1
  }
}
/** Pushes a wall along its own normal. Openings on the walls beside it stay where they are in the house. */
export function moveWall(plan: Floor, i: number, by: number) {
  const count = plan.pts.length,
    was = plan.pts.map((_, k) => along(plan, k)),
    [nx, ny] = outward(plan, i),
    after = next(i, count),
    before = lengthOf(plan, after)
  for (const k of [i, after]) plan.pts[k] = [cm(plan.pts[k][0] + nx * by), cm(plan.pts[k][1] + ny * by)]
  keepWay(plan, was)
  const grown = lengthOf(plan, after) - before
  for (const item of standing(plan)) if (item.wall === plan.walls[after].id) item.at = cm(item.at + grown)
}
/** A wall pulled by hand: the lengths of the two walls beside it are what the visitor chose. */
export function pullWall(plan: Floor, i: number, by: number) {
  if (!by) return
  const count = plan.pts.length
  moveWall(plan, i, by)
  for (const k of [prev(i, count), next(i, count)]) plan.walls[k].given = true
}
/** Gives a wall a length: the wall at its far end moves, and the one after that follows. */
export function setLength(plan: Floor, i: number, metresLong: number) {
  if (metresLong < 0.3 || metresLong > longest)
    refuse(L(`Un mur mesure de 0,30 à ${longest} m.`, `A wall is 0.30 to ${longest} m long.`))
  const far = next(i, plan.pts.length),
    [ax, ay] = along(plan, i),
    [nx, ny] = outward(plan, far)
  moveWall(plan, far, (metresLong - lengthOf(plan, i)) * (ax * nx + ay * ny))
  plan.walls[i].given = true
}
/** Pushes a part of a wall in or out, with a new wall at each of its ends. What stood on it goes with it. */
export function pushPart(plan: Floor, i: number, from: number, to: number, by: number) {
  settleKnown(plan)
  const [a] = ends(plan, i),
    t = along(plan, i),
    o = outward(plan, i),
    wall = plan.walls[i],
    spot = (u: number, v: number): XY => [cm(a[0] + t[0] * u + o[0] * v), cm(a[1] + t[1] * u + o[1] * v)],
    rest = { ...wall }
  delete rest.given
  for (const item of standing(plan)) {
    if (item.wall !== wall.id) continue
    const middle = item.at + item.w / 2
    if (middle > to) Object.assign(item, { wall: 'p4', at: cm(item.at - to) })
    else if (middle > from) Object.assign(item, { wall: 'p2', at: cm(Math.max(0, item.at - from)) })
  }
  plan.pts.splice(i + 1, 0, spot(from, 0), spot(from, by), spot(to, by), spot(to, 0))
  plan.walls.splice(
    ...([i, 1] as const),
    ...[
      { ...rest, id: wall.id },
      { id: 'p1', given: true },
      { ...rest, id: 'p2', given: true }
    ],
    ...[
      { id: 'p3', given: true },
      { ...rest, id: 'p4' }
    ]
  )
}
/** Two corners more in the place of one: a rectangle becomes an L. The hollow corner of an L is filled again. */
export function cutCorner(plan: Floor, i: number) {
  settleKnown(plan)
  const count = plan.pts.length,
    before = prev(i, count),
    one = plan.walls[before],
    two = plan.walls[i]
  if (inside(plan, i)) {
    const [p, r, q] = [plan.pts[before], plan.pts[i], plan.pts[next(i, count)]]
    // The two walls change places, and go outside round.
    plan.pts[i] = [cm(p[0] + q[0] - r[0]), cm(p[1] + q[1] - r[1])]
    plan.walls[before] = two
    plan.walls[i] = one
    return tidy(plan)
  }
  const part = (length: number) => Math.max(1, Math.round(length * 3.5) / 10),
    back = part(lengthOf(plan, before)),
    on = part(lengthOf(plan, i)),
    a = along(plan, before),
    b = along(plan, i),
    [x, y] = plan.pts[i],
    left = lengthOf(plan, before) - back,
    p: XY = [cm(x - a[0] * back), cm(y - a[1] * back)],
    q: XY = [cm(x + b[0] * on), cm(y + b[1] * on)],
    ids = ['c1', 'c2']
  for (const item of standing(plan)) {
    // What stood on the part that goes back goes back with it.
    if (item.wall === one.id && item.at + item.w / 2 > left)
      Object.assign(item, { wall: ids[1], at: cm(Math.max(0, item.at - left)) })
    else if (item.wall === two.id) {
      if (item.at + item.w / 2 < on) item.wall = ids[0]
      else item.at = cm(Math.max(0, item.at - on))
    }
  }
  delete one.given
  delete two.given
  plan.pts.splice(i, 1, p, [cm(p[0] + b[0] * on), cm(p[1] + b[1] * on)], q)
  plan.walls.splice(i, 0, { id: ids[0] }, { id: ids[1] })
}

// ---- Going round a paper plan
export type Way = 'right' | 'up' | 'left' | 'down'
export interface Leg {
  way: Way
  length: number
}
const ways: Record<Way, XY> = { right: [1, 0], up: [0, 1], left: [-1, 0], down: [0, -1] }
export const isLevel = (way: Way) => way === 'left' || way === 'right'
export function trace(legs: readonly Leg[]): XY[] {
  const pts: XY[] = [[0, 0]]
  for (const { way, length } of legs) {
    const [x, y] = pts.at(-1)!
    pts.push([cm(x + ways[way][0] * length), cm(y + ways[way][1] * length)])
  }
  return pts
}
/** The walls of a finished walk, in either sense and from any corner, with nothing on them yet. */
function outlineOf(legs: readonly Leg[]): Plan | undefined {
  const pts = trace(legs).slice(0, -1),
    list = areaOf(pts) < 0 ? pts.toReversed() : pts
  if (list.length < 4) return
  const { x0, y0 } = boxOf(list),
    plan: Plan = {
      pts: list.map(([x, y]): XY => [cm(x - x0), cm(y - y0)]),
      walls: list.map((_, i) => ({ id: 'm' + i, given: true })),
      openings: [],
      placed: []
    }
  tidy(plan)
  const turns = plan.pts.every((_, i) => {
    const a = along(plan, prev(i, plan.pts.length)),
      b = along(plan, i)
    return a[0] * b[0] + a[1] * b[1] === 0
  })
  return turns && !crosses(plan) && areaOf(plan.pts) > 1 ? plan : undefined
}
/** The walls that bring the walk back to where it began: one or two. Nothing when no such walls make a house. */
export function closing(legs: readonly Leg[]): Leg[] | undefined {
  if (legs.length < 2) return
  const [x, y] = trace(legs).at(-1)!,
    level = isLevel(legs.at(-1)!.way),
    across: Leg[] = x ? [{ way: x > 0 ? 'left' : 'right', length: Math.abs(x) }] : [],
    upright: Leg[] = y ? [{ way: y > 0 ? 'down' : 'up', length: Math.abs(y) }] : [],
    rest = level ? [...upright, ...across] : [...across, ...upright]
  // The next wall has to turn.
  if (rest.length && isLevel(rest[0].way) === level) return
  return outlineOf([...legs, ...rest]) ? rest : undefined
}
/** The outline of a finished walk. Refuses one that the page cannot calculate. */
export function walked(legs: readonly Leg[]): Plan {
  const plan = outlineOf(legs)
  if (!plan) return refuse(L('Ce tour ne ferme pas une maison.', 'This round does not close a house.'))
  sound(plan)
  return plan
}
