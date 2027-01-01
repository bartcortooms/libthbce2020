import type { BioclimaticDeclaration } from './house.js'
import { HouseInputError } from './input.js'
import type { ResidentialHouseRequest } from './method/authoring/residential-evaluation-types.js'
import { BuildingImpl, ZoneImpl } from './method/core/building/building.js'
import { EnvelopeImpl } from './method/core/building/envelope.js'
import { UsageType, type Building } from './method/core/building/types.js'
import { airCrossesInWinter } from './method/core/ventilation/infiltration-calculator.js'
import { hasRooms, hasSummer } from './method/core/internal-gains/use-scenarios.js'
import { validateRoomLighting } from './method/core/lighting/room-lighting.js'
import { wrongWindowLights } from './method/core/lighting/window-rooms.js'

export type OfficeRequest = Pick<ResidentialHouseRequest, 'building' | 'bbio'>

export function check(condition: unknown, path: string, message: string): asserts condition {
  if (!condition) throw new HouseInputError([{ code: 'INVALID_DECLARATION', path, message }])
}

export const isOffice = ({ building }: Pick<BioclimaticDeclaration, 'building'>): boolean =>
  Array.isArray(building?.zones) && building.zones.length > 0 && building.zones.every(zone => zone?.usage === UsageType.OFFICE)

/** Offices, teaching, restaurants, shops, libraries, crèches, changing rooms, hotels, health establishments, residential care, airports, industry, school canteens and sports halls: they have a DH too (AMB-485, AMB-646, AMB-643, AMB-662, AMB-664, AMB-666, AMB-668, AMB-670, AMB-672, AMB-674). */
export const hasDhWithRooms = ({ building }: Pick<BioclimaticDeclaration, 'building'>): boolean =>
  Array.isArray(building?.zones) && building.zones.length > 0 && building.zones.every(zone => zone && hasSummer(zone.usage))

/** The same uses, by their rooms. */
export const isBuildingWithRooms = ({ building }: Pick<BioclimaticDeclaration, 'building'>): boolean =>
  Array.isArray(building?.zones) && building.zones.length > 0 && building.zones.every(zone => zone && hasRooms(zone.usage))

/**
 * Until version 0.16 an office was usage 16, which is a restaurant in Annexe III Tableau 4. Its rooms tell them apart: those of Tableau 78 for a restaurant
 * are none of an office. Up to version 0.19 they stood in `bureauxLighting`.
 */
export function readSavedOffice(zone: BioclimaticDeclaration['building']['zones'][number]) {
  if (Number(zone?.usage) !== 16) return
  const [group] = zone.groups ?? [], saved = group as SavedGroup, rooms = (saved?.roomLighting ?? saved?.bureauxLighting) as { readonly locals?: readonly { readonly type?: unknown }[] } | undefined
  if (Array.isArray(rooms?.locals) && rooms.locals.some(room => ['OFFICE', 'MEETING_ROOM', 'CIRCULATION', 'SANITARY'].includes(String(room?.type)))) zone.usage = UsageType.OFFICE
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
  check(group.residentialBbioVentilationSystems === undefined, path, 'A building without homes has no ventilation of dwellings.')
  validateRoomLighting(group.roomLighting, usage, path)
}

/** AMB-470. The use fixes the airflow of every group, also of one that is the Hall. */
function checkSharedAir(air: { readonly hall?: unknown, readonly hallGroupId?: unknown, readonly hallVentilationSystems?: unknown, readonly airInlets?: unknown } | undefined, groups: readonly { readonly id: string }[], path: string) {
  if (!air) return
  check(air.hall === 'REAL' ? groups.some(({ id }) => id === air.hallGroupId) : air.hall === 'FICTITIOUS' && air.hallGroupId === undefined, path,
    "The groups of a building without homes share their air through a Hall. Declare hall 'FICTITIOUS' for one without volume, or 'REAL' with the hallGroupId of one of the groups (AMB-470).")
  check(air.airInlets === 'NONE' && air.hallVentilationSystems === undefined, path, "The use of these rooms fixes the airflow of each group in Bbio. Declare airInlets 'NONE' and no hallVentilationSystems (AMB-470).")
}

/**
 * A building without homes: offices, teaching, a restaurant, a shop, a library, a crèche, changing rooms, a hotel, residential care, a health establishment, an airport, industry, a school canteen or a sports hall, usages 3 to 7, 8 to 28 of Annexe III Tableau 4. They have rooms with their own light, the air flows of Tableau 56-1 and the
 * timetable of their use, so nothing of a dwelling belongs in them. No study has checked schools, or any use but offices and higher education (AMB-471, AMB-483, AMB-500, AMB-662, AMB-664, AMB-666, AMB-668, AMB-670, AMB-672, AMB-674). One zone, with one group
 * or with several that share its air (AMB-470).
 */
export function buildingWithRooms({ building, bbio }: OfficeRequest, path: string): Building {
  const zone = building.zones[0]!
  check(building.zones.length === 1 && Array.isArray(zone.groups) && zone.groups.length > 0, path, 'A building without homes is one zone with at least one complete group.')
  check(!Array.isArray(bbio?.sharedZoneBbio) && (bbio?.sharedZoneBbio !== undefined) === (zone.groups.length > 1), path,
    'Declare bbio.sharedZoneBbio for a zone of several groups, and only for that.')
  checkSharedAir(bbio?.sharedZoneBbio as Parameters<typeof checkSharedAir>[0], zone.groups, path)
  check(typeof zone.isHeated === 'boolean' && typeof zone.isCooled === 'boolean', path,
    'Declare actual isHeated and isCooled flags.')
  for (const group of zone.groups) checkGroup(group, zone.usage, path)
  check(!('area' in zone) && !('volume' in zone), path, 'Zone area and volume come from the group.')
  check(zone.dwellingInfo === undefined, path, 'A building without homes has no dwellings.')
  const crossed = airCrossesInWinter(zone.usage), leaks = zone.infiltrationGeometry
  check(leaks?.winterTraversant === crossed && (!crossed || leaks.pressureHeightBand !== undefined), path, crossed
    ? 'Supply infiltrationGeometry with hZone, winterTraversant and pressureHeightBand.'
    : 'Supply infiltrationGeometry with hZone, and winterTraversant false: air does not cross this use in winter (Annexe III Tableau 22, p. 144).')
  for (const key of ['walls', 'windows', 'floors', 'roofs', 'linearThermalBridges', 'pointThermalBridges'] as const) {
    check(Array.isArray(building.envelope?.[key]), path + '.building.envelope.' + key,
      'Declare each envelope collection, including empty arrays.')
  }
  for (const group of zone.groups) {
    const wrong = wrongWindowLights(building.envelope.windows, group, zone.usage)
    check(!wrong, `${path}.building.envelope.windows[${wrong?.index}].lights`, wrong?.message ?? '')
  }
  const { zones, envelope, ...metadata } = building
  const shell = Object.assign(new EnvelopeImpl(envelope, building.id), envelope)
  const owned = new ZoneImpl(zones[0]!)
  return Object.assign(new BuildingImpl({ ...metadata, zones: [owned], envelope: shell }), metadata)
}
