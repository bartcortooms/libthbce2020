import { describe, expect, it } from 'vitest'
import {
  bioclimaticDeclaration, compileBioclimatic, compileDeclaration, compileShape, declaration, declareShape, exampleHouse, exportRsee, HouseInputError, importRsee, measureShape, simulate, siteOf, teachingClimate
} from '../dist/index.js'

const wallM = 0.35, source = 'test'
const box = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([xM, yM]) => ({ xM, yM }))
const four = floor => ['south', 'east', 'north', 'west'].map(side => ({ id: floor + '-' + side, beyond: 'OUTSIDE' }))
const junction = (psiValue, sf) => ({ psiValue, sfC: sf, sfE: sf, source })
const without = (value, ...keys) => Object.fromEntries(Object.entries(value).filter(([key]) => !keys.includes(key)))
const opening = (id, sideId, sillM = 0.5) => ({ id, sideId, typeId: 'clear', startM: 1, sillM, widthM: 1.4, heightM: 1 })

/** 6 × 8 m of rooms beside a garage as deep, with 12 × 8 m of rooms over both. The garage goes on for 0.50 m beyond them. */
const over = (patch = {}, garage = {}) => ({
  outline: box(0, 0, 6.7, 8.7), sides: four('ground'), rotationClockwiseDegrees: 0, wallThicknessM: wallM, intermediateFloorM: 0.3, source,
  levels: [
    { heightM: 2.5, habitableM2: 45, mainRooms: 2, openings: [opening('a', 'ground-south')] },
    { heightM: 2.5, habitableM2: 90, mainRooms: 2, openings: [opening('b', 'upper-south'), opening('c', 'upper-east')], outline: box(0, 0, 12.7, 8.7), sides: four('upper') }
  ],
  roof: { kind: 'FLAT' }, garage: { sideId: 'ground-east', startM: 0, widthM: 8.7, depthM: 6.5, heightM: 2.8, outerM2: 58, ...garage }, ...patch
})
/** 10 × 8 m of rooms on one level, with 2 m of soil against the north and 1 m against the west. */
const dug = (earth = {}, patch = {}) => ({
  outline: box(0, 0, 10.7, 8.7), sides: four('ground'), rotationClockwiseDegrees: 0, wallThicknessM: wallM, source, roof: { kind: 'FLAT' },
  levels: [{ heightM: 2.5, habitableM2: 76, mainRooms: 4, openings: [opening('a', 'ground-south')] }],
  earth: { floorThicknessM: 0.3, sides: [{ sideId: 'ground-north', heightM: 2 }, { sideId: 'ground-west', heightM: 1 }], ...earth }, ...patch
})
function shaped(shape, constructions = {}) {
  const house = exampleHouse('air-water'), { envelope } = house
  return { ...without(house, 'geometry', 'envelope', 'limits'), shape, envelope: {
    ...Object.fromEntries(['wall', 'roof', 'slab', 'windowTypes'].map(key => [key, envelope[key]])), lowerRoof: envelope.roof,
    garage: { aueInsulation: 'NON_INSULATED', uvUe: 3, source }, garageCeiling: { uValue: 0.3, source },
    junctions: { wallRoof: junction(0.18, 0.005), wallFloor: junction(0.12, 0.003), outsideCorner: junction(0.08, 0.002), roofStep: junction(0.3, 0.006),
      lowerWallRoof: junction(0.16, 0.004), intermediateFloor: junction(0.2, 0.008), garageEdge: junction(0.15, 0.004), garageCeilingEdge: junction(0.25, 0.005) },
    ...constructions } }
}
const climateOf = house => teachingClimate(siteOf(house))
const declared = (shape, constructions) => {
  const house = shaped(shape, constructions)
  return declareShape(house, climateOf(house))
}
const figures = async study => {
  const report = await simulate(study)
  return ['bbio', 'dh', 'cep'].map(key => report[key].value)
}
const twice = async shape => {
  const house = shaped(shape), study = compileShape(house, climateOf(house)), first = await figures(study)
  for (const value of first) expect(value).toBeGreaterThan(0)
  expect(await figures(compileDeclaration(declaration(study), climateOf(house)))).toEqual(first)
  return first
}
const thrown = act => {
  try { act() } catch (error) { return error }
}

describe('heated rooms over an unheated garage', () => {
  it('measures the floor over the garage and its edges', () => {
    const surfaces = measureShape(over())
    // From the outside of the lower wall at 6.70 m to the inside of the upper one at 12.35 m, over 8 m.
    expect(surfaces.overGarage.floorM2).toBeCloseTo(5.65 * 8, 9)
    // Below three outer walls, and along the wall of the ground floor.
    expect(surfaces.overGarage.edgeM).toBeCloseTo(2 * 5.65 + 8 + 8, 9)
    expect(surfaces.garage).toEqual({ wallM2: 8 * 2.5, edgeM: 0 })
    expect(surfaces.step).toMatchObject({ upperFootprintM2: expect.closeTo(96, 9), upperPerimeterM: 40, lowerRoofM2: 0, lowerWallRoofM: 0, roofStepM: 0 })
    expect(surfaces.footprintM2).toBeCloseTo(48, 9)
    expect(surfaces.volumeM3).toBeCloseTo((48 + 96) * 2.5, 9)
    expect(surfaces.roofM2).toBeCloseTo(96, 9)
    // The floor between the levels ends at an outer wall along the south and the north up to 6.70 m, and along the west.
    expect(surfaces.bridgesM.intermediateFloor).toBeCloseTo(2 * 6.35 + 8, 9)
    expect(surfaces.bridgesM).toMatchObject({ wallFloor: 28, wallRoof: 40, outsideCorners: 20 })
  })

  it('declares that floor with the reduction of the garage, and the slab with its own size', () => {
    const { building, cep } = declared(over()), { floors, walls, roofs, linearThermalBridges } = building.envelope, [slab, above] = floors
    expect(floors).toHaveLength(2)
    // Table 2, Uv,ue = 3: (20 + 45.2) / 58 = 1.12.
    expect(above).toMatchObject({ type: 'UNHEATED_SPACE', uValue: 0.3, declaredEffectiveBoundary: { bTherm: 0.9, bSolar: 0, bVoute: 0 } })
    expect(above.area).toBeCloseTo(45.2, 9)
    expect(walls.find(({ bufferSpaceId }) => bufferSpaceId)).toMatchObject({ declaredEffectiveBoundary: { bTherm: 0.9 } })
    // dt = 0.35 + 2 × (3.2 + 0.21) = 7.17 m, B′ = 2 × 48 / 28 = 3.43 m: Ue = 2 / (0.457 × 3.43 + 7.17) = 0.229.
    expect(slab).toMatchObject({ type: 'GROUND_CONTACT', uValue: 0.23 })
    expect([slab.area, slab.perimeter]).toEqual([expect.closeTo(48, 9), expect.closeTo(28, 9)])
    expect(cep.thermalInputRoute.nonSolarizedSpaces[0].floors).toEqual([{ floorId: above.id, floorPath: 'building.envelope.floors[1]' }])
    expect(roofs.map(({ area }) => area)).toEqual([expect.closeTo(96, 9)])
    expect(linearThermalBridges.reduce((total, { psiValue, length }) => total + psiValue * length, 0))
      .toBeCloseTo(40 * 0.18 + 28 * 0.12 + 20 * 0.08 + 20.7 * 0.2 + 27.3 * 0.25, 9)
  })

  it('takes the mean U of the wall and the floor to choose the table', () => {
    // (20 × 0.23… + 45.2 × 0.7) / 65.2 is above 0.5. Table 3, Uv,ue = 3, for a ratio between 1 and 1.25.
    const [, above] = declared(over(), { garageCeiling: { uValue: 0.7, source } }).building.envelope.floors
    expect(above.declaredEffectiveBoundary.bTherm).toBeLessThan(0.9)
  })

  it('gives the three figures, and more heating with a worse floor', async () => {
    const [bbio] = await twice(over())
    const house = shaped(over(), { garageCeiling: { uValue: 0.48, source } })
    expect((await figures(compileShape(house, climateOf(house))))[0]).toBeGreaterThan(bbio)
  }, 60_000)

  it('keeps a lower roof where the upper floor leaves the ground floor uncovered', async () => {
    const shape = over({ lowerRoof: { kind: 'FLAT' } })
    Object.assign(shape.levels[1], { outline: box(3, 0, 12.7, 8.7), habitableM2: 70 })
    const surfaces = measureShape(shape)
    expect(surfaces.step.lowerRoofM2).toBeCloseTo((3 - 0.35) * 8, 9)
    expect(surfaces.step.roofStepM).toBeCloseTo(8, 9)
    expect(surfaces.overGarage.floorM2).toBeCloseTo(45.2, 9)
    // Both ends of the upper floor leave the outer walls: 3.35 m to 6.70 m remain along the south and the north.
    expect(surfaces.bridgesM.intermediateFloor).toBeCloseTo(2 * 3.35, 9)
    await twice(shape)
  }, 60_000)

  it.each([
    ['rooms beyond the garage', over({}, { depthM: 5 }), 'open air'],
    ['a garage lower than the rooms beside it', over({}, { heightM: 2.3 }), 'at least the ceiling'],
    ['rooms that go out by less than a wall', over({ levels: [over().levels[0], { ...over().levels[1], outline: box(0, 0, 6.9, 8.7), habitableM2: 45 }] }), 'thickness of a wall'],
    ['a lower roof that covers nothing', over({ lowerRoof: { kind: 'FLAT' } }), 'leave out the lower roof'],
    ['more habitable area than floor', over({ levels: [{ ...over().levels[0], habitableM2: 60 }, over().levels[1]] }), 'habitable area']
  ])('refuses %s', (_, shape, message) => {
    const error = thrown(() => measureShape(shape))
    expect(error).toBeInstanceOf(HouseInputError)
    expect(error.message).toContain(message)
  })

  it('asks for the construction of that floor and of its edges', () => {
    const house = shaped(over()), { junctions } = house.envelope
    delete house.envelope.garageCeiling
    expect(() => declareShape(house, climateOf(house))).toThrow('garageCeiling')
    expect(() => declared(over(), { junctions: without(junctions, 'garageCeilingEdge') })).toThrow('garageCeilingEdge')
  })

  it('refuses Cep when the floor has another reduction than its garage', async () => {
    const house = shaped(over()), target = declareShape(house, climateOf(house))
    target.building.envelope.floors[1].declaredEffectiveBoundary.bTherm = 0.5
    const { cep } = await simulate(compileDeclaration(target, climateOf(house)))
    expect(cep.status).not.toBe('computed')
    expect(JSON.stringify(cep)).toContain('floor over a garage')
  })
})

describe('soil against the walls', () => {
  const wall = { ...exampleHouse('air-water').envelope.wall, uValue: 0.5 }

  it('measures the wall in the ground and the mean depth of the floor', () => {
    const { earth, ...rest } = measureShape(dug())
    expect(earth.wallM2).toBeCloseTo(10 * 2 + 8 * 1, 9)
    expect(earth.meanDepthM).toBeCloseTo(28 / 36 + 0.3, 9)
    expect(rest).toEqual(measureShape(without(dug(), 'earth')))
  })

  it('declares the wall and the floor with their equivalent Ue', () => {
    const { walls, floors } = declared(dug(), { wall }).building.envelope, buried = walls.filter(({ opaqueSolar }) => opaqueSolar.exposure === 'NOT_EXPOSED')
    // z = 1.078 m. dw = 2 × (1.83 + 0.17) = 4 m, below dt = 7.17 m (Formula 33):
    // 2 × 2 / (π × 1.078) × (1 + 0.5 × 4 / 5.078) × ln(1.078 / 4 + 1) = 0.393.
    expect(buried.map(({ name, area, uValue, bFactor }) => [name, area, uValue, bFactor])).toEqual([['ground-north', 20, 0.39, 1], ['ground-west', 8, 0.39, 1]]
      .map(([name, area, ...rest]) => [name, expect.closeTo(area, 9), ...rest]))
    expect(walls.find(({ id }) => id.endsWith('ground-north-0')).area).toBeCloseTo(10 * 0.5, 9)
    // B′ = 4.44 m, below dt + z / 2 = 7.709 m (Formula 30): 2 / (0.457 × 4.44 + 7.709) = 0.205.
    expect(floors[0]).toMatchObject({ uValue: 0.21, bFactor: 1 })
  })

  it('gives the three figures of a house with a wall wholly in the ground', async () => {
    await twice(dug({ sides: [{ sideId: 'ground-north', heightM: 2.5 }] }))
  }, 60_000)

  it('leaves the wall behind a garage to that garage', () => {
    const garage = { sideId: 'ground-north', startM: 0, widthM: 4, depthM: 5, heightM: 2.5, outerM2: 50 }
    const { earth, garage: { wallM2 } } = measureShape(dug({ sides: [{ sideId: 'ground-north', heightM: 2 }] }, { garage }))
    // The north goes from 10.70 m to 0: the garage hides 0.35 m to 4 m of it.
    expect(wallM2).toBeCloseTo(3.65 * 2.5, 9)
    expect(earth.wallM2).toBeCloseTo(6.35 * 2, 9)
  })

  it.each([
    ['a window below the soil', { sides: [{ sideId: 'ground-south', heightM: 1 }] }, 'begins below the soil'],
    ['soil above the ceiling', { sides: [{ sideId: 'ground-north', heightM: 3 }] }, 'up to the ceiling'],
    ['a side that does not exist', { sides: [{ sideId: 'nowhere', heightM: 1 }] }, 'Name each side'],
    ['an empty list', { sides: [] }, 'leave out the soil'],
    ['a floor without thickness', { floorThicknessM: 0 }, 'thickness of the floor']
  ])('refuses %s', (_, earth, message) => {
    expect(thrown(() => measureShape(dug(earth)))).toBeInstanceOf(HouseInputError)
    expect(() => measureShape(dug(earth))).toThrow(message)
  })

  it('refuses Cep when the wall in the ground has another Ue', async () => {
    const house = shaped(dug()), target = declareShape(house, climateOf(house))
    target.building.envelope.walls.at(-1).uValue = 0.1
    const { cep } = await simulate(compileDeclaration(target, climateOf(house)))
    expect(cep.status).not.toBe('computed')
    expect(JSON.stringify(cep)).toContain('A wall in the ground must have')
  })
})

describe('a study file', () => {
  it.each([['rooms over a garage', over()], ['soil against walls', dug()]])('gives the same Bbio once opened again: %s', { timeout: 60000 }, async (name, shape) => {
    const house = shaped(shape)
    house.site.altitude = 100
    const input = bioclimaticDeclaration(compileShape(house, climateOf(house))), { building, bbio } = input, { xml } = exportRsee(input)
    const { declaration: read, report } = importRsee(xml, { site: building.location,
      initial: { massC: bbio.initialization.fixed.mass, humidityKgPerKg: bbio.initialHumidity[0].humidity } })
    expect(report.unrecognised).toEqual([])
    const [before, after] = await Promise.all([input, read].map(item => simulate(compileBioclimatic(item, climateOf(house)), { indicators: ['bbio'] })))
    expect(after.bbio.value).toBeCloseTo(before.bbio.value, 9)
  })
})
