// AMB-147 to AMB-149: walls of several types in one shape, and inner walls that interrupt their insulation. The expected areas and
// losses are worked out by hand from the drawing in the comments.
import { describe, expect, it } from 'vitest'
import {
  bioclimaticDeclaration, compileBioclimatic, compileDeclaration, compileShape, declareShape, exampleHouse, exportRsee, HouseInputError, importRsee, measureShape,
  simulate, siteOf, teachingClimate
} from '../dist/index.js'

const wallM = 0.35, source = 'test'
const box = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([xM, yM]) => ({ xM, yM }))
const names = ['south', 'east', 'north', 'west']
const four = (prefix = '') => names.map(side => ({ id: prefix + side, beyond: 'OUTSIDE' }))
const junction = (psiValue, sf) => ({ psiValue, sfC: sf, sfE: sf, source })
const without = (value, ...keys) => Object.fromEntries(Object.entries(value).filter(([key]) => !keys.includes(key)))
const opening = (id, sideId, startM, widthM = 1.4, heightM = 1, sillM = 0.9) => ({ id, sideId, typeId: 'clear', startM, sillM, widthM, heightM })
const sum = values => values.reduce((total, value) => total + value, 0)
const near = value => expect.closeTo(value, 9)

const wallTypes = {
  old: { uValue: 0.8, colorClass: 'SOMBRE', source: 'old wall, wood fibre inside' },
  foam: { uValue: 0.4, colorClass: 'CLAIR', source: 'old wall, polyurethane inside' }
}
/** 10 × 8 m of rooms on one level. */
const single = (patch = {}) => ({
  outline: box(0, 0, 10.7, 8.7), sides: four(), rotationClockwiseDegrees: 0, wallThicknessM: wallM, source, roof: { kind: 'FLAT' },
  levels: [{ heightM: 2.5, habitableM2: 76, mainRooms: 4, openings: [opening('a', 'south', 5.35, 2)] }], ...patch
})
/** The same with rooms of the same size above. */
const double = (patch = {}) => single({ intermediateFloorM: 0.3, levels: [{ ...single().levels[0], mainRooms: 2 },
  { heightM: 2.4, habitableM2: 76, mainRooms: 2, openings: [opening('b', 'south', 2)] }], ...patch })
const typed = (shape, types) => ({ ...shape, sides: shape.sides.map(side => types[side.id] ? { ...side, wallTypeId: types[side.id] } : side) })

function shaped(shape, constructions = {}) {
  const house = exampleHouse('air-water'), { envelope } = house, glass = { uValue: 2.4, solarFactor: 0.6, lightFactor: 0.65, openShare: 0 }
  return { ...without(house, 'geometry', 'envelope', 'limits'), shape, envelope: {
    ...Object.fromEntries(['wall', 'roof', 'slab', 'windowTypes'].map(key => [key, envelope[key]])), wallTypes,
    ceiling: { uValue: 0.12, source }, attic: { aiuInsulation: 'INSULATED', aueInsulation: 'NON_INSULATED', uvUe: 3, source },
    lowerCeiling: { uValue: 0.15, source }, lowerAttic: { aiuInsulation: 'INSULATED', aueInsulation: 'NON_INSULATED', uvUe: 3, source },
    garage: { aueInsulation: 'NON_INSULATED', uvUe: 3, source }, garageCeiling: { uValue: 0.3, source },
    ...(shape.sunspace ? { sunspace: { walls: glass, roof: glass, floor: { uValue: 0.5, source }, source } } : {}),
    junctions: { wallRoof: junction(0.18, 0.005), wallFloor: junction(0.12, 0.003), outsideCorner: junction(0.08, 0.002), roofStep: junction(0.3, 0.006),
      insideCorner: junction(0.1, 0.004), lowerWallRoof: junction(0.16, 0.004), intermediateFloor: junction(0.2, 0.008), ridge: junction(0.05, 0.002),
      garageEdge: junction(0.15, 0.004), garageCeilingEdge: junction(0.25, 0.005), sunspaceEdge: junction(0.1, 0.003), partyWallStep: junction(0.1, 0.003),
      innerWall: junction(0.41, 0.012) },
    ...constructions } }
}
const climateOf = house => teachingClimate(siteOf(house))
const declared = (shape, constructions) => { const house = shaped(shape, constructions); return declareShape(house, climateOf(house)) }
const figures = async study => {
  const report = await simulate(study)
  return ['bbio', 'dh', 'cep'].map(key => report[key].value)
}
const figuresOf = shape => { const house = shaped(shape); return figures(compileShape(house, climateOf(house))) }
const wallsOf = (shape, constructions) => declared(shape, constructions).building.envelope.walls
const wall = exampleHouse('air-water').envelope.wall
/** Heat through walls and edges in W/K, without the reduction of an unheated space. */
const lossOf = ({ building: { envelope } }) => sum(envelope.walls.map(({ area, uValue }) => area * uValue)) +
  sum(envelope.linearThermalBridges.map(({ length, psiValue }) => length * psiValue))
/** Annexe IV §1.3.2, Table 1, note 2, with two figures. */
const inside = uValue => Number((1 / (1 / uValue + 0.09)).toPrecision(2))

describe('a side with a wall type', () => {
  it('is the same house as one with those walls written by hand', async () => {
    const target = declared(typed(single(), { north: 'old', west: 'foam' })), hand = declared(single())
    for (const item of hand.building.envelope.walls) {
      const type = wallTypes[{ north: 'old', west: 'foam' }[item.name]]
      if (type) { item.uValue = type.uValue; item.opaqueSolar.colorClass = type.colorClass }
    }
    expect(target.building).toEqual(hand.building)
    const climate = climateOf(shaped(single())), [ours, theirs] = [target, hand].map(item => compileDeclaration(item, climate))
    expect(await figures(ours)).toEqual(await figures(theirs))
    // 10 m of north and 8 m of west, 2.5 m high.
    expect(lossOf(target) - lossOf(declared(single()))).toBeCloseTo(25 * (0.8 - wall.uValue) + 20 * (0.4 - wall.uValue), 9)
  }, 60000)

  it('changes nothing when no side names one, and only the names in the measures', () => {
    const house = shaped(single())
    delete house.envelope.wallTypes
    expect(declared(single())).toEqual(declareShape(house, climateOf(house)))
    const { typedWalls, ...rest } = measureShape(typed(single(), { north: 'old' }))
    expect(rest).toEqual(measureShape(single()))
    expect(typedWalls).toHaveLength(4)
    expect(typedWalls[2]).toEqual({ wallTypeId: 'old', sideId: 'north', level: 0, grossM2: 25, netM2: 25, spans: [{ startM: 0, endM: near(10.7) }] })
  })

  it('has its own type on an upper floor with its own outline', () => {
    const sides = four('up-').map(side => side.id === 'up-east' ? { ...side, wallTypeId: 'foam' } : side)
    const shape = double({ lowerRoof: { kind: 'UNHEATED_ATTIC', outerM2: 40, wallsBehind: [{ sideId: 'up-east', areaM2: 6 }] } })
    Object.assign(shape.levels[1], { outline: box(0, 0, 6.7, 8.7), sides, habitableM2: 45, openings: [opening('b', 'up-south', 2)] })
    const east = wallsOf(shape).filter(({ name }) => name === 'up-east')
    // 8 m of 2.40 m, 6 m² of it behind the lower attic.
    expect(east.map(({ area, uValue }) => [area, uValue])).toEqual([[near(13.2), 0.4], [6, inside(0.4)]])
  })
})

describe('a type for a part of a side', () => {
  // The south from 0 to 10.70 m has rooms from 0.35 to 10.35 m. The window lies from 5.35 to 7.35 m.
  const extension = { sideId: 'south', wallTypeId: 'foam', startM: 6.35, widthM: 4.35 }

  it('divides the side and its window where the walls meet', () => {
    const { typedWalls, ...rest } = measureShape(single({ wallParts: [extension] })), south = typedWalls.filter(({ sideId }) => sideId === 'south')
    expect(rest).toEqual(measureShape(single()))
    expect(south).toEqual([
      { sideId: 'south', level: 0, grossM2: near(6 * 2.5), netM2: near(6 * 2.5 - 1), spans: [{ startM: 0, endM: 6.35 }] },
      { wallTypeId: 'foam', sideId: 'south', level: 0, grossM2: near(4 * 2.5), netM2: near(4 * 2.5 - 1), spans: [{ startM: 6.35, endM: near(10.7) }] }
    ])
    const target = declared(single({ wallParts: [extension] }))
    expect(target.building.envelope.walls.filter(({ name }) => name === 'south').map(({ area, uValue, opaqueSolar }) => [area, uValue, opaqueSolar.colorClass]))
      .toEqual([[near(14), wall.uValue, wall.colorClass], [near(9), 0.4, 'CLAIR']])
    expect(lossOf(target) - lossOf(declared(single()))).toBeCloseTo(9 * (0.4 - wall.uValue), 9)
  })

  it('adds nothing where the walls meet: a part of the same wall is the same house', async () => {
    const same = { wallTypes: { same: wall } }, shape = single({ wallParts: [{ ...extension, wallTypeId: 'same' }] })
    const house = shaped(shape, same), split = await figures(compileShape(house, climateOf(house))), whole = await figuresOf(single())
    split.forEach((value, i) => expect(Math.abs(value / whole[i] - 1)).toBeLessThan(1e-6))
  }, 60000)

  it('can lie on one level, beside another type of the whole side', () => {
    const shape = typed(double({ wallParts: [{ sideId: 'north', wallTypeId: 'foam', startM: 2, widthM: 3, level: 1 }] }), { north: 'old' })
    const north = measureShape(shape).typedWalls.filter(({ sideId }) => sideId === 'north')
    expect(north).toEqual([
      { wallTypeId: 'old', sideId: 'north', level: 0, grossM2: 25, netM2: 25, spans: [{ startM: 0, endM: near(10.7) }] },
      { wallTypeId: 'old', sideId: 'north', level: 1, grossM2: near(7 * 2.4), netM2: near(7 * 2.4), spans: [{ startM: 0, endM: 2 }, { startM: 5, endM: near(10.7) }] },
      { wallTypeId: 'foam', sideId: 'north', level: 1, grossM2: near(3 * 2.4), netM2: near(3 * 2.4), spans: [{ startM: 2, endM: 5 }] }
    ])
    const every = double({ wallParts: [{ sideId: 'north', wallTypeId: 'foam', startM: 2, widthM: 3 }] })
    expect(measureShape(every).typedWalls.filter(({ wallTypeId }) => wallTypeId).map(({ level, grossM2 }) => [level, grossM2])).toEqual([[0, near(7.5)], [1, near(7.2)]])
  })

  it('takes its share of a gable', () => {
    const shape = double({ roof: { kind: 'HEATED_GABLE', pitchDegrees: 45, ridgeAlong: 'x' }, wallParts: [{ sideId: 'east', wallTypeId: 'old', startM: 0, widthM: 2.35, level: 1 }] })
    Object.assign(shape.levels[1], { heightM: 1, habitableM2: 50, openings: [] })
    // The first 2 m of 8 under a slope of 45°: 2 × 1 m of wall and a triangle of 2 × 2 / 2.
    const [part, rest] = measureShape(shape).typedWalls.filter(({ sideId, level }) => sideId === 'east' && level === 1)
    expect(part).toMatchObject({ wallTypeId: 'old', grossM2: near(2 + 2) })
    expect(rest.grossM2).toBeCloseTo(8 + 8 * 4 / 2 - 4, 9)
  })

  it('keeps the whole interior face beside an inside corner', () => {
    const shape = single({ outline: [[0, 0], [10.7, 0], [10.7, 5.7], [5.7, 5.7], [5.7, 9.7], [0, 9.7]].map(([xM, yM]) => ({ xM, yM })),
      sides: ['south', 'east', 'court-north', 'court-east', 'north', 'west'].map(id => ({ id, beyond: 'OUTSIDE' })),
      wallParts: [{ sideId: 'court-north', wallTypeId: 'old', startM: 2, widthM: 3 }] })
    shape.levels[0].habitableM2 = 60
    const { walls, typedWalls } = measureShape(shape), parts = typedWalls.filter(({ sideId }) => sideId === 'court-north')
    // From the inside of the east wall at 0.35 m to where the old wall begins at 2 m.
    expect(parts[0].grossM2).toBeCloseTo(1.65 * 2.5, 9)
    expect(sum(parts.map(({ grossM2 }) => grossM2))).toBeCloseTo(walls.find(({ sideId }) => sideId === 'court-north').grossM2, 9)
  })

  it('has no loss behind a joined house', () => {
    const shape = single({ wallParts: [{ sideId: 'north', wallTypeId: 'old', startM: 0, widthM: 4 }] })
    shape.sides[2] = { id: 'north', beyond: 'HEATED_NEIGHBOUR', neighbour: { startM: 3, widthM: 10, depthM: 5, heightM: 3 } }
    // The neighbour begins at 3 m. The old wall between 0.35 and 3 m stands outdoors.
    expect(measureShape(shape).typedWalls.filter(({ sideId }) => sideId === 'north')).toMatchObject([{ wallTypeId: 'old', grossM2: near(2.65 * 2.5) }])
  })

  it('may be all window', () => {
    const shape = single({ wallParts: [{ sideId: 'south', wallTypeId: 'foam', startM: 5.35, widthM: 2 }] })
    Object.assign(shape.levels[0].openings[0], { sillM: 0, heightM: 2.5 })
    expect(wallsOf(shape).filter(({ name }) => name === 'south').map(({ area }) => area)).toEqual([near(8 * 2.5)])
  })
})

describe('what stands behind a typed wall', () => {
  it('takes the resistance of its own wall in the ground', () => {
    const earth = { floorThicknessM: 0.3, sides: [{ sideId: 'north', heightM: 2 }, { sideId: 'west', heightM: 1 }] }
    const shape = typed(single({ earth, wallParts: [{ sideId: 'north', wallTypeId: 'foam', startM: 0, widthM: 4.35 }] }), { west: 'foam' })
    const buried = wallsOf(shape, { wall: { ...wall, uValue: 0.5 } }).filter(({ id }) => id.endsWith('in-ground'))
    // z = (10 × 2 + 8 × 1) / 36 + 0.3 = 1.078 m (Annexe IV Formulas 32 and 33).
    // U 0.5: dw = 2 × (1.83 + 0.17) = 4 m, 2 × 2 / (π z) × (1 + 0.5 × 4 / (4 + z)) × ln(z / 4 + 1) = 0.393.
    // U 0.4: dw = 2 × (2.33 + 0.17) = 5 m, 2 × 2 / (π z) × (1 + 0.5 × 5 / (5 + z)) × ln(z / 5 + 1) = 0.325.
    expect(buried.map(({ name, area, uValue }) => [name, area, uValue])).toEqual([['north', near(4 * 2), 0.33], ['north', near(6 * 2), 0.39], ['west', near(8), 0.33]])
    expect(() => declared(shape, { wallTypes: { ...wallTypes, foam: { ...wallTypes.foam, uValue: 6 } } })).toThrow('envelope.wallTypes.foam.uValue')
  })

  it('shares one garage between its types, by area', () => {
    // The north from 0: 4 m of garage before the first part, up to 4.35 m, and 2 m before the rest.
    const garage = { sideId: 'north', startM: 0, widthM: 6.35, depthM: 5, heightM: 2.5, outerM2: 60 }
    const shape = single({ garage, wallParts: [{ sideId: 'north', wallTypeId: 'old', startM: 0, widthM: 4.35 }] })
    const target = declared(shape, { wall: { ...wall, uValue: 0.2 } }), behind = target.building.envelope.walls.filter(({ bufferSpaceId }) => bufferSpaceId)
    expect(behind.map(({ area, uValue }) => [area, uValue])).toEqual([[near(10), inside(0.8)], [near(5), 0.2]])
    // (10 × 0.8 + 5 × 0.2) / 15 = 0.6 is above 0.5, and (10 × 0.6 + 5 × 0.2) / 15 = 0.467 is not.
    const tableOf = ({ cep }) => cep.thermalInputRoute.nonSolarizedSpaces[0].table
    expect(tableOf(target)).toMatchObject({ aiuInsulation: 'NON_INSULATED', ratioSource: { aiuArea: near(15), aueArea: 60 } })
    expect(tableOf(declared(shape, { wall: { ...wall, uValue: 0.2 }, wallTypes: { old: { ...wallTypes.old, uValue: 0.6 } } })).aiuInsulation).toBe('INSULATED')
    // Outdoors 4 m are left, all of them of the ordinary wall.
    expect(target.building.envelope.walls.filter(({ name, bufferSpaceId }) => name === 'north' && !bufferSpaceId).map(({ area }) => area)).toEqual([near(10)])
  })

  it('asks for each type what a lower attic hides', () => {
    const shape = double({ lowerRoof: { kind: 'UNHEATED_ATTIC', outerM2: 40, wallsBehind: [{ sideId: 'up-east', areaM2: 2 }, { sideId: 'up-east', areaM2: 3, wallTypeId: 'old' }] },
      wallParts: [{ sideId: 'up-east', wallTypeId: 'old', startM: 0, widthM: 4.35 }] })
    Object.assign(shape.levels[1], { outline: box(0, 0, 6.7, 8.7), sides: four('up-'), habitableM2: 45, openings: [opening('b', 'up-south', 2)] })
    const east = wallsOf(shape).filter(({ name }) => name === 'up-east')
    expect(east.map(({ area, uValue }) => [area, uValue])).toEqual([[near(4 * 2.4 - 3), 0.8], [near(4 * 2.4 - 2), wall.uValue], [2, inside(wall.uValue)], [3, inside(0.8)]])
    const hides = wallsBehind => () => measureShape({ ...shape, lowerRoof: { ...shape.lowerRoof, wallsBehind } })
    expect(hides([{ sideId: 'up-east', areaM2: 2 }])).toThrow('of type old')
    expect(hides([{ sideId: 'up-east', areaM2: 2, wallTypeId: 'foam' }])).toThrow('wallsBehind[0].wallTypeId')
    expect(hides([{ sideId: 'up-east', areaM2: 10, wallTypeId: 'old' }])).toThrow('9.60')
  })

  it('gives each type behind a sunspace its own U and colour', () => {
    // From 4 to 9 m, with 2.35 m of the ordinary wall and 2.65 m of the other. The window behind it lies over both.
    const shape = single({ sunspace: { sideId: 'south', startM: 4, widthM: 5, depthM: 3, heightM: 2.4, roofPitchDegrees: 0 },
      wallParts: [{ sideId: 'south', wallTypeId: 'old', startM: 6.35, widthM: 4.35 }] })
    const { building } = declared(shape), behind = building.envelope.walls.filter(({ id }) => id.endsWith('sunspace'))
    expect(behind.map(({ area, uValue }) => [area, uValue])).toEqual([[near(2.35 * 2.4 - 1), inside(wall.uValue)], [near(2.65 * 2.4 - 1), inside(0.8)]])
    expect(sum(behind.map(({ area }) => area))).toBeCloseTo(measureShape(shape).sunspace.wallM2, 9)
    expect(building.solarizedBuffers[0].interfaceIds).toEqual([...behind.map(({ id }) => id), building.envelope.windows[0].id])
    // Table 66: the absorption of SOMBRE is 0.8 and of CLAIR 0.4. The factor is proportional to it.
    const pale = declared(shape, { wallTypes: { old: { ...wallTypes.old, colorClass: 'CLAIR' } } }).building.envelope.walls.filter(({ id }) => id.endsWith('sunspace'))
    expect(behind[1].declaredEffectiveBoundary.sfC / pale[1].declaredEffectiveBoundary.sfC).toBeCloseTo(2, 9)
    expect(behind[0].declaredEffectiveBoundary).toEqual(pale[0].declaredEffectiveBoundary)
  })

  it('gives all three figures with a garage, rooms over it, soil and a sunspace', async () => {
    const shape = double({ earth: { floorThicknessM: 0.3, sides: [{ sideId: 'north', heightM: 1 }] },
      garage: { sideId: 'east', startM: 0, widthM: 8.7, depthM: 4, heightM: 2.8, outerM2: 45 },
      sunspace: { sideId: 'south', startM: 4, widthM: 5, depthM: 3, heightM: 2.4, roofPitchDegrees: 5 },
      innerWalls: [{ sideId: 'north', level: 0, lengthM: 2.5 }],
      wallParts: ['south', 'east', 'north'].map(sideId => ({ sideId, wallTypeId: 'old', startM: 3, widthM: 4, level: 0 })) })
    Object.assign(shape.levels[1], { outline: box(0, 0, 14.7, 8.7), sides: four('up-'), habitableM2: 90, openings: [opening('b', 'up-south', 2)] })
    const old = await figuresOf(shape), better = { ...shape, wallParts: shape.wallParts.map(part => ({ ...part, wallTypeId: 'foam' })) }
    for (const value of old) expect(value).toBeGreaterThan(0)
    expect((await figuresOf(better))[0]).toBeLessThan(old[0])
  }, 60000)
})

describe('an inner wall that meets the outer wall', () => {
  const innerWalls = [{ sideId: 'north', level: 0, lengthM: 2.5 }, { sideId: 'north', level: 1, lengthM: 4.8 }]

  it('adds ψ·L to the losses, and nothing to the area of the walls', async () => {
    const { innerWallsM, ...rest } = measureShape(double({ innerWalls }))
    expect(innerWallsM).toBeCloseTo(7.3, 9)
    expect(rest).toEqual(measureShape(double()))
    const bare = declared(double()), target = declared(double({ innerWalls })), { linearThermalBridges: edges } = target.building.envelope
    expect(target.building.envelope.walls).toEqual(bare.building.envelope.walls)
    expect(lossOf(target) - lossOf(bare)).toBeCloseTo(0.41 * 7.3, 9)
    // The junction with the floor between the levels keeps its own place and length.
    expect(edges.at(-1)).toMatchObject({ psiValue: 0.2, length: near(36) })
    expect(edges.at(-2)).toMatchObject({ psiValue: 0.41, length: near(7.3), bFactor: 1 })
    // The same house with that edge written by hand.
    bare.building.envelope.linearThermalBridges.splice(-1, 0, edges.at(-2))
    expect(target.building).toEqual(bare.building)
    const [plain] = await figuresOf(double()), [edged] = await figuresOf(double({ innerWalls }))
    expect(edged).toBeGreaterThan(plain)
  }, 60000)

  it('needs its ψ, and is refused on a party wall', () => {
    const { junctions } = shaped(double()).envelope
    expect(() => declared(double({ innerWalls }), { junctions: without(junctions, 'innerWall') })).toThrow('envelope.junctions.innerWall')
    const shape = double({ innerWalls })
    shape.sides[2] = { id: 'north', beyond: 'HEATED_NEIGHBOUR' }
    expect(() => measureShape(shape)).toThrow('shape.innerWalls[0].sideId')
  })
})

describe('what is refused', () => {
  const part = patch => single({ wallParts: [{ sideId: 'north', wallTypeId: 'old', startM: 1, widthM: 4, ...patch }] })
  const inner = patch => double({ innerWalls: [{ sideId: 'north', level: 0, lengthM: 2.5, ...patch }] })
  const first = 'shape.wallParts[0]'
  it.each([
    ['a part past the end of its side', part({ widthM: 9.8 }), first + '.widthM'],
    ['a part before its side', part({ startM: -0.1 }), first + '.startM'],
    ['a part without width', part({ widthM: 0 }), first + '.widthM'],
    ['a part inside the thickness of the corner', part({ startM: 0, widthM: 0.3 }), first],
    ['a part of an unknown side', part({ sideId: 'nowhere' }), first + '.sideId'],
    ['a part of a level that is not there', part({ level: 1 }), first + '.level'],
    ['a part with an empty type', part({ wallTypeId: '' }), first + '.wallTypeId'],
    ['an unknown field', part({ heightM: 2 }), first + '.heightM'],
    ['two parts in one place', single({ wallParts: [...part().wallParts, { sideId: 'north', wallTypeId: 'foam', startM: 4.9, widthM: 1 }] }), 'shape.wallParts[1]'],
    ['a part of one level over a part of both', double({ wallParts: [...part().wallParts, { ...part().wallParts[0], level: 1 }] }), 'shape.wallParts[1]'],
    ['an inner wall without length', inner({ lengthM: 0 }), 'shape.innerWalls[0].lengthM'],
    ['an inner wall on an unknown side', inner({ sideId: 'nowhere' }), 'shape.innerWalls[0].sideId'],
    ['an inner wall without a level', { ...inner(), innerWalls: [without(inner().innerWalls[0], 'level')] }, 'shape.innerWalls[0].level'],
    ['two lengths for one side and level', double({ innerWalls: [0, 1].map(() => inner().innerWalls[0]) }), 'shape.innerWalls[1]']
  ])('%s', (_, shape, path) => {
    let error
    try { measureShape(shape) } catch (caught) { error = caught }
    expect(error).toBeInstanceOf(HouseInputError)
    expect(error.issues[0].path).toBe(path)
  })

  it('accepts parts that touch, and the same place on two levels', () => {
    const place = { sideId: 'north', startM: 1, widthM: 4 }
    expect(() => measureShape(double({ wallParts: [{ ...place, wallTypeId: 'old', level: 0 }, { ...place, wallTypeId: 'foam', level: 1 }, { ...place, startM: 5, wallTypeId: 'foam', level: 0 }] })))
      .not.toThrow()
  })

  it('a type that is not declared or is not complete', () => {
    expect(() => declared(typed(single(), { north: 'stone' }))).toThrow('shape.sides[2].wallTypeId')
    expect(() => declared(typed(single(), { north: 'toString' }))).toThrow('shape.sides[2].wallTypeId')
    expect(() => declared(part({ wallTypeId: 'stone' }))).toThrow('shape.wallParts[0].wallTypeId')
    expect(() => measureShape(typed(single(), { north: 5 }))).toThrow('shape.sides[2].wallTypeId')
    for (const [field, value] of [['uValue', 0], ['colorClass', 'RED'], ['source', ''], ['thicknessM', 0.5]]) {
      expect(() => declared(single(), { wallTypes: { old: { ...wallTypes.old, [field]: value } } })).toThrow('envelope.wallTypes.old.' + field)
    }
  })
})

it('gives the same Bbio once written to a study file and opened again', async () => {
  const house = shaped(single({ wallParts: [{ sideId: 'north', wallTypeId: 'old', startM: 1, widthM: 4 }], innerWalls: [{ sideId: 'west', level: 0, lengthM: 2.5 }] }))
  house.site.altitude = 100
  const input = bioclimaticDeclaration(compileShape(house, climateOf(house))), { building, bbio } = input
  const { declaration: read, report } = importRsee(exportRsee(input).xml, { site: building.location,
    initial: { massC: bbio.initialization.fixed.mass, humidityKgPerKg: bbio.initialHumidity[0].humidity } })
  expect(report.unrecognised).toEqual([])
  const [before, after] = await Promise.all([input, read].map(item => simulate(compileBioclimatic(item, climateOf(house)), { indicators: ['bbio'] })))
  expect(after.bbio.value).toBeCloseTo(before.bbio.value, 9)
}, 60000)
