// One place for the sheet: its columns, the cell being explained and the selected hour.
// A column is one house and its year. One worker computes the columns in turn.
import { isShell } from '../../dist/index.js'
import { createWorker } from '../studio-worker-factory.js'
import { declare, defaults, isExpanded, sameHouse, siteOfDeclaration } from './model.js'
import { L } from './i18n.js'
import { openYears } from './weather.js'

/** A finished column costs a few megabytes, but more than five cannot be read side by side. */
export const MAX_COLUMNS = 5

let nextId = 1, runNumber = 0
const column = (inputs, more) => ({ id: 'c' + nextId++, kind: 'house', inputs: { ...defaults, ...inputs }, files: {}, status: 'waiting', progress: 0, phase: '', ...more })

export const state = {
  columns: [column()],
  /** The cell explained beside the sheet. A row starting with "@" is a panel with no line of its own. */
  focus: { row: 'bbio', col: undefined },
  /** The column that a question starts from. */
  from: undefined,
  open: new Set(),
  /** The last figure looked at: a new column is explained by it. */
  figure: 'bbio',
  detail: undefined,
  hour: 14 * 24 + 7,
  playing: false,
  notice: '',
  undo: undefined,
  /** The house every other column is measured from: the first one that is computed here. */
  get base() { return this.columns.find(item => item.kind === 'house') },
  get studied() { return this.columns.find(item => item.id === this.focus.col && item.kind === 'house') ?? this.base },
  get asked() { return this.columns.find(item => item.id === this.from && item.kind === 'house') ?? this.base },
  // The detail views read one run and, when another column is studied, the run it is measured from.
  get run() { return this.studied.run },
  get reference() { return this.studied === this.base ? undefined : this.base.run }
}
state.focus.col = state.columns[0].id

const listeners = new Map()
export function on(event, listener) {
  if (!listeners.has(event)) listeners.set(event, new Set())
  listeners.get(event).add(listener)
}
export function emit(event, detail) {
  for (const listener of listeners.get(event) ?? []) listener(detail)
}

export const find = id => state.columns.find(item => item.id === id)
export const houses = () => state.columns.filter(item => item.kind === 'house')
/** What a column's figures are compared with: the study file for a recalculated house, the first house otherwise. */
export function against(item) {
  if (item.kind === 'file') return undefined
  return item === state.base ? state.columns.find(other => other.kind === 'file' && isStudyHouse(item, other.study)) : state.base
}
/** True while a column still holds the declaration read from the study file, unchanged. */
export const isStudyHouse = (item, study) => item.kind === 'house' && item.inputs.json === study.json && !item.inputs.edits && item.inputs.example === 'custom'

// ---- The engine -------------------------------------------------------------------------------

let worker, job
// The full hourly records of one run take close to 100 MB, so the worker keeps those of a single column.
let held
const days = new Map(), pending = new Set()

function forgetHours() {
  held = undefined
  days.clear()
  pending.clear()
}

function stopWorker() {
  worker?.terminate()
  worker = undefined
  job = undefined
  forgetHours()
}

function engine() {
  if (worker) return worker
  worker = createWorker()
  worker.onerror = error => failed(error.message)
  worker.onmessage = ({ data }) => {
    if (data.type === 'day') {
      if (data.run !== held) return
      pending.delete(data.day)
      if (days.size > 20) days.delete(days.keys().next().value)
      days.set(data.day, data.rows)
      return emit('day', data.day)
    }
    if (!job || data.run !== job.number) return
    if (data.type === 'error') return failed(data.message)
    const { item } = job
    if (data.type === 'progress') {
      const stage = { bbio: 0, dh: 1, thc: 2 }[data.mode]
      item.progress = Math.min(1, (stage + data.completed / data.total) / (job.shell ? 1 : 3))
      return emit('progress', item)
    }
    if (data.type === 'result') {
      if (!job.again) item.run = { report: data.report, curves: data.curves, shell: data.shell, house: job.house, inputs: job.inputs, number: data.run }
      else item.run.number = data.run
      item.status = 'done'
      item.error = ''
      held = data.run
      const again = job.again
      job = undefined
      if (!again) emit('run', item)
      next()
      if (state.detail) fetchDay(Math.floor(state.hour / 24))
      emit('hour')
    }
  }
  return worker
}

function failed(message) {
  const { item, again } = job ?? {}
  stopWorker()
  if (item && !again) {
    item.status = 'error'
    item.error = message
    emit('run', item)
  }
  next()
}

const climateFile = async file => ({ csv: await file.text(), id: file.name, source: 'Local CSV · ' + file.name })

async function weatherOf(item, house, shell) {
  if (item.inputs.climate === 'csv') {
    const { bc, d } = item.files
    if (!bc || (!shell && !d)) return undefined
    const thBC = await climateFile(bc)
    return shell ? { thBC: { ...thBC, bbioOnly: true } } : { thBC, thD: await climateFile(d) }
  }
  const site = siteOfDeclaration(house)
  const years = await openYears(site.climateZone ?? site.zone, item.inputs.future)
  return shell ? { thBC: { ...years.thBC, bbioOnly: true } } : years
}

/** Start the next waiting column, or rebuild the hourly records a detail view asked for. */
async function next(again) {
  if (job) return
  const item = state.columns.find(other => other.status === 'waiting') ?? again
  if (!item) return
  const mine = job = { item, number: ++runNumber, inputs: { ...item.inputs }, again: item === again && item.status === 'done' }
  item.progress = 0
  if (!mine.again) item.status = 'busy'
  forgetHours()
  try {
    mine.house = declare(item.inputs)
    mine.shell = isShell(mine.house) || isExpanded(mine.house)
    const weather = await weatherOf(item, mine.house, mine.shell)
    if (job !== mine) return
    if (!weather) {
      item.status = 'files'
      job = undefined
      emit('run', item)
      return next()
    }
    emit('progress', item)
    engine().postMessage({ type: 'run', run: mine.number, house: mine.house, ...weather })
  } catch (error) {
    if (job === mine) failed(error instanceof Error ? error.message : String(error))
  }
}

/** Ask for a column's year again: its inputs changed. A run of it in flight is dropped. */
function restart(item) {
  if (job?.item === item) stopWorker()
  Object.assign(item, { run: undefined, status: 'waiting', error: '', progress: 0 })
}

// ---- The sheet --------------------------------------------------------------------------------

const picture = () => ({ columns: state.columns.map(item => ({ ...item })), focus: { ...state.focus }, from: state.from })

/** Keep the sheet as it is now, so that the next action can be taken back in one click. */
function remember(label) {
  state.undo = { label, ...picture() }
  state.notice = ''
}

/** Settle the sheet after its columns changed: drop a run nobody needs and start what is missing. */
function changed() {
  if (job && !state.columns.includes(job.item)) stopWorker()
  if (!find(state.focus.col)) state.focus.col = state.base.id
  if (!find(state.from)) state.from = undefined
  emit('columns')
  next()
}

export function undo() {
  const before = state.undo
  if (!before) return
  // A column captured while it was being computed starts again.
  Object.assign(state, { columns: before.columns.map(item => ['busy', 'waiting'].includes(item.status) ? { ...item, status: 'waiting' } : item),
    focus: before.focus, from: before.from, undo: undefined, notice: '' })
  stopWorker()
  changed()
}

export const full = () => state.columns.length >= MAX_COLUMNS

/** Add the same house with something changed. An identical house already in the sheet is shown instead. */
export function addColumn(inputs, { files, row } = {}) {
  const twin = houses().find(item => sameHouse(item.inputs, { ...defaults, ...inputs }) && (inputs.climate !== 'csv' || item.files === files))
  if (twin) {
    state.notice = L('Cette maison est déjà dans la feuille.', 'This house is already in the sheet.')
    state.focus = { row: row ?? state.focus.row, col: twin.id }
    emit('columns')
    return twin
  }
  if (full()) return undefined
  const item = column(inputs, files ? { files } : {})
  state.columns.push(item)
  state.notice = ''
  state.undo = undefined
  state.focus = { row: row ?? (state.focus.row && state.figure), col: item.id }
  changed()
  return item
}

/** Change a column in place. The previous sheet can be brought back. */
export function changeColumn(item, change, label) {
  remember(label)
  item.inputs = { ...item.inputs, ...change }
  restart(item)
  changed()
}

export function removeColumn(item, label) {
  remember(label)
  const at = state.columns.indexOf(item)
  // A study file is only worth showing beside the house read from it.
  state.columns = state.columns.filter(other => other !== item && !(item === state.base && other.kind === 'file'))
  if (state.focus.col === item.id) state.focus.col = (state.columns[Math.max(0, at - 1)] ?? state.columns[0]).id
  changed()
}

/** Measure every other column from this one. Nothing is computed again. */
export function makeBase(item, label) {
  remember(label)
  state.columns = [item, ...state.columns.filter(other => other !== item && other.kind === 'house')]
  changed()
}

/** Replace the whole sheet: a file, a link, a ready-made comparison or the example house. */
export function openSheet(list, { label, focus, hour, study } = {}) {
  if (label) remember(label)
  else state.undo = undefined
  stopWorker()
  state.columns = [...(study ? [{ id: 'c' + nextId++, kind: 'file', study, inputs: {}, files: {}, status: 'done' }] : []),
    ...list.map(({ inputs, files }) => column(inputs, files ? { files } : {}))]
  state.focus = { row: focus ?? 'bbio', col: (focus ? state.columns.at(-1) : state.base).id }
  state.from = undefined
  state.open.clear()
  state.detail = undefined
  if (hour !== undefined) state.hour = hour
  emit('detail')
  changed()
}

export function setFiles(items, files, label) {
  remember(label)
  for (const item of items) {
    item.files = { ...files }
    item.inputs = { ...item.inputs, climate: 'csv' }
    restart(item)
  }
  changed()
}

/** Another reading of the open study file: the columns that hold its house follow. */
export function replaceStudy(study, label) {
  remember(label)
  const file = state.columns.find(item => item.kind === 'file'), before = file.study.json
  file.study = study
  for (const item of houses()) if (item.inputs.json === before) {
    item.inputs = { ...item.inputs, json: study.json }
    restart(item)
  }
  changed()
}

export function start() { changed() }

export function setFocus(row, col = state.focus.col) {
  state.focus = { row, col }
  emit('focus')
}
export function setFrom(id) {
  state.from = id
  emit('columns')
}
export function toggleRow(id) {
  if (!state.open.delete(id)) state.open.add(id)
  emit('columns')
}
export function say(text) {
  state.notice = text
  emit('notice')
}

/** Open one of the detail views on the studied column, or return to the sheet. */
export function setDetail(view) {
  state.detail = view
  if (state.playing) play(false)
  emit('detail')
  if (view) selectHour(state.hour)
}

// ---- The selected hour ------------------------------------------------------------------------

/** The full observation for the selected hour, once its day has arrived from the worker. */
export function observation(hour = state.hour) {
  return state.run?.number === held ? days.get(Math.floor(hour / 24))?.[hour % 24] : undefined
}
export const dayRows = day => state.run?.number === held ? days.get(day) : undefined
/** True while the records of the studied column are being rebuilt. */
export const rebuilding = () => Boolean(job?.again)

/** The views that explain an hour from its full record. The others read the curves every column keeps. */
export const recordViews = ['hour', 'energy', 'heat', 'summer']

function fetchDay(day) {
  const run = state.run
  if (day < 0 || day > 364 || !run || !recordViews.includes(state.detail)) return
  if (run.number !== held) return next(state.studied)
  if (job || days.has(day) || pending.has(day)) return
  pending.add(day)
  engine().postMessage({ type: 'day', day, run: held })
}

export function selectHour(hour) {
  state.hour = Math.min(8759, Math.max(0, Math.round(hour)))
  fetchDay(Math.floor(state.hour / 24))
  emit('hour')
}

let ticker
export function play(value) {
  state.playing = value
  clearInterval(ticker)
  if (value) ticker = setInterval(() => {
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
