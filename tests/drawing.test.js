import { describe, expect, it } from 'vitest'
import { teachingClimate } from '../dist/climate.js'
import { authorDrawing, dimensionPlan, exampleDrawing, inspectDrawing } from '../dist/drawing.js'
import { siteOf } from '../dist/house.js'
import { exampleHouse } from '../dist/houses.js'
import { compile, declaration, tryCompile } from '../dist/study.js'

function ready(result) {
  if (result.status === 'invalid') throw new Error(JSON.stringify(result.reasons))
  return result
}

describe('L-shaped house', () => {
  it('keeps the electric installation and independent humidity in editable JSON', () => {
    const drawing = exampleDrawing()
    const original = exampleHouse('electric')
    expect(drawing.installation).toEqual(original.installation)
    expect(drawing.bbioHumidity).toEqual(original.bbioHumidity)
    expect(drawing).not.toHaveProperty('geometry')
    expect(drawing).not.toHaveProperty('physicalHouse')
    const saved = JSON.parse(JSON.stringify(drawing))
    drawing.house.bays[0].widthM = 2
    drawing.envelope.wallConstructions.masonry.uValue = 0.1
    expect(exampleDrawing()).toStrictEqual(saved)
    expect(ready(inspectDrawing(drawing)).surfaces.opaqueWallsM2).toBeCloseTo(89, 10)
  })

  it('distinguishes inside dimensions, windows and habitable area', () => {
    const { geometry, surfaces, junctions } = ready(inspectDrawing(exampleDrawing()))
    expect(geometry.kind).toBe('L_PLAN')
    // Inside 12 × 8 less 4 × 4, with a 40 m perimeter and five outside corners.
    expect(geometry.groundPerimeterM).toBeCloseTo(40, 10)
    expect(surfaces.groundFloorM2).toBeCloseTo(80, 10)
    expect(surfaces.heatedFloorsM2).toBeCloseTo(80, 10)
    expect(surfaces.habitableM2).toBe(76)
    expect(surfaces.grossWallsM2).toBeCloseTo(100, 10)
    expect(surfaces.opaqueWallsM2).toBeCloseTo(87, 10)
    expect(surfaces.windowsM2).toBe(13)
    expect(surfaces.roofOrCeilingM2).toBeCloseTo(80, 10)
    expect(surfaces.heatedVolumeM3).toBeCloseTo(200, 10)
    const south = geometry.faces.find(f => f.id === 'south')
    expect(south.exteriorLengthM).toBe(12.7)
    expect(south.interiorLengthM).toBeCloseTo(12, 10)
    expect(south.netLossAreaM2).toBeCloseTo(24, 10)
    expect(junctions).toHaveLength(18)
    expect(junctions.find(j => j.kind === 'REENTRANT_VERTICAL')).toMatchObject({
      id: 'return-north:return-east:vertical', lengthM: 2.5, psiWmK: 0.1,
      basis: 'CALLER_ASSUMPTION', transmissionWK: 0.25
    })
    // Slab 4.8 + roof 7.2 + outside corners 1 + inside corner 0.25 W/K.
    expect(junctions.reduce((sum, j) => sum + j.transmissionWK, 0)).toBeCloseTo(13.25, 10)
  })

  it('rotates the building and measures the self-shading of a proposed opening before product selection', () => {
    const { house } = exampleDrawing()
    house.rotationClockwiseDegrees = 90
    house.bays.push({ id: 'test', faceId: 'return-east', typeId: 'proposed',
      startM: 1.5, sillM: 1, widthM: 1, heightM: 1 })
    const { geometry } = ready(dimensionPlan(house))
    expect(geometry.floorAreaM2).toBeCloseTo(80, 10)
    expect(geometry.faces[0].orientation).toBe('W')
    const bay = geometry.bays.find(b => b.id === 'test')
    expect(bay.orientation).toBe('S')
    expect(bay.nearMasks[0]).toMatchObject({ kind: 'vertical-left', clearance: 1.5, width: 1 })
    expect(bay.nearMasks[0].depth).toBeCloseTo(4, 10)
  })

  it('assembles the actual walls, slab and corner mask in the study request', () => {
    const drawing = exampleDrawing()
    const climate = teachingClimate(siteOf(drawing))
    const model = compile(drawing, climate)
    expect(model.derived.footprintM2).toBeCloseTo(80, 10)
    expect(model.derived.perimeterM).toBeCloseTo(40, 10)
    const request = declaration(model)
    const { zones, envelope } = request.building
    expect(request.bbio.initialHumidity[0]).toMatchObject({ endHour: 0, humidity: 0.006, groupId: zones[0].groups[0].id })
    expect(zones[0].groups[0].area).toBe(76)
    expect(zones[0].groups[0].volume).toBeCloseTo(200, 10)
    expect(envelope.floors[0].area).toBeCloseTo(80, 10)
    expect(envelope.walls).toHaveLength(6)
    expect(envelope.windows).toHaveLength(4)
    expect(envelope.walls.reduce((sum, w) => sum + w.area * w.uValue, 0)).toBeCloseTo(20.01, 10)
    const corner = envelope.linearThermalBridges.find(j => j.name === 'return-north:return-east:vertical')
    expect(corner.radiation.mode).toBe('DETAILED')
    expect(corner.radiation.masks.nearMasks[0].width).toBe(0.3)
    expect(corner.radiation.masks.nearMasks[0].depth).toBeCloseTo(4, 10)
    drawing.house.bays[0].startM = 0.1
    expect(tryCompile(drawing, climate)).toMatchObject({
      status: 'invalid', issues: [{ code: 'INVALID_GEOMETRY', path: 'house.bays[0]', componentId: 'living' }]
    })
  })

  it.each([
    [d => { d.house.exteriorVertices[1].yM = 1 }, 'UNSUPPORTED_TOPOLOGY', 'house.exteriorVertices[0]'],
    [d => { d.house.bays[0].startM = 0.1 }, 'INVALID_GEOMETRY', 'house.bays[0]'],
    [d => { d.house.bays.push({ ...d.house.bays[0], id: 'overlap' }) }, 'CONFLICTING_DECLARATION', 'house.bays[4]'],
    [d => { d.regulatorySurface.shabM2 = 96 }, 'MISSING_FACT', 'regulatorySurface'],
    [d => { d.envelope.slab.wallThickness = 0.3 }, 'CONFLICTING_DECLARATION', 'envelope.slab.wallThickness'],
    [d => { d.envelope.junctionConstructions.pop() }, 'MISSING_FACT', 'envelope.junctionConstructions'],
    [d => { d.envelope.junctionConstructions[0].psiValue = Number.MAX_VALUE }, 'INVALID_GEOMETRY', 'envelope.junctionConstructions.psiValue'],
    [d => { d.envelope.externalShading.kind = 'EQUIVALENT_HEAD_MASKS' }, 'UNSUPPORTED_TOPOLOGY', 'envelope.externalShading.kind'],
    [d => { d.geometry = exampleHouse('electric').geometry }, 'CONFLICTING_DECLARATION', 'geometry'],
    [d => { d.envelope.windows = [] }, 'CONFLICTING_DECLARATION', 'envelope.windows']
  ])('reports %s at the responsible input path', (edit, code, inputPath) => {
    const drawing = exampleDrawing()
    edit(drawing)
    expect(inspectDrawing(drawing)).toMatchObject({ status: 'invalid', reasons: [{ code, inputPath }] })
  })

  it('refuses accessor values without reading them at the public boundary', () => {
    const drawing = exampleDrawing()
    let reads = 0
    Object.defineProperty(drawing, 'house', { get() { reads += 1; return 42 } })
    expect(inspectDrawing(drawing).status).toBe('invalid')
    expect(authorDrawing(drawing, {}).status).toBe('invalid')
    expect(reads).toBe(0)
  })
})

const source = 'Invented teaching assembly'
const product = { source, basis: 'CALLER_ASSUMPTION', catalogue: { id: 'test', version: '1', reference: 'roof' } }
function rectangle(id, width, exteriorHeightM) {
  const { house } = exampleDrawing()
  return { ...house, id, exteriorHeightM,
    exteriorVertices: [{ xM: 0, yM: 0 }, { xM: width, yM: 0 }, { xM: width, yM: 8.7 }, { xM: 0, yM: 8.7 }],
    faces: house.faces.filter(face => !face.id.startsWith('return')),
    bays: [{ id: 'bay', faceId: 'south', typeId: 'clear', startM: 2, widthM: 2, heightM: 2, sillM: 0.2 }] }
}

describe('heating boundaries', () => {
  it('adds both heated levels but counts only the exposed part of the lower roof', () => {
    const drawing = exampleDrawing()
    const { pressureHeightBand, continuity } = drawing.house
    drawing.house = { id: 'step', kind: 'ORTHOGONAL_PARTIAL_UPPER_STOREY', pressureHeightBand, continuity,
      intermediateFloor: { thicknessM: 0.3, source }, levels: [
        { elevationM: 0, drawing: rectangle('lower', 10.7, 2.8), roofConstructionId: 'flat' },
        { elevationM: 2.8, drawing: rectangle('upper', 6.7, 2.8), roofConstructionId: 'flat' }
      ] }
    drawing.regulatorySurface = { source, floorAboveGroundM: 0, levels: [
      { source, levelId: 'lower', shabM2: 75, mainRooms: 2 }, { source, levelId: 'upper', shabM2: 45, mainRooms: 2 }
    ] }
    const { roof, junctionConstructions, ...envelope } = drawing.envelope
    drawing.envelope = { ...envelope, roofConstructions: { flat: { ...roof, ...product } },
      junctionConstructions: [...junctionConstructions.slice(0, 3), ...['WALL_INTERMEDIATE_FLOOR', 'WALL_ROOF_STEP'].map(junctionKind => ({
        ...product, selection: { kind: 'ELIGIBLE_CONSTRUCTION', junctionKind, constructionIds: ['masonry'] },
        psiValue: 0.11, radiation: { kind: 'SIMPLIFIED', sfC: 0.002, sfE: 0.002 }
      }))] }
    const { surfaces } = ready(inspectDrawing(drawing))
    expect(surfaces.groundFloorM2).toBeCloseTo(80, 10)
    expect(surfaces.heatedFloorsM2).toBeCloseTo(128, 10)
    expect(surfaces.habitableM2).toBe(120)
    expect(surfaces.heatedVolumeM3).toBeCloseTo(320, 10)
    // Opposing terrace (10.35 − 6.7) × 8 plus upper roof 6 × 8.
    expect(surfaces.roofOrCeilingM2).toBeCloseTo(77.2, 10)
  })

  it.each(['HEATED_GABLE', 'LOST_ATTIC'])('counts the correct roof boundary for %s', occupancy => {
    const drawing = exampleDrawing()
    const heated = occupancy === 'HEATED_GABLE'
    // 3:4:5 pitched section on a 10 × 8 m interior rectangle. The roof layers project 0.375 m vertically.
    drawing.house = { id: 'pitched', kind: 'RECTANGULAR_PITCHED_ROOF', occupancy, ridgeAxis: 'EAST_WEST',
      pressureHeightBand: drawing.house.pressureHeightBand,
      levels: [{ elevationM: 0, drawing: rectangle('ground', 10.7, heated ? 2.6125 : 2.8) }],
      roofProfile: { exteriorEavesHeightM: heated ? 2.6125 : 3.1125, exteriorRidgeHeightM: heated ? 5.875 : 6.375,
        inclinationDegrees: 36.86989764584402, normalThicknessM: 0.3, eaveProjectionM: 0, source,
        layerMeaning: 'UNIFORM_PARALLEL_TOTAL_ROOF_NO_EXCLUDED_FINISHES', slopeConstructionIds: ['pitched', 'pitched'] },
      ...(heated ? {} : { atticCeiling: { thicknessM: 0.3, source } }) }
    drawing.regulatorySurface = { source, floorAboveGroundM: 0, levels: [
      { source, levelId: 'ground', shabM2: 76, mainRooms: 4 }
    ] }
    const { roof, junctionConstructions, ...envelope } = drawing.envelope
    const common = { ...envelope, junctionConstructions: junctionConstructions.slice(0, 3) }
    if (heated) {
      common.junctionConstructions.push({ ...product, selection: { kind: 'JUNCTION', junctionId: 'pitched:roof-ridge' },
        psiValue: 0.1, radiation: { kind: 'SIMPLIFIED', sfC: 0.001, sfE: 0.001 } })
      drawing.envelope = { ...common, roofBoundary: { kind: 'OCCUPIED_GABLE' },
        roofConstructions: { pitched: { ...roof, ...product } } }
    } else {
      drawing.envelope = { ...common, roofBoundary: { kind: 'LOST_ATTIC' }, ceiling: { ...product, uValue: 0.2 },
        attic: { id: 'attic', source, solarized: false, dhwHeatRejection: 0, method: 'EXPLICIT_LOSSES',
          losses: { heatedToBufferTransmission: 20, bufferToExteriorTransmission: 70, airFromHeatedVolume: 0, airFromExterior: 30 } } }
    }
    const { surfaces } = ready(inspectDrawing(drawing))
    expect(surfaces.heatedVolumeM3).toBeCloseTo(heated ? 320 : 200, 10)
    expect(surfaces.grossWallsM2).toBeCloseTo(heated ? 114 : 90, 10)
    expect(surfaces.roofOrCeilingM2).toBeCloseTo(heated ? 100 : 80, 10)
  })
})
