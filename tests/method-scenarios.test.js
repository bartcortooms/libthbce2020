// Schedules, occupancy, internal gains, hot-water demand, lighting and daylight, cell by cell.
// Every expected value was read in the published text, not in src/:
//   AIII = Annexe III of the arrêté du 4 août 2021, consolidated edition of the ministry (1,854 pages; page numbers are its own).
//   SCN  = the ministry's workbook of conventional scenarios (chapter 15 of Annexe III), sheets MI (houses) and LC (collective housing).
// See docs/sources.md. In the workbook, column n is the legal hour n−1 to n; week 1 starts on a Monday (AIII p. 56).
import { describe, expect, it } from 'vitest'
import { getResidentialThBCoolingSetpoint, getResidentialThBHeatingSetpoint } from '../dist/method/core/thermal-model/residential-thb-heating-setpoint.js'
import {
  getDayType, getOccupantHeatOutputPerAdultEquiv, getOccupantMoistureOutputPerAdultEquiv, getResidentialSetpointScenario, getResidentialZoneOccupancy, isVacationDay,
  RESIDENTIAL_EQUIPMENT_RATIO_MATRIX, RESIDENTIAL_LIGHTING_MATRIX, RESIDENTIAL_LOCAL_OCCUPANCY_MATRIX, RESIDENTIAL_ZONE_OCCUPANCY_MATRIX
} from '../dist/method/core/internal-gains/schedule-matrices.js'
import { OccupancyCalculator } from '../dist/method/core/internal-gains/occupancy-calculator.js'
import { INTERNAL_GAIN_ALPHA_CONV } from '../dist/method/core/internal-gains/internal-gains-calculator.js'
import { STANDARD_COLLECTIVE_DWELLING_AREA_FRACTION } from '../dist/method/core/internal-gains/collective-scenario.js'
import { STANDARD_EQUIPMENT } from '../dist/method/core/internal-gains/types.js'
import { conventionalMonthWeek, scenarioTime } from '../dist/method/core/calendar/conventional-calendar.js'
import { prepareDhMiEcsDemand } from '../dist/method/core/thermal-model/dh-ecs-demand.js'
import * as light from '../dist/method/core/lighting/einat.js'
import { diffuseLuminousEfficacy, directLuminousEfficacy } from '../dist/method/core/climate/illuminance-derivation.js'
import { calculateSolarPosition } from '../dist/method/core/solar/solar-position.js'

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
/** Turn [[number of hours, value], …] into 24 hourly cells. */
const hours = runs => {
  const cells = runs.flatMap(([count, value]) => Array(count).fill(value))
  expect(cells).toHaveLength(24)
  return cells
}
/** Weekday, Wednesday and weekend rows as a week starting on Monday. */
const week = (weekday, wednesday, weekend) => [weekday, weekday, wednesday, weekday, weekday, weekend, weekend].map(hours)
const cells = matrix => matrix.flatMap((row, day) => row.map((value, hour) => [DAYS[day], hour, value, day]))
/** Name every wrong cell instead of stopping at the first one. */
const differences = (expected, read) => cells(expected).filter(([, hour, value, day]) => Math.abs(read(day, hour) - value) > 1e-12)
  .map(([name, hour, value, day]) => `${name} ${hour}h: the text gives ${value}, the code ${read(day, hour)}`)

// SCN sheet MI rows 31–37 (occupation) and 49–55, 67–73 (heating and cooling have the same shape). AIII p. 18, figure 1.
const OCCUPIED = week([[9, 1], [8, 0], [7, 1]], [[9, 1], [4, 0], [11, 1]], [[24, 1]])
// SCN sheet MI rows 103–109.
const LIGHTING = week([[6, 0], [3, 1], [8, 0], [5, 1], [2, 0]], [[6, 0], [3, 1], [4, 0], [9, 1], [2, 0]], [[6, 0], [16, 1], [2, 0]])
// SCN sheet MI rows 154–160: occupants present and awake (1), asleep (0.7) or partly out.
const OCCUPANTS = week(
  [[6, 0.7], [3, 1], [2, 0.05], [1, 0.1], [1, 0.15], [3, 0.05], [1, 0.1], [5, 1], [2, 0.7]],
  [[6, 0.7], [3, 1], [2, 0.05], [1, 0.1], [1, 0.15], [9, 1], [2, 0.7]],
  [[6, 0.7], [16, 1], [2, 0.7]])
// SCN sheet MI rows 177–183.
const EQUIPMENT = week([[6, 0.2], [3, 1], [8, 0.2], [5, 1], [2, 0.2]], [[6, 0.2], [3, 1], [4, 0.2], [9, 1], [2, 0.2]], [[6, 0.2], [16, 1], [2, 0.2]])
/** Christmas holidays: the fourth week of December has occupation 0 and setpoint −1 (SCN rows 41–45, 59–63). */
const HOLIDAY = [358, 359, 360, 361, 362, 363, 364]

describe('conventional schedules of a dwelling (AIII chapter 15, ministry workbook)', () => {
  it.each([
    ['occupation', OCCUPIED, RESIDENTIAL_ZONE_OCCUPANCY_MATRIX], ['lighting', LIGHTING, RESIDENTIAL_LIGHTING_MATRIX],
    ['equipment', EQUIPMENT, RESIDENTIAL_EQUIPMENT_RATIO_MATRIX], ['occupants present', OCCUPANTS, RESIDENTIAL_LOCAL_OCCUPANCY_MATRIX]
  ])('%s: 7 days × 24 hours', (_name, expected, actual) => {
    expect(differences(expected, (day, hour) => actual[day][hour])).toEqual([])
  })

  // The LC sheet prints 0 occupants for weekday cells 10 to 17 where the MI sheet prints 0.05 to 0.15. The zone is unoccupied
  // at those hours in both sheets, so the occupants contribute nothing either way: the figure cannot be told apart by a result.

  it('uses the setpoints 19/16 °C and 26/30 °C at each hour of the week (SCN rows 7–9; AIII p. 24)', () => {
    expect(differences(OCCUPIED, (day, hour) => (getResidentialThBHeatingSetpoint(day + 1, hour) - 16) / 3)).toEqual([])
    expect(differences(OCCUPIED, (day, hour) => (30 - getResidentialThBCoolingSetpoint(day + 1, hour)) / 4)).toEqual([])
  })

  it('leaves the dwelling empty in the fourth week of December only', () => {
    const empty = Array.from({ length: 365 }, (_, i) => i + 1).filter(isVacationDay)
    expect(empty).toEqual(HOLIDAY)
    for (const day of HOLIDAY) {
      for (let hour = 0; hour < 24; hour++) {
        expect([getResidentialZoneOccupancy(day, hour), getResidentialSetpointScenario(day, hour)]).toEqual([false, -1])
        expect([getResidentialThBHeatingSetpoint(day, hour), getResidentialThBCoolingSetpoint(day, hour), light.ieclResidential(day, hour)]).toEqual([16, 30, 0])
      }
    }
  })

  it('gives each adult 90 W and 0.055 kg/h awake, 63 W and 0.0385 kg/h asleep (AIII pp. 20–21)', () => {
    expect(getOccupantHeatOutputPerAdultEquiv(1)).toBe(90)
    expect(getOccupantHeatOutputPerAdultEquiv(0.7)).toBeCloseTo(63, 10)
    expect(getOccupantMoistureOutputPerAdultEquiv(1)).toBe(0.055)
    expect(getOccupantMoistureOutputPerAdultEquiv(0.7)).toBeCloseTo(0.0385, 12)
  })

  it('gives equipment 5.7 W/m², half of it convective, and a flat building 90 % of dwellings (AIII pp. 20, 24, 53; SCN sheet LC row 144)', () => {
    expect(STANDARD_EQUIPMENT.RESIDENTIAL.powerDensityNominal).toBe(5.7)
    expect(5.7 * EQUIPMENT[0][0]).toBeCloseTo(1.14, 12)
    expect(INTERNAL_GAIN_ALPHA_CONV).toBe(0.5)
    expect(STANDARD_COLLECTIVE_DWELLING_AREA_FRACTION).toBe(0.9)
  })
})

describe('conventional calendar (AIII §4.1.3.1, pp. 55–56)', () => {
  it('has months of 4 4 5 4 5 4 4 5 4 4 5 4 weeks and starts on a Monday', () => {
    const months = [4, 4, 5, 4, 5, 4, 4, 5, 4, 4, 5, 4]
    const starts = months.map((_, i) => 1 + 7 * months.slice(0, i).reduce((a, b) => a + b, 0))
    expect(starts.map(day => conventionalMonthWeek(day))).toEqual(months.map((_, i) => ({ month: i + 1, weekOfMonth: 1 })))
    expect(starts.map(day => conventionalMonthWeek(day + 7 * months[starts.indexOf(day)] - 1).weekOfMonth)).toEqual(months)
    expect([1, 6, 7, 8].map(getDayType)).toEqual([0, 5, 6, 0])
  })

  // Printed examples: iteration, legal start hour, column of the scenario table.
  // The table also prints iteration 8759 as legal 1h–2h, column 2. The winter offset of one hour (p. 31) gives 0h, column 1,
  // and the same table gives 7032 → 1h. The text contradicts itself there, so no value is asserted for 8759.
  it.each([[0, 1, 2], [1895, 0, 1], [1896, 2, 3], [7031, 1, 2], [7032, 1, 2]])('places iteration %i at legal hour %i, column %i', (iteration, hour, column) => {
    const time = scenarioTime(iteration)
    expect([time.hourOfDay, time.cell]).toEqual([hour, column])
  })
})

describe('equivalent adults (AIII p. 60)', () => {
  const adults = (usage, area) => OccupancyCalculator.calculateNadeq(usage, area, 1)
  // Houses, eq. 32: Nmax = 1 below 30 m²; 1.75 − 0.01875 (70 − A) below 70; 0.025 A above. Then Nmax, or 1.75 + 0.3 (Nmax − 1.75) from 1.75.
  it.each([[20, 1], [29.9, 1], [30, 1], [50, 1.375], [69, 1.73125], [70, 1.75], [100, 1.975], [120, 2.125], [200, 2.725]])('house of %d m²: %d', (area, expected) => {
    expect(adults(1, area)).toBeCloseTo(expected, 10)
  })
  // Collective housing, eqs. 35 and 36: limits 10 and 50 m², slope 0.035.
  it.each([[8, 1], [10, 1], [30, 1.375], [50, 1.75], [65, 1.9075], [100, 2.275]])('flat of %d m²: %d', (area, expected) => {
    expect(adults(2, area)).toBeCloseTo(expected, 10)
  })
})

describe('domestic hot-water demand (AIII §§9.5–9.6, pp. 1046–1056; SCN sheet MI rows 124–138)', () => {
  const emitter = (applianceClass = 'STANDARD_OR_OTHER', economic = 0, timed = 0, groupArea = 100) => prepareDhMiEcsDemand({
    kind: 'FULL_SHARE_SINGLE_HOUSE_ECS_EMITTER', emitterId: 'e', groupId: 'g', generationId: 'n', secondaryNetworkId: 's', usage: 1, groupArea,
    servedAreaShare: 1, servedDwellingCount: 1, mixingShares: { ordinary: 1 - economic - timed, economic, timed }, applianceClass, greywaterRecovery: 'NONE'
  })
  const hour = iteration => emitter().evaluate({ groupId: 'g', emitterId: 'e', endHour: iteration + 1, coldWaterBasis: 'SITE_CORRECTED', coldWater: { endHour: iteration + 1, temperature: 10 } })

  it('spreads the weekly volume over the printed hours', () => {
    const weekday = hours([[7, 0], [1, 0.028], [1, 0.029], [8, 0], [1, 0.00716666666], [3, 0.0215], [1, 0.014], [2, 0]])
    const weekend = hours([[7, 0], [1, 0.028], [1, 0.029], [8, 0], [2, 0.01146666666], [1, 0.0286666666], [1, 0.022], [1, 0.01146666666], [2, 0]])
    const expected = [weekday, weekday, weekday, weekday, weekday, weekend, weekend]
    // Second week of January, legal hour = iteration + 1.
    expect(differences(expected, (day, h) => hour((7 + day) * 24 + h - 1).weeklyFactor)).toEqual([])
  })

  it('corrects each month and week', () => {
    const rows = [[1.05, 1.05, 1.05, 1.05], [1.05, 1.05, 1.05, 1.05], [1.05, 1.05, 1.05, 1.05, 1.05], [1, 0.95, 0.95, 0.95],
      Array(5).fill(0.95), Array(4).fill(0.95), Array(4).fill(0.95), Array(5).fill(0.95), Array(4).fill(0.95),
      Array(4).fill(1.05), Array(5).fill(1.05), [1.05, 1.05, 1.05, 0]]
    const actual = rows.map((row, month) => row.map((_, w) => hour((7 * (rows.slice(0, month).flat().length + w) + 2) * 24 + 12).annualFactor))
    expect(actual).toEqual(rows)
    // The last 25 hours of the year come after the 52 weeks and take the first of January (AMB-315).
    expect(new Set(Array.from({ length: 25 }, (_, i) => hour(8735 + i).annualFactor))).toEqual(new Set([1.05]))
  })

  it('needs min(392; 40 A / Nadeq) litres at 40 °C per adult and week (eq. 1686), reduced by fittings (tables 273–275)', () => {
    expect(emitter().correctedWeeklyMixed40Litres).toBeCloseTo(392 * 1.975, 8)
    expect(emitter('STANDARD_OR_OTHER', 0, 0, 5).correctedWeeklyMixed40Litres).toBeCloseTo(200, 8)
    for (const [appliance, gain] of [['SHOWERS_ONLY', 0.05], ['SMALL_BATH', 0.025], ['STANDARD_OR_OTHER', 0], ['LARGE_BATH', -0.025]]) {
      expect(emitter(appliance).correction, appliance).toBeCloseTo(1 - 0.8 * gain, 12)
    }
    expect(emitter('STANDARD_OR_OTHER', 1).correction).toBeCloseTo(0.95, 12)
    expect(emitter('STANDARD_OR_OTHER', 0, 1).correction).toBeCloseTo(0.93, 12)
    // Eq. 1680 with 1 kg/L and 1.163 Wh/(kg·K): Monday 7h of the second week, water at 10 °C.
    expect(hour(7 * 24 + 6).energyDemand).toBeCloseTo(1.163 * 392 * 1.975 * 1.05 * 0.028 * 30, 6)
  })
})

describe('artificial lighting and daylight (AIII §7.1, pp. 479–501)', () => {
  it('uses the conventional values of a dwelling (pp. 479, 481 and 500)', () => {
    expect([light.RESIDENTIAL_PECL_TOT_W_PER_M2, light.RESIDENTIAL_PECL_AUX_W_PER_M2, light.RESIDENTIAL_C1, light.RESIDENTIAL_RATIO_ECL_NAT]).toEqual([1, 0, 0.9, 1])
    expect([light.RGR_A_AT, light.SEUIL_AUTO_LUMI_LUX, light.EI_MIN_LUX, light.PART_RESID_GRAD]).toEqual([4.5, 300, 100, 0.15])
    expect([light.CREC_ECL_CONV, light.CREC_ECL_RAD, light.CREC_ECL_NON_EMIS]).toEqual([0.5, 0.5, 0])
  })

  // Figure 86, p. 501: straight lines through (0; 1) (100; 1) (200; 0.05) (2800; 0), then 0.
  it.each([[0, 1], [100, 1], [150, 0.525], [200, 0.05], [1500, 0.025], [2800, 0], [5000, 0]])('dwelling, %i lux of daylight: C2 = %d', (lux, expected) => {
    expect(light.c2Residential(lux)).toBeCloseTo(expected, 12)
  })

  // Table 79, pp. 496–497, by type of control and with a reference level of 300 lux or 1000 lux.
  it.each([
    [0, 300, 5000, 1], [1, 300, 0, 1], [1, 300, 100, 1], [1, 300, 400, 0.65], [1, 300, 700, 0.3], [1, 300, 1750, 0.15], [1, 300, 2800, 0],
    [2, 300, 100, 1], [2, 300, 200, 0.575], [2, 300, 300, 0.15], [2, 300, 600, 0.15], [2, 300, 601, 0], [3, 300, 299, 1], [3, 300, 301, 0]
  ])('control %i, reference %i lux, daylight %i lux: C2 = %d', (control, reference, lux, expected) => {
    expect(light.c2Generic(lux, control, reference)).toBeCloseTo(expected, 12)
  })

  it('reflects light with the coefficients of pp. 479 and 483–484', () => {
    // Side-lit and roof-lit rooms: floor, walls, ceiling, wall-to-floor ratio, then form factors of the window and of the ceiling.
    const k = (floor, walls, ceiling, ratio, window, top) => {
      const mean = (floor + ratio * walls + ceiling) / (2 + ratio)
      const inter = mean / (1 - mean) / 4.5
      return [floor * inter, window + inter, ceiling * top + ceiling * inter]
    }
    const values = object => [object.k1, object.k2, object.k3]
    const close = (actual, expected) => actual.forEach((value, i) => expect(value).toBeCloseTo(expected[i], 12))
    close(values(light.computeKConstants({ rosol: 0.2, romurs: 0.5, roplafond: 0.7, rmursol: 2.5, ffBaiePlanUtile: 0.3, ffPlafondPlanUtile: 0.6, rgrAAt: 4.5 })), k(0.2, 0.5, 0.7, 2.5, 0.3, 0.6))
    expect([light.REFLECTANCES_PV, light.REFLECTANCES_GV]).toEqual([
      { rosol: 0.2, romurs: 0.5, roplafond: 0.7, rmursol: 2.5 }, { rosol: 0.2, romurs: 0.5, roplafond: 0.5, rmursol: 0.5 }])
  })

  it('turns irradiance into light with the polynomial of p. 32', () => {
    // The unit of x (degrees) is not printed: see AMB-027 in the documentation. The coefficients are.
    const p = x => -1.0375321e-8 * x ** 6 + 2.90312257e-6 * x ** 5 - 3.31804423e-4 * x ** 4 + 1.99283162e-2 * x ** 3 - 6.72171072e-1 * x ** 2 + 12.4650445 * x + 2.38954889
    for (const x of [1, 5, 10, 20, 35, 50, 65]) expect(directLuminousEfficacy(x), `${x}°`).toBeCloseTo(p(x), 9)
    expect([0, 0.9, 1, 60, 120, 121, 800].map(diffuseLuminousEfficacy)).toEqual([124, 124, 116, 116, 116, 128, 128])
  })
})

describe('equation of time', () => {
  // The legal text gives no formula: its weather files carry the angles. These are astronomical facts, to half a minute:
  // the sun is about 14.2 min late around 11 February, 3.7 min early on 14 May, 6.5 min late on 26 July and 16.4 min early on 3 November.
  it.each([[42, -14.2], [134, 3.7], [207, -6.5], [307, 16.4]])('day %i: %d minutes', (dayOfYear, minutes) => {
    const { hourAngle } = calculateSolarPosition({ latitude: 0.8, longitude: 0, timeZone: 0, dayOfYear, hour: 12 })
    expect(Math.abs(hourAngle * 180 / Math.PI * 4 - minutes)).toBeLessThan(0.5)
  })
})
