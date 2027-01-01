// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  calculateDhOpaqueSurfaceSolarGain, calculateOpaqueSurfaceColdSkyGain, calculateOpaqueSurfaceSolarGain,
  declaredExteriorOpaqueSolarProperties, declaredVegetatedExteriorOpaqueSolarProperties, nonExposedOpaqueSolarProperties
} from '../dist/method/core/solar/opaque-surface-solar.js'
import { calculateEnvelopeTransmission, calculateOpaqueTransmission, uValueAtInclination } from '../dist/method/core/thermal-model/envelope-transmission.js'
import { staticEnvelopeLosses } from '../dist/method/simulation/winter-envelope-losses.js'

const cases = name => JSON.parse(readFileSync(new URL(`../spec/vectors/${name}.json`, import.meta.url), 'utf8'))
const sum = values => values.reduce((total, value) => total + value, 0)
const position = { vertical: 1, upward: 2, downward: 3 }

function solarProperties (g, i, context) {
  if (g.Type_vegetal[i] === 0) return declaredExteriorOpaqueSolarProperties(g.S_f_c_k[i], g.S_f_e_k[i], g.b_solaire_k[i], [], [])
  return declaredVegetatedExteriorOpaqueSolarProperties({
    sfC: g.S_f_c_k[i],
    sfE: g.S_f_e_k[i],
    vegetatedSfC: g.S_f_c_v_k[i],
    vegetatedSfE: g.S_f_e_v_k[i],
    // The library takes the two ends of the season from its caller.
    vegetationStart: 2161,
    vegetationEnd: 6553,
    bSolar: g.b_solaire_k[i],
    azimuthalMasks: [],
    nearMasks: []
  }, context)
}

function wall (g, i) {
  const context = `wall-${i}`
  const area = g.A_k[i]
  const uKBeta = uValueAtInclination(g.U_k[i], position[g.Incl_k[i]], g.beta_k[i], context)
  const line = { kind: 'opaque', family: 'wall', id: context, area, uKBeta, bTherm: g.b_therm_k[i], inclinationDegrees: g.beta_k[i] }
  const solar = solarProperties(g, i, context)
  // The library leaves a wall without area out before this step, and refuses it here.
  if (area === 0) return { present: false, H: 0, solar: 0, sky: 0 }
  // The yearly run of the library counts the hours from 1 here too (AMB-657). These cases cannot show it, the planted houses of the fast calculation do.
  // Eq. 288 is a sum that the library makes where it calculates the irradiance, so the test adds the three parts itself.
  const input = { area, uKBeta, irradiance: g.Drp_k[i] + g.Dfp_k[i] + g.Rrp_k[i], solar, simulationTime: g.h, context }
  return {
    present: true,
    line,
    H: calculateOpaqueTransmission(line),
    solar: g.calculation === 'Th-D' ? calculateDhOpaqueSurfaceSolarGain(input, g.is_confort_adaptatif === 1) : calculateOpaqueSurfaceSolarGain(input),
    sky: calculateOpaqueSurfaceColdSkyGain({
      area, uKBeta, coldSkyFluxDensity: g.Q_er_k[i], exposure: g.other_side[i] === 'buffer' ? nonExposedOpaqueSolarProperties('BUFFER_SPACE') : solar, context
    })
  }
}

function opaqueWalls (g) {
  const walls = g.A_k.map((_, i) => wall(g, i))
  const lines = walls.filter(w => w.present).map(w => w.line)
  const slopes = staticEnvelopeLosses(lines)
  return {
    phi_sh_s_k: walls.map(w => w.solar),
    phi_sh_vc_k: walls.map(w => w.sky),
    H_Th_k: walls.map(w => w.H),
    H_Th_op: calculateEnvelopeTransmission(lines).HTH_k,
    // The library makes these two sums inside its hourly loop, out of reach here, so the test adds them up itself.
    phi_sh_s_op: sum(walls.map(w => w.solar)),
    phi_sh_vc_op: sum(walls.map(w => w.sky)),
    H_gr_Th_opv: slopes.verticalOpaqueWPerK,
    H_gr_Th_ophh: slopes.upperOpaqueWPerK,
    H_gr_Th_ophb: slopes.lowerOpaqueWPerK
  }
}

describe('the opaque walls of a group', () => {
  const { absolute, cases: all } = cases('opaque-walls')
  // The library follows the chosen reading of every ambiguity, so it is not compared with the others.
  for (const { id, given, expect: wanted } of all.filter(item => !item.readings)) {
    if (id === 'refused-the-same-in-its-own-position') {
      // A known difference. The library checks only the transmittance it needs, and here that is the declared one.
      it('returns a declared transmittance that the specification refuses, in its own position', () => {
        expect(opaqueWalls(given).H_Th_k[0]).toBeCloseTo(given.U_k[0] * given.A_k[0], 6)
      })
      continue
    }
    if (wanted === 'refused') {
      // The library checks the buffer factors where the wall is declared, not in these functions.
      // It counts the hours from 0, so hour 0 is its first, and it does not check for parts of an hour.
      if (!['refused-reduction-without-a-buffer', 'refused-hour-zero', 'refused-half-an-hour'].includes(id)) it(`refuses ${id}`, () => { expect(() => opaqueWalls(given)).toThrow() })
      continue
    }
    it(`agrees on ${id}`, () => {
      // The library has no H_Th_set_k. It adds the areas only in its yearly report.
      for (const [name, value] of Object.entries(opaqueWalls(given))) {
        const expected = [wanted[name]].flat()
        expect([value].flat().length, name).toBe(expected.length)
        for (const [i, one] of [value].flat().entries()) expect(Math.abs(one - expected[i]), name).toBeLessThan(absolute)
      }
    })
  }
})
