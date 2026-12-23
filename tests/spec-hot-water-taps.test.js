// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { prepareDhMiEcsDemand } from '../dist/method/core/thermal-model/dh-ecs-demand.js'
import { UsageType } from '../dist/method/core/building/types.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/hot-water-taps.json', import.meta.url), 'utf8'))
/** A case of the independent reading may leave out a part. */
const near = (found, wanted, name) => wanted === undefined || expect(Math.abs(found - wanted), name).toBeLessThanOrEqual(absolute)

/** The library knows the four rows of Table 275, and nothing for a system without a shower or bath. */
const APPLIANCES = { showers: 'SHOWERS_ONLY', 'small-bath': 'SMALL_BATH', 'standard-bath': 'STANDARD_OR_OTHER', 'large-bath': 'LARGE_BATH' }

const emitter = (given, i) => prepareDhMiEcsDemand({
  kind: 'FULL_SHARE_SINGLE_HOUSE_ECS_EMITTER',
  emitterId: 'e',
  groupId: 'g',
  generationId: 'w',
  secondaryNetworkId: 'n',
  usage: UsageType.SINGLE_FAMILY_HOUSE,
  groupArea: 100,
  servedAreaShare: 1,
  servedDwellingCount: 1,
  mixingShares: { ordinary: given.part_melangeur[i], economic: given.part_mitigeur[i], timed: given.part_temporisateur[i] },
  applianceClass: APPLIANCES[given.App_ecs[i]],
  greywaterRecovery: 'NONE'
})

const total = (given, i) => given.part_melangeur[i] + given.part_mitigeur[i] + given.part_temporisateur[i]
// The library follows the chosen reading of every ambiguity, so it is not compared with the others.
// It has houses only. Collective housing has the same values in every table of the sheet, so those cases are calculated as houses.
const homes = cases.filter(({ given, readings }) => !readings && ['house', 'collective'].includes(given.Usage_zone))
/** The library wants shares that add up to 1 without a margin, so it refuses three shares of 0.333. */
const known = given => given.App_ecs.map((_, i) => i).filter(i => given.App_ecs[i] in APPLIANCES && Math.abs(total(given, i) - 1) < 1e-12)
const calculated = homes.filter(item => item.expect !== 'refused' && known(item.given).length)

describe('the water that taps, showers and baths save', () => {
  it.each(calculated)('agrees on $id', ({ given, expect: wanted }) => {
    for (const i of known(given)) {
      const found = emitter(given, i)
      near(found.emitterCorrection, wanted.corr_em?.[i], 'corr_em')
      near(found.applianceCorrection, wanted.corr_app?.[i], 'corr_app')
      near(found.correction, wanted.corr_e?.[i], 'corr_e')
    }
  })

  it.each(homes.filter(item => item.expect === 'refused'))('refuses $id', ({ given }) => {
    expect(() => emitter(given, 0)).toThrow(/shares/)
  })

  it('compares enough cases', () => expect(calculated.length).toBeGreaterThan(30))
})
