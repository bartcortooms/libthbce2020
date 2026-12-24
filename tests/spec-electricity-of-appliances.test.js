// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { InternalGainsCalculator } from '../dist/method/core/internal-gains/internal-gains-calculator.js'
import { ConstantSchedule } from '../dist/method/core/internal-gains/schedules.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/electricity-of-appliances.json', import.meta.url), 'utf8'))

/** The library takes the heat of the devices for their electricity. Its calculator knows one kind of room, so a zone is the sum of a calculation for each. */
const library = given => given.A_l.reduce((sum, area, i) => {
  const calculator = new InternalGainsCalculator({
    schedule: new ConstantSchedule(0, given.t_a_ch[i] * given.t_s_ch[i], 0),
    occupancy: { density: 0, heatGainAwake: 0, humidityAwake: 0 },
    equipment: { powerDensityNominal: given.Q_max_proc[i] },
    lighting: { powerDensity: 0, convectiveFraction: 0.5, radiativeFraction: 0.5 }
  }, area)
  return sum + calculator.calculateGains(1, 1).equipment
}, 0)

describe('electricity of furniture and appliances', () => {
  // The library has no result per m² and year. It does not refuse what lies outside the domain.
  const comparable = cases.filter(({ expect: wanted }) => wanted !== 'refused' && wanted.W_cef_mobilier !== undefined)

  it('compares most of the cases', () => expect(comparable.length).toBeGreaterThan(80))

  for (const { id, given, expect: wanted } of comparable) {
    it(`agrees on ${id}`, () => {
      expect(Math.abs(library(given) - wanted.W_cef_mobilier)).toBeLessThan(absolute * Math.max(1, wanted.W_cef_mobilier))
    })
  }
})
