import type { Drawing } from './drawing.js'
import { exampleHouse } from './houses.js'

type Electric = Extract<Drawing, { installation: { kind: 'DIRECT_JOULE' } }>
type Gable = Extract<Electric, { house: { occupancy: 'HEATED_GABLE' } }>
type Attic = Extract<Electric, { house: { occupancy: 'LOST_ATTIC' } }>
type Level = Gable['house']['levels'][number]['drawing']
type Junction = Gable['envelope']['junctionConstructions'][number]
type Height = NonNullable<Gable['limits']>['maxima']['ceilingHeight']

const source = (choice: string) => 'Synthetic pitched house — ' + choice
const product = (reference: string) => ({
  basis: 'CALLER_ASSUMPTION' as const, source: source(reference),
  catalogue: { id: 'classroom-pitched', version: '1', reference }
})

function level(id: string, interiorHeightM: number, exteriorHeightM: number, bays: Level['bays']): Level {
  return {
    kind: 'ORTHOGONAL_SINGLE_LEVEL', id, interiorHeightM, exteriorHeightM, bays,
    rotationClockwiseDegrees: 0,
    exteriorVertices: [{ xM: 0, yM: 0 }, { xM: 9, yM: 0 }, { xM: 9, yM: 5.4 }, { xM: 0, yM: 5.4 }],
    faces: ['south', 'east', 'north', 'west'].map(face => ({
      id: face, constructionId: 'masonry', inwardOffsetM: 0.3, offsetSource: source('300 mm finished walls')
    })),
    continuity: { kind: 'CONTINUOUS_OFFSET_JUNCTIONS', source: source('continuous wall intersections on both floors') }
  }
}

function twoFloors(upperHeightM: number, upperExteriorM: number, ceilingHeight: Height) {
  const { geometry, envelope, limits, ...electric } = exampleHouse('electric')
  void geometry
  const { clear } = envelope.windowTypes
  if (!limits || !clear || envelope.externalShading.kind !== 'NO_EXTERNAL_MASKS') {
    throw new Error('The roof comparison requires the electric lesson with clear windows, open surroundings and maxima')
  }
  const plan: Omit<Gable['house'], 'occupancy' | 'atticCeiling'> = {
    id: 'pitched', kind: 'RECTANGULAR_PITCHED_ROOF', ridgeAxis: 'EAST_WEST',
    pressureHeightBand: { band: 'BELOW_15_M', source: source('declared mean wind pressure height of 4 m') },
    intermediateFloor: { thicknessM: 0.3, source: source('300 mm intermediate floor between the heated rooms') },
    levels: [
      { elevationM: 0, drawing: level('ground', 2.5, 2.8, [
        { id: 'living', faceId: 'south', typeId: 'clear', startM: 3, sillM: 0.2, widthM: 3, heightM: 2 },
        { id: 'kitchen', faceId: 'east', typeId: 'clear', startM: 1.7, sillM: 0.8, widthM: 2, heightM: 1.25 }
      ]) },
      { elevationM: 2.8, drawing: level('upper', upperHeightM, upperExteriorM, [
        { id: 'bedroom', faceId: 'west', typeId: 'clear', startM: 1.7, sillM: 0.8, widthM: 2, heightM: 1.25 },
        { id: 'study', faceId: 'north', typeId: 'clear', startM: 3.7, sillM: 0.8, widthM: 1.6, heightM: 1.25 }
      ]) }
    ],
    roofProfile: {
      exteriorEavesHeightM: 3, exteriorRidgeHeightM: 4.125, inclinationDegrees: Math.atan(5 / 12) * 180 / Math.PI,
      normalThicknessM: 0.3, layerMeaning: 'UNIFORM_PARALLEL_TOTAL_ROOF_NO_EXCLUDED_FINISHES',
      eaveProjectionM: 0, slopeConstructionIds: ['tiles', 'tiles'],
      source: source('symmetric 5 in 12 pitch above the upper floor with 300 mm of parallel roof layers')
    }
  }
  const regulatorySurface: Gable['regulatorySurface'] = {
    floorAboveGroundM: 0, source: source('independent habitable area and room schedule for the two floors'),
    levels: [
      { levelId: 'ground', shabM2: 38, mainRooms: 2, source: source('ground floor after staircase and partition deductions') },
      { levelId: 'upper', shabM2: 38, mainRooms: 2, source: source('upper floor after staircase and partition deductions') }
    ]
  }
  const common = {
    ...electric, regulatorySurface,
    // Annexe III §5.13.3.2.3: above 4 m a house takes its real height, from 0.20 m on the ground floor to 2.80 + 0.80 + 1.25 m upstairs.
    openingStackHeight: { kind: 'INDIVIDUAL_HOUSING' as const, sharedDwellingOpeningSpan: 4.65 },
    inertia: { ...electric.inertia, levelBasis: 'WORST_LEVEL' as const },
    limits: { maxima: { ...limits.maxima, finishedAtticFloorAreaBelow1p8: 0, ceilingHeight } }
  }
  const shell: Pick<Gable['envelope'], 'externalShading' | 'slab' | 'wallOffsetMeaning' |
    'wallConstructions' | 'windowTypes' | 'junctionConstructions'> = {
    externalShading: envelope.externalShading,
    slab: { ...envelope.slab, wallThickness: 0.3, source: source('insulated slab on soil with 300 mm peripheral walls') },
    wallOffsetMeaning: { kind: 'UNIFORM_TOTAL_WALL_ALL_LAYERS_NO_EXCLUDED_FINISHES',
      source: source('wall offset includes every layer and finish') },
    wallConstructions: { masonry: { ...envelope.wall, ...product('300 mm insulated exterior masonry') } },
    windowTypes: { clear: { ...clear, ...product('sliding windows with declared installed light and solar factors'),
      productBasis: clear.basis, solarMounting: { glazingPosition: 'OTHER', glazingToExteriorPlaneM: 0.1 } } },
    junctionConstructions: [
      { ...product('peripheral slab edge'), psiValue: 0.12, radiation: { kind: 'SIMPLIFIED', sfC: 0.003, sfE: 0.003 },
        selection: { kind: 'ELIGIBLE_CONSTRUCTION', junctionKind: 'WALL_FLOOR', constructionIds: ['masonry'] } },
      { ...product('intermediate floor edge'), psiValue: 0.2, radiation: { kind: 'SIMPLIFIED', sfC: 0.008, sfE: 0.008 },
        selection: { kind: 'ELIGIBLE_CONSTRUCTION', junctionKind: 'WALL_INTERMEDIATE_FLOOR', constructionIds: ['masonry'] } },
      { ...product('outside corner'), psiValue: 0.08, radiation: { kind: 'SIMPLIFIED', sfC: 0.002, sfE: 0.002 },
        selection: { kind: 'ELIGIBLE_CONSTRUCTION', junctionKind: 'CONVEX_VERTICAL', constructionIds: ['masonry', 'masonry'] } }
    ]
  }
  return { common, plan, shell }
}

function topEdge(reference: string): Junction {
  return { ...product(reference), psiValue: 0.18, radiation: { kind: 'SIMPLIFIED', sfC: 0.005, sfE: 0.005 },
    selection: { kind: 'ELIGIBLE_CONSTRUCTION', junctionKind: 'WALL_ROOF', constructionIds: ['masonry'] } }
}

/** Two heated floors. The upper room extends to the sloping roof and ridge. */
export function examplePitched(): Gable {
  const { common, plan, shell } = twoFloors(2.8, 3, {
    basis: 'SREF_WEIGHTED_HABITABLE_MEAN', meters: 2.9,
    source: source('equal habitable areas with declared mean heights 2.5 m downstairs and 3.3 m upstairs')
  })
  return {
    ...common, id: 'lesson-heated-gable',
    house: { ...plan, occupancy: 'HEATED_GABLE' },
    envelope: {
      ...shell, roofBoundary: { kind: 'OCCUPIED_GABLE' },
      roofConstructions: { tiles: { ...product('insulated tiled slopes with upward surface films'),
        construction: 'ORDINARY_DECLARED_ASSEMBLED', uValue: 0.16, colorClass: 'MOYEN' } },
      junctionConstructions: [
        ...shell.junctionConstructions, topEdge('gable and eaves junctions'),
        { ...product('insulated ridge'), psiValue: 0.05, radiation: { kind: 'SIMPLIFIED', sfC: 0.002, sfE: 0.002 },
          selection: { kind: 'JUNCTION', junctionId: 'pitched:roof-ridge' } }
      ]
    }
  }
}

/** Same exterior profile, with an insulated horizontal ceiling below an unheated attic. */
export function exampleAttic(): Attic {
  const { common, plan, shell } = twoFloors(2.5, 2.7, {
    basis: 'UNIFORM_HABITABLE_CEILING_HEIGHT', meters: 2.5,
    source: source('uniform 2.5 m ceilings on both heated floors')
  })
  return {
    ...common, id: 'lesson-unheated-attic',
    house: { ...plan, occupancy: 'LOST_ATTIC',
      atticCeiling: { thicknessM: 0.2, source: source('200 mm ceiling separating heated rooms from the attic') } },
    envelope: {
      ...shell, roofBoundary: { kind: 'LOST_ATTIC' },
      ceiling: { ...product('insulated ceiling including both surface films'), uValue: 0.16 },
      attic: {
        id: 'unheated-attic', method: 'DEFAULT_TABLE', solarized: false, dhwHeatRejection: 0,
        source: source('insulated enclosure and ceiling with declared Uv,ue of 3 W/(m²·K), no solar or hot water gains'),
        selector: { aiuInsulation: 'INSULATED', aueInsulation: 'INSULATED', uvSource: { kind: 'EXPLICIT_UV', uvUe: 3 } }
      },
      junctionConstructions: [...shell.junctionConstructions, topEdge('insulated upper ceiling perimeter')]
    }
  }
}
