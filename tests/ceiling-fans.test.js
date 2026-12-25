// Ceiling fans in several rooms (Annexe III §8.32, AMB-106).
import { describe, expect, it } from 'vitest'
import {
  compile, compileDeclaration, compileShape, declaration, exampleAttic, exampleCombi, exampleDrawing, exampleFloorCet, exampleFloorCooling, exampleGasWater, exampleHouse, exampleLogs, examplePitched,
  exampleShading, exampleVariableFlow, simulate, siteOf, teachingClimate, tryCompile
} from '../dist/index.js'
import { refusal as unavailable } from '../examples/studio/equipment.ts'
import { declare, defaults } from '../examples/studio/model.ts'
import { scenarioTime } from '../dist/method/core/calendar/conventional-calendar.js'
import { prepareDhCeilingFanEnsemble } from '../dist/method/core/thermal-model/dh-ceiling-fan-ensemble.js'

const source = 'invented', kelvin = celsius => celsius + 273.15

describe('an hour with fans in several rooms', () => {
  // A house of 100 m² and 250 m³. Certified fans of 6,000 m³/h and 50 W, which move 3,600 m³/h with 30 W at the intermediate speed (60 %).
  // At 28 °C and a setpoint of 26 °C somebody who is there chooses that speed (Table 258). The room has one temperature, so the exponents of Eq. 1659 are zero:
  // the effect of a type is 1.8322 ln(v) + 3.0498, with v = 0.0032 × fans × flow / (volume × share).
  const type = (fanTypeId, period, count, areas, maxFlow = 6000) => ({
    kind: 'RESIDENTIAL_CEILING_FAN', fanTypeId, groupId: 'group', count, mounting: 'CEILING_FIXED', usage: 'INDIVIDUAL_HOUSE', period, control: 'MANUAL',
    servedRooms: areas.map((area, i) => ({ id: `${fanTypeId}-${i}`, groupId: 'group', activity: period, area, ceilingHeight: 2.5 })),
    maxFlow, maxPower: 50, flowStatus: 'CERTIFIED', powerStatus: 'CERTIFIED', declaration: { source, roomSource: source, basis: 'REFERENCE_EQUIPMENT' }
  })
  const prepare = types => prepareDhCeilingFanEnsemble({
    kind: 'RESIDENTIAL_DAY_NIGHT_FAN_ENSEMBLE', ensembleId: 'fans', groupId: 'group', usage: 'INDIVIDUAL_HOUSE',
    ownership: { kind: 'DISJOINT_ENCLOSED_ROOMS_DISTINCT_TYPES', source }, types
  }, { groupId: 'group', area: 100, volume: 250, airConditioned: false })
  function run (types, hour) {
    const endHour = 1 + Array.from({ length: 24 }, (_, i) => i).find(i => scenarioTime(i).hourOfDay === hour), temperature = kelvin(28)
    return prepare(types).evaluate({
      groupId: 'group', endHour, legalHour: hour, adaptivePeriod: true, zoneOccupied: true, occupiedCoolingSetpoint: kelvin(26), rawComfortLimit: kelvin(26),
      previousState: { ensembleId: 'fans', groupId: 'group', endHour: endHour - 1,
        types: types.map(({ fanTypeId }) => ({ fanTypeId, groupId: 'group', endHour: endHour - 1, setting: 'OFF' })) },
      previousEndpoint: { groupId: 'group', endHour: endHour - 1, operativeTemperature: temperature, airTemperature: temperature, radiantTemperature: temperature }
    })
  }
  const living = type('living', 'DAY', 1, [30])

  it.each([
    // One fan serves 15 of the 30 m²: v = 0.3072 m/s, 0.887334 °C, × 0.15 / 0.6.
    ['by day', 15, [living, type('bedroom', 'NIGHT', 3, [12, 10, 9])], 0.221834, 30],
    // Three fans serve 31 m²: v = 0.445935 m/s, 1.570150 °C, × 0.31 / 0.4.
    ['by night', 23, [living, type('bedroom', 'NIGHT', 3, [12, 10, 9])], 1.216866, 90],
    // Two in 22 m²: v = 0.418909, 1.455600 °C, × 0.22. One of 5,000 m³/h in 9 m²: v = 0.426667, 1.489220 °C, × 0.09. The sum / 0.4.
    ['by night, with another model in one bedroom', 23, [living, type('bedroom', 'NIGHT', 2, [12, 10]), type('small', 'NIGHT', 1, [9], 5000)], 1.135655, 90],
    // The limit of 15 m² per fan is on the total of the type: 29 of 30 m², not 15 + 9. v = 0.317793, 0.949449 °C, × 0.29 / 0.4.
    ['by night, in a large and a small bedroom', 23, [type('bedroom', 'NIGHT', 2, [20, 9])], 0.688350, 60]
  ])('adds up the rooms %s', (_, hour, types, effect, power) => {
    const found = run(types, hour)
    expect(found.comfortCorrection).toBeCloseTo(effect, 5)
    expect([found.power, found.electricity, found.recoveredForNextHour]).toEqual([power, power, power].map(value => expect.closeTo(value, 9)))
  })
})

const product = {
  mounting: 'CEILING_FIXED', control: 'MANUAL', maxFlow: 9000, maxPower: 30, flowStatus: 'DECLARED', powerStatus: 'JUSTIFIED', source, basis: 'REFERENCE_EQUIPMENT'
}
const room = (kind, id, area) => ({ kind, activity: kind === 'ENCLOSED_BEDROOM' ? 'NIGHT' : 'DAY', id, area, ceilingHeight: 2.5, source })
const bedrooms = (...areas) => areas.map((area, i) => room('ENCLOSED_BEDROOM', `bedroom-${i + 1}`, area))
const single = { ...product, count: 1, period: 'DAY', servedRoom: room('ENCLOSED_LIVING_ROOM', 'living', 30) }
const day = { ...single, fanTypeId: 'living' }
const night = (servedRooms, patch = {}) => ({ ...product, fanTypeId: 'bedroom', period: 'NIGHT', count: servedRooms.length, servedRooms, ...patch })
const ensemble = fans => ({ ceilingFanEnsemble: {
  kind: 'SEPARATE_DAY_NIGHT_ROOMS', ensembleId: 'fans', ownership: { kind: 'DISJOINT_ENCLOSED_ROOMS_DISTINCT_TYPES', source }, ...fans } })
const three = ensemble({ day, night: night(bedrooms(11, 9, 8)) })
function withFans (house, fans) {
  if (house.scenario?.kind === 'REFERENCE_EQUIPMENT') house.scenario.actualEquipment.ceilingFans = 'CEILING_FAN'
  return { ...house, ...fans }
}
const climateOf = house => teachingClimate(siteOf(house))
function refusal (house) {
  const result = tryCompile(house, climateOf(house))
  return result.status === 'compiled' ? undefined : result.issues[0]
}
/** The electric house with a heat pump water heater of its own. */
function waterHeater () {
  const house = exampleHouse('electric'), other = exampleHouse('air-air')
  house.installation.domesticHotWater = other.installation.domesticHotWater
  house.scenario.actualEquipment.domesticHotWater = 'HEAT_PUMP_STORAGE'
  return house
}

describe('the houses that admit fans in several rooms', () => {
  it.each(Object.entries({
    electric: () => exampleHouse('electric'), 'electric with a heat pump water heater': waterHeater, 'air-air': () => exampleHouse('air-air'), 'air-water': () => exampleHouse('air-water'),
    gas: () => exampleHouse('gas'), 'double-flow': () => exampleHouse('double-flow'), attic: exampleAttic, combi: exampleCombi, drawing: exampleDrawing,
    'gas water': exampleGasWater, pitched: examplePitched, shading: exampleShading, 'variable flow': exampleVariableFlow
  }))('%s, like a single fan', (_, house) => {
    expect([{ ceilingFan: single }, three].map(fans => refusal(withFans(house(), fans)))).toEqual([undefined, undefined])
  })

  it.each(Object.entries({
    pellet: () => exampleHouse('pellet'), logs: exampleLogs, 'floor cooling': exampleFloorCooling, 'heating-only floor': exampleFloorCet
  }))('not %s, where a single fan is refused too', (_, house) => {
    for (const fans of [{ ceilingFan: single }, three]) expect(refusal(withFans(house(), fans))).toBeDefined()
  })

  it('every combination of equipment like a single fan', { timeout: 120000 }, () => {
    let admitted = 0
    for (const heat of ['pump', 'floor', 'air', 'gas', 'pellet', 'logs', 'panels'])
      for (const water of ['same', 'heat-pump', 'tank', 'gas', 'heat-pump-only'])
        for (const vent of ['hygro', 'fixed', 'recovery'])
          for (const cooling of [false, true]) {
            const inputs = { ...defaults, heat, water, vent, cooling }
            if (unavailable(inputs)) continue
            const [one, several] = [{ ceilingFan: single }, three].map(fans => refusal(withFans(declare(inputs), fans)))
            expect(several === undefined, JSON.stringify({ heat, water, vent, cooling })).toBe(one === undefined)
            if (several === undefined) admitted++
          }
    expect(admitted).toBeGreaterThan(40)
  })
})

it('reads a saved declaration with one type for the day and one for the night', () => {
  const house = withFans(exampleHouse('electric'), ensemble({ day, night: { ...product, fanTypeId: 'bedroom', period: 'NIGHT', count: 1, servedRoom: bedrooms(11)[0] } }))
  const climate = climateOf(house), current = JSON.parse(JSON.stringify(declaration(compile(house, climate))))
  // As version 0.7 wrote it.
  const saved = JSON.parse(JSON.stringify(current).replace(/\.fan\.types\[(\d)\](\.servedRooms\[0\])?/g, (_, i, room) => '.fan.' + ['day', 'night'][i] + (room ? '.servedRoom' : '')))
  const { fan } = saved.installation.components.find(({ kind }) => kind === 'CEILING_FAN_ENSEMBLE')
  const [first, second] = fan.types.map(({ servedRooms: [servedRoom], ...type }) => ({ ...type, servedRoom }))
  delete fan.types
  Object.assign(fan, { day: first, night: second })
  expect(JSON.parse(JSON.stringify(declaration(compileDeclaration(saved, climate))))).toEqual(current)
})

describe('the rules for several rooms', () => {
  const rooms = bedrooms(11, 9, 8)
  it.each([
    // The conventional house has 76 m²: the bedrooms with fans must stay below 30.4 m², and the day rooms below 45.6 m².
    ['bedrooms of 40 % and more', { night: night(bedrooms(11, 10, 9.5)) }, '.night', /p\. 997/],
    ['day rooms of 60 % and more', { day: { ...day, count: 4, servedRoom: { ...day.servedRoom, area: 46 } } }, '.day', /p\. 997/],
    ['one bedroom twice', { night: night([rooms[1], rooms[2], rooms[1]]) }, '.night', /p\. 989/],
    ['two models in one bedroom', { night: [night(rooms), night([rooms[1]], { fanTypeId: 'other' })] }, '.night[1]', /p\. 989/],
    ['one model in two entries', { night: [night([rooms[0]]), night([rooms[1]])] }, '.night[1].fanTypeId', /p\. 989/],
    ['fewer fans than rooms', { night: night(rooms, { count: 2 }) }, '.night.count', /every room/],
    ['one room and a list', { night: night(rooms, { servedRoom: rooms[0] }) }, '.night.servedRooms', /never both/],
    ['a bedroom by day', { day: { ...day, servedRoom: rooms[0] } }, '.day.servedRoom.kind', /ENCLOSED_DAY_ROOM/],
    ['no fan at all', {}, '', /for the day, for the night or for both/]
  ])('refuse %s', (_, fans, path, message) => {
    const issue = refusal(withFans(exampleHouse('electric'), ensemble(fans)))
    expect(issue.path).toBe('ceilingFanEnsemble' + path)
    expect(issue.message).toMatch(message)
  })

  it('refuse the two ways to declare fans together', () => {
    expect(refusal(withFans(exampleHouse('electric'), { ceilingFan: single, ...three })).path).toBe('ceilingFan')
  })

  it('accept bedrooms just below 40 %, with one bedroom left without a fan', () => {
    expect(refusal(withFans(exampleHouse('electric'), ensemble({ night: night(bedrooms(11, 10, 9.3)) })))).toBeUndefined()
  })
})

describe('a year with fans in several rooms', () => {
  const year = async study => {
    const { bbio, dh, cep } = await simulate(study)
    return [bbio.value, dh.value, cep.value]
  }

  it('gives an ensemble of one living room the results of the single fan', async () => {
    const [one, same] = await Promise.all([{ ceilingFan: single }, ensemble({ day })].map(fans => {
      const house = withFans(waterHeater(), fans)
      return year(compile(house, climateOf(house)))
    }))
    expect(same).toEqual(one)
  }, 60000)

  it('calculates two storeys with a garage, a heat pump water heater and six fans', async () => {
    const junction = (psiValue, sf) => ({ psiValue, sfC: sf, sfE: sf, source })
    const window = (id, sideId, startM) => ({ id, sideId, typeId: 'clear', startM, sillM: 0.9, widthM: 1.4, heightM: 1.2 })
    const storey = habitableM2 => ({ heightM: 2.5, habitableM2, mainRooms: 3 })
    const house = waterHeater(), { wall, roof, slab, windowTypes } = house.envelope
    delete house.geometry
    delete house.limits
    house.ventilation.wetRoomInventory.numberOfMainRooms = 6
    const shaped = {
      ...house,
      shape: {
        outline: [[0, 0], [10.7, 0], [10.7, 8.7], [0, 8.7]].map(([xM, yM]) => ({ xM, yM })), sides: ['south', 'east', 'north', 'west'].map(id => ({ id, beyond: 'OUTSIDE' })),
        rotationClockwiseDegrees: 0, wallThicknessM: 0.35, source, roof: { kind: 'FLAT' }, intermediateFloorM: 0.3,
        levels: [{ ...storey(76), openings: [window('a', 'south', 1), window('b', 'south', 6), window('c', 'west', 3)] },
          { ...storey(74), openings: [window('d', 'south', 1), window('e', 'south', 6), window('f', 'north', 3), window('g', 'east', 3)] }],
        garage: { sideId: 'east', startM: 1, widthM: 3.5, depthM: 6, heightM: 2.3, outerM2: 15.5 * 2.3 + 21 }
      },
      envelope: {
        wall, roof, slab, windowTypes, garage: { aueInsulation: 'NON_INSULATED', uvUe: 3, source },
        junctions: { wallRoof: junction(0.18, 0.005), wallFloor: junction(0.12, 0.003), outsideCorner: junction(0.08, 0.002), intermediateFloor: junction(0.2, 0.008), garageEdge: junction(0.15, 0.004) }
      }
    }
    // Four of the bedrooms have a fan, and so have the living room and a study. The bedrooms cover 48 of 150 m², below 40 %.
    const fans = ensemble({
      day: { ...product, fanTypeId: 'day', period: 'DAY', count: 2, servedRooms: [room('ENCLOSED_LIVING_ROOM', 'living', 40), room('ENCLOSED_DAY_ROOM', 'study', 10)] },
      night: night(bedrooms(14, 12, 11, 11))
    })
    const climate = climateOf(shaped)
    const [none, six] = await Promise.all([shaped, withFans(JSON.parse(JSON.stringify(shaped)), fans)].map(input => year(compileShape(input, climate))))
    expect(six[0]).toBe(none[0])
    expect(six[1]).toBeLessThan(none[1])
    expect(six[2]).toBeGreaterThan(0)
  }, 60000)
})
