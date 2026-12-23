// Figures of whole-year runs that are already known, and the runs that find the missing ones. The page brings a table
// calculated when it was built. Every figure only answers for the house it was calculated for, which its name states.
import { createWorker } from '../studio-worker-factory.ts'
import { signature } from './options.ts'
import type { Answer, Figures, Inputs, Request, WeatherFiles } from './types.ts'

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
let worker: Worker | undefined,
  token = 0
export function cancelSeries() {
  token++
  worker?.terminate()
  worker = undefined
  series.busy = false
}
/** `request` turns a house into what the worker takes. `changed` is called after every run. */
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
  worker = createWorker()
  for (const inputs of missing) {
    try {
      const { house, weather, missing: absent } = await request(inputs, files)
      if (mine !== token) return
      if (absent) throw new Error(absent)
      const figures = await new Promise<Figures>((resolve, reject) => {
        worker!.onerror = error => reject(new Error(error.message))
        worker!.onmessage = ({ data }: MessageEvent<Answer>) =>
          data.type === 'error' ? reject(new Error(data.message)) : resolve((data as { figures: Figures }).figures)
        worker!.postMessage({ type: 'probe', token: mine, house, ...weather })
      })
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
