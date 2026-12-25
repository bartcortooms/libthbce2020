// The library against the test cases of the implementation-neutral specification in spec/: shades that stand out above a window,
// and slats that do not move in front of it.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  directThroughSlats, fixedSlatsLightFactors, fixedSlatsSolarFactors, projectingShadeLightFactors, projectingShadeSolarFactors
} from '../dist/method/core/solar/fixed-shade-factors.js'

const cases = name => JSON.parse(readFileSync(new URL(`../spec/vectors/${name}.json`, import.meta.url), 'utf8'))
const bay = g => ({ widthM: g.L, heightM: g.H, azimuthDeg: g.theta, inclinationDeg: g.beta_b })
const shade = g => ({ lengthM: g.l_pp, angleDeg: g.beta_pp, transmission: g.tau, openness: g.C_o })
const slats = g => g.slats === 'typical' ? 'typical' : {
  widthM: g.L_lame, thicknessM: g.e_lame, direct: [0, 15, 30, 45, 60, 75].map(angle => g['tau_' + angle]), sky: g.tau_ciel, ground: g.tau_sol,
  year: g.t.map((hour, i) => ({ hour, azimuthDeg: g.psi[i], heightDeg: g.gamma[i], directNormal: (g.I_Dn ?? g.E_Dn)[i] }))
}
const named = (kind, { direct, diffuse, total }) => ({ [`F${kind}_bati_dir`]: direct, [`F${kind}_bati_dif`]: diffuse, [`F_${kind}_b`]: total })
const components = {
  'projecting-shade-and-sunlight': g => named('fs', projectingShadeSolarFactors(g.conditions, bay(g), g.d_pext, shade(g))),
  'projecting-shade-and-daylight': g => named('fl', projectingShadeLightFactors(bay(g), g.e, shade(g))),
  'fixed-slats-and-sunlight': g => named('fs', fixedSlatsSolarFactors(g.conditions, bay(g), g.d_pext, slats(g))),
  'fixed-slats-and-daylight': g => named('fl', fixedSlatsLightFactors(bay(g), g.e, slats(g)))
}

for (const [name, run] of Object.entries(components)) {
  const { cases: all, absolute } = cases(name)
  describe(name, () => {
    // A case with another reading than the chosen one says what the library does not do.
    for (const { id, given, expect: wanted, intermediate } of all.filter(({ readings }) => !readings)) it(id, () => {
      if (wanted === 'refused') return expect(() => run(given)).toThrow(RangeError)
      const got = run(given)
      for (const [output, value] of Object.entries(wanted)) {
        expect(Math.abs(got[output] - value), output).toBeLessThanOrEqual(absolute * Math.max(1, Math.abs(value)))
      }
      // The share of one hour is the transmission at the height of the sun in that hour.
      for (const [i, value] of (given.slats === 'own' && intermediate?.tau_dir || []).entries()) {
        const own = slats(given)
        const facing = Math.cos((given.psi[i] - given.theta) * Math.PI / 180) > 1e-9 && Math.abs(given.gamma[i]) < 90 && own.year[i].directNormal > 0
        if (facing) expect(directThroughSlats({ ...own, year: [own.year[i]] }, given.theta, () => true)).toBeCloseTo(value, 9)
      }
    })
  })
}
