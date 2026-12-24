// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { accumulatePhotovoltaicPeriod, beginPhotovoltaicPeriod, photovoltaicAnnualRates } from '../dist/method/simulation/photovoltaic-self-consumption.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/own-electricity-by-month.json', import.meta.url), 'utf8'))
const close = (found, wanted, name) => expect(Math.abs(found - wanted), name).toBeLessThan(absolute * Math.max(1, Math.abs(wanted)))

/** What the library covers: solar panels only. It does not divide by the area. */
const covered = ({ given, expect: wanted, readings }) => !readings && wanted !== 'refused' && given.Cef_tot_comb.length === 0 && given.E_elec_prod_coge.every(energy => energy === 0)

const run = given => {
  const period = beginPhotovoltaicPeriod()
  given.E_elec_prod_PV.forEach((production, i) => {
    const selfConsumed = given.E_elec_prod_PV_AC[i]
    accumulatePhotovoltaicPeriod(period, {
      production, selfConsumed, exported: production - selfConsumed, householdAppliances: 0, importedHouseholdAppliances: 0,
      selfConsumedByRegulatoryPosts: selfConsumed, selfConsumedByHouseholdAppliances: 0, allUsesConsumption: selfConsumed
    })
  })
  return period
}

describe('electricity made, used on site and sold in a month or a year', () => {
  it.each(cases.filter(covered))('agrees on $id', ({ given, expect: wanted }) => {
    const found = run(given)
    const perArea = energy => energy / 1000 / given.SREF
    close(perArea(found.production), wanted.O_Eef_prod_PV, 'production')
    close(perArea(found.selfConsumed), wanted.O_Eef_prod_PV_AC, 'used on site')
    close(perArea(found.exported), wanted.O_Eef_Elec_Exportee, 'export')
    // Without production the library gives no rate, and the specification 0
    close(photovoltaicAnnualRates(found).selfConsumptionRatePercent ?? 0, wanted.O_TAC_elec_PV, 'rate of self-use')
  })
})
