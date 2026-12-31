// AMB-575 and AMB-576: outlines with several inside corners. The areas, lengths and angles are worked out by hand from the drawings in
// the comments. All walls are 0.35 m thick, and x runs east and y north.
import { describe, expect, it } from 'vitest'
import { compile, compileDeclaration, compileShape, declaration, declareShape, exampleHouse, HouseInputError, measureShape, simulate, siteOf, teachingClimate } from '../dist/index.js'

const source = 'test', radians = Math.PI / 180
const points = (...corners) => corners.map(([xM, yM]) => ({ xM, yM }))
const sides = (count, patch = {}) => Array.from({ length: count }, (_, i) => ({ id: 's' + i, beyond: 'OUTSIDE', ...patch[i] }))
const junction = (psiValue, sf) => ({ psiValue, sfC: sf, sfE: sf, source })
const opening = (id, i, startM, widthM = 1, heightM = 1, sillM = 1, typeId = 'corner') => ({ id, sideId: 's' + i, typeId, startM, sillM, widthM, heightM })
/** A house has a window. This one of 1 m² is in the first side. */
const front = opening('front', 0, 0.5, 1, 1, 1, 'clear')
const without = (value, ...keys) => Object.fromEntries(Object.entries(value).filter(([key]) => !keys.includes(key)))
const near = value => expect.closeTo(value, 9)
const sum = values => values.reduce((total, value) => total + value, 0)

const shapeOf = (outline, patch = {}) => ({ outline, sides: sides(outline.length), rotationClockwiseDegrees: 0, wallThicknessM: 0.35, source,
  roof: { kind: 'FLAT' }, levels: [{ heightM: 2.5, habitableM2: 40, mainRooms: 4, openings: [front] }], ...patch })
const twoLevels = (upper, openings = []) => ({ intermediateFloorM: 0.3, levels: [{ heightM: 2.5, habitableM2: 40, mainRooms: 2, openings },
  { heightM: 2.4, habitableM2: 20, mainRooms: 2, openings: [], ...upper }] })
/**
 * 12 × 10 m outside with a court open to the south, 4 × 5 m unless another is given. Side 0 is the front of the west arm, 1 its wall on the
 * court, 2 the back of the court, 3 the wall of the east arm on it and 4 the front of that arm.
 */
const court = (from = 4, to = 8, deep = 5, width = 12) => points([0, 0], [from, 0], [from, deep], [to, deep], [to, 0], [width, 0], [width, 10], [0, 10])
const attic = (ends, pitchDegrees = 35) => ({ kind: 'UNHEATED_ATTIC', pitchDegrees, ...(ends && { ends }) })

function shaped(shape) {
  const house = exampleHouse('air-water'), { wall, roof, slab, windowTypes } = house.envelope, { clear } = windowTypes
  const glass = { uValue: 2.4, solarFactor: 0.6, lightFactor: 0.65, openShare: 0 }
  return { ...without(house, 'geometry', 'envelope', 'limits'), shape, envelope: { wall, roof, lowerRoof: roof, slab,
    windowTypes: { clear, corner: { ...clear, besideCorner: { tlw: 0.7, glazingPosition: 'OTHER', glazingToExteriorPlaneM: 0.1 } } },
    ceiling: { uValue: 0.12, source }, attic: { aiuInsulation: 'INSULATED', aueInsulation: 'NON_INSULATED', uvUe: 3, source },
    garage: { aueInsulation: 'NON_INSULATED', uvUe: 3, source },
    ...(shape.sunspace ? { sunspace: { walls: glass, roof: glass, floor: { uValue: 0.5, source }, source } } : {}),
    junctions: { wallRoof: junction(0.18, 0.005), wallFloor: junction(0.12, 0.003), outsideCorner: junction(0.08, 0.002), insideCorner: junction(0.1, 0.004),
      intermediateFloor: junction(0.2, 0.008), lowerWallRoof: junction(0.16, 0.004), roofStep: junction(0.3, 0.006), garageEdge: junction(0.15, 0.004),
      sunspaceEdge: junction(0.1, 0.003) } } }
}
const climate = teachingClimate(siteOf(exampleHouse('air-water')))
const declared = shape => declareShape(shaped(shape), climate).building
const windowOf = (shape, id) => declared(shape).envelope.windows.find(({ name }) => name === id)
const wallOf = (shape, i) => declared(shape).envelope.walls.find(({ name }) => name === 's' + i)
/** The heights of the horizon that are not 0, by the middle of their sector clockwise from the normal. */
const heights = masks => Object.fromEntries(masks.flatMap(({ horizon }) => horizon.flatMap((angle, i) => angle ? [[-175 + 10 * i, angle]] : [])))
const angle = (aboveM, farM) => near(Math.atan(aboveM / farM) / radians)

describe('a U', () => {
  it('has the areas, edges and roof of the drawing', () => {
    const flat = measureShape(shapeOf(court()))
    // 11.3 × 9.3 m less a court that is 4.7 × 5 m between the interior faces: also two arms of 3.3 × 9.3 m and 4.7 × 4.3 m between them.
    expect(flat.footprintM2).toBeCloseTo(81.59, 9)
    expect(2 * 3.3 * 9.3 + 4.7 * 4.3).toBeCloseTo(81.59, 9)
    // Around the rectangle, and both walls along the depth of the court.
    expect(flat.perimeterM).toBeCloseTo(2 * (11.3 + 9.3) + 2 * 5, 9)
    expect(flat.grossWallsM2).toBeCloseTo(51.2 * 2.5, 9)
    expect(flat.volumeM3).toBeCloseTo(81.59 * 2.5, 9)
    expect(flat.bridgesM).toMatchObject({ outsideCorners: near(6 * 2.5), insideCorners: near(2 * 2.5) })
    const slope = 35 * radians, slopes = 81.59 / Math.cos(slope)
    expect(measureShape(shapeOf(court(), { roof: attic('HIPS') })).atticOuterM2).toBeCloseTo(slopes, 9)
    // A gable of 3.3 m at the end of each arm.
    for (const ends of [undefined, 'GABLES']) expect(measureShape(shapeOf(court(), { roof: attic(ends) })).atticOuterM2).toBeCloseTo(slopes + 2 * 3.3 ** 2 / 4 * Math.tan(slope), 9)
  })

  it('writes those measures and both lateral masks into the declaration', () => {
    const { envelope, zones } = declared(shapeOf(court(), { roof: attic() }))
    expect(envelope.floors[0]).toMatchObject({ area: near(81.59), perimeter: near(51.2) })
    expect(envelope.roofs).toEqual([expect.objectContaining({ area: near(81.59) })])
    expect(zones[0].groups[0].volume).toBeCloseTo(81.59 * 2.5, 9)
    expect(envelope.walls.map(({ orientation, area }) => [orientation, area])).toEqual(
      [['S', 3.3], ['E', 5], ['S', 4.7], ['W', 5], ['S', 3.3], ['E', 9.3], ['N', 11.3], ['W', 9.3]].map(([way, lengthM]) => [way, near(lengthM * 2.5)]).map(([way, area], i) => i ? [way, area] : [way, near(3.3 * 2.5 - 1)]))
    const mask = (side, depth, width) => ({ kind: 'vertical-' + side, depth, clearance: 0, width })
    expect(envelope.walls.map(({ opaqueSolar }) => opaqueSolar.nearMasks)).toEqual([[], [mask('right', 4, 5)], [mask('left', 5, 4), mask('right', 5, 4)], [mask('left', 4, 5)], [], [], [], []])
    // Each strip at an inside corner stands beside the whole wall before it: 5 m of the west arm, then 4 m of the back.
    const strips = envelope.linearThermalBridges.filter(({ radiation }) => radiation.mode === 'DETAILED')
    expect(strips.map(({ length, radiation }) => [length, radiation.annexAzimuth, radiation.masks.nearMasks])).toEqual([[2.5, 0, [mask('left', 5, 0.3)]], [2.5, 90, [mask('left', 4, 0.3)]]])
  })

  it('has the shade of one arm on the other, from the middle of each window and wall', () => {
    // The middle of the window is 2.5 m along the wall of 5 m and 1.5 m high. The other arm is 4 m away and 1 m higher. It ends at
    // atan(2.5 / 4) = 32° to one side. To the other side the back of the court stands there, which is a lateral mask already.
    const openings = [opening('low', 1, 2)], shape = shapeOf(court()), high = patch => ({ ...shape, levels: [{ ...shape.levels[0], openings, ...patch }] })
    const arm = aboveM => Object.fromEntries([-25, -15, -5, 5, 15, 25].map(at => [at, angle(aboveM, 4 / Math.cos(at * radians))]))
    const masks = windowOf(high(), 'low').baySolar.azimuthalMasks
    expect(heights(masks)).toEqual(arm(1))
    expect(heights(masks)[5]).toBeCloseTo(13.98, 2)
    for (const i of [1, 3]) expect(heights(wallOf(shape, i).opaqueSolar.azimuthalMasks)).toEqual(arm(1.25))
    // Nothing stands before the back of the court but its own lateral masks, and nothing at all before the outer walls.
    for (const i of [0, 2, 4, 5, 6, 7]) expect(wallOf(shape, i).opaqueSolar.azimuthalMasks).toEqual([])
    // 1 m from the front the arm ends at 14° on that side, clockwise from the normal, and the back of the court begins at 45° on the other.
    const front = windowOf(high({ openings: [opening('low', 1, 0.5)] }), 'low').baySolar.azimuthalMasks
    expect(Object.keys(heights(front)).map(Number).sort((a, b) => a - b)).toEqual([-35, -25, -15, -5, 5])
  })

  it('counts every level up to its ceiling, on its own outline', () => {
    const openings = [opening('low', 1, 2)], east = points([8, 0], [12, 0], [12, 10], [8, 10])
    const upper = { outline: east, sides: sides(4).map(side => ({ ...side, id: 'up-' + side.id })) }
    const seen = patch => heights(windowOf(shapeOf(court(), patch), 'low').baySolar.azimuthalMasks), lowerRoof = { kind: 'FLAT' }
    // The upper ceiling is at 2.5 + 0.3 + 2.4 = 5.2 m, 3.7 m above the middle of the window.
    const high = Object.fromEntries([-25, -15, -5, 5, 15, 25].map(at => [at, angle(3.7, 4 / Math.cos(at * radians))]))
    expect(seen(twoLevels({}, openings))).toEqual(high)
    expect(seen({ ...twoLevels(upper, openings), lowerRoof })).toEqual(high)
    // With rooms above the west arm only, the arm before the window keeps its one level.
    const west = { ...upper, outline: points([0, 0], [4, 0], [4, 10], [0, 10]) }
    expect(seen({ ...twoLevels(west, openings), lowerRoof })[5]).toBeCloseTo(13.98, 2)
  })

  it('loses the shade of the other arm in a very wide court, and keeps the lateral masks', () => {
    const wall = wallOf(shapeOf(court(4, 1004, 5, 1008)), 1)
    // At 1000 m the arm of 5 m is narrower than a sector.
    expect(wall.opaqueSolar.azimuthalMasks).toEqual([])
    expect(wall.opaqueSolar.nearMasks).toEqual([{ kind: 'vertical-right', depth: 1000, clearance: 0, width: 5 }])
  })

  it('becomes the rectangle when the court has no depth', () => {
    const roof = attic('HIPS'), [flat, box] = [court(4, 8, 1e-7), points([0, 0], [12, 0], [12, 10], [0, 10])].map(outline => measureShape(shapeOf(outline, { roof })))
    for (const key of ['footprintM2', 'perimeterM', 'grossWallsM2', 'volumeM3', 'atticOuterM2']) expect(flat[key]).toBeCloseTo(box[key], 5)
  })

  it('is the same house drawn a quarter turn further, and the mirror image when mirrored', () => {
    // A court nearer the east, so that nothing is the same on both sides.
    const outline = court(5, 8, 4), openings = [opening('low', 1, 1), opening('back', 2, 1)], shape = shapeOf(outline, { levels: [{ ...shapeOf(outline).levels[0], openings }], roof: attic() })
    const quarter = { ...shape, outline: outline.map(({ xM, yM }) => ({ xM: -yM, yM: xM })), rotationClockwiseDegrees: 90 }
    const plain = declared(shape).envelope, turned = declared(quarter).envelope
    const seen = ({ walls, windows }) => [...walls.map(({ area, orientation, opaqueSolar }) => ({ area, orientation, near: opaqueSolar.nearMasks, far: heights(opaqueSolar.azimuthalMasks) })),
      ...windows.map(({ area, orientation, baySolar, revealNearMask }) => ({ area, orientation, near: revealNearMask, far: heights(baySolar.azimuthalMasks) }))]
    const rounded = value => JSON.parse(JSON.stringify(value, (_, item) => typeof item === 'number' ? Number(item.toFixed(8)) : item))
    expect(rounded(seen(turned))).toEqual(rounded(seen(plain)))
    // Mirrored, corner i becomes corner 1 - i and side i side -i, and a window begins at its other end.
    const at = i => (i + 8) % 8, mirrored = declared({ ...shape, outline: outline.map((_, i) => ({ xM: 12 - outline[at(1 - i)].xM, yM: outline[at(1 - i)].yM })),
      levels: [{ ...shape.levels[0], openings: [opening('low', 7, 2), opening('back', 6, 1)] }] }).envelope
    const flip = masks => masks.map(mask => ({ ...mask, kind: mask.kind === 'vertical-left' ? 'vertical-right' : 'vertical-left' })).sort((a, b) => a.kind < b.kind ? -1 : 1)
    for (const [i, wall] of plain.walls.entries()) {
      const other = mirrored.walls.find(({ name }) => name === 's' + at(-i)), far = heights(other.opaqueSolar.azimuthalMasks)
      expect(other.area).toBeCloseTo(wall.area, 9)
      expect(rounded(other.opaqueSolar.nearMasks)).toEqual(rounded(flip(wall.opaqueSolar.nearMasks)))
      expect(rounded(Object.fromEntries(Object.entries(far).map(([at, height]) => [-at, height])))).toEqual(rounded(heights(wall.opaqueSolar.azimuthalMasks)))
    }
    expect(mirrored.windows[0].revealNearMask.left.depth).toBeCloseTo(plain.windows[0].revealNearMask.right.depth, 9)
  })

  it('takes a garage at the bottom of the court and a sunspace before one arm', () => {
    // 4 m of the back is 4.7 m inside. The garage is 3 m deep, 3.35 m inside, on both arms, and its front meets both.
    const garage = { sideId: 's2', startM: 0, widthM: 4, depthM: 3, heightM: 2.5, outerM2: 22 }
    expect(measureShape(shapeOf(court(), { garage })).garage).toEqual({ wallM2: near((4.7 + 2 * 3.35) * 2.5), edgeM: near(2 * 2.5) })
    const sunspace = { sideId: 's1', startM: 1, widthM: 3, depthM: 2, heightM: 2.5, roofPitchDegrees: 0 }, behind = declared(shapeOf(court(), { sunspace })).envelope.walls.find(({ id }) => id.endsWith('sunspace'))
    expect(heights(behind.declaredEffectiveBoundary.azimuthalMasks)[5]).toEqual(angle(1.25, 4 / Math.cos(5 * radians)))
    expect(() => measureShape(shapeOf(court(), { sunspace: { ...sunspace, depthM: 4 } }))).toThrow('second side')
  })
})

describe('other outlines', () => {
  it('sees a second step past the first', () => {
    // The wall of 6 m that faces north, seen from its middle (9, 3). Its lateral mask at x = 6 ends at y = 5, 56° to the west. Past it
    // the next step stands at x = 3 from y = 5 to 12, between 34° and 72°. The wall is seen from 1.25 m below the ceiling.
    const shape = shapeOf(points([0, 0], [12, 0], [12, 3], [6, 3], [6, 5], [3, 5], [3, 12], [0, 12])), { nearMasks, azimuthalMasks } = wallOf(shape, 2).opaqueSolar
    expect(nearMasks).toEqual([{ kind: 'vertical-right', depth: 2, clearance: 0, width: 6 }])
    expect(heights(azimuthalMasks)).toEqual(Object.fromEntries([-35, -45, -55].map(at => [at, angle(1.25, 6 / Math.sin(-at * radians))])))
  })

  it('has a gable at each end of a T and of a cross', () => {
    const slope = 30 * radians, outer = (outline, ends) => measureShape(shapeOf(outline, { roof: attic(ends, 30) })).atticOuterM2
    const added = outline => (outer(outline) - outer(outline, 'HIPS')) * 4 / Math.tan(slope)
    // Between interior faces: a bar 5 m wide with a stem of 4 m, then arms of 4 m and 3 m through each other.
    const tee = points([4, 0], [8.7, 0], [8.7, 4], [12.7, 4], [12.7, 9.7], [0, 9.7], [0, 4], [4, 4])
    const cross = points([4, 0], [8.7, 0], [8.7, 4], [12.7, 4], [12.7, 7.7], [8.7, 7.7], [8.7, 11.7], [4, 11.7], [4, 7.7], [0, 7.7], [0, 4], [4, 4])
    expect(added(tee)).toBeCloseTo(2 * 25 + 16, 9)
    expect(added(cross)).toBeCloseTo(2 * 16 + 2 * 9, 9)
    // A rectangle and a square have two, an L one at each end.
    expect(added(points([0, 0], [10.7, 0], [10.7, 10.7], [0, 10.7]))).toBeCloseTo(2 * 100, 9)
    expect(added(points([0, 0], [10.7, 0], [10.7, 5.7], [4.7, 5.7], [4.7, 9.7], [0, 9.7]))).toBeCloseTo(25 + 16, 9)
  })

  it('takes the area of the real roof in place of the rule, down to the coefficient of the attic', () => {
    const roof = { ...attic(), outerM2: 120 }, seen = ({ roof }) => {
      const { building, cep } = declareShape(shaped(shapeOf(court(), { roof })), climate)
      return [building.envelope.roofs[0].area, cep.thermalInputRoute.nonSolarizedAttics[0].table.ratioSource.aueArea]
    }
    expect(measureShape(shapeOf(court(), { roof })).atticOuterM2).toBe(120)
    expect(seen({ roof })).toEqual([near(81.59), 120])
  })

  it('gives the figures of a T whose surfaces are written by hand', async () => {
    // Inside, a bar of 12 × 5 m to the north and a stem of 5 × 4 m in the middle of its south: 80 m² and 42 m of walls, like 16 × 5 m.
    const tee = shapeOf(points([3.5, 0], [9.2, 0], [9.2, 4], [12.7, 4], [12.7, 9.7], [0, 9.7], [0, 4], [3.5, 4]))
    tee.levels[0] = { heightM: 2.5, habitableM2: 76, mainRooms: 4,
      openings: [opening('a', 0, 1, 3, 2, 0.2, 'clear'), opening('b', 5, 1, 2, 1.25, 0.8, 'clear'), opening('c', 3, 1, 2, 1.25, 0.8, 'clear'), opening('d', 4, 1, 1.6, 1.25, 0.8, 'clear')] }
    const { junctions } = shaped(tee).envelope, house = exampleHouse('air-water')
    Object.assign(house.geometry, { widthM: 16, depthM: 5 })
    delete house.limits
    house.envelope.windows = [['SOUTH', 6], ['WEST', 2.5], ['EAST', 2.5], ['NORTH', 2]].map(([facade, areaM2]) => ({ facade, areaM2, typeId: 'clear' }))
    house.envelope.bridges = [['wallRoof', 42], ['wallFloor', 42], ['outsideCorner', 6 * 2.5], ['insideCorner', 2.5], ['insideCorner', 2.5]].map(([name, lengthM]) => ({ ...junctions[name], lengthM }))
    const hand = declaration(compile(house, climate)), { envelope } = hand.building, [model] = envelope.walls
    const mask = (side, depth, width) => ({ kind: 'vertical-' + side, depth, clearance: 0, width })
    const walls = [['S', 5 * 2.5 - 6], ['E', 4 * 2.5, mask('right', 3.5, 4)], ['S', 3.5 * 2.5, mask('left', 4, 3.5)], ['E', 5 * 2.5 - 2.5], ['N', 12 * 2.5 - 2], ['W', 5 * 2.5 - 2.5],
      ['S', 3.5 * 2.5, mask('right', 4, 3.5)], ['W', 4 * 2.5, mask('left', 3.5, 4)]]
    envelope.walls = walls.map(([orientation, area, ...nearMasks], i) => ({ ...model, id: 'hand-' + i, area, orientation, opaqueSolar: { ...model.opaqueSolar, azimuthalMasks: [], nearMasks } }))
    const note = (inputPath, componentId) => ({ inputPath, componentId, basis: 'SOURCE_DECLARATION', source, description: 'By hand' })
    hand.assumptions = [...hand.assumptions.filter(({ inputPath }) => !inputPath.startsWith('building.envelope.walls[')),
      ...envelope.walls.flatMap(({ id }, i) => ['uValue', 'opaqueSolar.colorClass', 'opaqueSolar.bSolar'].map(field => note('building.envelope.walls[' + i + '].' + field, id)))]
    // The strip beside the stem looks south, and the one beside the west shoulder looks west.
    for (const [index, annexAzimuth, depth] of [[3, 0, 4], [4, 90, 3.5]]) {
      const bridge = envelope.linearThermalBridges[index], { sfC, sfE } = bridge.radiation
      bridge.radiation = { mode: 'DETAILED', sfC, sfE, annexAzimuth, inclination: 90, exposure: { kind: 'EXTERIOR' },
        masks: { kind: 'NEAR_AND_AZIMUTHAL', profile: 'VERTICAL', azimuthalMasks: [], nearMasks: [mask('left', depth, 0.3)] } }
      hand.assumptions.push(...['annexAzimuth', 'inclination', 'masks'].map(field => note('building.envelope.linearThermalBridges[' + index + '].radiation.' + field, bridge.id)))
    }
    expect(sum(envelope.walls.map(({ area }) => area))).toBeCloseTo(42 * 2.5 - 13, 9)
    const [ours, theirs] = await Promise.all([compileShape(shaped(tee), climate), compileDeclaration(hand, climate)].map(simulate))
    for (const key of ['bbio', 'dh', 'cep']) expect(Math.abs(ours[key].value / theirs[key].value - 1)).toBeLessThan(1e-5)
  }, 60000)
})

describe('an outline that is refused', () => {
  const comb = count => points([0, 0], ...Array.from({ length: count }, (_, k) => [[6 * k + 2, 0], [6 * k + 2, 2], [6 * k + 4, 2], [6 * k + 4, 0]]).flat(), [6 * count, 0], [6 * count, 9], [0, 9])
  it('has up to 24 corners', () => {
    expect(measureShape(shapeOf(comb(5))).bridgesM.insideCorners).toBeCloseTo(10 * 2.5, 9)
    expect(() => measureShape(shapeOf(comb(6)))).toThrow('24 corners')
  })

  const slit = [[0, 0], [10, 0], [10, 10], [5, 10], [5, 7], [7, 7], [7, 3], [3, 3], [3, 7], [5, 7], [5, 10], [0, 10]]
  it.each([
    ['a slanted wall', shapeOf(points([0, 0], [10, 0], [10, 8], [1, 8])), 'shape.outline[3]', 'slanted'],
    ['a closed court', shapeOf(points(...slit)), 'shape.outline', 'touches itself'],
    ['walls that cross', shapeOf(points([0, 0], [10, 0], [10, 6], [4, 6], [4, -3], [2, -3], [2, 8], [0, 8])), 'shape.outline', 'crosses'],
    ['a corner on a straight wall', shapeOf(points([0, 0], [5, 0], [10, 0], [10, 8], [0, 8])), 'shape.outline[1]', 'straight'],
    ['corners the other way round', shapeOf(court().reverse()), 'shape.outline', 'counterclockwise'],
    // Two rooms that meet over 0.5 m, less than both walls. Every single wall keeps its length inside.
    ['a neck without room', shapeOf(points([0, 0], [6, 0], [6, 5], [12, 5], [12, 11], [5.5, 11], [5.5, 5.5], [0, 5.5])), 'shape.outline', 'narrower'],
    ['a gable over heated rooms', shapeOf(court(), { ...twoLevels({}), roof: { kind: 'HEATED_GABLE', pitchDegrees: 40, ridgeAlong: 'x' } }), 'shape.roof', 'rectangle only'],
    ['rooms open up to the slopes', shapeOf(court(), { roof: { ...attic(), openSlopes: { outline: points([0, 0], [4, 0], [4, 10], [0, 10]), ridgeAlong: 'y' } } }), 'shape.roof.openSlopes', 'or an L only'],
    ['open slopes under a hipped roof', shapeOf(points([0, 0], [12, 0], [12, 10], [0, 10]), { roof: { ...attic('HIPS'), openSlopes: { outline: points([0, 0], [6, 0], [6, 10], [0, 10]), ridgeAlong: 'x' } } }), 'shape.roof.ends', 'gables'],
    ['another end of the roof', shapeOf(court(), { roof: attic('ROUND') }), 'shape.roof.ends', 'HIPS'],
    ['a roof smaller than its ceiling', shapeOf(court(), { roof: { ...attic(), outerM2: 81 } }), 'shape.roof.outerM2', '81.59 m²'],
    ['the area of a roof over open rooms', shapeOf(points([0, 0], [12, 0], [12, 10], [0, 10]), { roof: { ...attic(), outerM2: 150, openSlopes: { outline: points([0, 0], [6, 0], [6, 10], [0, 10]), ridgeAlong: 'x' } } }), 'shape.roof.outerM2', 'leave this out'],
    ['a neighbour on one side of the second inside corner', shapeOf(court(), { sides: sides(8, { 3: { beyond: 'HEATED_NEIGHBOUR' } }) }), 'shape.sides', 'both of its sides'],
    ['an upper floor with a slanted wall', shapeOf(court(), twoLevels({ outline: points([0, 0], [4, 0], [4, 10], [1, 10]), sides: sides(4) })), 'shape.levels[1].outline[3]', 'slanted']
  ])('for %s, with its path', (_, shape, path, words) => {
    let error
    try { measureShape(shape) } catch (caught) { error = caught }
    expect(error).toBeInstanceOf(HouseInputError)
    expect(error.issues[0].path).toBe(path)
    expect(error.message).toMatch(new RegExp(words, 'i'))
  })
})
