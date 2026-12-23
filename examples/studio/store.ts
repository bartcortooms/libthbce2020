// One place for the state of the page: the house, its calculated year, the house it is compared with, and what is
// on screen. The year itself is calculated in worker.ts. Everything on screen is drawn from here after each change.
import { defaults } from './model.ts'
import { changesBetween } from './changes.ts'
import { withGlass } from './glazing.ts'
import { plain } from './messages.ts'
import { figuresFor, yieldRanking } from './results.ts'
import { compute, fetchDay, halt, listen, recall, recordAt } from './worker.ts'
import type { Part } from './worker.ts'
import type {
  AskedQuestion,
  Guess,
  Inputs,
  Kept,
  Pair,
  Patch,
  Run,
  Setting,
  State,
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
  rank: 'bbio',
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
  asked: undefined,
  moved: undefined,
  /** The visitor's own house while another one is on screen, so that nothing replaces it silently. */
  aside: undefined
}

/** What the page tells its parts, and what goes with it. */
type Signal = 'draw' | 'progress' | 'day' | 'figures' | 'season' | 'hour' | 'language'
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
 * picture is still that of the house before. A question keeps them for its answer.
 */
export function ahead() {
  if (!state.busy || !state.run || state.asked?.stage === 'run' || state.asked?.guest) return
  const figures = figuresFor(state.inputs, state.files)
  return figures?.values.bbio === undefined ? undefined : figures
}
export const changes = () => (state.before ? changesBetween(state.before.inputs, state.inputs) : [])

// ---- The year of the house on screen
/** Something was changed while the very first year was being calculated. */
let waiting = false
listen({
  progress(share, phase) {
    Object.assign(state, { progress: share, phase })
    emit('progress')
  },
  failed(message) {
    state.busy = false
    state.error = plain(message, state.inputs.climate === 'csv')
    if (state.asked?.stage === 'run') state.asked = { ...state.asked, stage: 'ask' }
    draw()
  },
  missing(words) {
    state.busy = false
    state.notice = words
    draw()
  },
  day: () => emit('day'),
  ready() {
    needDay()
    emit('day')
  }
})
function calculate(inputs: Inputs, then: (run: Run) => void, part?: Part) {
  state.error = state.notice = ''
  yieldRanking()
  const known = recall(inputs)
  if (known) {
    halt()
    state.busy = false
    return then(known)
  }
  Object.assign(state, { busy: true, progress: part ? part[0] / part[1] : 0, phase: '' })
  draw()
  return compute(inputs, state.files, then, part)
}

function land(run: Run) {
  state.busy = false
  state.run = run
  if (state.asked?.stage === 'run') state.asked = { ...state.asked, stage: 'done' }
  if (waiting) {
    waiting = false
    state.before = run
    return launch()
  }
  if (
    state.before &&
    !state.asked &&
    state.before.files === run.files &&
    !changesBetween(state.before.inputs, run.inputs).length
  )
    state.before = undefined
  if (!state.before) {
    state.side = 'after'
    state.delta = false
  }
  settle()
}
/** Things on screen that the new house does not have give way. */
function settle() {
  if (state.near && state.hour === undefined) emit('hour')
  needDay()
  draw()
}
const launch = () => calculate(state.inputs, land)
// ---- A question: one change to the house on screen, a guess, then the year
const snapshot = (): Kept => {
  const { inputs, files, run, before, aside } = state
  return { inputs, files, run, before, aside }
}
/** Asks a question about `pair` = { from, to, guest }. Another house comes on screen for it, and the visitor's is kept. */
export function ask(id: string, pair: Pair) {
  release()
  const origin = snapshot()
  if (pair.guest) replace(pair.from)
  if (pair.guest) state.aside = { ...origin, guest: true }
  state.asked = { id, stage: 'ask', origin, ...pair }
}
/** The guess starts the calculation. Without a guess the page only shows. */
export function answer(guess?: Guess) {
  const { asked } = state as { asked: AskedQuestion }
  state.asked = { ...asked, stage: 'run', guess }
  if (asked.guest) return replace(asked.to, asked.from)
  Object.assign(state, { before: state.run, inputs: asked.to, side: 'after', delta: false })
  launch()
}
/** Shows why the change made in the settings moved the figure. */
export function askWhy(id: string) {
  state.asked = { id, stage: 'why' }
  draw()
}
/** The house as it was before the question, with its earlier changes. */
export function giveBack() {
  const { asked } = state
  state.asked = undefined
  if (
    !asked?.origin ||
    ((['inputs', 'run', 'before'] as const).every(key => state[key] === asked.origin[key]) && !state.busy)
  )
    return draw()
  halt()
  Object.assign(state, asked.origin, { side: 'after', delta: false, busy: false, error: '', notice: '' })
  if (!state.run) return launch()
  settle()
}
/** The change of the question joins the earlier ones. On another house there is nothing of the visitor's to add it to. */
export function keepAnswer() {
  const { asked } = state
  state.asked = undefined
  if (asked?.origin && !asked.guest && asked.stage !== 'ask') state.before = asked.origin.before ?? asked.origin.run
}
/** Something else takes the screen: a kept change stays, another house gives way to the visitor's own. */
function release() {
  const { asked } = state
  if (!asked?.guest) return keepAnswer()
  halt()
  Object.assign(state, asked.origin, { asked: undefined, busy: false, error: '', notice: '' })
}
export const runNow = launch

function byHand() {
  keepAnswer()
  state.side = 'after'
  if (state.run) state.before ??= state.run
  else waiting = state.busy
}
/** A change made by the visitor. The house as it was stays as the one to compare with. */
export function change(patch: Patch) {
  const next = { ...state.inputs, ...patch }
  if (patch.glass !== undefined && patch.protectedU === undefined)
    Object.assign(next, withGlass(state.inputs, patch.glass))
  if ((Object.keys(next) as Setting[]).every(key => next[key] === state.inputs[key])) return
  byHand()
  state.inputs = next
  if (waiting) return draw()
  draw()
  launch()
}
/** The visitor's own weather files, for the house on screen. */
export function useFiles(files: WeatherFiles) {
  byHand()
  state.files = files
  state.inputs = { ...state.inputs, climate: 'csv' }
  draw()
  if (!waiting) launch()
}
/** Back to the house of the start: every change undone together. */
export function undoAll() {
  if (!state.before) return
  if ((state.asked?.origin && state.asked.stage !== 'ask') || state.asked?.guest) return giveBack()
  keepAnswer()
  halt()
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
  keepAnswer()
  Object.assign(state, { before: undefined, side: 'after', delta: false })
  draw()
}

/** Keeps the visitor's house so that it can come back from an opened file. */
function keepAside(name: string) {
  const { inputs, files, run, before, aside } = state
  const own = before || (Object.keys(defaults) as Setting[]).some(key => inputs[key] !== defaults[key])
  if (own) state.aside = { name, inputs, files, run: stale() ? undefined : run, before, aside }
}
/** A house that comes from outside takes the screen: the visitor's own one waits beside it. */
export function open(name: string, inputs: Inputs, from?: Inputs, files?: OpenedFiles) {
  release()
  keepAside(name)
  if (state.aside) state.aside.name = name
  return replace(inputs, from, files)
}
export function takeBack() {
  const { aside } = state
  Object.assign(state, { asked: undefined, aside: aside?.aside, side: 'after', delta: false, error: '', notice: '' })
  if (!aside) {
    state.before = undefined
    state.files = {}
    return replace({ ...defaults })
  }
  Object.assign(state, { inputs: aside.inputs, files: aside.files, before: aside.before })
  if (!aside.run) return launch()
  halt()
  Object.assign(state, { run: aside.run, busy: false })
  settle()
}
/** The weather files of a house that is opened, and those of the house it is compared with. */
interface OpenedFiles {
  files?: WeatherFiles
  fromFiles?: WeatherFiles
}
/** A house put on screen by the page: that of a question, a reopened study, a reset. `from` is compared with it. */
export function replace(inputs: Inputs, from?: Inputs, { files = {}, fromFiles = files }: OpenedFiles = {}) {
  waiting = false
  if (state.asked?.stage !== 'run') state.asked = undefined
  Object.assign(state, {
    inputs: { ...defaults, ...inputs },
    before: undefined,
    side: 'after',
    delta: false,
    files: from ? fromFiles : files
  })
  if (!from) return launch()
  return calculate(
    { ...defaults, ...from },
    run => {
      state.before = run
      state.files = files
      calculate(state.inputs, land, [1, 2])
    },
    [0, 2]
  )
}

/** Moves to another picture. Keep the same time and zoom across the three calculations, even through the ranking. */
export function go(patch: Partial<View>) {
  const other = patch.fig && patch.fig !== state.fig
  Object.assign(state, other ? { period: 'year', layer: '' } : {}, patch)
  if (state.near && state.hour === undefined && state.run) emit('hour')
  if (state.run && patch.hour === undefined && (other || patch.near)) emit('season')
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
  const { run } = state
  if (!run) return
  Object.assign(state, { inputs: { ...run.inputs }, files: run.files, error: '', notice: '', busy: false })
  land(run)
}
/** True while the picture does not belong to the settings beside it. */
export const stale = () => Boolean(state.run && (state.busy || state.error || state.notice))
