// The fast DH of fast/ beside the library (docs/fast.md). `npm run fast:compare-dh` does the same for as many random houses as you like.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { loadFast } from '../fast/index.js'
import { nameInEngine, numbersOfDh, preparedDh, rulesOfDh, supportedDh } from '../fast/bridge/index.js'
import { withPlants } from '../fast/bridge/test/plants.js'
import { withScreens } from '../fast/bridge/test/random-blinds.js'
import { instantHouse } from '../fast/bridge/test/random-instant.js'
import { compareDh, randomFull, summerAt } from '../fast/bridge/test/compare-dh.js'
import {
  compile, compileDeclaration, compileShape, declaration, exampleCombi, exampleFloorPv, exampleHouse, officialDifferences, simulate, siteOf, teachingClimate, withComfortProfile
} from '../dist/index.js'

const systems = ['electric', 'air-air', 'air-water', 'gas'], both = ['published', 'closest']
const example = kind => { const house = exampleHouse(kind); return compile(house, teachingClimate(siteOf(house))) }
/** Degree hours between the two when each hour starts from the library. */
async function agree(study) {
  const found = await compareDh(study, 1e-6)
  expect(found.library ?? found.refused).toBeUndefined()
  expect(found.ledResult).toBeLessThan(1e-6)
  expect(found.first).toBeUndefined()
}

describe('the fast DH agrees with the library', () => {
  for (const kind of systems) for (const profile of both) it(`${kind}, ${profile}`, () => agree(withComfortProfile(example(kind), profile)))
  // Electric heaters, a heat pump on radiators and on a floor, a gas boiler; an electric tank and a heat pump for the water.
  for (const [i, seed] of [2, 5, 8, 11, 14, 27, 28].entries()) for (const profile of [both[i % 2]]) it(`random house ${seed}, ${profile}`, async () => {
    // The last one has Venetian blinds of every kind. Two have screens against glare, and one has plants on some walls, which keep their own factors with the rule about walls in the sun.
    const full = randomFull(seed, undefined, seed === 28 ? 'blinds' : '')
    if (seed === 5) expect(withPlants(full)).toBeGreaterThan(0)
    if (seed === 2 || seed === 28) expect(withScreens(full.building)).toBeGreaterThan(0)
    await agree(withComfortProfile(compileDeclaration(full, await summerAt(full)), profile))
  })
  it.each(both)('a heat pump for a heated floor, and an element in the tank of another, %s', async profile => {
    const house = exampleFloorPv()
    await agree(withComfortProfile(compile(house, teachingClimate(siteOf(house))), profile))
  })
  it.each(both)('a gas boiler that also makes the hot water, %s', async profile => {
    const house = exampleCombi()
    await agree(withComfortProfile(compile(house, teachingClimate(siteOf(house))), profile))
  })
  it.each(both)('an electric heater without a tank, %s', async profile => {
    const house = instantHouse(exampleHouse('electric'))
    await agree(withComfortProfile(compile(house, teachingClimate(siteOf(house))), profile))
  })
  it.each(['published', 'hypotheses:slow-storage', 'closest'])('a house that stores heat over the year, %s', async profile => {
    const full = randomFull(8), { dh } = full.installation.house
    dh.inertia = { ...dh.inertia, annual: { type: 0, capacityPerArea: 6000 }, annualExchangeAreaRatio: 1 }
    const published = compileDeclaration(full, await summerAt(full)), study = withComfortProfile(published, profile), fast = await loadFast()
    if (profile !== 'published') expect(Math.abs(fast.dh(study).dh - fast.dh(published).dh)).toBeGreaterThan(1)
    await agree(study)
  })
  // One word can stand for two rules.
  const words = new Set(Object.entries(officialDifferences).filter(([id]) => supportedDh[id] === 'engine').map(([, { words: { dh } }]) => dh))
  for (const word of words) it(`${word} by itself`, async () => {
    // House 3 has a unit that blows air in and draws it out. The engine has another name for the rule about it.
    const full = randomFull(['blown-air', 'frost'].includes(word) ? 3 : 8, undefined, word.startsWith('blind') ? 'blinds' : ''), study = withComfortProfile(compileDeclaration(full, await summerAt(full)), 'hypotheses:' + word)
    expect(rulesOfDh(preparedDh(study))).toEqual(Object.keys(officialDifferences).filter(id => officialDifferences[id].words.dh === word).map(nameInEngine))
    await agree(study)
  })
})

it('knows every rule of the register for the DH', () => {
  for (const [id, { closest }] of Object.entries(officialDifferences)) if (closest.includes('dh')) expect(supportedDh).toHaveProperty(id)
})

describe('a refusal of the DH', () => {
  // An electric element that heats less than half of the tank.
  const element = { kind: 'INTEGRATED_TANK_JOULE_BACKUP', generatorId: 'element', identicalGenerators: 1, nominalPowerW: 1500, zone: 3, sensorZone: 3, relativeHeight: 0.5, programming: 'PERMANENT',
    hysteresis: { status: 'SOURCE_DEFAULT_2K' }, heatedFraction: { status: 'ENTERED', fraction: 0.4 }, source: 'test', basis: 'REFERENCE_EQUIPMENT' }
  const plain = kind => {
    const { building: { zones: [zone], ...rest }, declarations } = preparedDh(example(kind))
    return globalThis.structuredClone({ building: { ...rest, zones: [{ ...zone }] }, declarations: { ...declarations } })
  }
  it.each([
    ['FANS', 'electric', d => { d.comfortEnhancement = { kind: 'RESIDENTIAL_CEILING_FAN' } }],
    ['OPENING', 'electric', d => { d.bayOpenings = { ...d.bayOpenings, hygienicWindowAeration: 'DECLARED' } }],
    ['VENTILATION', 'electric', d => { d.system = { kind: 'BALANCED' } }],
    ['EQUIPMENT', 'electric', d => { delete d.directJouleTank }],
    ['EQUIPMENT', 'air-air', d => {
      const { tank } = d.thermodynamicWaterHeater
      d.thermodynamicWaterHeater = { ...d.thermodynamicWaterHeater, backup: element, tank: { ...tank, kind: 'THERMODYNAMIC_WATER_HEATER_TANK_WITH_INTEGRATED_JOULE', productionType: 1, backup: element } }
    }],
    ['EQUIPMENT', 'air-water', d => { d.sharedHp = { ...d.sharedHp, heatingBackup: {} } }],
    ['EQUIPMENT', 'electric', d => { d.pelletHeatingInstallation = {} }],
    ['EQUIPMENT', 'electric', d => { d.manualLogHeatingInstallation = {} }],
    ['SITE_WIND', 'electric', d => { d.windExposure = 'exposed' }],
    ['UNKNOWN_FIELD', 'electric', d => { d.somethingNew = {} }]
  ])('%s, %s', (code, kind, change) => {
    const copy = plain(kind)
    expect(numbersOfDh(copy).length).toBeGreaterThan(100)
    change(copy.declarations)
    expect(() => numbersOfDh(copy)).toThrow(expect.objectContaining({ name: 'Refused', code }))
  })
  it('RULE, for a profile that nobody told it about', () => {
    expect(() => rulesOfDh({ declarations: { comfortProfile: 'unheard-of' } })).toThrow(expect.objectContaining({ code: 'RULE' }))
  })
})

describe('the entry libthbce2020/fast', () => {
  it('gives the DH of the report', async () => {
    const study = example('air-water'), report = await simulate(study, { indicators: ['dh'] })
    const found = (await loadFast()).dh(study)
    expect(Object.keys(found)).toEqual(['dh'])
    expect(found.dh).toBeCloseTo(report.dh.value, 5)
  })
  it('takes the other name of a site with ordinary wind', async () => {
    const published = example('air-air'), full = globalThis.structuredClone(declaration(published)), fast = await loadFast()
    full.installation.house.dh.windExposure = { kind: 'SOURCE_NORMAL_SCREENING' }
    expect(fast.dh(compileDeclaration(full, published.climate))).toEqual(fast.dh(published))
  })
  it('says that the tank of a heat pump stays cold', async () => {
    const full = globalThis.structuredClone(declaration(example('air-air')))
    full.installation.components.find(({ kind }) => kind === 'THERMODYNAMIC_WATER_HEATER').system.generator.ecs.performance.absorbedPowerPivotW = 60
    const study = compileDeclaration(full, teachingClimate(siteOf(full))), fast = await loadFast()
    expect(fast.dh(study)).toMatchObject({ coldTank: true })
    expect(fast.cep(study)).toMatchObject({ coldTank: true })
    await agree(study)
  })
  it('knows the combined house', async () => {
    const combined = JSON.parse(readFileSync(new URL('../examples/combined-house.json', import.meta.url), 'utf8'))
    await agree(compileShape(combined, teachingClimate(siteOf(combined))))
  })
  it('refuses with a code and words', async () => {
    const study = example('electric')
    preparedDh(study).building.envelope.pointThermalBridges.push({})
    const answer = (await loadFast()).dh(study)
    expect(answer.refused).toBe('POINT_BRIDGE')
    expect(answer.reason.length).toBeGreaterThan(10)
  })
})
