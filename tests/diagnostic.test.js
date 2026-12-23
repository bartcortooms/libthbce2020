import { expect, it } from 'vitest'
import { compile, declaration, compileDeclaration, exampleHouse, siteOf, teachingClimate, simulate, explain } from 'libthbce2020'
import { calculateDhOpaqueSolarGainForBasis } from '../dist/method/simulation/dh-comparison.js'

it('separates equations 289–292 from the comparison, including the adaptive period', () => {
  const surface = {
    area: 12, irradiance: 500, uKBeta: 0.25, context: 'one classroom wall',
    solar: { exposure: 'EXTERIOR', azimuthalMasks: [], nearMasks: [], bSolar: 0.8,
      factorSource: 'DECLARED', sfC: 0.012, sfE: 0.007 }
  }
  const published = { kind: 'PUBLISHED_METHOD' }
  const diagnostic = { kind: 'OFFICIAL_ENGINE_COMPATIBILITY', divergence: 'OPAQUE_SOLAR_FACTOR',
    evidenceEngineVersion: '2025.E1.0.0', scope: 'ORDINARY_OPAQUE_SOLAR_C_ONLY', wholeResultParity: false }
  // 12 m² × 500 W/m² × 0.8. The 4,800 W incident flux uses distinct admitted factors.
  expect(calculateDhOpaqueSolarGainForBasis(surface, false, published)).toBeCloseTo(57.6)
  expect(calculateDhOpaqueSolarGainForBasis(surface, true, published)).toBeCloseTo(33.6)
  expect(calculateDhOpaqueSolarGainForBasis(surface, false, diagnostic)).toBeCloseTo(57.6)
  expect(calculateDhOpaqueSolarGainForBasis(surface, true, diagnostic)).toBeCloseTo(57.6)
  delete surface.solar.sfE
  expect(() => calculateDhOpaqueSolarGainForBasis(surface, true, diagnostic)).toThrow()
})

it('preserves the diagnostic DH basis in both primary measures without requiring a separate DH report', async () => {
  const input = exampleHouse('electric')
  const climate = teachingClimate(siteOf(input))
  const expanded = declaration(compile(input, climate))
  expanded.installation.house.dh.comfortProfile = '2025.E1.0.0:opaque'
  const model = compileDeclaration(expanded, climate)
  const trace = []
  const report = await simulate(model, { indicators: ['cep', 'cepNr'], hours: [4000], onProgress(item) {
    if (item.completed === item.total) trace.push(item.mode)
  } })
  expect(trace).toEqual(['dh', 'thc'])
  expect(report.dh).toBeUndefined()
  expect(report.finalEnergy).toBeUndefined()
  expect(report.hours.comfort[0].hour).toBe(4000)
  expect(report.hours.energy[0].hour).toBe(4000)
  for (const key of ['cep', 'cepNr']) {
    expect(report[key].status).toBe('computed')
    const basis = report[key].detail.rawDh.calculationBasis
    expect(basis.wholeResultParity).toBe(false)
    expect(basis.divergence).toBe('OPAQUE_SOLAR_FACTOR')
    expect(explain(report, key).notes.some(note => note.includes('winter factors'))).toBe(true)
  }
}, 90000)
