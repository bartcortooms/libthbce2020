// AMB-114: an indoor unit in every main room and electric heaters in the bathrooms only (Annexe III §8.2.3, pages 531 and 532).
import { beforeAll, describe, expect, it } from 'vitest'
import { compile, compileDeclaration, declaration, exampleAirUnit, exampleHouse, HouseInputError, simulate, siteOf, teachingClimate } from '../dist/index.js'
import { resolveAirUnitWithHeaters } from '../dist/method/core/thermal-model/air-unit-with-heaters.js'

const copy = value => globalThis.structuredClone(value)
const floor = (level, unitsM2, bathroomsM2) => ({ level, unitsM2, bathroomsM2 })
/** 76 m²: a living room of 35 m² and bedrooms of 20 and 15 m² with a unit each, and a bathroom of 6 m² with a heater. */
function house (change) {
  const input = exampleAirUnit(), { installation, scenario } = input
  installation.rooms = { floors: [floor('GROUND', [35, 20, 15], 6)], source: 'test' }
  installation.electricHeaters = { bathrooms: installation.electricHeaters.bathrooms }
  installation.heatPump.cooling = copy(exampleHouse('air-air').installation.heatPump.cooling)
  scenario.actualEquipment.cooling = 'REVERSIBLE_AIR_TO_AIR_HP_COOLING'
  change?.(installation, input)
  return input
}
const heatingOnly = (installation, { scenario }) => {
  delete installation.heatPump.cooling
  scenario.actualEquipment.cooling = 'NONE'
}
const compiled = input => compile(input, teachingClimate(siteOf(input)))
const machineOf = input => declaration(compiled(input)).installation.components[0]
const refusal = action => {
  try { action() } catch (error) {
    expect(error).toBeInstanceOf(HouseInputError)
    return error.issues.map(({ path }) => path)
  }
  throw new Error('This declaration was accepted.')
}
const total = (rows, of) => rows.reduce((sum, row) => sum + of(row), 0)

describe('the emission', () => {
  it('takes the share of each emitter from its area alone', () => {
    const emitter = copy(machineOf(house()).emitter)
    emitter.unit.temporalControl = { status: 'CERTIFIED', variationK: 0.6 }
    emitter.heaters.bathrooms.temporalControl = { status: 'CERTIFIED', variationK: 0.2 }
    const { shares, equivalent } = resolveAirUnitWithHeaters(emitter)
    expect(shares).toEqual({ reachesPartB: false, unit: 70 / 76, partB: 0, bathrooms: 6 / 76, outOfReach: 0 })
    // Eqs. 797 and 798. Table 85: air 0.95, a radiant panel on a wall 0.70. Table 82 below 4 m: B2 0 K, B3 0.2 K.
    expect(equivalent.convectiveFraction).toBeCloseTo((70 * 0.95 + 6 * 0.7) / 76, 12)
    expect(equivalent.spatialVariation).toBeCloseTo(6 * 0.2 / 76, 12)
    expect(equivalent.temporalVariation).toBeCloseTo((70 * 0.6 + 6 * 0.2) / 76, 12)
  })

  it('is the same in every climate zone, for a machine of any size', () => {
    const small = house(({ heatPump }) => { heatPump.heating.performance.absorbedPowerPivotW = 200 })
    expect(resolveAirUnitWithHeaters(machineOf(small).emitter).shares.unit).toBe(70 / 76)
  })

  it('cools through the same units', () => {
    const { kind, emitter, cooling } = machineOf(house())
    expect(kind).toBe('REVERSIBLE_AIR_TO_AIR_HEAT_PUMP')
    expect(cooling.emitter.servedAreasM2).toEqual([35, 20, 15])
    expect(emitter).toMatchObject({ kind: 'NON_DUCTED_AIR_UNITS_AND_BATHROOM_HEATERS', servedAreasM2: [35, 20, 15], bathroomsM2: 6 })
  })
})

describe('a year', () => {
  let rows, annual, whole
  beforeAll(async () => {
    const run = async input => simulate(compiled(input), { hours: 'all' })
    const report = await run(house())
    for (const key of ['bbio', 'dh', 'cep', 'cepNr']) expect(report[key].status, JSON.stringify(report[key]).slice(0, 500)).toBe('computed')
    rows = report.hours.energy
    annual = report.finalEnergy.detail.annual
    // The same house whose units serve the bathroom too.
    whole = (await run(house(installation => {
      delete installation.rooms
      delete installation.electricHeaters
      installation.emitter.servedAreasM2 = [35, 20, 21]
    }))).finalEnergy.detail.annual
  }, 90000)

  it('asks the units and the heater for their shares, and each keeps its own shortfall (Eqs. 810 and 1014)', () => {
    let owed = { unit: 0, heater: 0 }
    for (const { airUnit, electricHeaters: { bathrooms }, services: { heating }, electricityWh } of rows) {
      expect(airUnit.freshWh).toBeCloseTo(heating.freshWh * 70 / 76, 6)
      expect(bathrooms.freshWh).toBeCloseTo(heating.freshWh * 6 / 76, 6)
      expect(airUnit.requestedWh).toBeCloseTo(airUnit.freshWh + owed.unit, 6)
      expect(bathrooms.requestedWh).toBeCloseTo(bathrooms.freshWh + owed.heater, 6)
      expect(airUnit.consumedWh + bathrooms.consumedWh).toBeCloseTo(electricityWh.heating, 6)
      owed = { unit: airUnit.remainingWh, heater: bathrooms.remainingWh }
    }
    expect(total(rows, row => row.services.heating.freshWh)).toBeGreaterThan(0)
  })

  it('cools the whole home, as Eq. 797 divides by the sum of the shares', () => {
    // One cooling emitter with an effective share of one in both houses. Only the state that the heating leaves differs.
    expect(annual.electricity.consumed.cooling).toBeGreaterThan(0)
    expect(annual.electricity.consumed.cooling / whole.electricity.consumed.cooling).toBeCloseTo(1, 3)
  })

  it('gives the electricity of the heater beside that of the machine', () => {
    const { bathrooms } = annual.electricHeaters
    expect(bathrooms.consumed).toBe(bathrooms.supplied)
    expect(annual.airToAirHeatPump.consumed + bathrooms.consumed).toBeCloseTo(annual.electricity.consumed.heating, 3)
    expect(annual.electricity.consumed.heating).toBeGreaterThan(whole.electricity.consumed.heating)
  })
})

it('works for units that only heat, and for several machines', async () => {
  const input = house((installation, whole) => {
    heatingOnly(installation, whole)
    installation.heatPump.identicalMachines = 3
  })
  expect(machineOf(input)).toMatchObject({ kind: 'AIR_TO_AIR_HEAT_PUMP', generator: { identicalMachines: 3 } })
  const { dh, cep } = await simulate(compiled(input), { indicators: ['dh', 'cep'] })
  expect([dh.status, cep.status]).toEqual(['computed', 'computed'])
}, 60000)

describe('refuses, with a path', () => {
  it.each([
    ['rooms without a unit', i => { i.rooms.floors[0].unitsM2 = [35, 20] }, 'installation.rooms.floors'],
    ['no bathroom', i => { i.rooms.floors[0] = floor('GROUND', [35, 20, 21], 0) }, 'installation.rooms.floors'],
    ['a unit without rooms', i => { i.rooms.floors[0].unitsM2 = [35, 20, 15, 0] }, 'installation.rooms.floors[0].unitsM2[3]'],
    ['rooms that have a heater too', i => { i.electricHeaters.partB = copy(i.electricHeaters.bathrooms) }, 'installation.electricHeaters.partB'],
    ['a part B beside the units', i => { i.rooms.floors[0].partBM2 = 10 }, 'installation.rooms.floors[0].unitsM2'],
    ['a bathroom without a heater', i => { i.electricHeaters = {} }, 'installation.electricHeaters.bathrooms'],
    ['a storey that is not there', i => { i.rooms.floors.push(floor('UPPER', [], 0)) }, 'installation.rooms.floors']
  ])('%s', (_, change, path) => {
    expect(refusal(() => compiled(house(change)))).toContain(path)
  })

  it('more than 100 m² for one unit', () => {
    const large = house((_, { geometry }) => { geometry.widthM = 16 })
    large.geometry.shabM2 = large.geometry.widthM * large.geometry.depthM
    large.installation.rooms.floors[0] = floor('GROUND', [101, large.geometry.shabM2 - 107], 6)
    expect(refusal(() => compiled(large))).toContain('installation.rooms.floors[0].unitsM2[0]')
  })

  it('an expanded declaration whose cooling serves other rooms', async () => {
    const input = house(), climate = teachingClimate(siteOf(input)), target = copy(declaration(compile(input, climate)))
    target.installation.components[0].cooling.emitter.servedAreasM2 = [35, 20, 21]
    const { cep } = await simulate(compileDeclaration(target, climate), { indicators: ['cep'] })
    expect(cep.value).toBeUndefined()
    expect(JSON.stringify(cep)).toContain('cooling.emitter.servedAreasM2')
  })
})
