// The zone of a building without homes in a study file, such as offices, teaching or a restaurant. Its Bbio follows from its useful area, from the rooms of the lighting records and from the
// conventional air flows, so nothing here speaks of homes. The surfaces and windows are read as for every other building.
import { airCrossesInWinter } from './method/core/ventilation/infiltration-calculator.js'
import { lightShareSlack, type RoomLightingInput, type RoomLightingLocalType } from './method/core/lighting/room-lighting.js'
import { getTertiaryConventionalFlows, type TertiaryVentilationUsage } from './method/core/ventilation/conventional-ventilation-flows.js'
import type { XmlNode } from './rsee-xml.js'
import type { ImportedZone, ZoneContext } from './rsee.js'
import { MEETING_ROOMS_AT_50_LUX } from './room-light.js'
import { airtightnessOf, choiceOf, inertiaOf, numberOf, openingHeightOf, optionalOf, refuse, sharedAirOf, windBandOf } from './rsee.js'
import { checkOrderOfRooms } from './rsee-large-rooms.js'

/** The uses of Annexe III Tableau 4 that have rooms and that are calculated. */
export type UseOfRooms = 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | 16 | 17 | 18 | 19 | 20 | 21 | 22 | 23 | 24 | 25 | 26 | 27 | 28
export const roomsOf = (usage: number | undefined): UseOfRooms | undefined => usage !== undefined && usage in uses ? usage as UseOfRooms : undefined

interface Use {
  readonly said: string
  /** The name of a zone or group. */
  readonly name: string
  /** The field of a lighting record that numbers its room, and the rooms in that order: the one of the conventional scenarios (chapter 15, AMB-473). */
  readonly field: string
  /** A second field with the same numbers, for a hotel with more stars (AMB-673). */
  readonly otherField?: string
  readonly rooms: readonly (RoomLightingLocalType | undefined)[]
  readonly flows: TertiaryVentilationUsage
}
const schoolsNotCompared = 'No result of a school has been compared with this calculation yet. The numbers of its rooms are read in the order of the conventional scenarios, which no file has confirmed (AMB-471 and AMB-473).'
const canteensNotCompared = 'No study of a school canteen has been opened or compared with this calculation yet. No file has confirmed how its rooms are numbered (AMB-483 and AMB-504).'
const restaurantsNotCompared = 'No study of a restaurant has been opened or compared with this calculation yet. No file has confirmed how its rooms are numbered (AMB-662 and AMB-663).'
const hallsNotCompared = 'No study of a sports hall has been opened or compared with this calculation yet. The numbers of its rooms are read in the order of the conventional scenarios, which no file has confirmed (AMB-500 and AMB-504).'
/** For a use of which no file has been seen at all. `amb` has the interpretations. */
const unseen = (said: string, amb: string) => ['USE_NOT_COMPARED', `No study of ${said} has been opened or compared with this calculation yet. No file has confirmed how the rooms are numbered (${amb}).`] as const
/** The rooms of a restaurant and of a canteen. */
const DINING: Use['rooms'] = ['RESTAURANT', 'KITCHEN', 'SERVICE_ROOM']
const SPORTS: Pick<Use, 'rooms' | 'flows'> = { rooms: ['CIRCULATION', 'SPORTS_HALL', 'SERVICE_ROOM', 'SANITARY', 'SHOWERS'], flows: 'sports_facility' }
const uses: Record<UseOfRooms, Use> = {
  3: { said: 'offices', name: 'Offices', field: 'Locaux_Bureau', rooms: ['OFFICE', 'MEETING_ROOM', 'CIRCULATION', 'SANITARY'], flows: 'office' },
  4: { said: 'primary schools', name: 'School', field: 'Locaux_Enseignement_Primaire',
    // The format has no number 4 here.
    rooms: ['OFFICE', 'CIRCULATION', 'CLASSROOM', 'MEETING_ROOM', undefined, 'REST_ROOM', 'SANITARY'], flows: 'primary_education' },
  5: { said: 'secondary schools', name: 'School', field: 'Locaux_Secondaire_Jour',
    rooms: ['OFFICE', 'CIRCULATION', 'CLASSROOM', 'MEETING_ROOM', 'LIBRARY', 'STAFF_ROOM', 'COMPUTER_ROOM', 'MULTIPURPOSE_ROOM', 'SANITARY'], flows: 'secondary_education' },
  7: { said: 'higher education', name: 'Teaching', field: 'Locaux_Universite',
    rooms: ['OFFICE', 'CIRCULATION', 'CLASSROOM', 'LIBRARY', 'LECTURE_HALL', 'COMPUTER_ROOM', 'MEETING_ROOM', 'SANITARY'], flows: 'higher_education' },
  // AMB-504: the names of these fields are those of the uses, and their numbers are again as many as chapter 15 has rooms.
  25: { said: 'municipal and school sports halls', name: 'Sports hall', field: 'Locaux_Gymnase_municipal_scolaire', ...SPORTS },
  28: { said: 'private sports buildings', name: 'Sports hall', field: 'Locaux_Gymnase_salle_de_sport_prive', ...SPORTS },
  // AMB-665: the order of chapter 15 again.
  17: { said: 'shops', name: 'Shop', field: 'Locaux_Commerce_Magazin_ZI', rooms: ['SANITARY', 'SHOWERS', 'LARGE_SALES_AREA', 'SALES_AREA', 'CIRCULATION', 'SERVICE_ROOM'], flows: 'shop' },
  // AMB-667: and again.
  6: { said: 'libraries', name: 'Library', field: 'Locaux_Mediatheque', rooms: ['CIRCULATION', 'OFFICE', 'SANITARY', 'SERVICE_ROOM', 'MEETING_ROOM', 'LIBRARY', 'MULTIPURPOSE_ROOM'], flows: 'library' },
  12: { said: 'crèches', name: 'Crèche', field: 'Locaux_Creche_Garderie_Pouponieres', rooms: ['OFFICE', 'CIRCULATION', 'MEETING_ROOM', 'PLAYROOM', 'REST_ROOM', 'SANITARY'], flows: 'day_nursery' },
  18: { said: 'changing rooms', name: 'Changing rooms', field: 'Locaux_Vestiaires', rooms: ['SHOWERS', 'SANITARY', 'CIRCULATION'], flows: 'changing_rooms' },
  // AMB-673: the format has a field for each number of stars from 1 to 4.
  8: { said: 'hotels of 0 to 2 stars at night', name: 'Hotel at night', field: 'Locaux_Hotel_1etoile_Nuit', otherField: 'Locaux_Hotel_2etoile_Nuit', rooms: ['CIRCULATION', 'BEDROOM', 'SANITARY', 'SERVICE_ROOM'], flows: 'hotel_night' },
  9: { said: 'hotels of 3 to 5 stars at night', name: 'Hotel at night', field: 'Locaux_Hotel_3etoile_Nuit', otherField: 'Locaux_Hotel_4etoile_Nuit', rooms: ['CIRCULATION', 'BEDROOM', 'SANITARY', 'SERVICE_ROOM'], flows: 'large_hotel_night' },
  // AMB-675: and again.
  19: { said: 'residential care', name: 'Residential care', field: 'Locaux_Residence_Medicalisee', rooms: ['OFFICE', 'CIRCULATION', 'BEDROOM', 'SANITARY', 'SERVICE_ROOM', 'COMMON_ROOM'], flows: 'care_home' },
  20: { said: 'health establishments by night', name: 'Health establishment by night', field: 'Locaux_Hopital_partie_nuit', rooms: ['BEDROOM', 'SHOWERS', 'SANITARY', 'CIRCULATION', 'CARE_ROOM', 'OFFICE', 'PRODUCTION_AREA', 'WAITING_ROOM'], flows: 'health_night' },
  // AMB-669: and again.
  10: { said: 'hotels of 0 to 2 stars by day', name: 'Hotel by day', field: 'Locaux_Hotel_1_ou_2etoiles_Jour', rooms: ['OFFICE', 'CIRCULATION', 'SANITARY', 'BREAKFAST_ROOM'], flows: 'hotel_day' },
  11: { said: 'hotels of 3 to 5 stars by day', name: 'Hotel by day', field: 'Locaux_Hotel_3_ou_4etoiles_Jour', rooms: ['OFFICE', 'CIRCULATION', 'SANITARY', 'BREAKFAST_ROOM', 'MEETING_ROOM', 'BAR'], flows: 'large_hotel_day' },
  21: { said: 'health establishments by day', name: 'Health establishment by day', field: 'Locaux_Hopital_partie_jour', rooms: ['MEETING_ROOM', 'SHOWERS', 'SANITARY', 'CIRCULATION', 'OFFICE', 'PRODUCTION_AREA', 'WAITING_ROOM'], flows: 'health_day' },
  22: { said: 'airports', name: 'Airport', field: 'Locaux_Transport_Aerogare', rooms: ['PASSENGER_AREA', 'CIRCULATION', 'SHOP', 'OFFICE', 'SANITARY', 'SECURITY_CHECK'], flows: 'airport' },
  // AMB-671: and again.
  23: { said: 'industry in three shifts', name: 'Industrial building', field: 'Locaux_Industrie_3_8', rooms: ['OFFICE', 'PRODUCTION_HALL', 'CIRCULATION', 'SANITARY', 'SHOWERS', 'SERVICE_ROOM'], flows: 'industry' },
  24: { said: 'industry by day', name: 'Industrial building', field: 'Locaux_Industrie_8h_18', rooms: ['OFFICE', 'PRODUCTION_HALL', 'CIRCULATION', 'SANITARY', 'SHOWERS', 'SERVICE_ROOM'], flows: 'industry' },
  // AMB-663: the format has a field for each kind of restaurant.
  13: { said: 'restaurants that are open all day', name: 'Restaurant', field: 'Locaux_Restauration_Continue', rooms: DINING, flows: 'restaurant' },
  14: { said: 'restaurants with one meal a day, five days a week', name: 'Restaurant', field: 'Locaux_Restaurant_1_Repas_5_7', rooms: DINING, flows: 'restaurant' },
  15: { said: 'restaurants with two meals a day, seven days a week', name: 'Restaurant', field: 'Locaux_Restaurant_2_Repas_jour_7_7', rooms: DINING, flows: 'restaurant' },
  16: { said: 'restaurants with two meals a day, six days a week', name: 'Restaurant', field: 'Locaux_Restaurant_2_Repas_jour_6_7', rooms: DINING, flows: 'restaurant' },
  26: { said: 'school canteens with one meal a day', name: 'Canteen', field: 'Locaux_Restaurant_1_Repas_5_7', rooms: DINING, flows: 'school_canteen' },
  27: { said: 'school canteens with three meals a day', name: 'Canteen', field: 'Locaux_Restaurant_3_Repas_jour_5_7', rooms: DINING, flows: 'school_canteen' }
}
/** On how little the figures of a use rest. */
const notCompared: { readonly [usage in UseOfRooms]?: readonly [code: 'SCHOOL_NOT_COMPARED' | 'TEACHING_ONE_STUDY' | 'SPORTS_HALL_NOT_COMPARED' | 'CANTEEN_NOT_COMPARED' | 'RESTAURANT_NOT_COMPARED' | 'USE_NOT_COMPARED', message: string] } = {
  4: ['SCHOOL_NOT_COMPARED', schoolsNotCompared], 5: ['SCHOOL_NOT_COMPARED', schoolsNotCompared],
  7: ['TEACHING_ONE_STUDY', 'The Bbio of only one building for higher education has been compared with this calculation (AMB-471).'],
  25: ['SPORTS_HALL_NOT_COMPARED', hallsNotCompared], 28: ['SPORTS_HALL_NOT_COMPARED', hallsNotCompared],
  17: unseen('a shop', 'AMB-664 and AMB-665'), 6: unseen('a library', 'AMB-666 and AMB-667'), 12: unseen('a crèche', 'AMB-666 and AMB-667'), 18: unseen('changing rooms', 'AMB-666 and AMB-667'),
  8: unseen('a hotel', 'AMB-672 and AMB-673'), 9: unseen('a hotel', 'AMB-672 and AMB-673'), 10: unseen('a hotel', 'AMB-668 and AMB-669'), 11: unseen('a hotel', 'AMB-668 and AMB-669'), 19: unseen('residential care', 'AMB-674 and AMB-675'), 20: unseen('a health establishment', 'AMB-674 and AMB-675'), 21: unseen('a health establishment', 'AMB-668 and AMB-669'), 22: unseen('an airport', 'AMB-668 and AMB-669'), 23: unseen('industry', 'AMB-670 and AMB-671'), 24: unseen('industry', 'AMB-670 and AMB-671'),
  26: ['CANTEEN_NOT_COMPARED', canteensNotCompared], 27: ['CANTEEN_NOT_COMPARED', canteensNotCompared],
  ...Object.fromEntries([13, 14, 15, 16].map(usage => [usage, ['RESTAURANT_NOT_COMPARED', restaurantsNotCompared] as const]))
}
/** In the notes: whose rooms or areas they are. */
export const saidOf = (usage: UseOfRooms): string => uses[usage].said
/** In a refusal: all of them, each with its number. */
export const readUses = (): string => Object.entries(uses).map(([usage, { said }]) => said + ' (' + usage + ')').join(', ')
const kinds: Record<RoomLightingLocalType, string> = { OFFICE: 'offices', MEETING_ROOM: 'meeting rooms', CIRCULATION: 'circulation', SANITARY: 'toilets',
  CLASSROOM: 'classrooms', LECTURE_HALL: 'lecture halls', COMPUTER_ROOM: 'computer rooms', LIBRARY: 'libraries',
  REST_ROOM: 'rest rooms', STAFF_ROOM: 'staff rooms', MULTIPURPOSE_ROOM: 'conference rooms',
  RESTAURANT: 'restaurants', KITCHEN: 'kitchens', SERVICE_ROOM: 'service rooms', SPORTS_HALL: 'sports halls', SHOWERS: 'showers', SALES_AREA: 'sales areas up to 300 m²', LARGE_SALES_AREA: 'sales areas above 300 m²', PLAYROOM: 'playrooms',
  BREAKFAST_ROOM: 'breakfast rooms', BAR: 'bars', PRODUCTION_AREA: 'production areas', WAITING_ROOM: 'waiting and consulting rooms', PASSENGER_AREA: 'passenger areas', SHOP: 'shops', SECURITY_CHECK: 'security checks', PRODUCTION_HALL: 'production halls', BEDROOM: 'bedrooms', COMMON_ROOM: 'common rooms', CARE_ROOM: 'care rooms' }
const rounded = (value: number, digits = 1) => Number(value.toFixed(digits))

/** One group of a zone: `label` starts what the report says of it, and is empty for the only one. */
interface Place { readonly id: string, readonly label: string, readonly use: Use }

/** The field that numbers the rooms of a group. A hotel has one for each of two numbers of stars: the one that is used, which is the one that is not 0 throughout. */
function fieldOfRooms(ledger: ZoneContext['ledger'], records: readonly XmlNode[], { field, otherField }: Use): string {
  if (otherField === undefined) return field
  const numbers = (name: string) => records.map(record => optionalOf(ledger, record, name) ?? 0), [one, other] = [numbers(field), numbers(otherField)]
  if (!other.some(Boolean) || other.every((code, i) => code === one[i])) return field
  if (one.some(Boolean)) refuse('UNSUPPORTED_ELEMENT', `Eclairage/${field} and ${otherField} give different rooms to one group of this hotel. Only one of them can hold (AMB-673).`)
  return otherField
}

/** The rooms of a group, each with its part of the floor and the part of that with daylight (§7.1.3.6). Their lamps are conventional in Th-B (§7.1.3.1). */
function lightingOf(group: XmlNode, context: ZoneContext, { id, label, use }: Place): RoomLightingInput {
  const { ledger, mapped, approximated, origin, permitFromMay2026 } = context
  const collection = ledger.child(group, 'Eclairage_Collection'), records = ledger.children(collection, 'Eclairage')
  if (!records.length) refuse('INVALID_FILE', 'The file has no lighting records for a group (Groupe/Eclairage_Collection). Its light depends on the rooms in them (Annexe III §7.1.3.6).')
  const field = fieldOfRooms(ledger, records, use)
  const locals = records.map((record, i) => {
    const type = use.rooms[choiceOf(ledger, record, field, use.rooms.flatMap((room, code) => room ? [code] : []), 'Eclairage')!]
    if (!type) refuse('UNSUPPORTED_ELEMENT', 'Eclairage/' + field + ' of a lighting record is not one of the rooms ' + use.rooms.flatMap((room, code) => room ? [code] : []).join(', ') + ' of ' + use.said + ' (Annexe III Tableau 78).')
    return { id: id + '-room-' + (i + 1), type, areaRatio: numberOf(ledger, record, 'Rat_local', 'Eclairage'), daylightAccessRatio: numberOf(ledger, record, 'Ratio_ecl_nat', 'Eclairage') }
  })
  checkOrderOfRooms(records, locals.map(({ type }) => type), context)
  // The other fields of a record are the lamps of the project and its choices for other uses.
  ledger.cover(collection)
  for (const { areaRatio, daylightAccessRatio } of locals) {
    if ([areaRatio, daylightAccessRatio].some(share => !(share >= 0 && share <= 1))) refuse('INVALID_FILE', 'A lighting record has a part of the floor (Rat_local) or of the daylight (Ratio_ecl_nat) that is not between 0 and 1.')
  }
  const total = locals.reduce((sum, { areaRatio }) => sum + areaRatio, 0), complete = Math.abs(total - 1) <= Number.EPSILON * locals.length
  if (!(total > 0) || total > 1 + lightShareSlack) refuse('INVALID_FILE', 'The rooms of the lighting records cover ' + rounded(100 * total, 2) + ' % of the floor (the sum of Eclairage/Rat_local). Rooms cannot cover more than all of it (Annexe III §7.1.3.6).')
  const shares = use.rooms.flatMap(type => type ? [type] : []).map(type => ({ type, share: locals.reduce((sum, local) => sum + (local.type === type ? local.areaRatio : 0), 0) })).filter(({ share }) => share > 0)
  mapped.append('OFFICE_ROOMS', label + 'The rooms of the lighting records, by their part of the floor: ' + shares.map(({ type, share }) => kinds[type] + ' ' + rounded(100 * share) + ' %').join(', ') +
    '. Daylight reaches ' + rounded(100 * locals.reduce((sum, local) => sum + local.areaRatio * local.daylightAccessRatio, 0)) + ' % of the floor. Bbio is calculated with conventional lamps and controls, so those of the project do not count (Annexe III §7.1.3.1, p. 481).', locals.length)
  if (!complete) approximated.append('LIGHT_SHARES', label + 'The parts of the floor in the lighting records add up to ' + rounded(100 * total, 6) + ' % and not to 100 %. Each is used as written, so ' +
    (total < 1 ? 'the rest of the floor has no lamps' : 'a little more floor is lit than there is') + '. The method adds up the rooms and does not say what to do with a difference (Annexe III Eq. 787, AMB-362).')
  if (use === uses[3] && shares.some(({ type }) => type === 'MEETING_ROOM')) {
    if (permitFromMay2026) approximated.add('MEETING_ROOM_50_LUX', MEETING_ROOMS_AT_50_LUX)
    else approximated.add('MEETING_ROOM_LIGHT', 'Meeting rooms are lit at 500 lux, as in the editions of Annexe III before 2026. For a permit from 1 May 2026 the text prints 50 lux (Tableau 78), which gives less light and more heating (AMB-363).')
  }
  // Another edition changes the rooms of offices only.
  const edition = use === uses[3] && permitFromMay2026 ? { edition: 'FROM_MAY_2026' as const } : {}
  return complete ? { kind: 'COMPLETE_GROUP_AREA', ...edition, locals } : { kind: 'DECLARED_LOCAL_COLLECTION', ...edition, evidenceRef: origin, locals }
}

/** Bbio takes the flows of the method (§6.2.3.1.3 and Tableau 56-1, p. 334). A file has its own fields for them, which can hold something else (AMB-361). */
function compareFlows(group: XmlNode, area: number, { ledger, mapped, approximated }: ZoneContext, { label, use }: Pick<Place, 'label' | 'use'>) {
  const { qMaxOccupied: occupied, qMinUnoccupied: empty } = getTertiaryConventionalFlows(use.flows, area), written = ['Qv_occ_BBIO', 'Qv_inocc_BBIO'].map(name => optionalOf(ledger, group, name))
  const said = rounded(occupied) + ' m³/h in occupied hours and ' + rounded(empty) + ' m³/h in the others, both blown in and drawn out (Annexe III Eqs. 399, 402, 405 and 408 and Tableau 56-1, p. 334)'
  if ([occupied, empty].every((flow, i) => Math.abs((written[i] ?? NaN) - flow) <= 0.001 * flow)) return mapped.append('OFFICE_AIRFLOW', label + 'The conventional ventilation of Bbio: ' + said + '. The file has the same.')
  approximated.append('OFFICE_AIRFLOW_DIFFERS', label + 'The conventional ventilation of Bbio follows from the useful area: ' + said + '. The file has ' + written.map(flow => flow === undefined ? 'no value' : flow + ' m³/h').join(' and ') +
    ' (Groupe/Qv_occ_BBIO and Qv_inocc_BBIO), which is not used (AMB-361).')
}

function importGroupWithRooms(node: XmlNode, groupId: string, zoneId: string, context: ZoneContext, { label, hZone, use }: { label: string, hZone: number, use: Use }) {
  const { ledger, mapped, origin, id } = context
  const area = numberOf(ledger, node, 'SU', 'Groupe'), volume = numberOf(ledger, node, 'V', 'Groupe')
  if (!(area > 0 && volume > 0)) refuse('UNSUPPORTED_ELEMENT', 'Groupe/SU and Groupe/V must be positive.')
  const q4 = airtightnessOf(node, context, label), inertia = inertiaOf(ledger, node), opening = openingHeightOf(node, context)
  mapped.append('GROUP', label + use.name + ' with a useful area of ' + area + ' m², volume ' + volume + ' m³, daily inertia ' + (inertia.inertiaClass === 0 ? 'entered as Amq/Cmq' : 'class ' + inertia.inertiaClass) +
    ', airtightness Q4Pa-surf ' + Number(q4.toFixed(4)) + ' m³/(h·m²), opening height ' + opening.said + ', zone height ' + hZone + ' m.')
  compareFlows(node, area, context, { label, use })
  // With one group, its area is that of the building.
  const reference = label ? { regulatoryReferenceSurface: { value: area, basis: 'SU', provenance: { source: origin, sourceField: 'Groupe/SU' } } } : {}
  return { q4, cooled: choiceOf(ledger, node, 'Is_Climatise', [0, 1]) === 1, group: { id: groupId, name: use.name, zoneId, area, ...reference, volume, ...inertia, openingStackHeight: opening.height,
    roomLighting: lightingOf(node, context, { id: label ? groupId : id, label, use }) } }
}

/** The one zone of a building without homes with its groups, with the same outline as a zone of homes. Several groups share its air (AMB-470). */
export function importZoneWithRooms(zone: XmlNode, nodes: readonly XmlNode[], usage: UseOfRooms, context: ZoneContext): ImportedZone {
  const { ledger, mapped, approximated, id } = context, zoneId = id + '-zone', several = nodes.length > 1, use = uses[usage]
  const halls = nodes.map(node => choiceOf(ledger, node, 'Is_Hall', [0, 1]) === 1)
  const hZone = numberOf(ledger, zone, 'Hauteur_Zone', 'Zone'), base = optionalOf(ledger, zone, 'Hauteur') ?? 0
  const groups = nodes.map((node, g) => importGroupWithRooms(node, id + '-group' + (several ? '-' + (g + 1) : ''), zoneId, context, { label: several ? 'Group ' + (g + 1) + ': ' : '', hZone, use }))
  if (base !== 0) mapped.add('ZONE_BASE_HEIGHT', 'Height of the zone above ground (Zone/Hauteur ' + base + ' m). It only counts in the choice of the wind pressure, by the height of the middle of the zone (Annexe III Tableau 23, AMB-196). ' + (several
    ? 'It moves no air between the groups, because the indoor pressure is that at the floor of the zone (AMB-170).' : 'For the rest it is a common offset with no effect on a single group.'))
  const crossed = airCrossesInWinter(usage)
  if (choiceOf(ledger, zone, 'Is_Traversant', [0, 1]) === (crossed ? 0 : 1)) approximated.add('WINTER_TRAVERSANCE', `The file says that air ${crossed ? 'does not cross' : 'crosses'} the ${usage === 3 ? 'offices' : 'building'} in winter. The method fixes that it does${crossed ? '' : ' not'} (Annexe III Tableau 22), which is what the declaration carries.`)
  // The only group of a zone passes air to no other, so there the mark changes nothing (AMB-215).
  if (!several && halls[0]) mapped.append('GROUP', 'It is marked as the Hall of its zone (Groupe/Is_Hall 1). A Hall passes air between groups, so with one group this changes nothing (Annexe III §5.5.3.1, AMB-215).')
  const sharedAir = several ? sharedAirOf(groups.map(({ group }, g) => ({ group, isHall: halls[g]! })), zoneId, base, context, '') : undefined
  const compared = notCompared[usage]
  if (compared) approximated.add(...compared)
  if (several && usage === 3) approximated.add('OFFICE_GROUPS_NOT_COMPARED', 'The offices have ' + nodes.length + ' groups that share the air of their zone. No result of offices with several groups has been compared with this calculation yet (AMB-470).', nodes.length)
  return { shab: groups.reduce((sum, { group }) => sum + group.area, 0), groupIds: groups.map(({ group }) => group.id), q4s: groups.map(own => own.q4), crossing: crossed ? 1 : 0, sharedAir,
    zone: {
      id: zoneId, name: use.name, usage, isHeated: true, isCooled: groups.some(({ cooled }) => cooled),
      infiltrationGeometry: { hZone, pressureHeightBand: windBandOf(base, hZone, crossed), winterTraversant: crossed },
      groups: groups.map(({ group }) => group)
    } }
}
