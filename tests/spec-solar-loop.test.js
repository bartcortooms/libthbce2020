// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { solarKitLoop, solarLoopHour } from '../dist/method/core/generation/solar-loop.js'

const read = name => JSON.parse(readFileSync(new URL(`../spec/vectors/${name}.json`, import.meta.url), 'utf8'))
const near = (found, wanted, limit, name) => expect(Math.abs(found - wanted), name).toBeLessThanOrEqual(limit * Math.max(1, Math.abs(wanted)))

const loops = read('solar-loop')
// A certified collector with an exchanger and a control on temperature. The kit needs no other, and the library has no other.
const offered = loops.cases.filter(({ given: g, readings, expect: wanted }) => wanted !== 'refused' && !readings &&
  g.echangeur === 'with' && g.type_regul_BS === 'temperature' && g.voie_capteur === 'certified' && g.alpha_p === 0.5 && g.installation !== 'other')

describe('an hour of a solar loop', () => {
  it.each(offered)('$id', ({ given: g, expect: wanted }) => {
    const found = solarLoopHour({
      areaM2: g.A, opticalEfficiency: g.eta_0_saisi, linearLossWPerM2K: g.a_1_saisi, quadraticLossWPerM2K2: g.a_2_saisi, angleFactor: g.K_theta,
      outdoorPipeLossWPerK: g.UA_te, indoorPipeLossWPerK: g.UA_ti, exchangerWPerK: g.UA_hx, pumpPowerW: g.P_np, startDifferenceK: g.installation === 'kit' ? 2 : 1
    }, { irradianceWPerM2: g.I_sr, outdoorC: g.theta_e, indoorC: g.theta_amb, tankC: g.theta_b_moy_ech, tankMaximumC: g.theta_max })
    near(found.heatWh, wanted.Q_sol, loops.absolute, 'heat')
    near(found.pumpWh, wanted.P_p, loops.absolute, 'pump')
    near(found.riseK, wanted.dtheta_ce, loops.absolute, 'rise')
    if (wanted.theta_comp !== undefined && found.state === 'RUNNING') near(found.loopC, wanted.theta_comp, loops.absolute, 'loop')
  })

  it('compares enough cases, with the pump on and off', () => {
    expect(offered.length).toBeGreaterThan(20)
    expect(offered.filter(item => item.expect.P_p > 0).length).toBeGreaterThan(8)
    expect(offered.filter(item => item.expect.P_p === 0).length).toBeGreaterThan(4)
  })
})

const kits = read('solar-water-heater-data')
const kit = g => ({ collectorAreaM2: g.A_IdCESI, equivalentAreaM2: g.A_C_star, equivalentLossWPerM2K: g.U_C_star, pumpPowerW: g.P_np_IdCESI,
  tankVolumeLitres: g.V_tot_IdCESI, tankLossWPerK: g.U_S, backupShare: g.f_aux_IdCESI })
const chosen = kits.cases.filter(item => !item.readings)
// §9.23 goes on with these, but the library calculates only a tank with an element for a part of it, and a loop with a pump.
const offers = ({ f_aux_IdCESI: share, P_np_IdCESI: pump }) => share > 0 && share < 1 && pump > 0
const taken = chosen.filter(item => item.expect !== 'refused' && offers(item.given)), refused = chosen.filter(item => !taken.includes(item))

describe('the values of a tested kit', () => {
  it.each(taken)('$id', ({ given, expect: wanted }) => {
    const found = solarKitLoop(kit(given))
    near(found.areaM2, wanted.A, kits.absolute, 'area')
    near(found.pumpPowerW, wanted.P_np, kits.absolute, 'pump')
    near(found.opticalEfficiency, wanted.eta_0_saisi, kits.absolute, 'efficiency')
    near(found.linearLossWPerM2K, wanted.a_1_saisi, kits.absolute, 'loss')
    near(found.startDifferenceK, wanted.dtheta_reg, kits.absolute, 'start')
    expect([found.quadraticLossWPerM2K2, found.outdoorPipeLossWPerK, found.indoorPipeLossWPerK]).toEqual([wanted.a_2_saisi, wanted.UA_te, wanted.UA_ti])
  })
  it.each(refused)('refuses $id', ({ given }) => {
    expect(() => solarKitLoop(kit(given))).toThrow()
  })
  it('compares both kinds', () => {
    expect(taken.length).toBeGreaterThan(30)
    expect(refused.length).toBeGreaterThan(10)
  })
})
