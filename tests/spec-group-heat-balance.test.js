// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { RCNetwork3Node } from '../dist/method/core/thermal-model/rc-network.js'
import { calculatePtrm, getPtop } from '../dist/method/core/thermal-model/thermal-coefficients.js'

const cases = name => JSON.parse(readFileSync(new URL(`../spec/vectors/${name}.json`, import.meta.url), 'utf8'))

/** The library takes one outdoor temperature. The specification takes three equivalent ones, so their differences become node powers. */
function heatBalance (g) {
  const outdoor = g.theta_ei_eq
  const his = 9.1
  const windows = g.A_baies === 0 ? 0 : (1 - g.H_ges / (g.A_baies * his)) * g.phi_l
  // The library wants the wall's own conductance T beside a negative H_gemq = T M / (M - T) (Eq. 339).
  const wall = g.H_gemq * g.H_gmqs / (g.H_gmqs + g.H_gemq)
  const coupling = g.H_gemq < 0 && { eq339Coupling: { HTH: wall, opaqueSourceMultiplier: g.H_gmqs / (g.H_gmqs - wall) } }
  const network = new RCNetwork3Node(1, g.C_mq)
  const { finalState, meanTemperatures } = network.stepDetailed(
    { θi: g.theta_mq_previous, θs: g.theta_mq_previous, θmq: g.theta_mq_previous, timestamp: 0 },
    {
      φi: g.phi_i + g.phi_sys_conv,
      φs: windows + g.phi_la + g.phi_sys_rad_s,
      φmq: g.phi_mq + g.phi_sys_rad_mq + g.phi_mq_seq + g.phi_mq_ann + g.H_gemq * (g.theta_em - outdoor),
      φsl: g.H_ges * (g.theta_es - outdoor),
      φsh: 0
    },
    { Hgis: g.H_gis, Hgmqs: g.H_gmqs, Hgei: g.H_gei, Hgem: g.H_gemq, Hges: g.H_ges, ...coupling },
    outdoor, 3600 * g.dt)
  const outputs = (tag, { θi, θs, θmq }) => {
    const radiant = calculatePtrm() * θs + (1 - calculatePtrm()) * θi
    return {
      ['theta_i_' + tag]: θi, ['theta_s_' + tag]: θs, ['theta_mq_' + tag]: θmq,
      ['theta_rm_' + tag]: radiant, ['theta_op_' + tag]: getPtop() * radiant + (1 - getPtop()) * θi
    }
  }
  return { ...outputs('mean', meanTemperatures), ...outputs('end', finalState) }
}

describe('the heat balance of a group', () => {
  const { absolute, cases: all } = cases('group-heat-balance')
  // The library follows the chosen reading of every ambiguity, so it is not compared with the others.
  for (const { id, given, expect: wanted } of all.filter(item => !item.readings)) {
    // The library checks its declarations where they are made, so only the cases with a result are compared.
    if (wanted === 'refused') continue
    it(`agrees on ${id}`, () => {
      const found = heatBalance(given)
      for (const [name, value] of Object.entries(wanted)) expect(Math.abs(found[name] - value), name).toBeLessThan(absolute)
    })
  }
})
