// The plan of a described house: one outline with walls at right angles, and openings on the walls. No drawing here.
// It is seen from above with the front at the bottom: x runs to the right, y to the back, in metres, outside.
import { fixed, L } from './i18n.ts'

export type XY = readonly [x: number, y: number]
export interface Wall {
  id: string
  /** The visitor typed this length or pulled this wall. Without it the length is a guess, and is drawn as one. */
  given?: boolean
  /** A joined house stands against it. */
  joined?: boolean
}
export type OpeningKind = 'window' | 'bay' | 'door'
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
  h: number
  sill: number
  assumed?: boolean
}
/** The wall of index i goes from corner i to the next one, counterclockwise. */
export interface Plan {
  pts: XY[]
  walls: Wall[]
  openings: Opening[]
  /** The levels whose openings the visitor changed. Those of the others are assumed again for every house. */
  placed: Level[]
}
/** Outside to inside of a wall. The example houses have the same. */
export const wallM = 0.35

/** Says to the visitor why a change was not made. */
export class Refused extends Error {}
const refuse = (words: string): never => {
  throw new Refused(words)
}
export const metres = (value: number) => fixed(value, 2)
export const cm = (value: number) => Math.round(value * 100) / 100
const next = (i: number, count: number) => (i + 1) % count
const prev = (i: number, count: number) => (i + count - 1) % count

// ---- Reading a plan
type Outline = Pick<Plan, 'pts'>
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
    return [x - (a[0] + b[0]) * wallM, y - (a[1] + b[1]) * wallM]
  })
export const boxOf = (pts: readonly XY[]) => {
  const xs = pts.map(([x]) => x),
    ys = pts.map(([, y]) => y)
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }
}
/** Where an opening can begin and end: not in the thickness of the wall next to it. */
export function reach(plan: Outline, i: number): [from: number, to: number] {
  return [inside(plan, i) ? 0 : wallM, cm(lengthOf(plan, i) - (inside(plan, next(i, plan.pts.length)) ? 0 : wallM))]
}
/**
 * The lengths that are known: the given ones, and the last of each direction, which follows from the others because the
 * outline closes.
 */
export function known(plan: Plan): boolean[] {
  const list = plan.walls.map(({ given }) => Boolean(given))
  for (const axis of [0, 1]) {
    const same = plan.walls.map((_, i) => i).filter(i => along(plan, i)[axis]),
      open = same.filter(i => !list[i])
    if (open.length === 1) list[open[0]] = true
  }
  return list
}
/** A length that followed from the others stays known when they change. */
const settleKnown = (plan: Plan) =>
  known(plan).forEach((sure, i) => {
    if (sure) plan.walls[i].given = true
  })
/** The five lengths and the corner by which the short questions describe the same outline. */
export function measuresOf(plan: Outline) {
  const { x0, x1, y0, y1 } = boxOf(plan.pts),
    width = cm(x1 - x0),
    depth = cm(y1 - y0),
    hollow = plan.pts.findIndex((_, i) => plan.pts.length > 4 && inside(plan, i))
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
const longest = 40,
  /** The narrowest wing, outside: a room of 1.30 m. */
  narrowest = 2
const onlyOne = () =>
  refuse(
    L(
      'La page calcule un rectangle ou un L : un seul coin en moins.',
      'The page calculates a rectangle or an L: one missing corner only.'
    )
  )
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
/** Refuses an outline that the page does not calculate. It takes a rectangle or an L with room inside. */
export function sound(plan: Outline) {
  const { width, depth, cutWidth = 0, cutDepth = 0 } = measuresOf(plan)
  if (plan.pts.length > 6) onlyOne()
  if (Math.max(width, depth) > longest)
    refuse(L(`Un mur mesure ${longest} m au plus.`, `A wall is ${longest} m long at most.`))
  if (width - cutWidth < narrowest || depth - cutDepth < narrowest || areaOf(plan.pts) < 20 || crosses(plan))
    refuse(L('Il resterait trop peu de place à l’intérieur.', 'Too little room would be left inside.'))
}
/** Every wall keeps its way: a wall pulled past its neighbour would turn round. */
const keepWay = (plan: Plan, was: readonly XY[]) =>
  plan.pts.forEach((_, i) => {
    const [x, y] = along(plan, i)
    if (x === -was[i][0] && y === -was[i][1] && (x || y))
      refuse(L('Ce mur irait au-delà du mur suivant.', 'This wall would go past the next one.'))
  })
/** Takes out corners where the plan no longer turns, with the walls that have no length left. */
export function tidy(plan: Plan) {
  for (let i = 0; i < plan.pts.length && plan.pts.length > 4; i++)
    if (lengthOf(plan, i) < 0.005) {
      plan.pts.splice(i, 1)
      const [gone] = plan.walls.splice(i, 1)
      plan.openings = plan.openings.filter(({ wall }) => wall !== gone.id)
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
    for (const opening of plan.openings)
      if (opening.wall === gone.id) Object.assign(opening, { wall: kept.id, at: cm(opening.at + shift) })
    if (!gone.given) delete kept.given
    plan.pts.splice(i, 1)
    plan.walls.splice(i, 1)
    i = -1
  }
}
/** Pushes a wall along its own normal. Openings on the walls beside it stay where they are in the house. */
export function moveWall(plan: Plan, i: number, by: number) {
  const count = plan.pts.length,
    was = plan.pts.map((_, k) => along(plan, k)),
    [nx, ny] = outward(plan, i),
    after = next(i, count),
    before = lengthOf(plan, after)
  for (const k of [i, after]) plan.pts[k] = [cm(plan.pts[k][0] + nx * by), cm(plan.pts[k][1] + ny * by)]
  keepWay(plan, was)
  const grown = lengthOf(plan, after) - before
  for (const opening of plan.openings) if (opening.wall === plan.walls[after].id) opening.at = cm(opening.at + grown)
}
/** A wall pulled by hand: the lengths of the two walls beside it are what the visitor chose. */
export function pullWall(plan: Plan, i: number, by: number) {
  if (!by) return
  const count = plan.pts.length
  moveWall(plan, i, by)
  for (const k of [prev(i, count), next(i, count)]) plan.walls[k].given = true
}
/** Gives a wall a length: the wall at its far end moves, and the one after that follows. */
export function setLength(plan: Plan, i: number, metresLong: number) {
  if (metresLong < 0.3 || metresLong > longest)
    refuse(L(`Un mur mesure de 0,30 à ${longest} m.`, `A wall is 0.30 to ${longest} m long.`))
  const far = next(i, plan.pts.length),
    [ax, ay] = along(plan, i),
    [nx, ny] = outward(plan, far)
  moveWall(plan, far, (metresLong - lengthOf(plan, i)) * (ax * nx + ay * ny))
  plan.walls[i].given = true
}
/** Two corners more in the place of one: a rectangle becomes an L. The hollow corner of an L is filled again. */
export function cutCorner(plan: Plan, i: number) {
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
  if (count > 4) onlyOne()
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
  for (const opening of plan.openings) {
    // What stood on the part that goes back goes back with it.
    if (opening.wall === one.id && opening.at + opening.w / 2 > left)
      Object.assign(opening, { wall: ids[1], at: cm(Math.max(0, opening.at - left)) })
    else if (opening.wall === two.id) {
      if (opening.at + opening.w / 2 < on) opening.wall = ids[0]
      else opening.at = cm(Math.max(0, opening.at - on))
    }
  }
  delete one.given
  delete two.given
  plan.pts.splice(i, 1, p, [cm(p[0] + b[0] * on), cm(p[1] + b[1] * on)], q)
  plan.walls.splice(i, 0, { id: ids[0] }, { id: ids[1] })
}

// ---- Openings
export const sizes: Record<OpeningKind, { w: number; h: number; sill: number }> = {
  window: { w: 1.2, h: 1.25, sill: 0.9 },
  bay: { w: 2.4, h: 2.15, sill: 0 },
  door: { w: 0.9, h: 2.15, sill: 0 }
}
/** What limits an opening besides its wall. */
export interface Room {
  ceiling: number
  /** The slope of the roof over the rooms upstairs, and the height of the wall where it begins. */
  pitch: number
  knee: number
}
/** Whether a wall upstairs goes up to the ridge, under the slopes. The ridge runs along the longer side. */
export function gable(plan: Outline, i: number) {
  const { width, depth } = measuresOf(plan)
  return width >= depth === Boolean(along(plan, i)[1])
}
/** The width that an opening needs between the ends of a gable, for its top to stay under the slope. */
export const underSlope = ({ sill, h }: Pick<Opening, 'sill' | 'h'>, { pitch, knee }: Room) =>
  Math.max(0, (sill + h - knee) / Math.tan((pitch * Math.PI) / 180))
/** What is wrong with an opening, in words. */
export function trouble(plan: Plan, opening: Opening, room: Room): string | undefined {
  const i = indexOf(plan, opening.wall),
    [from, to] = reach(plan, i),
    { at, w, h, sill, level } = opening
  if (w > to - from + 1e-6) return L('Plus large que son mur.', 'Wider than its wall.')
  if (at < from - 1e-6 || at + w > to + 1e-6) return L('Dépasse du mur.', 'Goes past the wall.')
  if (level === 'slopes') {
    if (!gable(plan, i))
      return L('Sous la pente, ce mur n’a qu’un mètre de haut.', 'Under the slope, this wall is only one metre high.')
    const clear = underSlope(opening, room)
    if (at < from + clear - 1e-6 || at + w > to - clear + 1e-6)
      return L('Dépasse de la pente du toit.', 'Goes past the slope of the roof.')
  } else if (sill + h > room.ceiling + 1e-6)
    return L(
      `Plus haut que le plafond (${metres(room.ceiling)} m).`,
      `Higher than the ceiling (${metres(room.ceiling)} m).`
    )
  const meets = plan.openings.some(
    other =>
      other !== opening &&
      other.level === level &&
      other.wall === opening.wall &&
      at < other.at + other.w - 1e-6 &&
      other.at < at + w - 1e-6
  )
  return meets ? L('Deux ouvertures se chevauchent.', 'Two openings overlap.') : undefined
}
/** Keeps openings on their wall. A guess gives way to what the visitor said, and to the wall. */
export function settleOpenings(plan: Plan, room: Room) {
  for (const opening of plan.openings) {
    const i = indexOf(plan, opening.wall),
      [from, to] = reach(plan, i),
      clear = opening.level === 'slopes' && gable(plan, i) ? underSlope(opening, room) : 0
    if (opening.assumed) opening.w = Math.min(opening.w, Math.max(0.4, cm(to - from - 2 * clear - 0.2)))
    opening.at = cm(Math.max(from + clear, Math.min(opening.at, to - clear - opening.w)))
  }
  for (const opening of plan.openings.filter(({ assumed }) => assumed))
    if (trouble(plan, opening, room)) plan.openings = plan.openings.filter(item => item !== opening)
}
/** The widest free place of a wall, for something that stands on it. */
function freeOn(plan: Plan, i: number, level: Level, clear: number) {
  const { id } = plan.walls[i],
    [first, last] = reach(plan, i),
    [from, to] = [first + clear, last - clear],
    all = plan.openings.filter(opening => opening.wall === id && opening.level === level).sort((a, b) => a.at - b.at)
  let best = { from, room: 0 },
    at = from
  for (const { at: begin, w } of [...all, { at: to, w: 0 }]) {
    if (begin - at > best.room) best = { from: at, room: begin - at }
    at = Math.max(at, begin + w)
  }
  return best
}
/** Puts an opening in the widest free place of a wall. */
export function place(plan: Plan, i: number, level: Level, kind: OpeningKind, id: string, room: Room) {
  const { w, h, sill } = sizes[kind],
    clear = level === 'slopes' ? cm(underSlope({ sill, h }, room) + 0.05) : 0,
    { from, room: free } = freeOn(plan, i, level, clear),
    width = Math.min(w, Math.floor((free - 0.2) * 10) / 10)
  if (width < 0.4) refuse(L('Il n’y a plus de place sur ce mur.', 'There is no room left on this wall.'))
  plan.openings.push({ id, wall: plan.walls[i].id, level, kind, at: cm(from + (free - width) / 2), w: width, h, sill })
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
