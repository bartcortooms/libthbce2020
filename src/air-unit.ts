import { exampleHouse } from './houses.js'
import type { House } from './house.js'

type AirUnitHouse = Extract<House, { installation: { rooms?: unknown, electricHeaters?: unknown } }>
type WithHeaters = AirUnitHouse & { installation: Extract<AirUnitHouse['installation'], { rooms: object }> }
const lesson = (choice: string) => 'Synthetic classroom house — ' + choice
const basis = 'REFERENCE_EQUIPMENT'

/** A panel with the same emission in every room. */
const panel = (nominalPowerW: number, choice: string) => ({
  convectionCategory: 'WALL_RADIANT', spatialClass: 'B3', ceilingBand: 'BELOW_4', nominalPowerW, basis,
  temporalControl: { status: 'SOURCE_DEFAULT', shutoff: 'TOTAL_SHUTOFF' }, source: lesson(choice)
} as const)

/**
 * The house of `air-air` without cooling and with a stronger wall unit, in the living room. Electric panels heat the other rooms.
 * With the default performance of the method the 4.5 kW unit gives 2.0 kW at -6.5 °C, above 1.3 times the need of the living room.
 * The 4 kW unit of `air-air` gives 1.6 kW there, and would count for the living room only.
 */
export function exampleAirUnit(): WithHeaters {
  const { installation, scenario, ...house } = exampleHouse('air-air'), id = 'lesson-air-unit'
  const { emitter, heatPump, rooms, ...rest } = installation
  if (rooms || scenario.kind !== 'REFERENCE_EQUIPMENT' || house.geometry.storeys !== 1 || house.geometry.kind === 'OCCUPIED_GABLE' || house.geometry.shabM2 !== 76) {
    throw new Error('The air unit example requires the single-storey 76 m² lesson with one wall unit.')
  }
  const { spatialClass, ceilingBand, temporalControl } = emitter
  delete heatPump.cooling
  return {
    ...house, id,
    scenario: { ...scenario, id: id + '-system', actualEquipment: { ...scenario.actualEquipment, cooling: 'NONE' } },
    installation: {
      ...rest, electricHeaters: { partB: panel(1600, '1.6 kW panels in the bedrooms and WC'), bathrooms: panel(600, '600 W bathroom panel') },
      source: lesson('air unit in the living room, electric panels elsewhere, separate heat pump water heater'),
      heatPump: { ...heatPump, source: lesson('4.5 kW heating'), heating: { limits: { selector: 'NONE' },
        performance: { kind: 'SOURCE_DEFAULT_COP', absorbedPowerPivotW: 1600, nominalHeatingPowerAt7W: 4500 } } },
      emitter: { spatialClass, ceilingBand, temporalControl, source: lesson('one wall unit in the living room') },
      rooms: {
        unitLevel: 'GROUND',
        // The living room is open to the kitchen. Three bedrooms of 11 m² and a WC of 2 m² have a door onto it.
        floors: [{ level: 'GROUND', partAM2: 35, partBM2: 35, bathroomsM2: 6, outOfReachM2: 0 }],
        // The house loses about 111 W/K, over 25.5 K at the base temperature. The living room has 35 of its 76 m².
        partANeedAtBaseW: 1300, source: lesson('rooms of the pellet lesson, heat loss shared by floor area')
      }
    }
  }
}
