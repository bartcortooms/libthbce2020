// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { luminousFluxes } from '../dist/method/core/lighting/einat.js'
import { resolveWindowBareLightTransmissions } from '../dist/method/core/lighting/bare-bay-light-transmission.js'
import { prepareManualVenetianThDOptics } from '../dist/method/core/solar/manual-venetian-optics.js'
import {
  computeProtectedBbioSolarGains, computeUnprotectedBbioSolarGains, exteriorAirBaySolarProperties, TH_BCE_SOLAR_LOSS_FACTOR
} from '../dist/method/core/solar/sw-components.js'
import { computeFsFromSw } from '../dist/method/core/solar/sw-model.js'
import { calculateBayTransmission, declaredBayUValue, thermalReductionFactor } from '../dist/method/core/thermal-model/envelope-transmission.js'

const cases = name => JSON.parse(readFileSync(new URL(`../spec/vectors/${name}.json`, import.meta.url), 'utf8'))
const triple = (g, end) => ({ sw1: g[`Sw1_${end}`], sw2: g[`Sw2_${end}`], sw3: g[`Sw3_${end}`] })

// The library takes one closing ratio and the finished transmittances from its hourly loop and its caller. It has no
// function for them that a test can call, so they come from the intermediate values of the case.
function conductance (g, mid) {
  // Below 1, Eq. 211 gives the automatic share another weight, which the library works out inside its hourly loop.
  if (g.management === 'automatic' && mid.R_rest > 0 && mid.R_rest < 1) return {}
  return {
    H_ges_b: calculateBayTransmission({
      kind: 'bay',
      id: 'window',
      area: g.A_b,
      uSp: declaredBayUValue(mid.U_sp, 'window'),
      uAp: declaredBayUValue(mid.U_ap, 'window'),
      uApFraction: mid.Rprot,
      bTherm: thermalReductionFactor(g.b_therm_b, 'window')
    })
  }
}

function sunlight (g, mid) {
  const total = g.Drp_b + g.Dfp_b + g.Rrp_b
  if (g.protection !== 'venetian-blind') {
    const input = {
      // The library reduces the irradiance behind a buffer space before this step, and not the heat after it.
      area: g.A_b, incidentSolar: total * g.b_solaire_b, baySolar: exteriorAirBaySolarProperties('window', [], []), solarLossFactor: TH_BCE_SOLAR_LOSS_FACTOR
    }
    const gains = g.protection === 'none'
      ? computeUnprotectedBbioSolarGains({ ...input, components: triple(g, 'sp') }, 'window')
      : computeProtectedBbioSolarGains({ ...input, bareComponents: triple(g, 'sp'), protectedComponents: triple(g, 'ap_dir'), rprot: mid.Rprot }, 'window')
    return { F_s1_b: gains.Fs1, F_s2_b: gains.Fs2, F_s3_b: gains.Fs3 }
  }
  // For a venetian blind the library writes these formulas inside its hourly loop, out of reach here. This function has
  // them too, but nothing in the library calls it, and it takes one Sw3 for all sunlight. F_s3_b is not compared.
  const factors = {
    Sw1sp: g.Sw1_sp, Sw2sp: g.Sw2_sp, Sw3sp: 0, Sw3ap: 0,
    Sw1ap_dir: g.Sw1_ap_dir, Sw1ap_dif: g.Sw1_ap_dif, Sw1ap_ref: g.Sw1_ap_ref,
    Sw2ap_dir: g.Sw2_ap_dir, Sw2ap_dif: g.Sw2_ap_dif, Sw2ap_ref: g.Sw2_ap_ref
  }
  const gains = computeFsFromSw({ direct: g.Drp_b, diffuse: g.Dfp_b, reflected: g.Rrp_b, total }, g.A_b, factors, mid.Rprot, g.b_solaire_b)
  return { F_s1_b: gains.Fs1, F_s2_b: gains.Fs2 }
}

function light (g, mid) {
  const optics = prepareManualVenetianThDOptics({
    kind: 'ASSEMBLED_BAY',
    directSolar: triple(g, 'ap_dir'),
    diffuseSolar: triple(g, 'ap_dif'),
    reflectedSolar: triple(g, 'ap_ref'),
    directLight: { global: g.Tli_ap_dir, diffuse: g.Tlid_ap_dir },
    diffuseLight: g.Tld_ap_dif,
    reflectedLight: { global: g.Tld_ap_ref, diffuse: g.Tlid_ap_ref },
    contourIntegration: 'INCLUDED',
    source: 'test',
    basis: 'test'
  })
  const fluxes = luminousFluxes({
    areaM2: g.A_b,
    becl: g.b_ecl_b,
    rprot: mid.Rprot,
    // The library wants the second ratio as a share of all that the first protection leaves bare.
    rprot2: mid.Rprot < 1 ? Math.min(1, mid.share_2 / (1 - mid.Rprot)) : 0,
    bare: resolveWindowBareLightTransmissions({
      source: { kind: 'declared-integrated', tliSp: g.Tli_sp, tlidSp: g.Tlid_sp }, orientation: 0, inclination: g.beta_b
    }),
    withPm: optics.light,
    erp: g.Erp_b,
    efp: g.Efp_b,
    errp: g.Errp_b
  })
  return { Flt1_b: fluxes.fit1, Flt2_b: fluxes.fit2, Flt3_b: fluxes.fit3 }
}

// F_tvc_b is missing: the library writes Eq. 222 inside its hourly loop, out of reach here.
const windowResults = (g, mid) => ({ ...conductance(g, mid), ...sunlight(g, mid), ...light(g, mid) })

// What a refused case asks of the library. The other refusals have no counterpart in these functions.
const open = { Rprot: 0, R_rest: 0, share_2: 0, U_sp: 1.3, U_ap: 1.1 }
const refusals = {
  'refused-more-diffused-than-transmitted': g => light(g, open),
  'refused-solar-factor-above-one': g => sunlight(g, open),
  'refused-ratio-above-one': g => light(g, { ...open, Rprot: g.Rprot1_partGPM }),
  'refused-negative-area': g => conductance(g, open)
}

describe('the heat and light through one window', () => {
  const { absolute, cases: all } = cases('window-heat-and-light')
  // The library follows the chosen reading of every ambiguity, so it is not compared with the others.
  for (const { id, given, expect: wanted, intermediate: other } of all.filter(item => !item.readings && item.intermediate !== undefined)) {
    const intermediate = { ...other, Rprot: wanted.Rprot }
    // The library refuses a window without area.
    if (given.A_b === 0) {
      it(`refuses ${id}`, () => { expect(() => windowResults(given, intermediate)).toThrow() })
      continue
    }
    it(`agrees on ${id}`, () => {
      for (const [name, value] of Object.entries(windowResults(given, intermediate))) {
        expect(Math.abs(value - wanted[name]), name).toBeLessThan(absolute * Math.max(1, Math.abs(wanted[name])))
      }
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
