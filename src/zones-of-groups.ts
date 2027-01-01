import type { SharedByUses } from './uses-on-one-plant.js'
import { version } from './simulate.js'
import { check, checkSettle, same } from './common-plant.js'
import { HouseInputError } from './input.js'
import { checkIndicators, reportOfZone, zoneOfGroups, type GroupsOptions, type GroupsReport } from './groups.js'
import { total, yearsOfGroups, zoneOf } from './groups-together.js'
import { together, type BuildingMeasure } from './zones.js'
import { UsageType } from './method/core/building/types.js'
import type { Study } from './study.js'

/** One zone of a building: a study for each of its groups, and the group that is its hall if there is one. */
export interface ZoneStudies extends Pick<GroupsOptions, 'hall'> {
  readonly groups: readonly Study[]
}
export type ZonesOfGroupsOptions = Omit<GroupsOptions, 'hall' | 'houses'>

/** A building of flats in two zones with one or several groups each (AMB-430). DH has no value for the building or a zone: each group has its own. */
export interface ZonesOfGroupsReport extends Pick<GroupsReport, 'version' | 'climate'> {
  /** The living area of the building in m², and its number of flats. */
  readonly areaM2: number
  readonly flats: number
  /** The results of each zone, in the order in which they were given. */
  readonly zones: readonly GroupsReport[]
  readonly finalEnergy?: BuildingMeasure<'kWh/year'>
  readonly cep?: BuildingMeasure<'kWhep/m²/year'>
  readonly cepNr?: BuildingMeasure<'kWhep/m²/year'>
}

/** Checks one zone, and says in which one something is wrong. */
function inZone<T>(z: number, body: () => T): T {
  try { return body() } catch (error) {
    throw error instanceof HouseInputError ? new HouseInputError(error.issues.map(issue => ({ ...issue, path: `zones[${z}].${issue.path}` }))) : error
  }
}

/** @internal The two zones of a building of flats, after checking what their groups say of them. */
export function zonesOf(given: readonly ZoneStudies[]) {
  check(Array.isArray(given) && given.length === 2, 'zones', 'Give the groups of each of the two zones. simulateGroups takes one zone.')
  const zones = given.map(({ groups, hall }, z) => inZone(z, () => zoneOfGroups(groups, hall ? { hall } : {}))), [one, other] = zones.map(({ declared }) => declared[0]!) as [Declared, Declared]
  const crossed = (study: Declared) => zoneOf(study).infiltrationGeometry?.winterTraversant === true, ids = zones.flatMap(zone => zone.ids)
  zones.forEach(({ declared }, z) => check(zoneOf(declared[0]!).usage === UsageType.COLLECTIVE_HOUSING, `zones[${z}].groups[0].building.zones[0].usage`, 'Only a building of flats has two zones here (Annexe III p. 143).'))
  check(one.building.id === other.building.id && same(one.building.location, other.building.location) && zones[0]!.studies[0]!.climate === zones[1]!.studies[0]!.climate,
    'zones[1].groups[0].building', 'Both zones belong to one building, with one place and one climate.')
  check(zoneOf(one).id !== zoneOf(other).id, 'zones[1].groups[0].building.zones[0].id', 'Give each zone its own id.')
  check(new Set(ids).size === ids.length, 'zones[1].groups', 'Give each group of the building its own id.')
  check(crossed(one) !== crossed(other), 'zones[1].groups[0].building.zones[0].infiltrationGeometry.winterTraversant',
    'Flats are in two zones only when air can cross those of one and not those of the other in winter. Otherwise they are one zone, and share its air (Annexe III pp. 69 and 143).')
  check(same([one.permitDepositDate, one.cep?.edition], [other.permitDepositDate, other.cep?.edition]), 'zones[1].groups[0].permitDepositDate', 'Both zones have one permit and one edition of the regulation.')
  return zones
}
type Declared = ReturnType<typeof zoneOfGroups>['declared'][number]

/**
 * Calculate a building of flats in two zones, of which one or both have several groups (AMB-430). Give a study for each group, as `simulateGroups` takes them.
 * Air passes between the groups of a zone and not between the zones. A boiler or heat pump can serve all groups of the building or all of one zone, and solar panels
 * serve the building. Without `indicators`, only DH is calculated. Bbio is that of the whole building, in a study of its own.
 */
export async function simulateZonesOfGroups(zones: readonly ZoneStudies[], options: ZonesOfGroupsOptions = {}): Promise<ZonesOfGroupsReport> {
  return zonesOfUse(zones, options)
}
/** @internal The same for the flats of a building with other uses. `beyond`: those under the same panels (AMB-652) or on the same plant (AMB-462). */
export async function zonesOfUse(zones: readonly ZoneStudies[], { settle, ...options }: ZonesOfGroupsOptions, beyond?: SharedByUses): Promise<ZonesOfGroupsReport> {
  const { indicators = ['dh'] } = options
  checkIndicators(indicators)
  checkSettle(settle)
  const checked = zonesOf(zones), years = await yearsOfGroups(checked, { ...options, indicators }, beyond), reports = checked.map((zone, z) => reportOfZone(zone, years[z]!))
  const areas = checked.map(zone => total(zone.areas)), areaM2 = total(areas), parts = areas.map(area => area / areaM2), flats = reports.map(({ homes }) => homes)
  // The final energy of a zone is that of all its homes. Cep is an amount for each m² (Annexe III Eqs. 2412 to 2426).
  const whole = { finalEnergy: together(reports.map(zone => zone.finalEnergy), WHOLE), cep: together(reports.map(zone => zone.cep), parts), cepNr: together(reports.map(zone => zone.cepNr), parts) }
  return { version, climate: reports[0]!.climate, areaM2, flats: total(flats), zones: reports, ...Object.fromEntries(Object.entries(whole).filter(([, measure]) => measure !== undefined)) }
}
const WHOLE = [1, 1]
