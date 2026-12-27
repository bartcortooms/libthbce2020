// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { assessAirToAirHeatPumpDeclaration } from '../dist/method/core/generation/air-to-air-heat-pump.js'
import { mostHeatFromExtractedAir } from '../dist/method/core/ventilation/extracted-air.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/heat-pump-extract-air-limit.json', import.meta.url), 'utf8'))
// The library has the limit for hot water only. Heating has the same equations (1453 and 1454), and cooling others.
// An independent case names only what its reader worked out.
const compared = cases.filter(({ given, expect: wanted, readings }) => wanted !== 'refused' && 'Pfou_source_amont_maxi' in wanted && !readings && given.service !== 'cooling')

describe('a heat pump on extract air', () => {
  it.each(compared)('gives at most the same heat on $id', ({ given: g, expect: wanted }) => {
    // In the library a generator has one machine, so R_dim is 1 there and every generator gets all the air (AMB-213). Here R_dim divides it, as in Eq. 1453.
    const air = { temperatureC: g.theta_amont, massFlowKgPerS: Math.abs(g.q_m_air_extrait) / g.R_dim }
    const got = mostHeatFromExtractedAir(g.Pfou_pc_brut, g.Pabs_pc, air, g.T_air_lim)
    expect(Math.abs(got - wanted.Pfou_source_amont_maxi)).toBeLessThanOrEqual(absolute * Math.max(1, wanted.Pfou_source_amont_maxi))
  })

  it('is limited in some of the cases, so leaving the limit out would show', () => {
    const limited = compared.filter(item => item.expect.Pfou_source_amont_maxi < item.given.Pfou_pc_brut)
    expect(limited.length).toBeGreaterThan(10)
  })

  it('is refused for heating', () => {
    const [refusal] = assessAirToAirHeatPumpDeclaration({
      generatorId: 'pump',
      generationId: 'generation',
      groupId: 'group',
      kind: 'AIR_OUTDOOR_RECYCLED_AIR_HEATING',
      service: 'HEATING',
      category: 'NON_REVERSIBLE_HEATING',
      technology: 'EXTRACT_AIR_TO_SUPPLY_AIR',
      idleRatio: { status: 'SOURCE_DEFAULT' },
      compressor: { kind: 'ON_OFF', emitterTypology: 4 },
      limits: { selector: 'NONE' },
      performance: { kind: 'SOURCE_DEFAULT_COP', absorbedPowerPivotW: 1000, nominalHeatingPowerAt7W: 2800 }
    })
    expect(refusal.inputPath).toBe('.technology')
  })
})
