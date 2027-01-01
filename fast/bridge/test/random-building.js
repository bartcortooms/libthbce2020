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

const DINING = ['RESTAURANT', 'KITCHEN', 'SERVICE_ROOM']
const ROOMS = { 3: ['OFFICE', 'MEETING_ROOM', 'CIRCULATION', 'SANITARY'], 4: ['CLASSROOM', 'OFFICE', 'MEETING_ROOM', 'REST_ROOM', 'CIRCULATION', 'SANITARY'],
  5: ['CLASSROOM', 'MEETING_ROOM', 'COMPUTER_ROOM', 'MULTIPURPOSE_ROOM', 'OFFICE', 'LIBRARY', 'STAFF_ROOM', 'CIRCULATION', 'SANITARY'],
  7: ['CLASSROOM', 'LECTURE_HALL', 'COMPUTER_ROOM', 'LIBRARY', 'OFFICE', 'MEETING_ROOM', 'CIRCULATION', 'SANITARY'],
  6: ['LIBRARY', 'MEETING_ROOM', 'MULTIPURPOSE_ROOM', 'OFFICE', 'SERVICE_ROOM', 'CIRCULATION', 'SANITARY'], 12: ['PLAYROOM', 'REST_ROOM', 'OFFICE', 'MEETING_ROOM', 'CIRCULATION', 'SANITARY'],
  13: DINING, 14: DINING, 15: DINING, 16: DINING, 17: ['SALES_AREA', 'CIRCULATION', 'SANITARY', 'SHOWERS', 'SERVICE_ROOM'], 18: ['SHOWERS', 'SANITARY', 'CIRCULATION'], 28: ['CIRCULATION', 'SANITARY', 'SHOWERS', 'SERVICE_ROOM'],
  25: ['CIRCULATION', 'SANITARY', 'SHOWERS', 'SERVICE_ROOM'], 26: DINING, 27: DINING,
  8: ['BEDROOM', 'SANITARY', 'SERVICE_ROOM', 'CIRCULATION'], 9: ['BEDROOM', 'SANITARY', 'SERVICE_ROOM', 'CIRCULATION'], 10: ['OFFICE', 'SANITARY', 'CIRCULATION', 'BREAKFAST_ROOM'],
  11: ['OFFICE', 'SANITARY', 'CIRCULATION', 'BAR', 'BREAKFAST_ROOM', 'MEETING_ROOM'], 19: ['BEDROOM', 'CIRCULATION', 'SERVICE_ROOM', 'SANITARY', 'COMMON_ROOM', 'OFFICE'],
  20: ['BEDROOM', 'SHOWERS', 'SANITARY', 'CIRCULATION', 'CARE_ROOM', 'OFFICE', 'WAITING_ROOM', 'PRODUCTION_AREA'],
  21: ['PRODUCTION_AREA', 'SANITARY', 'CIRCULATION', 'SHOWERS', 'WAITING_ROOM', 'OFFICE', 'MEETING_ROOM'], 22: ['PASSENGER_AREA', 'CIRCULATION', 'SHOP', 'OFFICE', 'SECURITY_CHECK', 'SANITARY'],
  23: ['OFFICE', 'CIRCULATION', 'SANITARY', 'SHOWERS', 'SERVICE_ROOM'], 24: ['OFFICE', 'CIRCULATION', 'SANITARY', 'SHOWERS', 'SERVICE_ROOM'] }
/** Air does not cross the bedrooms of hotels and care homes in winter (Tableau 22). */
const NOT_CROSSED = [8, 9, 19]
const HALLS = { 17: 'LARGE_SALES_AREA', 23: 'PRODUCTION_HALL', 24: 'PRODUCTION_HALL', 25: 'SPORTS_HALL', 28: 'SPORTS_HALL' }
export const usesWithRooms = Object.keys(ROOMS).map(Number)

/** The rooms of a group, which take the whole floor or a part of it. In a sports building and a large shop every window lights the hall or the other rooms. */
function light({ chance, between, one }, usage, group, windows) {
  const rooms = ROOMS[usage].filter(() => chance(0.7)), hall = usage in HALLS, kinds = [...(hall ? [HALLS[usage]] : []), ...(rooms.length ? rooms : [ROOMS[usage][0]])]
  const inRoof = windows.filter(({ inclination }) => inclination < 60), evenly = hall && inRoof.length > 0 && chance(0.5)
  for (const window of windows) if (hall) window.lights = chance(0.3) ? 'OTHER_ROOMS' : evenly && inRoof.includes(window) ? 'LARGE_ROOM_EVENLY' : 'LARGE_ROOM'
  const sizes = kinds.map(() => between(0.1, 1)), all = sizes.reduce((sum, size) => sum + size) * one([1, 1.1])
  group.roomLighting = { kind: 'DECLARED_LOCAL_COLLECTION', evidenceRef: source, ...(usage === 3 || usage === 4 ? { edition: 'FROM_MAY_2026' } : {}),
    locals: kinds.map((type, k) => ({ id: type + k, type, areaRatio: sizes[k] / all, daylightAccessRatio: evenly && k === 0 ? 1 : one([0, 1, between(0.005, 1)]) })) }
}

/** The first zone of a random building in another use. */
export function randomRooms(seed, base, given) {
  const random = dice(seed + 9e6), usage = given ?? usesWithRooms[seed % usesWithRooms.length], building = randomBuilding(seed, base), { building: whole, bbio } = building, [zone] = whole.zones
  const ids = zone.groups.map(({ id }) => id), own = ({ groupId, groupIds = [groupId] }) => ids.includes(groupIds[0]), moisture = [bbio.initialHumidity ?? [], bbio.sharedZoneBbio ?? []].flat()
    .flatMap(item => item.initialHumidity ?? item).filter(({ groupId }) => ids.includes(groupId))
  whole.zones = [zone]
  for (const [kind, items] of Object.entries(whole.envelope)) if (Array.isArray(items)) whole.envelope[kind] = items.filter(own)
  zone.usage = usage
  delete zone.dwellingInfo
  Object.assign(zone.infiltrationGeometry, { winterTraversant: !NOT_CROSSED.includes(usage), pressureHeightBand: zone.infiltrationGeometry.pressureHeightBand ?? 'FROM_15_TO_50_M' })
  const factor = random.one([1, 4])
  for (const group of zone.groups) {
    for (const name of ['residentialBbioVentilationSystems', 'surventilationTraversant']) delete group[name]
    group.openingStackHeight = { kind: 'GENERAL' }
    group.regulatoryReferenceSurface.basis = 'SU'
    light(random, usage, group, whole.envelope.windows.filter(({ groupId }) => groupId === group.id))
    // Large enough for more air than the least, or small.
    group.area *= factor; group.volume *= factor; group.regulatoryReferenceSurface.value *= factor
  }
  for (const items of Object.values(whole.envelope)) if (Array.isArray(items)) for (const item of items) for (const size of ['area', 'length']) if (item[size] !== undefined) item[size] *= factor
  Object.assign(whole.regulatoryReferenceSurface, { basis: 'SU', value: zone.groups.reduce((sum, group) => sum + group.regulatoryReferenceSurface.value, 0) })
  delete bbio.sharedZoneBbio
  delete bbio.initialHumidity
  Object.assign(bbio, zone.groups.length > 1 ? { sharedZoneBbio: { zoneId: zone.id, hall: 'FICTITIOUS', airInlets: 'NONE', floorAboveGround: random.whole(0, 20), initialHumidity: moisture } } : { initialHumidity: moisture })
  return building
}
