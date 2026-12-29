// What an answer about a described house brought: the range before and after it. The years are invented here.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { answerGain, gainProbes, gainWords as words } from '../examples/studio/answer-gain.ts'
import { adopt } from '../examples/studio/house-list.ts'
import { describedInputs } from '../examples/studio/model.ts'
import { openNext, questionHere } from '../examples/studio/next-question.ts'
import { rangeOf, undecided } from '../examples/studio/own-range.ts'
import { decide, decisions } from '../examples/studio/own.ts'
import { figuresFor, remember } from '../examples/studio/results.ts'
import { attempt, describe as answer, firstHouse, go, state } from '../examples/studio/store.ts'
import { halt, listen } from '../examples/studio/worker.ts'

const plain = text => text.replace(/[\u00a0\u202f]/g, ' '),
  gainWords = (...ranges) => plain(words(...ranges))
/** Cep of an invented year: 60 and what the walls and the roof add. Its ceiling is 80. */
const cepOf = ({ wall, roof }) => 60 + 100 * wall + 50 * roof
/** Gives every year that the line asks for, until it asks for no more. */
function calculate() {
  for (let round = 0; round < 6; round++) {
    const missing = gainProbes().filter(({ inputs, files, fig }) => !figuresFor(inputs, files, fig))
    if (!missing.length) return
    for (const { inputs, files, fig } of missing) {
      const cep = cepOf(inputs)
      remember(
        inputs,
        {
          values: { bbio: 50, dh: 500, cep, cepNr: cep },
          limits: { bbio: 70, dh: 1250, cep: 80, cepNr: 80 },
          over: { bbio: false, dh: false, cep: cep > 80, cepNr: cep > 80 }
        },
        files,
        fig
      )
    }
  }
  throw new Error('The line always asks for more')
}
const textOf = node => {
  if (node === null || node === undefined || typeof node === 'boolean') return ''
  if (Array.isArray(node)) return node.map(textOf).join('')
  return typeof node === 'object' ? textOf(node.props?.children) : plain(String(node))
}
beforeAll(() => {
  vi.stubGlobal('requestAnimationFrame', () => 0)
  vi.stubGlobal('Node', class {})
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
})
afterAll(() => vi.unstubAllGlobals())
beforeEach(() => {
  listen({ progress() {}, failed() {}, missing() {}, day() {}, ready() {} })
  Object.assign(state, { houses: [firstHouse()], house: 0, start: undefined, trial: undefined, fig: 'cep', panel: '' })
  Object.assign(state, { variants: undefined, variant: undefined, asking: false, describing: false })
  // Only the walls and the roof are open, and the tank heats at any time.
  const decided = decisions.filter(key => key !== 'wall' && key !== 'roof')
  adopt({
    origin: 'described',
    name: '',
    content: 'described',
    inputs: describedInputs({ decided, recharge: 'any' }),
    files: {}
  })
})
afterEach(halt)

describe('What an answer brought', () => {
  it('is said with both ranges, also where it is no narrower', () => {
    const before = { low: 61, high: 98 }
    expect(gainWords('cep', before, { low: 61, high: 75 })).toBe(
      'Votre réponse resserre la fourchette. Cep : de 61 à 75 kWhep/m²·an. Avant : de 61 à 98.'
    )
    expect(gainWords('cep', before, { low: 60.98, high: 98.04 })).toBe(
      'Votre réponse ne change pas la fourchette. Cep : de 61 à 98 kWhep/m²·an.'
    )
    for (const after of [
      { low: 71, high: 108 },
      { low: 61, high: 110 }
    ])
      expect(gainWords('cep', before, after)).toMatch(
        /^Votre réponse ne resserre pas la fourchette\..*Avant : de 61 à 98\.$/
      )
    expect(gainWords('dh', { low: 400, high: 900 }, { low: 500, high: 500 })).toContain('DH : 500 °C·h')
    // Nothing is said of a range that nobody had.
    expect(gainWords('cep', undefined, { low: 61, high: 75 })).not.toMatch(/resserre|Avant/)
  })
  it('compares the house when it was asked with the house after the answer', () => {
    expect(undecided(state.inputs).toSorted()).toEqual(['roof', 'wall'])
    openNext(['cep'])
    const key = state.panel,
      asked = { ...state.inputs }
    expect(questionHere()).toMatchObject({ key, fig: 'cep', answered: false })
    // The fast calculation has these years at once: a count of them would be over before one can read it.
    expect(textOf(answerGain())).toContain('Fourchette de Cep. Calcul en cours…')
    calculate()
    const before = rangeOf({ inputs: asked, files: {} }, 'cep')
    expect(textOf(answerGain())).toContain('selon ce qui reste à décider')
    expect(textOf(answerGain())).toContain('Je ne sais pas')
    // Keeping the assumed value is an answer as well.
    answer(now => ({ ...now, own: decide(now.own, key) }))
    calculate()
    const after = rangeOf(state, 'cep')
    expect(after.high - after.low).toBeLessThan(before.high - before.low)
    expect(textOf(answerGain())).toContain(gainWords('cep', before, after))
    // Another answer to the same question is compared with the same house.
    attempt(key, { [key]: 0.12 })
    calculate()
    expect(textOf(answerGain())).toContain('Avant : de')
    expect(state.variant).toBeUndefined()
  })
  it('stands only under the question that was asked', () => {
    openNext(['cep'])
    const { panel } = state
    go({ panel: panel === 'wall' ? 'roof' : 'wall' })
    expect(answerGain()).toBeNull()
    expect(gainProbes()).toEqual([])
  })
  it('goes on to the next question, and comes back to one without an answer', () => {
    openNext(['cep'])
    const first = state.panel
    openNext(['cep'])
    expect(state.panel).not.toBe(first)
    openNext(['cep'])
    expect(state.panel).toBe(first)
  })
})
