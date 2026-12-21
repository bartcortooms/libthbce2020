import type { Declaration, House } from './house.js'
import type { ShellDrawing } from './shell.js'
import { exampleHouse } from './houses.js'
import {
  authorResidentialHouse, prepareResidentialHouse, projectResidentialHouse,
  type ExpertPartialUpperStoreyInput, type ExpertPitchedHouseInput, type ExpertResidentialHouseInput,
  type ExpertResidentialHouseResult, type HouseDeclarationSource, type PreparedHouseAssembly,
  type ResidentialHousePlan, type ResidentialHousePreparationInput, type ResidentialHouseProjection
} from './method/authoring/residential-house.js'
import {
  deriveResidentialHouseGeometry, HouseGeometryError,
  type DerivedResidentialHouseGeometry, type HouseGeometryIssue, type HouseJunction
} from './method/authoring/residential-house-geometry.js'
import type { ResidentialEvaluationWeather } from './method/authoring/residential-evaluation-types.js'
import { captureGasOwnData, GasOwnDataInputError } from './method/simulation/gas-radiator-heating.js'

type PhysicalInput = ExpertResidentialHouseInput | ExpertPartialUpperStoreyInput | ExpertPitchedHouseInput
type DrawingInput<T extends PhysicalInput> = T extends unknown
  ? Declaration<Omit<T, 'envelope'> & { envelope: Omit<T['envelope'], 'intermediateFloorJunction'> }> & Pick<House, 'bbioHumidity'>
  : never

/** A residential declaration with a dimensioned plan and construction catalogues. */
export type Drawing = DrawingInput<PhysicalInput>
type PlanFields<T extends Drawing> = T extends unknown ? Pick<T, 'house' | 'regulatorySurface' | 'envelope'> : never
/** A drawing's geometry, declared useful areas and construction catalogues, independent of installed services. */
export type ShellPlan = PlanFields<Drawing>
type ElectricPlan = DrawingInput<Extract<ExpertResidentialHouseInput, { installation: { kind: 'DIRECT_JOULE' } }>>
type InvalidPlan = { status: 'invalid', reasons: HouseGeometryIssue[] }
type DimensionedPlan = { status: 'ready', geometry: DerivedResidentialHouseGeometry }
export type PlanDimensions = DimensionedPlan | InvalidPlan

export interface DrawingSurfaces {
  groundFloorM2: number
  heatedFloorsM2: number
  habitableM2: number
  grossWallsM2: number
  opaqueWallsM2: number
  windowsM2: number
  roofBoundary: Drawing['envelope']['roofBoundary']['kind']
  roofOrCeilingM2: number
  heatedVolumeM3: number
}

export type DrawingInspection = InvalidPlan | (DimensionedPlan & {
  surfaces: DrawingSurfaces
  junctions: Array<HouseJunction & HouseDeclarationSource & {
    psiWmK: number
    transmissionWK: number
  }>
})

function invalid(error: unknown): InvalidPlan {
  if (error instanceof HouseGeometryError) return { status: 'invalid', reasons: [error.issue] }
  if (error instanceof GasOwnDataInputError) return { status: 'invalid', reasons: [{
    code: 'INVALID_GEOMETRY', inputPath: error.inputPath, componentId: 'house', message: error.message
  }] }
  throw error
}

/** Check the plan on its own. This also supplies the junction IDs for construction selection. */
export function dimensionPlan(plan: Drawing['house']): PlanDimensions {
  try {
    return { status: 'ready', geometry: deriveResidentialHouseGeometry(plan) }
  } catch (error) {
    return invalid(error)
  }
}

// Inspection only needs slab wall thickness. The full and Th-B compilers own the heat-flow election.
type InspectionInput = ResidentialHousePreparationInput & {
  envelope: { roofBoundary: { kind: DrawingSurfaces['roofBoundary'] } }
}
function physicalInput(drawing: Drawing, scope: 'full'): PhysicalInput
function physicalInput(drawing: ShellPlan, scope: 'plan'): ResidentialHousePlan
function physicalInput(drawing: Drawing | ShellPlan | ShellDrawing): InspectionInput
function physicalInput(drawing: Drawing | ShellPlan | ShellDrawing, scope?: 'full' | 'plan'): InspectionInput {
  const data = captureGasOwnData(drawing, 'drawing')
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new HouseGeometryError({
    code: 'INVALID_GEOMETRY', inputPath: 'drawing', componentId: 'house',
    message: 'Declare a drawing with its house, regulatory surface and envelope.'
  })
  // The method produces these fields from the actual plan. Never overwrite another declaration.
  for (const key of ['geometry', 'physicalHouse']) {
    if (Object.hasOwn(data, key)) throw new HouseGeometryError({
      code: 'CONFLICTING_DECLARATION', inputPath: key, componentId: 'house',
      message: 'A drawing supplies its physical geometry through house alone.'
    })
  }
  if (scope === 'plan') {
    for (const key of Object.keys(data)) {
      if (!['house', 'regulatorySurface', 'envelope'].includes(key)) throw new HouseGeometryError({
        code: 'CONFLICTING_DECLARATION', inputPath: key, componentId: 'house',
        message: 'A shell plan accepts only house, regulatorySurface and envelope.'
      })
    }
  }
  for (const key of ['wall', 'windows', 'bridges', 'intermediateFloorJunction']) {
    if (data.envelope && Object.hasOwn(data.envelope, key)) throw new HouseGeometryError({
      code: 'CONFLICTING_DECLARATION', inputPath: 'envelope.' + key, componentId: 'house',
      message: 'Use the hosted bays and construction catalogues for the drawn faces and junctions.'
    })
  }
  if (!data.regulatorySurface || typeof data.regulatorySurface !== 'object' || Array.isArray(data.regulatorySurface)) throw new HouseGeometryError({
    code: 'MISSING_FACT', inputPath: 'regulatorySurface', componentId: 'house',
    message: 'Declare the habitable floor area and main rooms separately from the wall dimensions.'
  })
  const kind = data.house?.kind
  const conflicts = kind === 'ORTHOGONAL_SINGLE_LEVEL' ? ['levels']
    : kind === 'ORTHOGONAL_PARTIAL_UPPER_STOREY' || kind === 'RECTANGULAR_PITCHED_ROOF' ? ['shabM2', 'mainRooms'] : []
  for (const key of conflicts) {
    if (Object.hasOwn(data.regulatorySurface, key)) throw new HouseGeometryError({
      code: 'CONFLICTING_DECLARATION', inputPath: 'regulatorySurface.' + key, componentId: 'house',
      message: 'Declare useful area and main rooms once, by heated level for partial and pitched plans.'
    })
  }
  const roofConflict = kind === 'ORTHOGONAL_SINGLE_LEVEL' ? 'roofConstructions'
    : kind === 'ORTHOGONAL_PARTIAL_UPPER_STOREY' ? 'roof' : undefined
  if (roofConflict && data.envelope && Object.hasOwn(data.envelope, roofConflict)) throw new HouseGeometryError({
    code: 'CONFLICTING_DECLARATION', inputPath: 'envelope.' + roofConflict, componentId: 'house',
    message: 'Declare a single flat roof on a one-level plan, or the roof patch catalogue on a partial upper storey.'
  })
  // Humidity is bound by the shared study compiler. The method validates the physical units.
  if (scope !== 'full') {
    const { house, regulatorySurface, envelope } = data
    return { house, regulatorySurface, envelope } as unknown as InspectionInput
  }
  if (!('bbioHumidity' in data)) throw new HouseGeometryError({
    code: 'MISSING_FACT', inputPath: 'bbioHumidity', componentId: 'house', message: 'Declare the initial humidity.'
  })
  const { bbioHumidity, ...input } = data
  void bbioHumidity
  return input as PhysicalInput
}

function recap(input: InspectionInput, prepared: PreparedHouseAssembly): DrawingSurfaces {
  const { derived: geometry } = prepared
  const { partialUpperStorey: partial, pitchedRoof: pitched } = geometry
  const reference = 'shabM2' in input.regulatorySurface ? input.regulatorySurface : prepared.referenceSurface
  if (!reference) throw new Error('Missing prepared habitable surface for ' + geometry.id)
  // Loss areas come from the same opposing faces, roof patches and slopes as the assembled house.
  const roofOrCeilingM2 = partial ? partial.roofPatches.reduce((sum, p) => sum + p.lossAreaM2, 0)
    : pitched ? pitched.attic ? pitched.attic.aiuM2 : pitched.slopes.reduce((sum, s) => sum + s.lossAreaM2, 0)
      : geometry.floorAreaM2
  return {
    groundFloorM2: geometry.floorAreaM2,
    heatedFloorsM2: partial ? partial.heatedFloorAreaM2 : pitched ? pitched.heatedFloorAreaM2 : geometry.floorAreaM2,
    habitableM2: reference.shabM2,
    grossWallsM2: geometry.faces.reduce((sum, f) => sum + f.grossLossAreaM2, 0),
    opaqueWallsM2: geometry.faces.reduce((sum, f) => sum + f.netLossAreaM2, 0),
    windowsM2: geometry.bays.reduce((sum, b) => sum + b.areaM2, 0),
    roofBoundary: input.envelope.roofBoundary.kind,
    roofOrCeilingM2,
    heatedVolumeM3: geometry.volumeM3
  }
}

/** Resolve the plan and its catalogue independently of weather and equipment simulation. */
export function inspectDrawing(drawing: Drawing | ShellPlan | ShellDrawing): DrawingInspection {
  try {
    const input = physicalInput(drawing)
    const prepared = prepareResidentialHouse(input)
    const junctions = prepared.junctions.map(({ geometry, construction }) => {
      const { basis, source, catalogue, psiValue } = construction
      const transmissionWK = psiValue * geometry.lengthM
      if (!Number.isFinite(transmissionWK)) throw new HouseGeometryError({
        code: 'INVALID_GEOMETRY', inputPath: 'envelope.junctionConstructions.psiValue', componentId: geometry.id,
        message: 'The coefficient and junction length must give a finite transfer in W/K.'
      })
      return { ...geometry, basis, source, catalogue, psiWmK: psiValue, transmissionWK }
    })
    return { status: 'ready', geometry: prepared.derived, surfaces: recap(input, prepared), junctions }
  } catch (error) {
    return invalid(error)
  }
}

/** @internal The shell compiler binds the site, infiltration and initial conditions separately. */
export function projectDrawing(drawing: ShellPlan): ({ status: 'ready' } & ResidentialHouseProjection) | InvalidPlan {
  try {
    return { status: 'ready', ...projectResidentialHouse(physicalInput(drawing, 'plan')) }
  } catch (error) {
    return invalid(error)
  }
}

/** @internal The study compiler supplies weather and binds the declared Bbio humidity. */
export function authorDrawing(drawing: Drawing, weather: ResidentialEvaluationWeather): ExpertResidentialHouseResult {
  try {
    return authorResidentialHouse(physicalInput(drawing, 'full'), weather)
  } catch (error) {
    return invalid(error)
  }
}

const lesson = (choice: string) => 'Synthetic L plan — ' + choice
function assumption(reference: string): HouseDeclarationSource {
  return { basis: 'CALLER_ASSUMPTION', source: lesson(reference),
    catalogue: { id: 'classroom-L', version: '1', reference } }
}

/** A fresh editable L plan with the electric lesson's site, equipment and area declarations. */
export function exampleDrawing(): ElectricPlan {
  const { geometry, envelope, ...common } = exampleHouse('electric')
  const { clear } = envelope.windowTypes
  if (geometry.storeys !== 1 || geometry.kind === 'OCCUPIED_GABLE' || !geometry.pressureHeightBand ||
      envelope.roof?.construction !== 'ORDINARY_DECLARED_ASSEMBLED' ||
      envelope.externalShading.kind !== 'NO_EXTERNAL_MASKS' || !clear) {
    throw new Error('The L plan requires the single-storey electric flat-roof lesson with clear windows')
  }
  const wallSource = lesson('uniform 350 mm finished walls including all layers')
  return {
    ...common, id: 'lesson-electric-L',
    house: {
      kind: 'ORTHOGONAL_SINGLE_LEVEL', id: 'ground',
      exteriorVertices: [
        { xM: 0, yM: 0 }, { xM: 12.7, yM: 0 }, { xM: 12.7, yM: 4.7 },
        { xM: 8.7, yM: 4.7 }, { xM: 8.7, yM: 8.7 }, { xM: 0, yM: 8.7 }
      ],
      faces: ['south', 'east', 'return-north', 'return-east', 'north', 'west'].map(id => ({
        id, constructionId: 'masonry', inwardOffsetM: 0.35, offsetSource: wallSource
      })),
      bays: [
        { id: 'living', faceId: 'south', typeId: 'clear', startM: 4, sillM: 0.2, widthM: 3, heightM: 2 },
        { id: 'kitchen', faceId: 'east', typeId: 'clear', startM: 1, sillM: 0.8, widthM: 2, heightM: 1.25 },
        { id: 'study', faceId: 'north', typeId: 'clear', startM: 2, sillM: 0.8, widthM: 1.6, heightM: 1.25 },
        { id: 'bedroom', faceId: 'west', typeId: 'clear', startM: 3, sillM: 0.8, widthM: 2, heightM: 1.25 }
      ],
      rotationClockwiseDegrees: 0, interiorHeightM: geometry.heightM, exteriorHeightM: 2.8,
      pressureHeightBand: geometry.pressureHeightBand,
      continuity: { kind: 'CONTINUOUS_OFFSET_JUNCTIONS', source: lesson('continuous wall intersections at all six corners') }
    },
    regulatorySurface: { shabM2: geometry.shabM2, mainRooms: geometry.mainRooms, floorAboveGroundM: geometry.floorAboveGroundM,
      source: lesson('four main rooms and 76 m² habitable inside an 80 m² floor') },
    envelope: {
      slab: envelope.slab, roof: envelope.roof, roofBoundary: { kind: 'EXTERIOR_FLAT_ROOF' },
      wallOffsetMeaning: { kind: 'UNIFORM_TOTAL_WALL_ALL_LAYERS_NO_EXCLUDED_FINISHES', source: wallSource },
      externalShading: envelope.externalShading,
      wallConstructions: { masonry: { ...envelope.wall, ...assumption('insulated exterior masonry') } },
      windowTypes: {
        clear: { ...clear, ...assumption('clear sliding windows, installed seasonal solar and light data'),
          productBasis: clear.basis, solarMounting: { glazingPosition: 'OTHER', glazingToExteriorPlaneM: 0.1 } }
      },
      junctionConstructions: [
        { ...assumption('wall to slab'), psiValue: 0.12, radiation: { kind: 'SIMPLIFIED', sfC: 0.003, sfE: 0.003 },
          selection: { kind: 'ELIGIBLE_CONSTRUCTION', junctionKind: 'WALL_FLOOR', constructionIds: ['masonry'] } },
        { ...assumption('wall to roof'), psiValue: 0.18, radiation: { kind: 'SIMPLIFIED', sfC: 0.005, sfE: 0.005 },
          selection: { kind: 'ELIGIBLE_CONSTRUCTION', junctionKind: 'WALL_ROOF', constructionIds: ['masonry'] } },
        { ...assumption('outside corner'), psiValue: 0.08, radiation: { kind: 'SIMPLIFIED', sfC: 0.002, sfE: 0.002 },
          selection: { kind: 'ELIGIBLE_CONSTRUCTION', junctionKind: 'CONVEX_VERTICAL', constructionIds: ['masonry', 'masonry'] } },
        { ...assumption('inside corner with a receiver on the east-facing return'), psiValue: 0.1,
          radiation: { kind: 'DETAILED_VERTICAL', sfC: 0.004, sfE: 0.004, receiverFaceId: 'return-east', receiverStartM: 0 },
          selection: { kind: 'JUNCTION', junctionId: 'return-north:return-east:vertical' } }
      ]
    }
  }
}
