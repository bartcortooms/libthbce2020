// Figures of the fast calculation (docs/fast.md): numbers alone, for what stands beside the choices of a setting and for the
// range. They are kept apart from those of the library, which is asked for the house that the visitor has chosen, and take
// the second place wherever it has calculated the same house. The browser never writes them down.
import { gunzip } from './bytes.ts'
import { mains } from './figures.ts'
import type { Figure, Figures } from './types.ts'

/** What the fast calculation gave for one house. A figure that it refused is not there. */
export type Quick = Partial<Record<Figure, Figures>>

const known = new Map<string, Quick>(),
  /** The houses with exactly this figure. */
  alike = new Map<string, string[]>()
/** WebAssembly is not allowed here, or the engine did not start: then the library calculates everything. */
let off = false
export const giveUp = () => {
  off = true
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
export const canBeQuick = (name: string) => !off && !known.has(name)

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
 * The engine as it stands in the page, for each worker once. It is unpacked when it is first asked for. Where it is missing
 * the promise fails and not the call: whoever hands out the work is then done with that before a worker is free again.
 */
export const engineBytes = async () => (bytes ??= gunzip(document.getElementById('fast-engine')!.textContent))
