// AMB-116. "In the garage" is enough for a separate hot water tank of a described house.
import { describe, expect, it } from 'vitest'
import { compileDeclaration, compileShape, declaration, declareShape, exampleHouse, HouseInputError, simulate, siteOf, teachingClimate, tryCompile } from '../dist/index.js'

const source = 'test'
const corners = points => points.map(([xM, yM]) => ({ xM, yM }))
const junction = (psiValue, sf) => ({ psiValue, sfC: sf, sfE: sf, source })
const opening = (id, sideId) => ({ id, sideId, typeId: 'clear', startM: 1, sillM: 0.5, widthM: 1.4, heightM: 1 })
const outside = { kind: 'OUTSIDE_HEATED_VOLUME', bufferThermalCoefficient: 0.8, source }
const fan = { count: 1, mounting: 'CEILING_FIXED', period: 'DAY', control: 'MANUAL', maxFlow: 12000, maxPower: 40, flowStatus: 'CERTIFIED',
  powerStatus: 'CERTIFIED', source, basis: 'REFERENCE_EQUIPMENT',
  servedRoom: { kind: 'ENCLOSED_LIVING_ROOM', activity: 'DAY', id: 'living', area: 40, ceilingHeight: 2.5, source } }

/** Two storeys on an L with a garage in its hollow corner, electric heaters, single-flow extraction and a ceiling fan. */
function house(kind, location = 'GARAGE', withGarage = true) {
  const { envelope, ...rest } = exampleHouse('electric')
  delete rest.geometry
  delete rest.limits
  if (kind === 'heat pump') {
    rest.installation.domesticHotWater = globalThis.structuredClone(exampleHouse('air-air').installation.domesticHotWater)
    rest.scenario.actualEquipment.domesticHotWater = 'HEAT_PUMP_STORAGE'
  }
  Object.assign(rest.installation.domesticHotWater, { location })
  if (location !== 'HEATED_VOLUME') rest.installation.domesticHotWater.secondary.outsidePipe = { length: 2 }
  rest.scenario.actualEquipment.ceilingFans = 'CEILING_FAN'
  const garage = { sideId: 'inner-north', startM: 0, widthM: 5, depthM: 4, heightM: 2.6, outerM2: 9 * 2.5 + 20 }
  return { ...rest, ceilingFan: fan,
    shape: {
      outline: corners([[0, 0], [10.7, 0], [10.7, 5.7], [5.7, 5.7], [5.7, 9.7], [0, 9.7]]),
      sides: ['south', 'east', 'inner-north', 'inner-east', 'north', 'west'].map(id => ({ id, beyond: 'OUTSIDE' })),
      rotationClockwiseDegrees: 0, wallThicknessM: 0.35, source, roof: { kind: 'FLAT' }, intermediateFloorM: 0.3,
      levels: [{ heightM: 2.5, habitableM2: 62, mainRooms: 2, openings: [opening('a', 'south')] },
        { heightM: 2.4, habitableM2: 60, mainRooms: 2, openings: [opening('b', 'south')] }],
      ...(withGarage ? { garage } : {})
    },
    envelope: {
      ...Object.fromEntries(['wall', 'roof', 'slab', 'windowTypes'].map(key => [key, envelope[key]])),
      ...(withGarage ? { garage: { aueInsulation: 'INSULATED', uvUe: 3, source: 'measured garage' } } : {}),
      junctions: { wallRoof: junction(0.18, 0.005), wallFloor: junction(0.12, 0.003), outsideCorner: junction(0.08, 0.002),
        insideCorner: junction(0.1, 0.004), intermediateFloor: junction(0.2, 0.008) }
    } }
}
const climate = teachingClimate(siteOf(house('electric')))
const systemOf = target => target.installation.components.find(({ system }) => system?.location).system

describe.each(['electric', 'heat pump'])('the %s tank in the garage of a shape', kind => {
  it('takes the coefficient b of the garage', () => {
    const target = declareShape(house(kind), climate), { location, tank } = systemOf(target)
    // 22.5 m² of wall behind 42.5 m²: 0.53, third row of Table 5, Uv,ue = 3.
    expect(location).toEqual({ kind: 'OUTSIDE_HEATED_VOLUME', bufferThermalCoefficient: 0.8, source: 'Annexe IV §1.5.2, garage of the shape: measured garage' })
    if (kind === 'heat pump') expect(tank.position).toEqual({ kind: 'OUTSIDE_HEATED_VOLUME', bufferThermalCoefficient: 0.8 })
    const behind = target.building.envelope.walls.filter(({ bufferSpaceId }) => bufferSpaceId)
    for (const wall of behind) expect(wall.declaredEffectiveBoundary.bTherm).toBe(location.bufferThermalCoefficient)
  })

  it('takes the coefficient b that the wall and the floor over the garage share', () => {
    const box = (x1, y1) => corners([[0, 0], [x1, 0], [x1, y1], [0, y1]]), four = floor => ['s', 'e', 'n', 'w'].map(id => ({ id: floor + id, beyond: 'OUTSIDE' }))
    const described = house(kind), { shape, envelope } = described
    Object.assign(shape, { outline: box(6.7, 8.7), sides: four('ground-'), levels: [
      { heightM: 2.5, habitableM2: 45, mainRooms: 2, openings: [opening('a', 'ground-s')] },
      { heightM: 2.5, habitableM2: 90, mainRooms: 2, openings: [opening('b', 'upper-s')], outline: box(12.7, 8.7), sides: four('upper-') }] })
    shape.garage = { sideId: 'ground-e', startM: 0, widthM: 8.7, depthM: 6.5, heightM: 2.8, outerM2: 58 }
    envelope.garage = { aueInsulation: 'NON_INSULATED', uvUe: 3, source }
    envelope.garageCeiling = { uValue: 0.3, source }
    Object.assign(envelope.junctions, { roofStep: junction(0.3, 0.006), garageEdge: junction(0.15, 0.004), garageCeilingEdge: junction(0.25, 0.005) })
    const target = declareShape(described, climate), { floors, walls } = target.building.envelope
    const sheltered = [...floors, ...walls].filter(({ bufferSpaceId }) => bufferSpaceId)
    expect(sheltered.length).toBeGreaterThan(1)
    // Table 2, Uv,ue = 3: 20 m² of wall and 45.2 m² of floor behind 58 m², a ratio of 1.12.
    expect(systemOf(target).location.bufferThermalCoefficient).toBe(0.9)
    for (const part of sheltered) expect(part.declaredEffectiveBoundary.bTherm).toBe(systemOf(target).location.bufferThermalCoefficient)
  })

  it('gives the results of the same b written out, with heaters, extraction and a fan', async () => {
    const study = compileShape(house(kind), climate), report = await simulate(study, { hours: 'all' })
    for (const key of ['bbio', 'dh', 'cep']) expect(report[key].status, key).toBe('computed')
    const written = await simulate(compileShape(house(kind, outside), climate))
    const inside = await simulate(compileShape(house(kind, 'HEATED_VOLUME'), climate))
    const values = ({ bbio, dh, cep }) => [bbio.value, dh.value, cep.value]
    expect(values(report)).toEqual(values(written))
    expect(values(await simulate(compileDeclaration(declaration(study), climate)))).toEqual(values(report))
    expect(report.bbio.value).toBe(inside.bbio.value)
    expect(report.cep.value).toBeGreaterThan(inside.cep.value)
    let around = 0, residual = 0
    for (const { storage, outdoorC } of report.hours.energy) {
      around = Math.max(around, Math.abs(storage.ambientC - 0.8 * outdoorC - 0.2 * 23))
      residual = Math.max(residual, Math.abs(storage.conservationResidualWh))
    }
    expect(around).toBeLessThan(1e-9)
    expect(residual).toBeLessThan(1e-6)
    for (const left of ['AMB-118', 'AMB-119']) expect(report.assumptions.filter(({ source: from }) => from === left)).toHaveLength(kind === 'heat pump' ? 1 : 0)
  }, 180_000)

  it('is refused without a garage, and in a house without a shape', () => {
    const path = 'installation.domesticHotWater.location'
    const refusal = () => declareShape(house(kind, 'GARAGE', false), climate)
    expect(refusal).toThrow(HouseInputError)
    expect(refusal).toThrow(path + ' · The tank stands in the garage, but this shape has no garage.')
    const plain = exampleHouse('electric')
    plain.installation.domesticHotWater.location = 'GARAGE'
    expect(tryCompile(plain, climate).issues.map(issue => issue.path)).toContain(path)
  })
})
