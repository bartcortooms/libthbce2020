// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { UsageType } from '../dist/method/core/building/types.js'
import { computeSors, computeSurventilationFlow } from '../dist/method/core/ventilation/bay-opening.js'
import { resolveOpeningStackHeight } from '../dist/method/core/ventilation/opening-stack-height.js'
import { computeBayEffectiveMaximumOpening } from '../dist/method/core/ventilation/pm-air-passage.js'
import { resolveSurventilationTraversant } from '../dist/method/core/ventilation/surventilation-traversance.js'

const cases = name => JSON.parse(readFileSync(new URL(`../spec/vectors/${name}.json`, import.meta.url), 'utf8'))

// The numbers of Table 43 against the names of the library, which has these uses only.
const usages = new Map([
  ['1', UsageType.SINGLE_FAMILY_HOUSE], ['2', UsageType.COLLECTIVE_HOUSING], ['3', UsageType.OFFICE],
  ['4', UsageType.PRIMARY_EDUCATION], ['5', UsageType.SECONDARY_EDUCATION_DAY]
])

function stackHeight (g, usage) {
  const group = openingStackHeight => resolveOpeningStackHeight(usage, { id: 'group', openingStackHeight })
  // The library refuses an exception of 4 m or less. The caller then declares the general case.
  if (g.tall === 'no' || g.dz_ouv <= 4) return group({ kind: 'GENERAL' })
  return group(g.tall === 'houses' ? { kind: 'INDIVIDUAL_HOUSING', sharedDwellingOpeningSpan: g.dz_ouv } : { kind: 'TALL_ROOMS', roomOpeningSpans: [g.dz_ouv] })
}

function library (g) {
  // The hourly loop of the library takes this minimum itself. It stands for Eqs. 248 and 249.
  const open = g.Rouv_b.map((share, i) => Math.min(share * g.Aouvmax_b[i], computeBayEffectiveMaximumOpening(
    g.Aouvmax_b[i], g.Typo_PM[i] === '5' ? { kind: 'no-protection' } : { kind: 'protected', rprot: g.Rprot[i], pmClass: Number(g.Typo_PM[i]) })))
  const Aouv = open.reduce((sum, area) => sum + area, 0)
  const usage = usages.get(g.Usage_number) ?? UsageType.OFFICE
  const crossed = resolveSurventilationTraversant(usage, { id: 'group', name: 'group', ...(g.Usage_number === '2' ? { surventilationTraversant: g.flats_crossed === 'yes' } : {}) })
  // The library counts directions from the north.
  const Sors = crossed ? computeSors(open.map((areaM2, i) => ({ areaM2, azimuthDeg: g.alpha_b[i] + 180, tiltDeg: g.beta_b[i] }))) : 0
  const flow = computeSurventilationFlow(Aouv, Sors, g.V_ventc, stackHeight(g, usage), Math.abs(g.theta_ext - g.theta_i_fin), crossed)
  return { Aouv_b: open, Aouv, Sors, Qv_surv_ouv_gr: flow }
}

describe('outdoor air through open windows', () => {
  const { absolute, cases: all } = cases('window-airflow')
  const known = all.filter(item => !item.readings && item.expect !== 'refused' && usages.has(item.given.Usage_number))
  for (const { id, given, expect: wanted } of known) {
    it(`agrees on ${id}`, () => {
      const found = library(given)
      for (const name of Object.keys(found).filter(key => key in wanted)) {
        const pairs = [found[name]].flat().map((value, i) => [value, [wanted[name]].flat()[i]])
        for (const [value, right] of pairs) expect(Math.abs(value - right), name).toBeLessThanOrEqual(absolute * Math.max(1, Math.abs(right)))
      }
    })
  }

  it('refuses a wind below zero and a tall house that is an office', () => {
    for (const id of ['refused-negative-wind', 'refused-tall-house-that-is-an-office']) {
      const { given, expect: wanted } = all.find(item => item.id === id)
      expect(wanted).toBe('refused')
      expect(() => library(given), id).toThrow()
    }
  })
})
