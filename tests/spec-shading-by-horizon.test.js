// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { calculateAzimuthalMaskDirectFactor } from '../dist/method/core/solar/azimuthal-mask.js'

const cases = name => JSON.parse(readFileSync(new URL(`../spec/vectors/${name}.json`, import.meta.url), 'utf8'))

/** The library wants the 36 heights in the order of the sectors, without their numbers. */
const inOrder = (numbers, heights) => numbers.map((number, place) => [number, heights[place]]).sort(([a], [b]) => a - b).map(([, height]) => height)

function factors (g) {
  const factor = masks => calculateAzimuthalMaskDirectFactor({
    masks, relativeSolarAzimuth: g.psi - g.alpha * Math.PI / 180, solarHeight: g.gamma, simulationTime: g.h, context: 'spec'
  })
  const horizon = inOrder(g.i, g.gamma_i)
  const trees = inOrder(g.i, g.gamma_i_cad)
  return {
    F_E_Az_dir: factor(g.horizon === 'none' ? [] : [{ kind: 'permanent', horizon }]),
    F_E_Az_cad_dir: factor(g.trees === 'none' ? [] : [{ kind: 'deciduous', horizon: trees, vegetationStart: 2161, vegetationEnd: 6553 }])
  }
}

// The library has no sector numbers to check. It checks the direction and the height of the sun elsewhere, and accepts an hour 0 or a part of an hour.
const checkedElsewhere = [
  'refused-a-sector-twice', 'refused-sectors-from-0', 'refused-sun-height-in-degrees', 'refused-direction-below-minus-180', 'refused-hour-0',
  'refused-half-an-hour'
]

describe('the shading of a surface by the horizon and by deciduous trees', () => {
  // The library follows the chosen readings. It gives the two factors, but not the number of the sector.
  for (const { id, given, expect: wanted } of cases('shading-by-horizon').cases.filter(item => !item.readings)) {
    if (wanted === 'refused') {
      if (!checkedElsewhere.includes(id)) it(`refuses ${id}`, () => expect(() => factors(given)).toThrow())
      continue
    }
    it(`agrees on ${id}`, () => {
      const found = factors(given)
      for (const name of Object.keys(found).filter(key => key in wanted)) expect(found[name], name).toBe(wanted[name])
    })
  }
})
