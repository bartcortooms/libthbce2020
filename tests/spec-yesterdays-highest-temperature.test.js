// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { DhOperativeDayMaximum } from '../dist/method/core/solar/dh-manual-shutter.js'

const cases = name => JSON.parse(readFileSync(new URL(`../spec/vectors/${name}.json`, import.meta.url), 'utf8'))

/**
 * The library keeps its maxima itself, from the first hour of the year on. So this plays the year up to the hour of the case, with
 * temperatures that lead to the two values that the case remembers.
 */
function played (g) {
  const last = (g.j - 1) * 24 + g.IHJ
  // The hour of the latest change of day before this hour. The first hour of the year is none.
  const latest = last - 1 - ((last - 2) % 24)
  const handover = latest === 1 ? 0 : latest
  const day = new DhOperativeDayMaximum({ groupId: 'group' })
  let found
  for (let hour = 1; hour <= last; hour++) {
    const celsius = hour === last ? g.theta_op_1 : hour > handover ? g.Topjmax_previous : g.Topj_1_max_previous
    found = day.advance({ groupId: 'group', endHour: hour, previous: { endHour: hour - 1, operativeTemperature: celsius + 273.15 } })
  }
  return found
}

describe('the highest temperature of the day before', () => {
  const { absolute, cases: all } = cases('yesterdays-highest-temperature')
  for (const { id, given, expect: wanted } of all.filter(item => !item.readings && item.expect !== 'refused')) {
    it(`agrees on ${id}`, () => {
      expect(Math.abs(played(given) - wanted.Topj_1_max)).toBeLessThanOrEqual(absolute)
    })
  }
})
