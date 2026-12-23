// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { SimulationMode } from '../dist/method/core/modes/types.js'
import { createGroupDhAccumulator } from '../dist/method/indicators/dh/group-dh.js'

const { cases } = JSON.parse(readFileSync(new URL('../spec/vectors/summer-degree-hours.json', import.meta.url), 'utf8'))
const LIMIT = 300

/**
 * The library wants a whole year, so empty hours follow those of the case. It compares kelvins: 28 and 27 °C become
 * 301.15 and 300.15, and rounding can move an hour that is exactly at a limit. So every limit is put at 300 K with the same gap to the temperature.
 */
function library (given) {
  const { add, finish } = createGroupDhAccumulator({ mode: SimulationMode.TH_D, groupId: 'group' })
  const hour = (index, gap, occupied, period) => add({
    endHour: index + 1,
    operativeTemperature: LIMIT + gap,
    correctedComfortTemperature: LIMIT,
    zoneOccupied: occupied === 1,
    adaptiveComfortPeriod: period === 1
  }).degreeHours
  const gaps = given.theta_op_end.map((end, index) => Number((end - given.theta_op_conf_ch_corr[index]).toFixed(9)))
  const added = gaps.map((gap, index) => hour(index, gap, given.i_occ_zone[index], given.is_confort_adaptatif[index]))
  for (let index = gaps.length; index < 8760; index++) hour(index, 5, 0, 0)
  return { added, ...finish() }
}

describe('the degree-hours of summer discomfort', () => {
  // The library follows the chosen readings. It has no other option. It takes true and false, so another indicator cannot be put to it.
  const asked = cases.filter(({ id, readings }) => !readings && !id.startsWith('refused'))

  it('compares most of the cases', () => expect(asked.length).toBeGreaterThan(30))

  for (const { id, given, expect: wanted } of asked) {
    it(`agrees on ${id}, in every hour and in the sums`, () => {
      const found = library(given)
      found.added.forEach((value, index) => expect(value).toBeCloseTo(wanted.DH_h[index], 9))
      expect(found.added).toHaveLength(wanted.DH_h.length)
      expect(found.degreeHours).toBeCloseTo(wanted.DH, 9)
      expect([found.hoursAtOrAboveComfort, found.hoursAtOrAboveComfortPlusOneDegree, found.hoursAtOrAboveComfortPlusTwoDegrees])
        .toEqual([wanted.Nbh_inconf, wanted.Nbh_inconf_1C, wanted.Nbh_inconf_2C])
    })
  }

  it('refuses part of a year, which the specification adds up', () => {
    const { add, finish } = createGroupDhAccumulator({ mode: SimulationMode.TH_D, groupId: 'group' })
    add({ endHour: 1, operativeTemperature: 301, correctedComfortTemperature: LIMIT, zoneOccupied: true, adaptiveComfortPeriod: true })
    expect(finish).toThrow(/requires all 8760/)
  })
})
