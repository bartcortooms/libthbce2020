// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { calculateDhThermalBridgeRadiationByGroup, calculateThermalBridgeRadiationByGroup } from '../dist/method/core/solar/thermal-bridge-radiation.js'
import { calculateEnvelopeTransmission, calculateLinearBridgeTransmission } from '../dist/method/core/thermal-model/envelope-transmission.js'

const cases = name => JSON.parse(readFileSync(new URL(`../spec/vectors/${name}.json`, import.meta.url), 'utf8'))
const sum = values => values.reduce((total, value) => total + value, 0)

/**
 * The library calculates the irradiance on a bridge from the weather, and the specification receives it. So every bridge
 * lies flat, facing up, with the sun overhead: there the library's own Eqs. 7 to 17 return the direct and diffuse light
 * unchanged, no reflected light, and 5.5 W/(m²·K) times the sky's temperature difference. The reflected part is given as
 * diffuse, so this does not test that the library adds it.
 */
const weather = (g, i) => ({
  directNormalRadiation: g.Drp_l[i], diffuseHorizontalRadiation: g.Dfp_l[i] + g.Rrp_l[i], temperature: 0, skyTemperature: g.Q_er_l[i] / 5.5
})
const overhead = { gamma: Math.PI / 2, psi: 0 }

const bridge = (g, i) => ({
  id: `bridge-${i}`,
  groupIds: ['group'],
  length: g.l_l[i],
  psiValue: g.Psi_l[i],
  bFactor: g.b_therm_l[i],
  radiation: {
    mode: 'DETAILED',
    annexAzimuth: 0,
    inclination: 0,
    masks: 'NONE',
    sfC: g.S_f_c_l[i],
    sfE: g.S_f_e_l[i],
    exposure: g.other_side[i] === 'buffer' ? { kind: 'SOLARIZED_BUFFER', bufferId: `buffer-${i}`, bSolar: g.b_solaire_l[i] } : { kind: 'EXTERIOR' }
  }
})

const radiation = (g, bridges, hour) => {
  const given = [bridges, new Set(['group']), hour, overhead, 0]
  return (g.calculation === 'Th-D'
    ? calculateDhThermalBridgeRadiationByGroup(...given, g.is_confort_adaptatif === 1)
    : calculateThermalBridgeRadiationByGroup(...given)).get('group')
}

function thermalBridges (g) {
  const bridges = g.l_l.map((_, i) => bridge(g, i))
  const each = bridges.map((item, i) => radiation(g, [item], weather(g, i)))
  // The library's group total takes one weather hour, so where the bridges see different ones the test adds them up itself.
  const oneSky = bridges.length === 0 || new Set(bridges.map((_, i) => JSON.stringify(weather(g, i)))).size === 1
  const total = oneSky
    ? radiation(g, bridges, weather(bridges.length ? g : { Drp_l: [0], Dfp_l: [0], Rrp_l: [0], Q_er_l: [0] }, 0))
    : { solar: sum(each.map(e => e.solar)), coldSky: sum(each.map(e => e.coldSky)) }
  // The library leaves a bridge without length out before this step, and refuses it here.
  const line = i => ({ kind: 'linear-bridge', id: `bridge-${i}`, length: g.l_l[i], psi: g.Psi_l[i], bTherm: g.b_therm_l[i] })
  const present = g.l_l.map((_, i) => i).filter(i => g.l_l[i] > 0)
  return {
    phi_sh_s_l: each.map(e => e.solar),
    phi_sh_vc_l: each.map(e => e.coldSky),
    H_Th_l: g.l_l.map((l, i) => l > 0 ? calculateLinearBridgeTransmission(line(i)) : 0),
    H_Th_pt: calculateEnvelopeTransmission(present.map(line)).HTH_pt,
    phi_sh_s_pt: total.solar,
    phi_sh_vc_pt: total.coldSky
  }
}

// The library takes the adaptive period as true or false, and no solar reduction for a bridge that leads outdoors.
// These two inputs cannot be given to it, so there is nothing to refuse.
const inexpressible = ['refused-half-an-adaptive-day', 'refused-less-sun-without-a-buffer']

describe('the thermal bridges of a group', () => {
  const { absolute, cases: all } = cases('thermal-bridges')
  // The library follows the chosen reading of every ambiguity, so it is not compared with the others.
  for (const { id, given, expect: wanted } of all.filter(item => !item.readings && !inexpressible.includes(item.id))) {
    if (wanted === 'refused') {
      it(`refuses ${id}`, () => { expect(() => thermalBridges(given)).toThrow() })
      continue
    }
    it(`agrees on ${id}`, () => {
      const found = thermalBridges(given)
      // The library calculates neither H_Th_set_l nor the total length.
      for (const [name, value] of Object.entries(found)) {
        const expected = [wanted[name]].flat()
        expect([value].flat().length, name).toBe(expected.length)
        for (const [i, one] of [value].flat().entries()) expect(Math.abs(one - expected[i]), name).toBeLessThan(absolute)
      }
    })
  }
})
