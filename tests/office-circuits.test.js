// AMB-422 to AMB-425: machines on outdoor air behind several circuits of offices, with fan coils, a floor and electric heaters. The offices and the machines are invented, and the sums are made by hand from the text.
import { describe, expect, it } from 'vitest'
import { resolveDhSingleHeatingEmitter, resolveEmittersOfParts } from '../dist/method/core/thermal-model/dh-heating-emission.js'
import { emittersOfCircuits, prepareCircuitsForRooms } from '../dist/method/simulation/office-circuits.js'
import { prepareWarmCircuits } from '../dist/method/simulation/office-heat-network.js'
import { prepareMachineForRooms } from '../dist/method/simulation/office-one-machine.js'
import { heatedFloor, heating as oneMachine } from './office-with-one-machine.js'

const control = { status: 'SOURCE_DEFAULT', shutoff: 'TOTAL_SHUTOFF' }, compressor = { kind: 'ON_OFF', emitterTypology: 3 }, limits = { selector: 'NONE' }
const machine = { identicalMachines: 2, idleRatio: { status: 'CERTIFIED', ratio: 0.01 }, compressor, limits, performance: { kind: 'DECLARED_COP', declaredCopPivot: 3.5, absorbedPowerPivotW: 4000, nominalHeatingPowerAt7W: 14000 } }
const cooling = { restart: 'CLOCK_WITH_ROOM_CONTROL', machine: { nominalCoolingPowerW: 12000, performance: { kind: 'DECLARED_EER', declaredEerPivot: 3, absorbedPowerPivotW: 4000 }, compressor, limits } }
const warmWater = { flowControl: 'CONSTANT_CONTINUOUS', temperatureControl: { kind: 'CONSTANT_DEPARTURE', designDepartureC: 50 }, pumpControl: 'CONSTANT_SPEED', designDropK: 10, nominalFlowM3PerHour: 0.5, pumpPowerW: 40 }
const coldWater = { flowControl: 'CONSTANT_CONTINUOUS', temperatureControl: { kind: 'CONSTANT_DEPARTURE', departureC: 7 }, nominalDifferenceK: -5, nominalFlowM3PerHour: 1, residualFlowM3PerHour: 0, pumpControl: 'CONSTANT_SPEED', pumpPowerW: 60, heatedLengthM: 0, heatedLinearUWattsPerMK: 0, unheatedLengthM: 0, unheatedLinearUWattsPerMK: 0 }
const fans = { control: 'BY_HAND', highSpeedW: 80, middleSpeedW: 40, lowSpeedW: 10, highSpeedM3PerHour: 900, middleSpeedM3PerHour: 600, lowSpeedM3PerHour: 300 }
const fanCoil = { kind: 'FAN_COIL', ceilingBand: 'BELOW_4', fans, heating: { servedAreaRatio: 0.6, spatialClass: 'B2', temporalControl: control, circuit: warmWater }, cooling: { servedAreaRatio: 0.5, temporalControl: control, circuit: coldWater } }
const floor = { kind: 'HEATED_FLOOR', servedAreaRatio: 0.3, ceilingBand: 'BELOW_4', temporalControl: control, backLossFraction: 0.1, circuit: { ...warmWater, temperatureControl: { kind: 'CONSTANT_DEPARTURE', designDepartureC: 35 }, designDropK: 5, pumpPowerW: 0, pumpControl: 'NO_PUMP' } }
const electric = { kind: 'ELECTRIC', servedAreaRatio: 0.1, nominalPowerW: 1000, convectionCategory: 'WALL_RADIANT', spatialClass: 'B3', ceilingBand: 'BELOW_4', temporalControl: control }
const heating = { kind: 'AIR_TO_WATER_CIRCUITS', restart: 'FIXED_CLOCK', machine, cooling, emitters: [fanCoil, floor, electric] }
const prepare = (changes = {}) => prepareCircuitsForRooms({ ...heating, ...changes }, { id: 'offices', area: 200 }, { departmentCode: '75', altitude: 50 })
const winter = { endHour: 1, askedWh: 6000, airUnitWh: 0, airUnitColdWh: 0, authorized: true, restarting: false, arriving: false, airDensity: 1.2, outdoorC: 5, indoorC: 20, hotWaterTime: 0, cooling: { askedWh: 0, authorized: false } }
const summer = { ...winter, askedWh: 0, authorized: false, outdoorC: 30, indoorC: 26, cooling: { askedWh: 4000, authorized: true } }

describe('emitters side by side', () => {
  it('weigh by their part of the floor, and a floor that loses heat gets more', () => {
    const mix = resolveEmittersOfParts(emittersOfCircuits(heating)), alone = emittersOfCircuits(heating).emitters.map(({ emitter }) => resolveDhSingleHeatingEmitter(emitter))
    // Tableau 85: 0.95, 0.5 and the share of a radiant heater.
    expect(mix.equivalent.convectiveFraction).toBeCloseTo(0.6 * alone[0].convectiveFraction + 0.3 * 0.5 + 0.1 * alone[2].convectiveFraction, 12)
    expect(mix.equivalent.temporalVariation).toBeCloseTo(1.8, 12)
    // For 1 Wh in the rooms: 0.6 + 0.3/0.9 + 0.1 = 1.0333 Wh asked.
    expect(1 / (1 - mix.equivalent.backLossFraction)).toBeCloseTo(0.6 + 0.3 / 0.9 + 0.1, 12)
    expect(mix.ofRequest[1]).toBeCloseTo(0.3 / 0.9 / (0.6 + 0.3 / 0.9 + 0.1), 12)
  })
  it('count as shares of their sum', () => {
    const half = heating.emitters.map(emitter => emitter.kind === 'FAN_COIL' ? { ...emitter, heating: { ...emitter.heating, servedAreaRatio: 0.3 } } : { ...emitter, servedAreaRatio: emitter.servedAreaRatio / 2 })
    expect(resolveEmittersOfParts(emittersOfCircuits({ emitters: half })).shares.map(share => share.toFixed(12))).toEqual(['0.600000000000', '0.300000000000', '0.100000000000'])
  })
})

describe('an hour of the machines behind several circuits', () => {
  it('takes the power at rest of the cooling mode with the rule for official results (AMB-318)', () => {
    // Two machines at rest: 1 % of 4000 W in heating, or an entered 3 % of 4000 W in cooling.
    const own = { ...cooling, machine: { ...cooling.machine, idleRatio: { status: 'CERTIFIED', ratio: 0.03 } } }, still = { ...coldWater, pumpPowerW: 0, pumpControl: 'NO_PUMP' }
    const emitters = [{ ...fanCoil, cooling: { ...fanCoil.cooling, circuit: still } }], at = standby => prepareCircuitsForRooms({ ...heating, cooling: own, emitters }, { id: 'offices', area: 200 }, { departmentCode: '75', altitude: 50 }, { standby })
    expect([undefined, 'OWN_HYPOTHESIS:STANDBY_OF_COOLING_MODE'].map(standby => at(standby).advance({ ...summer, cooling: { ...summer.cooling, askedWh: 0 } }).cooling.consumedWh)).toEqual([expect.closeTo(80, 9), expect.closeTo(240, 9)])
  })
  it('gives each emitter its heat, with pumps and without pipes', () => {
    const hour = prepare().advance(winter)
    expect(hour.freshHeatWh).toBeCloseTo(6000, 6)
    expect(hour.suppliedWh).toBeCloseTo(6000, 6)
    expect(hour.pumpsWh).toBeCloseTo(40, 9)
    expect(hour.networkWh).toBe(0)
  })
  it('loses heat around the pipes of a circuit and around those that circuits share', () => {
    const pipes = { heatedLengthM: 20, heatedLinearUWattsPerMK: 0.3, unheatedLengthM: 10, unheatedLinearUWattsPerMK: 0.4 }
    const emitters = [{ ...fanCoil, heating: { ...fanCoil.heating, circuit: { ...warmWater, pipes }, commonPipes: 'a' } }]
    const hour = prepare({ emitters, commonPipes: { warm: [{ id: 'a', ...pipes, pumpControl: 'CONSTANT_SPEED', pumpPowerW: 100 }] } }).advance(winter), without = prepare({ emitters: [fanCoil] }).advance(winter)
    // The water leaves at 50 °C, and 998 × 1.163 Wh/(m³·K) (Tableau 95) × 0.5 m³/h carry 6000 Wh with 10.34 K, so its mean has 44.8 °C.
    const meanC = 50 - 6000 / (998 * 1.163 * 0.5) / 2, loss = 20 * 0.3 * (meanC - 20) + 10 * 0.4 * (meanC - 5)
    expect(without.freshHeatWh).toBeCloseTo(6000, 6)
    expect(hour.freshHeatWh - 6000).toBeGreaterThan(1.9 * loss)
    expect(hour.freshHeatWh - 6000).toBeLessThan(2.01 * loss)
    expect(hour.pumpsWh).toBeCloseTo(140, 9)
    // The rooms get all that the pipes of the circuit lose inside, 60 % of what the shared pipes lose inside, and 60 % of the half of its pump's heat that does not go to the water.
    const { convective, radiative } = hour.recovered, inside = 20 * 0.3 * (meanC - 20)
    expect(convective).toBe(radiative)
    expect(Math.abs(convective + radiative - (1.6 * inside + 0.6 * 20))).toBeLessThan(0.02 * inside)
  })
  it('warms and cools the ventilation unit with water of its own', () => {
    const plant = prepare({ airUnit: { warm: warmWater, cold: coldWater } })
    expect(plant.advance({ ...winter, airUnitWh: 1500 }).freshHeatWh).toBeCloseTo(7500, 6)
    const hour = plant.advance({ ...summer, endHour: 2, airUnitColdWh: 700 })
    expect(hour.cooling.freshWh).toBeCloseTo(4700, 6)
    expect(hour.cooling.suppliedWh).toBeCloseTo(4700, 6)
    expect(hour.suppliedWh).toBe(0)
    // Two units, of which the second has no cold coil (AMB-573).
    const two = prepare({ airUnit: { warm: warmWater, cold: coldWater }, otherAirUnits: [{ warm: warmWater }] }), airUnits = [{ isWarmed: true, warmWh: 1500, coldWh: 700 }, { isWarmed: true, warmWh: 500, coldWh: 0 }]
    expect(two.advance({ ...winter, airUnitWh: 2000, airUnits }).freshHeatWh).toBeCloseTo(8000, 6)
    expect(two.advance({ ...summer, endHour: 2, airUnitColdWh: 700, airUnits: airUnits.map(own => ({ ...own, warmWh: 0 })) }).cooling.freshWh).toBeCloseTo(4700, 6)
  })
  it('cools its water as far as the pipes may ask while the heating or the cooling restarts (Eqs. 848, 1006 and 1011)', () => {
    // At 35 °C outdoors and 7 + 5/2 = 9.5 °C in the pipes the two machines are at their rating point: 2 × 4 kW, and an EER of 3 that is declared counts for 80 %.
    const at = restarting => prepare().advance({ ...summer, outdoorC: 35, restarting, cooling: { askedWh: 19200, authorized: true } }).cooling
    expect(at(true).suppliedWh).toBeCloseTo(19200, 6)
    expect(at(true).consumedWh).toBeCloseTo(8000, 6)
    // Otherwise it follows the water of this hour, which comes back warmer.
    expect(at(false).consumedWh).toBeLessThan(0.95 * 8000)
  })
  it('makes cold before heat and leaves the heat for later', () => {
    const plant = prepare(), both = plant.advance({ ...summer, authorized: true, askedWh: 1000 })
    expect(both.cooling.suppliedWh).toBeCloseTo(4000, 6)
    // Only the electric heaters work then, for their part.
    const part = resolveEmittersOfParts(emittersOfCircuits(heating)).ofRequest[2]
    expect(both.suppliedWh).toBeCloseTo(1000 * part, 6)
    expect(plant.advance({ ...winter, endHour: 2, askedWh: 0 }).suppliedWh).toBeCloseTo(1000 * (1 - part), 6)
  })
  it('dries the air with a coil as cold as the need of the hour asks, and no colder than its water', () => {
    const coils = [], dry = rooms => { coils.push(...rooms); return rooms.map(() => 300) }
    const hour = prepare().advance({ ...summer, dry, arriving: true })
    expect(hour.cooling.freshWh).toBeCloseTo(4300, 6)
    // The fan is at its low speed for 4000 Wh on 200 m². 1006 J/(kg·K) × 0.2 kg/s... carry less than that, so the coil has the mean of the water, 7 + 5/2 °C.
    expect(coils).toHaveLength(1)
    expect(coils[0].share).toBe(1)
    expect(coils[0].coil.temperatureC).toBe(9.5)
  })
  it('leaves fans that people set by hand as they are until people arrive', () => {
    const plant = prepare(), at = (endHour, changes) => plant.advance({ ...winter, endHour, ...changes }).fansWh
    // Off at the start. High in a restart and after it, then by the need: 20 Wh/m² is still low, and more is middle.
    expect([at(1), at(2, { restarting: true }), at(3), at(4, { arriving: true, askedWh: 4000 }), at(5, { askedWh: 9000 }), at(6, { arriving: true, askedWh: 9000 }), at(7, { authorized: false })]).toEqual([0, 80, 80, 10, 10, 40, 0])
  })
})

describe('fan coils that only heat, beside others that only cool', () => {
  const automatic = { ...fans, control: 'STOPS_WITHOUT_NEED' }, warm = { ...fanCoil, fans: automatic, heating: { ...fanCoil.heating, servedAreaRatio: 1 }, cooling: undefined }, cold = { ...fanCoil, fans: { ...automatic, middleSpeedW: 41, lowSpeedW: 11 }, heating: undefined, cooling: { ...fanCoil.cooling, servedAreaRatio: 1 } }
  it('run at the speed for what they give themselves, and not at rest while the others work (Eqs. 810 and 812)', () => {
    // 200 m²: more than 4000 Wh is middle speed. Both seasons are open, so the emitter without a need runs at low speed: 10 or 11 W beside 41 or 40 W.
    const at = (heat, asked) => prepare({ emitters: [warm, cold] }).advance({ ...winter, askedWh: heat, cooling: { askedWh: asked, authorized: true } }).fansWh
    expect([at(0, 4001), at(0, 4000), at(4001, 0), at(0, 0)]).toEqual([10 + 41, 10 + 11, 40 + 11, 0])
  })
})

describe('radiators on these machines (AMB-676)', () => {
  const pipes = { heatedLengthM: 20, heatedLinearUWattsPerMK: 0.3, unheatedLengthM: 10, unheatedLinearUWattsPerMK: 0.4 }, shared = { ...pipes, pumpControl: 'CONSTANT_SPEED', pumpPowerW: 100 }
  const radiators = { ...electric, nominalPowerW: undefined, kind: 'RADIATORS', servedAreaRatio: 1, circuit: { ...warmWater, pipes }, commonPipes: 'a' }
  it('ask the same heat, pumps and losses as behind a boiler, with and without a coil in the ventilation unit', () => {
    const site = { departmentCode: '75', altitude: 50 }, airUnit = { ...warmWater, pumpPowerW: 15 }
    for (const coil of [undefined, airUnit]) {
      const plant = prepare({ cooling: undefined, bufferFactor: 0.6, emitters: [radiators], commonPipes: { warm: [{ id: 'a', ...shared }] }, ...(coil && { airUnit: { warm: coil } }) })
      const boiler = prepareWarmCircuits({ radiators: radiators.circuit, sharedPipes: { ...shared, bufferThermalCoefficient: 0.6 }, bufferFactor: 0.6, airUnit: coil }, 'offices', site)
      for (const hour of [{ ...winter, airUnitWh: coil ? 900 : 0 }, { ...winter, endHour: 2, outdoorC: -3, restarting: true }]) {
        const own = plant.advance(hour), { freshWh, pumpsWh, recovered } = boiler.hour(hour.endHour, hour, 0)
        expect([own.freshHeatWh, own.pumpsWh, own.recovered.convective, own.recovered.radiative]).toEqual([freshWh, pumpsWh, recovered.convective, recovered.radiative].map(value => expect.closeTo(value, 9)))
      }
    }
  })
  it('heat in the time that the tank left, with water of one temperature', () => {
    // The machines cannot give what is asked. In half of the hour they give half, and rest for the other half with 1 % of 2 × 4000 W.
    const alone = { ...radiators, commonPipes: undefined, circuit: { ...warmWater, temperatureControl: { kind: 'CONSTANT_DEPARTURE', designDepartureC: 45 }, pumpPowerW: 0, pumpControl: 'NO_PUMP' } }
    const at = (hotWaterTime, constantWaterC) => prepare({ cooling: undefined, emitters: [alone], constantWaterC }).advance({ ...winter, outdoorC: 7, askedWh: 1e5, hotWaterTime })
    expect(at(0.5, 42.5).suppliedWh).toBeCloseTo(at(0, 42.5).suppliedWh / 2, 6)
    expect(at(0.5, 42.5).consumedWh).toBeCloseTo(at(0, 42.5).consumedWh / 2 + 80 / 2, 6)
    expect(at(1, 42.5).suppliedWh).toBe(0)
    expect(at(0, 50).suppliedWh / at(0, 50).consumedWh).toBeLessThan(at(0, 42.5).suppliedWh / at(0, 42.5).consumedWh)
  })
  it('have the same hours as a floor alone on the one machine that also warms a tank, in the words of either (AMB-415)', () => {
    const { machine: own, location, floor: circuit, cooling: cold, restart } = oneMachine, group = { id: 'offices', area: 160 }, site = { departmentCode: '75', altitude: 50 }
    void cold
    const first = prepareMachineForRooms({ kind: 'AIR_TO_WATER', machine: own, location, floor: circuit, restart }, heatedFloor, 'offices', site)
    const second = prepareCircuitsForRooms({ kind: 'AIR_TO_WATER_CIRCUITS', machine: { ...own, identicalMachines: 1 }, location, restart, emitters: [{ ...heatedFloor, servedAreaRatio: 1, circuit }] }, group, site)
    for (const hour of [{ hotWaterTime: 0.3 }, { hotWaterTime: 0.8, askedWh: 9000, outdoorC: -6 }, { restarting: true }, { askedWh: 0 }].map((changes, i) => ({ ...winter, endHour: i + 1, ...changes }))) {
      const [one, other] = [first, second].map(plant => plant.advance(hour))
      for (const key of ['freshHeatWh', 'suppliedWh', 'consumedWh', 'pumpsWh']) expect(other[key], key).toBeCloseTo(one[key], 9)
    }
  })
})

describe('electric heaters behind the machines (AMB-680)', () => {
  const heats = { cooling: undefined, emitters: [{ ...fanCoil, cooling: undefined }] }, cold = { ...winter, outdoorC: -5, askedWh: 30000 }
  it('give what the machines cannot, and leave the rest for the next hour (Eq. 1034)', () => {
    const [alone, behind, strong] = [undefined, { nominalPowerW: 3000 }, { nominalPowerW: 50000 }].map(backup => prepare({ ...heats, backup })), one = alone.advance(cold), both = behind.advance(cold)
    expect(one.suppliedWh).toBeLessThan(27000)
    expect(both.suppliedWh - one.suppliedWh).toBeCloseTo(3000, 6)
    expect(both.consumedWh - one.consumedWh).toBeCloseTo(3000, 6)
    expect([one.owed.heat, both.owed.heat]).toEqual([true, true])
    const full = strong.advance(cold)
    expect([full.suppliedWh, full.owed.heat]).toEqual([expect.closeTo(30000, 6), false])
    expect(full.consumedWh - one.consumedWh).toBeCloseTo(30000 - one.suppliedWh, 6)
    // A mild hour asks what is left: the heaters still have the 3000 Wh less to give.
    const next = { ...winter, endHour: 2, outdoorC: 12, askedWh: 0 }
    expect(alone.advance(next).suppliedWh - behind.advance(next).suppliedWh).toBeCloseTo(3000, 6)
  })
  it('rest while the heating restarts and outside its season', () => {
    for (const hour of [{ ...cold, restarting: true }, { ...cold, authorized: false }]) {
      const [alone, behind] = [undefined, { nominalPowerW: 3000 }].map(backup => prepare({ ...heats, backup }).advance(hour))
      expect([behind.suppliedWh, behind.consumedWh]).toEqual([alone.suppliedWh, alone.consumedWh])
    }
  })
})

describe('what these offices cannot have', () => {
  const [first] = heating.emitters
  it.each([
    ['fan coils that cool without a machine that cools', { cooling: undefined }, /cooling/],
    ['cooling without a fan coil that cools', { emitters: [floor] }, /fan coil/],
    ['only electric heaters', { emitters: [electric], cooling: undefined }, /water of the machines/],
    ['fan coils that cool in another way', { emitters: [first, { ...first, cooling: { ...first.cooling, temporalControl: { status: 'CERTIFIED', variationK: -1 } } }] }, /another control/],
    ['common pipes that are not there', { emitters: [{ ...first, heating: { ...first.heating, commonPipes: 'x' } }] }, /common/i],
    ['a fan without its air', { emitters: [{ ...first, fans: { ...fans, lowSpeedM3PerHour: undefined } }] }, /m³\/h/],
    ['electric heaters behind machines that cool', { backup: { nominalPowerW: 3000 } }, /backup/],
    ['electric heaters without a power', { cooling: undefined, emitters: [floor], backup: { nominalPowerW: 0 } }, /nominalPowerW/],
    ['b above 1', { bufferFactor: 2 }, /bufferFactor/],
    ['machines in another place', { location: 'ROOF' }, /HEATED_VOLUME/]
  ])('are %s', (_, changes, message) => expect(() => prepare(changes)).toThrow(message))
})
