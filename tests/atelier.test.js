import { readFileSync, readdirSync } from 'node:fs'
import { setTimeout as pause } from 'node:timers/promises'
import { URL } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { compile, loadClimate, simulate, siteOf, teachingClimate, tryCompile } from '../dist/index.js'
import { declare, defaults, siteOfDeclaration } from '../examples/studio/model.ts'
import { packages } from '../examples/studio/packages.ts'
import { equipmentKeys, offers, refusal, sizeOffer } from '../examples/studio/equipment.ts'
import { closedBehind, withGlass } from '../examples/studio/glazing.ts'
import { changesBetween } from '../examples/studio/changes.ts'
import { direction, explain, offered, pairOf, question, questions, reasonFor } from '../examples/studio/questions.ts'
import { choices, exacts, groups, ranked, signature, wordsFor } from '../examples/studio/options.ts'
import { linkOf, readLink, readStudy, snapshot } from '../examples/studio/studies.ts'
import { inTwo } from '../examples/studio/asking.ts'
import { answer, ask, askWhy, change, giveBack, go, keepAnswer, state } from '../examples/studio/store.ts'
import { zones, siteOfZone, withHeatwave, openYears } from '../examples/studio/weather.ts'
import { withSun } from '../examples/weather/sun.ts'
import { compute, halt, listen } from '../examples/studio/worker.ts'
import { hottest } from '../examples/studio/lanes.ts'
import { legal, rowOf, startOf, sum } from '../examples/studio/tools.ts'
import { curvesOf, tooHot } from '../examples/studio/curves.ts'
import { ceilingOn, figuresOf, tightest } from '../examples/studio/figures.ts'
import { statement, writeStudy } from '../examples/studio/rsee.ts'
import { recognise, refuseBinary } from '../examples/studio/recognise.ts'
import { checkYear, modeOf, plainCsv } from '../examples/studio/weather-file.ts'
import { fileNameOf } from '../examples/studio/houses.ts'
import { syntheticRsee } from './rsee-fixture.js'
import { heaviest, rows } from '../examples/studio/rank.ts'
import { cancelSeries, figuresFor, remember, runSeries, series, yieldRanking } from '../examples/studio/results.ts'
import { annual } from '../examples/studio/energy.ts'
import { balance } from '../examples/studio/flow.ts'
import { bbioAccount, ceilingOf, cepAccount, dhAccount, nodeAccount } from '../examples/studio/accounts.ts'
import { lineName, pathNames, tally } from '../examples/studio/budget.ts'
import { jumps } from '../examples/studio/jumps.ts'
import { partsOf } from '../examples/studio/sum.ts'
import { byMonth, reading } from '../examples/studio/band.ts'
import { palette } from '../examples/studio/color.ts'
import { setLanguage } from '../examples/studio/i18n.ts'

const baseline = { ...defaults, json: 'private draft left in editor' }
const session = {
  inputs: { ...baseline, bay: 12 }, before: { inputs: baseline },
  fig: 'dh', near: 1, hour: 4936
}
const without = (value, ...keys) => Object.fromEntries(Object.entries(value).filter(([key]) => !keys.includes(key)))
/** A study as the first format wrote it. */
const old = (data, view = 'compare') => ({ ...without(data, 'figure', 'near'), format: 'atelier-thbce/1', view, hour: 4936, level: 2 })

describe('Inspecting the same event across pictures', () => {
  it('keeps the hour and zoom while clearing figure-specific layers', () => {
    const saved = { ...state }
    try {
      Object.assign(state, { fig: 'bbio', near: 2, hour: 4936, layer: 'sun' })
      for (const fig of ['dh', 'cep', 'bbio']) {
        go({ fig })
        expect(state).toMatchObject({ fig, near: 2, hour: 4936, layer: '' })
      }
    } finally { Object.assign(state, saved) }
  })

  it('distinguishes the largest hourly excess from the largest daily total', () => {
    const excess = new Float32Array(8760)
    excess[3700] = 5
    excess[3900] = 4
    excess[3901] = 3
    expect(jumps({ curves: { summer: { excess } } }, 'dh').map(item => item[1])).toEqual([3700, 3900])
  })

  // A link to such a picture without an hour left the page on "The year is being calculated".
  it('opens a day even for a figure the house does not have', () => {
    const shell = { curves: { need: { heating: new Float32Array(8760), cooling: new Float32Array(8760) } } }
    for (const fig of ['dh', 'cep']) expect(jumps(shell, fig)).toEqual([['Un jour d’hiver', expect.any(Number)]])
  })
})

describe('The two ceilings of Cep', () => {
  const figures = (cep, cepNr, cepMax = 85.5, nrMax = 62.7) => ({ values: { cep, cepNr }, limits: { cep: cepMax, cepNr: nrMax }, over: { cep: cep > cepMax, cepNr: cepNr > nrMax } })

  it('shows the one the house is closest to, or exceeds', () => {
    expect(tightest(figures(59.9, 59.9), 'cep')).toMatchObject({ key: 'cepNr', limit: 62.7, over: false })
    expect(tightest(figures(65, 65), 'cep')).toMatchObject({ key: 'cepNr', over: true })
    // Wood counts in Cep and not in Cep,nr.
    expect(tightest(figures(84, 20), 'cep')).toMatchObject({ key: 'cep', limit: 85.5, over: false })
    expect(tightest({ values: { dh: 842 }, limits: { dh: 1250 }, over: { dh: false } }, 'dh')).toMatchObject({ key: 'dh', limit: 1250 })
    expect(tightest({ values: { bbio: 70 }, limits: {}, over: {} }, 'bbio')).toMatchObject({ limit: undefined, over: false, share: undefined })
  })

  it('does not draw the Cep,nr ceiling on the scale of a different Cep', () => {
    expect(ceilingOn(figures(65, 65), 'cep')).toMatchObject({ limit: 62.7, over: true })
    expect(ceilingOn(figures(70, 61), 'cep')).toMatchObject({ key: 'cep', limit: 85.5, over: false })
  })

  it('marks a choice above Cep,nr in the ranking although it stays under Cep', () => {
    const files = { bc: { name: 'ranking test', size: 1, lastModified: 1 } }, inputs = { ...defaults, climate: 'csv' }, home = figures(59.9, 59.9)
    remember(inputs, home, files)
    for (const item of choices('wall', inputs).filter(item => !item.now)) remember({ ...inputs, ...item.patch }, item.patch.wall === 0.36 ? figures(65, 65) : figures(57, 57), files)
    const { dots, high } = rows('cep', inputs, files, home).find(row => row.key === 'wall')
    expect(dots.filter(dot => dot.over).map(dot => dot.patch.wall)).toEqual([0.36])
    expect(high).toBeGreaterThan(1)
    // The answer above the ranking is its first line, and there is none where nothing moves the figure.
    expect(heaviest('cep', inputs, files, home)).toBe('wall')
    expect(heaviest('dh', inputs, files, home)).toBeUndefined()
  })

})

describe('Atelier study files and links', () => {
  it('restores a comparison from controls without sharing the editor buffer or weather', () => {
    const data = snapshot(true, { ...session, files: { bc: 'local input' } })
    const encoded = encodeURIComponent(JSON.stringify(data))
    expect(encoded).not.toContain('private')
    expect(encoded).not.toContain('local')
    const study = readStudy(JSON.parse(decodeURIComponent(encoded)), true)
    expect(study.current.bay).toBe(12)
    expect(study.reference.bay).toBe(defaults.bay)
    expect(study.current.json).toBe('')
    expect(study).toMatchObject({ figure: 'dh', near: 1, hour: 4936 })
  })

  it('writes a link it can read, and refuses a broken one', () => {
    state.inputs = { ...defaults, zone: 'H3' }
    expect(readLink(linkOf()).current.zone).toBe('H3')
    state.inputs = { ...defaults }
    expect(readLink('#stage')).toBeUndefined()
    expect(() => readLink('#study=%7B')).toThrow()
  })

  it('still opens files and links of the first format, with their values', () => {
    const data = snapshot(true, session)
    for (const [view, figure, near] of [['compare', 'bbio', 0], ['house', 'bbio', 0], ['hour', 'bbio', 2], ['summer', 'dh', 0], ['energy', 'cep', 0]]) {
      const study = readLink('#study=' + encodeURIComponent(JSON.stringify(old(data, view))))
      expect(study).toMatchObject({ figure, near, hour: near ? 4936 : null })
      expect(study.current).toEqual({ ...defaults, bay: 12 })
      expect(study.reference).toEqual({ ...defaults })
    }
    expect(() => readStudy(old(data, 'unknown'), true)).toThrow()
  })

  it('allows private inputs only in files, on either side of the comparison', () => {
    for (const input of [
      { ...baseline, climate: 'csv' },
      { ...baseline, example: 'custom', json: JSON.stringify(declare(defaults)) }
    ]) {
      for (const variation of [{ inputs: input }, { before: { inputs: input } }]) {
        const privateStudy = { ...session, ...variation }
        expect(() => snapshot(true, privateStudy)).toThrow()
        const file = snapshot(false, privateStudy)
        expect(readStudy(file, false).hour).toBe(4936)
        expect(() => readStudy(file, true)).toThrow()
      }
    }
  })

  it('reopens a study saved before the regional weather, at Tours under today’s climate', () => {
    const data = old(snapshot(true, session))
    expect([data.current.zone, data.current.future]).toEqual(['H2b', 'now'])
    const study = readStudy({ ...data, current: { ...without(data.current, 'zone', 'future'), climate: 'synthetic' } }, true)
    expect(study.current).toMatchObject({ climate: 'open', zone: 'H2b', future: 'now' })
    expect(() => readStudy({ ...data, current: { ...data.current, zone: 'H9' } }, true)).toThrow()
    expect(() => readStudy({ ...data, current: { ...data.current, future: '6c' } }, true)).toThrow()
  })

  it('refuses invalid time, unknown settings and out-of-range controls', () => {
    const data = snapshot(true, session)
    for (const invalid of [{ hour: 8760 }, { figure: 'unknown' }, { near: 3 }, { language: 'de' }, { format: 'atelier-thbce/3' },
      { current: { ...data.current, open: 105 } }, { reference: { ...data.reference, extra: true } }]) {
      expect(() => readStudy({ ...data, ...invalid }, true)).toThrow()
    }
  })

  // Until shutters were a setting, two packages of the rectangular house brought them and nothing else had any.
  const written = patch => { const data = snapshot(true, { inputs: { ...defaults }, fig: 'dh', near: 0 }); return { ...data, current: { ...without(data.current, 'shutters', 'size', ...equipmentKeys), system: 'typical', ...patch } } }
  it('reopens a house saved before the shutter setting with the shutters it had, in every format', () => {
    for (const [patch, name, shutters] of [
      [{ system: 'typical' }, 'typical', true], [{ system: 'shutters' }, 'electric', true], [{ system: 'gas' }, 'gas', false], [{ system: 'air-water' }, 'air-water', false],
      [{ example: 'attic', system: 'electric' }, 'electric', false], [{ example: 'pitched', system: 'electric' }, 'electric', false], [{ example: 'drawing', system: 'electric' }, 'electric', false],
      [{ example: 'shell' }, 'typical', false]
    ]) {
      const data = { ...written(patch), reference: written({}).current }
      for (const study of [
        readStudy(data, false), readLink('#study=' + encodeURIComponent(JSON.stringify(data))), readStudy(old(data), true), recognise('a.json', JSON.stringify(data)).study
      ]) {
        expect(study.current, JSON.stringify(patch)).toMatchObject({ ...without(patch, 'system'), ...packages[name], size: 76, shutters })
        expect(study.current).not.toHaveProperty('system')
        expect(study.reference).toEqual({ ...defaults })
        // What is written from now on says it in full, and is read as it stands.
        expect(readStudy(snapshot(true, { ...session, inputs: study.current }), true).current).toEqual(study.current)
      }
    }
    // A new file names its shutters: the retired package is not a package in it.
    expect(() => readStudy(written({ system: 'shutters', shutters: true }), true)).toThrow()
    expect(() => readStudy(written({ shutters: 'yes' }), true)).toThrow()
    // Nor does it name a package beside the settings that took its place, or a pair that is not calculated.
    const now = patch => { const data = snapshot(true, { inputs: { ...defaults }, fig: 'dh', near: 0 }); return { ...data, current: { ...data.current, ...patch } } }
    expect(readStudy(now({}), true).current).toEqual({ ...defaults })
    for (const patch of [{ system: 'gas' }, { heat: 'coal' }, { water: 'tank', vent: 'none' }, { cooling: 'yes' }, { heat: 'logs', water: 'same' }, { heat: 'pellet', water: 'tank', cooling: true }, { size: 80 }, { size: 120, heat: 'air', water: 'tank' }])
      expect(() => readStudy(now(patch), true), JSON.stringify(patch)).toThrow()
  })

  it('gives those old houses the figures they had', { timeout: 120000 }, async () => {
    // Unrounded, from the version before the setting.
    for (const [patch, bbio, dh, cep] of [
      [{ system: 'shutters' }, 71.70331562983608, 845.3564500585907, 162.6219813910462], [{ system: 'gas' }, 79.544429858592, 1338.2213399301518, 112.95258805644794],
      [{ example: 'attic', system: 'electric' }, 79.90397918469947, 1585.3042650070684, 159.65611375397546]
    ]) {
      const values = await figuresOnly(readStudy(written(patch), true).current)
      for (const [key, was] of Object.entries({ bbio, dh, cep })) expect(values[key], JSON.stringify(patch) + key).toBeCloseTo(was, 9)
    }
  })

  const figuresOnly = async inputs => {
    const house = declare(inputs)
    return figuresOf(await simulate(compile(house, await openClimate(inputs, house)), {})).values
  }
  // Each package once, in one of the four shapes, unrounded, from the version in which it was one setting. All 64 pairs
  // and the shell were compared in the same way when the settings were separated.
  it.each([
    ['rectangle', 'typical', 71.70331562983608, 841.8494899748541, 59.94088991625668, 59.94088991625668],
    ['drawing', 'hygro', 80.24391574166357, 1031.852077978625, 149.96667580567322, 149.96667580567322],
    ['pitched', 'electric', 81.27834892209754, 1102.7018729513375, 177.59493899720943, 177.59493899720943],
    ['attic', 'electric-pv', 73.09346362519673, 1045.4506298947902, 153.317908191981, 153.317908191981],
    ['drawing', 'double-flow', 80.24391574166357, 1060.6997051765602, 159.24388688502538, 159.24388688502538],
    ['pitched', 'air-air', 81.27834892209754, 1117.8540025636978, 115.32843956484916, 115.32843956484916],
    ['attic', 'air-water', 73.09346362519673, 1057.0723202519232, 105.8604399273285, 105.8604399273285],
    ['rectangle', 'variable-flow', 71.70331562983608, 854.9069796111255, 96.05824277431721, 96.05824277431721],
    ['pitched', 'floor-cooling', 81.73396103384493, 1116.4140422962264, 119.65287162720766, 119.65287162720766],
    ['attic', 'floor-cet', 73.59263655567507, 1055.4397609973812, 95.60138071706483, 95.60138071706483],
    ['rectangle', 'floor-pv', 71.70331562983608, 854.1862506491586, 82.1038789032772, 82.1038789032772],
    ['drawing', 'gas', 80.24391574166357, 1029.9969360855018, 121.22077741184874, 121.22077741184874],
    ['attic', 'combi', 73.09346362519673, 1012.3334798316328, 91.9964861563148, 91.9964861563148],
    ['rectangle', 'gas-water', 71.70331562983608, 828.9688975700903, 142.14138348403003, 142.14138348403003],
    ['drawing', 'logs', 80.24391574166357, 1029.9969358412918, 169.5735955900866, 147.18075769836562],
    ['pitched', 'pellet', 81.27834892209754, 1102.7017154866303, 156.41637575133294, 116.27202819949801]
  ])('gives an old file of the house %s with the package %s the figures it had', { timeout: 60000 }, async (example, system, ...was) => {
    const { current } = readStudy(written({ example, system, shutters: true, turn: example === 'drawing' ? 0 : 90 }), true)
    const values = await figuresOnly(current)
    for (const [i, key] of ['bbio', 'dh', 'cep', 'cepNr'].entries()) expect(values[key], key).toBeCloseTo(was[i], 9)
  })

  it('can reopen every question with its pair of declarations', () => {
    expect(questions()).toHaveLength(14)
    for (const item of questions()) {
      const inputs = item.id === 'orientation' ? { ...defaults, example: 'drawing' } : item.id === 'wood' ? { ...defaults, ...packages.hygro } : defaults, { from, to } = pairOf(item, inputs)
      const restored = readStudy(snapshot(true, { ...session, inputs: to, before: { inputs: from }, fig: item.fig }), true)
      expect(JSON.stringify(declare(restored.current))).toBe(JSON.stringify(declare(to)))
      expect(JSON.stringify(declare(restored.reference))).toBe(JSON.stringify(declare(from)))
      // The year 2050 is the same house in another weather.
      if (item.id === 'future') expect(restored.current.future).toBe('27c')
      else expect(JSON.stringify(declare(to))).not.toBe(JSON.stringify(declare(from)))
    }
  })
})

describe('The questions under the picture', () => {
  const ids = inputs => offered(inputs).map(item => item.id)
  it('are asked about the house on screen, and only where they make sense', () => {
    expect(ids({ ...defaults, turn: 90 })).not.toContain('orientation')
    // A question about equipment changes one setting of this house, and is not asked where the calculation refuses it.
    expect(ids(defaults)).toEqual(expect.arrayContaining(['recovery', 'active', 'pv', 'pump']))
    const own = { ...defaults, ...packages.hygro, inertia: 5 }
    expect(pairOf(question('pv'), own)).toMatchObject({ from: own, to: { ...own, solar: true } })
    expect(ids({ ...defaults, ...packages.pellet })).not.toContain('active')
    expect(ids({ ...defaults, example: 'shell' })).not.toContain('pv')
    for (const example of ['rectangle', 'drawing', 'pitched', 'attic']) for (const shutters of [true, false]) {
      expect(pairOf(question('shutters'), { ...defaults, example, shutters }).to).toEqual({ ...defaults, example, shutters: !shutters })
      expect(pairOf(question('pump'), { ...defaults, example, shutters }).to).toEqual({ ...defaults, example, shutters, heat: 'panels', water: 'tank' })
    }
    expect(ids(own)).not.toContain('inertia')
    expect(ids(own)).not.toContain('pump')
    expect(ids({ ...defaults, bay: 16, wall: 0.1, glass: 0.9, q4: 0.3 }).filter(id => ['glazing', 'wall', 'triple', 'airtight'].includes(id))).toEqual([])
    expect(ids({ ...defaults, example: 'drawing' })[0]).toBe('orientation')
    expect(pairOf(question('glazing'), { ...defaults, bay: 6, example: 'attic' }).to.bay).toBe(10)
    expect(ids({ ...defaults, climate: 'csv' })).not.toContain('future')
    for (const step of [{ wall: 0.13 }, { q4: 0.4 }]) for (const item of questions().filter(({ key }) => key in step)) expect(pairOf(item, { ...defaults, ...step }).to[item.key]).toBeLessThan(step[item.key])
  })

  it('offer nothing that the house has already', () => {
    for (const [name, id] of [['floor-pv', 'pv'], ['electric-pv', 'pv'], ['air-air', 'active'], ['double-flow', 'recovery'], ['pellet', 'wood']]) {
      expect(ids({ ...defaults, ...packages[name] }), name).not.toContain(id)
      expect(ids({ ...defaults, ...packages.hygro })).toContain(id)
    }
    const own = name => ({ ...defaults, example: 'custom', json: JSON.stringify(declare({ ...defaults, ...packages[name] })) })
    expect(ids(own('floor-pv'))).not.toContain('pv')
  })

  it('put the conclusion of a reason first on a phone, and lose no word of it', () => {
    const [first, rest] = inTwo('More sun comes in. More heat is lost. **The sun wins.**')
    expect([first, rest]).toEqual(['**The sun wins.**', 'More sun comes in. More heat is lost.'])
    expect(inTwo('Nothing moves. The method says so.')).toEqual(['Nothing moves.', 'The method says so.'])
    // A long first sentence would push the picture down: it is read after it.
    expect(inTwo('a'.repeat(140) + '. End.')[0]).toBe('')
  })

  it('count a move of two per cent at most as about the same', () => {
    expect([direction(100, 102), direction(100, 97), direction(100, 103), direction(0, 0), direction(0, 5)]).toEqual([0, -1, 1, 0, 1])
  })

  it('give the house back with its earlier changes, or add their own change to them', async () => {
    const saved = { ...state }, draw = vi.stubGlobal('Worker', class { postMessage() {} terminate() {} })
    const start = { inputs: { ...defaults } }, inputs = { ...defaults, inertia: 5 }, run = { inputs, files: {} }, item = question('glazing')
    const begin = () => { Object.assign(state, { inputs, files: {}, run, before: start, aside: undefined, asked: undefined, busy: false, near: 0 }); ask(item.id, pairOf(item, inputs)) }
    /** The year of the question, as if the worker had answered. */
    const land = () => { state.run = { inputs: state.inputs, files: {} }; state.asked = { ...state.asked, stage: 'done' }; state.busy = false }
    try {
      begin()
      giveBack()
      expect(state).toMatchObject({ run, before: start, asked: undefined })
      begin(); answer(-1); land()
      expect(state.before).toBe(run)
      giveBack()
      expect(state).toMatchObject({ inputs, run, before: start, asked: undefined })
      begin(); answer(); land(); keepAnswer()
      expect(state.before).toBe(start)
      expect(state.inputs).toEqual({ ...inputs, bay: 16 })
      // A setting changed during a question joins it to the earlier changes as well.
      begin(); answer(1); land(); change({ wall: 0.15 })
      expect(state).toMatchObject({ before: start, asked: undefined, inputs: { inertia: 5, bay: 16, wall: 0.15 } })
      askWhy('wall')
      giveBack()
      expect(state.asked).toBeUndefined()
      // There is no weather here: let the last request fail before the state is put back.
      await pause(20)
    } finally { Object.assign(state, saved); draw.unstubAllGlobals() }
  })
})

describe('Atelier houses and weather', () => {
  it('declares the house at the reference station of each zone', () => {
    for (const zone of zones) {
      const site = declare({ ...defaults, zone }).site
      expect(site.climateZone).toBe(zone)
      expect(site).toMatchObject(siteOfZone(zone))
    }
  })

  it('puts the heatwave hours back into the typical year', () => {
    const year = 'h,te0 (C)\n0,1.0\n1,2.0\n2,3.0\n'
    expect(withHeatwave(year, 'h,te0 (C)\n1,9.5')).toBe('h,te0 (C)\n0,1.0\n1,9.5\n2,3.0\n')
    const sunny = withSun('h,te0 (C)\n0,1.0\n12,2.0', 47.4, 0.7).split('\n')
    expect(sunny[0]).toBe('h,te0 (C),Gamma (),Psi ()')
    expect(sunny[1].split(',')).toHaveLength(4)
  })

  it('moves the closed-shutter value with the glazing and undoes both together', () => {
    expect(closedBehind(defaults, 0.9)).toBe(0.8)
    for (const glass of [0.7, 0.9, 1.35, 1.8, 3]) expect(closedBehind({ glass, protectedU: closedBehind(defaults, glass) }, defaults.glass)).toBe(defaults.protectedU)
    const dragged = { ...defaults }
    for (let glass = 1.2; glass > 0.89; glass -= 0.05) Object.assign(dragged, withGlass(dragged, Math.round(glass * 20) / 20))
    expect(dragged).toMatchObject({ glass: 0.9, protectedU: 0.8 })
    // The value of a closed shutter is no change to a house that has none.
    expect(changesBetween({ ...defaults, shutters: false }, { ...defaults, shutters: false, protectedU: 0.7 })).toEqual([])
    expect(changesBetween(defaults, { ...defaults, shutters: false, protectedU: 0.7 }).map(item => item.key)).toEqual(['shutters'])
    const [change, ...others] = changesBetween(defaults, dragged)
    expect(others).toEqual([])
    expect({ ...dragged, ...change.back }).toEqual(defaults)
    // A study saved before the two moved together goes back to exactly what it held.
    const saved = { ...defaults, glass: 0.9 }
    expect({ ...saved, ...changesBetween(defaults, saved)[0].back }).toEqual(defaults)
    expect(changesBetween(defaults, { ...dragged, protectedU: 0.7 }).map(item => item.key)).toEqual(['glass', 'protectedU'])
  })

  it('offers only houses the calculation accepts, and names each of them apart', () => {
    for (const example of ['rectangle', 'drawing', 'pitched', 'attic', 'shell']) for (const name of Object.keys(packages)) {
      const inputs = { ...defaults, example, ...packages[name] }
      for (const key of [...ranked(inputs), 'example']) {
        const list = choices(key, inputs).filter(item => !item.blocked).map(item => ({ ...inputs, ...item.patch }))
        for (const house of list) expect(() => declare(house)).not.toThrow()
        // Figures are kept under this name: two houses that share it would show each other's results.
        if (key !== 'example') expect(new Set(list.map(house => signature(house))).size).toBe(new Set(list.map(house => JSON.stringify([declare(house), house.future]))).size)
      }
    }
  })
})

describe('One choice changes one thing', () => {
  const types = ['rectangle', 'drawing', 'pitched', 'attic']
  const values = {
    heat: ['pump', 'floor', 'air', 'gas', 'pellet', 'logs', 'panels', 'pump-default', 'pump-reset', 'floor-default'], water: ['same', 'heat-pump', 'tank', 'gas', 'heat-pump-only'],
    vent: ['hygro', 'fixed', 'recovery'], cooling: [false, true], solar: [false, true]
  }
  const machines = Object.entries(values).reduce((all, [key, list]) => all.flatMap(made => list.map(value => ({ ...made, [key]: value }))), [{}])
  const accepted = inputs => {
    try {
      const house = declare(inputs)
      return !tryCompile(house, teachingClimate(siteOf(house))).issues?.length
    } catch { return false }
  }
  it.each([['rectangle', 76], ['rectangle', 100], ['rectangle', 120], ...types.slice(1).map(example => [example, 76])])('says of every combination of equipment whether the library calculates it: %s of %i m²', { timeout: 120000 }, (example, size) => {
    for (const machine of machines) {
      const inputs = { ...defaults, example, size, ...machine }
      // Panels on the roof are tried with what is calculated without them.
      if (machine.solar && refusal(inputs)) continue
      expect(accepted(inputs), JSON.stringify(machine)).toBe(!refusal(inputs))
    }
  })
  it('the library accepts the shutters and the shell too', () => {
    for (const example of [...types, 'shell']) for (const shutters of [true, false]) {
      const house = declare({ ...defaults, example, shutters })
      expect(accepted({ ...defaults, example, shutters })).toBe(true)
      expect(house.envelope.windowTypes.clear.pmType).toBe(shutters ? 'volet' : undefined)
      if (example === 'rectangle') expect(house.envelope.windowTypes.casement.pmType).toBe(shutters ? 'volet' : undefined)
    }
  })

  it('offers every part of the equipment, with the reason where it cannot be taken and with what follows it', () => {
    for (const machine of machines) for (const size of [76, 120]) {
      const inputs = { ...defaults, ...machine, size }
      if (refusal(inputs)) continue
      for (const key of equipmentKeys) {
        const list = offers(key, inputs)
        // Nothing is hidden, and nothing changes that was not said.
        expect(list).toHaveLength(offers(key, defaults).length)
        for (const { patch, blocked, follows } of list) {
          expect(Boolean(blocked)).toBe(Boolean(refusal({ ...inputs, ...patch })))
          expect(Boolean(follows)).toBe(Object.keys(patch).length > 1 && !blocked)
        }
      }
    }
    const at = (key, value, inputs) => offers(key, { ...defaults, ...inputs }).find(({ patch }) => patch[key] === value)
    expect(at('heat', 'air')).toMatchObject({ patch: { heat: 'air', water: 'heat-pump' }, follows: expect.stringContaining('chauffe-eau thermodynamique') })
    expect(at('water', 'gas').blocked).toBeTruthy()
    expect(at('heat', 'pellet', { cooling: true }).blocked).toContain('climatisation')
    expect(choices('heat', { ...defaults, heat: 'pump-default' }).find(item => item.now).own).toBe(true)
  })

  it('other equipment leaves the envelope alone, and another type of house leaves the equipment and the shutters alone', () => {
    for (const machine of Object.values(packages)) for (const shutters of [true, false]) {
      const inputs = { ...defaults, ...machine, shutters }
      for (const item of choices('example', inputs)) expect({ ...inputs, ...item.patch }).toEqual({ ...inputs, example: item.now ? 'rectangle' : item.id })
      const kinds = house => { const { installation, ventilation } = declare(house); return [installation.kind, ventilation.kind] }
      for (const example of types) expect(kinds({ ...inputs, example })).toEqual(kinds(inputs))
    }
    // The pipes in the slab are the one part of the envelope that comes with the equipment.
    const fabric = house => { const { slab, ...others } = declare(house).envelope; return [others, slab.effectiveFloorResistance] }
    for (const example of types) for (const machine of Object.values(packages)) expect(fabric({ ...defaults, example, ...machine })).toEqual(fabric({ ...defaults, example }))
  })

  it('gives another useful area the same shape and the same share of windows, and undoes it whole', () => {
    const large = { ...defaults, ...sizeOffer(120, defaults).patch }, glass = house => declare(house).envelope.windows.reduce((sum, window) => sum + window.areaM2, 0)
    expect(large).toMatchObject({ size: 120, width: 12.5, bay: 13.5 })
    expect(declare(large).geometry.shabM2).toBe(120)
    expect(glass(large) / 120).toBeCloseTo(glass(defaults) / 76, 2)
    const [change, ...others] = changesBetween(defaults, large)
    expect(others).toEqual([])
    expect(change.detail).toContain('8,5 → 13,5 m²')
    expect({ ...large, ...change.back }).toEqual(defaults)
  })

  it('turns the rectangle by turning its windows, and says which way the large one looks', () => {
    const facing = turn => declare({ ...defaults, turn }).envelope.windows.reduce((most, window) => window.areaM2 > most.areaM2 ? window : most).facade
    expect([0, 90, 180, 270].map(facing)).toEqual(['SOUTH', 'WEST', 'NORTH', 'EAST'])
    expect([0, 90].map(turn => { const { widthM, depthM } = declare({ ...defaults, width: 16, turn }).geometry; return [widthM, depthM] })).toEqual([[16, 5], [5, 16]])
    expect(wordsFor('turn', { ...defaults, turn: 90 })[0]).toBe('à l’ouest')
  })

  it('undoes a heating that brought another hot water, and what no longer goes with it', () => {
    const air = { ...defaults, heat: 'air', water: 'heat-pump' }, [change, ...others] = changesBetween(defaults, air)
    expect(others).toEqual([])
    expect(change.detail).toContain('eau chaude')
    expect({ ...air, ...change.back }).toEqual(defaults)
    // From panels: gas water stays behind only as long as the panels do.
    const panels = { ...defaults, heat: 'panels', water: 'tank' }, gas = { ...panels, water: 'gas' }
    for (const { back } of changesBetween(defaults, gas)) expect(refusal({ ...gas, ...back })).toBeUndefined()
  })

  it('a window too large for two storeys is made smaller, said with the change of house and given back with it', () => {
    const inputs = { ...defaults, bay: 13.5 }, attic = { ...inputs, ...choices('example', inputs).find(item => item.id === 'attic').patch }
    expect(attic.bay).toBe(10)
    const [change, ...others] = changesBetween(inputs, attic)
    expect(others).toEqual([])
    expect(change.detail).toContain('13,5 → 10 m²')
    expect({ ...attic, ...change.back }).toEqual(inputs)
    // Undoing the house keeps what was changed beside it.
    const both = { ...defaults, example: 'drawing', heat: 'gas', bay: 6 }
    expect({ ...both, ...changesBetween(defaults, both).find(item => item.key === 'example').back }).toEqual({ ...both, example: 'rectangle' })
  })

  it('offers the shutters with the windows, their closed value with them, and ranks them', () => {
    expect(groups(defaults).find(([, keys]) => keys.includes('shutters'))[1]).toContain('open')
    expect(ranked(defaults)).toContain('shutters')
    expect(exacts('shutters', defaults).map(([key]) => key)).toEqual(['protectedU'])
    expect(exacts('shutters', { ...defaults, shutters: false })).toEqual([])
    expect(exacts('glass', defaults).map(([key]) => key)).toEqual(['glass'])
    expect(wordsFor('shutters', defaults)).toEqual(['oui', 'Uw volet fermé = 1,06 W/(m²·K)'])
    expect(wordsFor('shutters', { ...defaults, shutters: false })[0]).toBe('non')
  })

  it('says what two storeys change in the heating before it is chosen', () => {
    for (const heat of ['air', 'floor', 'pellet', 'logs']) {
      const words = example => wordsFor('heat', { ...defaults, heat, example })[1]
      expect(words('attic').length, heat).toBeGreaterThan(words('drawing').length)
      expect(words('drawing'), heat).toBe(words('rectangle'))
    }
  })
})

// The page unpacks its weather from the document: the tests give it the same files.
async function openClimate(inputs, house) {
  const key = inputs.zone + '.' + inputs.future, name = inputs.zone + (inputs.future === 'now' ? '' : '.' + inputs.future)
  const text = file => readFileSync(new URL('../examples/weather/' + file + '.csv.gz', import.meta.url)).toString('base64')
  vi.stubGlobal('document', { getElementById: () => ({ textContent: JSON.stringify({ [key]: { year: text(name), summer: text(name + '.summer') } }) }) })
  const years = await openYears(siteOfDeclaration(house).climateZone, inputs.future)
  vi.unstubAllGlobals()
  return loadClimate({ location: siteOf(house), ...inputs.example === 'shell' ? { thBC: { ...years.thBC, bbioOnly: true } } : { thBC: years.thBC, thD: years.thD } })
}
async function yearOf(patch) {
  const inputs = { ...defaults, ...patch }, house = declare(inputs), shell = inputs.example === 'shell'
  const { hours, ...report } = await simulate(compile(house, await openClimate(inputs, house)), { hours: 'all', heatBudget: true })
  return { inputs, house, report, curves: curvesOf(hours), shell, hours }
}
const total = list => list.reduce((acc, value) => acc + value, 0), everyMonth = Array.from({ length: 12 }, (_, i) => i)

describe('Atelier pictures add up to the figure beside them', () => {
  for (const [name, patch] of Object.entries({
    'the example house': {}, 'gas heating and hot water': { ...packages['gas-water'] }, 'solar panels': { ...packages['floor-pv'] }, 'logs': { ...packages.logs },
    'active cooling at Marseille, +4 °C': { ...packages['floor-cooling'], zone: 'H3', future: '4c' }, 'an attic house': { example: 'attic', ...packages.electric }, 'an attic house with a heat pump': { example: 'attic' },
    'a gable with a split on each floor': { example: 'pitched', ...packages['air-air'], shutters: false }, 'an L-shaped house with a combi boiler': { example: 'drawing', ...packages.combi }, 'a gable on a heating slab': { example: 'pitched', ...packages['floor-pv'] }, 'a shell': { example: 'shell' }
  })) it(name, { timeout: 60000 }, async () => {
    const run = await yearOf(patch), { values } = figuresOf(run.report)
    const flows = Object.values(balance(run, everyMonth))
    expect(Math.abs(total(flows))).toBeLessThan(1e-3 * total(flows.map(Math.abs)))
    expect(total(partsOf(run, 'bbio').map(([size]) => size))).toBeCloseTo(values.bbio, 6)
    expect(total(byMonth(reading('bbio', '', run)))).toBeCloseTo(balance(run, everyMonth).heating - balance(run, everyMonth).cooling, 0)
    if (run.shell) return expect([values.dh, values.cep]).toEqual([undefined, undefined])
    expect(total(byMonth(reading('dh', '', run)))).toBeCloseTo(values.dh, 1)
    expect(total(partsOf(run, 'dh').map(([size]) => size))).toBeCloseTo(values.dh, 6)
    expect(total(partsOf(run, 'cep').map(([size]) => size))).toBeCloseTo(values.cep, 1)
    const f = annual(run)
    expect(total(byMonth(reading('cep', '', run)))).toBeCloseTo(f.bought / 1000, 3)
    expect(f.bought / 1000).toBeCloseTo(run.report.finalEnergy.value, 3)
    // What comes in is what is used, made or lost: energy bought and produced, plus heat taken from the air.
    expect(f.sources.grid + f.sources.sun + f.sources.gas + f.sources.wood).toBeCloseTo(total(Object.values(f.used)), 3)
    expect(f.air + f.used.heating + f.used.water).toBeCloseTo(f.given + f.water + f.spent, 3)
    expect(f.given + f.water - f.pipes - f.tank).toBeLessThanOrEqual(f.useful + f.drawn + 1)
  })

  for (const [name, patch] of Object.entries({
    'the example house': {}, 'pellets': { ...packages.pellet }, 'gas': { ...packages['gas-water'] }, 'solar panels': { ...packages['floor-pv'] },
    'active cooling at Marseille, +4 °C': { ...packages['floor-cooling'], zone: 'H3', future: '4c' }, 'an L-shaped house': { example: 'drawing', ...packages.electric }, 'a pitched house': { example: 'pitched', ...packages.electric },
    'pellets on two floors': { example: 'attic', ...packages.pellet }, 'logs on two floors, without shutters': { example: 'pitched', ...packages.logs, shutters: false }, 'a shell with a filing': { example: 'shell', filing: '2026-07-01' }
  })) it('the accounts under it add up too: ' + name, { timeout: 60000 }, async () => {
    const run = await yearOf(patch), { report } = run, { values, limits } = figuresOf(report), { need } = run.curves
    const points = bbioAccount(run)
    expect(points.total).toBeCloseTo(values.bbio, 9)
    expect(bbioAccount(run, { months: everyMonth }).total).toBeCloseTo(values.bbio, 6)
    expect(bbioAccount(run, { from: 0, to: 8760 }).total).toBeCloseTo(values.bbio, 2)
    // Every month of the heat balance comes to zero, under the names of the picture.
    for (const month of everyMonth) expect(Math.abs(total(tally(report.heatBudget, [month]).map(path => path.value)))).toBeLessThan(0.01)
    expect(tally(report.heatBudget, everyMonth).every(path => pathNames(false)[path.id])).toBe(true)
    expect(report.heatBudget.lines.map(line => lineName(line) ?? '').filter(text => /undefined|bay-loss|gain-/.test(text))).toEqual([])
    // Two lines are no path of heat: the residual, and the electricity of the lighting, whose heat is in the internal gains.
    const followed = new Set(tally(report.heatBudget, everyMonth).flatMap(path => path.lines))
    expect(new Set(report.heatBudget.lines.filter(line => !followed.has(line)).map(line => line.component))).toEqual(new Set(['balance-residual', 'lighting']))
    // Each of the three temperatures closes its own balance, at every kind of hour.
    for (let hour = 7; hour < 8760; hour += 97) {
      const { rows: flows, sums } = nodeAccount(run, hour), size = Math.max(...Object.values(flows).flat().map(Math.abs))
      for (const sum of sums) expect(Math.abs(sum)).toBeLessThan(Math.max(0.5, 1e-3 * size))
    }
    // The need of an hour is the gap of temperature it is written from.
    for (let hour = 0; hour < 8760; hour++) {
      if (need.heating[hour] > 0) expect(need.alone[hour]).toBeLessThan(need.heatTo[hour])
      if (need.cooling[hour] > 0) expect(need.alone[hour]).toBeGreaterThan(need.coolTo[hour])
    }
    const ceilings = run.shell ? ['bbio'] : ['bbio', 'cep', 'cepNr']
    for (const key of ceilings) { const { base, parts, value } = ceilingOf(report, key); expect(base * (1 + total(parts.map(part => part.share)))).toBeCloseTo(value, 9); expect(value).toBeCloseTo(limits[key], 6) }
    if (run.shell) return
    const bought = cepAccount(run), hourly = cepAccount(run, { from: 0, to: 8760 }), allowance = bought.rows.find(row => row.id === 'allowance')
    expect([bought.total, bought.nr]).toEqual([expect.closeTo(values.cep, 6), expect.closeTo(values.cepNr, 6)])
    // The kWh of the first column are bought, the allowance is not.
    expect(bought.kwh).toBeCloseTo(report.finalEnergy.value, 3)
    expect(hourly.kwh).toBeCloseTo(bought.kwh, 0)
    expect(hourly.total + (allowance?.points ?? 0)).toBeCloseTo(values.cep, 1)
    expect(bought.apart).toBe(['pellet', 'logs'].includes(patch.heat))
    const hot = dhAccount(run)
    expect(total(hot.rows.map(row => row.degreeHours))).toBeCloseTo(values.dh, 1)
    expect(hot.hours).toBe(run.curves.summer.excess.filter(value => value > 0).length)
    expect(total(dhAccount(run, Array.from({ length: 365 }, (_, day) => day)).rows.map(row => row.degreeHours))).toBeCloseTo(values.dh, 1)
  })

  const words = act => { try { return ['fr', 'en'].map(code => { vi.stubGlobal('document', { documentElement: {} }); setLanguage(code); return act() }) } finally { setLanguage('fr'); vi.unstubAllGlobals() } }
  // Two homes, one of them far from the example, so that a reason is not written for one house only.
  const homes = { 'the example house': {}, 'a heavy house in Marseille': { zone: 'H3', inertia: 5, bay: 6 }, 'an attic house without shutters': { example: 'attic', shutters: false } }
  for (const [name, patch] of Object.entries(homes)) for (const ids of [['glazing', 'wall', 'triple', 'airtight'], ['inertia', 'shutters', 'opening', 'future', 'pump']])
    it(`${name}: the reasons given for ${ids.join(', ')}`, { timeout: 120000 }, async () => {
      const own = { ...defaults, ...patch }, a = await yearOf(own)
      for (const id of ids) {
        const item = question(id), pair = pairOf(item, own)
        if (!pair) continue
        const b = await yearOf(pair.to)
        expect(item.holds(a, b), id).toBe(true)
        for (const text of words(() => explain(question(id), a, b))) { expect(text).toMatch(/\d/); expect(text).not.toMatch(/undefined|NaN/) }
        // The same pair the wrong way round is not explained by the cause of the right one.
        if (!['opening', 'shutters'].includes(id)) expect(explain(item, b, a)).not.toBe(item.why(b, a))
        const found = reasonFor(a, b, item.fig), way = direction(a.report[item.metric].value, b.report[item.metric].value)
        expect(found?.id, id).toBe(way ? id : undefined)
      }
    })

  // The answer has to stand in whatever house the visitor has, and not only in the example.
  for (const [name, own] of Object.entries({ 'the example house': {}, 'an L-shaped house with panels in Nancy': { example: 'drawing', zone: 'H1b', heat: 'panels', water: 'tank' }, 'a gable with panels in Marseille, without shutters': { example: 'pitched', zone: 'H3', shutters: false, heat: 'panels', water: 'tank' } }))
    it('the reasons given for equipment, asked from ' + name, { timeout: 120000 }, async () => {
      const inputs = { ...defaults, ...own }, a = await yearOf(inputs), asked = ['recovery', 'active', 'pv', 'wood'].map(question).filter(item => pairOf(item, inputs))
      expect(asked).toHaveLength(own.heat ? 4 : 3)
      for (const item of asked) expect(item.holds(a, await yearOf(pairOf(item, inputs).to)), item.id).toBe(true)
    })

  it('the same window raises Bbio in one house and lowers it in another, and the reason says which', { timeout: 60000 }, async () => {
    const said = []
    for (const inertia of [3, 5]) {
      const item = question('glazing'), { from, to } = pairOf(item, { ...defaults, inertia }), a = await yearOf(from), b = await yearOf(to)
      said.push([direction(a.report.bbio.value, b.report.bbio.value), item.why(a, b).includes('le froid en plus l’emporte')])
    }
    expect(said).toEqual([[1, true], [-1, false]])
  })
})

describe('What the pictures say of an hour', () => {
  it('names the hours too hot in which the method counts no cooling, from what it recorded', { timeout: 60000 }, async () => {
    const { hours, curves: { need, summer } } = await yearOf({})
    let found = 0
    for (const { hour, groups: [group] } of hours.bbio) {
      const asked = group.coolingBeforeSeasonW > 0 && !group.coolingAuthorized
      expect(tooHot(need, hour), 'hour ' + hour).toBe(asked)
      if (!asked) continue
      found++
      expect([need.cooling[hour], need.opening[hour]]).toEqual([0, 0])
      expect(need.held[hour]).toBeCloseTo(need.alone[hour], 3)
    }
    expect(found).toBeGreaterThan(100)
    // The windows do open in the season, so a closed one says something.
    expect(Math.max(...need.opening)).toBeGreaterThan(1)
    // What is taken off the felt temperature is its distance to the mean of air and walls.
    const heated = summer.drift.findIndex(value => value > 1)
    expect((summer.air[heated] + summer.walls[heated]) / 2 - summer.felt[heated]).toBeCloseTo(summer.drift[heated], 3)
  })

  it('fills a day of DH with the largest excess that counts, not with the hottest hour', { timeout: 60000 }, async () => {
    const run = await yearOf({ zone: 'H3', bay: 12, inertia: 1 }), { excess, felt, limit } = run.curves.summer
    let apart = 0
    for (let day = 0; day < 365; day++) {
      const rows = Array.from({ length: 24 }, (_, clock) => rowOf(day, clock)), most = Math.max(...rows.map(r => excess[r])), hour = hottest(run, day)
      if (!most) continue
      expect(felt[hour] - limit[hour]).toBeCloseTo(most, 3)
      if (Math.max(...rows.map(r => felt[r])) - felt[hour] > 0.5) apart++
    }
    expect(apart).toBeGreaterThan(5)
  })

  it('keeps what the cooling could not supply apart from the heating', { timeout: 60000 }, async () => {
    const { hours, curves: { energy } } = await yearOf({ ...packages['air-air'], zone: 'H3', future: '27c' })
    const late = hours.energy.filter(row => row.services.cooling.remainingWh > 50)
    expect(late.length).toBeGreaterThan(10)
    for (const { hour, services } of late) expect([energy.coldOwed[hour], energy.owed[hour]]).toEqual([expect.closeTo(services.cooling.remainingWh, 2), expect.closeTo(services.heating.remainingWh, 2)])
  })

  it('gives every hour of the year one cell, the last one included', () => {
    const rows = Array.from({ length: 365 }, (_, day) => Array.from({ length: 24 }, (_, clock) => rowOf(day, clock))).flat()
    expect(rows[0]).toBe(8759)
    // The clock change of spring leaves out an hour that nobody lives, and shows the one beside it twice.
    expect(new Set(rows).size).toBeGreaterThanOrEqual(8759)
    for (const day of [0, 1, 200, 364]) expect(legal((startOf(day) + 8760) % 8760)).toEqual([day, 0])
    const ones = new Float32Array(8760); ones[8759] = 5
    expect(sum(ones, startOf(0), startOf(0) + 72)).toBe(5)
  })
})

describe('Waiting for a year', () => {
  /** Workers that answer when they are told to. */
  function engine() {
    const made = [], text = file => readFileSync(new URL('../examples/weather/' + file + '.csv.gz', import.meta.url)).toString('base64')
    const weather = JSON.stringify({ 'H2b.now': { year: text('H2b'), summer: text('H2b.summer') } })
    vi.stubGlobal('document', { documentElement: {}, getElementById: id => ({ textContent: id === 'open-weather' ? weather : '""' }) })
    vi.stubGlobal('Worker', class { orders = []; stopped = false; constructor() { made.push(this) } postMessage(order) { this.orders.push(order) } terminate() { this.stopped = true } })
    return made
  }
  const device = (patch = {}, small = false) => { vi.stubGlobal('matchMedia', query => ({ matches: small && /width/.test(query) })); vi.stubGlobal('navigator', { hardwareConcurrency: 8, ...patch }) }
  const houses = [0.31, 0.32, 0.33, 0.34, 0.35].map(wall => ({ ...defaults, wall })), request = async ({ wall }) => ({ house: wall, weather: {} })
  const figures = bbio => ({ values: { bbio }, limits: {}, over: {} }), told = worker => worker.onmessage({ data: { type: 'probe', figures: figures(worker.orders.at(-1).house) } })

  it('ranks with two workers, and each figure goes to its own house whatever comes first', async () => {
    const made = engine(); device()
    try {
      const done = runSeries('all', houses, {}, request, () => {})
      await pause(5)
      expect(made.map(worker => worker.orders.map(order => order.house))).toEqual([[0.31], [0.32]])
      told(made[1]); await pause(5)
      expect(made[1].orders.at(-1).house).toBe(0.33)
      // One house fails: it leaves a gap and the others go on.
      made[1].onmessage({ data: { type: 'error', message: 'no' } }); await pause(5)
      told(made[0]); await pause(5)
      expect(series).toMatchObject({ busy: true, done: 3, total: 5, error: 'no' })
      told(made[1]); told(made[0]); await done
      expect(series).toMatchObject({ busy: false, done: 5 })
      expect(houses.map(house => figuresFor(house).values.bbio)).toEqual([0.31, 0.32, undefined, 0.34, 0.35])
      expect(made.every(worker => worker.stopped)).toBe(true)
    } finally { cancelSeries(); vi.unstubAllGlobals() }
  })

  it('stops both workers, takes nothing from them afterwards, and leaves the choices of one setting alone', async () => {
    const made = engine(); device()
    const others = houses.map(house => ({ ...house, wall: house.wall + 0.1 }))
    try {
      runSeries('wall', others, {}, request, () => {})
      await pause(5)
      yieldRanking()
      expect(series.busy).toBe(true)
      runSeries('all', others, {}, request, () => {})
      await pause(5)
      yieldRanking()
      expect(series.busy).toBe(false)
      expect(made).toHaveLength(4)
      expect(made.every(worker => worker.stopped)).toBe(true)
      told(made[2]); await pause(5)
      expect(figuresFor(others[0])).toBeUndefined()
      expect(series.done).toBe(0)
    } finally { cancelSeries(); vi.unstubAllGlobals() }
  })

  it('keeps to one worker on a phone, and where memory or processors are few', async () => {
    try {
      for (const [patch, small] of [[{}, true], [{ deviceMemory: 4 }], [{ hardwareConcurrency: 2 }]]) {
        const made = engine(); device(patch, small)
        runSeries('all', houses.map(house => ({ ...house, roof: 0.3 })), {}, request, () => {})
        await pause(5)
        expect(made).toHaveLength(1)
        cancelSeries()
      }
    } finally { cancelSeries(); vi.unstubAllGlobals() }
  })

  it('does not start a year again when it is asked for while on its way', async () => {
    const made = engine(), got = []
    listen({ progress() {}, failed: message => got.push(message), missing() {}, day() {}, ready() {} })
    try {
      const first = compute({ ...defaults, ...packages.electric }, {}, () => got.push('first'))
      compute({ ...defaults, ...packages.electric }, {}, () => got.push('early'))
      await first
      compute({ ...defaults, ...packages.electric }, {}, () => got.push('last'), [0, 2])
      expect(made).toHaveLength(1)
      expect(made[0].orders).toHaveLength(1)
      made[0].onmessage({ data: { type: 'result', run: made[0].orders[0].run, shell: false, report: { limits: { maxima: {} } }, curves: {} } })
      expect(got).toEqual(['last'])
      // Another house takes its place at once.
      await compute({ ...defaults, ...packages.electric, wall: 0.3 }, {}, () => {})
      await compute({ ...defaults, ...packages.electric, wall: 0.31 }, {}, () => {})
      expect(made).toHaveLength(2)
      expect(made[0].stopped).toBe(true)
    } finally { halt(); vi.unstubAllGlobals() }
  })
})

describe('Atelier palette', () => {
  it('gives heating one colour in the needs and in the purchases, and too much heat another', () => {
    expect(palette['use-heating']).toBe(palette.heating)
    expect(palette.excess).not.toBe(palette.heating)
  })
  it('is defined in one place', () => {
    const folder = new URL('../examples/studio/', import.meta.url), found = []
    for (const file of [...readdirSync(folder).filter(name => name.endsWith('.ts') && name !== 'color.ts'), '../studio.ts', '../studio.css', '../studio.html']) {
      for (const [colour] of readFileSync(new URL(file, folder), 'utf8').matchAll(/#[0-9a-f]{6}\b|#[0-9a-f]{3}\b(?=[;'" ])/gi)) found.push(file + ' ' + colour)
    }
    expect(found).toEqual([])
    const css = readFileSync(new URL('../studio.css', folder), 'utf8'), named = [...css.matchAll(/var\(--([\w-]+)\)/g)].map(match => match[1]).filter(name => !['ui', 'text', 'element-colour'].includes(name))
    expect(named.filter(name => !(name in palette))).toEqual([])
  })
})

describe('What an opened study can be compared for', () => {
  it('never says that the visitor’s own weather file is the conventional year', () => {
    const words = (complete, own) => ['fr', 'en'].map(code => {
      vi.stubGlobal('document', { documentElement: {} })
      try { setLanguage(code); return statement({ verdict: { complete, differences: complete ? [] : [{}, {}], weather: { climateZone: 'H1c' } } }, own) } finally { setLanguage('fr'); vi.unstubAllGlobals() }
    })
    for (const complete of [true, false]) {
      const [fr, en] = words(complete, 'mine.csv')
      expect(fr).toContain('votre fichier mine.csv. Si c’est bien l’année conventionnelle de la zone H1c')
      expect(en).toContain('your file mine.csv. If it is the conventional year of zone H1c')
      const [sans, without] = words(complete)
      expect(sans).toContain('sans les comparer')
      expect(without).toContain('Not to be compared yet')
    }
  })
})

describe('What a file holds', () => {
  const why = act => { try { act() } catch (error) { return error.message } return 'opened' }
  const saved = JSON.stringify(snapshot(false, session))
  it('is found from its content, whatever its name', () => {
    expect(recognise('a.txt', syntheticRsee()).kind).toBe('rsee')
    expect(recognise('a.json', '\uFEFF ' + saved).kind).toBe('saved')
    expect(recognise('a.json', JSON.stringify(old(JSON.parse(saved)))).kind).toBe('saved')
    expect(recognise('a.txt', 'h;Te0;Teciel\n0;1;2').kind).toBe('weather')
    expect(recognise('a.json', JSON.stringify(declare(defaults))).kind).toBe('declaration')
  })
  it('gives the house of an annual report, under the climate it was calculated with', () => {
    const report = (id, source = '') => recognise('r.json', JSON.stringify({ house: declare(defaults), report: { climate: { sources: { thBC: { id, source } } } } })).inputs
    expect(JSON.parse(report('open-H2b.4c-x').json)).toEqual(JSON.parse(JSON.stringify(declare(defaults))))
    expect(report('open-H2b.4c-x').future).toBe('4c')
    expect(report('open-H2b-x')).toMatchObject({ future: 'now', climate: 'open' })
    expect(report('mine.csv', 'Local CSV · mine.csv').climate).toBe('csv')
    // The report of a house without shutters holds its declaration, so it stays without.
    const bare = recognise('r.json', JSON.stringify({ house: declare({ ...defaults, ...packages.gas, shutters: false }), report: {} })).inputs
    expect(declare(bare)).toEqual(JSON.parse(JSON.stringify(declare({ ...defaults, ...packages.gas, shutters: false }))))
    expect(JSON.parse(bare.json).envelope.windowTypes.clear.pmType).toBeUndefined()
  })
  it('is refused with what to do, and never with the words of a parser', () => {
    for (const [name, start, words] of [
      ['a.xml', '%PDF-1.7', /PDF/], ['a.pdf', 'x', /PDF/], ['a.bin', '\x89PNG', /image/], ['a.xlsx', 'PK\x03\x04', /classeur/],
      ['a.docx', 'PK\x03\x04', /document de texte/], ['a.bin', 'PK\x03\x04', /archive/]
    ]) expect(why(() => refuseBinary(name, start)), name).toMatch(words)
    expect(why(() => refuseBinary('a.xml', '<?xml'))).toBe('opened')
    for (const [name, text, words] of [
      ['a.json', '', /vide ou abîmé/], ['a.json', '{"a":', /vide ou abîmé/], ['a.json', '{"a":1}', /ne vient pas de l’Atelier/],
      ['a.json', '{"climate":{},"hour":3}', /une seule heure/], ['a.txt', 'Bonjour', /ni une étude RE2020/],
      ['a.json', '{"format":"atelier-thbce/9"}', /ne connaît pas/], ['a.xml', syntheticRsee().slice(0, 4000), /incomplet/],
      ['a.json', '{"site":{}}', /Détail du calcul/], ['a.json', '{"a":"' + 'x'.repeat(2 ** 21) + '"}', /2 Mio/]
    ]) expect(why(() => recognise(name, text)), text.slice(0, 40)).toMatch(words)
  })
})

describe('The visitor’s own weather years', () => {
  const columns = ['h', 'Te0', 'Teciel', 'Teau', 'IDn', 'Idi', 'Gamma', 'Psi', 'we0', 'Vent']
  const year = (rows = 8760, change = row => row) =>
    [columns, ...Array.from({ length: rows }, (_, h) => [h, h === 5 ? -7.5 : 10, 2, 11, 0, 0, 0, 0, 6, 3])].map((row, i) => change(row, i).join(',')).join('\n')
  it('are read as a French spreadsheet writes them', async () => {
    const french = '\uFEFF' + year().replaceAll(',', ';').replaceAll('.', ',').replaceAll('\n', '\r\n') + '\r\n;;;;;;;;;\r\n'
    expect(plainCsv(year())).toBe(year())
    expect(plainCsv(french).replace('\uFEFF', '').replaceAll('\r\n', '\n')).toBe(year())
    expect(await checkYear(french, 'bc', true)).toEqual({ min: -7.5, max: 10 })
  })
  it('are refused with the row or the column, before anything is calculated', async () => {
    const bad = async text => (await checkYear(text, 'bc', true)).bad
    expect(await bad(year(902))).toMatch(/^902 lignes au lieu de 8 760/)
    expect(await bad(year(8760, row => row.filter((_, i) => i !== 6)))).toMatch(/colonne .*Gamma/)
    expect(await bad(year(8760, row => row.filter((_, i) => i !== 3)))).toMatch(/colonne .*Teau/)
    expect(await bad(year(8760, (row, i) => i === 11 ? row.with(1, 'x') : row))).toMatch(/ligne 12\s: .*Te0/)
    expect(await bad('Bonjour')).toMatch(/\S/)
  })
  it('take the place that their name announces, and no other', () => {
    expect(['Th-BC-H1c.csv', 'H2b_Th-D.csv', 'thbc.csv', 'RT_BC_H1a.csv', 'annee.csv', 'dossier-bc-th-d.csv'].map(modeOf)).toEqual(['bc', 'd', 'bc', 'bc', undefined, undefined])
  })
})

describe('Names of the files that are saved', () => {
  it('say which house, and never repeat the name of a file that was opened', () => {
    expect(fileNameOf({ name: 'x', inputs: defaults })).toBe('atelier-plain-pied-rectangulaire-tours')
    expect(fileNameOf({ name: 'client.json', inputs: { ...defaults, example: 'custom', json: JSON.stringify(declare(defaults)) } })).toBe('atelier-declaration-H2b')
  })
})

describe('Writing the house on screen as an RSEE', () => {
  it('can write every type of house, every equipment package and every other choice of the page', { timeout: 60000 }, () => {
    const types = choices('example', baseline).map(item => ({ ...baseline, ...item.patch }))
    const houses = types.flatMap(type => [type, ...ranked(type).flatMap(key => choices(key, type).filter(item => !item.now && !item.blocked).map(item => ({ ...type, ...item.patch })))])
    expect(houses.length).toBeGreaterThan(100)
    for (const inputs of houses) {
      const { xml, report } = writeStudy(declare(inputs))
      expect(xml).toContain('<Entree_Projet>')
      expect(report.omitted.some(line => line.code === 'EQUIPMENT')).toBe(true)
    }
  })
})
