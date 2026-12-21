import { exampleFloorCooling } from './floor-cooling.js'
import type { House } from './house.js'
import { exampleHouse } from './houses.js'

type FloorHouse = Extract<House, { installation: { kind: 'HEATING_ONLY_AIR_WATER_HP_UNDERFLOOR_SEPARATE_CET' } }>

/** Synthetic teaching case with two independent heat pumps and a grid-connected 3.2 kWp roof array. */
export function exampleFloorPv(): FloorHouse & Required<Pick<FloorHouse, 'photovoltaic'>> & {
  installation: { domesticHotWater: { backup: Exclude<FloorHouse['installation']['domesticHotWater']['backup'], 'NONE'> } }
} {
  const { installation, initial, ventilation, ceilingFan, ...house } = exampleFloorCooling()
  if (ventilation.kind !== 'FIXED_SINGLE_FLOW' || ceilingFan !== undefined) {
    throw new Error('The floor and separate water heater example requires fixed extraction and no ceiling fan.')
  }
  const { hp, floorEmitter, hydraulic, generationControl, heatingProgramming, unheatedBufferFactor, ecsEmitter } = installation
  const { operatingWaterC, ...startup } = initial
  const { domesticHotWater } = exampleHouse('air-air').installation
  const basis = 'REFERENCE_EQUIPMENT'
  return {
    ...house,
    id: 'lesson-heated-floor-pv',
    ventilation,
    photovoltaic: exampleHouse('electric-pv').photovoltaic,
    scenario: {
      kind: basis, id: 'lesson-two-pumps-and-pv', deviations: [],
      actualEquipment: {
        heating: 'AIR_WATER_HEATING', domesticHotWater: 'HEAT_PUMP_STORAGE',
        cooling: 'NONE', ventilation: 'FIXED_SINGLE_FLOW', ceilingFans: 'NONE'
      }
    },
    installation: {
      kind: 'HEATING_ONLY_AIR_WATER_HP_UNDERFLOOR_SEPARATE_CET',
      source: 'Synthetic classroom house with a 35/30 °C heating floor and a separate heat pump water heater', basis,
      heatingGenerator: { ...hp.heating, source: 'Synthetic 5 kW heating-only air/water unit at 7 °C', basis },
      floorEmitter, hydraulic, generationControl, heatingProgramming, unheatedBufferFactor, ecsEmitter,
      domesticHotWater: {
        ...domesticHotWater,
        backup: {
          nominalPowerW: 1800, zone: 3, sensorZone: 3, relativeHeight: 0.5, programming: 'PERMANENT',
          hysteresis: { status: 'ENTERED', kelvin: 4 }, heatedFraction: { status: 'ENTERED', fraction: 0.5 },
          source: 'Synthetic 1.8 kW immersion element serving the upper half of the 200 L cylinder', basis
        }
      }
    },
    initial: {
      ...startup,
      heating: {
        thC: {
          remainingEnergyWh: 0, undersizedHours: 0, operatingWaterC,
          recoveredHydraulicHeatWh: { convective: 0, radiative: 0 },
          source: 'Synthetic winter start with water at 20 °C, no backlog and no prior pipe gains'
        },
        thD: {
          recoveredHydraulicHeatWh: { convective: 0, radiative: 0 },
          source: 'Synthetic comfort calculation start with no prior pipe gains'
        }
      }
    }
  }
}
