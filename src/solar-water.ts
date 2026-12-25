import type { House } from './house.js'
import { exampleHouse } from './houses.js'

type Electric = Extract<House, { installation: { kind: 'DIRECT_JOULE' } }>
type SolarWater = Extract<Electric['installation']['domesticHotWater'], { kind: 'SOLAR_STORAGE' }>

const basis = 'REFERENCE_EQUIPMENT'
const lesson = (choice: string) => 'Synthetic classroom house — ' + choice

/**
 * The electric house with a solar water heater in place of its electric tank: collectors, pump and tank tested as one
 * product. All values of the product are teaching values and belong to no product on sale.
 */
export function exampleSolarWater(): Electric & { installation: { domesticHotWater: SolarWater } } {
  const { installation, ...house } = exampleHouse('electric')
  const { secondary } = installation.domesticHotWater
  const id = 'lesson-solar-water'
  return {
    ...house, id,
    scenario: {
      kind: basis, id: id + '-system', deviations: [],
      actualEquipment: { heating: 'DIRECT_JOULE', domesticHotWater: 'SOLAR_STORAGE', cooling: 'NONE',
        ventilation: 'FIXED_SINGLE_FLOW', ceilingFans: 'NONE' }
    },
    installation: {
      ...installation,
      domesticHotWater: {
        kind: 'SOLAR_STORAGE',
        kit: {
          collectorAreaM2: 4, equivalentAreaM2: 2.4, equivalentLossWPerM2K: 4.5, pumpPowerW: 30,
          tankVolumeLitres: 300, tankLossWPerK: 1.9, backupShare: 0.4,
          source: lesson('4 m² of flat collectors with a 300 L tank'), basis
        },
        collectors: {
          tiltDeg: 40, azimuthDeg: 0, farMasks: { kind: 'NO_FAR_MASK', source: lesson('open southern horizon') },
          source: lesson('on the south slope of the roof')
        },
        tank: { maximumTemperatureC: 90, exchangerHeightShare: 0.4, source: lesson('coil in the lower part of the tank'), basis },
        generator: { nominalPowerW: 1800, source: lesson('1.8 kW element inside the tank') },
        controller: { programming: 'PERMANENT', hysteresis: { status: 'SOURCE_DEFAULT_2K' } },
        secondary: { ...secondary, outsidePipe: 'NONE' }
      }
    }
  }
}
