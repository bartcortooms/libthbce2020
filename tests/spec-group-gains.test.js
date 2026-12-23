// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { routeInternalRadiativeGains } from '../dist/method/core/internal-gains/internal-gain-routing.js'
import { calculateSolarDistribution } from '../dist/method/core/solar/solar-distribution-calculator.js'
import { deriveSystemRadiativeSplit } from '../dist/method/core/thermal-model/system-radiative-split.js'
import { calculateEq361SurfaceLossFactor } from '../dist/method/simulation/bbio-gains.js'
import { systemSplit } from '../dist/response.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/group-gains.json', import.meta.url), 'utf8'))

/** The library reads the areas back from two conductances, so they are put in here (Eqs. 323 and 326). */
function conductances (g) {
  return { Hgis: g.A_tparois / (1 / 2.5 - 1 / 9.1), Hgmqs: 9.1 * g.A_mq, Hges: g.H_ges }
}

function gains (g) {
  // These shares already contain the factor 1 - f_sa.
  const sun = calculateSolarDistribution({ heavyMassArea: g.A_mq, totalInternalSurfaceArea: g.A_tparois, totalGlazingArea: g.A_baies })
  const other = routeInternalRadiativeGains({
    radiativeZonePower: g.phi_int_rad + g.phi_int_occ_rad + g.phi_recup_rad + g.F_ecl_r,
    groupAreaRatio: 1,
    glazingAreaM2: g.A_baies,
    heavyMassAreaM2: g.A_mq,
    totalInternalSurfaceAreaM2: g.A_tparois,
    eq361SurfaceLossFactor: 1, // The loss belongs to the component group-heat-balance.
    context: 'test'
  })
  const { frs, frm } = deriveSystemRadiativeSplit(conductances(g))
  return {
    // The library adds the convective gains inside its hourly loop, so this sum is made here. Only f_sa is compared.
    phi_i: sun.fsa * g.F_s1 + g.F_s3 + g.phi_int_conv + g.phi_int_occ_conv + g.phi_recup_conv + g.F_ecl_c,
    phi_l: other.rawBayRadiativePower,
    phi_la: sun.frld * g.F_s1 + other.lightPartitionRadiativePower,
    phi_mq: sun.frmd * g.F_s1 + other.massRadiativePower,
    f_rs: frs,
    f_rm: frm,
    phi_sys_rad_s: frs * g.phi_sys_rad,
    phi_sys_rad_mq: frm * g.phi_sys_rad
  }
}

describe('where the heat gains of a group go', () => {
  // The library follows the chosen reading of every ambiguity, so it is not compared with the others.
  for (const { id, given, expect: wanted } of cases.filter(item => !item.readings)) {
    if (wanted === 'refused') {
      it(`refuses ${id}`, () => {
        expect(() => {
          calculateEq361SurfaceLossFactor(given.A_baies, given.H_ges, 'test')
          gains(given)
        }).toThrow()
      })
      continue
    }
    it(`agrees on ${id}`, () => {
      const found = gains(given)
      for (const [name, value] of Object.entries(wanted)) expect(Math.abs(found[name] - value), name).toBeLessThan(absolute)
    })
    // The public response has its own split. It refuses a group without heavy walls, which the specification calculates.
    it(`${given.A_mq === 0 ? 'has no public emitter split' : 'shares the emitters alike'} on ${id}`, () => {
      const { Hgis, Hgmqs, Hges } = conductances(given)
      const split = () => systemSplit({ airSurfaceWK: Hgis, surfaceMassWK: Hgmqs, surfaceOutsideWK: Hges })
      if (given.A_mq === 0) return expect(split).toThrow(RangeError)
      expect(Math.abs(split().surfaceShare - wanted.f_rs)).toBeLessThan(absolute)
      expect(Math.abs(split().massShare - wanted.f_rm)).toBeLessThan(absolute)
    })
  }
})
