import type { House } from './house.js'
import { exampleHouse } from './houses.js'

type OnExtractedAir = Extract<House, { installation: { kind: 'SHARED_EXTRACTED_AIR_WATER_HP_RADIATOR_INDIRECT_TANK' } }>

/**
 * The air-water teaching house with a heat pump that takes its heat from the air of the ventilation, for the radiators and the hot water. It adds
 * outdoor air when it is between -5 and 10 °C outside. Radiators, tank, building and use stay the same. All values are round teaching assumptions:
 * no maker, product or site stands behind them.
 */
export function exampleExtractHeatPump(): OnExtractedAir {
  const { installation, ...house } = exampleHouse('air-water')
  const id = 'lesson-extract-heat-pump', certified = 'CERTIFIED' as const
  return {
    ...house, id, scenario: { ...house.scenario, id: id + '-system' },
    installation: {
      ...installation, kind: 'SHARED_EXTRACTED_AIR_WATER_HP_RADIATOR_INDIRECT_TANK',
      source: 'Teaching example: one heat pump on extracted air for heating and hot water',
      heatingBackup: { nominalPowerW: 3000, heatingPriority: { heatPump: 1, backup: 2 }, source: 'Teaching example: an electric heater of 3 kW behind the heat pump', basis: 'REFERENCE_EQUIPMENT' },
      hp: {
        basis: 'REFERENCE_EQUIPMENT', source: 'Teaching example: invented round values, not those of a product',
        heating: {
          kind: 'EXTRACTED_AIR_WATER_HEATING', identicalMachines: 1, limits: { selector: 'NONE' }, idleRatio: { status: 'SOURCE_DEFAULT' },
          compressor: { kind: 'VARIABLE', continuous: { status: certified, minimumLoadingRatio: 0.3, copRatioAtMinimum: 1.2 } },
          performance: { kind: 'MEASURED', waterTemperaturesC: [32.5], cop: [3.6], absorbedPowerW: [1000], performanceStatus: [certified] },
          performanceOfMixture: { kind: 'MEASURED', waterTemperaturesC: [32.5, 42.5], cop: [3.4, 2.8], absorbedPowerW: [1500, 1600], performanceStatus: [certified, certified] }
        },
        ecs: {
          kind: 'EXTRACTED_AIR_WATER_ECS', service: 'ECS', limits: { selector: 'NONE' },
          performance: { kind: 'MEASURED', waterTemperaturesC: [45], cop: [2.8], absorbedPowerW: [800], performanceStatus: [certified] },
          performanceOfMixture: { kind: 'SOURCE_DEFAULT' }
        },
        extractedAir: { addsOutdoorAir: true, outsideDuctResistanceM2KPerW: 0.6, ductAmbientReductionFactor: 1,
          source: 'Teaching example: ducts with 25 mm of insulation in a cold attic' }
      }
    }
  }
}
