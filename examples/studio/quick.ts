// Figures of the fast calculation (docs/fast.md): numbers alone, for what stands beside the choices of a setting and for the
// range. They are kept apart from those of the library, which is asked for the house that the visitor has chosen, and take
// the second place wherever it has calculated the same house. The browser never writes them down.
import { gunzip } from './bytes.ts'
import { mains } from './figures.ts'
import { L } from './i18n.ts'
import { NotLoaded, part } from './pieces.ts'
import type { Figure, Figures } from './types.ts'

/** What the fast calculation gave for one house. A figure that it refused is not there. */
export type Quick = Partial<Record<Figure, Figures>>

const known = new Map<string, Quick>(),
  /** The houses with exactly this figure. */
  alike = new Map<string, string[]>()
/** WebAssembly is not allowed here, or the engine did not start: then the library calculates everything. */
let offUntil = 0
/** An engine that did not come over the line is asked for again after a minute: the library goes on without it. */
export const giveUp = (why?: unknown) => {
  offUntil = why instanceof NotLoaded && !why.gone ? Date.now() + 60_000 : Infinity
}

/** One number for a figure. Cep has two values. */
const markOf = (fig: Figure, { values }: Figures) => [fig, values[fig], fig === 'cep' ? values.cepNr : ''].join()
export function keepQuick(name: string, quick: Quick) {
  const marked: Quick = {}
  known.set(name, marked)
  for (const fig of mains) {
    const figures = quick[fig]
    if (!figures) continue
    marked[fig] = { ...figures, fast: true }
    const mark = markOf(fig, figures),
      names = alike.get(mark) ?? []
    if (!names.includes(name)) alike.set(mark, [...names, name])
  }
}
export const quickOf = (name: string, fig: Figure): Figures | undefined => known.get(name)?.[fig]
/** Whether the fast calculation can still give a figure: it has not been asked yet. */
export const canBeQuick = (name: string) => Date.now() >= offUntil && !known.has(name)

/**
 * The figure of a house that the library has not calculated. Where the fast calculation gives exactly the same for another
 * house that it has, the setting between the two does not touch this figure, so both have that of the library: heating
 * does not move Bbio, and no last digit may say that it does.
 */
export function quickFigures(name: string, fig: Figure, library: (name: string) => Figures | undefined) {
  const own = quickOf(name, fig)
  if (!own) return
  for (const other of alike.get(markOf(fig, own))!) {
    const values = library(other)?.values
    if (values?.[fig] !== undefined)
      // They are figures of the library, and so are no longer marked as fast.
      return {
        limits: own.limits,
        over: own.over,
        values: { [fig]: values[fig], ...(fig === 'cep' ? { cepNr: values.cepNr } : {}) } as Figures['values']
      }
  }
  return own
}

let bytes: Promise<Uint8Array<ArrayBuffer>> | undefined
/**
 * The engine, a part of the page (pieces.ts), for each worker once. It is unpacked when it is first asked for. The library
 * waits for it, so it does not wait long. Where it is missing the promise fails and not the call: whoever hands out the
 * work is then done with that before a worker is free again. Nothing is said of it: the figures come, only later.
 */
export const engineBytes = async () => {
  bytes ??= part('fast-engine', () => L('le calcul rapide', 'the fast calculation'), 20).then(text => {
    if (!text) throw new Error('This page has no engine of the fast calculation.')
    return gunzip(text)
  })
  try {
    return await bytes
  } catch (error) {
    bytes = undefined
    throw error
  }
}
