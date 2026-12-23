// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { createWallToUnheatedBuffer } from '../dist/method/core/building/unheated-buffer-reduction.js'

const cases = name => JSON.parse(readFileSync(new URL(`../spec/vectors/${name}.json`, import.meta.url), 'utf8'))

/**
 * The library calculates the factor from the losses of the space, and the specification receives it. Losses of 1 − b towards the rooms and
 * b towards outdoors give the factor b. This rearranges the input. The library does not calculate the temperature of the space, and it
 * refuses a space from which a water heater takes heat.
 */
const wall = (factor, heat) => createWallToUnheatedBuffer({
  id: 'wall',
  name: 'wall',
  groupId: 'group',
  area: 10,
  uValue: 0.3,
  orientation: 'N',
  inclination: 90,
  buffer: {
    id: 'garage',
    kind: 'OTHER_UNHEATED_SPACE',
    solarized: false,
    dhwHeatRejection: heat,
    losses: { heatedToBufferTransmission: 1 - factor, bufferToExteriorTransmission: factor, airFromHeatedVolume: 0, airFromExterior: 0 }
  }
})

describe('an unheated space without glass', () => {
  const { absolute, cases: all } = cases('unglazed-buffer-space')
  const answered = all.filter(item => !item.readings && item.expect !== 'refused')
  const heat = given => given.Phi_rejet_gnr_previous.reduce((total, one) => total + one, 0)

  for (const { id, given, expect: wanted } of answered.filter(item => heat(item.given) === 0 && item.given.b_et_ns >= 0)) {
    it(`agrees on ${id}`, () => {
      const { bFactor, opaqueSolar } = wall(given.b_et_ns, 0)
      expect(Math.abs(bFactor - wanted.b_therm)).toBeLessThanOrEqual(absolute)
      // The library keeps the sun off such a wall by a label, where the specification has the factor 0.
      expect(opaqueSolar).toEqual({ exposure: 'NOT_EXPOSED', reason: 'BUFFER_SPACE' })
      expect(wanted.b_solaire).toBe(0)
    })
  }
  for (const { id, given } of answered.filter(item => heat(item.given) !== 0 && item.given.b_et_ns >= 0)) {
    it(`does not calculate a water heater in the space: ${id}`, () => {
      expect(() => wall(given.b_et_ns, heat(given))).toThrow(/dhwHeatRejection/)
    })
  }
})
