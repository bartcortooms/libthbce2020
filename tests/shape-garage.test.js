import { describe, expect, it } from 'vitest'
import {
  compileDeclaration, compileShape, declaration, declareShape, exampleHouse, HouseInputError, measureShape, simulate, siteOf, teachingClimate
} from '../dist/index.js'

const wallM = 0.35, source = 'test', radians = Math.PI / 180
const corners = points => points.map(([xM, yM]) => ({ xM, yM }))
const sides = ids => ids.map(id => ({ id, beyond: 'OUTSIDE' }))
const junction = (psiValue, sf) => ({ psiValue, sfC: sf, sfE: sf, source })
const without = (value, ...keys) => Object.fromEntries(Object.entries(value).filter(([key]) => !keys.includes(key)))
const opening = (id, sideId, startM = 1) => ({ id, sideId, typeId: 'clear', startM, sillM: 0.5, widthM: 1.4, heightM: 1 })

/** 10 × 8 m inside, with a garage of 3.50 m by 6 m against the east side, 2.30 m high. */
const beside = (garage = {}, patch = {}) => ({
  outline: corners([[0, 0], [10.7, 0], [10.7, 8.7], [0, 8.7]]), sides: sides(['south', 'east', 'north', 'west']),
  rotationClockwiseDegrees: 0, wallThicknessM: wallM, source, roof: { kind: 'FLAT' },
  levels: [{ heightM: 2.5, habitableM2: 76, mainRooms: 4, openings: [opening('a', 'south', 8), opening('b', 'east', 6)] }],
  // Three walls and a flat roof.
  garage: { sideId: 'east', startM: 1, widthM: 3.5, depthM: 6, heightM: 2.3, outerM2: 15.5 * 2.3 + 21, ...garage }, ...patch
})
/** Two storeys on an L, with the garage in its hollow corner of 5 × 4 m. */
const hollow = () => beside({ sideId: 'inner-north', startM: 0, widthM: 5, depthM: 4, heightM: 2.6, outerM2: 9 * 2.5 + 20 }, {
  outline: corners([[0, 0], [10.7, 0], [10.7, 5.7], [5.7, 5.7], [5.7, 9.7], [0, 9.7]]),
  sides: sides(['south', 'east', 'inner-north', 'inner-east', 'north', 'west']), intermediateFloorM: 0.3,
  levels: [{ heightM: 2.5, habitableM2: 62, mainRooms: 2, openings: [opening('a', 'south')] },
    { heightM: 2.4, habitableM2: 60, mainRooms: 2, openings: [opening('b', 'south')] }]
})
function shaped(shape, garage = {}) {
  const house = exampleHouse('air-water'), { envelope } = house
  return { ...without(house, 'geometry', 'envelope', 'limits'), shape, envelope: {
    ...Object.fromEntries(['wall', 'roof', 'slab', 'windowTypes'].map(key => [key, envelope[key]])),
    garage: { aueInsulation: 'NON_INSULATED', uvUe: 3, source, ...garage },
    junctions: { wallRoof: junction(0.18, 0.005), wallFloor: junction(0.12, 0.003), outsideCorner: junction(0.08, 0.002), insideCorner: junction(0.1, 0.004),
      intermediateFloor: junction(0.2, 0.008), garageEdge: junction(0.15, 0.004) } } }
}
const climateOf = house => teachingClimate(siteOf(house))
const declared = (shape, garage) => {
  const house = shaped(shape, garage)
  return declareShape(house, climateOf(house))
}
const behind = target => target.building.envelope.walls.filter(({ bufferSpaceId }) => bufferSpaceId)

describe('a wall against an unheated garage', () => {
  it('takes the wall behind the garage out of the outdoor wall', () => {
    const surfaces = measureShape(beside())
    // 3.50 m of wall over 2.30 m, with two upright edges and one along the roof.
    expect(surfaces.garage.wallM2).toBeCloseTo(8.05, 9)
    expect(surfaces.garage.edgeM).toBeCloseTo(2 * 2.3 + 3.5, 9)
    expect(without(surfaces, 'garage')).toEqual(measureShape(without(beside(), 'garage')))
    const { walls, linearThermalBridges } = declared(beside()).building.envelope
    expect(walls.find(({ id }) => id.endsWith('east-0')).area).toBeCloseTo(8 * 2.5 - 1.4 - 8.05, 9)
    expect(walls.reduce((total, { area }) => total + area, 0)).toBeCloseTo(36 * 2.5 - 2.8, 9)
    expect(linearThermalBridges.reduce((total, { psiValue, length }) => total + psiValue * length, 0))
      .toBeCloseTo(36 * (0.18 + 0.12) + 10 * 0.08 + 8.1 * 0.15, 9)
  })

  it.each([
    // 8.05 m² behind 56.65 m²: a ratio of 0.14, the first row. Tables 2 and 5, Uv,ue = 3 and 0.
    ['NON_INSULATED', 3, 1], ['NON_INSULATED', 0, 0.95], ['INSULATED', 3, 0.95], ['INSULATED', 0, 0.8]
  ])('reads b for a garage that is %s with Uv,ue = %s', (aueInsulation, uvUe, b) => {
    const [wall, ...others] = behind(declared(beside(), { aueInsulation, uvUe }))
    expect(others).toEqual([])
    expect(wall).toMatchObject({ uValue: 0.23, orientation: 'E', declaredEffectiveBoundary: { bTherm: b, bSolar: 0, bVoute: 0 } })
    expect(wall.opaqueSolar).toBeUndefined()
  })

  it('reads the table of walls without insulation above 0.5 W/(m²·K)', () => {
    const house = shaped(beside())
    house.envelope.wall = { ...house.envelope.wall, uValue: 1 }
    const [wall] = behind(declareShape(house, climateOf(house)))
    // Table 3, first row, Uv,ue = 3. And 1 / (1 + 0.13 - 0.04) = 0.917.
    expect(wall).toMatchObject({ uValue: 0.92, declaredEffectiveBoundary: { bTherm: 0.9 } })
  })

  it('stands before two walls in the hollow corner of an L', async () => {
    const surfaces = measureShape(hollow()), target = declared(hollow(), { aueInsulation: 'INSULATED' })
    // Both walls whole, 5 and 4 m inside, up to the ceiling at 2.50 m. The garage ends at corners, and its roof at the floor band.
    expect(surfaces.garage.wallM2).toBeCloseTo(9 * 2.5, 9)
    expect(surfaces.garage.edgeM).toBe(0)
    const walls = behind(target)
    expect(walls.map(({ name, orientation }) => [name, orientation])).toEqual([['inner-north', 'N'], ['inner-east', 'E']])
    expect(walls.map(({ area }) => area)).toEqual([expect.closeTo(12.5, 9), expect.closeTo(10, 9)])
    // 22.5 / 42.5 = 0.53: third row of Table 5, Uv,ue = 3. One b for the space.
    expect(walls.map(wall => wall.declaredEffectiveBoundary.bTherm)).toEqual([0.8, 0.8])
    // Nothing is left outdoors of these two walls on the ground floor. The floor above keeps them.
    expect(target.building.envelope.walls.filter(({ id }) => /inner-(north|east)-[01]$/.test(id)).map(({ id }) => id.at(-1))).toEqual(['1', '1'])
    const house = shaped(hollow()), climate = climateOf(house), study = compileShape(house, climate)
    expect(declaration(study)).toEqual(JSON.parse(JSON.stringify(declareShape(house, climate))))
    const report = await simulate(study)
    for (const key of ['bbio', 'dh', 'cep']) expect(report[key].value).toBeGreaterThan(0)
  })

  it('shades the windows that look past it, up to its own height', () => {
    // The garage stands on the east side from 4 m in front of the house to 2 m along it.
    const shape = beside({ startM: -4, widthM: 6, depthM: 3.5, heightM: 2.5 })
    expect(measureShape(shape).garage.wallM2).toBeCloseTo((2 - wallM) * 2.5, 9)
    const [south, east] = declared(shape).building.envelope.windows, [{ horizon }] = south.baySolar.azimuthalMasks
    // The middle of the window is 2 m from the garage and 1.50 m below its top. At 45° to the east that is 2.83 m away.
    expect(horizon[13]).toBeCloseTo(Math.atan(1.5 / Math.hypot(2, 2)) / radians, 9)
    // At 15° the sun passes in front of the garage, and to the west there is none.
    expect(horizon[16]).toBe(0)
    expect(horizon.slice(16)).toEqual(new Array(20).fill(0))
    // The east window is beside it, on the other side.
    expect(east.baySolar.azimuthalMasks[0].horizon.findIndex(angle => angle > 0)).toBeGreaterThan(17)
  })

  it('refuses a wall that does not have the b of its garage', async () => {
    const house = shaped(beside()), climate = climateOf(house), target = declareShape(house, climate)
    behind(target)[0].declaredEffectiveBoundary.bTherm = 0.5
    const report = await simulate(compileDeclaration(target, climate), { indicators: ['cep'] })
    expect(report.cep.value).toBeUndefined()
    expect(JSON.stringify(report.cep)).toContain('A wall behind a garage receives')
  })

  it.each([
    ['a window behind the garage', { startM: 4 }, 'Opening b lies behind'],
    ['a garage in the house', { sideId: 'inner-north', startM: 1 }, 'Name a side'],
    ['a garage past the end of its side', { startM: 9 }, 'does not touch'],
    ['a garage without a height', { heightM: 0 }, 'positive value'],
    ['a garage without its outer area', { outerM2: 0 }, 'positive value'],
    ['an unknown field', { doors: 1 }, 'doors']
  ])('refuses %s', (_, garage, words) => {
    expect(() => measureShape(beside(garage))).toThrow(HouseInputError)
    expect(() => measureShape(beside(garage))).toThrow(words)
  })

  it('refuses a garage beside a neighbour, in the house or along the upper floor', () => {
    const joined = beside(), inside = hollow(), high = hollow()
    joined.sides[1].beyond = 'HEATED_NEIGHBOUR'
    joined.levels[0].openings.pop()
    inside.garage.widthM = 6
    high.garage.heightM = 3
    expect(() => measureShape(joined)).toThrow('party wall')
    expect(() => measureShape(inside)).toThrow('stand in the house')
    expect(() => measureShape(high)).toThrow('along the upper floor')
  })

  it('asks for the garage and for its edge on the wall', () => {
    const house = shaped(beside()), { envelope } = house
    expect(() => declareShape({ ...house, envelope: without(envelope, 'garage') }, climateOf(house))).toThrow('envelope.garage')
    expect(() => declareShape({ ...house, envelope: { ...envelope, junctions: without(envelope.junctions, 'garageEdge') } }, climateOf(house))).toThrow('garageEdge')
  })
})
