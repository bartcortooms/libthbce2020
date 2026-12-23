// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { WinterEnvelopeLossAccumulator } from '../dist/method/simulation/winter-envelope-losses.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/losses-of-a-zone.json', import.meta.url), 'utf8'))
const close = (found, wanted, name) => expect(Math.abs(found - wanted), name).toBeLessThan(absolute * Math.max(1, Math.abs(wanted)))
const WINTER = 1416

/** The same losses in every hour, so that their mean is that of the case. */
function library (g) {
  const groups = g.H_Th_pt.map((bridges, i) => ({
    groupId: `g${i}`,
    static: { upperOpaqueWPerK: g.H_gr_Th_ophh[i], verticalOpaqueWPerK: g.H_gr_Th_opv[i], lowerOpaqueWPerK: g.H_gr_Th_ophb[i], linearBridgesWPerK: bridges },
    hgesWPerK: g.H_ges_hiver_gr[i],
    hventWPerK: g.H_vent_hiver_gr[i],
    defectMassFlowsKgPerS: []
  }))
  const sums = new WinterEnvelopeLossAccumulator(groups.map(({ groupId }) => ({ groupId, zoneId: 'z' })))
  for (let hour = 0; hour < WINTER; hour++) sums.recordCompletedHour(hour, groups, 3600)
  return sums.report().zones[0]
}

describe('the heat losses of a zone in winter', () => {
  for (const { id, given, expect: wanted } of cases) {
    if (wanted === 'refused') {
      it(`refuses ${id}`, () => expect(() => library(given)).toThrow())
      continue
    }
    it(`agrees on ${id}`, () => {
      const { static: { coefficients }, winterBays, winterSpecificVentilation } = library(given)
      close(coefficients.upperOpaqueWPerK, wanted.H_th_ophh_zn, 'H_th_ophh_zn')
      close(coefficients.verticalOpaqueWPerK, wanted.H_th_opv_zn, 'H_th_opv_zn')
      close(coefficients.lowerOpaqueWPerK, wanted.H_th_ophb_zn, 'H_th_ophb_zn')
      close(coefficients.linearBridgesWPerK, wanted.H_th_PT_zn, 'H_th_PT_zn')
      close(winterBays.meanWPerK, wanted.H_ges_hiver_zn, 'H_ges_hiver_zn')
      close(winterSpecificVentilation.meanWPerK, wanted.H_vent_hiver_zn, 'H_vent_hiver_zn')
    })
  }
})
