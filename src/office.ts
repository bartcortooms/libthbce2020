import type { BioclimaticDeclaration } from './house.js'
import { HouseInputError } from './input.js'
import type { ResidentialHouseRequest } from './method/authoring/residential-evaluation-types.js'
import { BuildingImpl, ZoneImpl } from './method/core/building/building.js'
import { EnvelopeImpl } from './method/core/building/envelope.js'
import { UsageType, type Building } from './method/core/building/types.js'
import { hasRooms } from './method/core/internal-gains/use-scenarios.js'
import { validateRoomLighting } from './method/core/lighting/room-lighting.js'

export type OfficeRequest = Pick<ResidentialHouseRequest, 'building' | 'bbio'>

export function check(condition: unknown, path: string, message: string): asserts condition {
  if (!condition) throw new HouseInputError([{ code: 'INVALID_DECLARATION', path, message }])
}

export const isOffice = ({ building }: Pick<BioclimaticDeclaration, 'building'>): boolean =>
  Array.isArray(building?.zones) && building.zones.length > 0 && building.zones.every(zone => zone?.usage === UsageType.OFFICE)

/** Offices, higher education, and also the two uses that `buildingWithRooms` refuses with its own words. */
export const isBuildingWithRooms = ({ building }: Pick<BioclimaticDeclaration, 'building'>): boolean =>
  Array.isArray(building?.zones) && building.zones.length > 0 && building.zones.every(zone => zone && hasRooms(zone.usage))

/** Until version 0.16 an office was usage 16, which is a restaurant in Annexe III Tableau 4. Only an office has the rooms of an office. */
export function readSavedOffice(zone: BioclimaticDeclaration['building']['zones'][number]) {
  if (Number(zone?.usage) === 16 && zone.groups?.[0]?.roomLighting !== undefined) zone.usage = UsageType.OFFICE
}

type SavedGroup = { bureauxLighting?: unknown, roomLighting?: unknown } | undefined

/** Up to version 0.19 the rooms of a group stood in `bureauxLighting`. Assumptions about them get the new path too. */
export function readSavedRooms(declaration: { building: { zones: readonly unknown[] }, assumptions?: unknown }) {
  let found = false
  for (const zone of declaration.building.zones) {
    const groups = (zone as { readonly groups?: unknown } | undefined)?.groups
    for (const group of Array.isArray(groups) ? groups as SavedGroup[] : []) {
      if (group?.bureauxLighting === undefined) continue
      check(group.roomLighting === undefined, 'building', 'A group has roomLighting and also bureauxLighting, its name up to version 0.19. Leave out the second.')
      group.roomLighting = group.bureauxLighting
      delete group.bureauxLighting
      found = true
    }
  }
  if (!found || !Array.isArray(declaration.assumptions)) return
  for (const item of declaration.assumptions as { inputPath?: unknown }[]) {
    if (typeof item?.inputPath === 'string') item.inputPath = item.inputPath.replace('.bureauxLighting', '.roomLighting')
  }
}

function checkGroup(group: Building['zones'][number]['groups'][number], usage: UsageType, path: string) {
  check(group && Number.isFinite(group.area) && group.area > 0 && Number.isFinite(group.volume) && group.volume > 0,
    path, 'Supply positive group area and volume.')
  check(group.residentialBbioVentilationSystems === undefined, path, 'Offices and teaching have no ventilation of dwellings.')
  validateRoomLighting(group.roomLighting, usage, path)
}

/**
 * Offices or higher education: usages 3 and 7 of Annexe III Tableau 4. They have rooms with their own light, the air flows of Tableau 56-1 and
 * the timetable of their use, so nothing of a dwelling belongs in them. One zone, with one group or with several that share its air (AMB-470).
 */
export function buildingWithRooms({ building, bbio }: OfficeRequest, path: string): Building {
  const zone = building.zones[0]!
  check(building.zones.length === 1 && Array.isArray(zone.groups) && zone.groups.length > 0, path, 'Offices or a building for teaching are one zone with at least one complete group.')
  check(zone.usage !== UsageType.PRIMARY_EDUCATION && zone.usage !== UsageType.SECONDARY_EDUCATION_DAY, path,
    'Schools (usages 4 and 5) are not calculated yet: no study has checked their timetables, and their rooms are missing (AMB-471).')
  check(!Array.isArray(bbio?.sharedZoneBbio) && (bbio?.sharedZoneBbio !== undefined) === (zone.groups.length > 1), path,
    'Declare bbio.sharedZoneBbio for a zone of several groups, and only for that.')
  const air = bbio?.sharedZoneBbio as { readonly hall?: unknown, readonly airInlets?: unknown } | undefined
  check(!air || (air.hall === 'FICTITIOUS' && air.airInlets === 'NONE'), path, "The groups of offices or of teaching share their air through a Hall without volume. Declare hall 'FICTITIOUS' and airInlets 'NONE' (AMB-470).")
  check(typeof zone.isHeated === 'boolean' && typeof zone.isCooled === 'boolean', path,
    'Declare actual isHeated and isCooled flags.')
  for (const group of zone.groups) checkGroup(group, zone.usage, path)
  check(!('area' in zone) && !('volume' in zone), path, 'Zone area and volume come from the group.')
  check(zone.dwellingInfo === undefined, path, 'Offices and teaching have no dwellings.')
  check(zone.infiltrationGeometry?.winterTraversant === true && zone.infiltrationGeometry.pressureHeightBand !== undefined,
    path, 'Supply infiltrationGeometry with hZone, winterTraversant and pressureHeightBand.')
  for (const key of ['walls', 'windows', 'floors', 'roofs', 'linearThermalBridges', 'pointThermalBridges'] as const) {
    check(Array.isArray(building.envelope?.[key]), path + '.building.envelope.' + key,
      'Declare each envelope collection, including empty arrays.')
  }
  const { zones, envelope, ...metadata } = building
  const shell = Object.assign(new EnvelopeImpl(envelope, building.id), envelope)
  const owned = new ZoneImpl(zones[0]!)
  return Object.assign(new BuildingImpl({ ...metadata, zones: [owned], envelope: shell }), metadata)
}
