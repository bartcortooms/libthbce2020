// Figures of whole-year runs that are already known, and the runs that find the missing ones. The page brings a table
// calculated when it was built. Every figure only answers for the house it was calculated for, which its name states.
import { createWorker } from '../studio-worker-factory.ts'
import { signature } from './options.ts'
import { spareWorkers } from './screen.ts'
import type { Answer, Figures, Inputs, Request, WeatherFiles, WorkerInput } from './types.ts'

const known = new Map<string, Figures>()
export const remember = (inputs: Inputs, figures: Figures, files?: WeatherFiles) =>
  known.set(signature(inputs, files), figures)
export const figuresFor = (inputs: Inputs, files?: WeatherFiles) => known.get(signature(inputs, files))
/** The table written by `build.js`: { name: { values, limits, over } }. */
export function embed() {
  const node = document.getElementById('known-results')
  if (node)
    for (const [name, figures] of Object.entries<Figures>(JSON.parse(node.textContent))) known.set(name, figures)
}

/** Several houses calculated one after the other, beside the house on screen. One such series runs at a time. */
export const series = { busy: false, done: 0, total: 0, name: '', error: '' }
let workers: Worker[] = [],
  token = 0
export function cancelSeries() {
  token++
  for (const worker of workers) worker.terminate()
  workers = []
  series.busy = false
}
/** The ranking of a house that is leaving the screen makes room for the year of the next one. What it found is kept. */
export const yieldRanking = () => {
  if (series.busy && series.name === 'all') cancelSeries()
}
/** The figures of one house from one worker. */
const probe = (worker: Worker, mine: number, { house, weather }: WorkerInput) =>
  new Promise<Figures>((resolve, reject) => {
    worker.onerror = error => reject(new Error(error.message))
    worker.onmessage = ({ data }: MessageEvent<Answer>) =>
      data.type === 'error' ? reject(new Error(data.message)) : resolve((data as { figures: Figures }).figures)
    worker.postMessage({ type: 'probe', token: mine, house, ...weather })
  })
/**
 * `request` turns a house into what the worker takes. `changed` is called after every run. Each worker takes the next
 * house of the list when it is free, so the houses come in the order they were asked for, give or take one.
 */
export async function runSeries(
  name: string,
  houses: Inputs[],
  files: WeatherFiles,
  request: (inputs: Inputs, files: WeatherFiles) => Promise<Request>,
  changed: () => void
) {
  cancelSeries()
  const mine = token,
    missing = [
      ...new Map(
        houses.filter(inputs => !figuresFor(inputs, files)).map(inputs => [signature(inputs, files), inputs])
      ).values()
    ]
  Object.assign(series, { busy: missing.length > 0, done: 0, total: missing.length, name, error: '' })
  if (!missing.length) return
  changed()
  const queue = missing.values()
  async function work(worker: Worker) {
    for (const inputs of queue) {
      try {
        const order = await request(inputs, files)
        if (mine !== token) return
        if (order.missing !== undefined) throw new Error(order.missing)
        const figures = await probe(worker, mine, order)
        if (mine !== token) return
        remember(inputs, figures, files)
      } catch (error) {
        if (mine !== token) return
        // One house that cannot be calculated leaves a gap in the table, not an end to it.
        remember(inputs, { values: {}, limits: {}, over: {} }, files)
        series.error = (error as Error).message
      }
      if (mine !== token) return
      series.done++
      if (series.done === series.total) cancelSeries()
      changed()
    }
  }
  workers = Array.from({ length: Math.min(spareWorkers(), missing.length) }, createWorker)
  await Promise.all(workers.map(work))
}
