// One place for the state of the page: the house, its calculated year, the house it is compared with, and what is
// on screen. The year itself is calculated in worker.ts. Everything on screen is drawn from here after each change.
import { defaults } from './model.ts'
import { changesBetween } from './changes.ts'
import { withGlass } from './glazing.ts'
import { plain } from './messages.ts'
import { figuresFor, resume } from './results.ts'
import { compute, fetchDay, halt, listen, recall, recordAt } from './worker.ts'
import type { Part } from './worker.ts'
import type {
  Base,
  Guess,
  House,
  Inputs,
  Kept,
  Patch,
  Run,
  Setting,
  State,
  Trial,
  View,
  WeatherFiles
} from './types.ts'

/** What is on screen: the figure, how close, which period or hour, and what lies open beside it. */
export const opening: Readonly<View> = Object.freeze({
  fig: 'bbio',
  near: 0,
  side: 'after',
  period: 'year',
  hour: undefined,
  delta: false,
  layer: '',
  panel: '',
  sheet: ''
})
export const state: State = {
  ...opening,
  inputs: { ...defaults },
  files: {},
  /** The calculated year on screen, and the one it is compared with. */
  run: undefined,
  before: undefined,
  busy: false,
  progress: 0,
  phase: '',
  error: '',
  notice: '',
  warning: '',
  trial: undefined,
  houses: [{ id: 0, origin: 'own', name: '', content: '', inputs: { ...defaults }, files: {} }],
  house: 0,
  told: undefined
}

/** What the page tells its parts, and what goes with it. */
type Signal = 'draw' | 'progress' | 'day' | 'figures' | 'hour' | 'language'
const listeners = new Map<Signal, Set<(detail?: unknown) => void>>()
export function on(event: Signal, listener: () => void) {
  if (!listeners.has(event)) listeners.set(event, new Set())
  listeners.get(event)!.add(listener)
}
export function emit(event: Signal, detail?: unknown) {
  for (const listener of listeners.get(event) ?? []) listener(detail)
}
export const draw = () => emit('draw')

/** The house whose picture is shown, and the one it is compared with. */
export const shown = () => (state.side === 'before' && state.before ? state.before : state.run)
export const reference = () =>
  state.before && state.run && state.before !== state.run && state.side !== 'before' ? state.before : undefined
/**
 * The figures of the next house, when they are known before its year is calculated again: the tabs show them while the
 * picture is still that of the house before.
 */
export function ahead() {
  if (!state.busy || !state.run) return
  const figures = figuresFor(state.inputs, state.files)
  return figures?.values.bbio === undefined ? undefined : figures
}
export const changes = () => (state.before ? changesBetween(state.before.inputs, state.inputs) : [])

// ---- The year of the house on screen
/**
 * The house to compare with, while the house on screen has no year of its own yet. A house from outside is calculated
 * after it, and a change made meanwhile is still measured from it.
 */
let base: (Base & { run?: Run }) | undefined,
  /** The year being calculated is that of `base`. */
  underway = false
listen({
  progress(share, phase) {
    Object.assign(state, { progress: share, phase })
    emit('progress')
  },
  failed(message) {
    state.busy = underway = false
    state.error = plain(message, state.inputs.climate === 'csv')
    // The page says it and offers the way back: there is nothing to answer.
    if (state.trial) Object.assign(state, { before: state.trial.origin.before, trial: undefined })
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
function stop() {
  halt()
  base = undefined
  underway = false
}
function calculate({ inputs, files }: Base, then: (run: Run) => void, part?: Part) {
  state.error = state.notice = ''
  const known = recall(inputs)
  if (known) {
    halt()
    state.busy = false
    return then(known)
  }
  Object.assign(state, { busy: true, progress: part ? part[0] / part[1] : 0, phase: '' })
  draw()
  return compute(inputs, files, then, part)
}

function land(run: Run) {
  base = undefined
  state.busy = false
  state.run = run
  if (state.trial?.stage === 'run') state.trial = { ...state.trial, stage: 'done' }
  if (
    state.before &&
    !state.trial &&
    state.before.files === run.files &&
    !changesBetween(state.before.inputs, run.inputs).length
  )
    state.before = undefined
  if (!state.before) {
    state.side = 'after'
    state.delta = false
  }
  settle()
  // The workers waited for this year.
  resume()
}
/** Things on screen that the new house does not have give way. */
function settle() {
  if (state.near && state.hour === undefined) emit('hour')
  needDay()
  draw()
}
const launch = () => calculate(state, land)
const same = (a: Base, b: Base) => a.files === b.files && !changesBetween(a.inputs, b.inputs).length
/** The year of `base`, then that of the house on screen when it is another one. */
function begin() {
  const start = base!,
    then = (run: Run) => {
      underway = false
      start.run = run
      if (same(start, state)) return land(run)
      return calculate(
        state,
        after => {
          state.before = run
          land(after)
        },
        [1, 2]
      )
    }
  if (start.run) return then(start.run)
  underway = true
  return calculate(start, then, same(start, state) ? undefined : [0, 2])
}
// ---- A trial: one change to the house on screen, perhaps a guess, the year, then keep it or not
const snapshot = (): Kept => {
  const { inputs, files, run, before } = state
  // The year of another house is no year to come back to.
  return { inputs, files, run: base || stale() ? undefined : run, before }
}
const differs = (a: Inputs, b: Inputs) => (Object.keys({ ...a, ...b }) as Setting[]).some(key => a[key] !== b[key])
/** The house that the choices of a setting start from: the one before its trial, or the one on screen. */
export const startOf = (setting: Setting): Base =>
  state.trial?.setting === setting ? { inputs: state.trial.from, files: state.trial.origin.files } : state
/**
 * Tries a change of the house. Another choice of the same setting takes the place of the one on trial; a trial of
 * another setting stays, as any change does. With `guess` the visitor first says what they expect.
 */
export function attempt(setting: Setting, patch: Patch, guess = false) {
  const { trial } = state
  if (trial?.setting === setting) bringBack(trial)
  else keepTrial()
  const from = state.inputs,
    to = { ...from, ...patch, ...(patch.glass !== undefined && !patch.protectedU ? withGlass(from, patch.glass) : {}) }
  if (!differs(from, to)) {
    if (!state.run || base) return launchAgain()
    return settle()
  }
  if (state.told?.what === 'restored') state.told = undefined
  state.trial = { setting, stage: 'ask', from, to, origin: snapshot(), on: state.fig }
  if (guess) return draw()
  answer()
}
/** The guess starts the calculation. Without a guess the page only shows. */
export function answer(guess?: Guess) {
  const { trial } = state as { trial: Trial },
    { origin, from, to } = trial
  state.trial = { ...trial, stage: 'run', guess, on: state.fig }
  Object.assign(state, { inputs: to, side: 'after', delta: false })
  if (origin.run) {
    state.before = origin.run
    return launch()
  }
  // The house before has no year yet: it is calculated first, so that there is something to compare with.
  base = { inputs: from, files: origin.files }
  begin()
}
/** Puts the house back as it was before the trial, and draws nothing yet. */
function bringBack({ origin }: Trial) {
  stop()
  Object.assign(state, origin, {
    trial: undefined,
    side: 'after',
    delta: false,
    busy: false,
    error: '',
    notice: '',
    // Its picture stays until there is a better one.
    run: origin.run ?? state.run
  })
  if (!origin.run) base = { inputs: origin.inputs, files: origin.files }
}
const launchAgain = () => (base ? begin() : launch())
/** The house as it was before the trial, with its earlier changes. */
export function giveBack() {
  const { trial } = state
  if (!trial) return
  if (trial.stage === 'ask') {
    state.trial = undefined
    return draw()
  }
  bringBack(trial)
  if (base) return begin()
  settle()
  resume()
}
/** The change on trial joins the earlier ones. */
export function keepTrial() {
  const { trial } = state
  state.trial = undefined
  if (trial && trial.stage !== 'ask') state.before = trial.origin.before ?? trial.origin.run ?? state.before
}
/** The first year of the page. */
export const runNow = () => replace(state.inputs)

/** Another year for the house on screen. The house as it was stays as the one to compare with. */
function byHand(next: Partial<Base>) {
  keepTrial()
  state.side = 'after'
  if (!base) state.before ??= state.run
  // The house itself could not be calculated: there is nothing to compare with.
  else if (!base.run && (state.error || state.notice)) base = { inputs: state.inputs, files: state.files, ...next }
  Object.assign(state, next)
  if (state.told?.what === 'restored') state.told = undefined
  draw()
  if (underway) return
  if (base) begin()
  else launch()
}
/** A change that is made at once: one that is undone, a date, or the weather. */
export function change(patch: Patch) {
  const next = { ...state.inputs, ...patch }
  if (patch.glass !== undefined && patch.protectedU === undefined)
    Object.assign(next, withGlass(state.inputs, patch.glass))
  if ((Object.keys(next) as Setting[]).every(key => next[key] === state.inputs[key])) return
  byHand({ inputs: next })
}
/** The visitor's own weather files, for the house on screen. */
export const useFiles = (files: WeatherFiles) => byHand({ inputs: { ...state.inputs, climate: 'csv' }, files })
/** Back to the house of the start: every change undone together. */
export function undoAll() {
  if (!state.before) return
  if (state.trial && state.trial.stage !== 'ask') return giveBack()
  keepTrial()
  stop()
  const { before } = state
  Object.assign(state, {
    inputs: { ...before.inputs },
    files: before.files,
    run: before,
    before: undefined,
    busy: false,
    error: '',
    notice: '',
    side: 'after',
    delta: false
  })
  settle()
}
/** The present house becomes the one the next changes are compared with. */
export function fromHere() {
  keepTrial()
  Object.assign(state, { before: undefined, side: 'after', delta: false })
  draw()
}
// ---- The open houses. A file or a link adds one, and nothing it brings replaces another.
export const onScreen = () => state.houses.find(house => house.id === state.house)!
/** The house on screen as it stands, without the year of another one. */
function present(): House {
  const { inputs, files, before } = state,
    from = base && !same(base, state) ? { inputs: base.inputs, files: base.files } : undefined
  return { ...onScreen(), inputs, files, before, from, run: base || stale() ? undefined : state.run }
}
/** The open houses as they stand now. A trial that is not answered yet leaves no trace. */
export function openHouses(): House[] {
  const { trial } = state,
    now: House = !trial
      ? present()
      : trial.stage === 'done'
        ? { ...present(), before: trial.origin.before ?? trial.origin.run }
        : { ...onScreen(), ...trial.origin, from: undefined }
  return state.houses.map(house => (house.id === state.house ? now : house))
}
/** The house shown before this one, for when this one cannot be calculated. */
let earlier: number | undefined
export const houseBefore = () =>
  base && !state.trial ? state.houses.find(house => house.id === earlier && house.id !== state.house) : undefined
/** Puts one of the open houses on screen as it was left. */
export function show(id: number) {
  const house = state.houses.find(item => item.id === id)
  if (!house) return
  if (id === state.house) return draw()
  keepTrial()
  if (!houseBefore()) earlier = state.house
  state.houses = state.houses.map(item => (item.id === state.house ? present() : item))
  put(house)
}
function put(house: House) {
  const { id, inputs, files, run, before, from } = house
  stop()
  Object.assign(state, {
    house: id,
    inputs,
    files,
    before: run && before,
    trial: undefined,
    side: 'after',
    delta: false,
    panel: '',
    busy: false,
    error: '',
    notice: '',
    told: undefined
  })
  // An envelope has no other picture.
  if (house.study && ['dh', 'cep'].includes(state.fig)) Object.assign(state, { fig: 'bbio', layer: '', period: 'year' })
  if (run) {
    state.run = run
    return settle()
  }
  base = before ? { inputs: before.inputs, files: before.files, run: before } : (from ?? { inputs, files })
  begin()
}
/** Adds a house that comes from outside, and gives its number. The same content is not opened twice. */
export function add(made: Omit<House, 'id'>) {
  const known = state.houses.find(house => house.origin !== 'own' && house.content === made.content)
  if (known) return known.id
  const id = Math.max(...state.houses.map(house => house.id)) + 1,
    taken = new Set(state.houses.map(house => house.name))
  let { name } = made
  for (let copy = 2; taken.has(name); copy++) name = made.name + ' (' + copy + ')'
  state.houses = [...state.houses, { ...made, id, name }]
  return id
}
/** Takes an opened house off the list. The page says so and can put it back. */
export function remove(id: number) {
  const at = state.houses.findIndex(house => house.id === id),
    shown = id === state.house
  if (at < 1) return
  if (shown) show(0)
  const house = state.houses[at]
  state.houses = state.houses.filter(item => item !== house)
  state.told = { what: 'removed', house, at, shown }
  draw()
}
export function putBack() {
  const { told } = state
  if (told?.what !== 'removed') return
  state.houses = state.houses.toSpliced(told.at, 0, told.house)
  state.told = undefined
  if (told.shown) show(told.house.id)
  else draw()
}
/** Every house of an earlier visit to this tab, with the one that was on screen. */
export function reopen(houses: House[], id: number) {
  state.houses = houses
  put(houses.find(house => house.id === id) ?? houses[0])
}
/** The example again, as on a first visit. */
export function startAgain() {
  Object.assign(state, opening)
  reopen([{ id: 0, origin: 'own', name: '', content: '', inputs: { ...defaults }, files: {} }], 0)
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
    before: undefined,
    side: 'after',
    delta: false,
    files
  })
  base = from ? { inputs: { ...defaults, ...from }, files: fromFiles } : { inputs: state.inputs, files }
  begin()
}
/** An answer about a described house. The house it is compared with is the same one: the answer goes for both. */
export function describe(next: (inputs: Inputs) => Inputs) {
  keepTrial()
  const { inputs, before, from } = present(),
    start = before ?? from
  replace(next(inputs), start && next(start.inputs), { files: state.files, fromFiles: start?.files ?? state.files })
}
/** The house on screen and the one it is compared with, when their weather has to be chosen again. */
export const pairOnScreen = () => {
  const { inputs, before, from } = present()
  return { inputs, from: before?.inputs ?? from?.inputs }
}

/** Moves to another picture. The three calculations share the time on screen. */
export function go(patch: Partial<View>) {
  const other = patch.fig && patch.fig !== state.fig
  Object.assign(state, other ? { layer: '' } : {}, patch)
  if (state.near && state.hour === undefined && state.run) emit('hour')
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
export function backToShown() {
  const { run } = state,
    earlierHouse = houseBefore()
  if (earlierHouse) return show(earlierHouse.id)
  if (!run) return
  Object.assign(state, { inputs: { ...run.inputs }, files: run.files, error: '', notice: '', busy: false })
  land(run)
}
/** True while the picture does not belong to the settings beside it. */
export const stale = () => Boolean(state.run && (state.busy || state.error || state.notice))
