// Cooling a floor with the ground, against the cases of the spec in spec/vectors. Part of them was worked out by readers
// who saw only the pages of the text. The library has one floor, always an exchanger and no shared pipes, so only the
// cases of that kind are used.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { cooledFloorHour, coolingPumpWh, exchangerHour, supplyOfCooling } from '../dist/method/core/generation/ground-cooling.js'

const cases = (name, keep) => JSON.parse(readFileSync(new URL(`../spec/vectors/${name}.json`, import.meta.url), 'utf8'))
  .cases.filter(one => one.readings === undefined && keep(one.given))
/** The component promises 1e-8 or better, absolute and relative. The numbers of a reader have fewer digits. */
const near = (value, expected, what) => expect(Math.abs(value - expected), `${what}: ${value} against ${expected}`)
  .toBeLessThanOrEqual(1e-7 * Math.max(1, Math.abs(expected)))
const check = (one, results) => {
  for (const [name, value] of Object.entries(results)) if (one.expect[name] !== undefined) near(value, [one.expect[name]].flat()[0], `${one.id} ${name}`)
}

describe('cooling a floor with the ground follows the spec', () => {
  it('in the cold that the floor gives and the water that it takes', () => {
    const floors = cases('emitter-cooled-by-the-ground', given => given.Typologie_Emetteur_Froid === 'cooled-floor' && given.Is_On === 1)
    expect(floors.length).toBeGreaterThan(8)
    for (const one of floors) {
      const { given } = one
      const hour = cooledFloorHour({ floor: { exchangeWPerK: given.K_em_100, exchangeAtLowFlowWPerK: given.K_em_30,
        nominalFlowM3PerHour: given.q_nom_em, shareFromBelow: given.P_per } }, { lengthM: given.L_vc, linearUWattsPerMK: given.U_vc },
      { supplyC: given.theta_d_dist, neededW: -given.phi_crois_raf, airC: given.theta_i_moy_0_0, radiantC: given.theta_rm_moy_0_0 })
      check(one, { phi_utile_eff: -hour.removedW, q_eff_em: hour.flowM3PerHour, theta_s_eff: hour.leavingC })
      if (hour.flowM3PerHour === 0) continue
      check(one, { theta_r_dist_em: hour.returnC })
      const { phi_pertes_d_em: there, phi_pertes_r_em: back } = one.expect
      if (there !== undefined && back !== undefined) near(hour.pipesW, -there - back, one.id)
    }
  })

  it('in the permission and the water that leaves', () => {
    const hours = cases('permission-to-cool-with-the-ground', given => given.Is_Echangeur_Intermediaire === 'yes' &&
      given.L_vc_dist * given.U_vc_dist === 0 && given.dtheta_hyst === 1 && given.systeme_actif.every(value => value === 0))
    expect(hours.length).toBeGreaterThan(20)
    for (const { id, given, expect: result } of hours) {
      const supply = supplyOfCooling({ supplyWaterC: given.theta_d_geo_nom, warmestGroundWaterC: given.theta_r_source_lim }, {
        heatingSeason: given.Aut_ch.includes(1), groundWaterC: given.theta_amont - given.dtheta_source / 2, coldestSupplyBeforeC: given.theta_d_aval_pc_previous })
      if (result.On_Off !== undefined) expect(supply !== undefined, id).toBe(result.On_Off === 1)
      if (supply !== undefined && result.theta_d_aval !== undefined) near(supply, result.theta_d_aval, id)
    }
  })

  it('in the exchanger and the heat for the ground', () => {
    const hours = cases('return-from-emitters-cooled-by-the-ground', given => given.Is_Echangeur_Intermediaire === 'yes' && given.UA_vc_dist === 0 && given.q_eff_em.length === 1)
    expect(hours.length).toBeGreaterThan(10)
    for (const one of hours) {
      const { given } = one
      const hour = exchangerHour({ supplyWaterC: given.theta_d_geo_nom, exchanger: { exchangeWPerK: given.UA_geo_nom, groundFlowM3PerHour: given.q_nom_geo } },
        { flowM3PerHour: given.q_eff_em[0], returnC: given.theta_r_dist_em[0], supplyC: given.theta_d_aval, groundWaterC: given.theta_r_amont })
      check(one, { phi_rejet: hour.heatIntoGroundW, P_n_geo: hour.nominalPowerW, tau_charge: hour.load, theta_d_aval_pc: hour.coldestSupplyC })
    }
  })

  it('in an exchanger whose two flows are equal but for a rounding', () => {
    const coldest = flow => exchangerHour({ supplyWaterC: 18, exchanger: { exchangeWPerK: 800, groundFlowM3PerHour: 0.9 } },
      { flowM3PerHour: flow, returnC: 21, supplyC: 18.5, groundWaterC: 11.5 }).coldestSupplyC
    // Equal flows: the efficiency is NUT / (NUT + 1), with NUT = 800 / (1006 × 4190 / 3600 × 0.9).
    const size = 800 / (1006 * 4190 / 3600 * 0.9)
    expect(coldest(0.9)).toBeCloseTo(21 - size / (size + 1) * 9.5, 10)
    for (const part of [1 - 2 ** -52, 1 + 2 ** -52, 1 - 1e-14, 1 + 1e-14, 1 - 1e-12, 1 + 1e-12]) expect(coldest(0.9 * part)).toBeCloseTo(coldest(0.9), 9)
  })

  it('in the pump of the floor', () => {
    const control = { 'constant-speed': 'CONSTANT_SPEED', 'constant-pressure': 'VARIABLE_CONSTANT_PRESSURE', 'reduced-pressure': 'VARIABLE_REDUCED_PRESSURE' }
    const hours = cases('pumps-of-cooling-with-the-ground', given => given.id_circ !== 'none')
    expect(hours.length).toBeGreaterThan(50)
    for (const one of hours) {
      const { given } = one, sum = list => list.reduce((total, value) => total + value, 0)
      check(one, { W_circ: coolingPumpWh({ pump: { control: control[given.id_circ], powerW: given.P_circ_nom },
        floor: { nominalFlowM3PerHour: sum(given.q_nom_em) } }, sum(given.q_eff_em)) })
    }
  })
})
