// AMB-110 to AMB-115: one air-to-air heat pump in the living room and electric heaters in the other rooms (Annexe III §8.2.3, pages 530 to 532).
import { beforeAll, describe, expect, it } from 'vitest'
import {
  compile, compileDeclaration, compileShape, declaration, declareShape, exampleAirUnit, exampleFloorCooling, exampleHouse, HouseInputError, simulate, siteOf, teachingClimate
} from '../dist/index.js'
import { airUnitCapacityAtBase, resolveAirUnitWithHeaters, shareAirUnitHeating } from '../dist/method/core/thermal-model/air-unit-with-heaters.js'
import { prepareAirUnitHeaters } from '../dist/method/simulation/air-unit-heaters-hour.js'

const source = 'test'
const without = (value, ...keys) => Object.fromEntries(Object.entries(value).filter(([key]) => !keys.includes(key)))
const copy = value => globalThis.structuredClone(value)
const house = change => {
  const input = exampleAirUnit()
  change?.(input.installation, input)
  return input
}
const compiled = input => compile(input, teachingClimate(siteOf(input)))
const emitterOf = study => declaration(study).installation.components[0].emitter
const sharesOf = input => resolveAirUnitWithHeaters(emitterOf(compiled(input))).shares
const refusal = action => {
  try { action() } catch (error) {
    expect(error).toBeInstanceOf(HouseInputError)
    return error.issues
  }
  throw new Error('This declaration was accepted.')
}
const paths = issues => issues.map(({ path }) => path)
const floor = (level, partAM2, partBM2, bathroomsM2, outOfReachM2) => ({ level, partAM2, partBM2, bathroomsM2, outOfReachM2 })
const total = (rows, of) => rows.reduce((sum, row) => sum + of(row), 0)

/** 157 m² on two storeys: 80 m² below with the living room and its kitchen, 77 m² of bedrooms above, and a bathroom on each floor. */
const familyRooms = () => ({ unitLevel: 'GROUND', partANeedAtBaseW: 1400, source,
  floors: [floor('GROUND', 52, 8, 5, 15), floor('UPPER', 0, 40, 7, 30)] })
function familyInstallation (installation) {
  const { partB, bathrooms } = installation.electricHeaters
  return { ...installation, rooms: familyRooms(),
    electricHeaters: { partB: { ...partB, nominalPowerW: 3000 }, bathrooms: { ...bathrooms, nominalPowerW: 1000 }, outOfReach: { ...copy(partB), nominalPowerW: 3000 } } }
}
/** Six main rooms and two bathrooms. */
function largerExtract ({ ventilation }) {
  Object.assign(ventilation.wetRoomInventory, { numberOfMainRooms: 6, numberOfBathroomsWithoutWc: 2 })
  Object.assign(ventilation.extract, { baseFlowM3PerHour: 135, peakFlowM3PerHour: 135 })
}
/** The same house as a compact rectangle of 10 × 9 m. */
function family () {
  const input = exampleAirUnit(), junction = { psiValue: 0.2, sfC: 0.008, sfE: 0.008, source }
  Object.assign(input.geometry, { widthM: 10, depthM: 9, storeys: 2, shabM2: 157, mainRooms: 6, intermediateFloor: { thicknessM: 0.3 },
    levels: [{ interiorHeightM: 2.5 }, { interiorHeightM: 2.5 }] })
  delete input.geometry.heightM
  Object.assign(input.envelope, { intermediateFloorJunction: junction })
  Object.assign(input.inertia, { levelBasis: 'WORST_LEVEL' })
  input.installation = familyInstallation(input.installation)
  largerExtract(input)
  return input
}
/** The same house as a described shape. */
function described () {
  const input = exampleAirUnit(), { envelope } = input, wallM = 0.35
  largerExtract(input)
  const junction = (psiValue, sf) => ({ psiValue, sfC: sf, sfE: sf, source })
  const opening = (id, sideId, startM, widthM) => ({ id, sideId, typeId: 'clear', startM, sillM: 0.5, widthM, heightM: 1.25 })
  return { ...without(input, 'geometry', 'limits'), installation: familyInstallation(input.installation),
    shape: { outline: [[0, 0], [10.7, 0], [10.7, 9.7], [0, 9.7]].map(([xM, yM]) => ({ xM, yM })),
      sides: ['south', 'east', 'north', 'west'].map(id => ({ id, beyond: 'OUTSIDE' })), rotationClockwiseDegrees: 0, wallThicknessM: wallM, source,
      roof: { kind: 'FLAT' }, intermediateFloorM: 0.3,
      garage: { sideId: 'east', startM: 1, widthM: 3.5, depthM: 6, heightM: 2.3, outerM2: 15.5 * 2.3 + 21 },
      levels: [
        { heightM: 2.5, habitableM2: 80, mainRooms: 2, openings: [opening('a', 'south', 1, 6), opening('b', 'west', 2, 3)] },
        { heightM: 2.5, habitableM2: 77, mainRooms: 4, openings: [opening('c', 'south', 1, 6), opening('d', 'west', 2, 3)] }] },
    envelope: { ...Object.fromEntries(['wall', 'roof', 'slab', 'windowTypes'].map(key => [key, envelope[key]])),
      garage: { aueInsulation: 'NON_INSULATED', uvUe: 3, source },
      junctions: { wallRoof: junction(0.18, 0.005), wallFloor: junction(0.12, 0.003), outsideCorner: junction(0.08, 0.002), insideCorner: junction(0.1, 0.004),
        intermediateFloor: junction(0.2, 0.008), garageEdge: junction(0.15, 0.004) } } }
}

describe('the shares and the emission', () => {
  it('follows the areas and the zone (page 532)', () => {
    // H2b: 0.45 of part B. Part A 35, part B 35, bathroom 6 of 76 m².
    const shares = sharesOf(house())
    expect(shares.unit).toBeCloseTo((35 + 0.45 * 35) / 76, 12)
    expect(shares.partB).toBeCloseTo(0.55 * 35 / 76, 12)
    expect(shares.bathrooms).toBeCloseTo(6 / 76, 12)
    expect(shares.outOfReach).toBe(0)
  })

  it('weighs the emission of each emitter by its share (Eqs. 796 to 800)', () => {
    const emitter = copy(emitterOf(compiled(house())))
    emitter.unit.temporalControl = { status: 'CERTIFIED', variationK: 0.6 }
    emitter.heaters.partB.temporalControl = { status: 'CERTIFIED', variationK: 0.2 }
    // The bathroom keeps the default of Table 87 with a total stop, 1.8 K. Table 85: air 0.95, a radiant panel on a wall 0.70.
    // Table 82 below 4 m: B2 0 K, B3 0.2 K.
    const unit = 50.75 / 76, partB = 19.25 / 76, bathrooms = 6 / 76
    const { equivalent } = resolveAirUnitWithHeaters(emitter)
    expect(equivalent.convectiveFraction).toBeCloseTo(unit * 0.95 + (partB + bathrooms) * 0.7, 12)
    expect(equivalent.spatialVariation).toBeCloseTo((partB + bathrooms) * 0.2, 12)
    expect(equivalent.temporalVariation).toBeCloseTo(unit * 0.6 + partB * 0.2 + bathrooms * 1.8, 12)
  })

  it('calculates the power of the unit at the base temperature of the site', () => {
    const { reach } = emitterOf(compiled(house())), generator = declaration(compiled(house())).installation.components[0].generator
    // Department 18: -6 °C at sea level, less 0.5 K at 120 m. Default performance: 1600 W × 2.8 = 4480 W at 7 °C.
    // Between -7 and 2 °C the performance rises from 0.50 to 0.80 of that at 7 °C, and the absorbed power from 0.86 to 0.95.
    expect(reach.exteriorBaseTemperatureC).toBe(-6.5)
    const step = 0.5 / 9
    expect(reach.unitCapacityW).toBeCloseTo(4480 * (0.5 + 0.3 * step) * (0.86 + 0.09 * step), 6)
    expect(airUnitCapacityAtBase(generator, 7)).toBeCloseTo(4480, 9)
  })

  it('heats its own room only below 1.3 times the need of part A (page 531)', () => {
    const { unitCapacityW } = emitterOf(compiled(house())).reach
    const at = need => sharesOf(house(i => { i.rooms.partANeedAtBaseW = need }))
    expect(at(unitCapacityW / 1.3001).unit).toBeCloseTo(50.75 / 76, 12)
    const small = at(unitCapacityW / 1.2999)
    expect(small.unit).toBeCloseTo(35 / 76, 12)
    expect(small.partB).toBeCloseTo(35 / 76, 12)
  })

  it('lets each heater carry its own shortfall (Eq. 1014)', () => {
    const emitter = copy(emitterOf(compiled(house())))
    emitter.heaters.bathrooms.generator.nominalPower = 60
    const heaters = prepareAirUnitHeaters(emitter)
    const hour = (endHour, freshRequest, previous) => heaters.advance({ endHour, freshRequest, authorized: true }, previous)
    // 760 Wh: 60 for the bathroom and 192.5 for part B. Then 1520 Wh: 120 and 385.
    const first = hour(1, 760, heaters.start(undefined, 0)), second = hour(2, 1520, first.next)
    expect(first.ledger.bathrooms.remaining).toBeCloseTo(0, 9)
    expect(second.ledger.bathrooms).toMatchObject({ supplied: 60, remaining: expect.closeTo(60, 9) })
    expect(second.ledger.partB).toMatchObject({ supplied: expect.closeTo(385, 9), remaining: 0 })
    const third = hour(3, 0, second.next)
    expect(third.ledger.bathrooms.supplied).toBeCloseTo(60, 9)
    expect(third.ledger.partB.supplied).toBe(0)
  })

  it('divides a need without a remainder', () => {
    const parts = Object.values(shareAirUnitHeating(sharesOf(family()), 1000))
    expect(parts.reduce((sum, part) => sum + part, 0)).toBeCloseTo(1000, 9)
  })
})

describe('a year', () => {
  let rows, annual
  beforeAll(async () => {
    const report = await simulate(compiled(house()), { indicators: ['finalEnergy'], hours: 'all' })
    rows = report.hours.energy
    annual = report.finalEnergy.detail.annual
  }, 60000)

  it('adds the heat of the emitters up to the need of the group in every hour', () => {
    for (const { airUnit, electricHeaters, services: { heating }, electricityWh } of rows) {
      const all = [airUnit, ...Object.values(electricHeaters)]
      for (const key of ['freshWh', 'suppliedWh', 'remainingWh']) expect(total(all, row => row[key])).toBeCloseTo(heating[key], 6)
      expect(total(all, row => row.consumedWh)).toBeCloseTo(electricityWh.heating, 6)
      expect(airUnit.freshWh).toBeCloseTo(heating.freshWh * 50.75 / 76, 6)
    }
  })

  it('reports the electricity of the unit and of each heater apart', () => {
    const { airToAirHeatPump, electricHeaters } = annual
    expect(airToAirHeatPump.consumed).toBeCloseTo(total(rows, row => row.airUnit.consumedWh), 3)
    for (const part of ['partB', 'bathrooms']) {
      expect(electricHeaters[part].consumed).toBeCloseTo(total(rows, row => row.electricHeaters[part].consumedWh), 3)
      // An electric heater gives the heat that it draws.
      expect(electricHeaters[part].consumed).toBe(electricHeaters[part].supplied)
    }
    expect(airToAirHeatPump.consumed + electricHeaters.partB.consumed + electricHeaters.bathrooms.consumed).toBeCloseTo(annual.electricity.consumed.heating, 3)
    expect(airToAirHeatPump.consumed).toBeLessThan(airToAirHeatPump.supplied)
  })
})

it('is the house whose unit serves every room when there is only part A', async () => {
  const alone = house(i => {
    i.rooms.floors = [floor('GROUND', 76, 0, 0, 0)]
    i.electricHeaters = {}
  })
  const plain = exampleAirUnit()
  delete plain.installation.rooms
  delete plain.installation.electricHeaters
  plain.installation.emitter.servedAreasM2 = [76]
  const figures = async input => {
    const report = await simulate(compiled(input))
    return ['bbio', 'dh', 'cep'].map(key => report[key].value)
  }
  expect(declaration(compiled(alone)).installation).toEqual(declaration(compiled(plain)).installation)
  expect(await figures(alone)).toEqual(await figures(plain))
}, 60000)

describe('a house of two storeys', () => {
  it('heats 157 m² with rooms out of reach', async () => {
    // Part A 52, part B 48: exactly 100 m². Bathrooms 12 and 45 m² out of reach.
    const shares = sharesOf(family())
    expect(shares.unit).toBeCloseTo((52 + 0.45 * 48) / 157, 12)
    expect(shares.partB).toBeCloseTo(0.55 * 48 / 157, 12)
    expect(shares.bathrooms).toBeCloseTo(12 / 157, 12)
    expect(shares.outOfReach).toBeCloseTo(45 / 157, 12)
    const report = await simulate(compiled(family()))
    for (const key of ['bbio', 'dh', 'cep']) expect(report[key].value, JSON.stringify(report[key])).toBeGreaterThan(0)
  }, 60000)

  it('combines with a garage, a heat pump water heater, extract ventilation and a ceiling fan in a described shape', async () => {
    const input = described()
    input.scenario.actualEquipment.ceilingFans = 'CEILING_FAN'
    input.ceilingFan = { count: 1, mounting: 'CEILING_FIXED', period: 'DAY', control: 'MANUAL', maxFlow: 12000, maxPower: 40,
      flowStatus: 'CERTIFIED', powerStatus: 'CERTIFIED', source, basis: 'REFERENCE_EQUIPMENT',
      servedRoom: { kind: 'ENCLOSED_LIVING_ROOM', activity: 'DAY', id: 'living', area: 52, ceilingHeight: 2.5, source } }
    const climate = teachingClimate(siteOf(input)), target = declareShape(input, climate)
    expect(target.building.envelope.walls.some(({ bufferSpaceId }) => bufferSpaceId)).toBe(true)
    expect(input.ventilation.kind).toBe('FIXED_SINGLE_FLOW')
    expect(resolveAirUnitWithHeaters(target.installation.components[0].emitter).shares.unit).toBeCloseTo((52 + 0.45 * 48) / 157, 12)
    const report = await simulate(compileShape(input, climate))
    for (const key of ['bbio', 'dh', 'cep']) expect(report[key].value, JSON.stringify(report[key])).toBeGreaterThan(0)
  }, 60000)

  it('can stand beside a separate cooler of the whole house, which draws its own electricity', async () => {
    const cooled = exampleFloorCooling(), input = house((installation, { scenario }) => {
      installation.cooling = cooled.installation.cooling
      scenario.actualEquipment.cooling = cooled.scenario.actualEquipment.cooling
    })
    const electricity = async item => (await simulate(compiled(item), { indicators: ['finalEnergy'] })).finalEnergy.detail.annual.electricity.consumed
    expect((await electricity(house())).cooling).toBe(0)
    expect((await electricity(input)).cooling).toBeGreaterThan(0)
  }, 60000)

  it('refuses rooms that do not match a storey of the shape', () => {
    const input = described()
    input.installation.rooms.floors = [floor('GROUND', 52, 8, 5, 16), floor('UPPER', 0, 40, 7, 29)]
    expect(paths(refusal(() => declareShape(input, teachingClimate(siteOf(input)))))).toContain('installation.rooms.floors[0]')
  })

  it('heats no room below the unit', () => {
    const input = family()
    Object.assign(input.installation.rooms, { unitLevel: 'UPPER', floors: [floor('GROUND', 0, 30, 5, 45), floor('UPPER', 52, 18, 7, 0)] })
    expect(paths(refusal(() => compiled(input)))).toEqual(['installation.rooms.floors[0].partBM2'])
    input.installation.rooms.floors[0] = floor('GROUND', 0, 0, 5, 75)
    expect(sharesOf(input).unit).toBeCloseTo((52 + 0.45 * 18) / 157, 12)
  })

  it('stops at 100 m² of parts A and B', () => {
    const input = family()
    input.installation.rooms.floors[1] = floor('UPPER', 0, 41, 7, 29)
    const [reason, ...others] = refusal(() => compiled(input))
    expect([paths([reason]), others]).toEqual([['installation.rooms.floors'], []])
    expect(reason.message).toMatch(/101 m².*100 m²/)
  })
})

describe('refuses, with a path', () => {
  it.each([
    ['rooms that do not add up', i => { i.rooms.floors[0].partBM2 = 30 }, 'installation.rooms.floors'],
    ['a negative area', i => { i.rooms.floors[0].bathroomsM2 = -6 }, 'installation.rooms.floors[0].bathroomsM2'],
    ['a missing area', i => { delete i.rooms.floors[0].outOfReachM2 }, 'installation.rooms.floors[0].outOfReachM2'],
    ['no part A', i => { i.rooms.floors = [floor('GROUND', 0, 70, 6, 0)] }, 'installation.rooms.floors[0].partAM2'],
    ['more than the footprint', i => { i.rooms.floors[0].partBM2 = 60 }, 'installation.rooms.floors[0]'],
    ['an upper floor in a house of one storey', i => { i.rooms.unitLevel = 'UPPER' }, 'installation.rooms.unitLevel'],
    ['a second floor that is not there', i => { i.rooms.floors.push(floor('UPPER', 0, 0, 0, 0)) }, 'installation.rooms.floors'],
    ['no need of part A', i => { delete i.rooms.partANeedAtBaseW }, 'installation.rooms.partANeedAtBaseW'],
    ['a share', i => { i.rooms.unitShare = 0.7 }, 'installation.rooms.unitShare'],
    ['bedrooms without a heater', i => { delete i.electricHeaters.partB }, 'installation.electricHeaters.partB'],
    ['a heater without rooms', i => { i.electricHeaters.outOfReach = copy(i.electricHeaters.partB) }, 'installation.electricHeaters.outOfReach'],
    ['a heater without power', i => { i.electricHeaters.bathrooms.nominalPowerW = 0 }, 'installation.electricHeaters.bathrooms.nominalPowerW'],
    ['a heated floor', i => { Object.assign(i.electricHeaters.bathrooms, { convectionCategory: 'FLOOR_OR_LOW_TEMPERATURE_RADIANT', spatialClass: 'A' }) },
      'installation.electricHeaters.bathrooms'],
    ['rooms without heaters', i => { delete i.electricHeaters }, 'installation.electricHeaters'],
    ['heaters without rooms', i => { delete i.rooms }, 'installation.rooms'],
    ['the area of the unit a second time', i => { i.emitter.servedAreasM2 = [76] }, 'installation.emitter.servedAreasM2'],
    ['two machines', i => { i.heatPump.identicalMachines = 2 }, 'installation.heatPump.identicalMachines'],
    ['a reversible machine', i => { i.heatPump.cooling = exampleHouse('air-air').installation.heatPump.cooling }, 'installation.heatPump.cooling']
  ])('%s', (_, change, path) => {
    expect(paths(refusal(() => compiled(house(change))))).toContain(path)
  })

  it('an expanded declaration that does not match its machine', async () => {
    const input = house(), climate = teachingClimate(siteOf(input)), target = copy(declaration(compile(input, climate)))
    target.installation.components[0].emitter.reach.unitCapacityW = 5000
    const { cep } = await simulate(compileDeclaration(target, climate), { indicators: ['cep'] })
    expect(cep.value).toBeUndefined()
    expect(JSON.stringify(cep)).toContain('installation.components[0].emitter')
  })
})
