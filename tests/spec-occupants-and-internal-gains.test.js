// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { UsageType } from '../dist/method/core/building/types.js'
import { requireCollectiveDwellingAreaFraction } from '../dist/method/core/internal-gains/collective-scenario.js'
import { InternalGainsCalculator } from '../dist/method/core/internal-gains/internal-gains-calculator.js'
import { OccupancyCalculator } from '../dist/method/core/internal-gains/occupancy-calculator.js'
import { ConstantSchedule } from '../dist/method/core/internal-gains/schedules.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/occupants-and-internal-gains.json', import.meta.url), 'utf8'))
/** Some cases of the independent reader give a part of the outputs only. */
const near = (found, wanted, name) => wanted === undefined || expect(Math.abs(found - wanted), name).toBeLessThan(absolute * Math.max(1, Math.abs(wanted)))

/** The area of an average dwelling. In flats the library checks it against the share of the dwelling rooms. */
function dwelling (given, rooms) {
  if (given.Usage_number === '1') return given.A_z / given.Nb_lgt
  const share = given.Rat_loc[rooms]
  const averageDwellingArea = share * given.A_z / given.Nb_lgt
  requireCollectiveDwellingAreaFraction({ id: 'zone', area: given.A_z, dwellingInfo: { dwellingAreaFraction: share, averageDwellingArea, numberOfDwellings: given.Nb_lgt } })
  return averageDwellingArea
}

/**
 * The calculator of the library knows one kind of room. A group with more of them is the sum of a calculation for each, with the people in
 * the dwelling rooms only. That is how the library treats circulation in flats too, for which it takes no appliances.
 */
function library (given) {
  const rooms = given.is_hab.indexOf(1)
  const usage = given.Usage_number === '1' ? UsageType.SINGLE_FAMILY_HOUSE : UsageType.COLLECTIVE_HOUSING
  const area = dwelling(given, rooms)
  const density = OccupancyCalculator.calculateDensity(usage, given.A_z, area, given.Nb_lgt, 1)
  const total = { N_adeq: OccupancyCalculator.calculateNadeq(usage, area, given.Nb_lgt), phi_int_occ_conv: 0, phi_int_occ_rad: 0, w_int_occ: 0, phi_int_conv: 0, phi_int_rad: 0 }
  given.Rat_loc.forEach((share, i) => {
    const calculator = new InternalGainsCalculator({
      schedule: new ConstantSchedule(given.i_occ_zone * given.t_a_occ[i] * given.t_s_occ[i], given.t_a_ch[i] * given.t_s_ch[i], 0),
      occupancy: { density: i === rooms ? density : 0, heatGainAwake: given.Q_max_occ[i], humidityAwake: given.w_max_occ[i] },
      equipment: { powerDensityNominal: share * given.Q_max_proc[i] },
      lighting: { powerDensity: 0, convectiveFraction: 0.5, radiativeFraction: 0.5 }
    }, given.A_gr)
    const gains = calculator.calculateGains(1, 1)
    const people = calculator.distributeGains({ ...gains, equipment: 0 })
    const appliances = calculator.distributeGains({ ...gains, occupancy: 0 })
    total.phi_int_occ_conv += people.convective
    total.phi_int_occ_rad += people.radiative
    total.phi_int_conv += appliances.convective
    total.phi_int_rad += appliances.radiative
    total.w_int_occ += calculator.calculateHumidityProduction(1, 1)
  })
  return total
}

describe('people, heat and moisture in a group', () => {
  // The library has houses and flats in this form, and offices with timetables that are built in. It does not add up the shares.
  const homes = cases.filter(({ given, expect: wanted, readings }) => ['1', '2'].includes(given.Usage_number) && wanted !== 'refused' && !readings)

  it('compares most of the cases of homes', () => expect(homes.length).toBeGreaterThan(50))

  for (const { id, given, expect: wanted } of homes) {
    it(`agrees on ${id}`, () => {
      const found = library(given)
      expect(wanted.N_adeq).toBeGreaterThan(0)
      for (const [name, value] of Object.entries(found)) near(value, wanted[name], name)
    })
  }

  it('refuses a house without a dwelling too', () => {
    const { given } = cases.find(({ id }) => id === 'refused-no-dwelling')
    expect(() => library(given)).toThrow(/N_adeq requires/)
  })

  it('has no adults in offices', () => {
    expect(() => OccupancyCalculator.calculateNadeq(UsageType.OFFICE, 100, 1)).toThrow(/not defined/)
  })
})
