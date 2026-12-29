// No year may get lost between the page and its workers. The clock and the workers are those of the test, so that the order
// of events is the one that matters and not a matter of luck.
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { describedInputs } from '../examples/studio/model.ts'

vi.mock('../examples/studio-worker-factory.ts', () => ({
  createWorker() {
    const worker = {
      postMessage: () =>
        // Every year takes this long. A worker that was sent away answers nothing.
        globalThis.setTimeout(
          () => worker.gone || worker.onmessage({ data: { type: 'probe', figures: figures(50) } }),
          25_000
        ),
      terminate: () => (worker.gone = true)
    }
    crew.push(worker)
    return worker
  }
}))
const figures = cep => ({ values: { cep }, limits: { cep: 75 }, over: { cep: false } }),
  files = {},
  /** What the page asks for: `beside` where it has the figure of the library and wants the fast one next to it. */
  probe = (width, quick) => ({ inputs: describedInputs({ width }), files, fig: 'cep', quick })
let crew
beforeEach(() => {
  crew = []
  vi.useFakeTimers()
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  vi.stubGlobal('navigator', { hardwareConcurrency: 4 })
  // A page without the engine of the fast calculation: the library works alone.
  vi.stubGlobal('document', { getElementById: () => null })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('keeps the years under way when the fast calculation could not start a minute ago', async () => {
  const { chosenFigures, dismiss, remember, want } = await import('../examples/studio/results.ts'),
    means = {
      request: () => Promise.resolve({ house: {}, shell: false, weather: {} }),
      changed: () => {},
      busy: () => false
    },
    known = probe(8, 'beside'),
    asked = [9, 10, 11, 12].map(width => probe(width, true)),
    came = () => asked.filter(({ inputs }) => chosenFigures(inputs, files, 'cep')).length
  // The page opens on a house that it knows, and only the fast figure beside it is wanted.
  remember(known.inputs, figures(60), files)
  want([known], means)
  await vi.advanceTimersByTimeAsync(20_000)
  // An answer asks for years that end after the minute in which idle workers are sent away.
  want(asked, means)
  await vi.advanceTimersByTimeAsync(30_000)
  expect(came()).toBe(2)
  await vi.advanceTimersByTimeAsync(30_000)
  expect(came()).toBe(4)
  // Once there is nothing left to do they do go.
  expect(crew.some(worker => worker.gone)).toBe(false)
  await vi.advanceTimersByTimeAsync(70_000)
  expect(crew.every(worker => worker.gone)).toBe(true)
  dismiss()
})
