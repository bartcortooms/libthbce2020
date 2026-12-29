// The summer comfort (DH) of the invented office of the specification, in a whole year of Th-D with its own timetables, ventilation and weather.
// spec/tools/join.py calculates that year from the text alone. It has DH = 420.314 °C·h.
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { compileBioclimatic, loadClimate, simulate, siteOf } from '../dist/index.js'
import { weatherFor } from '../dist/climate.js'
import { planOf } from '../dist/study.js'
import { BUREAUX_LIGHTING_PARAMETERS } from '../dist/method/core/lighting/bureaux-lighting.js'
import { calculateOfficeDhYear } from '../dist/method/simulation/office-dh.js'
import { office, equipment, read, weather } from './office-of-the-specification.js'
import hotWater from './office-hot-water-heat.json' with { type: 'json' }

vi.mock('../dist/method/core/internal-gains/bureaux-scenario.js', async original =>
  (await import('./office-of-the-specification.js')).inventedTimetables(await original()))

/**
 * The library reads some rules in another way than the specification, and both say so. The test takes the readings of the specification:
 * - A warm hour counts half of its excess towards the start of the cooling season, and four weeks go from 9 h to 9 h (AMB-036, AMB-037), as in office-year.test.js.
 * - The mean that drives the two-week mass has 24 temperatures (Eq. 353, `hours-in-the-means`). AMB-047 adds the printed 25 and divides by 24.
 * - A window opens over 2 °C, by the direction of the room temperature, and is still open at exactly the limit (AMB-217, AMB-166, AMB-162).
 * - An exchanger without a coil goes on in frost here (AMB-168). There it stops, which this DH does not notice.
 * - A meeting room has the 50 lux of Tableau 78 (AMB-363), below the 100 lux where dimmed lamps begin.
 */
const readings = vi.hoisted(() => ({ ofTheSpecification: true }))
vi.mock('../dist/method/core/lighting/einat.js', async original => {
  const real = await original()
  return { ...real, c2Generic: (light, grad, reference) => reference === 50 && grad === 2 ? light <= 50 ? 1 : light <= 100 ? 0.15 : 0 : real.c2Generic(light, grad, reference) }
})
vi.mock('../dist/method/core/seasonal/season-authorization-thb.js', async original => {
  const real = await original()
  const nineOClock = hour => hour - hour % 24 + (hour >= 1896 && hour < 7032 ? 7 : 8)
  return { ...real, SeasonAuthorizationThB: class extends real.SeasonAuthorizationThB {
    sum(values, from, to) {
      if (!readings.ofTheSpecification) return super.sum(values, from, to)
      return super.sum(values, to - from === 672 ? nineOClock(from) : from, to) * (values === this.dhFr ? 0.5 : 1)
    }
  } }
})
vi.mock('../dist/method/core/thermal-model/dh-inertia-history.js', async original => {
  const real = await original()
  return { ...real, DhAdditionalInertiaHistory: class extends real.DhAdditionalInertiaHistory {
    getHistoryMean(kind, endHour) {
      const hours = kind === 'annual' ? 336 : 24, mean = super.getHistoryMean(kind, endHour)
      return endHour <= hours || !readings.ofTheSpecification ? mean : mean - this.dailyMassC.at(-hours - 1) / hours
    }
  } }
})
vi.mock('../dist/method/core/ventilation/dh-bay-opening-control.js', async original => {
  const real = await original(), between = x => Math.min(Math.max(x, 0), 1), earlier = new Map()
  return { ...real, computeDhBayOpeningControl: input => {
    if (!readings.ofTheSpecification) return real.computeDhBayOpeningControl(input)
    const { bayId, legalHour, occupied, outdoorTemperature: outdoor } = input
    const room = input.previousOperative.temperature, before = input.endHour === 1 ? room : earlier.get(bayId), given = input.previous.interval.lower
    earlier.set(bayId, room)
    const found = real.computeDhBayOpeningControl({ ...input, outdoorTemperature: outdoor === room + 3 ? outdoor - 1e-9 : outdoor })
    const open = input.occupiedCoolingSetpoint + found.adaptiveOffset + (input.isHeatingSeasonWithoutCooling ? 1 : -1)
    const ratio = !occupied || legalHour <= 7 || legalHour >= 23 ? given : room <= open - 3 ? 0 : room >= open ? 1
      : before <= room ? Math.max(given, between((room - open + 2) / 2)) : Math.min(given, between(room - open + 3))
    return { ...found, state: { ...found.state, interval: { lower: ratio, upper: ratio } },
      openingArea: Math.min(found.multiplier * ratio * input.maximumOpeningArea, found.effectiveMaximumOpeningArea) }
  } }
})

const wanted = read('buildings/office-with-electric-radiators.json').calculations['Th-D']

/** The heat of an hour comes from the hot water of the hour before. */
const recovered = Array(8761).fill(hotWater.tankAloneW)
recovered[0] = 0
for (const [hour, ...values] of hotWater.draws) values.forEach((value, i) => { recovered[hour + i + 1] = value })
const otherHeat = hour => ({ convective: recovered[hour], radiative: recovered[hour] })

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
    year = calculateOfficeDhYear({ building: planOf(study).prepared.building, weather: weatherFor(climate).dh.data, equipment, otherHeat }, { onHour: hour => hours.push(hour) })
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
  it('differs by about 2 % in a whole study, which has no heat of hot water either', async () => {
    readings.ofTheSpecification = false
    const report = await simulate(study, { indicators: ['dh'], hours: 'all' })
    const { value, detail } = report.dh
    expect(Math.abs(value - wanted.year['summer-degree-hours@group'].DH)).toBeLessThan(10)
    expect(value).toBeCloseTo(report.months.reduce((sum, { dh }) => sum + dh, 0), 8)
    expect(report.hours.comfort).toHaveLength(8760)
    expect(detail).toMatchObject({ coolingSwitchedOff: false, calculationBasis: { profile: 'published' }, weather: { scenario: 'Th-D' } })
  }, 60000)
})
