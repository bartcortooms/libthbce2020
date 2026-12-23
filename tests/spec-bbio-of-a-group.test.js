// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { aggregateBbioNeedOutputs } from '../dist/method/simulation/bbio-needs.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/bbio-of-a-group.json', import.meta.url), 'utf8'))
const close = (found, wanted, name) => expect(Math.abs(found - wanted), name).toBeLessThan(absolute * Math.max(1, Math.abs(wanted)))
const asked = cases.filter(({ expect: wanted, readings }) => !readings && wanted !== 'refused')

/** The library starts from energies in Wh, so the needs are turned into those of a group. */
const group = (area, months) => ({
  monthly: months.map(([heating, cooling, lighting]) => ({
    energyWh: { heating: heating * area * 1000, cooling: cooling * area * 1000, lighting: lighting * area * 1000 }
  }))
})

describe('the Bbio of a group', () => {
  for (const { id, given, expect: wanted } of asked) {
    it(`agrees on ${id}`, () => {
      const months = given.B_Ch_mois.map((heat, month) => [heat, given.B_Fr_mois[month], given.B_Ecl_mois[month]])
      const { monthly, annual } = aggregateBbioNeedOutputs(80, [group(80, months)])
      close(annual.components.heatingNeeds, wanted.B_Ch_annuel, 'B_Ch_annuel')
      close(annual.components.coolingNeeds, wanted.B_Fr_annuel, 'B_Fr_annuel')
      close(annual.components.lightingNeeds, wanted.B_Ecl_annuel, 'B_Ecl_annuel')
      monthly.forEach(({ totalBbio }, month) => close(totalBbio, wanted.Bbio_pts_mois[month], `month ${month + 1}`))
      close(annual.totalBbio, wanted.Bbio_pts_annuel, 'Bbio_pts_annuel')
    })
  }

  it('refuses part of a year', () => expect(() => aggregateBbioNeedOutputs(80, [group(80, [[1, 0, 0]])])).toThrow(/complete member months/))
})
