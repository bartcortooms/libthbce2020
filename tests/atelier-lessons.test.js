// What the page says of a change is true of the house it is said of.
import { describe, expect, it, vi } from 'vitest'
import { compile, simulate } from '../dist/index.js'
import { declare, defaults } from '../examples/studio/model.ts'
import { direction, lessonFor, lessons } from '../examples/studio/lessons.ts'
import { causeOf } from '../examples/studio/causes.ts'
import { wayTo } from '../examples/studio/why.ts'
import { partsFor } from '../examples/studio/fall.ts'
import { figuresOf, indicators, tightest } from '../examples/studio/figures.ts'
import { layersOf } from '../examples/studio/band.ts'
import { setLanguage } from '../examples/studio/i18n.ts'
import { leanYear, openClimate, total } from './atelier-year.js'

describe('What a change teaches', () => {
  const words = act => {
    try {
      return ['fr', 'en'].map(code => {
        vi.stubGlobal('document', { documentElement: {} })
        setLanguage(code)
        return act()
      })
    } finally {
      setLanguage('fr')
      vi.unstubAllGlobals()
    }
  }
  const figs = ['bbio', 'dh', 'cep']
  /** What the answer says of a change on each figure, in both languages: numbers, and steps that add up to the difference. */
  const explained = (key, a, b, name) => {
    for (const fig of a.shell || b.shell ? ['bbio'] : figs) {
      for (const { words: text } of words(() => causeOf(key, a, b, fig))) {
        expect(text.length, name + fig).toBeGreaterThan(20)
        expect(text, name + fig).not.toMatch(/undefined|NaN|Infinity/)
      }
      const size = run => total(partsFor(run, fig).map(([, value]) => value))
      expect(size(b) - size(a), name + fig).toBeCloseTo(b.report[fig].value - a.report[fig].value, 0)
    }
  }
  const steps = own => ({
    bay: { bay: own.example === 'attic' ? 10 : 16 },
    wall: { wall: 0.1 },
    roof: { roof: 0.3 },
    glass: { glass: 0.9, protectedU: 0.8 },
    q4: { q4: 0.3 },
    inertia: { inertia: own.inertia === 5 ? 3 : 5 },
    shutters: { shutters: !own.shutters },
    open: { open: 0.1, side: 0.1 },
    future: { future: '27c' },
    heat: { heat: 'panels', water: 'tank' }
  })
  // Each change in the example house, and in one house far from it.
  const envelope = ['bay', 'wall', 'roof', 'glass', 'q4'],
    use = ['inertia', 'shutters', 'open', 'future', 'heat']
  for (const [name, patch, keys] of [
    ['the example house', {}, [...envelope, ...use]],
    ['a heavy house in Marseille', { zone: 'H3', inertia: 5, bay: 6 }, envelope],
    ['an attic house without shutters', { example: 'attic', shutters: false }, ['bay', ...use]]
  ])
    it(`${name}: what a change of ${keys.join(', ')} teaches is true of it`, { timeout: 120000 }, async () => {
      const own = { ...defaults, ...patch },
        a = await leanYear(own)
      for (const key of keys) {
        const b = await leanYear({ ...own, ...steps(own)[key] })
        const lesson = lessons().find(item => item.key === key && item.holds(a, b))
        expect(lesson?.key, key).toBe(key)
        for (const text of words(() => lessonFor(key, lesson.fig, a, b).why(a, b))) {
          expect(text).toMatch(/\d/)
          expect(text).not.toMatch(/undefined|NaN/)
        }
        explained(key, a, b, key + ' ')
        explained(key, b, a, key + ' back ')
      }
    })

  // The answer has to stand in whatever house the visitor has, and not only in the example.
  // Heat recovery is compared with extraction at a fixed rate: beside extraction that follows humidity it can heat more.
  for (const [name, own] of Object.entries({
    'the example house': {},
    'a gable with panels in Marseille, without shutters': {
      example: 'pitched',
      zone: 'H3',
      shutters: false,
      heat: 'panels',
      water: 'tank'
    }
  }))
    it('what a change of equipment teaches is true of ' + name, { timeout: 120000 }, async () => {
      const inputs = { ...defaults, vent: 'fixed', ...own },
        a = await leanYear(inputs)
      for (const [id, patch] of Object.entries({
        recovery: { vent: 'recovery' },
        active: { cooling: true },
        pv: { solar: true },
        wood: own.heat ? { heat: 'pellet' } : { heat: 'pellet', water: 'tank' }
      })) {
        const { key, holds } = lessons().find(item => item.id === id),
          b = await leanYear({ ...inputs, ...patch })
        expect(holds(a, b), id).toBe(true)
        explained(key, a, b, id + ' ')
        explained(key, b, a, id + ' back ')
      }
    })

  it(
    'the same window raises Bbio in one house and lowers it in another, and the lesson says which',
    { timeout: 60000 },
    async () => {
      const said = []
      // The second house is very heavy and stands where summers are cooler.
      for (const own of [{}, { inertia: 5, zone: 'H1a' }]) {
        const from = { ...defaults, ...own },
          a = await leanYear(from),
          b = await leanYear({ ...from, bay: 16 })
        said.push([
          direction(a.report.bbio.value, b.report.bbio.value),
          lessonFor('bay', 'bbio', a, b).why(a, b).includes('le froid en plus l’emporte')
        ])
      }
      expect(said).toEqual([
        [1, true],
        [-1, false]
      ])
    }
  )

  it(
    'names no winner between heating and cooling where light turns Bbio the other way',
    { timeout: 60000 },
    async () => {
      const from = { ...defaults, inertia: 5, zone: 'H1b' },
        a = await leanYear(from),
        b = await leanYear({ ...from, bay: 14 }),
        { heatingNeeds, coolingNeeds } = b.report.bbio.detail.components,
        before = a.report.bbio.detail.components
      // The two needs together rise, and Bbio falls.
      expect(heatingNeeds + coolingNeeds).toBeGreaterThan(before.heatingNeeds + before.coolingNeeds)
      expect(b.report.bbio.value).toBeLessThan(a.report.bbio.value)
      for (const [one, other] of [
        [a, b],
        [b, a]
      ]) {
        const [text] = words(() => lessonFor('bay', 'bbio', one, other).why(one, other))
        expect(text).toContain('se compensent presque')
        expect(text).not.toContain('l’emporte')
      }
    }
  )

  it('an answer does not leave a surprise or a contradiction unexplained', { timeout: 120000 }, async () => {
    const lean = leanYear,
      a = await lean({})
    const said = async (key, fig, patch) => {
      const b = await lean(patch)
      return { b, id: lessonFor(key, fig, a, b)?.id, text: words(() => causeOf(key, a, b, fig).words)[0] }
    }
    // Bbio rises and Cep falls, because the cooling needed is not bought.
    const wide = await said('bay', 'cep', { bay: 16 })
    expect([
      wide.id,
      wide.b.report.bbio.value > a.report.bbio.value,
      wide.b.report.cep.value < a.report.cep.value
    ]).toEqual(['apart', true, true])
    // Heat recovery saves no heating beside a smaller flow, and its fans take more.
    const recovery = await said('vent', 'cep', { vent: 'recovery' })
    expect(recovery.id).toBe('unrecovered')
    expect(recovery.b.report.cep.value).toBeGreaterThan(a.report.cep.value)
    // A heavy house saves mostly cooling.
    const heavy = await said('inertia', 'bbio', { inertia: 5 })
    expect(heavy.id).toBe('mass')
    expect(heavy.text).toContain('surtout le froid qui baisse')
    // More is bought and Cep falls: both sides of the sum are given, and they add up to it.
    const open = await said('open', 'cep', { open: 80, side: 80 }),
      [bought, allowance] = [...open.text.matchAll(/\s:\s([+−][\d,]+)/g)].map(([, x]) =>
        Number(x.replace('−', '-').replace(',', '.'))
      )
    expect(bought).toBeGreaterThan(0)
    expect(open.text).toContain('le forfait l’emporte')
    expect(Math.abs(bought + allowance - (open.b.report.cep.value - a.report.cep.value))).toBeLessThan(0.11)
    // Two amounts never read the same, and more sun is not given beside a lower DH.
    const [, now, before] = (await said('width', 'bbio', { width: 7 })).text.match(
      /([\d,]+)\skWh\*\* au lieu de ([\d,]+)/
    )
    expect(now).not.toBe(before)
    expect((await said('glass', 'dh', { glass: 1.8, protectedU: 1.44 })).text).not.toContain('le soleil apporte')
    // A link to layers of the year leads to ones that the figure has. The figure itself has no name.
    for (const { fig, look } of lessons())
      for (const layer of look?.[1].layers?.filter(Boolean) ?? [])
        expect(words(() => layersOf(look[1].fig ?? fig, a).map(([key]) => key))[0]).toContain(layer)
    // Cep is counted by the square metre.
    expect((await said('size', 'cep', { size: 120 })).text).toMatch(/par\sm²/)
  })

  it('the reason begins with the change and names what moved the figure', { timeout: 120000 }, async () => {
    const lean = leanYear,
      a = await lean({}),
      told = (key, fig, b) => words(() => wayTo(key, a, b, fig))[0]
    const comma = value => value.toFixed(1).replace('.', ',')
    const wide = await lean({ bay: 16 }),
      bbio = told('bay', 'bbio', wide)
    expect(bbio.change).toBe('Avec une baie plus grande')
    expect(bbio.then).toMatch(/^il entre plus de soleil\s: .*le froid en plus l’emporte\.$/)
    // The steps go from the first quantity to the figure itself, and leave out what did not move.
    expect(bbio.steps[0].name).toBe('soleil d’hiver')
    expect(bbio.steps.at(-1)).toMatchObject({
      name: 'Bbio',
      from: comma(a.report.bbio.value),
      to: comma(wide.report.bbio.value)
    })
    for (const { from, to } of bbio.steps) expect(from).not.toBe(to)
    expect(told('bay', 'cep', wide).then).toContain('personne ne l’achète')
    // The larger part comes first: a heavy house saves more on the allowance than on what is bought.
    expect(told('inertia', 'cep', await lean({ inertia: 5 })).then).toMatch(/^le forfait d’été baisse avec le DH, et /)
    // In Trappes the allowance falls while DH rises: the sentence does not tie the two.
    const trappes = await lean({ zone: 'H1a' })
    expect(trappes.report.dh.value).toBeGreaterThan(a.report.dh.value)
    expect(told('zone', 'cep', trappes).then).toContain('le forfait d’été baisse. ')
    // A figure that stays has no reason to give.
    expect(told('vent', 'bbio', await lean({ vent: 'recovery' }))).toBeUndefined()
  })

  it('a figure calculated alone is the figure of the whole year', { timeout: 60000 }, async () => {
    for (const patch of [{}, { heat: 'pellet', water: 'tank', example: 'attic' }]) {
      const inputs = { ...defaults, ...patch },
        { report } = await leanYear(inputs),
        house = declare(inputs),
        study = compile(house, await openClimate(inputs, house))
      for (const fig of figs) {
        const alone = figuresOf(await simulate(study, { indicators: indicators[fig] })),
          whole = figuresOf(report)
        expect(alone.values[fig], fig).toBe(whole.values[fig])
        expect(tightest(alone, fig), fig).toEqual(tightest(whole, fig))
      }
    }
  })
})
