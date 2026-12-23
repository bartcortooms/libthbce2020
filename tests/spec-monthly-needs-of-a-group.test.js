// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { aggregateBbioNeedOutputs } from '../dist/method/simulation/bbio-needs.js'
import { getRegulatoryUsageDefinition } from '../dist/method/core/building/regulatory-reference-surface.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/monthly-needs-of-a-group.json', import.meta.url), 'utf8'))
const close = (found, wanted, name) => expect(Math.abs(found - wanted), name).toBeLessThan(absolute * Math.max(1, Math.abs(wanted)))
const asked = cases.filter(({ expect: wanted, readings }) => !readings && wanted !== 'refused')

/** The library counts cold as a positive number, and light in Wh. Over one hour W and Wh are the same number. */
function january (g) {
  const sum = (list, sign = 1) => list.reduce((total, value) => total + sign * value, 0)
  const none = { heating: 0, cooling: 0, lighting: 0 }
  const energyWh = { heating: sum(g.Q_sys_ch), cooling: sum(g.Q_sys_fr, -1), lighting: sum(g.C_ECL_GR) }
  const year = { monthly: Array.from({ length: 12 }, (_, month) => ({ energyWh: month === 0 ? energyWh : none })) }
  return area => aggregateBbioNeedOutputs(area, [year]).monthly[0]
}

describe('the needs of a group in one month', () => {
  for (const { id, given, expect: wanted } of asked) {
    it(`agrees on ${id}`, () => {
      const { components } = january(given)(wanted.SREF_gr)
      close(components.heatingNeeds, wanted.B_Ch_mois, 'B_Ch_mois')
      close(components.coolingNeeds, wanted.B_Fr_mois, 'B_Fr_mois')
      close(components.lightingNeeds, wanted.B_Ecl_mois, 'B_Ecl_mois')
    })
  }

  // The library knows only these uses. It refuses the others.
  it('counts the living area in uses 1 and 2 and the useful area in 4, 5 and 16', () => {
    const known = asked.filter(({ given }) => ['1', '2', '4', '5', '16'].includes(given.Usage_number))
    expect(new Set(known.map(({ given }) => given.Usage_number)).size).toBeGreaterThan(2)
    for (const { given, expect: wanted } of known) {
      const { surfaceBasis } = getRegulatoryUsageDefinition(Number(given.Usage_number), 'test')
      expect(wanted.SREF_gr).toBe(surfaceBasis === 'SHAB' ? given.SHAB_gr : given.SU_gr)
    }
  })
})
