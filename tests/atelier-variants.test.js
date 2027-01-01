// The variants of a house in the Atelier: what one stores, what becomes of it when the house changes, how it is written and
// what a comparison concludes. No year is calculated here: the figures are given.
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { example } from '../examples/studio/example-house.ts'
import { defaults, describedInputs } from '../examples/studio/model.ts'
import { read, write } from '../examples/studio/own.ts'
import { makeUps, results } from '../examples/studio/comparison-rows.ts'
import { stepWords } from '../examples/studio/lowered-weather.ts'
import { columnsNow, comparable, comparisonProbes, concluded } from '../examples/studio/comparison.ts'
import { begin, record, undo } from '../examples/studio/history.ts'
import { adopt, holdsWork, markSaved, openHouses, show } from '../examples/studio/house-list.ts'
import { remember } from '../examples/studio/results.ts'
import { attempt, change, describe as answer, firstHouse, state } from '../examples/studio/store.ts'
import { readStudy, snapshot } from '../examples/studio/studies.ts'
import {
  canStandAlone,
  correct,
  correctHouse,
  described,
  duplicate,
  joinVariants,
  makeItMine,
  makeItTheHouse,
  nameVariant,
  newVariant,
  removeVariant,
  setApart,
  showVariant,
  variantsNow
} from '../examples/studio/variant-acts.ts'
import { applied, clash, differenceOf, fitted, titleOf } from '../examples/studio/variants.ts'
import { halt, listen } from '../examples/studio/worker.ts'

const house = describedInputs({ width: 11 }),
  own = inputs => read(inputs.own),
  answers = (inputs, more) => ({ ...inputs, own: write({ ...own(inputs), ...more }) }),
  names = () => columnsNow().map(({ name }) => name)
/** A described house on screen, without a year. */
function open(inputs = house) {
  adopt({ origin: 'described', name: '', content: 'described', inputs, files: {} })
}
beforeEach(() => {
  // Years are asked for and never come: nothing here waits for one.
  listen({ progress() {}, failed() {}, missing() {}, day() {}, ready() {} })
  Object.assign(state, { houses: [firstHouse()], house: 0, inputs: { ...example }, files: {}, run: undefined })
  Object.assign(state, { start: undefined, trial: undefined, variants: undefined, variant: undefined, told: undefined })
  Object.assign(state, { broken: undefined, away: undefined, asking: false, describing: false })
  begin()
})
afterEach(halt)

describe('What a variant stores', () => {
  it('is only what it changes, and gives the same house back', () => {
    const inputs = answers({ ...house, wall: 0.1 }, { decided: ['wall'], frontGlass: 12 }),
      stored = differenceOf(house, inputs)
    expect(stored).toEqual({ set: { wall: 0.1 }, own: { frontGlass: 12, decided: ['wall'] } })
    expect(applied(house, stored)).toEqual(inputs)
  })
  it('follows a correction to the house, and keeps what is its own', () => {
    const stored = differenceOf(house, answers({ ...house, wall: 0.1 }, { decided: ['wall'] })),
      later = answers({ ...house, roof: 0.06 }, { width: 13, decided: ['roof'] }),
      made = applied(later, stored)
    expect([made.wall, made.roof, own(made).width]).toEqual([0.1, 0.06, 13])
    expect(own(made).decided.toSorted()).toEqual(['roof', 'wall'])
  })
  it('can take an answer away', () => {
    const stored = differenceOf(answers(house, { frontGlass: 12 }), house)
    expect(stored.own).toEqual({ frontGlass: null })
    expect(own(applied(answers(house, { frontGlass: 9 }), stored)).frontGlass).toBeUndefined()
  })
  it('says why it does not go with the house any more', () => {
    const base = { inputs: { ...house, fans: 'none' }, files: {} },
      stove = { id: 1, set: { heat: 'pellet', water: 'heat-pump' } }
    expect(fitted(base, stove).why).toBeUndefined()
    expect(fitted({ ...base, inputs: { ...house, fans: 'both' } }, stove).why ?? '').not.toBe('')
  })
  it('is called after what it changes', () => {
    expect(titleOf(house, { ...house, wall: 0.1 })).toBe('Murs\u00a0: isolation très forte')
    expect(titleOf(house, { ...house, heat: 'gas' })).toMatch(/^Chaudière gaz/)
    expect(titleOf(house, { ...house, wall: 0.1, roof: 0.06, glass: 0.9 })).toBe('Murs + Toiture + Vitrage')
    expect(titleOf(house, { ...house, wall: 0.1, roof: 0.06, glass: 0.9, q4: 0.3 })).toBe('Murs + Toiture + 2')
    expect(titleOf(house, house)).toBe('Nouvelle variante')
  })
  it('clashes with another one only where both change the same thing differently', () => {
    const keys = (a, b) => clash(house, { ...house, ...a }, { ...house, ...b }).map(({ key }) => key)
    expect(keys({ wall: 0.1 }, { roof: 0.06 })).toEqual([])
    expect(keys({ wall: 0.1 }, { wall: 0.1, roof: 0.06 })).toEqual([])
    expect(keys({ wall: 0.1 }, { wall: 0.36 })).toEqual(['wall'])
  })
})

describe('What is done with variants', () => {
  it('makes one of the first change, and leaves the house as it is', () => {
    open()
    attempt('wall', { wall: 0.1 })
    expect([state.inputs.wall, state.start.inputs.wall, state.trial.first]).toEqual([0.1, house.wall, true])
    expect(variantsNow().map(({ id, set }) => [id, set])).toEqual([[state.variant, { wall: 0.1 }]])
    showVariant()
    expect([state.inputs.wall, state.variant]).toEqual([house.wall, undefined])
    expect(names()).toEqual(['La maison', 'Murs\u00a0: isolation très forte'])
  })
  it('joins a second change to the variant on screen, and sets it apart when asked', () => {
    open()
    attempt('glass', { glass: 0.9 })
    const [{ id }] = variantsNow()
    expect(canStandAlone('glass')).toBe(true)
    attempt('wall', { wall: 0.36 })
    attempt('wall', { wall: 0.1 })
    expect(variantsNow().map(({ set }) => Object.keys(set).toSorted())).toEqual([['glass', 'protectedU', 'wall']])
    setApart('wall')
    expect(variantsNow().map(({ set }) => Object.keys(set).toSorted())).toEqual([['glass', 'protectedU'], ['wall']])
    expect([state.variant === id, state.inputs.wall, state.inputs.glass]).toEqual([false, 0.1, house.glass])
    expect(own(state.inputs).decided).toEqual(['wall'])
    showVariant(id)
    expect([state.inputs.wall, state.inputs.glass]).toEqual([house.wall, 0.9])
  })
  it('leaves none behind when a setting is what the house has again, unless it has a name', () => {
    open()
    attempt('wall', { wall: 0.1 })
    attempt('wall', { wall: house.wall })
    expect([variantsNow().length, state.variant, state.start]).toEqual([0, undefined, undefined])
    attempt('wall', { wall: 0.1 })
    nameVariant(state.variant, 'Devis B')
    change({ wall: house.wall })
    expect(variantsNow()).toMatchObject([{ given: 'Devis B', set: {} }])
    showVariant()
    newVariant()
    showVariant()
    expect(variantsNow()).toHaveLength(1)
  })
  it('corrects the house with a change that it has already, for all variants', () => {
    open()
    attempt('glass', { glass: 0.9 })
    showVariant()
    attempt('wall', { wall: 0.1 })
    correct('wall', '')
    expect([state.variant, state.inputs.wall, own(state.inputs).decided]).toEqual([undefined, 0.1, ['wall']])
    expect(variantsNow().map(({ set }) => set.wall)).toEqual([undefined])
    showVariant(variantsNow()[0].id)
    expect([state.inputs.wall, state.inputs.glass]).toEqual([0.1, 0.9])
  })
  it('goes back to the variant once the house is corrected', () => {
    open()
    attempt('wall', { wall: 0.1 })
    const { variant } = state
    correctHouse()
    expect([state.variant, state.describing, state.inputs.wall]).toEqual([undefined, true, house.wall])
    // While the house is described a setting is a fact about it, and no change to try.
    attempt('roof', { roof: 0.06 })
    expect([state.variant, state.trial, state.inputs.roof]).toEqual([undefined, undefined, 0.06])
    described()
    expect([state.variant, state.inputs.wall, state.inputs.roof]).toEqual([variant, 0.1, 0.06])
    expect(variantsNow()).toHaveLength(1)
  })
  it('shows one that does not go with the house any more, without another house in its place', () => {
    open()
    attempt('heat', { heat: 'pellet', water: 'heat-pump' })
    const { variant } = state
    showVariant()
    Object.assign(state, { describing: true })
    attempt('fans', { fans: 'both' })
    described()
    showVariant(variant)
    expect([state.broken, state.variant]).toEqual([variant, undefined])
    expect(columnsNow().map(({ here, why }) => [here, Boolean(why)])).toEqual([
      [false, false],
      [true, true]
    ])
    Object.assign(state, { describing: false })
    removeVariant(variant, '')
    expect([state.broken, variantsNow().length]).toEqual([undefined, 0])
  })
  it('makes a copy to go on from', () => {
    open()
    attempt('wall', { wall: 0.1 })
    duplicate(state.variant, 'Copie')
    change({ roof: 0.06 })
    expect(variantsNow().map(({ given, set }) => [given, set])).toEqual([
      [undefined, { wall: 0.1 }],
      ['Copie', { wall: 0.1, roof: 0.06 }]
    ])
  })
  it('loses nothing by looking at another one', () => {
    open()
    change({ wall: 0.1 })
    showVariant()
    change({ roof: 0.06 })
    showVariant(variantsNow()[0].id)
    expect(variantsNow().map(({ set }) => set)).toEqual([{ wall: 0.1 }, { roof: 0.06 }])
    expect(state.inputs.roof).toBe(house.roof)
  })
  it('changes the variant on screen and nothing else, its description included', () => {
    open()
    newVariant()
    change({ wall: 0.1 })
    answer(inputs => answers(inputs, { frontGlass: 12 }))
    expect(variantsNow()[0]).toMatchObject({ set: { wall: 0.1 }, own: { frontGlass: 12 } })
    showVariant()
    expect(state.inputs).toEqual(house)
  })
  it('an answer about the house reaches every variant', () => {
    open()
    newVariant()
    change({ wall: 0.1 })
    const [{ id }] = variantsNow()
    showVariant()
    answer(inputs => answers(inputs, { width: 13 }))
    showVariant(id)
    expect([state.inputs.wall, own(state.inputs).width]).toEqual([0.1, 13])
    expect([state.start.inputs.wall, own(state.start.inputs).width]).toEqual([house.wall, 13])
  })
  it('a variant becomes the house, the others stay on it, and that can be undone', () => {
    open()
    newVariant()
    change({ wall: 0.1 })
    newVariant()
    change({ roof: 0.06 })
    const [walls, roof] = variantsNow()
    makeItTheHouse('', walls.id)
    expect([state.variant, state.inputs.wall, state.inputs.roof]).toEqual([undefined, 0.1, house.roof])
    showVariant(roof.id)
    expect([state.inputs.wall, state.inputs.roof]).toEqual([0.1, 0.06])
    showVariant()
    record()
    makeItTheHouse('', roof.id)
    undo()
    expect([state.inputs.roof, variantsNow().length]).toEqual([house.roof, 1])
  })
  it('puts two together, and takes one away with the way back', () => {
    open()
    newVariant()
    change({ wall: 0.1 })
    newVariant()
    change({ roof: 0.06 })
    joinVariants(...variantsNow())
    expect(variantsNow()[2].set).toEqual({ wall: 0.1, roof: 0.06 })
    record()
    removeVariant(state.variant, '')
    expect([variantsNow().length, state.variant, state.inputs.wall]).toEqual([2, undefined, house.wall])
    undo()
    expect([variantsNow().length, state.inputs.wall, state.inputs.roof]).toEqual([3, 0.1, 0.06])
  })
  it('leaves the example as it was when it is made a house of the visitor', () => {
    change({ wall: 0.1 })
    newVariant()
    change({ roof: 0.06 })
    makeItMine()
    expect(own(state.inputs).example).toBeUndefined()
    expect([state.inputs.roof, state.inputs.wall, state.start]).toEqual([0.06, example.wall, undefined])
    expect(variantsNow().map(({ set }) => set)).toEqual([{ wall: 0.1 }])
    show(0)
    expect(variantsNow().length).toBe(2)
  })
  it('counts as work, and looking at another variant does not', () => {
    open()
    expect(holdsWork(openHouses().at(-1))).toBe(false)
    newVariant()
    change({ wall: 0.1 })
    const now = () => openHouses().find(({ id }) => id === state.house)
    expect(holdsWork(now())).toBe(true)
    markSaved()
    showVariant()
    expect(holdsWork(now())).toBe(false)
    nameVariant(variantsNow()[0].id, 'Murs')
    expect(holdsWork(now())).toBe(true)
  })
})

describe('A house with variants in a file', () => {
  it('comes back with its names, its values and the one that was on screen', () => {
    open()
    newVariant()
    change({ wall: 0.1 })
    nameVariant(state.variant, 'Murs du nord')
    newVariant()
    change({ heat: 'gas' })
    const file = JSON.parse(JSON.stringify(snapshot(false))),
      study = readStudy(file, false)
    expect(study.variant).toBe(1)
    expect(study.variants).toEqual([{ given: 'Murs du nord', set: { wall: 0.1 } }, { set: { heat: 'gas' } }])
    expect([study.current.heat, study.reference.heat]).toEqual(['gas', house.heat])
  })
  it('is written as before where there is no variant', () => {
    open()
    expect(Object.keys(snapshot(false))).not.toContain('variants')
  })
  it('is refused where a variant is not one', () => {
    open()
    newVariant()
    change({ wall: 0.1 })
    const file = JSON.parse(JSON.stringify(snapshot(false))),
      wrong = variant => () => readStudy({ ...file, variants: [variant] }, false)
    expect(wrong({ set: { wall: 0.1 } })).not.toThrow()
    for (const item of [
      null,
      {},
      { set: { wall: 7 } },
      { set: { nothing: 1 } },
      { set: {}, given: '' },
      { set: {}, more: 1 }
    ])
      expect(wrong(item)).toThrow()
    expect(() => readStudy({ ...file, variant: 3 }, false)).toThrow()
  })
})

describe('What a comparison concludes', () => {
  const figures = (bbio, dh, cep, cepNr = cep) => ({
    values: { bbio, dh, cep, cepNr },
    limits: { bbio: 70, dh: 1250, cep: 75, cepNr: 55 },
    over: { bbio: false, dh: false, cep: cep > 75, cepNr: cepNr > 55 },
    makeUp: {}
  })
  /** The example with two variants of these results. */
  function compared(first, second, third) {
    remember(state.inputs, first)
    change({ q4: 0.3 })
    remember(state.inputs, second)
    newVariant()
    change({ inertia: 1 })
    remember(state.inputs, third)
    return concluded(columnsNow())
  }
  it('does not praise a Cep that is counted too low', () => {
    const { kind, one, winners, prices, tooLow } = compared(figures(50, 300, 40), { ...figures(40, 250, 30), tooLow: true }, figures(49, 252, 41))
    expect([kind, one]).toEqual(['part', undefined])
    expect(winners.map(({ fig }) => fig)).toEqual(['bbio', 'dh'])
    expect(prices.filter(({ fig }) => fig.startsWith('cep'))).toEqual([])
    expect(tooLow.map(({ place }) => place)).toEqual([variantsNow()[0].id])
  })
  it('names one that is best, or as good as any, on every figure', () => {
    const { kind, one, winners } = compared(figures(50, 300, 40), figures(40, 250, 35), figures(49, 252, 41))
    expect([kind, one.place]).toEqual(['one', variantsNow()[0].id])
    expect(winners.find(({ fig }) => fig === 'dh').near.length).toBe(2)
  })
  it('says what the best on one figure costs on another', () => {
    const { kind, prices } = compared(figures(50, 300, 40), figures(40, 420, 40), figures(50, 300, 35))
    expect(kind).toBe('depends')
    expect(prices.map(({ fig, from, to }) => [fig, from, to])).toEqual([['dh', 300, 420]])
  })
  it('counts the energy that is not renewable by itself once wood is bought', () => {
    const { kind, winners } = compared(figures(50, 300, 50), figures(50, 300, 45), figures(50, 300, 60, 30))
    expect(kind).toBe('depends')
    expect(winners.map(({ fig }) => fig)).toEqual(['cep', 'cepNr'])
  })
  it('says when nothing beats the house, and when all are alike', () => {
    expect(compared(figures(50, 300, 40), figures(60, 300, 45), figures(50, 350, 40)).kind).toBe('house')
  })
  it('does not call a difference that hardly counts a gain', () => {
    expect(compared(figures(50, 300, 40), figures(49.5, 299, 39.9), figures(50, 301, 40.1)).kind).toBe('same')
  })
  it('names a ceiling that only the variant passes', () => {
    const { passed } = compared(figures(50, 300, 40), figures(50, 300, 60), figures(45, 300, 40))
    expect(passed.map(({ key, value, limit }) => [key, value, limit])).toEqual([['cepNr', 60, 55]])
  })
  it('has nothing to compare while a variant changes nothing, or cannot be calculated', () => {
    newVariant()
    expect(comparable(columnsNow()).length).toBe(1)
    // The example has ceiling fans, which the method does not know beside a stove.
    change({ heat: 'pellet', water: 'heat-pump' })
    expect(columnsNow()[1].why).toBeTruthy()
    expect(comparable(columnsNow()).length).toBe(1)
  })
  it('asks for the results of all before the summers of a warmer France', () => {
    change({ q4: 0.3 })
    const probes = comparisonProbes(columnsNow())
    expect(probes.map(({ fig, parts }) => [fig, parts])).toEqual([
      [undefined, true],
      [undefined, true],
      ['dh', undefined],
      ['dh', undefined]
    ])
  })
  it('says in H1c that a warmer climate is not lowered as the summer of today is', () => {
    vi.stubGlobal('Node', class {})
    onTestFinished(() => vi.unstubAllGlobals())
    const words = node => Array.isArray(node) ? node.map(words).join('') : typeof node === 'object' && node ? words(node.props.children) : (node ?? '') + ''
    const column = patch => ({ inputs: { ...defaults, ...patch }, files: {}, changes: [] }),
      row = columns => words(makeUps(columns).flatMap(({ rows }) => rows).find(({ key }) => key === 'warmer').label),
      note = 'sans l’abaissement de 1,095 °C'
    expect(row([column({ zone: 'H1c' }), column({ zone: 'H1c', q4: 0.3 })])).toContain(note)
    expect(row([column({ zone: 'H2b' }), column({ zone: 'H2b', q4: 0.3 })])).not.toContain('abaissement')
    // Beside each other, a year of today and one of a warmer climate.
    const dh = (zone, future) => {
      const columns = [column({ zone }), column({ zone, future })]
      for (const { inputs } of columns) remember(inputs, figures(50, 300, 40), {})
      return words(results(columns, 'dh', false, false).label)
    }
    expect(dh('H1c', '27c')).toContain('climat futur ' + note)
    expect(dh('H1c', 'now')).not.toContain('abaissement')
    expect(dh('H2b', '27c')).not.toContain('abaissement')
  })
  it('says of a step to a warmer climate in H1c what is not the climate, by the rules of each year', () => {
    const run = (zone, future, rules = 'closest') => ({ inputs: { ...defaults, zone, future }, rules, report: { climate: { location: { zone } } } }),
      step = (zone, from, to, rules) => stepWords(run(zone, from, rules), run(zone, to, rules))
    expect(step('H1c', 'now', '27c')).toContain('seul l’été d’aujourd’hui est abaissé de 1,095 °C')
    expect(step('H1c', '27c', 'now')).toBe(step('H1c', 'now', '27c'))
    for (const other of [step('H1c', '2c', '4c'), step('H1c', 'now', 'now'), step('H2b', 'now', '27c'), step('H1c', 'now', '27c', 'text')])
      expect(other).toBe('')
  })
})
