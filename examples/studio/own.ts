// A house that a visitor describes. Only the answers that were given are kept: everything else is assumed here, from
// them, and stays marked as such. From both comes a shape in metres, which the library measures and the pictures draw.
// The plan that a visitor draws is an answer as well: it then holds the walls, and the windows once one is placed.
import { openOf } from './plan-open.ts'
import { declaredPergolas, pergolaTrouble } from './plan-pergola.ts'
import { sunspaceHeight, sunspacePitch, sunspaceTrouble } from './plan-sunspace.ts'
import { declaredShades } from './shades.ts'
import { measureShape } from '../../dist/index.js'
import { departments, zoneOf } from './departments.ts'
import {
  areaOf,
  boxOf,
  cm,
  ends,
  floorOf,
  indexOf,
  inner,
  innerOf,
  lengthOf,
  measuresOf,
  reach,
  Refused,
  sideOf,
  thickOf
} from './plan-house.ts'
import { coveredBy, garageFacts, garageTrouble } from './plan-garage.ts'
import { inRoof, trouble } from './plan-openings.ts'
import { planText, readPlan } from './plan-text.ts'
import { slabM, soilOn, soilTrouble } from './plan-soil.ts'
import { beyond, lowerFacts, upperTrouble } from './plan-upper.ts'
import { kindName, spotName } from './plan-words.ts'
import { L, n } from './i18n.ts'
import { answerName, checkNumber, checkWord, inRange, unknown, unreadable, WrongSetting } from './wrong-setting.ts'
import { airLimits } from './air-living.ts'
import { groundTrouble, groundValues } from './ground-values.ts'
import { exchangerValues } from './exchanger.ts'
import { machineValues } from './machine-values.ts'
import { noises } from './noise.ts'
import { mostLiving, roomsBy, usualLiving } from './rooms.ts'
import type {
  HouseShape,
  ShapeOpening,
  ShapePoint,
  ShapeRoofWindow,
  ShapeSide,
  ShapeSurfaces
} from '../../dist/index.js'
import type { Floor, Level, Opening, PaneKey, Plan as DrawnPlan, XY } from './plan-house.ts'
import type { GroundAnswers } from './ground-values.ts'
import type { ExchangerAnswers } from './exchanger.ts'
import type { MachineAnswers } from './machine-values.ts'
import type { Noise } from './noise.ts'
import type { LowerFacts } from './plan-upper.ts'
import type { Inputs, Zone } from './types.ts'

/** The sides of the house for somebody who stands in front of it. */
export type SideName = 'front' | 'right' | 'back' | 'left'
export const sideNames: readonly SideName[] = ['front', 'right', 'back', 'left']
/** What stands beside the house: a party wall, a house or trees at some metres. */
export type Beside = 'open' | 'joined' | 'house' | 'trees'
export type Corner = 'none' | 'front-right' | 'back-right' | 'back-left' | 'front-left'
export type Storeys = 'one' | 'two' | 'slopes'
/**
 * The bathrooms and WCs. The first four have the names that older files hold. The others say how many: bathrooms with a WC,
 * bathrooms without one, separate WCs.
 */
export type Wet =
  | 'shared'
  | 'one'
  | 'two'
  | 'two-two'
  | '1-0-1'
  | '0-1-2'
  | '1-0-2'
  | '2-0-0'
  | '1-1-0'
  | '2-0-1'
  | '1-1-1'
  | '1-1-2'
  | '2-0-2'
/** When the hot water tank heats: at any time, at night, or in the afternoon. */
export type Recharge = 'any' | 'night' | 'day'

/** Everything a visitor can say of the house itself. Lengths are in metres, outside. */
export interface Answers extends GroundAnswers, MachineAnswers, ExchangerAnswers {
  place: string
  /** The three classes of altitude of the method (Annexe III §3.1.3.4). */
  altitude: 'low' | 'middle' | 'high'
  /** The class of the noise around the house (Annexe III §5.11). */
  noise: Noise
  width: number
  depth: number
  storeys: Storeys
  /** The corner that is missing from an L, and its size. */
  corner: Corner
  cutWidth: number
  cutDepth: number
  roof: 'attic' | 'flat'
  /** How a pitched roof over an attic ends. */
  ends: 'gables' | 'hips'
  pitch: number
  ceiling: number
  /** Habitable area. */
  area: number
  /** Where the front looks, clockwise from the south in degrees. */
  front: number
  rooms: number
  /** The living room, with an open kitchen, in m². Only a stove and an air unit in it need it. */
  living: number
  /** For an air unit in the living room: the bathrooms, and the rooms that it does not help to heat, in m². */
  baths: number
  apart: number
  /** What the living room needs in the cold, in W. 0 while nobody has said it: the page then works it out. */
  cold: number
  wet: Wet
  recharge: Recharge
  /** What heats upstairs in a house with a heated floor: nothing, radiators, or that floor too. Asked only with such heating. */
  heatedFloors: 'slab' | 'radiators' | 'both'
  /** Whether a tank stands between the heat pump and the heating, and where: see buffer.ts. */
  buffer: 'none' | 'inside' | 'outside'
  bufferLitres: number
  /** The temperature at which it is kept, in °C. 0 while nobody has said it: the page then goes by the heating. */
  bufferC: number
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
  /**
   * How far this house stands from its joined neighbour along the wall they share, in metres. Beside it: more than 0 when it
   * is set back, less when it stands out in front. In front or behind: more than 0 to the right, less to the left.
   */
  frontShift: number
  rightShift: number
  backShift: number
  leftShift: number
}
export type Answer = keyof Answers
/** The settings of the page that a visitor can have decided or not, beside the answers above. */
export const decisions = [
  'wall',
  'roof',
  'glass',
  'q4',
  'wallSide',
  'inertia',
  'slab',
  'joint',
  'shutters',
  'wallColour',
  'roofColour',
  'heat',
  'water',
  'vent',
  'cooling',
  'fans',
  'solar'
] as const
export type Decision = (typeof decisions)[number]
/** Of these, what a person knows without an engineer. The form asks it, so the list beside the form does not. */
export const askedInForm: readonly Decision[] = ['shutters', 'wallColour', 'roofColour', 'water']
/** What is written of a described house: the answers that were given, and the settings that are decided. */
export interface Own extends Partial<Answers> {
  /** The drawn plan, in the text of plan-text.ts. It takes the place of the answers in `drawnKeys`. */
  plan?: string
  decided?: Decision[]
  /** Of a setting that is chosen in two steps, the steps that are known while it is not decided: see kinds.ts. */
  partly?: Partial<Record<Decision, number[]>>
  /** The house that the page opens with, and not one of the visitor: see example-house.ts. */
  example?: true | undefined
  /**
   * Of a description that began when radiators upstairs could be calculated beside a heated floor (1): they are then what is
   * assumed. An older one does not have it, and keeps its results.
   */
  since?: 1
}
/** A new description, with nothing in it yet. */
export const newOwn: Own = { since: 1 }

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
  /** The questions offer steps of 45°, the plan steps of 5°. */
  front: [0, 355, 5],
  rooms: [2, 7, 1],
  living: [10, 100, 1],
  baths: [1, 40, 0.5],
  apart: [0, 380, 0.5],
  cold: [100, 9900, 10],
  bufferLitres: [20, 1000, 5],
  bufferC: [35, 60, 1],
  frontGlass: [0, 60, 0.5],
  rightGlass: [0, 60, 0.5],
  backGlass: [0, 60, 0.5],
  leftGlass: [0, 60, 0.5],
  frontAway: [2, 40, 1],
  rightAway: [2, 40, 1],
  backAway: [2, 40, 1],
  leftAway: [2, 40, 1],
  frontShift: [-19, 19, 0.1],
  rightShift: [-19, 19, 0.1],
  backShift: [-19, 19, 0.1],
  leftShift: [-19, 19, 0.1],
  // The machine, the probe and the ground of a heat pump there. The method cools with water of 15 to 25 °C (p. 973).
  pumpCop: [2.5, 7, 0.1],
  probeM: [20, 1000, 1],
  groundWinter: [0, 25, 0.1],
  groundSummer: [0, 25, 0.1],
  floorWater: [15, 25, 0.1],
  floorLimit: [5, 24.5, 0.1],
  // The data sheet of a heat pump on outdoor air. A COP has two decimals there.
  airCop: [2.5, 6.5, 0.01],
  airKw: [2, 20, 0.1],
  tapCop: [1.8, 4.5, 0.01],
  splitCop: [2.5, 6.5, 0.01],
  splitKw: [1.5, 12, 0.1],
  /** What a certificate says of an exchanger, in %. */
  recovered: [40, 98, 0.1]
}
const besides: readonly Beside[] = ['open', 'joined', 'house', 'trees']
export const words: { readonly [Key in WordAnswer]: readonly Answers[Key][] } = {
  place: [...departments.keys()],
  altitude: ['low', 'middle', 'high'],
  noise: noises,
  storeys: ['one', 'two', 'slopes'],
  corner: ['none', 'front-right', 'back-right', 'back-left', 'front-left'],
  roof: ['attic', 'flat'],
  ends: ['gables', 'hips'],
  // One bathroom, then two, as the question lists them.
  wet: [
    'shared',
    'one',
    '1-0-1',
    '0-1-2',
    '1-0-2',
    '2-0-0',
    '1-1-0',
    'two',
    '2-0-1',
    '1-1-1',
    'two-two',
    '1-1-2',
    '2-0-2'
  ],
  recharge: ['any', 'night', 'day'],
  heatedFloors: ['radiators', 'both', 'slab'],
  buffer: ['none', 'inside', 'outside'],
  exchanger: ['declared', 'certified'],
  airProof: ['declared', 'certified'],
  splitProof: ['declared', 'certified'],
  frontBeside: besides,
  rightBeside: besides,
  backBeside: besides,
  leftBeside: besides
}
export const answerKeys = [...Object.keys(words), ...Object.keys(limits)] as Answer[]
const isNumber = (key: Answer): key is NumberAnswer => Object.hasOwn(limits, key)
/** Nobody has half a room. Every other number is a measure, and can lie between two steps of its field. */
const endsOf = (key: NumberAnswer) => {
  const [min, max] = limits[key]
  return { min, max, only: key === 'rooms' ? [2, 3, 4, 5, 6, 7] : undefined }
}
/** Whether a value can be the answer to a question. A file or a link can hold anything. */
export const fits = (key: Answer, value: unknown) =>
  isNumber(key) ? inRange(value, endsOf(key)) : (words[key] as readonly unknown[]).includes(value)
/** Whether a field can give this value itself. */
export const onStep = (key: NumberAnswer, value: number) =>
  fits(key, value) && Math.abs(rounded(key, value) - value) < 1e-6
function checkAnswer(key: string, value: unknown) {
  if (!answerKeys.includes(key as Answer)) return unknown(key)
  const answer = key as Answer
  if (isNumber(answer)) checkNumber(answerName(answer), key, value, endsOf(answer))
  else checkWord(answerName(answer), key, value, words[answer])
}
/** The nearest value that a field takes. */
export function rounded(key: NumberAnswer, value: number) {
  const [min, max, step] = limits[key]
  return Number((min + Math.round((Math.min(max, Math.max(min, value)) - min) / step) * step).toFixed(2))
}

/** The answers that a drawn plan gives in their place. The windows of the sides stay until one is placed on the plan. */
export const lengthKeys = ['width', 'depth', 'corner', 'cutWidth', 'cutDepth'] as const
export const glassKeys = ['frontGlass', 'rightGlass', 'backGlass', 'leftGlass'] as const

/** One text for one description, so that two houses that are the same compare as the same. */
export const write = (own: Own) =>
  JSON.stringify({
    ...(own.example ? { example: true } : {}),
    ...(own.since ? { since: own.since } : {}),
    ...Object.fromEntries(answerKeys.filter(key => own[key] !== undefined).map(key => [key, own[key]])),
    ...(own.plan ? { plan: own.plan } : {}),
    ...(own.decided?.length ? { decided: decisions.filter(key => own.decided!.includes(key)) } : {}),
    ...(Object.keys(own.partly ?? {}).length ? { partly: own.partly } : {})
  })
const factsOf = new Map<string, string>()
/**
 * The description without what is decided and whose it is: that changes no figure. The name of every house on the page asks
 * for it, many times at each drawing, and to read a drawn plan is to check it as a whole. So the last ones stay.
 */
export function facts(text: string) {
  const known = factsOf.get(text)
  if (known !== undefined) return known
  const made = write({ ...read(text), decided: [], partly: {}, example: undefined })
  if (factsOf.size >= 300) factsOf.delete(factsOf.keys().next().value!)
  factsOf.set(text, made)
  return made
}
/** The same description with a setting that the visitor knows, or no longer claims to know. */
export function decide(text: string, key: Decision, yes = true) {
  const own = read(text),
    { decided = [] } = own,
    partly = Object.fromEntries(Object.entries(own.partly ?? {}).filter(([item]) => item !== key))
  return write({
    ...own,
    partly,
    decided: yes ? [...new Set([...decided, key])] : decided.filter(item => item !== key)
  })
}
const isPartly = (value: unknown) =>
  Boolean(value) &&
  typeof value === 'object' &&
  Object.entries(value as object).every(
    ([key, steps]) =>
      decisions.includes(key as Decision) &&
      Array.isArray(steps) &&
      steps.every(step => Number.isInteger(step) && step >= 0 && step <= 3)
  )
/** Whether the text is a plan as this page writes it. */
function isPlan(text: unknown) {
  try {
    return typeof text === 'string' && planText(readPlan(text)) === text
  } catch (error) {
    // A value of its glazing is named as one of the settings is.
    if (error instanceof WrongSetting) throw error
    return false
  }
}
const others: Record<string, (value: unknown) => boolean> = {
  decided: value => Array.isArray(value) && value.every(item => decisions.includes(item as Decision)),
  plan: isPlan,
  example: value => value === true,
  since: value => value === 1,
  partly: isPartly
}
/** Reads a description. Throws when anything in it is not an answer. */
export function read(text: string): Own {
  const own: unknown = JSON.parse(text)
  if (!own || typeof own !== 'object' || Array.isArray(own)) throw new TypeError('Expected a description of a house.')
  for (const [key, value] of Object.entries(own))
    if (!Object.hasOwn(others, key)) checkAnswer(key, value)
    else if (!others[key](value)) unreadable(key)
  const described = own as Own,
    why = groundTrouble(described) ?? (described.plan && objection(described))
  if (why) throw new Refused(why)
  return described
}

// ---- What is assumed of the rest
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

// ---- How far the form was from real studies
/**
 * The form less the study, in % of the study: the lowest and the highest of 34 new buildings, at either end of the setting
 * of automatic shutters. All 34 studies meet their Bbio ceiling. The range covers both calculations of the page, by the
 * text and close to official, of which the second was made for 22 of them. How it was done: docs/any-shape.md.
 */
export const compared = {
  buildings: 34,
  bbio: { low: -31, high: 18 },
  dh: { low: -11, high: 123 },
  cepNr: { low: -19, high: 59 },
  /** How many of them the form puts above their Bbio ceiling, by the setting of the shutters. */
  aboveBbio: [3, 6]
} as const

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
  /** How far it stands back from the outermost wall on its side of the house. */
  back: number
}
/** The walls of a storey: its corners, with the side that starts at each. */
interface Storey {
  outline: ShapePoint[]
  sides: Side[]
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
function layOut({ width, depth, corner, cutWidth, cutDepth }: Plan): Storey {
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
      const back = inner ? (name === 'front' || name === 'back' ? cutDepth : cutWidth) : 0
      sides.push({ id: name + (inner ? '-inner' : ''), name, inner, length, back })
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

/** How far a wall of a storey stands back from the outermost wall of the house on its side. */
export function backOf(plan: DrawnPlan, floor: Floor, i: number) {
  const { x0, x1, y0, y1 } = boxOf(plan.pts),
    [[x, y]] = ends(floor, i)
  return { front: y - y0, right: x1 - x, back: y1 - y, left: x - x0 }[sideOf(floor, i)]
}
const idOf = (floor: Floor, i: number, up: boolean) => {
  const base = (k: number) => sideOf(floor, k) + (inner(floor, k) ? '-inner' : ''),
    // A U has two walls in front. The second one has a letter of its own.
    before = floor.pts.filter((_, k) => k < i && base(k) === base(i)).length
  return base(i) + (before ? '-' + String.fromCodePoint(97 + before) : '') + (up ? '-up' : '')
}
/** The upper floor of a drawn plan, where it has walls of its own. */
const upperOf = ({ storeys }: Pick<Answers, 'storeys'>, drawn: DrawnPlan | undefined) =>
  storeys === 'two' ? drawn?.upper : undefined
/** The storeys of the house that have an outline: the ground floor, and an upper floor with walls of its own. */
function storeysOf(answers: Plan & Pick<Answers, 'storeys'>, drawn: DrawnPlan | undefined): [Storey, Storey?] {
  const upper = upperOf(answers, drawn),
    ground: Storey =
      drawn && drawn.pts.length > 6
        ? {
            outline: drawn.pts.map(([xM, yM]) => ({ xM, yM })),
            sides: drawn.pts.map((_, i) => ({
              ...{
                id: idOf(drawn, i, false),
                name: sideOf(drawn, i),
                inner: inner(drawn, i),
                length: lengthOf(drawn, i)
              },
              back: backOf(drawn, drawn, i)
            }))
          }
        : layOut(answers)
  if (!upper) return [ground]
  return [
    ground,
    {
      outline: upper.pts.map(([xM, yM]) => ({ xM, yM })),
      sides: upper.pts.map((_, i) => ({
        ...{ id: idOf(upper, i, true), name: sideOf(upper, i), inner: inner(upper, i), length: lengthOf(upper, i) },
        back: backOf(drawn!, upper, i)
      }))
    }
  ]
}

/** Habitable area of each level, in proportion of its floor under 1.80 m or more. */
function floorsOf(plan: Plan & Pick<Answers, 'storeys' | 'pitch'>, wallM: number, upper?: Floor, drawn?: Floor) {
  const { width, depth, corner, cutWidth, cutDepth, storeys, pitch } = plan,
    [w, d] = [width - 2 * wallM, depth - 2 * wallM],
    floor =
      drawn && drawn.pts.length > 6 ? areaOf(innerOf(drawn)) : w * d - (corner === 'none' ? 0 : cutWidth * cutDepth)
  if (storeys === 'one') return [floor]
  if (storeys === 'two') return [floor, upper ? areaOf(innerOf(upper)) : floor]
  const span = Math.min(w, d),
    low = Math.min(span / 2, (1.8 - kneeM) / Math.tan((pitch * Math.PI) / 180))
  return [floor, Math.max(w, d) * (span - 2 * low)]
}
const total = (values: readonly number[]) => values.reduce((sum, value) => sum + value, 0)

const usualWet = (rooms: number): Wet => (rooms > 5 ? 'two' : 'one')
/** Width and depth of a house of some 80 to 110 m². */
const sizes: Record<Storeys, readonly [number, number]> = { one: [12, 9], two: [9, 8], slopes: [10, 8] }
/** What is assumed whatever the other answers are. */
const always = {
  place: '37',
  altitude: 'low',
  noise: 'BR1',
  roof: 'attic',
  ends: 'gables',
  ceiling: 2.5,
  recharge: 'any',
  // Of descriptions from before radiators could be calculated there. They keep their results: see `since`.
  heatedFloors: 'slab',
  // The same: nobody who described a house before said that it has one.
  buffer: 'none',
  bufferLitres: 200
} as const
/** Every answer: the ones given, and what is assumed of the others. What cannot stand beside another answer gives way. */
export const settle = (own: Own): Answers => settled(own).answers
/** The walls of the questions, or those of a drawn plan. */
function lengthsOf(own: Own, drawn: DrawnPlan | undefined): Plan & Pick<Answers, 'storeys'> {
  const lengths = drawn && measuresOf(drawn),
    // Rooms under the slopes need a rectangle, whatever a file says.
    storeys = own.storeys === 'slopes' && drawn && drawn.pts.length > 4 ? 'two' : (own.storeys ?? 'one'),
    { width = sizes[storeys][0], depth = sizes[storeys][1] } = lengths ?? own
  return {
    storeys,
    width,
    depth,
    corner: storeys === 'slopes' ? 'none' : ((lengths ?? own).corner ?? 'none'),
    cutWidth: lengths?.cutWidth ?? wing(own.cutWidth ?? Math.round(width * 4) / 10, width),
    cutDepth: lengths?.cutDepth ?? wing(own.cutDepth ?? Math.round(depth * 4) / 10, depth)
  }
}
/** The answers without the windows that stand on a drawn plan. */
function assume(own: Own, drawn: DrawnPlan | undefined): Answers {
  const { front = 0 } = own,
    lengths = lengthsOf(own, drawn),
    { storeys } = lengths,
    pitch = own.pitch ?? (storeys === 'slopes' ? 45 : 35),
    plan = { ...lengths, pitch },
    inside = floorsOf(plan, thickOf(drawn), upperOf(lengths, drawn), drawn),
    most = total(inside),
    area = Math.min(own.area ?? Math.round(most * kept), Math.floor(most)),
    { rooms = Math.min(7, Math.max(2, Math.round(area / 25) + 1)) } = own
  const beside = (name: SideName): Beside => own[`${name}Beside`] ?? 'open',
    away = (name: SideName) => own[`${name}Away`] ?? 10,
    shift = (name: SideName) => own[`${name}Shift`] ?? 0,
    wet = own.wet ?? usualWet(rooms),
    floors = inside.map(floor => (area * floor) / most),
    living = Math.min(own.living ?? usualLiving(area), mostLiving({ rooms, wet, floors })),
    air = airLimits({ rooms, wet, floors, living }, own.baths),
    free = sideNames.filter(name => beside(name) !== 'joined'),
    // Between two neighbours the windows of a whole house stand in front and at the back.
    share = (name: SideName) => glazed[name] / total(free.map(side => glazed[side])),
    given = (name: SideName) => own[`${name}Glass`] ?? half((area * 18 * share(name)) / 76)
  const { place, altitude, noise, roof, ends, ceiling, recharge, heatedFloors, buffer, bufferLitres } = {
      ...always,
      ...(own.since ? { heatedFloors: 'radiators' as const } : {}),
      ...own
    },
    answers: Answers = {
      ...plan,
      ...groundValues(own),
      ...machineValues(own),
      ...exchangerValues(own),
      place,
      altitude,
      noise,
      roof,
      ends,
      ceiling,
      area,
      front: storeys === 'slopes' ? (Math.round(front / 90) % 4) * 90 : front,
      rooms,
      living,
      baths: air.baths.usual,
      apart: Math.min(air.apart.most, Math.max(air.apart.least, own.apart ?? air.apart.usual)),
      cold: own.cold ?? 0,
      wet,
      recharge,
      heatedFloors,
      buffer,
      bufferLitres,
      bufferC: own.bufferC ?? 0,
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
      leftAway: away('left'),
      frontShift: shift('front'),
      rightShift: shift('right'),
      backShift: shift('back'),
      leftShift: shift('left')
    }
  for (const name of free) answers[`${name}Glass`] = Math.min(given(name), mostGlass(answers, name, drawn))
  return answers
}

// ---- The windows that stand on a drawn plan
/** What the plan holds for each storey of a house. */
export const levelsOf = ({ storeys }: Pick<Answers, 'storeys'>): Level[] =>
  storeys === 'one' ? ['ground'] : ['ground', storeys]
/** A direction of the method, clockwise from the south, as a compass gives it: from the north. */
export const onCompass = (fromSouth: number) => (((fromSouth + 180) % 360) + 360) % 360
export const roomFor = (
  { ceiling, pitch }: Pick<Answers, 'ceiling' | 'pitch'>,
  plan: Pick<Floor, 'thick'> | undefined
) => ({ ceiling, pitch, knee: kneeM, thick: thickOf(plan) })
/** What each side runs along: the depth of the house beside it, and its width in front and behind. */
const alongDepth = (name: SideName) => name === 'left' || name === 'right'
/**
 * Where the joined house of a side begins and ends along it, in the coordinates of the plan. It is taken to be as long there as
 * this house.
 */
export function joinedSpan(answers: Answers, name: SideName, corners: readonly XY[]): [from: number, to: number] {
  const { x0, x1, y0, y1 } = boxOf(corners),
    shift = answers[`${name}Shift`]
  return alongDepth(name) ? [y0 - shift, y1 - shift] : [x0 - shift, x1 - shift]
}
/** How much of an outer wall, from one place to another along its side, has rooms with that house behind them. */
function touching(answers: Answers, name: SideName, corners: readonly XY[], ends: readonly number[], wallM: number) {
  const [from, to] = joinedSpan(answers, name, corners)
  return Math.min(to, Math.max(...ends) - wallM) - Math.max(from, Math.min(...ends) + wallM)
}
/** Whether a joined house stands against a wall. It touches the outermost walls of its side only. */
export function isJoined(answers: Answers, plan: DrawnPlan, i: number, floor: Floor = plan) {
  const name = sideOf(floor, i),
    at = ends(floor, i).map(point => point[alongDepth(name) ? 1 : 0])
  return (
    answers[`${name}Beside`] === 'joined' &&
    Math.abs(backOf(plan, floor, i)) < 0.005 &&
    touching(answers, name, plan.pts, at, thickOf(plan)) > 0.005
  )
}
/** The openings of the plan that this house has. The others wait for a storey, or for a wall that is joined for a while. */
export const standing = (plan: DrawnPlan, answers: Answers) =>
  levelsOf(answers).flatMap(level => {
    const floor = floorOf(plan, level)
    return floor.openings
      .filter(opening => opening.level === level && !isJoined(answers, plan, indexOf(floor, opening.wall), floor))
      .map(opening => ({ floor, opening }))
  })
/** Refuses a plan that is no whole house: no figure is given for a house with a part left out. */
export function checkPlan(plan: DrawnPlan, answers: Answers) {
  const refuse = (words: string | undefined) => {
    if (words) throw new Refused(words)
  }
  const { cutWidth = 0, cutDepth = 0, ...lengths } = measuresOf(plan)
  if (
    floorsOf({ ...answers, ...lengths, cutWidth, cutDepth }, thickOf(plan), upperOf(answers, plan), plan).some(
      area => area < 1
    )
  )
    refuse(
      L(
        'Sous les pentes, il ne resterait pas de place à plus de 1,80 m de haut.',
        'Under the slopes no room would be left higher than 1.80 m.'
      )
    )
  if (upperOf(answers, plan)) refuse(upperTrouble(plan))
  // No roof beside an upper floor rises past that floor, whatever its windows leave.
  if ((plan.lower?.rise ?? 0) > floorM + answers.ceiling + 1e-6) tooHigh()
  refuse(garageTrouble(plan, i => isJoined(answers, plan, i), answers.ceiling, answers.storeys !== 'one'))
  refuse(sunspaceTrouble(plan, i => isJoined(answers, plan, i), answers.ceiling, answers.storeys !== 'one'))
  refuse(pergolaTrouble(plan, i => isJoined(answers, plan, i), answers.ceiling))
  refuse(soilTrouble(plan, i => isJoined(answers, plan, i), answers.ceiling + (answers.storeys === 'one' ? 0 : floorM)))
  for (const { floor, opening } of standing(plan, answers)) {
    const why = trouble(floor, opening, roomFor(answers, plan))
    if (why)
      refuse(
        `${kindName(opening.kind)}, ${spotName(floor, indexOf(floor, opening.wall), opening.kind).toLowerCase()}. ${why}`
      )
  }
}
/**
 * Where a drawn opening begins and ends for the library, which compares places exactly: 1.12 + 0.30 m is more than 1.42 m to
 * it. What touches its neighbour or the end of its wall stays a hair away from it.
 */
function span(floor: Floor, { id, wall, level, at, w }: Opening) {
  const hair = 1e-9,
    others = floor.openings.filter(other => other.id !== id && other.wall === wall && other.level === level),
    [first, last] = reach(floor, indexOf(floor, wall)),
    meets = (place: number, list: number[]) => list.some(other => Math.abs(other - place) < 1e-6),
    from = meets(at, [first, ...others.map(other => other.at + other.w)]) ? hair : 0,
    to = meets(at + w, [last, ...others.map(other => other.at)]) ? hair : 0
  return { startM: at + from, widthM: w - from - to }
}
const asWindow = (floor: Floor, up: boolean, opening: Opening): ShapeOpening => {
  const { id, wall, kind, h, sill, shades, pane } = opening,
    i = indexOf(floor, wall)
  return {
    id,
    sideId: idOf(floor, i, up),
    typeId: (kind === 'bay' ? 'clear' : 'casement') + (pane ? '-' + pane : '') + (inner(floor, i) ? '-corner' : ''),
    ...span(floor, opening),
    sillM: sill,
    heightM: sill + h > cm(sill + h) ? h - 1e-9 : h,
    ...declaredShades(shades ?? {})
  }
}
/** A window in a slope of the roof, along the slope from the inside of the wall below it. */
const asRoofWindow = (floor: Floor, opening: Opening, answers: Answers): ShapeRoofWindow => {
  const { id, wall, at, w, h } = opening,
    angle = (answers.pitch * Math.PI) / 180,
    room = roomFor(answers, floor)
  return {
    ...{
      id: 'roof-' + id,
      sideId: idOf(floor, indexOf(floor, wall), false),
      typeId: 'roof',
      startM: at,
      widthM: w,
      heightM: h
    },
    upM: Math.max(0, (inRoof(opening, room).from - room.thick) / Math.cos(angle))
  }
}
interface Settled {
  answers: Answers
  /** The windows of each storey, and the part of them that the visitor did not place on a plan. */
  openings: ShapeOpening[][]
  /** The windows in the slopes over heated rooms, in the order of the plan. */
  roofWindows: ShapeRoofWindow[]
  plan: DrawnPlan | undefined
  /** The roof beside a smaller upper floor. */
  lower: LowerFacts | undefined
  /** The entrance doors, in m². */
  doorM2: number
}
const tooHigh = () => {
  throw new Refused(
    L(
      'Le toit bas passerait devant une fenêtre de l’étage, ou plus haut que lui.',
      'The lower roof would go in front of a window of the upper floor, or higher than it.'
    )
  )
}
function lowerOf(answers: Answers, plan: DrawnPlan, upper: Floor, openings: readonly ShapeOpening[]) {
  // Over a garage an upper floor can have walls of its own and still cover the whole ground floor.
  if (beyond(innerOf(plan), upper.pts) < 1e-6) return
  const { ceiling, roof, pitch } = answers,
    facts = lowerFacts(upper, plan, plan.lower ?? {}, {
      openings: openings.map(({ sideId, startM, widthM, sillM }) => ({
        wall: upper.pts.findIndex((_, i) => idOf(upper, i, true) === sideId),
        ...{ at: startM, w: widthM, sill: sillM }
      })),
      ...{ ceiling, between: floorM, roof, pitch },
      joined: ([x], [atX, atY]) => {
        const name = x > 0 ? 'right' : x < 0 ? 'left' : undefined,
          { x0, x1, y0, y1 } = boxOf(plan.pts),
          beside = name ?? (Math.abs(atY - y0) < 0.005 ? 'front' : 'back'),
          gap = { right: x1 - atX, left: atX - x0, front: atY - y0, back: y1 - atY }[beside],
          [from, to] = joinedSpan(answers, beside, plan.pts),
          place = alongDepth(beside) ? atY : atX
        return answers[`${beside}Beside`] === 'joined' && gap < 0.005 && place > from - 0.005 && place < to + 0.005
      }
    })
  if (facts.kind === 'attic' && facts.rise > facts.most + 1e-6) tooHigh()
  return facts
}
/** Two houses that share less than a metre of wall are no longer joined ones, and one side at least is free. */
function checkJoined(answers: Answers) {
  // An L has the walls of its missing corner outside.
  if (answers.corner === 'none' && sideNames.every(name => answers[`${name}Beside`] === 'joined'))
    throw new Refused(
      L(
        'Une maison jointe des quatre côtés n’aurait plus de mur dehors.',
        'A house joined on all four sides would have no wall outside.'
      )
    )
  for (const name of sideNames) {
    const most = Math.round(10 * (answers[alongDepth(name) ? 'depth' : 'width'] - 1)) / 10
    if (answers[`${name}Beside`] === 'joined' && Math.abs(answers[`${name}Shift`]) > most + 1e-9)
      throw new Refused(
        L(
          `Au plus ${n(most, 1)} m : au-delà, les deux maisons ne se touchent plus.`,
          `At most ${n(most, 1)} m: further apart the two houses no longer touch.`
        )
      )
  }
}
function settled(own: Own): Settled {
  const plan = own.plan ? readPlan(own.plan) : undefined,
    answers = assume(own, plan),
    upper = upperOf(answers, plan)
  checkJoined(answers)
  if (plan) checkPlan(plan, answers)
  const openings = windowsOf(answers, storeysOf(answers, plan), plan),
    kept = plan ? standing(plan, answers) : [],
    doors = kept.filter(({ opening }) => opening.kind === 'door')
  levelsOf(answers).forEach((level, i) => {
    if (plan?.placed.includes(level))
      openings[i] = kept
        .filter(({ opening }) => opening.level === level && opening.kind !== 'door' && opening.kind !== 'roof')
        .map(({ floor, opening }) => asWindow(floor, floor === upper, opening))
  })
  if (plan?.placed.length)
    for (const name of sideNames)
      answers[`${name}Glass`] = total(
        openings
          .flat()
          .filter(({ sideId }) => sideId.split('-')[0] === name)
          .map(({ widthM, heightM }) => widthM * heightM)
      )
  return {
    ...{ answers, openings, plan },
    roofWindows: kept
      .filter(({ opening }) => opening.kind === 'roof')
      .map(({ floor, opening }) => asRoofWindow(floor, opening, answers)),
    lower: upper && lowerOf(answers, plan!, upper, openings[1]),
    doorM2: doors.length
      ? total(doors.map(({ opening: { w, h, assumed } }) => (assumed ? typicalDoor.areaM2 : w * h)))
      : typicalDoor.areaM2
  }
}
/** Why the page does not calculate this house, in words. Nothing when it does. */
export function objection(own: Own): string | undefined {
  try {
    settled(own)
    return
  } catch (error) {
    if (error instanceof Refused) return error.message
    throw error
  }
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
/** The longer part of a wall that a garage leaves free. */
function besideGarage(from: number, to: number, covered: [number, number] | undefined) {
  if (!covered) return [from, to]
  const [before, after] = [Math.min(to, covered[0]) - from, to - Math.max(from, covered[1])]
  return before > after ? [from, from + before] : [to - Math.max(0, after), to]
}
function wallsOf(answers: Answers, [ground, upper = ground]: [Storey, Storey?], drawn: DrawnPlan | undefined): Wall[] {
  const { storeys, width, depth, pitch } = answers,
    wallM = thickOf(drawn),
    list: Wall[] = []
  for (const level of storeys === 'one' ? [0] : [0, 1]) {
    const { sides } = level ? upper : ground,
      // An upper floor without walls of its own has those of the ground floor.
      floor = (level && upperOf(answers, drawn)) || drawn
    sides.forEach((side, i) => {
      // The inside corner lies further along than the wall outside, on the two sides that meet there.
      const before = sides[(i + sides.length - 1) % sides.length],
        [start, end] =
          floor && floor.pts.length > 6
            ? reach(floor, i)
            : [side.inner && before.inner ? 0 : wallM, side.length - (side.inner && !before.inner ? 0 : wallM)],
        [from, to] = besideGarage(start, end, level === 0 && drawn ? coveredBy(drawn, i) : undefined),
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
  }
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
export function mostGlass(answers: Answers, name: SideName, drawn?: DrawnPlan) {
  const walls = wallsOf(answers, storeysOf(answers, drawn), drawn).filter(({ side }) => side.name === name)
  return Math.floor(total(walls.map(mostOf)) * 0.9 * 2) / 2
}
function windowsOf(answers: Answers, storeys = storeysOf(answers, undefined), drawn?: DrawnPlan) {
  const walls = wallsOf(answers, storeys, drawn),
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

/** What stands beside the walls of a storey. */
const besidesOf = (answers: Answers, { sides, outline }: Storey, corners: readonly XY[], wallM: number): ShapeSide[] =>
  sides.map(({ id, name, back, length }, i) => {
    const beside = answers[`${name}Beside`],
      away = beside === 'joined' ? 0 : answers[`${name}Away`]
    if (beside === 'open') return { id, beyond: 'OUTSIDE' }
    if (beside === 'joined' && back < 0.005) {
      if (!answers[`${name}Shift`]) return { id, beyond: 'HEATED_NEIGHBOUR' }
      const [from, to] = joinedSpan(answers, name, corners),
        way = directions[name][0] + directions[name][1],
        start = alongDepth(name) ? outline[i].yM : outline[i].xM
      if (touching(answers, name, corners, [start, start + way * length], wallM) <= 0.005)
        return { id, beyond: 'OUTSIDE' }
      return {
        id,
        beyond: 'HEATED_NEIGHBOUR',
        neighbour: {
          startM: Number((way > 0 ? from - start : start - to).toFixed(3)),
          widthM: Number((to - from).toFixed(3)),
          depthM: heights.house,
          heightM: heights.house
        }
      }
    }
    // Before a wall of the missing corner nothing is known. A joined house stands before an upper floor that steps back.
    if (beside === 'joined' && !id.endsWith('-up')) return { id, beyond: 'OUTSIDE' }
    return {
      id,
      beyond: 'OUTSIDE',
      obstacle: {
        distanceM: away + back,
        heightM: heights[beside === 'trees' ? 'trees' : 'house'],
        ...(beside === 'trees' ? { leaves } : {})
      }
    }
  })
/** The name of a wall type: only its insulation is its own. */
export const wallTypeOf = (u: number) => 'u' + Math.round(u * 1000)
/** The sides of a floor of the plan, with the insulation of the walls that have their own. */
const insulated = (sides: ShapeSide[], floor: Floor | undefined): ShapeSide[] =>
  sides.map((side, i) => {
    const u = floor?.walls[i].u
    return u ? { ...side, wallTypeId: wallTypeOf(u) } : side
  })
/** Whether no part of the house has the insulation that the setting of the walls gives. */
export function ownWallsOnly(inputs: Inputs) {
  const { sides, levels, roof } = describedBy(inputs).shape
  return (
    !(roof.kind === 'UNHEATED_ATTIC' && roof.openSlopes) &&
    [...sides, ...levels.flatMap(level => level.sides ?? [])].every(
      side => side.wallTypeId ?? (side.beyond === 'HEATED_NEIGHBOUR' && !side.neighbour)
    )
  )
}
const roofOf = (
  { storeys, roof, ends, pitch, width, depth }: Answers,
  windows: ShapeRoofWindow[],
  open: ReturnType<typeof openOf>
): HouseShape['roof'] =>
  storeys === 'slopes'
    ? {
        ...{ kind: 'HEATED_GABLE', pitchDegrees: pitch, ridgeAlong: width >= depth ? 'x' : 'y' },
        ...(windows.length ? { windows } : {})
      }
    : roof === 'attic'
      ? {
          ...{ kind: 'UNHEATED_ATTIC', pitchDegrees: pitch },
          ...(ends === 'hips' && !open ? { ends: 'HIPS' as const } : {}),
          ...(open
            ? {
                openSlopes: {
                  outline: open.corners.map(([xM, yM]) => ({ xM, yM })),
                  ridgeAlong: open.ridgeAlong
                }
              }
            : {})
        }
      : { kind: 'FLAT' }
/** The other kind of glazing in the name of a window type, if it has one. */
export const paneOf = (typeId: string) => /-([BC])(?:-|$)/.exec(typeId)?.[1] as PaneKey | undefined
/** The windows in the slopes of a described house. */
export const inSlopesOf = ({ roof }: HouseShape) => (roof.kind === 'HEATED_GABLE' ? (roof.windows ?? []) : [])
/** The described house as a shape of the library. */
export function shapeOf(
  answers: Answers,
  openings = windowsOf(answers),
  { plan, lower, roofWindows = [] }: Partial<Pick<Settled, 'plan' | 'lower' | 'roofWindows'>> = {}
): HouseShape {
  const [ground, upper] = storeysOf(answers, plan),
    wallM = thickOf(plan),
    { storeys, ceiling, area, rooms } = answers,
    floors = floorsOf(answers, wallM, upperOf(answers, plan), plan),
    byFloor = roomsBy(rooms, floors.length),
    garage = plan?.garage && garageOf(answers, plan),
    above = upperOf(answers, plan),
    soil = plan ? soilOn(plan, i => isJoined(answers, plan, i)) : [],
    corners = ground.outline.map(({ xM, yM }): XY => [xM, yM])
  const levels = floors.map((floor, i) => ({
    heightM: storeys === 'slopes' && i === 1 ? kneeM : ceiling,
    habitableM2: (area * floor) / total(floors),
    mainRooms: byFloor[i],
    openings: openings[i],
    ...(i && upper
      ? { outline: upper.outline, sides: insulated(besidesOf(answers, upper, corners, wallM), above) }
      : {})
  }))
  return {
    outline: ground.outline,
    rotationClockwiseDegrees: answers.front,
    wallThicknessM: wallM,
    sides: insulated(besidesOf(answers, ground, corners, wallM), plan),
    levels: levels as HouseShape['levels'],
    ...(levels.length > 1 ? { intermediateFloorM: floorM } : {}),
    roof: roofOf(answers, roofWindows, plan && openOf(above ?? plan, plan.open)),
    ...(upper && lower
      ? {
          lowerRoof:
            lower.kind === 'flat'
              ? { kind: 'FLAT' }
              : {
                  kind: 'UNHEATED_ATTIC',
                  outerM2: lower.outerM2,
                  wallsBehind: lower.hidden.map(({ wall, areaM2 }) => ({
                    ...{ sideId: upper.sides[wall].id, areaM2 },
                    ...(above?.walls[wall].u ? { wallTypeId: wallTypeOf(above.walls[wall].u!) } : {})
                  }))
                }
        }
      : {}),
    ...(garage
      ? {
          garage: {
            sideId: ground.sides[indexOf(plan, plan.garage!.wall)].id,
            startM: plan.garage!.at,
            widthM: plan.garage!.w,
            depthM: plan.garage!.d,
            heightM: garage.against,
            outerM2: garage.outerM2
          }
        }
      : {}),
    ...(plan?.sunspace
      ? {
          sunspace: {
            sideId: ground.sides[indexOf(plan, plan.sunspace.wall)].id,
            startM: plan.sunspace.at,
            widthM: plan.sunspace.w,
            depthM: plan.sunspace.d,
            heightM: sunspaceHeight(plan.sunspace, ceiling),
            roofPitchDegrees: sunspacePitch
          }
        }
      : {}),
    ...(plan?.pergolas?.length
      ? declaredPergolas(plan.pergolas, wall => ground.sides[indexOf(plan, wall)].id, ceiling)
      : {}),
    ...(soil.length
      ? {
          earth: {
            floorThicknessM: slabM,
            sides: soil.map(({ wall, height }) => ({
              sideId: ground.sides[wall].id,
              heightM: Math.min(height, answers.ceiling)
            }))
          }
        }
      : {}),
    source: 'Atelier · described by the visitor, with assumed values for what was not answered'
  }
}
/** The garage of the plan. Its roof is assumed like that of the house, and flat beside an upper floor. */
export const garageOf = ({ storeys, roof, pitch, ceiling }: Answers, plan: DrawnPlan) =>
  garageFacts(plan, {
    ...{ pitch, ceiling, upstairs: storeys === 'two' },
    roof: storeys === 'one' && roof === 'attic' ? 'sloped' : 'flat'
  })

// ---- What the rest of the page asks
export interface Described extends Omit<Settled, 'openings' | 'roofWindows'> {
  own: Own
  shape: HouseShape
  surfaces: ShapeSurfaces
  /** Habitable area of each floor. */
  floors: number[]
}
export function describe(own: Own): Described {
  const { openings, roofWindows, ...rest } = settled(own),
    shape = shapeOf(rest.answers, openings, { ...rest, roofWindows })
  return { own, ...rest, shape, surfaces: measureShape(shape), floors: shape.levels.map(level => level.habitableM2) }
}
const recent = new Map<string, Described>()
/** The description behind the settings of a house. The last ones stay, because the page asks for them all the time. */
export function describedBy({ own: text }: Pick<Inputs, 'own'>): Described {
  const known = recent.get(text)
  if (known) return known
  const made = describe(read(text || '{}'))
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
