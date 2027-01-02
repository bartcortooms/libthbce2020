// The shapes that the modules of the Atelier share: the house as its settings, a calculated year, and what is on
// screen. What a report holds is typed by the library. Types that only one module and its callers need stand there.
import type { GbxmlReading } from '../../dist/gbxml/index.js'
import type { Quick } from './quick.ts'
import type { OnePlant } from './plant-year.ts'
import type { InParts } from './parts.ts'
import type { ColourChoice } from './colours.ts'
import type { WallSide } from './wall-side.ts'
import type { Own } from './own.ts'
import type { PaneKey } from './plan-house.ts'
import type { Brief } from './plan-import-brief.ts'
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
  RseeBuildingUse,
  RseeEnergyNote,
  RseeOfficeCode,
  RseeImport,
  RseePartsCode,
  RseeUsesCode,
  ShapedHouse,
  StudyDeclaration
} from '../../dist/index.js'

/** What `Object.entries` gives for an object whose keys are known. */
export type Entry<Shape> = { [Key in keyof Shape]-?: [Key, Shape[Key]] }[keyof Shape]

// ---- The house
export type Zone = 'H1a' | 'H1b' | 'H1c' | 'H2a' | 'H2b' | 'H2c' | 'H2d' | 'H3'
/** The climate of 2000–2018, or a warming level of France. */
export type Future = 'now' | '2c' | '27c' | '4c'
export type Example = 'rectangle' | 'shell' | 'drawing' | 'pitched' | 'attic' | 'mine' | 'custom' | 'offices'
/**
 * What heats the rooms. The last three are not offered: they are the products of the packages of earlier versions, with
 * the default values of the method in place of a certificate, or water that follows the outdoor temperature.
 */
export type Heat =
  | 'pump'
  | 'floor'
  | 'air'
  | 'air-living'
  | 'gas'
  | 'pellet'
  | 'logs'
  | 'panels'
  | 'panels-certified'
  | 'ground'
  | 'ground-floor'
  | 'ground-cooled'
  | 'pump-default'
  | 'pump-reset'
  | 'floor-default'
/** What heats the water: the machine of the rooms, or one of its own. The last one comes from an earlier version. */
export type Water =
  | 'same'
  | 'heat-pump'
  | 'heat-pump-extract'
  | 'heat-pump-garage'
  | 'tank'
  | 'tank-garage'
  | 'gas'
  | 'solar'
  | 'heat-pump-only'
export type Vent = 'hygro' | 'fixed' | 'recovery'
/** Where ceiling fans hang. */
export type Fans = 'none' | 'living' | 'bedrooms' | 'both'
export interface Equipment {
  heat: Heat
  water: Water
  vent: Vent
  cooling: boolean
  fans: Fans
  solar: boolean
}
/**
 * Roller shutters: none, worked by hand, or on the visitor's own house by a motor or an automatic control. The settings
 * of that control are not known, so `auto` stands for two houses: itself, which closes often, and `auto-seldom`, which
 * no choice offers. See ends.ts.
 */
export type Shutters = boolean | 'motor' | 'auto' | 'auto-seldom'
/** What only described offices have: see office-house.ts. */
export interface Offices {
  /** Useful floor area in m². */
  officeSize: number
  storeys: number
  /** The windows, in % of the long sides. The short ones have half. */
  bays: number
  officeGlass: 'clear' | 'double' | 'solar' | 'triple'
  blinds: 'none' | 'hand' | 'auto'
  fabric: 'low' | 'usual' | 'high'
  air: 'recovery' | 'always' | 'extract'
  plant: 'radiators' | 'pump' | 'modest' | 'reversible' | 'efficient'
  lamps: 'strong' | 'switch' | 'auto'
}
/** Every setting of the house, in the units of the calculation. `json` holds a declaration of the visitor's own. */
export interface Inputs extends Equipment, Offices {
  example: Example
  /** Useful area in m², of the rectangular house. The drawn houses have one of their own. */
  size: number
  width: number
  bay: number
  wall: number
  roof: number
  glass: number
  /** Roller shutters on every window. `protectedU` is the U-value of a window behind a closed one. */
  shutters: Shutters
  /** The side of the masonry with the insulation of the walls. Of a described house: see wall-side.ts. */
  wallSide: WallSide
  wallColour: ColourChoice
  roofColour: ColourChoice
  protectedU: number
  open: number
  side: number
  turn: number
  /** The date of the permit, or nothing. */
  filing: string
  inertia: number
  q4: number
  /** Insulation of the floor on the ground, in m²·K/W. Of a described house. */
  slab: number
  /** ψ where the floor between two levels meets the outer walls, in W/(m·K). Of a described house. */
  joint: number
  /** The ψ that the visitor gave to other junctions of a described house, as text: see psi.ts. Empty for the usual ones. */
  psi: string
  climate: 'open' | 'csv'
  zone: Zone
  future: Future
  json: string
  /** What the visitor said of a house of their own, as text: see own.ts. Only for that kind of house. */
  own: string
}
export type Setting = keyof Inputs
/** The settings that are a number with a unit. */
export type NumberSetting = { [Key in Setting]: Inputs[Key] extends number ? Key : never }[Setting]
export type Patch = Partial<Inputs>
/** What the library calculates: a house, the envelope of one, or an envelope with its equipment as an opened study has it. */
export type Declared = DesignInput | ShapedHouse | BioclimaticDeclaration | StudyDeclaration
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
  /** What they are made of, where somebody asked for it. */
  makeUp?: MakeUp | undefined
  /** The DH of each part of a building in parts. `values.dh` is then the highest. */
  dhOf?: readonly (number | undefined)[] | undefined
  /** The Bbio and the Cep of the part on screen of a building with several uses, where the fast calculation gave them. `values` has those of the building. */
  ofPart?: Partial<Record<AnyFigure, number>> | undefined
  /** These are of the fast calculation, and not of the library. */
  fast?: true
  /** The method counts this Cep too low: see `tooLowWords`. */
  tooLow?: true | undefined
}
/** The parts of the figures of a year, as far as a year without its hours tells them. */
export interface MakeUp {
  /** Points of Bbio. */
  need?: Record<'heating' | 'cooling' | 'lighting', number> | undefined
  /** Hours of the summer at the limit of comfort or above it. */
  hot?: number | undefined
  /** kWhep/m² of Cep. */
  energy?: Partial<Record<Use | 'allowance', number>> | undefined
  /** kWh in the year, by what is bought. */
  bought?: Partial<Record<'electricity' | 'naturalGas' | 'wood' | 'networkHeat', number>> | undefined
}

// ---- A calculated year
/** A figure against its ceiling: `share` is the part of the ceiling reached. */
export interface Nearest {
  key: Judged
  value: number | undefined
  limit: number | undefined
  over: boolean
  share?: number | undefined
  /** It is of the fast calculation. */
  fast?: true | undefined
  /** It is under its ceiling only because it is counted too low, so that says nothing. */
  tooLow?: true | undefined
}
/** The full record of the hours stays in the worker. */
export type AnnualReport = Omit<Report, 'hours'> & {
  /** Of a part of a building with several uses: the Bbio of all together, which is the one that a study prints. */
  ofBuilding?: BuildingBbio
  /** The same for the Cep. `cep` and `cepNr` are then what this part adds for each m² of its own. */
  cepOfBuilding?: BuildingCep
  /** Of offices that the page declared: see office-ceilings.ts. */
  ceilings?: Partial<Record<Judged, number>>
}
export type BuildingCep = Record<'cep' | 'cepNr' | 'areaM2', number>
/** `points` and `kWhM2` are per m² of the whole building. */
export interface BuildingBbio {
  value: number
  areaM2: number
  points: Record<'heating' | 'cooling' | 'lighting', number>
  kWhM2: Record<'heating' | 'cooling' | 'lighting', number>
}
export type Computed<Key extends AnyFigure> = Extract<Report[Key], { status: 'computed' }>
/** One number for each of the 8,760 hours. */
export type Series = Float32Array<ArrayBuffer>
export type Use = 'heating' | 'water' | 'cooling' | 'light' | 'fans'
export type Carrier = 'grid' | 'sun' | 'gas' | 'wood' | 'network'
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
  | 'opening'
  | 'shut',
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
  | 'drift'
  | 'shut',
  Series
>
/** A use that a house never has from a carrier has no curve. */
export type EnergyCurves = Record<
  'out' | 'inside' | 'carried' | 'owed' | 'useful' | 'given' | 'drawn' | 'waterGiven' | 'bought',
  Series
> &
  Partial<
    Record<
      | `${Carrier}.${Use}`
      | 'tank'
      | 'buffer'
      | 'sunHeat'
      | 'computers'
      | 'freshAir'
      | 'ground'
      | 'groundPump'
      | 'groundWater'
      | 'extractedAir'
      | 'floorCold'
      | 'floorPumps'
      | 'produced'
      | 'exported'
      | 'coldOwed'
      | 'coldCarried',
      Series
    >
  >
export interface Curves {
  need?: NeedCurves
  summer?: SummerCurves
  energy?: EnergyCurves
  /** What a common plant uses for the other buildings that it serves, and gives them: see building-energy.ts. */
  others?: Pick<EnergyCurves, 'given' | 'waterGiven'> & Partial<EnergyCurves>
  /** What the ground takes out of the rooms through a floor that it cools, in the year of DH. */
  floor?: { cold: Series }
}
/** One house and its year. `files` are the weather files it was calculated with. */
export interface Run {
  inputs: Inputs
  files: WeatherFiles
  house: Declared
  rules: Rules
  /** An envelope without equipment has no DH and no Cep. */
  shell: boolean
  report: AnnualReport
  curves: Curves
  /** The summer of each part of a building in parts: see parts.ts. */
  parts?: readonly (PartYear | undefined)[] | undefined
  /** Of a year of one part: which one it is, and the year of the building. */
  part?: Part | undefined
  whole?: Run | undefined
}
/** One part of a building, by its number from 0: see parts.ts. */
export type Part = number
export interface PartYear {
  report: Partial<AnnualReport>
  curves: Pick<Curves, 'summer' | 'floor'>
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

/** What a year is calculated with: see rules.ts. */
export type Rules = 'closest' | 'text'
/** A house with its weather, as the worker takes them. */
export interface WorkerInput {
  house: Declared
  shell: boolean
  weather: { thBC: ClimateCsv & { bbioOnly?: boolean }; thD?: ClimateCsv; rules: Rules }
  missing?: undefined
}
/** What the worker needs, or a sentence that says which file is missing. */
export type Request = WorkerInput | { missing: string; house?: undefined; shell?: undefined; weather?: undefined }

/** What the page asks of the worker: a year with its hours, one day of those, or the figures of a year alone, all of them or `fig`. */
export type Order =
  | ({ type: 'run'; run: number; house: Declared } & WorkerInput['weather'])
  | { type: 'day'; run: number; day: number; part?: Part | undefined }
  | ({
      type: 'probe'
      house: Declared
      fig?: Figure | undefined
      parts?: boolean | undefined
    } & WorkerInput['weather'])
  /** Several houses for the fast calculation. Its engine comes with the first of these orders. */
  | {
      type: 'quick'
      engine?: Uint8Array<ArrayBuffer> | undefined
      list: readonly (({ house: Declared } & WorkerInput['weather']) | undefined)[]
    }
  /** The weather of a house that has its year: its first change then does not wait for it. Nothing is answered. */
  | ({ type: 'weather'; house: Declared } & WorkerInput['weather'])
  /** The text or the bytes of a gbXML file, to be read. */
  | { type: 'shape'; source: string | Uint8Array }
/**
 * A step of the calculation. One figure can take several years in a row, which are one to the page: `hour` is where the year
 * under way is.
 */
export type YearStep = Progress & { hour?: number }
/** What the worker answers. `run` is that of the order. */
export type Answer = { run?: number | undefined } & (
  | ({ type: 'progress' } & YearStep)
  /** Bbio or DH, while the rest of the year is still being calculated. */
  | { type: 'early'; figures: Figures }
  | { type: 'result'; shell: boolean; report: AnnualReport; curves: Curves; parts?: Run['parts'] }
  | { type: 'day'; day: number; part?: Part | undefined; rows: HourRecord[] }
  | { type: 'probe'; figures: Figures }
  /** The shape in a gbXML file, or why it was refused. */
  | { type: 'shape'; reading: GbxmlReading }
  /** For each house the figures that the fast calculation knows, or nothing at all where it cannot run. */
  | { type: 'quick'; found: readonly (Quick | undefined)[] | undefined }
  | { type: 'error'; message: string }
)

// ---- What is on screen
/** The year, three days or one hour. */
export type Near = 0 | 1 | 2
/** Some whole legal days, 0 to 364, both included. When `last` comes before `first` they go over the end of the year. */
export interface Range {
  first: number
  last: number
}
/** The part of the year in the picture: a name, a month from 0, or days chosen freely. */
export type Period = 'year' | 'winter' | 'summer' | number | Range
export type Sheet =
  '' | 'glossary' | 'origin' | 'open' | 'which' | 'paste' | 'save' | 'json' | 'study' | 'weather' | 'house' | 'own'
export interface View {
  fig: Figure
  near: Near
  side: 'before' | 'after'
  period: Period
  hour: number | undefined
  /** The figure in which this hour was last looked at. */
  hourOf: Figure | undefined
  /** The band shows the difference with the house before. */
  delta: boolean
  /** The series drawn over the same year, one band each. The empty key is the figure itself. */
  layers: readonly string[]
  /** The setting that is open beside the picture. */
  panel: Setting | ''
  /** The figure on screen as its picture, or as the calculation behind it. Or what each change does to all three. */
  view: 'image' | 'week' | 'calc' | 'changes'
  /** The questions about the visitor's house stand in the place of the picture. */
  describing: boolean
  /** Its plan is drawn, in the place of those questions. */
  drawing: boolean
  /** The house and its variants stand side by side, in the place of the picture. */
  comparing: boolean
  /** The part of a building in parts whose summer is shown. Without a choice of the visitor the page takes one. */
  part: Part | undefined
  sheet: Sheet
}
/** What the visitor supplied, which the file of a study does not hold. */
export interface Supplied {
  /** The control of its automatic shutters. */
  settings?: RseeAutomaticProtection | undefined
  /** The date of its permit, as YYYY-MM-DD. */
  permit?: string | undefined
}
/** The equipment of a study, as far as the library reads it. */
/** What the import says of a study, and what the page says of the other buildings on its plant. */
export type EquipmentNote = Omit<RseeEnergyNote, 'code'> & {
  code:
    | RseeEnergyNote['code']
    | RseeOfficeCode
    | 'OTHER_BUILDING'
    | 'BUILDINGS_ON_ONE_PLANT'
    | 'PLANT_OF_SEVERAL_USES'
    | 'OFFICES'
    | 'BBIO_ALONE'
    | 'USE_WITHOUT_CEP'
    | 'OFFICE_GLAZED_SPACE'
    | RseePartsCode
    | RseeUsesCode
    | 'OTHER_USE'
  /** Of `OTHER_USE`: which use, and what stands in the way of its Cep. */
  use?: RseeBuildingUse
  notes?: readonly EquipmentNote[]
}
export interface StudyEquipment {
  /** The envelope with what DH needs, or with what DH and Cep need. Nothing when neither can be calculated. */
  declaration?: StudyDeclaration | BioclimaticDeclaration | undefined
  /** Why there is no DH, and why there is no Cep. Empty for a figure that can be calculated. */
  blocked: { dh: readonly EquipmentNote[]; cep: readonly EquipmentNote[] }
  /** Why there is no Cep by the text, where the rules close to official results give one. */
  byText?: readonly EquipmentNote[]
  mapped: readonly EquipmentNote[]
  approximated: readonly EquipmentNote[]
  /** Every building on its plant, where that serves others too. `declaration` then has what DH needs, and Cep comes from here. */
  onePlant?: OnePlant | undefined
  /** The machines that the file describes for this house, whether they are calculated or not. */
  machines: readonly Machine[]
  /** Whether the file gives a date of the permit. */
  dated: boolean
}
/** What makes heat in a study, by the names of its file. */
export type Machine =
  | 'joule'
  | 'stove'
  | 'combustion'
  | 'network'
  | 'pump'
  | 'pump-air'
  | 'pump-both'
  | 'water-joule'
  | 'water-combustion'
  | 'water-network'
  | 'water-outdoor'
  | 'water-extract'
  | 'water-pump'
  | 'solar'
/**
 * An RSEE study as it was opened. `text` is the file: it stays in memory and is not found again after a reload.
 * `json` is the declaration that is calculated, which carries no trace of the results written in the file.
 */
export interface OpenedStudy extends Supplied {
  text: string | undefined
  buildings: readonly RseeBuilding[]
  position: number
  /** The envelope alone, with its report. Where a building has homes and offices it is that of one of them: see uses.ts. */
  last: RseeImport
  /** What was read of its equipment. A house kept by an earlier version of the page has none of it. */
  equipment?: StudyEquipment | undefined
  /** Each part of a building in parts, as a building of its own. `equipment` then says what holds for all together. */
  parts?: readonly { last: RseeImport; equipment: StudyEquipment }[] | undefined
  /** What the groups of a zone have together: see parts.ts. */
  together?: InParts['together']
  zones?: InParts['zones']
  json: string
  /** What the visitor supplied for the houses of this file, also when this one has no use for it. */
  answer?: Supplied | undefined
  /** What the step has already said or asked of the houses of this file: see `topicsOf`. */
  told?: readonly string[] | undefined
  /** The study that the page writes itself, to be tried without a file. */
  example?: boolean | undefined
}
/** The settings of a house and the weather files they go with. */
export interface Base {
  inputs: Inputs
  files: WeatherFiles
}
/** A house at one moment, with its year when that is calculated. */
export interface Version extends Base {
  run?: Run | undefined
}
/** A variant of a house: only what it changes, see variants.ts. */
export interface Variant {
  id: number
  /** The name that the visitor gave it. Without one it is called after what it changes. */
  given?: string | undefined
  set: Patch
  /** Of a described house, the answers that differ. Null takes an answer away. */
  own?:
    | ({ [Key in keyof Own]?: Own[Key] | null } & {
        /** The kinds of glazing that differ, as text. See `planDifference` in panes.ts. */
        panes?: Partial<Record<PaneKey, string | null>>
      })
    | undefined
  /** Weather files of its own. They are never written down. */
  files?: WeatherFiles | undefined
}
/** Where a house comes from. The visitor's own one is always there. */
export type Origin = 'own' | 'offices' | 'described' | 'study' | 'saved' | 'declaration' | 'link'
/** One of the open houses, as it was when another one took the screen. */
export interface House extends Version {
  id: number
  origin: Origin
  /** The name of its file. The visitor's own house has none. */
  name: string
  /** What was opened: the same content is not opened twice. */
  content: string
  study?: OpenedStudy | undefined
  /** What was read of a Sweet Home 3D or gbXML file, with the answers to what it does not say. */
  brief?: Brief | undefined
  /** What it is compared with: the house before its changes, or before the change on trial. */
  start?: Version | undefined
  /** The change on trial when the other house took the screen. */
  trial?: Trial | undefined
  variants?: readonly Variant[] | undefined
  /** The variant that is on screen. `start` is then the house itself. */
  variant?: number | undefined
  /** The part that was on screen of a building in parts. */
  part?: Part | undefined
  /** When it was last on screen, for the order of the list. */
  used?: number | undefined
  /** The name that the visitor gave it. */
  given?: string | undefined
  /** Tells the described houses without a name apart: the second one is 2. */
  nth?: number | undefined
  /** Marks of what was opened and of what was last saved to a file: beyond them there is something to lose. */
  opened?: string | undefined
  saved?: string | undefined
  /** The form of a new house was opened and nothing was answered yet: it is not kept, and goes when it is left. */
  blank?: boolean | undefined
}
/** A house that was taken off the list, for as long as it can be put back. */
export interface Removed {
  house: House
  when: number
}
/** What one step did to one house. Without `before` the house was made, without `after` it went. */
export interface Turned {
  id: number
  before: House | undefined
  after: House | undefined
}
/** One thing that was done to the houses, see history.ts. */
export interface Step {
  houses: Turned[]
  /** The house on screen before it, and after it. */
  from: number
  to: number
  at: number
}
/** Said in a corner of the page, with a way back. */
export type Told = (
  | { what: 'restored' | 'undone' | 'redone' | 'taken' | 'elsewhere' | 'full' }
  | { what: 'varied'; words: string }
  | { what: 'removed'; house: House }
) & {
  /** The step that it is about, as soon as there is one. */
  step?: Step
}
/**
 * A change that the visitor tries: `setting` goes from the house `from` to `to`. It is on screen while they decide, and the
 * house `from` is what it is compared with and what comes back when they cancel. `earlier` is what that house was compared
 * with itself: every change since then counts again once this one is kept.
 */
export interface Trial {
  setting: Setting
  stage: 'run' | 'done'
  from: Inputs
  to: Inputs
  earlier: Version | undefined
  /** The variant began with this change. */
  first?: boolean
}
export interface State extends View, Version {
  start: Version | undefined
  busy: boolean
  progress: number
  /** How much of the calculation of each figure is done, from 0 to 1. Without equipment there is only Bbio. */
  done: Partial<Record<Figure, number>>
  /** The figure that is being calculated, and the month of its year, from 0. Not there before the first day. */
  doing: { fig: Figure; month: number } | undefined
  error: string
  notice: string
  /** A part of the page did not come: over the line, or because the site has changed since. */
  unloaded: { words: string; gone: boolean } | undefined
  warning: string
  trial: Trial | undefined
  variants: readonly Variant[] | undefined
  variant: number | undefined
  /** A variant that is looked at and cannot be calculated any more: the house itself is what the settings are of. */
  broken: number | undefined
  /** The variant that comes back when the house has been corrected. */
  away: number | undefined
  /** A question about the house is answered beside the picture: the choice is no change to try. */
  asking: boolean
  /** The example (0) and the houses of the visitor. `house` is the one on screen. */
  houses: House[]
  house: number
  told: Told | undefined
  /** Taken off the list not long ago, the last one first. */
  removed: readonly Removed[]
  /** What the browser could not write down: a reload would lose it, or only closing the tab. */
  unkept: '' | 'tab' | 'all'
  /** The houses that are in no file and that the browser does not keep. */
  unsafe: readonly number[]
}
