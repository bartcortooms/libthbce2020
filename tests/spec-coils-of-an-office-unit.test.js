// The coils of the ventilation unit of offices against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { behindFrostCoil, precoolingOf } from '../dist/method/core/ventilation/office-ventilation.js'

const casesOf = name => JSON.parse(readFileSync(new URL(`../spec/vectors/${name}.json`, import.meta.url), 'utf8')).cases.filter(({ expect: wanted }) => wanted !== 'refused')
// A case by hand may leave a result out.
const near = (found, wanted) => wanted === undefined || expect(Math.abs(found - wanted)).toBeLessThan(1e-9 * Math.max(1, Math.abs(wanted)))

describe('the coil that cools the supplied air', () => {
  const cases = casesOf('precooling-coil-of-an-air-unit').filter(({ readings }) => !readings)
  it('compares enough cases', () => expect(cases.length).toBeGreaterThan(20))
  it.each(cases.map(item => ({ name: item.id, ...item })))('agrees on $name', ({ given: g, expect: wanted }) => {
    const found = precoolingOf({ outdoorAboveC: g.T_ex_prefroid, supplyC: g.T_cons_prefroid, coilWaterC: g.theta_dim_fr },
      { outdoorC: g.theta_ext, on: g.Aut_fr === 1 && g.i_rafnoc_active === 0, suppliedC: g.theta_souf2, humidity: g.omega_souf2, kgPerS: g.q_m_sou_cond })
    near(found.suppliedC, wanted.theta_souf3)
    near(found.humidity, wanted.omega_souf3)
    near(-found.coldW, wanted.Q_prefroid)
  })
})

describe('the coil against frost', () => {
  // The library follows the printed equations, which have no flows in them (AMB-435).
  const asPrinted = ({ readings, given: g }) => readings ? JSON.stringify(readings) === '{"unequal-flows":"as-printed"}' : g.q_m_air_neuf === g.q_m_air_extrait
  const cases = casesOf('exchanger-of-an-air-unit').filter(item => item.given.Is_antigel === '1' && item.intermediate && asPrinted(item))
  it('compares enough cases, some of them with frost', () => {
    expect(cases.length).toBeGreaterThan(10)
    expect(cases.filter(({ expect: { Q_ag: heat } }) => heat > 0).length).toBeGreaterThan(2)
  })
  it.each(cases.map(item => ({ name: item.id, ...item })))('agrees on $name', ({ given: g, expect: wanted, intermediate }) => {
    const fresh = behindFrostCoil({ staleAirAboveC: g.theta_s_ech_rep_LIM }, g.theta_an, g.Aut_ch === 1, g.theta_extr3, intermediate.epsilon_avant_gel)
    near(fresh, wanted.theta_souf_ag)
    near(1006 * g.q_m_air_neuf * (fresh - g.theta_an), wanted.Q_ag)
  })
})
