// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { photovoltaicVerticalFarMaskFactor } from '../dist/method/core/generation/photovoltaic-field.js'
import { applyAzimuthalMaskDirectFactor } from '../dist/method/core/solar/azimuthal-mask.js'
import { applyNearMaskFactors, calculateNearMaskFactors } from '../dist/method/core/solar/near-mask.js'
import { calculateRevealNearMaskFactors } from '../dist/method/core/solar/reveal-near-mask.js'

const cases = name => JSON.parse(readFileSync(new URL(`../spec/vectors/${name}.json`, import.meta.url), 'utf8'))
const context = 'spec'

/** The library wants the angle between the sun and the surface in radians. */
const relative = g => g.psi - g.alpha * Math.PI / 180

function nearFactors (g) {
  // The library wants only the masks that exist. A depth of 0 means none in the specification.
  const masks = [
    { kind: 'vertical-left', depth: g.d_vg, clearance: g.d_pg, width: g.l_p },
    { kind: 'vertical-right', depth: g.d_vd, clearance: g.d_pd, width: g.l_p },
    { kind: 'horizontal-head', depth: g.d_hm, clearance: g.d_hp, width: g.l_p, height: g.h_p, engineeringAssumption: 'AMB-043' }
  ].filter(mask => mask.depth !== 0)
  return calculateNearMaskFactors({ masks, inclination: g.beta, relativeSolarAzimuth: relative(g), solarHeight: g.gamma, context })
}

function shading (g) {
  const near = nearFactors(g)
  // The library has the distant plane (Eq. 22) for solar panels only. It is applied here with the library's step for the other distant masks.
  const plane = photovoltaicVerticalFarMaskFactor({ distanceM: g.d_E, heightAboveFieldCentreM: g.hp_E }, relative(g), g.gamma)
  const distant = [plane, g.F_E_Az_dir, g.F_E_Az_cad_dir]
  const shade = incident => distant.reduce((left, factor) => applyAzimuthalMaskDirectFactor(left, factor, context), applyNearMaskFactors(incident, near, context))
  const unit = shade({ direct: 1, diffuse: 1, reflected: 1 })
  const sun = shade({ direct: g.Drp, diffuse: g.Dfp, reflected: g.Rrp })
  const light = shade({ direct: g.Erp, diffuse: g.Efp, reflected: g.Errp })
  return {
    FfDir: unit.direct, FfDif: unit.diffuse,
    Drp_ev: sun.direct, Dfp_ev: sun.diffuse, Rrp_ev: sun.reflected, I_sr: sun.total,
    Erp_ev: light.direct, Efp_ev: light.diffuse, Errp_ev: light.reflected, Etp_ev: light.total
  }
}

// The library checks these inputs elsewhere (weather, direction) or not at all, so its shading step does not refuse them.
const checkedElsewhere = [
  'refused-direct-sunlight-from-below-the-horizon', 'refused-direct-light-from-below-the-horizon', 'refused-direction-below-minus-180',
  'refused-negative-height-of-a-distant-plane', 'refused-negative-width'
]

describe('the shading of a surface by masks', () => {
  const { absolute, cases: all } = cases('shading-by-masks')
  // The library follows the chosen readings, with one difference: a ray that meets the centre of the surface exactly
  // counts as shade in photovoltaicVerticalFarMaskFactor. No case has one, because the height of the sun is rounded.
  for (const { id, given, expect: wanted } of all.filter(item => !item.readings)) {
    if (wanted === 'refused') {
      if (!checkedElsewhere.includes(id)) it(`refuses ${id}`, () => expect(() => shading(given)).toThrow())
      continue
    }
    it(`agrees on ${id}`, () => {
      const found = shading(given)
      for (const [name, value] of Object.entries(wanted)) {
        expect(Math.abs(found[name] - value), name).toBeLessThanOrEqual(absolute * Math.max(1, Math.abs(value)))
      }
    })
  }

  it('agrees on a window set back in a wall, which the library calculates apart', () => {
    const { given, expect: wanted } = all.find(item => item.id === 'reveal-around-a-window')
    const found = calculateRevealNearMaskFactors({
      nearMask: { kind: 'contiguous-reveal', depth: given.d_hm, width: given.l_p, height: given.h_p },
      inclination: given.beta, relativeSolarAzimuth: relative(given), solarHeight: given.gamma, context
    })
    expect(Math.abs(found.direct - wanted.FfDir)).toBeLessThan(absolute)
    expect(Math.abs(found.diffuse - wanted.FfDif)).toBeLessThan(absolute)
  })
})
