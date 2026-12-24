// PROTOTYPE. A house as its plan: one outline per floor, walls at right angles, openings on the walls. No drawing here.
// The plan is seen from above with the front at the bottom: x runs to the right, y to the back, in metres, outside.
export type XY = readonly [x: number, y: number]
export interface Wall {
  id: string
  /** The visitor typed this length or pulled this wall. Without it the length is a guess, and is drawn as one. */
  given?: boolean
  /** A joined house stands against it. */
  joined?: boolean
}
export type OpeningKind = 'window' | 'bay' | 'door'
export interface Opening {
  id: string
  wall: string
  kind: OpeningKind
  /** From the left end of the wall, seen from outside. */
  at: number
  w: number
  h: number
  sill: number
  assumed?: boolean
}
/** The wall of index i goes from corner i to the next one, counterclockwise. */
export interface Floor {
  pts: XY[]
  walls: Wall[]
  openings: Opening[]
}
export interface Garage {
  wall: string
  at: number
  /** Along the wall, and away from it. */
  w: number
  d: number
}
export interface RoofWindow {
  id: string
  /** The slope towards the lower coordinate, or the other one. */
  slope: 0 | 1
  at: number
  /** From the eaves, along the slope. */
  up: number
  w: number
  h: number
}
export interface House {
  ground: Floor
  /** `same`: over the whole ground floor. `own`: its own walls. `slopes`: rooms under the roof. */
  upper?: { kind: 'same' | 'own' | 'slopes'; floor: Floor }
  garage?: Garage
  roof: { kind: 'flat' | 'pitched'; pitch: number; windows: RoofWindow[] }
  /** Where the bottom of the plan looks, clockwise from the south. */
  front: number
  northGiven?: boolean
  /** The last number given to a wall or an opening. */
  last: number
}
/** Outside to inside of a wall, as in the described house of the Atelier. */
export const thick = 0.35,
  ceiling = 2.5,
  between = 0.3,
  knee = 1,
  garageHeight = 2.6

/** Says to the visitor why a change was not made. */
export class Refused extends Error {}
const refuse = (words: string): never => {
  throw new Refused(words)
}
export const metres = (value: number, digits = 2) =>
  value.toLocaleString('fr-FR', { minimumFractionDigits: digits, maximumFractionDigits: 2 })
const cm = (value: number) => Math.round(value * 100) / 100
const next = (i: number, count: number) => (i + 1) % count
const prev = (i: number, count: number) => (i + count - 1) % count

// ---- Reading a floor
export const ends = ({ pts }: Floor, i: number): [XY, XY] => [pts[i], pts[next(i, pts.length)]]
export function lengthOf(floor: Floor, i: number) {
  const [a, b] = ends(floor, i)
  return cm(Math.hypot(b[0] - a[0], b[1] - a[1]))
}
/** The way along a wall, one metre long. */
export function along(floor: Floor, i: number): XY {
  const [a, b] = ends(floor, i)
  return [Math.sign(b[0] - a[0]), Math.sign(b[1] - a[1])]
}
export function outward(floor: Floor, i: number): XY {
  const [x, y] = along(floor, i)
  return [y, -x]
}
export const indexOf = (floor: Floor, id: string) => floor.walls.findIndex(wall => wall.id === id)
/** Whether the plan turns inwards at a corner. */
export function inside(floor: Floor, i: number) {
  const a = along(floor, prev(i, floor.pts.length)),
    b = along(floor, i)
  return a[0] * b[1] - a[1] * b[0] < 0
}
export const areaOf = (pts: readonly XY[]) =>
  pts.reduce((sum, [x, y], i) => {
    const [u, v] = pts[next(i, pts.length)]
    return sum + x * v - u * y
  }, 0) / 2
/** The corners between the inside faces of the walls. */
export const innerOf = (floor: Floor): XY[] =>
  floor.pts.map(([x, y], i) => {
    const a = outward(floor, prev(i, floor.pts.length)),
      b = outward(floor, i)
    return [x - (a[0] + b[0]) * thick, y - (a[1] + b[1]) * thick]
  })
export const boxOf = (pts: readonly XY[]) => {
  const xs = pts.map(([x]) => x),
    ys = pts.map(([, y]) => y)
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }
}
/** Where an opening can begin and end: not in the thickness of the wall next to it. */
export function reach(floor: Floor, i: number): [from: number, to: number] {
  return [inside(floor, i) ? 0 : thick, cm(lengthOf(floor, i) - (inside(floor, next(i, floor.pts.length)) ? 0 : thick))]
}
/**
 * The lengths that are known: the given ones, and the last of each direction, which follows from the others because the
 * outline closes.
 */
export function known(floor: Floor): boolean[] {
  const list = floor.walls.map(({ given }) => Boolean(given))
  for (const axis of [0, 1]) {
    const same = floor.walls.map((_, i) => i).filter(i => along(floor, i)[axis]),
      open = same.filter(i => !list[i])
    if (open.length === 1) list[open[0]] = true
  }
  return list
}
/** A length that followed from the others stays known when they change. */
const settleKnown = (floor: Floor) =>
  known(floor).forEach((sure, i) => {
    if (sure) floor.walls[i].given = true
  })
/** The parts of the house's floor areas and of its openings that the page shows. */
export const floorsOf = ({ ground, upper }: House) => (upper ? [ground, upper.floor] : [ground])
export const glassOf = (house: House) =>
  floorsOf(house)
    .flatMap(({ openings }) => openings)
    .filter(({ kind }) => kind !== 'door')
    .concat(house.roof.windows as unknown as Opening[])
    .reduce((sum, { w, h }) => sum + w * h, 0)

// ---- Checks
function crosses(floor: Floor) {
  const { pts } = floor,
    count = pts.length,
    box = (i: number) => boxOf(ends(floor, i))
  for (let i = 0; i < count; i++)
    for (let j = i + 2; j < count; j++) {
      if (i === 0 && j === count - 1) continue
      const [a, b] = [box(i), box(j)]
      if (a.x0 <= b.x1 + 1e-6 && b.x0 <= a.x1 + 1e-6 && a.y0 <= b.y1 + 1e-6 && b.y0 <= a.y1 + 1e-6) return true
    }
  return false
}
/** Every wall keeps its way: a wall pulled past its neighbour would turn round. */
function sound(floor: Floor, was: readonly XY[]) {
  floor.pts.forEach((_, i) => {
    const [x, y] = along(floor, i)
    if (x === -was[i][0] && y === -was[i][1] && (x || y)) refuse('Ce mur irait au-delà du mur suivant.')
  })
  if (areaOf(floor.pts) < 9) refuse('Il resterait trop peu de place à l’intérieur.')
}
/** Takes out corners where the plan no longer turns, with the walls that have no length left. */
export function tidy(floor: Floor) {
  for (let i = 0; i < floor.pts.length && floor.pts.length > 4; i++)
    if (lengthOf(floor, i) < 0.005) {
      floor.pts.splice(i, 1)
      const [gone] = floor.walls.splice(i, 1)
      floor.openings = floor.openings.filter(({ wall }) => wall !== gone.id)
      i = -1
    }
  for (let i = 0; i < floor.pts.length && floor.pts.length > 4; i++) {
    const before = prev(i, floor.pts.length),
      a = along(floor, before),
      b = along(floor, i)
    if (a[0] !== b[0] || a[1] !== b[1]) continue
    const shift = lengthOf(floor, before),
      kept = floor.walls[before],
      gone = floor.walls[i]
    for (const opening of floor.openings)
      if (opening.wall === gone.id) Object.assign(opening, { wall: kept.id, at: cm(opening.at + shift) })
    if (!gone.given) delete kept.given
    floor.pts.splice(i, 1)
    floor.walls.splice(i, 1)
    i = -1
  }
  if (crosses(floor)) refuse('Ce mur en toucherait un autre.')
}
/** Whether a point lies in an outline, its edges included. */
export function holds({ pts }: { pts: readonly XY[] }, [x, y]: XY) {
  let odd = false
  for (let i = 0; i < pts.length; i++) {
    const [a, b] = [pts[i], pts[next(i, pts.length)]],
      box = boxOf([a, b])
    if (x >= box.x0 - 1e-6 && x <= box.x1 + 1e-6 && y >= box.y0 - 1e-6 && y <= box.y1 + 1e-6) return true
    if (a[0] === b[0] && a[0] > x && y > box.y0 && y < box.y1) odd = !odd
  }
  return odd
}
/** Whether the upper floor stands on the ground floor everywhere. */
export function carried({ ground, upper }: House) {
  if (upper?.kind !== 'own') return true
  const { x0, x1, y0, y1 } = boxOf(upper.floor.pts),
    marks = (axis: 0 | 1, low: number, high: number) => {
      const list = [...ground.pts, ...upper.floor.pts]
        .map(point => point[axis])
        .filter(value => value >= low && value <= high)
        .sort((a, b) => a - b)
      return list.slice(1).flatMap((value, i) => (value - list[i] > 0.001 ? [(value + list[i]) / 2] : []))
    }
  // One point in each field between the lines of both floors.
  return marks(0, x0, x1).every(x => marks(1, y0, y1).every(y => !holds(upper.floor, [x, y]) || holds(ground, [x, y])))
}

// ---- Changing the outline
/** Pushes a wall along its own normal. Openings on the walls beside it stay where they are in the house. */
export function moveWall(floor: Floor, i: number, by: number) {
  const count = floor.pts.length,
    was = floor.pts.map((_, k) => along(floor, k)),
    [nx, ny] = outward(floor, i),
    after = next(i, count),
    before = lengthOf(floor, after)
  for (const k of [i, after]) floor.pts[k] = [cm(floor.pts[k][0] + nx * by), cm(floor.pts[k][1] + ny * by)]
  sound(floor, was)
  const grown = lengthOf(floor, after) - before
  for (const opening of floor.openings) if (opening.wall === floor.walls[after].id) opening.at = cm(opening.at + grown)
}
/** Gives a wall a length: the wall at its far end moves, and the one after that follows. */
export function setLength(floor: Floor, i: number, metresLong: number) {
  const count = floor.pts.length,
    far = next(i, count),
    [ax, ay] = along(floor, i),
    [nx, ny] = outward(floor, far),
    grow = metresLong - lengthOf(floor, i)
  moveWall(floor, far, grow * (ax * nx + ay * ny))
  floor.walls[i].given = true
}
/** Two corners more in the place of one: a rectangle becomes an L. The same corner again fills a hollow. */
export function cutCorner(floor: Floor, i: number, ids: [string, string]) {
  settleKnown(floor)
  const count = floor.pts.length,
    before = prev(i, count)
  if (inside(floor, i)) {
    const p = floor.pts[before],
      q = floor.pts[next(i, count)],
      r = floor.pts[i]
    // The two walls change places, and go outside round.
    const [first, second] = [floor.walls[before], floor.walls[i]]
    floor.pts[i] = [p[0] + q[0] - r[0], p[1] + q[1] - r[1]]
    floor.walls[before] = second
    floor.walls[i] = first
    return tidy(floor)
  }
  const back = Math.max(1, cm(Math.round(lengthOf(floor, before) * 3.5) / 10)),
    on = Math.max(1, cm(Math.round(lengthOf(floor, i) * 3.5) / 10)),
    a = along(floor, before),
    b = along(floor, i),
    corner = floor.pts[i],
    left = lengthOf(floor, before) - back,
    p: XY = [cm(corner[0] - a[0] * back), cm(corner[1] - a[1] * back)],
    q: XY = [cm(corner[0] + b[0] * on), cm(corner[1] + b[1] * on)],
    r: XY = [cm(p[0] + b[0] * on), cm(p[1] + b[1] * on)]
  if (left < 1 || lengthOf(floor, i) - on < 1) refuse('Ces murs sont trop courts pour enlever ce coin.')
  const [one, two] = [floor.walls[before], floor.walls[i]]
  for (const opening of floor.openings) {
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
  floor.pts.splice(i, 1, p, r, q)
  floor.walls.splice(i, 0, { id: ids[0] }, { id: ids[1] })
  if (crosses(floor)) refuse('Il n’y a pas la place ici.')
}
/** The second half of a wall steps back by a metre. */
export function stepWall(floor: Floor, i: number, ids: [string, string]) {
  settleKnown(floor)
  const length = lengthOf(floor, i),
    [a, b] = ends(floor, i),
    [ax, ay] = along(floor, i),
    [nx, ny] = outward(floor, i),
    half = cm(Math.round(length * 5) / 10),
    back = 1
  if (length < 3) refuse('Ce mur est trop court pour un décroché.')
  const far = next(i, floor.pts.length),
    was = lengthOf(floor, far),
    middle: XY = [cm(a[0] + ax * half), cm(a[1] + ay * half)]
  floor.pts[far] = [cm(b[0] - nx * back), cm(b[1] - ny * back)]
  const grown = lengthOf(floor, far) - was
  for (const opening of floor.openings) {
    if (opening.wall === floor.walls[far].id) opening.at = cm(opening.at + grown)
    if (opening.wall === floor.walls[i].id && opening.at + opening.w / 2 > half)
      Object.assign(opening, { wall: ids[1], at: cm(Math.max(0, opening.at - half)) })
  }
  floor.pts.splice(i + 1, 0, middle, [cm(middle[0] - nx * back), cm(middle[1] - ny * back)])
  delete floor.walls[i].given
  floor.walls.splice(i + 1, 0, { id: ids[0] }, { id: ids[1] })
  if (crosses(floor)) refuse('Il n’y a pas la place ici.')
}
/** Keeps openings on their wall. One that no longer fits is left as it is, and said to be too wide. */
export function settle(floor: Floor) {
  for (const opening of floor.openings) {
    const i = indexOf(floor, opening.wall),
      [from, to] = reach(floor, i)
    // A guess gives way. What the visitor said does not.
    if (opening.assumed) opening.w = Math.min(opening.w, Math.max(0.4, cm(to - from - 0.2)))
    opening.at = cm(Math.max(from, Math.min(opening.at, to - opening.w)))
  }
}

// ---- Openings
export const sizes: Record<OpeningKind, { w: number; h: number; sill: number; name: string }> = {
  window: { w: 1.2, h: 1.25, sill: 0.9, name: 'Fenêtre' },
  bay: { w: 2.4, h: 2.15, sill: 0, name: 'Baie coulissante' },
  door: { w: 0.9, h: 2.15, sill: 0, name: 'Porte d’entrée' }
}
/** The widest free place of a wall, for something that stands on it. */
export function freeOn(floor: Floor, i: number, taken: { at: number; w: number }[] = []) {
  const { id } = floor.walls[i],
    [from, to] = reach(floor, i),
    all = [...floor.openings.filter(opening => opening.wall === id), ...taken].sort((a, b) => a.at - b.at)
  let best = { from, room: 0 },
    at = from
  for (const { at: begin, w } of [...all, { at: to, w: 0 }]) {
    if (begin - at > best.room) best = { from: at, room: begin - at }
    at = Math.max(at, begin + w)
  }
  return best
}
export function place(floor: Floor, i: number, kind: OpeningKind, id: string, taken?: { at: number; w: number }[]) {
  const { from, room } = freeOn(floor, i, taken),
    { w, h, sill } = sizes[kind],
    width = Math.min(w, cm(Math.floor((room - 0.2) * 10) / 10))
  if (width < 0.4) refuse('Il n’y a plus de place sur ce mur.')
  floor.openings.push({
    id,
    wall: floor.walls[i].id,
    kind,
    at: cm(Math.max(from, Math.round((from + (room - width) / 2) * 10) / 10)),
    w: width,
    h,
    sill
  })
}
/** What is wrong with an opening, in words. */
export function trouble(house: House, floor: Floor, opening: Opening): string | undefined {
  const i = indexOf(floor, opening.wall),
    [from, to] = reach(floor, i),
    { at, w, h, sill } = opening,
    meets = (other: { at: number; w: number }) => at < other.at + other.w - 1e-6 && other.at < at + w - 1e-6
  if (w > to - from + 1e-6) return 'Plus large que le mur.'
  if (sill + h > ceiling + 1e-6) return `Plus haut que le plafond (${metres(ceiling)} m).`
  if (floor.walls[i].joined) return 'Ce mur touche la maison voisine.'
  if (floor.openings.some(other => other !== opening && other.wall === opening.wall && meets(other)))
    return 'Deux ouvertures se chevauchent.'
  if (floor === house.ground && behindGarage(house, i, at, w)) return 'Derrière le garage.'
  return undefined
}

// ---- Garage
export function garageCorners(house: House): XY[] | undefined {
  const { garage, ground } = house,
    i = garage ? indexOf(ground, garage.wall) : -1
  if (!garage || i < 0) return
  const [a] = ends(ground, i),
    t = along(ground, i),
    o = outward(ground, i),
    at = (u: number, v: number): XY => [a[0] + t[0] * u + o[0] * v, a[1] + t[1] * u + o[1] * v]
  return [at(garage.at, 0), at(garage.at, garage.d), at(garage.at + garage.w, garage.d), at(garage.at + garage.w, 0)]
}
/** Whether the garage stands before a part of a wall of the ground floor. In a hollow corner it stands before two walls. */
export function behindGarage(house: House, i: number, from: number, wide: number) {
  const corners = garageCorners(house)
  if (!corners) return false
  const { ground } = house,
    [a] = ends(ground, i),
    t = along(ground, i),
    o = outward(ground, i),
    before = boxOf(
      [from, from + wide].flatMap(u =>
        [0, 0.1].map((v): XY => [a[0] + t[0] * u + o[0] * v, a[1] + t[1] * u + o[1] * v])
      )
    ),
    { x0, x1, y0, y1 } = boxOf(corners)
  return before.x0 < x1 - 1e-6 && before.x1 > x0 + 1e-6 && before.y0 < y1 - 1e-6 && before.y1 > y0 + 1e-6
}
export function settleGarage(house: House) {
  const { garage, ground } = house
  if (!garage) return
  const i = indexOf(ground, garage.wall)
  if (i < 0) return void delete house.garage
  const spare = lengthOf(ground, i) - garage.w
  garage.at = cm(Math.max(Math.min(0, spare), Math.min(garage.at, Math.max(0, spare))))
}
/** Whether the garage would stand in the house. */
export function garageInHouse(house: House) {
  const corners = garageCorners(house)
  if (!corners) return false
  const { x0, x1, y0, y1 } = boxOf(corners)
  return house.ground.pts.some((_, i) => {
    const wall = boxOf(ends(house.ground, i))
    return wall.x0 < x1 - 0.01 && wall.x1 > x0 + 0.01 && wall.y0 < y1 - 0.01 && wall.y1 > y0 + 0.01
  })
}

// ---- The slopes over a rectangle
export function slopesOf({ ground: { pts }, roof: { pitch } }: House) {
  const { x0, x1, y0, y1 } = boxOf(pts),
    alongX = x1 - x0 >= y1 - y0,
    span = alongX ? y1 - y0 : x1 - x0,
    slope = Math.tan((pitch * Math.PI) / 180)
  return {
    alongX,
    x0,
    x1,
    y0,
    y1,
    length: alongX ? x1 - x0 : y1 - y0,
    span,
    rise: (span / 2) * slope,
    /** Eaves to ridge, along the slope. */
    run: span / 2 / Math.cos((pitch * Math.PI) / 180),
    cos: Math.cos((pitch * Math.PI) / 180)
  }
}

// ---- What the library cannot calculate yet
export interface Gap {
  what: string
  /** The house can be calculated when this is left out, and the figure then says so. */
  without?: 'garage' | 'roofWindows'
}
export function gapsOf(house: House): Gap[] {
  const { ground, upper, garage, roof, front } = house,
    list: Gap[] = []
  if (ground.pts.length > 6) list.push({ what: 'plus d’un décroché dans les murs' })
  if (upper?.kind === 'own') list.push({ what: 'un étage plus petit que le rez-de-chaussée' })
  if (upper?.kind === 'slopes') {
    if (ground.pts.length > 4) list.push({ what: 'des chambres sous les pentes d’une maison en L' })
    if (front % 90) list.push({ what: 'des chambres sous les pentes d’une maison de biais' })
  }
  if (garage) list.push({ what: 'un garage contre un mur', without: 'garage' })
  if (roof.windows.length) list.push({ what: 'des fenêtres de toit', without: 'roofWindows' })
  return list
}

// ---- Houses to begin with
export function rectangle(width: number, depth: number): Floor {
  return {
    pts: [
      [0, 0],
      [width, 0],
      [width, depth],
      [0, depth]
    ],
    walls: ['m1', 'm2', 'm3', 'm4'].map(id => ({ id })),
    openings: []
  }
}
/** The house that the form of the Atelier assumes, with its windows. All of it is marked as assumed. */
export function firstHouse(): House {
  const ground = rectangle(12, 9),
    put = (wall: string, kind: OpeningKind, at: number, w = sizes[kind].w) =>
      ground.openings.push({
        ...{ id: 'o' + (ground.openings.length + 1), wall, kind, at, w },
        h: sizes[kind].h,
        sill: sizes[kind].sill,
        assumed: true
      })
  put('m1', 'bay', 1.2, 2.4)
  put('m1', 'door', 5.2)
  put('m1', 'bay', 8, 1.8)
  put('m2', 'window', 1.8)
  put('m2', 'window', 6)
  put('m3', 'window', 2.4)
  put('m3', 'window', 8.2)
  put('m4', 'window', 1.8)
  put('m4', 'window', 6)
  return { ground, roof: { kind: 'pitched', pitch: 35, windows: [] }, front: 0, last: 9 }
}

// ---- Going round a paper plan
export type Way = 'right' | 'up' | 'left' | 'down'
export interface Leg {
  way: Way
  length: number
}
export const ways: Record<Way, XY> = { right: [1, 0], up: [0, 1], left: [-1, 0], down: [0, -1] }
export const isLevel = (way: Way) => way === 'left' || way === 'right'
export function trace(legs: readonly Leg[]): XY[] {
  const pts: XY[] = [[0, 0]]
  for (const { way, length } of legs) {
    const [x, y] = pts.at(-1)!
    pts.push([cm(x + ways[way][0] * length), cm(y + ways[way][1] * length)])
  }
  return pts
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
  try {
    walked([...legs, ...rest])
    return rest
  } catch {
    return
  }
}
/** The outline of a finished walk, in either sense, from any corner. */
export function walked(legs: readonly Leg[]): Floor {
  const pts = trace(legs).slice(0, -1),
    list = areaOf(pts) < 0 ? pts.toReversed() : pts,
    { x0, y0 } = boxOf(list),
    floor: Floor = {
      pts: list.map(([x, y]): XY => [cm(x - x0), cm(y - y0)]),
      walls: list.map((_, i) => ({ id: 'm' + (i + 1), given: true })),
      openings: []
    }
  if (list.length < 4) refuse('Il faut au moins quatre murs.')
  tidy(floor)
  floor.pts.forEach((_, i) => {
    const a = along(floor, prev(i, floor.pts.length)),
      b = along(floor, i)
    if (a[0] * b[0] + a[1] * b[1]) refuse('Le tour revient sur ses pas.')
  })
  if (areaOf(floor.pts) < 9) refuse('Le tour ne laisse pas de place à l’intérieur.')
  return floor
}
