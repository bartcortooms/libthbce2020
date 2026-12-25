import { describe, expect, it } from 'vitest'
import {
  compile, compileDeclaration, compileShape, declareShape, exampleHouse, exportRsee, HouseInputError, importRsee, measureShape, simulate, siteOf, teachingClimate
} from '../dist/index.js'

const wallM = 0.35, source = 'test', diagonal = Math.SQRT2
const corners = points => points.map(([xM, yM]) => ({ xM, yM }))
const box = (x0, y0, x1, y1) => corners([[x0, y0], [x1, y0], [x1, y1], [x0, y1]])
const sides = (...ids) => ids.map(id => ({ id, beyond: 'OUTSIDE' }))
/** A copy without these fields. */
const without = (value, ...names) => Object.fromEntries(Object.entries(value).filter(([name]) => !names.includes(name)))
const junction = (psiValue, sf = 0.002) => ({ psiValue, sfC: sf, sfE: sf, source })
const junctions = { wallRoof: junction(0.18), wallFloor: junction(0.12), outsideCorner: junction(0.08), insideCorner: junction(0.1), intermediateFloor: junction(0.2),
  ridge: junction(0.05), atticWallTop: junction(0.06), atticWallFoot: junction(0.04), lowerWallRoof: junction(0.16), roofStep: junction(0.3), garageEdge: junction(0.07),
  sunspaceEdge: junction(0.07), innerWall: junction(0.4), partyWallStep: junction(0.1) }
const opening = (id, sideId, startM = 1, patch = {}) => ({ id, sideId, typeId: 'clear', startM, sillM: 0.5, widthM: 2, heightM: 1.5, ...patch })
const open = (outline, ridgeAlong = 'x', patch = {}) => ({ kind: 'UNHEATED_ATTIC', pitchDegrees: 45, openSlopes: { outline, ridgeAlong, ...patch } })
const level = (heightM, habitableM2, openings, mainRooms = 2) => ({ heightM, habitableM2, mainRooms, openings })

/** 10 × 5 m inside with a wing of 5 × 4 m to the north: 70 m² and 38 m of walls. The east wing begins at the inside corner, x = 5.35 m. */
const ell = (patch = {}) => ({
  outline: corners([[0, 0], [10.7, 0], [10.7, 5.7], [5.7, 5.7], [5.7, 9.7], [0, 9.7]]), sides: sides('south', 'east', 'inner-north', 'inner-east', 'north', 'west'),
  rotationClockwiseDegrees: 0, wallThicknessM: wallM, intermediateFloorM: 0.3, source,
  levels: [level(2.5, 60, [opening('a', 'south')]), level(2.4, 60, [opening('b', 'south'), opening('c', 'west')])],
  roof: open(box(5.35, 0, 10.7, 5.7)), ...patch
})
const { intermediateFloorM, ...ground } = ell()
const oneStorey = (patch = {}) => ({ ...ground, levels: [level(2.5, 60, [opening('a', 'south')], 4)], ...patch })
/** 8 × 6 m inside. */
const rectangle = (patch = {}) => ({
  outline: box(0, 0, 8.7, 6.7), sides: sides('south', 'east', 'north', 'west'), rotationClockwiseDegrees: 0, wallThicknessM: wallM, intermediateFloorM, source,
  levels: [level(2.5, 45, [opening('a', 'south')]), level(2.5, 45, [opening('b', 'south')])], roof: open(box(0, 0, 4.35, 6.7)), ...patch
})
function shaped(shape, system = 'air-water', edit = () => {}) {
  const example = exampleHouse(system), { envelope } = example, { clear } = envelope.windowTypes
  const house = { ...without(example, 'geometry', 'limits'), shape, envelope: {
    wall: envelope.wall, roof: envelope.roof, slab: envelope.slab, junctions, ceiling: { uValue: 0.11, source }, atticWall: { uValue: 0.2, source },
    attic: { aiuInsulation: 'INSULATED', aueInsulation: 'NON_INSULATED', uvUe: 3, source },
    windowTypes: { clear, roof: { ...clear, uValue: 1.2, inSlope: { uHorizontal: 1.92 } } }
  } }
  edit(house)
  return house
}
const climate = teachingClimate(siteOf(exampleHouse('air-water')))
const declared = (...house) => declareShape(shaped(...house), climate)
const figures = async study => {
  const report = await simulate(study)
  return ['bbio', 'dh', 'cep'].map(key => report[key].value ?? JSON.stringify(report[key]))
}
function ready(...house) {
  const study = compileShape(shaped(...house), climate)
  for (const { status, issues } of Object.values(study.preflight)) expect(status, JSON.stringify(issues)).toBe('ready')
  return study
}
/** Only Cep checks the whole envelope again, from the declared areas. */
const cepOf = async (...house) => {
  const { cep } = await simulate(ready(...house), { indicators: ['cep'] })
  expect(cep.value, JSON.stringify(cep.error)).toBeGreaterThan(0)
}
const close = (actual, expected) => {
  for (const [key, value] of Object.entries(expected)) expect(actual[key], key).toBeCloseTo(value, 9)
}

describe('rooms that are open up to the slopes', () => {
  it('measures one wing of an L, by hand', () => {
    const surfaces = measureShape(ell()), { openSlopes } = surfaces, [attic] = openSlopes.attics
    // 5 × 5 m below a ridge 2.5 m above the eaves: triangles of 6.25 m², and slopes of 2.5 √2 m from the eaves to the ridge.
    close(openSlopes, { floorM2: 25, addedVolumeM3: 31.25, slopesM2: 25 * diagonal, ridgeM: 5, rakeM: 2.5 * diagonal, spanM: 5 })
    expect(openSlopes.gableSideIds).toEqual(['east'])
    expect(openSlopes.attics).toHaveLength(1)
    // 70 − 25 m² of ceiling. Its roof has one free gable left, to the north.
    close(attic, { ceilingM2: 45, outerM2: 45 * diagonal + 6.25, wallM2: 6.25 })
    close(attic.wallFrom, { xM: 5.35, yM: 0.35 })
    close(attic.wallTo, { xM: 5.35, yM: 5.35 })
    close(surfaces, { volumeM3: 70 * 4.9 + 31.25, roofM2: 45 + 25 * diagonal, atticOuterM2: attic.outerM2, ridgeHeightM: 4.9, lowFloorM2: 0,
      meanHeightM: (2.5 + 2.4 + 31.25 / 70) / 2, grossWallsM2: 38 * 4.9 + 6.25 })
    // The roof meets the walls over 38 m less the 5 m of the gable, whose two slopes come instead.
    close(surfaces.bridgesM, { wallRoof: 33 + 5 * diagonal, ridge: 5, wallFloor: 38, intermediateFloor: 38, outsideCorners: 5 * 4.9, insideCorners: 4.9 })
    close(surfaces.walls.find(({ sideId, level }) => sideId === 'east' && level === 1), { grossM2: 5 * 2.4 + 6.25 })
  })

  it('measures the other wing, whose ridge runs along y', () => {
    const { openSlopes } = measureShape(ell({ roof: open(box(0, 5.35, 5.7, 9.7), 'y') })), [attic] = openSlopes.attics
    close(openSlopes, { floorM2: 20, addedVolumeM3: 25, slopesM2: 20 * diagonal, ridgeM: 4 })
    expect(openSlopes.gableSideIds).toEqual(['north'])
    close(attic, { ceilingM2: 50, outerM2: 50 * diagonal + 6.25, wallM2: 6.25 })
  })

  it('leaves an attic on both sides of a part in the middle, each with its own b', async () => {
    const shape = rectangle({ roof: open(box(1.35, 0, 3.35, 6.7)) }), { openSlopes, atticOuterM2 } = measureShape(shape)
    // The rooms run from 0.35 to 8.35 m, so 1 and 5 m stay under an attic. A gable of 6 m has 9 m².
    expect(openSlopes.gableSideIds).toEqual([])
    close(openSlopes.attics[0], { ceilingM2: 6, outerM2: 6 * diagonal + 9, wallM2: 9 })
    close(openSlopes.attics[1], { ceilingM2: 30, outerM2: 30 * diagonal + 9, wallM2: 9 })
    expect(atticOuterM2).toBeCloseTo(36 * diagonal + 18, 9)
    const { roofs, walls } = declared(shape).building.envelope, b = item => item.declaredEffectiveBoundary?.bTherm
    // Table 2 with Uv,ue = 3: 15 / 17.49 = 0.86 and 39 / 51.43 = 0.76 are both in the row up to 1.
    expect(roofs.slice(2).map(b)).toEqual([0.95, 0.95])
    expect(walls.slice(-2).map(({ orientation }) => orientation)).toEqual(['W', 'E'])
    await cepOf(shape)
  })

  it('counts the attic wall in Aiu, which can change the b of the attic', () => {
    // 6 m² of ceiling and 9 m² of wall against 17.49 m² outside. The ceiling alone would be in the row up to 0.50.
    const shape = rectangle({ roof: open(box(1.35, 0, 8.7, 6.7)) }), insulated = house => { house.envelope.attic.aueInsulation = 'INSULATED' }
    const { roofs, walls, linearThermalBridges } = declared(shape, 'air-water', insulated).building.envelope, ceiling = roofs[2], wall = walls.at(-1)
    // Table 5 with Uv,ue = 3: 15 / 17.49 = 0.86 gives 0.75, and 6 / 17.49 = 0.34 would have given 0.85.
    expect(ceiling.declaredEffectiveBoundary.bTherm).toBe(0.75)
    expect(wall.declaredEffectiveBoundary).toEqual(ceiling.declaredEffectiveBoundary)
    expect(wall.area).toBeCloseTo(9, 9)
    const [top, foot] = linearThermalBridges.slice(-2)
    close(top, { length: 6 * diagonal, bFactor: 1, psiValue: 0.06 })
    close(foot, { length: 6, bFactor: ceiling.declaredEffectiveBoundary.bTherm, psiValue: 0.04 })
  })

  it('loses what follows by hand through the roof, the attic and their junctions', () => {
    const loss = shape => {
      const { roofs, walls, linearThermalBridges } = declared(shape).building.envelope, b = part => part.declaredEffectiveBoundary?.bTherm ?? part.bFactor ?? 1
      return [...roofs, ...walls].reduce((sum, part) => sum + b(part) * part.area * part.uValue, 0) + linearThermalBridges.reduce((sum, part) => sum + b(part) * part.length * part.psiValue, 0)
    }
    const { envelope: { roof, wall } } = shaped(ell()), closed = { ...ell(), roof: { kind: 'UNHEATED_ATTIC', pitchDegrees: 45 } }
    // 25 m² of ceiling goes, at b = 0.95 before and after: 70 / 111.5 = 0.63 and 51.25 / 69.9 = 0.73 are in one row of Table 2.
    const gone = 0.95 * 25 * 0.11 + 5 * 0.18
    const come = 25 * diagonal * roof.uValue + 6.25 * wall.uValue + 0.95 * (6.25 * 0.2 + 5 * 0.04) + 5 * diagonal * (0.18 + 0.06) + 5 * 0.05
    expect(loss(ell()) - loss(closed)).toBeCloseTo(come - gone, 9)
  })

  it('gives the zone the height up to the highest ridge', () => {
    const zone = shape => declared(shape).building.zones[0]
    // Annexe III §5.6: from the lowest to the highest point of the zone, the floor between the levels included.
    expect(zone(ell()).infiltrationGeometry.hZone).toBeCloseTo(2.5 + 0.3 + 2.4 + 2.5, 12)
    expect(zone(oneStorey()).infiltrationGeometry.hZone).toBeCloseTo(5, 12)
    expect(zone(oneStorey()).groups[0].volume).toBeCloseTo(70 * 2.5 + 31.25, 9)
  })

  it('gives the three figures of an L with one wing open and one under an attic', async () => {
    for (const shape of [ell({ rotationClockwiseDegrees: 20 }), oneStorey({ rotationClockwiseDegrees: 20 })]) {
      const values = await figures(ready(shape))
      for (const value of values) expect(value).toBeGreaterThan(0)
      const closed = await figures(ready({ ...shape, roof: { kind: 'UNHEATED_ATTIC', pitchDegrees: 45 } }))
      // More volume and more surface outdoors.
      expect(values[0]).toBeGreaterThan(closed[0])
    }
  })
})

describe('an open part over the whole level', () => {
  const windows = [{ id: 'r', sideId: 'north', typeId: 'roof', startM: 2, upM: 1, widthM: 0.8, heightM: 1.2 }]
  it.each([
    ['along x', { ridgeAlong: 'x' }, {}], ['along y', { ridgeAlong: 'y' }, {}], ['with a roof window', { ridgeAlong: 'x', windows }, {}],
    ['turned by 90°', { ridgeAlong: 'x', windows }, { rotationClockwiseDegrees: 90 }]
  ])('is the heated gable to the last digit: %s', (_, slopes, patch) => {
    const levels = [level(2.5, 45, [opening('a', 'south')]), level(1.2, 20, [])], outline = box(0, 0, 8.7, 6.7)
    const mine = rectangle({ levels, ...patch, roof: { kind: 'UNHEATED_ATTIC', pitchDegrees: 45, openSlopes: { outline, ...slopes } } })
    const gable = rectangle({ levels, ...patch, roof: { kind: 'HEATED_GABLE', pitchDegrees: 45, ...slopes } })
    const { openSlopes, ...measured } = measureShape(mine)
    expect(openSlopes.attics).toEqual([])
    expect(measured).toEqual(measureShape(gable))
    // Without an attic no ceiling, attic or wall between them is asked.
    const bare = house => { for (const key of ['ceiling', 'attic', 'atticWall']) delete house.envelope[key] }
    expect(declared(mine, 'air-water', bare)).toEqual(declared(gable, 'air-water', bare))
  })

  it('gives the figures of the compact gable of one storey', async () => {
    const house = exampleHouse('air-water'), { geometry, envelope } = house
    Object.assign(house, { geometry: { ...without(geometry, 'heightM', 'shabM2', 'mainRooms'), widthM: 8, depthM: 6, kind: 'OCCUPIED_GABLE', storeys: 1, ridgeAxis: 'EAST_WEST',
      level: { eavesHeightM: 2.5, ridgeHeightM: 5.5, shabM2: 45, mainRooms: 4, source } } })
    delete house.limits
    Object.assign(envelope, { roofBoundary: { kind: 'OCCUPIED_GABLE' }, roof: { slopes: [envelope.roof, envelope.roof] }, windows: [{ facade: 'SOUTH', areaM2: 3, typeId: 'clear' }],
      bridges: [{ ...junctions.wallRoof, lengthM: 16 + 12 * diagonal }, { ...junctions.wallFloor, lengthM: 28 }, { ...junctions.outsideCorner, lengthM: 10 }, { ...junctions.ridge, lengthM: 8 }] })
    const shape = without(rectangle({ levels: [level(2.5, 45, [opening('a', 'south')], 4)], roof: open(box(0, 0, 8.7, 6.7)) }), 'intermediateFloorM')
    const [compact, mine] = [await figures(compile(house, climate)), await figures(ready(shape))]
    for (const [i, value] of compact.entries()) expect(Math.abs(mine[i] / value - 1)).toBeLessThan(1e-5)
  })
})

describe('beside the other parts of a shape', () => {
  it('has windows in its slopes, up to the wall of the attic, and none elsewhere', () => {
    const window = { id: 'r', sideId: 'inner-north', typeId: 'roof', startM: 4.3, upM: 1, widthM: 0.8, heightM: 1 }
    const { building: { envelope: { roofs, windows } } } = declared(ell({ roof: open(box(5.35, 0, 10.7, 5.7), 'x', { windows: [window] }) }))
    // The inner north side begins at the east gable. The rooms behind it end 5.35 m further on, at the attic.
    expect(windows.find(({ name }) => name === 'r')).toMatchObject({ inclination: 45, orientation: 'N' })
    expect(roofs.slice(0, 2).map(({ orientation, inclination, area }) => [orientation, inclination, Number(area.toFixed(9))]))
      .toEqual([['N', 45, Number((12.5 * diagonal - 0.8).toFixed(9))], ['S', 45, Number((12.5 * diagonal).toFixed(9))]])
    for (const [patch, words] of [[{ startM: 4.7 }, 'outside the slope'], [{ sideId: 'south', startM: 2 }, 'outside the slope'], [{ sideId: 'north' }, 'eaves'], [{ upM: 3 }, 'outside the slope']]) {
      expect(() => measureShape(ell({ roof: open(box(5.35, 0, 10.7, 5.7), 'x', { windows: [{ ...window, ...patch }] }) }))).toThrow(words)
    }
  })

  it('has windows in its gable up to the slope, also on one storey', () => {
    const tall = heightM => oneStorey({ levels: [level(2.5, 60, [opening('a', 'south'), opening('g', 'east', 2.35, { widthM: 1, heightM })], 4)] })
    // At 2 m from the inside of the wall the slope is at 4.5 m. The sill is at 0.5 m.
    expect(measureShape(tall(4)).walls.find(({ sideId }) => sideId === 'east').netM2).toBeCloseTo(12.5 + 6.25 - 4, 9)
    expect(() => measureShape(tall(4.1))).toThrow('shape.levels[0].openings')
    ready(tall(4))
  })

  it('stands with wall types, inner walls, a garage, soil, a sunspace and a neighbour', async () => {
    const [ground, upper] = ell().levels, shape = ell({
      levels: [ground, { ...upper, openings: [opening('b', 'south')] }],
      wallParts: [{ sideId: 'east', wallTypeId: 'other', startM: 0, widthM: 2.85, level: 1 }], innerWalls: [{ sideId: 'west', level: 1, lengthM: 2.4 }],
      garage: { sideId: 'east', startM: 0, widthM: 4, depthM: 5, heightM: 2.3, outerM2: 50 }, earth: { floorThicknessM: 0.3, sides: [{ sideId: 'west', heightM: 1 }] },
      sunspace: { sideId: 'south', startM: 0.5, widthM: 4, depthM: 2.5, heightM: 2.4, roofPitchDegrees: 5 }
    })
    shape.sides[4] = { id: 'north', beyond: 'HEATED_NEIGHBOUR' }
    // Half of the gable of 5 m has the other type: 2.5 × 2.4 m and half of 6.25 m².
    const [first, second] = measureShape(shape).typedWalls.filter(({ sideId, level }) => sideId === 'east' && level === 1)
    for (const { grossM2 } of [first, second]) expect(grossM2).toBeCloseTo(6 + 3.125, 9)
    const values = await figures(ready(shape, 'air-water', ({ envelope }) => {
      const glass = { uValue: 2.4, solarFactor: 0.5, lightFactor: 0.5, openShare: 0 }
      Object.assign(envelope, { wallTypes: { other: { uValue: 0.35, colorClass: 'MOYEN', source } }, garage: { aueInsulation: 'NON_INSULATED', uvUe: 3, source },
        sunspace: { walls: glass, roof: glass, floor: { uValue: 0.5, source }, source } })
    }))
    for (const value of values) expect(value).toBeGreaterThan(0)
  })

  it('has a neighbour against its gable, whose junctions go up both slopes', () => {
    const party = ell()
    party.sides[1] = { id: 'east', beyond: 'HEATED_NEIGHBOUR' }
    const plain = measureShape(ell()), joined = measureShape(party)
    expect(joined.partyWallsM2).toBeCloseTo(5 * 4.9 + 6.25, 9)
    expect(plain.grossWallsM2 - joined.grossWallsM2).toBeCloseTo(5 * 4.9 + 6.25, 9)
    close(joined.partyBridgesM, { wallRoof: 5 * diagonal, corners: 2 * 4.9, steps: 0 })
    // A joined house over the first 2 m of the gable, at 1.65 m from its inside corner, leaves an edge that ends at the slope.
    party.sides[1].neighbour = { startM: -1, widthM: 3, depthM: 8, heightM: 5 }
    expect(measureShape(party).partyBridgesM.steps).toBeCloseTo(4.9 + 1.65, 9)
    ready(party)
  })

  it('lies in an upper floor smaller than the ground floor, whose lower roof stays', async () => {
    const shape = rectangle({ lowerRoof: { kind: 'FLAT' }, roof: open(box(0, 0, 3.35, 6.7)) })
    shape.levels[1] = { ...level(2.5, 25, [opening('b', 'up-south')]), outline: box(0, 0, 5.7, 6.7), sides: sides('up-south', 'up-east', 'up-north', 'up-west') }
    const { volumeM3, bridgesM, openSlopes, step } = measureShape(shape)
    // 5 × 6 m upstairs, of which 3 m is open. 2.65 m of the ground floor is under the flat roof.
    close(openSlopes, { floorM2: 18, addedVolumeM3: 27 })
    close(openSlopes.attics[0], { ceilingM2: 12, outerM2: 12 * diagonal + 9, wallM2: 9 })
    close({ volumeM3, ...bridgesM }, { volumeM3: 48 * 2.5 + 30 * 2.5 + 27, wallRoof: 22 - 6 + 6 * diagonal, ridge: 3 })
    expect(step.lowerRoofM2).toBeCloseTo(6 * 2.65, 9)
    const flat = house => { house.envelope.lowerRoof = house.envelope.roof }
    const { roofs } = declared(shape, 'air-water', flat).building.envelope
    expect(roofs.map(({ inclination, area }) => [inclination, Number(area.toFixed(6))])).toEqual([[45, 9 * diagonal], [45, 9 * diagonal], [0, 15.9], [0, 12]].map(([tilt, area]) => [tilt, Number(area.toFixed(6))]))
    await cepOf(shape, 'air-water', flat)
    // The whole upper floor open, over a larger ground floor.
    shape.roof = open(box(0, 0, 5.7, 6.7))
    expect(declared(shape, 'air-water', flat).building.envelope.roofs.map(({ area }) => Number(area.toFixed(6)))).toEqual([15 * diagonal, 15 * diagonal, 15.9].map(area => Number(area.toFixed(6))))
    await cepOf(shape, 'air-water', flat)
  })

  it('gives the top of a garage or a sunspace its edge on a gable of one storey, which goes on above it', () => {
    const garage = (sideId, heightM) => oneStorey({ garage: { sideId, startM: 1, widthM: 3, depthM: 5, heightM, outerM2: 50 } })
    // Its two ends are 2.5 m high. Along the eaves the edge of the roof has a junction already.
    expect(measureShape(garage('east', 2.5)).garage.edgeM).toBeCloseTo(5 + 3, 9)
    expect(measureShape(garage('west', 2.5)).garage.edgeM).toBeCloseTo(5, 9)
    expect(() => measureShape(garage('east', 2.7))).toThrow('shape.garage.heightM')
    expect(measureShape(garage('west', 2.7)).garage.edgeM).toBeCloseTo(5, 9)
    const sunspace = sideId => oneStorey({ sunspace: { sideId, startM: 1, widthM: 3, depthM: 2, heightM: 2.5, roofPitchDegrees: 5 } })
    expect(measureShape(sunspace('east')).sunspace.edgeM).toBeCloseTo(8, 9)
    expect(measureShape(sunspace('west')).sunspace.edgeM).toBeCloseTo(5, 9)
  })

  it('goes into an RSEE and comes back with the b of its junction', () => {
    const { linearThermalBridges, walls } = importRsee(exportRsee(declared(ell())).xml).declaration.building.envelope
    expect(linearThermalBridges.at(-1)).toMatchObject({ bFactor: 0.95, psiValue: 0.04 })
    expect(walls.some(({ area, uValue }) => Math.abs(area - 6.25) < 1e-6 && uValue === 0.2)).toBe(true)
  })
})

describe('refuses', () => {
  const part = (outline, ridgeAlong) => ell({ roof: open(outline, ridgeAlong) })
  it.each([
    ['a part that stops before an eaves wall', part(box(5.7, 0, 10.7, 4)), 'outline', 'eaves wall'],
    ['a wing with its ridge across', part(box(5.7, 0, 10.7, 5.7), 'y'), 'outline', 'along that wing'],
    ['a wing with the corner of the L', part(box(0, 0, 10.7, 5.7)), 'outline', 'other wing meets its slope'],
    ['a part outside the house', part(box(6, 0, 12, 5.7)), 'outline', 'other wing meets its slope'],
    ['a gable wall that is left over', part(box(5.7, 0, 10.35, 5.7)), 'outline', 'both need rooms'],
    ['a shape that is no rectangle', part(corners([[5.7, 0], [10.7, 0], [10.7, 5.7], [6, 5.7]])), 'outline', 'one rectangle'],
    ['an L', part(ell().outline), 'outline', 'four corners'],
    ['another direction', part(box(5.7, 0, 10.7, 5.7), 'z'), 'ridgeAlong', 'x or y'],
    ['a field it does not know', ell({ roof: open(box(5.7, 0, 10.7, 5.7), 'x', { pitchDegrees: 30 }) }), 'pitchDegrees', 'field']
  ])('%s', (_, shape, field, words) => {
    let error
    try { measureShape(shape) } catch (caught) { error = caught }
    expect(error).toBeInstanceOf(HouseInputError)
    expect(error.issues[0].path).toBe('shape.roof.openSlopes.' + field)
    expect(error.issues[0].message.toLowerCase()).toContain(words)
  })

  it('a low ceiling beside it, and an open part under another roof', () => {
    expect(() => measureShape(ell({ levels: [ell().levels[0], level(1.5, 60, [])] }))).toThrow('1.80 m')
    expect(() => measureShape(ell({ roof: { ...open(box(5.7, 0, 10.7, 5.7)), kind: 'FLAT' } }))).toThrow('shape.roof')
  })

  it.each(['atticWall', 'ceiling', 'attic', 'roof', 'junctions.atticWallTop', 'junctions.atticWallFoot', 'junctions.ridge'])('a house without envelope.%s', name => {
    expect(() => declared(ell(), 'air-water', ({ envelope }) => {
      envelope.junctions = { ...envelope.junctions }
      if (name.startsWith('junctions.')) delete envelope.junctions[name.slice(10)]
      else delete envelope[name]
    })).toThrow('envelope.' + name)
  })

  it('a junction behind the attic that does not share its reduction', async () => {
    const declaration = declared(ell())
    const foot = declaration.building.envelope.linearThermalBridges.at(-1)
    foot.bFactor = foot.ratioPsiBoundary.b = foot.radiation.exposure.bEtNs = 0.5
    const { cep } = await simulate(compileDeclaration(declaration, climate), { indicators: ['cep'] })
    expect(cep.value).toBeUndefined()
    expect(JSON.stringify(cep)).toContain('A junction behind an attic has the thermal reduction of that attic.')
  })
})
