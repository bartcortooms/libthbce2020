// One place for the state of the page: the house, its calculated year, the house it is compared with, and what is
// on screen. The annual calculation lives in a worker. Everything on screen is drawn from here after each change.
import { isShell } from '../../dist/index.js'
import { createWorker } from '../studio-worker-factory.ts'
import { declare, defaults, isExpanded, siteOfDeclaration } from './model.ts'
import { changesBetween } from './changes.ts'
import { figuresOf } from './figures.ts'
import { remember } from './results.ts'
import { L } from './i18n.ts'
import { openYears } from './weather.ts'
import { withGlass } from './glazing.ts'
import { plain } from './messages.ts'

/** What is on screen: the figure, how close, which period or hour, and what lies open beside it. */
export const opening = Object.freeze({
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
export const state = {
  ...opening,
  inputs: { ...defaults },
  files: {},
  /** The calculated year on screen, and the one it is compared with. Both carry { inputs, house, report, curves }. */
  run: undefined,
  before: undefined,
  busy: false,
  progress: 0,
  phase: '',
  error: '',
  notice: '',
  warning: '',
  /**
   * The question under the picture: { id, stage: 'ask' | 'run' | 'done' | 'why', guess, guest, from, to, origin }.
   * `guess` is -1, 0 or 1. `guest` means that it is asked on another house, while the visitor's own waits in `aside`.
   * `origin` is the visitor's house with its earlier changes, as it was when the question was asked.
   */
  asked: undefined,
  /** The hour left for one that counts for DH, as { from, to }, so that the other pictures find it again. */
  moved: undefined,
  /** The visitor's own house while another one is on screen, so that nothing replaces it silently. */
  aside: undefined
}

const listeners = new Map()
export function on(event, listener) {
  if (!listeners.has(event)) listeners.set(event, new Set())
  listeners.get(event).add(listener)
}
export function emit(event, detail) {
  for (const listener of listeners.get(event) ?? []) listener(detail)
}
export const draw = () => emit('draw')

/** The house whose picture is shown, and the one it is compared with. */
export const shown = () => (state.side === 'before' && state.before ? state.before : state.run)
export const reference = () =>
  state.before && state.run && state.before !== state.run && state.side !== 'before' ? state.before : undefined
export const changes = () => (state.before ? changesBetween(state.before.inputs, state.inputs) : [])

// ---- The worker. It holds the hourly records of one house at a time, the last one it calculated.
let worker,
  number = 0,
  held,
  job,
  waiting = false
const days = new Map(),
  pending = new Set()
// The last few houses stay in memory, so going back to one of them is immediate.
const recent = []
const nameOf = inputs => (inputs.climate === 'csv' ? undefined : JSON.stringify(inputs))
const recall = inputs => {
  const name = nameOf(inputs)
  return name && recent.find(item => item.name === name)?.run
}

function stop() {
  worker?.terminate()
  worker = undefined
  held = undefined
  days.clear()
  pending.clear()
}
function fail(message) {
  stop()
  state.busy = false
  state.error = plain(message, state.inputs.climate === 'csv')
  job = undefined
  if (state.asked?.stage === 'run') state.asked = { ...state.asked, stage: 'ask' }
  draw()
}
const stages = { bbio: ['Th-B', 0], dh: ['Th-D', 1], thc: ['Th-C', 2] }
function engine() {
  if (worker) return worker
  worker = createWorker()
  worker.onerror = error => fail(error.message)
  worker.onmessage = ({ data }) => {
    if (data.run !== number) return
    if (data.type === 'error') return fail(data.message)
    if (data.type === 'progress' && !job?.silent) {
      const [phase, rank] = stages[data.mode],
        [done, total] = job.part ?? [0, 1]
      state.progress = (done + Math.min(1, (rank + data.completed / data.total) / (job.shell ? 1 : 3))) / total
      state.phase = phase
      emit('progress')
    }
    if (data.type === 'result') {
      const { silent, then, target, ...made } = job
      job = undefined
      if (silent) held = target
      else {
        held = { ...made, shell: data.shell, report: data.report, curves: data.curves }
        const name = nameOf(held.inputs)
        if (name) {
          recent.unshift({ name, run: held })
          recent.length = Math.min(recent.length, 6)
        }
        remember(held.inputs, figuresOf(held.report), held.files)
      }
      days.clear()
      pending.clear()
      if (silent) {
        needDay()
        return emit('day')
      }
      then(held)
    }
    if (data.type === 'day') {
      pending.delete(data.day)
      days.set(data.day, data.rows)
      emit('day')
    }
  }
  return worker
}

const climateFile = async file => ({ csv: await file.text(), id: file.name, source: 'Local CSV · ' + file.name })
/** The request for one annual run, or a sentence that says which file is missing. */
export async function request(inputs, files) {
  const house = declare(inputs),
    shell = isShell(house) || isExpanded(house)
  if (inputs.climate === 'csv') {
    if (!files.bc || (!shell && !files.d))
      return {
        missing: shell
          ? L(
              'Choisissez le fichier météo Th-BC de votre zone pour lancer le calcul.',
              'Choose the Th-BC weather file of your zone to run the calculation.'
            )
          : L(
              'Choisissez les fichiers météo Th-BC et Th-D de votre zone pour lancer le calcul.',
              'Choose both the Th-BC and Th-D weather files of your zone to run the calculation.'
            )
      }
    const thBC = await climateFile(files.bc)
    return {
      house,
      shell,
      weather: shell ? { thBC: { ...thBC, bbioOnly: true } } : { thBC, thD: await climateFile(files.d) }
    }
  }
  const site = siteOfDeclaration(house),
    years = await openYears(site.climateZone ?? site.zone, inputs.future)
  return {
    house,
    shell,
    weather: shell ? { thBC: { ...years.thBC, bbioOnly: true } } : { thBC: years.thBC, thD: years.thD }
  }
}

async function calculate(inputs, then, part) {
  const files = state.files,
    mine = ++number
  const known = recall(inputs)
  if (job) {
    job = undefined
    stop()
  }
  state.error = state.notice = ''
  if (known) {
    state.busy = false
    return then(known)
  }
  Object.assign(state, { busy: true, progress: part ? part[0] / part[1] : 0, phase: '' })
  draw()
  try {
    const { house, shell, weather, missing } = await request(inputs, files)
    if (mine !== number) return
    if (missing) {
      state.busy = false
      state.notice = missing
      return draw()
    }
    job = { inputs: { ...inputs }, files, house, shell, part, then }
    held = undefined
    days.clear()
    pending.clear()
    engine().postMessage({ type: 'run', run: mine, house, ...weather })
  } catch (error) {
    if (mine === number) fail(error.message)
  }
}

function land(run) {
  state.busy = false
  state.run = run
  if (state.asked?.stage === 'run') state.asked = { ...state.asked, stage: 'done' }
  if (waiting) {
    // Something was changed while the very first year was being calculated.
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
/** Stops the year being calculated. */
function halt() {
  number++
  if (job) {
    job = undefined
    stop()
  }
}

// ---- A question: one change to the house on screen, a guess, then the year
const snapshot = () => {
  const { inputs, files, run, before, aside } = state
  return { inputs, files, run, before, aside }
}
/** Asks a question about `pair` = { from, to, guest }. Another house comes on screen for it, and the visitor's is kept. */
export function ask(id, pair) {
  release()
  const origin = snapshot()
  if (pair.guest) replace(pair.from)
  if (pair.guest) state.aside = { ...origin, guest: true }
  state.asked = { id, stage: 'ask', origin, ...pair }
}
/** The guess starts the calculation. Without a guess the page only shows. */
export function answer(guess) {
  const { asked } = state
  state.asked = { ...asked, stage: 'run', guess }
  if (asked.guest) return replace(asked.to, asked.from)
  Object.assign(state, { before: state.run, inputs: asked.to, side: 'after', delta: false })
  launch()
}
/** Shows why the change made in the settings moved the figure. */
export function askWhy(id) {
  state.asked = { id, stage: 'why' }
  draw()
}
/** The house as it was before the question, with its earlier changes. */
export function giveBack() {
  const { asked } = state
  state.asked = undefined
  if (!asked?.origin || (['inputs', 'run', 'before'].every(key => state[key] === asked.origin[key]) && !state.busy))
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
export function change(patch) {
  const next = { ...state.inputs, ...patch }
  if (patch.glass !== undefined && patch.protectedU === undefined)
    Object.assign(next, withGlass(state.inputs, patch.glass))
  if (Object.keys(next).every(key => next[key] === state.inputs[key])) return
  byHand()
  state.inputs = next
  if (waiting) return draw()
  draw()
  launch()
}
/** The visitor's own weather files, for the house on screen. */
export function useFiles(files) {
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
function keepAside(name) {
  const { inputs, files, run, before, aside } = state
  const own = before || Object.keys(defaults).some(key => inputs[key] !== defaults[key])
  if (own) state.aside = { name, inputs, files, run: stale() ? undefined : run, before, aside }
}
/** A house that comes from outside takes the screen: the visitor's own one waits beside it. */
export function open(name, inputs, from, files) {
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
/** A house put on screen by the page: that of a question, a reopened study, a reset. `from` is compared with it. */
export function replace(inputs, from, { files = {}, fromFiles = files } = {}) {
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
export function go(patch) {
  const other = patch.fig && patch.fig !== state.fig
  Object.assign(state, other ? { period: 'year', layer: '' } : {}, patch)
  if (state.near && state.hour === undefined && state.run) emit('hour')
  if (state.run && patch.hour === undefined && (other || patch.near)) emit('season')
  needDay()
  draw()
}

// ---- The full record of one hour, fetched by day when something on screen asks for it.
let wanted = false
export const observation = (hour = state.hour) =>
  held && held === shown() ? days.get(Math.floor(hour / 24))?.[hour % 24] : undefined
function needDay() {
  const run = shown()
  if (!wanted || state.hour === undefined || !run || state.busy || job) return
  const day = Math.floor(state.hour / 24)
  if (held !== run) return hold(run)
  if (days.has(day) || pending.has(day)) return
  pending.add(day)
  engine().postMessage({ type: 'day', day, run: number })
}
/** Another house was calculated since: this one runs again, unseen, for the sake of its records. */
async function hold(run) {
  const mine = ++number
  try {
    const { house, weather } = await request(run.inputs, run.files)
    if (mine !== number) return
    job = { silent: true, target: run }
    engine().postMessage({ type: 'run', run: mine, house, ...weather })
  } catch (error) {
    if (mine === number) fail(error.message)
  }
}
/** Whether the open details need the full record of the hour. */
export function wantRecord(value) {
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
