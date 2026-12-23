// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { resolvedAtticBFactorValue, selectAtticBFactor } from '../dist/method/core/building/attic-b-factor.js'

const cases = name => JSON.parse(readFileSync(new URL(`../spec/vectors/${name}.json`, import.meta.url), 'utf8'))
const columns = [0, 0.3, 1.5, 3, 7, 9]

/**
 * The library has these tables for attics only. It gets the loss by air of any other space as a number, and it does not know the rule that a
 * veranda never counts as insulated, so the test applies that rule.
 */
function played (g, U_V_ue) {
  const input = {
    buildingId: 'house',
    atticId: 'attic',
    aiuInsulation: g.iu_insulated === 'yes' ? 'INSULATED' : 'NON_INSULATED',
    aueInsulation: g.ue_insulated === 'yes' && g.space !== 'veranda' ? 'INSULATED' : 'NON_INSULATED',
    ratioSource: { kind: 'ATTRIBUTABLE_AREAS', aiuArea: g.A_iu, aueArea: g.A_ue },
    uvSource: g.air === 'type' && g.space === 'attic'
      ? { kind: 'TABLE_6', usageFamily: 'MI', ao: g.A_o, ac: g.A_c }
      : { kind: 'EXPLICIT_UV', uvUe: U_V_ue }
  }
  const found = selectAtticBFactor(input)
  return { found, value: resolvedAtticBFactorValue(found, input) }
}

describe('the factor of an unheated space, from the tables', () => {
  const { absolute, cases: all } = cases('unheated-space-factor-default')
  const answered = all.filter(item => !item.readings && item.expect !== 'refused' && 'b_et_ns' in item.expect)
  const atLimit = g => g.air === 'type' && g.space === 'attic' && [0.0003, 0.003].some(limit => Math.abs(g.A_o / g.A_c - limit) < 1e-12)
  const between = item => [2, 4].includes(item.expect.tableau) && !columns.includes(item.expect.U_V_ue)

  for (const { id, given, expect: wanted } of answered.filter(item => !atLimit(item.given) && !between(item))) {
    it(`agrees on ${id}`, () => {
      const { found, value } = played(given, wanted.U_V_ue)
      expect(found.tableId).toBe(wanted.tableau)
      expect(Math.abs(found.uvUe - wanted.U_V_ue)).toBeLessThanOrEqual(absolute * 9)
      expect(Math.abs(value - wanted.b_et_ns)).toBeLessThanOrEqual(absolute)
    })
  }
  for (const { id, given, expect: wanted } of answered.filter(item => atLimit(item.given))) {
    it(`has no class exactly at a limit, where the specification takes the stronger one: ${id}`, () => {
      expect(() => played(given, wanted.U_V_ue)).toThrow(/UNASSIGNED_ATTIC_TABLE6_BOUNDARY/)
    })
  }
  for (const { id, given, expect: wanted } of answered.filter(item => !atLimit(item.given) && between(item))) {
    it(`does not interpolate in Tables 2 and 4, where the specification does: ${id}`, () => {
      expect(() => played(given, wanted.U_V_ue)).toThrow(/UNSUPPORTED_ATTIC_UV_INTERPOLATION/)
    })
  }
})
