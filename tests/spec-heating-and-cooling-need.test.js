// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { calculateBbioDemand } from '../dist/method/simulation/bbio-demand.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/heating-and-cooling-need.json', import.meta.url), 'utf8'))

/**
 * The library runs the heat balance itself. A case holds the results of its three runs, so this stands in for the balance and hands them over.
 * Without windows all the radiant power stays in the room. The radiant temperature travels in the place of the surface point.
 */
function threeRuns (g) {
  const trial = 10 * g.A_gr
  const between = (kind, air, radiant) =>
    air * (g[`theta_${kind}_moy_10_0`] - g[`theta_${kind}_moy_0_0`]) + radiant * (g[`theta_${kind}_moy_0_10`] - g[`theta_${kind}_moy_0_0`])
  const shares = ({ φi, φs, φmq }) => [φi / trial, (φs + φmq) / trial]
  return {
    stepDetailedTyped: (state, fluxes) => ({
      meanTemperatures: {
        θi: g.theta_i_moy_0_0 + between('i', ...shares(fluxes)),
        θs: g.theta_rm_moy_0_0 + between('rm', ...shares(fluxes))
      }
    }),
    calculateMeanTemperatureResponse: powers => ({ air: between('i', ...shares(powers)), surface: between('rm', ...shares(powers)) }),
    calculateMeanRadiantTemperature: radiant => radiant,
    calculateOperativeTemperature: (air, radiant) => (air + radiant) / 2
  }
}

const library = g => calculateBbioDemand({
  rcNetwork: threeRuns(g),
  currentState: {},
  baseFluxes: { φi: 0, φs: 0, φmq: 0, φsl: 0, φsh: 0 },
  coefficients: { Hgis: 1551, Hgmqs: 2275, Hgei: 45, Hgem: 52, Hges: 0 },
  externalTemp: 5,
  area: g.A_gr,
  heatingSetpoint: g.theta_iich,
  coolingSetpoint: g.theta_iifr,
  authorization: { heatingAuthorized: g.Aut_ch_pro === 1, coolingAuthorized: g.Aut_fr_pro === 1 }
})

describe('the heat or cold that a group needs in one hour', () => {
  const close = (found, wanted, name) => expect(Math.abs(found - wanted), name).toBeLessThan(absolute * Math.max(1, Math.abs(wanted)))
  // The library follows the chosen readings, and refuses equal setpoints. It takes true and false, so half a permission cannot be put to it.
  const asked = cases.filter(({ given, expect: wanted, readings }) => !readings && wanted !== 'refused' && given.theta_iich < given.theta_iifr)

  it('compares most of the cases', () => expect(asked.length).toBeGreaterThan(20))

  for (const { id, given, expect: wanted } of asked) {
    it(`agrees on ${id}`, () => {
      const found = library(given)
      // One hour, so W and Wh are the same number. The library counts cold as a positive number.
      close(found.heatingPower, wanted.Q_sys_ch, 'Q_sys_ch')
      close(-found.coolingPower, wanted.Q_sys_fr, 'Q_sys_fr')
      close(found.rawHeatingPower, wanted.Q_sys_ch_brut, 'Q_sys_ch_brut')
      close(-found.rawCoolingPower, wanted.Q_sys_fr_brut, 'Q_sys_fr_brut')
      close(found.systemAirW, wanted.phi_sys_conv, 'phi_sys_conv')
      close(found.systemSurfaceW + found.systemMassW, wanted.phi_sys_rad, 'phi_sys_rad')
    })
  }

  for (const { id, given, expect: wanted } of cases) {
    if (wanted !== 'refused' || id === 'refused-half-a-permission') continue
    it(`refuses ${id}`, () => expect(() => library(given)).toThrow())
  }
})
