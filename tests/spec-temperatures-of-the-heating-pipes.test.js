// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { calculateUnderfloorHydraulicHour } from '../dist/method/core/thermal-model/underfloor-hydraulic-hour.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/temperatures-of-the-heating-pipes.json', import.meta.url), 'utf8'))
const near = (found, wanted, name) => expect(Math.abs(found - wanted), name).toBeLessThanOrEqual(absolute * Math.max(1, Math.abs(wanted)))

const FLOW = { continuous: 'CONSTANT_CONTINUOUS', intermittent: 'CONSTANT_INTERMITTENT', variable: 'VARIABLE' }
const PUMP = { none: 'NO_PUMP', 'constant-speed': 'CONSTANT_SPEED', 'constant-pressure': 'VARIABLE_CONSTANT_PRESSURE', 'reduced-pressure': 'VARIABLE_REDUCED_PRESSURE' }
const TYPE = { fictitious: 0, collective: 1, individual: 2 }
const control = given => ({
  'constant-departure': { kind: 'CONSTANT_DEPARTURE', designDepartureC: given.theta_dep_dim_ch },
  'constant-return': { kind: 'CONSTANT_RETURN', designReturnC: given.theta_ret_dim_ch },
  'outdoor-temperature': {
    kind: 'OUTDOOR_MODULATED',
    designDepartureC: given.theta_dep_dim_ch,
    minimumDepartureC: given.theta_dep_ch_min,
    baseOutdoorC: given.theta_base_ext,
    limitOutdoorC: given.theta_ext_lim_ch
  }
}[given.id_gest_ch])

/** A network without pipe losses. The pump has 1 W, so its electricity in Wh is Mod_circ. */
const circuit = given => ({
  groupId: 'g',
  groupCircuitId: 'n',
  intergroupId: 'i',
  generationId: 'w',
  groupType: 1,
  intergroupType: TYPE[given.id_type_dp],
  // One field serves the group and the shared pipes, so a difference between the two cannot be given.
  function: given.id_fonction_dp.toUpperCase(),
  flowControl: FLOW[given.id_debit_ch],
  temperatureControl: control(given),
  nominalEmitterDropK: given.dtheta_em_dim_ch,
  nominalFlowM3PerHour: given.q_nom_ch,
  ...(given.id_debit_ch === 'variable' ? { residualFlowM3PerHour: given.q_resid } : {}),
  pumpControl: PUMP[given.id_circ_ch],
  groupPumpPowerW: given.id_circ_ch === 'none' ? 0 : 1,
  feeder: { heatedLengthM: 0, heatedLinearUWattsPerMK: 0, unheatedLengthM: 0, unheatedLinearUWattsPerMK: 0 },
  intergroup: { kind: 'NO_PHYSICAL_BRANCH', heatedLengthM: 0, unheatedLengthM: 0, pumpPowerW: 0 }
})

/** The library asks for a second air temperature, θi. The chosen reading takes the average for it too. */
const run = given => calculateUnderfloorHydraulicHour(circuit(given), {
  groupId: 'g',
  emitterWaterRequest: given.Q_sys_ch_em.reduce((sum, part) => sum + part, 0),
  meanIndoorAirC: given.theta_i_mean,
  indoorAirC: given.theta_i_mean,
  outdoorAirC: given.theta_ext,
  unheatedBufferFactor: 1,
  relaunch: false
})

/** What the library refuses and the specification allows. */
const isRefusedByLibrary = given =>
  given.id_type_dp === 'individual' ||
  (given.id_debit_ch === 'variable' && given.q_resid > given.q_nom_ch) ||
  (given.id_debit_ch !== 'variable' && ['constant-pressure', 'reduced-pressure'].includes(given.id_circ_ch)) ||
  (given.id_gest_ch === 'outdoor-temperature' && given.theta_dep_ch_min > given.theta_dep_dim_ch)

// The library follows the chosen reading of every ambiguity, so it is not compared with the others.
const calculated = cases.filter(item => item.expect !== 'refused' && !item.readings)
const known = calculated.filter(({ given }) => !isRefusedByLibrary(given))

describe('the water temperatures and the flow in the heating pipes of a group', () => {
  it.each(known)('$id', ({ given, expect: wanted }) => {
    const found = run(given)
    expect(Number(found.operating)).toBe(wanted.delta_fonct)
    near(found.effectiveFlowM3PerHour, wanted.q_eff, 'flow')
    near(found.emitterDropK, wanted.dtheta_em, 'drop')
    near(found.lossModulation, wanted.Mod_pertes, 'part of the hour')
    near(found.departureC, wanted.theta_dep, 'departure')
    near(found.returnC, wanted.theta_ret, 'return')
    near(found.groupPumpElectricity, wanted.Mod_circ, 'pump')
  })

  it.each(calculated.filter(({ given }) => isRefusedByLibrary(given)))('refuses a design that the specification allows: $id', ({ given }) => {
    expect(() => run(given)).toThrow()
  })


  it.each(cases.filter(item => item.expect === 'refused'))('$id', ({ given }) => {
    expect(() => run(given)).toThrow()
  })

  it('compares every flow, control and pump', () => {
    expect(known.length).toBeGreaterThan(40)
    for (const [name, words] of [['id_debit_ch', FLOW], ['id_circ_ch', PUMP]]) {
      for (const word of Object.keys(words)) expect(known.some(({ given }) => given[name] === word), word).toBe(true)
    }
    for (const word of ['constant-departure', 'constant-return', 'outdoor-temperature']) expect(known.some(({ given }) => given.id_gest_ch === word), word).toBe(true)
  })
})
