// The shapes that the modules of the Atelier share: the house as its settings, a calculated year, and what is on
// screen. What a report holds is typed by the library. Types that only one module and its callers need stand there.
import type {
  BbioHour,
  BioclimaticDeclaration,
  ClimateCsv,
  ComfortHour,
  DesignInput,
  EnergyHour,
  Explanation,
  HeatBudget,
  Progress,
  Report,
  RseeAutomaticProtection,
  RseeBuilding,
  RseeImport
} from '../../dist/index.js'

/** What `Object.entries` gives for an object whose keys are known. */
export type Entry<Shape> = { [Key in keyof Shape]-?: [Key, Shape[Key]] }[keyof Shape]

// ---- The house
export type Zone = 'H1a' | 'H1b' | 'H1c' | 'H2a' | 'H2b' | 'H2c' | 'H2d' | 'H3'
/** The climate of 2000–2018, or a warming level of France. */
export type Future = 'now' | '2c' | '27c' | '4c'
export type Example = 'rectangle' | 'shell' | 'drawing' | 'pitched' | 'attic' | 'custom'
/**
 * What heats the rooms. The last three are not offered: they are the products of the packages of earlier versions, with
 * the default values of the method in place of a certificate, or water that follows the outdoor temperature.
 */
export type Heat =
  'pump' | 'floor' | 'air' | 'gas' | 'pellet' | 'logs' | 'panels' | 'pump-default' | 'pump-reset' | 'floor-default'
/** What heats the water: the machine of the rooms, or one of its own. The last one comes from an earlier version. */
export type Water = 'same' | 'heat-pump' | 'tank' | 'gas' | 'heat-pump-only'
export type Vent = 'hygro' | 'fixed' | 'recovery'
export interface Equipment {
  heat: Heat
  water: Water
  vent: Vent
  cooling: boolean
  solar: boolean
}
/** Every setting of the house, in the units of the calculation. `json` holds a declaration of the visitor's own. */
export interface Inputs extends Equipment {
  example: Example
  /** Useful area in m², of the rectangular house. The drawn houses have one of their own. */
  size: number
  width: number
  bay: number
  wall: number
  roof: number
  glass: number
  /** Roller shutters on every window. `protectedU` is the U-value of a window behind a closed one. */
  shutters: boolean
  protectedU: number
  open: number
  side: number
  turn: number
  /** The date of the permit, or nothing. */
  filing: string
  inertia: number
  q4: number
  climate: 'open' | 'csv'
  zone: Zone
  future: Future
  json: string
}
export type Setting = keyof Inputs
/** The settings that are a number with a unit. */
export type NumberSetting = { [Key in Setting]: Inputs[Key] extends number ? Key : never }[Setting]
export type Patch = Partial<Inputs>
/** What the library calculates: a house, or the envelope of one. */
export type Declared = DesignInput | BioclimaticDeclaration
/** A place, as the compact houses and the expanded studies write it. */
export interface Site {
  climateZone?: Zone | undefined
  zone?: Zone | undefined
  department: string
  altitude: number
  latitude: number
  longitude: number
}
/** The visitor's own weather files: the year of Th-BC, and that of Th-D for a house with equipment. */
export interface WeatherFiles {
  bc?: File | undefined
  d?: File | undefined
}

// ---- The figures
/** The three figures with a picture of their own. */
export type Figure = 'bbio' | 'dh' | 'cep'
/** The figures that can have a ceiling. */
export type Judged = Figure | 'cepNr'
export type AnyFigure = Judged | 'finalEnergy'
/** Values and ceilings of a year, unrounded. `over` is the verdict of the library. */
export interface Figures {
  values: Partial<Record<AnyFigure, number>>
  limits: Partial<Record<Judged, number>>
  over: Partial<Record<Judged, boolean>>
}

// ---- A calculated year
/** A figure against its ceiling: `share` is the part of the ceiling reached. */
export interface Nearest {
  key: Judged
  value: number | undefined
  limit: number | undefined
  over: boolean
  share?: number | undefined
}
/** The full record of the hours stays in the worker. */
export type AnnualReport = Omit<Report, 'hours'>
export type Computed<Key extends AnyFigure> = Extract<Report[Key], { status: 'computed' }>
/** One number for each of the 8,760 hours. */
export type Series = Float32Array<ArrayBuffer>
export type Use = 'heating' | 'water' | 'cooling' | 'light' | 'fans'
export type Carrier = 'grid' | 'sun' | 'gas' | 'wood'
export type NeedCurves = Record<
  | 'out'
  | 'held'
  | 'alone'
  | 'air'
  | 'surface'
  | 'mass'
  | 'massBefore'
  | 'heating'
  | 'cooling'
  | 'light'
  | 'sun'
  | 'people'
  | 'fabric'
  | 'renewal'
  | 'store'
  | `${'air' | 'surface' | 'mass'}Outside`
  | 'airSurface'
  | 'surfaceMass'
  | 'capacity'
  | `${'sun' | 'people' | 'system' | 'into'}${'Air' | 'Surface' | 'Mass'}`
  | 'heatTo'
  | 'coolTo'
  | 'heatOn'
  | 'coolOn'
  | 'opening',
  Series
>
export type SummerCurves = Record<
  | 'out'
  | 'felt'
  | 'limit'
  | 'rawLimit'
  | 'excess'
  | 'counted'
  | 'opening'
  | 'flow'
  | 'sun'
  | 'air'
  | 'walls'
  | 'mass'
  | 'rolling'
  | 'drift',
  Series
>
/** A use that a house never has from a carrier has no curve. */
export type EnergyCurves = Record<
  'out' | 'inside' | 'carried' | 'owed' | 'useful' | 'given' | 'drawn' | 'waterGiven' | 'bought',
  Series
> &
  Partial<Record<`${Carrier}.${Use}` | 'tank' | 'produced' | 'exported' | 'coldOwed' | 'coldCarried', Series>>
export interface Curves {
  need?: NeedCurves
  summer?: SummerCurves
  energy?: EnergyCurves
}
/** One house and its year. `files` are the weather files it was calculated with. */
export interface Run {
  inputs: Inputs
  files: WeatherFiles
  house: Declared
  /** An envelope without equipment has no DH and no Cep. */
  shell: boolean
  report: AnnualReport
  curves: Curves
}
/** A year whose figure was calculated, as the pictures and accounts of that figure take it: see `available`. */
export type NeedRun = Run & {
  report: { bbio: Computed<'bbio'>; heatBudget: HeatBudget }
  curves: { need: NeedCurves }
}
export type HeatRun = Run & { report: { dh: Computed<'dh'> }; curves: { summer: SummerCurves } }
export type EnergyRun = Run & {
  report: { cep: Computed<'cep'>; finalEnergy: Computed<'finalEnergy'> }
  curves: { energy: EnergyCurves }
}
/** The year that each figure is read from, and a year of which one figure is on screen. */
export interface RunOf {
  bbio: NeedRun
  dh: HeatRun
  cep: EnergyRun
}
export type ShownRun = RunOf[Figure]
/** What the calculation wrote down for one hour. */
export interface HourRecord {
  hour: number
  bbio?: BbioHour
  comfort?: ComfortHour
  energy?: EnergyHour
  balance?: Explanation
  discomfort?: Explanation
}

/** A house with its weather, as the worker takes them. */
export interface WorkerInput {
  house: Declared
  shell: boolean
  weather: { thBC: ClimateCsv & { bbioOnly?: boolean }; thD?: ClimateCsv }
  missing?: undefined
}
/** What the worker needs, or a sentence that says which file is missing. */
export type Request = WorkerInput | { missing: string; house?: undefined; shell?: undefined; weather?: undefined }

/** What the page asks of the worker: a year with its hours, one day of those, or the figures of a year alone. */
export type Order =
  | ({ type: 'run'; run: number; house: Declared } & WorkerInput['weather'])
  | { type: 'day'; run: number; day: number }
  | ({ type: 'probe'; token: number; house: Declared } & WorkerInput['weather'])
/** What the worker answers. `run` and `token` are those of the order. */
export type Answer = { run?: number | undefined; token?: number | undefined } & (
  | ({ type: 'progress' } & Progress)
  | { type: 'result'; shell: boolean; report: AnnualReport; curves: Curves }
  | { type: 'day'; day: number; rows: HourRecord[] }
  | { type: 'probe'; figures: Figures }
  | { type: 'error'; message: string }
)

// ---- What is on screen
/** A figure, or what matters most. */
export type Tab = Figure | 'what'
/** The year, three days or one hour. */
export type Near = 0 | 1 | 2
/** The part of the year in the picture of Bbio: a name, or a month from 0. */
export type Period = 'year' | 'winter' | 'summer' | number
export type Sheet =
  '' | 'glossary' | 'origin' | 'open' | 'which' | 'paste' | 'save' | 'json' | 'study' | 'weather' | 'ask' | 'house'
export interface View {
  fig: Tab
  near: Near
  side: 'before' | 'after'
  period: Period
  hour: number | undefined
  /** The band shows the difference with the house before. */
  delta: boolean
  /** The series laid over the year in place of the figure. */
  layer: string
  rank: Figure
  /** The setting that is open beside the picture. */
  panel: Setting | ''
  sheet: Sheet
}
/** The visitor's guess: the figure falls, hardly moves or rises. */
export type Guess = -1 | 0 | 1
/** What a question puts away and brings back. */
export interface Kept {
  inputs: Inputs
  files: WeatherFiles
  run: Run | undefined
  before: Run | undefined
  aside: Aside | undefined
}
export interface Aside extends Kept {
  guest?: boolean
}
/**
 * An RSEE study as it was opened. `text` is the file: it stays in memory and is not found again after a reload.
 * `json` is the declaration made from it, which carries no trace of the results written in the file.
 */
export interface OpenedStudy {
  text: string | undefined
  buildings: readonly RseeBuilding[]
  position: number
  settings: RseeAutomaticProtection | undefined
  last: RseeImport
  json: string
}
/** A house without its year: what a comparison starts from. */
export interface Base {
  inputs: Inputs
  files: WeatherFiles
}
/** Where a house comes from. The visitor's own one is always there. */
export type Origin = 'own' | 'study' | 'saved' | 'declaration' | 'link'
/** One of the open houses, as it was when another one took the screen. */
export interface House extends Base {
  id: number
  origin: Origin
  /** The name of its file. The visitor's own house has none. */
  name: string
  /** What was opened: the same content is not opened twice. */
  content: string
  study?: OpenedStudy | undefined
  run?: Run | undefined
  before?: Run | undefined
  /** The house it is compared with, while the year of that one is not calculated. */
  from?: Base | undefined
}
/** Said in a corner of the page, with a way back. */
export type Told = { what: 'restored' } | { what: 'removed'; house: House; at: number; shown: boolean }
/** The two houses of a question. `guest` says that they are not the house on screen. */
export interface Pair {
  from: Inputs
  to: Inputs
  guest: boolean
}
/**
 * The question under the picture. With `guest` it is asked on another house, while the visitor's own waits in `aside`.
 * `origin` is the visitor's house with its earlier changes, as it was when the question was asked. A change made in the
 * settings has only its reason to show: `why`.
 */
export type AskedQuestion = Pair & {
  id: string
  stage: 'ask' | 'run' | 'done'
  origin: Kept
  guess?: Guess | undefined
}
export type Asked = AskedQuestion | { id: string; stage: 'why'; origin?: undefined; guest?: undefined }
export interface State extends View, Kept {
  busy: boolean
  progress: number
  phase: string
  error: string
  notice: string
  warning: string
  asked: Asked | undefined
  /** The open houses. The first is the visitor's own, and `house` is the one on screen. */
  houses: House[]
  house: number
  told: Told | undefined
  /** The hour left for one that counts for DH, so that the other pictures find it again. */
  moved: { from: number; to: number } | undefined
}
