// Start and stop of the heating and cooling seasons in Th-B, on invented hourly sequences.
// The rules come from Annexe III §§4.5–4.6 (consolidated edition, pp. 75–94), not from src/. Each expected day is worked out
// beside its sequence from table 8: 40 °C·h to start, a mean of 2 Wh/m² to stop, one restart. Setpoints are 19 and 26 °C.
import { describe, expect, it } from 'vitest'
import { runningMeanByDay } from '../dist/method/core/climate/running-mean.js'
import { ResidentialThCSeason } from '../dist/method/simulation/thc-hourly-controls.js'
import { SeasonAuthorizationThB } from '../dist/method/core/seasonal/season-authorization-thb.js'
import { SeasonAuthorizationThD } from '../dist/method/core/seasonal/season-authorization-thd.js'

const HOURS = 8760
/** Day of the year of an iteration, on the UTC clock of the weather. */
const day = iteration => Math.floor(iteration / 24) + 1
const comfortable = () => 21
const none = () => 0

/** Run a year. Temperature is the operative temperature without heating or cooling, needs are in Wh/m². */
function year ({ temperature = comfortable, heating = none, cooling = none, occupied = () => true, area = 100, runningMean = () => 0, coolingStart, heatingStart, week = 168 }) {
  const seasons = new SeasonAuthorizationThB({ areaM2: area, heatingSetpointC: 19, coolingSetpointC: 26, nbHOccRef: week,
    runningMeanC: Array.from({ length: 365 }, (_, i) => runningMean(i + 1)), coolingStart, heatingStart })
  const types = Array.from({ length: HOURS }, (_, iteration) => seasons.pushHour({
    iteration, occupied: occupied(iteration), thetaOpZeroPowerC: temperature(iteration), qSysChWh: heating(iteration) * area, qSysFrWh: cooling(iteration) * area
  }).seasonType)
  return { ...seasons.getSeasonDates(), types }
}

describe('heating season (§4.6.3, eqs. 76 to 81)', () => {
  it('is always on to day 56 and off from day 183 to day 252, whatever the needs', () => {
    expect(year({ temperature: () => 9, heating: () => 30 })).toMatchObject({ heatingEndDay: 183, heatingStartDay: 253 })
    expect(year({}).heatingEndDay).toBe(57)
  })

  it('stops when the mean need of four weeks is 2 Wh/m² or less (eq. 78)', () => {
    expect(year({ heating: () => 2 }).heatingEndDay).toBe(57)
    expect(year({ heating: () => 2.01 }).heatingEndDay).toBe(183)
    // The need is a mean per m²: the size of the dwelling does not count.
    expect(year({ heating: () => 2.01, area: 250 }).heatingEndDay).toBe(183)
    // 10 Wh/m² to day 59. The mean of 672 h reaches 2 when at most 134.4 h of need are left in the window that ends at 9h:
    // 1416 + 672 − 24 (d − 1) − 7 ≤ 134.4, so d = 83.
    expect(year({ heating: iteration => day(iteration) <= 59 ? 10 : 0 }).heatingEndDay).toBe(83)
  })

  // A constant deficit x from day 252, dwelling always occupied. After n days the sum is 24 n x. The threshold is
  // 40 × max(0.5; n/28): 20 °C·h for the first 14 days, then 1.43 n. The sum starts at 9h on day 252 (eqs. 68 and 81).
  it.each([
    [0.5, 254], // 12 n ≥ 20: n = 2
    [0.1, 261], // 2.4 n ≥ 20: n = 9. A threshold of 45 would give 10.
    [0.07, 264], // 1.68 n ≥ 20: n = 12
    [0.06, 266], // 1.44 n ≥ 20: n = 14
    [0.05, undefined] // 1.2 n never catches up with 1.43 n
  ])('starts again in autumn after a deficit of %d °C: day %s', (deficit, expected) => {
    expect(year({ temperature: iteration => day(iteration) >= 252 ? 19 - deficit : 21 }).heatingStartDay).toBe(expected)
  })

  it('counts discomfort only while someone is home (eq. 60)', () => {
    // Occupied 12 h a day: 6 n ≥ 20 with a deficit of 0.5 °C, so n = 4.
    const occupied = iteration => iteration % 24 < 12
    expect(year({ temperature: iteration => day(iteration) >= 252 ? 18.5 : 21, occupied }).heatingStartDay).toBe(256)
    expect(year({ temperature: iteration => iteration % 24 < 12 ? 21 : 5, occupied }).heatingStartDay).toBeUndefined()
  })

  it('restarts once in spring after a cold spell, for a week at least, and not a second time', () => {
    // Off from day 83 as above. 2 °C too cold on days 101 to 109: at 9h on day 101 the sum is 14 °C·h for a threshold of
    // 40 × 18/28 = 25.7, and on day 102 it is 62 for 27.1. No need follows, so heating stops after seven days on: day 109.
    const cold = iteration => (day(iteration) >= 101 && day(iteration) <= 109) || (day(iteration) >= 130 && day(iteration) <= 150)
    const { types, heatingEndDay } = year({ heating: iteration => day(iteration) <= 59 ? 10 : 0, temperature: iteration => cold(iteration) ? 17 : 21 })
    const on = Array.from({ length: 182 }, (_, i) => i + 1).filter(d => types[24 * d - 1] === 3)
    expect(on.filter(d => d > 60)).toEqual([...Array.from({ length: 22 }, (_, i) => 61 + i), 102, 103, 104, 105, 106, 107, 108])
    expect(heatingEndDay).toBe(109)
  })

  // Our hypothesis HEATING_START_SUM (AMB-625), with somebody always home. 9h on day 252 is iteration 6031 in summer time. The clock changes back on day 302.
  describe('by the hypothesis for its first day', () => {
    const both = given => [year(given), year({ ...given, heatingStart: 'OWN_HYPOTHESIS:HEATING_START' })].map(({ heatingStartDay }) => heatingStartDay)
    it('takes the temperature of the hour before, and leaves out the last hour', () => {
      // 5 °C too cold from 5h UTC on day 255. At 9h, 7h UTC, on that day the text has 2 × 5 = 10 and on day 256 130. The limit is 20.
      // At 11 °C too cold the text has 22 on day 255. The hour before leaves 11 of it, and without the last hour nothing.
      const from = deficit => ({ temperature: iteration => iteration >= 254 * 24 + 5 ? 19 - deficit : 21 })
      expect(both(from(5))).toEqual([256, 256])
      expect(both(from(11))).toEqual([255, 256])
    })
    it('keeps the first two days in the sum', () => {
      // 1.3 °C too cold in 12 hours of the first day of the sum, 15.6 °C·h, and in 22 hours before 9h on day 286, 28.6 °C·h.
      // Four weeks hold only the 28.6, under a limit of 40. By the hypothesis both count, 44.2, and the limit is 40 × (48 + 648)/672 = 41.4.
      const cold = iteration => (iteration >= 6040 && iteration < 6052) || (iteration >= 284 * 24 + 7 && iteration < 285 * 24 + 5)
      expect(both({ temperature: iteration => cold(iteration) ? 17.7 : 21 })).toEqual([undefined, 286])
    })
  })

  it('changes at 9h, legal time', () => {
    // Day 57 is in winter time, one hour ahead of the weather clock: 9h is iteration 56 × 24 + 8. Each hour returns the season
    // of the next one, so the change shows on the hour before.
    const { types } = year({})
    expect([types[56 * 24 + 6], types[56 * 24 + 7]]).toEqual([3, 2])
  })
})

describe('the running mean of the outdoor temperature (eq. 57)', () => {
  it('starts at 0 °C and takes a fifth of the day before', () => {
    // Days of 10, 20 and 5 °C on average: 0, then 0.2 × 10 = 2, 0.8 × 2 + 0.2 × 20 = 5.6 and 0.8 × 5.6 + 0.2 × 5 = 5.48.
    const hours = [10, 20, 5, 0].flatMap(mean => Array.from({ length: 24 }, (_, i) => mean + (i % 2 ? 3 : -3)))
    const means = runningMeanByDay(hours, 0)
    expect(means).toHaveLength(4)
    for (const [i, wanted] of [0, 2, 5.6, 5.48].entries()) expect(means[i]).toBeCloseTo(wanted, 12)
  })
})

describe('cooling season (§4.6.3, eqs. 87 to 90)', () => {
  it('is always on from day 183 to day 245, and stops from day 246 for lack of need', () => {
    expect(year({})).toMatchObject({ coolingStartDay: 183, coolingEndDay: 246 })
  })

  // A constant excess x from the first day, in cool weather. The whole of it counts: see AMB-036 in the documentation.
  // After n days from 9h on day 7 the sum is 24 n x, for the same threshold as heating.
  it.each([
    [0.5, 9], // 12 n ≥ 20: n = 2
    [0.1, 16], // 2.4 n ≥ 20: n = 9. A threshold of 45 would give 10.
    [0.05, 183] // 1.2 n never catches up: the fixed date applies
  ])('starts after an excess of %d °C: day %i', (excess, expected) => {
    expect(year({ temperature: () => 26 + excess }).coolingStartDay).toBe(expected)
  })

  // Eq. 58 for category 1, which tables 9 and 10 give to every use: 0.33 θrm + 20.8 °C, and at least 26 (AMB-052).
  // At θrm = 20 the limit is 27.4 °C, and at 15.7 it would be 25.98.
  it.each([
    [27.9, 20, 9], // 0.5 above the limit: 12 n ≥ 20, n = 2
    [27.5, 20, 16], // 0.1 above it: n = 9. The setpoint would give 1.5, and day 8.
    [27.3, 20, 183], // under the limit, though 1.3 above the setpoint
    [26.1, 15.7, 16] // 0.1 above the setpoint, which is the higher of the two
  ])('counts what is above the limit of category 1: at %d °C with a running mean of %d °C, day %i', (temperature, mean, expected) => {
    expect(year({ temperature: () => temperature, runningMean: () => mean }).coolingStartDay).toBe(expected)
  })
  it('takes the running mean of the weather day, which begins at 1h legal time in winter', () => {
    // 28 °C in the rooms. The mean is 30 on day 7, with a limit of 30.7, and 0 from day 8. At 9h on day 8 only the 8 hours of
    // that day count: 8 × 2 = 16 of the 20 °C·h. On day 9 it is 64.
    expect(year({ temperature: () => 28, runningMean: d => d <= 7 ? 30 : 0 }).coolingStartDay).toBe(9)
  })
  it('counts warmth only while someone is home (eq. 61)', () => {
    // Occupied 12 h a day, 0.5 °C too warm: 6 n ≥ 20, so n = 4.
    const occupied = iteration => iteration % 24 < 12
    expect(year({ temperature: () => 26.5, occupied }).coolingStartDay).toBe(11)
    expect(year({ temperature: iteration => iteration % 24 < 12 ? 21 : 40, occupied }).coolingStartDay).toBe(183)
  })

  // Our hypothesis COOLING_START_THRESHOLD (AMB-590): 27 days instead of 28, 40 × max(0.5; (occupied hours + 152 × 168/132)/672), the
  // temperature of the hour before. The hours count from 9h on day 7, iteration 152. With somebody always home the limit is 40 × 841.45/672 = 50.09.
  // Summer time: 9h is the 8th hour of the day on the clock of the weather, and 7 hours of the day come before it.
  describe('by the hypothesis for its first day', () => {
    const coolingStart = 'OWN_HYPOTHESIS:COOLING_START', both = given => [year(given), year({ ...given, coolingStart })].map(({ coolingStartDay }) => coolingStartDay)
    it('adds 152 hours to the occupied ones, for the 132 of a home', () => {
      // 0.6 °C too warm from day 101. At 9h on day 101 + n, 24 n + 7 hours count, and 24 n + 6 with the hour before:
      // 0.6 × 79 = 47.4 on day 104 passes 40. 0.6 × 78 = 46.8 does not pass 50.09, and 0.6 × 102 = 61.2 on day 105 does.
      expect(both({ temperature: iteration => day(iteration) >= 101 ? 26.6 : 21 })).toEqual([104, 105])
      // The same excess all year: 648 × 0.0773 = 50.090 is enough and 648 × 0.07725 = 50.058 is not. With 151 hours it
      // would be, and with 153 neither. The 27 days are complete on day 34.
      expect([26.0773, 26.07725].map(t => year({ temperature: () => t, coolingStart }).coolingStartDay)).toEqual([34, 183])
    })
    it('adds the same share of the week of an office', () => {
      // 10 hours on five days of seven, and 1 °C too warm from day 101: 10 °C·h more after each day of work, 101, 102 and 105 to 109.
      // By the text 200 hours give 40, which is there on day 107. By the rule 27 days have 190 hours on day 108, so 40 × (190 + 152 × 50/132)/200 = 49.5,
      // and 50 is enough. With all 152 hours it would be 68.4 that day, and day 113.
      const occupied = iteration => day(iteration) % 7 < 5 && iteration % 24 >= 9 && iteration % 24 < 19
      expect(both({ temperature: iteration => day(iteration) >= 101 ? 27 : 21, occupied, week: 50 })).toEqual([107, 108])
    })
    it('counts 27 days', () => {
      // Two warm days, 101 and 128, with 24 × 1.5 = 36 °C·h each. The text still has all of the first and 7 h of the second
      // at 9h on day 128: 46.5. The 27 days have 18 h and 6 h there, so 36, and only the second day on day 129. With 28 days
      // that would be 27 + 36 = 63.
      expect(both({ temperature: iteration => [101, 128].includes(day(iteration)) ? 27.5 : 21 })).toEqual([128, 183])
    })
    // At home from 0h to 12h, half of the hours, so the limits are 20 and 40 × (324 + 193.45)/672 = 30.8. One hour a day is 11 °C too warm.
    const occupied = iteration => iteration % 24 < 12, warmAt = hour => iteration => day(iteration) >= 101 && iteration % 24 === hour ? 37 : 21
    it('takes the temperature of the hour before the one in which somebody is home', () => {
      // The last hour of the day: nobody is home, but somebody is in the next one. 11, 22 and 33 on days 102, 103 and 104.
      expect(both({ temperature: warmAt(23), occupied })).toEqual([183, 104])
      // The last hour with somebody home: 11 and 22 on days 102 and 103. Nobody is home in the next one.
      expect(both({ temperature: warmAt(11), occupied })).toEqual([103, 183])
    })
    it('compares it with the limit of the hour in which somebody is home', () => {
      // The limit is 53.8 °C on odd days and 26 on even ones. The last hour of day 101 counts on day 102 with the limit of
      // that day: 11, 22 and 33 on days 102, 104 and 106. With its own limit it would be 103, 105 and 107.
      expect(year({ temperature: warmAt(23), occupied, runningMean: d => d % 2 ? 100 : 0, coolingStart }).coolingStartDay).toBe(106)
    })
    it('counts from day 7 on, as the text does', () => {
      // 0.2 °C too warm: 4.8 (j − 7) ≥ 20 on day 12. The 120 hours since 9h on day 7 and 193.45 more are less than half of 672, so
      // the limit is 20 too. With all 272 hours of the year it would be 40 × 465.45/672 = 27.7, and with their warmth the start would be day 8.
      expect(both({ temperature: () => 26.2 })).toEqual([12, 12])
    })
    it('leaves the later dates alone', () => {
      expect(both({})).toEqual([183, 183])
      const { coolingEndDay, heatingStartDay } = year({ temperature: iteration => day(iteration) >= 252 ? 18.5 : 21, coolingStart })
      expect([coolingEndDay, heatingStartDay]).toEqual([246, 254])
    })
  })

  it('stops for good when the mean need of four weeks is 2 Wh/m² or less (eq. 90)', () => {
    // 5 Wh/m² to day 259: 268.8 h of need may be left. 6216 + 672 − 24 (d − 1) − 7 ≤ 268.8, so d = 277.
    const needs = iteration => day(iteration) <= 259 || day(iteration) > 290 ? 5 : 0
    const { types, coolingEndDay } = year({ cooling: needs })
    expect(coolingEndDay).toBe(277)
    expect(types.slice(277 * 24)).toEqual(Array(HOURS - 277 * 24).fill(2))
  })
})

describe('season type (table 11)', () => {
  it('is 1 cooling, 2 neither, 3 heating and 4 both', () => {
    const { types } = year({ temperature: () => 27, heating: () => 10, cooling: () => 10 })
    // Heating by convention in January; both once 24 n ≥ 20, on day 8; cooling alone from day 183.
    expect([types[0], types[24 * 9], types[24 * 200]]).toEqual([3, 4, 1])
    expect(year({}).types[24 * 100]).toBe(2)
  })
})

describe('cooling season in Th-D (§4.6.3.2, eqs. 87 to 90, AMB-088)', () => {
  /** A year of a group that is never cooled. `period` says which days, on the weather clock, lie in the adaptive comfort period. */
  function summer ({ temperature = comfortable, period = () => false }) {
    const hourlyControls = Array.from({ length: HOURS }, (_, iteration) => ({ adaptivePeriod: period(day(iteration)), heatingSetpointC: 19, coolingSetpointC: 26 }))
    const seasons = new SeasonAuthorizationThD({ topology: 'ISOLATED_DIRECT_ELECTRIC_GROUP', areaM2: 100, nbHOccRef: 168, hourlyControls, runningMeanC: Array(365).fill(0) })
    const types = Array.from({ length: HOURS }, (_, iteration) => seasons.pushHour({ iteration, occupied: true, thetaOpZeroPowerC: temperature(iteration), qSysChWh: 0 }).seasonType)
    return { ...seasons.getSeasonDates(), types }
  }
  const between = (first, last) => d => d >= first && d <= last

  it('opens on the first day of the adaptive comfort period, at 9h, and stays open when the period pauses', () => {
    const { coolingStartDay, types } = summer({ period: d => between(140, 145)(d) || between(160, 250)(d) })
    expect(coolingStartDay).toBe(140)
    // Day 140 is in summer time, two hours ahead of the weather clock: 9h is iteration 139 × 24 + 7.
    expect([types[139 * 24 + 5], types[139 * 24 + 6]]).toEqual([2, 1])
    expect(new Set(types.slice(139 * 24 + 6, 250 * 24))).toEqual(new Set([1]))
  })

  it('does not open on day 8 because eq. 88 prints « ≥ 0 »: without the period or a warm sum it waits for day 183 (eq. 89)', () => {
    expect(summer({})).toMatchObject({ coolingStartDay: 183, coolingEndDay: 246 })
  })

  // The warm sum of eq. 88. As in Th-B above.
  it('opens on the warm sum or in the period, whichever comes first', () => {
    const warm = from => iteration => day(iteration) >= from ? 26.25 : 21
    // From day 100, at 1h legal time, 0.25 °C too warm: the sum at 9h is 6 (n + 8/24), with n whole days before. The threshold is
    // 40 × max(0.5; 1) = 40 after four weeks, so n = 7.
    expect(summer({ temperature: warm(100) }).coolingStartDay).toBe(107)
    expect(summer({ temperature: warm(100), period: between(104, 200) }).coolingStartDay).toBe(104)
    expect(summer({ temperature: warm(100), period: between(120, 200) }).coolingStartDay).toBe(107)
  })

  it('stays open after day 245 as long as the period lasts, and closes the day after it (eq. 90)', () => {
    expect(summer({ period: between(150, 260) }).coolingEndDay).toBe(261)
    expect(summer({ period: between(150, 240) }).coolingEndDay).toBe(246)
  })

  it('does not open in the first week, nor again once it has ended (eqs. 87 and 90)', () => {
    expect(summer({ period: between(1, 7) }).coolingStartDay).toBe(183)
    // The period reaches from the first week into day 8, the first day of eq. 88.
    expect(summer({ period: between(3, 9) }).coolingStartDay).toBe(8)
    const { coolingEndDay, types } = summer({ period: d => between(150, 248)(d) || between(255, 265)(d) })
    expect(coolingEndDay).toBe(249)
    expect(types.slice(249 * 24).every(type => type !== 1 && type !== 4)).toBe(true)
  })

  it('takes no need for cooling: nothing is cooled in Th-D (§13.5.3.1)', () => {
    const hourlyControls = Array(HOURS).fill({ adaptivePeriod: true, heatingSetpointC: 19, coolingSetpointC: 26 })
    const seasons = new SeasonAuthorizationThD({ topology: 'ISOLATED_DIRECT_ELECTRIC_GROUP', areaM2: 100, nbHOccRef: 168, hourlyControls, runningMeanC: Array(365).fill(0) })
    expect(() => seasons.pushHour({ iteration: 0, occupied: true, thetaOpZeroPowerC: 30, qSysChWh: 0, qSysFrWh: 1 })).toThrow('active cooling is disabled')
  })
})

describe('two zones on one generation that is always connected (eqs. 78 and 839 to 841, p. 88 and 554)', () => {
  const timetable = { heatingC: 19, coolingC: 26, referenceWeekOccupiedHours: 168, at: () => ({ heating: 19, cooling: 26, occupied: true }) }
  /** The days on which each zone is in a heating season of its own that its equipment follows, up to day 100. No zone ever needs heat. `cold`: how much each is too cold from 9h on day 70. */
  function ownDays(cold, hypothesis) {
    const own = [[], []]
    const zones = own.map((mine, i) => new ResidentialThCSeason(100, [], 0, 'UNCOOLED', Array(8760).fill(0), { own: mine, others: hour => own[1 - i][hour] === true }, hypothesis, timetable))
    for (let iteration = 0; iteration < 100 * 24; iteration++) for (const [i, zone] of zones.entries())
      zone.append({ iteration, occupied: true, thetaOpZeroPowerC: iteration >= 69 * 24 + 8 ? 19 - cold[i] : 21, qSysChWh: 0 })
    return own.map(mine => mine.filter((_, hour) => hour % 24 === 0).flatMap((on, d) => on && d >= 57 ? [d + 1] : []))
  }
  const days = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i)

  it.each([undefined, 'OWN_HYPOTHESIS:EQUIPMENT_FOLLOWS_AT_ONCE'])('lets a zone restart only after a day on which nothing heated it (%s)', hypothesis => {
    // Both stop at 9h on day 57. The first zone is 2 °C too cold from day 70: 48 °C·h on day 71, for a threshold of 20. It is on for seven days,
    // so its heaters run on days 72 to 78, and those of the second zone with them. The second gathers 7.2 °C·h a day: 14.4 on day 72, and 21.6 on
    // day 73 would pass 21.4. But the heating ran on the day before, and does until day 78. The sum begins again on day 80: 7.2, 14.4 and 21.6 on day 82.
    expect(ownDays([2, 0.3], hypothesis)).toEqual([days(72, 78), days(83, 89)])
    // Without the other zone the second starts on day 73.
    expect(ownDays([-2, 0.3], hypothesis)).toEqual([[], days(74, 80)])
  })

  it.each([[undefined, 71 * 24], ['OWN_HYPOTHESIS:EQUIPMENT_FOLLOWS_AT_ONCE', 70 * 24 + 8]])('heats the other zone from the hour in which the heaters of the first follow its season (%s)', (hypothesis, from) => {
    // The first zone restarts at 9h on day 71, as above. The second never asks for heat itself.
    const own = [[], []], heated = [], cold = [2, -2]
    const zones = own.map((mine, i) => new ResidentialThCSeason(100, [], 0, 'UNCOOLED', Array(8760).fill(0), { own: mine, others: hour => own[1 - i][hour] === true }, hypothesis, timetable))
    for (let iteration = 0; iteration < 75 * 24; iteration++) {
      if (iteration > 60 * 24) heated.push(zones.map(zone => zone.effectiveForNextHour().authorized))
      for (const [i, zone] of zones.entries()) zone.append({ iteration, occupied: true, thetaOpZeroPowerC: iteration >= 69 * 24 + 8 ? 19 - cold[i] : 21, qSysChWh: 0 })
    }
    expect([0, 1].map(i => 60 * 24 + 1 + heated.findIndex(both => both[i]))).toEqual([from, from])
  })

  it('asks on the morning after another zone has restarted whether its heaters ran already', () => {
    // The second zone gathers 12 °C·h a day, so 24 on day 72, which is enough. The first restarts at 9h on day 71. Its heaters follow on day 72, so day 71 was a day without heating.
    expect(ownDays([2, 0.5])).toEqual([days(72, 78), days(73, 79)])
    // If they follow at once, day 71 was not. The sum begins again on day 80, and 24 is there on day 81.
    expect(ownDays([2, 0.5], 'OWN_HYPOTHESIS:EQUIPMENT_FOLLOWS_AT_ONCE')).toEqual([days(72, 78), days(82, 88)])
  })
})
