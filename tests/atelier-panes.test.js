// Windows with their own glazing: how a plan writes the kinds, what the calculation gets, and what a change of one is called.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { compileShape, simulate, siteOf, teachingClimate } from '../dist/index.js'
import { compare } from '../fast/bridge/test/compare.js'
import { monthsIn } from '../examples/studio/budget.ts'
import { changesBetween } from '../examples/studio/changes.ts'
import { gbxmlOf } from '../examples/studio/gbxml-write.ts'
import { closedBehind } from '../examples/studio/glazing.ts'
import { begin } from '../examples/studio/history.ts'
import { adopt } from '../examples/studio/house-list.ts'
import { density, planOf } from '../examples/studio/losses.ts'
import { declare, describedInputs } from '../examples/studio/model.ts'
import { describedBy, read, write } from '../examples/studio/own.ts'
import { undecided } from '../examples/studio/own-range.ts'
import { countsOf, glazingChanged, withPaneU } from '../examples/studio/pane-words.ts'
import { withKinds } from '../examples/studio/panes.ts'
import { planBehind, withPlan } from '../examples/studio/plan-own.ts'
import { planText, readPlan } from '../examples/studio/plan-text.ts'
import { writeStudy } from '../examples/studio/rsee.ts'
import { attempt, firstHouse, state } from '../examples/studio/store.ts'
import { readStudy, snapshot } from '../examples/studio/studies.ts'
import { setApart, variantsNow } from '../examples/studio/variant-acts.ts'
import { applied, clash, differenceOf } from '../examples/studio/variants.ts'
import { example } from '../examples/studio/example-house.ts'
import { halt, listen } from '../examples/studio/worker.ts'

/** A bay and two windows in the south wall, one window in the north. B has old double glazing, C a triple one with its own Sw. */
const walls = 'e1000.n800.w1000.s800',
  windows = '_gb0-100-240-215-0.w0-500-120-125-90B.w0-800-120-125-90o40-10B~.w2-400-120-125-90C',
  plan = walls + '_kB4500.C800-450-600' + windows,
  plain = plan.replace(/_k[^_]+/, '').replace(/[BC]/g, ''),
  of = (text, more) => ({ ...describedInputs({ width: 10, depth: 8, plan: text }), ...more }),
  types = inputs => Object.entries(declare(inputs).envelope.windowTypes)

describe('The kinds of glazing in the text of a plan', () => {
  it('come back as they were written, also without Sw or TLw, or without a window', () => {
    for (const kinds of ['kB4500', 'kC700', 'kB1300-500', 'kB1300--650', 'kB1300-500-650.C6200'])
      expect(planText(readPlan(`${walls}_${kinds}_gw0-500-120-125-90`))).toBe(`${walls}_${kinds}_gw0-500-120-125-90`)
    expect(planText(readPlan(plan))).toBe(plan)
    expect(readPlan(plan).panes).toEqual({ B: { u: 4.5 }, C: { u: 0.8, solar: 0.45, light: 0.6 } })
    expect(planText(readPlan(plain))).toBe(plain)
  })
  it('are refused where they say nothing sure', () => {
    for (const wrong of [
      ...['kA1300', 'kB1300.B1400', 'kC1300.B1400', 'k', 'kB', 'kB01300', 'kB1300_kC1300'].map(kinds => `${walls}_${kinds}_gw0-500-120-125-90`),
      `${walls}_gw0-500-120-125-90B`,
      `${walls}_kB1300_gw0-500-120-125-90C`,
      `${walls}_kB1300_gd0-500-90-215-0B`
    ])
      expect(() => read(write({ plan: wrong })), wrong).toThrow()
  })
  it('names a value that no window has', () => {
    const wrong = kinds => () => read(write({ plan: `${walls}_${kinds}_gw0-500-120-125-90` }))
    expect(wrong('kB7000')).toThrow(/Uw du vitrage B.*7 n’est pas possible.*0,7\sà\s6,2/)
    expect(wrong('kC1300-950')).toThrow(/Sw du vitrage C/)
    expect(wrong('kC1300--50')).toThrow(/TLw du vitrage C/)
  })
})

describe('What the calculation gets', () => {
  const inputs = of(plan, { glass: 1.3, shutters: true })
  it('is the glazing of each window, with a shutter that adds the same resistance to each', () => {
    const house = declare(inputs),
      typeOf = Object.fromEntries(house.shape.levels[0].openings.map(({ startM, typeId, sideId }) => [sideId + startM, house.envelope.windowTypes[typeId]])),
      all = Object.values(typeOf)
    expect(all.map(({ uValue }) => uValue)).toEqual([1.3, 4.5, 4.5, 0.8])
    expect(all.map(({ uValueWithPM }) => uValueWithPM)).toEqual([1.3, 4.5, 4.5, 0.8].map(u => closedBehind(inputs, u)))
    expect(new Set(all.map(({ uValueWithPM }) => uValueWithPM)).size).toBe(3)
    expect(countsOf(inputs)).toEqual({ A: 1, B: 2, C: 1 })
    // C lets in less of the sun than A, by its own Sw, and B as much as A.
    const same = declare(of(plain, { glass: 1.3, shutters: true })).envelope.windowTypes,
      sun = list => JSON.stringify(list.map(([, type]) => type.assembledSolarFactors))
    expect(sun(types(inputs).slice(0, 3))).toBe(sun(Object.entries(same).slice(0, 3)))
    expect(sun(types(inputs).slice(3))).not.toBe(sun(Object.entries(same).slice(3)))
  })
  it('is the same as before for a house without kinds, or with kinds that no window has', () => {
    const unused = of(plain.replace(walls, walls + '_kB4500'))
    expect(declare(unused).envelope.windowTypes).toEqual(declare(of(plain)).envelope.windowTypes)
  })
  it('goes into the files for other programs', () => {
    const { xml } = gbxmlOf(declare(inputs))
    for (const u of [1.3, 4.5, 0.8]) expect(xml).toMatch(new RegExp(`<U-value[^>]*>${u}<`))
    // The study writer has no place for the overhang of the second window.
    const study = writeStudy(declare(of(plan.replace('o40-10', ''), { glass: 1.3 }))).xml
    for (const u of [1.3, 4.5, 0.8]) expect(study).toMatch(new RegExp(`>${u}<`))
  })
  it('gives the same year in the fast calculation', { timeout: 60000 }, async () => {
    const house = declare(inputs),
      found = await compare(compileShape(house, teachingClimate(siteOf(house))), 1e-6)
    expect(found.library ?? found.refused).toBeUndefined()
    expect(found.first).toBeUndefined()
    expect(found.ledResult).toBeLessThan(1e-8)
  })
  it('shows on the picture what each window loses for each m², with its shutter', { timeout: 60000 }, async () => {
    const house = declare(inputs),
      heatBudgetDays = Array.from({ length: 8760 }, (_, hour) => Math.floor(hour / 24)),
      report = await simulate(compileShape(house, teachingClimate(siteOf(house))), { indicators: ['bbio'], heatBudget: true, heatBudgetDays }),
      lost = density(planOf({ inputs, house, report }), monthsIn('year')),
      [a, b, second, c] = [0, 1, 2, 3].map(index => lost['window:' + index])
    // Uw 1.3, 4.5 and 0.8, less at night behind a shutter that helps the worst window most.
    expect(b / a).toBeGreaterThan(2)
    expect(b / a).toBeLessThan(4.5 / 1.3)
    expect(second / b).toBeCloseTo(1, 1)
    expect(c).toBeLessThan(a)
  })
  it('leaves the setting out of what is unknown once no window has A', () => {
    const none = of(`${walls}_kB4500_gw0-500-120-125-90B`)
    expect(undecided(inputs)).toContain('glass')
    expect(undecided(none)).not.toContain('glass')
  })
})

describe('A change of the glazing', () => {
  const house = of(plan),
    rows = (a, b) => changesBetween(a, b).map(({ key, text }) => [key, text]),
    better = { ...house, own: withPaneU(house, 'B', 1.3) },
    moved = of(plan.replace('w0-500-120-125-90B', 'w0-500-120-125-90')),
    names = (a, b) => changesBetween(a, b).map(({ label }) => label)
  it('has a line for each kind, and one for the windows that have another', () => {
    expect(rows(house, better)).toEqual([['glassB', 'Uw 4,5 → 1,3 W/(m²·K)']])
    expect(rows(house, moved)).toEqual([['panes', '1 fenêtre B → A']])
    expect(names(house, { ...better, glass: 0.9 })).toEqual(['Vitrage A', 'Vitrage B'])
    expect(rows(of(plain), house).map(([key]) => key)).toEqual(['glassB', 'glassC', 'panes'])
    expect(rows(house, of(plan.replace('C800-450-600', 'C800')))).toEqual([['glassC', 'Sw 0,45 → comme A, TLw 0,6 → comme A']])
    expect(glazingChanged(house, better)).toBe('Avec un vitrage B qui isole mieux')
    expect(glazingChanged(house, { ...better, glass: house.glass + 1 })).toBe('Avec ces vitrages')
    expect(glazingChanged(of(plain), { ...of(plain), glass: 0.9 })).toBe('Avec des vitrages qui isolent mieux')
    // Another wall is a change of the house.
    expect(rows(house, of(plan.replace('e1000.n800.w1000', 'e1100.n800.w1100')))[0][0]).toBe('own')
  })
  it('can be taken back alone', () => {
    const both = { ...moved, own: withPaneU(moved, 'B', 1.3) }
    for (const { key, back } of changesBetween(house, both)) {
      const left = changesBetween(house, { ...both, ...back }).map(change => change.key)
      expect(left, key).toEqual(['glassB', 'panes'].filter(other => other !== key))
    }
    const [{ back }] = changesBetween(house, better)
    expect({ ...better, ...back }).toEqual(house)
  })
  it('stays in a variant by itself, so that a corrected wall reaches it', () => {
    const stored = differenceOf(house, better)
    expect(stored).toEqual({ set: {}, own: { panes: { B: '1300' } } })
    expect(applied(house, stored)).toEqual(better)
    const longer = of(plan.replace('e1000.n800.w1000', 'e1100.n800.w1100'))
    expect(applied(longer, stored)).toEqual({ ...longer, own: withPaneU(longer, 'B', 1.3) })
    // Letters are a part of the plan. The value of a kind is still that of the house.
    const other = differenceOf(house, moved)
    expect(applied(house, other)).toEqual(moved)
    expect(read(applied(better, other).own).plan).toMatch(/_kB1300\./)
    // A kind that the variant removes, or adds.
    const gone = { ...house, own: write({ ...read(house.own), plan: withKinds(plan, { C: '800-450-600' }) }) }
    for (const [a, b] of [[house, gone], [gone, house], [of(plain), house], [house, of(plain)]])
      expect(applied(a, differenceOf(a, b))).toEqual(b)
    expect(countsOf(gone)).toEqual({ A: 3, B: 0, C: 1 })
  })
  it('clashes with a variant that changes the same kind otherwise, and with no other', () => {
    const triple = { ...house, own: withPaneU(house, 'C', 0.7) }
    expect(clash(house, better, triple)).toEqual([])
    expect(clash(house, better, { ...house, own: withPaneU(house, 'B', 0.9) }).map(({ key }) => key)).toEqual(['glassB'])
  })
})

describe('The setting beside the pictures', () => {
  beforeEach(() => {
    // No year is needed here.
    listen({ progress() {}, failed() {}, missing() {}, day() {}, ready() {} })
    Object.assign(state, { houses: [firstHouse()], house: 0, inputs: { ...example }, files: {}, run: undefined })
    Object.assign(state, { start: undefined, trial: undefined, variants: undefined, variant: undefined, told: undefined })
    begin()
    adopt({ origin: 'described', name: '', content: 'described', inputs: of(plan), files: {} })
  })
  afterEach(halt)
  it('makes a variant of another Uw for B, which a file and a link keep', () => {
    const { glass, protectedU } = state.inputs
    attempt('glass', { glass, protectedU, own: withPaneU(state.inputs, 'B', 1.3) })
    expect(variantsNow()).toMatchObject([{ set: {}, own: { panes: { B: '1300' } } }])
    for (const link of [false, true]) {
      const { variants, current, reference } = readStudy(JSON.parse(JSON.stringify(snapshot(link))), link)
      expect(variants).toEqual([{ set: {}, own: { panes: { B: '1300' } } }])
      expect([describedBy(reference).plan, describedBy(current).plan].map(({ panes }) => panes.B.u)).toEqual([4.5, 1.3])
    }
    attempt('wall', { wall: 0.1 })
    setApart('glassB')
    expect(variantsNow().map(({ set, own }) => [set, own?.panes])).toEqual([[{ wall: 0.1 }, undefined], [{}, { B: '1300' }]])
  })
  it('names a value in a variant that no window has', () => {
    const file = JSON.parse(JSON.stringify(snapshot(false))),
      wrong = panes => () => readStudy({ ...file, variants: [{ set: {}, own: { panes } }] }, false)
    expect(wrong({ B: '9000' })).toThrow(/Variante 1.*Uw du vitrage B.*9 n’est/)
    for (const panes of [{ D: '1300' }, { B: 'x' }, { B: 1300 }, 'B', { B: '1300_w20' }]) expect(wrong(panes), JSON.stringify(panes)).toThrow()
  })
})

it('keeps the kinds of a plain rectangle, which the questions alone would lose', () => {
  const drawn = planBehind(describedBy({ own: write({ width: 10, depth: 8 }) }))
  drawn.panes = { B: { u: 4.5 } }
  expect(withPlan({ width: 10, depth: 8 }, drawn).plan).toMatch(/_kB4500$/)
})
