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
import { figuresFor, resume } from './results.ts'
import { compute, fetchDay, halt, listen, recall, recordAt } from './worker.ts'
import type { Part } from './worker.ts'
import type { Base, House, Inputs, Kept, Patch, Run, Setting, State, Trial, View, WeatherFiles } from './types.ts'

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
  view: 'image',
  describing: false,
  drawing: false,
  sheet: ''
})
/** The house of the first visit: an example, to change at will. */
const firstHouse = (): House => ({ id: 0, origin: 'own', name: '', content: '', inputs: { ...example }, files: {} })
export const state: State = {
  ...opening,
  inputs: { ...example },
  files: {},
  /** The calculated year on screen, and the one it is compared with. */
  run: undefined,
  before: undefined,
  busy: false,
  progress: 0,
  done: {},
  error: '',
  notice: '',
  warning: '',
  trial: undefined,
  houses: [firstHouse()],
  house: 0,
  told: undefined,
  unkept: ''
}

/** What the page tells its parts, and what goes with it. */
type Signal = 'draw' | 'figure' | 'progress' | 'day' | 'figures' | 'hour' | 'language'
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
/** The house that every change is counted from, also while the picture compares with the house just before the last one. */
const firstInputs = () => {
  const { trial, before } = state
  return trial ? (trial.origin.before ?? trial.origin.from ?? { inputs: trial.from }).inputs : before?.inputs
}
/** Every change since the starting house, the one just made included. */
export function allChanges() {
  const start = firstInputs()
  return start ? changesBetween(start, state.inputs) : []
}
/** Whether other changes came before the one just made. */
export const hasEarlier = () => {
  const { trial } = state,
    start = trial && firstInputs()
  return Boolean(trial && start && changesBetween(start, trial.from).length)
}

// ---- The year of the house on screen
/**
 * The house to compare with, while the house on screen has no year of its own yet. A house from outside is calculated
 * after it, and a change made meanwhile is still measured from it.
 */
let base: (Base & { run?: Run }) | undefined,
  /** The year being calculated is that of `base`. */
  underway = false
listen({
  progress(share, done) {
    Object.assign(state, { progress: share, done })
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
  Object.assign(state, { busy: true, progress: part ? part[0] / part[1] : 0, done: {} })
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
          // The house before the trial has its year now: a cancel gives it back at once.
          const { trial } = state
          if (trial && !trial.origin.run) state.trial = { ...trial, origin: { ...trial.origin, run } }
          land(after)
        },
        [1, 2]
      )
    }
  if (start.run) return then(start.run)
  underway = true
  return calculate(start, then, same(start, state) ? undefined : [0, 2])
}
// ---- A trial: one change to the house on screen, the year, then keep it or not
const snapshot = (): Kept => {
  const { inputs, files, run, before } = state
  // The year of another house is no year to come back to.
  const from = base && !same(base, state) ? { inputs: base.inputs, files: base.files } : undefined
  return { inputs, files, run: base || stale() ? undefined : run, before, from }
}
const differs = (a: Inputs, b: Inputs) => (Object.keys({ ...a, ...b }) as Setting[]).some(key => a[key] !== b[key])
/** The house that the choices of a setting start from: the one before its trial, or the one on screen. */
export const startOf = (setting: Setting): Base =>
  state.trial?.setting === setting ? { inputs: state.trial.from, files: state.trial.origin.files } : state
/**
 * Tries a change of the house. Another choice of the same setting takes the place of the one on trial; a trial of
 * another setting stays, as any change does. `own` is the description after it, where the choice leaves a part of it open.
 */
export function attempt(setting: Setting, patch: Patch, own?: string) {
  const { trial } = state
  if (trial?.setting === setting) bringBack(trial)
  else keepTrial()
  const from = state.inputs,
    // On a described house a chosen value is a decided one: this is the only place where it is asked.
    known =
      from.example === 'mine' && decisions.includes(setting as Decision)
        ? { own: own ?? decide(from.own, setting as Decision) }
        : {},
    to = {
      ...from,
      ...patch,
      ...known,
      ...(patch.glass !== undefined && !patch.protectedU ? withGlass(from, patch.glass) : {})
    }
  if (!differs(from, to)) {
    if (!state.run || base) return launchAgain()
    return settle()
  }
  if (!state.describing) hush()
  const origin = snapshot()
  state.trial = { setting, stage: 'run', from, to, origin }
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
function bringBack({ origin: { from, ...origin } }: Trial) {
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
  if (from) base = from
  else if (!origin.run) base = { inputs: origin.inputs, files: origin.files }
}
const launchAgain = () => (base ? begin() : launch())
/** The same year once more, where the first one failed and nothing else can be shown. */
export const retry = () => launchAgain()
/** The house as it was before the trial, with its earlier changes. */
export function giveBack() {
  const { trial } = state
  if (!trial) return
  bringBack(trial)
  if (base) return begin()
  settle()
  resume()
}
/** The change on trial joins the earlier ones. */
export function keepTrial() {
  const { trial } = state
  state.trial = undefined
  if (!trial) return
  const { from } = trial.origin
  state.before = earlierOf(trial) ?? (from ? undefined : state.before)
  if (!from) return
  // The change before this one was found again by a reload, without its year: the next calculation starts with it.
  base = from
  underway = false
}
/** The visitor keeps the change. */
export function keep() {
  const from = state.trial?.origin.from
  keepTrial()
  if (from) begin()
}
/** The change just made needs no answer: it joins the others when the visitor goes on. On a described house it is a fact. */
export function goOn() {
  if (!state.trial) return
  if (state.describing) fromHere()
  else keep()
}
/** Takes one change back, whether it is the last one or an earlier one. */
export function takeBack({ key, back }: Change) {
  const { trial } = state,
    start = firstInputs(),
    earlier = trial && start && changesBetween(start, trial.from).some(item => item.key === key)
  if (trial && !earlier && changesBetween(trial.from, trial.to).some(item => item.key === key)) return giveBack()
  change(back)
}
/** Back to the starting house, whatever was changed since. */
export function restart() {
  keepTrial()
  if (state.before) return undoAll()
  // After a reload the starting house can still be without its year.
  if (base) byHand({ inputs: base.inputs, files: base.files })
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
  if (!state.describing) hush()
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
  if (state.trial) return giveBack()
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
  // A year that waited to be compared with is not asked for any more.
  if (!state.busy) base = undefined
  Object.assign(state, { before: undefined, side: 'after', delta: false })
  draw()
}
// ---- The houses: the example with its changes (0), and those of the visitor, as many as they open.
export const onScreen = () => state.houses.find(house => house.id === state.house)!
/** The house on screen as it stands, without the year of another one. */
function present(): House {
  const { inputs, files, before } = state,
    from = base && !same(base, state) ? { inputs: base.inputs, files: base.files } : undefined
  return { ...onScreen(), inputs, files, before, from, trial: undefined, run: base || stale() ? undefined : state.run }
}
/** What the house before a trial was compared with, or that house itself. Its year may still have to be calculated. */
const earlierOf = ({ origin: { before, from, run } }: Trial) => before ?? (from ? undefined : run)
/** The houses as they stand now. A trial whose year is not there yet leaves no trace. */
export function openHouses(): House[] {
  const { trial } = state,
    now: House = !trial
      ? present()
      : trial.stage === 'done'
        ? { ...present(), before: earlierOf(trial), from: trial.origin.from }
        : { ...onScreen(), ...trial.origin, from: trial.origin.from }
  return state.houses.map(house => (house.id === state.house ? now : house))
}
/** The house on screen as it leaves it, with its trial: it comes back with the same question open. */
function parked(): House {
  const { trial } = state
  if (!trial) return present()
  return {
    ...present(),
    before: trial.origin.run,
    trial,
    from: base ? { inputs: base.inputs, files: base.files } : undefined
  }
}
const park = () => state.houses.map(house => (house.id === state.house ? parked() : house))
/** The house shown before this one, for when this one cannot be calculated. */
let earlier: number | undefined
export const houseBefore = () =>
  base && !state.trial ? state.houses.find(house => house.id === earlier && house.id !== state.house) : undefined
/** Puts another house on screen as it was left. */
export function show(id: number) {
  const house = state.houses.find(item => item.id === id)
  if (!house) return
  if (id === state.house) return draw()
  if (!houseBefore()) earlier = state.house
  state.houses = park()
  put(house)
}
function put(house: House) {
  const { id, inputs, files, run, before, from, trial } = house
  stop()
  state.houses = state.houses.map(item => (item.id === id ? { ...item, used: Date.now() } : item))
  Object.assign(state, {
    house: id,
    inputs,
    files,
    before: run && before,
    trial: trial && { ...trial, stage: run ? 'done' : 'run' },
    side: 'after',
    delta: false,
    panel: trial?.setting ?? '',
    describing: false,
    drawing: false,
    busy: false,
    error: '',
    notice: '',
    told: undefined
  })
  if (run) {
    state.run = run
    return settle()
  }
  // The year on screen is that of another house: nothing is shown of this one until its own is there.
  state.run = undefined
  base = before ? { inputs: before.inputs, files: before.files, run: before } : (from ?? { inputs, files })
  begin()
}
/** A short mark of a house and what it is compared with, whatever the order of its settings. */
export function markOf({ inputs, before, from, trial }: House) {
  const start = trial?.origin.before?.inputs ?? trial?.origin.from?.inputs ?? before?.inputs ?? from?.inputs,
    text = JSON.stringify([inputs, start && differs(start, inputs) ? start : null], (_, value) =>
      value && typeof value === 'object' && !Array.isArray(value)
        ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1)))
        : value
    )
  let a = 5381,
    b = 52711
  for (let i = 0; i < text.length; i++) {
    a = (a * 33) ^ text.charCodeAt(i)
    b = (b * 31) ^ text.charCodeAt(i)
  }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36)
}
/** Something would be lost with this house: work that is in no file. */
export const holdsWork = (house: House) => {
  const now = markOf(house)
  return now !== house.start && now !== house.saved
}
const firstMark = markOf(state.houses[0])
state.houses[0].start = firstMark
/** The house on screen was written to a file. */
export function markSaved() {
  const now = openHouses().find(({ id }) => id === state.house)!
  state.houses = state.houses.map(house => (house.id === state.house ? { ...house, saved: markOf(now) } : house))
}
/** Whether these are the example as it opens: it has its place already. */
const isFirst = (house: House) => markOf(house) === firstMark
/** The note closes. */
export function hush() {
  state.told = undefined
}
/** Numbers follow the time, so that two tabs give no two houses the same one. */
let last = 0
export const newId = () => (last = Math.max(Date.now(), last + 1))
/** The least number that no described house without a name has. */
function nextNth(houses: readonly House[]) {
  const taken = houses.filter(({ origin }) => origin === 'described').map(({ nth }) => nth ?? 1)
  let nth = 1
  while (taken.includes(nth)) nth++
  return nth
}
/** More than this are not kept: the ones that are in a file, or as they were opened, make place. */
const mostHouses = 30
function trimmed(houses: House[]) {
  const idle = houses
      .filter(house => house.id && house.id !== state.house && !house.given && !holdsWork(house))
      .sort((a, b) => (a.used ?? 0) - (b.used ?? 0)),
    gone = new Set(idle.slice(0, Math.max(0, houses.length - mostHouses)).map(({ id }) => id))
  return houses.filter(({ id }) => !gone.has(id))
}
/** Opens a house beside the others. The same one, left as it was, is not opened again. */
export function adopt(made: Omit<House, 'id'>) {
  const all = openHouses(),
    house: House = { ...made, id: newId() },
    mark = markOf(house)
  house.start = mark
  // On a first visit nothing is calculated yet: a link to the example as it is starts its year like any other house.
  // A change whose year is not there yet is in no mark, so with one on screen the house is another one.
  const settled = (state.run || base) && state.trial?.stage !== 'run',
    known = isFirst(house)
      ? all.find(item => !item.id && isFirst(item))
      : all.find(item => item.id && markOf(item) === mark && item.content === house.content)
  if (known && (settled || known.id !== state.house)) return show(known.id)
  // The example of a link takes its place when nobody changed the one that is there.
  if (isFirst(house) && known) return begun(known)
  if (house.origin === 'described') house.nth = nextNth(all)
  begun(house)
}
/** Puts a house that is new here on screen. */
function begun(house: House) {
  const others = park().filter(({ id }) => id !== house.id)
  if (house.id !== state.house) earlier = state.house
  state.houses = trimmed([...others, { ...house, used: Date.now() }])
  put(house)
}
/** The example as it opens. What was changed in it can be taken back while the note stands. */
export function freshExample() {
  const was = park().find(({ id }) => !id)
  begun({ ...firstHouse(), start: firstMark })
  if (was && holdsWork(was)) state.told = { what: 'removed', house: was, shown: true }
  draw()
}
/** Takes a house off the list. It can be put back while the note stands. */
export function removeHouse(id: number) {
  const house = park().find(item => item.id === id),
    shown = id === state.house
  if (!house || !id) return
  state.houses = park().filter(item => item.id !== id)
  if (shown) put(state.houses.find(item => !item.id)!)
  state.told = { what: 'removed', house, shown }
  draw()
}
/** Puts the house back that was just removed, on screen when it was there. */
export function putBack() {
  const { told } = state
  if (told?.what !== 'removed') return
  const { house, shown } = told
  state.told = undefined
  if (shown) return begun(house)
  state.houses = [...state.houses, house]
  draw()
}
/** The visitor names a house. Without a name it has the one it came with. */
export function rename(id: number, given: string) {
  const name = given.trim().slice(0, 60) || undefined
  state.houses = state.houses.map(house => (house.id === id ? { ...house, given: name } : house))
  draw()
}
/** Houses that another tab changed, or an earlier visit left. The one on screen stays as it is here. */
export function takeIn(houses: readonly House[], gone: readonly number[] = []) {
  const theirs = houses.filter(({ id }) => id && id !== state.house),
    ids = new Set([...theirs.map(({ id }) => id), ...gone.filter(id => id && id !== state.house)])
  state.houses = [...state.houses.filter(({ id }) => !ids.has(id)), ...theirs]
}
/**
 * The houses of a tab of an earlier version of the page: that of the visitor was number 1 there, and those that it had
 * replaced had the same number.
 */
export function renumbered(houses: House[], shownId: number) {
  const list = houses.map(house => {
      // A declaration could once be written over the example.
      const own = !house.id && ['mine', 'custom'].includes(house.inputs.example) && !isExample(house.inputs)
      if (!house.id && !own) return { was: house.id, house }
      return {
        was: house.id,
        house: {
          ...house,
          id: house.id > 1e9 ? house.id : newId(),
          origin: house.origin === 'own' ? ('declaration' as const) : house.origin
        }
      }
    }),
    now = list.find(({ was }) => was === shownId) ?? list[0],
    all = list.map(({ house }) => house),
    // Two houses can have had number 0, when a changed example was replaced: the first one is the example.
    example = all.find(({ id }) => !id) ?? { ...firstHouse(), start: firstMark },
    others = all
      .filter(house => house !== example)
      .map(house => (house.id ? house : { ...house, id: newId(), origin: 'link' as const }))
  return {
    houses: [example, ...others],
    house: now && now.house !== example ? (others.find(house => house.inputs === now.house.inputs)?.id ?? 0) : 0
  }
}
/** The houses of an earlier visit to this tab, with the one that was on screen. */
export function reopen(houses: House[], id: number) {
  state.houses = houses
  put(houses.find(house => house.id === id) ?? houses[0])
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
  if (patch.fig || patch.near !== undefined || patch.describing === false) hush()
  Object.assign(state, other ? { layer: '' } : {}, patch.describing === false ? { drawing: false } : {}, patch)
  if (state.near && state.hour === undefined && state.run) emit('hour')
  // Another figure may not count the time on screen. A time that is asked for with it stays.
  if (other && patch.near === undefined && patch.period === undefined && patch.hour === undefined) emit('figure')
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
