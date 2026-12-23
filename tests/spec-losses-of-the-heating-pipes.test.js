// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { calculateHydronicRadiatorHydraulicHour } from '../dist/method/core/thermal-model/underfloor-hydraulic-hour.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/losses-of-the-heating-pipes.json', import.meta.url), 'utf8'))
const near = (found, wanted, name) => expect(Math.abs(found - wanted), name).toBeLessThanOrEqual(absolute * Math.max(1, Math.abs(wanted)))
const demand = given => given.Q_sys_ch_em.reduce((sum, part) => sum + part, 0)

/**
 * The library calculates flow, temperatures and losses in one step. So we give it a network with a constant departure
 * temperature, and the design flow with which its pump runs for the wanted part of the hour (Eq. 856 turned around).
 */
const run = given => {
  const drop = given.theta_dep - given.theta_ret
  const isRunning = given.Mod_pertes > 0
  return calculateHydronicRadiatorHydraulicHour({
    groupId: 'g',
    groupCircuitId: 'n',
    intergroupId: 'i',
    generationId: 'w',
    groupType: 1,
    intergroupType: 1,
    function: 'HEATING',
    flowControl: 'CONSTANT_INTERMITTENT',
    temperatureControl: { kind: 'CONSTANT_DEPARTURE', designDepartureC: given.theta_dep },
    nominalEmitterDropK: isRunning ? drop : 5,
    nominalFlowM3PerHour: isRunning ? demand(given) / (998 * 1.163 * drop * given.Mod_pertes) : 1,
    pumpControl: 'CONSTANT_SPEED',
    // The pump of this network runs as long as the network. The rest of Mod_circ goes into its power.
    groupPumpPowerW: isRunning ? given.P_aux_ch * given.Mod_circ / given.Mod_pertes : given.P_aux_ch,
    network: {
      kind: 'WHOLE_RADIATOR_NETWORK',
      heatedLengthM: given.L_vc,
      heatedLinearUWattsPerMK: given.U_moyen_vc_ch,
      unheatedLengthM: given.L_hvc,
      unheatedLinearUWattsPerMK: given.U_moyen_hvc_ch,
      declarationReference: 'test case'
    },
    intergroup: { kind: 'NO_PHYSICAL_BRANCH', heatedLengthM: 0, unheatedLengthM: 0, pumpPowerW: 0 }
  }, {
    groupId: 'g',
    emitterWaterRequest: demand(given),
    meanIndoorAirC: given.theta_i_mean,
    // The library asks for a second air temperature, θi. The chosen reading takes the average for it too.
    indoorAirC: given.theta_i_mean,
    outdoorAirC: given.theta_ext,
    unheatedBufferFactor: given.b_therm,
    relaunch: false
  })
}

/** Networks that the library can have: it runs if and only if there is a demand, and then the water cools. */
const isPossible = given => given.Mod_pertes > 0
  ? demand(given) > 0 && given.theta_dep > given.theta_ret
  : demand(given) === 0 && given.Mod_circ === 0 && given.theta_dep === given.theta_i_mean && given.theta_ret === given.theta_i_mean
// The library follows the chosen reading of every ambiguity, so it is not compared with the others.
const possible = cases.filter(item => item.expect !== 'refused' && !item.readings && isPossible(item.given))
const known = possible.filter(({ given }) => given.b_therm >= 0 && given.b_therm <= 1)

describe('the heat lost by the heating pipes of a group', () => {
  it.each(known)('$id', ({ given, expect: wanted }) => {
    const found = run(given)
    near(found.meanWaterC, wanted.theta_moy, 'average temperature')
    near(found.heatedPipeLoss, wanted.phi_pertes_vc_ds, 'loss inside')
    near(found.unheatedPipeLoss, wanted.phi_pertes_hvc_ds, 'loss outside')
    near(found.groupPumpElectricity, wanted.W_aux_ds, 'pump')
    near(found.pumpAmbientHeat, wanted.phi_aux_vc_ds, 'heat of the pump')
    near(found.generationFreshRequest, wanted.Q_sys_ch_ds, 'demand')
  })

  it.each(possible.filter(({ given }) => given.b_therm < 0 || given.b_therm > 1))('refuses a space warmer than the group or colder than outdoors, which the specification allows: $id', ({ given }) => {
    expect(() => run(given)).toThrow()
  })

  // The library calculates Mod_pertes itself, so it cannot be given an impossible one.
  it.each(cases.filter(item => item.expect === 'refused' && item.given.Mod_pertes >= 0 && item.given.Mod_pertes <= 1))('$id', ({ given }) => {
    expect(() => run(given)).toThrow()
  })

  it('compares enough cases', () => {
    expect(known.length).toBeGreaterThan(40)
  })
})
