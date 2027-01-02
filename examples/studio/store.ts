// One place for the state of the page: the house, its calculated year, the house it is compared with, and what is
// on screen. The year itself is calculated in worker.ts. Everything on screen is drawn from here after each change.
import { example, isExample } from './example-house.ts'
import { defaults } from './model.ts'
import { changesBetween } from './changes.ts'
import type { Change } from './changes.ts'
import { withGlass } from './glazing.ts'
import { plain } from './messages.ts'
import { decide, decisions } from './own.ts'
import type { Decision } from './own.ts'
import { mains } from './figures.ts'
import { signature } from './options.ts'
import { NotLoaded, savesData } from './pieces.ts'
import { canBeQuick } from './quick.ts'
import { again, dismiss, hurry, knownFor, lookWith, quickFor } from './results.ts'
import { keepRules, rules } from './rules.ts'
import { firstOfStudy, highest, yearOfPart } from './parts.ts'
import { firstOf, isChanged, mostVariants, newId } from './variants.ts'
import { awaited, compute, fetchDay, halt, listen, recall, recordAt, request } from './worker.ts'
import type { Part } from './worker.ts'
import { isDescribed, isOffices } from './house-kind.ts'
import { buildingWords, holdsNoHomes } from './offices.ts'
import type {
  Base,
  House,
  Inputs,
  Patch,
  Run,
  Setting,
  State,
  Part as BuildingPart,
  Trial,
  Version,
  View,
  Rules,
  WeatherFiles,
  Figure,
  Figures
} from './types.ts'

/** What is on screen: the figure, how close, which period or hour, and what lies open beside it. */
export const opening: Readonly<View> = Object.freeze({
  fig: 'bbio',
  near: 0,
  side: 'after',
  period: 'year',
  hour: undefined,
  hourOf: undefined,
  delta: false,
  layers: [''],
  panel: '',
  view: 'image',
  describing: false,
  drawing: false,
  comparing: false,
  part: undefined,
  sheet: ''
})
/** The house of the first visit: an example, to change at will. */
export const firstHouse = (): House => ({
  id: 0,
  origin: 'own',
  name: '',
  content: '',
  inputs: { ...example },
  files: {}
})
export const state: State = {
  ...opening,
  inputs: { ...example },
  files: {},
  /** The calculated year on screen, and the house it is compared with. */
  run: undefined,
  start: undefined,
  busy: false,
  progress: 0,
  done: {},
  doing: undefined,
  error: '',
  notice: '',
  unloaded: undefined,
  warning: '',
  trial: undefined,
  variants: undefined,
  variant: undefined,
  broken: undefined,
  away: undefined,
  asking: false,
  houses: [firstHouse()],
  house: 0,
  told: undefined,
  removed: [],
  unkept: '',
  unsafe: []
}

/** What the page tells its parts, and what goes with it. */
type Signal = 'hand' | 'draw' | 'figure' | 'progress' | 'day' | 'figures' | 'hour' | 'language'
const listeners = new Map<Signal, Set<(detail?: unknown) => void>>()
export function on(event: Signal, listener: () => void) {
  if (!listeners.has(event)) listeners.set(event, new Set())
  listeners.get(event)!.add(listener)
}
export function emit(event: Signal, detail?: unknown) {
  for (const listener of listeners.get(event) ?? []) listener(detail)
}
export const draw = () => emit('draw')

/** The year of the house that this one is compared with, once both are there. */
export const yearBefore = () => (state.run ? state.start?.run : undefined)
/** The part of a building in parts whose summer is shown. */
export function partHere(): BuildingPart {
  if (state.part !== undefined) return state.part
  const study = state.houses.find(({ id }) => id === state.house)?.study,
    run = yearBefore() ?? state.run
  return (
    (study?.parts && study.json === state.inputs.json ? firstOfStudy(study) : undefined) ??
    highest(run?.parts?.map(part => valueOf(part?.report.dh))) ??
    0
  )
}
const valueOf = (measure: { status: string; value?: number } | undefined) => measure?.value
/** A year as the figure on screen takes it: the DH of a building in parts is that of the part that is shown. */
export const forFigure = <Year extends Run | undefined>(run: Year) =>
  (run?.parts && state.fig === 'dh' ? yearOfPart(run, partHere()) : run) as Year
/** The house whose picture is shown, and the one it is compared with. */
export const shown = () => forFigure((state.side === 'before' ? yearBefore() : undefined) ?? state.run)
export const reference = () =>
  state.side === 'before' || yearBefore() === state.run ? undefined : forFigure(yearBefore())
// What is listed beside the picture is of the same part. The table of the variants has the highest DH.
lookWith(figures =>
  figures?.dhOf && state.fig === 'dh' && !state.comparing
    ? ({ ...figures, values: { ...figures.values, dh: figures.dhOf[partHere()] } } as Figures)
    : figures
)
/**
 * The figures of the next house, when they are known before its year is calculated again: the tabs show them while the
 * picture is still that of the house before. With `fig` it is enough that this one is known: Bbio comes first, then DH.
 */
export function ahead(fig?: Figure) {
  if (!state.busy || !state.run) return
  const figures = knownFor(state.inputs, state.files, fig)
  return figures?.values[fig ?? 'bbio'] === undefined ? undefined : figures
}
/** A figure that the library is still calculating for the house on screen. */
export const waits = (fig: Figure) =>
  state.busy &&
  state.broken === undefined &&
  state.done[fig] !== undefined &&
  knownFor(state.inputs, state.files, fig)?.values[fig] === undefined
/** What the fast calculation says of it meanwhile. It is an estimate, and is only shown as one: see head.ts. */
export const estimateOf = (fig: Figure) => quickFor(state.inputs, state.files, fig)
/** The year never waits for the estimate. Without it the tab shows how far the year is, and no number. */
function estimate() {
  const { inputs, files } = state
  if (savesData() || !mains.some(waits) || !canBeQuick(signature(inputs, files))) return
  hurry('house', [{ inputs, files }], request, () => emit('hand'))
}
/** The house that a figure on screen belongs to. With `fig` this one alone: a tab can be ahead of the others. */
export const houseOf = (fig?: Figure): Base => (ahead(fig) ? state : (shown() ?? state))
export const changes = () => {
  const from = yearBefore()
  return from ? changesBetween(from.inputs, state.inputs) : []
}
/** Every change since the starting house, the one just made included. */
export function allChanges() {
  const start = firstOf(state)
  return start ? changesBetween(start.inputs, state.inputs) : []
}
/** Whether other changes came before the one just made. */
export const hasEarlier = () => {
  const { trial } = state
  return Boolean(trial?.earlier && changesBetween(trial.earlier.inputs, trial.from).length)
}

// ---- The year of the house on screen
/** The year being calculated is that of the house to compare with. The one on screen comes after it. */
let underway = false
listen({
  progress(share, done, doing) {
    // The house to compare with can have more figures than the one on screen.
    const own = Object.entries(state.done).map(([fig, before]) => [fig, done[fig as Figure] ?? before])
    Object.assign(state, { progress: share, done: Object.fromEntries(own), doing })
    emit('progress')
  },
  early() {
    emit('hand')
    emit('figures')
    emit('progress')
  },
  failed(message, error) {
    state.busy = underway = false
    const unloaded = error instanceof NotLoaded
    state.unloaded = unloaded ? { words: message, gone: error.gone } : undefined
    state.error = unloaded ? message : plain(message, state.inputs.climate === 'csv', buildingWords(state.inputs))
    // The page says it and offers the way back: there is nothing to answer.
    keepTrial()
    draw()
  },
  missing(words) {
    state.busy = underway = false
    state.notice = words
    draw()
  },
  day: () => emit('day'),
  ready() {
    needDay()
    emit('day')
  }
})
/** Stops the calculation, for a house whose year is there. */
export function stop() {
  halt()
  underway = false
}
/** What is on screen is all calculated, and belongs to the house on screen. */
const complete = () => Boolean(ownYear() && (!state.start || inForce(state.start.run)))
function calculate({ inputs, files }: Base, then: (run: Run) => void, part?: Part) {
  state.error = state.notice = ''
  state.unloaded = undefined
  const known = recall(inputs)
  if (known) {
    halt()
    state.busy = false
    return then(known)
  }
  const progress = part ? part[0] / part[1] : 0
  const done = Object.fromEntries(awaited(state.inputs).map(fig => [fig, progress]))
  Object.assign(state, { busy: true, progress, done, doing: undefined })
  // The worker gets its order first: the page takes a while to draw.
  const asked = compute(inputs, files, then, part)
  estimate()
  draw()
  return asked
}

function land(run: Run) {
  const { start, trial } = state
  Object.assign(state, { busy: false, run })
  if (trial?.stage === 'run') state.trial = { ...trial, stage: 'done' }
  // Nothing to compare with: a house without its year, or the same one again.
  // A variant is always one of its house, also while it changes nothing.
  if (start && state.variant === undefined && (!start.run || (!trial && same(start, run)))) state.start = undefined
  if (!state.start) Object.assign(state, { side: 'after', delta: false })
  settle()
  // The workers waited for this year. Its weather came, so that of its variants is worth another try.
  again()
}
/** Things on screen that the new house does not have give way. */
function settle() {
  if (state.near && state.hour === undefined) emit('hour')
  needDay()
  draw()
}
export const differs = (a: Inputs, b: Inputs) =>
  (Object.keys({ ...a, ...b }) as Setting[]).some(key => a[key] !== b[key])
/** Weather files only make another house when they are used. */
const sameFiles = (a: Base, b: Base) => a.files === b.files || a.inputs.climate !== 'csv'
const same = (a: Base, b: Base) => sameFiles(a, b) && !changesBetween(a.inputs, b.inputs).length
/** A year with the rules that are chosen now. */
const inForce = (run: Run | undefined): run is Run => run?.rules === rules()
/** The year on screen, when it is that of the house on screen and not of the one before. */
export const ownYear = () => {
  const { run } = state
  return inForce(run) && !stale() && sameFiles(run, state) && !differs(run.inputs, state.inputs) ? run : undefined
}
/** The house on screen as it stands, to compare with or to come back to. */
const version = (): Version => ({ inputs: state.inputs, files: state.files, run: ownYear() })
/** Calculates what is missing: the year of the house to compare with, then that of the house on screen. */
function begin(second = false) {
  const { start } = state
  if (!start || inForce(start.run) || same(start, state)) return calculate(state, land, second ? [1, 2] : undefined)
  underway = true
  // A year in memory takes no time, so it is no part of the wait.
  const calculated = !recall(start.inputs)
  return calculate(
    start,
    run => {
      underway = false
      if (state.start && same(state.start, run)) state.start = { ...state.start, run }
      begin(calculated)
    },
    [0, 2]
  )
}
/** The other rules, for every year. What is on screen stays until the new year is there. */
export function setRules(value: Rules) {
  if (value === rules()) return
  halt()
  keepRules(value)
  if (state.start) state.start = { ...state.start, run: undefined }
  dismiss()
  begin()
}
/** Once more, or for the first time: whatever is not there yet. */
export const finish = () => (complete() ? settle() : begin())
// ---- A change: the house stays as it is, and what is changed is a variant of it
/** A study is what its author declared: it is looked at under another climate, and has no variants.
 * A declaration without homes has none either: only its climate can be set here. Described offices have them, like a house. */
export const canVary = () =>
  !state.houses.find(({ id }) => id === state.house)?.study && (isOffices(state.inputs) || !holdsNoHomes(state.inputs))
/** What is said now is about the house itself: it is being described, or a question about it was asked. */
export const isFact = () =>
  state.variant === undefined && canVary() && !isExample(state.inputs) && (state.describing || state.asking)
/** The first change makes a variant. False when the house has as many as it can have. */
function vary() {
  if (state.variant !== undefined || !canVary()) return true
  const { variants = [] } = state
  if (variants.length >= mostVariants) {
    state.told = { what: 'full' }
    return false
  }
  const id = newId()
  Object.assign(state, { variants: [...variants, { id, set: {} }], variant: id, broken: undefined })
  return true
}
/** Without a change left there is no variant: the house itself is on screen. One with a name stays, and so does a new one. */
export function dropEmpty() {
  const { variant, variants = [] } = state,
    first = firstOf(state)
  if (variant === undefined || variants.find(({ id }) => id === variant)?.given) return
  if (first && isChanged(first, state)) return
  Object.assign(state, {
    ...(first ? { inputs: first.inputs, files: first.files } : {}),
    variants: variants.filter(({ id }) => id !== variant),
    variant: undefined,
    start: undefined,
    trial: undefined,
    side: 'after',
    delta: false
  })
}
/** The house that the choices of a setting start from: the one before its trial, or the one on screen. */
export const startOf = (setting: Setting): Base => (state.trial?.setting === setting ? state.start! : state)
/** A house with one setting changed. On a described house a chosen value is a decided one: this is the only place where it is asked. */
export function changedBy(from: Inputs, setting: Setting, patch: Patch, own?: string): Inputs {
  const known =
    isDescribed(from) && decisions.includes(setting as Decision)
      ? { own: own ?? patch.own ?? decide(from.own, setting as Decision) }
      : {}
  return {
    ...from,
    ...patch,
    ...known,
    ...(patch.glass !== undefined && !patch.protectedU ? withGlass(from, patch.glass) : {})
  }
}
/** The house that `attempt` would make. */
export const wouldBe = (setting: Setting, patch: Patch) => changedBy(startOf(setting).inputs, setting, patch)
/**
 * Changes one setting. Another choice of the same one takes the place of the last. `own` is the description after it, where
 * the choice leaves a part of it open.
 */
export function attempt(setting: Setting, patch: Patch, own?: string) {
  const again = state.trial?.setting === setting,
    began = again && state.trial!.first
  if (again) bringBack()
  else keepTrial()
  const from = state.inputs,
    to = changedBy(from, setting, patch, own)
  if (isFact()) return replace(to, undefined, { files: state.files })
  if (!differs(from, to)) {
    if (again) dropEmpty()
    return finish()
  }
  const first = began || state.variant === undefined
  if (!vary()) return draw()
  if (!state.describing) hush()
  Object.assign(state, {
    trial: { setting, stage: 'run', from, to, earlier: state.start, first } satisfies Trial,
    start: version(),
    inputs: to,
    side: 'after',
    delta: false
  })
  // Back to what the house has: that is no change.
  dropEmpty()
  begin()
}
/** Puts the house back that this one is compared with, and draws nothing yet. */
function bringBack() {
  const { inputs, files, run } = state.start!
  stop()
  Object.assign(state, {
    inputs,
    files,
    // Its picture stays until there is a better one.
    run: run ?? state.run,
    start: state.trial?.earlier,
    trial: undefined,
    side: 'after',
    delta: false,
    busy: false,
    error: '',
    notice: '',
    unloaded: undefined
  })
}
/** The same year once more, where the first one failed and nothing else can be shown. */
export const retry = () => begin()
/** The weather for the figures beside the choices did not come. */
export function missed({ message, gone }: NotLoaded) {
  state.unloaded = { words: message, gone }
  draw()
}
/** Those figures once more. */
export function lookAgain() {
  state.unloaded = undefined
  again()
  draw()
}
/** The house as it was before the trial, with its earlier changes. */
export function giveBack() {
  if (!state.trial) return
  bringBack()
  dropEmpty()
  finish()
  again()
}
/** The change on trial joins the earlier ones. */
export function keepTrial() {
  state.start = firstOf(state)
  state.trial = undefined
}
/** The change just made needs no answer: it joins the others when the visitor goes on. */
export function goOn() {
  if (!state.trial) return
  keepTrial()
  // The house of the start was found again by a reload, without its year.
  if (!state.busy && !complete()) begin()
}
/** Takes one change back, whether it is the last one or an earlier one. */
export function takeBack({ key, back }: Change) {
  const { trial } = state,
    holds = (from: Inputs, to: Inputs) => changesBetween(from, to).some(item => item.key === key),
    isEarlier = trial?.earlier && holds(trial.earlier.inputs, trial.from)
  if (trial && !isEarlier && holds(trial.from, trial.to)) return giveBack()
  change(back)
}
/** Back to the starting house, whatever was changed since. */
export function restart() {
  keepTrial()
  undoAll()
}
/** The first year of the page. */
export const runNow = () => replace(state.inputs)

/** Another year for the house on screen. The house as it was stays as the one to compare with. */
function byHand(next: Partial<Base>, fact = isFact()) {
  keepTrial()
  state.side = 'after'
  if (fact) return replace(next.inputs ?? state.inputs, undefined, { files: next.files ?? state.files })
  if (!vary()) return draw()
  // A house that could not be calculated is nothing to compare with.
  if (!state.error && !state.notice) state.start ??= version()
  else if (!state.start?.run) state.start = undefined
  Object.assign(state, next)
  dropEmpty()
  if (!state.describing) hush()
  draw()
  if (!underway) begin()
}
/** A change that is made at once: one that is undone, a date, or the weather. */
export function change(patch: Patch) {
  const next = { ...state.inputs, ...patch }
  if (patch.glass !== undefined && patch.protectedU === undefined)
    Object.assign(next, withGlass(state.inputs, patch.glass))
  if ((Object.keys(next) as Setting[]).every(key => next[key] === state.inputs[key])) return
  byHand({ inputs: next }, isFact() || isGiven(patch))
}
/** The weather that it is calculated with and its permit are given for the house: they are nothing to try. */
const isGiven = (patch: Patch) => state.variant === undefined && canVary() && ('climate' in patch || 'filing' in patch)
/** The visitor's own weather files, for the house on screen. */
export const useFiles = (files: WeatherFiles) =>
  byHand({ inputs: { ...state.inputs, climate: 'csv' }, files }, state.variant === undefined && canVary())
/** Back to the house of the start: every change undone together. */
export function undoAll() {
  if (state.trial) return giveBack()
  if (!state.start) return
  bringBack()
  finish()
}
/** The present house becomes the one the next changes are compared with. */
export function fromHere() {
  // What is said of a variant is a change of that variant.
  if (state.variant !== undefined) return goOn()
  keepTrial()
  Object.assign(state, { start: undefined, side: 'after', delta: false })
  // The year that was to be compared with is not asked for any more.
  if (underway) {
    stop()
    return begin()
  }
  draw()
}

/** The weather files of the house put on screen, and those of the house it is compared with. */
interface OpenedFiles {
  files?: WeatherFiles
  fromFiles?: WeatherFiles
}
/** The house on screen gives way to another state of itself. `from` is compared with it. */
export function replace(inputs: Inputs, from?: Inputs, { files = {}, fromFiles = files }: OpenedFiles = {}) {
  Object.assign(state, {
    trial: undefined,
    inputs: { ...defaults, ...inputs },
    start: from && { inputs: { ...defaults, ...from }, files: fromFiles },
    side: 'after',
    delta: false,
    files
  })
  begin()
}
/**
 * An answer about a described house. The house it is compared with is the same one: the answer goes for both. An answer
 * about a variant is one more thing that it changes: the house stays as it is.
 */
export function describe(next: (inputs: Inputs) => Inputs) {
  keepTrial()
  const { inputs, files, start, variant } = state
  if (variant !== undefined)
    return replace(next(inputs), (start ?? state).inputs, { files, fromFiles: start?.files ?? files })
  replace(next(inputs), start && next(start.inputs), { files, fromFiles: start?.files ?? files })
}

const asksTime = ({ near, period, hour }: Partial<View>) =>
  near !== undefined || period !== undefined || hour !== undefined
/** Moves to another picture. The three calculations share the time on screen. */
export function go(patch: Partial<View> & { asking?: boolean }) {
  const other = patch.fig && patch.fig !== state.fig
  // A figure is asked for to see its picture, and the questions about a house take the same place.
  if ((patch.fig || patch.describing) && !patch.comparing) state.comparing = false
  if (patch.fig || patch.near !== undefined || patch.describing === false) hush()
  // A question is answered while its choices are open.
  if (patch.panel !== undefined && patch.asking === undefined) state.asking = false
  // A setting is that of the house.
  if (patch.panel) state.broken = undefined
  Object.assign(state, other ? { layers: [''] } : {}, patch.describing === false ? { drawing: false } : {}, patch)
  if (patch.hour !== undefined) state.hourOf = state.fig
  if (state.near && state.hour === undefined && state.run) emit('hour')
  // Another figure may not count the time on screen. A time that is asked for with it stays.
  if (other && !asksTime(patch)) emit('figure')
  needDay()
  draw()
}

// ---- The full record of one hour, fetched by day when something on screen asks for it.
let wanted = false
export const observation = (hour = state.hour) => recordAt(shown(), hour!)
function needDay() {
  const run = shown()
  if (wanted && state.hour !== undefined && run && !state.busy) fetchDay(run, Math.floor(state.hour / 24))
}
/** Whether the open details need the full record of the hour. */
export function wantRecord(value: boolean) {
  wanted = value
  if (value) needDay()
}
/** After a failed change: back to the house that is still on screen. */
export function backToYear() {
  const { run } = state
  if (!run) return
  Object.assign(state, { inputs: { ...run.inputs }, files: run.files, error: '', notice: '', busy: false })
  state.unloaded = undefined
  land(run)
}
/** The note in the corner closes. */
export function hush() {
  state.told = undefined
}
/** True while the picture does not belong to the settings beside it. */
export const stale = () => Boolean(state.run && (state.busy || state.error || state.notice))
