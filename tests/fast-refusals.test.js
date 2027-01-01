// The library is the reference, so the fast calculation (docs/fast.md) has no answer for a study that the library refuses.
// Every declaration here is compiled without a word: the library finds the fault when it calculates.
import { beforeAll, describe, expect, it } from 'vitest'
import { bioclimaticDeclaration, compile, compileBioclimatic, compileDeclaration, declaration, exampleCombi, exampleFloorCooling, exampleHouse, simulate, simulateBuildings, siteOf, teachingClimate } from '../dist/index.js'
import { loadFast } from '../fast/index.js'
import { climateOf } from '../fast/bridge/test/compare.js'
import { randomEnergy } from '../fast/bridge/test/compare-cep.js'
import { yearsAt } from '../fast/bridge/test/compare-dh.js'
import { randomHouse } from '../fast/bridge/test/random-house.js'
import { boilerIn, flatsOf, loopFor, named, onWood, pipesFor } from './flats-fixture.js'

const exampleOf = (kind, edit = () => {}) => { const house = exampleHouse(kind); edit(house); return globalThis.structuredClone(declaration(compile(house, teachingClimate(siteOf(house))))) }
const component = ({ installation: { components } }, name) => components.find(({ kind }) => kind === name)
let fast
beforeAll(async () => { fast = await loadFast() })

describe('a study that the library refuses with its figures', () => {
  it.each([
    ['balanced ventilation without the density of the air that it blew in before the first hour', 'double-flow', ['dh', 'cep'],
      study => { for (const seed of study.installation.house.dh.numericalStartupSeeds) delete seed.previousSupplyDensity }],
    // The bridge stumbles over this one before it asks.
    ['no inertia for the DH', 'electric', ['dh', 'cep'], study => { delete study.installation.house.dh.inertia }],
    // The library sees this one only when the year is over.
    ['a thermal bridge that leads nowhere for the ratio of the bridges', 'electric', ['bbio'], study => { study.building.envelope.linearThermalBridges[0].ratioPsiBoundary = { kind: 'NOWHERE' } }],
    ['a year of the energy that begins with windows of another house', 'electric', ['cep'], study => { study.installation.house.thc.initialCheckpoint.state.openingStates[0].bayId = 'elsewhere' }],
    ['heat of the tank before the year that the tank cannot have given', 'electric', ['cep'], study => { study.installation.house.thc.initialCheckpoint.state.recoveredWaterHeat.convective += 1 }]
  ])('%s', async (_, kind, refused, change) => {
    const input = exampleOf(kind)
    change(input)
    const study = compileDeclaration(input, teachingClimate(siteOf(input)))
    expect(study.preflight).toMatchObject({ bbio: { status: 'ready' }, dh: { status: 'ready' }, thc: { status: 'ready' } })
    for (const key of ['bbio', 'dh', 'cep']) {
      const { value } = (await simulate(study, { indicators: [key] }))[key]
      expect(value === undefined, key).toBe(refused.includes(key))
      const found = fast[key](study)
      if (refused.includes(key)) expect(found, key).toMatchObject({ refused: 'LIBRARY', reason: expect.stringMatching(/^the library itself does not calculate this study: ./) })
      else expect(found[key], key).toBeCloseTo(value, 2)
    }
  }, 60000)
  it('a Bbio with a clock for the shutters that is not one', async () => {
    const { house } = randomHouse(0, bioclimaticDeclaration(compile(exampleHouse('electric'), teachingClimate(siteOf(exampleHouse('electric'))))))
    const climate = await climateOf(house), calculate = fast.bbio(compileBioclimatic(house, climate))
    expect(calculate.bbio).toBeGreaterThan(0)
    house.building.envelope.windows.find(({ gpmDaySchedule }) => gpmDaySchedule).gpmDaySchedule.winter.startHour = 0.5
    const study = compileBioclimatic(house, climate)
    expect((await simulate(study, { indicators: ['bbio'] })).bbio.value).toBeUndefined()
    expect(fast.bbio(study)).toMatchObject({ refused: 'LIBRARY', reason: expect.stringContaining('clock') })
  }, 60000)
  it('a living area without its source, by which a Cep is divided, though it leaves the DH alone', async () => {
    const input = exampleOf('electric')
    input.building.regulatoryReferenceSurface.provenance.sourceField = ''
    const study = compileDeclaration(input, teachingClimate(siteOf(input))), { cep, dh } = await simulate(study, { indicators: ['dh', 'cep'] })
    expect(cep).toMatchObject({ status: 'unsupported', reasons: [{ code: 'CEP_INPUT_MISMATCH' }] })
    expect(fast.cep(study)).toMatchObject({ refused: 'LIBRARY', reason: expect.stringContaining('sourceField') })
    expect(fast.dh(study).dh).toBeCloseTo(dh.value, 1)
  }, 60000)
  it('keeps its own code where the fast calculation does not know the equipment', () => {
    const input = exampleOf('electric')
    component(input, 'DIRECT_JOULE_HEATING').somethingNew = 1
    expect(['LIBRARY', undefined]).not.toContain(fast.dh(compileDeclaration(input, teachingClimate(siteOf(input)))).refused)
  })
})

it('a house that a small flow asks for water above 100 °C goes on in both (AMB-419)', async () => {
  // It comes back at 37.5 °C. With 60 litres an hour and 1.16 Wh for a litre and a degree, 5 kW needs water that leaves 72 K warmer.
  const input = exampleOf('air-water', ({ initial }) => { initial.thC.massC = 19 }), { hydraulic } = component(input, 'SHARED_AIR_WATER_HEAT_PUMP')
  Object.assign(hydraulic, { flowControl: 'CONSTANT_CONTINUOUS', nominalFlowM3PerHour: 0.06 })
  const study = compileDeclaration(input, teachingClimate(siteOf(input)))
  for (const key of ['dh', 'cep']) {
    const found = fast[key](study)
    expect(found[key]).toBeCloseTo((await simulate(study, { indicators: [key] }))[key].value, 5)
    expect(found.extremeWaterHours).toBeGreaterThan(0)
  }
}, 60000)

it('two blocks of flats on one wood boiler have their Cep and their wood in place behind such hours', async () => {
  const climate = teachingClimate(siteOf(exampleHouse('air-water'))), combi = declaration(compile(exampleCombi(), climate))
  const blocks = homes => [2, 3].map((count, b) => {
    const study = flatsOf(combi, count), { installation, hotWater } = boilerIn(study)
    installation.homes = homes ?? count
    installation.unheatedBufferFactor = 0.7
    installation.generator.location = 'UNHEATED'
    if (homes) [installation.hydraulic.intergroup, hotWater.declaration.primaryNetwork] = [pipesFor(homes), loopFor(homes)]
    Object.assign(installation.hydraulic, { flowControl: 'CONSTANT_CONTINUOUS', nominalFlowM3PerHour: 0.07 })
    return compileDeclaration(named(onWood(study), b), climate)
  })
  const [alone] = blocks(), found = fast.cep(alone), { cep } = await simulate(alone, { indicators: ['cep'] })
  expect(found.extremeWaterHours).toBeGreaterThan(0)
  expect(found.cep).toBeCloseTo(cep.value, 4)
  expect(found.bought.hotWaterWood).toBeCloseTo(cep.detail.regulatoryFinal.byCarrier.wood.importedByPost.ecs, 4)
  const both = blocks(5).map(study => [study]), { buildings } = await simulateBuildings(both)
  for (const [b, own] of fast.cepBuildings(both).buildings.entries()) {
    expect(own.zones[0].groups[0].extremeWaterHours).toBeGreaterThan(0)
    expect(own.cep).toBeCloseTo(buildings[b].cep.value, 4)
  }
}, 60000)

it('a house on which the library stops when the shutters open, because the windows lose more heat than Eq. 361 (p. 318) allows', async () => {
  // The limit is 9.1 W/K for a m² of window. The year begins with closed shutters.
  const input = randomEnergy(0)
  for (const window of input.building.envelope.windows) window.uValue = 12
  const study = compileDeclaration(input, await yearsAt(input))
  for (const key of ['bbio', 'dh', 'cep']) {
    expect(JSON.stringify((await simulate(study, { indicators: [key] }))[key])).toContain('Eq. 361 requires Hges <= Abaies·his')
    expect(fast[key](study)).toMatchObject({ refused: 'STOPPED', reason: expect.stringContaining('Eq. 361') })
  }
}, 60000)

it('a home with ceiling fans that is cooled beside its heat pump has the same Cep in both', async () => {
  const cooled = exampleFloorCooling(), source = 'invented'
  cooled.scenario.actualEquipment.ceilingFans = 'CEILING_FAN'
  cooled.ceilingFan = { mounting: 'CEILING_FIXED', control: 'MANUAL', maxFlow: 9000, maxPower: 30, flowStatus: 'DECLARED', powerStatus: 'JUSTIFIED', source, basis: 'REFERENCE_EQUIPMENT',
    count: 1, period: 'DAY', servedRoom: { kind: 'ENCLOSED_LIVING_ROOM', activity: 'DAY', id: 'living', area: 30, ceilingHeight: 2.5, source } }
  const study = compile(cooled, teachingClimate(siteOf(cooled))), { cep, dh } = await simulate(study, { indicators: ['dh', 'cep'] }), found = fast.cep(study)
  expect(found.cep).toBeCloseTo(cep.value, 3)
  expect(found.dh).toBeCloseTo(dh.value, 1)
}, 60000)
