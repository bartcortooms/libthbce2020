// Floors, roofs and the outlines of rooms.
import { contains, degrees, flat, least, most, outlinesOf, signedArea, total, turnOf } from './geometry.js'
import { nearestLevel, type Level } from './levels.js'
import { axesOf, steepness, type Hole, type Model, type Space, type Surface } from './model.js'
import type { Notes } from './notes.js'
import type { GbxmlFloor, GbxmlRoof, GbxmlRoom, XY } from './types.js'

// ---- Floors
/**
 * The room on a floor and the one under it. The schema gives the direction by the order of the two rooms, but files that we saw
 * turn it round. So the room whose middle is higher is the upper one.
 */
function sidesOf({ rooms, low, high, beyond }: Surface, spaces: Model['spaces']): { room?: string; roomBelow?: string } {
  const [one, other] = rooms.map(id => spaces.get(id)!), z = (low + high) / 2, middle = (space: Space) => (space.low + space.high) / 2
  if (!one) return {}
  if (!other || beyond !== 'space') return { room: one.id }
  const [upper, lower] = middle(one) - z >= middle(other) - z ? [one, other] : [other, one]
  return { room: upper.id, roomBelow: lower.id }
}
export function floorsOf({ surfaces, spaces }: Model, levels: readonly Level[], notes: Notes): GbxmlFloor[][] {
  const out = levels.map(() => new Map<string, GbxmlFloor>())
  for (const surface of surfaces) {
    if (surface.role !== 'floor') continue
    const { beyond: below, areaM2, points, construction } = surface, elevation = (surface.low + surface.high) / 2, i = nearestLevel(levels, elevation)
    const sides = sidesOf(surface, spaces), key = [below, sides.room, sides.roomBelow, Math.round(elevation * 50), construction].join('\n'), found = out[i]!.get(key)
    if (found) {
      found.areaM2 += areaM2
      found.outlines.push(flat(points))
    } else out[i]!.set(key, { below, elevation, areaM2, ...sides, outlines: [flat(points)], ...(construction ? { construction } : {}) })
    if (below === 'unknown') notes.add('doubt', 'SAME_ROOM_ON_BOTH_SIDES', { level: levels[i]!.label, areaM2, name: surface.type })
    // Open air or a crawl space: the schema has one word for both.
    if (below === 'outdoors') notes.add('doubt', 'FLOOR_OVER_AIR', { level: levels[i]!.label, areaM2 })
  }
  return out.map(floors => [...floors.values()])
}

// ---- Rooms
/** How much of one shape lies in another, by a grid of points over both. */
function overlap(own: readonly XY[], floors: readonly (readonly XY[])[]) {
  const every = [...own, ...floors.flat()], [xs, ys] = [every.map(([x]) => x), every.map(([, y]) => y)], steps = 40
  const [x0, y0, x1, y1] = [least(xs), least(ys), most(xs), most(ys)]
  let [inOwn, inFloors, both] = [0, 0, 0]
  for (let i = 0; i < steps * steps; i++) {
    const p: XY = [x0 + ((i % steps + 0.5) / steps) * (x1 - x0), y0 + ((Math.floor(i / steps) + 0.5) / steps) * (y1 - y0)]
    const a = contains(own, p), b = floors.some(floor => contains(floor, p))
    inOwn += Number(a)
    inFloors += Number(b)
    both += Number(a && b)
  }
  return { ofOwn: both / (inOwn || 1), ofFloors: both / (inFloors || 1) }
}
/**
 * The outline of a room is its own when it lies on its floors. Programs also write a square of the right area somewhere near.
 * Floors reach under the walls, so a small room covers a good deal less than its floors. The two limits are ours.
 */
function outlineOfRoom(space: Space, floors: readonly GbxmlFloor[], label: string, notes: Notes): Pick<GbxmlRoom, 'points' | 'more' | 'outline'> {
  const own = flat(space.drawn), under = floors.filter(({ room }) => room === space.id).flatMap(({ outlines }) => outlines), name = space.name || space.id
  if (own.length > 2 && Math.abs(signedArea(own)) > 0.01) {
    const { ofOwn, ofFloors } = under.length ? overlap(own, under) : { ofOwn: 1, ofFloors: 1 }
    if (ofOwn >= 0.8 && ofFloors >= 0.5) return { points: signedArea(own) < 0 ? own.reverse() : own, outline: 'room' }
  }
  const [points, ...more] = outlinesOf(under)
  if (!points) {
    notes.add('doubt', 'ROOM_WITHOUT_OUTLINE', { level: label, name, ...(space.areaM2 === undefined ? {} : { areaM2: space.areaM2 }) })
    return { points: [], outline: 'none' }
  }
  notes.add('joined', 'ROOMS_FROM_FLOORS', { level: label, name, areaM2: drawnM2({ points, more }) })
  return { points, ...(more.length ? { more } : {}), outline: 'floors' }
}
const drawnM2 = ({ points, more = [] }: Pick<GbxmlRoom, 'points' | 'more'>) => total([points, ...more].map(signedArea))
export function roomsOf(level: Level, floors: readonly GbxmlFloor[], next: number, notes: Notes): GbxmlRoom[] {
  return level.spaces.map(space => {
    const { id, name, areaM2, volumeM3, condition, low, high } = space, shape = outlineOfRoom(space, floors, level.label, notes), drawn = drawnM2(shape), known = name || id
    if (areaM2 !== undefined && shape.points.length && Math.abs(drawn - areaM2) > Math.max(0.2, areaM2 * 0.03))
      notes.add('doubt', 'ROOM_AREA_DIFFERS', { level: level.label, name: known, areaM2: Math.abs(drawn - areaM2) })
    if (high > next + 1) notes.add('doubt', 'ROOM_THROUGH_LEVELS', { level: level.label, name: known, metres: high - next })
    if (condition) notes.add('doubt', 'CONDITION_NOT_CHECKED', { name: condition })
    return {
      id, name, ...shape, ...(areaM2 === undefined ? {} : { areaM2 }), ...(volumeM3 === undefined ? {} : { volumeM3 }),
      ...(Number.isFinite(low) ? { bottom: low - level.elevation, top: high - level.elevation } : {}), ...(condition ? { condition } : {})
    }
  })
}

// ---- Roofs
/** Surfaces are in one plane when they turn less than a degree from each other and lie within a decimetre. */
const [sameTurn, samePlaneM] = [Math.cos(Math.PI / 180), 0.1]
const flatTo = 1

function skylightOf({ points, kind, type, words, areaM2 }: Hole, surface: Surface): GbxmlRoof['openings'][number] {
  const { right, up } = axesOf(surface) ?? { right: [1, 0] as XY, up: [0, 1, 0] as const }
  const size = (values: number[]) => most(values) - least(values)
  return { kind, type, w: size(points.map(p => p[0] * right[0] + p[1] * right[1])), h: size(points.map(p => p[0] * up[0] + p[1] * up[1] + p[2] * up[2])), areaM2, words }
}
export function roofsOf({ surfaces }: Model, azimuth: number, notes: Notes): GbxmlRoof[] {
  const planes: Surface[][] = []
  for (const surface of surfaces.filter(({ role }) => role === 'roof').sort((a, b) => b.areaM2 - a.areaM2)) {
    const plane = planes.find(([first]) => {
      const { normal: n, points: [p], beyond } = first!, m = surface.normal, turn = n[0] * m[0] + n[1] * m[1] + n[2] * m[2]
      return beyond === surface.beyond && Math.abs(turn) >= sameTurn && surface.points.every(q => Math.abs((q[0] - p![0]) * n[0] + (q[1] - p![1]) * n[1] + (q[2] - p![2]) * n[2]) <= samePlaneM)
    })
    if (plane) plane.push(surface)
    else planes.push([surface])
    if (surface.beyond === 'unknown') notes.add('doubt', 'SAME_ROOM_ON_BOTH_SIDES', { areaM2: surface.areaM2, name: surface.type })
  }
  const joined = planes.filter(({ length }) => length > 1)
  if (joined.length) notes.add('joined', 'ROOFS_JOINED', { count: joined.length, areaM2: total(joined.flat().map(({ areaM2 }) => areaM2)) })
  return planes.map(plane => {
    const [first] = plane as [Surface], tilt = steepness(first), [x, y, z] = first.normal, up = z < 0 ? -1 : 1
    return {
      tilt, ...(tilt > flatTo ? { bearing: turnOf(degrees(Math.atan2(x * up, y * up)) + azimuth) } : {}),
      areaM2: total(plane.map(({ areaM2 }) => areaM2)), low: least(plane.map(({ low }) => low)), high: most(plane.map(({ high }) => high)),
      beyond: first.beyond, rooms: [...new Set(plane.flatMap(({ rooms }) => rooms))], outlines: plane.map(({ points }) => points),
      openings: plane.flatMap(surface => surface.holes.map(hole => skylightOf(hole, surface))), ...(first.construction ? { construction: first.construction } : {})
    }
  })
}
