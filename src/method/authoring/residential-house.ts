import { isSecondProtectionKnown } from '../core/solar/shutter-support.js';
import { declaredAirFloors } from './compact-air-unit-with-heaters.js';
import type { CompactSlab } from './compact-ground-floor.js';
import { nonDuctedAirServedAreaSumIssue } from '../core/thermal-model/dh-heating-emission.js';
import { captureOwnData } from '../core/own-data.js';
import { authorCompactResidential, type CompactResidentialInput, type CompactResidentialResult, type CompactAuthoringRefusalCode, type CompactOneStoreyGeometry, type CompactTwoStoreyGeometry, type CompactOccupiedGableGeometry, type CompactOneLevelOccupiedGableGeometry, type CompactOrdinaryRoofSlope } from './compact-residential.js';
import { deriveResidentialHouseGeometry, HouseGeometryError, type ResidentialHouseGeometry,
  type DerivedResidentialHouseGeometry, type HouseGeometryIssue, type HouseJunction, type PhysicalResidentialHouseGeometry, type PartialUpperStoreyHouseGeometry } from './residential-house-geometry.js';
import type { ResidentialEvaluationWeather } from './residential-evaluation-types.js';
import type { Window } from '../core/building/types.js';
import type { RectangularPitchedHouseGeometry } from './residential-pitched-house-geometry.js';
import type { AtticBFactorSelectorInput } from '../core/building/attic-b-factor.js';
import type { UnheatedBufferLossInput } from '../core/building/unheated-buffer-reduction.js';
import { Orientation } from '../core/building/types.js';
import type { OpaqueSurfaceColorClass } from '../core/solar/opaque-surface-solar.js';

export interface HouseDeclarationSource {
  basis: 'SOURCE_DECLARATION' | 'CALLER_ASSUMPTION'; source: string;
  catalogue: { id: string; version: string; reference: string };
}
export interface HouseRoofConstruction extends HouseDeclarationSource { construction: 'ORDINARY_DECLARED_ASSEMBLED'; uValue: number; colorClass: OpaqueSurfaceColorClass }
export interface PartialUpperReferenceSurface { levels: [{ levelId: string; shabM2: number; mainRooms: number; source: string },
  { levelId: string; shabM2: number; mainRooms: number; source: string }]; source: string; floorAboveGroundM: number }
export interface HouseLevelReferenceSurface { levelId: string; shabM2: number; mainRooms: number; source: string }
export interface PitchedHouseReferenceSurface { levels: [HouseLevelReferenceSurface] | [HouseLevelReferenceSurface, HouseLevelReferenceSurface];
  source: string; floorAboveGroundM: number }
/** Raw caller facts. The full Aiu/Aue ratio source is compiled from the actual enclosing geometry. */
export type PhysicalHouseAtticDeclaration = { id: string; source: string; solarized: false; dhwHeatRejection: 0 } & (
  { method: 'DEFAULT_TABLE'; selector: Omit<AtticBFactorSelectorInput, 'buildingId' | 'atticId' | 'ratioSource'>; losses?: never } |
  { method: 'EXPLICIT_LOSSES'; losses: UnheatedBufferLossInput; selector?: never }
);
export interface HouseWallReceiver {
  faceId: string; profile: 'RECTANGULAR' | 'SYMMETRIC_GABLE'; elevationM: number;
  exteriorAreaM2: number;
  /** True exterior plane polygon, separate from interior opposing loss area. */
  vertices: Array<{ xM: number; yM: number; zM: number }>;
}
export interface HouseWallConstruction extends HouseDeclarationSource { uValue: number; colorClass: OpaqueSurfaceColorClass }
export interface HouseJunctionConstruction extends HouseDeclarationSource {
  selection: { kind: 'JUNCTION'; junctionId: string } |
    { kind: 'ELIGIBLE_CONSTRUCTION'; junctionKind: HouseJunction['kind']; constructionIds: string[] };
  psiValue: number;
  radiation: { kind: 'SIMPLIFIED'; sfC: number; sfE: number } |
    { kind: 'DETAILED_VERTICAL'; sfC: number; sfE: number; receiverFaceId: string; receiverStartM: number };
}
export type HouseWindowProduct = Pick<Window, 'uValue' | 'assembledSolarFactors' | 'bareLight' | 'revealNearMask' |
  'aouvMaxFraction' | 'openingType' | 'pmType' | 'pmAirPassageClass' | 'gpmControl' |
  'gpmClockType' | 'gpmDaySchedule' | 'gpmAutoController' | 'pmDetecPres' | 'pmStoreIsExterior' |
  'pmMotorized' | 'uValueWithPM' | 'protectedAssembledSolarFactors' | 'protectedLightTransmission' |
  'manualVenetianOptics' | 'manualVenetianOpticsThC' | 'manualVenetianOpticsThD'> & HouseDeclarationSource & {
    /** A screen inside against glare, beside the shutter or blind of `pmType`. */
    hasSecondPM: boolean;
    /** Project/reference product selection is distinct from the attribution of modelling values. */
    productBasis: 'ACTUAL_DECLARATION' | 'REFERENCE_EQUIPMENT';
    /** Actual mounting fact for the solar Table39 reading; light's e/frame is independently declared. */
    solarMounting: { glazingPosition: 'NEAR_INTERIOR' | 'OTHER'; glazingToExteriorPlaneM: number };
  };
export interface PreparedHouseAssembly {
  drawing: PhysicalResidentialHouseGeometry; derived: DerivedResidentialHouseGeometry;
  wallConstructions: Record<string, HouseWallConstruction>;
  wallOffsetMeaning: HouseWallOffsetMeaning;
  windowTypes: Record<string, HouseWindowProduct>;
  /** Original authored catalogue retained for revalidation; resolved class uses must not duplicate it. */
  junctionConstructions: HouseJunctionConstruction[];
  junctions: Array<{ geometry: HouseJunction; construction: HouseJunctionConstruction }>;
  roofConstructions?: Record<string, HouseRoofConstruction>;
  referenceSurface?: { shabM2: number; mainRooms: number; source: string; floorAboveGroundM: number };
  levelReferenceSurfaces?: HouseLevelReferenceSurface[];
  atticDeclaration?: PhysicalHouseAtticDeclaration;
  wallReceivers?: HouseWallReceiver[];
}

type ExpertFlatRoof = Extract<CompactResidentialInput['envelope'], { roofBoundary: { kind: 'EXTERIOR_FLAT_ROOF' } }>['roof'];
export interface HouseWallOffsetMeaning {
  kind: 'UNIFORM_TOTAL_WALL_ALL_LAYERS_NO_EXCLUDED_FINISHES'; source: string;
}
type ExpertInputFor<T> = T extends CompactResidentialInput ? Omit<T, 'geometry' | 'envelope' | 'physicalHouse'> & {
  house: ResidentialHouseGeometry;
  regulatorySurface: { shabM2: number; mainRooms: number; source: string; floorAboveGroundM: number };
  envelope: Omit<T['envelope'], 'wall' | 'windows' | 'windowTypes' | 'bridges' | 'externalShading' | 'roofBoundary' | 'roof' | 'attic' | 'ceiling' | 'slab' | 'crawlSpace'> & {
    /** A drawing takes a slab on the ground only. */
    slab: CompactSlab;
    roofBoundary: { kind: 'EXTERIOR_FLAT_ROOF' }; roof: ExpertFlatRoof; attic?: never; ceiling?: never;
    externalShading: { kind: 'NO_EXTERNAL_MASKS'; source: string };
    roofConstructions?: never;
    wallOffsetMeaning: HouseWallOffsetMeaning;
    wallConstructions: Record<string, HouseWallConstruction>;
    windowTypes: Record<string, HouseWindowProduct>;
    junctionConstructions: HouseJunctionConstruction[];
  };
} : never;
export type ExpertResidentialHouseInput = ExpertInputFor<CompactResidentialInput>;
type PartialExpertInputFor<T> = T extends ExpertResidentialHouseInput ? Omit<T, 'house' | 'regulatorySurface' | 'envelope'> & {
  house: PartialUpperStoreyHouseGeometry; regulatorySurface: PartialUpperReferenceSurface;
  envelope: Omit<T['envelope'], 'roof' | 'roofConstructions'> & { roof?: never; roofConstructions: Record<string, HouseRoofConstruction> };
} : never;
export type ExpertPartialUpperStoreyInput = PartialExpertInputFor<ExpertResidentialHouseInput>;
type PitchedExpertInputFor<T> = T extends ExpertResidentialHouseInput ? Omit<T, 'house' | 'regulatorySurface' | 'envelope'> & {
  regulatorySurface: PitchedHouseReferenceSurface;
} & (
  { house: Omit<RectangularPitchedHouseGeometry, 'occupancy' | 'atticCeiling'> & { occupancy: 'HEATED_GABLE'; atticCeiling?: never };
    envelope: Omit<T['envelope'], 'roofBoundary' | 'roof' | 'attic' | 'ceiling' | 'roofConstructions'> & {
      roofBoundary: { kind: 'OCCUPIED_GABLE' }; roofConstructions: Record<string, HouseRoofConstruction>;
      roof?: never; attic?: never; ceiling?: never } } |
  { house: RectangularPitchedHouseGeometry & { occupancy: 'LOST_ATTIC' };
    envelope: Omit<T['envelope'], 'roofBoundary' | 'roof' | 'attic' | 'ceiling' | 'roofConstructions'> & {
      roofBoundary: { kind: 'LOST_ATTIC' }; attic: PhysicalHouseAtticDeclaration;
      ceiling: HouseDeclarationSource & { uValue: number }; roof?: never; roofConstructions?: never } }
) : never;
export type ExpertPitchedHouseInput = PitchedExpertInputFor<ExpertResidentialHouseInput>;

type DrawingFields = 'house' | 'regulatorySurface' | 'envelope';
type PitchedPlan = Pick<ExpertPitchedHouseInput, DrawingFields>;
export type ResidentialHousePlan = Pick<ExpertResidentialHouseInput, DrawingFields> |
  Pick<ExpertPartialUpperStoreyInput, DrawingFields> | PitchedPlan;
export type ResidentialHouseProjection = Pick<CompactResidentialInput, 'geometry' | 'envelope'> & {
  physicalHouse: PreparedHouseAssembly;
};

export interface ExpertHouseRefusal { code: CompactAuthoringRefusalCode; componentId: string; inputPath: string; message: string }
export type ExpertResidentialHouseResult = (Extract<CompactResidentialResult, { status: 'authored' }> & { physicalDerivation: DerivedResidentialHouseGeometry & { wallReceivers?: HouseWallReceiver[] }; provenance: Extract<CompactResidentialResult, { status: 'authored' }>['provenance'] & { externalSurroundings: { kind: 'NO_EXTERNAL_MASKS'; source: string } } }) |
  { status: 'invalid'; reasons: ExpertHouseRefusal[]; physicalDerivation?: DerivedResidentialHouseGeometry };

/** Prepare geometry and construction ownership; geometry never chooses a coefficient or certification. */
export interface ResidentialHousePreparationInput {
  house: PhysicalResidentialHouseGeometry;
  regulatorySurface: PartialUpperReferenceSurface | PitchedHouseReferenceSurface | { shabM2: number; mainRooms: number; source: string; floorAboveGroundM: number };
  envelope: { roofBoundary: { kind: string }; externalShading: CompactResidentialInput['envelope']['externalShading']; wallOffsetMeaning: HouseWallOffsetMeaning;
    slab: { wallThickness: number }; wallConstructions: Record<string, HouseWallConstruction>;
    windowTypes: Record<string, HouseWindowProduct>; junctionConstructions: HouseJunctionConstruction[]; roofConstructions?: Record<string, HouseRoofConstruction>;
    attic?: PhysicalHouseAtticDeclaration; ceiling?: HouseDeclarationSource & { uValue: number } };
}
export function prepareResidentialHouse(input: ResidentialHousePreparationInput): PreparedHouseAssembly {
  try { input = captureOwnData(input, 'houseRequest'); }
  catch (error) { throw new HouseGeometryError({ code: 'INVALID_GEOMETRY', inputPath: 'houseRequest', componentId: 'house', message: String(error) }); }
  const derived = deriveResidentialHouseGeometry(input.house);
  function fail(code: HouseGeometryIssue['code'], path: string, id: string, message: string): never {
    throw new HouseGeometryError({ code, inputPath: path, componentId: id, message });
  }
  const named = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0;
  if (input.house.kind === 'ORTHOGONAL_SINGLE_LEVEL' && input.house.pressureHeightBand !== undefined) {
    const band = input.house.pressureHeightBand;
    if (!band || !['BELOW_15_M', 'FROM_15_TO_50_M', 'ABOVE_50_M'].includes(band.band) || !named(band.source))
      fail('MISSING_FACT', 'house.pressureHeightBand', input.house.id,
        'A declared Tableau 23 h_moy band requires a valid band and source; interior height does not supply it.');
    for (const key of Object.keys(band)) if (key !== 'band' && key !== 'source')
      fail('CONFLICTING_DECLARATION', `house.pressureHeightBand.${key}`, input.house.id, 'Unknown pressure-height-band field.');
  }
  const checkSource = (source: HouseDeclarationSource, path: string, id: string) => {
    if (!source || !['SOURCE_DECLARATION', 'CALLER_ASSUMPTION'].includes(source.basis) || !named(source.source) ||
        !source.catalogue || typeof source.catalogue !== 'object' || !named(source.catalogue.id) || !named(source.catalogue.version) || !named(source.catalogue.reference))
      fail('MISSING_FACT', path, id, 'Declare actual fact or explicit assumption with catalogue, version and reference.');
  };
  if (!input.envelope?.wallConstructions || !input.envelope.windowTypes || !Array.isArray(input.envelope.junctionConstructions))
    fail('MISSING_FACT', 'envelope', derived.id, 'Resolve physical constructions and every prepared junction explicitly.');
  // External surroundings are a separate caller fact/election, never derived from wall continuity or self-shading.
  const external: unknown = input.envelope.externalShading;
  if (external === undefined) fail('MISSING_FACT', 'envelope.externalShading', derived.id, 'Declare actual external surroundings separately from derived house self-shading.');
  if (!external || typeof external !== 'object' || Array.isArray(external))
    fail('INVALID_GEOMETRY', 'envelope.externalShading', derived.id, 'The external-obstruction declaration must be an attributed own-data record.');
  if (!('kind' in external) || (typeof external.kind === 'string' && !external.kind.trim()))
    fail('MISSING_FACT', 'envelope.externalShading.kind', derived.id, 'Declare the actual external-obstruction choice.');
  if (typeof external.kind !== 'string')
    fail('INVALID_GEOMETRY', 'envelope.externalShading.kind', derived.id, 'An entered external-obstruction choice must be a string.');
  if (external.kind !== 'NO_EXTERNAL_MASKS')
    fail('UNSUPPORTED_TOPOLOGY', 'envelope.externalShading.kind', derived.id, 'This first physical scope admits only explicitly declared no external obstructions; supplied external mask geometry is not ignored.');
  if (!('source' in external) || (typeof external.source === 'string' && !external.source.trim()))
    fail('MISSING_FACT', 'envelope.externalShading.source', derived.id, 'Attribute the external surroundings fact or explicit modelling assumption, not wall continuity.');
  if (typeof external.source !== 'string')
    fail('INVALID_GEOMETRY', 'envelope.externalShading.source', derived.id, 'An entered external-surroundings attribution must be a string.');
  if (Object.keys(external).some(key => !['kind', 'source'].includes(key)))
    fail('INVALID_GEOMETRY', 'envelope.externalShading', derived.id, 'The no-external-mask declaration must not hide inactive external geometry.');
  if (!input.envelope.roofBoundary || typeof input.envelope.roofBoundary !== 'object' || !named(input.envelope.roofBoundary.kind))
    fail('MISSING_FACT', 'envelope.roofBoundary', derived.id, 'Declare the actual supported roof boundary.');
  const pitched = derived.pitchedRoof;
  if (pitched === undefined && input.envelope.roofBoundary.kind !== 'EXTERIOR_FLAT_ROOF')
    fail('UNSUPPORTED_TOPOLOGY', 'envelope.roofBoundary', derived.id, 'This drawing requires its explicitly represented roof boundary.');
  if (pitched !== undefined && 'roof' in input.envelope)
    fail('CONFLICTING_DECLARATION', 'envelope.roof', derived.id, 'A pitched roof or attic ceiling conflicts with a flat roof declaration.');
  if (pitched !== undefined && input.house.kind === 'RECTANGULAR_PITCHED_ROOF' &&
      input.envelope.roofBoundary.kind !== (input.house.occupancy === 'HEATED_GABLE' ? 'OCCUPIED_GABLE' : 'LOST_ATTIC'))
    fail('CONFLICTING_DECLARATION', 'envelope.roofBoundary', derived.id, 'The actual roof occupancy and thermal boundary must agree.');
  const meaning = input.envelope.wallOffsetMeaning;
  if (!meaning || typeof meaning !== 'object' || meaning.kind !== 'UNIFORM_TOTAL_WALL_ALL_LAYERS_NO_EXCLUDED_FINISHES' || !named(meaning.source))
    fail('MISSING_FACT', 'envelope.wallOffsetMeaning', derived.id, 'Declare the actual full-wall/finish relationship; continuous offset geometry alone does not establish total ground-wall thickness.');
  // ✅ Annexe IV §4.3.1.2.2.1.2 Formula243 (master7194):
  // « w est l’épaisseur totale du mur, toutes couches comprises, en mètres ».
  // Equality follows only from the explicitly declared uniform full-wall/finish fact above.
  // No conversion is inferred for a stepped or differently finished construction.
  if (!input.envelope.slab || !Number.isFinite(input.envelope.slab.wallThickness) || input.envelope.slab.wallThickness <= 0)
    fail('MISSING_FACT', 'envelope.slab.wallThickness', derived.id, 'Declare the actual positive total ground-wall thickness.');
  const groundFaces = input.house.kind === 'ORTHOGONAL_SINGLE_LEVEL' ? input.house.faces : input.house.levels[0].drawing.faces;
  if (!groundFaces.every(face => face.inwardOffsetM === input.envelope.slab.wallThickness))
    fail('CONFLICTING_DECLARATION', 'envelope.slab.wallThickness', derived.id, 'Declared total wall thickness contradicts the actual uniform full-wall offsets; no slab width is substituted.');
  for (const face of derived.faces) {
    const construction = input.envelope.wallConstructions[face.constructionId];
    checkSource(construction, `envelope.wallConstructions.${face.constructionId}`, face.id);
    if (!(construction.uValue > 0) || !Number.isFinite(construction.uValue) || !['CLAIR', 'MOYEN', 'SOMBRE', 'NOIR'].includes(construction.colorClass))
      fail('INVALID_GEOMETRY', `envelope.wallConstructions.${face.constructionId}`, face.id, 'Actual assembled U and exterior color class are required.');
  }
  for (const bay of derived.bays) {
    const product = input.envelope.windowTypes[bay.typeId];
    checkSource(product, `envelope.windowTypes.${bay.typeId}`, bay.id);
    if (!['ACTUAL_DECLARATION', 'REFERENCE_EQUIPMENT'].includes(product.productBasis) || !isSecondProtectionKnown(product))
      fail('MISSING_FACT', `envelope.windowTypes.${bay.typeId}.productBasis`, bay.id, 'Declare project/reference product selection independently of source/assumption attribution, and a second protection only beside a first.');
    if (bay.nearMasks.length > 0 && (product.revealNearMask?.kind !== 'none' || product.bareLight?.kind !== 'product-tlw' ||
        product.bareLight.integration.kind !== 'transparent' || product.bareLight.integration.integrationFamily !== 'destination-handled-lateral-or-overhang'))
      fail('UNSUPPORTED_TOPOLOGY', `envelope.windowTypes.${bay.typeId}`, bay.id, 'A self-shaded bay needs explicit destination-handled product light and absent separate contour; no reveal is silently converted or applied twice.');
    if (!product.solarMounting || !['NEAR_INTERIOR', 'OTHER'].includes(product.solarMounting.glazingPosition) ||
        !Number.isFinite(product.solarMounting.glazingToExteriorPlaneM) || product.solarMounting.glazingToExteriorPlaneM < 0)
      fail('MISSING_FACT', `envelope.windowTypes.${bay.typeId}.solarMounting`, bay.id, 'Declare the actual solar mounting; do not substitute luminous K for Ks.');
  }
  for (const [index, construction] of input.envelope.junctionConstructions.entries()) {
    if (!construction || typeof construction !== 'object' || !construction.selection || typeof construction.selection !== 'object')
      fail('MISSING_FACT', `envelope.junctionConstructions[${index}].selection`, derived.id, 'Declare actual junction or eligible construction ownership before lookup.');
    const selection = construction.selection;
    if (selection.kind === 'JUNCTION') {
      if (!named(selection.junctionId)) fail('MISSING_FACT', `envelope.junctionConstructions[${index}].selection.junctionId`, derived.id, 'An explicit junction identity is required.');
    } else if (selection.kind !== 'ELIGIBLE_CONSTRUCTION' || !['WALL_FLOOR', 'WALL_ROOF', 'WALL_INTERMEDIATE_FLOOR', 'WALL_ROOF_STEP', 'CONVEX_VERTICAL', 'REENTRANT_VERTICAL'].includes(selection.junctionKind) ||
        !Array.isArray(selection.constructionIds) || !selection.constructionIds.every(named))
      fail('MISSING_FACT', `envelope.junctionConstructions[${index}].selection`, derived.id, 'Declare the actual geometric kind and connected construction identities.');
  }
  const junctions = derived.junctions.map(geometry => {
    const ids = geometry.faceIds.map(id => {
      const face = derived.faces.find(f => f.id === id);
      if (!face) fail('CONFLICTING_DECLARATION', 'house.faces', geometry.id, 'Prepared junction must reference its actual face.');
      return face.constructionId;
    }).sort();
    const eligible = input.envelope.junctionConstructions.filter(c => c.selection.kind === 'JUNCTION'
      ? c.selection.junctionId === geometry.id
      : c.selection.junctionKind === geometry.kind && c.selection.constructionIds.length === ids.length &&
        [...c.selection.constructionIds].sort().every((id, i) => id === ids[i]));
    // Explicit per-junction catalogue resolution takes precedence over eligible construction classes.
    const direct = eligible.filter(c => c.selection.kind === 'JUNCTION');
    const selected = direct.length === 0 ? eligible : direct;
    if (selected.length !== 1) fail(selected.length === 0 ? 'MISSING_FACT' : 'CONFLICTING_DECLARATION',
      'envelope.junctionConstructions', geometry.id, 'Each actual junction requires one unambiguous applicable construction resolution.');
    const construction = selected[0];
    checkSource(construction, 'envelope.junctionConstructions', geometry.id);
    if (!Number.isFinite(construction.psiValue) || construction.psiValue < 0)
      fail('UNSUPPORTED_TOPOLOGY', 'envelope.junctionConstructions.psiValue', geometry.id, 'Current transmission admission requires an attributable nonnegative coefficient; geometry cannot replace a supplied signed coefficient.');
    if (!construction.radiation || ![construction.radiation.sfC, construction.radiation.sfE].every(n => Number.isFinite(n) && n >= 0))
      fail('MISSING_FACT', 'envelope.junctionConstructions.radiation', geometry.id, 'Declare independent source solar factors in metres.');
    // ✅ Annexe III §3.2.3: « seuls les ponts thermiques verticaux » receive near masks.
    if (construction.radiation.kind === 'DETAILED_VERTICAL' && geometry.kind !== 'CONVEX_VERTICAL' && geometry.kind !== 'REENTRANT_VERTICAL')
      fail('UNSUPPORTED_TOPOLOGY', 'envelope.junctionConstructions.radiation', geometry.id, 'A horizontal floor/roof junction cannot be recast as a vertical0.30m near-mask receiver.');
    if (geometry.kind === 'REENTRANT_VERTICAL' && construction.radiation.kind !== 'DETAILED_VERTICAL')
      fail('UNSUPPORTED_TOPOLOGY', 'envelope.junctionConstructions.radiation', geometry.id, 'The actual reentrant vertical receiver needs detailed source mask geometry.');
    return { geometry, construction };
  });
  const partial = derived.partialUpperStorey;
  let referenceSurface: PreparedHouseAssembly['referenceSurface'];
  let levelReferenceSurfaces: PreparedHouseAssembly['levelReferenceSurfaces'];
  if (partial !== undefined) {
    if (!input.regulatorySurface || !('levels' in input.regulatorySurface) || input.house.kind !== 'ORTHOGONAL_PARTIAL_UPPER_STOREY' ||
        !Array.isArray(input.regulatorySurface.levels) || input.regulatorySurface.levels.length !== 2)
      fail('MISSING_FACT', 'regulatorySurface.levels', derived.id, 'Declare each actual level useful surface and main-room facts, not an area guessed from its footprint.');
    for (const [index, level] of input.regulatorySurface.levels.entries()) {
      const expected = input.house.levels[index].drawing.id;
      const area = index === 0 ? partial.ground.floorAreaM2 : partial.upper.floorAreaM2;
      if (!level || level.levelId !== expected || !Number.isFinite(level.shabM2) || level.shabM2 <= 0 || level.shabM2 > area ||
          !Number.isInteger(level.mainRooms) || level.mainRooms < 0 || !named(level.source))
        fail('CONFLICTING_DECLARATION', `regulatorySurface.levels[${index}]`, expected, 'Useful surface/rooms/source must belong to the actual heated level and fit its opposing floor.');
    }
    if (!named(input.regulatorySurface.source) || !Number.isFinite(input.regulatorySurface.floorAboveGroundM) || input.regulatorySurface.floorAboveGroundM < 0)
      fail('MISSING_FACT', 'regulatorySurface', derived.id, 'Attribute the summed useful declarations and actual ground elevation.');
    const refs: HouseLevelReferenceSurface[] = input.regulatorySurface.levels;
    const reference = { shabM2: refs.reduce((sum, level) => sum + level.shabM2, 0),
      mainRooms: refs.reduce((sum, level) => sum + level.mainRooms, 0), source: input.regulatorySurface.source,
      floorAboveGroundM: input.regulatorySurface.floorAboveGroundM };
    referenceSurface = reference;
    if (reference.mainRooms < 1 || reference.mainRooms > 7)
      fail('CONFLICTING_DECLARATION', 'regulatorySurface.levels', derived.id, 'Actual dwelling main-room sum must meet the existing one-to-seven room contract; a heated floor may explicitly contain none.');
    levelReferenceSurfaces = input.regulatorySurface.levels;
    const roofs = input.envelope.roofConstructions;
    if (!roofs) fail('MISSING_FACT', 'envelope.roofConstructions', derived.id, 'Every actual flat roof patch requires an attributed ordinary construction.');
    for (const patch of partial.roofPatches) {
      const roof = roofs[patch.constructionId]; checkSource(roof, `envelope.roofConstructions.${patch.constructionId}`, patch.id);
      if (Object.keys(roof).some(key => !['construction', 'uValue', 'colorClass', 'basis', 'source', 'catalogue'].includes(key)))
        fail('UNSUPPORTED_TOPOLOGY', `envelope.roofConstructions.${patch.constructionId}`, patch.id, 'Unsupported special roof fields cannot be ignored.');
      if (roof.construction !== 'ORDINARY_DECLARED_ASSEMBLED' || !Number.isFinite(roof.uValue) || roof.uValue <= 0 || !['CLAIR', 'MOYEN', 'SOMBRE', 'NOIR'].includes(roof.colorClass))
        fail('UNSUPPORTED_TOPOLOGY', `envelope.roofConstructions.${patch.constructionId}`, patch.id, 'Only the declared ordinary opaque horizontal roof construction is admitted; no pitch/vegetation/skylight inference.');
    }
  } else if (pitched !== undefined && input.house.kind === 'RECTANGULAR_PITCHED_ROOF') {
    if (!('levels' in input.regulatorySurface) || !Array.isArray(input.regulatorySurface.levels) ||
        input.regulatorySurface.levels.length !== input.house.levels.length)
      fail('MISSING_FACT', 'regulatorySurface.levels', derived.id, 'Every actual pitched heated level needs its own useful area and room declaration.');
    for (const [i, level] of input.regulatorySurface.levels.entries()) {
      const actual = input.house.levels[i];
      if (!actual || !level || level.levelId !== actual.drawing.id || !Number.isFinite(level.shabM2) || level.shabM2 <= 0 ||
          level.shabM2 > pitched.levels[i].floorAreaM2 || !Number.isInteger(level.mainRooms) || level.mainRooms < 0 || !named(level.source))
        fail('CONFLICTING_DECLARATION', `regulatorySurface.levels[${i}]`, actual?.drawing.id === undefined ? derived.id : actual.drawing.id,
          'Named useful area/room facts must refer to this real heated level; neither pitch nor physical floor derives SHAB.');
    }
    if (!named(input.regulatorySurface.source) || !Number.isFinite(input.regulatorySurface.floorAboveGroundM) || input.regulatorySurface.floorAboveGroundM < 0)
      fail('MISSING_FACT', 'regulatorySurface', derived.id, 'Attribute the useful level declarations and actual floor elevation.');
    const refs: HouseLevelReferenceSurface[] = input.regulatorySurface.levels;
    const reference = { shabM2: refs.reduce((n, level) => n + level.shabM2, 0),
      mainRooms: refs.reduce((n, level) => n + level.mainRooms, 0),
      source: input.regulatorySurface.source, floorAboveGroundM: input.regulatorySurface.floorAboveGroundM };
    referenceSurface = reference;
    if (!Number.isFinite(reference.shabM2) || reference.mainRooms < 1 || reference.mainRooms > 7)
      fail('CONFLICTING_DECLARATION', 'regulatorySurface.levels', derived.id, 'The actual dwelling useful sum must be finite and its total main-room count one to seven.');
    levelReferenceSurfaces = input.regulatorySurface.levels;
    if (input.house.occupancy === 'HEATED_GABLE') {
      if (input.envelope.attic !== undefined || input.envelope.ceiling !== undefined)
        fail('CONFLICTING_DECLARATION', 'envelope.attic', derived.id, 'A heated gable has no unheated attic ceiling or reduction.');
      for (const slope of pitched.slopes) {
        const product = input.envelope.roofConstructions?.[slope.constructionId];
        if (!product) fail('MISSING_FACT', `envelope.roofConstructions.${slope.constructionId}`, slope.id, 'Resolve each actual ordinary roof construction.');
        checkSource(product, `envelope.roofConstructions.${slope.constructionId}`, slope.id);
        if (product.construction !== 'ORDINARY_DECLARED_ASSEMBLED' || !Number.isFinite(product.uValue) || product.uValue <= 0 ||
            !['CLAIR', 'MOYEN', 'SOMBRE', 'NOIR'].includes(product.colorClass))
          fail('UNSUPPORTED_TOPOLOGY', `envelope.roofConstructions.${slope.constructionId}`, slope.id, 'Require the actual upward assembled U/color; no film-free or specialized roof surrogate.');
      }
    } else {
      if (input.envelope.roofConstructions !== undefined)
        fail('CONFLICTING_DECLARATION', 'envelope.roofConstructions', derived.id, 'The heated boundary is the actual ceiling; unheated slopes are not heated exterior roof components.');
      const attic = input.envelope.attic, ceiling = input.envelope.ceiling;
      if (!pitched.attic || !attic || !ceiling || !named(attic.id) || !named(attic.source) || attic.solarized !== false || attic.dhwHeatRejection !== 0)
        fail('MISSING_FACT', 'envelope.attic', derived.id, 'Declare the whole non-solarized zero-rejection attic and horizontal heated ceiling.');
      checkSource(ceiling, 'envelope.ceiling', derived.id);
      if (!Number.isFinite(ceiling.uValue) || ceiling.uValue <= 0)
        fail('INVALID_GEOMETRY', 'envelope.ceiling.uValue', derived.id, 'Declare the assembled ceiling U with its actual two-sided films.');
      const atticId = attic.id;
      if (attic.method === 'DEFAULT_TABLE') {
        if (!attic.selector || attic.losses !== undefined || 'ratioSource' in attic.selector)
          fail('CONFLICTING_DECLARATION', 'envelope.attic.selector', attic.id, 'Require exactly the attributable insulation/ventilation choice; complete Aiu/Aue is derived, not overridden.');
      } else if (attic.method === 'EXPLICIT_LOSSES') {
        if (!attic.losses || attic.selector !== undefined)
          fail('MISSING_FACT', 'envelope.attic.losses', atticId, 'The selected loss method requires all actual Hiu/Hue/Qiu/Que and no competing table route.');
      } else fail('UNSUPPORTED_TOPOLOGY', 'envelope.attic.method', atticId, 'Select the existing explicit loss or default-table method, never a fallback.');
    }
  } else {
    if (!input.regulatorySurface || !('shabM2' in input.regulatorySurface) || !Number.isFinite(input.regulatorySurface.shabM2) || input.regulatorySurface.shabM2 <= 0 || input.regulatorySurface.shabM2 > derived.floorAreaM2 ||
        !Number.isInteger(input.regulatorySurface.mainRooms) || input.regulatorySurface.mainRooms < 1 || !named(input.regulatorySurface.source) ||
        !Number.isFinite(input.regulatorySurface.floorAboveGroundM) || input.regulatorySurface.floorAboveGroundM < 0)
      fail('MISSING_FACT', 'regulatorySurface', derived.id, 'Explicit habitable surface, actual room inventory and floor elevation are distinct from drawing area.');
  }
  const pitchedDrawing = input.house.kind === 'RECTANGULAR_PITCHED_ROOF' ? input.house : undefined;
  const wallReceivers: HouseWallReceiver[] | undefined = pitched === undefined || pitchedDrawing === undefined ? undefined
    : pitchedDrawing.levels.flatMap((level, i) => pitched.levels[i].faces.map(face => {
      const topGable = i === pitchedDrawing.levels.length - 1 && pitchedDrawing.occupancy === 'HEATED_GABLE' &&
        (pitchedDrawing.ridgeAxis === 'NORTH_SOUTH' ? face.orientation === Orientation.NORTH || face.orientation === Orientation.SOUTH
          : face.orientation === Orientation.EAST || face.orientation === Orientation.WEST);
      const eave = level.drawing.exteriorHeightM, ridge = pitchedDrawing.roofProfile.exteriorRidgeHeightM;
      const vertices = [{ ...face.exteriorStart, zM: level.elevationM }, { ...face.exteriorEnd, zM: level.elevationM },
        { ...face.exteriorEnd, zM: level.elevationM + eave },
        ...(topGable ? [{ xM: (face.exteriorStart.xM + face.exteriorEnd.xM) / 2, yM: (face.exteriorStart.yM + face.exteriorEnd.yM) / 2,
          zM: level.elevationM + ridge }] : []), { ...face.exteriorStart, zM: level.elevationM + eave }];
      return { faceId: `${level.drawing.id}:${face.id}`, profile: topGable ? 'SYMMETRIC_GABLE' as const : 'RECTANGULAR' as const,
        elevationM: level.elevationM, exteriorAreaM2: face.exteriorLengthM * (eave + (topGable ? (ridge - eave) / 2 : 0)), vertices };
    }));
  return { drawing: input.house, derived, wallOffsetMeaning: input.envelope.wallOffsetMeaning, wallConstructions: input.envelope.wallConstructions, windowTypes: input.envelope.windowTypes, junctionConstructions: input.envelope.junctionConstructions, junctions,
    ...(partial === undefined && pitched === undefined ? {} : { ...(input.envelope.roofConstructions === undefined ? {} : { roofConstructions: input.envelope.roofConstructions }), referenceSurface, levelReferenceSurfaces }),
    ...(pitched === undefined ? {} : { wallReceivers, ...(input.envelope.attic === undefined ? {} : { atticDeclaration: input.envelope.attic }) }) };

}

/** Use the drawing's physical dimensions in the compact envelope and installation assembly. */
export function authorResidentialHouse(input: ExpertResidentialHouseInput | ExpertPartialUpperStoreyInput | ExpertPitchedHouseInput, weather: ResidentialEvaluationWeather): ExpertResidentialHouseResult {
  try {
    try { input = captureOwnData(input, 'houseRequest'); }
    catch (error) { throw new HouseGeometryError({ code: 'INVALID_GEOMETRY', inputPath: 'houseRequest', componentId: 'house', message: String(error) }); }
    const physicalHouse = prepareResidentialHouse(input);
    // REQ-084/085. Check the floor areas in the drawing. Compact validation checks
    // the unit limit, rooms, ceiling and exclusive assignment to one floor.
    if (input.house.kind === 'ORTHOGONAL_PARTIAL_UPPER_STOREY' && input.installation.kind === 'AIR_TO_AIR_HEAT_PUMP') {
      for (const floor of declaredAirFloors(input.installation)) {
        if (floor.level !== 'GROUND' && floor.level !== 'UPPER') continue; // Existing closed validator owns malformed/unknown levels.
        const actualId = input.house.levels[floor.level === 'GROUND' ? 0 : 1].drawing.id;
        const actual = physicalHouse.levelReferenceSurfaces?.find(level => level.levelId === actualId);
        if (!actual) throw new HouseGeometryError({ code: 'MISSING_FACT', inputPath: 'regulatorySurface.levels', componentId: actualId,
          message: 'Reprepared actual useful level declaration required before own-floor equipment pairing.' });
        if (nonDuctedAirServedAreaSumIssue([floor.areaM2], actual.shabM2) !== undefined)
          throw new HouseGeometryError({ code: 'CONFLICTING_DECLARATION', inputPath: floor.inputPath,
            componentId: actualId, message: 'Named own-floor service must match this actual partial level useful area under the existing float-rounding-only policy.' });
      }
    }
    // Public drawing/regulatory fields terminate here; closed equipment carriers receive only
    // their registered compact declarations and the independently validated internal physical carrier.
    const { house: _scene, regulatorySurface: _surface, ...compactSelection } = input;
    void _scene; void _surface;
    const projection = projectPreparedResidentialHouse(input, physicalHouse);
    const result = authorCompactResidential({ ...compactSelection, ...projection }, weather);
    if (result.status !== 'authored') return { status: 'invalid', physicalDerivation: physicalHouse.derived,
      reasons: result.reasons.map(reason => ({ ...reason,
        code: reason.code === undefined ? 'ASSEMBLY_DECLARATION_REFUSED' : reason.code,
        componentId: reason.componentId === undefined ? physicalHouse.derived.id : reason.componentId })) };
    if (isPitchedHouseInput(input)) return pitchedResult(input, physicalHouse, result);
    const partial = physicalHouse.derived.partialUpperStorey;
    const returnedDerived = partial === undefined ? result.derived : (() => {
      if (!('twoStorey' in result.derived)) return result.derived;
      const { twoStorey: _rectangleSummary, ...actual } = result.derived; void _rectangleSummary; return actual;
    })();
    const actualInputPath = (path: string): string => {
      if (path === 'geometry.shabM2') return partial === undefined ? 'regulatorySurface.shabM2' : 'regulatorySurface.levels[0].shabM2 + regulatorySurface.levels[1].shabM2';
      if (path === 'geometry.mainRooms') return partial === undefined ? 'regulatorySurface.mainRooms' : 'regulatorySurface.levels[0].mainRooms + regulatorySurface.levels[1].mainRooms';
      if (path === 'geometry.floorAboveGroundM') return 'regulatorySurface.floorAboveGroundM';
      if (path === 'geometry.pressureHeightBand' || path.startsWith('geometry.pressureHeightBand.')) return path.replace('geometry.', 'house.');
      if (partial !== undefined) {
        if (path === 'geometry.levels') return 'house.levels';
        if (path === 'geometry.intermediateFloor.thicknessM') return 'house.intermediateFloor.thicknessM';
        if (path === 'geometry.pressureHeightBand') return 'house.pressureHeightBand';
        if (path === 'envelope.roof' || path.startsWith('envelope.roof.')) return 'envelope.roofConstructions';
        if (path === 'envelope.intermediateFloorJunction' || path.startsWith('envelope.intermediateFloorJunction.')) return 'envelope.junctionConstructions';
        if (path.startsWith('house.bays[')) {
          const index = Number(path.slice('house.bays['.length).split(']')[0]);
          const groundCount = partial.ground.bays.length;
          return index < groundCount ? `house.levels[0].drawing.bays[${index}]` : `house.levels[1].drawing.bays[${index - groundCount}]`;
        }
      }
      if (path === 'geometry' || path.startsWith('geometry.')) return 'house';
      if (path === 'envelope.wall') return 'envelope.wallConstructions';
      if (path === 'envelope.bridges' || path.startsWith('envelope.bridges[')) return 'envelope.junctionConstructions';
      if (path === 'envelope.windows' || path.startsWith('envelope.windows[')) return partial === undefined ? 'house.bays' : 'house.levels';
      return path;
    };
    const sourceDerivations = result.provenance.sourceDerivations
      .filter(item => partial === undefined || (item.inputPath !== 'envelope.intermediateFloorJunction' && !item.outputPath.startsWith('derived.twoStorey')))
      .map(item => ({ ...item, inputPath: actualInputPath(item.inputPath),
        rule: item.inputPath === 'geometry' || (partial !== undefined && item.inputPath.startsWith('geometry.'))
          ? 'Opposed interior faces, roof patches and ground contact determine the physical envelope. Actual levels determine volume and hZone. Rectangle dimensions only select the calculation path.' : item.rule }));
    return { ...result, derived: returnedDerived, physicalDerivation: physicalHouse.derived, provenance: { ...result.provenance,
      kind: 'PHYSICAL_HOUSE_SINGLE_GROUP', externalSurroundings: { ...input.envelope.externalShading },
      sourceDerivations: [...sourceDerivations, ...physicalHouse.derived.conventions.map(convention => ({
        inputPath: 'house', outputPath: 'building.envelope', rule: `${convention.source}: ${convention.description}` }))],
      actualDeclarations: [...new Set([...result.provenance.actualDeclarations.map(actualInputPath), 'house', 'regulatorySurface', 'envelope.wallConstructions', 'envelope.junctionConstructions', 'envelope.externalShading', ...(partial === undefined ? [] : ['envelope.roofConstructions', 'regulatorySurface.levels', 'regulatorySurface.levels[0].source', 'regulatorySurface.levels[1].source', 'house.levels[0].drawing', 'house.levels[1].drawing'])])],
      referenceHouse: result.provenance.referenceHouse.map(actualInputPath),
      referenceEquipment: result.provenance.referenceEquipment.map(actualInputPath),
      callerConventions: result.provenance.callerConventions.map(actualInputPath),
    } };
  } catch (error) {
    if (!(error instanceof HouseGeometryError)) throw error;
    return { status: 'invalid', reasons: [error.issue] };
  }
}

/** @internal Resolve the physical plan without requiring any equipment or simulation controls. */
export function projectResidentialHouse(input: ResidentialHousePlan): ResidentialHouseProjection {
  return projectPreparedResidentialHouse(input, prepareResidentialHouse(input));
}

function isPitchedHouseInput(input: ResidentialHousePlan): input is PitchedPlan {
  return input.house.kind === 'RECTANGULAR_PITCHED_ROOF';
}

function projectPreparedResidentialHouse(input: ResidentialHousePlan, physicalHouse: PreparedHouseAssembly): ResidentialHouseProjection {
  if (isPitchedHouseInput(input)) return projectPreparedPitchedHouse(input, physicalHouse);
  const points = physicalHouse.derived.interiorVertices;
  const xs = points.map(p => p.xM), ys = points.map(p => p.yM);
  const first = physicalHouse.derived.faces[0];
  const { wallConstructions: _walls, wallOffsetMeaning: _wallOffsetMeaning, junctionConstructions: _junctions, roofConstructions: _roofCatalogue, ...envelope } = input.envelope;
  void _walls; void _wallOffsetMeaning; void _junctions; void _roofCatalogue;
  // The bounding box selects the compact assembly path. Heat loss uses the actual physical faces.
  const windowTypes = Object.fromEntries(Object.entries(physicalHouse.windowTypes).map(([key, product]) =>
    [key, { ...product, basis: product.productBasis }]));
  const partial = physicalHouse.derived.partialUpperStorey;
  const reference = 'shabM2' in input.regulatorySurface ? input.regulatorySurface : physicalHouse.referenceSurface;
  if (!reference) throw new HouseGeometryError({ code: 'MISSING_FACT', inputPath: 'regulatorySurface', componentId: input.house.id, message: 'Validated actual useful-area sum required.' });
  const commonGeometry = { basis: 'ACTUAL_DECLARATION' as const, source: input.house.continuity.source,
    widthM: Math.max(...xs) - Math.min(...xs), depthM: Math.max(...ys) - Math.min(...ys),
    shabM2: reference.shabM2, mainRooms: reference.mainRooms, floorAboveGroundM: reference.floorAboveGroundM };
  const geometry: CompactOneStoreyGeometry | CompactTwoStoreyGeometry = input.house.kind === 'ORTHOGONAL_PARTIAL_UPPER_STOREY' ? { ...commonGeometry, storeys: 2 as const,
    levels: [{ interiorHeightM: input.house.levels[0].drawing.interiorHeightM }, { interiorHeightM: input.house.levels[1].drawing.interiorHeightM }],
    intermediateFloor: { thicknessM: input.house.intermediateFloor.thicknessM }, pressureHeightBand: input.house.pressureHeightBand }
    : { ...commonGeometry, storeys: 1 as const, heightM: input.house.interiorHeightM,
      ...(input.house.pressureHeightBand === undefined ? {} : { pressureHeightBand: input.house.pressureHeightBand }) };
  const representativeRoof = partial === undefined ? input.envelope.roof : physicalHouse.roofConstructions?.[partial.roofPatches[0].constructionId];
  if (!representativeRoof) throw new HouseGeometryError({ code: 'MISSING_FACT', inputPath: 'envelope.roofConstructions', componentId: input.house.id, message: 'A validated actual roof product must reach dispatch.' });
  const intermediate = partial === undefined ? undefined : physicalHouse.junctions.find(j => j.geometry.kind === 'WALL_INTERMEDIATE_FLOOR');
  if (partial !== undefined && !intermediate) throw new HouseGeometryError({ code: 'MISSING_FACT', inputPath: 'envelope.junctionConstructions', componentId: input.house.id, message: 'Actual partial intermediate-floor junction required.' });
  return { physicalHouse, geometry,
    envelope: { ...envelope, roof: { construction: representativeRoof.construction, uValue: representativeRoof.uValue, colorClass: representativeRoof.colorClass, source: representativeRoof.source },
      windowTypes, wall: physicalHouse.wallConstructions[first.constructionId], windows: [], bridges: [], externalShading: input.envelope.externalShading,
      ...(intermediate === undefined ? {} : { intermediateFloorJunction: { psiValue: intermediate.construction.psiValue, sfC: intermediate.construction.radiation.sfC, sfE: intermediate.construction.radiation.sfE, source: intermediate.construction.source } }) } };
}

/** Shared dispatcher inputs are derived from this exact full rectangle, never a flat-roof substitute. */
function projectPreparedPitchedHouse(input: PitchedPlan, physical: PreparedHouseAssembly): ResidentialHouseProjection {
  const pitched = physical.derived.pitchedRoof;
  if (!pitched || !physical.referenceSurface || !physical.levelReferenceSurfaces)
    throw new HouseGeometryError({ code: 'MISSING_FACT', inputPath: 'house', componentId: input.house.id, message: 'Validated pitched geometry and actual useful level facts required.' });
  const house = input.house, references = physical.levelReferenceSurfaces;
  const points = physical.derived.interiorVertices, widthM = Math.max(...points.map(p => p.xM)) - Math.min(...points.map(p => p.xM)),
    depthM = Math.max(...points.map(p => p.yM)) - Math.min(...points.map(p => p.yM));
  const common = { basis: 'ACTUAL_DECLARATION' as const, source: house.roofProfile.source, widthM, depthM,
    floorAboveGroundM: input.regulatorySurface.floorAboveGroundM };
  let geometry: CompactOneStoreyGeometry | CompactTwoStoreyGeometry | CompactOccupiedGableGeometry | CompactOneLevelOccupiedGableGeometry;
  if (house.occupancy === 'HEATED_GABLE') {
    const topIndex = house.levels.length - 1, top = references[topIndex];
    const level = { eavesHeightM: pitched.interiorEavesHeightM, ridgeHeightM: pitched.interiorRidgeHeightM,
      shabM2: top.shabM2, mainRooms: top.mainRooms, source: top.source };
    if (house.levels.length === 1) geometry = { ...common, kind: 'OCCUPIED_GABLE', storeys: 1, ridgeAxis: house.ridgeAxis,
      level, pressureHeightBand: house.pressureHeightBand };
    else {
      const floor = house.intermediateFloor;
      if (!floor) throw new HouseGeometryError({ code: 'MISSING_FACT', inputPath: 'house.intermediateFloor', componentId: house.id, message: 'Actual intermediate solid required.' });
      geometry = { ...common, kind: 'OCCUPIED_GABLE', storeys: 2, ridgeAxis: house.ridgeAxis,
        ground: { interiorHeightM: house.levels[0].drawing.interiorHeightM, shabM2: references[0].shabM2, mainRooms: references[0].mainRooms, source: references[0].source },
        upper: level, intermediateFloor: { thicknessM: floor.thicknessM }, pressureHeightBand: house.pressureHeightBand };
    }
  } else if (house.levels.length === 1) geometry = { ...common, storeys: 1, heightM: house.levels[0].drawing.interiorHeightM,
    shabM2: physical.referenceSurface.shabM2, mainRooms: physical.referenceSurface.mainRooms, pressureHeightBand: house.pressureHeightBand };
  else {
    const floor = house.intermediateFloor;
    if (!floor) throw new HouseGeometryError({ code: 'MISSING_FACT', inputPath: 'house.intermediateFloor', componentId: house.id, message: 'Actual intermediate solid required.' });
    geometry = { ...common, storeys: 2, shabM2: physical.referenceSurface.shabM2, mainRooms: physical.referenceSurface.mainRooms,
      levels: [{ interiorHeightM: house.levels[0].drawing.interiorHeightM }, { interiorHeightM: house.levels[1].drawing.interiorHeightM }],
      intermediateFloor: { thicknessM: floor.thicknessM }, pressureHeightBand: house.pressureHeightBand };
  }
  const enteredEnvelope = input.envelope;
  const { wallConstructions: excludedWalls, wallOffsetMeaning: excludedWallOffsetMeaning, junctionConstructions: excludedJunctions, roofConstructions: excludedRoofCatalogue,
    roofBoundary: excludedRoofBoundary, roof: excludedRoof, attic: excludedAttic, ceiling: excludedCeiling, ...envelope } = enteredEnvelope;
  void excludedWalls; void excludedWallOffsetMeaning; void excludedJunctions; void excludedRoofCatalogue;
  void excludedRoofBoundary; void excludedRoof; void excludedAttic; void excludedCeiling;
  const first = physical.derived.faces[0];
  const windowTypes = Object.fromEntries(Object.entries(physical.windowTypes).map(([id, product]) => [id, { ...product, basis: product.productBasis }]));
  const slopeProduct = (i: 0 | 1): CompactOrdinaryRoofSlope => {
    const product = physical.roofConstructions?.[pitched.slopes[i].constructionId];
    if (!product) throw new HouseGeometryError({ code: 'MISSING_FACT', inputPath: 'envelope.roofConstructions', componentId: pitched.slopes[i].id, message: 'Actual source-bound roof product required.' });
    return { construction: product.construction, uValue: product.uValue, colorClass: product.colorClass, source: product.source };
  };
  const roofChoice = input.house.occupancy === 'HEATED_GABLE' ? (() => {
    const slopes: [CompactOrdinaryRoofSlope, CompactOrdinaryRoofSlope] = [slopeProduct(0), slopeProduct(1)];
    return { roofBoundary: { kind: 'OCCUPIED_GABLE' as const }, roof: { slopes } };
  })() : (() => {
    const attic = physical.atticDeclaration;
    if (!attic || !pitched.attic || !input.envelope.ceiling)
      throw new HouseGeometryError({ code: 'MISSING_FACT', inputPath: 'envelope.attic', componentId: house.id, message: 'Actual complete attic and ceiling required.' });
    return { roofBoundary: { kind: 'LOST_ATTIC' as const }, ceiling: input.envelope.ceiling,
      attic: attic.method === 'DEFAULT_TABLE' ? { ...attic, selector: { ...attic.selector,
        ratioSource: { kind: 'ATTRIBUTABLE_AREAS' as const, aiuArea: pitched.attic.aiuM2, aueArea: pitched.attic.aueM2 } } } : attic };
  })();
  const selectedWall = physical.wallConstructions[first.constructionId];
  return { geometry, physicalHouse: physical,
    envelope: { ...envelope, ...roofChoice, windowTypes, wall: { uValue: selectedWall.uValue, colorClass: selectedWall.colorClass, source: selectedWall.source },
      windows: [], bridges: [], externalShading: input.envelope.externalShading } };
}

function pitchedResult(input: PitchedPlan, physical: PreparedHouseAssembly,
  result: Extract<CompactResidentialResult, { status: 'authored' }>): ExpertResidentialHouseResult {
  const actualPath = (path: string) => {
    if (path === 'geometry' || path.startsWith('geometry.')) return 'house';
    if (path === 'envelope.wall' || path.startsWith('envelope.wall.')) return 'envelope.wallConstructions';
    if (path === 'envelope.roof' || path.startsWith('envelope.roof.')) return 'envelope.roofConstructions';
    if (path === 'envelope.bridges' || path.startsWith('envelope.bridges.') || path.startsWith('envelope.intermediateFloorJunction')) return 'envelope.junctionConstructions';
    if (path.startsWith('envelope.attic.selector.ratioSource')) return 'house';
    return path;
  };
  return { ...result, physicalDerivation: { ...physical.derived, wallReceivers: physical.wallReceivers },
    provenance: { ...result.provenance, kind: 'PHYSICAL_HOUSE_SINGLE_GROUP', externalSurroundings: input.envelope.externalShading,
      actualDeclarations: [...new Set([...result.provenance.actualDeclarations.map(actualPath), 'house', 'regulatorySurface',
        'envelope.wallConstructions', 'envelope.junctionConstructions', 'envelope.externalShading',
        input.house.occupancy === 'HEATED_GABLE' ? 'envelope.roofConstructions' : 'envelope.attic'])],
      referenceHouse: result.provenance.referenceHouse.map(actualPath), referenceEquipment: result.provenance.referenceEquipment.map(actualPath), callerConventions: result.provenance.callerConventions.map(actualPath),
      sourceDerivations: result.provenance.sourceDerivations.map(item => ({ ...item, inputPath: actualPath(item.inputPath) })) } };
}
