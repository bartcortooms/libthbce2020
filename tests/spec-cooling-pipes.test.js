// The library against the test cases of the implementation-neutral specification in spec/, for the pipes that bring cold water.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { coolingWaterTemperature } from '../dist/method/core/generation/reversible-water-machine.js'
import { commonCoolingPipesHour, coolingCircuitHour, coolingCircuitLosses, designCoolingWaterC } from '../dist/method/core/thermal-model/cooling-pipes.js'

const vectors = name => JSON.parse(readFileSync(new URL(`../spec/vectors/${name}.json`, import.meta.url), 'utf8')).cases
// The library follows the chosen reading of every ambiguity, so it is not compared with the others.
const calculated = (name, known = () => true) => vectors(name).filter(item => item.expect !== 'refused' && !item.readings && known(item.given))
const FLOW = { continuous: 'CONSTANT_CONTINUOUS', intermittent: 'CONSTANT_INTERMITTENT', variable: 'VARIABLE' }
const PUMP = { none: 'NO_PUMP', 'constant-speed': 'CONSTANT_SPEED', 'constant-pressure': 'VARIABLE_CONSTANT_PRESSURE', 'reduced-pressure': 'VARIABLE_REDUCED_PRESSURE' }
const sum = values => values.reduce((total, value) => total + value, 0)
const compare = (wanted, found) => {
  let compared = 0
  for (const [name, value] of Object.entries(found)) {
    if (wanted[name] === undefined) continue
    compared++
    expect(Math.abs(value - wanted[name]), `${name}: ${value} and ${wanted[name]}`).toBeLessThanOrEqual(1e-9 * Math.max(1, Math.abs(wanted[name])))
  }
  expect(compared).toBeGreaterThan(0)
}
const controlOf = (kind, departure, back) => kind === 'constant-return' ? { kind: 'CONSTANT_RETURN', returnC: back } : { kind: 'CONSTANT_DEPARTURE', departureC: departure }

describe('water in the cooling pipes of a group', () => {
  it.each(calculated('temperatures-of-the-cooling-pipes'))('$id', ({ given: g, expect: wanted }) => {
    const hour = coolingCircuitHour({ flowControl: FLOW[g.id_debit_fr], temperatureControl: controlOf(g.id_gest_fr, g.theta_dep_dim_fr, g.theta_ret_dim_fr), nominalDifferenceK: g.dtheta_em_dim_fr,
      nominalFlowM3PerHour: g.q_nom_fr, residualFlowM3PerHour: g.q_resid, pumpControl: PUMP[g.id_circ_fr] }, sum(g.Q_sys_fr_em), g.theta_i_mean)
    compare(wanted, { delta_fonct: Number(hour.on), q_eff: hour.flowM3PerHour, Mod_pertes: hour.lossModulation, theta_dep: hour.departureC, theta_ret: hour.returnC, Mod_circ: hour.pumpModulation })
  })
})

describe('losses of the cooling pipes of a group', () => {
  it.each(calculated('losses-of-the-cooling-pipes'))('$id', ({ given: g, expect: wanted }) => {
    const found = coolingCircuitLosses({ heatedLengthM: g.L_vc, heatedLinearUWattsPerMK: g.U_moyen_vc_fr, unheatedLengthM: g.L_hvc, unheatedLinearUWattsPerMK: g.U_moyen_hvc_fr, pumpPowerW: g.P_aux_fr },
      { departureC: g.theta_dep, returnC: g.theta_ret, lossModulation: g.Mod_pertes, pumpModulation: g.Mod_circ }, sum(g.Q_sys_fr_em), { roomAirC: g.theta_i_mean, outdoorAirC: g.theta_ext, bufferFactor: g.b_therm })
    compare(wanted, { phi_pertes_vc_ds: found.heatedLossWh, phi_pertes_hvc_ds: found.unheatedLossWh, W_aux_ds: found.pumpWh, phi_aux_vc_ds: found.pumpHeatWh, Q_sys_fr_ds: found.askedWh })
  })
})

describe('common cooling pipes', () => {
  it.each(calculated('cooling-pipes-between-groups', g => g.id_type === 'water'))('$id', ({ given: g, expect: wanted }) => {
    const groups = g.Q_sys_fr_ds.map((askedWh, i) => ({ count: 1, askedWh, on: g.delta_fonct_ds[i] === 1, flowM3PerHour: g.q_eff_ds[i], departureC: g.theta_dep_ds[i], returnC: g.theta_ret_ds[i],
      residualFlowM3PerHour: g.q_resid_ds[i], nominalFlowM3PerHour: 1, lossModulation: g.delta_fonct_ds[i], pumpModulation: 0 }))
    const found = commonCoolingPipesHour(undefined, groups, 30)
    compare(wanted, { delta_fonct: Number(found.on), theta_dep: found.departureC, theta_ret: found.returnC, theta_moy: found.waterC, q_eff: found.flowM3PerHour, Q_sys_fr: found.askedWh })
    // Each circuit keeps to one design temperature. Where the case gives two that agree, the coldest mean is that of the case.
    if (g.theta_dep_dim_fr.every((departure, i) => Math.abs(departure - g.dtheta_em_dim_fr[i] - g.theta_ret_dim_fr[i]) < 1e-9))
      compare(wanted, { theta_min_fr: designCoolingWaterC(g.theta_dep_dim_fr.map((departureC, i) => ({ temperatureControl: { kind: 'CONSTANT_DEPARTURE', departureC }, nominalDifferenceK: g.dtheta_em_dim_fr[i] }))) })
  })

  // The cases give the temperature of the water, so each has one circuit for its flow and one for its losses, all at that temperature.
  it.each(calculated('losses-of-the-shared-cooling-pipes', g => g.delta_fonct === 1 && sum(g.q_nom_fr_ds) > 0 && g.q_eff > 0))('$id', ({ given: g, expect: wanted }) => {
    const groups = g.Q_sys_fr_ds.map((askedWh, i) => ({ count: 1, askedWh, on: true, flowM3PerHour: i === 0 ? g.q_eff : 0, departureC: g.theta_moy, returnC: g.theta_moy,
      residualFlowM3PerHour: 0, nominalFlowM3PerHour: g.q_nom_fr_ds[i], lossModulation: g.Mod_pertes_ds[i], pumpModulation: 0 }))
    const found = commonCoolingPipesHour({ heatedLengthM: g.L_vc, heatedLinearUWattsPerMK: g.U_moyen_vc_fr, unheatedLengthM: g.L_hvc, unheatedLinearUWattsPerMK: g.U_moyen_hvc_fr,
      pumpControl: PUMP[g.id_circ_fr], pumpPowerW: g.P_aux_fr, bufferFactor: g.b_therm }, groups, g.theta_ext)
    compare(wanted, { phi_pertes_vc_dp: found.heatedLossWh, phi_pertes_hvc_dp: found.unheatedLossWh, W_aux: found.pumpWh, Q_sys_fr: found.askedWh })
  })
})

describe('the temperature at which a machine cools the water', () => {
  // Without the network, a case only says what is left over from the hour before.
  const cases = calculated('demand-and-temperature-for-cooling', g => g.id_type === 'water').filter(item => item.expect.theta_aval_fr !== undefined)
  it.each(cases)('$id', ({ given: g, expect: wanted }) => {
    const pipes = commonCoolingPipesHour(undefined, g.Q_sys_fr.map((askedWh, i) => ({ count: 1, askedWh, on: g.delta_fonct[i] === 1, flowM3PerHour: g.delta_fonct[i], departureC: g.theta_moy[i], returnC: g.theta_moy[i],
      residualFlowM3PerHour: 0, nominalFlowM3PerHour: 1, lossModulation: 1, pumpModulation: 0 })), 30)
    expect(pipes.on).toBe(g.delta_fonct.includes(1))
    compare(wanted, { theta_aval_fr: coolingWaterTemperature({ freshWh: -pipes.askedWh, carryWh: wanted.Q_rep_fr_1, restarting: g.i_relance.includes(1), on: pipes.on,
      // Several networks count with the warmest. The library has one network for each machine.
      networkC: Math.max(...g.theta_moy.filter((_, i) => g.delta_fonct[i] === 1 || !pipes.on)), designC: Math.min(...g.theta_min_fr),
      constantC: g.id_gestion_fr === 'constant' ? g.theta_wm_fr : undefined, previousC: g.theta_aval_fr_1 }) })
  })
})
