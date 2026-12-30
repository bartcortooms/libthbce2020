// The summer comfort (DH) of the invented office of the specification, in a whole year of Th-D with its own timetables, ventilation and weather.
// spec/tools/join.py calculates that year from the text alone. It has DH = 420.314 °C·h.
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { compileBioclimatic, loadClimate, simulate, siteOf } from '../dist/index.js'
import { weatherFor } from '../dist/climate.js'
import { planOf } from '../dist/study.js'
import { BUREAUX_LIGHTING_PARAMETERS } from '../dist/method/core/lighting/bureaux-lighting.js'
import { calculateOfficeDhYear } from '../dist/method/simulation/office-dh.js'
import { office, equipment, read, weather } from './office-of-the-specification.js'

vi.mock('../dist/method/core/internal-gains/bureaux-scenario.js', async original =>
  (await import('./office-of-the-specification.js')).inventedTimetables(await original()))

/**
 * The test takes the readings of the specification, which are in readings-of-the-specification.js. One is left out:
 * an exchanger without a coil goes on in frost here (AMB-168). There it stops, which this DH does not notice.
 */
const readings = vi.hoisted(() => ({ ofTheSpecification: true }))
vi.mock('../dist/method/core/lighting/einat.js', async original => (await import('./readings-of-the-specification.js')).dimmedLamps(await original()))
vi.mock('../dist/method/core/seasonal/season-authorization-thb.js', async original => (await import('./readings-of-the-specification.js')).seasons(await original(), readings))
vi.mock('../dist/method/core/ventilation/dh-bay-opening-control.js', async original => (await import('./readings-of-the-specification.js')).windowsByHand(await original(), readings))
vi.mock('../dist/method/core/thermal-model/dh-inertia-history.js', async original => (await import('./readings-of-the-specification.js')).hoursInTheMeans(await original(), readings))

const wanted = read('buildings/office-with-electric-radiators.json').calculations['Th-D']

let climate, study
beforeAll(async () => {
  BUREAUX_LIGHTING_PARAMETERS.MEETING_ROOM.eiRefLux = 50
  climate = await loadClimate({ location: siteOf(office), thD: { csv: weather({ hotSpell: true }), source: 'spec/year/house-dh.json', id: 'invented' } })
  study = compileBioclimatic({ ...office, officeEquipment: equipment }, climate)
})

describe('with the readings of the specification', () => {
  const hours = []
  let year
  beforeAll(() => {
    readings.ofTheSpecification = true
    year = calculateOfficeDhYear({ building: planOf(study).prepared.building, weather: weatherFor(climate).dh.data, equipment }, { onHour: hour => hours.push(hour) })
  }, 60000)

  it('has the DH of the specification', () => {
    const { DH, Nbh_inconf, Nbh_inconf_1C, Nbh_inconf_2C } = wanted.year['summer-degree-hours@group']
    expect(year.degreeHours).toBeCloseTo(DH, 2)
    expect([year.hoursAtOrAboveComfort, year.hoursAtOrAboveComfortPlusOneDegree, year.hoursAtOrAboveComfortPlusTwoDegrees]).toEqual([Nbh_inconf, Nbh_inconf_1C, Nbh_inconf_2C])
  })

  it('has it in every hour', () => {
    wanted.year['summer-degree-hours@group'].DH_h.forEach((expected, i) => {
      if (Math.abs(hours[i].row.degreeHours - expected) > 1e-3) throw new Error(`hour ${i + 1}: ${hours[i].row.degreeHours}, not ${expected}`)
    })
  })

  it('has the hours with a window open, with the unit on, with the bypass open and with heating', () => {
    const count = test => hours.filter(test).length, { checks } = wanted
    expect(count(({ row }) => row.openingMassKgPerS > 0)).toBe(checks['hours with a window open'])
    expect(count(({ ventilation }) => ventilation.unit.blown.fan > 0)).toBe(checks['hours of the unit'])
    expect(count(({ ventilation }) => ventilation.unit.bypassOpen)).toBe(checks['hours with the bypass open'])
    expect(count(({ row }) => row.heatingAuthorized)).toBe(checks['heating season'])
  })

  it.each(Object.keys(wanted.hours))('has the temperatures, the air and the light of the hour %s', name => {
    const { h, expected } = wanted.hours[name], { row, ventilation } = hours[h - 1]
    const of = step => expected.find(one => one.step === step).results
    const rooms = of('group-heat-balance@group/real-power'), supply = of('supply-ducts-of-an-air-unit@unit/neutral'), unit = of('exchanger-of-an-air-unit@unit/neutral')
    expect(row.end.airC).toBeCloseTo(rooms.theta_i_end, 3)
    expect(row.end.massC).toBeCloseTo(rooms.theta_mq_end, 3)
    expect(row.end.operativeC).toBeCloseTo(rooms.theta_op_end, 3)
    expect(row.end.humidityKgPerKg).toBeCloseTo(of('water-balance-of-a-group@group').omega_i_end, 7)
    expect(ventilation.unit.supplied).toBeCloseTo([supply.T_air_souffle].flat()[0], 3)
    expect(ventilation.unit.stale).toBeCloseTo(of('stale-air-of-an-air-unit@unit/neutral').theta_extr2, 3)
    expect(Number(ventilation.unit.bypassOpen)).toBe(unit.delta_bypass)
    expect(ventilation.fansW).toBeCloseTo(supply.W_vent, 6)
  })
})

describe('with the readings of the library', () => {
  it('differs by about 2 % in a whole study', async () => {
    readings.ofTheSpecification = false
    const report = await simulate(study, { indicators: ['dh'], hours: 'all' })
    const { value, detail } = report.dh
    expect(Math.abs(value - wanted.year['summer-degree-hours@group'].DH)).toBeLessThan(10)
    expect(value).toBeCloseTo(report.months.reduce((sum, { dh }) => sum + dh, 0), 8)
    expect(report.hours.comfort).toHaveLength(8760)
    expect(detail).toMatchObject({ coolingSwitchedOff: false, calculationBasis: { profile: 'published' }, weather: { scenario: 'Th-D' } })
  }, 60000)
})
