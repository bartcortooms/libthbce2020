import { deriveRectangularPitchedHouse, type RectangularPitchedHouseGeometry, type DerivedRectangularPitchedHouse } from './residential-pitched-house-geometry.js';
import { annexAzimuthToOrientation } from '../core/solar/orientation-conventions.js';
import type { EnvelopeOrientation } from '../core/building/types.js';
import type { NearMask } from '../core/solar/near-mask.js';
import { meters } from '../utils/units.js';

/** Drawing coordinates: x east, y north, metres; rotation is clockwise from north. */
export interface HousePoint { xM: number; yM: number }
export interface HouseFace {
  id: string;
  /** Face begins at the same-index footprint vertex and ends at the next vertex. */
  constructionId: string;
  /** Actual exterior-to-method-interior offset; not inferred from U or a material label. */
  inwardOffsetM: number;
  offsetSource: string;
}
export interface HouseHostedBay {
  id: string; faceId: string; typeId: string;
  /** Measured along the CCW exterior face from its start; height from the actual floor. */
  startM: number; sillM: number; widthM: number; heightM: number;
}
export interface ResidentialHouseGeometry {
  kind: 'ORTHOGONAL_SINGLE_LEVEL'; id: string;
  exteriorVertices: HousePoint[]; faces: HouseFace[]; bays: HouseHostedBay[];
  rotationClockwiseDegrees: number;
  /** Explicit uniform method loss height and actual external receiver height. */
  interiorHeightM: number; exteriorHeightM: number;
  /** Optional authoring carrier; residential Th-B requires the independent zone band, never a per-level inference. */
  pressureHeightBand?: PartialUpperStoreyHouseGeometry['pressureHeightBand'];
  continuity: { kind: 'CONTINUOUS_OFFSET_JUNCTIONS'; source: string };
}
/** Two heated levels, with elevations measured from the inside face of the ground floor. */
export interface PartialUpperStoreyHouseGeometry {
  kind: 'ORTHOGONAL_PARTIAL_UPPER_STOREY'; id: string;
  levels: [{ elevationM: number; drawing: ResidentialHouseGeometry; roofConstructionId: string },
    { elevationM: number; drawing: ResidentialHouseGeometry; roofConstructionId: string }];
  intermediateFloor: { thicknessM: number; source: string };
  pressureHeightBand: { band: 'BELOW_15_M' | 'FROM_15_TO_50_M' | 'ABOVE_50_M'; source: string };
  continuity: { kind: 'CONTINUOUS_OFFSET_JUNCTIONS'; source: string };
}
export type PhysicalResidentialHouseGeometry = ResidentialHouseGeometry | PartialUpperStoreyHouseGeometry | RectangularPitchedHouseGeometry;
export interface DerivedHouseRoofPatch { id: string; levelId: string; constructionId: string; lossAreaM2: number;
  receiverAreaM2: number; elevationM: number; kind: 'UPPER_ROOF' | 'LOWER_TERRACE' }
export interface DerivedPartialUpperStorey {
  ground: DerivedResidentialHouseGeometry; upper: DerivedResidentialHouseGeometry;
  heatedFloorAreaM2: number; intermediateHeatedAreaM2: number; hZoneM: number;
  roofPatches: DerivedHouseRoofPatch[]; intermediateFloorThicknessM: number;
  pressureHeightBand: PartialUpperStoreyHouseGeometry['pressureHeightBand'];
}
export interface HouseGeometryIssue {
  code: 'MISSING_FACT' | 'INVALID_GEOMETRY' | 'CONFLICTING_DECLARATION' | 'UNSUPPORTED_TOPOLOGY';
  componentId: string; inputPath: string; message: string;
}
export class HouseGeometryError extends Error {
  constructor(readonly issue: HouseGeometryIssue) { super(`${issue.inputPath}: ${issue.message}`); this.name = 'HouseGeometryError'; }
}
export interface DerivedHouseFace {
  id: string; constructionId: string;
  exteriorStart: HousePoint; exteriorEnd: HousePoint;
  interiorStart: HousePoint; interiorEnd: HousePoint;
  exteriorLengthM: number; interiorLengthM: number;
  /** Actual interior endpoints projected along the exterior tangent, before rotation. */
  opposingStartM: number; opposingEndM: number;
  grossLossAreaM2: number; netLossAreaM2: number;
  orientation: EnvelopeOrientation;
  nearMasks: NearMask[];
}
export interface DerivedHouseBay extends HouseHostedBay { areaM2: number; orientation: EnvelopeOrientation; nearMasks: NearMask[] }
export interface HouseJunction {
  id: string; kind: 'WALL_FLOOR' | 'WALL_ROOF' | 'WALL_INTERMEDIATE_FLOOR' | 'WALL_ROOF_STEP' | 'ROOF_RIDGE' | 'CONVEX_VERTICAL' | 'REENTRANT_VERTICAL';
  faceIds: string[]; lengthM: number;
}
export interface DerivedResidentialHouseGeometry {
  id: string; kind: 'RECTANGLE' | 'L_PLAN' | 'RIGHT_ANGLED_PLAN' | 'PARTIAL_UPPER_STOREY' | 'PITCHED_ROOF';
  pitchedRoof?: Omit<DerivedRectangularPitchedHouse, 'geometry'>;
  partialUpperStorey?: DerivedPartialUpperStorey;
  interiorVertices: HousePoint[]; faces: DerivedHouseFace[]; bays: DerivedHouseBay[]; junctions: HouseJunction[];
  floorAreaM2: number; groundPerimeterM: number; volumeM3: number;
  conventions: { source: string; description: string }[];
}

const cross = (a: HousePoint, b: HousePoint) => a.xM * b.yM - a.yM * b.xM;
const subtract = (a: HousePoint, b: HousePoint): HousePoint => ({ xM: a.xM - b.xM, yM: a.yM - b.yM });
const polygonArea = (points: HousePoint[]) => points.reduce((sum, p, i) => sum + cross(p, points[(i + 1) % points.length]), 0) / 2;
const length = (p: HousePoint) => Math.hypot(p.xM, p.yM);

export type AdmittedOutline = 'RECTANGLE_OR_L' | 'RIGHT_ANGLED';
/** The limit of a right-angled outline. It is ours: the method has none. */
export const mostCorners = 24;
const admitsCorners = (count: number, admitted: AdmittedOutline) => admitted === 'RIGHT_ANGLED' ? count >= 4 && count <= mostCorners : count === 4 || count === 6;
/** `turns` is negative at a reentrant corner, and 0 where an edge goes straight on or back. */
const admitsTurns = (turns: readonly number[], admitted: AdmittedOutline) => turns.every(turn => turn !== 0) &&
  (admitted === 'RIGHT_ANGLED' || turns.filter(turn => turn < 0).length === (turns.length === 6 ? 1 : 0));
/** Exact orthogonal segment intersection test, excluding the declared adjacent endpoints. */
export function edgesMeet(points: readonly HousePoint[]): boolean {
  for (let i = 0; i < points.length; i++) for (let j = i + 2; j < points.length; j++) {
    if (i === 0 && j === points.length - 1) continue;
    const a = points[i], b = points[(i + 1) % points.length], c = points[j], d = points[(j + 1) % points.length];
    if (Math.max(Math.min(a.xM, b.xM), Math.min(c.xM, d.xM)) <= Math.min(Math.max(a.xM, b.xM), Math.max(c.xM, d.xM)) &&
        Math.max(Math.min(a.yM, b.yM), Math.min(c.yM, d.yM)) <= Math.min(Math.max(a.yM, b.yM), Math.max(c.yM, d.yM))) return true;
  }
  return false;
}

/**
 * ✅ Annexe IV §1.3.5 Figures5/7: interior opposing faces own losses, not drawing perimeter.
 * ✅ Annexe III §3.2.3.11 Eq19: external wing side masks are infinite vertical planes;
 * their actual depth/clearance/receiver width are separate from thermal interior dimensions.
 * Each level must be a rectangle or L with a continuous offset. `RIGHT_ANGLED` admits any outline
 * with right angles and up to 24 corners. Its caller adds what the lateral masks leave out: they are only the walls that meet in a reentrant corner.
 */
export function deriveResidentialHouseGeometry(input: PhysicalResidentialHouseGeometry, admitted: AdmittedOutline = 'RECTANGLE_OR_L'): DerivedResidentialHouseGeometry {
  function fail(code: HouseGeometryIssue['code'], path: string, id: string, message: string): never {
    throw new HouseGeometryError({ code, inputPath: path, componentId: id, message });
  }
  if (!input || typeof input !== 'object') fail('MISSING_FACT', 'house', 'house', 'An explicit physical house is required.');
  // Inspect this owned transport before cloning/reading: no execution of caller accessors.
  const ancestors = new Set<object>();
  const inspect = (value: unknown, path: string): void => {
    if (value !== null && typeof value === 'object') {
      if (ancestors.has(value)) fail('INVALID_GEOMETRY', path, 'house', 'Cyclic geometry is not a physical declaration.');
      ancestors.add(value);
      if (Array.isArray(value)) {
        if (Object.getPrototypeOf(value) !== Array.prototype)
          fail('INVALID_GEOMETRY', path, 'house', 'Use a standard dense own-data array, without inherited overrides.');
        for (const key of Reflect.ownKeys(value)) {
          if (key === 'length') continue;
          if (typeof key !== 'string' || !/^(0|[1-9][0-9]*)$/.test(key) || Number(key) >= value.length)
            fail('INVALID_GEOMETRY', path, 'house', 'Arrays may contain only their dense own numerical entries.');
        }
        for (let i = 0; i < value.length; i++) {
          const item = Object.getOwnPropertyDescriptor(value, String(i));
          if (!item || !item.enumerable || !('value' in item))
            fail('INVALID_GEOMETRY', `${path}[${i}]`, 'house', 'Every array index must be an enumerable own data operand.');
        }
      } else if (![Object.prototype, null].includes(Object.getPrototypeOf(value)))
        fail('INVALID_GEOMETRY', path, 'house', 'Use plain serializable own data.');
      for (const key of Reflect.ownKeys(value)) {
        if (Array.isArray(value) && key === 'length') continue;
        const d = Object.getOwnPropertyDescriptor(value, key);
        if (typeof key !== 'string' || !d || !d.enumerable || !('value' in d))
          fail('INVALID_GEOMETRY', path, 'house', 'Hidden, symbolic or accessor operands are not physical declarations.');
        inspect(d.value, `${path}.${String(key)}`);
      }
      ancestors.delete(value);
    } else if (!['string', 'number', 'boolean'].includes(typeof value) || (typeof value === 'number' && !Number.isFinite(value)))
      fail('INVALID_GEOMETRY', path, 'house', 'Use explicit finite serializable operands.');
  };
  inspect(input, 'house');
  const text = (owner: object, key: string, path: string, id: string): string => {
    const d = Object.getOwnPropertyDescriptor(owner, key);
    if (!d || typeof d.value !== 'string' || !d.value.trim())
      fail('MISSING_FACT', path, id, 'An explicit own nonempty string declaration is required.');
    return d.value;
  };
  const numeric = (owner: object, key: string, path: string, id: string): number => {
    const d = Object.getOwnPropertyDescriptor(owner, key);
    if (!d || typeof d.value !== 'number' || !Number.isFinite(d.value))
      fail('MISSING_FACT', path, id, 'An explicit own finite numerical operand is required.');
    return d.value;
  };
  const houseId = text(input, 'id', 'house.id', 'house');
  text(input, 'kind', 'house.kind', houseId);
  if (input.kind === 'RECTANGULAR_PITCHED_ROOF') {
    const { geometry, ...pitchedRoof } = deriveRectangularPitchedHouse(input);
    // The complete physical roof-ridge catalogue is heated only on an occupied gable.
    // A lost attic ridge belongs to its unheated enclosure, never an additional heated bridge.
    const junctions: HouseJunction[] = input.occupancy === 'HEATED_GABLE'
      ? [...geometry.junctions, { id: pitchedRoof.roofRidge.id, kind: 'ROOF_RIDGE', faceIds: [], lengthM: pitchedRoof.roofRidge.lengthM }]
      : geometry.junctions;
    return { ...geometry, kind: 'PITCHED_ROOF', junctions, pitchedRoof };
  }
  if (input.kind === 'ORTHOGONAL_PARTIAL_UPPER_STOREY') return derivePartialUpperStorey(input);
  for (const key of ['interiorHeightM', 'exteriorHeightM', 'rotationClockwiseDegrees']) numeric(input, key, `house.${key}`, houseId);
  if (input.kind !== 'ORTHOGONAL_SINGLE_LEVEL') fail('UNSUPPORTED_TOPOLOGY', 'house.kind', houseId, 'Only the admitted one-level orthogonal physical house is supported.');
  if (!Array.isArray(input.exteriorVertices) || !admitsCorners(input.exteriorVertices.length, admitted) || !Array.isArray(input.faces) || !Array.isArray(input.bays))
    fail('UNSUPPORTED_TOPOLOGY', 'house.exteriorVertices', input.id, 'Declare four rectangle or six L vertices, with faces and explicit bays.');
  if (input.faces.length !== input.exteriorVertices.length) fail('MISSING_FACT', 'house.faces', input.id, 'Every exterior edge needs one actual face.');
  if (!input.continuity || typeof input.continuity !== 'object' || input.continuity.kind !== 'CONTINUOUS_OFFSET_JUNCTIONS')
    fail('MISSING_FACT', 'house.continuity', input.id, 'Actual junction construction must establish unambiguous inward face intersections.');
  text(input.continuity, 'source', 'house.continuity.source', houseId);
  for (const [i, point] of input.exteriorVertices.entries()) {
    if (!point || typeof point !== 'object' || Array.isArray(point)) fail('INVALID_GEOMETRY', `house.exteriorVertices[${i}]`, houseId, 'An explicit drawing point is required.');
    for (const key of ['xM', 'yM']) numeric(point, key, `house.exteriorVertices[${i}].${key}`, houseId);
  }
  for (const [i, face] of input.faces.entries()) {
    if (!face || typeof face !== 'object' || Array.isArray(face)) fail('INVALID_GEOMETRY', `house.faces[${i}]`, houseId, 'An explicit actual face is required.');
    const id = text(face, 'id', `house.faces[${i}].id`, houseId);
    text(face, 'constructionId', `house.faces[${i}].constructionId`, id);
    text(face, 'offsetSource', `house.faces[${i}].offsetSource`, id);
    numeric(face, 'inwardOffsetM', `house.faces[${i}].inwardOffsetM`, id);
  }
  for (const [i, bay] of input.bays.entries()) {
    if (!bay || typeof bay !== 'object' || Array.isArray(bay)) fail('INVALID_GEOMETRY', `house.bays[${i}]`, houseId, 'An explicit hosted product is required.');
    const id = text(bay, 'id', `house.bays[${i}].id`, houseId);
    for (const key of ['faceId', 'typeId']) text(bay, key, `house.bays[${i}].${key}`, id);
    for (const key of ['startM', 'sillM', 'widthM', 'heightM']) numeric(bay, key, `house.bays[${i}].${key}`, id);
  }
  if (!(input.interiorHeightM > 0) || !(input.exteriorHeightM > 0) || !Number.isFinite(input.rotationClockwiseDegrees) || input.rotationClockwiseDegrees < 0 || input.rotationClockwiseDegrees >= 360)
    fail('INVALID_GEOMETRY', 'house', input.id, 'Heights must be positive and rotation within [0,360).');
  const points = input.exteriorVertices;
  const vectors = points.map((p, i) => subtract(points[(i + 1) % points.length], p));
  const directions = vectors.map((v, i) => {
    if (!(length(v) > 0) || (v.xM !== 0 && v.yM !== 0)) fail('UNSUPPORTED_TOPOLOGY', `house.exteriorVertices[${i}]`, input.id, 'Edges must be nonzero and axis-aligned before rotation.');
    return { xM: v.xM / length(v), yM: v.yM / length(v) };
  });
  if (!(polygonArea(points) > 0)) fail('INVALID_GEOMETRY', 'house.exteriorVertices', input.id, 'Order exterior vertices counterclockwise without duplicate closing vertex.');
  if (edgesMeet(points)) fail('INVALID_GEOMETRY', 'house.exteriorVertices', input.id, 'Non-adjacent exterior edges intersect.');
  const ids = new Set<string>();
  for (const [i, face] of input.faces.entries()) {
    if (!face.id?.trim() || ids.has(face.id) || !face.constructionId?.trim()) fail('CONFLICTING_DECLARATION', `house.faces[${i}]`, face.id, 'Unique face and construction identities are required.');
    ids.add(face.id);
    if (!(face.inwardOffsetM >= 0) || !face.offsetSource?.trim()) fail('MISSING_FACT', `house.faces[${i}].inwardOffsetM`, face.id, 'Declare the finite actual method interior offset and its source.');
  }
  const turns = directions.map((v, i) => cross(directions[(i + directions.length - 1) % directions.length], v));
  if (!admitsTurns(turns, admitted))
    fail('UNSUPPORTED_TOPOLOGY', 'house.exteriorVertices', input.id, 'Only a rectangle or one-reentrant-corner L is admitted.');
  const interior = points.map((p, i) => {
    const previous = (i + points.length - 1) % points.length;
    const a = directions[previous], b = directions[i];
    const first = { xM: p.xM - a.yM * input.faces[previous].inwardOffsetM, yM: p.yM + a.xM * input.faces[previous].inwardOffsetM };
    const second = { xM: p.xM - b.yM * input.faces[i].inwardOffsetM, yM: p.yM + b.xM * input.faces[i].inwardOffsetM };
    const t = cross(subtract(second, first), b) / cross(a, b);
    return { xM: first.xM + t * a.xM, yM: first.yM + t * a.yM };
  });
  // Between two reentrant corners the walls can meet although every single face keeps its length.
  if (points.length > 6 && edgesMeet(interior)) fail('INVALID_GEOMETRY', 'house.exteriorVertices', input.id, 'A part of the plan is narrower than its two walls.');
  const rotation = input.rotationClockwiseDegrees * Math.PI / 180;
  const rotate = (p: HousePoint): HousePoint => ({ xM: p.xM * Math.cos(rotation) + p.yM * Math.sin(rotation), yM: -p.xM * Math.sin(rotation) + p.yM * Math.cos(rotation) });
  const faces: DerivedHouseFace[] = input.faces.map((face, i) => {
    const end = (i + points.length - 1) % points.length;
    const next = (i + 1) % points.length;
    const interiorVector = subtract(interior[next], interior[i]);
    if (!(interiorVector.xM * directions[i].xM + interiorVector.yM * directions[i].yM > 0))
      fail('INVALID_GEOMETRY', `house.faces[${i}].inwardOffsetM`, face.id, 'Offsets collapse or reverse the actual interior face.');
    const orientation = annexAzimuthToOrientation(((-Math.atan2(directions[i].yM, directions[i].xM) * 180 / Math.PI + input.rotationClockwiseDegrees) % 360 + 360) % 360);
    const masks: NearMask[] = [];
    if (turns[i] < 0) masks.push({ kind: 'vertical-left', depth: meters(length(vectors[end])), clearance: meters(0), width: meters(length(vectors[i])) });
    if (turns[next] < 0) masks.push({ kind: 'vertical-right', depth: meters(length(vectors[next])), clearance: meters(0), width: meters(length(vectors[i])) });
    return { id: face.id, constructionId: face.constructionId, exteriorStart: rotate(points[i]), exteriorEnd: rotate(points[next]),
      interiorStart: rotate(interior[i]), interiorEnd: rotate(interior[next]), exteriorLengthM: length(vectors[i]), interiorLengthM: length(interiorVector),
      opposingStartM: (interior[i].xM - points[i].xM) * directions[i].xM + (interior[i].yM - points[i].yM) * directions[i].yM,
      opposingEndM: (interior[next].xM - points[i].xM) * directions[i].xM + (interior[next].yM - points[i].yM) * directions[i].yM,
      grossLossAreaM2: length(interiorVector) * input.interiorHeightM, netLossAreaM2: length(interiorVector) * input.interiorHeightM, orientation, nearMasks: masks };
  });
  const bayIds = new Set<string>();
  const bays = input.bays.map((bay, i) => {
    const face = faces.find(f => f.id === bay.faceId);
    if (!face || !bay.id?.trim() || bayIds.has(bay.id) || !bay.typeId?.trim()) fail('CONFLICTING_DECLARATION', `house.bays[${i}]`, bay.id, 'A unique bay must reference one actual face and type.');
    bayIds.add(bay.id);
    if (!(bay.widthM > 0) || !(bay.heightM > 0) || bay.startM < 0 || bay.sillM < 0 || bay.startM + bay.widthM > face.exteriorLengthM || bay.sillM + bay.heightM > input.exteriorHeightM)
      fail('INVALID_GEOMETRY', `house.bays[${i}]`, bay.id, 'The explicit bay rectangle must lie within its actual receiving face.');
    if (bay.startM < face.opposingStartM || bay.startM + bay.widthM > face.opposingEndM || bay.sillM + bay.heightM > input.interiorHeightM)
      fail('INVALID_GEOMETRY', `house.bays[${i}]`, bay.id, 'The whole product must lie within the actual opposing interior heated face span and loss height; no clipping or invented corner construction is permitted.');
    for (const other of input.bays.slice(0, i)) if (other.faceId === bay.faceId && Math.max(other.startM, bay.startM) < Math.min(other.startM + other.widthM, bay.startM + bay.widthM) && Math.max(other.sillM, bay.sillM) < Math.min(other.sillM + other.heightM, bay.sillM + bay.heightM))
      fail('CONFLICTING_DECLARATION', `house.bays[${i}]`, bay.id, 'Hosted bay rectangles overlap.');
    const areaM2 = bay.widthM * bay.heightM;
    face.netLossAreaM2 -= areaM2;
    if (!(face.netLossAreaM2 > 0)) fail('INVALID_GEOMETRY', `house.bays[${i}]`, bay.id, 'Bay losses must leave positive opposing opaque face area.');
    const nearMasks = face.nearMasks.map(mask => ({ ...mask, width: meters(bay.widthM), clearance: meters(mask.kind === 'vertical-left' ? bay.startM : face.exteriorLengthM - bay.startM - bay.widthM) }));
    return { ...bay, areaM2, orientation: face.orientation, nearMasks };
  });
  const floorAreaM2 = polygonArea(interior);
  const groundPerimeterM = faces.reduce((sum, f) => sum + f.interiorLengthM, 0);
  const volumeM3 = floorAreaM2 * input.interiorHeightM;
  if (![floorAreaM2, groundPerimeterM, volumeM3, ...faces.map(f => f.grossLossAreaM2)].every(n => Number.isFinite(n) && n > 0))
    fail('INVALID_GEOMETRY', 'house', input.id, 'Derived physical dimensions must remain finite and positive.');
  const junctions: HouseJunction[] = faces.flatMap((face, i) => [
    { id: `${face.id}:floor`, kind: 'WALL_FLOOR', faceIds: [face.id], lengthM: face.interiorLengthM },
    { id: `${face.id}:roof`, kind: 'WALL_ROOF', faceIds: [face.id], lengthM: face.interiorLengthM },
    { id: `${input.faces[(i + faces.length - 1) % faces.length].id}:${face.id}:vertical`, kind: turns[i] < 0 ? 'REENTRANT_VERTICAL' : 'CONVEX_VERTICAL', faceIds: [input.faces[(i + faces.length - 1) % faces.length].id, face.id], lengthM: input.interiorHeightM },
  ]);
  return { id: input.id, kind: points.length === 4 ? 'RECTANGLE' : points.length === 6 ? 'L_PLAN' : 'RIGHT_ANGLED_PLAN', interiorVertices: interior.map(rotate), faces, bays, junctions, floorAreaM2, groundPerimeterM, volumeM3,
    conventions: [{ source: 'Annexe IV §1.3.5 Figures5/7', description: 'Interior opposing faces own loss areas; exterior faces own receiving geometry.' }, { source: 'Annexe III §3.2.3.11 Eq19', description: 'Actual perpendicular reentrant wings form infinite lateral masks; no diffuse or reflected attenuation.' }] };
}

/**
 * REQ-085. Annexe IV §1.3.5, lines 398–401, uses opposed interior faces.
 * The floor band loses heat through its junction (470, 7890).
 * Annexe III 1085/1099/1425 keeps horizontal near factors at 1. Terraces have no vertical side mask.
 */
function derivePartialUpperStorey(input: PartialUpperStoreyHouseGeometry): DerivedResidentialHouseGeometry {
  function fail(code: HouseGeometryIssue['code'], path: string, id: string, message: string): never {
    throw new HouseGeometryError({ code, inputPath: path, componentId: id, message });
  }
  for (const key of Object.keys(input)) if (!['kind', 'id', 'levels', 'intermediateFloor', 'pressureHeightBand', 'continuity'].includes(key))
    fail('UNSUPPORTED_TOPOLOGY', `house.${key}`, input.id, 'Unknown partial-level topology facts are not ignored.');
  if (!Array.isArray(input.levels) || input.levels.length !== 2)
    fail('MISSING_FACT', 'house.levels', input.id, 'Declare exactly ground and genuinely partial upper heated drawings.');
  if (!input.intermediateFloor || !(input.intermediateFloor.thicknessM > 0) || !Number.isFinite(input.intermediateFloor.thicknessM) ||
      typeof input.intermediateFloor.source !== 'string' || !input.intermediateFloor.source.trim())
    fail('MISSING_FACT', 'house.intermediateFloor', input.id, 'Declare actual intermediate solid thickness/source; no wall-height or air-volume default.');
  if (!input.pressureHeightBand || !['BELOW_15_M', 'FROM_15_TO_50_M', 'ABOVE_50_M'].includes(input.pressureHeightBand.band) ||
      typeof input.pressureHeightBand.source !== 'string' || !input.pressureHeightBand.source.trim())
    fail('MISSING_FACT', 'house.pressureHeightBand', input.id, 'The existing sourced pressure-height band is not inferred from volume or storey count.');
  if (input.continuity?.kind !== 'CONTINUOUS_OFFSET_JUNCTIONS' || typeof input.continuity.source !== 'string' || !input.continuity.source.trim())
    fail('MISSING_FACT', 'house.continuity', input.id, 'Attribute actual level/slab/roof-step continuity.');
  for (const [i, level] of input.levels.entries()) {
    if (level && typeof level === 'object') for (const key of Object.keys(level)) if (!['elevationM', 'drawing', 'roofConstructionId'].includes(key))
      fail('UNSUPPORTED_TOPOLOGY', `house.levels[${i}].${key}`, input.id, 'Only actual heated level drawings and declared flat roof references are admitted.');
    if (!level || !level.drawing || !Number.isFinite(level.elevationM) || typeof level.roofConstructionId !== 'string' || !level.roofConstructionId.trim())
      fail('MISSING_FACT', `house.levels[${i}]`, input.id, 'Declare level elevation, physical drawing and actual roof construction reference.');
  }
  const [lower, higher] = input.levels;
  const ground = deriveResidentialHouseGeometry(lower.drawing), upper = deriveResidentialHouseGeometry(higher.drawing);
  if (ground.kind !== 'RECTANGLE' || upper.kind !== 'RECTANGLE')
    fail('UNSUPPORTED_TOPOLOGY', 'house.levels', input.id, 'This first aligned partial-level consumer requires actual nested rectangles; cross-level L receiving-face segmentation remains explicit subsequent admission, never a box replacement.');
  if (lower.drawing.id === higher.drawing.id || lower.drawing.rotationClockwiseDegrees !== higher.drawing.rotationClockwiseDegrees)
    fail('CONFLICTING_DECLARATION', 'house.levels', input.id, 'Distinct actual level IDs share one rotation/drawing coordinate system.');
  if (lower.elevationM !== 0 || higher.elevationM !== lower.drawing.interiorHeightM + input.intermediateFloor.thicknessM)
    fail('CONFLICTING_DECLARATION', 'house.levels[1].elevationM', input.id, 'Upper interior floor must coincide with the declared lower room plus solid band, not an unknown gap.');
  if (lower.drawing.exteriorHeightM !== higher.elevationM)
    fail('CONFLICTING_DECLARATION', 'house.levels[0].drawing.exteriorHeightM', lower.drawing.id, 'Actual stacked external receiver spans must meet at the upper datum without overlapping facade bands.');
  const extent = (points: HousePoint[]) => ({ minX: Math.min(...points.map(p => p.xM)), maxX: Math.max(...points.map(p => p.xM)),
    minY: Math.min(...points.map(p => p.yM)), maxY: Math.max(...points.map(p => p.yM)) });
  const g = extent(lower.drawing.exteriorVertices), u = extent(higher.drawing.exteriorVertices);
  if (u.minX < g.minX || u.maxX > g.maxX || u.minY < g.minY || u.maxY > g.maxY)
    fail('UNSUPPORTED_TOPOLOGY', 'house.levels[1].drawing.exteriorVertices', higher.drawing.id, 'Upper floor must actually lie on the lower heated footprint; overhang/void/unheated interfaces require their own contract.');
  const alongX = u.minY === g.minY && u.maxY === g.maxY && (u.minX === g.minX || u.maxX === g.maxX) && u.maxX - u.minX < g.maxX - g.minX;
  const alongY = u.minX === g.minX && u.maxX === g.maxX && (u.minY === g.minY || u.maxY === g.maxY) && u.maxY - u.minY < g.maxY - g.minY;
  if (!alongX && !alongY)
    fail('UNSUPPORTED_TOPOLOGY', 'house.levels[1].drawing.exteriorVertices', higher.drawing.id, 'Declare one genuinely partial aligned end; full equal floors or inset courtyard are not substituted.');
  // Axis-aligned interior bounds are obtained before rotation; exact declared offsets, not U-derived thickness.
  const unrotatedGround = deriveResidentialHouseGeometry({ ...lower.drawing, rotationClockwiseDegrees: 0 });
  const gi = extent(unrotatedGround.interiorVertices);
  const coveredX = Math.max(0, Math.min(gi.maxX, u.maxX) - Math.max(gi.minX, u.minX));
  const coveredY = Math.max(0, Math.min(gi.maxY, u.maxY) - Math.max(gi.minY, u.minY));
  const terraceLoss = ground.floorAreaM2 - coveredX * coveredY;
  const terraceReceiving = (g.maxX - g.minX) * (g.maxY - g.minY) - (u.maxX - u.minX) * (u.maxY - u.minY);
  if (!(terraceLoss > 0) || !Number.isFinite(terraceLoss))
    fail('INVALID_GEOMETRY', 'house.levels', input.id, 'Actual opposed terrace area must remain positive, not ground minus upper interior blindly.');
  const prefix = (drawing: ResidentialHouseGeometry, data: DerivedResidentialHouseGeometry) => ({
    faces: data.faces.map(face => ({ ...face, id: `${drawing.id}:${face.id}` })),
    bays: data.bays.map(bay => ({ ...bay, id: `${drawing.id}:${bay.id}`, faceId: `${drawing.id}:${bay.faceId}` })),
    junctions: data.junctions.map(j => ({ ...j, id: `${drawing.id}:${j.id}`, faceIds: j.faceIds.map(id => `${drawing.id}:${id}`) })),
  });
  const a = prefix(lower.drawing, ground), b = prefix(higher.drawing, upper);
  const junctions = a.junctions.filter(j => j.kind !== 'WALL_ROOF');
  for (const junction of b.junctions) {
    if (junction.kind !== 'WALL_FLOOR') { junctions.push(junction); continue; }
    const faceId = junction.faceIds[0].slice(higher.drawing.id.length + 1);
    const index = higher.drawing.faces.findIndex(face => face.id === faceId);
    const first = higher.drawing.exteriorVertices[index], last = higher.drawing.exteriorVertices[(index + 1) % 4];
    const onLowerOutside = (first.xM === last.xM && (first.xM === g.minX || first.xM === g.maxX)) ||
      (first.yM === last.yM && (first.yM === g.minY || first.yM === g.maxY));
    junctions.push({ ...junction, id: `${higher.drawing.id}:${faceId}:${onLowerOutside ? 'intermediate-floor' : 'terrace-step'}`,
      kind: onLowerOutside ? 'WALL_INTERMEDIATE_FLOOR' : 'WALL_ROOF_STEP' });
  }
  // Lower roof/wall edges exist only on actual terrace boundaries, not under heated upper rooms.
  for (let i = 0; i < lower.drawing.faces.length; i++) {
    const f = lower.drawing.faces[i], first = lower.drawing.exteriorVertices[i], last = lower.drawing.exteriorVertices[(i + 1) % 4];
    const total = ground.faces[i].interiorLengthM;
    const horizontal = first.yM === last.yM;
    const segmentMin = horizontal ? Math.min(first.xM, last.xM) : Math.min(first.yM, last.yM);
    const segmentMax = horizontal ? Math.max(first.xM, last.xM) : Math.max(first.yM, last.yM);
    const coveredMin = horizontal ? u.minX : u.minY, coveredMax = horizontal ? u.maxX : u.maxY;
    const onUpperOutside = horizontal ? first.yM === u.minY || first.yM === u.maxY : first.xM === u.minX || first.xM === u.maxX;
    const exteriorCovered = onUpperOutside ? Math.max(0, Math.min(segmentMax, coveredMax) - Math.max(segmentMin, coveredMin)) : 0;
    if (exteriorCovered === segmentMax - segmentMin) continue;
    // Partial terrace boundary ends at the actual upper outside plane; opposing endpoints use lower offsets.
    const receiver = ground.faces[i];
    const direction = horizontal ? Math.sign(last.xM - first.xM) : Math.sign(last.yM - first.yM);
    const origin = horizontal ? first.xM : first.yM;
    const t0 = direction * (coveredMin - origin), t1 = direction * (coveredMax - origin);
    const coveredStart = Math.min(t0, t1), coveredEnd = Math.max(t0, t1);
    const opposedCovered = onUpperOutside ? Math.max(0, Math.min(receiver.opposingEndM, coveredEnd) - Math.max(receiver.opposingStartM, coveredStart)) : 0;
    const exposed = total - opposedCovered;
    if (!(exposed > 0)) fail('INVALID_GEOMETRY', 'house.levels', f.id, 'Terrace boundary has no positive opposed junction span.');
    junctions.push({ id: `${lower.drawing.id}:${f.id}:terrace-roof`, kind: 'WALL_ROOF', faceIds: [`${lower.drawing.id}:${f.id}`], lengthM: exposed });
  }
  const roofs: DerivedHouseRoofPatch[] = [{ id: `${lower.drawing.id}:terrace-roof`, levelId: lower.drawing.id, constructionId: lower.roofConstructionId,
    lossAreaM2: terraceLoss, receiverAreaM2: terraceReceiving, elevationM: higher.elevationM, kind: 'LOWER_TERRACE' },
    { id: `${higher.drawing.id}:upper-roof`, levelId: higher.drawing.id, constructionId: higher.roofConstructionId,
      lossAreaM2: upper.floorAreaM2, receiverAreaM2: (u.maxX - u.minX) * (u.maxY - u.minY), elevationM: higher.elevationM + higher.drawing.exteriorHeightM, kind: 'UPPER_ROOF' }];
  // Delimiter-bearing caller IDs may otherwise collide after level-prefix projection.
  // Reject ambiguity; original caller IDs remain unchanged and visible at their own paths.
  for (const [kind, records] of [['faces', [...a.faces, ...b.faces]], ['bays', [...a.bays, ...b.bays]], ['junctions', junctions]] as const) {
    const seen = new Set<string>();
    for (const record of records) {
      if (seen.has(record.id)) fail('CONFLICTING_DECLARATION', 'house.levels', record.id, `Merged ${kind} identities must remain unique across actual levels.`);
      seen.add(record.id);
    }
  }
  const heatedFloorAreaM2 = ground.floorAreaM2 + upper.floorAreaM2;
  const volumeM3 = ground.volumeM3 + upper.volumeM3;
  const hZoneM = higher.elevationM + higher.drawing.interiorHeightM;
  return { ...ground, id: input.id, kind: 'PARTIAL_UPPER_STOREY', faces: [...a.faces, ...b.faces], bays: [...a.bays, ...b.bays], junctions, volumeM3,
    partialUpperStorey: { ground, upper, heatedFloorAreaM2, intermediateHeatedAreaM2: upper.floorAreaM2, hZoneM,
      roofPatches: roofs, intermediateFloorThicknessM: input.intermediateFloor.thicknessM, pressureHeightBand: input.pressureHeightBand },
    conventions: [...ground.conventions, { source: 'AnnexeIV1.3.5/REQ085; physical-volume route convention', description: 'Actual opposed partial roof/shared-floor inventory; sum heated prisms excluding solid band, no heated-heated exterior loss.' },
      { source: 'AnnexeIII3.2.1/3.2.3.11', description: 'Horizontal terrace near factors1 by source inclination; no finite-shadow or near-to-far substitution.' }] };
}
