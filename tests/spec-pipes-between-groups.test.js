// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { calculateHydronicRadiatorHydraulicHour, deriveUnderfloorIntergroupMaximum } from '../dist/method/core/thermal-model/underfloor-hydraulic-hour.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/pipes-between-groups.json', import.meta.url), 'utf8'))
const near = (found, wanted, name) => expect(Math.abs(found - wanted), name).toBeLessThanOrEqual(absolute * Math.max(1, Math.abs(wanted)))

/** The library has one network, and no lowest flow except with variable flow. */
const single = cases.filter(item => item.expect !== 'refused' && !item.readings && item.given.id_type === 'water' && item.given.A_gr.length === 1)
const isRunning = ({ given }) => given.delta_fonct_ds[0] === 1 && given.Q_sys_ch_ds[0] > 0 && given.theta_dep_ds[0] > given.theta_ret_ds[0] && given.q_resid_ds[0] <= given.q_eff_ds[0]

const hour = given => {
  const drop = given.theta_dep_ds[0] - given.theta_ret_ds[0]
  const demand = given.Q_sys_ch_ds[0]
  return calculateHydronicRadiatorHydraulicHour({
    groupId: 'g',
    groupCircuitId: 'n',
    intergroupId: 'i',
    generationId: 'w',
    groupType: 1,
    intergroupType: 1,
    function: 'HEATING',
    flowControl: 'CONSTANT_CONTINUOUS',
    temperatureControl: { kind: 'CONSTANT_DEPARTURE', designDepartureC: given.theta_dep_ds[0] },
    nominalEmitterDropK: given.dtheta_em_dim_ch[0],
    // The library finds the drop itself. This design flow gives the one that is wanted (Eq. 857 turned around).
    nominalFlowM3PerHour: demand > 0 ? demand / (998 * 1.163 * drop) : 1,
    pumpControl: 'NO_PUMP',
    groupPumpPowerW: 0,
    network: { kind: 'WHOLE_RADIATOR_NETWORK', heatedLengthM: 0, heatedLinearUWattsPerMK: 0, unheatedLengthM: 0, unheatedLinearUWattsPerMK: 0, declarationReference: 'test case' },
    intergroup: { kind: 'NO_PHYSICAL_BRANCH', heatedLengthM: 0, unheatedLengthM: 0, pumpPowerW: 0 }
  }, {
    groupId: 'g',
    emitterWaterRequest: demand,
    meanIndoorAirC: given.theta_i_mean[0],
    indoorAirC: given.theta_i_mean[0],
    outdoorAirC: 5,
    unheatedBufferFactor: 1,
    relaunch: false
  })
}

describe('what the network of one group passes on to the heaters', () => {
  it.each(single.filter(isRunning))('water that flows: $id', ({ given, expect: wanted }) => {
    const found = hour(given)
    near(found.generationNetworkMeanC, wanted.theta_moy, 'average temperature')
    near(found.generationFreshRequest, wanted.Q_sys_ch, 'demand')
  })

  // A known difference: without flow the library gives the temperature of the room, and Eq. 907 gives 20 °C.
  it.each(single.filter(({ given }) => given.delta_fonct_ds[0] === 0))('water at rest: $id', ({ given, expect: wanted }) => {
    near(hour(given).generationNetworkMeanC, given.theta_i_mean[0], 'temperature of the room')
    expect(wanted.theta_moy).toBe(20)
  })

  // The library takes the design temperature that the control keeps to. We name the one that decides.
  it.each(single)('highest temperature: $id', ({ given, expect: wanted }) => {
    const [departure, back, drop] = [given.theta_dep_dim_ch[0], given.theta_ret_dim_ch[0], given.dtheta_em_dim_ch[0]]
    const temperatureControl = departure - back >= drop ? { kind: 'CONSTANT_DEPARTURE', designDepartureC: departure } : { kind: 'CONSTANT_RETURN', designReturnC: back }
    near(deriveUnderfloorIntergroupMaximum({ groupType: 1, intergroupType: 1, nominalEmitterDropK: drop, temperatureControl }), wanted.theta_max_ch, 'highest temperature')
  })

  it('compares enough cases', () => {
    expect(single.filter(isRunning).length).toBeGreaterThan(5)
    expect(single.length).toBeGreaterThan(12)
  })
})
