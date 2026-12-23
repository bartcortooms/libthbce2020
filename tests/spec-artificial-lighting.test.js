// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { InternalGainsCalculator } from '../dist/method/core/internal-gains/internal-gains-calculator.js'
import * as lighting from '../dist/method/core/lighting/index.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/artificial-lighting.json', import.meta.url), 'utf8'))

/** The same calls, in the same order, as the hourly loop of the library makes for a dwelling. */
function lamps (g) {
  const ratio = lighting.RESIDENTIAL_RATIO_ECL_NAT
  const einat = lighting.einatFromFluxes({ fit1: g.Flt1_2, fit2: g.Flt2_2, fit3: g.Flt3_2 }, g.A_gr * ratio, lighting.K_VN)
  const c2 = lighting.ctrlEclEinat(ratio, lighting.computeC2AePae({
    einat, ratioEclNat: ratio, frGradEcl: lighting.RESIDENTIAL_FR_GRAD_ECL, c2: lighting.c2Residential
  }))
  // Nobody at home and no appliances, so that only the lamps give off heat.
  const calculator = new InternalGainsCalculator({
    schedule: { getSchedule: () => ({ occupancyRate: 0, equipmentRate: 0, lightingControl: 0 }) },
    occupancy: { density: 0, heatGainAwake: 0, humidityAwake: 0 },
    equipment: { powerDensityNominal: 0 },
    lighting: {
      powerDensity: lighting.RESIDENTIAL_PECL_TOT_W_PER_M2,
      convectiveFraction: lighting.CREC_ECL_CONV,
      radiativeFraction: lighting.CREC_ECL_RAD
    }
  }, g.A_gr)
  // The hourly loop writes this product itself.
  const gains = calculator.calculateGains(1, 0, { lightingFactor: g.I_ecl * lighting.RESIDENTIAL_C1 * c2 })
  const heat = calculator.distributeGains(gains)
  return {
    Einat_2: einat,
    C2: c2,
    C_ECL_GR: gains.lighting,
    F_ecl_c: heat.convective,
    F_ecl_r: heat.radiative,
    F_ecl_ne: lighting.CREC_ECL_NON_EMIS * gains.lighting
  }
}

describe('the artificial lighting of a dwelling', () => {
  // The library follows the chosen reading of every ambiguity, so it is not compared with the others.
  for (const { id, given, expect: wanted } of cases.filter(item => !item.readings)) {
    // The library checks areas and light where they are declared, and makes the lighting index itself, so only the cases with a result are compared.
    if (wanted === 'refused') continue
    it(`agrees on ${id}`, () => {
      const found = lamps(given)
      for (const [name, value] of Object.entries(wanted)) {
        expect(Math.abs(found[name] - value), name).toBeLessThan(absolute * Math.max(1, Math.abs(value)))
      }
    })
  }
})
