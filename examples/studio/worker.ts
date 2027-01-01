// The annual calculation, away from the page: it lives in a worker, which holds the hourly records of one house at a
// time, the last one it calculated. What becomes of a result on screen is decided in store.ts.
import { isShell } from '../../dist/index.js'
import { mark, rules } from './rules.ts'
import { createWorker } from '../studio-worker-factory.ts'
import { hasOfficeCep, hasOfficeDh, isExpanded } from './compile.ts'
import { declare, siteOfDeclaration } from './model.ts'
import { figuresOfRun, mains } from './figures.ts'
import { makeUpOf } from './make-up.ts'
import { savesData } from './pieces.ts'
import { remember } from './results.ts'
import { spareWorkers } from './screen.ts'
import { L } from './i18n.ts'
import { openYears, yearsNow } from './weather.ts'
import { plainCsv, sourceOf } from './weather-file.ts'
import { isLeftOpen } from './uses.ts'
import { isWhole, whole } from './whole.ts'
import type {
  Answer,
  Figure,
  HourRecord,
  Inputs,
  Part as BuildingPart,
  Request,
  Rules,
  Run,
  State,
  Site,
  WeatherFiles
} from './types.ts'
import type { DesignInput, Progress } from '../../dist/index.js'

/** What the page is told of a calculation, besides its result. */
interface Listener {
  progress: (share: number, done: Partial<Record<Figure, number>>, doing: State['doing']) => void
  /** A figure of the year is there before the rest. It is among those of results.ts. */
  early: () => void
  failed: (message: string, error?: unknown) => void
  /** A file has to be chosen first: the sentence that says which. */
  missing: (words: string) => void
  /** The records of a day have come. */
  day: () => void
  /** The records of an earlier house can be asked for again. */
  ready: () => void
}
let tell: Listener
export const listen = (listener: Listener) => {
  tell = listener
}

/** The run that the worker is busy with. A silent one only brings back the records of `target`. */
type Job = AskedJob | { silent: true; target: Run }
interface AskedJob extends Omit<Run, 'report' | 'curves'> {
  silent?: undefined
  target?: undefined
  order: Wanted
}
/** The year asked for last, and what becomes of it. */
interface Wanted {
  name: string | undefined
  part: Part | undefined
  then: (run: Run) => void
}
/** One of several years of a change: [the first, from 0, how many]. */
export type Part = [done: number, total: number]
let worker: Worker | undefined,
  number = 0,
  held: Run | undefined,
  job: Job | undefined,
  wanted: Wanted | undefined
/** By day and, where a building has parts, by the part that they are of. */
const days = new Map<string, HourRecord[]>(),
  pending = new Set<string>(),
  keyOf = (day: number, part: BuildingPart | undefined) => day + '.' + (part ?? '')
// Years stay in memory, so going back to one is immediate. Each takes some 3 MB. The first is the one looked at last.
const recent: { name: string; run: Run }[] = []
const most = () => (spareWorkers() > 1 ? 20 : 10)
function put(name: string, run: Run) {
  const at = recent.findIndex(item => item.name === name)
  if (at >= 0) recent.splice(at, 1)
  recent.unshift({ name, run })
  recent.length = Math.min(recent.length, most())
}
/** The same settings give the same name in whatever order they stand: a house that was read back has another. */
const nameOf = (inputs: Inputs, by: Rules = rules()) =>
  inputs.climate === 'csv'
    ? undefined
    : JSON.stringify(Object.entries(inputs).sort(([a], [b]) => (a < b ? -1 : 1))) + mark(by)
export const recall = (inputs: Inputs) => {
  const name = nameOf(inputs),
    run = name && recent.find(item => item.name === name)?.run
  if (name && run) put(name, run)
  return run
}

/** A year that was calculated elsewhere joins those in memory. Its hours are calculated again when they are asked for. */
export function recognize(run: Run) {
  const name = nameOf(run.inputs, run.rules)
  if (name && !recent.some(item => item.name === name)) put(name, run)
}

function stop() {
  worker?.terminate()
  worker = undefined
  held = undefined
  days.clear()
  pending.clear()
}
function fail(message: string, error?: unknown) {
  stop()
  wanted = undefined
  job = undefined
  tell.failed(message, error)
}
/** The year is gone through once for each figure, in this order. */
const passes: [mode: Progress['mode'], figure: Figure][] = [
  ['bbio', 'bbio'],
  ['dh', 'dh'],
  ['thc', 'cep']
]
/** The month in which the next hour is calculated, from 0. */
const monthAt = (hour: number) => new Date(Date.UTC(2021, 0, 1 + Math.min(364, Math.floor(hour / 24)))).getUTCMonth()
const passesOf = ({ house, shell, rules: by }: Pick<Run, 'house' | 'shell' | 'rules'>) =>
  passes.slice(0, shell ? 1 : hasOfficeDh(house) && (!hasOfficeCep(house) || isLeftOpen(house, by)) ? 2 : 3)
function engine(): Worker {
  if (worker) return worker
  worker = createWorker()
  // Before the first change nobody waits for it: then it is only tried again.
  worker.onerror = error => (job || wanted || pending.size ? fail(error.message) : stop())
  worker.onmessage = ({ data }: MessageEvent<Answer>) => {
    if (data.run !== number) return
    if (data.type === 'error') return fail(data.message)
    if (data.type === 'progress' && !job?.silent) {
      const { order, shell, house, rules: by } = job as AskedJob,
        [years, total] = order.part ?? [0, 1],
        under = passesOf({ house, shell, rules: by }),
        pass = under.findIndex(([mode]) => mode === data.mode),
        at = pass + data.completed / data.total
      tell.progress(
        (years + Math.min(1, at / under.length)) / total,
        Object.fromEntries(under.map(([, figure], i) => [figure, (years + Math.max(0, Math.min(1, at - i))) / total])),
        under[pass] && { fig: under[pass][1], month: monthAt(data.hour ?? data.completed) }
      )
    }
    if (data.type === 'early' && !job?.silent) {
      const { inputs, files, shell } = job as AskedJob
      // An envelope has one figure, which then comes with the result.
      if (!shell)
        for (const fig of mains) if (data.figures.values[fig] !== undefined) remember(inputs, data.figures, files, fig)
      tell.early()
    }
    if (data.type === 'result') {
      // Only a run that was asked for brings a result.
      const { silent, order, target, ...made } = job as AskedJob
      job = undefined
      if (silent) held = target
      else {
        held = { ...made, shell: data.shell, report: data.report, curves: data.curves, parts: data.parts }
        const name = nameOf(held.inputs)
        if (name) put(name, held)
        remember(held.inputs, { ...figuresOfRun(held), makeUp: makeUpOf(held.report) }, held.files)
      }
      days.clear()
      pending.clear()
      if (silent) return tell.ready()
      wanted = undefined
      order.then(held!)
    }
    if (data.type === 'day') {
      const key = keyOf(data.day, data.part)
      pending.delete(key)
      days.set(key, data.rows)
      tell.day()
    }
  }
  return worker
}

/** Stops the year being calculated. */
export function halt() {
  number++
  wanted = undefined
  if (job) {
    job = undefined
    stop()
  }
}

const climateFile = async (file: File) => {
  const text = await file.text()
  return { csv: plainCsv(text), id: file.name, source: sourceOf(file.name, text) }
}
const isEnvelope = (house: ReturnType<typeof declare>) =>
  isShell(house as DesignInput) || (isExpanded(house) && !hasOfficeDh(house))
/** What of the bundled weather a house is calculated with. */
const weatherOf = (house: ReturnType<typeof declare>, inputs: Inputs, by: Rules) => {
  const site = siteOfDeclaration(house) as Site
  return [(site.climateZone ?? site.zone)!, inputs.future, by] as const
}
const withYears = (
  house: ReturnType<typeof declare>,
  { thBC, thD }: Awaited<ReturnType<typeof openYears>>,
  by: Rules
): Request => {
  const shell = isEnvelope(house)
  return { house, shell, weather: { rules: by, ...(shell ? { thBC: { ...thBC, bbioOnly: true } } : { thBC, thD }) } }
}
/** The same at once, where the page has all that it takes. */
function requestNow(inputs: Inputs, by: Rules = rules()) {
  if (!isWhole() || inputs.climate === 'csv') return
  const house = declare(inputs),
    years = yearsNow(...weatherOf(house, inputs, by))
  return years && withYears(house, years, by)
}
/** The request for one annual run by the rules that are chosen or by others, or a sentence that says which file is missing. */
export async function request(inputs: Inputs, files: WeatherFiles, by: Rules = rules()): Promise<Request> {
  // Whoever asks starts a worker next, and its code is in the last part of the page.
  await whole()
  const house = declare(inputs),
    shell = isEnvelope(house)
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
      weather: {
        rules: by,
        ...(shell ? { thBC: { ...thBC, bbioOnly: true } } : { thBC, thD: await climateFile(files.d!) })
      }
    }
  }
  return withYears(house, await openYears(...weatherOf(house, inputs, by)), by)
}

/**
 * Calculates a year. `then` gets it, unless another calculation was asked for in the meantime. The same year, asked for
 * again while it is on its way, is not started again: it goes to the one who asked last.
 */
export async function compute(inputs: Inputs, files: WeatherFiles, then: (run: Run) => void, part?: Part) {
  const name = nameOf(inputs)
  if (wanted && name && wanted.name === name) return void Object.assign(wanted, { then, part })
  halt()
  const mine = number,
    order: Wanted = { name, part, then }
  wanted = order
  try {
    let asked = requestNow(inputs)
    if (!asked) {
      await whole()
      if (mine !== number) return
      // The worker starts while the weather is fetched and unpacked.
      engine()
      asked = await request(inputs, files)
    }
    const { house, shell, weather, missing } = asked
    if (mine !== number) return
    if (missing) {
      wanted = undefined
      return tell.missing(missing)
    }
    job = { inputs: { ...inputs }, files, house: house!, rules: rules(), shell: shell!, order }
    held = undefined
    days.clear()
    pending.clear()
    engine().postMessage({ type: 'run', run: mine, house, ...weather })
  } catch (error) {
    // Whoever asks hears of it once it is done with its own part: a change on trial stands before its year can fail.
    await undefined
    if (mine === number) fail((error as Error).message, error)
  }
}

/** The figures that a year will bring for a house. */
export function awaited(inputs: Inputs): Figure[] {
  try {
    const house = declare(inputs)
    return passesOf({ house, shell: isEnvelope(house), rules: rules() }).map(([, figure]) => figure)
  } catch {
    // What is wrong with it is said where it is calculated.
    return [...mains]
  }
}
/** Starts the worker with the weather of the house on screen, before anything is asked of it. */
export async function makeReady(inputs: Inputs) {
  const idle = () => !worker && !wanted && !job
  if (!idle() || savesData()) return
  try {
    const { house, weather } = await request(inputs, {})
    if (house && idle()) engine().postMessage({ type: 'weather', house, ...weather })
  } catch (error) {
    // The first change asks for the same, and says what is wrong.
    console.warn(error)
  }
}

// ---- The full record of one hour, fetched by day
export const recordAt = (run: Run | undefined, hour: number) =>
  run && held === (run.whole ?? run) ? days.get(keyOf(Math.floor(hour / 24), run.part))?.[hour % 24] : undefined
export function fetchDay(run: Run, day: number) {
  if (job) return
  const { whole: year = run, part } = run,
    key = keyOf(day, part)
  if (held !== year) return hold(year)
  if (days.has(key) || pending.has(key)) return
  pending.add(key)
  engine().postMessage({ type: 'day', day, part, run: number })
}
/** Another house was calculated since: this one runs again, unseen, for the sake of its records. */
async function hold(run: Run) {
  const mine = ++number
  try {
    const { house, weather } = await request(run.inputs, run.files, run.rules)
    if (mine !== number) return
    job = { silent: true, target: run }
    engine().postMessage({ type: 'run', run: mine, house, ...weather })
  } catch (error) {
    if (mine === number) fail((error as Error).message, error)
  }
}
