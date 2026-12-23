// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { calculateManualLogStoveHour, prepareManualLogStove } from '../dist/method/core/generation/manual-log-stove.js'
import { calculatePelletStoveHour, preparePelletStove } from '../dist/method/core/generation/pellet-stove.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/wood-stove.json', import.meta.url), 'utf8'))
/** A case of the independent reading may leave out a part. */
const near = (found, wanted, name) => wanted === undefined || expect(Math.abs(found - wanted), name).toBeLessThanOrEqual(absolute * Math.max(1, Math.abs(wanted)))

const owner = { generatorId: 'stove', generationId: 'wood', groupId: 'home' }
const COMMON = {
  ...owner,
  service: 'HEATING_ONLY',
  count: 1,
  location: 'INDOORS_HEATED_VOLUME',
  accumulation: 'NONE',
  stopControl: 'MANUAL',
  productId: 'test',
  performanceSource: 'test',
  auxiliarySource: 'test',
  source: 'test',
  basis: 'ACTUAL_DECLARATION'
}
/** The library has the same calculation twice. */
const STOVES = {
  pellets: {
    kind: { kind: 'PELLET_STOVE', fuel: 'WOOD_PELLETS', temperatureRegulation: 'ROOM_THERMOSTAT', testingStandard: 'NF_EN_14785' },
    prepare: preparePelletStove,
    calculate: calculatePelletStoveHour
  },
  logs: {
    kind: { kind: 'MANUAL_LOG_STOVE', fuel: 'WOOD_LOGS', temperatureRegulation: 'MANUAL', testingStandard: 'NF_EN_13240' },
    prepare: prepareManualLogStove,
    calculate: calculateManualLogStoveHour
  }
}

function hour ({ kind, prepare, calculate }, given) {
  const system = prepare({ ...COMMON, ...kind, nominalPowerKW: given.P_ngen, efficiencyPercent: given.eta_H_sys_n, auxiliaryPower: given.P_aux_vent })
  return calculate(system, { ...owner, endHour: 1, enabled: true, requestedEnergyIncludingCarry: given.Q_req })
}

// The library follows the chosen readings and always has one stove, so it is not compared with other options or numbers.
const comparable = cases.filter(item => !item.readings && item.given.R_dim === 1)

describe.each(Object.entries(STOVES))('a wood stove for %s', (_, stove) => {
  it.each(comparable.filter(item => item.expect !== 'refused'))('agrees on $id', ({ given, expect: wanted }) => {
    const found = hour(stove, given)
    near(found.suppliedEnergy, wanted.Q_fou, 'Q_fou')
    near(found.woodEnergy, wanted.Q_cons, 'Q_cons')
    near(found.remainingEnergy, wanted.Q_rest, 'Q_rest')
    near(found.loadingRatio, wanted.tau_charge, 'tau_charge')
    near(found.auxiliaryEnergy, wanted.W_aux_pro, 'W_aux_pro')
    near(found.componentAmbientEnergy, wanted.phi_vc, 'phi_vc')
    near(found.wood.energy, wanted.Q_cef_1_40, 'Q_cef_1_40')
    near(found.electricity.energy, wanted.Q_cef_1_50, 'Q_cef_1_50')
    // Without demand the library gives no efficiency, where the specification chooses 0 (reading efficiency-without-demand).
    if (given.Q_req === 0) expect(found.efficiency).toBeNull()
    else near(found.efficiency, wanted.eta_eff, 'eta_eff')
  })

  it.each(comparable.filter(item => item.expect === 'refused'))('refuses $id', ({ given }) => {
    expect(() => hour(stove, given)).toThrow(/nominalPowerKW|efficiencyPercent|auxiliaryPower|requestedEnergy/)
  })
})
