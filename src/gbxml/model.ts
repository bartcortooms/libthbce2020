// The surfaces, rooms and levels of the file, each with what it is. The roles of the types are those of the schema; what is done
// with a type that its surroundings contradict is our own choice.
import type { XmlNode } from '../xml.js'
import { all, limits, nameOf, numeral, one, Points, Refusal, words, type Units } from './file.js'
import { degrees, dot, least, most, planeOf, total, type Plane } from './geometry.js'
import type { Notes } from './notes.js'
import type { Beyond, OpeningKind, XY, XYZ } from './types.js'

export interface Hole { points: XYZ[]; kind: OpeningKind; type: string; words: string; windowType?: string; areaM2: number }
export type Role = 'wall' | 'floor' | 'roof' | 'shade' | 'air' | 'unused'
export interface Surface extends Plane {
  points: XYZ[]
  type: string
  role: Role
  beyond: Beyond
  /** The rooms that it bounds, by id, each once. */
  rooms: string[]
  low: number
  high: number
  name: string
  construction?: string
  holes: Hole[]
}
export interface Space {
  id: string
  name: string
  storey?: string
  condition?: string
  areaM2?: number
  volumeM3?: number
  drawn: XYZ[]
  /** From the lowest to the highest point of its surfaces. NaN without any. */
  low: number
  high: number
}
export interface Storey { id: string | undefined; name: string; elevation: number }
export interface Model { surfaces: Surface[]; spaces: Map<string, Space>; storeys: Storey[] }

/** The schema has a wall from 60° on, and a roof or a floor below that. Half a degree for rounded coordinates is ours. */
const wallFrom = 59.5
/** The angle between a surface and the horizontal. */
export const steepness = ({ normal }: Plane) => degrees(Math.acos(Math.min(1, Math.abs(normal[2]))))

const under: ReadonlyMap<string, Beyond> = new Map([['SlabOnGrade', 'ground'], ['UndergroundSlab', 'ground'], ['RaisedFloor', 'outdoors'], ['ExposedFloor', 'outdoors']])
function roleOf(type: string, plane: Plane, rooms: number, repeated: boolean): { role: Role; beyond: Beyond } {
  const between: Beyond = rooms > 1 && !repeated ? 'space' : 'unknown'
  switch (type) {
    case 'ExteriorWall':
      if (steepness(plane) >= wallFrom) return { role: 'wall', beyond: 'outdoors' }
      return { role: plane.normal[2] > 0 ? 'roof' : 'unused', beyond: 'outdoors' }
    case 'UndergroundWall': return { role: steepness(plane) >= wallFrom ? 'wall' : 'unused', beyond: 'ground' }
    case 'InteriorWall': return { role: steepness(plane) >= wallFrom ? 'wall' : 'unused', beyond: between }
    case 'Roof': return { role: 'roof', beyond: 'outdoors' }
    case 'UndergroundCeiling': return { role: 'roof', beyond: 'ground' }
    // Between two rooms it is the floor of the upper one. Otherwise the file does not say what is above.
    case 'Ceiling': return { role: between === 'space' ? 'floor' : 'roof', beyond: between }
    case 'InteriorFloor': return { role: 'floor', beyond: between }
    case 'Shade': return { role: 'shade', beyond: 'outdoors' }
    case 'Air': return { role: 'air', beyond: 'space' }
    default: return { role: under.has(type) ? 'floor' : 'unused', beyond: under.get(type) ?? 'unknown' }
  }
}

const some = <T>(key: string, value: T | undefined): Record<string, T> => value === undefined || value === '' ? {} : { [key]: value }
/** A type that is not in the schema is no door or window that we know: a hole. */
const kindOf = (type: string): OpeningKind => /^(Fixed|Operable)(Window|Skylight)$/.test(type) ? 'window' : /^(Non)?SlidingDoor$/.test(type) ? 'door' : 'hole'
/** An opening may lie this far from the plane of its surface: windows are drawn in the depth of a wall. */
const offPlaneM = 0.5

/** The direction to the right seen from outside, and the one up along the surface. Nothing for a flat one. */
export function axesOf({ normal: [x, y, z] }: Plane): { right: XY; up: XYZ } | undefined {
  const long = Math.hypot(x, y)
  return long < 0.02 ? undefined : { right: [-y / long, x / long], up: [(-z * x) / long, (-z * y) / long, long] }
}
/** An opening measured from the lower left corner of its surface, seen from outside, as `coordinatesAbsolute="false"` has it. */
function fromCorner(node: XmlNode, surface: { points: XYZ[] } & Plane, points: Points): XYZ[] {
  const box = one(node, 'RectangularGeometry'), axes = axesOf(surface), [x, y] = all(one(box, 'CartesianPoint'), 'Coordinate'), [w, h] = [one(box, 'Width'), one(box, 'Height')]
  if (!axes || !x || !y || !w || !h) return []
  const { right, up } = axes, [along, high] = [least(surface.points.map(([a, b]) => dot([a, b], right))), least(surface.points.map(p => up[0] * p[0] + up[1] * p[1] + up[2] * p[2]))]
  const [left, bottom, wide, tall] = [x, y, w, h].map(value => points.length(value, box)) as [number, number, number, number]
  // The point of the plane with these two measures: the plane has a third one, along its normal.
  const [n, [p]] = [surface.normal, surface.points], off = n[0] * p![0] + n[1] * p![1] + n[2] * p![2]
  return ([[0, 0], [wide, 0], [wide, tall], [0, tall]] as XY[]).map(([a, b]) => {
    const [s, t] = [along + left + a, high + bottom + b]
    return [s * right[0] + t * up[0] + off * n[0], s * right[1] + t * up[1] + off * n[1], t * up[2] + off * n[2]]
  })
}
function holeOf(node: XmlNode, surface: { points: XYZ[] } & Plane, points: Points, notes: Notes): Hole | undefined {
  const type = words(node.attributes.openingType), own = points.planar(node), [p] = surface.points, { normal: n } = surface
  const off = most(own.map(q => Math.abs((q[0] - p![0]) * n[0] + (q[1] - p![1]) * n[1] + (q[2] - p![2]) * n[2])))
  const local = node.attributes.coordinatesAbsolute === 'false' || (own.length > 2 && off > offPlaneM), found = local ? fromCorner(node, surface, points) : own
  const { areaM2 } = planeOf(found)
  if (areaM2 < 1e-3) return void notes.add('left-out', local ? 'OPENINGS_OFF_WALL' : 'OPENINGS_BROKEN', { name: nameOf(node), ...(local && Number.isFinite(off) ? { metres: off } : {}) })
  const said = [nameOf(node), words(one(node, 'CADObjectId')?.text)].filter(Boolean).join(' ')
  return { points: found, kind: kindOf(type), type, words: said, areaM2, ...some('windowType', node.attributes.windowTypeIdRef) }
}

function surfaceOf(node: XmlNode, spaces: ReadonlyMap<string, Space>, points: Points, notes: Notes): Surface | undefined {
  const outline = points.planar(node), plane = planeOf(outline), type = words(node.attributes.surfaceType), name = nameOf(node)
  if (plane.areaM2 < 1e-4) return void notes.add('left-out', 'SURFACES_BROKEN', { name })
  const said = all(node, 'AdjacentSpaceId').map(({ attributes }) => attributes.spaceIdRef ?? '').filter(id => spaces.has(id)), rooms = [...new Set(said)]
  const { role, beyond } = roleOf(type, plane, said.length, rooms.length < said.length), zs = outline.map(([, , z]) => z)
  const { areaM2 } = plane
  if (role === 'unused') notes.add('left-out', 'SURFACES_UNUSED', { areaM2, name: type })
  if (role === 'air') notes.add('left-out', 'AIR_SURFACES', { areaM2 })
  if (role === 'roof' && type === 'ExteriorWall') notes.add('doubt', 'WALL_IS_ROOF', { areaM2 })
  if (rooms.length > 1 && (beyond === 'outdoors' || beyond === 'ground') && role !== 'shade') notes.add('doubt', 'TYPE_AGAINST_ROOMS', { areaM2, name: type })
  const inside = all(node, 'Opening'), kept = role === 'wall' || role === 'roof'
  if (inside.length && role === 'floor') notes.add('left-out', 'OPENINGS_IN_FLOORS', { count: inside.length })
  const holes = kept ? inside.flatMap(opening => holeOf(opening, { ...plane, points: outline }, points, notes) ?? []) : []
  return { ...plane, points: outline, type, role, beyond, rooms, low: least(zs), high: most(zs), name, holes, ...some('construction', node.attributes.constructionIdRef) }
}

/** A measure that the reader does not need. One that is no number is left out, with a note. */
export function measured(node: XmlNode | undefined, size: number, notes: Notes, name: string): number | undefined {
  if (!node) return undefined
  const value = numeral(node.text) * size
  if (Number.isFinite(value)) return value
  return void notes.add('doubt', 'VALUE_UNREADABLE', { name })
}
function spaceOf(node: XmlNode, id: string, units: Units, points: Points, notes: Notes): Space {
  const [area, volume] = [one(node, 'Area'), one(node, 'Volume')], { buildingStoreyIdRef: storey, conditionType } = node.attributes
  return {
    id, name: nameOf(node), drawn: points.planar(node), low: NaN, high: NaN,
    ...some('storey', storey), ...some('condition', words(conditionType)),
    ...some('areaM2', measured(area, units('area', area), notes, 'Area')), ...some('volumeM3', measured(volume, units('volume', volume), notes, 'Volume'))
  }
}
const atMost = (what: string, count: number, limit: number) => { if (count > limit) throw new Refusal('TOO_MANY', { what, count, limit }) }

export function modelOf(root: XmlNode, units: Units, notes: Notes): Model {
  const campuses = all(root, 'Campus'), buildings = campuses.flatMap(campus => all(campus, 'Building')), nodes = campuses.flatMap(campus => all(campus, 'Surface'))
  const rooms = buildings.flatMap(building => all(building, 'Space')), points = new Points(units)
  if (buildings.length > 1) notes.add('doubt', 'SEVERAL_BUILDINGS', { count: buildings.length })
  atMost('surfaces', nodes.length, limits.surfaces)
  atMost('spaces', rooms.length, limits.spaces)
  atMost('openings', total(nodes.map(node => all(node, 'Opening').length)), limits.openings)
  const spaces = new Map(rooms.map((node, i) => { const id = node.attributes.id ?? '#' + i; return [id, spaceOf(node, id, units, points, notes)] as const }))
  const surfaces = nodes.flatMap(node => surfaceOf(node, spaces, points, notes) ?? [])
  for (const { rooms: ids, low, high } of surfaces) for (const id of ids) {
    const space = spaces.get(id)!
    space.low = Math.min(low, Number.isNaN(space.low) ? low : space.low)
    space.high = Math.max(high, Number.isNaN(space.high) ? high : space.high)
  }
  const storeys = buildings.flatMap(building => all(building, 'BuildingStorey')).map(node => ({ id: node.attributes.id, name: nameOf(node), elevation: points.length(one(node, 'Level')) }))
  return { surfaces, spaces, storeys }
}
