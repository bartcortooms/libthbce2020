// The coils of the ventilation unit of offices against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { coilOfUnit, workOfUnit } from '../dist/method/core/ventilation/unit-by-need.js'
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

describe('a unit that heats or cools the rooms by their need (AMB-658)', () => {
  const does = { heating: 'HEATING', cooling: 'COOLING' }
  it('blows in air of the right temperature for the right part of the hour', () => {
    const cases = casesOf('active-supply-air-of-an-air-handling-unit').filter(({ readings }) => !readings)
    expect(cases.length).toBeGreaterThan(50)
    for (const { given: g, expect: wanted } of cases) {
      const needWh = g.Q_sys.reduce((a, b) => a + b)
      const found = workOfUnit({
        does: does[g.sens], follows: g.type_centrale === '3' ? 'TEMPERATURE' : 'FLOW', needWh, owed: g.isreport === 1, nominalC: g.theta_nom, air: { temperatureC: g.theta_souf2, humidity: g.omega_souf2 },
        rooms: g.Q_sys.map((_, i) => ({
          meanC: g.theta_i_moy[i], first: { kgPerS: g.q_m_sou_spec_ZN[i], suppliedC: g.T_air_souffle[i], humidity: g.omega_air_souffle }, throughFanKgPerS: g.q_m_sou_cond_g[i],
          intoRoomsKgPerS: g.q_m_sou_spec_g[i], conductance: g.H_cond_sou_ext[i], aroundC: g.theta_lnc[i]
        }))
      })
      near(found.timeShare, wanted.tau)
      near(found.outletsC, wanted.theta_bouches)
      near(found.behindCoilC, wanted.theta_souf_CHFR)
    }
  })
  // Eqs. 590 and 591: the outlets then keep the air that comes in, and Eq. 595 leads back to it. Neither side of 0 may be left by rounding.
  it('asks nothing of the cold coil when its air is cold enough already', () => {
    for (let temperatureC = 8; temperatureC < 14; temperatureC += 0.37) {
      const air = { temperatureC, humidity: 0.007 }, rooms = [{ meanC: 24, first: { kgPerS: 0.4, suppliedC: temperatureC, humidity: 0.007 }, throughFanKgPerS: 1.2, intoRoomsKgPerS: 1.15, conductance: 37, aroundC: 18.3 }]
      const asked = { does: 'COOLING', needWh: -1000, air }, found = workOfUnit({ ...asked, follows: 'FLOW', owed: false, nominalC: 16, rooms })
      expect(found.timeShare).toBeLessThan(1)
      expect(coilOfUnit({ ...asked, throughFanKgPerS: 1.2, coilWaterC: 7 }, found).coldWh).toBe(0)
    }
  })
  it('takes the heat or the cold for it from its coil, and the water that the cold coil takes out', () => {
    const cases = casesOf('active-coils-of-an-air-handling-unit').filter(({ readings }) => !readings)
    expect(cases.length).toBeGreaterThan(50)
    for (const { given: g, expect: wanted } of cases) {
      const found = coilOfUnit({ does: does[g.sens], needWh: g.Q_besoin, air: { temperatureC: g.theta_souf2, humidity: g.omega_souf2 }, throughFanKgPerS: g.q_m_sou_cond, coilWaterC: g.theta_dim_fr },
        { timeShare: g.tau, behindCoilC: g.theta_souf_CHFR })
      near(found.heatWh, wanted.Q_chaud_rec)
      near(-found.coldWh, wanted.Q_froid_rec)
      near(found.humidity, wanted.omega_air_souffle)
    }
  })
})
