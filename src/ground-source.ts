import type { House } from './house.js'
import { exampleFloorCooling } from './floor-cooling.js'
import { exampleHouse } from './houses.js'

type GroundFloor = Extract<House, { installation: { kind: 'SHARED_GROUND_WATER_HP_UNDERFLOOR_INDIRECT_TANK' } }>
type GroundRadiators = Extract<House, { installation: { kind: 'SHARED_GROUND_WATER_HP_RADIATOR_INDIRECT_TANK' } }>

/**
 * The air-water teaching house with a ground-source heat pump. Radiators, tank, building and use stay the same.
 * All values are round teaching assumptions: no maker, product or site stands behind them.
 */
export function exampleGroundSource(): GroundRadiators {
  const { installation, ...house } = exampleHouse('air-water')
  const id = 'lesson-ground-source'
  const certified = 'CERTIFIED' as const
  return {
    ...house, id, scenario: { ...house.scenario, id: id + '-system' },
    installation: {
      ...installation, kind: 'SHARED_GROUND_WATER_HP_RADIATOR_INDIRECT_TANK',
      source: 'Teaching example: one ground-source heat pump for heating and hot water',
      hp: {
        basis: 'REFERENCE_EQUIPMENT', source: 'Teaching example: invented round values, not those of a product',
        heating: {
          kind: 'GROUND_SOURCE_WATER_HEATING', identicalMachines: 1,
          compressor: { kind: 'ON_OFF', emitterTypology: 2 }, limits: { selector: 'NONE' }, idleRatio: { status: 'SOURCE_DEFAULT' },
          performance: {
            kind: 'MEASURED', waterTemperaturesC: [32.5, 42.5], sourceTemperaturesC: [-1.5, 3.5],
            cop: [[4.5, 5], [3.5, 4]], absorbedPowerW: [[1100, 1100], [1400, 1400]],
            performanceStatus: [[certified, certified], [certified, certified]]
          }
        },
        ecs: {
          kind: 'GROUND_SOURCE_WATER_ECS', service: 'ECS', limits: { selector: 'NONE' },
          performance: {
            kind: 'MEASURED', waterTemperaturesC: [45], sourceTemperaturesC: [-1.5],
            cop: [[3]], absorbedPowerW: [[1500]], performanceStatus: [[certified]]
          }
        },
        groundSource: {
          kind: 'WATER_CIRCUIT_IN_GROUND', source: 'Teaching example: one vertical probe of 100 m, assumed ground and resistance',
          minimumGroundC: 10, maximumGroundC: 12, coldestMonth: 2, thermalResistanceMKPerW: 0.1, totalLengthM: 100,
          coolingOfWater: { status: 'SOURCE_DEFAULT' }, pump: { control: 'ON_DEMAND', powerW: 50 }
        }
      }
    }
  }
}

/**
 * The house with a heated floor, with the machine and the probe of `exampleGroundSource()` and without its cooler. In summer
 * the water of the probe cools the floor. Leave out `installation.hp.groundCooling` for the same house without it.
 */
export function exampleGroundCooling(): GroundFloor {
  const { installation, ...house } = exampleFloorCooling()
  delete installation.cooling
  const { hp } = exampleGroundSource().installation
  const id = 'lesson-ground-cooling'
  return {
    ...house, id,
    scenario: {
      kind: 'REFERENCE_EQUIPMENT', id: id + '-system', deviations: [],
      actualEquipment: {
        heating: 'HEAT_PUMP_DOUBLE_SERVICE', domesticHotWater: 'HEAT_PUMP_DOUBLE_SERVICE',
        cooling: 'NONE', ventilation: 'FIXED_SINGLE_FLOW', ceilingFans: 'NONE'
      }
    },
    installation: {
      ...installation, kind: 'SHARED_GROUND_WATER_HP_UNDERFLOOR_INDIRECT_TANK',
      source: 'Teaching example: a ground-source heat pump and a floor that is also cooled with the ground',
      hp: {
        ...hp, heating: { ...hp.heating, compressor: { kind: 'ON_OFF', emitterTypology: 1 } },
        groundCooling: {
          kind: 'THROUGH_EXCHANGER', source: 'Teaching example: invented round values, not those of a product',
          supplyWaterC: 18, warmestGroundWaterC: 16,
          floor: { exchangeWPerK: 300, exchangeAtLowFlowWPerK: 230, nominalFlowM3PerHour: 0.9, shareFromBelow: 0.1 },
          exchanger: { exchangeWPerK: 800, groundFlowM3PerHour: 0.9 },
          pump: { control: 'CONSTANT_SPEED', powerW: 26 }
        }
      }
    }
  }
}
