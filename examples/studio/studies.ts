// A study records settings and what was on screen, never results or weather files.
import { colourKeys, colours } from './colours.ts'
import { L, language, type Language } from './i18n.ts'
import { declare, defaults, houses } from './model.ts'
import { packages } from './packages.ts'
import { equipmentKeys, equipmentValues, refusal, sizes } from './equipment.ts'
import { labels } from './changes.ts'
import { junctionName } from './junction-names.ts'
import { numberSettings, rangeOf } from './ranges.ts'
import { checkDate, checkKeys, checkNumber, checkWord, ofVariant, unknown, WrongSetting } from './wrong-setting.ts'
import { zones, climates } from './weather.ts'
import { paneKeys, paneText, readPane } from './panes.ts'
import type { PaneKey } from './plan-house.ts'
import { decisions, read, write } from './own.ts'
import { wallSides } from './wall-side.ts'
import { partHere, state } from './store.ts'
import { isInParts } from './parts.ts'
import { isDrawn } from './time.ts'
import { isRange, lengthOf } from './tools.ts'
import { isOfficeKey, officeKeys, officeValues, usualOffices } from './office-house.ts'
import { isDeclaration, isDescribed, isOffices } from './house-kind.ts'
import { applied, differenceOf, firstOf, fitted, settled } from './variants.ts'
import { isKind, psiRange, readPsi, writePsi } from './psi.ts'
import type { Junction } from './psi.ts'
import type { Figure, Inputs, Near, Part, Patch, Period, Setting, State, Variant } from './types.ts'

const format = 'atelier-thbce/2',
  oldFormat = 'atelier-thbce/1'
export interface Study {
  format: typeof format
  current: Inputs
  /** The house it is compared with. */
  reference: Inputs | null
  figure: Figure
  near: Near
  hour: number | null
  /** A season, a month, or days chosen freely. The whole year is not written, so that such a study stays readable by an earlier page. */
  period?: Exclude<Period, 'year'>
  language: Language
  /**
   * The variants of the house, each with only what it changes. Written when there is one. The house itself is then
   * `reference`, or `current` where nothing else is on screen.
   */
  variants?: WrittenVariant[]
  /** Which of them is `current`, from 0. */
  variant?: number
  /** Of a building in parts: the part whose summer is on screen. */
  part?: Part | undefined
}
export type WrittenVariant = Omit<Variant, 'id' | 'files'>
const figures: Figure[] = ['bbio', 'dh', 'cep']
// The views of the first format, as the figure and the distance that show the same thing now.
const oldViews: Record<string, [Figure, Near]> = {
  balance: ['bbio', 0],
  house: ['bbio', 0],
  year: ['bbio', 0],
  compare: ['bbio', 0],
  hour: ['bbio', 2],
  summer: ['dh', 0],
  energy: ['cep', 0]
}
/** The declaration of a large building of flats takes several MiB. */
export const maxBytes = 20 * 1024 * 1024
const prefix = '#study='
const controls: Setting[] = [
  'example',
  ...equipmentKeys,
  'shutters',
  'wallSide',
  'wallColour',
  'roofColour',
  'climate',
  'zone',
  'future',
  'filing',
  'psi',
  ...numberSettings.filter(key => !isOfficeKey(key))
]
/** Of offices a file has these and no others. That of a house says nothing of offices, so that an older page opens it. */
const ofOffices: Setting[] = ['example', 'climate', 'zone', 'future', ...officeKeys]
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- from a file or a link: nothing is known of it yet
function separate({ system, ...input }: any) {
  const name = system === 'shutters' && !Object.hasOwn(input, 'shutters') ? 'electric' : system
  // A package that is not known, or one beside the settings that took its place, stays and is refused.
  if (!Object.hasOwn(packages, name ?? '') || Object.hasOwn(input, 'heat'))
    return system === undefined ? input : { ...input, system }
  return { size: sizes[0], ...input, ...packages[name], turn: input.example === 'drawing' ? input.turn : 0 }
}
// Studies saved before the regional weather existed carry no zone and name the invented year.
// Older ones had one opening ratio for every window. Before shutters were a setting, two packages of the rectangular
// house brought them, and one of the two was electric panels with shutters. Before the equipment was set part by part,
// a package named all of it, the house had one size and only the L-shaped plan could turn.
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- from a file or a link: nothing is known of it yet
const modern = (input: any) =>
  input && typeof input === 'object' && !Array.isArray(input)
    ? {
        zone: 'H2b',
        future: 'now',
        side: input.open,
        // Before the side of the insulation was a setting, every described house had it inside.
        wallSide: 'inside',
        // Before the colours were settings every house had its own.
        wallColour: 'usual',
        roofColour: 'usual',
        fans: 'none',
        // Before these were settings every described house had them so.
        slab: 4.49,
        joint: 0.26,
        psi: '',
        ...(Object.hasOwn(input, 'shutters')
          ? {}
          : { shutters: input.example === 'rectangle' && ['typical', 'shutters'].includes(input.system) }),
        ...separate(input),
        climate: input.climate === 'synthetic' ? 'open' : input.climate
      }
    : input

function check(condition: unknown): asserts condition {
  if (!condition) throw new Error(L('Format ou réglage d’étude invalide.', 'Invalid study format or setting.'))
}

function exact(value: object, keys: string[]) {
  check(
    value &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      Object.keys(value).length === keys.length &&
      keys.every(key => Object.hasOwn(value, key))
  )
}

export const shareable = (input: Inputs) => !isDeclaration(input) && input.climate === 'open'

/** Every setting of a house can be what it is, or the reason says which one cannot, and what it can be. */
function checkValues(input: Record<string, unknown>, mine: boolean) {
  const names = labels(),
    words: Partial<Record<Setting, readonly unknown[]>> = {
      example: houses()
        .map(([key]) => key)
        .filter(key => key !== 'offices'),
      ...equipmentValues(),
      climate: ['open', 'csv'],
      zone: zones,
      future: climates,
      shutters: mine ? [true, false, 'motor', 'auto'] : [true, false],
      ...Object.fromEntries(colourKeys.map(key => [key, ['usual', ...colours]])),
      wallSide: mine ? wallSides : ['inside']
    }
  for (const [key, values] of Object.entries(words)) checkWord(names[key as Setting], key, input[key], values)
  for (const key of numberSettings.filter(key => !isOfficeKey(key)))
    checkNumber(names[key], key, input[key], rangeOf(key, input.example as Inputs['example']))
  checkDate(names.filing, 'filing', input.filing)
}
/** The ψ of the junctions, in the one way that the page writes them. */
function readJunctions(text: unknown, mine: boolean) {
  check(typeof text === 'string' && (mine || !text))
  const given = readPsi(text)
  for (const [kind, value] of Object.entries(given)) {
    if (!isKind(kind)) unknown(kind)
    checkNumber(junctionName(kind as Junction), kind, value, { min: psiRange[0], max: psiRange[1], unit: 'W/(m·K)' })
  }
  return writePsi(given)
}
/** What does not go together is said by the equipment, in words. */
function checkTogether(input: Inputs) {
  const why = ['shell', 'custom'].includes(input.example) ? undefined : refusal(input)
  if (why) throw new WrongSetting(why)
}
/** Offices that were saved or sent. What only a house has is as on every page. */
function readOffices(saved: Record<string, unknown>, fromLink: boolean): Inputs {
  const names = labels(),
    words = { climate: ['open', 'csv'], zone: zones, future: climates, ...officeValues }
  checkKeys(saved, ofOffices, key => names[key as Setting] ?? key)
  for (const [key, values] of Object.entries(words)) checkWord(names[key as Setting], key, saved[key], values)
  const inputs = { ...defaults, ...saved } as Inputs
  check(!fromLink || shareable(inputs))
  return inputs
}
function readControls(saved: unknown, fromLink: boolean): Inputs {
  if (isOffices(saved as Inputs)) return readOffices(saved as Record<string, unknown>, fromLink)
  const input = modern(saved)
  const custom = isDeclaration(input)
  const mine = isDescribed(input)
  check(input && typeof input === 'object' && !Array.isArray(input))
  checkKeys(input, [...controls, ...(custom ? ['json'] : mine ? ['own'] : [])], key => labels()[key as Setting] ?? key)
  check(!fromLink || shareable(input))
  checkValues(input, mine)
  input.psi = readJunctions(input.psi, mine)
  checkTogether(input)
  if (custom) check(typeof input.json === 'string')
  if (mine) {
    check(typeof input.own === 'string' && input.own.length < 4096)
    const own = read(input.own)
    // Of the example every value is given, also one that was no setting yet when it was saved.
    input.own = write(own.example ? { ...own, decided: [...decisions] } : own)
  }
  // An old custom editor buffer must never follow a generated example.
  const inputs = { ...usualOffices, json: '', own: '', ...input }
  declare(inputs)
  return inputs
}

const months = new Array(12).fill(0)
/** Whether a part of the year can be shown as the study says: days chosen freely also over their hours. */
function placed({ near, hour, period }: { near: Near; hour: number | null; period: unknown }) {
  if (!isRange(period)) return near === 0 && (['winter', 'summer', ...months.keys()] as unknown[]).includes(period)
  exact(period, ['first', 'last'])
  return (
    [period.first, period.last].every(day => Number.isInteger(day) && day >= 0 && day < 365) &&
    lengthOf(period) < 365 &&
    (near === 0 || (hour !== null && isDrawn({ near, hour, period })))
  )
}
/** The part of the year on screen, when the hour does not say it all. */
function periodOf({
  near,
  hour,
  period = 'year'
}: Pick<State, 'near' | 'hour'> & { period?: Period }): Pick<Study, 'period'> {
  return period === 'year' || (near && !isDrawn({ near, hour, period })) ? {} : { period }
}
const inYear = (hour: unknown) => Number.isInteger(hour) && (hour as number) >= 0 && (hour as number) < 8760

const isName = (name: unknown) => typeof name === 'string' && name.length > 0 && name.length <= 60
/** The settings of a house as a file has them: without the text of what it is not. */
function plainly(input: Inputs) {
  if (isOffices(input)) return Object.fromEntries(ofOffices.map(key => [key, input[key]])) as unknown as Inputs
  // A house with the usual junctions, or insulated inside, is written as before there was a choice, and an older page opens it.
  const written = controls.filter(
      key => (key !== 'psi' || input.psi) && (key !== 'wallSide' || input.wallSide !== 'inside')
    ),
    values = Object.fromEntries(written.map(key => [key, input[key]])) as unknown as Inputs
  if (isDeclaration(input)) values.json = input.json
  if (isDescribed(input)) values.own = input.own
  return values
}
/** A variant as it is written: checked as the house that it makes of this one. */
function readVariant(value: unknown, house: Inputs, fromLink: boolean): WrittenVariant {
  const has = (key: string) => Object.hasOwn(Object(value), key),
    keys = ['given', 'own'].filter(has)
  exact(value as object, ['set', ...keys])
  const { given, set, own } = value as WrittenVariant
  check(!keys.includes('given') || isName(given))
  check(set && typeof set === 'object' && Object.keys(set).every(key => Object.hasOwn(house, key)))
  check(!keys.includes('own') || (own && typeof own === 'object' && isDescribed(house)))
  if (own?.panes !== undefined) checkPanes(own.panes)
  const name = given === undefined ? {} : { given }
  // The house can have changed since, so that this one does not go with it any more. It is kept, and says so.
  if (fitted({ inputs: house, files: {} }, { id: 0, set, own }).why) {
    checkLoose(set, house)
    return { ...name, set, ...(own ? { own } : {}) }
  }
  return { ...name, ...differenceOf(house, readControls(plainly(applied(house, { set, own })), fromLink)) }
}
/** The kinds of glazing that a variant has otherwise, each as a plan writes it, or `null` for one that it has not. */
function checkPanes(panes: unknown) {
  check(panes && typeof panes === 'object')
  for (const [key, text] of Object.entries(panes)) {
    check(paneKeys.includes(key as PaneKey) && (text === null || typeof text === 'string'))
    if (text === null) continue
    const pane = readPane(key as PaneKey, text as string)
    check(pane && paneText(pane) === text)
  }
}
/** Of a variant that makes no house nothing can be calculated. Its values are at least of their kind. */
const checkLoose = (set: Patch, house: Inputs) =>
  check(
    (Object.keys(set) as Setting[]).every(
      key => ['string', 'number', 'boolean'].includes(typeof set[key]) && house[key] !== undefined
    )
  )
function readVariants(value: Study, house: Inputs, fromLink: boolean): Pick<Study, 'variants' | 'variant'> {
  if (!Object.hasOwn(value, 'variants')) {
    check(!Object.hasOwn(value, 'variant'))
    return {}
  }
  const { variants, variant } = value
  check(Array.isArray(variants) && variants.length > 0 && variants.length <= 30)
  check(!Object.hasOwn(value, 'variant') || (Number.isInteger(variant) && variant! >= 0 && variant! < variants.length))
  return {
    variants: variants.map((item, i) => ofVariant(i + 1, () => readVariant(item, house, fromLink))),
    ...(variant === undefined ? {} : { variant })
  }
}

/** How many parts its building has. */
function partsIn(inputs: Inputs) {
  const house: unknown = declare(inputs)
  return isInParts(house) ? house.parts.length : 1
}
/** A saved study, checked. The first format is still read: its values are kept, its view becomes the nearest one. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- from a file or a link: this is where it is checked
export function readStudy(value: any, fromLink: boolean): Study {
  let place: Pick<Study, 'figure' | 'near' | 'hour' | 'period' | 'part'>
  if (value?.format === oldFormat) {
    exact(value, ['format', 'current', 'reference', 'view', 'hour', 'language', 'level'])
    check(Object.hasOwn(oldViews, value.view) && [1, 2, 3].includes(value.level) && inYear(value.hour))
    const [figure, near] = oldViews[value.view as string]
    place = { figure, near, hour: near ? value.hour : null }
  } else {
    const has = (key: string) => (value && Object.hasOwn(value, key) ? [key] : []),
      period = has('period'),
      part = has('part')
    exact(value, [
      ...['format', 'current', 'reference', 'figure', 'near', 'hour', 'language'],
      ...[...period, ...part, ...has('variants'), ...has('variant')]
    ])
    check(
      value.format === format &&
        figures.includes(value.figure) &&
        [0, 1, 2].includes(value.near) &&
        (value.hour === null || inYear(value.hour)) &&
        (!part.length || (Number.isSafeInteger(value.part) && value.part >= 0)) &&
        (!period.length || placed(value as { near: Near; hour: number | null; period: unknown }))
    )
    place = {
      figure: value.figure,
      near: value.near,
      hour: value.hour,
      ...(period.length ? { period: value.period } : {}),
      ...(part.length ? { part: value.part } : {})
    }
  }
  check(['fr', 'en'].includes(value.language))
  const current = readControls(value.current, fromLink),
    reference = value.reference === null ? null : readControls(value.reference, fromLink)
  if (place.part) check(place.part < partsIn(current))
  return {
    format,
    current,
    reference,
    ...place,
    language: value.language,
    ...readVariants(value, reference ?? current, fromLink)
  }
}

const writtenVariants = ({
  variants = [],
  variant
}: Partial<Pick<State, 'variants' | 'variant'>>): Pick<Study, 'variants' | 'variant'> => {
  if (!variants.length) return {}
  const at = variants.findIndex(({ id }) => id === variant)
  return {
    variants: variants.map(({ given, set, own }) => ({ ...(given ? { given } : {}), set, ...(own ? { own } : {}) })),
    ...(at < 0 ? {} : { variant: at })
  }
}
/** The house on screen, with its variants as they are now. */
const presentHouse = () => ({
  ...state,
  start: state.variants?.length ? firstOf(state) : state.start,
  // Without its study the page could not find again which part it had taken.
  part: isInParts(declare(state.inputs)) ? partHere() : undefined,
  variants: settled(state).variants
})
export function snapshot(
  forLink: boolean,
  session: Pick<State, 'inputs' | 'start' | 'fig' | 'near' | 'hour'> &
    Partial<Pick<State, 'variants' | 'variant' | 'part'>> & { period?: Period } = presentHouse()
): Study {
  const study: Study = {
    format,
    current: plainly(session.inputs),
    reference: session.start ? plainly(session.start.inputs) : null,
    figure: session.fig,
    near: session.near,
    hour: session.hour ?? null,
    ...periodOf(session),
    ...(session.part === undefined ? {} : { part: session.part }),
    language: language(),
    ...writtenVariants(session)
  }
  readStudy(study, forLink)
  return study
}
/** The house on screen as the text of a file, which `recognise` can open again. */
export function fileText() {
  const text = JSON.stringify(snapshot(false), null, 2)
  if (text.length > maxBytes) throw new Error(L('La taille maximale est de 20 Mio.', 'The size limit is 20 MiB.'))
  return text
}
/** Longer addresses are cut by some programs on the way. */
const longestLink = 8192
export function linkOf() {
  const link = prefix + encodeURIComponent(JSON.stringify(snapshot(true)))
  if (link.length > longestLink)
    throw new Error(
      L(
        'Cette maison et ses variantes sont trop longues pour un lien. Enregistrez plutôt un fichier.',
        'This house and its variants are too long for a link. Save a file instead.'
      )
    )
  return link
}
/** The study an address carries, undefined when it carries none. Throws when it cannot be read. */
export function readLink(hash: string) {
  if (!hash.startsWith(prefix)) return undefined
  check(hash.length <= longestLink)
  return readStudy(JSON.parse(decodeURIComponent(hash.slice(prefix.length))), true)
}
