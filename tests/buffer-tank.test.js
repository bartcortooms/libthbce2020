// A buffer tank between a heat pump and the heating circuit (AMB-632 and AMB-633).
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { beforeAll, describe, expect, it } from 'vitest'
import { compile, exampleExtractHeatPump, exampleGroundCooling, exampleHouse, HouseInputError, simulate, siteOf, teachingClimate } from 'libthbce2020'
import { prepareHeatingBufferTank, pushWarmWaterIn } from '../dist/method/core/thermal-model/heating-buffer-tank.js'
import { loadFast } from '../fast/index.js'

const zero = 273.15, kelvins = values => values.map(value => value + zero), celsius = values => values.map(value => value - zero)
const controller = { baseSensorZone: 2, programming: 'PERMANENT', hysteresis: { status: 'SOURCE_DEFAULT_2K' } }
const bufferTank = (setpointC, patch) => ({ volume: 200, setpointC, maximumTemperature: 368.15, standingLossStatus: 'SOURCE_DEFAULT_OTHER_TANK', controller, source: 'test', basis: 'REFERENCE_EQUIPMENT', ...patch })
const inTheCircuit = (setpointC, patch) => ({ ...bufferTank(setpointC, patch), kind: 'HEATING_BUFFER_TANK_ON_PIPES', position: { kind: 'HEATED_VOLUME' } })
const climateOf = house => teachingClimate(siteOf(house))
const withTank = (house, setpointC, patch) => { house.installation.bufferTank = bufferTank(setpointC, patch); return house }
const refusal = house => { try { compile(house, climateOf(house)) } catch (error) { expect(error).toBeInstanceOf(HouseInputError); return JSON.stringify(error.reasons ?? error.message) } return 'accepted' }

describe('warm water that enters a tank through its pipes', () => {
  const { cases } = JSON.parse(readFileSync(new URL('../spec/vectors/tank-warmed-through-pipes.json', import.meta.url), 'utf8'))
  // The library follows the chosen reading of every ambiguity, so it is not compared with the others.
  const chosen = cases.filter(item => item.expect !== 'refused' && !item.readings)
  it('puts the heat in the zones that the specification says', () => {
    expect(chosen.length).toBeGreaterThan(20)
    for (const { id, given: g, expect: wanted } of chosen) {
      const capacity = 1.163 * g.V_z, start = [1, 2, 3, 4].map(z => g[`theta_b${z}_drawn`] - g[`phi_pertes_${z}`] / capacity)
      const { temperatures, withoutPlaceWh } = pushWarmWaterIn(kelvins(start), g.Q_fou_sto_base, g.theta_injecte_base + zero, g.V_z)
      celsius(temperatures).forEach((value, z) => expect((value - start[z]) * capacity, id).toBeCloseTo(wanted[`Q_inj_${z + 1}`], 6))
      expect(withoutPlaceWh, id).toBeCloseTo(wanted.Q_sans_place, 6)
    }
  })
})

describe('one hour of a buffer tank, by hand', () => {
  const water = { departureC: 35, returnC: 30 }
  // The hour before, the sensor lost 1 W: Eq. 1814 asks for a loss before a tank at its set temperature may be heated.
  const hourOf = (tank, requestWh, from = 40, inSeason = true) => {
    const prepared = prepareHeatingBufferTank(tank, 35), previous = { ...prepared.initialState(293.15), temperatures: kelvins([from, from, from, from]), olderSensorTemperature: from + zero, previousSensorLoss: 1 }
    const plan = prepared.plan({ endHour: 1, previous, ambient: 293.15, requestWh, inSeason, water })
    return prepared.finish(plan, plan.chargeRequestWh, false)
  }
  const tight = { standingLossStatus: 'CERTIFIED', standingLossCoefficient: 0 }

  it('gives 1,000 Wh and takes as much from the heat pump', () => {
    // A litre between 40 and 30 °C holds 11.63 Wh, so the rooms take 85.98 L: the 50 L of the top zone, and 35.98 L in a second pass.
    // The lowest zone is then at 30 °C and the second at 40 − 10 × 0.7197 = 32.80 °C. The machine works at the mean of 40 °C and of the lowest zone, (40 + 30) / 2.
    const { hour, state } = hourOf(inTheCircuit(40, tight), 1000)
    expect(hour.drawnLitres).toBeCloseTo(85.985, 3)
    expect(hour.chargeRequestWh).toBeCloseTo(1000, 9)
    expect(hour.operatingWaterC).toBeCloseTo(37.5, 9)
    expect(hour).toMatchObject({ deliveredWh: 1000, owedWh: 0, lossWh: 0 })
    celsius(state.temperatures).forEach(value => expect(value).toBeCloseTo(40, 9))
  })

  it('gives its water once an hour at most, and owes the rest', () => {
    // 100 L × 11.63 Wh.
    const { hour } = hourOf(inTheCircuit(40, { ...tight, volume: 100 }), 1500)
    expect(hour.deliveredWh).toBeCloseTo(1163, 6)
    expect(hour.owedWh).toBeCloseTo(337, 6)
  })

  it('gives nothing outside the heating season, and keeps what it owes', () => {
    const { hour } = hourOf(inTheCircuit(40, tight), 1000, 40, false)
    expect(hour).toMatchObject({ drawnLitres: 0, deliveredWh: 0, owedWh: 1000 })
  })

  it('gives nothing at the departure temperature of the circuit, and loses heat to the air around it', () => {
    // Table 282: 0.189 × 200^0.55 = 3.4836 kWh a day over 45 K, so 3.2256 W/K. Between 35 and 20 °C that is 48.38 Wh in an hour.
    const { hour, state } = hourOf(inTheCircuit(40), 1000, 35)
    expect(hour).toMatchObject({ deliveredWh: 0, owedWh: 1000 })
    expect(hour.lossWh).toBeCloseTo(48.38, 2)
    // 60 % of it warms the rooms in the next hour, half as air and half as radiation.
    expect(state.recoveredForNextHour.convective).toBeCloseTo(0.3 * hour.lossWh, 9)
  })

  it('refuses a tank that is too cool for the circuit, or warmer than it may be', () => {
    expect(() => prepareHeatingBufferTank(inTheCircuit(34), 35)).toThrow(/p\. 1156/)
    expect(() => prepareHeatingBufferTank(inTheCircuit(40, { maximumTemperature: 300 }), 35)).toThrow(/maximumTemperature/)
  })
})

describe('a year with a buffer tank', () => {
  let none, floor
  const yearOf = house => simulate(compile(house, climateOf(house)), { hours: 'all', ledger: true })
  beforeAll(async () => {
    none = await yearOf(exampleGroundCooling())
    floor = await yearOf(withTank(exampleGroundCooling(), 40))
  }, 120000)
  const kWh = value => value / 1000

  it('closes the balance of the tank and the machine in every hour', () => {
    let before = 0
    for (const { bufferTank: tank, services: { heating }, airWater } of floor.hours.energy) {
      expect(Math.abs(tank.residualWh)).toBeLessThan(1e-6)
      expect(tank.suppliedWh).toBe(airWater.suppliedWh)
      expect(heating.suppliedWh).toBe(tank.deliveredWh)
      // What the rooms did not get is asked again.
      expect(heating.requestedWh).toBeCloseTo(heating.freshWh + before, 6)
      expect(heating.remainingWh).toBeCloseTo(heating.requestedWh - heating.suppliedWh, 6)
      expect(airWater.waterTemperatureSource).toBe('BUFFER_TANK')
      before = heating.remainingWh
    }
    const { bufferTank: tank, services } = floor.finalEnergy.detail.annual
    expect(kWh(tank.supplied - tank.delivered - tank.standingLoss - tank.aboveMaximum - tank.storedChange)).toBeCloseTo(0, 6)
    expect(tank.delivered).toBeCloseTo(services.heating.suppliedEnergy, 3)
    // 3.226 W/K, near 40 °C all year in air of 20 to 23 °C.
    expect(kWh(tank.standingLoss)).toBeGreaterThan(3.226 * 8.76 * 15)
    expect(kWh(tank.standingLoss)).toBeLessThan(3.226 * 8.76 * 20)
  })

  it('costs electricity, warms the summer and leaves the Bbio', () => {
    expect(floor.bbio.value).toBe(none.bbio.value)
    expect(floor.dh.value).toBeGreaterThan(none.dh.value)
    expect(floor.cep.value).toBeGreaterThan(none.cep.value + 3)
    // The cold from the ground does not pass the tank (AMB-633): it goes on beside a tank that stays warm.
    expect(floor.hours.energy.some(({ groundSource, bufferTank: tank }) => groundSource.cooling?.removedWh > 0 && tank.lossWh > 0)).toBe(true)
    expect(floor.assumptions.some(({ source }) => source === 'AMB-632')).toBe(true)
    expect(none.assumptions.some(({ source }) => source === 'AMB-632')).toBe(false)
  })

  it('warns when a tank that is heated only at night keeps the rooms waiting', async () => {
    const house = withTank(exampleHouse('air-water'), 50, { volume: 500, controller: { ...controller, programming: 'NIGHT_ONLY' } })
    const small = await yearOf(house), { annual } = small.finalEnergy.detail
    expect(kWh(annual.bufferTank.mostOwed)).toBeGreaterThan(100)
    // Hour by hour. The count starts again when the heating restarts (Eq. 1059), which is the only other way to zero.
    let longest = 0, now = 0
    for (const { bufferTank: tank, services: { heating } } of small.hours.energy) { if (heating.remainingWh > 0) expect([0, now + 1]).toContain(tank.owedHours); else expect(tank.owedHours).toBe(0); now = tank.owedHours; longest = Math.max(longest, now) }
    expect(annual.bufferTank.longestOwed).toBe(longest)
    expect(longest).toBeGreaterThan(72)
    expect(floor.finalEnergy.detail.annual.bufferTank.longestOwed).toBeLessThanOrEqual(72)
    expect(small.diagnostics.messages.some(({ message }) => message.includes('The buffer tank left the heating short'))).toBe(true)
    expect(floor.diagnostics.messages).toEqual([])
    // P. 677: outside the heating season nothing is made for the rooms. What they are owed waits, and the tank stays warm.
    const summer = small.hours.energy.filter(({ heatingAuthorized }) => !heatingAuthorized).map(({ bufferTank: tank }) => tank)
    expect(summer.length).toBeGreaterThan(4000)
    expect(summer[0].owedWh).toBeGreaterThan(100000)
    expect(summer.every(({ deliveredWh, owedWh }) => deliveredWh === 0 && owedWh === summer[0].owedWh)).toBe(true)
    expect(summer.some(({ suppliedWh }) => suppliedWh > 0)).toBe(true)
    // The fast calculation was written from the specification alone. With heat drawn from the tank in summer, a house like this differed by more than 10 kWh/m².
    const fast = await loadFast(), study = compile(house, climateOf(house))
    expect(Math.abs(fast.cep(study).cep - small.cep.value)).toBeLessThan(0.02)
    expect(fast.dh(study).dh).toBeCloseTo(small.dh.value, 4)
  }, 60000)

  it('also stands behind a heat pump on extracted air', async () => {
    const house = exampleExtractHeatPump()
    delete house.installation.heatingBackup
    const report = await yearOf(withTank(house, 55))
    for (const { bufferTank: tank } of report.hours.energy) expect(Math.abs(tank.residualWh)).toBeLessThan(1e-6)
  }, 60000)

  it('has the same result in the fast calculation', async () => {
    const fast = await loadFast(), house = withTank(exampleGroundCooling(), 40), study = compile(house, climateOf(house)), cep = fast.cep(study)
    expect(fast.dh(study).dh).toBeCloseTo(floor.dh.value, 5)
    // In summer, in the hours in which the tank is warmed, the library counts the power at rest with the heating and not with the hot water (docs/fast.md).
    const { heating, ecs } = floor.cep.detail.regulatoryFinal.byCarrier.electricity.importedByPost
    expect(Math.abs(cep.cep - floor.cep.value)).toBeLessThan(0.02)
    expect(Math.abs(cep.bought.heating - heating)).toBeLessThan(0.2)
    expect(Math.abs(cep.bought.hotWater - ecs)).toBeLessThan(0.2)
  })
})

describe('what a buffer tank asks of the declaration', () => {
  it('names what is missing or cannot be', () => {
    const house = patch => withTank(exampleHouse('air-water'), 50, patch)
    expect(refusal(house())).toBe('accepted')
    expect(refusal(house({ setpointC: undefined }))).toMatch(/bufferTank\.setpointC/)
    expect(refusal(house({ setpointC: 40 }))).toMatch(/below the 42\.5 °C/)
    expect(refusal(house({ position: { kind: 'HEATED_VOLUME' } }))).toMatch(/bufferTank\.position/)
    expect(refusal(house({ colour: 'blue' }))).toMatch(/bufferTank\.colour/)
    const backed = house()
    backed.installation.heatingBackup = { nominalPowerW: 2000, heatingPriority: 2, source: 'test', basis: 'REFERENCE_EQUIPMENT' }
    expect(refusal(backed)).toMatch(/only heater/)
  })
})
