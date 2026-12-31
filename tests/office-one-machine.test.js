// AMB-415 to AMB-419: offices with one machine on outdoor air that heats a floor, cools it and heats a tank. The hours are those of an invented home with such a machine in the specification.
import { readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it } from 'vitest'
import { compileBioclimatic, loadClimate, simulate, siteOf } from '../dist/index.js'
import { prepareOfficeHeating } from '../dist/method/simulation/office-heating.js'
import { prepareOfficeHotWater } from '../dist/method/simulation/office-hot-water.js'
import { aroundMachineC } from '../dist/method/simulation/office-one-machine.js'
import { office, equipment, weather } from './office-of-the-specification.js'
import { forOffice, heatedFloor, heating, hotWater } from './office-with-one-machine.js'

const { hours } = JSON.parse(readFileSync('spec/year/buildings/reversible-heat-pump-with-a-tank.json', 'utf8'))
const of = (name, step) => hours[name].expected.find(row => row.step === step)
const group = { id: 'group', area: 100 }, site = { department: '45', altitude: 100 }

/** Ours counts the 15 W of the power at rest for the whole hour in which the rooms ask something, theirs for the time that is left (AMB-167). */
const restWh = hotWaterTime => 15 * hotWaterTime
describe('an hour of the machine beside the specification', () => {
  const hourOf = need => prepareOfficeHeating(heating, heatedFloor, group, site).advance({ endHour: 1, askedWh: 0, airUnitWh: 0, authorized: false, restarting: false, cooling: { askedWh: 0, authorized: false, restarting: false }, ...need })
  it('cools after the tank, in summer', () => {
    const { Q_sys_fr_em: [asked], theta_i_mean } = of('summer', 'temperatures-of-the-cooling-pipes@group').inputs, losses = of('summer', 'losses-of-the-cooling-pipes@group').results, wanted = of('summer', 'heat-pump-in-an-hour@pump/cooling')
    const hotWaterTime = 1 - wanted.inputs.R_puis_dispo, hour = hourOf({ outdoorC: 18.37, indoorC: theta_i_mean, cooling: { askedWh: -asked, authorized: true, restarting: false }, hotWaterTime })
    expect(hour.cooling.freshWh).toBeCloseTo(-losses.Q_sys_fr_ds, 5)
    expect(hour.pumpsWh).toBeCloseTo(losses.W_aux_ds, 6)
    expect(hour.cooling.suppliedWh).toBeCloseTo(wanted.results.Q_fou, 5)
    expect(hour.cooling.consumedWh).toBeCloseTo(wanted.results.Q_cons + restWh(hotWaterTime), 5)
    // The rooms lose 36.706 Wh to the pipes and get 0.6 × 6.530 Wh from the pump (Tableau 324).
    expect(2 * hour.recovered.convective).toBeCloseTo(losses.phi_pertes_vc_ds + 0.6 * losses.phi_aux_vc_ds, 5)
    expect([hour.suppliedWh, hour.consumedWh]).toEqual([0, 0])
  })
  it('takes the power at rest of the cooling mode with the rule for official results (AMB-318, AMB-560)', () => {
    // 1 % of 1500 W in heating at 7 and 32.5 °C. In cooling it absorbs 1900 W at 35 and 9.5 °C.
    const at = (idleRatio, standby) => prepareOfficeHeating({ ...heating, cooling: { ...heating.cooling, machine: { ...heating.cooling.machine, idleRatio } } }, heatedFloor, group, site, undefined, standby)
      .advance({ endHour: 1, askedWh: 0, airUnitWh: 0, authorized: false, restarting: false, outdoorC: 20, indoorC: 26, hotWaterTime: 0, cooling: { askedWh: 0, authorized: true, restarting: false } }).cooling.consumedWh
    const rule = 'OWN_HYPOTHESIS:STANDBY_OF_COOLING_MODE'
    expect([at(), at(undefined, rule), at({ status: 'CERTIFIED', ratio: 0.03 }, rule), at({ status: 'THAT_OF_THE_MACHINE' }, rule)]).toEqual([15, 19, 57, 15].map(watts => expect.closeTo(watts, 9)))
  })
  it('heats in the time that the tank left, in winter', () => {
    const { theta_i_mean } = of('heating', 'temperatures-of-the-heating-pipes@group').inputs, wanted = of('heating', 'heat-pump-in-an-hour@pump/heating'), hotWaterTime = 1 - wanted.inputs.R_puis_dispo
    // 35 Wh is what the pipes lose. The hour of the specification also has heat that was left over.
    const hour = hourOf({ askedWh: wanted.inputs.Q_req - 35, authorized: true, outdoorC: 2.76, indoorC: theta_i_mean, hotWaterTime })
    expect(hour.freshHeatWh).toBeCloseTo(wanted.inputs.Q_req, 5)
    expect(hour.suppliedWh).toBeCloseTo(wanted.results.Q_fou, 4)
    expect(hour.consumedWh).toBeCloseTo(wanted.results.Q_cons + restWh(hotWaterTime), 4)
  })
  it.each([['heating', 10], ['summer', 10], ['restart', 2]])('warms the tank first: %s', (name, hourOfDay) => {
    const { theta_entrant, Q_req_ECS } = of(name, 'tank-draw@tank/draw-1').inputs, { inputs: { theta_amb, theta_b1_prev }, results: { phi_pertes } } = of(name, 'tank-losses@tank')
    const wanted = of(name, 'heat-pump-hot-water-before-heating@pump/hot-water'), before = key => hours[name].start['tank-thermostat@tank.' + key]
    const endHour = 24 * 14 + hourOfDay, climate = { temperature: wanted.inputs.theta_amont, coldWaterTemperature: theta_entrant }, seasons = { heating: name !== 'summer', cooling: name === 'summer' }
    const run = needAreaM2 => {
      const water = prepareOfficeHotWater({ ...hotWater, needAreaM2 }, group, 'TH_C', heating), { tank, ...start } = water.start(climate)
      const temperatures = Array(4).fill(theta_b1_prev + 273.15), previous = { ...start, tank: { ...tank, endHour: endHour - 1, temperatures, olderSensorTemperature: before('theta_reg_1') + 273.15, previousSensorLoss: before('phi_pertes_reg_1'), origin: 'CALLER_AUTHORED' } }
      return water.advance(endHour, climate, 295.15, previous, seasons)
    }
    // Offices draw at other hours than homes, so the area is that with which the tank has to give the same.
    const one = run(1), hour = run(Q_req_ECS === 0 ? 1 : (Q_req_ECS - one.pipeLossWh) / one.atTapsWh)
    expect(aroundMachineC(heating, seasons, 0)).toBe(theta_amb)
    expect(hour.drawnFromTanksWh).toBeCloseTo(Q_req_ECS, 5)
    expect(hour.tankLossWh).toBeCloseTo(phi_pertes, 6)
    expect(hour.givenWh).toBeCloseTo(wanted.results.Q_fou, 4)
    expect(hour.electricityWh).toBeCloseTo(wanted.results.Q_cons, 4)
    expect(hour.hotWaterTime).toBeCloseTo(wanted.results.tau_charge, 7)
    const zones = of(name, 'tank-zones@tank/heating').results
    hour.next.tank.temperatures.forEach((zone, i) => expect(zone - 273.15).toBeCloseTo(zones['theta_b' + (i + 1)], 5))
  })
})

describe('the air around the machine (p. 670)', () => it.each([[true, false, 20], [false, true, 26], [true, true, 23], [false, false, 23]])('heating %s, cooling %s: %s °C', (warm, cold, inside) => {
  expect(aroundMachineC({ location: 'HEATED_VOLUME' }, { heating: warm, cooling: cold }, 5)).toBe(inside)
  expect(aroundMachineC({ location: 'UNHEATED' }, { heating: warm, cooling: cold }, 5)).toBe(5)
  expect(aroundMachineC({ location: 'UNHEATED', bufferFactor: 0.6 }, { heating: warm, cooling: cold }, 5)).toBeCloseTo(3 + 0.4 * inside, 9)
}))

const element = { nominalPowerW: 3000, zone: 3, sensorZone: 4, relativeHeight: 0, programming: 'PERMANENT', hysteresis: { status: 'SOURCE_DEFAULT_2K' }, heatedFraction: 0.5 }
it('has an electric element for what the machine cannot give', () => {
  const inHour = own => {
    const water = prepareOfficeHotWater({ ...hotWater, ...own }, group, 'TH_C', heating), climate = { temperature: -25, coldWaterTemperature: 8 }
    return water.advance(1, climate, 293.15, water.start(climate), { heating: true, cooling: false })
  }
  // Below −15 °C outside the machine makes no hot water. The tank starts at 50 °C, so what lies above the element is 5 K short: 90 L × 1.163 Wh/(L·K) × 5 K.
  const alone = inHour({}), helped = inHour({ element })
  expect([alone.electricityWh, alone.hotWaterTime]).toEqual([0, 0])
  expect(helped.electricityWh).toBeCloseTo(helped.givenWh, 9)
  expect(helped.electricityWh).toBeGreaterThan(90 * 1.163 * 5)
  expect(helped.next.tank.temperatures.map(zone => Math.round(zone - 273.15))).toEqual([50, 50, 55, 55])
})

describe('the year of an office', () => {
  const warmOnly = Object.fromEntries(Object.entries(forOffice).filter(([name]) => name !== 'cooling'))
  const zones = isCooled => office.building.zones.map(zone => ({ ...zone, isCooled })), declared = ({ isCooled = true, ...own } = {}) => ({ ...office, building: { ...office.building, zones: zones(isCooled) },
    officeEquipment: { ...equipment, heatingEmitter: heatedFloor, heating: isCooled ? forOffice : warmOnly, hotWater: { ...hotWater, element }, ...own } })
  let climate, cooled, warm
  const compiled = own => compileBioclimatic(declared(own), climate), run = async own => (await simulate(compiled(own), { indicators: ['finalEnergy', 'cep', 'cepNr', 'dh'] })).office
  beforeAll(async () => {
    climate = await loadClimate({ location: siteOf(office), thBC: { csv: weather(), source: 'spec/year/weather.json', id: 'invented' }, thD: { csv: weather({ hotSpell: true }), source: 'spec/year/house-dh.json', id: 'hot' } })
    cooled = await run()
    warm = await run({ isCooled: false })
  }, 90000)
  it('counts the cold of the machine, and then no lump sum (p. 1383)', () => {
    const { uses, coolingKWh } = cooled.finalEnergy.detail, { coolingLumpSum, usefulAreaM2 } = cooled.cep.detail
    expect(uses.cooling).toBeGreaterThan(0)
    expect(coolingKWh).toBeGreaterThan(3 * uses.cooling)
    expect(coolingLumpSum.finalKWhPerM2).toBe(0)
    expect(cooled.cep.value).toBeCloseTo(2.3 * cooled.finalEnergy.value / usefulAreaM2, 9)
  })
  it('has the lump sum without cooling, and no cold', () => {
    const { uses, coolingKWh } = warm.finalEnergy.detail
    expect([uses.cooling, coolingKWh]).toEqual([0, undefined])
    expect(warm.cep.detail.coolingLumpSum.finalKWhPerM2).toBeGreaterThan(0)
    // Summer comfort counts as if nothing cooled (p. 1399).
    expect(cooled.cep.detail.coolingLumpSum.degreeHours).toBe(warm.cep.detail.coolingLumpSum.degreeHours)
  })
  it.each([
    ['cooling in a building that is not cooled', { isCooled: false, heating: forOffice }, /isCooled/],
    ['cooled rooms without a machine for it', { heating: warmOnly }, /heating\.cooling/],
    ['the machine without its tank', { hotWater: equipment.hotWater }, /TANK_OF_THE_MACHINE/],
    ['the tank without its machine', { isCooled: false, heating: equipment.heating, heatingEmitter: equipment.heatingEmitter }, /AIR_TO_WATER/],
    ['a floor without water', { isCooled: false, heating: equipment.heating, hotWater: equipment.hotWater }, /heated floor/i],
    ['radiators', { heatingEmitter: equipment.heatingEmitter }, /HEATED_FLOOR/],
    ['an unknown key', { heating: { ...forOffice, fuel: 1 } }, /fuel/],
    ['water above 55 °C', { hotWater: { ...hotWater, pipes: { ...hotWater.pipes, temperatureC: 60 } } }, /55 °C/]
  ])('refuses %s', async (_name, own, message) => { await expect((async () => { throw new Error(JSON.stringify(await simulate(compiled(own), { indicators: ['cep'] }))) })()).rejects.toThrow(message) })
})
