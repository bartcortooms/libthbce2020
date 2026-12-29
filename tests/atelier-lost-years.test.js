// No year may get lost between the page and its workers. The clock and the workers are those of the test, so that the order
// of events is the one that matters and not a matter of luck.
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { describedInputs } from '../examples/studio/model.ts'

vi.mock('../examples/studio-worker-factory.ts', () => ({
  createWorker() {
    const worker = {
      postMessage: order => {
        orders.push(order)
        // Every year takes this long. A worker that was sent away answers nothing.
        globalThis.setTimeout(
          () => worker.gone || worker.onmessage({ data: { type: 'probe', figures: year(order) } }),
          25_000
        )
      },
      terminate: () => (worker.gone = true)
    }
    crew.push(worker)
    return worker
  }
}))
// A year needs no weather here.
vi.mock('../examples/studio/worker.ts', async original => ({
  ...(await original()),
  request: inputs => Promise.resolve({ house: inputs, shell: false, weather: {} })
}))
const figures = cep => ({ values: { cep }, limits: { cep: 75 }, over: { cep: false } }),
  files = {},
  /** What the page asks for: `beside` where it has the figure of the library and wants the fast one next to it. */
  probe = (width, quick) => ({ inputs: describedInputs({ width }), files, fig: 'cep', quick })
let crew, orders, year
beforeEach(() => {
  crew = []
  orders = []
  year = () => figures(50)
  vi.useFakeTimers()
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  vi.stubGlobal('navigator', { hardwareConcurrency: 4 })
  // A page without the engine of the fast calculation: the library works alone.
  vi.stubGlobal('document', { getElementById: () => null })
  vi.stubGlobal('requestAnimationFrame', () => 0)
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

it('calculates the range of a question before the list that it covers', async () => {
  const { gainProbes } = await import('../examples/studio/answer-gain.ts'),
    { look } = await import('../examples/studio/effects.ts'),
    { adopt } = await import('../examples/studio/house-list.ts'),
    { openNext } = await import('../examples/studio/next-question.ts'),
    { possible, signature } = await import('../examples/studio/options.ts'),
    { rangeOf } = await import('../examples/studio/own-range.ts'),
    { dismiss } = await import('../examples/studio/results.ts'),
    { on, state } = await import('../examples/studio/store.ts')
  // Its shutters are still to be decided too: automatic ones are two years.
  adopt({ origin: 'described', name: '', content: 'described', inputs: describedInputs({ width: 13 }), files: {} })
  Object.assign(state, { fig: 'bbio', busy: false })
  year = ({ house: { wall, roof } }) => {
    const all = { bbio: 50, dh: 500, cep: 60 + 100 * wall + 50 * roof, cepNr: 60 }
    return { values: all, limits: { bbio: 70, dh: 1250, cep: 75, cepNr: 75 }, over: {} }
  }
  openNext(['cep'])
  const ask = () => look(state, undefined, state.panel, [], gainProbes()),
    choices = possible(state.panel, state.inputs).map(({ patch }) => signature({ ...state.inputs, ...patch }))
  on('figures', ask)
  ask()
  for (let i = 0; i < 200 && !rangeOf(state, 'cep'); i++) await vi.advanceTimersByTimeAsync(25_000)
  expect(rangeOf(state, 'cep')).toBeDefined()
  expect(orders.length).toBeGreaterThan(20)
  // The two extremes follow from the settings one by one. Whoever is free before the last of those does something else.
  const others = orders.filter(({ house, fig }) => fig !== 'cep' && !choices.includes(signature(house)))
  expect(others.length).toBeLessThan(6)
  dismiss()
})
