import { Orientation, type EnvelopeOrientation } from '../core/building/types.js';
import { captureGasOwnData } from '../simulation/gas-radiator-heating.js';
import { deriveResidentialHouseGeometry, HouseGeometryError, type HouseGeometryIssue,
  type ResidentialHouseGeometry, type DerivedResidentialHouseGeometry, type HouseJunction } from './residential-house-geometry.js';

/** Explicit physical profiles, not a roof-name selection or a rectangular dispatch surrogate. */
export interface RectangularPitchedHouseGeometry {
  kind: 'RECTANGULAR_PITCHED_ROOF'; id: string;
  occupancy: 'HEATED_GABLE' | 'LOST_ATTIC';
  levels: [{ elevationM: number; drawing: ResidentialHouseGeometry }] |
    [{ elevationM: number; drawing: ResidentialHouseGeometry }, { elevationM: number; drawing: ResidentialHouseGeometry }];
  ridgeAxis: 'NORTH_SOUTH' | 'EAST_WEST';
  /** Heights relative to the highest heated level's interior floor. */
  roofProfile: {
    exteriorEavesHeightM: number; exteriorRidgeHeightM: number; inclinationDegrees: number;
    normalThicknessM: number;
    layerMeaning: 'UNIFORM_PARALLEL_TOTAL_ROOF_NO_EXCLUDED_FINISHES';
    eaveProjectionM: 0;
    slopeConstructionIds: [string, string]; source: string;
  };
  /** Actual heated-to-heated solid band; absent on one heated level. */
  intermediateFloor?: { thicknessM: number; source: string };
  /** Lost attic's actual horizontal ceiling solid band, not heated air. */
  atticCeiling?: { thicknessM: number; source: string };
  pressureHeightBand: { band: 'BELOW_15_M' | 'FROM_15_TO_50_M' | 'ABOVE_50_M'; source: string };
}
export interface DerivedPitchedRoofSlope {
  id: string; constructionId: string; facade: 'NORTH' | 'EAST' | 'SOUTH' | 'WEST';
  lossAreaM2: number; receiverAreaM2: number; inclinationDegrees: number;
}
export interface DerivedRectangularPitchedHouse {
  geometry: DerivedResidentialHouseGeometry;
  levels: DerivedResidentialHouseGeometry[];
  slopes: [DerivedPitchedRoofSlope, DerivedPitchedRoofSlope];
  interiorEavesHeightM: number; interiorRidgeHeightM: number;
  heatedFloorAreaM2: number; hZoneM: number;
  roofRidge: { id: string; lengthM: number; roofIds: [string, string] };
  /** Separate complete unheated enclosure; never added to heated volume. */
  attic?: { aiuM2: number; aueM2: number; volumeM3: number;
    slopeAreasM2: [number, number]; gableAndStubAreaM2: number };
}

/**
 * REQ-085: AnnexeIV1.3.5,398–421 and7890: opposing interior faces and true junction lengths.
 * REQ-022: AnnexeIV1.5.1,537: Aue includes ALL exterior/unheated enclosing components.
 * Parallel-plane offsets below are conditional Euclidean identities of the declared layers;
 * no material thickness, pitch, SHAB, ventilation or insulation property is inferred.
 */
export function deriveRectangularPitchedHouse(raw: RectangularPitchedHouseGeometry): DerivedRectangularPitchedHouse {
  function fail(code: HouseGeometryIssue['code'], inputPath: string, componentId: string, message: string): never {
    throw new HouseGeometryError({ code, inputPath, componentId, message });
  }
  let input: RectangularPitchedHouseGeometry;
  try {
    input = captureGasOwnData(raw, 'house');
    // The shared capture rejects accessors/cycles before this original-array check.
    // Cloning must not erase sparse/nonstandard-array transport evidence.
    const arrays = (value: unknown, path: string): void => {
      if (value === null || typeof value !== 'object') return;
      if (Array.isArray(value)) {
        if (Object.getPrototypeOf(value) !== Array.prototype)
          fail('INVALID_GEOMETRY', path, 'house', 'Use standard dense own-data arrays.');
        for (const key of Reflect.ownKeys(value)) {
          if (key === 'length') continue;
          if (typeof key !== 'string' || !/^(0|[1-9][0-9]*)$/.test(key) || Number(key) >= value.length)
            fail('INVALID_GEOMETRY', path, 'house', 'Arrays admit only their dense own numeric entries, without stray properties.');
        }
        for (let i = 0; i < value.length; i++) if (!Object.hasOwn(value, i))
          fail('INVALID_GEOMETRY', `${path}[${i}]`, 'house', 'Every array entry must be explicitly declared.');
      }
      for (const key of Object.keys(value)) {
        const descriptor = Object.getOwnPropertyDescriptor(value, key);
        if (descriptor && 'value' in descriptor) arrays(descriptor.value, `${path}.${key}`);
      }
    };
    arrays(raw, 'house');
  } catch (error) {
    if (error instanceof HouseGeometryError) throw error;
    return fail('INVALID_GEOMETRY', 'house', 'house', String(error));
  }
  function record(value: unknown, path: string, id: string): void {
    if (value === undefined) fail('MISSING_FACT', path, id, 'Declare the required physical record.');
    if (value === null || typeof value !== 'object' || Array.isArray(value) ||
        ![Object.prototype, null].includes(Object.getPrototypeOf(value)))
      fail('INVALID_GEOMETRY', path, id, 'Declare a plain own-data record, not an array or another representation.');
  }
  function text(owner: object, key: string, path: string, id: string): string {
    const descriptor = Object.getOwnPropertyDescriptor(owner, key);
    if (!descriptor || !descriptor.enumerable || !('value' in descriptor))
      fail('MISSING_FACT', path, id, 'Declare the named own-data physical fact.');
    if (typeof descriptor.value !== 'string')
      fail('INVALID_GEOMETRY', path, id, 'A present named physical fact must be a string.');
    if (!descriptor.value.trim()) fail('MISSING_FACT', path, id, 'Attribute the named physical fact with nonempty text.');
    return descriptor.value;
  }
  record(input, 'house', 'house');
  const houseId = text(input, 'id', 'house.id', 'house');
  text(input, 'kind', 'house.kind', houseId);
  text(input, 'occupancy', 'house.occupancy', houseId);
  text(input, 'ridgeAxis', 'house.ridgeAxis', houseId);
  const named = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0;
  const positive = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0;
  const close = (a: number, b: number) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
  if (!input || !named(input.id) || input.kind !== 'RECTANGULAR_PITCHED_ROOF')
    fail('MISSING_FACT', 'house', 'house', 'Declare the named physical rectangular pitched topology.');
  for (const key of Object.keys(input)) if (!['kind', 'id', 'occupancy', 'levels', 'ridgeAxis', 'roofProfile', 'intermediateFloor', 'atticCeiling', 'pressureHeightBand'].includes(key))
    fail('UNSUPPORTED_TOPOLOGY', `house.${key}`, input.id, 'Unsupported physical roof features are not ignored.');
  if (!['HEATED_GABLE', 'LOST_ATTIC'].includes(input.occupancy))
    fail('MISSING_FACT', 'house.occupancy', input.id, 'Pitch does not establish heated or unheated attic ownership.');
  if (!Array.isArray(input.levels) || ![1, 2].includes(input.levels.length) ||
      input.levels.some((_, i) => !Object.hasOwn(input.levels, i)))
    fail('MISSING_FACT', 'house.levels', input.id, 'Declare one or two actual dense heated level records.');
  for (let i = 0; i < input.levels.length; i++) {
    if (!Object.hasOwn(input.levels, i)) fail('MISSING_FACT', `house.levels[${i}]`, input.id, 'Every heated level needs an actual own record.');
    record(input.levels[i], `house.levels[${i}]`, input.id);
    record(input.levels[i].drawing, `house.levels[${i}].drawing`, input.id);
    if (!Number.isFinite(input.levels[i].elevationM))
      fail('MISSING_FACT', `house.levels[${i}]`, input.id, 'Every heated level needs its actual drawing and elevation.');
  }
  if (!['NORTH_SOUTH', 'EAST_WEST'].includes(input.ridgeAxis))
    fail('UNSUPPORTED_TOPOLOGY', 'house.ridgeAxis', input.id, 'The first roof has one centered cardinal ridge.');
  record(input.roofProfile, 'house.roofProfile', input.id);
  const roof = input.roofProfile;
  text(roof, 'source', 'house.roofProfile.source', input.id);
  text(roof, 'layerMeaning', 'house.roofProfile.layerMeaning', input.id);
  if (!roof || !positive(roof.exteriorEavesHeightM) || !positive(roof.exteriorRidgeHeightM) ||
      roof.exteriorRidgeHeightM <= roof.exteriorEavesHeightM || !positive(roof.normalThicknessM) || !named(roof.source))
    fail('MISSING_FACT', 'house.roofProfile', input.id, 'Declare exterior ridge/eaves and actual normal roof-layer thickness/source.');
  if (!positive(roof.inclinationDegrees) || roof.inclinationDegrees >= 90)
    fail('MISSING_FACT', 'house.roofProfile.inclinationDegrees', input.id, 'Declare the actual finite ordinary roof angle from horizontal.');
  if (roof.inclinationDegrees === 60)
    fail('UNSUPPORTED_TOPOLOGY', 'house.roofProfile.inclinationDegrees', input.id, 'The printed permeability classification leaves the exact60-degree roof/facade boundary unassigned; no angle substitute is chosen.');
  if (roof.layerMeaning !== 'UNIFORM_PARALLEL_TOTAL_ROOF_NO_EXCLUDED_FINISHES' || roof.eaveProjectionM !== 0)
    fail('UNSUPPORTED_TOPOLOGY', 'house.roofProfile', input.id, 'Only explicit uniform parallel layers with no projecting eaves are represented by this profile.');
  if (roof.slopeConstructionIds === undefined)
    fail('MISSING_FACT', 'house.roofProfile.slopeConstructionIds', input.id, 'Both real roof slopes need named constructions.');
  if (!Array.isArray(roof.slopeConstructionIds))
    fail('INVALID_GEOMETRY', 'house.roofProfile.slopeConstructionIds', input.id, 'The two actual slope references need a dense own array.');
  if (roof.slopeConstructionIds.length !== 2)
    fail('UNSUPPORTED_TOPOLOGY', 'house.roofProfile.slopeConstructionIds', input.id, 'Exactly two actual slope references are represented.');
  text(roof.slopeConstructionIds, '0', 'house.roofProfile.slopeConstructionIds[0]', input.id);
  text(roof.slopeConstructionIds, '1', 'house.roofProfile.slopeConstructionIds[1]', input.id);
  record(input.pressureHeightBand, 'house.pressureHeightBand', input.id);
  text(input.pressureHeightBand, 'band', 'house.pressureHeightBand.band', input.id);
  text(input.pressureHeightBand, 'source', 'house.pressureHeightBand.source', input.id);
  if (input.intermediateFloor !== undefined) {
    record(input.intermediateFloor, 'house.intermediateFloor', input.id);
    text(input.intermediateFloor, 'source', 'house.intermediateFloor.source', input.id);
  }
  if (input.atticCeiling !== undefined) {
    record(input.atticCeiling, 'house.atticCeiling', input.id);
    text(input.atticCeiling, 'source', 'house.atticCeiling.source', input.id);
  }
  if (!input.pressureHeightBand || !['BELOW_15_M', 'FROM_15_TO_50_M', 'ABOVE_50_M'].includes(input.pressureHeightBand.band) || !named(input.pressureHeightBand.source))
    fail('MISSING_FACT', 'house.pressureHeightBand', input.id, 'Declare the source pressure band separately from ridge/air geometry.');
  const intermediateThicknessM = (() => {
    if (input.levels.length === 1) {
      if (input.intermediateFloor !== undefined)
        fail('CONFLICTING_DECLARATION', 'house.intermediateFloor', input.id, 'A one-level gable does not manufacture an intermediate floor.');
      return 0; // No intermediate solid band exists on the explicitly selected single level.
    }
    const floor = input.intermediateFloor;
    if (!floor || !positive(floor.thicknessM) || !named(floor.source))
      fail('MISSING_FACT', 'house.intermediateFloor', input.id, 'Declare the actual intermediate heated solid band.');
    return floor.thicknessM;
  })();
  const closed = (record: object, keys: readonly string[], path: string) => {
    for (const key of Object.keys(record)) if (!keys.includes(key))
      fail('UNSUPPORTED_TOPOLOGY', `${path}.${key}`, input.id, 'An unsupported profile/level operand is not ignored.');
  };
  closed(roof, ['exteriorEavesHeightM', 'exteriorRidgeHeightM', 'inclinationDegrees', 'normalThicknessM', 'layerMeaning', 'eaveProjectionM', 'slopeConstructionIds', 'source'], 'house.roofProfile');
  closed(input.pressureHeightBand, ['band', 'source'], 'house.pressureHeightBand');
  if (input.intermediateFloor !== undefined) closed(input.intermediateFloor, ['thicknessM', 'source'], 'house.intermediateFloor');
  if (input.atticCeiling !== undefined) closed(input.atticCeiling, ['thicknessM', 'source'], 'house.atticCeiling');
  for (const [i, level] of input.levels.entries()) closed(level, ['elevationM', 'drawing'], `house.levels[${i}]`);
  const bounds = (points: { xM: number; yM: number }[]) => ({
    minX: Math.min(...points.map(p => p.xM)), maxX: Math.max(...points.map(p => p.xM)),
    minY: Math.min(...points.map(p => p.yM)), maxY: Math.max(...points.map(p => p.yM)),
  });
  const last = input.levels[input.levels.length - 1];
  const top = last.drawing;
  // This probe has no bays; the actual sloping opposing-face containment is checked below.
  const topBase = deriveResidentialHouseGeometry({ ...top, bays: [] });
  if (topBase.kind !== 'RECTANGLE' || ![0, 90, 180, 270].includes(top.rotationClockwiseDegrees))
    fail('UNSUPPORTED_TOPOLOGY', 'house.levels', input.id, 'Only actual aligned cardinal full rectangles are represented.');
  const outside = bounds(topBase.faces.flatMap(f => [f.exteriorStart, f.exteriorEnd]));
  const inside = bounds(topBase.interiorVertices);
  const span = input.ridgeAxis === 'NORTH_SOUTH' ? inside.maxX - inside.minX : inside.maxY - inside.minY;
  const ridgeLength = input.ridgeAxis === 'NORTH_SOUTH' ? inside.maxY - inside.minY : inside.maxX - inside.minX;
  const outsideSpan = input.ridgeAxis === 'NORTH_SOUTH' ? outside.maxX - outside.minX : outside.maxY - outside.minY;
  const outsideRidgeLength = input.ridgeAxis === 'NORTH_SOUTH' ? outside.maxY - outside.minY : outside.maxX - outside.minX;
  const pitch = Math.atan(2 * (roof.exteriorRidgeHeightM - roof.exteriorEavesHeightM) / outsideSpan);
  const computedInclinationDegrees = pitch * 180 / Math.PI;
  if (!close(roof.inclinationDegrees, computedInclinationDegrees))
    fail('CONFLICTING_DECLARATION', 'house.roofProfile.inclinationDegrees', input.id, 'The actual angle and exterior plane heights must describe the same roof.');
  const inclinationDegrees = roof.inclinationDegrees;
  const interiorRidge = roof.exteriorRidgeHeightM - roof.normalThicknessM / Math.cos(pitch);
  const interiorEaves = interiorRidge - span / 2 * Math.tan(pitch);
  // Centered interior planes require symmetric wall offsets; never recenter an asymmetric real roof.
  if (!close((inside.minX + inside.maxX) / 2, (outside.minX + outside.maxX) / 2) ||
      !close((inside.minY + inside.maxY) / 2, (outside.minY + outside.maxY) / 2))
    fail('UNSUPPORTED_TOPOLOGY', 'house.levels', input.id, 'Unequal opposed offsets would produce unequal interior eaves and need a complete separate profile.');
  if (!positive(interiorEaves) || !positive(interiorRidge) || !(inclinationDegrees > 0 && inclinationDegrees < 90))
    fail('INVALID_GEOMETRY', 'house.roofProfile', input.id, 'The actual layers must leave positive finite opposing interior roof planes.');
  if (input.occupancy === 'HEATED_GABLE' && !close(top.interiorHeightM, interiorEaves))
    fail('CONFLICTING_DECLARATION', 'house.levels', top.id, 'Declared heated eaves must match the actual offset roof plane.');
  if (input.occupancy === 'HEATED_GABLE' && !close(top.exteriorHeightM, roof.exteriorEavesHeightM))
    fail('CONFLICTING_DECLARATION', 'house.roofProfile', top.id, 'The actual exterior heated-gable receiver ends at its declared eaves.');
  if (!close(input.levels[0].elevationM, 0)) fail('CONFLICTING_DECLARATION', 'house.levels[0].elevationM', input.id, 'The ground heated level owns elevation0.');
  const levels = input.levels.map((level, index) => {
    if (index > 0 && !close(level.elevationM, input.levels[0].drawing.interiorHeightM + intermediateThicknessM))
      fail('CONFLICTING_DECLARATION', `house.levels[${index}].elevationM`, level.drawing.id, 'Upper elevation must match the real heated height and intermediate solid band.');
    if (index > 0 && !close(input.levels[0].drawing.exteriorHeightM, level.elevationM))
      fail('CONFLICTING_DECLARATION', 'house.levels[0].drawing.exteriorHeightM', input.levels[0].drawing.id,
        'The lower exterior receiver must meet the actual upper-floor datum, without overlapping or gapped facade bands.');
    const actual = deriveResidentialHouseGeometry(index === input.levels.length - 1 && input.occupancy === 'HEATED_GABLE'
      ? { ...level.drawing, interiorHeightM: interiorRidge, exteriorHeightM: roof.exteriorRidgeHeightM } : level.drawing);
    const otherBounds = bounds(actual.interiorVertices);
    const otherOutside = bounds(actual.faces.flatMap(f => [f.exteriorStart, f.exteriorEnd]));
    if (actual.kind !== 'RECTANGLE' || ![0, 90, 180, 270].includes(level.drawing.rotationClockwiseDegrees) ||
        !close(otherOutside.minX, outside.minX) || !close(otherOutside.maxX, outside.maxX) ||
        !close(otherOutside.minY, outside.minY) || !close(otherOutside.maxY, outside.maxY) || !close(otherBounds.minX, inside.minX) || !close(otherBounds.maxX, inside.maxX) ||
        !close(otherBounds.minY, inside.minY) || !close(otherBounds.maxY, inside.maxY) || !close(actual.floorAreaM2, topBase.floorAreaM2))
      fail('CONFLICTING_DECLARATION', `house.levels[${index}].drawing`, level.drawing.id, 'Heated levels need the same actual full interior footprint, not a bounding-box substitute.');
    if (index !== input.levels.length - 1 || input.occupancy !== 'HEATED_GABLE') return actual;
    const gable = (orientation: EnvelopeOrientation) => input.ridgeAxis === 'NORTH_SOUTH'
      ? orientation === Orientation.NORTH || orientation === Orientation.SOUTH
      : orientation === Orientation.EAST || orientation === Orientation.WEST;
    const rise = interiorRidge - interiorEaves;
    const faces = actual.faces.map(face => {
      const grossLossAreaM2 = face.interiorLengthM * interiorEaves + (gable(face.orientation) ? face.interiorLengthM * rise / 2 : 0);
      return { ...face, grossLossAreaM2, netLossAreaM2: grossLossAreaM2 - actual.bays.filter(b => b.faceId === face.id).reduce((a, b) => a + b.areaM2, 0) };
    });
    for (const bay of actual.bays) {
      const face = faces.find(f => f.id === bay.faceId);
      if (!face) fail('CONFLICTING_DECLARATION', 'house.levels.bays', bay.id, 'The hosted bay must own a real face.');
      const faceLength = face.exteriorLengthM;
      const tangent = { xM: (face.exteriorEnd.xM - face.exteriorStart.xM) / faceLength,
        yM: (face.exteriorEnd.yM - face.exteriorStart.yM) / faceLength };
      const roofAt = (t: number) => {
        const coordinate = input.ridgeAxis === 'NORTH_SOUTH' ? face.exteriorStart.xM + tangent.xM * t : face.exteriorStart.yM + tangent.yM * t;
        const center = input.ridgeAxis === 'NORTH_SOUTH' ? (inside.minX + inside.maxX) / 2 : (inside.minY + inside.maxY) / 2;
        return gable(face.orientation) ? interiorRidge - Math.abs(coordinate - center) * Math.tan(pitch) : interiorEaves;
      };
      if (bay.sillM + bay.heightM > Math.min(roofAt(bay.startM), roofAt(bay.startM + bay.widthM)))
        fail('CONFLICTING_DECLARATION', 'house.levels.bays', bay.id, 'The entire hosted bay must remain within its actual sloping opposing heated face.');
    }
    if (faces.some(face => !positive(face.netLossAreaM2)))
      fail('INVALID_GEOMETRY', 'house.levels.bays', top.id, 'Actual bay inventory must leave positive opaque face areas.');
    const junctions = actual.junctions.filter(j => j.kind !== 'WALL_ROOF').map(j => j.kind === 'CONVEX_VERTICAL' ? { ...j, lengthM: interiorEaves } : j);
    for (const face of faces) {
      if (gable(face.orientation)) for (const side of ['left', 'right'])
        junctions.push({ id: `${face.id}:roof:${side}`, kind: 'WALL_ROOF', faceIds: [face.id], lengthM: Math.hypot(face.interiorLengthM / 2, rise) });
      else junctions.push({ id: `${face.id}:roof`, kind: 'WALL_ROOF', faceIds: [face.id], lengthM: face.interiorLengthM });
    }
    return { ...actual, faces, junctions, volumeM3: actual.floorAreaM2 * (interiorEaves + rise / 2) };
  });
  const prefix = (data: DerivedResidentialHouseGeometry, levelId: string) => ({
    faces: data.faces.map(f => ({ ...f, id: `${levelId}:${f.id}` })),
    bays: data.bays.map(b => ({ ...b, id: `${levelId}:${b.id}`, faceId: `${levelId}:${b.faceId}` })),
    junctions: data.junctions.map(j => ({ ...j, id: `${levelId}:${j.id}`, faceIds: j.faceIds.map(id => `${levelId}:${id}`) })),
  });
  const projected = levels.map((data, i) => prefix(data, input.levels[i].drawing.id));
  const junctions: HouseJunction[] = projected.flatMap((data, i) => data.junctions.filter(j =>
    !(i < levels.length - 1 && j.kind === 'WALL_ROOF')).map(j => i > 0 && j.kind === 'WALL_FLOOR'
    ? { ...j, kind: 'WALL_INTERMEDIATE_FLOOR' as const } : j));
  const geometry = { ...levels[0], id: input.id, faces: projected.flatMap(p => p.faces), bays: projected.flatMap(p => p.bays), junctions,
    volumeM3: levels.reduce((sum, level) => sum + level.volumeM3, 0) };
  for (const records of [geometry.faces, geometry.bays, geometry.junctions]) {
    const seen = new Set<string>();
    for (const record of records) {
      if (seen.has(record.id)) fail('CONFLICTING_DECLARATION', 'house.levels', record.id, 'Projected actual level/component identities must remain unique.');
      seen.add(record.id);
    }
  }
  const facades = input.ridgeAxis === 'NORTH_SOUTH' ? ['WEST', 'EAST'] as const : ['NORTH', 'SOUTH'] as const;
  const slope = (index: 0 | 1): DerivedPitchedRoofSlope => ({
    id: `${input.id}:roof-slope:${index}`, constructionId: roof.slopeConstructionIds[index], facade: facades[index],
    lossAreaM2: ridgeLength * Math.hypot(span / 2, interiorRidge - interiorEaves),
    receiverAreaM2: outsideRidgeLength * Math.hypot(outsideSpan / 2, roof.exteriorRidgeHeightM - roof.exteriorEavesHeightM), inclinationDegrees,
  });
  const slopes: [DerivedPitchedRoofSlope, DerivedPitchedRoofSlope] = [slope(0), slope(1)];
  if (!slopes.every(s => positive(s.lossAreaM2) && positive(s.receiverAreaM2)))
    fail('INVALID_GEOMETRY', 'house.roofProfile', input.id, 'Actual slope loss and receiving areas must remain finite and positive.');
  let attic: DerivedRectangularPitchedHouse['attic'];
  if (input.occupancy === 'LOST_ATTIC') {
    if (!input.atticCeiling || !positive(input.atticCeiling.thicknessM) || !named(input.atticCeiling.source))
      fail('MISSING_FACT', 'house.atticCeiling', input.id, 'The actual ceiling solid band separates heated air from attic air.');
    const ceilingUpperDatum = top.interiorHeightM + input.atticCeiling.thicknessM;
    if (!close(top.exteriorHeightM, ceilingUpperDatum) || top.exteriorHeightM > roof.exteriorEavesHeightM)
      fail('CONFLICTING_DECLARATION', 'house.levels', top.id,
        'The lost-attic heated-wall receiver ends at its actual ceiling-solid upper datum, below the real exterior roof eave.');
    const stub = interiorEaves - ceilingUpperDatum;
    if (!Number.isFinite(stub) || stub < 0) fail('CONFLICTING_DECLARATION', 'house.atticCeiling', input.id, 'The enclosing roof must remain above the real heated ceiling and its solid band.');
    const rise = interiorRidge - interiorEaves;
    const gableAndStubAreaM2 = span * rise + topBase.groundPerimeterM * stub;
    attic = { aiuM2: topBase.floorAreaM2, aueM2: slopes[0].lossAreaM2 + slopes[1].lossAreaM2 + gableAndStubAreaM2,
      volumeM3: topBase.floorAreaM2 * (stub + rise / 2), slopeAreasM2: [slopes[0].lossAreaM2, slopes[1].lossAreaM2], gableAndStubAreaM2 };
    if (!positive(attic.aueM2) || !Number.isFinite(attic.volumeM3) || attic.volumeM3 < 0)
      fail('INVALID_GEOMETRY', 'house.atticCeiling', input.id, 'Complete enclosing areas and unheated air must remain finite.');
  } else if (input.atticCeiling !== undefined)
    fail('CONFLICTING_DECLARATION', 'house.atticCeiling', input.id, 'A heated gable has no fictitious lost-attic ceiling.');
  const heatedFloorAreaM2 = levels.reduce((sum, level) => sum + level.floorAreaM2, 0);
  const hZoneM = last.elevationM + (input.occupancy === 'HEATED_GABLE' ? interiorRidge : top.interiorHeightM);
  // Individually finite level inputs do not guarantee representable whole-house sums.
  // Refuse invalid outputs; never cap/round the actual physical operands to manufacture a result.
  if (![geometry.floorAreaM2, geometry.groundPerimeterM, geometry.volumeM3, heatedFloorAreaM2, hZoneM,
    interiorEaves, interiorRidge, ridgeLength, ...slopes.flatMap(slope => [slope.lossAreaM2, slope.receiverAreaM2, slope.inclinationDegrees])].every(positive))
    fail('INVALID_GEOMETRY', 'house', input.id, 'Final aggregate physical areas, lengths, volume and zone height must remain finite and positive.');
  return { geometry, levels, slopes, interiorEavesHeightM: interiorEaves, interiorRidgeHeightM: interiorRidge,
    heatedFloorAreaM2, roofRidge: { id: `${input.id}:roof-ridge`, lengthM: ridgeLength, roofIds: [slopes[0].id, slopes[1].id] },
    hZoneM, ...(attic === undefined ? {} : { attic }) };
}
