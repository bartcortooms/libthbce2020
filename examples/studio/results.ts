// Figures of whole years that are already known, and the workers that find the missing ones. The page brings a table
// calculated when it was built. Every figure only answers for the house it was calculated for, which its name states.
import { createWorker } from '../studio-worker-factory.ts'
import { signature } from './options.ts'
import { canBeQuick, engineBytes, giveUp, keepQuick, quickFigures, quickOf } from './quick.ts'
import { besideTheYear, spareWorkers } from './screen.ts'
import { isDeclaration } from './house-kind.ts'
import { NotLoaded, savesData } from './pieces.ts'
import { isWhole, whole } from './whole.ts'
import type { Answer, Figure, Figures, Inputs, Order, Request, WeatherFiles } from './types.ts'

/** The figures of a house. A list on one figure needs no other, so a year can be known in part. */
interface Known extends Figures {
  parts?: Set<Figure> | undefined
}
const known = new Map<string, Known>()
export function remember(inputs: Inputs, figures: Figures, files?: WeatherFiles, fig?: Figure) {
  const name = signature(inputs, files),
    { values, limits, over, parts, makeUp, dhOf, tooLow } = known.get(name) ?? {
      ...{ values: {}, limits: {}, over: {}, makeUp: undefined, dhOf: undefined, tooLow: undefined },
      parts: new Set<Figure>()
    }
  // Without its parts it is whole already.
  if (fig && !parts) return
  if (fig) parts!.add(fig)
  // Cep needs the summer of DH, so both come together: with Bbio beside them the year is whole.
  if (fig === 'cep') parts!.add('dh')
  known.set(name, {
    values: { ...values, ...figures.values },
    limits: { ...limits, ...figures.limits },
    over: { ...over, ...figures.over },
    parts: !fig || parts!.size === 3 ? undefined : parts,
    makeUp: figures.makeUp ?? makeUp,
    dhOf: figures.dhOf ?? dhOf,
    tooLow: figures.values.cep === undefined ? tooLow : figures.tooLow
  })
}
/** The figures of a house, when all of them are known or when `fig` is. */
export const knownFor = (inputs: Inputs, files?: WeatherFiles, fig?: Figure): Figures | undefined =>
  libraryOf(signature(inputs, files), fig)
function libraryOf(name: string, fig?: Figure): Figures | undefined {
  const found = known.get(name)
  return found && (!found.parts || (fig && found.parts.has(fig))) ? found : undefined
}
/** How the page looks at them: of a building in parts it shows the DH of one. */
let look = (figures: Figures | undefined) => figures
export const lookWith = (way: typeof look) => {
  look = way
}
/** The same figures as they are shown: those of the library alone, for a house that the visitor has chosen. */
export const chosenFigures = (inputs: Inputs, files?: WeatherFiles, fig?: Figure) => look(knownFor(inputs, files, fig))
/** One figure of a house that could be chosen. Until the library has calculated it, that of the fast calculation will do. */
export function figuresFor(inputs: Inputs, files?: WeatherFiles, fig?: Figure) {
  const name = signature(inputs, files)
  return look(libraryOf(name, fig) ?? (fig && quickFigures(name, fig, other => libraryOf(other, fig))))
}
/**
 * The figure as it stands beside a choice. The DH of the two calculations can be some degree-hours apart (`sameDh`), and a
 * figure that moves by that looks like a mistake. So there DH waits for the library, and does not change once it is there.
 */
export function shownFigures(inputs: Inputs, files: WeatherFiles | undefined, fig: Figure | undefined) {
  const found = figuresFor(inputs, files, fig)
  return fig === 'dh' && found?.fast ? undefined : found
}
/**
 * The figure of the fast calculation alone. What is best and what is worst is found by it, against the same figure of the
 * house itself: it does not move when the library has calculated a choice as well.
 */
export const quickFor = (inputs: Inputs, files: WeatherFiles | undefined, fig: Figure) =>
  look(quickOf(signature(inputs, files), fig))
/** The table written by `build.js`: { name: { values, limits, over } }. */
export function embed() {
  const node = document.getElementById('known-results')
  if (node)
    for (const [name, figures] of Object.entries<Figures>(JSON.parse(node.textContent))) known.set(name, figures)
}

/** One figure of one house. Without `fig` it is the whole year. */
export interface Probe {
  inputs: Inputs
  files: WeatherFiles
  fig?: Figure | undefined
  /** What the figures are made of is asked for as well. That takes the whole year. */
  parts?: boolean | undefined
  /** The fast calculation will do, where it knows the house. `beside` asks for it also where the library's figure is there. */
  quick?: true | 'beside' | undefined
}
/** What the workers need from the page: a house as they take it, and whom to tell of a new figure. */
interface Means {
  request: (inputs: Inputs, files: WeatherFiles) => Promise<Request>
  changed: () => void
  /** The year on screen is being calculated: it comes first. */
  busy: () => boolean
  /** The weather of a house did not come. Nothing more is asked for until `again`. */
  lost?: (error: NotLoaded) => void
}
/** A probe with the name of its house, which takes a while to find. It holds for the rules that are chosen now. */
interface Wanted extends Probe {
  name: string
}
const wanted = (probe: Probe): Wanted => ({ ...probe, name: signature(probe.inputs, probe.files) })
let queue: Wanted[] = [],
  means: Means | undefined,
  resting: ReturnType<typeof setTimeout> | undefined,
  /** A part of the page did not come. Asking for it at every drawing would never end. */
  stopped = false
/** What a worker is busy with. */
interface Task {
  names: readonly string[]
  quick: boolean
}
/** The workers stay, with the weather they have read. Each has one task at a time. */
const crew = new Map<Worker, Task | undefined>()
/** Those that have the engine of the fast calculation. */
const equipped = new WeakSet<Worker>()
const taskOf = ({ name, fig, parts }: Wanted) => name + (fig ?? '') + (parts ? '+' : '')
const quickTask = ({ name }: Wanted) => name + '~'
const isQuick = ({ name, quick }: Wanted) => Boolean(quick) && canBeQuick(name)
const missing = (probe: Wanted) => {
  const { name, fig, parts, quick } = probe
  if (quick === 'beside' && isQuick(probe)) return true
  const found = libraryOf(name, fig) ?? (quick && fig ? quickOf(name, fig) : undefined)
  return !found || Boolean(parts && !found.makeUp)
}
/**
 * Whether these figures come at once: the fast calculation has not refused any that is still missing, nor the house itself,
 * which is most often refused for what its variants have as well.
 */
export function comesSoon(probes: readonly Probe[], { inputs, files }: Pick<Probe, 'inputs' | 'files'>, fig: Figure) {
  const name = signature(inputs, files)
  return (canBeQuick(name) || Boolean(quickOf(name, fig))) && probes.map(wanted).filter(missing).every(isQuick)
}

/**
 * The probes that the page wants now, the most wanted first. A new list takes the place of the one before: what is
 * under way is finished, because it is short and somebody will want it.
 */
export function want(probes: Probe[], by: Means) {
  means = by
  queue = probes.map(wanted).filter(missing)
  // The figures of the opening are all in the page. A second one beside them is not worth the weather to who saves data.
  if (savesData() && queue.every(({ quick }) => quick === 'beside')) queue = []
  resume()
}
/** Houses of one task: few enough that the list fills while one looks, and that a change does not wait for them. */
const together = 6
/** The next houses for the fast calculation. It gives all figures of a house, so each is asked for once. */
function nextQuick(): Wanted[] {
  const taken = new Set([...crew.values()].flatMap(task => task?.names ?? [])),
    batch: Wanted[] = []
  for (const probe of queue) {
    const name = quickTask(probe)
    if (!isQuick(probe) || !missing(probe) || taken.has(name)) continue
    taken.add(name)
    if (batch.push(probe) === together) break
  }
  return batch
}
/** The next year for the library. */
function nextYear(): Wanted | undefined {
  const tasks = [...crew.values()]
  // What the fast calculation gives is there in a moment, and comes first.
  if (tasks.some(task => task?.quick)) return
  // One worker more than this is there for it, so that it never waits for a whole year.
  if (tasks.filter(Boolean).length >= spareWorkers()) return
  const at = queue.findIndex(
    probe => !isQuick(probe) && missing(probe) && !tasks.some(task => task?.names.includes(taskOf(probe)))
  )
  return at < 0 ? undefined : queue.splice(at, 1)[0]
}
/** Houses that somebody has under the hand: they come before all else. */
interface Urgent {
  probes: readonly Wanted[]
  request: Means['request']
  /** How long one house took, in ms, unless the engine had to start first. */
  told: (took?: number) => void
}
let paused = false
/** Those that wait for a worker: one for a slider, and one for the house on screen. A newer one takes the place of the older. */
const urgent = new Map<'hand' | 'house', Urgent>()
/** Those on their way. Nobody waits for them in vain when the workers are sent away. */
const underWay = new Set<Urgent>()
/** Asks the fast calculation for these houses at once. A slider asks one thing at a time, and waits for `told`. */
export function hurry(by: 'hand' | 'house', probes: readonly Probe[], request: Means['request'], told: Urgent['told']) {
  urgent.set(by, { probes: probes.map(wanted), request, told })
  resume()
}
/** While a slider is in the hand nothing else is started, so that its figures find a worker free. */
export function pause(yes: boolean) {
  if (paused === yes) return
  paused = yes
  if (!yes) resume()
}
async function workUrgent(mine: Urgent) {
  const take = () => {
    for (const [by, order] of urgent) if (order === mine) urgent.delete(by)
  }
  let worker: Worker | undefined
  try {
    const idle = [...crew].filter(([, task]) => !task).map(([one]) => one)
    worker =
      idle.find(one => equipped.has(one)) ?? idle[0] ?? (crew.size <= spareWorkers() ? createWorker() : undefined)
  } catch {
    // The browser gives no worker: there is no estimate then.
    take()
    await undefined
    return mine.told()
  }
  // The next worker that is done takes it.
  if (!worker) return
  clearTimeout(resting)
  take()
  underWay.add(mine)
  const known = equipped.has(worker),
    from = performance.now()
  await workQuick(worker, mine.probes, {
    request: mine.request,
    changed: () => {},
    busy: () => false,
    lost: error => means?.lost?.(error)
  })
  if (!underWay.delete(mine)) return
  mine.told(known ? (performance.now() - from) / mine.probes.length : undefined)
}

/** Once more, after a part of the page did not come. */
export function again() {
  stopped = false
  resume()
}
/** The worker is free, and what it was to find stays unknown: the house is not to blame. */
function lose(worker: Worker, error: NotLoaded, { lost }: Means) {
  stopped = true
  if (crew.has(worker)) crew.set(worker, undefined)
  lost?.(error)
}
/** Gives every free worker its next task. */
export function resume() {
  if (stopped) return
  if (urgent.size) {
    if (!isWhole()) return void whole().then(resume)
    for (const order of [...urgent.values()]) void workUrgent(order)
  }
  if (!means || paused) return
  clearTimeout(resting)
  const busy = means.busy()
  if (busy && !besideTheYear()) return
  if (!isWhole()) return void whole().then(resume)
  const idle = [...crew].filter(([, task]) => !task).map(([worker]) => worker),
    free = () => idle.pop() ?? (crew.size <= spareWorkers() ? createWorker() : undefined)
  for (;;) {
    if (!idle.length && crew.size > spareWorkers()) return
    const batch = nextQuick(),
      year = batch.length || busy ? undefined : nextYear()
    if (batch.length) void workQuick(free()!, batch, means)
    else if (year) void work(free()!, year, means)
    else break
  }
  // Nothing left to do: the memory of the workers goes back after a while. While one of them is busy nobody goes, however
  // long it takes: a computer that sleeps for a minute must not lose the years that are under way or still to come.
  if (!busy && [...crew.values()].every(task => !task)) {
    // One clock at most: a second one could not be stopped, and would send the workers away in the middle of a year.
    clearTimeout(resting)
    resting = setTimeout(dismiss, 60_000)
  }
}
/** Sends every worker away. What they found is kept. */
export function dismiss() {
  clearTimeout(resting)
  for (const worker of crew.keys()) worker.terminate()
  crew.clear()
  queue = []
  urgent.delete('house')
  const lost = [...underWay]
  underWay.clear()
  for (const { told } of lost) told()
}
/** One order and its answer. */
const ask = <Type extends 'probe' | 'quick'>(worker: Worker, order: Order) =>
  new Promise<Extract<Answer, { type: Type }>>((resolve, reject) => {
    worker.onerror = error => reject(new Error(error.message))
    worker.onmessage = ({ data }: MessageEvent<Answer>) =>
      data.type === 'error' ? reject(new Error(data.message)) : resolve(data as Extract<Answer, { type: Type }>)
    worker.postMessage(order)
  })
/** The worker is free again, unless it was sent away. */
function done(worker: Worker, changed: () => void) {
  if (!crew.has(worker)) return
  crew.set(worker, undefined)
  resume()
  changed()
}
async function work(worker: Worker, probe: Wanted, by: Means) {
  const { request, changed } = by
  const { inputs, files, fig, parts } = probe
  crew.set(worker, { names: [taskOf(probe)], quick: false })
  try {
    const order = await request(inputs, files)
    if (order.missing !== undefined) throw new Error(order.missing)
    // An envelope has one figure, and a declaration of the visitor's own may be one.
    const part = order.shell || isDeclaration(inputs) ? undefined : fig
    const { figures } = await ask<'probe'>(worker, {
      ...{ type: 'probe', house: order.house, fig: part, parts },
      ...order.weather
    })
    remember(inputs, figures, files, part)
  } catch (error) {
    if (error instanceof NotLoaded) return lose(worker, error, by)
    // One house that cannot be calculated leaves a gap in the list, not an end to it.
    remember(inputs, { values: {}, limits: {}, over: {}, makeUp: {} }, files)
  }
  done(worker, changed)
}
/** Several houses at once, by the fast calculation. What it refuses, the library calculates. */
async function workQuick(worker: Worker, probes: readonly Wanted[], by: Means) {
  const { request, changed } = by
  crew.set(worker, { names: probes.map(quickTask), quick: true })
  let engine: Awaited<ReturnType<typeof engineBytes>> | undefined
  try {
    if (!equipped.has(worker)) engine = await engineBytes()
  } catch (error) {
    // Without it the library calculates everything. Of the weather the page says that it did not come, of this it does not.
    console.warn(error)
    giveUp(error)
    return done(worker, changed)
  }
  try {
    // A house that cannot be declared, or whose weather is missing, is refused there as well.
    const orders = await Promise.all(
      probes.map(({ inputs, files }) =>
        request(inputs, files).catch(error => {
          if (error instanceof NotLoaded) throw error
        })
      )
    )
    equipped.add(worker)
    const { found } = await ask<'quick'>(worker, {
      ...{ type: 'quick', engine },
      list: orders.map(order => (order?.house && order.weather ? { house: order.house, ...order.weather } : undefined))
    })
    if (found) probes.forEach(({ name }, i) => keepQuick(name, found[i] ?? {}))
    else giveUp()
  } catch (error) {
    if (error instanceof NotLoaded) return lose(worker, error, by)
    // Without it the page works as before.
    console.warn(error)
    giveUp()
  }
  done(worker, changed)
}
