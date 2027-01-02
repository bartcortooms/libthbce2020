// Ceiling fans in several rooms (Annexe III §8.32, AMB-106).
import { describe, expect, it } from 'vitest'
import {
  bbioProfileOf, closestToOfficialResults, compile, compileDeclaration, compileShape, declaration, exampleAttic, exampleCombi, exampleDrawing, exampleFloorCet, exampleFloorCooling, exampleGasWater, exampleHouse, exampleLogs, examplePitched,
  exampleShading, exampleShell, exampleVariableFlow, simulate, siteOf, teachingClimate, tryCompile, withComfortProfile
} from '../dist/index.js'
import { refusal as unavailable } from '../examples/studio/equipment.ts'
import { declare, defaults } from '../examples/studio/model.ts'
import { scenarioTime } from '../dist/method/core/calendar/conventional-calendar.js'
import { prepareDhCeilingFan } from '../dist/method/core/thermal-model/dh-ceiling-fan.js'
import { prepareDhCeilingFanEnsemble } from '../dist/method/core/thermal-model/dh-ceiling-fan-ensemble.js'
import { flatsOf, pumpIn } from './flats-fixture.js'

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
      groupId: 'group', endHour, legalHour: hour, inSeason: true, zoneOccupied: true, occupiedCoolingSetpoint: kelvin(26), rawComfortLimit: kelvin(26),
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

describe('a fan with a control of its own (AMB-400)', () => {
  const fan = (period, control) => prepareDhCeilingFan({ kind: 'RESIDENTIAL_CEILING_FAN', fanTypeId: 'fan', groupId: 'group', count: 1, mounting: 'CEILING_FIXED', usage: 'INDIVIDUAL_HOUSE', period,
    servedRooms: [{ id: 'room', groupId: 'group', activity: period, area: 15, ceilingHeight: 2.5 }], maxFlow: 6000, maxPower: 50, flowStatus: 'CERTIFIED', powerStatus: 'CERTIFIED', ...control
  }, { groupId: 'group', area: 100, volume: 250, airConditioned: false })
  /** The power, W, in each hour from `from` on. The room had these temperatures at the end of the hour before. */
  function powers (period, control, from, limit, temperatures) {
    const running = fan(period, control), first = Array.from({ length: 24 }, (_, i) => i).find(i => scenarioTime(i).hourOfDay === from)
    let previousState = { fanTypeId: 'fan', groupId: 'group', endHour: first, setting: 'OFF' }
    return temperatures.map((celsius, i) => {
      const endHour = first + 1 + i, temperature = kelvin(celsius)
      const found = running.evaluate({ groupId: 'group', endHour, legalHour: scenarioTime(endHour - 1).hourOfDay, inSeason: true, zoneOccupied: true, occupiedCoolingSetpoint: kelvin(26), rawComfortLimit: kelvin(limit), previousState,
        previousEndpoint: { groupId: 'group', endHour: endHour - 1, operativeTemperature: temperature, airTemperature: temperature, radiantTemperature: temperature } })
      previousState = found.state
      return Math.round(found.power * 1e6) / 1e6
    })
  }
  const thermostat = { control: 'THERMOSTAT', thresholds: { stopDrop: 0.5, maximumRise: 2, startRise: 1 } }
  const automatic = { control: 'FULLY_AUTOMATIC', thresholds: { stopDrop: 1, maximumRise: 3 }, absoluteTrigger: kelvin(24) }

  // Certified, 50 W: 30 W at the middle speed, which is 60 %, and 50 W at full speed.
  it('starts, speeds up and stops by a thermostat around the comfort limit (Eqs. 1647, 1649 and 1654)', () => {
    // Limit 27 °C: it starts at 28 °C, runs at full speed from 30 °C and stops below 27.5 °C. Between two limits it stays as it was.
    expect(powers('DAY', thermostat, 8, 27, [27.9, 28.1, 27.6, 27.4, 27.9, 29.9, 30.1, 28.1, 27.6, 27.4])).toEqual([0, 30, 30, 0, 0, 30, 50, 50, 50, 0])
    // Limit 26 °C, the setpoint: 27, 29 and 26.5 °C.
    expect(powers('DAY', thermostat, 8, 26, [26.9, 27.1, 26.6, 26.4, 26.9, 28.9, 29.1, 27.1, 26.6, 26.4])).toEqual([0, 30, 30, 0, 0, 30, 50, 50, 50, 0])
  })

  it('starts, speeds up and stops automatically around its own temperature, whatever the comfort limit (Eqs. 1650 and 1654)', () => {
    // The default of its third difference is 0 (p. 998): it starts at 24 °C, runs at full speed from 27 °C and stops below 23 °C.
    for (const limit of [26, 28]) expect(powers('DAY', automatic, 8, limit, [23.9, 24.1, 23.1, 22.9, 23.1, 26.9, 27.1, 24.1, 23.1, 22.9]), limit).toEqual([0, 30, 30, 0, 0, 30, 50, 50, 50, 0])
    // With 0.5 K more, all three rise by it.
    const later = { ...automatic, thresholds: { ...automatic.thresholds, startRise: 0.5 } }
    expect(powers('DAY', later, 8, 26, [24.4, 24.6, 23.6, 23.4, 27.4, 27.6])).toEqual([0, 30, 30, 0, 30, 50])
  })

  it('has one speed without differences: it runs at full speed as soon as it starts', () => {
    const plain = { control: 'THERMOSTAT', thresholds: { stopDrop: 0, maximumRise: 0, startRise: 0 } }
    expect(powers('DAY', plain, 8, 26, [25.9, 26.1, 25.9, 26.1])).toEqual([0, 50, 0, 50])
  })

  it('goes on working at night, never at full speed, where a fan worked by hand is left alone (p. 1000)', () => {
    // From 23 h to 4 h. By hand somebody starts it at 23 h, and nobody touches it after midnight.
    const night = [31.1, 31.1, 20, 31.1, 20, 20]
    expect(powers('NIGHT', { control: 'MANUAL' }, 23, 26, night)).toEqual([30, 30, 30, 30, 30, 30])
    expect(powers('NIGHT', thermostat, 23, 26, night)).toEqual([30, 30, 0, 30, 0, 0])
    expect(powers('NIGHT', automatic, 23, 26, night)).toEqual([30, 30, 0, 30, 0, 0])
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
    'gas water': exampleGasWater, 'floor cooling': exampleFloorCooling, pitched: examplePitched, shading: exampleShading, 'variable flow': exampleVariableFlow
  }))('%s, like a single fan', (_, house) => {
    expect([{ ceilingFan: single }, three].map(fans => refusal(withFans(house(), fans)))).toEqual([undefined, undefined])
  })

  it.each(Object.entries({
    pellet: () => exampleHouse('pellet'), logs: exampleLogs, 'heating-only floor': exampleFloorCet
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

describe('the settings of a control (AMB-400)', () => {
  const settings = { stopDrop: 0.5, maximumRise: 2, startRise: 0 }, two = { stopDrop: 0.5, maximumRise: 2 }
  const forms = [['the single fan', 'ceilingFan', control => ({ ceilingFan: { ...single, ...control } })],
    ['a type of an ensemble', 'ceilingFanEnsemble.night', control => ensemble({ day, night: night(bedrooms(11, 9), control) })]]
  describe.each(forms)('%s', (_, path, declared) => {
    it.each([
      ['a thermostat', { control: 'THERMOSTAT', thresholds: settings }],
      ['a fully automatic control', { control: 'FULLY_AUTOMATIC', thresholds: settings, absoluteTriggerC: 25 }],
      ['a fully automatic control with the default start', { control: 'FULLY_AUTOMATIC', thresholds: two, absoluteTriggerC: 25 }]
    ])('takes %s, also beside a boiler and a heat pump', (_, control) => {
      for (const kind of ['electric', 'gas', 'air-water', 'air-air']) expect(refusal(withFans(exampleHouse(kind), declared(control))), kind).toBeUndefined()
    })
    it.each([
      ['another control', { control: 'REMOTE' }, '.control', /FULLY_AUTOMATIC/],
      ['a thermostat without settings', { control: 'THERMOSTAT' }, '.thresholds', /no conventional values/],
      ['a thermostat without a start', { control: 'THERMOSTAT', thresholds: two }, '.thresholds.startRise', /Required/],
      ['a negative difference', { control: 'THERMOSTAT', thresholds: { ...settings, stopDrop: -1 } }, '.thresholds.stopDrop', /nonnegative/],
      ['a thermostat with a temperature of its own', { control: 'THERMOSTAT', thresholds: settings, absoluteTriggerC: 25 }, '.absoluteTriggerC', /Only a FULLY_AUTOMATIC/],
      ['an automatic control without its temperature', { control: 'FULLY_AUTOMATIC', thresholds: settings }, '.absoluteTriggerC', /no conventional value/],
      ['settings of a fan worked by hand', { thresholds: settings }, '.thresholds', /Table 258/]
    ])('refuses %s', (_, control, field, message) => {
      const issue = refusal(withFans(exampleHouse('electric'), declared(control)))
      expect(issue.path).toBe(path + field)
      expect(issue.message).toMatch(message)
    })
  })
  it('gives a full declaration the temperature in kelvin, and refuses one in °C', async () => {
    const house = withFans(exampleHouse('electric'), ensemble({ day: { ...day, control: 'FULLY_AUTOMATIC', thresholds: two, absoluteTriggerC: 25 } })), climate = climateOf(house)
    const full = JSON.parse(JSON.stringify(declaration(compile(house, climate)))), [type] = full.installation.components.find(({ kind }) => kind === 'CEILING_FAN_ENSEMBLE').fan.types
    expect(type).toMatchObject({ control: 'FULLY_AUTOMATIC', thresholds: two, absoluteTrigger: 298.15 })
    type.absoluteTrigger = 25
    const { dh } = await simulate(compileDeclaration(full, climate), { indicators: ['dh'] })
    expect(dh.status).toBe('unsupported')
    expect(dh.reasons[0].inputPaths).toEqual([expect.stringMatching(/types\[0\]\.absoluteTrigger$/)])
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

describe('the fans of flats (AMB-229)', () => {
  const climate = climateOf(exampleHouse('electric'))
  const fanIn = ({ installation }) => installation.components.find(({ kind }) => kind === 'CEILING_FAN_ENSEMBLE').fan
  /** `homes` flats like this house. Each has a fan in its living room, or two flats share three fans in their living rooms. */
  function flats (homes, kind = 'electric', change = () => {}) {
    const study = flatsOf(declaration(compile(withFans(exampleHouse(kind), ensemble({ day })), climate)), homes), fan = fanIn(study), [type] = fan.types, [living] = type.servedRooms
    fan.homes = homes
    type.count = homes
    type.servedRooms = Array.from({ length: homes }, (_, i) => ({ ...living, id: `living-${i}` }))
    change(fan, study)
    return compileDeclaration(study, climate)
  }
  const dhOf = async study => (await simulate(study, { indicators: ['dh'] })).dh.value

  it('gives three flats the DH and Cep of one', async () => {
    const bare = compileDeclaration(flatsOf(declaration(compile(exampleHouse('electric'), climate)), 3), climate)
    const [one, three, without] = await Promise.all([flats(1), flats(3), bare].map(study => simulate(study, { indicators: ['dh', 'cep'] })))
    expect([one.dh, one.cep, three.dh, three.cep].map(({ status }) => status)).toEqual(Array(4).fill('computed'))
    expect(three.dh.value).toBeCloseTo(one.dh.value, 6)
    expect(three.cep.value).toBeCloseTo(one.cep.value, 8)
    expect(three.dh.value).toBeLessThan(without.dh.value)
  }, 60000)

  it('calculates another number of fans than of flats, and a heat pump for all of them', async () => {
    const [two, three] = await Promise.all([2, 3].map(count => dhOf(flats(2, 'electric', ({ types: [type] }) => { type.count = count }))))
    expect(three).toBeLessThan(two)
    const shared = flats(3, 'air-water', (_, study) => {
      const pump = pumpIn(study)
      Object.assign(pump.system, { homes: 3, tanks: 3 })
      pump.system.heatPump.heating.identicalMachines = 3
      delete pump.start.thc.connected.storage
    })
    expect(await dhOf(shared)).toBeCloseTo(await dhOf(flats(1, 'air-water')), 3)
  }, 60000)

  it.each([
    ['another number of homes', fan => { fan.homes = 2 }, /This zone has 3 homes/],
    ['no number of homes', fan => { delete fan.homes }, /number of flats/],
    ['the usage of a house', fan => { fan.usage = fan.types[0].usage = 'INDIVIDUAL_HOUSE'; delete fan.homes; fan.types[0].count = fan.types[0].servedRooms.length = 1 }, /usage/],
    // Table 257: living rooms with fans must stay below 54 % of a flat, where a house has 60 %.
    ['rooms of 55 % of the area', (fan, study) => { for (const room of fan.types[0].servedRooms) room.area = 0.55 * study.building.zones[0].groups[0].area / 3; fan.types[0].count = 12 }, /p\. 997/]
  ])('refuses %s', async (_, change, message) => {
    const { dh, cep } = await simulate(flats(3, 'electric', change), { indicators: ['dh', 'cep'] })
    for (const found of [dh, cep]) {
      expect(found.status).toBe('unsupported')
      expect(found.reasons[0].message).toMatch(message)
    }
  })
})

describe('the closest calculation to official results', () => {
  const run = study => simulate(study, { indicators: ['bbio', 'dh'], hours: 'all' })
  const prepared = input => compile(input, climateOf(input))

  it('starts fans at the same temperature after hot days, and names every rule', async () => {
    const input = withFans(exampleHouse('electric'), { ceilingFan: single }), study = prepared(input)
    const windowsOnly = withComfortProfile(study, 'hypotheses:opaque-sun+bridge-sun+windows')
    const [before, closest] = await Promise.all([windowsOnly, closestToOfficialResults(study)].map(run))
    expect(closest.dh.detail.calculationBasis.rules.map(rule => rule.id)).toEqual(
      ['OPAQUE_WINTER_FACTOR', 'WINDOW_FACTORS_BY_SEASON', 'WINDOWS_ON_RETURN', 'NO_HORIZON_ON_WALLS', 'SHUTTER_DAY_ENDS_AT_21_UTC', 'BRIDGE_HORIZONTAL_SUN', 'DOUBLE_FLOW_AIR_MASS', 'AIR_DENSITY_WITHOUT_HUMIDITY', 'AIR_BETWEEN_STOREYS', 'ROOF_LEAK_AT_ZONE_HEIGHT', 'CROSSING_AS_ENTERED', 'ROOM_DAYLIGHT_DIVIDED_TWICE', 'MEETING_ROOM_AT_500_LUX', 'BLIND_KEEPS_U_VALUE', 'BLIND_AS_IN_BBIO', 'ASSUMED_SHUTTER_LIMITS', 'EVAPORATION_AS_PRINTED', 'EXCHANGER_WITHOUT_BYPASS_STAYS_ON', 'DUCTS_LEAK_IN_EXTRA_VENTILATION', 'EXCHANGER_RUNS_IN_FROST', 'WINDOWS_AT_SETPOINT', 'WINDOWS_FOLLOW_NIGHT', 'WINDOWS_IN_HEATING_SEASON', 'HOUSE_HEIGHT_AS_ENTERED', 'WINDOWS_TO_UNHEATED_SPACES', 'WIND_SECTOR_LIMIT', 'ROOF_WINDOWS_IN_WIND_SECTORS', 'LAMPS_WARM_NEXT_HOUR', 'SEASON_AT_8_UTC', 'NO_ASSUMED_HOT_WATER', 'SLOW_STORAGE_STANDS_STILL', 'FANS_AT_SETPOINT', 'HOT_WATER_AT_FULL_LOAD', 'BOILER_HEAT_BY_SERVICE', 'BOILER_EFFICIENCY_IN_USE'])
    expect(closest.bbio.detail.comparison.rules.map(rule => rule.id)).toEqual(['WINDOWS_ALL_YEAR', 'WINDOWS_ON_RETURN', 'NO_HORIZON_ON_WALLS', 'BRIDGE_HORIZONTAL_SUN', 'AIR_DENSITY_WITHOUT_HUMIDITY', 'AIR_BETWEEN_STOREYS', 'ROOF_LEAK_AT_ZONE_HEIGHT', 'CROSSING_AS_ENTERED', 'ROOF_BY_SLOPE', 'ROOM_DAYLIGHT_DIVIDED_TWICE', 'MEETING_ROOM_AT_500_LUX', 'BLIND_KEEPS_U_VALUE', 'ASSUMED_SHUTTER_LIMITS', 'COOLING_START_THRESHOLD', 'HEATING_START_SUM', 'HOUSE_HEIGHT_AS_ENTERED', 'WINDOWS_TO_UNHEATED_SPACES', 'WIND_SECTOR_LIMIT', 'ROOF_WINDOWS_IN_WIND_SECTORS', 'LAMPS_WARM_NEXT_HOUR', 'WINDOWS_WITH_BOTH_SEASONS', 'SEASON_AT_8_UTC'])
    // Eq. 1646 with a setpoint of 26 °C: a fan that was off starts at 27 °C, and with the published rule 1 °C above the limit of the day.
    const on = report => report.hours.comfort.map(hour => hour.correctedComfortC > hour.rawComfortC + 1e-6)
    const starts = report => on(report).filter((now, i, all) => now && !all[i - 1])
    expect(starts(closest).length).toBeGreaterThan(starts(before).length)
    expect(closest.dh.value).toBeLessThan(before.dh.value)
  }, 60000)

  // Somebody else found the thermostat in hourly results, issues 442 and 455. An automatic control has a start of its own in both rules.
  it.each([
    ['a thermostat', { control: 'THERMOSTAT', thresholds: { stopDrop: 0.5, maximumRise: 1.5, startRise: 0 } }, (raw, closest) => closest ? 26 : raw],
    ['a fully automatic control', { control: 'FULLY_AUTOMATIC', thresholds: { stopDrop: 0.5, maximumRise: 1.5 }, absoluteTriggerC: 27 }, () => 27]
  ])('runs the fan of the living room by %s in every hour of DH', async (_, control, startAt) => {
    const study = prepared(withFans(exampleHouse('electric'), { ceilingFan: { ...single, ...control } }))
    const reports = await Promise.all(['published', 'hypotheses:fans'].map(profile => run(withComfortProfile(study, profile))))
    reports.forEach(({ hours: { comfort } }, closest) => {
      // 30 W × 1.1 for a justified power, and 60 % of it at the middle speed.
      let power = 0
      const seen = new Set()
      comfort.forEach((hour, i) => {
        if (i === 0) return
        const before = comfort[i - 1].end.operativeC, start = startAt(hour.rawComfortC, closest === 1)
        if (!hour.adaptiveComfortPeriod || !hour.occupied || hour.legalHour > 22 || hour.legalHour <= 6 || before < start - 0.5) power = 0
        else if (before >= start + 1.5) power = 33
        else if (before >= start) power = Math.max(power, 19.8)
        seen.add(power)
        expect(hour.fan.electricityWh, `hour ${i}`).toBeCloseTo(power, 9)
      })
      expect([...seen].toSorted((a, b) => a - b)).toEqual([0, 19.8, 33])
    })
    const [published, closest] = reports.map(({ dh }) => dh.value)
    if (control.control === 'THERMOSTAT') expect(closest).toBeLessThan(published)
    else expect(closest).toBe(published)
  }, 60000)

  it('changes nothing for a house without fans beside the rules for sun, air, windows, lamps and seasons', async () => {
    const study = prepared(exampleHouse('electric'))
    const [before, closest] = await Promise.all([withComfortProfile(study, 'hypotheses:opaque-sun+bridge-sun+air-density+windows+window-sun+lamps-next-hour+season-hour'), closestToOfficialResults(study)]
      .map(each => simulate(each, { indicators: ['dh'] })))
    expect(closest.dh.value).toBe(before.dh.value)
  }, 60000)

  it('changes the Bbio alone where there is no equipment', async () => {
    const report = await simulate(closestToOfficialResults(prepared(exampleShell())), { indicators: ['bbio'] })
    expect(bbioProfileOf(report)).toBe('closest')
    expect(report.bbio.detail.comparison.rules.map(({ id }) => id)).toEqual(['WINDOWS_ALL_YEAR', 'WINDOWS_ON_RETURN', 'NO_HORIZON_ON_WALLS', 'BRIDGE_HORIZONTAL_SUN', 'AIR_DENSITY_WITHOUT_HUMIDITY', 'AIR_BETWEEN_STOREYS', 'ROOF_LEAK_AT_ZONE_HEIGHT', 'CROSSING_AS_ENTERED', 'ROOF_BY_SLOPE', 'ROOM_DAYLIGHT_DIVIDED_TWICE', 'MEETING_ROOM_AT_500_LUX', 'BLIND_KEEPS_U_VALUE', 'ASSUMED_SHUTTER_LIMITS', 'COOLING_START_THRESHOLD', 'HEATING_START_SUM', 'HOUSE_HEIGHT_AS_ENTERED', 'WINDOWS_TO_UNHEATED_SPACES', 'WIND_SECTOR_LIMIT', 'ROOF_WINDOWS_IN_WIND_SECTORS', 'LAMPS_WARM_NEXT_HOUR', 'WINDOWS_WITH_BOTH_SEASONS', 'SEASON_AT_8_UTC'])
  })
})
