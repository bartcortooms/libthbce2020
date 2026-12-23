import { guarded, invalid, requireKeys, snapshot } from './input.js'
import { deriveResidentialBbioHygieneFlows, MAX_TABULATED_MAIN_ROOMS, type ResidentialDwellingWetRoomInventory }
  from './method/core/ventilation/conventional-ventilation-flows.js'
import { createCtaDryAirState } from './method/core/ventilation/air-state.js'
import { celsius } from './method/utils/units.js'
import type { Declaration } from './house.js'

/** One dwelling with one kitchen. Zero states that a kind of room is absent. */
export type WetRoomInventory = Declaration<ResidentialDwellingWetRoomInventory>

/** Whole-dwelling airflows in m³/h. */
export interface HygieneFlows {
  readonly base: number
  /** With the kitchen at its high rate. */
  readonly peak: number
  /** Mean over a week with 14 hours at the high rate. This is the `hygieneFlow` of a declared Bbio system. */
  readonly weighted: number
}

const counts = ['numberOfMainRooms', 'numberOfBathroomsWithWc', 'numberOfBathroomsWithoutWc', 'numberOfOtherWetRooms',
  'numberOfSeparateWcs'] as const satisfies readonly (keyof WetRoomInventory)[]

/** ✅ Arrêté du 24 mars 1982, articles 3–4, and FAQ RE2020-006 (AMB-018). The conventional airflow of residential Bbio. */
export function hygieneFlows(rooms: WetRoomInventory): HygieneFlows {
  return guarded(() => {
    const inventory = snapshot(rooms, 'rooms')
    requireKeys(inventory, counts, 'rooms')
    for (const key of counts) if (!Number.isSafeInteger(inventory[key]) || inventory[key] < 0) {
      invalid('rooms.' + key, 'Declare a nonnegative integer count, including zero.')
    }
    const { numberOfMainRooms: main, numberOfBathroomsWithWc: withWc, numberOfBathroomsWithoutWc: without } = inventory
    if (main < 1 || main > MAX_TABULATED_MAIN_ROOMS) {
      invalid('rooms.numberOfMainRooms', 'Article 4 tabulates one to ' + MAX_TABULATED_MAIN_ROOMS + ' main rooms.')
    }
    if (main === 1 && withWc + without > 0 && inventory.numberOfSeparateWcs > 0) {
      invalid('rooms.numberOfSeparateWcs', 'One main room with a bathroom and a separate WC may share an outlet. Establish this airflow independently.')
    }
    const { base, peak, weighted } = deriveResidentialBbioHygieneFlows(inventory)
    return { base, peak, weighted }
  })
}

/** ✅ Annexe III §6.3. Density of the dry air in a double-flow unit, in kg/m³: 1.2 at 20 °C, at constant pressure. */
export function dryAirDensity(temperatureC: number): number {
  if (!Number.isFinite(temperatureC) || temperatureC < -50 || temperatureC > 100) {
    invalid('temperatureC', 'Declare a temperature in −50…100 °C.')
  }
  return createCtaDryAirState(celsius(temperatureC)).density
}
