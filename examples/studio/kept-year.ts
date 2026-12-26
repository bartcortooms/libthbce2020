// The last year that this tab calculated, kept beside its house: a reload then shows it at once. It stays in this tab and
// goes with it. The houses come first: where there is no room for both, the year goes.
import { readOpening, writeYear } from './opening.ts'
import { recall, recognize } from './worker.ts'
import type { Run } from './types.ts'

const key = 'atelier.year',
  /** Characters. A browser gives a tab about five million, and the houses need some too. */
  most = 3_000_000
/** The code and weather of this page. Another version of it may give another year, so it does not use this one. */
const build = () => document.getElementById('opening-year')?.dataset.build

let last: Run | undefined
/** Lets go of the year. */
export function dropYear() {
  last = undefined
  try {
    sessionStorage.removeItem(key)
  } catch {
    /* there is no storage at all */
  }
}
/** Keeps the year on screen. The same one is not written twice. */
export async function keepYear(run: Run | undefined) {
  const version = build()
  // A year of the visitor's own weather files cannot be found again: the files are not kept.
  if (!run || !version || run.inputs.climate === 'csv') return
  if (run === last) return
  last = run
  try {
    const text = version + '\n' + (await writeYear(run))
    // Another year, or none, was asked for while this one was packed.
    if (last !== run) return
    if (text.length > most) return sessionStorage.removeItem(key)
    sessionStorage.setItem(key, text)
  } catch {
    if (last === run) dropYear()
  }
}
/** Hands the kept year to the worker's memory, as the year of the opening is. */
export async function rememberKept() {
  try {
    const text = sessionStorage.getItem(key),
      version = build()
    if (!text) return
    if (!version || !text.startsWith(version + '\n')) return dropYear()
    const run = await readOpening(text.slice(version.length + 1))
    recognize(run)
    last = recall(run.inputs) || undefined
  } catch (error) {
    // Without it the page calculates the year itself.
    console.warn(error)
    dropYear()
  }
}
