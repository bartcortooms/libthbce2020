import { exampleFloorPv } from './floor-pv.js'
import type { House } from './house.js'

type FloorHouse = Extract<House, { installation: { kind: 'HEATING_ONLY_AIR_WATER_HP_UNDERFLOOR_SEPARATE_CET' } }>

/** Synthetic teaching case with two independent heat pumps, no immersion element and no PV. */
export function exampleFloorCet(): FloorHouse & { installation: { domesticHotWater: { backup: 'NONE' } } } {
  const house: FloorHouse = exampleFloorPv()
  delete house.photovoltaic
  const { installation } = house
  return {
    ...house,
    id: 'lesson-heated-floor-base-only-cet',
    scenario: { ...house.scenario, id: 'lesson-two-pumps-no-immersion-element' },
    installation: {
      ...installation,
      source: 'Synthetic 35/30 °C heating floor and independent 200 L heat pump water heater without a backup element',
      domesticHotWater: { ...installation.domesticHotWater, backup: 'NONE' }
    }
  }
}
