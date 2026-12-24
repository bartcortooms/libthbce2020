// The year of the house that a visitor meets first. `build.js` calculates it with the code and weather of the page itself
// and writes it into the page, so that the first picture is there at once and not after some seconds.
import { recognize } from './worker.ts'
import type { AnnualReport, Curves, Run, Series } from './types.ts'

/** The year as text: the report as it is, and the curves as one block of bytes with the place of each. */
interface Packed {
  inputs: Run['inputs']
  house: Run['house']
  shell: boolean
  report: AnnualReport
  /** [figure, curve] in the order of the block. Each curve has 8,760 numbers of 32 bits. */
  names: [keyof Curves, string][]
  /** Gzip of the block, as base64. */
  block: string
}
const hours = 8760
/** Numbers that follow each other look alike in their first bytes: those bytes together make a much smaller file. */
export function shuffle(values: Uint8Array) {
  const count = values.length / 4,
    out = new Uint8Array(values.length)
  for (let i = 0; i < count; i++) for (let k = 0; k < 4; k++) out[k * count + i] = values[4 * i + k]
  return out
}
export function unshuffle(values: Uint8Array) {
  const count = values.length / 4,
    out = new Uint8Array(values.length)
  for (let i = 0; i < count; i++) for (let k = 0; k < 4; k++) out[4 * i + k] = values[k * count + i]
  return out
}
async function unpack(text: string) {
  const bytes = Uint8Array.from(atob(text), char => char.charCodeAt(0)),
    stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
  return unshuffle(new Uint8Array(await new Response(stream).arrayBuffer()))
}
export async function readOpening(text: string): Promise<Run> {
  const { inputs, house, shell, report, names, block } = JSON.parse(text) as Packed,
    { buffer } = await unpack(block),
    curves: Record<string, Record<string, Series>> = {}
  names.forEach(([figure, name], i) => {
    ;(curves[figure] ??= {})[name] = new Float32Array(buffer, i * hours * 4, hours)
  })
  return { inputs, files: {}, house, shell, report, curves: curves as Curves }
}
/** Hands the year of the opening to the worker's memory: asking for that house then gives it back. */
export async function rememberOpening() {
  const node = document.getElementById('opening-year')
  if (!node) return
  try {
    recognize(await readOpening(node.textContent))
  } catch (error) {
    // Without it the page calculates the year itself, as it does for any other house.
    console.warn(error)
  }
}
