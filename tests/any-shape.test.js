import { describe, expect, it } from 'vitest'
import {
  compile, compileShape, declaration, declareShape, exampleDrawing, exampleHouse, HouseInputError, measureShape,
  simulate, siteOf, teachingClimate
} from '../dist/index.js'

const wallM = 0.35
const names = ['south', 'east', 'north', 'west']
const sides = (ids, patch = {}) => ids.map(id => ({ id, beyond: 'OUTSIDE', ...patch[id] }))
/** Exterior corners around an interior of these dimensions. */
const rectangle = (width, depth) => [[0, 0], [1, 0], [1, 1], [0, 1]]
  .map(([x, y]) => ({ xM: x * (width + 2 * wallM), yM: y * (depth + 2 * wallM) }))
const opening = (id, sideId, typeId, areaM2, heightM = 1.25, startM = 1, sillM = 0.5) =>
  ({ id, sideId, typeId, startM, sillM, widthM: areaM2 / heightM, heightM })
const junction = (psiValue, sf, source) => ({ psiValue, sfC: sf, sfE: sf, source })
const junctions = {
  wallRoof: junction(0.18, 0.005, 'roof edge'), wallFloor: junction(0.12, 0.003, 'slab edge'), outsideCorner: junction(0.08, 0.002, 'corner'),
  insideCorner: junction(0.1, 0.004, 'inside corner'), intermediateFloor: junction(0.2, 0.008, 'floor edge'), ridge: junction(0.05, 0.002, 'ridge')
}
const without = (value, ...keys) => Object.fromEntries(Object.entries(value).filter(([key]) => !keys.includes(key)))
const pitch = 40 * Math.PI / 180

/** The same constructions and equipment as a compact house, in another shape. */
function shaped(house, shape) {
  const { envelope } = house
  return { ...without(house, 'geometry'), shape, envelope: {
    wall: envelope.wall, roof: envelope.roof, slab: envelope.slab, windowTypes: envelope.windowTypes, junctions,
    ceiling: { uValue: 0.11, source: 'ceiling' },
    attic: { aiuInsulation: 'INSULATED', aueInsulation: 'NON_INSULATED', uvUe: 3, source: 'attic' }
  } }
}
const box = (width, depth, patch = {}) => ({
  outline: rectangle(width, depth), rotationClockwiseDegrees: 0, wallThicknessM: wallM, sides: sides(names),
  levels: [{ heightM: 2.5, habitableM2: 76, mainRooms: 4, openings: [
    opening('living', 'south', 'clear', 6, 2), opening('left', 'west', 'clear', 2.5), opening('right', 'east', 'clear', 2.5), opening('back', 'north', 'clear', 2)
  ] }],
  roof: { kind: 'FLAT' }, source: 'test', ...patch
})
const levels = (upperHeightM, upperM2, last) => [
  { heightM: 2.5, habitableM2: 45, mainRooms: 2, openings: [
    opening('a', 'south', 'clear', 8, 2), opening('b', 'west', 'clear', 3), opening('c', 'east', 'clear', 3), opening('d', 'north', 'clear', 2)] },
  { heightM: upperHeightM, habitableM2: upperM2, mainRooms: 2, openings: [last] }
]
/** A compact house of two storeys on 8 × 6 m, written by hand. */
function storeyed(system, roof) {
  const house = exampleHouse(system), geometry = without(house.geometry, 'heightM', 'shabM2', 'mainRooms')
  const { envelope } = house, slope = envelope.roof, rise = 3 * Math.tan(pitch), gable = roof === 'gable'
  Object.assign(geometry, { widthM: 8, depthM: 6, storeys: 2, intermediateFloor: { thicknessM: 0.3 } }, gable
    ? { kind: 'OCCUPIED_GABLE', ridgeAxis: 'EAST_WEST', ground: { interiorHeightM: 2.5, shabM2: 45, mainRooms: 2, source: 'ground' },
      upper: { eavesHeightM: 1.2, ridgeHeightM: 1.2 + rise, shabM2: 30, mainRooms: 2, source: 'upper' } }
    : { shabM2: 90, mainRooms: 4, levels: [{ interiorHeightM: 2.5 }, { interiorHeightM: 2.4 }] })
  if (gable) Object.assign(envelope, { roofBoundary: { kind: 'OCCUPIED_GABLE' }, roof: { slopes: [slope, slope] } })
  if (roof === 'attic') {
    delete envelope.roof
    Object.assign(envelope, { roofBoundary: { kind: 'LOST_ATTIC' }, ceiling: { uValue: 0.11, source: 'ceiling' },
      attic: { id: 'unheated-attic', source: 'attic', method: 'DEFAULT_TABLE', solarized: false, dhwHeatRejection: 0, selector: {
        aiuInsulation: 'INSULATED', aueInsulation: 'NON_INSULATED', uvSource: { kind: 'EXPLICIT_UV', uvUe: 3 },
        ratioSource: { kind: 'ATTRIBUTABLE_AREAS', aiuArea: 48, aueArea: 48 / Math.cos(pitch) + 2 * 9 * Math.tan(pitch) } } } })
  }
  envelope.windows = [['SOUTH', 8], ['WEST', 3], ['EAST', 3], ['NORTH', 2], [gable ? 'EAST' : 'SOUTH', 2]]
    .map(([facade, areaM2]) => ({ facade, areaM2, typeId: 'clear' }))
  envelope.bridges = [
    { ...junctions.wallRoof, lengthM: gable ? 16 + 4 * Math.hypot(3, rise) : 28 }, { ...junctions.wallFloor, lengthM: 28 },
    { ...junctions.outsideCorner, lengthM: gable ? 14.8 : 19.6 }, ...(gable ? [{ ...junctions.ridge, lengthM: 8 }] : [])
  ]
  envelope.intermediateFloorJunction = junctions.intermediateFloor
  return { ...house, geometry, inertia: { ...house.inertia, levelBasis: 'WORST_LEVEL' } }
}
const figures = async study => {
  const report = await simulate(study)
  return ['bbio', 'dh', 'cep'].map(key => report[key].value ?? JSON.stringify(report[key]))
}
async function agree(house, shape, plain = house) {
  const climate = teachingClimate(siteOf(house))
  const [compact, described] = [await figures(compile(house, climate)), await figures(compileShape(shaped(plain, shape), climate))]
  // Two sums of the same areas in another order differ in the last bit. A year of control thresholds can carry that to 1e-5.
  for (const [i, value] of compact.entries()) expect(Math.abs(described[i] / value - 1)).toBeLessThan(1e-5)
}

/** 10 × 5 m with a wing of 5 × 4 m to the north: 70 m² inside and 38 m of walls. */
const plan = (patch = {}, extra = {}) => ({
  outline: [[0, 0], [10.7, 0], [10.7, 5.7], [5.7, 5.7], [5.7, 9.7], [0, 9.7]].map(([xM, yM]) => ({ xM, yM })),
  rotationClockwiseDegrees: 0, wallThicknessM: wallM, sides: sides(['south', 'east', 'inner-north', 'inner-east', 'north', 'west'], patch),
  levels: [
    { heightM: 2.5, habitableM2: 62, mainRooms: 2, openings: [opening('a', 'south', 'clear', 6, 2), opening('b', 'east', 'clear', 2)] },
    { heightM: 2.4, habitableM2: 60, mainRooms: 2, openings: [opening('c', 'south', 'clear', 4), opening('d', 'west', 'clear', 2)] }
  ],
  intermediateFloorM: 0.3, roof: { kind: 'FLAT' }, source: 'test', ...extra
})

describe('house of any shape', () => {
  // One with a circuit, one with air through ducts and one with a stove in one room: the shape knows no other equipment.
  it.each(['air-water', 'double-flow', 'pellet'])('gives the three figures of the compact rectangle with %s', async system => {
    const house = exampleHouse(system)
    house.envelope.bridges = [{ ...junctions.wallRoof, lengthM: 36 }, { ...junctions.wallFloor, lengthM: 36 }, { ...junctions.outsideCorner, lengthM: 10 }]
    await agree(house, box(10, 8))
  })

  it.each([
    ['flat', { roof: { kind: 'FLAT' } }],
    ['attic', { roof: { kind: 'UNHEATED_ATTIC', pitchDegrees: 40 } }],
    ['gable', { roof: { kind: 'HEATED_GABLE', pitchDegrees: 40, ridgeAlong: 'x' },
      levels: levels(1.2, 30, opening('e', 'east', 'clear', 2, 1.25, 2.5, 0.9)) }]
  ])('gives the three figures of the compact house of two storeys: %s', async (roof, patch) => {
    const shape = box(8, 6, { intermediateFloorM: 0.3, levels: levels(2.4, 45, opening('e', 'south', 'clear', 2)), ...patch })
    await agree(storeyed('air-water', roof), shape, exampleHouse('air-water'))
  })

  it('gives the figures of the drawn L, with a window that the other wing shades', async () => {
    const drawing = exampleDrawing(), { house, envelope } = drawing, rest = without(drawing, 'house', 'regulatorySurface', 'envelope')
    const { clear } = envelope.windowTypes, integration = { kind: 'transparent', integrationFamily: 'destination-handled-lateral-or-overhang',
      width: 1.2, height: 1.2, opaqueWallThickness: wallM, framePosition: 'other', diffusion: { kind: 'non-diffusing' } }
    house.bays.push({ id: 'wing', faceId: 'return-east', typeId: 'corner', startM: 1, sillM: 0.5, widthM: 1.2, heightM: 1.2 })
    envelope.windowTypes.corner = { ...clear, bareLight: { kind: 'product-tlw', tlw: 0.7, integration } }
    const { productBasis: basis, solarMounting } = clear, type = without(clear, 'productBasis', 'solarMounting', 'catalogue')
    const described = { ...rest,
      shape: { outline: house.exteriorVertices, rotationClockwiseDegrees: 0, wallThicknessM: wallM, sides: sides(house.faces.map(face => face.id)),
        roof: { kind: 'FLAT' }, source: 'test',
        levels: [{ heightM: 2.5, habitableM2: 76, mainRooms: 4, openings: house.bays.map(({ faceId, ...bay }) => ({ ...bay, sideId: faceId })) }] },
      envelope: { wall: { uValue: envelope.wallConstructions.masonry.uValue, colorClass: envelope.wallConstructions.masonry.colorClass, source: 'wall' },
        roof: envelope.roof, slab: envelope.slab, junctions,
        windowTypes: { clear: { ...type, basis }, corner: { ...type, basis, besideCorner: { tlw: 0.7, ...solarMounting } } } } }
    const climate = teachingClimate(siteOf(drawing))
    const [drawn, mine] = [await figures(compile(drawing, climate)), await figures(compileShape(described, climate))]
    for (const [i, value] of drawn.entries()) expect(Math.abs(mine[i] / value - 1)).toBeLessThan(1e-5)
    delete described.envelope.windowTypes.corner.besideCorner
    expect(() => compileShape(described, climate)).toThrow('besideCorner')
  })

  describe('with something above or beside a window', () => {
    /** The south window of 3 × 2 m of the compact house, under an overhang. */
    const compactHouse = cheeks => {
      const house = exampleHouse('electric'), { envelope } = house, { clear } = envelope.windowTypes
      envelope.bridges = [{ ...junctions.wallRoof, lengthM: 36 }, { ...junctions.wallFloor, lengthM: 36 }, { ...junctions.outsideCorner, lengthM: 10 }]
      envelope.windowTypes.under = { ...clear, bareLight: { kind: 'product-tlw', tlw: 0.7, integration: { kind: 'transparent',
        integrationFamily: 'destination-handled-lateral-or-overhang', width: 3, height: 2, opaqueWallThickness: wallM, framePosition: 'other', diffusion: { kind: 'non-diffusing' } } } }
      envelope.windows[0].typeId = 'under'
      envelope.externalShading = { kind: 'EQUIVALENT_HEAD_MASKS', source: 'test',
        bays: [{ windowIndex: 0, headDepthM: 0.8, headClearanceM: 0.3, revealDepthM: 0.2, cheeks, swBasis: 'AVEC_SURPLOMBS' }] }
      return house
    }
    /** The same house as a shape, with these shades at its south window. */
    const described = (shades, type = {}) => {
      const house = shaped(exampleHouse('electric'), box(10, 8)), { clear } = house.envelope.windowTypes
      house.envelope.windowTypes = { clear, under: { ...clear, ...type } }
      Object.assign(house.shape.levels[0].openings[0], { typeId: 'under' }, shades)
      return house
    }
    const underOverhang = { tlw: 0.7, glazingToExteriorPlaneM: 0.2 }, besideCorner = { ...underOverhang, glazingPosition: 'OTHER' }
    const climate = teachingClimate(siteOf(exampleHouse('electric')))
    const south = house => declareShape(house, climate).building.envelope.windows[0]
    const overhang = { depthM: 0.8, aboveM: 0.3 }, fins = { left: { depthM: 0.5, besideM: 0 }, right: { depthM: 0.4, besideM: 0 } }

    it.each([
      ['an overhang', 'NONE', { overhang }],
      ['an overhang between two fins', { leftDepthM: 0.5, rightDepthM: 0.4 }, { overhang, fins }]
    ])('gives the three figures of the compact house with %s', async (_, cheeks, shades) => {
      const [compact, mine] = [await figures(compile(compactHouse(cheeks), climate)), await figures(compileShape(described(shades, { underOverhang }), climate))]
      for (const [i, value] of compact.entries()) expect(Math.abs(mine[i] / value - 1)).toBeLessThan(1e-5)
    })

    it('changes nothing with a depth of 0, and then asks for no other product', async () => {
      const none = { depthM: 0, aboveM: 0.3 }, flat = { depthM: 0, besideM: 0.1 }
      expect(declareShape(described({ overhang: none, fins: { left: flat, right: flat } }), climate)).toEqual(declareShape(described({}), climate))
    })

    it('puts a fin on its own side, at its distance', () => {
      const { revealNearMask } = south(described({ fins: { left: { depthM: 0.5, besideM: 0.2 } } }, { besideCorner }))
      expect(revealNearMask).toEqual({ kind: 'equivalent-contour-inclusive', physicalInstallation: 'lateral-only',
        left: { kind: 'vertical-left', depth: 0.5, clearance: 0.2, width: 3 }, right: { kind: 'none' }, head: { kind: 'none' }, reveal: { depth: 0.2, width: 3, height: 2 } })
    })

    it('shades an east window in the morning less with a fin on its right, the north, than on its left, the south', async () => {
      const house = side => {
        const house = described({}, { besideCorner }), east = house.shape.levels[0].openings[2]
        Object.assign(east, { typeId: 'under', fins: { [side]: { depthM: 1.5, besideM: 0 } } })
        return house
      }
      const [left, right] = await Promise.all(['left', 'right'].map(async side => (await simulate(compileShape(house(side), climate))).dh.value))
      expect(left).toBeLessThan(right)
    })

    it('says what it needs and what it cannot take', () => {
      const refused = (house, text) => expect(() => compileShape(house, climate)).toThrow(text)
      refused(described({ overhang }), 'underOverhang')
      refused(described({ overhang }, { besideCorner }), 'underOverhang')
      refused(described({ fins }), 'besideCorner')
      refused(described({ overhang: { depthM: -1, aboveM: 0 } }, { underOverhang }), '0 or more')
      refused(described({ overhang: { depthM: 1 } }, { underOverhang }), '0 or more')
      refused(described({ overhang: { ...overhang, widthM: 2 } }, { underOverhang }), 'widthM')
      refused(described({ overhang }, { underOverhang: { ...underOverhang, tlw: 2 } }), 'from 0 to 1')
    })

    it('refuses a fin where the other wing already stands', () => {
      const shape = plan(), wing = { ...opening('wing', 'inner-east', 'under', 1.5), fins }
      shape.levels[0].openings.push(wing)
      const house = shaped(exampleHouse('electric'), shape), { clear } = house.envelope.windowTypes
      house.envelope.windowTypes = { clear, under: { ...clear, besideCorner } }
      expect(() => declareShape(house, climate)).toThrow('leave out the fin')
      wing.fins = {}
      wing.overhang = overhang
      house.envelope.windowTypes.under = { ...clear, underOverhang }
      const window = declareShape(house, climate).building.envelope.windows.find(({ name }) => name === 'wing')
      expect(window.revealNearMask).toMatchObject({ physicalInstallation: 'lateral-and-overhang', head: { depth: 0.8, clearance: 0.3 } })
    })
  })

  it('measures an L of two storeys under an attic', () => {
    const surfaces = measureShape(plan({}, { roof: { kind: 'UNHEATED_ATTIC', pitchDegrees: 35 } })), slope = 35 * Math.PI / 180
    const expected = { footprintM2: 70, perimeterM: 38, habitableM2: 122, volumeM3: 70 * 4.9, grossWallsM2: 38 * 4.9, partyWallsM2: 0, windowsM2: 14, roofM2: 70,
      lowFloorM2: 0, meanHeightM: (62 * 2.5 + 60 * 2.4) / 122, atticOuterM2: 70 / Math.cos(slope) + 2 * (5 * 2.5 * Math.tan(slope)) / 2 }
    for (const [key, value] of Object.entries(expected)) expect(surfaces[key], key).toBeCloseTo(value, 9)
    expect(surfaces.walls).toHaveLength(12)
    expect(surfaces.walls.find(({ sideId, level }) => sideId === 'south' && level === 0)).toMatchObject({ grossM2: 25, netM2: 19 })
    const lengths = { wallFloor: 38, wallRoof: 38, outsideCorners: 5 * 4.9, insideCorners: 4.9, intermediateFloor: 38, ridge: 0 }
    for (const [key, value] of Object.entries(lengths)) expect(surfaces.bridgesM[key], key).toBeCloseTo(value, 9)
  })

  it('finds the ends of the wings of a long, thin L', () => {
    const outline = [[0, 0], [10.7, 0], [10.7, 2.7], [2.7, 2.7], [2.7, 3.7], [0, 3.7]].map(([xM, yM]) => ({ xM, yM }))
    const shape = plan({}, { outline, roof: { kind: 'UNHEATED_ATTIC', pitchDegrees: 45 } })
    shape.levels = [{ heightM: 2.5, habitableM2: 20, mainRooms: 1, openings: [] }]
    delete shape.intermediateFloorM
    // Two ends of 2 m under 45°: 1 m² each.
    expect(measureShape(shape).atticOuterM2).toBeCloseTo((10 * 2 + 2) / Math.cos(Math.PI / 4) + 2, 9)
  })

  it('takes a party wall and the floor behind it out of the losses, and keeps the other junctions', async () => {
    const free = plan(), joined = plan({ west: { beyond: 'HEATED_NEIGHBOUR' } })
    free.levels[1].openings.pop()
    joined.levels[1].openings.pop()
    const [a, b] = [measureShape(free), measureShape(joined)]
    expect(b.partyWallsM2).toBeCloseTo(9 * 4.9, 9)
    expect(a.grossWallsM2 - b.grossWallsM2).toBeCloseTo(9 * 4.9, 9)
    // Of the 38 m around the floor between the levels, 9 m lie between two heated houses (Annexe IV §1.3.4).
    expect(a.bridgesM.intermediateFloor).toBeCloseTo(38, 9)
    expect(b.bridgesM.intermediateFloor).toBeCloseTo(29, 9)
    // The slab touches the ground, the ceiling the attic, and both corners an outdoor wall.
    expect({ ...b.bridgesM, intermediateFloor: 0 }).toEqual({ ...a.bridgesM, intermediateFloor: 0 })
    expect(a.partyBridgesM).toBeUndefined()
    expect(b.partyBridgesM).toEqual({ wallFloor: expect.closeTo(9, 9), wallRoof: expect.closeTo(9, 9), corners: expect.closeTo(2 * 4.9, 9), lowerWallRoof: 0, recesses: 0, steps: 0 })
    const house = exampleHouse('air-water'), climate = teachingClimate(siteOf(house))
    const walls = declareShape(shaped({ ...house, inertia: { ...house.inertia } }, joined), climate).building.envelope.walls
    expect(walls.map(wall => wall.name)).not.toContain('west')
    expect(walls).toHaveLength(10)
    const [alone, between] = [await figures(compileShape(shaped(house, free), climate)), await figures(compileShape(shaped(house, joined), climate))]
    expect(between[0]).toBeLessThan(alone[0])
    expect(between[2]).toBeLessThan(alone[2])
  })

  it('gives a house in a row its own junctions along both neighbours', () => {
    // 8 × 10 m outside, so 7.3 × 9.3 m inside, on two storeys of 2.5 m.
    const beside = { beyond: 'HEATED_NEIGHBOUR' }, two = [1, 2].map(i => ({ heightM: 2.5, habitableM2: 60, mainRooms: 2, openings: [opening('w' + i, 'south', 'clear', 4, 2)] }))
    const house = roof => box(7.3, 9.3, { sides: sides(names, { west: beside, east: beside }), intermediateFloorM: 0.3, levels: two, roof })
    const { bridgesM, partyBridgesM } = measureShape(house({ kind: 'FLAT' }))
    expect(bridgesM).toMatchObject({ wallFloor: expect.closeTo(33.2, 9), wallRoof: expect.closeTo(33.2, 9), intermediateFloor: expect.closeTo(14.6, 9), outsideCorners: 20 })
    expect(partyBridgesM).toEqual({ wallFloor: expect.closeTo(18.6, 9), wallRoof: expect.closeTo(18.6, 9), corners: 20, lowerWallRoof: 0, recesses: 0, steps: 0 })
    const example = exampleHouse('air-water'), climate = teachingClimate(siteOf(example))
    const lost = patch => {
      const input = shaped(example, house({ kind: 'FLAT' }))
      Object.assign(input.envelope, { junctions: { ...junctions, ...patch } })
      return declareShape(input, climate).building.envelope.linearThermalBridges.reduce((total, { psiValue, length }) => total + psiValue * length, 0)
    }
    expect(lost({})).toBeCloseTo(33.2 * 0.18 + 33.2 * 0.12 + 20 * 0.08 + 14.6 * 0.2, 9)
    expect(lost({ partyWallRoof: junction(0.1, 0, 'half'), partyWallCorner: junction(0.19, 0, 'half') }))
      .toBeCloseTo(14.6 * 0.18 + 18.6 * 0.1 + 33.2 * 0.12 + 20 * 0.19 + 14.6 * 0.2, 9)
    expect(lost({ partyWallFloor: junction(0.12, 0, 'the same') })).toBeCloseTo(lost({}), 9)
    // Under slopes of 40° with the ridge from east to west, the neighbours stand against the gables: two rakes each.
    const slopes = measureShape(house({ kind: 'HEATED_GABLE', pitchDegrees: 40, ridgeAlong: 'x' }))
    expect(slopes.partyBridgesM.wallRoof).toBeCloseTo(4 * 4.65 / Math.cos(pitch), 9)
    expect(slopes.bridgesM.wallRoof - slopes.partyBridgesM.wallRoof).toBeCloseTo(2 * 7.3, 9)
  })

  it('leaves a part of the shared wall outdoors where the two houses are not in line', () => {
    // 8 × 10 m outside again. The house on the east begins 2 m behind the front of this one and goes on 2 m past its back.
    const beside = { beyond: 'HEATED_NEIGHBOUR' }, neighbour = { startM: 2, widthM: 10, depthM: 7, heightM: 7 }
    const two = [0, 1].map(i => ({ heightM: 2.5, habitableM2: 60, mainRooms: 2,
      openings: [opening('south-' + i, 'south', 'clear', 4, 2), opening('north-' + i, 'north', 'clear', 2, 2)] }))
    const house = (roof, more = { neighbour }) => box(7.3, 9.3, { sides: sides(names, { west: beside, east: { ...beside, ...more } }), intermediateFloorM: 0.3, levels: two, roof })
    // Inside, the wall is free from 0.35 to 2 m.
    const flat = measureShape(house({ kind: 'FLAT' })), free = 1.65
    expect(flat.grossWallsM2).toBeCloseTo(2 * 7.3 * 5 + free * 5, 9)
    expect(flat.partyWallsM2).toBeCloseTo((2 * 9.3 - free) * 5, 9)
    expect(flat.bridgesM).toMatchObject({ wallFloor: expect.closeTo(33.2, 9), intermediateFloor: expect.closeTo(14.6 + free, 9), outsideCorners: 20 })
    expect(flat.partyBridgesM).toEqual({ wallFloor: expect.closeTo(18.6 - free, 9), wallRoof: expect.closeTo(18.6 - free, 9), corners: 10, lowerWallRoof: 0, recesses: 5, steps: 5 })
    // One that covers the side exactly is the party wall without it.
    expect(measureShape(house({ kind: 'FLAT' }, { neighbour: { ...neighbour, startM: 0 } }))).toEqual(measureShape(house({ kind: 'FLAT' }, {})))
    // Against a gable of 40° the free part has a triangle over the eaves, 1.65 m long.
    const slopes = house({ kind: 'HEATED_GABLE', pitchDegrees: 40, ridgeAlong: 'x' }), measured = measureShape(slopes)
    expect(measured.grossWallsM2).toBeCloseTo(2 * 7.3 * 5 + free * 5 + free ** 2 * Math.tan(pitch) / 2, 9)
    expect(measured.partyBridgesM.wallRoof).toBeCloseTo((4 * 4.65 - free) / Math.cos(pitch), 9)

    const example = exampleHouse('air-water'), climate = teachingClimate(siteOf(example)), input = shaped(example, house({ kind: 'FLAT' }))
    const declare = more => declareShape({ ...input, envelope: { ...input.envelope, junctions: { ...junctions, ...more } } }, climate).building.envelope
    expect(() => declare({})).toThrow('partyWallStep')
    const { walls, windows, linearThermalBridges } = declare({ partyWallStep: junction(0.13, 0, 'step'), partyWallRecess: junction(0.21, 0, 'recess') })
    expect(walls.filter(({ name }) => name === 'east').map(({ area }) => area)).toEqual([expect.closeTo(free * 2.5, 9), expect.closeTo(free * 2.5, 9)])
    expect(linearThermalBridges.reduce((total, { psiValue, length }) => total + psiValue * length, 0))
      .toBeCloseTo(33.2 * (0.18 + 0.12) + 15 * 0.08 + 5 * 0.21 + 5 * 0.13 + (14.6 + free) * 0.2, 9)
    // The middle of the north window is 1.5 m from the wall that stands out 2 m there: it hides what lies more than 36.9° aside.
    const horizonOf = id => windows.find(({ name }) => name === id).baySolar.azimuthalMasks
    expect(horizonOf('south-0')).toEqual([])
    const [{ horizon }] = horizonOf('north-0'), { sillM, heightM } = two[0].openings[1], above = 7 - sillM - heightM / 2
    expect(horizon.filter(angle => angle > 0)).toEqual([45, 55, 65, 75, 85].map(aside => expect.closeTo(Math.atan(above * Math.sin(aside * Math.PI / 180) / 1.5) * 180 / Math.PI, 6)))
    for (const [wrong, words] of [[{ startM: 9.8 }, 'does not touch'], [{ widthM: 0 }, 'positive']])
      expect(() => measureShape(house({ kind: 'FLAT' }, { neighbour: { ...neighbour, ...wrong } }))).toThrow(words)
  })

  it('turns the house, and lays the shade of a neighbour in front of one side', async () => {
    const house = exampleHouse('air-water'), climate = teachingClimate(siteOf(house))
    const windows = shape => declareShape(shaped(house, shape), climate).building.envelope.windows
    expect(windows(box(10, 8, { rotationClockwiseDegrees: 45 })).map(window => window.orientation)).toEqual(['SW', 'NW', 'SE', 'NE'])
    const shade = obstacle => box(10, 8, { sides: sides(names, { south: { obstacle } }) })
    // The window stands 0.5 m to 2.5 m above the floor. A wall of 6.5 m at 5 m rises to 45° above its middle, straight ahead.
    const [living] = windows(shade({ distanceM: 5, heightM: 6.5 })), [mask] = living.baySolar.azimuthalMasks
    expect(mask.kind).toBe('permanent')
    expect(mask.horizon).toHaveLength(36)
    expect(Math.max(...mask.horizon)).toBeCloseTo(Math.atan(Math.cos(5 * Math.PI / 180)) * 180 / Math.PI, 9)
    expect(mask.horizon.slice(0, 9)).toEqual(new Array(9).fill(0))
    const sunny = await figures(compileShape(shaped(house, box(10, 8)), climate))
    const [bbio] = await figures(compileShape(shaped(house, shade({ distanceM: 5, heightM: 6.5 })), climate))
    const [leaves] = await figures(compileShape(shaped(house, shade({ distanceM: 5, heightM: 6.5, leaves: { fromHour: 2500, toHour: 7300 } })), climate))
    expect(bbio).toBeGreaterThan(leaves)
    expect(leaves).toBeGreaterThan(sunny[0])
  })

  it('counts the low floor and the mean height under the slopes', () => {
    const shape = box(8, 6, { intermediateFloorM: 0.3, roof: { kind: 'HEATED_GABLE', pitchDegrees: 45, ridgeAlong: 'x' },
      levels: levels(1, 30, opening('e', 'east', 'clear', 2, 1.25, 2.5, 0.9)) })
    const { lowFloorM2, meanHeightM, ridgeHeightM, volumeM3 } = measureShape(shape)
    // At 45° the ceiling reaches 1.80 m at 0.80 m from each wall of 1 m, over 8 m, and rises to 4 m.
    expect(lowFloorM2).toBeCloseTo(12.8, 9)
    expect(ridgeHeightM).toBeCloseTo(4, 9)
    expect(meanHeightM).toBeCloseTo((45 * 2.5 + 30 * 2.9) / 75, 9)
    expect(volumeM3).toBeCloseTo(48 * 2.5 + 48 * 2.5, 9)
    shape.levels[1].habitableM2 = 36
    expect(() => measureShape(shape)).toThrow('1.80 m')
  })

  it.each([
    ['three levels', shape => { shape.levels.push(shape.levels[1]) }, 'One or two'],
    ['rooms under the slopes of an L', shape => { shape.roof = { kind: 'HEATED_GABLE', pitchDegrees: 40, ridgeAlong: 'x' } }, 'rectangle only'],
    ['a window in a party wall', shape => { shape.sides[0].beyond = 'HEATED_NEIGHBOUR' }, 'no window'],
    ['half a neighbour in the inside corner', shape => { shape.sides[2].beyond = 'HEATED_NEIGHBOUR' }, 'both of its sides'],
    ['a slanted wall', shape => { shape.outline[1].yM = 1 }, 'axis-aligned'],
    ['a window wider than its wall', shape => { shape.levels[0].openings[1].widthM = 9 }, ''],
    ['a level larger than its floor', shape => { shape.levels[0].habitableM2 = 71 }, 'cannot exceed'],
    ['an unknown field', shape => { shape.colour = 'red' }, 'colour']
  ])('refuses %s with a reason', (_, edit, words) => {
    const shape = plan()
    edit(shape)
    expect(() => measureShape(shape)).toThrow(HouseInputError)
    expect(() => measureShape(shape)).toThrow(new RegExp(words, 'i'))
  })

  it('refuses a slope that does not face a cardinal point, and a window above the slope', () => {
    const gable = (rotationClockwiseDegrees, sillM) => box(8, 6, { rotationClockwiseDegrees, intermediateFloorM: 0.3,
      roof: { kind: 'HEATED_GABLE', pitchDegrees: 40, ridgeAlong: 'x' }, levels: levels(1.2, 30, opening('e', 'east', 'clear', 2, 1.25, 1, sillM)) })
    expect(() => measureShape(gable(45, 0.2))).toThrow('cardinal')
    expect(() => measureShape(gable(0, 2))).toThrow('slope')
    expect(() => measureShape(gable(90, 0.2))).not.toThrow()
  })

  it('writes a declaration that can be saved and compiled again', () => {
    const house = exampleHouse('air-water'), climate = teachingClimate(siteOf(house))
    const input = shaped(house, plan()), before = JSON.stringify(input)
    const expanded = declareShape(input, climate)
    expect(JSON.stringify(input)).toBe(before)
    expect(declaration(compileShape(input, climate))).toEqual(JSON.parse(JSON.stringify(expanded)))
    expect(expanded.building.envelope.linearThermalBridges.reduce((total, { psiValue, length }) => total + psiValue * length, 0))
      .toBeCloseTo(38 * (0.18 + 0.12 + 0.2) + 24.5 * 0.08 + 4.9 * 0.1, 9)
  })
})
