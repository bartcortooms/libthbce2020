// The year of the house that a visitor meets first. `build.js` calculates it with the code and weather of the page itself
// and writes it into the page, so that the first picture is there at once and not after some seconds.
import { gunzip, gzip, shuffle, unshuffle } from './bytes.ts'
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
const unpack = async (text: string) => unshuffle(await gunzip(text))
/** A year as the text that `readOpening` reads. */
export async function writeYear({ inputs, house, shell, report, curves }: Run): Promise<string> {
  const all = Object.entries(curves).flatMap(([figure, own]) =>
      Object.entries(own as Record<string, Series>).map(([name, values]) => ({ at: [figure, name], values }))
    ),
    block = new Uint8Array(all.length * hours * 4)
  if (all.some(({ values }) => values.length !== hours)) throw new RangeError('A curve is not a whole year')
  all.forEach(({ values }, i) => block.set(new Uint8Array(Float32Array.from(values).buffer), i * hours * 4))
  const bytes = await gzip(shuffle(block), new CompressionStream('gzip'))
  let text = ''
  for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192))
  return JSON.stringify({ inputs, house, shell, report, names: all.map(({ at }) => at), block: btoa(text) })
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
