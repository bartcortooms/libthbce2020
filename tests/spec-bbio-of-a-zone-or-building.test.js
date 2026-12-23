// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { aggregateBbioNeedOutputs } from '../dist/method/simulation/bbio-needs.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/bbio-of-a-zone-or-building.json', import.meta.url), 'utf8'))
const close = (found, wanted, name) => expect(Math.abs(found - wanted), name).toBeLessThan(absolute * Math.max(1, Math.abs(wanted)))
const asked = cases.filter(({ expect: wanted, readings }) => !readings && wanted !== 'refused')

/** The library starts from energies in Wh, so the needs are turned into those of a group. */
const group = (area, months) => ({
  monthly: months.map(([heating, cooling, lighting]) => ({
    energyWh: { heating: heating * area * 1000, cooling: cooling * area * 1000, lighting: lighting * area * 1000 }
  }))
})

describe('the Bbio of a zone or a building', () => {
  for (const { id, given, expect: wanted } of asked) {
    it(`agrees on ${id}`, () => {
      const none = Array.from({ length: 11 }, () => [0, 0, 0])
      const groups = given.SREF_gr.map((area, i) => group(area, [[given.B_Ch_annuel[i], given.B_Fr_annuel[i], given.B_Ecl_annuel[i]], ...none]))
      // The library takes the area of the whole from its caller.
      const { annual } = aggregateBbioNeedOutputs(wanted.SREF, groups)
      close(annual.components.heatingNeeds, wanted.B_Ch, 'B_Ch')
      close(annual.components.coolingNeeds, wanted.B_Fr, 'B_Fr')
      close(annual.components.lightingNeeds, wanted.B_Ecl, 'B_Ecl')
      close(annual.totalBbio, wanted.Bbio_pts, 'Bbio_pts')
    })
  }
})
