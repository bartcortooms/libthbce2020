import { readFileSync, readdirSync } from 'node:fs'
import { setTimeout as pause } from 'node:timers/promises'
import { URL } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { compile, loadClimate, simulate, siteOf, teachingClimate, tryCompile } from '../dist/index.js'
import { declare, defaults, families, inFamily, siteOfDeclaration, systemKeys } from '../examples/studio/model.ts'
import { closedBehind, withGlass } from '../examples/studio/glazing.ts'
import { changesBetween } from '../examples/studio/changes.ts'
import { direction, electric, explain, offered, pairOf, question, questions, reasonFor } from '../examples/studio/questions.ts'
import { choices, exacts, groups, ranked, signature, wordsFor } from '../examples/studio/options.ts'
import { linkOf, readLink, readStudy, snapshot } from '../examples/studio/studies.ts'
import { inTwo } from '../examples/studio/asking.ts'
import { answer, ask, askWhy, change, giveBack, go, keepAnswer, state } from '../examples/studio/store.ts'
import { zones, siteOfZone, withHeatwave, openYears } from '../examples/studio/weather.ts'
import { withSun } from '../examples/weather/sun.ts'
import { compute, halt, listen } from '../examples/studio/worker.ts'
import { hottest } from '../examples/studio/lanes.ts'
import { daysIn, legal, lengthOf, rowOf, rowsIn, startOf, sum } from '../examples/studio/tools.ts'
import { curvesOf, tooHot } from '../examples/studio/curves.ts'
import { ceilingOn, figuresOf, tightest } from '../examples/studio/figures.ts'
import { statement, writeStudy } from '../examples/studio/rsee.ts'
import { recognise, refuseBinary } from '../examples/studio/recognise.ts'
import { checkYear, modeOf, plainCsv } from '../examples/studio/weather-file.ts'
import { fileNameOf } from '../examples/studio/houses.ts'
import { syntheticRsee } from './rsee-fixture.js'
import { heaviest, byFamily, rows } from '../examples/studio/rank.ts'
import { cancelSeries, figuresFor, remember, runSeries, series, yieldRanking } from '../examples/studio/results.ts'
import { annual, flowsOf } from '../examples/studio/energy.ts'
import { balance } from '../examples/studio/flow.ts'
import { bbioAccount, ceilingOf, cepAccount, dhAccount, nodeAccount } from '../examples/studio/accounts.ts'
import { lineName, pathNames, tally } from '../examples/studio/budget.ts'
import { jumps } from '../examples/studio/jumps.ts'
import { partsOf } from '../examples/studio/sum.ts'
import { covers, daysShown, during, edgeAt, movedBy, movedTo, rangeOf, shifted, showDays, theseDays, timeWords, toNext, toWidth, widthOf, withEdge } from '../examples/studio/time.ts'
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
  it('keeps a season or a month from one figure to the next', () => {
    const saved = { ...state }
    try {
      Object.assign(state, { fig: 'bbio', near: 0, period: 'winter', layer: 'sun' })
      for (const fig of ['dh', 'cep', 'bbio']) {
        go({ fig })
        expect(state).toMatchObject({ fig, near: 0, period: 'winter', layer: '' })
      }
    } finally { Object.assign(state, saved) }
  })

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

describe('The time chosen on the year', () => {
  const heating = new Float32Array(8760), cooling = new Float32Array(8760)
  heating[rowOf(20, 7)] = 900
  heating[rowOf(330, 7)] = 700
  cooling[rowOf(200, 16)] = 500
  const run = { curves: { need: { heating, cooling, air: new Float32Array(8760) } } },
    year = { near: 0, period: 'year', hour: undefined },
    step = (now, move) => ({ ...now, ...move })

  it('goes from the year to an hour and back around one moment', () => {
    const august = { near: 0, period: 7, hour: undefined }
    expect(toWidth('season', august, run, 'bbio')).toEqual({ near: 0, period: 'summer' })
    let now = step(year, { period: 6 })
    for (const width of ['days', 'hour']) {
      now = step(now, toNext(1, now, run, 'bbio'))
      expect(widthOf(now)).toBe(width)
      // The hour of July that needs most, as nothing was chosen in it before.
      expect(now.hour).toBe(rowOf(200, 16))
    }
    for (const [width, period] of [['days', 6], ['month', 6], ['season', 'summer'], ['year', 'year']]) {
      now = step(now, toNext(-1, now, run, 'bbio'))
      expect(widthOf(now)).toBe(width)
      if (width !== 'days') expect(now.period).toBe(period)
    }
    expect(toNext(-1, now, run, 'bbio')).toEqual({})
    // The hour looked at before is found again within what is shown, and only there.
    expect(toWidth('hour', now, run, 'bbio').hour).toBe(rowOf(200, 16))
    expect(toWidth('hour', step(now, { period: 'winter' }), run, 'bbio').hour).toBe(rowOf(20, 7))
  })

  it('covers every day of a season once, with the winter at both ends of the year', () => {
    expect(daysShown(step(year, { period: 'winter' }))).toEqual([[0, 120], [273, 365]])
    expect(daysShown(step(year, { period: 'summer' }))).toEqual([[151, 273]])
    expect(daysShown(year)).toEqual([[0, 365]])
    const days = [...Array(365).keys()], within = period => days.filter(day => covers(step(year, { period }), day))
    // May is in neither season.
    expect(days.length - within('winter').length - within('summer').length).toBe(31)
    expect(within(4)).toHaveLength(31)
  })

  it('moves by its own width, around the end of the year', () => {
    expect(shifted(1, step(year, { period: 11 }), run, 'bbio')).toEqual({ period: 0 })
    expect(shifted(-1, step(year, { period: 'winter' }), run, 'bbio')).toEqual({ period: 'summer' })
    expect(shifted(1, { near: 1, period: 'year', hour: 8750 }, run, 'bbio').hour).toBe(14)
    expect(shifted(-1, { near: 2, period: 'year', hour: 0 }, run, 'bbio').hour).toBe(8759)
  })

  const at = (first, last) => ({ near: 0, period: { first, last }, hour: undefined })
  it('takes an edge to any day and leaves the other where it is', () => {
    for (let day = 0; day < 365; day++) {
      const days = withEdge('end', day + 1, { first: 0, last: 200 })
      expect(days).toEqual({ first: 0, last: day })
      expect(rangeOf(step(year, showDays(days, year, run, 'bbio')))).toEqual(days)
    }
    // One day is the least, on either side.
    expect(withEdge('end', 3, { first: 40, last: 90 })).toEqual({ first: 40, last: 40 })
    expect(withEdge('start', 300, { first: 40, last: 90 })).toEqual({ first: 90, last: 90 })
    // The winter keeps its two ends, and stops at the end of the year.
    expect(withEdge('start', 300, { first: 273, last: 119 })).toEqual({ first: 300, last: 119 })
    expect(withEdge('start', 999, { first: 273, last: 119 })).toEqual({ first: 0, last: 119 })
    expect(withEdge('end', -9, { first: 273, last: 119 })).toEqual({ first: 273, last: 364 })
    expect(lengthOf(withEdge('start', 0, { first: 273, last: 119 }))).toBe(365)
  })

  it('draws an edge to the first of a month, and lets it stop a day beside it', () => {
    expect([30.1, 30.3, 31.7, 31.9].map(edgeAt)).toEqual([30, 31, 31, 32])
    for (let day = 0; day <= 365; day++) expect(edgeAt(day)).toBe(day)
  })

  it('shows the hours of a week or less and the totals beyond, and names what has a button', () => {
    const shown = (first, last, totals) => step(year, showDays({ first, last }, year, run, 'bbio', totals))
    expect(shown(196, 202)).toEqual({ near: 1, period: { first: 196, last: 202 }, hour: rowOf(200, 16) })
    expect(shown(196, 203)).toEqual(at(196, 203))
    expect(shown(196, 202, true)).toEqual(at(196, 202))
    expect(widthOf(shown(196, 202))).toBeUndefined()
    expect(widthOf(shown(196, 203))).toBeUndefined()
    for (const [first, last, width] of [[0, 364, 'year'], [273, 119, 'season'], [151, 272, 'season'], [120, 150, 'month'], [199, 201, 'days']])
      expect(widthOf(shown(first, last))).toBe(width)
    // The hour of three days is in the middle one, so that they are the three that were asked for.
    for (const first of [0, 57, 87, 298, 362]) expect(rangeOf(shown(first, first + 2))).toEqual({ first, last: first + 2 })
  })

  it('moves chosen days with their length, also over the end of the year', () => {
    const later = days => step(at(340, 359), movedBy(days, at(340, 359), run, 'bbio'))
    expect(rangeOf(later(10))).toEqual({ first: 350, last: 4 })
    expect(daysShown(later(10))).toEqual([[0, 5], [350, 365]])
    expect(timeWords(later(10))).toBe('Du 17 décembre au 5 janvier')
    expect(rangeOf(step(later(10), shifted(-1, later(10), run, 'bbio')))).toEqual({ first: 330, last: 349 })
    const five = step(year, showDays({ first: 100, last: 104 }, year, run, 'bbio')), on = step(five, movedBy(1, five, run, 'bbio'))
    expect(rangeOf(on)).toEqual({ first: 101, last: 105 })
    expect(legal(on.hour)[0]).toBe(legal(five.hour)[0] + 1)
    expect(rangeOf(step(five, movedTo(rowOf(200, 16), five, run, 'bbio')))).toEqual({ first: 198, last: 202 })
    // The buttons go on from there.
    expect(toWidth('days', five, run, 'bbio')).toMatchObject({ near: 1, period: 'year', hour: five.hour })
    expect(toNext(-1, at(10, 40), run, 'bbio')).toEqual({ near: 0, period: 'winter' })
    expect(toNext(1, at(10, 40), run, 'bbio')).toEqual({ near: 0, period: 0 })
  })

  it('says what is shown, in both languages', () => {
    const at = (day, near) => ({ near, period: 'year', hour: rowOf(day, 12) }), chosen = (first, last) => ({ near: 0, period: { first, last }, hour: undefined })
    try {
      expect(timeWords(at(223, 1))).toBe('Du 11 au 13 août')
      expect(timeWords(at(212, 1))).toBe('Du 31 juillet au 2 août')
      expect(timeWords(chosen(64, 64))).toBe('Le 6 mars')
      expect([during({ first: 92, last: 106 }), during({ first: 64, last: 64 }), theseDays(5), theseDays(1)]).toEqual(['du 3 au 17 avril', 'le 6 mars', 'Ces cinq jours', 'Cette journée'])
      vi.stubGlobal('document', { documentElement: {} })
      setLanguage('en')
      expect(timeWords(chosen(92, 106))).toBe('3 to 17 April')
      expect(timeWords(at(223, 1))).toBe('11 to 13 August')
      expect(timeWords(step(year, { period: 'winter' }))).toBe('Winter, October to April')
    } finally { vi.stubGlobal('document', { documentElement: {} }); setLanguage('fr'); vi.unstubAllGlobals() }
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

  it('places every equipment package in one family, with the house on screen among them', () => {
    expect(families().flatMap(([, , members]) => members).sort()).toEqual([...systemKeys].sort())
    const dots = choices('system', defaults).map(item => ({ ...item, share: 1 }))
    const drawn = byFamily({ dots }, defaults).flatMap(family => family.dots)
    expect(drawn.map(dot => dot.id).sort()).toEqual(dots.map(dot => dot.id).sort())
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

  it('keeps a season or a month, and still reads a study that names none', () => {
    const at = view => snapshot(true, { ...session, ...view })
    for (const period of ['winter', 'summer', 0, 11]) expect(readStudy(at({ near: 0, period }), true)).toMatchObject({ near: 0, period })
    // Days chosen freely, over their totals or their hours, and over the end of the year.
    const near = { near: 1, hour: rowOf(100, 12) }
    for (const view of [{ near: 0, period: { first: 92, last: 106 } }, { near: 0, period: { first: 350, last: 4 } }, { ...near, period: { first: 98, last: 102 } }]) {
      expect(readStudy(at(view), true)).toMatchObject(view)
      expect(readLink('#study=' + encodeURIComponent(JSON.stringify(at(view)))).period).toEqual(view.period)
    }
    for (const [view, period] of [[{ near: 0 }, { first: 1 }], [{ near: 0 }, { first: 1, last: 365 }], [{ near: 0 }, { first: 1.5, last: 9 }], [{ near: 0 }, { first: 1, last: 0 }], [{ near: 0 }, { first: 1, last: 9, more: 1 }], [near, { first: 1, last: 5 }], [near, { first: 90, last: 110 }]])
      expect(() => readStudy({ ...at(view), period }, true), JSON.stringify(period)).toThrow()
    // The whole year, and any hour, are written as they were before there were seasons to save.
    for (const view of [{ near: 0, period: 'year' }, { near: 2, period: 'winter' }]) expect(at(view)).not.toHaveProperty('period')
    for (const period of ['year', 'spring', 12, -1, null]) expect(() => readStudy({ ...at({ near: 0 }), period }, true)).toThrow()
    expect(() => readStudy({ ...at({ near: 1 }), period: 'winter' }, true)).toThrow()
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
  const written = patch => { const data = snapshot(true, { inputs: { ...defaults }, fig: 'dh', near: 0 }); return { ...data, current: { ...without(data.current, 'shutters'), ...patch } } }
  it('reopens a house saved before the shutter setting with the shutters it had, in every format', () => {
    for (const [patch, system, shutters] of [
      [{ system: 'typical' }, 'typical', true], [{ system: 'shutters' }, 'electric', true], [{ system: 'gas' }, 'gas', false], [{ system: 'air-water' }, 'air-water', false],
      [{ example: 'attic', system: 'electric' }, 'electric', false], [{ example: 'pitched', system: 'electric' }, 'electric', false], [{ example: 'drawing', system: 'electric' }, 'electric', false],
      [{ example: 'shell' }, 'typical', false]
    ]) {
      const data = { ...written(patch), reference: written({}).current }
      for (const study of [
        readStudy(data, false), readLink('#study=' + encodeURIComponent(JSON.stringify(data))), readStudy(old(data), true), recognise('a.json', JSON.stringify(data)).study
      ]) {
        expect(study.current, JSON.stringify(patch)).toMatchObject({ ...patch, system, shutters })
        expect(study.reference).toEqual({ ...defaults })
        // What is written from now on says it in full, and is read as it stands.
        expect(readStudy(snapshot(true, { ...session, inputs: study.current }), true).current).toEqual(study.current)
      }
    }
    // A new file names its shutters: the retired package is not a package in it.
    expect(() => readStudy(written({ system: 'shutters', shutters: true }), true)).toThrow()
    expect(() => readStudy(written({ shutters: 'yes' }), true)).toThrow()
  })

  it('gives those old houses the figures they had', { timeout: 120000 }, async () => {
    // Unrounded, from the version before the setting.
    for (const [patch, bbio, dh, cep] of [
      [{ system: 'typical' }, 71.70331562983608, 841.8494899748541, 59.94088991625668], [{ system: 'shutters' }, 71.70331562983608, 845.3564500585907, 162.6219813910462],
      [{ system: 'gas' }, 79.544429858592, 1338.2213399301518, 112.95258805644794], [{ example: 'attic', system: 'electric' }, 79.90397918469947, 1585.3042650070684, 159.65611375397546],
      [{ example: 'pitched', system: 'electric' }, 87.32631598274749, 1636.586351993457, 169.04616790292494], [{ example: 'drawing', system: 'electric' }, 85.83363244109096, 1567.1341910028232, 171.3797020773909]
    ]) {
      const { values } = figuresOf((await yearOf(readStudy(written(patch), true).current)).report)
      for (const [key, was] of Object.entries({ bbio, dh, cep })) expect(values[key], JSON.stringify(patch) + key).toBeCloseTo(was, 9)
    }
  })

  it('can reopen every question with its pair of declarations', () => {
    expect(questions()).toHaveLength(14)
    for (const item of questions()) {
      const inputs = item.id === 'orientation' ? { ...defaults, example: 'drawing', system: 'electric' } : defaults, { from, to } = pairOf(item, inputs)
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
    expect(ids(defaults)).not.toContain('orientation')
    expect(offered(defaults).filter(item => pairOf(item, defaults).guest).map(item => item.id)).toEqual(['recovery', 'active', 'pv', 'wood'])
    // With electric panels of their own, visitors keep their own house for the questions about equipment too.
    const own = { ...defaults, system: 'electric', inertia: 5 }
    expect(pairOf(question('pv'), own)).toMatchObject({ guest: false, from: own, to: { ...own, system: 'electric-pv' } })
    // With other equipment it is still their house, as if it had panels. Only a shell or a declaration needs another one.
    const attic = { ...defaults, example: 'attic', zone: 'H3', shutters: false }
    expect(pairOf(question('pv'), attic)).toEqual({ guest: true, from: { ...attic, system: 'electric' }, to: { ...attic, system: 'electric-pv' } })
    expect(pairOf(question('pv'), { ...defaults, example: 'shell' }).from).toBe(electric)
    for (const example of ['rectangle', 'drawing', 'pitched', 'attic']) for (const shutters of [true, false]) {
      expect(pairOf(question('shutters'), { ...defaults, example, shutters })).toMatchObject({ guest: false, to: { example, system: 'typical', shutters: !shutters } })
      expect(pairOf(question('pump'), { ...defaults, example, shutters }).to).toEqual({ ...defaults, example, shutters, system: 'electric' })
    }
    expect(ids(own)).not.toContain('inertia')
    expect(ids(own)).not.toContain('pump')
    expect(ids({ ...defaults, bay: 16, wall: 0.1, glass: 0.9, q4: 0.3 }).filter(id => ['glazing', 'wall', 'triple', 'airtight'].includes(id))).toEqual([])
    expect(ids({ ...electric, example: 'drawing' })[0]).toBe('orientation')
    expect(pairOf(question('glazing'), { ...electric, example: 'attic' }).to.bay).toBe(10)
    const files = ids({ ...defaults, climate: 'csv' })
    for (const id of ['future', 'pv', 'recovery']) expect(files).not.toContain(id)
    for (const step of [{ wall: 0.13 }, { q4: 0.4 }]) for (const item of questions().filter(({ key }) => key in step)) expect(pairOf(item, { ...defaults, ...step }).to[item.key]).toBeLessThan(step[item.key])
  })

  it('offer nothing that the house has already', () => {
    for (const [system, id] of [['floor-pv', 'pv'], ['electric-pv', 'pv'], ['air-air', 'active'], ['double-flow', 'recovery'], ['pellet', 'wood']]) {
      expect(ids({ ...defaults, system }), system).not.toContain(id)
      expect(ids(defaults)).toContain(id)
    }
    const own = system => ({ ...defaults, example: 'custom', system: 'floor-pv', json: JSON.stringify(declare({ ...defaults, system })) })
    expect(ids(own('floor-pv'))).not.toContain('pv')
    expect(ids(own('gas'))).toContain('pv')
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
      // Another house never replaces the visitor's own: not while it is asked, nor after a change made to it.
      Object.assign(state, { inputs, files: {}, run, before: start, aside: undefined, asked: undefined, busy: false })
      ask('pv', pairOf(question('pv'), inputs))
      expect(state).toMatchObject({ inputs: { ...inputs, system: 'electric' }, aside: { inputs, run, before: start } })
      change({ wall: 0.15 })
      expect(state.asked).toBeUndefined()
      expect(state.aside).toMatchObject({ inputs, run, before: start })
      ask('glazing', pairOf(question('glazing'), state.inputs))
      giveBack()
      expect(state.aside).toMatchObject({ inputs, run })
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

  it('has a family and a short name of its own for every equipment package', () => {
    const listed = families().flatMap(([, , packages]) => packages)
    expect([...listed].sort()).toEqual([...systemKeys].sort())
    for (const [, , packages] of families()) expect(new Set(packages.map(key => inFamily()[key])).size).toBe(packages.length)
    for (const key of listed) expect(inFamily()[key]?.length).toBeLessThanOrEqual(17)
  })

  it('offers only houses the calculation accepts, and names each of them apart', () => {
    for (const example of ['rectangle', 'drawing', 'pitched', 'attic', 'shell']) for (const system of systemKeys) {
      const inputs = { ...defaults, example, system }
      for (const key of [...ranked(inputs), 'example']) {
        const list = choices(key, inputs).map(item => ({ ...inputs, ...item.patch }))
        for (const house of list) expect(() => declare(house)).not.toThrow()
        // Figures are kept under this name: two houses that share it would show each other's results.
        if (key !== 'example') expect(new Set(list.map(house => signature(house))).size).toBe(new Set(list.map(house => JSON.stringify([declare(house), house.future]))).size)
      }
    }
  })
})

describe('One choice changes one thing', () => {
  const types = ['rectangle', 'drawing', 'pitched', 'attic']
  it('the library accepts every package in every type of house, with shutters and without', { timeout: 120000 }, () => {
    for (const example of [...types, 'shell']) for (const system of example === 'shell' ? ['typical'] : systemKeys) for (const shutters of [true, false]) {
      const house = declare({ ...defaults, example, system, shutters }), name = [example, system, shutters].join()
      expect(tryCompile(house, teachingClimate(siteOf(house))).issues ?? [], name).toEqual([])
      expect(house.envelope.windowTypes.clear.pmType, name).toBe(shutters ? 'volet' : undefined)
      if (example === 'rectangle') expect(house.envelope.windowTypes.casement.pmType, name).toBe(shutters ? 'volet' : undefined)
    }
  })

  it('other equipment leaves the envelope alone, and another type of house leaves the equipment and the shutters alone', () => {
    for (const system of systemKeys) for (const shutters of [true, false]) {
      const inputs = { ...defaults, system, shutters }
      for (const item of choices('system', inputs)) expect({ ...inputs, ...item.patch }).toEqual({ ...inputs, system: item.now ? system : item.id })
      for (const item of choices('example', inputs)) expect({ ...inputs, ...item.patch }).toEqual({ ...inputs, example: item.now ? 'rectangle' : item.id })
      const machine = house => { const { installation, ventilation } = declare(house); return [installation.kind, ventilation.kind] }
      for (const example of types) expect(machine({ ...inputs, example })).toEqual(machine(inputs))
    }
    // The pipes in the slab are the one part of the envelope that comes with the equipment.
    const fabric = house => { const { slab, ...others } = declare(house).envelope; return [others, slab.effectiveFloorResistance] }
    for (const example of types) for (const system of systemKeys) expect(fabric({ ...defaults, example, system }), system).toEqual(fabric({ ...defaults, example }))
  })

  it('a window too large for two storeys is made smaller, said with the change of house and given back with it', () => {
    const inputs = { ...defaults, bay: 13.5 }, attic = { ...inputs, ...choices('example', inputs).find(item => item.id === 'attic').patch }
    expect(attic.bay).toBe(10)
    const [change, ...others] = changesBetween(inputs, attic)
    expect(others).toEqual([])
    expect(change.detail).toContain('13,5 → 10 m²')
    expect({ ...attic, ...change.back }).toEqual(inputs)
    // Undoing the house keeps what was changed beside it.
    const both = { ...defaults, example: 'drawing', system: 'gas', bay: 6 }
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

  it('says what two storeys change in a package before it is chosen', () => {
    for (const system of ['air-air', 'floor-cet', 'floor-pv', 'floor-cooling', 'pellet', 'logs']) {
      expect(wordsFor('system', { ...defaults, system, example: 'attic' })[1], system).toContain('Sur deux niveaux')
      expect(wordsFor('system', { ...defaults, system, example: 'drawing' })[1], system).not.toContain('Sur deux niveaux')
    }
  })
})

// The page unpacks its weather from the document: the tests give it the same files.
async function yearOf(patch) {
  const inputs = { ...defaults, ...patch }, key = inputs.zone + '.' + inputs.future, name = inputs.zone + (inputs.future === 'now' ? '' : '.' + inputs.future)
  const text = file => readFileSync(new URL('../examples/weather/' + file + '.csv.gz', import.meta.url)).toString('base64')
  vi.stubGlobal('document', { getElementById: () => ({ textContent: JSON.stringify({ [key]: { year: text(name), summer: text(name + '.summer') } }) }) })
  const house = declare(inputs), years = await openYears(siteOfDeclaration(house).climateZone, inputs.future), shell = inputs.example === 'shell'
  vi.unstubAllGlobals()
  const climate = await loadClimate({ location: siteOf(house), ...shell ? { thBC: { ...years.thBC, bbioOnly: true } } : { thBC: years.thBC, thD: years.thD } })
  const { hours, ...report } = await simulate(compile(house, climate), { hours: 'all', heatBudget: true, heatBudgetDays: Array.from({ length: 8760 }, (_, hour) => legal(hour)[0]) })
  return { inputs, house, report, curves: curvesOf(hours), shell, hours }
}
const total = list => list.reduce((acc, value) => acc + value, 0), everyMonth = Array.from({ length: 12 }, (_, i) => i)

describe('Atelier pictures add up to the figure beside them', () => {
  for (const [name, patch] of Object.entries({
    'the example house': {}, 'gas heating and hot water': { system: 'gas-water' }, 'solar panels': { system: 'floor-pv' }, 'logs': { system: 'logs' },
    'active cooling at Marseille, +4 °C': { system: 'floor-cooling', zone: 'H3', future: '4c' }, 'an attic house': { example: 'attic', system: 'electric' }, 'an attic house with a heat pump': { example: 'attic' },
    'a gable with a split on each floor': { example: 'pitched', system: 'air-air', shutters: false }, 'an L-shaped house with a combi boiler': { example: 'drawing', system: 'combi' }, 'a gable on a heating slab': { example: 'pitched', system: 'floor-pv' }, 'a shell': { example: 'shell' }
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
    // The months of Cep are the year: what is bought, given to the rooms and made by the panels. What the air gives is a
    // difference: with a pump that loses in one month and gains in another, only the balance of the two adds up.
    const parts = everyMonth.map(month => flowsOf(run, [month])), near = value => expect.closeTo(value / 1000, 0)
    for (const read of [flows => flows.bought, flows => flows.air - flows.spent, flows => flows.given, flows => flows.used.water, flows => flows.pv?.produced ?? 0])
      expect(total(parts.map(read)) / 1000).toEqual(near(read(f)))
    expect(flowsOf(run, everyMonth).bought / 1000).toEqual(near(f.bought))
    expect(total(byMonth(reading('cep', '', run)))).toBeCloseTo(f.bought / 1000, 3)
    expect(f.bought / 1000).toBeCloseTo(run.report.finalEnergy.value, 3)
    // What comes in is what is used, made or lost: energy bought and produced, plus heat taken from the air.
    expect(f.sources.grid + f.sources.sun + f.sources.gas + f.sources.wood).toBeCloseTo(total(Object.values(f.used)), 3)
    expect(f.air + f.used.heating + f.used.water).toBeCloseTo(f.given + f.water + f.spent, 3)
    expect(f.given + f.water - f.pipes - f.tank).toBeLessThanOrEqual(f.useful + f.drawn + 1)
  })

  for (const [name, patch] of Object.entries({
    'the example house': {}, 'pellets': { system: 'pellet' }, 'gas': { system: 'gas-water' }, 'solar panels': { system: 'floor-pv' },
    'active cooling at Marseille, +4 °C': { system: 'floor-cooling', zone: 'H3', future: '4c' }, 'an L-shaped house': { example: 'drawing', system: 'electric' }, 'a pitched house': { example: 'pitched', system: 'electric' },
    'pellets on two floors': { example: 'attic', system: 'pellet' }, 'logs on two floors, without shutters': { example: 'pitched', system: 'logs', shutters: false }, 'a shell with a filing': { example: 'shell', filing: '2026-07-01' }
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
    // Any days: what is drawn, what is accounted for and what the hours hold are one number, and the two parts of a year add up.
    const cut = [{ first: 62, last: 299 }, { first: 300, last: 61 }], five = { first: 98, last: 102 }
    for (const days of [...cut, five]) {
      const flows = Object.fromEntries(tally(report.heatBudget, days).map(path => [path.id, path.value])), kwh = id => bbioAccount(run, rowsIn(days)).rows.find(row => row.id === id).kwh
      const inside = new Set(daysIn(days)), hourly = curve => total(Array.from(curve).filter((_, hour) => inside.has(legal(hour)[0]))) / 1000
      expect(flows.heating).toBeCloseTo(hourly(need.heating), 2)
      expect(-flows.cooling).toBeCloseTo(hourly(need.cooling), 2)
      expect([kwh('heating'), kwh('cooling')]).toEqual([expect.closeTo(flows.heating, 2), expect.closeTo(-flows.cooling, 2)])
      expect(Math.abs(total(Object.values(flows)))).toBeLessThan(0.01)
      if (run.shell) continue
      const energy = flowsOf(run, days)
      expect(energy.bought / 1000).toBeCloseTo(cepAccount(run, rowsIn(days)).kwh, 3)
      expect(energy.bought / 1000).toBeCloseTo(hourly(run.curves.energy.bought), 1)
    }
    const whole = tally(report.heatBudget, everyMonth), [one, other] = cut.map(days => tally(report.heatBudget, days))
    whole.forEach(({ value }, i) => expect(one[i].value + other[i].value).toBeCloseTo(value, 6))
    expect(total(cut.map(days => bbioAccount(run, rowsIn(days)).total))).toBeCloseTo(values.bbio, 2)
    if (!run.shell) {
      expect(total(cut.map(days => dhAccount(run, daysIn(days)).total))).toBeCloseTo(values.dh, 1)
      expect(dhAccount(run, daysIn(cut[0]), true).total).toBeCloseTo(dhAccount(run, daysIn(cut[0])).total, 3)
    }
    const ceilings = run.shell ? ['bbio'] : ['bbio', 'cep', 'cepNr']
    for (const key of ceilings) { const { base, parts, value } = ceilingOf(report, key); expect(base * (1 + total(parts.map(part => part.share)))).toBeCloseTo(value, 9); expect(value).toBeCloseTo(limits[key], 6) }
    if (run.shell) return
    const bought = cepAccount(run), hourly = cepAccount(run, { from: 0, to: 8760 }), allowance = bought.rows.find(row => row.id === 'allowance')
    expect([bought.total, bought.nr]).toEqual([expect.closeTo(values.cep, 6), expect.closeTo(values.cepNr, 6)])
    // The kWh of the first column are bought, the allowance is not.
    expect(bought.kwh).toBeCloseTo(report.finalEnergy.value, 3)
    expect(hourly.kwh).toBeCloseTo(bought.kwh, 0)
    expect(total(everyMonth.map(month => cepAccount(run, { months: [month] }).total))).toBeCloseTo(hourly.total, 3)
    expect(hourly.total + (allowance?.points ?? 0)).toBeCloseTo(values.cep, 1)
    expect(bought.apart).toBe(['pellet', 'logs'].includes(patch.system))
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
  for (const [name, own] of Object.entries({ 'a shell': { example: 'shell' }, 'the example house': {}, 'an L-shaped house in Nancy': { example: 'drawing', zone: 'H1b' }, 'a gable in Marseille without shutters': { example: 'pitched', zone: 'H3', shutters: false } }))
    it('the reasons given for equipment, asked from ' + name, { timeout: 120000 }, async () => {
      const inputs = { ...defaults, ...own }, a = await yearOf(pairOf(question('pv'), inputs).from)
      for (const item of questions().filter(({ kit }) => kit)) expect(item.holds(a, await yearOf(pairOf(item, inputs).to)), item.id).toBe(true)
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
    const { hours, curves: { energy } } = await yearOf({ system: 'air-air', zone: 'H3', future: '27c' })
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
      const first = compute(electric, {}, () => got.push('first'))
      compute(electric, {}, () => got.push('early'))
      await first
      compute(electric, {}, () => got.push('last'), [0, 2])
      expect(made).toHaveLength(1)
      expect(made[0].orders).toHaveLength(1)
      made[0].onmessage({ data: { type: 'result', run: made[0].orders[0].run, shell: false, report: { limits: { maxima: {} } }, curves: {} } })
      expect(got).toEqual(['last'])
      // Another house takes its place at once.
      await compute({ ...electric, wall: 0.3 }, {}, () => {})
      await compute({ ...electric, wall: 0.31 }, {}, () => {})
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
    const bare = recognise('r.json', JSON.stringify({ house: declare({ ...defaults, system: 'gas', shutters: false }), report: {} })).inputs
    expect(declare(bare)).toEqual(JSON.parse(JSON.stringify(declare({ ...defaults, system: 'gas', shutters: false }))))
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
    const houses = types.flatMap(type => [type, ...ranked(type).flatMap(key => choices(key, type).filter(item => !item.now).map(item => ({ ...type, ...item.patch })))])
    expect(houses.length).toBeGreaterThan(100)
    for (const inputs of houses) {
      const { xml, report } = writeStudy(declare(inputs))
      expect(xml).toContain('<Entree_Projet>')
      expect(report.omitted.some(line => line.code === 'EQUIPMENT')).toBe(true)
    }
  })
})
