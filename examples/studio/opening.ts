// The year of the house that a visitor meets first. `build.js` calculates it with the code and weather of the page itself
// and writes it into the page, so that the first picture is there at once and not after some seconds.
import { gunzip, gzip, shuffle, unshuffle } from './bytes.ts'
import { recognize } from './worker.ts'
import type { AnnualReport, Curves, PartYear, Run, Series } from './types.ts'

/** The year as text: the report as it is, and the curves as one block of bytes with the place of each. */
interface Packed {
  inputs: Run['inputs']
  house: Run['house']
  shell: boolean
  rules: Run['rules']
  report: AnnualReport
  /** [figure, curve] in the order of the block. Each curve has 8,760 numbers of 32 bits. One with a number is the same as that one. */
  names: [keyof Curves, string, number?][]
  /** The years of the parts of a building in parts: the report of each, and its curves as those of the whole. */
  parts?: ({ report: PartYear['report']; names: Packed['names'] } | null)[]
  /** Gzip of the block, as base64. */
  block: string
}
const hours = 8760
const unpack = async (text: string) => unshuffle(await gunzip(text))
/** A year as the text that `readOpening` reads. */
export async function writeYear({ inputs, house, rules, shell, report, curves, parts }: Run): Promise<string> {
  const flat = (of: Curves) =>
      Object.entries(of).flatMap(([figure, own]) =>
        Object.entries(own as Record<string, Series>).map(([name, values]) => ({
          at: [figure, name] as Packed['names'][number],
          values
        }))
      ),
    own = flat(curves),
    each = parts?.map(part => (part ? { report: part.report, curves: flat(part.curves) } : null)),
    all = [...own, ...(each ?? []).flatMap(part => part?.curves ?? [])],
    namesOf = (list: typeof all) => list.map(({ at }) => at),
    block = new Uint8Array(all.length * hours * 4)
  if (all.some(({ values }) => values.length !== hours)) throw new RangeError('A curve is not a whole year')
  all.forEach(({ values }, i) => block.set(new Uint8Array(Float32Array.from(values).buffer), i * hours * 4))
  const bytes = await gzip(shuffle(block), new CompressionStream('gzip'))
  let text = ''
  for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192))
  return JSON.stringify({
    ...{ inputs, house, rules, shell, report, names: namesOf(own), block: btoa(text) },
    ...(each ? { parts: each.map(part => part && { report: part.report, names: namesOf(part.curves) }) } : {})
  } satisfies Packed)
}
export async function readOpening(text: string): Promise<Run> {
  const { inputs, house, rules, shell, report, names, block, parts } = JSON.parse(text) as Packed,
    { buffer } = await unpack(block)
  let at = 0
  const take = (list: Packed['names']) => {
    const curves: Record<string, Record<string, Series>> = {}
    for (const [figure, name, same] of list)
      (curves[figure] ??= {})[name] = new Float32Array(buffer, (same ?? at++) * hours * 4, hours)
    return curves as Curves
  }
  return {
    ...{ inputs, files: {}, house, rules, shell, report, curves: take(names) },
    parts: parts?.map(part => (part ? { report: part.report, curves: take(part.names) } : undefined))
  }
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
