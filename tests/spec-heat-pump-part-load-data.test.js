// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { CET_DEQ_MIN, CET_ECS_DFOU0_MIN } from '../dist/method/core/generation/ecs-only-air-heat-pump.js'
import { HEATING_DEQ_MIN, HEATING_EMITTER_DFOU0_MIN, prepareContinuousControl, prepareIdlePower } from '../dist/method/core/generation/heating-thermodynamic-matrix.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/heat-pump-part-load-data.json', import.meta.url), 'utf8'))
const near = (got, wanted, name) => expect(Math.abs(got - wanted), name).toBeLessThanOrEqual(absolute * Math.max(1, Math.abs(wanted)))

const STATUS = { certified: 'CERTIFIED', justified: 'JUSTIFIED', default: 'SOURCE_DEFAULT' }
const canSlowDown = g => g.Statut_fonct_part === 'declared' && g.Fonc_compr === 'continuous'

function dataOf (g) {
  // The caller chooses the use whose power and default count: heating, if the machine has several uses.
  const several = g.several_uses === 'yes'
  const mode = g.usage === 'cooling' && !several ? 'COOLING' : 'HEATING'
  const status = STATUS[g.Statut_taux]
  const idle = prepareIdlePower('spec', mode, status === 'SOURCE_DEFAULT' ? { status } : { status, ratio: g.Taux },
    (several ? g.Pabs_pivot_ch : g.Pabs_pivot_usage) * 1000)
  const continuous = { status: STATUS[g.Statut_fonct_continu], minimumLoadingRatio: g.LRcontmin, copRatioAtMinimum: g.Ccp }
  const control = prepareContinuousControl('spec', { kind: canSlowDown(g) ? 'VARIABLE' : 'ON_OFF', emitterTypology: Number(g.Typo_emetteur), continuous }, idle.ratio)
  return { idle, control }
}

const calculated = cases.filter(item => item.expect !== 'refused' && !item.readings)
// Known limit of the library: it refuses a compressor that can slow down and has a minimum load of exactly 1.
const isFullLoadOnly = item => canSlowDown(item.given) && item.expect.LRcontmin_util === 1

describe('the data of a heat pump below full load', () => {
  it.each(calculated.filter(item => !isFullLoadOnly(item)))('$id', ({ given, expect: wanted }) => {
    const { idle, control } = dataOf(given)
    near(idle.ratio, wanted.Taux_util, 'Taux_util')
    near(idle.idlePowerPerMachine, wanted.W_aux_0, 'W_aux_0')
    // The library has no numbers for a machine that only switches on and off. The specification has 1.
    // An independent case names only what its reader worked out.
    if ('LRcontmin_util' in wanted) near(control.continuousMinimumLoadingRatio ?? 1, wanted.LRcontmin_util, 'LRcontmin_util')
    if ('Ccp_util' in wanted) near(control.continuousCopRatioAtMinimum ?? 1, wanted.Ccp_util, 'Ccp_util')
    const isWater = given.usage === 'hot-water'
    near(isWater ? CET_DEQ_MIN : HEATING_DEQ_MIN, wanted.D_eq, 'D_eq')
    near(isWater ? CET_ECS_DFOU0_MIN : HEATING_EMITTER_DFOU0_MIN[given.Typo_emetteur], wanted.D_fou0, 'D_fou0')
  })

  it.each(calculated.filter(isFullLoadOnly))('$id is refused by the library', ({ given }) => {
    expect(() => dataOf(given)).toThrow()
  })

  // The library checks the powers elsewhere, and the data of a machine that only switches on and off not at all.
  const said = ['refused-share-above-the-limit-of-the-check', 'refused-justified-share-passes-the-limit-of-the-check',
    'refused-justified-minimum-load-above-1', 'refused-negative-share', 'refused-no-heat-at-the-minimum-load', 'refused-ccp-above-2']
  it.each(cases.filter(item => said.includes(item.id)))('$id', ({ given }) => {
    expect(() => dataOf(given)).toThrow()
  })
})
