// One place for the study state: inputs, the current and pinned runs, and the selected hour.
// The annual calculation lives in a worker. A new input supersedes a run that is still in flight.
import { isShell } from '../../dist/index.js'
import { createWorker } from '../studio-worker-factory.js'
import { declare, defaults, isExpanded, siteOfDeclaration } from './model.js'
import { L } from './i18n.js'
import { openYears } from './weather.js'
import { withGlass } from './glazing.js'

function recall(key, fallback, allowed) {
  try {
    const value = JSON.parse(localStorage.getItem('studio.' + key))
    return allowed.includes(value) ? value : fallback
  } catch { return fallback }
}
function remember(key, value) {
  try { localStorage.setItem('studio.' + key, JSON.stringify(value)) } catch { /* optional */ }
}

export const views = ['house', 'balance', 'summer', 'energy', 'year', 'hour']
// Study files and links written before the comparison view was removed still open.
export const savedViews = [...views, 'compare']
export const state = {
  // Two reading levels: 1 for the essentials, 3 for the method. Older studies may carry 2.
  level: recall('level', 1, [1, 2, 3]) === 1 ? 1 : 3,
  view: 'house',
  inputs: { ...defaults },
  files: {},
  run: undefined,
  reference: undefined,
  hour: 14 * 24 + 7,
  busy: false,
  progress: 0,
  phase: '',
  error: '',
  playing: false,
  lesson: undefined
}

const listeners = new Map()
export function on(event, listener) {
  if (!listeners.has(event)) listeners.set(event, new Set())
  listeners.get(event).add(listener)
}
export function emit(event, detail) {
  for (const listener of listeners.get(event) ?? []) listener(detail)
}

let worker, runNumber = 0, timer
const days = new Map()
const pending = new Set()

function engine() {
  if (worker) return worker
  worker = createWorker()
  worker.onerror = error => fail(error.message)
  worker.onmessage = ({ data }) => {
    if (data.run !== runNumber) return
    if (data.type === 'error') return fail(data.message)
    if (data.type === 'progress') {
      const order = { bbio: 0, dh: 1, thc: 2 }
      const stages = state.pendingShell ? 1 : 3
      state.progress = Math.min(1, (order[data.mode] + data.completed / data.total) / stages)
      state.phase = { bbio: 'Th-B', dh: 'Th-D', thc: 'Th-C' }[data.mode]
      emit('progress')
    }
    if (data.type === 'result') {
      state.busy = false
      state.error = ''
      state.run = { ...data, ...state.pendingRun }
      days.clear()
      pending.clear()
      emit('run')
      selectHour(state.hour)
    }
    if (data.type === 'day') {
      pending.delete(data.day)
      days.set(data.day, data.rows)
      emit('day', data.day)
    }
  }
  return worker
}

function fail(message) {
  state.busy = false
  state.error = message
  worker?.terminate()
  worker = undefined
  emit('progress')
  emit('error')
}

async function climateFile(file) {
  return { csv: await file.text(), id: file.name, source: 'Local CSV · ' + file.name }
}

export async function runNow() {
  clearTimeout(timer)
  const number = ++runNumber
  const inputs = { ...state.inputs }
  const { bc, d } = state.files
  let house
  try {
    house = declare(inputs)
  } catch (error) {
    return fail(error.message)
  }
  const shell = isShell(house) || isExpanded(house)
  const request = { type: 'run', run: number, house }
  try {
    if (inputs.climate === 'csv') {
      if (!bc || (!shell && !d)) {
        state.busy = false
        state.error = ''
        state.notice = shell
          ? L('Choisissez le fichier Th-BC de votre zone pour lancer le calcul.', 'Choose the Th-BC file for your zone to run the calculation.')
          : L('Choisissez les fichiers Th-BC et Th-D de votre zone pour lancer le calcul.', 'Choose both the Th-BC and Th-D files for your zone to run the calculation.')
        emit('progress')
        return emit('error')
      }
      state.notice = undefined
      request.thBC = await climateFile(bc)
      if (number !== runNumber) return
      if (shell) request.thBC.bbioOnly = true
      else request.thD = await climateFile(d)
    } else {
      const site = siteOfDeclaration(house)
      const years = await openYears(site.climateZone ?? site.zone, inputs.future)
      if (number !== runNumber) return
      request.thBC = shell ? { ...years.thBC, bbioOnly: true } : years.thBC
      if (!shell) request.thD = years.thD
    }
  } catch (error) {
    if (number === runNumber) fail(error.message)
    return
  }
  if (number !== runNumber) return
  // A run in flight cannot be interrupted, so replace its worker. Hour data of the shown run
  // then waits for the new result, which arrives within a few seconds.
  if (state.busy) {
    worker?.terminate()
    worker = undefined
  }
  state.busy = true
  state.progress = 0
  state.phase = ''
  state.error = ''
  state.pendingShell = shell
  state.pendingRun = { house, inputs, number }
  emit('progress')
  engine().postMessage(request)
}

export function schedule(delay = 280) {
  clearTimeout(timer)
  timer = setTimeout(runNow, delay)
}

// A change made by hand keeps the house as it was as the reference, so every figure can say
// what the change did. During an experiment it marks the experiment's house as altered.
function byHand() {
  state.notice = undefined
  const lesson = state.lesson
  if (lesson) Object.assign(lesson, { stage: 'done', touched: true })
  else if (!state.reference && state.run) setReference(state.run)
}

export function setInput(key, value) {
  if (state.inputs[key] === value) return
  byHand()
  if (key === 'glass') Object.assign(state.inputs, withGlass(state.inputs, value))
  else state.inputs[key] = value
  emit('inputs', key)
  schedule(key === 'json' ? 900 : 280)
}
/** `immediate` marks a change made by the page itself: an experiment, a reset, a reopened study. */
export function setInputs(values, immediate = false) {
  if (!immediate) byHand()
  Object.assign(state.inputs, values)
  emit('inputs')
  if (immediate) runNow()
  else schedule()
}

export function setLevel(level) {
  state.level = level === 1 ? 1 : 3
  remember('level', state.level)
  document.body.dataset.level = state.level
  if (state.level === 1 && state.view === 'hour') state.view = 'house'
  emit('level')
}
export function setView(view) {
  if (view === 'compare') view = 'balance'
  if (!views.includes(view)) return
  state.view = view
  emit('view')
}

export function setReference(run) {
  state.reference = run
  emit('reference')
}
export function pin() { setReference(state.run) }

/** The full observation for the selected hour, once its day has arrived from the worker. */
export function observation(hour = state.hour) {
  return days.get(Math.floor(hour / 24))?.[hour % 24]
}
export const dayRows = day => days.get(day)

function fetchDay(day) {
  if (day < 0 || day > 364 || days.has(day) || pending.has(day) || !state.run || state.busy || state.error || state.run.number !== runNumber) return
  pending.add(day)
  engine().postMessage({ type: 'day', day, run: runNumber })
}

export function selectHour(hour) {
  hour = Math.min(8759, Math.max(0, Math.round(hour)))
  state.hour = hour
  const day = Math.floor(hour / 24)
  fetchDay(day)
  emit('hour')
}

let ticker
export function play(value) {
  state.playing = value
  clearInterval(ticker)
  if (value) ticker = setInterval(() => {
    if (state.busy) return
    selectHour(state.hour >= 8759 ? 0 : state.hour + 1)
    fetchDay(Math.floor(state.hour / 24) + 1)
  }, 520)
  emit('playing')
}

/** First positive annual maximum of a recorded curve. */
export function peak(mode, key, run = state.run) {
  const series = run?.curves[mode]?.[key]
  if (!series) return undefined
  let best = -1
  for (let hour = 0; hour < series.length; hour++) if (series[hour] > 0 && (best < 0 || series[hour] > series[best])) best = hour
  return best < 0 ? undefined : best
}
