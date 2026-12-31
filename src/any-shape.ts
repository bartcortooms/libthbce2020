// A house described by its outline, levels, roof, neighbours and windows, with the same constructions and installed
// equipment as a compact house. The compact route authors and checks a rectangle with the same floor area, perimeter,
// levels, roof, openings and equipment. What the shape changes is then written into that expanded declaration: walls,
// openings, corners and masks. No equation of the method is repeated or changed here.
import { weatherFor, type Climate } from './climate.js'
import type { House, StudyDeclaration } from './house.js'
import { HouseInputError, invalid, requireKeys, snapshot } from './input.js'
import { compile, compileDeclaration, declaration, type Study } from './study.js'
import { deriveResidentialHouseGeometry, HouseGeometryError, type DerivedHouseBay, type DerivedHouseFace, type ResidentialHouseGeometry }
  from './method/authoring/residential-house-geometry.js'
import { selectAtticBFactor } from './method/core/building/attic-b-factor.js'
import { inclinedBayU } from './method/core/building/inclined-bay-u.js'
import { calculateBuriedWallTransmittance, calculateGroundFloorUe } from './method/core/building/heated-buried-transmittance.js'
import { expressCalculatedOpaqueUValue } from './method/core/building/opaque-surface-resistance.js'
import { resolveSlabSoilConductivity, type SlabOnGroundDeclaration, type SlabSoilConductivityDeclaration } from './method/core/building/slab-soil-conductivity.js'
import { nonExposedOpaqueSolarProperties } from './method/core/solar/opaque-surface-solar.js'
import type { Meters, SquareMeterKelvinPerWatt } from './method/utils/units.js'
import { orientationToRepositoryAzimuth, repositoryToAnnexAzimuth } from './method/core/solar/orientation-conventions.js'
import { cornerKind, gableArea, partySpan, shared, type PartySpan, type ShapeNeighbour } from './shape-neighbour.js'
import { atticEdges, checkOpenSlopes, openSurfaces, placeAttics, placeSlopes, roofEdgeM, roofEdges, slopesOf, type OpenSlopesSurfaces, type ShapeOpenSlopes, type Slopes }
  from './shape-open-slopes.js'
import { checkOutline, gableWidths, insideCornersIn } from './shape-outline.js'
import { houseShade } from './shape-shade.js'
import { claim, sheltered, tableOf, type Claim } from './shape-space.js'
import { crawlSpaceFloor } from './ground.js'
import { checkSunspaceEnvelope, placeSunspace, sunspaceOf, type ShapeSunspace, type ShapeSunspaceEnvelope, type SunspaceSurfaces } from './shape-sunspace.js'
import { placeOpeningHeight } from './opening-height.js'
import { placeTank, type ShapedInstallation } from './shape-tank.js'
import { floorsOverGarage, placeFloors, type ShapedFloors } from './shape-floors.js'
import { checkFixedSlats, checkPergolas, checkShadedTypes, fixedShadeOf, pergolaAbove, pergolasOf, shadeNotes, shadeWindow, underSolid, type PergolaSurfaces,
  type ShapeFixedSlats, type ShapeOptions, type ShapePergola } from './shape-pergola.js'
import { contactsOf, distanceTo, garageOn, stepBetween, type GarageContact, type LevelPlan, type ShapeStep, type StepFault } from './shape-step.js'
import { unmatchedRooms } from './method/authoring/compact-air-unit-with-heaters.js'
import { checkWalls, checkWallTypes, lengthBehind, meanWallU, openingsIn, usesTypes, wallOf, wallPath, wallPieces, wallSources, type ShapeInnerWall, type ShapeWallPart,
  type TypedWall, type WallPiece } from './shape-walls.js'

/** A point of the plan in metres. With no rotation x runs east and y north. */
export interface ShapePoint { xM: number, yM: number }

/** A long wall or a row of trees that stands parallel to one side of the house. */
export interface ShapeObstacle {
  distanceM: number
  /** Above the inside of the ground floor. */
  heightM: number
  /** Hours of the simulated year between which a tree has leaves. Without them the obstacle always gives shade. */
  leaves?: { fromHour: number, toHour: number }
}

/** The side that goes from the vertex of the same index to the next one. */
export interface ShapeSide {
  id: string
  /** AMB-084. `HEATED_NEIGHBOUR` is a party wall with a heated building, over the full height, with no gap open to outdoor air. */
  beyond: 'OUTSIDE' | 'HEATED_NEIGHBOUR'
  obstacle?: ShapeObstacle
  /** Only for a party wall: where the joined building stands, when it ends before or after this side. */
  neighbour?: ShapeNeighbour
  /** AMB-147. A name of `envelope.wallTypes`. Without it the side has `envelope.wall`. */
  wallTypeId?: string
}

/** A window or glazed door of a level, positioned as seen from outside. */
export interface ShapeOpening {
  id: string
  sideId: string
  typeId: string
  /** Along the exterior side from its first vertex, counterclockwise. */
  startM: number
  sillM: number
  widthM: number
  heightM: number
  /**
   * AMB-103. A solid roof edge, balcony or canopy above this window: how far it stands out from the outer face of the wall, and
   * how far it is above the top of the opening. It counts as endless to both sides. The type then needs `underOverhang`.
   */
  overhang?: { depthM: number, aboveM: number }
  /**
   * AMB-103. Upright fins or walls beside this window, left and right as seen from outside, so that left is the side of
   * `startM`. `besideM` is the distance from the edge of the opening. They count as endless upwards and downwards. Without an
   * overhang the type needs `besideCorner`.
   */
  fins?: { left?: ShapeFin, right?: ShapeFin }
  /** AMB-153. Horizontal slats that do not move, before the whole window and parallel to it. The type then needs `underOverhang`. */
  fixedSlats?: ShapeFixedSlats
}
export interface ShapeFin { depthM: number, besideM: number }

/** AMB-097. A window in a slope over heated rooms, in the plane of the roof and seen from outside. */
export interface ShapeRoofWindow {
  id: string
  /** The side below its slope, at the eaves. */
  sideId: string
  typeId: string
  /** Along that side from its first vertex, as for an opening. */
  startM: number
  /** Along the slope, from the interior face of the wall below to the lower edge of the window. */
  upM: number
  widthM: number
  /** Along the slope. */
  heightM: number
}

export interface ShapeLevel {
  /** Interior height, slab face to slab face. Under a heated gable, the height of the wall at the eaves. */
  heightM: number
  /** Habitable area of the level. The floor may be larger: partitions, stairs and low ceilings are left out. */
  habitableM2: number
  mainRooms: number
  openings: ShapeOpening[]
  /**
   * Of an upper floor with another plan than the ground floor: its own exterior corners, in the coordinates of the ground
   * floor, with its own sides. Both or neither. The openings of the level then name these sides. It stands on the ground floor, and
   * can go on over the garage. Where it leaves a part of the ground floor uncovered, the house needs `lowerRoof`.
   */
  outline?: ShapePoint[]
  sides?: ShapeSide[]
}

export type ShapeRoof =
  | { kind: 'FLAT' }
  /**
   * A pitched roof above an insulated ceiling. Every slope has the same pitch. AMB-576: `ends` says whether the wings end in a gable, as
   * without it, or in a slope. `outerM2` is the area of the slopes and gables together, between interior faces: it takes the place of
   * what the outline and `ends` give. AMB-144: `openSlopes` is a part of the level without that ceiling, between gables.
   */
  | { kind: 'UNHEATED_ATTIC', pitchDegrees: number, ends?: 'GABLES' | 'HIPS', outerM2?: number, openSlopes?: ShapeOpenSlopes }
  /** Rooms up to a centred ridge, along x or y of the plan, between two gables. */
  | { kind: 'HEATED_GABLE', pitchDegrees: number, ridgeAlong: 'x' | 'y', windows?: ShapeRoofWindow[] }

/** What covers the part of the ground floor that is not under the upper floor. */
export type ShapeLowerRoof =
  | { kind: 'FLAT' }
  /** AMB-093. The outline does not tell how these slopes run, so the caller gives what depends on it. */
  | {
    kind: 'UNHEATED_ATTIC'
    /** The envelope of this attic towards the outside: its slopes and its gables, without the wall of the upper floor. */
    outerM2: number
    /**
     * For each side of the upper floor that rises above this roof, the interior area of wall that has the attic behind it. It can be 0.
     * A side with walls of several types has one entry for each, without `wallTypeId` for `envelope.wall`.
     */
    wallsBehind: { sideId: string, areaM2: number, wallTypeId?: string }[]
  }

/** AMB-094. An unheated garage on the ground, against one side of the ground floor or in an inside corner. */
export interface ShapeGarage {
  /** The side it stands on, and its place along that side, as for an opening. It may go past the ends of the side. */
  sideId: string
  startM: number
  /** Outside dimensions, along the side and away from it. */
  widthM: number
  depthM: number
  /** Up to where it covers the wall of the house, above the inside of the ground floor. */
  heightM: number
  /**
   * The interior area of its own walls, doors and roof towards the outside, without the house, without its floor on the ground and
   * without what is under heated rooms or against soil.
   */
  outerM2: number
}

/** AMB-102. Soil against the walls of the ground floor, above the level of its inside. */
export interface ShapeEarth {
  /** From the inside of the ground floor down to the underside of its slab. */
  floorThicknessM: number
  /** For each side with soil, its mean height. A garage on that side takes its own part. */
  sides: { sideId: string, heightM: number }[]
}

/** The volume of a house. A form, a plan editor or an import can each write it. */
export interface HouseShape {
  /** 4 to 24 exterior corners, counterclockwise, without repeating the first. Right angles only, and one ring: no closed court. */
  outline: ShapePoint[]
  rotationClockwiseDegrees: number
  /** From the exterior face to the interior face that the method measures. One for the house, also with several wall types (AMB-147). */
  wallThicknessM: number
  sides: ShapeSide[]
  /** Ground floor first. An upper floor has the whole outline, unless it gives its own. */
  levels: [ShapeLevel] | [ShapeLevel, ShapeLevel]
  /** Between two levels. */
  intermediateFloorM?: number
  /** Above the top level. */
  roof: ShapeRoof
  /** Only with an upper floor that leaves a part of the ground floor uncovered. */
  lowerRoof?: ShapeLowerRoof
  garage?: ShapeGarage
  earth?: ShapeEarth
  sunspace?: ShapeSunspace
  /** Parts of sides with a wall of another type. They do not overlap. */
  wallParts?: ShapeWallPart[]
  /** Inner walls that interrupt the insulation of an outer wall. They need `junctions.innerWall`. */
  innerWalls?: ShapeInnerWall[]
  /** Each gives shade to the windows of its level under it. Their types then need `underOverhang`. */
  pergolas?: ShapePergola[]
  source: string
}

type Envelope = House['envelope']
/** A linear thermal bridge without its length, which comes from the shape. */
export interface ShapeJunction { psiValue: number, sfC: number, sfE: number, source: string }
export type ShapeWindowType = Envelope['windowTypes'][string] & {
  /**
   * For a window on one of the two sides of an inside corner. The other wing is then a lateral mask of that window, and
   * the method wants its light from the transmission TLw of the whole product (Annexe IV §3.3.3.2.2, Table 52) and the
   * place of the glazing in the wall (Table 39). `glazingToExteriorPlaneM` is also the depth of the reveal, which those masks
   * take in (AMB-095). `tlw` describes a product that does not scatter light.
   */
  besideCorner?: { tlw: number, glazingPosition: 'NEAR_INTERIOR' | 'OTHER', glazingToExteriorPlaneM: number }
  /**
   * For a window under an overhang or a pergola, or behind fixed slats, with or without fins or an inside corner beside it. Its solar factors are then those of the product: no
   * correction for the reveal nor for the angle of the sun (Fbati = Friv = 1, Annexe IV §3.3.2.3.2 and Table 39, « avec surplombs, masque à projection
   * ou brise-soleil à lames inclinées fixes »). The library then adds what the shade does. The same goes for the factors,
   * with its shutter closed. `tlw` is the light transmission of the whole product, which does not scatter light, and
   * `glazingToExteriorPlaneM` the depth of the reveal, which the masks take in (AMB-095).
   */
  underOverhang?: { tlw: number, glazingToExteriorPlaneM: number }
  /**
   * For a window in a slope. `uValue` and `uValueWithPM` are those of the upright window, and these are those of the window laid
   * flat: Uw,0° = 1.6 × Uw,90° without a better value (Annexe IV §3.2.2, Formula 3). The pitch mixes them (Annexe III Eqs. 207 and 208).
   */
  inSlope?: { uHorizontal: number, uHorizontalWithPM?: number }
}
export type ShapeEnvelope = Pick<Envelope, 'slab' | 'crawlSpace'> & {
  wall: Envelope['wall']
  /** AMB-147. Other outer walls by name, for a side (`ShapeSide.wallTypeId`) or a part of one (`HouseShape.wallParts`). */
  wallTypes?: Record<string, Envelope['wall']>
  /** Of a flat roof, or of both slopes over heated rooms. */
  roof?: { construction: 'ORDINARY_DECLARED_ASSEMBLED', uValue: number, colorClass: 'CLAIR' | 'MOYEN' | 'SOMBRE' | 'NOIR', source: string }
  /** Between the heated rooms and an unheated attic. */
  ceiling?: { uValue: number, source: string }
  /** The attic itself. Its share of areas comes from the shape. */
  attic?: { aiuInsulation: 'INSULATED' | 'NON_INSULATED', aueInsulation: 'INSULATED' | 'NON_INSULATED', uvUe: number, source: string }
  /** AMB-144. The wall between rooms that are open up to the slopes and the attic beside them: U with 0.13 m²·K/W on both faces (Annexe IV §1.3.2, Table 1, note 2). */
  atticWall?: { uValue: number, source: string }
  /** The same three for the lower roof beside a smaller upper floor. */
  lowerRoof?: ShapeEnvelope['roof']
  lowerCeiling?: ShapeEnvelope['ceiling']
  lowerAttic?: ShapeEnvelope['attic']
  /** Whether the outer walls and the roof of the garage are insulated, and its air loss Uv,ue (3 for a garage in Table 6 of Annexe IV §1.5.2). */
  garage?: { aueInsulation: 'INSULATED' | 'NON_INSULATED', uvUe: number, source: string }
  /** AMB-101. Between heated rooms and the garage below them: U with 0.17 m²·K/W on both faces (Annexe IV §1.3.2, Table 1, note 2). */
  garageCeiling?: { uValue: number, source: string }
  /** The glass, blinds and openings of the sunspace, and its floor. */
  sunspace?: ShapeSunspaceEnvelope
  windowTypes: Record<string, ShapeWindowType>
  junctions: {
    wallFloor: ShapeJunction
    wallRoof: ShapeJunction
    /** One for all of them, also where walls of two types meet (AMB-148). */
    outsideCorner: ShapeJunction
    insideCorner?: ShapeJunction
    intermediateFloor?: ShapeJunction
    ridge?: ShapeJunction
    /** AMB-144. The upper edge of the wall towards the attic, where it meets the slopes. */
    atticWallTop?: ShapeJunction
    /** Its foot, where it meets the ceiling below the attic. Its loss is reduced by the b of the attic, and it gets no sun. */
    atticWallFoot?: ShapeJunction
    /** The outer wall of the ground floor with the lower roof. */
    lowerWallRoof?: ShapeJunction
    /** The foot of a wall of the upper floor that stands on the ceiling of the ground floor. */
    roofStep?: ShapeJunction
    /** The walls and the roof of the garage where they meet the wall of the house. */
    garageEdge?: ShapeJunction
    /** Along the floor of heated rooms over the garage: below their outer walls, and where that floor meets the wall of the ground floor. */
    garageCeilingEdge?: ShapeJunction
    /** The ends and the roof of the sunspace where they meet the wall of the house. */
    sunspaceEdge?: ShapeJunction
    /** AMB-149. The upright edge where an inner wall meets an outer wall and interrupts its insulation (Annexe IV §5.3.1.6.2). */
    innerWall?: ShapeJunction
    /**
     * AMB-084. The same places along a party wall: the part of this house, half of a wall that two houses share alike.
     * Without them those lengths keep the junction of an outdoor wall.
     */
    partyWallFloor?: ShapeJunction
    /** With the roof above the top level, and with the lower roof. */
    partyWallRoof?: ShapeJunction
    /** The upright edge between a party wall and an outdoor wall. */
    partyWallCorner?: ShapeJunction
    /** The same edge where the joined building goes on past this house, whose wall ends against it. */
    partyWallRecess?: ShapeJunction
    /** Where the joined building ends and the wall of this house goes on outdoors. */
    partyWallStep?: ShapeJunction
  }
}

type Shaped<T> = T extends House ? Omit<T, 'geometry' | 'envelope' | 'limits' | 'installation' | 'openingStackHeight'> & {
  shape: HouseShape
  installation: ShapedFloors<ShapedInstallation<T['installation']>>
  envelope: ShapeEnvelope
  /** AMB-238. Without it the height follows from the windows that open: 1.5 m, or their real height above 4 m (Annexe III §5.13.3.2.3). */
  openingStackHeight?: T['openingStackHeight']
  /** The ceiling height and the low attic floor come from the shape. */
  limits?: { maxima: Omit<NonNullable<T['limits']>['maxima'], 'ceilingHeight' | 'finishedAtticFloorAreaBelow1p8'> }
} : never
/** A house of any supported shape with its site, constructions, equipment and starting state. */
export type ShapedHouse = Shaped<House>

export interface ShapeSurfaces {
  /** Interior footprint of the ground floor. */
  footprintM2: number
  /** Interior perimeter of the ground floor, party walls included. */
  perimeterM: number
  habitableM2: number
  volumeM3: number
  /** Every wall of every level that loses heat, with and without its openings. */
  walls: { sideId: string, level: number, grossM2: number, netM2: number }[]
  /** Only when the shape names a wall type: the same walls again, one entry for each type on a side of a level. */
  typedWalls?: TypedWall[]
  /** The same walls together, windows included. Party walls are not among them. */
  grossWallsM2: number
  partyWallsM2: number
  /** Roof windows included. */
  windowsM2: number
  /** Only with windows in the slopes. */
  roofWindowsM2?: number
  /** Flat roof, ceiling under the attic, or both slopes with their windows, above the top level. With open slopes beside an attic, all three together. */
  roofM2: number
  /** Under open slopes: the interior height at the ridge above the floor of the top level. */
  ridgeHeightM?: number
  /** Floor under less than 1.80 m, below the slopes. */
  lowFloorM2: number
  /** Mean height of the habitable rooms. */
  meanHeightM: number
  /** `intermediateFloor` leaves out what lies between two heated neighbours. The other lengths include those along party walls. */
  bridgesM: { wallFloor: number, wallRoof: number, outsideCorners: number, insideCorners: number, intermediateFloor: number, ridge: number }
  /**
   * Only with a party wall: the part of these lengths that lies along it. `corners` and `recesses` are outside corners, and
   * `steps`, where a joined building ends before this house does, come on top of them.
   */
  partyBridgesM?: { wallFloor: number, wallRoof: number, corners: number, lowerWallRoof: number, recesses: number, steps: number }
  /** Envelope of the unheated attic towards the outside. */
  atticOuterM2?: number
  /** Only with a part of the top level that is open up to the slopes. */
  openSlopes?: OpenSlopesSurfaces
  /** Only when the upper floor has its own outline. */
  step?: {
    upperFootprintM2: number
    upperPerimeterM: number
    /** Interior area of the ground floor that is not under the upper floor and its walls. */
    lowerRoofM2: number
    /** Wall of the upper floor with the lower attic behind it. */
    wallBehindAtticM2: number
    lowerWallRoofM: number
    roofStepM: number
  }
  /** Only with a garage: the wall of the house behind it, and the edges of the garage on that wall. */
  garage?: { wallM2: number, edgeM: number }
  /** Only with heated rooms over the garage: the interior area of their floor, and its edges. */
  overGarage?: { floorM2: number, edgeM: number }
  /** Only with soil against the walls: the area in the ground, and the mean depth of the underside of the floor. */
  earth?: { wallM2: number, meanDepthM: number }
  /** Only with a sunspace. */
  sunspace?: SunspaceSurfaces
  /** Only with inner walls that meet an outer wall: the length of those edges together. */
  innerWallsM?: number
  /** Only with a pergola: each that is deeper than 0. */
  pergolas?: PergolaSurfaces[]
}

export const isShaped = (input: unknown): input is ShapedHouse =>
  input !== null && typeof input === 'object' && Object.hasOwn(input, 'shape')

/** The part of a wall that is `open`, towards the outside or an unheated space, or the part that is not. */
interface Face extends Pick<DerivedHouseFace, 'orientation' | 'nearMasks'> { side: ShapeSide, level: number, grossM2: number, centreM: number, horizon: object[], open: boolean, pieces: WallPiece[] }
interface Bay extends Pick<DerivedHouseBay, 'orientation' | 'nearMasks' | 'areaM2'> {
  side: ShapeSide, opening: ShapeOpening | ShapeRoofWindow, centreM: number, horizon: object[]
  /** Only in a slope: its angle from the horizontal. */
  pitchDegrees?: number
}
/** Wall of a level that has an unheated space behind it, and not the outside. */
interface Hidden { level: number, sideId: string, areaM2: number, typeId: string | undefined, mark: string }
interface Dimensions {
  surfaces: ShapeSurfaces, widthM: number, depthM: number, faces: Face[], bays: Bay[]
  /** Walls of the upper floor with the lower attic behind them. */
  behindAttic: Hidden[]
  behindGarage: Hidden[]
  inEarth: Hidden[]
  behindSunspace: Hidden[]
  slopes: Slopes | undefined
  top: Level
}
interface Plan { outline: ShapePoint[], sides: ShapeSide[] }

/** The outline of a level: its own, or that of the house. */
const planOf = (shape: HouseShape, index: number): Plan => {
  const { outline, sides } = shape.levels[index]!
  return outline && sides ? { outline, sides } : shape
}

const without = <T extends object, K extends string>(value: T, ...keys: K[]) =>
  Object.fromEntries(Object.entries(value).filter(([key]) => !keys.includes(key as K))) as Omit<T, K>
const lowCeilingM = 1.8
const radians = Math.PI / 180
const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0)
const positive = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0
const refuse = (path: string, message: string): never => {
  throw new HouseInputError([{ code: 'UNSUPPORTED_TOPOLOGY', path, message }])
}

/** One level with the checks, inside dimensions and re-entrant masks of the drawn houses (Annexe IV §1.3.5, Annexe III §3.2.3.11). */
function dimension(shape: HouseShape, index: number, heightM: number, openings: readonly ShapeOpening[]) {
  const { outline, sides } = planOf(shape, index), at = 'shape.levels[' + index + ']'
  const level: ResidentialHouseGeometry = {
    kind: 'ORTHOGONAL_SINGLE_LEVEL', id: 'level-' + index, exteriorVertices: outline,
    faces: sides.map(({ id }) => ({ id, constructionId: 'wall', inwardOffsetM: shape.wallThicknessM, offsetSource: shape.source })),
    bays: openings.map(({ sideId, ...bay }) => ({ ...bay, faceId: sideId })),
    rotationClockwiseDegrees: shape.rotationClockwiseDegrees, interiorHeightM: heightM, exteriorHeightM: heightM + (shape.intermediateFloorM ?? 0),
    continuity: { kind: 'CONTINUOUS_OFFSET_JUNCTIONS', source: shape.source }
  }
  try {
    return deriveResidentialHouseGeometry(level, 'RIGHT_ANGLED')
  } catch (error) {
    if (error instanceof HouseGeometryError) {
      throw new HouseInputError([{ code: error.issue.code, message: error.issue.message,
        path: error.issue.inputPath !== 'house.exteriorVertices' ? at : shape.levels[index]!.outline ? at + '.outline' : 'shape.outline',
        componentId: error.issue.componentId }], error)
    }
    throw error
  }
}

const before = ({ sides }: Plan, i: number) => (i + sides.length - 1) % sides.length

function checkNeighbour(plan: Plan, i: number, path: string) {
  const { neighbour, beyond } = plan.sides[i]!, inside = insideCornersIn(plan.outline)
  if (!neighbour) return
  requireKeys(neighbour, ['startM', 'widthM', 'depthM', 'heightM'], path + '.neighbour')
  if (beyond !== 'HEATED_NEIGHBOUR') invalid(path + '.neighbour', 'Only a party wall has a joined building.')
  if (!Number.isFinite(neighbour.startM)) invalid(path + '.neighbour.startM', 'Declare where the building begins on its side, in metres.')
  for (const key of ['widthM', 'depthM', 'heightM'] as const) if (!positive(neighbour[key])) invalid(path + '.neighbour.' + key, 'Declare a positive value for the joined building.')
  if (inside.some(corner => i === corner || i === before(plan, corner))) refuse(path + '.neighbour', 'In an inside corner a joined building covers its whole side.')
}
function checkSides(plan: Plan, at: string) {
  const { outline, sides } = plan
  if (!Array.isArray(sides) || !Array.isArray(outline) || sides.length !== outline.length) {
    invalid(at + '.sides', 'Declare one side for each edge of the outline.')
  }
  checkOutline(outline, at + '.outline')
  for (const [i, side] of sides.entries()) {
    const path = at + '.sides[' + i + ']', { obstacle } = side
    requireKeys(side, ['id', 'beyond', 'obstacle', 'neighbour', 'wallTypeId'], path)
    if (side.beyond !== 'OUTSIDE' && side.beyond !== 'HEATED_NEIGHBOUR') invalid(path + '.beyond', 'Choose OUTSIDE or HEATED_NEIGHBOUR.')
    checkNeighbour(plan, i, path)
    if (!obstacle) continue
    requireKeys(obstacle, ['distanceM', 'heightM', 'leaves'], path + '.obstacle')
    if (side.beyond === 'HEATED_NEIGHBOUR') invalid(path + '.obstacle', 'A party wall receives no sun: leave out the obstacle.')
    if (!positive(obstacle.distanceM) || !positive(obstacle.heightM)) invalid(path + '.obstacle', 'Declare a positive distance and height in metres.')
  }
  if (insideCornersIn(outline).some(inside => sides[inside]!.beyond !== sides[before(plan, inside)]!.beyond)) {
    invalid(at + '.sides', 'A neighbour in an inside corner touches both of its sides.')
  }
  if (sides.every(side => side.beyond === 'HEATED_NEIGHBOUR')) invalid(at + '.sides', 'At least one side must face outside.')
}

/** An upper floor with its own outline comes with its sides and with the roof beside it. */
function checkUpperOutline(shape: HouseShape) {
  const [ground, upper] = shape.levels, { lowerRoof } = shape, path = 'shape.levels[1]'
  if (ground.outline || ground.sides) invalid('shape.levels[0]', 'The outline and the sides of the ground floor are those of the shape.')
  if (!upper?.outline && !upper?.sides) {
    if (lowerRoof) invalid('shape.lowerRoof', 'A lower roof needs an upper floor with its own outline.')
    return
  }
  if (!upper.outline || !upper.sides) return invalid(path, 'Declare the outline of the upper floor together with its sides.')
  checkSides(upper as Plan, path)
  if (shape.roof.kind === 'HEATED_GABLE') refuse('shape.roof', 'Heated rooms under the slopes are calculated over the whole ground floor only.')
  if (!lowerRoof) return
  if (lowerRoof.kind === 'FLAT') return requireKeys(lowerRoof, ['kind'], 'shape.lowerRoof')
  if (lowerRoof.kind !== 'UNHEATED_ATTIC') invalid('shape.lowerRoof.kind', 'Choose FLAT or UNHEATED_ATTIC.')
  requireKeys(lowerRoof, ['kind', 'outerM2', 'wallsBehind'], 'shape.lowerRoof')
  if (!positive(lowerRoof.outerM2)) invalid('shape.lowerRoof.outerM2', 'Declare the area of the slopes and gables of the lower attic.')
  if (!Array.isArray(lowerRoof.wallsBehind)) invalid('shape.lowerRoof.wallsBehind', 'List the walls of the upper floor that rise above the lower roof.')
}

function checkLevels(shape: HouseShape) {
  for (const [i, level] of shape.levels.entries()) {
    const path = 'shape.levels[' + i + ']'
    requireKeys(level, ['heightM', 'habitableM2', 'mainRooms', 'openings', 'outline', 'sides'], path)
    if (!positive(level.heightM) || !positive(level.habitableM2)) invalid(path, 'Declare a positive height and habitable area.')
    if (!Array.isArray(level.openings)) invalid(path + '.openings', 'List the openings, or an empty list.')
    for (const [k, opening] of level.openings.entries()) {
      checkShades(opening, path + '.openings[' + k + ']')
      if (planOf(shape, i).sides.find(side => side.id === opening.sideId)?.beyond === 'HEATED_NEIGHBOUR') invalid(path + '.openings', 'A party wall has no window.')
    }
  }
  if (shape.levels.length === 2 && !positive(shape.intermediateFloorM)) invalid('shape.intermediateFloorM', 'Declare the thickness of the floor between the levels.')
}

/** AMB-103. What stands above and beside one window. */
function checkShades({ overhang, fins, fixedSlats }: ShapeOpening, path: string) {
  const check = (shade: object, gap: 'aboveM' | 'besideM', at: string) => {
    requireKeys(shade, ['depthM', gap], at)
    const { depthM, [gap]: gapM } = shade as Record<string, unknown>
    for (const [key, value] of Object.entries({ depthM, [gap]: gapM })) {
      if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) invalid(at + '.' + key, 'Declare a distance in metres, 0 or more.')
    }
  }
  if (fixedSlats !== undefined) checkFixedSlats(fixedSlats, path + '.fixedSlats')
  if (overhang !== undefined) check(overhang, 'aboveM', path + '.overhang')
  if (fins === undefined) return
  requireKeys(fins, ['left', 'right'], path + '.fins')
  for (const side of ['left', 'right'] as const) if (fins[side] !== undefined) check(fins[side], 'besideM', path + '.fins.' + side)
}

type AtticRoof = Extract<ShapeRoof, { kind: 'UNHEATED_ATTIC' }>
function checkAttic(roof: AtticRoof) {
  if (roof.ends !== undefined && roof.ends !== 'GABLES' && roof.ends !== 'HIPS') invalid('shape.roof.ends', 'Choose GABLES or HIPS.')
  if (roof.ends === 'HIPS' && roof.openSlopes) refuse('shape.roof.ends', 'Rooms that are open up to the slopes are calculated between gables only.')
  if (roof.outerM2 !== undefined && !positive(roof.outerM2)) invalid('shape.roof.outerM2', 'Declare the area of the slopes and gables of the attic in m², or leave it out.')
  if (roof.outerM2 !== undefined && roof.openSlopes) refuse('shape.roof.outerM2', 'Beside rooms that are open up to the slopes the area of each attic follows from the shape: leave this out.')
  checkOpenSlopes(roof)
}

function checkRoof(shape: HouseShape) {
  const { roof } = shape
  if (roof?.kind === 'FLAT') return requireKeys(roof, ['kind'], 'shape.roof')
  if (roof?.kind !== 'UNHEATED_ATTIC' && roof?.kind !== 'HEATED_GABLE') invalid('shape.roof.kind', 'Choose FLAT, UNHEATED_ATTIC or HEATED_GABLE.')
  requireKeys(roof, roof.kind === 'HEATED_GABLE' ? ['kind', 'pitchDegrees', 'ridgeAlong', 'windows'] : ['kind', 'pitchDegrees', 'ends', 'outerM2', 'openSlopes'], 'shape.roof')
  if (!positive(roof.pitchDegrees) || roof.pitchDegrees >= 60) invalid('shape.roof.pitchDegrees', 'Declare a pitch between 0° and 60°.')
  if (roof.kind !== 'HEATED_GABLE') return checkAttic(roof)
  if (roof.ridgeAlong !== 'x' && roof.ridgeAlong !== 'y') invalid('shape.roof.ridgeAlong', 'Choose x or y.')
  if (shape.outline.length !== 4) refuse('shape.roof', 'Heated rooms under the slopes are calculated for a rectangle only.')
  if (shape.levels.length !== 2) refuse('shape.levels', 'Heated rooms under the slopes are calculated above a ground floor.')
  if (shape.rotationClockwiseDegrees % 90 !== 0) refuse('shape.rotationClockwiseDegrees', 'The slopes of a heated gable must face the cardinal points.')
}

function checkShape(shape: HouseShape) {
  requireKeys(shape, ['outline', 'rotationClockwiseDegrees', 'wallThicknessM', 'sides', 'levels', 'intermediateFloorM', 'roof', 'lowerRoof', 'garage', 'earth', 'sunspace', 'wallParts', 'innerWalls', 'pergolas', 'source'], 'shape')
  if (typeof shape.source !== 'string' || !shape.source.trim()) invalid('shape.source', 'Say where the dimensions come from.')
  checkSides(shape, 'shape')
  if (!Array.isArray(shape.levels) || ![1, 2].includes(shape.levels.length)) refuse('shape.levels', 'One or two heated levels are calculated.')
  checkRoof(shape)
  checkUpperOutline(shape)
  checkLevels(shape)
  if (shape.garage) checkGarage(shape.garage, shape)
  if (shape.earth) checkEarth(shape.earth, shape)
  checkWalls(shape)
  checkPergolas(shape)
}

/** A window of a gable wall stays below both slopes. */
function checkUnderSlopes(opening: ShapeOpening, start: number, end: number, eavesM: number, riseM: number, level: number) {
  const half = (end - start) / 2
  for (const at of [opening.startM, opening.startM + opening.widthM]) {
    const heightM = eavesM + riseM * (1 - Math.abs(at - start - half) / half)
    if (opening.sillM + opening.heightM > heightM + 1e-9) invalid('shape.levels[' + level + '].openings', 'Window ' + opening.id + ' reaches above the slope of the roof.')
  }
}

const netOf = ({ side, level, grossM2 }: Face, bays: readonly Bay[], shape: HouseShape) =>
  grossM2 - sum(bays.filter(bay => bay.side === side && (shape.levels[level]!.openings as object[]).includes(bay.opening)).map(bay => bay.areaM2))

/** The openings of a side of a level. A window in a slope is none of them. */
const openingsOn = ({ levels }: HouseShape, level: number, sideId: string) => levels[level]!.openings.filter(opening => opening.sideId === sideId)
/** The part of a wall of one type without its openings. */
const netOfPiece = (face: Face, piece: WallPiece, bays: readonly Bay[], shape: HouseShape) =>
  face.pieces.length === 1 ? netOf(face, bays, shape) : piece.grossM2 - openingsIn(piece, openingsOn(shape, face.level, face.side.id))
const openFace = (faces: readonly Face[], level: number, sideId: string) => faces.find(face => face.open && face.level === level && face.side.id === sideId)

const isAlong = (outline: readonly ShapePoint[], i: number, axis: 'x' | 'y') => {
  const from = outline[i]!, to = outline[(i + 1) % outline.length]!
  return axis === 'x' ? from.yM === to.yM : from.xM === to.xM
}

/** What stands against the house: the garage, and a joined building that ends before or after its side. */
function besideHouse(shape: HouseShape): { corners: ShapePoint[], heightM: number }[] {
  const { garage, outline, sides, levels } = shape
  const joined = [shape, ...levels.flatMap(({ outline, sides }) => outline && sides ? [{ outline, sides }] : [])].flatMap(plan => plan.sides.flatMap(({ neighbour }, i) =>
    neighbour ? [{ corners: garageOn(plan.outline, i, neighbour.startM, neighbour.widthM, neighbour.depthM), heightM: neighbour.heightM }] : []))
  return garage ? [...joined, { corners: garageOn(outline, sides.findIndex(({ id }) => id === garage.sideId), garage.startM, garage.widthM, garage.depthM), heightM: garage.heightM }] : joined
}

/**
 * AMB-094 and AMB-084. A garage or a joined building as a horizon of 36 sectors (Annexe III §3.2.3.14, Figure 10), seen from the
 * middle of an opening: in the middle of each sector, the highest angle at which that direction first meets one of them.
 */
function besideHorizon(boxes: ReturnType<typeof besideHouse>, own: readonly ShapePoint[], ownSides: readonly ShapeSide[], opening: ShapeOpening, elevation: number): object[] {
  const seen = boxes.map(({ corners, heightM }) => ({ corners, above: heightM - elevation - opening.sillM - opening.heightM / 2 })).filter(({ above }) => above > 0)
  if (!seen.length) return []
  const i = ownSides.findIndex(({ id }) => id === opening.sideId), from = own[i]!, to = own[(i + 1) % own.length]!
  const length = Math.hypot(to.xM - from.xM, to.yM - from.yM), x = (to.xM - from.xM) / length, y = (to.yM - from.yM) / length
  const middle = opening.startM + opening.widthM / 2, eye = { xM: from.xM + x * middle, yM: from.yM + y * middle }
  const horizon = Array.from({ length: 36 }, (_, sector) => {
    // Clockwise from the normal (y, -x) of the side.
    const angle = (-175 + 10 * sector) * radians, cos = Math.cos(angle), sin = Math.sin(angle)
    if (cos <= 0) return 0
    return Math.max(...seen.map(({ corners, above }) => {
      const far = distanceTo(corners, eye, { xM: y * cos - x * sin, yM: -x * cos - y * sin })
      return far === undefined ? 0 : Math.atan(above / far) / radians
    }))
  })
  return horizon.some(angle => angle > 0) ? [{ kind: 'permanent', horizon }] : []
}

/** Every wall and opening of every level, with its height above the ground floor. A gable goes up to the ridge. */
function lift(shape: HouseShape, slopes: Slopes | undefined) {
  const faces: Face[] = [], bays: Bay[] = [], boxes = besideHouse(shape), shade = houseShade(shape), { span, rise } = slopes ?? { span: 0, rise: 0 }
  let elevation = 0
  for (const [index, level] of shape.levels.entries()) {
    const { outline, sides } = planOf(shape, index)
    const under = index === shape.levels.length - 1 ? slopes : undefined, isGable = (sideId: string) => under?.gables.includes(sideId) ?? false
    const plain = dimension(shape, index, level.heightM, level.openings.filter(({ sideId }) => !isGable(sideId)))
    const high = under && dimension(shape, index, level.heightM + rise, level.openings.filter(({ sideId }) => isGable(sideId)))
    for (const [i, face] of plain.faces.entries()) {
      const side = sides[i]!, party = partyOf(planOf(shape, index), plain, i), grossM2 = face.interiorLengthM * level.heightM + (isGable(side.id) ? span * rise / 2 : 0)
      const behind = party && { start: party.start - face.opposingStartM, end: party.end - face.opposingStartM }
      const partyM2 = behind ? (behind.end - behind.start) * level.heightM + (isGable(side.id) ? gableArea(behind, span, rise) : 0) : 0
      const centreM = elevation + level.heightM / 2
      const common = { side, level: index, orientation: face.orientation, nearMasks: face.nearMasks, centreM, horizon: shade(index, i, face.exteriorLengthM / 2, centreM) }
      if (!party || grossM2 - partyM2 > 1e-9) {
        const { opposingStartM: startM, opposingEndM: endM } = face, from = outline[i]!, to = outline[(i + 1) % outline.length]!
        const areaOf = ({ start, end }: { start: number, end: number }) => (end - start) * level.heightM +
          (isGable(side.id) ? gableArea({ start: start - startM, end: end - startM }, span, rise) : 0)
        const pieces = wallPieces(shape, index, side, { lengthM: Math.hypot(to.xM - from.xM, to.yM - from.yM), opposed: { startM, endM }, grossM2: grossM2 - partyM2, areaOf, party })
        faces.push({ ...common, open: true, grossM2: grossM2 - partyM2, pieces })
      }
      if (party) faces.push({ ...common, open: false, grossM2: partyM2, pieces: [] })
    }
    const measured = [...plain.bays, ...high?.bays ?? []]
    for (const opening of level.openings) {
      const bay = measured.find(({ id }) => id === opening.id)!, face = plain.faces.find(({ id }) => id === bay.faceId)!
      if (isGable(bay.faceId)) checkUnderSlopes(opening, face.opposingStartM, face.opposingEndM, level.heightM, rise, index)
      const at = sides.findIndex(({ id }) => id === bay.faceId), centreM = elevation + bay.sillM + bay.heightM / 2
      bays.push({ side: sides[at]!, opening, orientation: bay.orientation, nearMasks: bay.nearMasks,
        areaM2: bay.areaM2, centreM,
        horizon: [...besideHorizon(boxes, outline, sides, opening, elevation), ...shade(index, at, bay.startM + bay.widthM / 2, centreM)] })
    }
    if (under) bays.push(...inSlopes(shape, under, planOf(shape, index), plain.faces, elevation + level.heightM))
    elevation += level.heightM + (shape.intermediateFloorM ?? 0)
  }
  return { faces, bays }
}

const overlap = (a: ShapeRoofWindow, b: ShapeRoofWindow) => a.sideId === b.sideId &&
  a.startM < b.startM + b.widthM - 1e-9 && b.startM < a.startM + a.widthM - 1e-9 && a.upM < b.upM + b.heightM - 1e-9 && b.upM < a.upM + a.heightM - 1e-9

/** What a window in a slope says of itself, without the measures of the roof. */
function checkRoofWindows({ windows, eaves, windowsPath: path }: Slopes, { levels }: HouseShape) {
  if (!Array.isArray(windows)) return invalid(path, 'List the windows in the slopes, or leave this out.')
  const taken = new Set(levels.flatMap(({ openings }) => openings.map(({ id }) => id)))
  for (const [i, window] of windows.entries()) {
    const at = path + '[' + i + ']', { id, sideId } = window
    requireKeys(window, ['id', 'sideId', 'typeId', 'startM', 'upM', 'widthM', 'heightM'], at)
    if (typeof id !== 'string' || !id || taken.has(id)) invalid(at + '.id', 'Give each window its own id.')
    taken.add(id)
    if (!eaves.some(side => side.sideId === sideId)) invalid(at + '.sideId', 'Name the side at the eaves below the slope.')
    if (!positive(window.widthM) || !positive(window.heightM)) invalid(at, 'Declare a positive width and height in metres.')
    if (windows.slice(0, i).some(other => overlap(other, window))) invalid(at, 'Window ' + id + ' lies over another one.')
  }
}

/**
 * AMB-097. The windows in the slopes, measured in the plane of the roof between interior faces. The obstacle of the side below shades
 * them as it shades the wall, from their own middle: higher than the eaves and further back.
 */
function inSlopes(shape: HouseShape, slopes: Slopes, { sides }: Plan, faces: readonly Pick<DerivedHouseFace, 'orientation'>[], eavesM: number): Bay[] {
  if (slopes.windows === undefined) return []
  checkRoofWindows(slopes, shape)
  const pitch = slopes.pitchDegrees * radians
  return slopes.windows.map((opening, i) => {
    const at = sides.findIndex(({ id }) => id === opening.sideId), side = sides[at]!, below = slopes.eaves.find(({ sideId }) => sideId === opening.sideId)!
    const { startM, upM, widthM, heightM } = opening
    if (!(startM >= below.start - 1e-9 && startM + widthM <= below.end + 1e-9 && upM >= -1e-9 && upM + heightM <= slopes.rakeM + 1e-9)) {
      invalid(slopes.windowsPath + '[' + i + ']', 'Window ' + opening.id + ' reaches outside the slope above the rooms.')
    }
    const middleM = upM + heightM / 2, centreM = eavesM + middleM * Math.sin(pitch), { obstacle } = side
    const backM = shape.wallThicknessM + middleM * Math.cos(pitch)
    const seen = obstacle ? { ...side, obstacle: { ...obstacle, distanceM: obstacle.distanceM + backM } } : side
    return { side, opening, orientation: faces[at]!.orientation, nearMasks: [], areaM2: widthM * heightM, centreM,
      horizon: horizonOf(seen, centreM), pitchDegrees: slopes.pitchDegrees }
  })
}

type Level = ReturnType<typeof dimension>
/** The part of side i that has a joined house behind it. */
function partyOf({ sides, outline }: Plan, { faces }: Level, i: number): PartySpan | undefined {
  const side = sides[i]!, from = outline[i]!, to = outline[(i + 1) % outline.length]!, face = faces[i]!
  if (side.beyond !== 'HEATED_NEIGHBOUR') return undefined
  const party = partySpan(side.neighbour, Math.hypot(to.xM - from.xM, to.yM - from.yM), { start: face.opposingStartM, end: face.opposingEndM })
  if (!(party.end - party.start > 1e-6)) invalid('shape', 'The joined building of side ' + side.id + ' does not touch the rooms behind it.')
  return party
}
/** The interior corners before rotation, from the exterior ones and the ends of the opposed faces. */
function levelPlan(shape: HouseShape, index: number, { faces }: Level): LevelPlan {
  const { outline } = planOf(shape, index)
  const interior = outline.map((from, i) => {
    const to = outline[(i + 1) % outline.length]!, length = Math.hypot(to.xM - from.xM, to.yM - from.yM), { opposingStartM } = faces[i]!
    const x = (to.xM - from.xM) / length, y = (to.yM - from.yM) / length
    return { xM: from.xM + x * opposingStartM - y * shape.wallThicknessM, yM: from.yM + y * opposingStartM + x * shape.wallThicknessM }
  })
  return { exterior: outline, interior, opposed: faces.map(face => ({ startM: face.opposingStartM, endM: face.opposingEndM })) }
}

const faults: Record<StepFault, string> = {
  OVERHANG: 'The upper floor must stand on the ground floor or on the garage everywhere. Rooms above the open air are not calculated.',
  NO_LOWER_ROOF: 'The upper floor covers the whole ground floor: leave out its outline, its sides and the lower roof.',
  NARROW: 'A wall of the upper floor stands above the outer wall of the ground floor, or steps back, or goes out over the garage, by the thickness of a wall or more.'
}

type LowerAttic = Extract<ShapeLowerRoof, { kind: 'UNHEATED_ATTIC' }>
/** AMB-093. What the lower attic hides of each wall above it, by type. */
function behindLowerAttic(shape: HouseShape, entries: LowerAttic['wallsBehind'], above: readonly { side: ShapeSide, lengthM: number }[], faces: readonly Face[]): Hidden[] {
  const path = 'shape.lowerRoof.wallsBehind', behind: Hidden[] = []
  for (const [i, entry] of entries.entries()) {
    requireKeys(entry, ['sideId', 'areaM2', 'wallTypeId'], path + '[' + i + ']')
    const wall = above.find(({ side }) => side.id === entry.sideId)
    if (!wall) return invalid(path + '[' + i + ']', 'Name each side of the upper floor above the lower roof once.')
    const { pieces } = openFace(faces, 1, entry.sideId)!, only = pieces.length === 1
    const piece = pieces.find(({ typeId }) => typeId === entry.wallTypeId || only && entry.wallTypeId === undefined)
    if (!piece) return invalid(path + '[' + i + '].wallTypeId', 'Name a wall type that side ' + entry.sideId + ' has on the upper floor.')
    if (behind.some(({ sideId, typeId }) => sideId === entry.sideId && typeId === piece.typeId)) {
      invalid(path + '[' + i + ']', 'Name each side of the upper floor above the lower roof once' + (only ? '.' : ' for each of its wall types.'))
    }
    const taken = sum(behind.filter(({ sideId }) => sideId === entry.sideId).map(({ areaM2 }) => areaM2))
    const mostM2 = Math.min(wall.lengthM * shape.levels[1]!.heightM - taken, only ? Infinity : piece.grossM2)
    if (!Number.isFinite(entry.areaM2) || entry.areaM2 < 0 || entry.areaM2 > mostM2 + 1e-9) {
      invalid(path + '[' + i + '].areaM2', 'Declare between 0 and ' + mostM2.toFixed(2) + ' m² for side ' + entry.sideId + '.')
    }
    behind.push({ level: 1, sideId: entry.sideId, areaM2: entry.areaM2, typeId: piece.typeId, mark: piece.mark })
  }
  for (const { side: { id } } of above) for (const { typeId } of openFace(faces, 1, id)!.pieces) {
    if (behind.some(hidden => hidden.sideId === id && hidden.typeId === typeId)) continue
    const of = behind.some(({ sideId }) => sideId === id) ? ' of type ' + (typeId ?? '`wall`') : ''
    invalid(path, 'Say how much of the wall' + of + ' of side ' + id + ' the lower attic hides. It can be 0.')
  }
  return behind
}

/** AMB-093. Where the upper floor steps back, and what the lower attic hides of its walls. */
function stepOf(shape: HouseShape, ground: Level, upper: Level, faces: readonly Face[]): ShapeStep & { behind: Hidden[] } {
  const step = stepBetween(levelPlan(shape, 0, ground), levelPlan(shape, 1, upper), shape.wallThicknessM, garageCorners(shape))
  if (typeof step === 'string') return refuse('shape.levels[1].outline', faults[step])
  if (step.lowerRoofM2 && !shape.lowerRoof) invalid('shape.lowerRoof', 'Declare the roof over the part of the ground floor that is not under the upper floor.')
  if (!step.lowerRoofM2 && shape.lowerRoof) invalid('shape.lowerRoof', 'The upper floor covers the whole ground floor: leave out the lower roof.')
  if (step.overM2 && shape.garage!.heightM < shape.levels[0].heightM - 1e-9) refuse('shape.garage.heightM', 'Under heated rooms the garage reaches at least the ceiling of the ground floor.')
  const { sides } = planOf(shape, 1), { lowerRoof } = shape
  const above = sides.flatMap((side, i) => step.stepsM[i]! > 0 ? [{ side, lengthM: step.stepsM[i]! }] : [])
  for (const { side } of above) if (side.beyond === 'HEATED_NEIGHBOUR') invalid('shape.levels[1].sides', 'Side ' + side.id + ' rises above the lower roof, so it has no neighbour.')
  if (lowerRoof?.kind !== 'UNHEATED_ATTIC') return { ...step, behind: [] }
  const behind = behindLowerAttic(shape, lowerRoof.wallsBehind, above, faces)
  if (lowerRoof.outerM2 < step.lowerRoofM2) invalid('shape.lowerRoof.outerM2', 'The slopes cover the ' + step.lowerRoofM2.toFixed(2) + ' m² of ceiling below them.')
  return { ...step, behind }
}

/** The outline of the garage on the ground. */
const garageCorners = ({ garage, outline, sides }: HouseShape) => garage &&
  garageOn(outline, sides.findIndex(({ id }) => id === garage.sideId), garage.startM, garage.widthM, garage.depthM)

/** What of the shape needs only the garage itself. */
function checkGarage(garage: ShapeGarage, shape: HouseShape) {
  const path = 'shape.garage', [ground, upper] = shape.levels
  requireKeys(garage, ['sideId', 'startM', 'widthM', 'depthM', 'heightM', 'outerM2'], path)
  if (!Number.isFinite(garage.startM)) invalid(path + '.startM', 'Declare where the garage begins on its side, in metres.')
  for (const key of ['widthM', 'depthM', 'heightM', 'outerM2'] as const) if (!positive(garage[key])) invalid(path + '.' + key, 'Declare a positive value for the garage.')
  if (!shape.sides.some(({ id }) => id === garage.sideId)) invalid(path + '.sideId', 'Name a side of the ground floor.')
  if (upper && garage.heightM > ground.heightM + shape.intermediateFloorM! + 1e-9) {
    refuse(path + '.heightM', 'A garage that rises along the upper floor is not calculated.')
  }
}

/** AMB-147. How much of each type of a ground-floor wall stands behind these stretches of its side, `wholeM` in all. */
function behindSpans(shape: HouseShape, ground: Level, faces: readonly Face[], sideId: string, spans: readonly { start: number, end: number }[], wholeM: number) {
  const { pieces } = openFace(faces, 0, sideId)!, i = shape.sides.findIndex(({ id }) => id === sideId), { opposingStartM: startM, opposingEndM: endM } = ground.faces[i]!
  const from = shape.outline[i]!, to = shape.outline[(i + 1) % shape.outline.length]!, sideM = Math.hypot(to.xM - from.xM, to.yM - from.yM)
  return pieces.map(piece => ({ level: 0, sideId, typeId: piece.typeId, mark: piece.mark,
    lengthM: pieces.length === 1 ? wholeM : sum(spans.map(span => lengthBehind(piece, span, sideM, { startM, endM }))) })).filter(({ lengthM }) => lengthM > 1e-9)
}

/** AMB-094. The walls of the ground floor behind the garage, and the edges of the garage on them. */
function garageOf(shape: HouseShape, ground: Level, faces: readonly Face[], open: readonly string[]): { behind: (Hidden & { lengthM: number })[], measured: Pick<ShapeSurfaces, 'garage'> } {
  const { garage, sides } = shape
  if (!garage) return { behind: [], measured: {} }
  const [level] = shape.levels
  const contacts = contactsOf(levelPlan(shape, 0, ground), garageCorners(shape)!)
  if (!contacts) return refuse('shape.garage', 'The garage would stand in the house.')
  const heightM = Math.min(garage.heightM, level.heightM), touched = contacts.flatMap((contact, i) => contact.lengthM > 0 ? [{ ...contact, side: sides[i]! }] : [])
  if (!touched.some(({ side }) => side.id === garage.sideId)) return invalid('shape.garage', 'The garage does not touch the rooms behind its side.')
  for (const { side, spans } of touched) {
    if (open.includes(side.id) && garage.heightM > level.heightM + 1e-9) refuse('shape.garage.heightM', 'The garage rises along the gable of the rooms under the slopes, above their eaves. That is not calculated.')
    if (side.beyond === 'HEATED_NEIGHBOUR') invalid('shape.garage', 'Side ' + side.id + ' is a party wall, so it has no garage.')
    const hidden = level.openings.find(opening => opening.sideId === side.id && opening.sillM < garage.heightM &&
      spans.some(({ start, end }) => opening.startM < end - 1e-9 && opening.startM + opening.widthM > start + 1e-9))
    if (hidden) refuse('shape.levels[0].openings', 'Opening ' + hidden.id + ' lies behind the garage. Openings towards an unheated space are not calculated.')
  }
  const total = (value: (contact: GarageContact) => number) => sum(touched.map(value))
  // Above the ceiling, its roof meets the edge of the floor or roof of the house, which has its own junction. A gable goes on there.
  const topM = garage.heightM < level.heightM - 1e-9 ? total(({ lengthM }) => lengthM) : sum(touched.filter(({ side }) => open.includes(side.id)).map(({ lengthM }) => lengthM))
  return {
    behind: touched.flatMap(({ side, lengthM, spans }) => behindSpans(shape, ground, faces, side.id, spans, lengthM)
      .map(({ lengthM, ...piece }) => ({ ...piece, areaM2: lengthM * heightM, lengthM }))),
    measured: { garage: { wallM2: total(({ lengthM }) => lengthM) * heightM, edgeM: total(({ ends }) => ends) * heightM + topM } }
  }
}

/** What of the shape needs only the soil itself. */
function checkEarth(earth: ShapeEarth, { sides, levels: [ground] }: HouseShape) {
  const path = 'shape.earth'
  requireKeys(earth, ['floorThicknessM', 'sides'], path)
  if (!positive(earth.floorThicknessM)) invalid(path + '.floorThicknessM', 'Declare a positive thickness of the floor on the ground.')
  if (!Array.isArray(earth.sides) || !earth.sides.length) return invalid(path + '.sides', 'List the sides with soil against them, or leave out the soil.')
  for (const [i, entry] of earth.sides.entries()) {
    const at = path + '.sides[' + i + ']', { sideId, heightM } = entry
    requireKeys(entry, ['sideId', 'heightM'], at)
    const side = sides.find(({ id }) => id === sideId)
    if (!side || earth.sides.findIndex(other => other.sideId === sideId) !== i) invalid(at + '.sideId', 'Name each side of the ground floor once.')
    if (side!.beyond === 'HEATED_NEIGHBOUR') invalid(at + '.sideId', 'Side ' + sideId + ' is a party wall, so it has no soil.')
    if (!positive(heightM) || heightM > ground.heightM + 1e-9) invalid(at + '.heightM', 'Declare a height up to the ceiling of the ground floor.')
    const low = ground.openings.find(opening => opening.sideId === sideId && opening.sillM < heightM - 1e-9)
    if (low) refuse('shape.levels[0].openings', 'Opening ' + low.id + ' begins below the soil on side ' + sideId + '.')
  }
}

/**
 * AMB-102. The part of each wall in the ground, beside what the garage takes of it, and the mean depth z of the underside of the
 * floor along the whole perimeter (Annexe IV §4.3.1.2.2.1.4). A side without soil counts with the thickness of the floor alone.
 */
function earthOf({ earth }: HouseShape, ground: Level, faces: readonly Face[], behindGarage: ReturnType<typeof garageOf>['behind']): { inEarth: Hidden[], measured: Pick<ShapeSurfaces, 'earth'> } {
  if (!earth) return { inEarth: [], measured: {} }
  const inEarth = earth.sides.flatMap(({ sideId, heightM }) => {
    const { pieces } = openFace(faces, 0, sideId)!, wholeM = ground.faces.find(({ id }) => id === sideId)!.interiorLengthM
    const left = pieces.map(({ typeId, mark, interior }) => {
      const taken = behindGarage.find(hidden => hidden.sideId === sideId && hidden.typeId === typeId)?.lengthM ?? 0
      return { typeId, mark, lengthM: (pieces.length === 1 ? wholeM : sum(interior.map(({ start, end }) => end - start))) - taken }
    }).filter(({ lengthM }) => lengthM > 1e-6)
    if (!left.length) invalid('shape.earth.sides', 'The garage covers side ' + sideId + ', which leaves no wall for the soil.')
    return left.map(({ lengthM, ...piece }) => ({ ...piece, level: 0, sideId, areaM2: lengthM * heightM }))
  })
  const wallM2 = sum(inEarth.map(({ areaM2 }) => areaM2))
  return { inEarth, measured: { earth: { wallM2, meanDepthM: wallM2 / ground.groundPerimeterM + earth.floorThicknessM } } }
}

/** AMB-104 and AMB-147. The wall behind the sunspace, without its windows, by type. */
function behindSunspaceOf(shape: HouseShape, ground: Level, faces: readonly Face[], measured: SunspaceSurfaces | undefined): Hidden[] {
  const { sunspace, levels: [level] } = shape
  if (!sunspace || !measured) return []
  const { sideId, startM, widthM } = sunspace, { pieces } = openFace(faces, 0, sideId)!, heightM = Math.min(sunspace.heightM, level.heightM)
  if (pieces.length === 1) return [{ level: 0, sideId, areaM2: measured.wallM2, typeId: pieces[0]!.typeId, mark: '' }]
  const windows = level.openings.filter(({ id }) => measured.windowIds.includes(id))
  return behindSpans(shape, ground, faces, sideId, [{ start: startM, end: startM + widthM }], 0).map(({ lengthM, ...piece }) =>
    ({ ...piece, areaM2: Math.max(0, lengthM * heightM - openingsIn(pieces.find(({ typeId }) => typeId === piece.typeId)!, windows)) }))
}

/** AMB-149. The edges of inner walls on outer walls. A party wall has none (Annexe IV §1.3.4). */
function innerWallsOf({ innerWalls }: HouseShape, faces: readonly Face[]): Pick<ShapeSurfaces, 'innerWallsM'> {
  for (const [i, { sideId, level }] of (innerWalls ?? []).entries()) {
    if (!openFace(faces, level, sideId)) invalid('shape.innerWalls[' + i + '].sideId', 'Side ' + sideId + ' is a party wall, so an inner wall loses no heat there.')
  }
  return innerWalls?.length ? { innerWallsM: sum(innerWalls.map(({ lengthM }) => lengthM)) } : {}
}

/** AMB-147. The walls that lose heat, by type, when the shape names one. */
const typedWallsOf = (shape: HouseShape, faces: readonly Face[], bays: readonly Bay[]): Pick<ShapeSurfaces, 'typedWalls'> => usesTypes(shape) ? { typedWalls: faces.flatMap(face =>
  face.pieces.map(piece => ({ ...(piece.typeId === undefined ? {} : { wallTypeId: piece.typeId }), sideId: face.side.id, level: face.level, grossM2: piece.grossM2,
    netM2: netOfPiece(face, piece, bays, shape), spans: piece.exterior.map(({ start, end }) => ({ startM: start, endM: end })) }))) } : {}

/** The vertical junctions of a level. Two party walls that meet have no outside corner. A corner with one of them keeps its bridge. */
function cornersOf(plan: Plan, level: Level) {
  const { sides } = plan, outdoors = (id: string) => sides.find(side => side.id === id)?.beyond === 'OUTSIDE'
  const inside = insideCornersIn(plan.outline), parties = sides.map((_, i) => partyOf(plan, level, i))
  const kinds = sides.flatMap((_, i) => inside.includes(i) ? [] : [cornerKind(parties[before(plan, i)]?.atEnd, parties[i]?.atStart)])
  const count = (...wanted: string[]) => kinds.filter(kind => wanted.includes(kind)).length
  return { outside: count('OPEN', 'PARTY', 'RECESS'), party: count('PARTY'), recess: count('RECESS'),
    inside: level.junctions.filter(({ kind, faceIds }) => kind === 'REENTRANT_VERTICAL' && faceIds.some(outdoors)).length,
    steps: sum(parties.map(party => party ? [party.atStart, party.atEnd].filter(end => end === 'SHORT').length : 0)) }
}

/** How much of these lengths, one for each side, lies along party walls: of the whole interior length unless others are given. */
const alongParty = (plan: Plan, level: Level, lengths = level.faces.map(face => face.interiorLengthM)) => sum(lengths.map((length, i) => {
  const party = partyOf(plan, level, i)
  return party ? length * (party.end - party.start) / level.faces[i]!.interiorLengthM : 0
}))
const partyEdges = (partyBridgesM: NonNullable<ShapeSurfaces['partyBridgesM']>) => Object.values(partyBridgesM).some(length => length > 0) ? { partyBridgesM } : {}

/**
 * AMB-084. Along each side of the upper floor, the edge of the floor between the levels, where the wall below or above it looks
 * outdoors or on an unheated space (Annexe IV §1.3.4). Between two heated neighbours no wall of that junction does.
 */
function floorEdge(shape: HouseShape, ground: Level, upper: Level, elsewhereM: readonly number[] = []): number {
  const [below, above] = [planOf(shape, 0), planOf(shape, 1)]
  const line = ({ outline }: Plan, i: number) => {
    const from = outline[i]!, to = outline[(i + 1) % outline.length]!, upright = from.yM !== to.yM
    // The direction of the side, how far it lies from the origin across it, and where it begins along it.
    return upright ? { way: Math.sign(to.yM - from.yM), upright, at: from.xM, start: from.yM } : { way: Math.sign(to.xM - from.xM), upright, at: from.yM, start: from.xM }
  }
  /** The part of side i of a level behind a joined house, as a stretch of its line. */
  const party = (plan: Plan, level: Level, i: number) => {
    const span = partyOf(plan, level, i), { way, start } = line(plan, i)
    return span && (way > 0 ? { start: start + span.start, end: start + span.end } : { start: start - span.end, end: start - span.start })
  }
  return sum(upper.faces.map(({ interiorLengthM }, i) => {
    const mine = party(above, upper, i), here = line(above, i)
    const hidden = mine ? sum(below.sides.map((_, k) => {
      const there = line(below, k), other = party(below, ground, k)
      return other && here.way === there.way && here.upright === there.upright && Math.abs(here.at - there.at) < 1e-6 ? shared(mine, other) : 0
    })) : 0
    return Math.max(0, interiorLengthM - (elsewhereM[i] ?? 0) - hidden)
  }))
}

/**
 * The rectangle with the area and the perimeter of a level. Every outline with right angles has one: its perimeter is at least that of
 * the rectangle around it, and its area at most. Without right angles that can fail, and the area would then be wrong.
 */
function hostSides(outline: readonly ShapePoint[], { floorAreaM2, groundPerimeterM, faces }: Level) {
  const quarter = groundPerimeterM / 4, square = quarter * quarter - floorAreaM2, spread = Math.sqrt(Math.max(0, square))
  if (square < -1e-9) refuse('shape.outline', 'No rectangle has the area and the perimeter of this outline.')
  const alongX = faces.find((_, i) => isAlong(outline, i, 'x'))!.interiorLengthM
  const alongY = faces.find((_, i) => isAlong(outline, i, 'y'))!.interiorLengthM
  const [widthM, depthM] = outline.length === 4 ? [alongX, alongY] : [quarter + spread, quarter - spread]
  return { widthM, depthM }
}

/** Where a joined building ends against a gable, that junction goes on above the eaves, up to the slope. */
const underSlopes = (plan: Plan, level: Level, slopes: Slopes | undefined) => slopes ? sum(level.faces.map(({ opposingStartM, opposingEndM }, i) => {
  const party = slopes.gables.includes(plan.sides[i]!.id) ? partyOf(plan, level, i) : undefined
  const ends = party ? [...(party.atStart === 'SHORT' ? [party.start] : []), ...(party.atEnd === 'SHORT' ? [party.end] : [])] : []
  return sum(ends.map(at => Math.min(at - opposingStartM, opposingEndM - at))) * Math.tan(slopes.pitchDegrees * radians)
})) : 0
/** The edges of the roof along party walls. */
const partyRoof = (plan: Plan, level: Level, slopes: Slopes | undefined) =>
  alongParty(plan, level, roofEdges(slopes, plan.sides.map(({ id }) => id), level.faces.map(face => face.interiorLengthM)))

/** The junctions of a house with one outline on every level. */
function edgesOf(shape: HouseShape, ground: Level, slopes: Slopes | undefined): Pick<ShapeSurfaces, 'bridgesM' | 'partyBridgesM'> {
  const { levels } = shape, corners = cornersOf(shape, ground), heightM = sum(levels.map(level => level.heightM))
  return {
    bridgesM: {
      wallFloor: ground.groundPerimeterM, wallRoof: roofEdgeM(slopes, ground.groundPerimeterM), ridge: slopes?.ridgeM ?? 0,
      intermediateFloor: levels.length === 2 && !levels[1].outline ? floorEdge(shape, ground, ground) : 0,
      outsideCorners: corners.outside * heightM, insideCorners: corners.inside * heightM
    },
    ...partyEdges({ wallFloor: alongParty(shape, ground), wallRoof: partyRoof(shape, ground, slopes), lowerWallRoof: 0,
      corners: corners.party * heightM, recesses: corners.recess * heightM, steps: corners.steps * heightM + underSlopes(shape, ground, slopes) })
  }
}

/**
 * The floor under 1.80 m along both eaves, and the mean height of the rest of the top level, from two straight slopes. AMB-146: beside
 * an attic both heights count by their area.
 */
function headroom(eavesM: number, slopes: Slopes | undefined, topM2: number) {
  if (!slopes) return { lowFloorM2: 0, topMeanM: eavesM }
  const { whole, span, rise, ridgeM, floorM2, pitchDegrees } = slopes
  if (!whole) {
    if (eavesM < lowCeilingM) refuse('shape.levels', 'Beside the rooms under open slopes, those below the attic need a ceiling of at least 1.80 m.')
    return { lowFloorM2: 0, topMeanM: eavesM + floorM2 * rise / 2 / topM2 }
  }
  const lowWidth = Math.min(span / 2, Math.max(0, lowCeilingM - eavesM) / Math.tan(pitchDegrees * radians))
  return { lowFloorM2: 2 * lowWidth * ridgeM, topMeanM: (Math.max(lowCeilingM, eavesM) + eavesM + rise) / 2 }
}

const roofAreaOf = (slopes: Slopes | undefined, topM2: number) => !slopes ? topM2 : 2 * slopes.ridgeM * slopes.rakeM + sum(slopes.attics.map(({ ceilingM2 }) => ceilingM2))
function atticAreaOf(shape: HouseShape, topPlan: Level, slopes: Slopes | undefined): Pick<ShapeSurfaces, 'atticOuterM2'> {
  if (shape.roof.kind !== 'UNHEATED_ATTIC' || slopes?.whole) return {}
  return { atticOuterM2: slopes ? sum(slopes.attics.map(({ outerM2 }) => outerM2)) : atticOuter(levelPlan(shape, shape.levels.length - 1, topPlan), topPlan, shape.roof) }
}

/** The slopes over heated rooms of the top level, on its own outline. */
const slopesOver = (shape: HouseShape, index: number, top: Level) => slopesOf(shape.roof, { plan: levelPlan(shape, index, top),
  sideIds: planOf(shape, index).sides.map(({ id }) => id), lengths: top.faces.map(face => face.interiorLengthM), areaM2: top.floorAreaM2, wallM: shape.wallThicknessM })

function measure(shape: HouseShape): Dimensions {
  checkShape(shape)
  const { outline } = shape, last = shape.levels.length - 1, topLevel = shape.levels.at(-1)!
  // A window of a gable goes above the eaves. `lift` measures every opening against its own wall.
  const ground = dimension(shape, 0, shape.levels[0].heightM, last === 0 && isOpen(shape.roof) ? [] : shape.levels[0].openings)
  const footprintM2 = ground.floorAreaM2, perimeterM = ground.groundPerimeterM
  const upperPlan = shape.levels[1]?.outline ? dimension(shape, 1, topLevel.heightM, []) : undefined
  const topPlan = upperPlan ?? ground, topM2 = topPlan.floorAreaM2, slopes = slopesOver(shape, last, topPlan)
  const { faces, bays } = lift(shape, slopes)
  const heightM = sum(shape.levels.map(level => level.heightM)), { lowFloorM2, topMeanM } = headroom(topLevel.heightM, slopes, topM2)
  const heights = shape.levels.map((level, i) => i === last ? topMeanM : level.heightM)
  const habitableM2 = sum(shape.levels.map(level => level.habitableM2))
  const outsideOnly = faces.filter(({ open }) => open)
  const surfaces: ShapeSurfaces = {
    footprintM2, perimeterM, habitableM2, volumeM3: footprintM2 * heightM + aboveEaves(slopes),
    walls: outsideOnly.map(face => ({ sideId: face.side.id, level: face.level, grossM2: face.grossM2, netM2: netOf(face, bays, shape) })),
    grossWallsM2: sum(outsideOnly.map(face => face.grossM2)), partyWallsM2: sum(faces.filter(({ open }) => !open).map(face => face.grossM2)),
    windowsM2: sum(bays.map(bay => bay.areaM2)), roofM2: roofAreaOf(slopes, topM2),
    ...(slopes ? { ridgeHeightM: topLevel.heightM + slopes.rise } : {}),
    ...(slopes?.windows ? { roofWindowsM2: sum(bays.filter(bay => bay.pitchDegrees !== undefined).map(bay => bay.areaM2)) } : {}), lowFloorM2,
    meanHeightM: sum(shape.levels.map((level, i) => level.habitableM2 * heights[i]!)) / habitableM2,
    ...edgesOf(shape, ground, slopes), ...atticAreaOf(shape, topPlan, slopes), ...openSurfaces(shape, slopes)
  }
  const step = upperPlan && stepOf(shape, ground, topPlan, faces), behindAttic = step ? step.behind : []
  if (step) Object.assign(surfaces, stepped(shape, surfaces, step, ground, topPlan, slopes))
  // The gables that rise above the ceiling height of a house of one storey, behind a garage or a sunspace.
  const openGables = last === 0 ? slopes?.gables ?? [] : []
  const { behind: behindGarage, measured } = garageOf(shape, ground, faces, openGables)
  const { inEarth, measured: soil } = earthOf(shape, ground, faces, behindGarage)
  Object.assign(surfaces, measured, soil, sunspaceOf(shape, levelPlan(shape, 0, ground), besideHouse(shape), openGables), typedWallsOf(shape, faces, bays), innerWallsOf(shape, faces))
  Object.assign(surfaces, pergolasOf(shape, surfaces.sunspace))
  checkHabitable(shape, footprintM2, topM2 - surfaces.lowFloorM2)
  // The rectangle of the larger floor holds the habitable area of both. `placeGround` then gives the slab its own measures.
  const { widthM, depthM } = topM2 > footprintM2 ? hostSides(planOf(shape, 1).outline, topPlan) : hostSides(outline, ground)
  return { surfaces, widthM, depthM, faces, bays, behindAttic, behindGarage, inEarth,
    behindSunspace: behindSunspaceOf(shape, ground, faces, surfaces.sunspace), slopes, top: topPlan }
}
const isOpen = (roof: ShapeRoof) => roof.kind === 'UNHEATED_ATTIC' && roof.openSlopes !== undefined
/** The heated volume between the slopes and the height of their eaves. */
const aboveEaves = (slopes: Slopes | undefined) => slopes ? slopes.floorM2 * slopes.rise / 2 : 0

function checkHabitable({ levels }: HouseShape, footprintM2: number, topM2: number) {
  if (levels.at(-1)!.habitableM2 > topM2 + 1e-9 || levels[0].habitableM2 > footprintM2 + 1e-9) {
    invalid('shape.levels', 'The habitable area of a level cannot exceed its floor under at least 1.80 m of height.')
  }
}

/** AMB-576. Slopes of one pitch cover a plan of area A with A / cos(pitch), hips included. Each gable adds its triangle. */
function atticOuter({ exterior, interior }: LevelPlan, { floorAreaM2, faces }: Level, { pitchDegrees, ends, outerM2 }: AtticRoof) {
  if (outerM2 !== undefined) {
    if (outerM2 < floorAreaM2 - 1e-9) invalid('shape.roof.outerM2', 'The slopes cover the ' + floorAreaM2.toFixed(2) + ' m² of ceiling below them.')
    return outerM2
  }
  const pitch = pitchDegrees * radians, gables = ends === 'HIPS' ? [] : gableWidths(exterior, interior, faces.map(face => face.interiorLengthM))
  return floorAreaM2 / Math.cos(pitch) + sum(gables.map(width => width * width / 4 * Math.tan(pitch)))
}

/** What an upper floor with its own outline changes in the measures of a house with one outline. */
function stepped(shape: HouseShape, { bridgesM, partyBridgesM }: ShapeSurfaces, step: ReturnType<typeof stepOf>, ground: Level, upper: Level, slopes: Slopes | undefined): Partial<ShapeSurfaces> {
  const [lowerM, upperM] = shape.levels.map(level => level.heightM) as [number, number]
  const below = cornersOf(shape, ground), above = cornersOf(planOf(shape, 1), upper), roofStepM = sum(step.stepsM)
  return {
    volumeM3: ground.floorAreaM2 * lowerM + upper.floorAreaM2 * upperM + aboveEaves(slopes),
    bridgesM: { ...bridgesM, wallRoof: roofEdgeM(slopes, upper.groundPerimeterM), intermediateFloor: floorEdge(shape, ground, upper, step.stepsM.map((length, i) => length + step.overM[i]!)),
      outsideCorners: below.outside * lowerM + above.outside * upperM, insideCorners: below.inside * lowerM + above.inside * upperM },
    ...partyEdges({ wallFloor: partyBridgesM?.wallFloor ?? 0, wallRoof: partyRoof(planOf(shape, 1), upper, slopes),
      corners: below.party * lowerM + above.party * upperM, recesses: below.recess * lowerM + above.recess * upperM, steps: below.steps * lowerM + above.steps * upperM + underSlopes(planOf(shape, 1), upper, slopes),
      lowerWallRoof: sum(step.lowerSpans.map((spans, i) => { const party = partyOf(shape, ground, i); return party ? sum(spans.map(span => shared(span, party))) : 0 })) }),
    step: { upperFootprintM2: upper.floorAreaM2, upperPerimeterM: upper.groundPerimeterM, lowerRoofM2: step.lowerRoofM2,
      wallBehindAtticM2: sum(step.behind.map(({ areaM2 }) => areaM2)), lowerWallRoofM: sum(step.lowerEdgesM), roofStepM },
    ...(step.overM2 ? { overGarage: { floorM2: step.overM2, edgeM: sum([...step.overM, ...step.underM]) } } : {})
  }
}

/** Areas, volume and lengths of a described house, without weather or equipment. Throws HouseInputError on a shape outside the scope. */
export function measureShape(shape: HouseShape): ShapeSurfaces {
  return measure(snapshot(shape, 'shape')).surfaces
}

/**
 * AMB-085. Annexe III §3.2.3.14, Figure 10: 36 sectors of 10° around the normal of the surface. A long obstacle parallel to it
 * stands at the angle of Eq. 22, tan(angle) = height × cos(sector) / distance, taken in the middle of each sector.
 */
function horizonOf(side: ShapeSide, centreM: number): object[] {
  const { obstacle } = side
  const above = obstacle ? obstacle.heightM - centreM : 0
  if (!obstacle || above <= 0) return []
  const horizon = Array.from({ length: 36 }, (_, i) => {
    const facing = Math.cos((-175 + 10 * i) * radians)
    return facing > 0 ? Math.atan(above * facing / obstacle.distanceM) / radians : 0
  })
  return [obstacle.leaves ? { kind: 'deciduous', horizon, vegetationStart: obstacle.leaves.fromHour, vegetationEnd: obstacle.leaves.toHour }
    : { kind: 'permanent', horizon }]
}

/** The lengths that take the junction of a party wall. The others keep that of an outdoor wall. */
function splitEdges({ bridgesM, partyBridgesM, step }: ShapeSurfaces, { partyWallFloor, partyWallRoof, partyWallCorner, partyWallRecess }: ShapeEnvelope['junctions']) {
  const party = { wallFloor: 0, wallRoof: 0, corners: 0, lowerWallRoof: 0, recesses: 0, steps: 0, ...partyBridgesM }
  if (!partyWallFloor) party.wallFloor = 0
  if (!partyWallRoof) party.wallRoof = party.lowerWallRoof = 0
  if (!partyWallCorner) party.corners = 0
  if (!partyWallRecess) party.recesses = 0
  // A sum of lengths can miss its whole by the last digit.
  const rest = (whole: number, part: number) => whole - part > 1e-9 ? whole - part : 0
  return { party, wallFloor: rest(bridgesM.wallFloor, party.wallFloor), wallRoof: rest(bridgesM.wallRoof, party.wallRoof),
    outsideCorners: rest(bridgesM.outsideCorners, party.corners + party.recesses), lowerWallRoof: rest(step?.lowerWallRoofM ?? 0, party.lowerWallRoof) }
}

const facades = ['SOUTH', 'WEST', 'NORTH', 'EAST'] as const

/** The inside corners with a bridge: one over the whole height, or one for each level with its own outline. */
function insideCornersOf(shape: HouseShape): { plan: Plan, level: number, at: number, lengthM: number }[] {
  const own = shape.levels.some(level => level.outline), heights = shape.levels.map(level => level.heightM)
  return (own ? heights : [sum(heights)]).flatMap((lengthM, level) => {
    const plan = planOf(shape, level)
    return insideCornersIn(plan.outline).filter(at => plan.sides[at]!.beyond === 'OUTSIDE').map(at => ({ plan, level, at, lengthM }))
  })
}

const need = <T>(value: T | undefined, name: string): T => value ?? invalid('envelope.' + name, 'This shape needs ' + name + '.')

type JunctionKind = keyof ShapeEnvelope['junctions']
/** The length of every kind of junction, in the order of the declaration. An inside corner is there once for each. */
function junctionLengths(shape: HouseShape, junctions: ShapeEnvelope['junctions'], surfaces: ShapeSurfaces): [kind: JunctionKind, lengthM: number][] {
  const edges = splitEdges(surfaces, junctions), { party } = edges
  const all: [JunctionKind, number][] = [
    ['wallRoof', edges.wallRoof], ['wallFloor', edges.wallFloor], ['outsideCorner', edges.outsideCorners],
    ...insideCornersOf(shape).map(({ lengthM }): [JunctionKind, number] => ['insideCorner', lengthM]),
    ['ridge', surfaces.bridgesM.ridge], ['lowerWallRoof', edges.lowerWallRoof], ['roofStep', surfaces.step?.roofStepM ?? 0],
    ['garageEdge', surfaces.garage?.edgeM ?? 0], ['garageCeilingEdge', surfaces.overGarage?.edgeM ?? 0], ['sunspaceEdge', surfaces.sunspace?.edgeM ?? 0],
    ['partyWallFloor', party.wallFloor], ['partyWallRoof', party.wallRoof + party.lowerWallRoof], ['partyWallCorner', party.corners],
    ['partyWallRecess', party.recesses], ['partyWallStep', party.steps], ['innerWall', surfaces.innerWallsM ?? 0]
  ]
  return all.filter(([, lengthM]) => lengthM)
}
const bridgesOf = (shape: HouseShape, junctions: ShapeEnvelope['junctions'], surfaces: ShapeSurfaces) =>
  junctionLengths(shape, junctions, surfaces).map(([kind, lengthM]) => ({ ...need(junctions[kind], 'junctions.' + kind), lengthM }))

/** What one kind of junction loses: ψ × length × b, in W/K. */
export interface MeasuredJunction { kind: JunctionKind, lengthM: number, psiValue: number, source: string, /** Less than 1 towards an unheated space. */ b: number }
/**
 * Every kind of junction of a described house with its length and ψ, without weather. Their losses together, over the reference
 * area, are the Ratio ψ of Annexe IV §1.4.1.
 */
export function measureJunctions({ shape, envelope }: Pick<ShapedHouse, 'shape' | 'envelope'>): MeasuredJunction[] {
  const { junctions } = envelope, { surfaces, slopes } = measure(snapshot(shape, 'shape')), found = new Map<JunctionKind, MeasuredJunction>()
  const add = (kind: JunctionKind, lengthM: number, b = 1) => {
    const { psiValue, source } = need(junctions[kind], 'junctions.' + kind), known = found.get(kind)
    found.set(kind, { kind, lengthM: (known?.lengthM ?? 0) + lengthM, psiValue, source, b })
  }
  for (const [kind, lengthM] of junctionLengths(shape, junctions, surfaces)) add(kind, lengthM)
  if (shape.levels.length === 2 && surfaces.bridgesM.intermediateFloor) add('intermediateFloor', surfaces.bridgesM.intermediateFloor)
  for (const { topM, footM, b } of atticEdges(envelope, slopes)) {
    add('atticWallTop', topM)
    add('atticWallFoot', footM, b)
  }
  return [...found.values()]
}

/**
 * AMB-146. Rooms under slopes make the rectangle a heated gable up to their ridge, also when they are a part of the level: the zone
 * then reaches from its lowest to its highest point (Annexe III §5.6, h_zone). Volume, walls and roofs are replaced afterwards.
 */
function geometryOf({ levels, intermediateFloorM, source }: HouseShape, { ridgeHeightM }: ShapeSurfaces, slopes: Slopes | undefined, whole: object, common: object) {
  const [ground, upper] = levels, floor = { intermediateFloor: { thicknessM: intermediateFloorM! } }
  if (!slopes) return upper ? { ...whole, storeys: 2, levels: levels.map(level => ({ interiorHeightM: level.heightM })), ...floor } : { ...whole, storeys: 1, heightM: ground.heightM }
  const top = levels.at(-1)!, gable = { ...common, kind: 'OCCUPIED_GABLE', ridgeAxis: slopes.ridgeAlong === 'x' ? 'EAST_WEST' : 'NORTH_SOUTH' }
  const rooms = { eavesHeightM: top.heightM, ridgeHeightM, shabM2: top.habitableM2, mainRooms: top.mainRooms, source }
  return upper ? { ...gable, storeys: 2, ...floor, ground: { interiorHeightM: ground.heightM, shabM2: ground.habitableM2, mainRooms: ground.mainRooms, source }, upper: rooms }
    : { ...gable, storeys: 1, level: rooms }
}

/** The rectangle that the compact route authors: every quantity that does not depend on the corners is already the real one. */
function hostOf(house: ShapedHouse, { surfaces, widthM, depthM, bays, slopes }: Dimensions): House {
  const { shape, envelope, limits, ...rest } = house
  const { junctions, attic, ceiling, roof, wall, slab, crawlSpace, windowTypes } = envelope
  const { levels, source } = shape, mainRooms = sum(levels.map(level => level.mainRooms))
  const common = { basis: 'ACTUAL_DECLARATION', source, widthM, depthM, floorAboveGroundM: crawlSpace?.aboveGroundHeight ?? 0,
    pressureHeightBand: { band: 'BELOW_15_M', source } }
  const geometry = geometryOf(shape, surfaces, slopes, { ...common, shabM2: surfaces.habitableM2, mainRooms }, common), [ground, upper] = levels
  const covering = slopes ? { roofBoundary: { kind: 'OCCUPIED_GABLE' }, roof: { slopes: [need(roof, 'roof'), need(roof, 'roof')] } }
    : shape.roof.kind === 'FLAT' ? { roofBoundary: { kind: 'EXTERIOR_FLAT_ROOF' }, roof: need(roof, 'roof') }
      : { roofBoundary: { kind: 'LOST_ATTIC' }, ceiling: need(ceiling, 'ceiling'), attic: atticOf(need(attic, 'attic'), widthM * depthM, surfaces.atticOuterM2!) }
  return {
    ...rest, geometry, openingStackHeight: rest.openingStackHeight ?? { kind: 'GENERAL' },
    inertia: upper ? { ...rest.inertia, levelBasis: 'WORST_LEVEL' } : rest.inertia,
    ...(limits ? { limits: { maxima: { ...limits.maxima, finishedAtticFloorAreaBelow1p8: surfaces.lowFloorM2,
      ceilingHeight: { basis: levels.every(level => level.heightM === ground.heightM) && !slopes ? 'UNIFORM_HABITABLE_CEILING_HEIGHT'
        : 'SREF_WEIGHTED_HABITABLE_MEAN', meters: surfaces.meanHeightM, source } } } } : {}),
    envelope: {
      externalShading: { kind: 'NO_EXTERNAL_MASKS', source }, wall, ...(slab && { slab }), ...(crawlSpace && { crawlSpace }), ...covering,
      windowTypes: Object.fromEntries(Object.entries(windowTypes).map(([id, type]) => [id, without(type, 'besideCorner', 'underOverhang', 'inSlope')])),
      // Only their products and their order count here. Their areas and orientations follow with the walls.
      windows: bays.map(({ opening }, i) => ({ facade: facades[i % 4], typeId: opening.typeId, areaM2: 0.001 })),
      bridges: bridgesOf(shape, junctions, surfaces),
      // An upper floor that stands on no outer wall of the ground floor has none. `placeStep` then takes this one out again.
      ...(upper ? { intermediateFloorJunction: surfaces.bridgesM.intermediateFloor ? need(junctions.intermediateFloor, 'junctions.intermediateFloor') : junctions.roofStep ?? junctions.wallFloor } : {})
    }
  } as unknown as House
}

const atticOf = (attic: NonNullable<ShapeEnvelope['attic']>, aiuArea: number, aueArea: number) => ({
  id: 'unheated-attic', source: attic.source, solarized: false, dhwHeatRejection: 0, method: 'DEFAULT_TABLE', selector: tableOf(attic, aiuArea, aueArea)
})

type Route = Extract<NonNullable<NonNullable<StudyDeclaration['cep']>['thermalInputRoute']>, { groundFloorUe: unknown }> | undefined

/** The walls of the real outline take the place of the four of the rectangle. A party wall is not among them (Annexe IV §1.3.3). */
function placeWalls(target: StudyDeclaration, house: ShapedHouse, { faces, bays, behindAttic, behindGarage, inEarth }: Dimensions) {
  const { envelope } = target.building, prefix = target.building.id + '-'
  const model = envelope.walls[0]!
  const claims: Claim[] = []
  const exposed = faces.filter(({ open }) => open).flatMap(face => face.pieces.map(piece => {
    // What an attic or a garage hides of a wall comes with that space, in `placeBehind`, and what is in the ground in `placeEarth`.
    const hidden = sum([...behindAttic, ...behindGarage, ...inEarth].filter(({ level, sideId, typeId }) => level === face.level && sideId === face.side.id && typeId === piece.typeId).map(({ areaM2 }) => areaM2))
    // Windows may fill a part of a side, but not a whole one.
    return { face, piece, mayGo: hidden > 0 || face.pieces.length > 1, area: netOfPiece(face, piece, bays, house.shape) - hidden }
  })).filter(({ mayGo, area }) => !mayGo || Math.abs(area) > 1e-9)
  envelope.walls = exposed.map(({ face, piece, area }, i) => {
    const id = prefix + face.side.id + '-' + face.level + piece.mark, wall = wallOf(house.envelope, piece.typeId)
    if (!(area > 0)) invalid('shape.levels[' + face.level + '].openings', 'The windows of side ' + face.side.id + ' leave no wall.')
    const path = 'building.envelope.walls[' + i + '].'
    claims.push(...['uValue', 'opaqueSolar.colorClass'].map(field => claim(path + field, id, wall.source)),
      claim(path + 'opaqueSolar.bSolar', id, house.shape.source))
    return { ...model, id, name: face.side.id, area, orientation: face.orientation, uValue: wall.uValue,
      opaqueSolar: { ...model.opaqueSolar, colorClass: wall.colorClass, azimuthalMasks: [...horizonOf(face.side, face.centreM), ...face.horizon], nearMasks: face.nearMasks } } as typeof model
  })
  target.assumptions = [...target.assumptions.filter(({ inputPath }) => !inputPath.startsWith('building.envelope.walls[')), ...claims]
}

/** AMB-097. A window in a slope: its tilt, its U at that tilt, and the horizon seen from its own middle. */
function tilted<T extends StudyDeclaration['building']['envelope']['windows'][number]>(window: T, { opening, horizon }: Bay, pitch: number, type: ShapeWindowType): T {
  const path = 'envelope.windowTypes.' + opening.typeId, { inSlope } = type
  if (window.pmType === 'store_venitien') refuse(path + '.pmType', 'Venetian blinds are calculated on vertical windows only.')
  if (!inSlope) return invalid(path + '.inSlope', 'Declare the U of the window laid flat for a window in a slope.')
  requireKeys(inSlope, ['uHorizontal', 'uHorizontalWithPM'], path + '.inSlope')
  const mixed = (upright: number, flat: number | undefined, key: string) =>
    positive(flat) ? inclinedBayU(upright, flat, pitch) : invalid(path + '.inSlope.' + key, 'Declare a positive U in W/(m²·K).')
  return { ...window, inclination: pitch, uValue: mixed(window.uValue, inSlope.uHorizontal, 'uHorizontal'),
    ...(window.uValueWithPM === undefined ? {} : { uValueWithPM: mixed(window.uValueWithPM, inSlope.uHorizontalWithPM, 'uHorizontalWithPM') }),
    baySolar: { ...window.baySolar, azimuthalMasks: horizon } } as T
}

type Edges = { left: object, right: object, head: object, overhang: boolean }
const nothing = { kind: 'none' }

/** What shades a window from its edges: the other wing of an inside corner, fins and an overhang. One of depth 0 is not there. */
function windowEdgesOf({ nearMasks }: Bay, { id, overhang, fins, widthM: width, heightM: height }: ShapeOpening): Edges | undefined {
  const lateral = (side: 'left' | 'right') => {
    const kind = 'vertical-' + side, wing = nearMasks.find(mask => mask.kind === kind), fin = fins?.[side]
    if (!fin || fin.depthM === 0) return wing ?? nothing
    if (wing) return refuse('shape.levels', 'Window ' + id + ' has a fin on the side of the inside corner. The method has one shade for each edge: leave out the fin.')
    return { kind, depth: fin.depthM, clearance: fin.besideM, width }
  }
  const [left, right] = [lateral('left'), lateral('right')], above = overhang !== undefined && overhang.depthM > 0
  if (!above && left === nothing && right === nothing) return undefined
  return { left, right, overhang: above, head: above
    ? { kind: 'horizontal-head', depth: overhang.depthM, clearance: overhang.aboveM, width, height, engineeringAssumption: 'AMB-043' } : nothing }
}

/** The values of the product that a window with such an edge needs, and how its solar factors were made. */
function productAt({ overhang }: Edges, typeId: string, type: ShapeWindowType) {
  const path = 'envelope.windowTypes.' + typeId, { besideCorner } = type
  if (!overhang) {
    if (!besideCorner) return invalid(path + '.besideCorner', 'Declare the light and the mounting of the product for a window beside an inside corner or a fin.')
    const { tlw, ...mounting } = besideCorner
    return { tlw, depth: mounting.glazingToExteriorPlaneM, framePosition: mounting.glazingPosition === 'OTHER' ? 'other' : 'interior-flush',
      solarFactorBasis: { kind: 'LATERAL_ONLY_FBATI_1_TABLE_39', ...mounting }, basisFields: ['', '.glazingPosition', '.glazingToExteriorPlaneM'],
      protectedFactorBasis: 'EXTERIOR_PM_IN_PLACE_FBATI_FRIV_1' }
  }
  const { tlw, glazingToExteriorPlaneM: depth } = bareProduct(typeId, type)
  return { tlw, depth, framePosition: 'other', solarFactorBasis: 'AVEC_SURPLOMBS_FBATI_FRIV_1', basisFields: [''], protectedFactorBasis: 'AVEC_SURPLOMBS_FBATI_FRIV_1' }
}

/** The light and the reveal of a product whose factors have no correction in them. */
function bareProduct(typeId: string, { underOverhang }: ShapeWindowType) {
  const path = 'envelope.windowTypes.' + typeId
  if (!underOverhang) return invalid(path + '.underOverhang', 'Declare the light and the depth of the reveal of the product for a window under an overhang or a pergola, or behind fixed slats. Its solar factors are then those of the product, without correction.')
  requireKeys(underOverhang, ['tlw', 'glazingToExteriorPlaneM'], path + '.underOverhang')
  const { tlw, glazingToExteriorPlaneM: depth } = underOverhang
  if (!(tlw >= 0 && tlw <= 1)) invalid(path + '.underOverhang.tlw', 'Declare the light transmission of the product, from 0 to 1.')
  if (!(depth >= 0 && Number.isFinite(depth))) invalid(path + '.underOverhang.glazingToExteriorPlaneM', 'Declare the depth of the reveal in metres, 0 or more.')
  return underOverhang
}

/** The factors of a window have its pergola or its slats in them (AMB-152). What stands beside those stays a mask, from the outer face of the wall. */
const besideShade = { solarFactorBasis: 'FIXED_SHADE_IN_FACTORS_FRIV_1', protectedFactorBasis: 'FIXED_SHADE_IN_FACTORS_FRIV_1', basisFields: [''] }

type Placed = StudyDeclaration['building']['envelope']['windows'][number]
interface Site { target: StudyDeclaration, house: ShapedHouse, route: Route | undefined, masked: object[], path: string }

/** Fins, an inside corner and an overhang as the masks of a window, with the claims that go with them. */
function mask({ target, house, route, masked, path }: Site, placed: Placed, opening: ShapeOpening, edges: Edges, shaded: boolean): Placed {
  const type = house.envelope.windowTypes[opening.typeId]!, { source } = type, { id } = placed, protects = placed.pmType !== undefined
  if (type.pmType === 'store_venitien') refuse('envelope.windowTypes.' + opening.typeId + '.pmType', 'Window ' + opening.id + ' has a venetian blind beside a fin, an inside corner or an overhang. How the factors of its slats change there is not calculated.')
  const product = shaded ? undefined : productAt(edges, opening.typeId, type)
  const { solarFactorBasis, basisFields, protectedFactorBasis } = product ?? besideShade
  const reveal = product && product.depth > 0 ? { reveal: { depth: product.depth, width: opening.widthM, height: opening.heightM } } : {}
  const entry = 'cep.thermalInputRoute.equivalentMaskBays[' + masked.length + ']'
  masked.push({ windowId: id, windowPath: path, solarFactorBasis, ...(protects ? { protectedFactorBasis } : {}) })
  if (product) target.assumptions = target.assumptions.filter(({ inputPath }) => inputPath !== path + '.bareLight')
  target.assumptions.push(
    ...(product ? ['bareLight.tlw', 'bareLight.integration'].map(field => claim(path + '.' + field, id, source)) : []),
    ...(reveal.reveal ? [claim(path + '.revealNearMask.reveal', id, source)] : []),
    ...['physicalInstallation', 'head', 'left', 'right', ...(shaded ? ['fixedShade'] : [])].map(field => claim(path + '.revealNearMask.' + field, id, house.shape.source)),
    ...(route ? basisFields.map(field => claim(entry + '.solarFactorBasis' + field, id, source)) : []),
    ...(route && protects ? [claim(entry + '.protectedFactorBasis', id, source)] : []))
  const { left, right, head, overhang } = edges, lateral = left !== nothing || right !== nothing
  const light = product && { bareLight: { kind: 'product-tlw', tlw: product.tlw, integration: { kind: 'transparent', integrationFamily: 'destination-handled-lateral-or-overhang',
    width: opening.widthM, height: opening.heightM, opaqueWallThickness: house.shape.wallThicknessM, framePosition: product.framePosition, diffusion: { kind: 'non-diffusing' } } } }
  return { ...placed, ...light, revealNearMask: { kind: 'equivalent-contour-inclusive',
    physicalInstallation: overhang ? lateral ? 'lateral-and-overhang' : 'overhang' : 'lateral-only', left, right, head, ...reveal,
    ...(shaded ? { fixedShade: 'IN_FACTORS' } : {}) } } as Placed
}

/** From south, clockwise. */
const azimuthOf = (orientation: Bay['orientation']) =>
  repositoryToAnnexAzimuth(orientationToRepositoryAzimuth(orientation as Parameters<typeof orientationToRepositoryAzimuth>[0])) % 360

/** Each opening gets its area, bearing and shade. Beside an inside corner the other wing is its lateral mask, as on a drawn plan. */
function placeWindows(target: StudyDeclaration, house: ShapedHouse, { bays, surfaces }: Dimensions, route: Route | undefined, options: ShapeOptions) {
  const masked: object[] = [], { shape } = house
  target.building.envelope.windows = target.building.envelope.windows.map((window, i) => {
    const bay = bays[i]!, { side, areaM2, orientation, centreM, horizon, pitchDegrees } = bay
    const path = 'building.envelope.windows[' + i + ']', type = house.envelope.windowTypes[bay.opening.typeId]!
    const placed = { ...window, name: bay.opening.id, area: areaM2, orientation,
      baySolar: { ...window.baySolar, azimuthalMasks: [...horizonOf(side, centreM), ...horizon] } } as Placed
    if (pitchDegrees !== undefined) return tilted(placed, bay, pitchDegrees, type)
    const pergola = pergolaAbove(shape, surfaces.pergolas, bay.opening.id), opening = underSolid(bay.opening as ShapeOpening, pergola)
    const shade = fixedShadeOf(opening, pergola, () => ({ widthM: opening.widthM, heightM: opening.heightM, azimuthDeg: azimuthOf(orientation),
      glassDepthM: bareProduct(opening.typeId, type).glazingToExteriorPlaneM, wallThicknessM: shape.wallThicknessM, cooled: target.building.zones[0]!.isCooled }), options)
    target.assumptions.push(...shadeNotes(path, window.id, pergola, opening, shade))
    const inShade = shade ? shadeWindow(placed, bareProduct(opening.typeId, type), shade) : placed, edges = windowEdgesOf(bay, opening)
    return edges ? mask({ target, house, route, masked, path }, inShade, opening, edges, shade !== undefined) : inShade
  })
  if (route && masked.length) Object.assign(route, { equivalentMaskBays: masked })
}

/**
 * Annexe III §3.2.3: a vertical thermal bridge is a receiver 0.30 m wide with its own near masks. The one of an inside
 * corner stands at the start of the side after it, beside the whole length of the side before.
 */
function placeInsideCorners(target: StudyDeclaration, { shape, envelope }: ShapedHouse, { surfaces, faces }: Dimensions) {
  // The host wrote the bridges in this order: roof, floor, outside corners, inside corners. One without a length is left out.
  const { wallRoof, wallFloor, outsideCorners } = splitEdges(surfaces, envelope.junctions)
  const first = [wallRoof, wallFloor, outsideCorners].filter(length => length > 0).length
  for (const [order, { plan, level, at }] of insideCornersOf(shape).entries()) {
    const index = first + order, bridge = target.building.envelope.linearThermalBridges[index]!
    const corner = plan.outline[at]!, from = plan.outline.at(at - 1)!
    const { sfC, sfE } = bridge.radiation as { sfC: number, sfE: number }
    // A wall is vertical, so its bearing is never the horizontal one.
    const orientation = faces.find(face => face.side === plan.sides[at] && face.level === level)!.orientation as Parameters<typeof orientationToRepositoryAzimuth>[0]
    bridge.radiation = {
      mode: 'DETAILED', sfC, sfE, annexAzimuth: repositoryToAnnexAzimuth(orientationToRepositoryAzimuth(orientation)), inclination: 90, exposure: { kind: 'EXTERIOR' },
      masks: { kind: 'NEAR_AND_AZIMUTHAL', profile: 'VERTICAL', azimuthalMasks: [],
        nearMasks: [{ kind: 'vertical-left', depth: Math.hypot(corner.xM - from.xM, corner.yM - from.yM), clearance: 0, width: 0.3 }] }
    } as typeof bridge.radiation
    const path = 'building.envelope.linearThermalBridges[' + index + '].radiation.'
    target.assumptions.push(...['annexAzimuth', 'inclination', 'masks'].map(field => claim(path + field, bridge.id, shape.source)))
  }
}

type Roof = StudyDeclaration['building']['envelope']['roofs'][number]
type Wall = StudyDeclaration['building']['envelope']['walls'][number]
type Attic = NonNullable<ShapeEnvelope['attic']>

/** The walls between the heated rooms and an unheated space, with the coefficient b of that space. Returns their places. */
function placeBehind(target: StudyDeclaration, constructions: ShapeEnvelope, faces: readonly Face[], hidden: readonly Hidden[], spaceId: string, b: number) {
  const { walls } = target.building.envelope, { groupId } = walls[0]!
  return hidden.filter(({ areaM2 }) => areaM2 > 0).map(({ level, sideId, areaM2, typeId, mark }) => {
    const wall = wallOf(constructions, typeId), wallId = target.building.id + '-' + sideId + '-' + level + mark + '-' + spaceId, wallPath = 'building.envelope.walls[' + walls.length + ']'
    // Annexe IV §1.3.2, Table 1, note 2: beside an unheated space the interior resistance 0.13 also takes the place of 0.04.
    const { uValue } = expressCalculatedOpaqueUValue(1 / (1 / wall.uValue + 0.13 - 0.04), wallId)
    walls.push({ id: wallId, name: sideId, groupId, area: areaM2, inclination: 90, uValue, bufferSpaceId: spaceId,
      orientation: faces.find(face => face.level === level && face.side.id === sideId)!.orientation, declaredEffectiveBoundary: sheltered(b) } as unknown as Wall)
    target.assumptions.push(claim(wallPath + '.uValue', wallId, wall.source))
    return { wallId, wallPath }
  })
}

function checkGarageCeiling(ceiling: NonNullable<ShapeEnvelope['garageCeiling']>) {
  requireKeys(ceiling, ['uValue', 'source'], 'envelope.garageCeiling')
  if (!positive(ceiling.uValue)) invalid('envelope.garageCeiling.uValue', 'Declare a positive U in W/(m²·K).')
}

/** AMB-101. The floor of the heated rooms over the garage. Returns its place. */
function placeOver({ building: { id, envelope }, assumptions }: StudyDeclaration, { uValue, source }: NonNullable<ShapeEnvelope['garageCeiling']>, areaM2: number, spaceId: string, b: number) {
  const { floors } = envelope, floorId = id + '-floor-' + spaceId, floorPath = 'building.envelope.floors[' + floors.length + ']'
  floors.push({ id: floorId, name: floorId, groupId: floors[0]!.groupId, area: areaM2, orientation: 'H', uValue, type: 'UNHEATED_SPACE', bufferSpaceId: spaceId,
    declaredEffectiveBoundary: sheltered(b) } as unknown as typeof floors[0])
  assumptions.push(claim(floorPath + '.uValue', floorId, source))
  return { floorId, floorPath }
}

/** Every heating floor in the slab repeats the Ue of that slab for its loss to the ground (Annexe III Eq. 795). */
function rebindSlab(part: unknown, floorId: string, uValue: number) {
  if (!part || typeof part !== 'object') return
  const { integratedFloorId, backLoss } = part as { integratedFloorId?: string, backLoss?: { equivalentFloorUValueWPerM2K?: number } }
  if (integratedFloorId === floorId && backLoss?.equivalentFloorUValueWPerM2K !== undefined) backLoss.equivalentFloorUValueWPerM2K = uValue
  for (const value of Object.values(part)) rebindSlab(value, floorId, uValue)
}

/** AMB-296. The same for a floor over a crawl space, which lies under the whole ground floor. */
function placeOverCrawlSpace(target: StudyDeclaration, entry: Extract<NonNullable<Route>['groundFloorUe'][number], { crawlSpace: unknown }>, areaM2: number, perimeterM: number) {
  const { building } = target, floor = building.envelope.floors[0]!, place = { partId: building.id, groupId: floor.groupId, floorId: floor.id }
  const crawlSpace = { ...entry.crawlSpace, area: areaM2, floorPerimeter: perimeterM, voidPerimeter: perimeterM }
  const { slab: { soilConductivity } } = resolveSlabSoilConductivity(crawlSpace as { soilConductivity: SlabSoilConductivityDeclaration }, place)
  const { uValue } = crawlSpaceFloor({ ...crawlSpace, soilConductivity })
  Object.assign(entry, { crawlSpace })
  Object.assign(floor, { area: areaM2, perimeter: perimeterM, uValue })
  rebindSlab(target, floor.id, uValue)
}

/**
 * AMB-101 and AMB-102. The slab of a ground floor that is smaller than the floor above it, or that lies below the soil around it: its
 * own area and perimeter, and with soil its mean depth (Annexe IV §4.3.1.2.2.2.2, Formulas 29 and 30). Then the walls in the ground.
 */
function placeGround(target: StudyDeclaration, { shape, envelope }: ShapedHouse, { surfaces, inEarth, faces, widthM, depthM }: Dimensions, route: Route | undefined) {
  const { footprintM2, perimeterM, earth } = surfaces, { building } = target, floor = building.envelope.floors[0]!
  if (!earth && Math.abs(widthM * depthM - footprintM2) < 1e-9) return
  const entry = route?.groundFloorUe[0]
  if (entry && 'crawlSpace' in entry) return placeOverCrawlSpace(target, entry, footprintM2, perimeterM)
  if (!entry || !('slab' in entry)) return refuse('shape', 'This shape needs a house whose slab is derived from its construction.')
  const slab = { ...entry.slab, area: footprintM2, perimeter: perimeterM } as unknown as SlabOnGroundDeclaration, depth = earth?.meanDepthM as Meters | undefined
  const { slab: resolved } = resolveSlabSoilConductivity<SlabOnGroundDeclaration>(slab, { partId: building.id, groupId: floor.groupId, floorId: floor.id })
  const { uValue } = calculateGroundFloorUe(resolved, depth, floor.id)
  Object.assign(floor, { area: footprintM2, perimeter: perimeterM, uValue })
  Object.assign(entry, { slab, ...(depth === undefined ? {} : { basementDepth: depth }) })
  rebindSlab(target, floor.id, uValue)
  if (depth === undefined) return
  target.assumptions.push(claim('cep.thermalInputRoute.groundFloorUe[0].basementDepth', floor.id, shape.source))
  const { walls } = building.envelope
  Object.assign(route!, { buriedWalls: inEarth.map(({ sideId, areaM2, typeId, mark }) => {
    const wall = wallOf(envelope, typeId), wallId = building.id + '-' + sideId + '-0' + mark + '-in-ground', path = 'building.envelope.walls[' + walls.length + ']'
    // The declared U has the films of an outdoor wall, and Formula 244 takes the layers alone.
    const layerResistance = 1 / wall.uValue - 0.13 - 0.04 as SquareMeterKelvinPerWatt
    if (!(layerResistance >= 0)) invalid(wallPath(typeId) + '.uValue', 'A wall in the ground needs a U of at most 5.88 W/(m²·K).')
    const { uValue } = calculateBuriedWallTransmittance({ soilConductivity: resolved.soilConductivity, depth, floor: resolved,
      wall: { layerResistance, surfaceConditions: { kind: 'CONVENTIONAL' } } }, 'Wall in the ground')
    walls.push({ id: wallId, name: sideId, groupId: floor.groupId, area: areaM2, inclination: 90, uValue, bFactor: 1,
      orientation: openFace(faces, 0, sideId)!.orientation, opaqueSolar: nonExposedOpaqueSolarProperties('GROUND_CONTACT') } as unknown as Wall)
    target.assumptions.push(claim(path + '.uValue', wallId, wall.source))
    return { wallId, wallPath: path, layerResistance }
  }) })
}

/**
 * AMB-094 and AMB-101. The wall behind the garage and the floor of the rooms above it: their coefficient b comes from Annexe IV
 * §1.5.2, by the area of both and the outer area of the garage. They are insulated up to a mean U of 0.5 W/(m²·K) (§4.1.3).
 */
function garageTable({ shape, envelope }: ShapedHouse, { surfaces, behindGarage }: Dimensions, buildingId: string) {
  const construction = envelope.garage ?? invalid('envelope.garage', 'This shape needs garage.'), spaceId = 'unheated-garage'
  requireKeys(construction, ['aueInsulation', 'uvUe', 'source'], 'envelope.garage')
  const { garage, overGarage } = surfaces, wallM2 = garage!.wallM2, floorM2 = overGarage?.floorM2 ?? 0
  const ceiling = floorM2 ? envelope.garageCeiling ?? invalid('envelope.garageCeiling', 'This shape needs garageCeiling.') : undefined
  if (ceiling) checkGarageCeiling(ceiling)
  const meanU = (meanWallU(envelope, behindGarage) * wallM2 + (ceiling?.uValue ?? 0) * floorM2) / (wallM2 + floorM2)
  const table = tableOf({ ...construction, aiuInsulation: meanU <= 0.5 ? 'INSULATED' : 'NON_INSULATED' }, wallM2 + floorM2, shape.garage!.outerM2)
  return { construction, spaceId, wallM2, floorM2, ceiling, table, b: selectAtticBFactor({ ...table, buildingId, atticId: spaceId }).value }
}

/** AMB-094 and AMB-101. The wall behind the garage, and the floor of the heated rooms over it. */
function placeGarage(target: StudyDeclaration, house: ShapedHouse, dimensions: Dimensions, route: Route | undefined) {
  if (!house.shape.garage || !dimensions.surfaces.garage) return
  const { envelope } = house, { construction, spaceId, wallM2, floorM2, ceiling, table, b } = garageTable(house, dimensions, target.building.id)
  const walls = placeBehind(target, envelope, dimensions.faces, dimensions.behindGarage, spaceId, b)
  const floors = ceiling ? [placeOver(target, ceiling, floorM2, spaceId, b)] : undefined
  if (!route) return
  Object.assign(route, { nonSolarizedSpaces: [{ spaceId, kind: 'GARAGE', solarized: false, dhwHeatRejection: 0, method: 'DEFAULT_TABLE', table, walls, ...(floors ? { floors } : {}) }] })
  target.assumptions.push(...['aiuInsulation', 'aueInsulation', 'ratioSource', 'uvSource'].map(field =>
    claim('cep.thermalInputRoute.nonSolarizedSpaces[0].table.' + field, spaceId, field === 'aiuInsulation' ? (wallM2 ? wallSources(envelope, dimensions.behindGarage) : ceiling!.source) : construction.source)))
}

/**
 * AMB-093. The roofs of a house whose upper floor has its own outline. Each attic has its own coefficient b (Annexe IV §1.5.2), from the
 * surfaces between it and the heated rooms: its ceiling, and for the lower one the walls of the upper floor behind it.
 */
function placeStep(target: StudyDeclaration, house: ShapedHouse, { surfaces, behindAttic, faces, slopes }: Dimensions, route: Route | undefined) {
  const { step } = surfaces, { shape, envelope: constructions } = house
  if (!step) return
  const { building } = target, { envelope } = building, model = envelope.walls[0]!, groupId = model.groupId, prefix = building.id + '-'
  // The slopes over heated rooms are there already. The attic beside them follows in `placeAttics`.
  const roofs: Roof[] = slopes ? envelope.roofs : [], attics: object[] = [], claims: Claim[] = []
  const addFlat = (id: string, areaM2: number, { uValue, colorClass, source }: NonNullable<ShapeEnvelope['roof']>) => {
    const path = 'building.envelope.roofs[' + roofs.length + '].'
    roofs.push({ id, name: id, groupId, area: areaM2, inclination: 0, orientation: 'H', uValue,
      opaqueSolar: { exposure: 'EXTERIOR', azimuthalMasks: [], nearMasks: [], factorSource: 'COLOR_CLASS', colorClass, bSolar: 1 } } as unknown as Roof)
    claims.push(...['uValue', 'opaqueSolar.colorClass'].map(field => claim(path + field, id, source)), claim(path + 'opaqueSolar.bSolar', id, shape.source))
  }
  const addAttic = (id: string, atticId: string, areaM2: number, outerM2: number, ceiling: NonNullable<ShapeEnvelope['ceiling']>, attic: Attic, hiddenM2 = 0) => {
    const roofPath = 'building.envelope.roofs[' + roofs.length + ']', entry = 'cep.thermalInputRoute.nonSolarizedAttics[' + attics.length + ']'
    const table = tableOf(attic, areaM2 + hiddenM2, outerM2)
    const b = selectAtticBFactor({ ...table, buildingId: building.id, atticId }).value
    roofs.push({ id, name: id, groupId, area: areaM2, inclination: 0, orientation: 'H', uValue: ceiling.uValue, underAttic: true, bufferSpaceId: atticId,
      declaredEffectiveBoundary: sheltered(b) } as unknown as Roof)
    const walls = hiddenM2 ? placeBehind(target, constructions, faces, behindAttic, atticId, b) : []
    attics.push({ roofId: id, roofPath, atticId, solarized: false, dhwHeatRejection: 0, method: 'DEFAULT_TABLE', table, ...(walls.length ? { walls } : {}) })
    claims.push(claim(roofPath + '.uValue', id, ceiling.source))
    if (route) claims.push(...['aiuInsulation', 'aueInsulation', 'ratioSource', 'uvSource'].map(field => claim(entry + '.table.' + field, id, attic.source)))
  }
  const { lowerRoof, roof } = shape
  if (roof.kind === 'FLAT') addFlat(prefix + 'upper-roof', surfaces.roofM2, need(constructions.roof, 'roof'))
  else if (!slopes) addAttic(prefix + 'upper-ceiling', 'unheated-attic', surfaces.roofM2, surfaces.atticOuterM2!, need(constructions.ceiling, 'ceiling'), need(constructions.attic, 'attic'))
  if (lowerRoof?.kind === 'FLAT') addFlat(prefix + 'lower-roof', step.lowerRoofM2, need(constructions.lowerRoof, 'lowerRoof'))
  else if (lowerRoof) addAttic(prefix + 'lower-ceiling', 'unheated-lower-attic', step.lowerRoofM2, lowerRoof.outerM2, need(constructions.lowerCeiling, 'lowerCeiling'),
    need(constructions.lowerAttic, 'lowerAttic'), step.wallBehindAtticM2)
  envelope.roofs = roofs
  if (route) Object.assign(route, { nonSolarizedAttics: attics })
  const gone = surfaces.bridgesM.intermediateFloor ? [] : ['building.envelope.linearThermalBridges[' + (envelope.linearThermalBridges.length - 1) + '].']
  if (gone.length) envelope.linearThermalBridges.pop()
  if (!slopes) gone.push('building.envelope.roofs[', 'cep.thermalInputRoute.nonSolarizedAttics[')
  target.assumptions = [...target.assumptions.filter(({ inputPath }) => !gone.some(start => inputPath.startsWith(start))), ...claims]
}

/** The host gave the junction with the floor between the levels, its last one, the whole perimeter of the ground floor. */
function placeFloorEdge(target: StudyDeclaration, { shape }: ShapedHouse, { surfaces }: Dimensions) {
  const { linearThermalBridges: bridges } = target.building.envelope, lengthM = surfaces.bridgesM.intermediateFloor
  if (shape.levels.length === 2 && lengthM) bridges.at(-1)!.length = lengthM as typeof bridges[0]['length']
}

/** The heated air of a house whose top level is not the whole rectangle of the host, or not under one kind of roof. */
function placeVolume({ building }: StudyDeclaration, { surfaces, slopes }: Dimensions) {
  const [group] = building.zones[0]!.groups
  if (surfaces.step || slopes && !slopes.whole) group!.volume = surfaces.volumeM3 as NonNullable<typeof group>['volume']
}

/** Expand a described house into the declaration that `compileDeclaration` takes, with its equipment and ceilings. */
export function declareShape(input: ShapedHouse, climate: Climate, options: ShapeOptions = {}): StudyDeclaration {
  weatherFor(climate)
  const house = snapshot(input, 'house')
  if (!house.shape || typeof house.shape !== 'object') invalid('shape', 'Declare the shape of the house.')
  if ('geometry' in house || 'house' in house) invalid('shape', 'Choose one description of the house: a shape, a geometry or a drawing.')
  if (!house.envelope?.junctions) invalid('envelope.junctions', 'Declare the thermal bridge of each junction.')
  const dimensions = measure(house.shape)
  if (house.shape.earth && house.envelope.crawlSpace) refuse('shape.earth', 'Soil against the walls of heated rooms is calculated with a slab on the ground, not over a crawl space.')
  checkWallTypes(house)
  checkSunspaceEnvelope(house, dimensions.surfaces.sunspace)
  checkShadedTypes(house.shape, house.envelope.windowTypes, dimensions.surfaces.pergolas)
  const rooms = unmatchedRooms(house.installation, house.shape.levels.map(level => level.habitableM2))
  if (rooms) invalid(rooms.inputPath, rooms.message)
  const host = hostOf(house, dimensions)
  placeTank(host, house.shape.garage && (() => garageTable(house, dimensions, house.id)))
  const floors = floorsOverGarage(host, () => dimensions.surfaces.overGarage && need(house.envelope.garageCeiling, 'garageCeiling').uValue)
  const target = declaration(compile(host, climate))
  placeFloors(target, floors)
  const written = target.cep?.thermalInputRoute, route = written && 'groundFloorUe' in written ? written : undefined
  placeWalls(target, house, dimensions)
  placeWindows(target, house, dimensions, route, options)
  placeInsideCorners(target, house, dimensions)
  placeFloorEdge(target, house, dimensions)
  placeStep(target, house, dimensions, route)
  placeGarage(target, house, dimensions, route)
  placeGround(target, house, dimensions, route)
  placeVolume(target, dimensions)
  if (dimensions.slopes) placeSlopes(target, dimensions.slopes, dimensions.slopes.whole && !dimensions.surfaces.step, dimensions.top.faces, dimensions.bays.filter(({ pitchDegrees }) => pitchDegrees !== undefined))
  placeAttics(target, house, dimensions.slopes, route)
  placeSunspace(target, house, dimensions.surfaces.sunspace, dimensions.behindSunspace, besideHouse(house.shape))
  placeOpeningHeight(target, house.openingStackHeight, dimensions.bays, house.shape.source)
  return target
}

/** Compile a described house. The result can be simulated like that of any other declaration. `options` is only for calculated slats. */
export function compileShape(input: ShapedHouse, climate: Climate, options: ShapeOptions = {}): Study {
  return compileDeclaration(declareShape(input, climate, options), climate)
}
