// AMB-144 to AMB-146. Rooms of the top level that are open up to the slopes, beside rooms under an unheated attic, or over the whole
// level (a heated gable). Both lie under one roof of one pitch, whose slopes begin at the ceiling of the level on the inside of the
// eaves walls. Lengths and areas lie between interior faces (Annexe IV §1.3.5).
import type { HouseShape, ShapedHouse, ShapePoint, ShapeRoof, ShapeRoofWindow } from './any-shape.js'
import type { StudyDeclaration } from './house.js'
import { HouseInputError, invalid, requireKeys } from './input.js'
import { selectAtticBFactor } from './method/core/building/attic-b-factor.js'
import { annexAzimuthToOrientation } from './method/core/solar/orientation-conventions.js'
import { shared, type Span } from './shape-neighbour.js'
import { claim, sheltered, tableOf } from './shape-space.js'
import { insideCornersIn } from './shape-outline.js'
import type { LevelPlan, PlanPoint } from './shape-step.js'

/** AMB-144. A part of the top level without a ceiling: its rooms go up to the slopes. The rest keeps the attic. */
export interface ShapeOpenSlopes {
  /**
   * The four corners of a rectangle, in the coordinates of the outline. It goes from one eaves wall to the other, up to their outer
   * faces. At a gable it ends on the outer face too. Where the attic begins it ends at the wall between the two.
   */
  outline: ShapePoint[]
  /** Of the roof above it. It follows the wing of an L, and the attic of a rectangle has the same ridge. */
  ridgeAlong: 'x' | 'y'
  windows?: ShapeRoofWindow[]
}
/** What an open part gives, for a drawing and for a check. */
export interface OpenSlopesSurfaces {
  /** Interior area below the slopes, and the volume above the height of the ceiling beside it. */
  floorM2: number
  addedVolumeM3: number
  /** Both slopes with their windows. */
  slopesM2: number
  ridgeM: number
  /** From the eaves to the ridge, up the slope. */
  rakeM: number
  /** The width between the eaves walls. */
  spanM: number
  /** The sides that carry a gable of the open part, up to its ridge. */
  gableSideIds: string[]
  /** One attic, or one on each side of an open part in the middle. None when the part covers the whole level. */
  attics: {
    ceilingM2: number
    /** Its slopes and free gables. */
    outerM2: number
    /** The triangle between it and the open rooms, above the ceiling. */
    wallM2: number
    /** The foot of that wall, between its two ends on the inside of the eaves walls and before any rotation. */
    wallFrom: ShapePoint
    wallTo: ShapePoint
  }[]
}

/** The slopes over heated rooms, over a part of the top level or all of it. */
export interface Slopes {
  ridgeAlong: 'x' | 'y'
  pitchDegrees: number
  /** The roof windows, and where the shape declares them. */
  windows: ShapeRoofWindow[] | undefined
  windowsPath: string
  span: number
  rise: number
  ridgeM: number
  rakeM: number
  floorM2: number
  whole: boolean
  /** The sides that are a gable of these rooms. */
  gables: string[]
  /** The sides below the slopes, with the stretch that has these rooms behind it. */
  eaves: (Span & { sideId: string, facing: 'S' | 'N' | 'E' | 'W' })[]
  attics: (OpenSlopesSurfaces['attics'][number] & { facing: ShapePoint })[]
}
/** The top level: its plan, and the interior length of each side. */
export interface TopLevel { plan: LevelPlan, sideIds: readonly string[], lengths: readonly number[], areaM2: number, wallM: number }

type Axis = 'x' | 'y'
type Attic = Extract<ShapeRoof, { kind: 'UNHEATED_ATTIC' }>
type Rectangle = Record<Axis, Span>
const path = 'shape.roof.openSlopes', hair = 1e-6, radians = Math.PI / 180
const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0)
const refuse = (at: string, message: string): never => { throw new HouseInputError([{ code: 'UNSUPPORTED_TOPOLOGY', path: at, message }]) }
const near = (a: number, b: number) => Math.abs(a - b) < hair
const other = (axis: Axis): Axis => axis === 'x' ? 'y' : 'x'
const at = (point: PlanPoint, axis: Axis) => axis === 'x' ? point.xM : point.yM
const point = (axis: Axis, along: number, across: number): ShapePoint => axis === 'x' ? { xM: along, yM: across } : { xM: across, yM: along }
const boundsOf = (points: readonly PlanPoint[]): Rectangle => {
  const range = (axis: Axis) => ({ start: Math.min(...points.map(one => at(one, axis))), end: Math.max(...points.map(one => at(one, axis))) })
  return { x: range('x'), y: range('y') }
}
const next = (points: readonly PlanPoint[], i: number) => points[(i + 1) % points.length]!
const runsAlong = (points: readonly PlanPoint[], i: number, axis: Axis) => at(points[i]!, other(axis)) === at(next(points, i), other(axis))

/** What the open part says of itself, without the measures of the house. */
export function checkOpenSlopes({ openSlopes }: Attic) {
  if (openSlopes === undefined) return
  requireKeys(openSlopes, ['outline', 'ridgeAlong', 'windows'], path)
  if (openSlopes.ridgeAlong !== 'x' && openSlopes.ridgeAlong !== 'y') invalid(path + '.ridgeAlong', 'Choose x or y.')
  const { outline } = openSlopes
  const finite = Array.isArray(outline) && outline.every(corner => Number.isFinite(corner?.xM) && Number.isFinite(corner?.yM))
  if (!finite || outline.length !== 4) return refuse(path + '.outline', 'Declare the four corners of one rectangle, in the coordinates of the outline.')
  const { x, y } = boundsOf(outline), corners = [[x.start, y.start], [x.end, y.start], [x.end, y.end], [x.start, y.end]]
  if (!corners.every(([xM, yM]) => outline.some(corner => corner.xM === xM && corner.yM === yM)) || x.end - x.start < hair || y.end - y.start < hair) {
    refuse(path + '.outline', 'The open part is one rectangle with sides along x and y.')
  }
}

/** AMB-145. The part of the house under one straight ridge: a rectangle, or a wing of an L up to the inside corner. */
interface Wing {
  /** Between interior faces. */
  inside: Rectangle
  /** The gable at its low and at its high end along the ridge. None where the other wing begins. */
  ends: [number | undefined, number | undefined]
  /** The triangle of the free end of the other wing, by its width. */
  elsewhereM: number
}
function wingOf({ plan: { exterior, interior }, lengths }: TopLevel, ridge: Axis): Wing {
  const inside = boundsOf(interior), across = exterior.map((_, i) => i).filter(i => !runsAlong(exterior, i, ridge))
  const place = (i: number) => at(interior[i]!, ridge), low = Math.min(...across.map(place)), high = Math.max(...across.map(place))
  if (exterior.length === 4) return { inside, ends: [across.find(i => near(place(i), low)), across.find(i => near(place(i), high))], elsewhereM: 0 }
  // The two sides from the inside corner run to the free ends of the wings. One of these ends lies across this ridge.
  const corner = insideCornersIn(exterior)[0]!
  const free = [(corner - 2 + exterior.length) % exterior.length, (corner + 1) % exterior.length]
  const mine = free.find(i => !runsAlong(exterior, i, ridge))!, its = free.find(i => i !== mine)!
  const width = boundsOf([interior[mine]!, next(interior, mine)])[other(ridge)], turn = at(interior[corner]!, ridge), end = place(mine)
  const along = { start: Math.min(turn, end), end: Math.max(turn, end) }
  return { inside: { [ridge]: along, [other(ridge)]: width } as Rectangle, ends: end < turn ? [mine, undefined] : [undefined, mine], elsewhereM: lengths[its]! }
}

/** Where the open rooms begin and end along the ridge, and at which gables. */
function reachOf({ outline, ridgeAlong: ridge }: ShapeOpenSlopes, { inside, ends }: Wing, wallM: number): Span & { gables: number[] } {
  const part = boundsOf(outline), across = other(ridge), wing = inside[ridge], width = inside[across]
  if (!near(part[across].start, width.start - wallM) || !near(part[across].end, width.end + wallM)) {
    refuse(path + '.outline', 'The open part goes from the outer face of one eaves wall to that of the other, across its ridge. In an L it lies in one wing, with the ridge along that wing.')
  }
  const gables: number[] = [], [low, high] = ends
  let { start, end } = part[ridge]
  if (low !== undefined && near(start, wing.start - wallM)) { start = wing.start; gables.push(low) }
  if (high !== undefined && near(end, wing.end + wallM)) { end = wing.end; gables.push(high) }
  if (start < wing.start - hair || end > wing.end + hair) {
    refuse(path + '.outline', ends.includes(undefined)
      ? 'The open part stays in its wing: past the inside corner the roof of the other wing meets its slope, and that is not calculated.'
      : 'The open part ends at the outer face of a gable, or inside the rooms at the wall that begins the attic.')
  }
  const leaves = (lengthM: number, gable: number | undefined) => gable !== undefined && !gables.includes(gable) && lengthM < hair
  if (end - start < hair || leaves(start - wing.start, low) || leaves(wing.end - end, high)) invalid(path + '.outline', 'The open part and the attic beside it both need rooms below them.')
  return { start, end, gables }
}

/** The attic that is left on each side of the open part, with the triangle of wall between them. */
function atticsOf({ start, end, gables }: ReturnType<typeof reachOf>, wing: Wing, ridge: Axis, top: TopLevel, span: number, rise: number, pitch: number): Slopes['attics'] {
  const { inside, ends: [low, high], elsewhereM } = wing, reach = inside[ridge], width = inside[other(ridge)], openM2 = (end - start) * span
  const triangle = (widthM: number) => widthM * widthM / 4 * Math.tan(pitch)
  const attic = (cut: number, outward: 1 | -1, gable: number | undefined, beyondM: number, oppositeM2: number) => {
    // Where the wing meets the other one, the attic goes on over the rest of the house.
    const ceilingM2 = gable === undefined ? top.areaM2 - openM2 - oppositeM2 : beyondM * span
    return { ceilingM2, outerM2: ceilingM2 / Math.cos(pitch) + triangle(gable === undefined ? elsewhereM : span), wallM2: span * rise / 2,
      wallFrom: point(ridge, cut, width.start), wallTo: point(ridge, cut, width.end), facing: point(ridge, outward, 0) }
  }
  const before = start - reach.start, after = reach.end - end
  return [
    ...(low === undefined || !gables.includes(low) ? [attic(start, -1, low, before, after * span)] : []),
    ...(high === undefined || !gables.includes(high) ? [attic(end, 1, high, after, before * span)] : [])
  ]
}

/** The stretches of the eaves walls below the slopes, along their exterior sides. */
function eavesOf({ plan: { exterior, interior }, sideIds }: TopLevel, reach: Span, width: Span, ridge: Axis): Slopes['eaves'] {
  return exterior.flatMap((from, i) => {
    const to = next(exterior, i), across = at(interior[i]!, other(ridge))
    if (!runsAlong(exterior, i, ridge) || !near(across, width.start) && !near(across, width.end)) return []
    const way = Math.sign(at(to, ridge) - at(from, ridge)), places = [reach.start, reach.end].map(place => (place - at(from, ridge)) * way)
    const span = { start: Math.min(...places), end: Math.max(...places) }
    // Counterclockwise, the outside is on the right.
    const facing = ridge === 'x' ? way > 0 ? 'S' : 'N' : way > 0 ? 'E' : 'W'
    return shared(span, { start: 0, end: Math.abs(at(to, ridge) - at(from, ridge)) }) > hair ? [{ sideId: sideIds[i]!, ...span, facing }] : []
  })
}

/** The slopes over heated rooms of the top level: a heated gable, the open part beside an attic, or none. */
export function slopesOf(roof: ShapeRoof, top: TopLevel): Slopes | undefined {
  const open = roof.kind === 'UNHEATED_ATTIC' ? roof.openSlopes : undefined
  if (roof.kind === 'FLAT' || roof.kind === 'UNHEATED_ATTIC' && !open) return undefined
  const { ridgeAlong, windows } = open ?? roof as Extract<ShapeRoof, { kind: 'HEATED_GABLE' }>, { plan: { exterior }, lengths } = top
  if (insideCornersIn(exterior).length > 1) refuse(open ? path : 'shape.roof', 'Rooms that are open up to the slopes are calculated in a rectangle or an L only. With more inside corners several roofs meet over them.')
  const pitch = roof.pitchDegrees * radians, wing = wingOf(top, ridgeAlong), [low, high] = wing.ends
  const reach = open ? reachOf(open, wing, top.wallM) : { ...wing.inside[ridgeAlong], gables: [low!, high!] }
  const span = lengths[(low ?? high)!]!, rise = span / 2 * Math.tan(pitch), whole = exterior.length === 4 && reach.gables.length === 2
  const ridgeM = whole ? lengths[exterior.findIndex((_, i) => runsAlong(exterior, i, ridgeAlong))]! : reach.end - reach.start
  return {
    ridgeAlong, pitchDegrees: roof.pitchDegrees, windows, windowsPath: (open ? path : 'shape.roof') + '.windows', span, rise, ridgeM, rakeM: Math.hypot(span / 2, rise),
    floorM2: whole ? top.areaM2 : ridgeM * span, whole, gables: reach.gables.map(i => top.sideIds[i]!),
    eaves: eavesOf(top, reach, wing.inside[other(ridgeAlong)], ridgeAlong),
    attics: whole ? [] : atticsOf(reach, wing, ridgeAlong, top, span, rise, pitch)
  }
}

/** AMB-144. What `measureShape` says of the open part. */
export function openSurfaces({ roof }: HouseShape, slopes: Slopes | undefined): { openSlopes?: OpenSlopesSurfaces } {
  if (!slopes || roof.kind !== 'UNHEATED_ATTIC') return {}
  const { floorM2, rise, ridgeM, rakeM, span, gables, attics } = slopes
  return { openSlopes: { floorM2, addedVolumeM3: floorM2 * rise / 2, slopesM2: 2 * ridgeM * rakeM, ridgeM, rakeM, spanM: span, gableSideIds: gables,
    attics: attics.map(({ ceilingM2, outerM2, wallM2, wallFrom, wallTo }) => ({ ceilingM2, outerM2, wallM2, wallFrom, wallTo })) } }
}

/** The length where the roof meets the wall of each side: along the eaves, or up and down a gable. */
export const roofEdges = (slopes: Slopes | undefined, sideIds: readonly string[], lengths: readonly number[]) => lengths.map((lengthM, i) =>
  !slopes ? lengthM : slopes.gables.includes(sideIds[i]!) ? 2 * slopes.rakeM : slopes.whole ? slopes.ridgeM : lengthM)
/** The same around the whole level, whose interior perimeter this is. */
export const roofEdgeM = (slopes: Slopes | undefined, perimeterM: number) => !slopes ? perimeterM
  : slopes.whole ? 2 * slopes.ridgeM + 4 * slopes.rakeM : perimeterM + slopes.gables.length * (2 * slopes.rakeM - slopes.span)

type Roof = StudyDeclaration['building']['envelope']['roofs'][number]
type Wall = StudyDeclaration['building']['envelope']['walls'][number]
type Bridge = StudyDeclaration['building']['envelope']['linearThermalBridges'][number]
type Construction = { uValue: number, source: string }
const need = <T>(value: T | undefined, name: string): T => value ?? invalid('envelope.' + name, 'This shape needs ' + name + '.')

function wallTowardsAttic({ atticWall }: ShapedHouse['envelope']): Construction {
  const wall = need(atticWall, 'atticWall')
  requireKeys(wall, ['uValue', 'source'], 'envelope.atticWall')
  if (!(Number.isFinite(wall.uValue) && wall.uValue > 0)) invalid('envelope.atticWall.uValue', 'Declare a positive U in W/(m²·K).')
  return wall
}

/** Annexe III Table 48: the direction that a wall faces, clockwise from the south, turned with the house. */
const annexBearing = ({ xM, yM }: ShapePoint, rotationDegrees: number) => ((Math.atan2(-xM, -yM) / radians + rotationDegrees) % 360 + 360) % 360

/** The constructions that an attic beside open slopes needs. They are asked before anything is placed. */
export function atticConstructions({ envelope }: ShapedHouse) {
  const { junctions } = envelope
  return { ceiling: need(envelope.ceiling, 'ceiling'), attic: need(envelope.attic, 'attic'), wall: wallTowardsAttic(envelope),
    top: need(junctions.atticWallTop, 'junctions.atticWallTop'), foot: need(junctions.atticWallFoot, 'junctions.atticWallFoot') }
}

/** Which attic it is does not matter to its coefficient b, only to the message of an error. */
const atticB = (attic: NonNullable<ShapedHouse['envelope']['attic']>, { ceilingM2, wallM2, outerM2 }: Slopes['attics'][number], buildingId: string, atticId: string) => {
  const table = tableOf(attic, ceilingM2 + wallM2, outerM2)
  return { table, b: selectAtticBFactor({ ...table, buildingId, atticId }).value }
}
/** The edges of the wall towards each attic: its top, and its foot with the b of that attic. */
export const atticEdges = ({ attic }: ShapedHouse['envelope'], slopes: Slopes | undefined) => (slopes?.attics ?? []).map(one => ({
  topM: 2 * slopes!.rakeM, footM: slopes!.span, b: atticB(need(attic, 'attic'), one, 'house', 'unheated-attic').b }))

/**
 * AMB-144. The attics beside the open part: for each its ceiling, the wall towards the open rooms and the foot of that wall, with one
 * coefficient b from Annexe IV §1.5.2. The top of that wall meets the slopes, which look outdoors, so its edge has b = 1 (§1.4.1).
 */
export function placeAttics(target: StudyDeclaration, house: ShapedHouse, slopes: Slopes | undefined, route: object | undefined) {
  if (!slopes?.attics.length) return
  const { building, assumptions } = target, { id: buildingId, envelope } = building, { roofs, walls, linearThermalBridges: bridges } = envelope, { groupId } = walls[0]!
  const { ceiling, attic, wall, foot, top } = atticConstructions(house), entries = (route as { nonSolarizedAttics?: object[] } | undefined)?.nonSolarizedAttics ?? []
  const addBridge = (bridge: object, { psiValue, source }: { psiValue: number, source: string }) => {
    const bridgePath = 'building.envelope.linearThermalBridges[' + bridges.length + ']', { id } = bridge as { id: string }
    bridges.push({ name: id, type: 'declared', groupIds: [groupId], psiValue, ...bridge } as unknown as Bridge)
    assumptions.push(...['psiValue', 'radiation.sfC', 'radiation.sfE'].map(field => claim(bridgePath + '.' + field, id, source)))
    return bridgePath
  }
  for (const [i, one] of slopes.attics.entries()) {
    const { ceilingM2, wallM2, facing } = one
    const mark = i ? '-' + (i + 1) : '', atticId = 'unheated-attic' + mark, roofId = buildingId + '-ceiling' + mark, wallId = buildingId + '-attic-wall' + mark
    const { table, b } = atticB(attic, one, buildingId, atticId)
    const roofPath = 'building.envelope.roofs[' + roofs.length + ']', wallPath = 'building.envelope.walls[' + walls.length + ']'
    const annexAzimuth = annexBearing(facing, house.shape.rotationClockwiseDegrees), footId = wallId + '-foot'
    roofs.push({ id: roofId, name: roofId, groupId, area: ceilingM2, inclination: 0, orientation: 'H', uValue: ceiling.uValue, underAttic: true, bufferSpaceId: atticId,
      declaredEffectiveBoundary: sheltered(b) } as unknown as Roof)
    walls.push({ id: wallId, name: wallId, groupId, area: wallM2, inclination: 90, uValue: wall.uValue, bufferSpaceId: atticId, orientation: annexAzimuthToOrientation(annexAzimuth),
      declaredEffectiveBoundary: sheltered(b) } as unknown as Wall)
    addBridge({ id: wallId + '-top', length: 2 * slopes.rakeM, bFactor: 1, ratioPsiBoundary: { kind: 'EXTERIOR' }, radiation: { mode: 'SIMPLIFIED', sfC: top.sfC, sfE: top.sfE } }, top)
    const bridgePath = addBridge({ id: footId, length: slopes.span, bFactor: b, ratioPsiBoundary: { kind: 'OTHER_UNHEATED_SPACE', b },
      radiation: { mode: 'DETAILED', annexAzimuth, inclination: 90, masks: 'NONE', sfC: 0, sfE: 0, exposure: { kind: 'NON_SOLAR_BUFFER', bufferId: atticId, bEtNs: b } } }, foot)
    assumptions.push(claim(roofPath + '.uValue', roofId, ceiling.source), claim(wallPath + '.uValue', wallId, wall.source))
    if (route) assumptions.push(...['aiuInsulation', 'aueInsulation', 'ratioSource', 'uvSource'].map(field => claim('cep.thermalInputRoute.nonSolarizedAttics[' + entries.length + '].table.' + field, roofId, attic.source)))
    entries.push({ roofId, roofPath, atticId, solarized: false, dhwHeatRejection: 0, method: 'DEFAULT_TABLE', table, walls: [{ wallId, wallPath }], bridges: [{ bridgeId: footId, bridgePath }] })
  }
  if (route) Object.assign(route, { nonSolarizedAttics: entries })
}

/**
 * The slopes turn with the house, as the walls below them do. Each has its own area, net of its windows, like a wall. `same` says that
 * the rectangle of the compact route has these slopes already.
 */
export function placeSlopes({ building }: StudyDeclaration, slopes: Slopes, same: boolean, sides: readonly Pick<Wall & { id: string }, 'id' | 'orientation'>[], windows: readonly { orientation: unknown, areaM2: number }[]) {
  for (const [i, roof] of building.envelope.roofs.slice(0, 2).entries()) {
    const below = slopes.eaves.find(({ facing }) => facing === roof.orientation)!
    roof.orientation = sides.find(({ id }) => id === below.sideId)!.orientation
    // The compact route finds the pitch back from the height of the ridge, to the last bit or nearly. A window has the declared one.
    if (windows.length || !same) roof.inclination = slopes.pitchDegrees as typeof roof.inclination
    if (!same) roof.area = slopes.ridgeM * slopes.rakeM as typeof roof.area
    const windowsM2 = sum(windows.filter(({ orientation }) => orientation === roof.orientation).map(({ areaM2 }) => areaM2))
    if (!windowsM2) continue
    const area = roof.area - windowsM2
    if (!(area > 1e-9)) invalid(slopes.windowsPath, 'The windows leave nothing of slope ' + (i + 1) + '.')
    roof.area = area as typeof roof.area
  }
}
