// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { calculateRadiatorWithComputersHour } from '../dist/method/core/generation/radiators-with-computers.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/radiator-with-computers.json', import.meta.url), 'utf8'))
/** A case of the independent reading may leave out a part. */
const near = (found, wanted, name) => wanted === undefined || expect(Math.abs(found - wanted), name).toBeLessThanOrEqual(absolute * Math.max(1, Math.abs(wanted)))

const hour = ({ Q_req, Aut_ch, R_dim: count, P_w_max_Qrad_pc: fullPower, P_w_max_CM_pc: computerPower, P_w_Qrad_veille: standbyPower, eta_alim: supplyEfficiency }) =>
  calculateRadiatorWithComputersHour({ count, fullPower, computerPower, standbyPower, supplyEfficiency }, Q_req, Aut_ch === 1)

// The library follows the chosen reading of every ambiguity, so it is not compared with the others.
const comparable = cases.filter(item => !item.readings)
// The library takes a season as yes or no. A part of a radiator is what the mean home of a building has (AMB-335).
const others = ['refused-season-that-is-no-mark', 'refused-half-a-radiator']

describe('radiators that heat with computers', () => {
  it.each(comparable.filter(item => item.expect !== 'refused'))('agree on $id', ({ given, expect: wanted }) => {
    const found = hour(given), power = given.R_dim * given.P_w_max_Qrad_pc
    near(found.supplied, wanted.Q_fou, 'Q_fou')
    near(found.remaining, wanted.Q_rest, 'Q_rest')
    near(found.consumed, wanted.Q_cons, 'Q_cons')
    near(found.interruption, wanted.Q_CM === undefined ? undefined : 0.001 * wanted.Q_CM, 'Q_CM')
    near(found.uncounted, wanted.W_non_compte, 'W_non_compte')
    near(power, wanted.P_n_gen_ch, 'P_n_gen_ch')
    near(found.supplied / power, wanted.tau_charge, 'tau_charge')
  })

  it.each(comparable.filter(item => item.expect === 'refused' && !others.includes(item.id)))('refuse $id', ({ given }) => {
    expect(() => hour(given)).toThrow(/computers|fullPower|computerPower|standbyPower|supplyEfficiency/)
  })

  it('leave out only cases that the specification still has', () => {
    expect(cases.map(({ id }) => id)).toEqual(expect.arrayContaining(others))
  })
})
