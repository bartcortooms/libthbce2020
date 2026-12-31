// A block of flats in parts in the Atelier: two zones, or the groups of one zone. Every study is invented.
import { beforeAll, describe, expect, it, vi } from 'vitest'
import {
  compile,
  compileDeclaration,
  declaration,
  exampleCombi,
  inspectRsee,
  importRseeBuildings,
  importRseeGroups,
  importRseeZones,
  simulate,
  simulateBuildings,
  simulateGroups,
  simulateZones,
  simulateZonesOfGroups,
  siteOf,
  teachingClimate,
  withComfortProfile
} from 'libthbce2020'
import { prepare } from '../examples/studio/compile.ts'
import { annual } from '../examples/studio/energy.ts'
import { available, computed, figuresOfRun } from '../examples/studio/figures.ts'
import { setLanguage } from '../examples/studio/i18n.ts'
import { readOpening, writeYear } from '../examples/studio/opening.ts'
import { defaults } from '../examples/studio/model.ts'
import { ofStudy, resultsOf } from '../examples/studio/rsee.ts'
import { partName, shownIn, wholeOf } from '../examples/studio/home-words.ts'
import { adopt } from '../examples/studio/house-list.ts'
import { go, partHere, state } from '../examples/studio/store.ts'
import { read as readHouseAgain, write as writeHouse } from '../examples/studio/session.ts'
import { readStudy, snapshot } from '../examples/studio/studies.ts'
import { headlineOf, titleOfParts } from '../examples/studio/study-figures.ts'
import { otherwise, reasonsFor } from '../examples/studio/study-notes.ts'
import { nearestPart, partShown, plantWords, sizeOfPart, partsWords } from '../examples/studio/study-parts.ts'
import { keepRules } from '../examples/studio/rules.ts'
import { assumedShutters, hasToTell, readHouse, standingOf, supposes, withTemperatures } from '../examples/studio/study-read.ts'
import {
  firstOfStudy,
  isInParts,
  nearestOf,
  partNames,
  partOfStudy,
  printedParts,
  yearOfPart
} from '../examples/studio/parts.ts'
import { figureHere } from '../examples/studio/other-assumption.ts'
import { rulesFor } from '../examples/studio/rule-words.ts'
import { ruledOf } from '../examples/studio/rules-switch.ts'
import { yearOfParts } from '../examples/studio/parts-year.ts'
import { yearOnPlant } from '../examples/studio/plant-year.ts'
import { cepOfPicture } from './atelier-energy.js'
import { zonesOnOneBoiler } from './flats-fixture.js'
import {
  automatic,
  flatsInGroups,
  flatsInTwoParts,
  inTwoBuildings,
  joined,
  onFirstPlant,
  onPlantOf,
  sharedGas,
  sharedPump,
  unventilated,
  together
} from './rsee-homes.js'

const inBoth = say =>
  ['fr', 'en'].map(code => {
    vi.stubGlobal('document', { documentElement: {} })
    vi.stubGlobal('Node', class {})
    try {
      setLanguage(code)
      return say()
    } finally {
      setLanguage('fr')
      vi.unstubAllGlobals()
    }
  })
const same = text => text,
  opened = (options, supplied) => {
    const xml = flatsInTwoParts(options)
    return readHouse(xml, inspectRsee(xml).buildings, 0, supplied)
  },
  figures = study => ['bbio', 'dh', 'cep'].map(fig => standingOf(study, fig)),
  /** The words of nodes, without their tags. */
  text = node =>
    Array.isArray(node)
      ? node.map(text).join('')
      : typeof node === 'object' && node
        ? text(node.props.children)
        : (node ?? '')

describe('A study of flats in two parts', () => {
  it('has the building and both parts, the one that air crosses first', () => {
    const study = opened(),
      house = JSON.parse(study.json)
    expect(figures(study)).toEqual(['ready', 'ready', 'ready'])
    expect(isInParts(house)).toBe(true)
    expect(house.building.zones).toHaveLength(2)
    expect(house.parts.map(({ building }) => building.zones[0].infiltrationGeometry.winterTraversant)).toEqual([
      true,
      false
    ])
    expect(prepare(house, teachingClimate(siteOf(house))).kind).toBe('bioclimatic')
    expect([0, 1].map(part => sizeOfPart(study, part))).toEqual([
      '2 logements, 200\u00a0m²',
      '3 logements, 300\u00a0m²'
    ])
    expect(inBoth(() => text(partsWords(study)))).toEqual([
      'Un bâtiment de 5 logements, en deux parties. L’air traverse 2 logements, et pas les 3 autres. Chaque partie a son DH, qui est celui d’un logement moyen.',
      'A building of 5 flats, in two parts. Air crosses 2 flats, and not the 3 others. Each part has its own DH, which is that of an average flat.'
    ])
  })
  it('refuses parts in another order than the page counts on', () => {
    const house = JSON.parse(opened().json)
    expect(() => prepare({ ...house, parts: house.parts.toReversed() }, teachingClimate(siteOf(house)))).toThrow(
      /two parts/
    )
  })
  it('starts with the part that is closest to its own ceiling, and says how it stands out', () => {
    const at = (...dh) => nearestOf(dh.map(([value, limit]) => ({ value, limit })))
    expect(at([1046, 1250], [1186, 1250])).toEqual({ part: 1, why: 'highest' })
    expect(at([1000, 1050], [1186, 1250])).toEqual({ part: 0, why: 'share' })
    expect(at([1000, 1250], [1000, 1250])).toEqual({ part: 0, why: 'same' })
    expect(at([undefined, undefined], [400, 1250])).toEqual({ part: 1, why: 'only' })
    expect(at([500, undefined], [400, 1250])).toEqual({ part: 0, why: 'highest' })
    expect(at([undefined, undefined], [undefined, undefined])).toBeUndefined()
    const study = opened({
      dh: [
        [1000, 1050],
        [1186, 1250]
      ]
    })
    expect(firstOfStudy(study)).toBe(0)
    expect(resultsOf(study)).toMatchObject({ dh: 1000, dhMax: 1050, cep: 60 })
  })
  it('says of both DH how they stand', () => {
    const title = (...dh) =>
      inBoth(() =>
        titleOfParts(
          dh.map(([value, limit]) => ({ value, limit })),
          [0, 1].map(part => partNames(part, 'zones'))
        )
      )
    expect(title([1046, 1250], [1186, 1250])).toEqual([
      'DH 1\u202f046 et 1\u202f186\u00a0: tous deux sous le plafond',
      'DH 1,046 and 1,186: both under the ceiling'
    ])
    expect(title([1046, 1200], [1186, 1250])[1]).toBe('DH 1,046 and 1,186: both under their ceilings')
    expect(title([1046, 1250], [1300, 1250])[1]).toBe('DH 1,046 and 1,300: only one exceeds its ceiling')
    expect(title([1290, 1250], [1300, 1250])).toEqual([
      'DH 1\u202f290 et 1\u202f300\u00a0: tous deux au-dessus du plafond',
      'DH 1,290 and 1,300: both above the ceiling'
    ])
    expect(title([1046, 1250], [1250, 1250])[1]).toBe('DH 1,046 and 1,250: neither exceeds its ceiling')
    expect(title([1046], [1186])[1]).toBe('DH 1,046 and 1,186, no ceiling in the file')
    expect(title([undefined], [1186, 1250])[1]).toMatch(/^DH of the part that is not cross-ventilated 1,186: .*under/)
    expect(title([undefined], [undefined])[1]).toBe('No DH in this file')
  })
  it('names one part in the headline only when the two stand elsewhere', () => {
    const say = dh => {
      const study = opened({ dh })
      return headlineOf(resultsOf(study), printedParts(study))
    }
    expect(
      say([
        [1046, 1250],
        [1186, 1250]
      ])
    ).toMatch(/^Dans l’étude, Bbio, DH, Cep et Cep,nr sont sous leurs plafonds$/)
    expect(
      say([
        [1046, 1250],
        [1300, 1250]
      ])
    ).toMatch(/le DH d’une partie/)
  })
  it('shows the part that can be calculated, and says why the other is missing', () => {
    const study = opened({ change: [unventilated, same] })
    expect(figures(study)).toEqual(['ready', 'ready', 'blocked'])
    expect([0, 1].map(part => standingOf(partOfStudy(study, part), 'dh'))).toEqual(['blocked', 'ready'])
    expect(JSON.parse(study.json).parts.map(Boolean)).toEqual([false, true])
    expect(reasonsFor(partOfStudy(study, 0), 'dh')).toHaveLength(1)
    expect(hasToTell(study)).toBe(true)
    // It comes first, also when the file has the other one closer to its ceiling.
    const other = opened({ change: [same, unventilated] })
    expect(nearestOf(printedParts(other)).part).toBe(1)
    expect(firstOfStudy(other)).toBe(0)
  })
  it('asks once for the settings of shutters, and has every figure with them', () => {
    const study = opened({ change: [automatic, same] })
    expect(figures(study)).toEqual(['ready', 'asks', 'asks'])
    expect(isInParts(JSON.parse(study.json))).toBe(false)
    const after = readHouse(study.text, study.buildings, 0, { settings: assumedShutters })
    expect(figures(after)).toEqual(['ready', 'ready', 'ready'])
    expect(JSON.parse(after.json).parts.every(Boolean)).toBe(true)
    const rows = otherwise(after).filter(({ code }) => code === 'AUTOMATIC_SETTINGS_SUPPLIED')
    expect(rows).toHaveLength(1)
  })
  it('names the limits of shutters that each set of rules supposes, and keeps those that a visitor gives', () => {
    const study = opened({ change: [automatic, same] }),
      read = settings => readHouse(study.text, study.buildings, 0, { settings }),
      said = after => otherwise(after).find(({ code }) => code === 'AUTOMATIC_SETTINGS_SUPPLIED').how
    const typed = (tophLimHighC, tophLimLowC) => ({ eclimAutoLux: 20000, tophLimHighC, tophLimLowC })
    try {
      for (const [now, high, low] of [['text', 26, 25], ['closest', 25, 24]]) {
        keepRules(now)
        expect(said(read(assumedShutters))).toContain(`${high} °C, ${low} °C`)
        // Left as they were, they stay supposed under the other rules too.
        expect(withTemperatures(typed(high, low))).toEqual(assumedShutters)
        expect(withTemperatures(typed(27, 25))).toEqual(typed(27, 25))
        expect(said(read(typed(27, 25)))).toContain('27 °C, 25 °C')
        expect([assumedShutters, typed(27, 25), typed(26, 25)].map(each => supposes(read(each)))).toEqual([true, false, false])
      }
    } finally {
      keepRules('closest')
    }
  })
  it('gives every reason once, and none that the page has overcome', () => {
    const study = opened(),
      long = reasonsFor(study, 'cep').map(item => item.long)
    expect(long).toEqual([])
    const what = otherwise(study).map(item => item.what + item.how)
    expect(new Set(what).size).toBe(what.length)
  })
})

describe('A study of flats in several groups', () => {
  const read = (options, supplied, change = same) => {
      const xml = change(flatsInGroups(options))
      return readHouse(xml, inspectRsee(xml).buildings, 0, supplied)
    },
    four = {
      homes: [2, 3, 1, 4],
      dh: [
        [700, 1250],
        [900, 1250],
        [1300, 1250],
        [650, 1250]
      ]
    }
  it('has the building and each group in the order of its file', () => {
    const study = read(four),
      house = JSON.parse(study.json)
    expect(figures(study)).toEqual(['ready', 'ready', 'ready'])
    expect(house.parts.map(({ building }) => building.zones[0].dwellingInfo.numberOfDwellings)).toEqual(four.homes)
    expect(prepare(house, teachingClimate(siteOf(house))).kind).toBe('bioclimatic')
    expect(() => prepare({ ...house, parts: house.parts.slice(1) }, teachingClimate(siteOf(house)))).toThrow(/groups/)
    expect(sizeOfPart(study, 3)).toBe('4 logements, 400\u00a0m²')
    expect(inBoth(() => text(partsWords(study)))).toEqual([
      'Un bâtiment de 10 logements, en 4 groupes. Ces groupes sont ceux de l’étude. Chacun a ses températures et son DH, qui est celui d’un logement moyen.',
      'A building of 10 flats, in 4 groups. The groups are those of the study. Each has its own temperatures and its own DH, which is that of an average home.'
    ])
    expect(firstOfStudy(study)).toBe(2)
    expect(resultsOf(study)).toMatchObject({ dh: 1300, dhMax: 1250, cep: 60 })
  })
  it('says how their DH stand, and which one stands out', () => {
    const list = (...values) => values.map(value => ({ value, limit: 1250 })),
      names = list(1, 2, 3, 4, 5).map((_, part) => partNames(part, 'groups')),
      title = (...values) => titleOfParts(list(...values), names)
    expect(title(700, 900, 1300)).toBe('DH 700, 900 et 1\u202f300\u00a0: un seul dépasse son plafond')
    expect(title(700, 1400, 1300)).toMatch(/2 dépassent leur plafond$/)
    expect(title(700, 900, 800)).toMatch(/: tous sous le plafond$/)
    expect(title(700, 900, 800, 600, 500)).toBe('DH de 500 à 900\u00a0: tous sous le plafond')
    expect(title(undefined, 900, undefined)).toMatch(/^DH du groupe 2 900/)
    expect(nearestOf(list(700, 900, 900))).toEqual({ part: 1, why: 'same' })
    expect(nearestOf(list(700, undefined, 900))).toEqual({ part: 2, why: 'highest' })
    expect(headlineOf({ dh: 1300, dhMax: 1250 }, list(700, 1300, 800), 'groups')).toMatch(/le DH d’un groupe dépasse/)
  })
  it('has neither DH nor Cep without the outlets of the air, and says so once', () => {
    const study = read({}, undefined, unventilated)
    expect(figures(study)).toEqual(['ready', 'blocked', 'blocked'])
    expect([0, 1].map(part => standingOf(partOfStudy(study, part), 'dh'))).toEqual(['blocked', 'blocked'])
    expect(isInParts(JSON.parse(study.json))).toBe(false)
    expect(reasonsFor(study, 'dh')).toHaveLength(1)
  })
  it('asks once for the settings of shutters, and has every figure with them', () => {
    const study = read({ change: [automatic, same] })
    expect(figures(study)).toEqual(['ready', 'asks', 'asks'])
    // The groups share their air, so the other one waits for them as well.
    expect([0, 1].map(part => standingOf(partOfStudy(study, part), 'dh'))).toEqual(['asks', 'asks'])
    const after = readHouse(study.text, study.buildings, 0, { settings: assumedShutters })
    expect(figures(after)).toEqual(['ready', 'ready', 'ready'])
  })
  it('has the DH of each group and the Cep of the building in its year', async () => {
    const study = read(),
      house = JSON.parse(study.json),
      climate = teachingClimate(siteOf(house)),
      [{ energy, options }] = importRseeGroups(flatsInGroups()).zones,
      seen = [],
      [{ report, parts, energy: curves }, wanted, summer] = await Promise.all([
        yearOfParts(house, climate, {
          figs: ['bbio', 'dh', 'cep'],
          days: Array.from({ length: 8760 }, (_, hour) => Math.floor(hour / 24)),
          progress: ({ mode }) => seen.push(mode)
        }),
        simulateGroups(
          energy.map(({ declaration }) => compileDeclaration(declaration, climate)),
          { indicators: ['dh', 'finalEnergy', 'cep'], ...options }
        ),
        yearOfParts(house, climate, { figs: ['dh'] })
      ])
    expect(parts.map(part => part.report.dh.value)).toEqual(wanted.groups.map(({ dh }) => dh.value))
    expect(report.cep.value).toBe(wanted.cep.value)
    expect(new Set(seen)).toEqual(new Set(['bbio', 'dh', 'thc']))
    // What the picture of all groups shows as bought is what their Cep counts.
    expect(cepOfPicture({ house, report, curves })).toEqual({
      cep: expect.closeTo(report.cep.value, 3),
      cepNr: expect.closeTo(report.cepNr.value, 3)
    })
    expect(figuresOfRun(summer).dhOf).toEqual(wanted.groups.map(({ dh }) => dh.value))
    const run = { inputs: {}, files: {}, house, shell: false, report, curves: {}, parts }
    expect(yearOfPart(run, 1).house).toMatchObject({ part: 1, division: 'groups' })
    expect(inBoth(() => wholeOf(yearOfPart(run, 1).house).the)).toEqual(['le groupe 2', 'group 2'])
  }, 180000)
})

describe('A study of flats in two zones with several groups', () => {
  // Air crosses the flats of the second zone in winter, and a boiler serves all.
  const xml = onPlantOf(
      joined(sharedGas(2, { crossed: false }), together(sharedGas(1), sharedGas(2))),
      0,
      100,
      200
    ),
    study = readHouse(xml, inspectRsee(xml).buildings, 0),
    house = JSON.parse(study.json)
  it('has each group in the order of its file, and says which ones air crosses', () => {
    expect(figures(study)).toEqual(['ready', 'ready', 'ready'])
    expect(house.parts.map(({ building }) => building.zones[0].dwellingInfo.numberOfDwellings)).toEqual([2, 1, 2])
    expect(prepare(house, teachingClimate(siteOf(house))).kind).toBe('bioclimatic')
    expect(inBoth(() => text(partsWords(study)))).toEqual([
      'Un bâtiment de 5 logements, en 3 groupes. Ces groupes sont ceux de l’étude. Chacun a ses températures et son DH, qui est celui d’un logement moyen. En hiver, l’air traverse les logements des groupes 2 et 3, et pas ceux du groupe 1.',
      'A building of 5 flats, in 3 groups. The groups are those of the study. Each has its own temperatures and its own DH, which is that of an average home. In winter, air crosses the flats of groups 2 and 3, and not those of group 1.'
    ])
    // The pictures of Bbio count the groups in the same way.
    const { zones } = study.last.declaration.building
    expect(zones.flatMap(({ groups }) => groups.map(({ id }) => partName(study.last.declaration, id)))).toEqual([
      'Zone 1',
      'Zone 2, Groupe 2',
      'Zone 2, Groupe 3'
    ])
    expect(partNames(2, 'groups').title).toBe('Groupe 3')
  })
  it('is the same study after a reload of the page', () => {
    const inputs = { ...defaults, example: 'custom', json: study.json },
      kept = writeHouse({ id: 7, origin: 'study', name: 'zones.xml', inputs, study }, { fig: 'dh', near: 0, period: 'year' }),
      again = readHouseAgain(JSON.parse(JSON.stringify(kept)))
    expect(house.zones.length).toBe(2)
    expect(JSON.parse(again.study.json)).toEqual(house)
    expect(again.study.json).toBe(again.inputs.json)
  })
  it('has the DH of each group and the Cep of the building in its year', async () => {
    const climate = teachingClimate(siteOf(house)),
      [{ report, parts, energy: curves }, wanted] = await Promise.all([
        yearOfParts(house, climate, {
          figs: ['bbio', 'dh', 'cep'],
          days: Array.from({ length: 8760 }, (_, hour) => Math.floor(hour / 24))
        }),
        simulateZonesOfGroups(
          importRseeGroups(xml).zones.map(({ energy, options }) => ({
            groups: energy.map(({ declaration }) => compileDeclaration(declaration, climate)),
            ...options
          })),
          { indicators: ['dh', 'finalEnergy', 'cep'] }
        )
      ])
    expect(parts.map(part => part.report.dh.value)).toEqual(
      wanted.zones.flatMap(({ groups }) => groups.map(({ dh }) => dh.value))
    )
    expect(report.cep.value).toBe(wanted.cep.value)
    expect(cepOfPicture({ house, report, curves })).toEqual({
      cep: expect.closeTo(report.cep.value, 3),
      cepNr: expect.closeTo(report.cepNr.value, 3)
    })
  }, 180000)
})

describe('The year of flats in two parts', () => {
  const study = opened(),
    house = JSON.parse(study.json),
    climate = teachingClimate(siteOf(house)),
    inputs = { ...defaults, example: 'custom', json: study.json },
    days = Array.from({ length: 8760 }, (_, hour) => Math.floor(hour / 24))
  let run, year
  beforeAll(async () => {
    year = await yearOfParts(house, climate, { figs: ['bbio', 'dh', 'cep'], days })
    run = { inputs, files: {}, house, shell: false, report: year.report, curves: {}, parts: year.parts }
  }, 180000)
  it('has the DH of each part as if it stood alone, and the Cep of the building', async () => {
    const alone = await simulate(compileDeclaration(house.parts[1], climate), { indicators: ['dh'] })
    expect(run.parts[1].report.dh.value).toBeCloseTo(alone.dh.value, 9)
    const { values, dhOf } = figuresOfRun(run)
    expect(dhOf).toEqual(run.parts.map(({ report }) => report.dh.value))
    expect(values.dh).toBe(Math.max(...dhOf))
    expect(values.cep).toBeGreaterThan(0)
    expect(values.bbio).toBeGreaterThan(0)
    expect(year.summers.map(rows => rows.length)).toEqual([8760, 8760])
    // The picture of Cep is that of both parts together, and adds up to its figures.
    const whole = { ...run, curves: year.energy }
    expect(available(whole, 'cep')).toBe(true)
    expect(cepOfPicture(whole)).toEqual({ cep: expect.closeTo(values.cep, 3), cepNr: expect.closeTo(values.cepNr, 3) })
    expect(annual(whole).others).toBeUndefined()
    expect(inBoth(() => shownIn(house, 'cep').the)).toEqual(inBoth(() => wholeOf(house).the))
  }, 60000)
  it('names the rules of the equipment, which is declared part by part', () => {
    const ruled = ruledOf(house)
    expect(ruled.installations).toEqual(house.parts.map(({ installation }) => installation))
    const own = rulesFor('cep', ruled),
      none = rulesFor('cep', { ...ruled, installations: [] })
    expect(own.filter(line => !none.includes(line)).length).toBeGreaterThan(0)
  })
  it('takes one part for its pictures, the same one each time', () => {
    const [first, second] = [0, 1].map(part => yearOfPart(run, part))
    expect(yearOfPart(run, 1)).toBe(second)
    expect(first.report.dh).toBe(run.parts[0].report.dh)
    expect(second.house.building.zones).toHaveLength(1)
    expect(second.curves.summer).toBe(run.parts[1].curves.summer)
    expect(available(second, 'dh')).toBe(true)
    // A tab beside it still has the figures of the building.
    expect(figuresOfRun(second)).toEqual(figuresOfRun(run))
  })
  it('keeps the parts with the year of a house', async () => {
    const back = await readOpening(await writeYear(run))
    expect(back.parts.map(part => part.curves.summer)).toEqual(run.parts.map(part => part.curves.summer))
    expect(back.parts[0].report.dh.value).toBe(run.parts[0].report.dh.value)
  })
  it('calculates one part alone where the other cannot be', async () => {
    const { report, parts } = await yearOfParts({ ...house, parts: [house.parts[0], null] }, climate, {
      figs: ['bbio', 'dh', 'cep']
    })
    expect(computed(report.dh)).toBe(true)
    expect(parts[1]).toBeUndefined()
    expect(report.cep).toBeUndefined()
  }, 60000)
  it('has the DH of two parts on one boiler, which has none for one part alone', async () => {
    const combi = exampleCombi(),
      pair = zonesOnOneBoiler(declaration(compile(combi, teachingClimate(siteOf(combi)))))
    for (const { building } of pair) Object.assign(building, { location: house.building.location })
    const parts = pair.map(part => compileDeclaration(part, climate)),
      joined = { ...house, parts: pair },
      profile = 'hypotheses:opaque-sun+bridge-sun'
    expect(computed((await simulate(parts[0], { indicators: ['dh'] })).dh)).toBe(false)
    const { zones } = await simulateZones(parts, { indicators: ['dh'] }),
      own = figuresOfRun(await yearOfParts(joined, climate, { figs: ['dh'] }))
    expect(own.dhOf).toEqual(zones.map(({ dh }) => dh.value))
    expect(own.values.cep).toBeUndefined()
    // The other assumption for DH, of the part on screen.
    const other = figuresOfRun(
        await yearOfParts(joined, climate, { figs: ['dh'], assume: study => withComfortProfile(study, profile) })
      ),
      assumed = await simulateZones(
        parts.map(part => withComfortProfile(part, profile)),
        { indicators: ['dh'] }
      )
    expect([0, 1].map(part => figureHere(other, 'dh', part))).toEqual(assumed.zones.map(({ dh }) => dh.value))
    expect(other.dhOf[1]).not.toBe(own.dhOf[1])
  }, 180000)
  it('keeps the chosen part in a saved file, and refuses what is no part', () => {
    adopt({ name: 'immeuble.xml', origin: 'study', inputs, files: {}, study, start: undefined })
    Object.assign(state, { fig: 'dh', run })
    expect(ofStudy(state.inputs)).toMatchObject({ dh: 1186 })
    expect(partHere()).toBe(1)
    expect(nearestPart(run).words).toBe('Partie non traversante, la plus haute des deux. ')
    go({ part: 0 })
    expect(partShown()).toBe(0)
    // The figure at the side stays that of the part closest to its ceiling.
    expect(nearestPart(run)).toMatchObject({ limit: 1250, over: false })
    const saved = JSON.parse(JSON.stringify(snapshot(false)))
    expect(saved.part).toBe(0)
    expect(readStudy(saved).part).toBe(0)
    expect(() => readStudy({ ...saved, part: 2 })).toThrow()
  })
})

it('names the rule on the light of a car park only when its detection has hours for a part of the time', () => {
  const study = presenceDetection => ({
    installations: [{ components: [], house: { thc: { installedUses: { carParks: { parks: [{ lighting: { presenceDetection } }] } } } } }],
    building: { zones: [{ usage: 1, isCooled: true }], envelope: { windows: [], linearThermalBridges: [] } }
  })
  const day = [[0, 24]], named = hours => rulesFor('cep', study(hours)).some(words => /parking|car park/.test(words))
  expect([{ weekdays: [[0, 2]], weekend: [[0, 2]] }, { weekdays: day, weekend: [] }].map(named)).toEqual([true, true])
  expect(['NONE', { weekdays: [], weekend: [] }, { weekdays: day, weekend: day }].map(named)).toEqual([false, false, false])
})

it('names what a file says of its windows only where the text leaves it out', () => {
  const study = (usage, group) => ({
    installations: [{ components: [], house: {} }],
    building: { zones: [{ usage, isCooled: true, groups: [{ id: 'g', openingStackHeight: { kind: 'GENERAL' }, ...group }] }], envelope: { windows: [], walls: [], roofs: [], linearThermalBridges: [] } }
  })
  const file = { openingStackHeight: { kind: 'GENERAL', heightInFile: 2 } }, garage = { windowsToUnheatedSpaces: [{ id: 'w' }] }
  for (const fig of ['bbio', 'dh', 'cep']) {
    const says = (words, usage, group) => rulesFor(fig, study(usage, group)).some(line => words.test(line))
    expect([[1, {}], [1, file], [2, file], [1, { openingStackHeight: { kind: 'OFFICIAL_INPUT_FILE', enteredHttf: 5 } }]].map(each => says(/1,5 m|1\.5 m/, ...each)), fig).toEqual([false, true, false, false])
    expect([{}, { windowsToUnheatedSpaces: [] }, garage].map(group => says(/local non chauffé|unheated space/, 2, group)), fig).toEqual([false, false, true])
  }
})

it('names the wind sectors only where a window on a limit can change them', () => {
  const study = (usage, directions, group = {}) => ({
    installations: [{ components: [], house: {} }],
    building: { zones: [{ usage, isCooled: true, groups: [{ id: 'g', ...group }] }], envelope: { walls: [], roofs: [], linearThermalBridges: [], windows: directions.map(orientation => ({ groupId: 'g', area: 1, inclination: 90, aouvMaxFraction: 0.5, orientation })) } }
  })
  const crossed = { surventilationTraversant: true }, not = { surventilationTraversant: false }
  // A house at right angles, one with a slanting window, one with no window on a limit, and flats that air crosses or not.
  const cases = [[1, ['S', 'W', 'N', 'E']], [1, ['S', 'W', 20]], [1, [10, 100, 30]], [1, ['S', 'SW']], [2, ['S', 20], crossed], [2, ['S', 20], not], [3, ['S', 20]]]
  for (const fig of ['bbio', 'dh', 'cep'])
    expect(cases.map(each => rulesFor(fig, study(...each)).some(line => /limite de deux secteurs|limit between two sectors/.test(line))), fig).toEqual([false, true, false, true, true, false, false])
})

it('names a rule only where the building has what it applies to', () => {
  const surface = (horizon, more = {}) => ({ groupId: 'g', area: 50, inclination: 0, declaredEffectiveBoundary: { azimuthalMasks: horizon ? [{ kind: 'permanent', horizon }] : [] }, ...more })
  const study = ({ components = [], walls = [], roofs = [], windows = [], winterTraversant = true } = {}) => ({
    installations: [{ components, house: {} }],
    building: { zones: [{ usage: 1, isCooled: true, groups: [{ id: 'g' }], infiltrationGeometry: { hZone: 2.5, winterTraversant } }], envelope: { windows, walls, roofs, linearThermalBridges: [] } }
  })
  const says = (fig, words, parts) => rulesFor(fig, study(parts)).some(line => words.test(line))
  const heater = (location, ...others) => ({ components: [{ kind: 'THERMODYNAMIC_WATER_HEATER', system: { ...(location ? { location } : {}), ...(others.length ? { others } : {}) } }] })
  expect([{}, heater(), heater('HEATED_VOLUME'), heater('OUTDOORS'), heater('OUTDOORS', {})].map(parts => says('cep', /23 °C/, parts))).toEqual([false, true, true, false, true])
  const flat = Array(36).fill(0), hill = [...flat.slice(1), 15]
  for (const fig of ['bbio', 'dh']) expect([undefined, flat, hill].map(horizon => says(fig, /horizon/i, { walls: [surface(horizon)] })), fig).toEqual([false, false, true])
  expect(says('cep', /horizon/i, { walls: [surface(hill)] })).toBe(false)
  expect([undefined, 'volet'].map(pmType => says('dh', /minuit|midnight/, { windows: [{ groupId: 'g', area: 2, inclination: 90, ...(pmType ? { pmType } : {}) }] }))).toEqual([false, true])
  // The two rules for blinds are about automatic Venetian ones alone.
  const covered = (pmType, gpmControl) => ({ windows: [{ groupId: 'g', area: 2, inclination: 90, pmType, gpmControl }] })
  const kinds = [covered('store_venitien', 'auto'), covered('store_venitien', 'manual'), covered('volet', 'auto')]
  for (const [fig, words] of [['bbio', /isole un peu|insulates/], ['dh', /isole un peu|insulates/], ['dh', /lames à 45°|slats at 45°/]])
    expect(kinds.map(parts => says(fig, words, parts))).toEqual([true, false, false])
  // Limits of automatic shutters: only where nobody declared them.
  const limited = more => ({ windows: [{ ...covered('volet', 'auto').windows[0], gpmAutoController: { eclimAutoLux: 20000, tophLimHighC: 26, tophLimLowC: 25, ...more } }] })
  for (const fig of ['bbio', 'dh', 'cep'])
    expect([kinds[2], limited(), limited({ temperaturesAssumed: true })].map(parts => says(fig, /25\s°C (?:et|and) 24\s°C.*26\s°C (?:et|and) 25\s°C/, parts)), fig).toEqual([false, false, true])
  // Half of the roof at 24° and half flat: 12° on average. A quarter of it: 6°.
  const roof = (sloped, all) => ({ roofs: [surface(undefined, { area: sloped, inclination: 24 }), surface(undefined, { area: all - sloped })] })
  // The first day of cooling is a rule for every home in the Bbio, and for this cooled one in the Cep (AMB-590).
  expect(['bbio', 'dh', 'cep'].map(fig => rulesFor(fig, study()).some(line => /50 °C·h/.test(line)))).toEqual([true, false, true])
  expect([roof(50, 100), roof(25, 100), { ...roof(50, 100), winterTraversant: false }].map(parts => says('bbio', /pente|slope/, parts))).toEqual([true, false, false])
})

describe('A study whose plant also serves another building', () => {
  // Two zones of 1 and 2 flats, and a building of 3 flats, on the heat pumps of the first.
  const file = onFirstPlant(
      inTwoBuildings(joined(sharedPump(1), sharedPump(2, { crossed: false })), sharedPump(3))
    ),
    read = (position, xml = file) => readHouse(xml, inspectRsee(xml).buildings, position),
    [zoned, single] = [read(0), read(1)],
    climate = teachingClimate(siteOf(JSON.parse(zoned.json)))
  let wanted
  beforeAll(async () => {
    const studies = importRseeBuildings(file, { building: 0 }).buildings.map(({ zones }) =>
      zones.map(({ declaration: zone }) => compileDeclaration(zone, climate))
    )
    wanted = (await simulateBuildings(studies, { indicators: ['cep', 'cepNr'] })).buildings
  }, 60000)

  it('can have its Cep, with the equipment of DH as it was', () => {
    for (const study of [zoned, single]) expect(figures(study)).toEqual(['ready', 'ready', 'ready'])
    const [house, other] = [zoned, single].map(({ json }) => JSON.parse(json))
    expect([house, other].map(({ onePlant }) => onePlant.here)).toEqual([0, 1])
    expect(house.onePlant.buildings.map(zones => zones.length)).toEqual([2, 1])
    const summers = importRseeZones(file, { building: 0 }).zones.map(({ summer }) => summer.declaration)
    expect(new Set(house.parts.map(part => JSON.stringify(part)))).toEqual(
      new Set(summers.map(part => JSON.stringify(part)))
    )
    // The other buildings are no part of the envelope that Bbio is of.
    for (const declared of [house, other]) expect(JSON.stringify(prepare(declared, climate))).not.toContain('onePlant')
  })
  it('says that the plant serves both, in both languages', () => {
    expect(inBoth(() => plantWords(zoned))).toEqual([
      'Sa production de chaleur sert aussi un autre bâtiment du fichier. Nous calculons les deux ensemble, et chacun garde son Cep.',
      'Its heating plant also serves another building of the file. We calculate both together, and each keeps its own Cep.'
    ])
    for (const study of [zoned, single])
      expect(otherwise(study).filter(({ code }) => code === 'BUILDINGS_ON_ONE_PLANT')).toMatchObject([
        { figures: ['cep'] }
      ])
    expect(plantWords(opened())).toBe('')
  })
  it('has its Bbio and DH before the Cep, which is that of the chosen building', async () => {
    const early = [],
      { report, parts } = await yearOfParts(JSON.parse(zoned.json), climate, {
        figs: ['bbio', 'dh', 'cep'],
        early: (so, years) => early.push(figuresOfRun({ report: { ...so }, parts: years }))
      }),
      { values, dhOf } = figuresOfRun({ report, parts })
    expect(early.map(item => Object.keys(item.values))).toEqual([['bbio'], ['bbio', 'dh']])
    expect(early[1].dhOf).toEqual(dhOf)
    expect(values.cep).toBeCloseTo(wanted[0].cep.value, 9)
    expect(values.cepNr).toBeCloseTo(wanted[0].cepNr.value, 9)
    const { onePlant } = JSON.parse(single.json),
      told = [],
      sooner = [],
      { amounts: other, curves } = await yearOnPlant(onePlant, climate, {
        assume: study => study,
        figures: amounts => sooner.push(amounts),
        progress: ({ mode, completed, total }) => told.push([mode, completed / total])
      })
    expect(other.cep.value).toBeCloseTo(wanted[1].cep.value, 9)
    expect(sooner).toEqual([other])
    expect(cepOfPicture({ house: JSON.parse(single.json), report: other, curves })).toEqual({
      cep: expect.closeTo(other.cep.value, 3),
      cepNr: expect.closeTo(other.cepNr.value, 3)
    })
    expect(Math.abs(wanted[0].cep.value - wanted[1].cep.value)).toBeGreaterThan(0.1)
    // The wait is that of one figure, and never goes back.
    expect(new Set(told.map(([mode]) => mode))).toEqual(new Set(['thc']))
    expect(told.every(([, share], i) => share >= (told[i - 1]?.[1] ?? 0))).toBe(true)
    expect(told.at(-1)[1]).toBe(1)
  }, 120000)
  it('has no Cep when the other building cannot be calculated, and says which one is the reason', () => {
    const last = file.lastIndexOf('<detection_presence>0<'),
      stopped = read(0, file.slice(0, last) + file.slice(last).replace('>0<', '>1<'))
    expect(figures(stopped)).toEqual(['ready', 'ready', 'blocked'])
    expect(reasonsFor(stopped, 'cep').map(({ short }) => short)).toEqual(['un autre bâtiment sur la même production'])
    expect(JSON.parse(stopped.json)).not.toHaveProperty('onePlant')
    expect(plantWords(stopped)).toBe('')
  })
})
