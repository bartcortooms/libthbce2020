// A block of flats in two parts in the Atelier: one that air crosses and one that it does not. Every study is invented.
import { beforeAll, describe, expect, it, vi } from 'vitest'
import {
  compile,
  compileDeclaration,
  declaration,
  exampleCombi,
  inspectRsee,
  simulate,
  simulateZones,
  siteOf,
  teachingClimate,
  withComfortProfile
} from 'libthbce2020'
import { prepare } from '../examples/studio/compile.ts'
import { available, computed, figuresOfRun } from '../examples/studio/figures.ts'
import { setLanguage } from '../examples/studio/i18n.ts'
import { readOpening, writeYear } from '../examples/studio/opening.ts'
import { defaults } from '../examples/studio/model.ts'
import { ofStudy, resultsOf } from '../examples/studio/rsee.ts'
import { adopt } from '../examples/studio/house-list.ts'
import { go, partHere, state } from '../examples/studio/store.ts'
import { readStudy, snapshot } from '../examples/studio/studies.ts'
import { headlineOf, titleOfParts } from '../examples/studio/study-figures.ts'
import { otherwise, reasonsFor } from '../examples/studio/study-notes.ts'
import { nearestPart, partShown, sizeOfPart, twoPartsWords } from '../examples/studio/study-parts.ts'
import { assumedShutters, hasToTell, readHouse, standingOf } from '../examples/studio/study-read.ts'
import {
  firstOfStudy,
  isTwoParts,
  nearestOf,
  partNames,
  partOfStudy,
  printedParts,
  yearOfPart
} from '../examples/studio/two-parts.ts'
import { figureHere, rulesFor } from '../examples/studio/other-assumption.ts'
import { yearOfParts } from '../examples/studio/two-parts-year.ts'
import { zonesOnOneBoiler } from './flats-fixture.js'
import { zonedFlats } from './rsee-fixture.js'
import { automatic, flatsInTwoParts, unventilated } from './rsee-homes.js'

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
    expect(isTwoParts(house)).toBe(true)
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
    expect(inBoth(() => text(twoPartsWords(study)))).toEqual([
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
          [0, 1].map(partNames)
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
    expect(isTwoParts(JSON.parse(study.json))).toBe(false)
    const after = readHouse(study.text, study.buildings, 0, { settings: assumedShutters })
    expect(figures(after)).toEqual(['ready', 'ready', 'ready'])
    expect(JSON.parse(after.json).parts.every(Boolean)).toBe(true)
    const rows = otherwise(after).filter(({ code }) => code === 'AUTOMATIC_SETTINGS_SUPPLIED')
    expect(rows).toHaveLength(1)
  })
  it('gives no part a DH where a zone has several groups, each with its own', () => {
    const { holding, first, second } = zonedFlats(),
      xml = holding(first, second.replace(/<Groupe>.*<\/Groupe>/s, '$&$&')),
      study = readHouse(xml, inspectRsee(xml).buildings, 0)
    expect(study.parts).toBeUndefined()
    expect(isTwoParts(JSON.parse(study.json))).toBe(false)
    expect(study.equipment.blocked.dh.map(({ code }) => code)).toEqual(['SEVERAL_GROUPS'])
    expect(reasonsFor(study, 'dh').map(({ short }) => short)).toEqual(['des logements en plusieurs groupes'])
  })
  it('gives every reason once, and none that the page has overcome', () => {
    const study = opened(),
      long = reasonsFor(study, 'cep').map(item => item.long)
    expect(long).toEqual([])
    const what = otherwise(study).map(item => item.what + item.how)
    expect(new Set(what).size).toBe(what.length)
  })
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
    // The page has no picture of the Cep of both parts together.
    expect(available(run, 'cep')).toBe(false)
  }, 60000)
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
    equipment: { declaration: { installation: { components: [], house: { thc: { installedUses: { carParks: { parks: [{ lighting: { presenceDetection } }] } } } } } } },
    last: { declaration: { building: { zones: [{ usage: 1, isCooled: true }], envelope: { windows: [], linearThermalBridges: [] } } } }
  })
  const day = [[0, 24]], named = hours => rulesFor('cep', study(hours)).some(words => /parking|car park/.test(words))
  expect([{ weekdays: [[0, 2]], weekend: [[0, 2]] }, { weekdays: day, weekend: [] }].map(named)).toEqual([true, true])
  expect(['NONE', { weekdays: [], weekend: [] }, { weekdays: day, weekend: day }].map(named)).toEqual([false, false, false])
})
