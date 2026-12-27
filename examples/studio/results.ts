// Figures of whole years that are already known, and the workers that find the missing ones. The page brings a table
// calculated when it was built. Every figure only answers for the house it was calculated for, which its name states.
import { createWorker } from '../studio-worker-factory.ts'
import { signature } from './options.ts'
import { spareWorkers } from './screen.ts'
import { isDeclaration } from './house-kind.ts'
import { isWhole, whole } from './whole.ts'
import type { Answer, Figure, Figures, Inputs, Request, WeatherFiles } from './types.ts'

/** The figures of a house. A list on one figure needs no other, so a year can be known in part. */
interface Known extends Figures {
  parts?: Set<Figure> | undefined
}
const known = new Map<string, Known>()
export function remember(inputs: Inputs, figures: Figures, files?: WeatherFiles, fig?: Figure) {
  const name = signature(inputs, files),
    { values, limits, over, parts, makeUp, dhOf } = known.get(name) ?? {
      ...{ values: {}, limits: {}, over: {}, makeUp: undefined, dhOf: undefined },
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
    dhOf: figures.dhOf ?? dhOf
  })
}
/** The figures of a house, when all of them are known or when `fig` is. */
export function knownFor(inputs: Inputs, files?: WeatherFiles, fig?: Figure): Figures | undefined {
  const found = known.get(signature(inputs, files))
  return found && (!found.parts || (fig && found.parts.has(fig))) ? found : undefined
}
/** How the page looks at them: of a building in two parts it shows the DH of one. */
let look = (figures: Figures | undefined) => figures
export const lookWith = (way: typeof look) => {
  look = way
}
/** The same figures as they are shown. */
export const figuresFor = (inputs: Inputs, files?: WeatherFiles, fig?: Figure) => look(knownFor(inputs, files, fig))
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
}
/** What the workers need from the page: a house as they take it, and whom to tell of a new figure. */
interface Means {
  request: (inputs: Inputs, files: WeatherFiles) => Promise<Request>
  changed: () => void
  /** The year on screen is being calculated: it comes first. */
  busy: () => boolean
}
let queue: Probe[] = [],
  means: Means | undefined,
  resting: ReturnType<typeof setTimeout> | undefined
/** The workers stay, with the weather they have read. Each has one probe at a time. */
const crew = new Map<Worker, string | undefined>()
const nameOf = ({ inputs, files, fig, parts }: Probe) => signature(inputs, files) + (fig ?? '') + (parts ? '+' : '')
const missing = ({ inputs, files, fig, parts }: Probe) => {
  const found = knownFor(inputs, files, fig)
  return !found || Boolean(parts && !found.makeUp)
}

/**
 * The probes that the page wants now, the most wanted first. A new list takes the place of the one before: what is
 * under way is finished, because it is short and somebody will want it.
 */
export function want(probes: Probe[], by: Means) {
  means = by
  queue = probes.filter(missing)
  resume()
}
/** Gives every free worker its next probe. */
export function resume() {
  if (!means || means.busy()) return
  if (!isWhole()) return void whole().then(resume)
  clearTimeout(resting)
  const idle = [...crew].filter(([, name]) => name === undefined).map(([worker]) => worker)
  for (;;) {
    const at = queue.findIndex(probe => missing(probe) && ![...crew.values()].includes(nameOf(probe)))
    if (at < 0) break
    const worker = idle.pop() ?? (crew.size < spareWorkers() ? createWorker() : undefined)
    if (!worker) return
    void work(worker, queue.splice(at, 1)[0], means)
  }
  // Nothing left to do: the memory of the workers goes back after a while.
  resting = setTimeout(dismiss, 60_000)
}
/** Sends every worker away. What they found is kept. */
export function dismiss() {
  clearTimeout(resting)
  for (const worker of crew.keys()) worker.terminate()
  crew.clear()
}
async function work(worker: Worker, probe: Probe, { request, changed }: Means) {
  const { inputs, files, fig, parts } = probe
  crew.set(worker, nameOf(probe))
  try {
    const order = await request(inputs, files)
    if (order.missing !== undefined) throw new Error(order.missing)
    // An envelope has one figure, and a declaration of the visitor's own may be one.
    const part = order.shell || isDeclaration(inputs) ? undefined : fig
    const figures = await new Promise<Figures>((resolve, reject) => {
      worker.onerror = error => reject(new Error(error.message))
      worker.onmessage = ({ data }: MessageEvent<Answer>) =>
        data.type === 'error' ? reject(new Error(data.message)) : resolve((data as { figures: Figures }).figures)
      worker.postMessage({ type: 'probe', house: order.house, fig: part, parts, ...order.weather })
    })
    remember(inputs, figures, files, part)
  } catch {
    // One house that cannot be calculated leaves a gap in the list, not an end to it.
    remember(inputs, { values: {}, limits: {}, over: {}, makeUp: {} }, files)
  }
  if (!crew.has(worker)) return
  crew.set(worker, undefined)
  resume()
  changed()
}
