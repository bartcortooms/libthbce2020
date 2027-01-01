// A part of the offices of the specification, in any use that has equipment. For the tests of several groups in one zone.
import { equipment, groupId, office } from './office-of-the-specification.js'

const copy = value => globalThis.structuredClone(value)
const dining = ['RESTAURANT', 'KITCHEN', 'SERVICE_ROOM', 'SERVICE_ROOM'], sports = ['SPORTS_HALL', 'SHOWERS', 'CIRCULATION', 'SERVICE_ROOM'], lodging = ['BEDROOM', 'BEDROOM', 'CIRCULATION', 'SANITARY'], making = ['PRODUCTION_HALL', 'OFFICE', 'CIRCULATION', 'SANITARY'], selling = ['LARGE_SALES_AREA', 'SALES_AREA', 'CIRCULATION', 'SANITARY']
const kinds = { 3: undefined, 4: ['CLASSROOM', 'MEETING_ROOM', 'CIRCULATION', 'SANITARY'], 5: ['CLASSROOM', 'LIBRARY', 'CIRCULATION', 'SANITARY'], 7: ['CLASSROOM', 'LECTURE_HALL', 'CIRCULATION', 'SANITARY'],
  13: dining, 14: dining, 15: dining, 16: dining, 17: selling,
  8: lodging, 9: lodging, 19: ['BEDROOM', 'COMMON_ROOM', 'CIRCULATION', 'SANITARY'], 20: ['BEDROOM', 'CARE_ROOM', 'CIRCULATION', 'SANITARY'],
  10: ['BREAKFAST_ROOM', 'OFFICE', 'CIRCULATION', 'SANITARY'], 11: ['MEETING_ROOM', 'BAR', 'CIRCULATION', 'SANITARY'], 21: ['WAITING_ROOM', 'PRODUCTION_AREA', 'CIRCULATION', 'SANITARY'], 22: ['PASSENGER_AREA', 'SECURITY_CHECK', 'SHOP', 'SANITARY'],
  23: making, 24: making,
  6: ['LIBRARY', 'MEETING_ROOM', 'CIRCULATION', 'SANITARY'], 12: ['PLAYROOM', 'REST_ROOM', 'CIRCULATION', 'SANITARY'], 18: ['SHOWERS', 'SANITARY', 'CIRCULATION', 'SANITARY'], 25: sports, 26: dining, 27: dining, 28: sports }
const surfaces = ['walls', 'roofs', 'floors', 'windows', 'linearThermalBridges']
/** The offices of the specification in this use, `factor` times as large with heaters and a tank `factor` times as large. The fans of a shared unit stay those of the whole. */
export function part(usage, { id = groupId, factor = 1, sharedAs, change = {} } = {}) {
  const { building, bbio, ...rest } = copy(office), [{ groups: [own], ...zone }] = building.zones, { hotWater, ...others } = copy(equipment)
  if (kinds[usage]) own.roomLighting.locals.forEach((room, i) => { room.type = kinds[usage][i]; delete room.lamps.desk; if (room.type === 'BEDROOM' && usage !== 20) delete room.lamps })
  if ([sports, selling, making].includes(kinds[usage])) for (const window of building.envelope.windows) window.lights = 'LARGE_ROOM'
  if ([8, 9, 19].includes(usage)) zone.infiltrationGeometry = { hZone: zone.infiltrationGeometry.hZone, winterTraversant: false }
  const { unit } = others.ventilation, side = ({ terminals, ducts }) => ({ ducts, terminals: terminals.map(one => ({ ...one, flowInUse: factor * one.flowInUse })) })
  others.ventilation.unit = { ...unit, supply: side(unit.supply), extract: side(unit.extract), ...(sharedAs ? { sharedAs } : {}), ...change.unit }
  others.heating.nominalPowerW *= factor
  const tank = { ...hotWater, volumeL: factor * hotWater.volumeL, nominalPowerW: factor * hotWater.nominalPowerW, loss: { status: 'CERTIFIED', wattsPerKelvin: factor }, pipes: { ...hotWater.pipes, lengthM: 20 * factor } }
  const piece = item => ({ ...item, ...(item.groupId ? { groupId: id } : { groupIds: [id] }), ...(item.area ? { area: factor * item.area } : { length: factor * item.length }) })
  return { ...rest, dhFiling: { permitDepositDate: '2026-06-01', category: 1 }, officeEquipment: { ...others, hotWater: tank, ...change.equipment },
    bbio: { ...bbio, initialHumidity: bbio.initialHumidity.map(start => ({ ...start, groupId: id })) },
    building: { ...building, regulatoryReferenceSurface: { ...building.regulatoryReferenceSurface, value: factor * building.regulatoryReferenceSurface.value },
      envelope: { ...building.envelope, ...Object.fromEntries(surfaces.map(name => [name, building.envelope[name].map(piece)])) },
      zones: [{ ...zone, usage, groups: [{ ...own, id, area: factor * own.area, volume: factor * own.volume }] }] } }
}
