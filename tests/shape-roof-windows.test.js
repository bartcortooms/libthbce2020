import { describe, expect, it } from 'vitest'
import { compileShape, declareShape, exampleHouse, exportRsee, HouseInputError, importRsee, measureShape, simulate, siteOf, teachingClimate } from '../dist/index.js'

const wallM = 0.35
const junction = (psiValue, sf) => ({ psiValue, sfC: sf, sfE: sf, source: 'test' })
const opening = (id, sideId, areaM2, heightM = 1.25, startM = 1, sillM = 0.5) => ({ id, sideId, typeId: 'clear', startM, sillM, widthM: areaM2 / heightM, heightM })
/** 8 × 6 m inside, knee walls of 1 m, slopes of 45°: each slope is 8 × 3√2 m and the ridge stands at 4 m. */
const shape = (windows, patch = {}) => ({
  outline: [[0, 0], [8.7, 0], [8.7, 6.7], [0, 6.7]].map(([xM, yM]) => ({ xM, yM })), rotationClockwiseDegrees: 0, wallThicknessM: wallM,
  sides: ['south', 'east', 'north', 'west'].map(id => ({ id, beyond: 'OUTSIDE' })), intermediateFloorM: 0.3, source: 'test',
  levels: [
    { heightM: 2.5, habitableM2: 45, mainRooms: 2, openings: [opening('a', 'south', 8, 2), opening('b', 'west', 3), opening('c', 'east', 3), opening('d', 'north', 2)] },
    { heightM: 1, habitableM2: 30, mainRooms: 2, openings: [opening('e', 'east', 2, 1.25, 2.5, 0.9)] }
  ],
  roof: { kind: 'HEATED_GABLE', pitchDegrees: 45, ridgeAlong: 'x', ...(windows ? { windows } : {}) }, ...patch
})
const north = { id: 'r1', sideId: 'north', typeId: 'roof', startM: 2, upM: 1, widthM: 0.8, heightM: 1.2 }
const south = { ...north, id: 'r2', sideId: 'south', startM: 4 }
function shaped(described) {
  const house = exampleHouse('air-water'), { envelope, ...rest } = house, { clear } = envelope.windowTypes
  delete rest.geometry
  return { ...rest, shape: described, envelope: {
    wall: envelope.wall, roof: envelope.roof, slab: envelope.slab,
    windowTypes: { clear, roof: { ...clear, uValue: 1.2, inSlope: { uHorizontal: 1.6 * 1.2 } } },
    junctions: { wallRoof: junction(0.18, 0.005), wallFloor: junction(0.12, 0.003), outsideCorner: junction(0.08, 0.002),
      intermediateFloor: junction(0.2, 0.008), ridge: junction(0.05, 0.002) }
  } }
}
const climate = teachingClimate(siteOf(exampleHouse('air-water')))
const declared = described => declareShape(shaped(described), climate).building.envelope

describe('windows in the slopes of a heated gable', () => {
  it('takes them out of their slope, with the tilt, the bearing and the U of that tilt', () => {
    const { windows, roofs } = declared(shape([north, south, { ...south, id: 'r3', startM: 6 }]))
    const [r1, r2] = ['r1', 'r2'].map(id => windows.find(({ name }) => name === id))
    expect(r1).toMatchObject({ inclination: 45, orientation: 'N' })
    expect(r2).toMatchObject({ inclination: 45, orientation: 'S' })
    expect(r1.area).toBeCloseTo(0.96, 12)
    // Halfway between 30° and 60°: the mean of 1.20 upright and 1.92 flat (Annexe III Eq. 207, Annexe IV Formula 3).
    expect(r1.uValue).toBeCloseTo(1.56, 12)
    const slope = facing => roofs.find(({ orientation }) => orientation === facing).area
    expect(slope('N')).toBeCloseTo(24 * Math.SQRT2 - 0.96, 9)
    expect(slope('S')).toBeCloseTo(24 * Math.SQRT2 - 1.92, 9)
    expect(windows.filter(({ inclination }) => inclination === 90)).toHaveLength(5)
  })

  it('measures them, and leaves the walls and the gross roof as they were', () => {
    const plain = measureShape(shape()), glazed = measureShape(shape([north, south]))
    expect(glazed).toEqual({ ...plain, windowsM2: glazed.windowsM2, roofWindowsM2: glazed.roofWindowsM2 })
    expect(glazed.roofWindowsM2).toBeCloseTo(1.92, 12)
    expect(glazed.windowsM2 - plain.windowsM2).toBeCloseTo(1.92, 12)
    expect(plain.roofWindowsM2).toBeUndefined()
  })

  it.each([[20, 1.92], [40, 1.92 - 0.24], [59, 1.2 + 0.024]])('gives the U of a slope of %s°', (pitchDegrees, uValue) => {
    const described = shape([{ ...north, upM: 0.5 }])
    described.roof.pitchDegrees = pitchDegrees
    Object.assign(described.levels[1], { openings: [], habitableM2: 1 })
    expect(declared(described).windows.find(({ name }) => name === 'r1').uValue).toBeCloseTo(uValue, 12)
  })

  it('turns them with the house', () => {
    const { windows, roofs } = declared(shape([north], { rotationClockwiseDegrees: 90 }))
    expect(windows.find(({ name }) => name === 'r1').orientation).toBe('E')
    expect(roofs.find(({ orientation }) => orientation === 'E').area).toBeCloseTo(24 * Math.SQRT2 - 0.96, 9)
  })

  it('sees the obstacle of its side from its own middle', () => {
    const described = shape([south])
    described.sides[0].obstacle = { distanceM: 10, heightM: 12 }
    const { windows } = declared(described), middleM = 1.6 * Math.SQRT1_2
    // Its middle is 1.6 m up the slope, above 2.5 + 0.3 + 1 m, and as far behind the inside of the wall as it is above the eaves.
    const expected = Math.atan((12 - 3.8 - middleM) * Math.cos(5 * Math.PI / 180) / (10 + 0.35 + middleM)) * 180 / Math.PI
    const [{ horizon }] = windows.find(({ name }) => name === 'r2').baySolar.azimuthalMasks
    expect(horizon[17]).toBeCloseTo(expected, 9)
    expect(horizon[0]).toBe(0)
  })

  it('gives the three figures, and more sun from the south than from the north', async () => {
    const run = async windows => simulate(compileShape(shaped(shape(windows)), climate))
    const [facingSouth, facingNorth] = [await run([south]), await run([north])]
    for (const report of [facingSouth, facingNorth]) for (const key of ['bbio', 'dh', 'cep']) expect(report[key].value).toBeGreaterThan(0)
    const heating = ({ bbio }) => bbio.detail.components.heatingNeeds
    expect(heating(facingSouth)).toBeLessThan(heating(facingNorth))
    expect(facingSouth.dh.value).toBeGreaterThan(facingNorth.dh.value)
  })

  it('have exactly the tilt of their slope in a house of any size and pitch, so that Cep is calculated', async () => {
    const outlineOf = (w, d) => [[0, 0], [w, 0], [w, d], [0, d]].map(([xM, yM]) => ({ xM, yM }))
    for (const [w, d] of [[12, 9], [10, 8], [8.7, 6.7], [11.3, 7.9]]) for (const pitchDegrees of [33, 40, 45, 52.5]) {
      const described = shape([{ ...north, upM: 0.5 }], { outline: outlineOf(w, d) })
      described.roof.pitchDegrees = pitchDegrees
      Object.assign(described.levels[1], { openings: [], habitableM2: 1 })
      const { roofs, windows } = declared(described)
      expect([...roofs.map(({ inclination }) => inclination), windows.find(({ name }) => name === 'r1').inclination]).toEqual([pitchDegrees, pitchDegrees, pitchDegrees])
    }
    const { cep } = await simulate(compileShape(shaped(shape([north], { outline: outlineOf(12, 9) })), climate))
    expect(cep.value).toBeGreaterThan(0)
  })

  it('stand beside a neighbour against a gable, with the junctions of the shared wall', async () => {
    const joined = windows => {
      const described = shape(windows)
      described.sides[1] = { id: 'east', beyond: 'HEATED_NEIGHBOUR' }
      for (const level of described.levels) level.openings = level.openings.filter(({ sideId }) => sideId !== 'east')
      return described
    }
    const plain = measureShape(joined()), glazed = measureShape(joined([north]))
    // The gable is 6 m wide and 3.5 m high below two rakes of 3√2 m. The floor between the levels keeps 28 − 6 m.
    expect(glazed.partyBridgesM).toEqual({ wallFloor: expect.closeTo(6, 9), wallRoof: expect.closeTo(6 * Math.SQRT2, 9), corners: expect.closeTo(7, 9), lowerWallRoof: 0, recesses: 0, steps: 0 })
    expect(glazed.bridgesM.intermediateFloor).toBeCloseTo(22, 9)
    expect(glazed).toEqual({ ...plain, windowsM2: glazed.windowsM2, roofWindowsM2: glazed.roofWindowsM2 })
    expect(glazed.roofWindowsM2).toBeCloseTo(0.96, 12)
    const input = shaped(joined([north]))
    const lost = () => declareShape(input, climate).building.envelope.linearThermalBridges.reduce((sum, { psiValue, length }) => sum + psiValue * length, 0)
    const before = lost()
    input.envelope.junctions.partyWallRoof = junction(0.08, 0)
    expect(before - lost()).toBeCloseTo(6 * Math.SQRT2 * 0.1, 9)
    const { windows, roofs } = declareShape(input, climate).building.envelope
    expect(windows.find(({ name }) => name === 'r1')).toMatchObject({ inclination: 45, orientation: 'N' })
    expect(roofs.find(({ orientation }) => orientation === 'N').area).toBeCloseTo(24 * Math.SQRT2 - 0.96, 9)
    const report = await simulate(compileShape(input, climate))
    for (const key of ['bbio', 'dh', 'cep']) expect(report[key].value).toBeGreaterThan(0)
  })

  it('goes into an RSEE and comes back with its tilt and its U', () => {
    const { xml } = exportRsee(declareShape(shaped(shape([north])), climate))
    const { windows } = importRsee(xml).declaration.building.envelope
    const back = windows.find(({ inclination }) => inclination !== 90)
    expect(back.inclination).toBe(45)
    expect(back.uValue).toBeCloseTo(1.56, 9)
  })

  it.each([
    ['one past the ridge', [{ ...north, upM: 3.2 }], 'outside the slope'],
    ['one past the gable', [{ ...north, startM: 8 }], 'outside the slope'],
    ['one above a gable wall', [{ ...north, sideId: 'east' }], 'eaves'],
    ['two in the same place', [north, { ...north, id: 'r2', startM: 2.5 }], 'over another'],
    ['an id that is taken', [{ ...north, id: 'a' }], 'own id']
  ])('refuses %s', (_, windows, words) => {
    expect(() => measureShape(shape(windows))).toThrow(HouseInputError)
    expect(() => measureShape(shape(windows))).toThrow(words)
  })

  it('refuses them in another roof, and a product without its U laid flat', () => {
    expect(() => measureShape(shape(undefined, { roof: { kind: 'UNHEATED_ATTIC', pitchDegrees: 45, windows: [north] } }))).toThrow('windows')
    const house = shaped(shape([north]))
    delete house.envelope.windowTypes.roof.inSlope
    expect(() => declareShape(house, climate)).toThrow('laid flat')
  })
})
