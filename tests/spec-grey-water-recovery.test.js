// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { prepareDhMiEcsDemand } from '../dist/method/core/thermal-model/dh-ecs-demand.js'
import { UsageType } from '../dist/method/core/building/types.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/grey-water-recovery.json', import.meta.url), 'utf8'))

const house = greywaterRecovery => prepareDhMiEcsDemand({
  kind: 'FULL_SHARE_SINGLE_HOUSE_ECS_EMITTER',
  emitterId: 'e',
  groupId: 'g',
  generationId: 'w',
  secondaryNetworkId: 'n',
  usage: UsageType.SINGLE_FAMILY_HOUSE,
  groupArea: 100,
  servedAreaShare: 1,
  servedDwellingCount: 1,
  mixingShares: { ordinary: 1, economic: 0, timed: 0 },
  applianceClass: 'STANDARD_OR_OTHER',
  greywaterRecovery
})

/** The library finds the volume itself, from the house and the hour. The heat is proportional to it, so its heat per litre is taken times the volume of the case. */
function needWithoutRecovery (given) {
  const endHour = 8 // An hour in which water is drawn.
  const { energyDemand, mixedWater40Litres } = house('NONE').evaluate({
    groupId: 'g', emitterId: 'e', endHour, coldWaterBasis: 'SITE_CORRECTED', coldWater: { endHour, temperature: given.theta_cw }
  })
  return energyDemand / mixedWater40Litres * given.V_uw_em
}

/** The library has no recovery. These are the cases in which recovery leaves the need as it was. */
const unchanged = ({ given, expect: wanted, readings }) => !readings && wanted !== 'refused' && wanted.Q_w_em !== undefined &&
  (given.T_position === 'heater' || wanted.eps_fixe?.every(value => value === 0) || wanted.V_eg_recup?.every(value => value === 0))

describe('the heat that the drains of showers give back', () => {
  it('is not calculated by the library, which refuses it', () => {
    expect(() => house('INDIVIDUAL')).toThrow('without greywater recovery')
  })
  const compared = cases.filter(unchanged)
  for (const { id, given, expect: wanted } of compared) {
    it(`agrees on the need that recovery does not change in ${id}`, () => {
      expect(Math.abs(needWithoutRecovery(given) - wanted.Q_w_em)).toBeLessThan(absolute * Math.max(1, wanted.Q_w_em))
    })
  }
  it('compares enough cases', () => expect(compared.length).toBeGreaterThan(15))
})
