import type { House } from './house.js'
import { exampleHouse } from './houses.js'

type Electric = Extract<House, { installation: { kind: 'DIRECT_JOULE' } }>
type WaterHeater = Extract<Electric['installation']['domesticHotWater'], { condenserCorrection: unknown }>

const lesson = (choice: string) => 'Synthetic classroom house — ' + choice

/**
 * The electric house with a heat pump water heater on its extracted ventilation air in place of its electric tank. All
 * values of the product are teaching values and belong to no product on sale.
 */
export function exampleExtractWater(): Electric & { installation: { domesticHotWater: WaterHeater } } {
  const { installation, ...house } = exampleHouse('electric')
  const { domesticHotWater: outdoor } = exampleHouse('air-air').installation
  const id = 'lesson-extract-water', basis = 'REFERENCE_EQUIPMENT'
  return {
    ...house, id,
    scenario: {
      kind: basis, id: id + '-system', deviations: [],
      actualEquipment: { heating: 'DIRECT_JOULE', domesticHotWater: 'HEAT_PUMP_STORAGE', cooling: 'NONE',
        ventilation: 'FIXED_SINGLE_FLOW', ceilingFans: 'NONE' }
    },
    installation: {
      ...installation,
      domesticHotWater: {
        ...outdoor,
        generator: {
          ...outdoor.generator,
          upstreamSource: 'EXTRACT_AIR',
          extractedAir: {
            outsideDuctResistanceM2KPerW: 0.6, ductAmbientReductionFactor: 1, lowestOutletC: 2,
            source: lesson('ducts with 25 mm of insulation in a cold attic, and a machine that stops cooling the air at 2 °C')
          },
          performance: { kind: 'DECLARED_COP', declaredCopPivot: 3.6, absorbedPowerPivotW: 300 },
          source: lesson('300 W compressor, COP of 3.6 with extracted air at 20 °C and water at 45 °C')
        }
      }
    }
  }
}
