// A house that a visitor describes. Only the answers that were given are kept: everything else is assumed here, from
// them, and stays marked as such. From both comes a shape in metres, which the library measures and the pictures draw.
// A plan editor or an import can give such a shape as well.
import { measureShape } from '../../dist/index.js'
import { departments, zoneOf } from './departments.ts'
import type { HouseShape, ShapeOpening, ShapePoint, ShapeSurfaces } from '../../dist/index.js'
import type { Inputs, Zone } from './types.ts'

/** The sides of the house for somebody who stands in front of it. */
export type SideName = 'front' | 'right' | 'back' | 'left'
export const sideNames: readonly SideName[] = ['front', 'right', 'back', 'left']
/** What stands beside the house: a party wall, a house or trees at some metres. */
export type Beside = 'open' | 'joined' | 'house' | 'trees'
export type Corner = 'none' | 'front-right' | 'back-right' | 'back-left' | 'front-left'
export type Storeys = 'one' | 'two' | 'slopes'
export type Wet = 'shared' | 'one' | 'two' | 'two-two'

/** Everything a visitor can say of the house itself. Lengths are in metres, outside. */
export interface Answers {
  place: string
  /** The three classes of altitude of the method (Annexe III §3.1.3.4). */
  altitude: 'low' | 'middle' | 'high'
  width: number
  depth: number
  storeys: Storeys
  /** The corner that is missing from an L, and its size. */
  corner: Corner
  cutWidth: number
  cutDepth: number
  roof: 'attic' | 'flat'
  pitch: number
  ceiling: number
  /** Habitable area. */
  area: number
  /** Where the front looks, clockwise from the south in degrees. */
  front: number
  rooms: number
  wet: Wet
  /** The windows of a side, in m². */
  frontGlass: number
  rightGlass: number
  backGlass: number
  leftGlass: number
  frontBeside: Beside
  rightBeside: Beside
  backBeside: Beside
  leftBeside: Beside
  frontAway: number
  rightAway: number
  backAway: number
  leftAway: number
}
export type Answer = keyof Answers
/** The settings of the page that a visitor can have decided or not, beside the answers above. */
export const decisions = [
  'wall',
  'roof',
  'glass',
  'q4',
  'inertia',
  'shutters',
  'heat',
  'water',
  'vent',
  'cooling',
  'solar'
] as const
export type Decision = (typeof decisions)[number]
/** Of these, what a person knows without an engineer. The form asks it, so the list beside the form does not. */
export const askedInForm: readonly Decision[] = ['shutters', 'water']
/** What is written of a described house: the answers that were given, and the settings that are decided. */
export interface Own extends Partial<Answers> {
  decided?: Decision[]
}

// ---- What an answer can be
type NumberAnswer = { [Key in Answer]: Answers[Key] extends number ? Key : never }[Answer]
type WordAnswer = Exclude<Answer, NumberAnswer>
export const limits: Record<NumberAnswer, readonly [min: number, max: number, step: number]> = {
  width: [5, 20, 0.1],
  depth: [5, 20, 0.1],
  cutWidth: [1, 16, 0.1],
  cutDepth: [1, 16, 0.1],
  pitch: [15, 55, 1],
  ceiling: [2.3, 3.2, 0.05],
  area: [30, 400, 1],
  front: [0, 315, 45],
  rooms: [2, 7, 1],
  frontGlass: [0, 60, 0.5],
  rightGlass: [0, 60, 0.5],
  backGlass: [0, 60, 0.5],
  leftGlass: [0, 60, 0.5],
  frontAway: [2, 40, 1],
  rightAway: [2, 40, 1],
  backAway: [2, 40, 1],
  leftAway: [2, 40, 1]
}
const besides: readonly Beside[] = ['open', 'joined', 'house', 'trees']
export const words: { readonly [Key in WordAnswer]: readonly Answers[Key][] } = {
  place: [...departments.keys()],
  altitude: ['low', 'middle', 'high'],
  storeys: ['one', 'two', 'slopes'],
  corner: ['none', 'front-right', 'back-right', 'back-left', 'front-left'],
  roof: ['attic', 'flat'],
  wet: ['shared', 'one', 'two', 'two-two'],
  frontBeside: besides,
  rightBeside: besides,
  backBeside: besides,
  leftBeside: besides
}
export const answerKeys = [...Object.keys(words), ...Object.keys(limits)] as Answer[]
const isNumber = (key: Answer): key is NumberAnswer => Object.hasOwn(limits, key)
/** Whether a value can be the answer to a question. A file or a link can hold anything. */
export function fits(key: Answer, value: unknown) {
  if (!isNumber(key)) return (words[key] as readonly unknown[]).includes(value)
  const [min, max, step] = limits[key]
  return (
    typeof value === 'number' &&
    value >= min &&
    value <= max &&
    Math.abs((value - min) / step - Math.round((value - min) / step)) < 1e-6
  )
}
/** The nearest value that a field takes. */
export function rounded(key: NumberAnswer, value: number) {
  const [min, max, step] = limits[key]
  return Number((min + Math.round((Math.min(max, Math.max(min, value)) - min) / step) * step).toFixed(2))
}

/** One text for one description, so that two houses that are the same compare as the same. */
export const write = (own: Own) =>
  JSON.stringify({
    ...Object.fromEntries(answerKeys.filter(key => own[key] !== undefined).map(key => [key, own[key]])),
    ...(own.decided?.length ? { decided: decisions.filter(key => own.decided!.includes(key)) } : {})
  })
/** The description without what is decided: that changes no figure. */
export const facts = (text: string) => write({ ...read(text), decided: [] })
/** The same description with a setting that the visitor knows, or no longer claims to know. */
export function decide(text: string, key: Decision, yes = true) {
  const own = read(text),
    { decided = [] } = own
  return write({ ...own, decided: yes ? [...new Set([...decided, key])] : decided.filter(item => item !== key) })
}
/** Reads a description. Throws when anything in it is not an answer. */
export function read(text: string): Own {
  const own: unknown = JSON.parse(text)
  if (!own || typeof own !== 'object' || Array.isArray(own)) throw new TypeError('Expected a description of a house.')
  for (const [key, value] of Object.entries(own)) {
    const good =
      key === 'decided'
        ? Array.isArray(value) && value.every(item => decisions.includes(item as Decision))
        : answerKeys.includes(key as Answer) && fits(key as Answer, value)
    if (!good) throw new RangeError('Unknown answer: ' + key)
  }
  return own
}

// ---- What is assumed of the rest
/** Outside to inside of a wall. The example houses have the same. */
export const wallM = 0.35
export const floorM = 0.3
/** Rooms under the slopes start above a low wall. */
export const kneeM = 1
/** Of the floor inside the walls, what partitions and stairs leave. The example house has 76 m² of 80. */
const kept = 0.95
/** What a neighbour's house and a row of trees are taken to be. */
export const heights = { house: 7, trees: 8 }
/** Mid-April to the end of October, in hours of the year. */
const leaves = { fromHour: 2520, toHour: 7296 }
const half = (value: number) => Math.round(value * 2) / 2
/** The windows of a new house: 18 m² for 76 m², nearly half of them in front, as in the example house. */
const glazed: Record<SideName, number> = { front: 8.5, right: 3.5, back: 2.5, left: 3.5 }

// ---- Products that the form can assume. None of these values comes from a study of a real house.
/** One window for all: the median of nine product lines in the catalogues of three French makers (K-Line, Orion, Millet), read in December 2026. */
export const typicalGlazing = {
  /** Sw in winter: 0.44 to 0.61 in the catalogues. They give no value for summer, so the form takes the same one. */
  solar: 0.54,
  /** TLw: 0.55 to 0.70 in the catalogues. */
  light: 0.67,
  solarRange: [0.44, 0.61],
  lightRange: [0.55, 0.7]
} as const
/**
 * Annexe IV §5.3.1: coefficients to use where the thicknesses are not known, in W/(m·K). Column A, masonry insulated inside.
 * The walls of the form are insulated masonry and its inertia is medium. With light ceilings that takes a heavy floor on each
 * level (Table 85): a screed on insulation below, and beams with blocks between the levels.
 */
export const typicalJunctions = {
  /** Row 31, a light ceiling or roof. */
  wallRoof: 0.07,
  /** Row 6, on the ground, insulated under the screed. */
  wallFloor: 0.22,
  /** Row 38. */
  outsideCorner: 0.02,
  /** Row 37. */
  insideCorner: 0.18,
  /**
   * Row 24 says 0.80 for beams and blocks. Article 22 of the order of 4 August 2021 allows 0.6 at most on average, so a new
   * house has thermal breaks there.
   */
  intermediateFloor: 0.6,
  /** The text has no value for a ridge. This one is ours. */
  ridge: 0.05,
  /** Row 41, under a window. At its sides and above it the coefficient is 0 (row 42). */
  sill: 0.07
} as const
/** An entrance door without glass. Ud: catalogues say 0.7 to 1.1 W/(m²·K), and the form takes the least insulating. */
export const typicalDoor = {
  areaM2: 1.94,
  uValue: 1.1,
  /** Th-Bat 2020, §3.2.7: Sd = α × Ud / 25. With a medium colour (Table 66) α is 0.6. */
  solar: (0.6 * 1.1) / 25
} as const
/** The box above a window. Uc of a box built into the wall and of one fixed to the window, in a Bubendorff brochure for RE2020. */
export const typicalBox = { heightM: 0.3, uValue: { inWall: 0.8, onWindow: 1.2 } } as const
/**
 * An automatic control. The method has no conventional value (Table 33), and the makers' own scenario leaves the values
 * to the engineer. So there is no default here, only the ends of what products offer, to calculate the house at both.
 * Light: the eight steps of a Somfy sun sensor, 10 to 80 klx, set to 32 klx in the factory. Temperature: 24 to 26 °C in
 * Somfy, Bubendorff and Netatmo documents. None gives the lower limit: 1 °C less is our assumption.
 */
export const controlRange = {
  closesOften: { eclimAutoLux: 10000, tophLimHighC: 24, tophLimLowC: 23 },
  closesSeldom: { eclimAutoLux: 80000, tophLimHighC: 26, tophLimLowC: 25 }
} as const

/** The outline of an L keeps wings that rooms fit in. */
const wing = (cut: number, whole: number) => Number(Math.max(1, Math.min(cut, whole - 3.5)).toFixed(2))
interface Side {
  id: string
  name: SideName
  /** A side of the missing corner. */
  inner: boolean
  length: number
}
const directions: Record<SideName, readonly [number, number]> = {
  front: [1, 0],
  right: [0, 1],
  back: [-1, 0],
  left: [0, -1]
}
const corners: Corner[] = ['front-right', 'back-right', 'back-left', 'front-left']
type Plan = Pick<Answers, 'width' | 'depth' | 'corner' | 'cutWidth' | 'cutDepth'>
/** The outline from the front left corner, counterclockwise, with the side that starts at each point. */
function layOut({ width, depth, corner, cutWidth, cutDepth }: Plan): { outline: ShapePoint[]; sides: Side[] } {
  const ends = [
      [width, 0],
      [width, depth],
      [0, depth],
      [0, 0]
    ],
    outline: ShapePoint[] = [],
    sides: Side[] = [],
    put = ([xM, yM]: number[], name: SideName, inner: boolean, length: number) => {
      outline.push({ xM: Number(xM.toFixed(3)), yM: Number(yM.toFixed(3)) })
      sides.push({ id: name + (inner ? '-inner' : ''), name, inner, length })
    }
  sideNames.forEach((name, i) => {
    const whole = i % 2 ? depth : width,
      [along, across] = i % 2 ? [cutDepth, cutWidth] : [cutWidth, cutDepth],
      cutBefore = corners[(i + 3) % 4] === corner,
      cutAfter = corners[i] === corner,
      from = ends[(i + 3) % 4],
      to = ends[i],
      [dx, dy] = directions[name],
      next = sideNames[(i + 1) % 4],
      [ex, ey] = directions[next],
      start = cutBefore ? along : 0
    put([from[0] + dx * start, from[1] + dy * start], name, false, whole - start - (cutAfter ? along : 0))
    if (!cutAfter) return
    const turn = [to[0] - dx * along, to[1] - dy * along]
    put(turn, next, true, across)
    put([turn[0] + ex * across, turn[1] + ey * across], name, true, along)
  })
  return { outline, sides }
}

/** Habitable area of each level, in proportion of its floor under 1.80 m or more. */
function floorsOf(plan: Plan & Pick<Answers, 'storeys' | 'pitch'>) {
  const { width, depth, corner, cutWidth, cutDepth, storeys, pitch } = plan,
    [w, d] = [width - 2 * wallM, depth - 2 * wallM],
    floor = w * d - (corner === 'none' ? 0 : cutWidth * cutDepth)
  if (storeys === 'one') return [floor]
  if (storeys === 'two') return [floor, floor]
  const span = Math.min(w, d),
    low = Math.min(span / 2, (1.8 - kneeM) / Math.tan((pitch * Math.PI) / 180))
  return [floor, Math.max(w, d) * (span - 2 * low)]
}
const total = (values: readonly number[]) => values.reduce((sum, value) => sum + value, 0)
/** The main rooms downstairs and upstairs. */
export const roomsBy = (rooms: number, floors: number) =>
  floors === 1 ? [rooms] : [Math.max(1, Math.floor(rooms / 2)), rooms - Math.max(1, Math.floor(rooms / 2))]

const usualWet = (rooms: number): Wet => (rooms > 5 ? 'two' : 'one')
/** Width and depth of a house of some 80 to 110 m². */
const sizes: Record<Storeys, readonly [number, number]> = { one: [12, 9], two: [9, 8], slopes: [10, 8] }
/** Every answer: the ones given, and what is assumed of the others. What cannot stand beside another answer gives way. */
export function settle(own: Own): Answers {
  const { storeys = 'one', front = 0 } = own,
    { width = sizes[storeys][0], depth = sizes[storeys][1] } = own,
    corner = storeys === 'slopes' ? 'none' : (own.corner ?? 'none'),
    cutWidth = wing(own.cutWidth ?? Math.round(width * 4) / 10, width),
    cutDepth = wing(own.cutDepth ?? Math.round(depth * 4) / 10, depth),
    pitch = own.pitch ?? (storeys === 'slopes' ? 45 : 35),
    plan = { width, depth, corner, cutWidth, cutDepth, storeys, pitch },
    most = total(floorsOf(plan)),
    area = Math.min(own.area ?? Math.round(most * kept), Math.floor(most)),
    { rooms = Math.min(7, Math.max(2, Math.round(area / 25) + 1)) } = own
  const beside = (name: SideName): Beside => own[`${name}Beside`] ?? 'open',
    away = (name: SideName) => own[`${name}Away`] ?? 10,
    free = sideNames.filter(name => beside(name) !== 'joined'),
    // Between two neighbours the windows of a whole house stand in front and at the back.
    share = (name: SideName) => glazed[name] / total(free.map(side => glazed[side])),
    given = (name: SideName) => own[`${name}Glass`] ?? half((area * 18 * share(name)) / 76)
  const answers: Answers = {
    ...plan,
    place: own.place ?? '37',
    altitude: own.altitude ?? 'low',
    roof: own.roof ?? 'attic',
    ceiling: own.ceiling ?? 2.5,
    area,
    front: storeys === 'slopes' ? (Math.round(front / 90) % 4) * 90 : front,
    rooms,
    wet: own.wet ?? usualWet(rooms),
    frontGlass: 0,
    rightGlass: 0,
    backGlass: 0,
    leftGlass: 0,
    frontBeside: beside('front'),
    rightBeside: beside('right'),
    backBeside: beside('back'),
    leftBeside: beside('left'),
    frontAway: away('front'),
    rightAway: away('right'),
    backAway: away('back'),
    leftAway: away('left')
  }
  for (const name of free) answers[`${name}Glass`] = Math.min(given(name), mostGlass(answers, name))
  return answers
}

// ---- The windows, placed on the walls
/** Of the wall between two inside corners, what windows leave to the wall. */
const spared = 0.6
/** Heights above the floor of a tall sliding window and of an ordinary one. */
const tall = { sill: 0.05, height: 2.1 },
  plain = { sill: 0.95, height: 1.2 }
interface Wall {
  side: Side
  level: number
  /** Where windows can begin, from the start of the side outside, and over which length. */
  from: number
  room: number
  /** Under a slope a wall takes one window only. */
  single: boolean
  /** The front of the ground floor takes the large window first. */
  large: boolean
}
function wallsOf(answers: Answers, sides: Side[]): Wall[] {
  const { storeys, width, depth, pitch } = answers,
    list: Wall[] = []
  for (const level of storeys === 'one' ? [0] : [0, 1])
    sides.forEach((side, i) => {
      // The inside corner lies further along than the wall outside, on the two sides that meet there.
      const before = sides[(i + sides.length - 1) % sides.length],
        from = side.inner && before.inner ? 0 : wallM,
        to = side.length - (side.inner && !before.inner ? 0 : wallM),
        margin = spared / 2
      if (level === 0 || storeys === 'two')
        return list.push({
          side,
          level,
          from: from + margin,
          room: to - from - spared,
          single: false,
          large: side.name === 'front' && level === 0
        })
      // Upstairs only the gables have a wall high enough. The window stays under both slopes.
      if (width >= depth !== (side.name === 'left' || side.name === 'right')) return
      const clear = (plain.sill + plain.height - kneeM) / Math.tan((pitch * Math.PI) / 180) + 0.1
      list.push({ side, level, from: from + clear, room: to - from - 2 * clear, single: true, large: false })
    })
  return list.filter(({ room }) => room >= 0.5)
}
const mostOf = ({ room, single }: Wall) => room * (single ? plain.height : tall.height)
/** One wall with its share of the windows, spread evenly over its length. */
function openingsOf(wall: Wall, areaM2: number): ShapeOpening[] {
  const { side, level, from, room, single, large } = wall,
    kind = (large && areaM2 >= 3) || (!single && areaM2 > room * plain.height * 0.8) ? tall : plain,
    whole = areaM2 / kind.height,
    count = single ? 1 : Math.max(1, Math.min(6, Math.round(whole / (kind === tall ? 3.2 : 1.3)))),
    width = whole / count,
    gap = (room - whole) / count
  return Array.from({ length: count }, (_, i) => ({
    id: [side.id, level, i].join('-'),
    sideId: side.id,
    typeId: (kind === tall ? 'clear' : 'casement') + (side.inner ? '-corner' : ''),
    startM: from + gap / 2 + i * (width + gap),
    sillM: kind.sill,
    widthM: width,
    heightM: kind.height
  }))
}
/** The most windows that a side of this house can take, in m². */
export function mostGlass(answers: Answers, name: SideName) {
  const walls = wallsOf(answers, layOut(answers).sides).filter(({ side }) => side.name === name)
  return Math.floor(total(walls.map(mostOf)) * 0.9 * 2) / 2
}
function windowsOf(answers: Answers, sides: Side[]) {
  const walls = wallsOf(answers, sides),
    levels: ShapeOpening[][] = [[], []]
  for (const name of sideNames) {
    let left = answers[`${name}Glass`],
      here = walls.filter(({ side }) => side.name === name)
    const shares = new Map<Wall, number>()
    // A wall that is full leaves the rest to the others.
    while (left > 1e-9 && here.length) {
      const weight = (wall: Wall) => wall.room * (wall.large ? 1.6 : 1),
        all = total(here.map(weight)),
        full = here.filter(wall => (left * weight(wall)) / all > mostOf(wall) * 0.9)
      if (!full.length) {
        for (const wall of here) shares.set(wall, (left * weight(wall)) / all)
        break
      }
      for (const wall of full) {
        shares.set(wall, mostOf(wall) * 0.9)
        left -= mostOf(wall) * 0.9
      }
      here = here.filter(wall => !full.includes(wall))
    }
    for (const [wall, area] of shares) levels[wall.level].push(...openingsOf(wall, area))
  }
  return levels
}

/** The described house as a shape of the library. */
export function shapeOf(answers: Answers): HouseShape {
  const { outline, sides } = layOut(answers),
    { storeys, ceiling, area, rooms, pitch, cutWidth, cutDepth } = answers,
    floors = floorsOf(answers),
    byFloor = roomsBy(rooms, floors.length),
    openings = windowsOf(answers, sides)
  const levels = floors.map((floor, i) => ({
    heightM: storeys === 'slopes' && i === 1 ? kneeM : ceiling,
    habitableM2: (area * floor) / total(floors),
    mainRooms: byFloor[i],
    openings: openings[i]
  }))
  return {
    outline,
    rotationClockwiseDegrees: answers.front,
    wallThicknessM: wallM,
    sides: sides.map(({ id, name, inner }) => {
      const beside = answers[`${name}Beside`],
        // A side of the missing corner stands back from the others.
        back = inner ? (name === 'front' || name === 'back' ? cutDepth : cutWidth) : 0
      return beside === 'joined' && !inner
        ? { id, beyond: 'HEATED_NEIGHBOUR' }
        : {
            id,
            beyond: 'OUTSIDE',
            ...(beside === 'house' || beside === 'trees'
              ? {
                  obstacle: {
                    distanceM: answers[`${name}Away`] + back,
                    heightM: heights[beside],
                    ...(beside === 'trees' ? { leaves } : {})
                  }
                }
              : {})
          }
    }),
    levels: levels as HouseShape['levels'],
    ...(levels.length > 1 ? { intermediateFloorM: floorM } : {}),
    roof:
      storeys === 'slopes'
        ? { kind: 'HEATED_GABLE', pitchDegrees: pitch, ridgeAlong: answers.width >= answers.depth ? 'x' : 'y' }
        : answers.roof === 'attic'
          ? { kind: 'UNHEATED_ATTIC', pitchDegrees: pitch }
          : { kind: 'FLAT' },
    source: 'Atelier · described by the visitor, with assumed values for what was not answered'
  }
}

// ---- What the rest of the page asks
interface Described {
  own: Own
  answers: Answers
  shape: HouseShape
  surfaces: ShapeSurfaces
  /** Habitable area of each floor. */
  floors: number[]
}
const recent = new Map<string, Described>()
/** The description behind the settings of a house. The last ones stay, because the page asks for them all the time. */
export function describedBy({ own: text }: Pick<Inputs, 'own'>): Described {
  const known = recent.get(text)
  if (known) return known
  const own = read(text || '{}'),
    answers = settle(own),
    shape = shapeOf(answers),
    made = { own, answers, shape, surfaces: measureShape(shape), floors: shape.levels.map(level => level.habitableM2) }
  if (recent.size >= 20) recent.delete(recent.keys().next().value!)
  recent.set(text, made)
  return made
}
/** The altitude where the method corrects the weather. The lowest class is that of the weather station. */
const altitudes = { middle: 500, high: 900 }
/** Where the described house stands. Under the weather of another zone it stands at the station of that one. */
export function siteOf(inputs: Pick<Inputs, 'own' | 'zone'>): { department?: string; altitude?: number } {
  const { place, altitude } = describedBy(inputs).answers
  return zoneOf(place) !== inputs.zone
    ? {}
    : { department: place, ...(altitude === 'low' ? {} : { altitude: altitudes[altitude] }) }
}
/** The name of its department, or nothing when it is tried under the weather of another zone. */
export const placeName = (inputs: Pick<Inputs, 'own' | 'zone'>) => {
  const { department } = siteOf(inputs)
  return department && departments.get(department)
}
export const zoneFor = (own: Own): Zone => zoneOf(settle(own).place)
