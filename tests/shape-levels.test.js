import { describe, expect, it } from 'vitest'
import {
  compile, compileDeclaration, compileShape, declaration, declareShape, exampleDrawing, exampleHouse, HouseInputError, measureShape, simulate, siteOf, teachingClimate
} from '../dist/index.js'

const wallM = 0.35, source = 'test'
const corners = points => points.map(([xM, yM]) => ({ xM, yM }))
/** Exterior corners of a rectangle between two exterior corners. */
const box = (x0, y0, x1, y1) => corners([[x0, y0], [x1, y0], [x1, y1], [x0, y1]])
const sides = (...ids) => ids.map(id => ({ id, beyond: 'OUTSIDE' }))
const four = floor => sides(...['south', 'east', 'north', 'west'].map(side => floor + '-' + side))
const junction = (psiValue, sf) => ({ psiValue, sfC: sf, sfE: sf, source })
const junctions = { wallRoof: junction(0.18, 0.005), wallFloor: junction(0.12, 0.003), outsideCorner: junction(0.08, 0.002), insideCorner: junction(0.1, 0.004),
  intermediateFloor: junction(0.2, 0.008), lowerWallRoof: junction(0.16, 0.004), roofStep: junction(0.3, 0.006) }
const opening = (id, sideId, startM = 2) => ({ id, sideId, typeId: 'clear', startM, sillM: 0.2, widthM: 2, heightM: 2 })
const without = (value, ...keys) => Object.fromEntries(Object.entries(value).filter(([key]) => !keys.includes(key)))

/** 10 × 8 m inside, with an upper floor of 6 × 8 m over its west end. */
const end = (patch = {}) => ({
  outline: box(0, 0, 10.7, 8.7), sides: four('lower'), rotationClockwiseDegrees: 0, wallThicknessM: wallM, intermediateFloorM: 0.3, source,
  levels: [
    { heightM: 2.5, habitableM2: 75, mainRooms: 2, openings: [opening('a', 'lower-south')] },
    { heightM: 2.5, habitableM2: 45, mainRooms: 2, openings: [opening('b', 'upper-south')], outline: box(0, 0, 6.7, 8.7), sides: four('upper') }
  ],
  roof: { kind: 'FLAT' }, lowerRoof: { kind: 'FLAT' }, ...patch
})
function shaped(shape, system = 'air-water') {
  const house = exampleHouse(system), { envelope } = house, rest = without(house, 'geometry', 'envelope', 'limits')
  const attic = { aiuInsulation: 'INSULATED', aueInsulation: 'NON_INSULATED', uvUe: 3, source }
  return { ...rest, shape, envelope: { wall: envelope.wall, slab: envelope.slab, windowTypes: envelope.windowTypes, junctions,
    roof: envelope.roof, lowerRoof: { ...envelope.roof, uValue: 0.2 }, ceiling: { uValue: 0.11, source }, attic,
    lowerCeiling: { uValue: 0.15, source }, lowerAttic: attic } }
}
const declared = shape => {
  const house = shaped(shape)
  return declareShape(house, teachingClimate(siteOf(house)))
}
const figures = async study => {
  const report = await simulate(study)
  return ['bbio', 'dh', 'cep'].map(key => report[key].value)
}
const close = (actual, expected) => {
  for (const [key, value] of Object.entries(expected)) expect(actual[key], key).toBeCloseTo(value, 9)
}

const slope = 30 * Math.PI / 180, deepM = 3.65
/** The lower roof leans against the upper floor at 30°, over the 3.65 m between the inside of the outer wall and the upper wall. */
const leanTo = {
  outerM2: 29.2 / Math.cos(slope) + deepM * deepM * Math.tan(slope),
  // It starts at the ceiling, and the floor between the levels is 0.30 m thick.
  hiddenM2: 8 * (deepM * Math.tan(slope) - 0.3)
}
const atticEnd = () => end({ roof: { kind: 'UNHEATED_ATTIC', pitchDegrees: 30 },
  lowerRoof: { kind: 'UNHEATED_ATTIC', outerM2: leanTo.outerM2, wallsBehind: [{ sideId: 'upper-east', areaM2: leanTo.hiddenM2 }] } })

describe('an upper floor smaller than the ground floor', () => {
  it('measures an upper floor over one end of a rectangle', () => {
    const surfaces = measureShape(end())
    // Roof beside it: from the inside of the outer wall at 10.35 m to the outside of the upper wall at 6.70 m, over 8 m.
    close(surfaces.step, { upperFootprintM2: 48, upperPerimeterM: 28, lowerRoofM2: 29.2, wallBehindAtticM2: 0, lowerWallRoofM: 8 + 2 * 3.65, roofStepM: 8 })
    close(surfaces, { footprintM2: 80, perimeterM: 36, volumeM3: 128 * 2.5, grossWallsM2: (36 + 28) * 2.5, roofM2: 48, windowsM2: 8, meanHeightM: 2.5 })
    close(surfaces.bridgesM, { wallFloor: 36, wallRoof: 28, intermediateFloor: 20, outsideCorners: 20, insideCorners: 0, ridge: 0 })
  })

  it('gives the three figures of the same house drawn level by level', async () => {
    const drawing = exampleDrawing(), { house, envelope: { roof } } = drawing, envelope = without(drawing.envelope, 'roof', 'junctionConstructions')
    const product = { source, basis: 'CALLER_ASSUMPTION', catalogue: { id: 'test', version: '1', reference: 'test' } }
    const level = (id, floor, elevationM, exteriorVertices, bay) => ({ elevationM, roofConstructionId: id, drawing: { ...house, id, exteriorHeightM: 2.8, exteriorVertices,
      faces: four(floor).map(side => ({ ...house.faces[0], id: side.id })), bays: [without({ ...bay, faceId: bay.sideId }, 'sideId')] } })
    const shape = end()
    Object.assign(drawing, {
      house: { id: 'step', kind: 'ORTHOGONAL_PARTIAL_UPPER_STOREY', pressureHeightBand: house.pressureHeightBand, continuity: house.continuity,
        intermediateFloor: { thicknessM: 0.3, source },
        levels: [level('lower', 'lower', 0, shape.outline, shape.levels[0].openings[0]), level('upper', 'upper', 2.8, shape.levels[1].outline, shape.levels[1].openings[0])] },
      regulatorySurface: { source, floorAboveGroundM: 0, levels: [
        { source, levelId: 'lower', shabM2: 75, mainRooms: 2 }, { source, levelId: 'upper', shabM2: 45, mainRooms: 2 }] },
      inertia: { ...drawing.inertia, levelBasis: 'WORST_LEVEL' },
      envelope: { ...envelope, roofConstructions: { upper: { ...roof, ...product }, lower: { ...roof, ...product, uValue: 0.2 } },
        // The drawing chooses a junction by its kind, so both roofs share one here.
        junctionConstructions: [['WALL_FLOOR', 'wallFloor'], ['WALL_ROOF', 'wallRoof'], ['CONVEX_VERTICAL', 'outsideCorner'],
          ['WALL_INTERMEDIATE_FLOOR', 'intermediateFloor'], ['WALL_ROOF_STEP', 'roofStep']].map(([junctionKind, name]) => ({ ...product,
          selection: { kind: 'ELIGIBLE_CONSTRUCTION', junctionKind, constructionIds: junctionKind === 'CONVEX_VERTICAL' ? ['masonry', 'masonry'] : ['masonry'] }, psiValue: junctions[name].psiValue,
          radiation: { kind: 'SIMPLIFIED', sfC: junctions[name].sfC, sfE: junctions[name].sfE } })) }
    })
    const { masonry } = envelope.wallConstructions, { clear } = envelope.windowTypes
    const rest = without(drawing, 'house', 'regulatorySurface', 'envelope')
    const described = { ...rest, shape, envelope: { ...shaped(shape).envelope, slab: envelope.slab, roof, lowerRoof: { ...roof, uValue: 0.2 },
      wall: { uValue: masonry.uValue, colorClass: masonry.colorClass, source },
      windowTypes: { clear: { ...without(clear, 'productBasis', 'solarMounting', 'catalogue'), basis: clear.productBasis } },
      junctions: { ...junctions, lowerWallRoof: junctions.wallRoof } } }
    const climate = teachingClimate(siteOf(drawing))
    const [drawn, mine] = [await figures(compile(drawing, climate)), await figures(compileShape(described, climate))]
    for (const [i, value] of drawn.entries()) expect(Math.abs(mine[i] / value - 1)).toBeLessThan(1e-5)
  })

  it('divides the walls and edges of an L that keeps its west wing on the upper floor', () => {
    // Ground floor 10 × 5 m with a wing of 5 × 4 m to the north. Upstairs only x from 0 to 5.70 m, over the full 9.70 m.
    const shape = end({ outline: corners([[0, 0], [10.7, 0], [10.7, 5.7], [5.7, 5.7], [5.7, 9.7], [0, 9.7]]),
      sides: sides('south', 'east', 'inner-north', 'inner-east', 'north', 'west') })
    Object.assign(shape.levels[0], { habitableM2: 62, openings: [opening('a', 'south')] })
    Object.assign(shape.levels[1], { habitableM2: 40, heightM: 2.4, openings: [], outline: box(0, 0, 5.7, 9.7) })
    const { step, bridgesM, volumeM3, grossWallsM2 } = measureShape(shape)
    // The upper east wall is 9 m inside. Its foot stands on the ceiling from 0.35 m to 5.70 m, then above the wall of the wing.
    close(step, { upperFootprintM2: 45, upperPerimeterM: 28, lowerRoofM2: 4.65 * 5, lowerWallRoofM: 4.65 + 5 + 4.65, roofStepM: 5.35 })
    close(bridgesM, { wallFloor: 38, wallRoof: 28, intermediateFloor: 22.65, outsideCorners: 5 * 2.5 + 4 * 2.4, insideCorners: 2.5 })
    expect(volumeM3).toBeCloseTo(70 * 2.5 + 45 * 2.4, 9)
    expect(grossWallsM2).toBeCloseTo(38 * 2.5 + 28 * 2.4, 9)
    const bridges = declared(shape).building.envelope.linearThermalBridges
    expect(bridges.reduce((total, { psiValue, length }) => total + psiValue * length, 0))
      .toBeCloseTo(28 * 0.18 + 38 * 0.12 + 22.1 * 0.08 + 2.5 * 0.1 + 14.3 * 0.16 + 5.35 * 0.3 + 22.65 * 0.2, 9)
    expect(bridges.filter(({ radiation }) => radiation.mode === 'DETAILED').map(({ length }) => length)).toEqual([2.5])
  })

  it('gives an L on each level its own inside corner', () => {
    const shape = end({ outline: box(0, 0, 10.7, 9.7) })
    Object.assign(shape.levels[1], { openings: [], sides: sides('south', 'east', 'inner-north', 'inner-east', 'north', 'west'),
      outline: corners([[0, 0], [10.7, 0], [10.7, 5.7], [5.7, 5.7], [5.7, 9.7], [0, 9.7]]) })
    const { step, bridgesM } = measureShape(shape)
    // The corner that is left out: 10.35 − 5.70 by 9.35 − 5.70 m. The two walls that look on it are 5 and 4 m inside.
    close(step, { upperFootprintM2: 70, lowerRoofM2: 4.65 * 3.65, lowerWallRoofM: 4.65 + 3.65, roofStepM: 9 })
    close(bridgesM, { intermediateFloor: 38 - 9, outsideCorners: 9 * 2.5, insideCorners: 2.5 })
    const [bridge] = declared(shape).building.envelope.linearThermalBridges.filter(({ radiation }) => radiation.mode === 'DETAILED')
    expect(bridge.length).toBe(2.5)
    expect(bridge.radiation.masks.nearMasks[0].depth).toBeCloseTo(5, 9)
  })

  it('has no junction with the floor between the levels where the upper floor stands back on every side', () => {
    const shape = end()
    Object.assign(shape.levels[1], { habitableM2: 20, openings: [], outline: box(2, 2, 8, 7) })
    const { step, bridgesM } = measureShape(shape)
    close(step, { lowerRoofM2: 80 - 6 * 5, lowerWallRoofM: 36, roofStepM: 2 * (5.3 + 4.3) })
    expect(bridgesM.intermediateFloor).toBe(0)
    const { linearThermalBridges: bridges, roofs } = declared(shape).building.envelope
    expect(bridges.reduce((total, { psiValue, length }) => total + psiValue * length, 0))
      .toBeCloseTo(19.2 * 0.18 + 36 * 0.12 + 20 * 0.08 + 36 * 0.16 + 19.2 * 0.3, 9)
    expect(roofs.map(({ area, uValue }) => [Number(area.toFixed(9)), uValue])).toEqual([[22.79, 0.16], [50, 0.2]])
  })

  it('puts the lower attic behind the wall of the upper floor', async () => {
    const shape = atticEnd(), target = declared(shape), { walls, roofs } = target.building.envelope
    const [upper, lower] = roofs, behind = walls.at(-1)
    // Upper attic: 48 m² under 48 / cos 30° and two gables of 6 m. A ratio of 0.79, so b = 0.95 in Table 2 for Uv,ue = 3.
    expect([upper.area, upper.declaredEffectiveBoundary.bTherm]).toEqual([expect.closeTo(48, 9), 0.95])
    // Lower attic: 29.2 m² of ceiling and 14.46 m² of wall under 41.41 m². A ratio of 1.05 gives 0.90, and 0.95 without the wall.
    expect(leanTo.hiddenM2).toBeCloseTo(14.459, 3)
    expect(leanTo.outerM2).toBeCloseTo(41.409, 3)
    expect([lower.area, lower.uValue, lower.declaredEffectiveBoundary.bTherm]).toEqual([expect.closeTo(29.2, 9), 0.15, 0.9])
    expect(behind).toMatchObject({ name: 'upper-east', area: leanTo.hiddenM2, bufferSpaceId: lower.bufferSpaceId, uValue: 0.23 })
    expect(behind.declaredEffectiveBoundary).toMatchObject({ bTherm: 0.9, bSolar: 0, bVoute: 0 })
    // What is left of that wall is outdoors.
    expect(walls.find(({ id }) => id.endsWith('upper-east-1')).area).toBeCloseTo(8 * 2.5 - leanTo.hiddenM2, 9)
    const house = shaped(shape), climate = teachingClimate(siteOf(house)), study = compileShape(house, climate)
    expect(declaration(study)).toEqual(JSON.parse(JSON.stringify(target)))
    for (const value of await figures(study)) expect(value).toBeGreaterThan(0)
  })

  it('leaves out the outdoor wall that the attic hides completely, and mixes a flat roof with an attic', async () => {
    const shape = atticEnd()
    shape.roof = { kind: 'FLAT' }
    shape.lowerRoof.wallsBehind[0].areaM2 = 20
    const { walls, roofs } = declared(shape).building.envelope
    expect(walls.filter(({ name }) => name === 'upper-east').map(({ area }) => area)).toEqual([20])
    expect(roofs.map(({ underAttic }) => underAttic)).toEqual([undefined, true])
    const house = shaped(shape)
    for (const value of await figures(compileShape(house, teachingClimate(siteOf(house))))) expect(value).toBeGreaterThan(0)
  })

  it('refuses a wall behind an attic that does not share its reduction', async () => {
    const house = shaped(atticEnd()), climate = teachingClimate(siteOf(house)), target = declareShape(house, climate)
    target.building.envelope.walls.at(-1).declaredEffectiveBoundary.bTherm = 0.5
    const report = await simulate(compileDeclaration(target, climate), { indicators: ['cep'] })
    expect(report.cep.value).toBeUndefined()
    expect(JSON.stringify(report.cep)).toContain('A wall behind an attic receives')
  })

  it('takes a neighbour of the ground floor only', () => {
    const shape = end()
    shape.sides[3].beyond = 'HEATED_NEIGHBOUR'
    const { partyWallsM2, grossWallsM2, bridgesM } = measureShape(shape)
    expect(partyWallsM2).toBeCloseTo(8 * 2.5, 9)
    expect(grossWallsM2).toBeCloseTo((28 + 28) * 2.5, 9)
    // The wall of the upper floor above it looks outdoors, so the floor between the levels keeps its edge there.
    expect(bridgesM).toEqual(measureShape(end()).bridgesM)
  })

  it('leaves out the floor between the levels only where a neighbour stands against both of them', () => {
    const beside = (...ids) => {
      const shape = end()
      for (const side of [...shape.sides, ...shape.levels[1].sides]) if (ids.includes(side.id)) side.beyond = 'HEATED_NEIGHBOUR'
      for (const level of shape.levels) level.openings = level.openings.filter(({ sideId }) => !ids.includes(sideId))
      return measureShape(shape)
    }
    // Along the north, 6 of the 20 m. The rest of the ground floor there, 3.65 m, ends under the lower roof.
    const north = beside('lower-north', 'upper-north')
    close(north.bridgesM, { intermediateFloor: 14, wallRoof: 28, wallFloor: 36, outsideCorners: 20 })
    close(north.partyBridgesM, { wallFloor: 10, wallRoof: 6, corners: 4 * 2.5, lowerWallRoof: 3.65 })
    // Above the neighbour of the lower part, the upper floor stands back: its foot and the edge of the lower roof are outdoors.
    const east = beside('lower-east')
    close(east.bridgesM, { intermediateFloor: 20 })
    close(east.partyBridgesM, { wallFloor: 8, wallRoof: 0, corners: 2 * 2.5, lowerWallRoof: 8 })
    expect(east.step.roofStepM).toBeCloseTo(8, 9)
    // A neighbour against the upper floor alone leaves the wall below outdoors.
    close(beside('upper-north').bridgesM, { intermediateFloor: 20 })
  })

  it.each([
    ['an upper floor above the open air', shape => { shape.levels[1].outline = box(0, 0, 11, 8.7) }, 'everywhere'],
    ['an upper floor as large as the ground floor', shape => { shape.levels[1].outline = shape.outline }, 'leave out its outline'],
    ['a step of 20 cm', shape => { shape.levels[1].outline = box(0.2, 0, 6.7, 8.7) }, 'thickness of a wall'],
    ['an outline without its sides', shape => { delete shape.levels[1].sides }, 'together'],
    ['no roof beside the upper floor', shape => { delete shape.lowerRoof }, 'Declare the roof'],
    ['a lower roof under a whole upper floor', shape => { delete shape.levels[1].outline; delete shape.levels[1].sides }, 'its own outline'],
    ['an outline on the ground floor', shape => { shape.levels[0].outline = shape.outline }, 'those of the shape'],
    ['rooms under the slopes', shape => { shape.roof = { kind: 'HEATED_GABLE', pitchDegrees: 40, ridgeAlong: 'x' } }, 'whole ground floor'],
    ['a neighbour above the lower roof', shape => { shape.levels[1].sides[1].beyond = 'HEATED_NEIGHBOUR' }, 'no neighbour'],
    ['a window on a side of the other level', shape => { shape.levels[1].openings[0].sideId = 'lower-south' }, 'one actual face'],
    ['more rooms than floor upstairs', shape => { shape.levels[1].habitableM2 = 49 }, 'cannot exceed'],
    ['a lower attic without its walls', shape => { shape.lowerRoof = { ...atticEnd().lowerRoof, wallsBehind: [] } }, 'It can be 0'],
    ['a wall that is not above the lower roof', shape => { shape.lowerRoof = { ...atticEnd().lowerRoof, wallsBehind: [{ sideId: 'upper-west', areaM2: 1 }] } }, 'above the lower roof once'],
    ['more hidden wall than wall', shape => { shape.lowerRoof = { ...atticEnd().lowerRoof, wallsBehind: [{ sideId: 'upper-east', areaM2: 21 }] } }, '20.00'],
    ['slopes smaller than the ceiling', shape => { shape.lowerRoof = { ...atticEnd().lowerRoof, outerM2: 20 } }, '29.20']
  ])('refuses %s with a reason', (_, edit, words) => {
    const shape = end()
    edit(shape)
    expect(() => measureShape(shape)).toThrow(HouseInputError)
    expect(() => measureShape(shape)).toThrow(words)
  })

  it.each(['lowerRoof', 'junctions.lowerWallRoof', 'junctions.roofStep'])('asks for %s', name => {
    const house = shaped(end()), [first, second] = name.split('.')
    house.envelope = second ? { ...house.envelope, [first]: without(house.envelope[first], second) } : without(house.envelope, first)
    expect(() => declareShape(house, teachingClimate(siteOf(house)))).toThrow(name)
  })
})
