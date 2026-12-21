// One place for the study: the house the document is about, the house it started from, the versions kept
// beside it, and the runs already calculated.
//
// Two workers calculate. The first runs the house of the document and keeps its hourly records. The second
// works through a queue of other houses (the options of an open line, the search for what matters most, the
// other climates, the versions side by side). Every finished run is remembered, so going back to a house, or
// applying a change the page has already tried, is immediate.
import { isShell } from '../../dist/index.js'
import { createWorker } from '../studio-worker-factory.js'
import { declare, defaults, isExpanded, siteOfDeclaration } from './model.js'
import { relevant } from './changes.js'
import { L } from './i18n.js'
import { openYears } from './weather.js'

export const maxVersions = 4
export const state = {
  inputs: { ...defaults },
  /** The house differences are measured from. */
  start: { ...defaults },
  /** Other houses kept for the side-by-side table, as complete inputs. */
  versions: [],
  run: undefined,
  hour: 14 * 24 + 7,
  /** The part of the document being read. */
  section: 'house',
  busy: false, progress: 0, phase: '', error: '', notice: '',
  playing: false,
  /** The change just made: where on the page, and the run it is measured from. */
  last: undefined
}

const listeners = new Map()
export function on(event, listener) {
  if (!listeners.has(event)) listeners.set(event, new Set())
  listeners.get(event).add(listener)
}
export function emit(event, detail) {
  for (const listener of listeners.get(event) ?? []) listener(detail)
}

/** Two sets of inputs with one key describe one calculation. Weather files count by name, size and date. */
export function keyOf(inputs) {
  const values = Object.keys(defaults).filter(key => relevant(key, inputs)).map(key => inputs[key])
  const files = inputs.climate === 'csv' ? ['bc', 'd'].map(mode => inputs.files?.[mode]).map(file => file && [file.name, file.size, file.lastModified]) : null
  return JSON.stringify([values, files])
}
export const same = (a, b) => keyOf(a) === keyOf(b)

const runs = new Map(), failures = new Map()
export const runOf = inputs => runs.get(keyOf(inputs))
export const failureOf = inputs => failures.get(keyOf(inputs))
/** The run differences are measured from, or undefined while the document shows the starting house itself. */
export const reference = () => state.run && !same(state.start, state.run.inputs) ? runOf(state.start) : undefined

function remember(run) {
  runs.delete(run.key)
  runs.set(run.key, run)
  if (runs.size <= 40) return
  const needed = new Set([state.inputs, state.start, ...state.versions].map(keyOf).concat(state.run?.key))
  for (const key of runs.keys()) if (!needed.has(key)) return runs.delete(key)
}

const climateFile = async file => ({ csv: await file.text(), id: file.name, source: 'Local CSV · ' + file.name })

/** The message for a worker: the declaration and its weather. `missing` is set when the visitor still has to choose a file. */
async function prepare(inputs) {
  const house = declare(inputs)
  const shell = isShell(house) || isExpanded(house)
  if (inputs.climate === 'csv') {
    const { bc, d } = inputs.files ?? {}
    if (!bc || (!shell && !d)) return { missing: shell
      ? L('Choisissez le fichier Th-BC de votre zone, dans « Ouvrir · Enregistrer », pour lancer le calcul.', 'Choose the Th-BC file for your zone, under “Open · Save”, to run the calculation.')
      : L('Choisissez les fichiers Th-BC et Th-D de votre zone, dans « Ouvrir · Enregistrer », pour lancer le calcul.', 'Choose both the Th-BC and Th-D files for your zone, under “Open · Save”, to run the calculation.') }
    return { house, shell, thBC: { ...await climateFile(bc), ...(shell ? { bbioOnly: true } : {}) }, ...(shell ? {} : { thD: await climateFile(d) }) }
  }
  const site = siteOfDeclaration(house)
  const years = await openYears(site.climateZone ?? site.zone, inputs.future)
  return { house, shell, thBC: shell ? { ...years.thBC, bbioOnly: true } : years.thBC, ...(shell ? {} : { thD: years.thD }) }
}
const finished = (job, data) => ({ key: job.key, inputs: job.inputs, house: job.house, shell: data.shell, report: data.report, curves: data.curves })
const fraction = (job, data) => Math.min(1, ({ bbio: 0, dh: 1, thc: 2 }[data.mode] + data.completed / data.total) / (job.shell ? 1 : 3))
const phases = { bbio: 'Th-B', dh: 'Th-D', thc: 'Th-C' }

// --- The house of the document -------------------------------------------------------------------------
let main, job, ticket = 0, timer
let held // the key whose hourly records the first worker holds
const days = new Map(), pending = new Set()

function stopMain() {
  main?.terminate()
  main = job = held = undefined
  days.clear()
  pending.clear()
}
function show(run) {
  Object.assign(state, { run, busy: false, error: '', notice: '' })
  remember(run)
  emit('run')
  want([state.start], 'start')
  pump()
}
function fail(message) {
  Object.assign(state, { busy: false, error: message })
  emit('progress')
  emit('error')
  pump()
}
function launch(next) {
  if (job) stopMain()
  held = undefined
  days.clear()
  pending.clear()
  job = next
  if (!main) {
    main = createWorker()
    main.onerror = event => { const quiet = job?.quiet; stopMain(); if (!quiet) fail(event.message) }
    main.onmessage = ({ data }) => {
      if (data.type === 'day') {
        pending.delete(data.day)
        if (data.key !== held) return
        days.set(data.day, data.rows)
        return emit('day')
      }
      if (!job || data.key !== job.key) return
      if (data.type === 'progress' && !job.quiet) {
        Object.assign(state, { progress: fraction(job, data), phase: phases[data.mode] })
        emit('progress')
      } else if (data.type === 'error') {
        const { quiet } = job
        stopMain()
        if (!quiet) fail(data.message)
      } else if (data.type === 'result') {
        const done = job
        job = undefined
        held = done.key
        if (done.quiet) return emit('day')
        show(finished(done, data))
      }
    }
  }
  main.postMessage({ type: 'run', key: next.key, house: next.house, thBC: next.thBC, thD: next.thD, keep: true })
}

export async function runNow() {
  clearTimeout(timer)
  const mine = ++ticket, inputs = { ...state.inputs }, key = keyOf(inputs)
  const known = runs.get(key)
  if (job && job.key !== key) stopMain()
  if (known) return show(known)
  Object.assign(state, { busy: true, progress: 0, phase: '', error: '', notice: '' })
  emit('progress')
  // The second worker may already be on this very house: its result will do.
  if (sideJob?.key === key) return
  try {
    const request = await prepare(inputs)
    if (mine !== ticket) return
    if (request.missing) {
      Object.assign(state, { busy: false, notice: request.missing })
      emit('progress')
      return emit('error')
    }
    launch({ key, inputs, ...request })
  } catch (error) {
    if (mine === ticket) fail(error.message)
  }
}

/** The full observation of an hour, once its day has arrived from the worker. */
export const observation = (hour = state.hour) => held && held === state.run?.key ? days.get(Math.floor(hour / 24))?.[hour % 24] : undefined

/** Ask for the hourly records of the selected day. A run that came from memory is calculated again for them, quietly. */
export async function needDay(day = Math.floor(state.hour / 24)) {
  const { run } = state
  if (!run || state.busy || job || observation(day * 24) || day < 0 || day > 364) return
  if (held === run.key) {
    if (pending.has(day)) return
    pending.add(day)
    return main.postMessage({ type: 'day', key: run.key, day })
  }
  const mine = ticket
  const request = await prepare(run.inputs)
  if (mine === ticket && !job && !state.busy && held !== run.key) launch({ key: run.key, inputs: run.inputs, quiet: true, ...request })
}

// --- The other houses ----------------------------------------------------------------------------------
let side, sideJob, queue = []

/** Calculate these houses in the background, in this order. A new request of the same group replaces the previous one. */
export function want(list, group) {
  const others = queue.filter(item => item.group !== group)
  const fresh = list.map(inputs => ({ key: keyOf(inputs), inputs: { ...inputs }, group })).filter(item => !runs.has(item.key) && !failures.has(item.key))
  // The search and the climates are long lists: they let the short requests pass.
  queue = ['levers', 'climates'].includes(group) ? [...others, ...fresh] : [...fresh, ...others]
  pump()
}
export const waiting = group => queue.some(item => item.group === group) || sideJob?.group === group

async function pump() {
  if (sideJob || state.busy) return
  const next = queue.shift()
  if (!next) return
  if (runs.has(next.key)) return pump()
  sideJob = next
  const settle = message => {
    sideJob = undefined
    if (message) failures.set(next.key, message)
    if (state.busy && keyOf(state.inputs) === next.key) {
      if (message) fail(message)
      else show(runs.get(next.key))
    }
    emit(next.key === keyOf(state.start) ? 'reference' : 'known')
    pump()
  }
  try {
    Object.assign(next, await prepare(next.inputs))
    if (next.missing) return settle(next.missing)
  } catch (error) { return settle(error.message) }
  side ??= createWorker()
  side.onerror = event => { side.terminate(); side = undefined; settle(event.message) }
  side.onmessage = ({ data }) => {
    if (data.type === 'progress') {
      if (!state.busy || keyOf(state.inputs) !== next.key) return
      Object.assign(state, { progress: fraction(next, data), phase: phases[data.mode] })
      return emit('progress')
    }
    if (data.type === 'result') remember(finished(next, data))
    settle(data.type === 'error' ? data.message : undefined)
  }
  side.postMessage({ type: 'run', key: next.key, house: next.house, thBC: next.thBC, thD: next.thD })
}

// --- Changing the house --------------------------------------------------------------------------------
function schedule(delay) {
  clearTimeout(timer)
  // Say at once that the figures on screen are no longer those of this house.
  if (!runOf(state.inputs)) Object.assign(state, { busy: true, progress: 0, phase: '' })
  timer = setTimeout(runNow, delay)
  emit('progress')
}

/** A change made by the reader at `place`. The run on screen is what its effect is measured from. */
export function change(patch, place) {
  if (Object.entries(patch).every(([key, value]) => state.inputs[key] === value)) return
  state.unread = false
  const before = state.last?.place === place && state.busy ? state.last.before : state.run
  state.last = place && before ? { place, before } : undefined
  Object.assign(state.inputs, patch)
  emit('inputs')
  schedule(runOf(state.inputs) ? 0 : 250)
}
/** Take changes back. Nothing is left to report about the last one. */
export function undo(patch) {
  state.last = undefined
  Object.assign(state.inputs, patch)
  emit('inputs')
  schedule(0)
}
export const undoAll = () => undo({ ...state.start })

/** Read another house: an opened study, a version of the table, a new starting point. */
export function open({ inputs, start = inputs, versions = [] }) {
  state.last = undefined
  state.inputs = { ...defaults, ...inputs }
  state.start = { ...defaults, ...start }
  state.versions = versions.map(item => ({ ...item }))
  emit('inputs')
  emit('versions')
  runNow()
}
/** Measure from the house of the document, or from a given version, from now on. */
export function startFrom(inputs = state.inputs) {
  state.start = { ...inputs }
  state.last = undefined
  state.versions = state.versions.filter(item => !same(item, inputs))
  if (state.run) want([state.start], 'start')
  emit('inputs')
  emit('versions')
}
export function keep(inputs = state.inputs) {
  if (state.versions.length >= maxVersions || same(inputs, state.start) || state.versions.some(item => same(item, inputs))) return
  state.versions.push({ ...inputs })
  emit('versions')
}
export function discard(inputs) {
  state.versions = state.versions.filter(item => !same(item, inputs))
  emit('versions')
}

// --- The selected hour ---------------------------------------------------------------------------------
export function selectHour(hour) {
  state.hour = Math.min(8759, Math.max(0, Math.round(hour)))
  emit('hour')
}
let ticker
export function play(value) {
  state.playing = value
  clearInterval(ticker)
  if (value) ticker = setInterval(() => {
    if (!state.busy) selectHour(state.hour >= 8759 ? 0 : state.hour + 1)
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
