// What makes the heat of the rooms of offices: values worked out by hand, and the year of the invented office of the specification with an air-to-air machine.
import { beforeAll, describe, expect, it } from 'vitest'
import { compileBioclimatic, loadClimate, simulate, siteOf } from '../dist/index.js'
import { weatherFor } from '../dist/climate.js'
import { planOf } from '../dist/study.js'
import { prepareOfficeHeating } from '../dist/method/simulation/office-heating.js'
import { calculateOfficeEnergyYear } from '../dist/method/simulation/office-thc.js'
import { office, equipment, weather } from './office-of-the-specification.js'

const units = { convectionCategory: 'AIR_HEATING', spatialClass: 'C', ceilingBand: 'BELOW_4', temporalControl: { status: 'SOURCE_DEFAULT', shutoff: 'TOTAL_SHUTOFF' } }
const fans = { control: 'STOPS_WITHOUT_NEED', highSpeedW: 700, middleSpeedW: 400, lowSpeedW: 250 }
// Two machines of 3 kW with a certified COP of 4 at 7 °C outdoors and 20 °C indoors: 24 kW of heat.
const machine = { identicalMachines: 2, idleRatio: { status: 'SOURCE_DEFAULT' }, limits: { selector: 'NONE' }, compressor: { kind: 'VARIABLE', emitterTypology: 4, continuous: { status: 'SOURCE_DEFAULT' } },
  performance: { kind: 'MEASURED_CELLS', outdoorAirTemperaturesC: [7], indoorAirTemperaturesC: [20], cop: [[4]], absorbedPowerW: [[3000]], performanceStatus: [['CERTIFIED']], nominalHeatingPowerAt7W: 12000 } }
const heating = { kind: 'AIR_TO_AIR', restart: 'OPTIMIZER', machine, fans }
const prepare = (own = {}, emitter = units) => prepareOfficeHeating({ ...heating, ...own }, emitter, { id: 'group-1', area: 250 }, site)
const site = { department: '45', altitude: 100 }
const dry = { pumpsWh: 0, networkWh: 0, recovered: { convective: 0, radiative: 0 } }
const need = (endHour, askedWh, own = {}) => ({ endHour, askedWh, airUnitWh: 0, authorized: true, restarting: false, outdoorC: 7, indoorC: 20, ...own })

describe('an air-to-air machine', () => {
  it('uses its power at full load, and gives what is left in the next hour', () => {
    const plant = prepare()
    expect(plant.advance(need(1, 24000))).toMatchObject({ suppliedWh: 24000, consumedWh: expect.closeTo(6000, 6) })
    expect(plant.advance(need(2, 30000)).suppliedWh).toBeCloseTo(24000, 6)
    expect(plant.advance(need(3, 0)).suppliedWh).toBeCloseTo(6000, 6)
  })
  it('has 0.50 of its COP at −7 °C by Table 154, and 0.60 with the rule for small machines, but for a value that is measured there', () => {
    // 0.86 of 3000 W for each of two machines at full load (Table 155), with a COP of 4 at 7 °C.
    const full = (rules, own) => prepareOfficeHeating({ ...heating, ...own }, units, { id: 'group-1', area: 250 }, site, undefined, rules).advance(need(1, 100000, { outdoorC: -7 }))
    const frost = { frost: 'OWN_HYPOTHESIS:SMALL_HEAT_PUMP_IN_FROST' }, measured = { machine: { ...machine, performance: { ...machine.performance, outdoorAirTemperaturesC: [-7, 7], cop: [[2.2, 4]], absorbedPowerW: [[2500, 3000]], performanceStatus: [['CERTIFIED', 'CERTIFIED']] } } }
    expect(full()).toMatchObject({ suppliedWh: expect.closeTo(2 * 2580 * 2, 6), consumedWh: expect.closeTo(5160, 6) })
    expect(full(frost)).toMatchObject({ suppliedWh: expect.closeTo(2 * 2580 * 2.4, 6), consumedWh: expect.closeTo(5160, 6) })
    expect(full(frost, measured).suppliedWh).toBeCloseTo(2 * 2500 * 2.2, 6)
  })
  it('stands by with 2 % of its power in the season, and is off outside it', () => {
    // 2 % of 3000 W for each of two machines.
    expect(prepare().advance(need(1, 0))).toMatchObject({ suppliedWh: 0, consumedWh: expect.closeTo(120, 9), fansWh: 0, ...dry })
    expect(prepare().advance(need(1, 0, { authorized: false }))).toMatchObject({ suppliedWh: 0, consumedWh: 0, fansWh: 0, ...dry })
  })
  it('has fans that follow the need of 250 m²: above 20 Wh/m² at middle speed, and at high speed in a restart', () => {
    const watts = (asked, own, change) => prepare(change).advance(need(1, asked, own)).fansWh
    expect([watts(0), watts(1), watts(5000), watts(5001), watts(1, { restarting: true }), watts(1, { authorized: false })]).toEqual([0, 250, 250, 400, 700, 0])
    expect(watts(0, {}, { fans: { ...fans, control: 'NEVER_STOPS' } })).toBe(250)
    expect(watts(6000, {}, { fans: undefined })).toBe(0)
  })
  it('has units of at most 100 m² that blow warm air', () => {
    expect(prepare().emitter).toMatchObject({ kind: 'SINGLE_NON_DUCTED_AIR', spatialClass: 'C', servedAreasM2: [250 / 3, 250 / 3, 250 / 3] })
    expect(() => prepare({}, { ...units, convectionCategory: 'WALL_RADIANT' })).toThrow(/blow warm air/)
    expect(() => prepare({}, { ...units, spatialClass: 'B3' })).toThrow(/B2/)
  })
})

describe('the year of an office with it', () => {
  const run = own => {
    const hours = [], uses = calculateOfficeEnergyYear({ building, weather: climate, equipment: { ...equipment, heatingEmitter: units, heating: { ...heating, ...own } } }, hour => hours.push(hour))
    return { hours, uses }
  }
  let building, climate, source, year
  beforeAll(async () => {
    source = await loadClimate({ location: siteOf(office), thBC: { csv: weather(), source: 'spec/year/weather.json', id: 'invented' }, thD: { csv: weather({ hotSpell: true }), source: 'spec/year/house-dh.json', id: 'hot' } })
    building = planOf(compileBioclimatic({ ...office, officeEquipment: equipment }, source)).prepared.building
    climate = weatherFor(source).thc.data
    year = run()
  }, 60000)
  it('gives all the heat that is asked, with much less electricity', () => {
    const sum = key => year.hours.reduce((total, hour) => total + hour[key], 0)
    expect(sum('heatingGivenWh') / sum('heatingAskedWh')).toBeCloseTo(1, 9)
    expect(sum('heatingAskedWh') / year.uses.heating).toBeGreaterThan(2)
    expect(sum('heatingAskedWh') / year.uses.heating).toBeLessThan(5)
  })
  it('counts the fans as ventilation, and their heat in the rooms an hour later', () => {
    const without = run({ fans: undefined }), sum = ({ hours }) => hours.reduce((total, hour) => total + hour.heatingAskedWh, 0), electricity = year.uses.ventilation - without.uses.ventilation
    expect(electricity).toBeGreaterThan(0)
    // The first hour with fans has the same need, and the next one a smaller one.
    const first = year.hours.findIndex((hour, i) => hour.uses.ventilation > without.hours[i].uses.ventilation)
    expect(year.hours[first].heatingAskedWh).toBe(without.hours[first].heatingAskedWh)
    expect(year.hours[first + 1].heatingAskedWh).toBeLessThan(without.hours[first + 1].heatingAskedWh)
    // Part of their heat leaves through the walls again, so they save less than they use.
    const saved = sum(without) - sum(year)
    expect(saved).toBeGreaterThan(0.5 * electricity)
    expect(saved).toBeLessThan(electricity)
  }, 60000)
  it('is in the report', async () => {
    const study = own => compileBioclimatic({ ...office, officeEquipment: { ...equipment, heatingEmitter: units, heating: { ...heating, ...own } } }, source)
    const { office: { finalEnergy } } = await simulate(study({}), { indicators: ['finalEnergy'] })
    expect(finalEnergy.detail.uses.heating).toBeCloseTo(year.uses.heating / 1000, 6)
    expect(() => study({ kind: 'GAS' })).toThrow(/AIR_TO_AIR/)
    expect(() => study({ fans: { ...fans, control: 'BY_HAND' } })).toThrow(/set by hand/)
    expect(() => study({ fans: { ...fans, lowSpeedW: 0 } })).toThrow(/low speed/)
    expect(() => study({ machine: { ...machine, noise: 3 } })).toThrow(/noise/)
    expect(() => study({ machine: { ...machine, identicalMachines: 0 } })).toThrow()
  }, 60000)
})
