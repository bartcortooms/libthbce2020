// The scale model of the Atelier: what is drawn has the sizes that the calculation counts, and the light that falls on
// it comes from where the sun stands.
import { describe, expect, it } from 'vitest'
import { declareShape, exampleHouse, siteOf, teachingClimate } from '../dist/index.js'
import { defaults, declare, massing } from '../examples/studio/model.ts'
import { areaOf, facing, modelOf } from '../examples/studio/model-parts.ts'
import { describedMassing } from '../examples/studio/own-massing.ts'
import { describedBy, write } from '../examples/studio/own.ts'
import { pathOf, solstice, sunAt } from '../examples/studio/daylight.ts'
import { shades } from '../examples/studio/model-view.ts'
import { shuffle, unshuffle } from '../examples/studio/bytes.ts'
import { readOpening, writeYear } from '../examples/studio/opening.ts'
import { polygonArea } from '../examples/studio/house-measures.ts'
import { bandOf, stripsOf } from '../examples/studio/soil.ts'
import { rowOf } from '../examples/studio/tools.ts'

const model = (example, more = {}) =>
  modelOf({ ...massing(declare({ ...defaults, example })), ...more })
/** The areas of the pieces of one kind, by the part of the house they belong to. */
const areas = (pieces, stuff) =>
  Object.fromEntries(pieces.filter(piece => piece.stuff === stuff).map(piece => [piece.id, areaOf(piece)]))
const near = expected =>
  Object.fromEntries(Object.entries(expected).map(([id, value]) => [id, expect.closeTo(value, 9)]))

describe('the scale model', () => {
  it('has the walls and windows of a rectangular house', () => {
    // 10 × 8 m and 2.5 m high, less the windows of each side.
    const { pieces } = model('house')
    expect(areas(pieces, 'glass')).toEqual(near({ 'window:0': 8.5, 'window:1': 3.5, 'window:2': 3.5, 'window:3': 2.5 }))
    const walls = areas(pieces, 'face')
    expect(walls).toMatchObject(
      near({ 'wall:0': 25 - 8.5, 'wall:1': 20 - 3.5, 'wall:2': 25 - 2.5, 'wall:3': 20 - 3.5 })
    )
  })
  it('gives a gable to the wall it stands on, unless the space behind it is not heated', () => {
    // 9 × 5.4 m, 5.8 m to the eaves and 1.125 m more to the ridge.
    const gable = (5.4 * 1.125) / 2
    expect(areas(model('pitched').pieces, 'face')).toMatchObject(near({ 'wall:1': 5.4 * 5.8 + gable - 2.5 }))
    const attic = model('attic').pieces
    expect(areas(attic, 'face')).toMatchObject(near({ 'wall:1': 5.4 * 5.8 - 2.5 }))
    expect(attic.filter(({ stuff }) => stuff === 'neutral').map(areaOf)).toEqual([
      expect.closeTo(gable, 9),
      expect.closeTo(gable, 9)
    ])
  })
  it('shows every wall its outside, also around an inside corner', () => {
    for (const example of ['house', 'drawing', 'pitched', 'attic']) {
      const shape = massing(declare({ ...defaults, example })),
        walls = modelOf(shape).pieces.filter(({ id, stuff }) => stuff === 'face' && id?.startsWith('wall'))
      expect(walls.length).toBe(shape.footprint.length)
      for (const wall of walls) {
        const edge = Number(wall.id.split(':')[1]),
          [a, b] = [shape.footprint[edge], shape.footprint[(edge + 1) % shape.footprint.length]],
          long = Math.hypot(b[0] - a[0], b[1] - a[1]),
          [x, y, z] = facing(wall.points)
        // The footprint goes round counterclockwise: outside is on the right of each edge.
        expect([x, y, z]).toEqual([
          expect.closeTo((b[1] - a[1]) / long, 9),
          expect.closeTo((a[0] - b[0]) / long, 9),
          expect.closeTo(0, 9)
        ])
      }
    }
  })
  it('has a shutter for every window of a house with shutters, and none without', () => {
    const count = shutters => model('house', { shutters }).pieces.filter(({ stuff }) => stuff === 'shutter').length
    expect(count(true)).toBe(4)
    expect(count(false)).toBe(0)
  })
})

describe('the junctions of a house', () => {
  const kinds = ['wallFloor', 'wallRoof', 'intermediateFloor', 'outsideCorner', 'insideCorner', 'ridge', 'lowerWallRoof', 'roofStep',
      'garageEdge', 'garageTop', 'garageCeilingEdge', 'partyWallCorner', 'partyWallRecess', 'partyWallStep'],
    wide = 0.1,
    seams = Object.fromEntries(kinds.map(kind => [kind, wide])),
    block = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]],
    /** The metres of each junction: the area of its strips over their width. */
    metres = shape => {
      const found = {}
      for (const piece of modelOf({ windows: [], faces: [], rotation: 0, schematic: false, seams, ...shape }).pieces)
        if (piece.stuff === 'seam') found[piece.id.slice(7)] = (found[piece.id.slice(7)] ?? 0) + areaOf(piece) / wide
      return found
    }
  it('run round the floors, the roof and the corners of a house with an attic', () => {
    // 10 × 8 m and 5.5 m high: 36 m round it, and four corners.
    const shape = { footprint: block(0, 0, 10, 8), height: 5.5, floors: [2.8], ridge: 8.3, ridgeAxis: 'x', attic: true }
    expect(metres(shape)).toEqual(near({ wallFloor: 36, wallRoof: 36, intermediateFloor: 36, outsideCorner: 4 * 5.5 }))
  })
  it('climb the gables of heated slopes and follow the ridge', () => {
    // The slopes are 4 m wide and 3 m high, so 5 m long: 20 m of eaves, four slopes and 10 m of ridge.
    const shape = { footprint: block(0, 0, 10, 8), height: 2.5, ridge: 5.5, ridgeAxis: 'x' }
    expect(metres(shape)).toEqual(near({ wallFloor: 36, wallRoof: 20 + 4 * 5, ridge: 10, outsideCorner: 4 * 2.5 }))
  })
  it('have an inside corner in an L', () => {
    const footprint = [[0, 0], [10, 0], [10, 4], [5, 4], [5, 9], [0, 9]],
      found = { wallFloor: 38, wallRoof: 38, outsideCorner: 5 * 2.5, insideCorner: 2.5 }
    expect(metres({ footprint, height: 2.5 })).toEqual(near(found))
    expect(metres({ footprint, height: 2.5, ridge: 4, ridgeAxis: 'x', attic: true, pitch: 0.6 })).toEqual(near(found))
  })
  it('follow a smaller upper floor, a lower roof and rooms that stand over a garage', () => {
    // The upper floor stands on the left 6 m of the 10. Its right wall, 8 m long, stands on the ceiling below.
    const footprint = block(0, 0, 10, 8),
      upper = { ...{ windows: [], faces: [], rotation: 0, schematic: false }, footprint: block(0, 0, 6, 8), height: 2.5, first: 4 },
      ground = { wallFloor: 36, outsideCorner: 4 * 2.8 + 4 * 2.5 }
    expect(metres({ footprint, height: 2.8, upper, lower: {} })).toEqual(
      near({ ...ground, wallRoof: 28, intermediateFloor: 20, lowerWallRoof: 16, roofStep: 8 })
    )
    // A slope of 1 m up to the upper wall has its eaves of 8 m and two ends of 4 m.
    expect(metres({ footprint, height: 2.8, upper, lower: { rise: 1 } })).toMatchObject(near({ lowerWallRoof: 16, roofStep: 8 }))
    // 3 m further than the house: there its end and the last 3 m of both long walls stand over the garage.
    const over = { ...upper, footprint: block(0, 0, 13, 8) }
    expect(metres({ footprint, height: 2.8, upper: over })).toEqual(
      near({ ...ground, wallRoof: 42, intermediateFloor: 28, garageCeilingEdge: 14 })
    )
  })
  it('outline a garage on the wall, but not where it ends with that wall', () => {
    // It stands from 0 to 5 m of a wall of 8 m, so one of its sides meets the wall away from a corner.
    const garage = { corners: [[10, 0], [13, 0], [13, 5], [10, 5]], height: 2.2, slope: 0 },
      found = metres({ footprint: block(0, 0, 10, 8), height: 2.8, garage })
    expect(found).toMatchObject(near({ garageEdge: 2.2, garageTop: 5 }))
  })
  it('leave the wall of a joined house alone, and mark where that house ends', () => {
    const footprint = block(0, 0, 10, 8),
      joined = [1],
      span = (from, to) => ({ footprint, height: 2.5, joined, joinedSpan: new Map([[1, [from, to]]]) })
    expect(metres({ footprint, height: 2.5, joined })).toEqual(
      near({ wallFloor: 28, wallRoof: 28, outsideCorner: 2 * 2.5, partyWallCorner: 2 * 2.5 })
    )
    // It stands 2 m back at one end, and 1 m past the other.
    expect(metres(span(2, 9))).toEqual(
      near({ wallFloor: 30, wallRoof: 30, outsideCorner: 3 * 2.5, partyWallRecess: 2.5, partyWallStep: 2.5 })
    )
  })
  it('are drawn only where their values are known', () => {
    const { pieces } = model('house')
    expect(pieces.filter(({ stuff }) => stuff === 'seam')).toEqual([])
  })
})

describe('a wall that a joined house covers in part', () => {
  // The east gable of 8 m: 2.5 m high at its corners and 4.5 m in the middle, so it climbs 0.5 m for each metre.
  const plain = massing(declare({ ...defaults, example: 'house' })),
    house = { ...plain, ridge: 4.5, ridgeAxis: 'x', pitch: 27, windows: [], joined: [1] },
    wallOf = span => {
      const { pieces } = modelOf({ ...house, ...(span ? { joinedSpan: new Map([[1, span]]) } : {}) })
      return ['face', 'neutral'].map(stuff =>
        pieces.filter(piece => piece.stuff === stuff && (stuff === 'neutral' || piece.id === 'wall:1')).map(areaOf)
      )
    },
    close = list => list.map(value => expect.closeTo(value, 9)),
    whole = 8 * 2.5 + (8 * 2) / 2
  it('is neutral where the other house stands, and outdoors beyond it', () => {
    // The first 2 m stand out: 2.5 m high at the corner and 3.5 m where the other house begins.
    expect(wallOf([2, 12])).toEqual([close([2 * 3]), close([whole - 2 * 3])])
    // The other way round it stands out beyond ours by 2 m, and leaves the last 2 m.
    expect(wallOf([-2, 6])).toEqual([close([2 * 3]), close([whole - 2 * 3])])
  })
  it('has outdoor parts on both sides of a narrower house', () => {
    expect(wallOf([1, 6])).toEqual([close([2.75, 2 * 3]), close([whole - 2.75 - 2 * 3])])
  })
  it('is neutral as a whole where both are in line', () => {
    expect(wallOf()).toEqual([[], close([whole])])
    expect(wallOf([0, 8])).toEqual([[], close([whole])])
  })
})

describe('a window in the roof', () => {
  // 8.7 × 6.7 m outside with walls of 0.35 m, and slopes of 45° that begin at the outer face of the walls.
  const upright = (id, sideId, start) => ({ id, sideId, typeId: 'clear', startM: start, sillM: 0.5, widthM: 1.6, heightM: 1.25 }),
    lying = (id, sideId, startM) => ({ id, sideId, typeId: 'roof', startM, upM: 1, widthM: 0.8, heightM: 1.2 }),
    shape = {
      outline: [[0, 0], [8.7, 0], [8.7, 6.7], [0, 6.7]].map(([xM, yM]) => ({ xM, yM })),
      rotationClockwiseDegrees: 0, wallThicknessM: 0.35, intermediateFloorM: 0.3, source: 'test',
      sides: ['south', 'east', 'north', 'west'].map(id => ({ id, beyond: 'OUTSIDE' })),
      levels: [
        { heightM: 2.5, habitableM2: 45, mainRooms: 2, openings: [upright('a', 'south', 2)] },
        { heightM: 1, habitableM2: 30, mainRooms: 2, openings: [] }
      ],
      roof: { kind: 'HEATED_GABLE', pitchDegrees: 45, ridgeAlong: 'x', windows: [lying('r1', 'north', 2), lying('r2', 'south', 4), lying('r3', 'south', 6)] }
    },
    house = massing({ ...exampleHouse('air-water'), geometry: undefined, shape }),
    { pieces, courses } = modelOf({ ...house, shutters: true, guess: { windows: new Set([2]) } }),
    of = (id, stuff) => pieces.filter(piece => piece.id === id && piece.stuff === stuff),
    range = (points, axis) => [Math.min, Math.max].map(end => end(...points.map(point => point[axis])))
  it('has its own size, and leaves that much less roof', () => {
    expect(areas(pieces, 'glass')).toEqual(near({ 'window:0': 2, 'window:1': 0.96, 'window:2': 0.96, 'window:3': 0.96 }))
    // Both slopes are alike: the south one has one window more.
    const { 'roof:0': south, 'roof:1': north } = areas(pieces, 'face')
    expect(north - south).toBeCloseTo(0.96, 9)
  })
  it('lies in the slope over its wall, at its place', () => {
    const [glass] = of('window:1', 'glass'),
      flat = Math.SQRT1_2
    expect(facing(glass.points)).toEqual([expect.closeTo(0, 9), expect.closeTo(flat, 9), expect.closeTo(flat, 9)])
    // The north wall runs from east to west: 2 m along it is 6.7 m from the west.
    expect(range(glass.points, 0)).toEqual([expect.closeTo(5.9, 9), expect.closeTo(6.7, 9)])
    // 1 m up the slope from the inner face of the wall, then 1.2 m more.
    expect(range(glass.points, 1)).toEqual([expect.closeTo(6.35 - 2.2 * flat, 9), expect.closeTo(6.35 - flat, 9)])
    // At 45° it rises as much as it goes in, just under the tiles around it.
    const [low, high] = range(glass.points, 2),
      [roof] = of('roof:1', 'face'),
      [edge] = range(roof.holes[0], 2)
    expect(high - low).toBeCloseTo(1.2 * flat, 9)
    expect(edge - low).toBeCloseTo(0.1, 9)
  })
  it('has a shutter that comes down along the slope, and no tiles across it', () => {
    const [shutter] = of('window:1', 'shutter'),
      [top, foot] = [shutter.points.find(p => p[2] === shutter.falls.from), shutter.points.find(p => p[2] === shutter.falls.to)]
    // From the top to the foot, `aside` leads out by as much as a slope of 45° falls.
    expect(foot[1] - top[1]).toBeCloseTo(shutter.falls.aside[1] * (top[2] - foot[2]), 9)
    const hole = of('roof:1', 'face')[0].holes[0],
      [[x0, x1], [z0, z1]] = [range(hole, 0), range(hole, 2)],
      beside = courses.filter(({ id, points: [p] }) => id === 'roof:1' && p[2] > z0 && p[2] < z1)
    expect(beside.length).toBeGreaterThan(2)
    for (const { points } of beside) {
      const [a, b] = range(points, 0)
      expect(b <= x0 + 1e-9 || a >= x1 - 1e-9).toBe(true)
    }
  })
  it('is grey as long as nobody said that it is there', () => {
    expect(of('window:2', 'glass')[0].guess).toBe(true)
    expect(of('window:1', 'glass')[0].guess).toBeUndefined()
  })
})

describe('what takes the sun of a house', () => {
  const inputs = own => ({ ...defaults, example: 'mine', own: write(own) }),
    modelFor = own => modelOf(describedMassing(describedBy(inputs(own)))),
    own = { width: 10, depth: 8, storeys: 'one', rightBeside: 'house', rightAway: 6, frontBeside: 'trees', frontAway: 9 },
    { veils, pieces } = modelFor(own),
    veilOf = id => veils[pieces.find(piece => piece.id === id && piece.stuff === 'face').veil]
  it('stands as far off and as high as it is counted, before its own side only', () => {
    expect(veils).toHaveLength(2)
    expect(veilOf('wall:0')).toMatchObject({ height: 8, leaves: { fromHour: 2520, toHour: 7296 } })
    expect(veilOf('wall:0').limit - veilOf('wall:0').side).toBeCloseTo(9, 9)
    expect(veilOf('wall:1')).toMatchObject({ height: 7 })
    // 10 m to the right wall and 6 m more.
    expect(veilOf('wall:1').limit).toBeCloseTo(16, 9)
    for (const id of ['wall:2', 'wall:3']) expect(veilOf(id)).toBeUndefined()
    // A pane has the shade of its wall, and so has the frame around it.
    for (const { id, veil } of pieces.filter(({ id }) => id?.startsWith('window:')))
      expect(veil).toBe(pieces.find(piece => piece.id === id && piece.stuff === 'glass').veil)
  })
  it('has the horizon that the calculation writes for the lowest windows of that side', () => {
    const house = declare(inputs(own)),
      { windows } = declareShape(house, teachingClimate(siteOf(house))).building.envelope,
      masks = windows.flatMap(({ baySolar }) => baySolar.azimuthalMasks ?? []),
      { windows: bays } = describedMassing(describedBy(inputs(own))),
      [front, right] = [0, 1].map(edge => bays.find(bay => bay.edge === edge)),
      middleOf = id => {
        const heights = pieces.find(piece => piece.id === id && piece.stuff === 'glass').points.map(([, , z]) => z)
        return (Math.min(...heights) + Math.max(...heights)) / 2
      }
    for (const [id, kind] of [['wall:0', 'deciduous'], ['wall:1', 'permanent']]) {
      // What hides the sun from the middle of a window: Eq. 22, from the drawn distance and height and that window alone.
      const { height, limit, side } = veilOf(id),
        eye = kind === 'permanent' ? middleOf('window:' + right.index) : middleOf('window:' + front.index),
        drawn = Array.from({ length: 36 }, (_, i) => {
          const across = Math.cos(((10 * i - 175) * Math.PI) / 180)
          return across > 0 ? (Math.atan(((height - eye) * across) / (limit - side)) * 180) / Math.PI : 0
        }),
        gap = Math.min(...masks.filter(mask => mask.kind === kind).map(({ horizon }) => Math.max(...horizon.map((value, i) => Math.abs(value - drawn[i])))))
      expect(Math.max(...drawn)).toBeGreaterThan(20)
      expect(gap).toBeLessThan(1e-9)
    }
  })
  it('gives shade with leaves on, and none without', () => {
    const [trees, house] = [veilOf('wall:0'), veilOf('wall:1')]
    expect([354, 171].map(day => shades(trees, rowOf(day, 12)))).toEqual([false, true])
    expect([354, 171].map(day => shades(house, rowOf(day, 12)))).toEqual([true, true])
  })
  it('is a box with a shadow where a joined house stands forward', () => {
    const { beside, veils } = modelFor({ width: 10, depth: 8, storeys: 'one', rightBeside: 'joined', rightShift: 2 }),
      points = beside.flatMap(piece => piece.points),
      range = axis => [Math.min, Math.max].map(end => end(...points.map(point => point[axis])))
    expect(veils).toEqual([])
    // Ours is set back by 2 m: the other one stands out as far in front, 7 m wide and 7 m high, against the wall at 10 m.
    expect(range(0)).toEqual([expect.closeTo(10.01, 9), expect.closeTo(17, 9)])
    expect(range(1)[0]).toBeCloseTo(-2, 9)
    expect(range(2)[1]).toBeCloseTo(7, 9)
    expect(modelFor({ width: 10, depth: 8, storeys: 'one', rightBeside: 'joined' }).beside).toEqual([])
  })
})

describe('the light on the model', () => {
  const run = { house: declare(defaults) }
  it('stands as high as the latitude and the season have it', () => {
    // Tours lies at 47.4° north: at the solstices the sun reaches 90 − 47.4 ± 23.4°.
    const highest = day => Math.max(...pathOf(run, day).map(([height]) => height))
    expect(highest(354)).toBeCloseTo(90 - 47.4 - 23.4, 0)
    expect(highest(171)).toBeCloseTo(90 - 47.4 + 23.4, 0)
  })
  it('comes from the west in the afternoon and from the east in the morning', () => {
    for (const season of ['winter', 'summer']) {
      const [height, west] = solstice(run, season).sun
      expect(height).toBeGreaterThan(5)
      expect(west).toBeGreaterThan(0)
    }
    expect(sunAt(run, rowOf(171, 9))[1]).toBeLessThan(0)
  })
  it('names the hour of the shadows', () => {
    expect(solstice(run, 'winter').words).toMatch(/21 déc.* 15 h/)
    expect(solstice(run, 'summer').words).toMatch(/21 juin.* 16 h/)
  })
})

it('the year in the page comes back byte for byte', () => {
  const values = Uint8Array.from({ length: 4 * 37 }, (_, i) => (i * 31) % 256)
  expect(shuffle(values)).not.toEqual(values)
  expect(unshuffle(shuffle(values))).toEqual(values)
})
it('a year that the tab keeps comes back as it was, and half a year is not kept', async () => {
  const curve = by => Float32Array.from({ length: 8760 }, (_, hour) => Math.sin(hour) * by),
    run = {
      inputs: { ...defaults, wall: 0.3 },
      files: {},
      house: { name: 'x' },
      shell: false,
      report: { bbio: { bbio: 51.2 } },
      curves: { need: { heating: curve(3), sun: curve(500) }, summer: { room: curve(28) } }
    }
  expect(await readOpening(await writeYear(run))).toEqual(run)
  await expect(writeYear({ ...run, curves: { need: { heating: new Float32Array(24) } } })).rejects.toThrow(RangeError)
})

describe('what stands under and against a house', () => {
  const drawn = plan => modelOf(describedMassing(describedBy({ own: write({ place: '49', storeys: 'two', plan }) })))
  it('lays the entrance door on its wall and one for a car on the short side of the garage beside it', () => {
    const { pieces } = drawn('e1000k.n800k.w1000k.s800k_w35_c1-0-600-350.f.n_gd0-800-90-215-0_t'),
      doors = pieces.filter(({ stuff }) => stuff === 'door'),
      entrance = doors.filter(({ id }) => id === 'wall:0'),
      car = doors.filter(({ id }) => id === undefined)
    expect(entrance.map(areaOf)).toEqual([expect.closeTo(0.9 * 2.15, 6)])
    // Four panels, 2.40 by 2.10 m, that look to the front as the entrance does.
    expect(car.reduce((sum, piece) => sum + areaOf(piece), 0)).toBeCloseTo(2.4 * 2.1, 6)
    for (const { points } of doors) expect(facing(points)[1]).toBeCloseTo(-1, 6)
    // The calculation has the door in the wall, so the wall keeps its area.
    expect(areaOf(pieces.find(({ id, stuff }) => id === 'wall:0' && stuff === 'face'))).toBeCloseTo(10 * 5.3, 0)
  })
  it('draws what stands out above a window and beside it, just past it', () => {
    const { pieces } = drawn('e1000k.n800k.w1000k.s800k_w35_gw0-300-140-125-90o80-30l50-10_t'),
      faces = pieces.filter(piece => piece.id === 'window:0' && piece.stuff === 'trim' && facing(piece.points)[2] > 0.9)
    // The fin: 0.10 × 0.50 m. The overhang: from 0.15 m past the fin to 0.15 m past the window, 0.80 m deep.
    expect(faces.map(areaOf)).toEqual([0.1 * 0.5, (1.4 + 0.1 + 0.1 + 0.3) * 0.8].map(value => expect.closeTo(value, 9)))
    // Its underside is 0.30 m above the window, whose top is at 2.15 m.
    expect(Math.min(...faces[1].points.map(([, , z]) => z)) - 0.12).toBeCloseTo(2.45, 9)
    for (const [, y] of faces.flatMap(({ points }) => points)) expect(y).toBeLessThanOrEqual(1e-9)
  })
  it('ends the garage at the floor of the rooms on it, without eaves', () => {
    const { pieces } = drawn('e600k.n900k.w600k.s900k_w35_u0-0.e1100k.n900k.w1100k.s900k_c1-0-900-550.f.n_g'),
      flat = pieces.filter(({ points }) => points.every(([, , z]) => Math.abs(z - points[0][2]) < 1e-9)),
      lids = flat.filter(({ points }) => points.some(([x]) => Math.abs(x - 11.5) < 1e-9) && points[0][2] > 0)
    expect(lids.map(areaOf)).toEqual([expect.closeTo(9 * 5.5, 9)])
  })
  it('banks the soil against the wall that has it', () => {
    const strips = stripsOf([[0, 0], [10, 0], [10, 8], [0, 8]], [0, 0, 2, 0]),
      { pieces } = drawn('e1000k.n800k.w1000k.s800k_w35_b2-200_g'),
      soil = pieces.filter(({ stuff }) => stuff === 'soil')
    expect(strips).toEqual([{ edge: 2, from: [10, 8], to: [0, 8], height: 2 }])
    // Its top is 1.50 m deep, and nothing of it is inside the wall.
    expect(soil.map(areaOf)[0]).toBeCloseTo(15, 9)
    for (const [, y] of soil.flatMap(({ points }) => points)) expect(y).toBeGreaterThanOrEqual(8 - 1e-9)
  })
  it('runs the ground on round a corner and along the garage', () => {
    // 6 × 9 m, with a garage of 5 × 5 m against the left wall from its lower end. Ground behind and on the left.
    const garage = [[0, 5], [-5, 5], [-5, 0], [0, 0]],
      strips = stripsOf([[0, 0], [6, 0], [6, 9], [0, 9]], [0, 0, 2, 2], garage)
    expect(strips.map(({ edge, from, to }) => [edge, from, to])).toEqual([
      [2, [6, 9], [0, 9]],
      [3, [0, 9], [0, 5]],
      [-1, [0, 5], [-5, 5]]
    ])
    // Seen from above the bands of 0.50 m share the corner outside and give way to each other inside.
    const areas = strips.map(strip => Math.abs(polygonArea(bandOf(strip, 0.5))))
    expect(areas).toEqual([6.25 * 0.5, 4 * 0.5, 4.75 * 0.5].map(value => expect.closeTo(value, 9)))
    // Another height next to it: each ends for itself.
    expect(stripsOf([[0, 0], [6, 0], [6, 9], [0, 9]], [0, 0, 2, 1]).every(({ before, after }) => !before && !after)).toBe(true)
  })
})
