// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { calculateDirectJouleHour } from '../dist/method/core/generation/direct-joule.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/joule-generator.json', import.meta.url), 'utf8'))
/** A case of the independent reading may leave out a part. */
const near = (found, wanted, name) => wanted === undefined || expect(Math.abs(found - wanted), name).toBeLessThanOrEqual(absolute * Math.max(1, Math.abs(wanted)))

function hour ({ id_fougen: use, Q_req: requestedEnergyIncludingCarry, P_ngen: nominalPower }) {
  const owner = { generatorId: 'r', generationId: 'w', groupId: 'g', service: use === 'heating' ? 'HEATING' : 'ECS' }
  return calculateDirectJouleHour({ ...owner, kind: 'DIRECT_JOULE', nominalPower }, { ...owner, endHour: 1, requestedEnergyIncludingCarry })
}

// The library follows the chosen reading of every ambiguity, so it is not compared with the others.
const comparable = cases.filter(item => !item.readings)

describe('an electric heater', () => {
  it.each(comparable.filter(item => item.expect !== 'refused'))('agrees on $id', ({ given, expect: wanted }) => {
    const found = hour(given)
    near(found.suppliedEnergy, wanted.Q_fou, 'Q_fou')
    near(found.consumedEnergy, wanted.Q_cons, 'Q_cons')
    near(found.remainingEnergy, wanted.Q_rest, 'Q_rest')
    near(found.loadingRatio, wanted.tau_charge, 'tau_charge')
    near(found.efficiency, wanted.eta_gnr, 'eta_gnr')
    near(found.auxiliaryEnergy, wanted.W_aux_pro, 'W_aux_pro')
    near(found.recoveredAmbientEnergy, wanted.phi_vc, 'phi_vc')
    // The library gives one use of the electricity, and no working time for hot water to a heater for rooms.
    const { endUse, energy } = found.electricity
    near(endUse === 'HEATING' ? energy : 0, wanted.Q_cef_1_50, 'Q_cef_1_50')
    near(endUse === 'ECS' ? energy : 0, wanted.Q_cef_3_50, 'Q_cef_3_50')
    near(found.ecsOperatingRatio ?? 0, wanted.R_fonctecs, 'R_fonctecs')
  })

  it.each(comparable.filter(item => item.expect === 'refused'))('refuses $id', ({ given }) => {
    expect(() => hour(given)).toThrow(/nominalPower|requestedEnergy/)
  })
})
