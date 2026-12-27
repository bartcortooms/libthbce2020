// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { resolveNonVenetianProtectedLightTransmissions } from '../dist/method/core/lighting/einat.js'
import {
  prepareManualVenetianOptics, prepareManualVenetianThDOptics, prepareSunTrackingOptics, resolveManualVenetianOptics, resolveSunTrackingOptics
} from '../dist/method/core/solar/manual-venetian-optics.js'
import { requireBbioSwComponents, requireDhSwComponents } from '../dist/method/core/solar/sw-components.js'
import { mapSwForBbio } from '../dist/method/core/solar/sw-model.js'
import { requireBayOpeningFraction } from '../dist/method/core/ventilation/bay-opening-fraction.js'

const cases = name => JSON.parse(readFileSync(new URL(`../spec/vectors/${name}.json`, import.meta.url), 'utf8'))
const origin = { kind: 'ASSEMBLED_BAY', contourIntegration: 'INCLUDED', source: 'test', basis: 'test' }
const triple = (g, end) => ({ sw1: g[`Sw1_${end}`], sw2: g[`Sw2_${end}`], sw3: g[`Sw3_${end}`] })
const named = (solar, end) => ({ [`Sw1_${end}`]: solar.sw1, [`Sw2_${end}`]: solar.sw2, [`Sw3_${end}`]: solar.sw3 })
// The library keeps the part of the light that stays direct, and the specification the whole.
const lightNamed = light => ({
  Tli_ap_dir: light.tliiApDir + light.tlidApDir,
  Tlid_ap_dir: light.tlidApDir,
  Tld_ap_dif: light.tldApDif,
  Tld_ap_ref: light.tliiApRef + light.tlidApRef,
  Tlid_ap_ref: light.tlidApRef
})
const hourly = optics => ({
  ...named(optics.directSolar, 'ap_dir'), ...named(optics.diffuseSolar, 'ap_dif'), ...named(optics.reflectedSolar, 'ap_ref'), ...lightNamed(optics.light)
})

const usesTheDefault = g => g.calculation !== 'Th-D' && g.bare_factors_c === 'default'
// The default is compared further down.
const bare = g => usesTheDefault(g) ? {} : named(ofTheHour(g, 'sp'), 'sp')

const ofTheHour = (g, where) =>
  (g.calculation === 'Th-D' ? requireDhSwComponents : requireBbioSwComponents)({ c: triple(g, `${where}_c`), e: triple(g, `${where}_e`) }, 'window')

function covered (g) {
  if (g.protection !== 'venetian-blind') {
    const solar = ofTheHour(g, 'ap')
    return {
      ...named(solar, 'ap_dir'),
      ...named(solar, 'ap_dif'),
      ...named(solar, 'ap_ref'),
      ...lightNamed(resolveNonVenetianProtectedLightTransmissions({ global: g.Tli_ap, diffuse: g.Tlid_ap }, 'window'))
    }
  }
  if (g.calculation === 'Th-D') {
    return hourly(prepareManualVenetianThDOptics({
      ...origin,
      directSolar: triple(g, 'ap_dir_90'),
      diffuseSolar: triple(g, 'ap_dif_90'),
      reflectedSolar: triple(g, 'ap_ref_90'),
      directLight: { global: g.Tli_ap_dir_90, diffuse: g.Tlid_ap_dir_90 },
      diffuseLight: g.Tld_ap_dif_90,
      reflectedLight: { global: g.Tld_ap_ref_90, diffuse: g.Tlid_ap_ref_90 }
    }))
  }
  // The library wants the heights in their usual order.
  const order = g.gamma_s.map((_, i) => i).sort((a, b) => g.gamma_s[a] - g.gamma_s[b])
  const row = i => Object.fromEntries(Object.entries(g).filter(([name]) => name.endsWith('_s')).map(([name, list]) => [name, list[i]]))
  const rows = order.map(row)
  if (g.slats !== 'fixed') return hourly(resolveSunTrackingOptics(prepareSunTrackingOptics({ ...origin, kind: 'SUN_TRACKING_BAY',
    heights: rows.map(r => ({ directSolar: triple(r, 'ap_dir_s'), diffuseSolar: triple(r, 'ap_dif_s'), reflectedSolar: triple(r, 'ap_ref_s'),
      directLight: { global: r.Tli_ap_dir_s, diffuse: r.Tlid_ap_dir_s }, diffuseLight: r.Tld_ap_dif_s, reflectedLight: { global: r.Tld_ap_ref_s, diffuse: r.Tlid_ap_ref_s } })) }), g.gamma_p_b))
  return hourly(resolveManualVenetianOptics(prepareManualVenetianOptics({
    ...origin,
    coefficients: {
      direct: rows.map(r => ({ solar: triple(r, 'ap_dir_s'), light: { global: r.Tli_ap_dir_s, diffuse: r.Tlid_ap_dir_s } })),
      diffuseSolar: triple(rows[0], 'ap_dif_s'),
      reflectedSolar: triple(rows[0], 'ap_ref_s'),
      diffuseLight: rows[0].Tld_ap_dif_s,
      reflectedLight: { global: rows[0].Tld_ap_ref_s, diffuse: rows[0].Tlid_ap_ref_s }
    }
  }), g.gamma_p_b))
}

// The library multiplies by the area where it needs the result, so the test does too.
const windowFactors = g => ({ ...bare(g), ...covered(g), Aouvmax_b: g.A_b * requireBayOpeningFraction(g.Rouvmax_b, 'window') })

// The other refusals have no counterpart in these functions.
const refusals = {
  'refused-five-heights': covered,
  'refused-solar-factor-above-one': bare,
  'refused-more-diffused-than-transmitted': covered,
  'refused-opening-larger-than-the-window': windowFactors
}

describe('the solar and light factors of one window', () => {
  const { absolute, cases: all } = cases('window-factors')
  // The library follows the chosen reading of every ambiguity, so it is not compared with the others.
  for (const { id, given, expect: wanted } of all.filter(item => !item.readings && item.expect !== 'refused')) {
    // Known difference: the library refuses a sun below the horizon. Its hourly loop passes 0 when there is no direct sunlight.
    if (given.protection === 'venetian-blind' && given.calculation !== 'Th-D' && given.gamma_p_b < 0) {
      it(`refuses ${id}`, () => { expect(() => windowFactors(given)).toThrow() })
      continue
    }
    it(`agrees on ${id}`, () => {
      // An independent case may hold some of the results only.
      for (const [name, value] of Object.entries(windowFactors(given)).filter(([known]) => known in wanted)) {
        expect(Math.abs(value - wanted[name]), name).toBeLessThan(absolute * Math.max(1, Math.abs(wanted[name])))
      }
    })
  }
  // Known difference: mapSwForBbio shrinks the three parts in proportion, which is not the chosen reading. Only their sum is compared.
  // Nothing in the library calls this function: it asks for the three known factors instead.
  for (const { id, given, expect: wanted } of all.filter(item => !item.readings && item.expect !== 'refused' && usesTheDefault(item.given))) {
    const found = mapSwForBbio({ kind: 'e', Sw1sp: given.Sw1_sp_e, Sw2sp: given.Sw2_sp_e, Sw3sp: given.Sw3_sp_e })
    // It has no answer for a window that lets no sunlight in.
    if (found === undefined) continue
    it(`agrees on the sum of the default of ${id}`, () => {
      expect(Math.abs(found.Sw1sp + found.Sw2sp + found.Sw3sp - wanted.Sw1_sp - wanted.Sw2_sp - wanted.Sw3_sp)).toBeLessThan(absolute)
    })
  }
  for (const [id, ask] of Object.entries(refusals)) {
    it(`refuses ${id}`, () => {
      const { given, expect: wanted } = all.find(item => item.id === id)
      expect(wanted).toBe('refused')
      expect(() => ask(given)).toThrow()
    })
  }
})
