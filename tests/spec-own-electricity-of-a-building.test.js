// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { calculateBuildingSelfConsumptionHour } from '../dist/method/simulation/photovoltaic-self-consumption.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/own-electricity-of-a-building.json', import.meta.url), 'utf8'))
const close = (found, wanted, name) => expect(Math.abs(found - wanted), name).toBeLessThan(absolute * Math.max(1, Math.abs(wanted)))

const POSTS = ['heating', 'cooling', 'ecs', 'lighting', 'ventilationAuxiliary', 'distributionAuxiliary', 'occupantMobility']

/** What the library covers: one building whose only production is that of the panels on it. */
const covered = given => [given.P_ond_projet, given.W_elec_tous_usages_autre, given.Q_ef_prelec].every(list => list.length === 0)

/** The first seven uses of a case are the library's uses, the eighth is the plug loads. A power in W over one hour is the same number in Wh. */
const run = given => calculateBuildingSelfConsumptionHour({
  endHour: 1,
  consumed: Object.fromEntries(POSTS.map((post, i) => [post, given.W_elec_cons[i] ?? 0])),
  householdAppliances: given.W_elec_cons[7] ?? 0,
  production: given.P_ond.reduce((sum, power) => sum + power, 0)
})

describe('electricity that a building makes, uses itself and imports', () => {
  const asked = cases.filter(({ given, readings }) => !readings && covered(given))

  it.each(asked.filter(({ expect: wanted }) => wanted !== 'refused'))('agrees on $id', ({ given, expect: wanted }) => {
    const found = run(given)
    close(found.allUsesConsumption, wanted.W_elec_tous_usages, 'all uses')
    close(found.production, wanted.E_elec_prod_tot, 'production')
    close(found.selfConsumed, wanted.E_elec_prod_AC, 'used by the building itself')
    close(found.exported, wanted.E_elec_prod_tot - wanted.E_elec_prod_AC, 'export')
    close(found.selfConsumptionRate, wanted.TAC, 'TAC')
    close(found.selfProductionRate, wanted.TAP, 'TAP')
    const imported = [...POSTS.map(post => found.imported[post]), found.importedHouseholdAppliances]
    wanted.W_elec_IMP.forEach((energy, i) => close(imported[i], energy, `import of use ${i}`))
    close(imported.reduce((sum, energy) => sum + energy, 0), wanted.W_elec_tous_usages_IMP, 'import of all uses')
  })

  it.each(asked.filter(({ expect: wanted }) => wanted === 'refused'))('refuses $id', ({ given }) => {
    expect(() => run(given)).toThrow()
  })
})
