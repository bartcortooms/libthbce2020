// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { calculateUnheatedBufferLossReduction } from '../dist/method/core/building/unheated-buffer-reduction.js'

const cases = name => JSON.parse(readFileSync(new URL(`../spec/vectors/${name}.json`, import.meta.url), 'utf8'))

/** The library takes the air as a flow only. A loss per m² is given to it as part of the loss through the walls. */
const played = g => calculateUnheatedBufferLossReduction({
  heatedToBufferTransmission: g.H_iu,
  bufferToExteriorTransmission: g.H_ue + (g.air === 'type' ? g.U_V_ue * g.A_ue : 0),
  airFromHeatedVolume: g.Q_iu,
  airFromExterior: g.air === 'flow' ? g.Q_ue : 0
})

describe('the factor of an unheated space, calculated', () => {
  const { absolute, cases: all } = cases('unheated-space-factor')
  for (const { id, given, expect: wanted } of all.filter(item => !item.readings && item.expect !== 'refused')) {
    it(`agrees on ${id}`, () => {
      const { b, heatedToBufferLoss, bufferToExteriorLoss } = played(given)
      const near = (value, name) => { if (name in wanted) expect(Math.abs(value - wanted[name]), name).toBeLessThanOrEqual(absolute * Math.max(1, wanted[name])) }
      near(b, 'b_et_ns')
      near(heatedToBufferLoss, 'D_iu')
      near(bufferToExteriorLoss, 'D_ue')
    })
  }
  it('has no factor without any loss', () => {
    expect(() => played({ H_ue: 0, H_iu: 0, air: 'flow', Q_ue: 0, Q_iu: 0 })).toThrow(/undefined/)
  })
})
