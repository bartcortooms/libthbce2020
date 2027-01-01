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
  return resolveDhGroupInertia({
    area: g.A_gr,
    daily: { inertiaClass: 0, customInertia: { Amq_surf: g.A_mq_surf, Cmq_surf: g.C_mq_surf } },
    sequential: selected(g.inertia_seq, g.C_ms_surf_custom),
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

// A known difference, the reading slow-mass-with-more-exchange-area: with a negative resistance and heat to store the library
// refuses the group, and the specification lets nothing flow.
const negative = given => given.A_ms_surf > given.A_mq_surf || given.A_ma_surf > given.A_mq_surf
const comparable = ({ given, expect: wanted, readings }) => wanted !== 'refused' && !readings && !negative(given)

describe('the heat stored over two weeks and over the year', () => {
  const { absolute, cases: all } = cases('long-heat-storage')

  for (const { id, given } of all.filter(item => !item.readings && item.expect === 'refused')) {
    // The library checks the hours in its history class, which cannot be given a wrong list.
    if (['refused-missing-hour', 'refused-repeated-hour', 'refused-half-hour'].includes(id)) continue
    // AMB-634: the library takes the other reading, no-extra-capacity, and has a test of its own below.
    if (['refused-two-week-capacity-below-the-daily-one', 'refused-yearly-capacity-below-the-two-week-one'].includes(id)) continue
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
    it(`has the means of ${id}`, () => {
      const [day, weeks] = libraryMeans(given)
      expect(day).toBeCloseTo(intermediate.theta_mq_24h, 8)
      expect(weeks).toBeCloseTo(intermediate.theta_mq_NBjseq, 8)
    })
  }

  it('refuses a daily class medium with a two-week class heavy, and says why', () => {
    const { given } = all.find(item => item.id === 'two-week-mass-with-more-exchange-area')
    expect(() => inertia(given)).toThrow('larger exchange area')
  })

  // AMB-634. A daily class very heavy has 370 kJ/(K·m²), and a two-week class light 260.
  it('stores nothing more over two weeks than over a day when the two-week class is the lighter one', () => {
    const inertiaOf = type => resolveDhGroupInertia({ area: 104, daily: { inertiaClass: 5 }, sequential: { type }, annual: { type: 1 },
      sequentialExchangeAreaRatio: 1.9, annualExchangeAreaRatio: 1.3 })
    // The default of Table 54 takes the capacity of the day, so it adds nothing either.
    expect(inertiaOf(3)).toEqual(inertiaOf(1))
    // The specification has a case of this reading, with the 250 of Table 54.
    const { given, intermediate, expect: wanted } = all.find(item => item.id === 'reader-negative-difference-set-to-zero')
    const { sequential, annual } = inertia({ ...given, inertia_seq: 'custom', C_ms_surf_custom: 250 })
    expect(sequential.capacityDifference).toBe(0)
    expect(step(annual, given.theta_ma_previous, intermediate.theta_mq_NBjseq).flow).toBeCloseTo(wanted.phi_mq_ann, 6)
  })

  // Issue 128. Two heavy walls on each level give these classes. Both have 260, so the two weeks add nothing.
  it('accepts a daily class heavy with a two-week class light', () => {
    const { sequential } = resolveDhGroupInertia({ area: 100, daily: { inertiaClass: 4 }, sequential: { type: 3 }, annual: { type: 1 },
      sequentialExchangeAreaRatio: 2, annualExchangeAreaRatio: 3 })
    expect(sequential.capacityDifference).toBe(0)
  })
})

describe('the mean of the yearly mass that almost stands still (AMB-319)', () => {
  // 50 °C before the first hour, 10 in hours 1 to 14, 20 in hours 15 to 335, 25 in hour 336 and 30 after that, but 44 in hour 999.
  const at = hour => hour === 0 ? 50 : hour <= 14 ? 10 : hour <= 335 ? 20 : hour === 336 ? 25 : hour === 999 ? 44 : 30
  const means = rule => {
    const history = new DhAdditionalInertiaHistory({ groupId: 'group', initialDailyMass: kelvin(at(0)), ...(rule ? { rule: 'OWN_HYPOTHESIS:SLOW_STORAGE_STANDS_STILL' } : {}) }), found = {}
    for (let hour = 1; hour <= 1100; hour++) {
      found[hour] = ['sequential', 'annual'].map(kind => celsius(history.getHistoryMean(kind, hour)))
      history.push({ groupId: 'group', endHour: hour, dailyMass: kelvin(at(hour)) })
    }
    return found
  }
  // Hours 15 to 336 stay for the rest of the year.
  const printed = means(false), still = means(true), kept = 321 * 20 + 25

  it.each([[1, 19], [336, 19], [337, (14 * 10 + kept) / 336], [338, (13 * 10 + 30 + kept) / 336], [350, (10 + 13 * 30 + kept) / 336], [351, (14 * 30 + kept) / 336],
    [658, (14 * 30 + kept) / 336], [999, (14 * 30 + kept) / 336],
    [1000, (13 * 30 + 44 + kept) / 336], [1013, (13 * 30 + 44 + kept) / 336], [1014, (14 * 30 + kept) / 336]])('in hour %i', (hour, wanted) => expect(still[hour][1]).toBeCloseTo(wanted, 9))

  it('leaves the two-week mass and the printed mean alone', () => {
    for (const hour of [1, 25, 337, 1000, 1100]) expect(still[hour][0]).toBe(printed[hour][0])
    expect(printed[337][1]).toBeCloseTo((14 * 10 + kept) / 336, 9)
    expect(printed[900][1]).toBeCloseTo(30, 9)
  })

  // AMB-047. Hours 1 to 14 have 10 °C and hours 15 to 335 have 20: hour 25 gets the mean of hours 1 to 24, and a steady temperature is its own mean.
  it('takes the mean of the last 24 hours, not 25 of them divided by 24', () => {
    expect(printed[24][0]).toBe(18)
    expect(printed[25][0]).toBeCloseTo((14 * 10 + 10 * 20) / 24, 9)
    expect(printed[100][0]).toBeCloseTo(20, 9)
  })
})
