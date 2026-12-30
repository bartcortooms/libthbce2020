// The zone of an office building in a study file. Its Bbio follows from its useful area, from the rooms of the lighting records and from the
// conventional air flows, so nothing here speaks of homes. The surfaces and windows are read as for every other building.
import { lightShareSlack, type RoomLightingInput, type OfficeRoomType } from './method/core/lighting/room-lighting.js'
import { getTertiaryConventionalFlows } from './method/core/ventilation/conventional-ventilation-flows.js'
import type { XmlNode } from './rsee-xml.js'
import type { ImportedZone, ZoneContext } from './rsee.js'
import { MEETING_ROOMS_AT_50_LUX } from './room-light.js'
import { airtightnessOf, choiceOf, inertiaOf, numberOf, openingHeightOf, optionalOf, refuse, windBandOf } from './rsee.js'

/** `Locaux_Bureau` of a lighting record, in the order of the office rooms in Annexe III Tableau 78. */
const roomTypes: readonly OfficeRoomType[] = ['OFFICE', 'MEETING_ROOM', 'CIRCULATION', 'SANITARY']
const kinds: Record<OfficeRoomType, string> = { OFFICE: 'offices', MEETING_ROOM: 'meeting rooms', CIRCULATION: 'circulation', SANITARY: 'toilets' }
const rounded = (value: number, digits = 1) => Number(value.toFixed(digits))

/** The rooms of a group, each with its part of the floor and the part of that with daylight (§7.1.3.6). Their lamps are conventional in Th-B (§7.1.3.1). */
function lightingOf(group: XmlNode, { ledger, mapped, approximated, origin, id, permitFromMay2026 }: ZoneContext): RoomLightingInput {
  const collection = ledger.child(group, 'Eclairage_Collection'), records = ledger.children(collection, 'Eclairage')
  if (!records.length) refuse('INVALID_FILE', 'The file has no lighting records for the group of offices (Groupe/Eclairage_Collection). Its light depends on the rooms in them (Annexe III §7.1.3.6).')
  const locals = records.map((record, i) => {
    const type = roomTypes[choiceOf(ledger, record, 'Locaux_Bureau', [0, 1, 2, 3], 'Eclairage')!]
    if (!type) refuse('UNSUPPORTED_ELEMENT', 'Eclairage/Locaux_Bureau of a lighting record is not one of the rooms 0 to 3 of an office (Annexe III Tableau 78).')
    return { id: id + '-room-' + (i + 1), type, areaRatio: numberOf(ledger, record, 'Rat_local', 'Eclairage'), daylightAccessRatio: numberOf(ledger, record, 'Ratio_ecl_nat', 'Eclairage') }
  })
  // The other fields of a record are the lamps of the project and its choices for other uses.
  ledger.cover(collection)
  for (const { areaRatio, daylightAccessRatio } of locals) {
    if ([areaRatio, daylightAccessRatio].some(share => !(share >= 0 && share <= 1))) refuse('INVALID_FILE', 'A lighting record has a part of the floor (Rat_local) or of the daylight (Ratio_ecl_nat) that is not between 0 and 1.')
  }
  const total = locals.reduce((sum, { areaRatio }) => sum + areaRatio, 0), complete = Math.abs(total - 1) <= Number.EPSILON * locals.length
  if (!(total > 0) || total > 1 + lightShareSlack) refuse('INVALID_FILE', 'The rooms of the lighting records cover ' + rounded(100 * total, 2) + ' % of the floor (the sum of Eclairage/Rat_local). Rooms cannot cover more than all of it (Annexe III §7.1.3.6).')
  const shares = roomTypes.map(type => ({ type, share: locals.reduce((sum, local) => sum + (local.type === type ? local.areaRatio : 0), 0) })).filter(({ share }) => share > 0)
  mapped.add('OFFICE_ROOMS', 'The rooms of the lighting records, by their part of the floor: ' + shares.map(({ type, share }) => kinds[type] + ' ' + rounded(100 * share) + ' %').join(', ') +
    '. Daylight reaches ' + rounded(100 * locals.reduce((sum, local) => sum + local.areaRatio * local.daylightAccessRatio, 0)) + ' % of the floor. Bbio is calculated with conventional lamps and controls, so those of the project do not count (Annexe III §7.1.3.1, p. 481).', locals.length)
  if (!complete) approximated.add('LIGHT_SHARES', 'The parts of the floor in the lighting records add up to ' + rounded(100 * total, 6) + ' % and not to 100 %. Each is used as written, so ' +
    (total < 1 ? 'the rest of the floor has no lamps' : 'a little more floor is lit than there is') + '. The method adds up the rooms and does not say what to do with a difference (Annexe III Eq. 787, AMB-362).')
  if (shares.some(({ type }) => type === 'MEETING_ROOM')) {
    if (permitFromMay2026) approximated.add('MEETING_ROOM_50_LUX', MEETING_ROOMS_AT_50_LUX)
    else approximated.add('MEETING_ROOM_LIGHT', 'Meeting rooms are lit at 500 lux, as in the editions of Annexe III before 2026. For a permit from 1 May 2026 the text prints 50 lux (Tableau 78), which gives less light and more heating (AMB-363).')
  }
  const edition = permitFromMay2026 ? { edition: 'FROM_MAY_2026' as const } : {}
  return complete ? { kind: 'COMPLETE_GROUP_AREA', ...edition, locals } : { kind: 'DECLARED_LOCAL_COLLECTION', ...edition, evidenceRef: origin, locals }
}

/** Bbio takes the flows of the method (§6.2.3.1.3 and Tableau 56-1, p. 334). A file has its own fields for them, which can hold something else (AMB-361). */
function compareFlows(group: XmlNode, area: number, { ledger, mapped, approximated }: ZoneContext) {
  const { qMaxOccupied: occupied, qMinUnoccupied: empty } = getTertiaryConventionalFlows('office', area), written = ['Qv_occ_BBIO', 'Qv_inocc_BBIO'].map(name => optionalOf(ledger, group, name))
  const said = rounded(occupied) + ' m³/h in occupied hours and ' + rounded(empty) + ' m³/h in the others, both blown in and drawn out (Annexe III Eqs. 399, 402, 405 and 408 and Tableau 56-1, p. 334)'
  if ([occupied, empty].every((flow, i) => Math.abs((written[i] ?? NaN) - flow) <= 0.001 * flow)) return mapped.add('OFFICE_AIRFLOW', 'The conventional ventilation of Bbio: ' + said + '. The file has the same.')
  approximated.add('OFFICE_AIRFLOW_DIFFERS', 'The conventional ventilation of Bbio follows from the useful area: ' + said + '. The file has ' + written.map(flow => flow === undefined ? 'no value' : flow + ' m³/h').join(' and ') +
    ' (Groupe/Qv_occ_BBIO and Qv_inocc_BBIO), which is not used (AMB-361).')
}

/** The one zone and the one group of an office building, with the same outline as a zone of homes. */
export function importOfficeZone(zone: XmlNode, group: XmlNode, context: ZoneContext): ImportedZone {
  const { ledger, mapped, approximated, id } = context, zoneId = id + '-zone', groupId = id + '-group'
  const area = numberOf(ledger, group, 'SU', 'Groupe'), volume = numberOf(ledger, group, 'V', 'Groupe')
  if (!(area > 0 && volume > 0)) refuse('UNSUPPORTED_ELEMENT', 'Groupe/SU and Groupe/V must be positive.')
  const hZone = numberOf(ledger, zone, 'Hauteur_Zone', 'Zone'), base = optionalOf(ledger, zone, 'Hauteur') ?? 0
  const q4 = airtightnessOf(group, context, ''), inertia = inertiaOf(ledger, group), opening = openingHeightOf(group, context)
  mapped.add('GROUP', 'Offices with a useful area of ' + area + ' m², volume ' + volume + ' m³, daily inertia ' + (inertia.inertiaClass === 0 ? 'entered as Amq/Cmq' : 'class ' + inertia.inertiaClass) +
    ', airtightness Q4Pa-surf ' + Number(q4.toFixed(4)) + ' m³/(h·m²), opening height ' + opening.said + ', zone height ' + hZone + ' m.')
  if (base !== 0) mapped.add('ZONE_BASE_HEIGHT', 'Height of the zone above ground (Zone/Hauteur ' + base + ' m). It only counts in the choice of the wind pressure, by the height of the middle of the zone (Annexe III Tableau 23, AMB-196). ' +
    'For the rest it is a common offset with no effect on a single group.')
  if (choiceOf(ledger, zone, 'Is_Traversant', [0, 1]) === 0) approximated.add('WINTER_TRAVERSANCE', 'The file says that air does not cross the offices in winter. The method fixes that it does (Annexe III Tableau 22), which is what the declaration carries.')
  compareFlows(group, area, context)
  return { shab: area, groupIds: [groupId], q4s: [q4], crossing: 1, sharedAir: undefined,
    zone: {
      id: zoneId, name: 'Offices', usage: 3, isHeated: true, isCooled: choiceOf(ledger, group, 'Is_Climatise', [0, 1]) === 1,
      infiltrationGeometry: { hZone, pressureHeightBand: windBandOf(base, hZone, true), winterTraversant: true },
      groups: [{ id: groupId, name: 'Offices', zoneId, area, volume, ...inertia, openingStackHeight: opening.height, roomLighting: lightingOf(group, context) }]
    } }
}
