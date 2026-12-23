// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { assessAirToAirHeatPumpDeclaration } from '../dist/method/core/generation/air-to-air-heat-pump.js'
import { prepareThermodynamicWaterHeaterGenerator } from '../dist/method/core/generation/ecs-only-air-heat-pump.js'

const { cases } = JSON.parse(readFileSync(new URL('../spec/vectors/heat-pump-extract-air-limit.json', import.meta.url), 'utf8'))
const NAMES = { generatorId: 'pump', generationId: 'generation', groupId: 'group' }

// The library has no machine on extract air, so no number can be compared. It must refuse such a machine, and not run it without the limit.
describe('a heat pump on extract air', () => {
  it('is limited in some of the cases, so leaving the limit out would show', () => {
    const limited = cases.filter(item => item.expect !== 'refused' && item.expect.Pfou_source_amont_maxi < item.given.Pfou_pc_brut)
    expect(limited.length).toBeGreaterThan(10)
  })

  it('is refused for hot water', () => {
    expect(() => prepareThermodynamicWaterHeaterGenerator({
      ...NAMES, kind: 'EXTERIOR_AIR_THERMODYNAMIC_WATER_HEATER', service: 'ECS', upstreamSource: 'EXTRACT_AIR'
    })).toThrow(/upstreamSource/)
  })

  it('is refused for heating', () => {
    const [refusal] = assessAirToAirHeatPumpDeclaration({
      ...NAMES,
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
