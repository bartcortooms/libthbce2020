// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { calculateDhAdditionalInertiaStep, resolveDhGroupInertia } from '../dist/method/core/thermal-model/dh-inertia.js'
import { DhAdditionalInertiaHistory } from '../dist/method/core/thermal-model/dh-inertia-history.js'

const cases = name => JSON.parse(readFileSync(new URL(`../spec/vectors/${name}.json`, import.meta.url), 'utf8'))
const kelvin = celsius => celsius + 273.15
const celsius = kelvin => kelvin - 273.15
const CLASSES = ['custom', 'default', 'very-light', 'light', 'medium', 'heavy']

function inertia (g) {
  const selected = (name, custom) => {
    const type = CLASSES.indexOf(name)
    return type === 0 ? { type, capacityPerArea: custom } : { type }
  }
  // A known difference: the library has 250 for the two-week class light, as Table 54 prints it (the option annexe-iii of the reading
  // capacity-of-the-class-light), and the specification 260. The rest is compared with 260.
  const twoWeeks = g.inertia_seq === 'light' ? { type: 0, capacityPerArea: 260 } : selected(g.inertia_seq, g.C_ms_surf_custom)
  return resolveDhGroupInertia({
    area: g.A_gr,
    daily: { inertiaClass: 0, customInertia: { Amq_surf: g.A_mq_surf, Cmq_surf: g.C_mq_surf } },
    sequential: twoWeeks,
    annual: selected(g.inertia_ann, g.C_ma_surf_custom),
    sequentialExchangeAreaRatio: g.A_ms_surf,
    annualExchangeAreaRatio: g.A_ma_surf
  })
}

/** One slow mass. The library keeps no temperature for a mass without any link, where the specification keeps the previous one. */
function step (parameters, previous, mean) {
  const inactive = parameters.capacityDifference === 0 && parameters.conductanceDifference === 0
  const result = calculateDhAdditionalInertiaStep(parameters, inactive
    ? { kind: 'INACTIVE' }
    : { kind: 'ACTIVE', previousTemperature: kelvin(previous), historyMean: kelvin(mean) })
  return { flow: result.heatFlow, end: inactive ? previous : celsius(result.finalTemperature) }
}

/** The library's own means. It wants every hour from the first, so hours that the case leaves out get 20 °C. */
const LEFT_OUT = 20
function libraryMeans (g) {
  const at = hour => g.theta_mq_past[g.hour - hour - 1] ?? LEFT_OUT
  const history = new DhAdditionalInertiaHistory({ groupId: 'group', initialDailyMass: kelvin(at(0)) })
  for (let hour = 1; hour < g.hour; hour++) history.push({ groupId: 'group', endHour: hour, dailyMass: kelvin(at(hour)) })
  return ['sequential', 'annual'].map(kind => celsius(history.getHistoryMean(kind, g.hour)))
}

// A known difference: the library follows Eqs. 329 and 330 as printed even if the resistance is negative. The specification
// then lets nothing flow. The slow masses of those groups are compared with the cases of the printed option.
const PRINTED = 'slow-mass-with-more-exchange-area'
const negative = given => given.A_ms_surf > given.A_mq_surf || given.A_ma_surf > given.A_mq_surf
const comparable = ({ given, expect: wanted, readings }) => wanted !== 'refused' &&
  (readings ? readings[PRINTED] === 'as-printed' && Object.keys(readings).length === 1 : !negative(given))

describe('the heat stored over two weeks and over the year', () => {
  const { absolute, cases: all } = cases('long-heat-storage')

  for (const { id, given } of all.filter(item => !item.readings && item.expect === 'refused')) {
    // The library checks the hours in its history class, which cannot be given a wrong list.
    if (['refused-missing-hour', 'refused-repeated-hour', 'refused-half-hour'].includes(id)) continue
    it(`refuses ${id}`, () => { expect(() => inertia(given)).toThrow() })
  }

  for (const { id, given, expect: wanted, intermediate } of all.filter(comparable)) {
    if (given.C_mq_surf === 0) {
      // A known difference: the library wants a daily mass that can store heat.
      it(`refuses ${id}, which the specification calculates`, () => { expect(() => inertia(given)).toThrow('positive daily capacity') })
      continue
    }
    it(`agrees on ${id}, given the two means`, () => {
      const { sequential, annual } = inertia(given)
      const weeks = step(sequential, given.theta_ms_previous, intermediate.theta_mq_24h)
      const year = step(annual, given.theta_ma_previous, intermediate.theta_mq_NBjseq)
      const found = { phi_mq_seq: weeks.flow, phi_mq_ann: year.flow, theta_ms_end: weeks.end, theta_ma_end: year.end }
      // The library works in kelvins, which costs digits: its heat flows may be off by the rounding of 300 K times the conductance.
      const rounding = 1e-12 * Math.max(Math.abs(sequential.conductanceDifference), Math.abs(annual.conductanceDifference))
      for (const [name, value] of Object.entries(wanted)) {
        const allowed = absolute * Math.max(1, Math.abs(value)) + (name.startsWith('phi') ? rounding : 0)
        expect(Math.abs(found[name] - value), name).toBeLessThan(allowed)
      }
    })
  }

  // The means do not depend on the resistances.
  for (const { id, given, intermediate } of all.filter(item => !item.readings && item.expect !== 'refused')) {
    // A known difference: the library follows the reading as-printed of hours-in-the-means. It adds one more hour, the
    // 25th or the 337th, and divides by 24 or 336 all the same. Its means are too high by that one term.
    it(`has the means of ${id}, plus one printed term too many`, () => {
      const extra = period => given.hour > period ? (given.theta_mq_past[period] ?? LEFT_OUT) / period : 0
      const [day, weeks] = libraryMeans(given)
      expect(day).toBeCloseTo(intermediate.theta_mq_24h + extra(24), 8)
      expect(weeks).toBeCloseTo(intermediate.theta_mq_NBjseq + extra(336), 8)
    })
  }

  // As printed, the resistance of these regular classes is negative and the slow mass runs away.
  it('stops within a day for a daily class medium with a two-week class heavy', () => {
    const { given } = all.find(item => item.id === 'two-week-mass-with-more-exchange-area')
    const { sequential } = inertia(given)
    expect(sequential.conductanceDifference).toBeLessThan(0)
    let temperature = 18
    expect(() => { for (let hour = 1; hour <= 24; hour++) temperature = step(sequential, temperature, 19).end }).toThrow('outside valid range')
  })
})
