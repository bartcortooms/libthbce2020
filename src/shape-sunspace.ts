// AMB-104 and AMB-105. An unheated glazed space against one side of the ground floor. Its glass, the wall and the windows behind it
// and what shades it follow from its place. The hourly balance of the space is that of Annexe III §§5.3 and 5.4, which this file only fills in.
import type { HouseShape, ShapeEnvelope, ShapeOpening, ShapeSide, ShapedHouse } from './any-shape.js'
import type { StudyDeclaration } from './house.js'
import { HouseInputError, invalid, requireKeys } from './input.js'
import { expressCalculatedOpaqueUValue } from './method/core/building/opaque-surface-resistance.js'
import type { SolarizedBufferControllerStart } from './method/core/building/solarized-buffer.js'
import type { Building } from './method/core/building/types.js'
import { opaqueSurfaceFactorsOf } from './method/core/solar/opaque-surface-solar.js'
import { initialAirByGroup } from './method/simulation/bbio-start.js'
import { wallOf } from './shape-walls.js'
import { contactsOf, distanceTo, garageOn, type LevelPlan, type PlanPoint } from './shape-step.js'

/** AMB-104. A sunspace without heating, on the level of the ground floor, under a roof that slopes down from the house. */
export interface ShapeSunspace {
  /** The side it stands on, and its place along that side, as for an opening. It stays within that side. */
  sideId: string
  startM: number
  /** Inside dimensions, along the side and away from the outer face of the wall. */
  widthM: number
  depthM: number
  /** Where its roof meets the wall of the house, above the inside of the ground floor. */
  heightM: number
  /** From the horizontal, 0 for a flat roof. */
  roofPitchDegrees: number
}
/** The upright sides of a sunspace, or its roof: means over glass and frame together. */
export interface ShapeSunspacePart {
  uValue: number
  /** The share of the sun and of the light that comes in without blinds (Annexe IV §3.2.16). */
  solarFactor: number
  lightFactor: number
  /** The same with the blinds down. Leave it out for a part without blinds. */
  withBlinds?: { solarFactor: number, lightFactor: number }
  /** The share of the area that can open. 0 when nothing opens. */
  openShare: number
}
export interface ShapeSunspaceEnvelope {
  walls: ShapeSunspacePart
  roof: ShapeSunspacePart
  /** Outside blinds go up in the wind, above this speed in m/s. Leave it out when neither part has blinds. */
  blinds?: { place: 'INSIDE' } | { place: 'OUTSIDE', windLimitMetersPerSecond: number }
  /** The height over which warm air rises between the openings. Needed as soon as something opens. */
  stackHeightM?: number
  /** Outdoor air that comes in with everything shut, in m³/h. Without it, 1 m³/h for each m² of floor (Annexe III §5.4.3.3.1.4). */
  airflowM3PerH?: number
  floor: { uValue: number, source: string }
  source: string
}
/** What the place of a sunspace gives. */
export interface SunspaceSurfaces {
  floorM2: number
  /** The front, both ends and the roof. */
  outerM2: number
  /** The interior area of the house wall behind it, without its windows. */
  wallM2: number
  windowIds: string[]
  /** Where its ends and its roof meet the wall of the house, away from the corners and the ceiling. */
  edgeM: number
}

type Placed = HouseShape & { sunspace: ShapeSunspace }
type Obstacle = NonNullable<ShapeSide['obstacle']>
/** Something that stands on the plan, up to a height above the inside of the ground floor. */
export interface Box { corners: readonly PlanPoint[], heightM: number }
interface Plane { id: 'front' | 'left' | 'right' | 'roof', areaM2: number, pitchDegrees: number, eye: PlanPoint, centreM: number, normal: PlanPoint }

const path = 'shape.sunspace', skin = 'envelope.sunspace', radians = Math.PI / 180, hair = 1e-9
const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0)
const finite = (value: unknown, least: number): value is number => typeof value === 'number' && Number.isFinite(value) && value >= least
const refuse = (at: string, message: string): never => { throw new HouseInputError([{ code: 'UNSUPPORTED_TOPOLOGY', path: at, message }]) }
const frontHeight = ({ heightM, depthM, roofPitchDegrees }: ShapeSunspace) => heightM - depthM * Math.tan(roofPitchDegrees * radians)
const sideAt = (shape: Placed) => shape.sides.findIndex(({ id }) => id === shape.sunspace.sideId)
const polygonOf = (shape: Placed) => {
  const { startM, widthM, depthM } = shape.sunspace
  return garageOn(shape.outline, sideAt(shape), startM, widthM, depthM)
}

/** What of the shape needs only the sunspace itself. */
function check(shape: Placed) {
  const { sunspace, sides, outline } = shape, [ground] = shape.levels
  if ((sunspace as { heated?: unknown }).heated === true) {
    refuse(path + '.heated', 'A heated sunspace is a room of the house: draw it in the outline, with its glass as windows. The method calculates an unheated one only.')
  }
  requireKeys(sunspace, ['sideId', 'startM', 'widthM', 'depthM', 'heightM', 'roofPitchDegrees'], path)
  for (const key of ['widthM', 'depthM', 'heightM'] as const) if (!finite(sunspace[key], 1e-6)) invalid(path + '.' + key, 'Declare a positive value in metres.')
  if (!finite(sunspace.roofPitchDegrees, 0) || sunspace.roofPitchDegrees >= 60) invalid(path + '.roofPitchDegrees', 'Declare a pitch from 0° to below 60°.')
  const i = sideAt(shape), side = sides[i]
  if (!side) return invalid(path + '.sideId', 'Name a side of the ground floor.')
  if (side.beyond === 'HEATED_NEIGHBOUR') invalid(path + '.sideId', 'Side ' + side.id + ' is a party wall, so it has no sunspace.')
  const from = outline[i]!, to = outline[(i + 1) % outline.length]!, lengthM = Math.hypot(to.xM - from.xM, to.yM - from.yM)
  if (!finite(sunspace.startM, 0)) invalid(path + '.startM', 'Declare where the sunspace begins on its side, 0 or more.')
  if (sunspace.startM + sunspace.widthM > lengthM + hair) {
    invalid(path + '.widthM', 'The sunspace reaches past the end of side ' + side.id + ', which is ' + lengthM.toFixed(2) + ' m long.')
  }
  if (sunspace.heightM > ground.heightM + (shape.intermediateFloorM ?? 0) + hair) {
    refuse(path + '.heightM', 'A sunspace that rises above the ground floor is not calculated.')
  }
  if (!(frontHeight(sunspace) > 0)) invalid(path + '.roofPitchDegrees', 'At this pitch the roof reaches the ground before the front of the sunspace.')
  if (shape.earth?.sides.some(({ sideId }) => sideId === side.id)) refuse(path + '.sideId', 'Side ' + side.id + ' has soil against it. A sunspace before a wall in the ground is not calculated.')
  if (side.obstacle && side.obstacle.distanceM <= sunspace.depthM) {
    invalid('shape.sides[' + i + '].obstacle.distanceM', 'The obstacle would stand in the sunspace, which is ' + sunspace.depthM + ' m deep.')
  }
}

/** Whether two rectangles of the plan overlap or lie against each other along an edge. */
function touches(a: readonly PlanPoint[], b: readonly PlanPoint[]): boolean {
  const shared = (key: keyof PlanPoint) => Math.min(...[a, b].map(points => Math.max(...points.map(point => point[key])))) -
    Math.max(...[a, b].map(points => Math.min(...points.map(point => point[key]))))
  const x = shared('xM'), y = shared('yM')
  return x > -1e-6 && y > -1e-6 && Math.max(x, y) > 1e-6
}

/** The openings with the sunspace before them. One is behind it as a whole, or not at all. */
function openingsBehind({ sunspace, levels: [ground] }: Placed): ShapeOpening[] {
  const { sideId, startM, widthM, heightM } = sunspace
  return ground.openings.filter((opening, k) => {
    const endM = opening.startM + opening.widthM, topM = opening.sillM + opening.heightM
    if (opening.sideId !== sideId || opening.sillM >= heightM - hair || opening.startM >= startM + widthM - hair || endM <= startM + hair) return false
    if (opening.startM < startM - hair || endM > startM + widthM + hair || topM > heightM + hair) {
      refuse('shape.levels[0].openings[' + k + ']', 'Opening ' + opening.id + ' lies only partly behind the sunspace. The method has no rule for that: declare the two parts as two openings.')
    }
    return true
  })
}

/** Check a sunspace and measure it. `besides` are the garage and the joined buildings. */
export function sunspaceOf(shape: HouseShape, ground: LevelPlan, besides: readonly Box[]): { sunspace?: SunspaceSurfaces } {
  if (shape.sunspace === undefined) return {}
  const placed = shape as Placed
  check(placed)
  const polygon = polygonOf(placed), i = sideAt(placed), contacts = contactsOf(ground, polygon), { sunspace, levels: [level] } = placed
  if (!contacts) return refuse(path, 'The sunspace would stand in the house.')
  if (contacts.some(({ spans }, k) => k !== i && spans.length > 0)) {
    refuse(path, 'The sunspace touches a second side of the house. It is calculated against one side only: leave a gap in the hollow corner.')
  }
  if (besides.some(({ corners }) => touches(polygon, corners))) {
    refuse(path, 'The sunspace overlaps or touches the garage or a joined building. Its front and both ends must stand in the open air.')
  }
  const { lengthM, ends } = contacts[i]!, heightM = Math.min(sunspace.heightM, level.heightM), behind = openingsBehind(placed)
  if (!(lengthM > hair)) invalid(path, 'The sunspace does not touch the rooms behind its side.')
  const wallM2 = lengthM * heightM - sum(behind.map(opening => opening.widthM * opening.heightM))
  if (wallM2 < -hair) invalid(path, 'The windows behind the sunspace are larger than the wall of the rooms behind it.')
  return { sunspace: {
    floorM2: sunspace.widthM * sunspace.depthM, outerM2: sum(planesOf(placed).map(({ areaM2 }) => areaM2)), wallM2: Math.max(0, wallM2),
    windowIds: behind.map(({ id }) => id), edgeM: ends * heightM + (sunspace.heightM < level.heightM - hair ? lengthM : 0)
  } }
}

/** The front, the two ends and the roof: their areas, tilts and middles. Left is the end at `startM`, as seen from outside. */
function planesOf(shape: Placed): Plane[] {
  const { sunspace } = shape, { widthM, depthM, heightM: high, roofPitchDegrees } = sunspace, low = frontHeight(sunspace)
  const [a, b, c, d] = polygonOf(shape) as [PlanPoint, PlanPoint, PlanPoint, PlanPoint]
  const between = (p: PlanPoint, q: PlanPoint) => ({ xM: (p.xM + q.xM) / 2, yM: (p.yM + q.yM) / 2 })
  const towards = (p: PlanPoint, q: PlanPoint) => { const far = Math.hypot(q.xM - p.xM, q.yM - p.yM); return { xM: (q.xM - p.xM) / far, yM: (q.yM - p.yM) / far } }
  // The middle of an end, along its depth and in height, is that of a trapezium.
  const share = (high + 2 * low) / (3 * (high + low)), centreM = (high * high + high * low + low * low) / (3 * (high + low))
  const inward = (p: PlanPoint, q: PlanPoint) => ({ xM: p.xM + (q.xM - p.xM) * share, yM: p.yM + (q.yM - p.yM) * share })
  const endM2 = depthM * (high + low) / 2, out = towards(a, b)
  return [
    { id: 'front', areaM2: widthM * low, pitchDegrees: 90, eye: between(b, c), centreM: low / 2, normal: out },
    { id: 'left', areaM2: endM2, pitchDegrees: 90, eye: inward(a, b), centreM, normal: towards(d, a) },
    { id: 'right', areaM2: endM2, pitchDegrees: 90, eye: inward(d, c), centreM, normal: towards(a, d) },
    { id: 'roof', areaM2: widthM * depthM / Math.cos(roofPitchDegrees * radians), pitchDegrees: roofPitchDegrees,
      eye: between(between(a, c), between(b, d)), centreM: (high + low) / 2, normal: out }
  ]
}

const along = (a: PlanPoint, b: PlanPoint) => a.xM * b.xM + a.yM * b.yM
/** Annexe III §3.2.3.14, Figure 10: 36 sectors of 10°, clockwise from the normal, each read in its middle. */
const sectors = (normal: PlanPoint, angle: (ray: PlanPoint) => number) => Array.from({ length: 36 }, (_, i) => {
  const turn = (-175 + 10 * i) * radians, cos = Math.cos(turn), sin = Math.sin(turn)
  return angle({ xM: normal.xM * cos + normal.yM * sin, yM: normal.yM * cos - normal.xM * sin })
})

/** AMB-085, Eq. 22: a long obstacle across the direction `towards`, seen by a surface that may face another way. */
function rowHorizon({ heightM, leaves }: Obstacle, distanceM: number, centreM: number, normal: PlanPoint, towards: PlanPoint): object[] {
  if (heightM <= centreM) return []
  const horizon = sectors(normal, ray => { const facing = along(ray, towards); return facing > hair ? Math.atan((heightM - centreM) * facing / distanceM) / radians : 0 })
  return [leaves ? { kind: 'deciduous', horizon, vegetationStart: leaves.fromHour, vegetationEnd: leaves.toHour } : { kind: 'permanent', horizon }]
}

/**
 * AMB-105. What shades one plane of the sunspace: the house and what stands against it, the obstacle of its own side, and before
 * an end the obstacle of the side of the house that faces the same way.
 */
function horizonsOf({ eye, centreM, normal, pitchDegrees }: Plane, shape: Placed, boxes: readonly Box[]): object[] {
  const { outline, sides } = shape, i = sideAt(shape), count = sides.length
  const facing = [i, (i + 1) % count, (i + count - 1) % count].flatMap(k => {
    const from = outline[k]!, to = outline[(k + 1) % count]!, far = Math.hypot(to.xM - from.xM, to.yM - from.yM), { obstacle } = sides[k]!
    const out = { xM: (to.yM - from.yM) / far, yM: (from.xM - to.xM) / far }
    if (!obstacle || k !== i && along(out, normal) < 1 - 1e-6) return []
    return rowHorizon(obstacle, obstacle.distanceM - along({ xM: eye.xM - from.xM, yM: eye.yM - from.yM }, out), centreM, normal, out)
  })
  // The sun behind an upright plane does not reach it anyway.
  const horizon = sectors(normal, ray => pitchDegrees === 90 && along(ray, normal) <= hair ? 0 : Math.max(0, ...boxes.map(({ corners, heightM }) => {
    const far = heightM > centreM ? distanceTo(corners, eye, ray) : undefined
    return far === undefined ? 0 : Math.atan((heightM - centreM) / far) / radians
  })))
  return [...facing, ...horizon.some(angle => angle > 0) ? [{ kind: 'permanent', horizon }] : []]
}

/** The house itself: each level up to its ceiling, on its own outline. */
function houseBoxes({ outline, levels, intermediateFloorM = 0 }: HouseShape): Box[] {
  let elevation = 0
  return levels.map(level => {
    const heightM = elevation + level.heightM
    elevation = heightM + intermediateFloorM
    return { corners: level.outline ?? outline, heightM }
  })
}

const partKeys = ['uValue', 'solarFactor', 'lightFactor', 'withBlinds', 'openShare']
function checkPart(part: ShapeSunspacePart, at: string) {
  if (!part || typeof part !== 'object') return invalid(at, 'Declare the U-value, the solar and light factors and the share that opens.')
  requireKeys(part, partKeys, at)
  if (!finite(part.uValue, 0)) invalid(at + '.uValue', 'Declare a U in W/(m²·K).')
  const share = (value: unknown, key: string) => { if (!finite(value, 0) || value > 1) invalid(at + '.' + key, 'Declare a share from 0 to 1.') }
  for (const key of ['solarFactor', 'lightFactor', 'openShare'] as const) share(part[key], key)
  if (part.withBlinds === undefined) return
  requireKeys(part.withBlinds, ['solarFactor', 'lightFactor'], at + '.withBlinds')
  for (const key of ['solarFactor', 'lightFactor'] as const) share(part.withBlinds[key], 'withBlinds.' + key)
}

function checkBlinds({ blinds, walls, roof }: ShapeSunspaceEnvelope) {
  if ((blinds !== undefined) !== [walls, roof].some(part => part.withBlinds !== undefined)) {
    invalid(skin + '.blinds', 'Declare the place of the blinds together with the factors `withBlinds` of the walls, the roof or both.')
  }
  if (!blinds) return
  if (blinds.place !== 'INSIDE' && blinds.place !== 'OUTSIDE') invalid(skin + '.blinds.place', 'Choose INSIDE or OUTSIDE.')
  requireKeys(blinds, blinds.place === 'OUTSIDE' ? ['place', 'windLimitMetersPerSecond'] : ['place'], skin + '.blinds')
  if (blinds.place === 'OUTSIDE' && !finite(blinds.windLimitMetersPerSecond, 0)) {
    invalid(skin + '.blinds.windLimitMetersPerSecond', 'Declare the wind speed in m/s above which the outside blinds go up. The method gives no value.')
  }
}

function checkEnvelope(envelope: ShapeSunspaceEnvelope | undefined, planes: readonly Plane[]) {
  if (!envelope) return invalid(skin, 'This shape needs sunspace.')
  requireKeys(envelope, ['walls', 'roof', 'blinds', 'stackHeightM', 'airflowM3PerH', 'floor', 'source'], skin)
  const { walls, roof, floor, source, stackHeightM, airflowM3PerH } = envelope
  checkPart(walls, skin + '.walls')
  checkPart(roof, skin + '.roof')
  checkBlinds(envelope)
  if (typeof source !== 'string' || !source.trim()) invalid(skin + '.source', 'Say where these values come from.')
  if (!floor || !finite(floor.uValue, 0)) return invalid(skin + '.floor.uValue', 'Declare the U of the floor of the sunspace in W/(m²·K).')
  requireKeys(floor, ['uValue', 'source'], skin + '.floor')
  if (typeof floor.source !== 'string' || !floor.source.trim()) invalid(skin + '.floor.source', 'Say where this value comes from.')
  if (airflowM3PerH !== undefined && !finite(airflowM3PerH, 0)) invalid(skin + '.airflowM3PerH', 'Declare an airflow in m³/h, or leave it out.')
  if (stackHeightM !== undefined && !finite(stackHeightM, 0)) invalid(skin + '.stackHeightM', 'Declare a height in metres.')
  if (stackHeightM === undefined && walls.openShare + roof.openShare > 0) invalid(skin + '.stackHeightM', 'Declare the height between the openings, in metres: something of this sunspace opens.')
  // Annexe III §5.4.1: a glazed space is one whose outer envelope, without its floor, is mostly glass.
  const clearM2 = sum(planes.map(({ id, areaM2 }) => (id === 'roof' ? roof : walls).lightFactor > 0 ? areaM2 : 0))
  if (clearM2 <= sum(planes.map(({ areaM2 }) => areaM2)) / 2) {
    refuse(skin, 'Most of this envelope lets no light through. The method then calculates another unheated space, not a sunspace.')
  }
}

type Claims = StudyDeclaration['assumptions']
type Wall = StudyDeclaration['building']['envelope']['walls'][number]
const claim = (inputPath: string, componentId: string, source: string): Claims[number] =>
  ({ inputPath, componentId, basis: 'SOURCE_DECLARATION', source, description: 'Operand of the described shape at ' + inputPath + '.' })

/** The wall of one type behind the sunspace, without its windows. */
interface WallBehind { areaM2: number, typeId: string | undefined, mark: string }
/** The part of the wall behind the sunspace. It takes the place of the outdoor wall when nothing of that is left. Returns its id. */
function placeWall(target: StudyDeclaration, envelope: ShapeEnvelope, shape: Placed, { areaM2, typeId, mark }: WallBehind): string {
  const { walls } = target.building.envelope, { sunspace, levels: [level] } = shape, side = shape.sides[sideAt(shape)]!
  const wall = wallOf(envelope, typeId), outerId = target.building.id + '-' + side.id + '-0' + mark, at = walls.findIndex(({ id }) => id === outerId), outer = walls[at]!
  const wallId = outerId + '-sunspace', rest = outer.area - areaM2, index = rest > hair ? walls.length : at
  // Annexe IV §1.3.2, Table 1, note 2: beside an unheated space the interior resistance 0.13 also takes the place of 0.04.
  const { uValue } = expressCalculatedOpaqueUValue(1 / (1 / wall.uValue + 0.13 - 0.04), wallId)
  const near = outer.opaqueSolar && 'nearMasks' in outer.opaqueSolar ? outer.opaqueSolar.nearMasks : []
  const facing = { xM: 0, yM: 1 }, middleM = Math.min(sunspace.heightM, level.heightM) / 2
  // AMB-105: the wall keeps its own shade, then takes the share of the sun that the sunspace lets through.
  const behind = { id: wallId, name: side.id, groupId: outer.groupId, area: areaM2, inclination: 90, uValue, orientation: outer.orientation,
    declaredEffectiveBoundary: { kind: 'DECLARED_EFFECTIVE', factorSource: 'DECLARED', bTherm: 1, bSolar: 1, bVoute: 0,
      azimuthalMasks: side.obstacle ? rowHorizon(side.obstacle, side.obstacle.distanceM, middleM, facing, facing) : [], nearMasks: near,
      ...opaqueSurfaceFactorsOf(wall.colorClass, uValue, 'Wall ' + wallId) } } as unknown as Wall
  const wallPath = 'building.envelope.walls[' + index + '].'
  walls[index] = behind
  if (rest > hair) outer.area = rest as typeof outer.area
  target.assumptions = [...target.assumptions.filter(({ inputPath }) => !inputPath.startsWith(wallPath)),
    ...['uValue', 'declaredEffectiveBoundary.sfC', 'declaredEffectiveBoundary.sfE'].map(field => claim(wallPath + field, wallId, wall.source))]
  return wallId
}

type Openings = 'NONE' | { bayIds: string[], initialTemperatureOnlyRatios?: { bayId: string }[] }
interface HouseHours { dh?: { bayOpenings?: Openings }, thc?: { bayOpenings?: Openings, initialCheckpoint?: { state: { operativeTemperature?: number, openingStates?: { bayId: string }[] } } } }
const hoursOf = ({ installation }: StudyDeclaration) => (installation as { house?: HouseHours } | undefined)?.house

/** Annexe III §5.13.1: only a window that gives straight on the open air counts among the windows that people open. */
function closeWindows(target: StudyDeclaration, behind: ReadonlySet<string>) {
  const hours = hoursOf(target), state = hours?.thc?.initialCheckpoint?.state
  for (const [part, owner] of [['dh', hours?.dh], ['thc', hours?.thc]] as const) {
    const openings = owner?.bayOpenings
    if (!openings || openings === 'NONE') continue
    openings.bayIds = openings.bayIds.filter(id => !behind.has(id))
    if (openings.initialTemperatureOnlyRatios) openings.initialTemperatureOnlyRatios = openings.initialTemperatureOnlyRatios.filter(({ bayId }) => !behind.has(bayId))
    if (openings.bayIds.length) continue
    owner.bayOpenings = 'NONE'
    target.assumptions = target.assumptions.filter(({ inputPath }) => !inputPath.startsWith('installation.house.' + part + '.bayOpenings.'))
  }
  if (state?.openingStates) state.openingStates = state.openingStates.filter(({ bayId }) => !behind.has(bayId))
}

/** AMB-104. The hour before the first one: blinds up, openings shut, the space at 10 °C (Annexe III Table 19) and the rooms where the house starts. */
function startsOf(target: StudyDeclaration, groupId: string): Record<'TH_B' | 'TH_C' | 'TH_D', SolarizedBufferControllerStart> {
  const roomC = initialAirByGroup(target.building as unknown as Building, target.bbio!.initialization as Parameters<typeof initialAirByGroup>[1]).get(groupId)!
  const kelvin = hoursOf(target)?.thc?.initialCheckpoint?.state.operativeTemperature, operativeC = kelvin === undefined ? roomC : kelvin - 273.15
  const start = (warmC: number): SolarizedBufferControllerStart => ({ origin: 'The starting state of the house, blinds up and openings shut (AMB-104)',
    previousGroupOperativeC: { [groupId]: warmC }, previousReferenceC: 10, previousProtectionRatio: 0, previousRequestedOpeningRatio: 0 })
  return { TH_B: start(roomC), TH_C: start(operativeC), TH_D: start(operativeC) }
}

const spaceId = 'sunspace'
function planeOf(plane: Plane, { walls, roof }: ShapeSunspaceEnvelope, shape: Placed, boxes: readonly Box[]) {
  const part = plane.id === 'roof' ? roof : walls, { normal } = plane, protectedPart = part.withBlinds ?? part
  return {
    id: spaceId + '-' + plane.id, areaM2: plane.areaM2, uValueWPerM2K: part.uValue, inclinationDegrees: plane.pitchDegrees,
    azimuthDegrees: ((Math.atan2(normal.xM, normal.yM) / radians + shape.rotationClockwiseDegrees) % 360 + 360) % 360,
    solarUnprotected: part.solarFactor, solarProtected: protectedPart.solarFactor, lightUnprotected: part.lightFactor, lightProtected: protectedPart.lightFactor,
    maximumOpeningRatio: part.openShare,
    // The factors above are those of the whole plane. What the engine asks here is its surroundings only.
    environment: { revealNearMask: { kind: 'none' }, bareLight: { kind: 'declared-integrated', tliSp: part.lightFactor, tlidSp: 0 },
      baySolar: { exposure: 'EXTERIOR_AIR', bSolar: 1, azimuthalMasks: horizonsOf(plane, shape, boxes), nearMasks: [] } }
  }
}

/** What the constructions say of the sunspace and of the windows behind it. It comes before anything is compiled. */
export function checkSunspaceEnvelope({ shape, envelope }: ShapedHouse, measured: SunspaceSurfaces | undefined) {
  if (!measured) {
    if (envelope.sunspace) invalid(skin, 'Say where the sunspace stands, in shape.sunspace.')
    return
  }
  checkEnvelope(envelope.sunspace, planesOf(shape as Placed))
  for (const [i, { id, typeId }] of shape.levels[0].openings.entries()) {
    const type = envelope.windowTypes[typeId] as { pmType?: string } | undefined
    if (type?.pmType === 'store_venitien' && measured.windowIds.includes(id)) {
      refuse('shape.levels[0].openings[' + i + '].typeId', 'Window ' + id + ' has a venetian blind behind the sunspace. The light on its slats is not calculated there.')
    }
  }
}

/** Write the sunspace into the expanded house: the space itself, the wall behind it and the windows that give on it. */
export function placeSunspace(target: StudyDeclaration, { shape, envelope }: ShapedHouse, measured: SunspaceSurfaces | undefined, walls: readonly WallBehind[], besides: readonly Box[]) {
  if (!measured) return
  const placed = shape as Placed, planes = planesOf(placed), space = envelope.sunspace!, { building } = target
  const { windows } = building.envelope, behind = windows.filter(({ name }) => measured.windowIds.includes(name!)), groupId = windows[0]?.groupId ?? building.envelope.walls[0]!.groupId
  const interfaceIds = [...walls.filter(({ areaM2 }) => areaM2 > hair).map(wall => placeWall(target, envelope, placed, wall)), ...behind.map(({ id }) => id)]
  closeWindows(target, new Set(behind.map(({ id }) => id)))
  const boxes = [...houseBoxes(shape), ...besides], { blinds, source, floor } = space
  const declared = {
    id: spaceId, floorAreaM2: measured.floorM2, floorUValueWPerM2K: floor.uValue, planes: planes.map(plane => planeOf(plane, space, placed, boxes)),
    linkedGroupIds: [groupId], interfaceIds,
    protection: { location: !blinds ? 'NONE' : blinds.place === 'INSIDE' ? 'INTERIOR' : 'EXTERIOR',
      windLimitMetersPerSecond: blinds?.place === 'OUTSIDE' ? blinds.windLimitMetersPerSecond : 0 },
    stackHeightM: space.stackHeightM ?? 0,
    baseAirflow: space.airflowM3PerH === undefined ? { kind: 'SOURCE_1_M3_PER_H_M2' } : { kind: 'DECLARED', cubicMetersPerHour: space.airflowM3PerH },
    nightEligibleOpeningFraction: 1, startupByMode: startsOf(target, groupId)
  }
  Object.assign(building, { solarizedBuffers: [declared] })
  const at = 'building.solarizedBuffers[0].'
  target.assumptions.push(claim(at + 'floorAreaM2', spaceId, shape.source), claim(at + 'floorUValueWPerM2K', spaceId, floor.source),
    ...['protection', 'stackHeightM', 'baseAirflow'].map(field => claim(at + field, spaceId, source)),
    ...declared.planes.flatMap(({ id }, i) => [...['areaM2', 'inclinationDegrees', 'azimuthDegrees', 'environment'].map(field => claim(at + 'planes[' + i + '].' + field, id, shape.source)),
      ...['uValueWPerM2K', 'solarUnprotected', 'solarProtected', 'lightUnprotected', 'lightProtected', 'maximumOpeningRatio'].map(field => claim(at + 'planes[' + i + '].' + field, id, source))]))
}
