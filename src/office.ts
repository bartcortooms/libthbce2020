import type { BioclimaticDeclaration } from './house.js'
import { HouseInputError } from './input.js'
import type { ResidentialHouseRequest } from './method/authoring/residential-evaluation-types.js'
import { BuildingImpl, ZoneImpl } from './method/core/building/building.js'
import { EnvelopeImpl } from './method/core/building/envelope.js'
import { UsageType, type Building } from './method/core/building/types.js'
import { validateBureauxLighting } from './method/core/lighting/bureaux-lighting.js'

export type OfficeRequest = Pick<ResidentialHouseRequest, 'building' | 'bbio'>

export function check(condition: unknown, path: string, message: string): asserts condition {
  if (!condition) throw new HouseInputError([{ code: 'INVALID_DECLARATION', path, message }])
}

export const isOffice = ({ building }: Pick<BioclimaticDeclaration, 'building'>): boolean =>
  Array.isArray(building?.zones) && building.zones.length > 0 && building.zones.every(zone => zone?.usage === UsageType.OFFICE)

/** Until version 0.16 an office was usage 16, which is a restaurant in Annexe III Tableau 4. Only an office has the rooms of an office. */
export function readSavedOffice(zone: BioclimaticDeclaration['building']['zones'][number]) {
  if (Number(zone?.usage) === 16 && zone.groups?.[0]?.bureauxLighting !== undefined) zone.usage = UsageType.OFFICE
}

/**
 * An office: usage 3 of Annexe III Tableau 4. It has rooms with their own light, the air flows of Tableau 56-1 and the timetables of
 * offices, so nothing of a dwelling belongs in it. One zone with one group.
 */
export function officeBuilding({ building, bbio }: OfficeRequest, path: string): Building {
  const zone = building.zones[0]!
  check(Array.isArray(zone.groups) && zone.groups.length === 1, path, 'An office is one zone with one complete group.')
  check(typeof zone.isHeated === 'boolean' && typeof zone.isCooled === 'boolean', path,
    'Declare actual isHeated and isCooled flags.')
  const group = zone.groups[0]!
  check(group && Number.isFinite(group.area) && group.area > 0 && Number.isFinite(group.volume) && group.volume > 0,
    path, 'Supply positive office group area and volume.')
  check(!('area' in zone) && !('volume' in zone), path, 'Zone area and volume come from the group.')
  check(zone.dwellingInfo === undefined && group.residentialBbioVentilationSystems === undefined &&
    bbio?.sharedZoneBbio === undefined, path, 'An office has no dwellings, no ventilation of dwellings and no shared residential zone.')
  check(zone.infiltrationGeometry?.winterTraversant === true && zone.infiltrationGeometry.pressureHeightBand !== undefined,
    path, 'Supply office infiltrationGeometry with hZone, winterTraversant and pressureHeightBand.')
  validateBureauxLighting(group.bureauxLighting, path)
  for (const key of ['walls', 'windows', 'floors', 'roofs', 'linearThermalBridges', 'pointThermalBridges'] as const) {
    check(Array.isArray(building.envelope?.[key]), path + '.building.envelope.' + key,
      'Declare each envelope collection, including empty arrays.')
  }
  const { zones, envelope, ...metadata } = building
  const shell = Object.assign(new EnvelopeImpl(envelope, building.id), envelope)
  const owned = new ZoneImpl(zones[0]!)
  return Object.assign(new BuildingImpl({ ...metadata, zones: [owned], envelope: shell }), metadata)
}
