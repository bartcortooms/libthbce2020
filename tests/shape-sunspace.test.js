import { describe, expect, it } from 'vitest'
import {
  compile, compileDeclaration, compileShape, declaration, declareShape, exampleFloorCet, exampleHouse, exampleShading, exportRsee, HouseInputError, measureShape,
  simulate, siteOf, teachingClimate
} from '../dist/index.js'
import { withPlants } from '../fast/bridge/test/plants.js'
import { loadFast } from '../fast/index.js'

const wallM = 0.35, source = 'test', radians = Math.PI / 180
const corners = points => points.map(([xM, yM]) => ({ xM, yM }))
const sides = (ids, patch = {}) => ids.map(id => ({ id, beyond: 'OUTSIDE', ...patch[id] }))
const junction = (psiValue, sf) => ({ psiValue, sfC: sf, sfE: sf, source })
const without = (value, ...keys) => Object.fromEntries(Object.entries(value).filter(([key]) => !keys.includes(key)))
const opening = (id, sideId, startM, widthM, heightM, sillM = 0.1) => ({ id, sideId, typeId: 'clear', startM, sillM, widthM, heightM })
const climateOf = house => teachingClimate(siteOf(house))
const names = ['south', 'east', 'north', 'west']

/** Against the south side: 5 m wide, 3 m deep, 2.40 m high at the wall and 2.10 m at the front. */
const tan = 0.1, roofPitchDegrees = Math.atan(tan) / radians
const sunspace = { sideId: 'south', startM: 2, widthM: 5, depthM: 3, heightM: 2.4, roofPitchDegrees }
/** The windows of the example house, 10 × 8 m inside, with that of 6 m² to the south behind the sunspace. */
const plain = (patch = {}) => ({
  outline: corners([[0, 0], [10.7, 0], [10.7, 8.7], [0, 8.7]]), sides: sides(names), rotationClockwiseDegrees: 0, wallThicknessM: wallM, source, roof: { kind: 'FLAT' },
  levels: [{ heightM: 2.5, habitableM2: 76, mainRooms: 4, openings: [
    opening('garden', 'south', 3, 3, 2), opening('w', 'west', 2, 1.25, 2), opening('e', 'east', 2, 1.25, 2), opening('n', 'north', 2, 1, 2)] }],
  ...patch
})
const against = (place = {}, patch = {}) => plain({ sunspace: { ...sunspace, ...place }, ...patch })
const glazed = () => ({
  walls: { uValue: 2, solarFactor: 0.55, lightFactor: 0.65, withBlinds: { solarFactor: 0.2, lightFactor: 0.25 }, openShare: 0.2 },
  roof: { uValue: 1.8, solarFactor: 0.5, lightFactor: 0.6, openShare: 0.1 },
  blinds: { place: 'OUTSIDE', windLimitMetersPerSecond: 15 }, stackHeightM: 1.5, floor: { uValue: 0.4, source }, source
})
function shaped(shape, space = glazed(), kind = 'electric') {
  const house = typeof kind === 'string' ? exampleHouse(kind) : kind, { envelope } = house
  return { ...without(house, 'geometry', 'envelope', 'limits'), shape, envelope: {
    ...Object.fromEntries(['wall', 'roof', 'slab', 'windowTypes'].map(key => [key, envelope[key]])), ...(space ? { sunspace: space } : {}),
    junctions: { wallRoof: junction(0.18, 0.005), wallFloor: junction(0.12, 0.003), outsideCorner: junction(0.08, 0.002), insideCorner: junction(0.1, 0.004),
      intermediateFloor: junction(0.2, 0.008), garageEdge: junction(0.15, 0.004), sunspaceEdge: junction(0.1, 0.003) } } }
}
const declared = (shape, space) => { const house = shaped(shape, space); return declareShape(house, climateOf(house)) }
const refusal = (shape, change) => {
  const house = shaped(shape)
  change?.(house)
  try { compileShape(house, climateOf(house)) } catch (error) {
    expect(error).toBeInstanceOf(HouseInputError)
    return error.issues[0]
  }
  return undefined
}
const horizonOf = plane => plane.environment.baySolar.azimuthalMasks
/** The middle of a sector, clockwise from the normal. */
const turn = i => (-175 + 10 * i) * radians

describe('a sunspace against the house', () => {
  it('is measured from its place', () => {
    const surfaces = measureShape(against())
    expect(surfaces.sunspace.floorM2).toBeCloseTo(15, 9)
    // The front, two trapeziums and the roof along its slope.
    expect(surfaces.sunspace.outerM2).toBeCloseTo(5 * 2.1 + 2 * 3 * 2.25 + 15 * Math.hypot(1, tan), 9)
    expect(surfaces.sunspace.wallM2).toBeCloseTo(5 * 2.4 - 6, 9)
    expect(surfaces.sunspace.edgeM).toBeCloseTo(2 * 2.4 + 5, 9)
    expect(surfaces.sunspace.windowIds).toEqual(['garden'])
    // It is outside the heated volume.
    expect(without(surfaces, 'sunspace')).toEqual(measureShape(plain()))
  })

  it('counts only the wall of the rooms, up to their ceiling', () => {
    // The whole side is 10.70 m outside and 10 m inside. No edge is left on the wall.
    const { wallM2, edgeM } = measureShape(against({ startM: 0, widthM: 10.7, heightM: 2.5 })).sunspace
    expect(wallM2).toBeCloseTo(25 - 6, 9)
    expect(edgeM).toBe(0)
  })

  it('turns its planes with the house', () => {
    const { planes } = declared(against({}, { rotationClockwiseDegrees: 30 })).building.solarizedBuffers[0]
    expect(planes.map(({ id }) => id)).toEqual(['sunspace-front', 'sunspace-left', 'sunspace-right', 'sunspace-roof'])
    // Clockwise from the north: the south side now looks to 210°. Its left end, as seen from outside, looks west.
    for (const [i, azimuth] of [210, 300, 120, 210].entries()) expect(planes[i].azimuthDegrees).toBeCloseTo(azimuth, 9)
    expect(planes.map(({ inclinationDegrees }) => inclinationDegrees)).toEqual([90, 90, 90, roofPitchDegrees])
  })

  it('takes the wall and the window behind it out of the open air', () => {
    const { building, installation, assumptions } = declared(against())
    const { walls, windows, linearThermalBridges } = building.envelope, [space] = building.solarizedBuffers
    const wall = walls.find(({ id }) => id.endsWith('-south-0-sunspace')), window = windows.find(({ name }) => name === 'garden')
    expect(space.interfaceIds).toEqual([wall.id, window.id])
    expect(walls.find(({ id }) => id.endsWith('-south-0')).area).toBeCloseTo(25 - 12, 9)
    // 1 / (1/0.23 + 0.13 − 0.04) = 0.225. Annexe IV Formula 259 with α = 0.6: c = αU × 0.04, e = αU/(1 + 0.03U) × 0.07.
    expect(wall).toMatchObject({ uValue: 0.23, declaredEffectiveBoundary: { kind: 'DECLARED_EFFECTIVE', bVoute: 0 } })
    expect(wall.declaredEffectiveBoundary.sfC).toBeCloseTo(0.6 * 0.23 * 0.04, 12)
    expect(wall.declaredEffectiveBoundary.sfE).toBeCloseTo(0.6 * 0.23 / 1.0069 * 0.07, 12)
    // Annexe III §5.13.1: people open windows to the open air only.
    const { dh, thc } = installation.house, open = windows.filter(({ name }) => name !== 'garden').map(({ id }) => id)
    expect([dh.bayOpenings.bayIds, thc.bayOpenings.bayIds, thc.initialCheckpoint.state.openingStates.map(({ bayId }) => bayId)]).toEqual([open, open, open])
    // Every junction keeps one surface outdoors or on the ground (Annexe IV §1.3.4).
    expect(linearThermalBridges.every(({ bFactor }) => bFactor === 1)).toBe(true)
    expect(linearThermalBridges.at(-1)).toMatchObject({ psiValue: 0.1, length: 9.8 })
    expect(assumptions.some(({ inputPath }) => inputPath === 'building.solarizedBuffers[0].planes[0].solarProtected')).toBe(true)
  })

  it('leaves no outdoor wall where it covers a whole side', () => {
    const { walls } = declared(against({ startM: 0, widthM: 10.7, heightM: 2.5 })).building.envelope
    expect(walls.map(({ name }) => name).sort()).toEqual([...names].sort())
    expect(walls.find(({ name }) => name === 'south')).toMatchObject({ area: 19, declaredEffectiveBoundary: { bTherm: 1 } })
  })

  it('uses the default air of the method, or the declared one, and no blinds where there are none', () => {
    const [space] = declared(against()).building.solarizedBuffers, bare = glazed()
    expect(space).toMatchObject({ baseAirflow: { kind: 'SOURCE_1_M3_PER_H_M2' }, protection: { location: 'EXTERIOR', windLimitMetersPerSecond: 15 } })
    // Only the upright glass has blinds.
    expect(space.planes[3]).toMatchObject({ solarUnprotected: 0.5, solarProtected: 0.5, lightProtected: 0.6 })
    delete bare.blinds
    delete bare.walls.withBlinds
    delete bare.stackHeightM
    bare.walls.openShare = bare.roof.openShare = 0
    const [shut] = declared(against(), { ...bare, airflowM3PerH: 40 }).building.solarizedBuffers
    expect(shut).toMatchObject({ baseAirflow: { kind: 'DECLARED', cubicMetersPerHour: 40 }, protection: { location: 'NONE' }, stackHeightM: 0 })
    expect(shut.planes[0]).toMatchObject({ solarProtected: 0.55, maximumOpeningRatio: 0 })
  })
})

/** Ends: the middle of a trapezium of 2.40 m and 2.10 m over a depth of 3 m. */
const endOutM = 3 * (2.4 + 2 * 2.1) / (3 * 4.5), endUpM = (2.4 ** 2 + 2.4 * 2.1 + 2.1 ** 2) / (3 * 4.5)
/** What the house, 10.70 m long and 2.50 m high, hides of the sky. The eye stands before its wall and looks away from it at `away` radians. */
const houseAngle = (away, outM, upM, leftM, rightM) => {
  // `away` is measured clockwise from the direction of the garden. The wall is behind, so its cosine is negative.
  const back = -Math.cos(away)
  if (back <= 1e-9) return 0
  const far = outM / back, sideways = -far * Math.sin(away)
  return sideways >= -leftM && sideways <= rightM ? Math.atan((2.5 - upM) / far) / radians : 0
}
const houseMask = (out, up, atM, normal, upright = true) => [{ kind: 'permanent', horizon: Array.from({ length: 36 }, (_, i) =>
  upright && Math.cos(turn(i)) < 0 ? 0 : houseAngle(turn(i) + normal, out, up, atM, 10.7 - atM)) }]
const close = (masks, wanted) => {
  expect(masks.map(({ kind }) => kind)).toEqual(wanted.map(({ kind }) => kind))
  for (const [m, { horizon }] of wanted.entries()) for (const [i, angle] of horizon.entries()) expect(masks[m].horizon[i], 'sector ' + i).toBeCloseTo(angle, 8)
}

describe('what shades a sunspace', () => {
  it('is the house behind it', () => {
    const [front, left, right, roof] = declared(against()).building.solarizedBuffers[0].planes
    // The front looks away from the house, and the roof has it at its back.
    expect(horizonOf(front)).toEqual([])
    close(horizonOf(left), houseMask(endOutM, endUpM, 2, 90 * radians))
    close(horizonOf(right), houseMask(endOutM, endUpM, 7, -90 * radians))
    close(horizonOf(roof), houseMask(1.5, 2.25, 4.5, 0, false))
  })

  it('is the obstacle of its side, nearer by its depth, and before an end that of the side of the house that faces the same way', () => {
    const obstacle = { distanceM: 10, heightM: 6 }, trees = { distanceM: 5, heightM: 7, leaves: { fromHour: 2500, toHour: 7300 } }
    const { building } = declared(against({}, { sides: sides(names, { south: { obstacle }, west: { obstacle: trees } }) }))
    const [front, left, right, roof] = building.solarizedBuffers[0].planes
    const row = (above, distanceM, away) => Array.from({ length: 36 }, (_, i) => Math.max(0, Math.atan(above * Math.cos(turn(i) + away) / distanceM) / radians))
    const permanent = horizon => ({ kind: 'permanent', horizon })
    close(horizonOf(front).slice(0, 1), [permanent(row(6 - 1.05, 7, 0))])
    close(horizonOf(roof).slice(0, 1), [permanent(row(6 - 2.25, 8.5, 0))])
    close(horizonOf(right).slice(0, 1), [permanent(row(6 - endUpM, 10 - endOutM, -90 * radians))])
    expect(horizonOf(right)).toHaveLength(2)
    // The trees stand 5 m from the west side, and the end of the sunspace 2 m further.
    close(horizonOf(left).slice(0, 2), [permanent(row(6 - endUpM, 10 - endOutM, 90 * radians)), { kind: 'deciduous', horizon: row(7 - endUpM, 7, 0) }])
    expect(horizonOf(left)[1]).toMatchObject({ vegetationStart: 2500, vegetationEnd: 7300 })
    // What stands behind the sunspace keeps its own horizon, from its own middle: the window at 1.10 m, the wall at 1.20 m.
    close(building.envelope.windows[0].baySolar.azimuthalMasks, [permanent(row(6 - 1.1, 10, 0))])
    close(building.envelope.walls.find(({ id }) => id.endsWith('sunspace')).declaredEffectiveBoundary.azimuthalMasks, [permanent(row(6 - 1.2, 10, 0))])
  })

  it('is a garage beside it', () => {
    const garage = { sideId: 'south', startM: 8, widthM: 3, depthM: 6, heightM: 2.5, outerM2: 50 }
    const house = shaped(against({}, { garage }))
    house.envelope.garage = { aueInsulation: 'NON_INSULATED', uvUe: 3, source }
    const [, left, right] = declareShape(house, climateOf(house)).building.solarizedBuffers[0].planes
    // Straight ahead of the right end, sector 18 at 5°, the garage is 1 m away. The other end does not see it.
    expect(horizonOf(right)[0].horizon[18]).toBeCloseTo(Math.atan((2.5 - endUpM) * Math.cos(5 * radians)) / radians, 8)
    close(horizonOf(left), houseMask(endOutM, endUpM, 2, 90 * radians))
  })
})

/** The same house, as a compact rectangle with its sunspace written by hand into the full declaration. */
function byHand(kind, space) {
  const house = exampleHouse(kind), bridge = (psiValue, sf, lengthM) => ({ ...junction(psiValue, sf), lengthM })
  house.envelope.bridges = [bridge(0.18, 0.005, 36), bridge(0.12, 0.003, 36), bridge(0.08, 0.002, 10), bridge(0.1, 0.003, 9.8)]
  const target = declaration(compile(house, climateOf(house))), { building } = target, { walls, windows } = building.envelope
  const south = walls.find(({ orientation }) => orientation === 'S'), window = windows.find(({ orientation }) => orientation === 'S')
  south.area -= 6
  walls.push({ id: 'behind', name: 'behind', groupId: south.groupId, area: 6, orientation: 'S', inclination: 90, uValue: 0.23,
    declaredEffectiveBoundary: { kind: 'DECLARED_EFFECTIVE', factorSource: 'DECLARED', azimuthalMasks: [], nearMasks: [], bTherm: 1, bSolar: 1, bVoute: 0,
      sfC: 0.6 * 0.23 * 0.04, sfE: 0.6 * 0.23 / 1.0069 * 0.07 } })
  for (const field of ['uValue', 'declaredEffectiveBoundary.sfC', 'declaredEffectiveBoundary.sfE']) {
    target.assumptions.push({ inputPath: `building.envelope.walls[4].${field}`, componentId: 'behind', basis: 'SOURCE_DECLARATION', source, description: field })
  }
  const plane = (id, areaM2, inclinationDegrees, azimuthDegrees, { uValue, solarFactor, lightFactor, withBlinds, openShare }, masks) => ({
    id, areaM2, uValueWPerM2K: uValue, inclinationDegrees, azimuthDegrees, solarUnprotected: solarFactor, lightUnprotected: lightFactor,
    solarProtected: withBlinds?.solarFactor ?? solarFactor, lightProtected: withBlinds?.lightFactor ?? lightFactor, maximumOpeningRatio: openShare,
    environment: { revealNearMask: { kind: 'none' }, bareLight: { kind: 'declared-integrated', tliSp: lightFactor, tlidSp: 0 },
      baySolar: { exposure: 'EXTERIOR_AIR', bSolar: 1, nearMasks: [], azimuthalMasks: masks } }
  })
  const start = { origin: source, previousGroupOperativeC: { [south.groupId]: 19 }, previousReferenceC: 10, previousProtectionRatio: 0, previousRequestedOpeningRatio: 0 }
  building.solarizedBuffers = [{ id: 'veranda', floorAreaM2: 15, floorUValueWPerM2K: 0.4, planes: [
    plane('front', 10.5, 90, 180, space.walls, []), plane('west', 6.75, 90, 270, space.walls, houseMask(endOutM, endUpM, 2, 90 * radians)),
    plane('east', 6.75, 90, 90, space.walls, houseMask(endOutM, endUpM, 7, -90 * radians)), plane('roof', 15 * Math.hypot(1, tan), roofPitchDegrees, 180, space.roof, houseMask(1.5, 2.25, 4.5, 0, false))
  ], linkedGroupIds: [south.groupId], interfaceIds: ['behind', window.id], protection: { location: 'EXTERIOR', windLimitMetersPerSecond: 15 }, stackHeightM: 1.5,
  baseAirflow: { kind: 'DECLARED', cubicMetersPerHour: 15 }, nightEligibleOpeningFraction: 1, startupByMode: { TH_B: start, TH_C: start, TH_D: start } }]
  const { dh, thc } = target.installation.house, direct = id => id !== window.id
  for (const part of [dh, thc]) part.bayOpenings.bayIds = part.bayOpenings.bayIds.filter(direct)
  dh.bayOpenings.initialTemperatureOnlyRatios = dh.bayOpenings.initialTemperatureOnlyRatios.filter(({ bayId }) => direct(bayId))
  thc.initialCheckpoint.state.openingStates = thc.initialCheckpoint.state.openingStates.filter(({ bayId }) => direct(bayId))
  return compileDeclaration(target, climateOf(house))
}
const figures = async study => {
  const report = await simulate(study)
  return ['bbio', 'dh', 'cep'].map(key => report[key].value ?? JSON.stringify(report[key]))
}

/** Plants on every wall that takes sunlight, behind the glass too. */
function planted(study) {
  const full = declaration(study)
  expect(withPlants(full.building)).toBeGreaterThan(1)
  // The Cep follows drawn walls to their colours otherwise. These have finished values.
  full.cep.thermalInputRoute = { kind: 'FINISHED_VALUES_NOT_CHECKED_2026', appliesToPartId: full.building.id, source }
  return compileDeclaration(full, study.climate)
}

describe('the three figures of a house with a sunspace', () => {
  it.each(['electric', 'air-air'])('are those of the same house as a full Building: %s', async kind => {
    const house = shaped(against(), glazed(), kind), fast = await loadFast(), own = compileShape(house, climateOf(house))
    // The first house has plants on its walls.
    const change = kind === 'electric' ? planted : same => same, study = change(own)
    const [full, mine, bare] = [await figures(change(byHand(kind, glazed()))), await figures(study), await figures(compileShape(shaped(plain(), null, kind), climateOf(house)))]
    for (const [i, value] of full.entries()) {
      expect(Math.abs(mine[i] / value - 1)).toBeLessThan(1e-5)
      expect(Math.abs(bare[i] / value - 1)).toBeGreaterThan(1e-3)
    }
    // The fast calculation has the same year, with walls that open.
    for (const [i, key] of ['bbio', 'dh', 'cep'].entries()) expect(fast[key](study)[key]).toBeCloseTo(mine[i], 5)
  })

  it('exist when every window looks on the sunspace', async () => {
    const shape = against({ heightM: 2.5 })
    shape.levels[0].openings.length = 1
    const house = shaped(shape, glazed(), 'air-water'), target = declareShape(house, climateOf(house))
    expect([target.installation.house.dh.bayOpenings, target.installation.house.thc.bayOpenings]).toEqual(['NONE', 'NONE'])
    expect(await figures(compileDeclaration(target, climateOf(house)))).toEqual([expect.any(Number), expect.any(Number), expect.any(Number)])
  })

  it('exist with shut glass without blinds, which passes 100 °C in the teaching summer', async () => {
    const pane = { uValue: 2, solarFactor: 0.75, lightFactor: 0.8, openShare: 0 }
    const house = shaped(against(), { walls: pane, roof: pane, floor: { uValue: 0.4, source }, source })
    const report = await simulate(compileShape(house, climateOf(house)), { indicators: ['bbio', 'dh'] })
    expect([report.bbio.status, report.dh.status]).toEqual(['computed', 'computed'])
  })
})

describe('a sunspace that is refused', () => {
  const at = (path, message) => ({ path: expect.stringContaining(path), message: expect.stringContaining(message) })
  const garage = { sideId: 'south', startM: 6, widthM: 4, depthM: 6, heightM: 2.4, outerM2: 50 }
  const upstairs = { intermediateFloorM: 0.3, levels: [...plain().levels, { heightM: 2.5, habitableM2: 70, mainRooms: 2, openings: [] }] }
  const hollow = { outline: corners([[0, 0], [10.7, 0], [10.7, 5.7], [5.7, 5.7], [5.7, 9.7], [0, 9.7]]), sides: sides(['south', 'east', 'inner-north', 'inner-east', 'north', 'west']),
    levels: [{ heightM: 2.5, habitableM2: 60, mainRooms: 4, openings: [opening('w', 'west', 2, 1.25, 2)] }] }

  it.each([
    ['wider than its side', against({ widthM: 9 }), 'shape.sunspace.widthM', 'past the end'],
    ['starting before its side', against({ startM: -1 }), 'shape.sunspace.startM', '0 or more'],
    ['on an unknown side', against({ sideId: 'garden' }), 'shape.sunspace.sideId', 'Name a side'],
    ['on a party wall', against({ sideId: 'west' }, { sides: sides(names, { west: { beyond: 'HEATED_NEIGHBOUR' } }), levels: [{ ...plain().levels[0], openings: [] }] }), 'shape.sunspace.sideId', 'party wall'],
    ['over the garage', against({}, { garage }), 'shape.sunspace', 'garage'],
    ['against the garage', against({}, { garage: { ...garage, startM: 7, widthM: 3 } }), 'shape.sunspace', 'garage'],
    ['against two walls of a hollow corner', against({ sideId: 'inner-north', startM: 1, widthM: 4 }, hollow), 'shape.sunspace', 'second side'],
    ['heated', against({ heated: true }), 'shape.sunspace.heated', 'room of the house'],
    ['with an unknown field', against({ outerM2: 40 }), 'shape.sunspace.outerM2', 'Unexpected'],
    ['with half a window behind it', against({ startM: 4 }), 'shape.levels[0].openings[0]', 'partly'],
    ['with the top of a window above it', against({ heightM: 2 }), 'shape.levels[0].openings[0]', 'partly'],
    ['along the upper floor', against({ heightM: 3 }, upstairs), 'shape.sunspace.heightM', 'above the ground floor'],
    ['under a roof that reaches the ground', against({ roofPitchDegrees: 45 }), 'shape.sunspace.roofPitchDegrees', 'reaches the ground'],
    ['with the obstacle in it', against({}, { sides: sides(names, { south: { obstacle: { distanceM: 2, heightM: 5 } } }) }), 'shape.sides[0].obstacle.distanceM', 'in the sunspace']
  ])('%s', (_, shape, path, message) => expect(refusal(shape)).toMatchObject(at(path, message)))

  const space = change => house => change(house.envelope.sunspace)
  it.each([
    ['no envelope', house => { delete house.envelope.sunspace }, 'envelope.sunspace', 'needs'],
    ['no edge junction', house => { delete house.envelope.junctions.sunspaceEdge }, 'junctions.sunspaceEdge', 'needs'],
    ['blinds without their factors', space(item => { delete item.walls.withBlinds }), 'envelope.sunspace.blinds', 'together'],
    ['outside blinds without a wind limit', space(item => { delete item.blinds.windLimitMetersPerSecond }), 'windLimitMetersPerSecond', 'no value'],
    ['openings without their height', space(item => { delete item.stackHeightM }), 'envelope.sunspace.stackHeightM', 'opens'],
    ['a factor above 1', space(item => { item.roof.solarFactor = 1.2 }), 'envelope.sunspace.roof.solarFactor', '0 to 1'],
    ['a floor without a U', space(item => { delete item.floor }), 'envelope.sunspace.floor.uValue', 'floor'],
    ['mostly opaque walls', space(item => { item.walls.lightFactor = 0; item.walls.withBlinds.lightFactor = 0 }), 'envelope.sunspace', 'no light'],
    ['a venetian blind behind it', house => {
      house.envelope.windowTypes = { ...house.envelope.windowTypes, slats: { ...exampleShading().envelope.windowTypes.clear, pmType: 'store_venitien' } }
      Object.assign(house.shape.levels[0].openings[0], { typeId: 'slats' })
    }, 'shape.levels[0].openings[0].typeId', 'venetian']
  ])('with %s', (_, change, path, message) => expect(refusal(against(), change)).toMatchObject(at(path, message)))

  it('with a water heater that takes its air', () => {
    // Annexe III §5.4, p. 124: such a unit cannot use the air of a solarised space.
    const house = shaped(against(), glazed(), exampleFloorCet())
    house.installation.domesticHotWater.generator.upstreamSource = 'SUNSPACE'
    expect(() => compileShape(house, climateOf(house))).toThrow('upstreamSource')
  })

  it('by the RSEE export, which has no place for it yet', () => {
    const target = declared(against())
    expect(() => exportRsee(target)).toThrow('building.envelope.walls[4].declaredEffectiveBoundary')
  })
})
