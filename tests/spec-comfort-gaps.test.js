// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { iterationAtLegalHourOfYear } from '../dist/method/core/calendar/conventional-calendar.js'
import { SeasonAuthorizationThB } from '../dist/method/core/seasonal/season-authorization-thb.js'

const { cases } = JSON.parse(readFileSync(new URL('../spec/vectors/comfort-gaps.json', import.meta.url), 'utf8'))

/** The sums of the library on a day whose only hour is that of the case. It has no function that gives the gap of one hour. */
function sumsOf (day, given) {
  const season = new SeasonAuthorizationThB({ areaM2: 100, heatingSetpointC: given.theta_iich, coolingSetpointC: given.theta_iifr, nbHOccRef: 100, runningMeanC: Array(365).fill(given.theta_rm) })
  const hour = (iteration, occupied, thetaOpZeroPowerC) => season.pushHour({ iteration, occupied, thetaOpZeroPowerC, qSysChWh: 0, qSysFrWh: 0 })
  // The library starts the sum of the cold gaps once it has stopped the heating in summer.
  if (day > 200) hour(iterationAtLegalHourOfYear(24 * 199 + 9) - 1, false, given.theta_iich)
  hour(iterationAtLegalHourOfYear(24 * (day - 1) + 9) - 1, given.i_occ_zone === 1, given.theta_op_moy_0_0)
  return season.getDiagnostics()
}

describe('the gaps of a group in an hour', () => {
  for (const { id, given, expect: wanted, readings } of cases.filter(item => item.expect !== 'refused')) {
    it(`agrees on the cold gap of ${id}`, () => {
      expect(sumsOf(253, given).mgDhCh).toBeCloseTo(wanted.dtheta_op_inc_cons_ch, 9)
    })
    // The library takes the gap of category 1 (AMB-052), and the whole of it (AMB-036), as the cases with a reading do.
    // The others keep the half that Eq. 61 prints.
    it(`${readings ? 'agrees on' : 'counts the whole of'} the warm gap of ${id}`, () => {
      const factor = readings ? 1 : 2
      expect(sumsOf(8, given).mgDhFr).toBeCloseTo(factor * wanted.dtheta_op_inc_C1_fr, 9)
    })
  }
  // The library does not calculate the gaps above the setpoint and above the limits of the other two categories.
})
