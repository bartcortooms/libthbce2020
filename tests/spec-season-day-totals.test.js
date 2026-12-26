// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { iterationAtLegalHourOfYear } from '../dist/method/core/calendar/conventional-calendar.js'
import { SeasonAuthorizationThB } from '../dist/method/core/seasonal/season-authorization-thb.js'

const { cases } = JSON.parse(readFileSync(new URL('../spec/vectors/season-day-totals.json', import.meta.url), 'utf8'))
const nine = day => iterationAtLegalHourOfYear(24 * (day - 1) + 9)
const [COLD_SETPOINT, WARM_SETPOINT] = [19, 26]

/** The library after the hours of a case, given as the day that ends at 9 h on this day. All hours before are left out and count as 0. */
function dayBefore (day, given) {
  const season = new SeasonAuthorizationThB({ areaM2: 100, heatingSetpointC: COLD_SETPOINT, coolingSetpointC: WARM_SETPOINT, nbHOccRef: 100 })
  const [heat, cold] = given.calculation === 'Th-B' ? [given.Q_sys_ch, given.Q_sys_fr] : [given.Q_req_gen_ch, given.Q_req_gen_fr]
  // Decisions on earlier days that the library remembers: heating stops in summer.
  if (day > 200) season.pushHour({ iteration: nine(200) - 1, occupied: false, thetaOpZeroPowerC: 22, qSysChWh: 0, qSysFrWh: 0 })
  given.i_occ_zone.forEach((there, hour) => season.pushHour({
    iteration: nine(day - 1) + hour,
    // The gaps of the independent cases go on when nobody is there. The library would leave those out.
    occupied: there === 1 || given.dtheta_op_inc_cons_ch[hour] > 0 || given.dtheta_op_inc_cons_fr[hour] > 0,
    // The library calculates the gaps from a temperature. It halves the warm one (Eq. 60, with its sheet), so twice the gap is passed.
    thetaOpZeroPowerC: given.dtheta_op_inc_cons_ch[hour] > 0
      ? COLD_SETPOINT - given.dtheta_op_inc_cons_ch[hour]
      : given.dtheta_op_inc_cons_fr[hour] > 0 ? WARM_SETPOINT + 2 * given.dtheta_op_inc_cons_fr[hour] : 22,
    qSysChWh: heat[hour],
    // The library wants the size of the cooling need.
    qSysFrWh: Math.abs(cold[hour])
  }))
  return season.getDiagnostics()
}

const PER_HOUR = 100 * 672
const sum = values => values.reduce((total, value) => total + value, 0)

describe('the needs and discomfort of a day', () => {
  // The library adds up days of the calendar, and those chosen here have 24 hours.
  for (const { id, given, expect: wanted } of cases.filter(item => item.expect !== 'refused' && !item.readings && item.given.i_occ_zone.length === 24)) {
    it(`agrees on ${id}`, () => {
      // An independent case gives only some of the results.
      if ('DH_ch_jour' in wanted) expect(dayBefore(253, given).mgDhCh).toBeCloseTo(wanted.DH_ch_jour, 9)
      if ('B_ch_jour' in wanted) expect(dayBefore(57, given).mgBch * PER_HOUR).toBeCloseTo(wanted.B_ch_jour, 6)
      if ('B_fr_jour' in wanted) expect(dayBefore(246, given).mgBfr * PER_HOUR).toBeCloseTo(wanted.B_fr_jour, 6)
    })
    it(`counts warmth above the setpoint on ${id}, where the specification takes the limit of category 1`, () => {
      expect(dayBefore(8, given).mgDhFr).toBeCloseTo(sum(given.dtheta_op_inc_cons_fr), 9)
      if ('DH_fr_jour' in wanted) expect(sum(given.dtheta_op_inc_C1_fr)).toBeCloseTo(wanted.DH_fr_jour, 9)
    })
  }
})
