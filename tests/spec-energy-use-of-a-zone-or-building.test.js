// The library against the test cases of the implementation-neutral specification in spec/.
// The library has no function that turns devices into uses: residential-thc-hour.ts does it inside the simulation of a house.
// So this tests only the two totals over the uses, Eqs. 2518 and 2519.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { calculateBuildingSelfConsumptionHour } from '../dist/method/simulation/photovoltaic-self-consumption.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/energy-use-of-a-zone-or-building.json', import.meta.url), 'utf8'))
const close = (found, wanted, name) => expect(Math.abs(found - wanted), name).toBeLessThan(absolute * Math.max(1, Math.abs(wanted)))

const POSTS = {
  heating: 'ch', cooling: 'fr', ecs: 'ecs', lighting: 'ecl', ventilationAuxiliary: 'auxvent', distributionAuxiliary: 'auxdist', occupantMobility: 'depl'
}

describe('electricity for all uses of a zone or building', () => {
  // The blind reader gives no totals for a single group.
  const asked = cases.filter(({ expect: wanted, readings }) => !readings && wanted !== 'refused' && wanted.W_elec_tous_usages !== undefined)

  it.each(asked)('agrees on the totals of $id', ({ given, expect: wanted }) => {
    const found = calculateBuildingSelfConsumptionHour({
      endHour: 1,
      consumed: Object.fromEntries(Object.entries(POSTS).map(([name, post]) => [name, wanted[`W_elec_cons_${post}`]])),
      householdAppliances: given.W_cef_mobilier.reduce((sum, energy) => sum + energy, 0),
      production: 0
    })
    close(found.regulatoryConsumption, wanted.W_elec_hors_mobilier, 'without plug loads')
    close(found.allUsesConsumption, wanted.W_elec_tous_usages, 'with plug loads')
  })
})
