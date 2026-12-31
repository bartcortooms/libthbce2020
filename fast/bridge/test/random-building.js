// Buildings of one zone with one to three groups, homes or flats, or of two zones of flats: air crosses the first and not the second, put together from random houses. The same for the same number.
import { dice, randomHouse } from './random-house.js'

const NOISE = 'BR2', source = 'random'
/** Next to a zone that shares its air the library wants a space behind a wall as a whole, so the wall stands in the ground here. */
const BURIED = { isInterior: undefined, bFactor: undefined, opaqueSolar: { exposure: 'NOT_EXPOSED', reason: 'GROUND_CONTACT' } }

/** The inlets of a zone: none, or one law for every group, whose sizes differ. */
function inletsOf({ chance, between, one }, usage, groups) {
  if (chance(0.4)) return 'NONE'
  const kind = one(['fixed-exterior', 'pressure-regulating-exterior']), regulating = kind !== 'fixed-exterior'
  const shared = { usage: usage === 1 ? 'INDIVIDUAL_HOUSE' : 'COLLECTIVE_HOUSING', ...(regulating ? { lowerThresholdPa: between(5, 20), upperThresholdPa: between(80, 120) } : {}) }
  const own = ({ id }) => { const module = between(20, 120); return { groupId: id, module, ...(regulating ? { highPressureModule: module * between(0.46, 0.8) } : {}), reverseFlowFactor: one([0, 0.5, 1]) } }
  if (groups.length === 1) return { kind, ...shared, ...own(groups[0]) }
  return { kind: 'group-' + kind, ...shared, groups: groups.map(group => chance(0.2) ? { groupId: group.id, kind: 'none' } : { kind, ...own(group) }) }
}

function zoneOf(random, base, seeds, name, usage, { crossed, alone }) {
  const { chance, between, one, whole } = random
  const houses = seeds.map(seed => randomHouse(seed, base).house), envelope = {}, zone = houses[0].building.zones[0], area = houses.reduce((sum, { building }) => sum + building.zones[0].groups[0].area, 0)
  zone.groups = houses.map(({ building }, k) => {
    const [group] = building.zones[0].groups, id = name + '-group-' + k
    for (const [kind, items] of Object.entries(building.envelope)) if (Array.isArray(items)) (envelope[kind] ??= []).push(...items.map(item =>
      ({ ...item, id: id + '-' + item.id, ...(item.groupIds ? { groupIds: [id] } : { groupId: id }), ...(kind === 'windows' ? { noiseZone: undefined } : {}), ...(item.isInterior ? BURIED : {}) })))
    const systems = group.residentialBbioVentilationSystems.map(system => ({ ...system, groupId: id, systemId: id + '-' + system.systemId }))
    return { ...group, id, zoneId: name, residentialBbioVentilationSystems: systems, ...(usage === 2 ? { surventilationTraversant: crossed || chance(0.5) } : {}),
      ...(group.windowsToUnheatedSpaces ? { windowsToUnheatedSpaces: group.windowsToUnheatedSpaces.map(window => ({ ...window, noiseZone: NOISE })) } : {}),
      ...(usage === 2 && group.openingStackHeight.kind === 'INDIVIDUAL_HOUSING' ? { openingStackHeight: { kind: 'GENERAL' } } : {}),
      regulatoryReferenceSurface: { value: group.area * between(0.9, 1), basis: 'SHAB', provenance: { source, sourceField: id } } }
  })
  const count = usage === 2 ? whole(1, 12) : 1, share = usage === 2 ? one([1, 0.9, 0.75]) : 1
  Object.assign(zone, { id: name, usage })
  Object.assign(zone.dwellingInfo, { averageDwellingArea: share * area / count, numberOfDwellings: count, ...(usage === 2 ? { dwellingAreaFraction: share } : {}) })
  if (usage === 2) {
    zone.infiltrationGeometry.winterTraversant = crossed
    if (!zone.infiltrationGeometry.winterTraversant && chance(0.5)) delete zone.infiltrationGeometry.pressureHeightBand
  }
  const humidity = zone.groups.map(({ id }) => ({ groupId: id, endHour: 0, humidity: between(0.004, 0.008) }))
  const isShared = zone.groups.length > 1 || alone && chance(0.5)
  return { zone, envelope, humidity, first: houses[0], shared: isShared ? { zoneId: name, hall: zone.groups.length > 1 ? 'FICTITIOUS' : 'NONE', airInlets: inletsOf(random, usage, zone.groups),
    floorAboveGround: whole(-3, 20), initialHumidity: humidity } : undefined }
}

export function randomBuilding(seed, base) {
  const random = dice(seed + 7e6), { chance, one, whole } = random, count = one([1, 1, 2])
  const zones = Array.from({ length: count }, (_, z) => zoneOf(random, base, Array.from({ length: whole(1, 3) }, (_, g) => seed + 1000 * z + 8000 * g), 'zone-' + z, count === 2 ? 2 : one([1, 2, 2]), { alone: count === 1, crossed: count === 2 ? z === 0 : chance(0.5) }))
  const { first } = zones[0], { building } = first, shared = zones.flatMap(({ shared }) => shared ?? []), apart = zones.filter(({ shared }) => !shared).flatMap(({ humidity }) => humidity)
  building.noiseZone = NOISE
  building.zones = zones.map(({ zone }) => zone)
  for (const kind of Object.keys(zones[0].envelope)) building.envelope[kind] = zones.flatMap(({ envelope }) => JSON.parse(JSON.stringify(envelope[kind])))
  building.regulatoryReferenceSurface.value = building.zones.flatMap(({ groups }) => groups).reduce((sum, group) => sum + group.regulatoryReferenceSurface.value, 0)
  if (chance(0.3)) first.bbio.initialization.fixed.air = 'setpoint'
  delete first.bbio.initialHumidity
  Object.assign(first.bbio, shared.length ? { sharedZoneBbio: shared } : {}, apart.length ? { initialHumidity: apart } : {})
  return first
}
