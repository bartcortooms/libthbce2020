// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { closeCooledGroupHour } from '../dist/method/simulation/residential-thc-hour.js'

const { cases } = JSON.parse(readFileSync(new URL('../spec/vectors/warnings-for-weak-coolers.json', import.meta.url), 'utf8'))

// The library tells for each hour whether the count is above a limit, and does not keep a warning when the count goes back to 0.
// It has one machine for each generation. So the count is compared, and the warnings only where none was given before.
// A rest that is only rounding is left out: like the page, the library compares with exactly 0. The tolerance is ours.
const comparable = cases.filter(item => item.id !== 'rest-that-is-only-rounding' && !item.readings && !item.refused && item.expect?.Nb_sousdim_fr !== undefined && item.expect.Q_rep_fr !== undefined)

describe('spec/components/warnings-for-weak-coolers.yaml', () => {
  it('has cases to compare', () => expect(comparable.length).toBeGreaterThan(20))
  it.each(comparable)('$id', ({ given, expect: expected }) => {
    const { state, cooledGroup } = closeCooledGroupHour({
      opened: { effectiveCooling: { authorized: true }, relaunch: { target: null } },
      effectiveHeatingAuthorized: false,
      emission: { emitterEnergyRequest: Number(given.Q_req_tot_ar_fr) },
      previous: { carry: { remainingEnergy: 0 }, undersizedHours: Number(given.Nb_sousdim_fr_1) },
      owner: { generatorId: 'cooler', generationId: 'generation' },
      generate: () => ({ cooling: { remainingEnergy: Number(expected.Q_rep_fr) }, diagnostics: {} })
    })
    expect(state.undersizedHours).toBe(Number(expected.Nb_sousdim_fr))
    if (Number(given.id_sousdim_court_fr_1) === 0 && expected.id_sousdim_court_fr !== undefined) {
      expect(Number(cooledGroup.undersizing.shortThresholdExceeded)).toBe(Number(expected.id_sousdim_court_fr))
    }
    if (Number(given.id_sousdim_long_fr_1) === 0 && expected.id_sousdim_long_fr !== undefined) {
      expect(Number(cooledGroup.undersizing.longThresholdExceeded)).toBe(Number(expected.id_sousdim_long_fr))
    }
  })
})
