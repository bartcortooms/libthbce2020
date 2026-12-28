import { describe, expect, it } from 'vitest'
import {
  HouseInputError, authorBioclimatic, buriedWall, climateZoneFor, compile, compileBioclimatic, departmentClimateZones,
  distancesToMaxima, dryAirDensity, exampleHouse, exampleShell, houseCeilings, hygieneFlows, simulate, siteOf,
  crawlSpaceFloor, slabOnGround, teachingClimate
} from 'libthbce2020'

const plain = value => expect(JSON.parse(JSON.stringify(value))).toStrictEqual(value)

function refusal(run) {
  try {
    run()
  } catch (error) {
    expect(error).toBeInstanceOf(HouseInputError)
    return error.issues.map(issue => issue.path)
  }
  throw new Error('Expected a refusal.')
}

const height = meters => ({ basis: 'UNIFORM_HABITABLE_CEILING_HEIGHT', meters, source: 'Test height' })

function facts(change = {}) {
  return {
    permitDepositDate: '2025-06-01', climateZone: 'H2b', altitude: 120, habitableArea: 76, noiseZone: 'BR1',
    airConditioned: false, applicability: 'ORDINARY_NEW_METROPOLITAN_RESIDENTIAL_FULL_R172_4',
    noiseBasis: 'CHAPTER_V_ESTABLISHED', constraint: { basis: 'CHAPTER_V_ESTABLISHED', category: 1 },
    finishedAtticFloorAreaBelow1p8: 0, ...change
  }
}

const hot = { climateZone: 'H3', altitude: 399, habitableArea: 90, noiseZone: 'BR2', airConditioned: true,
  constraint: { basis: 'CHAPTER_V_ESTABLISHED', category: 2 } }

describe('ceilings of a house from its filing facts', () => {
  // Annexe R.172-4, Chapters II.I–II, III.I.1 and III.II.1, by hand. The energy factor multiplies 75, 55 and 160.
  it.each([
    // Mbgéo −0.10, 49 − 0.50 × 90 = 4 points, Mbbruit 0.10. Mcgéo −0.20, surface 0, Mccat 0.10.
    ['2024-12-31', hot, 67, 0.9],
    // The first day of RE2020 for homes. 49 − 0.50 × 76 = 11 points, (49.5 − 0.55 × 76) / 55 = 0.14.
    ['2022-01-01', {}, 74, 1.14],
    // H1b: 63 × 1.20 + 19 − 0.20 × 120 = 70.6 and 1 + 0.15 + (14.5 − 0.20 × 120) / 55.
    ['2023-06-15', { climateZone: 'H1b', habitableArea: 120 }, 70.6, 1.15 - 9.5 / 55],
    // 49 − 0.49 × 90 = 4.9 points. Mcgéo −0.15.
    ['2025-01-01', hot, 67.9, 0.95],
    ['2026-05-01', hot, 67.9, 0.95],
    // 49 − 0.49 × 76 = 11.76 points. (49.5 − 0.55 × 76) / 55 = 0.14.
    ['2026-06-30', {}, 74.76, 1.14],
    // MbHSP 2.9 / 2.5 − 1 = 0.16 and McHSP 0.08.
    ['2026-07-01', { ceilingHeight: height(2.9) }, 84.84, 1.22],
    // Above 150 m², H1a: 63 × (1 + 0.15 + 0.04) − 9 and 1 + 0.1 − 15.5 / 55 + 0.02.
    ['2026-07-01', { climateZone: 'H1a', habitableArea: 200, ceilingHeight: height(2.7) }, 65.97, 1.12 - 15.5 / 55],
    // 10 m² of low attic floor on 100 m² adds 0.04. 49 − 0.49 × 100 = 0 and (49.5 − 55) / 55 = −0.1.
    ['2025-06-01', { habitableArea: 100, finishedAtticFloorAreaBelow1p8: 10 }, 65.52, 0.94]
  ])('follows the edition of %s (case %#)', (permitDepositDate, change, points, factor) => {
    const ceilings = houseCeilings(facts({ permitDepositDate, ...change }))
    expect(ceilings.bbio.maximum).toBeCloseTo(points, 10)
    expect(ceilings.cep.maximum).toBeCloseTo(75 * factor, 10)
    expect(ceilings.cepNr.maximum).toBeCloseTo(55 * factor, 10)
    expect(ceilings.icEnergie.maximum).toBeCloseTo(160 * factor, 10)
    for (const { maximum, base, coefficients } of [ceilings.bbio, ceilings.cep, ceilings.cepNr, ceilings.icEnergie]) {
      expect(base * (1 + Object.values(coefficients).reduce((sum, value) => sum + value, 0))).toBeCloseTo(maximum, 10)
    }
    plain(ceilings)
  })

  it.each([
    ['2024-12-31', 'BEFORE_RETEX_2024', 'air-air'],
    ['2025-01-01', 'RETEX_2024', 'air-air'],
    ['2026-05-01', 'GTM_2026', 'air-air'],
    ['2026-07-01', 'RIVATON_2026', 'air-air'],
    ['2026-07-01', 'RIVATON_2026', 'electric']
  ])('equals the report of a house filed on %s (%s, %s)', async (date, edition, system) => {
    const house = exampleHouse(system)
    house.permitDepositDate = date
    if (system === 'air-air') {
      house.site = { department: '13', postalCode: '13001', climateZone: 'H3', altitude: 120,
        latitude: 43.3, longitude: 5.4, timeZone: 1 }
      house.noiseZone = 'BR2'
      house.limits.maxima.constraint.category = 2
    }
    house.geometry.heightM = 2.7
    if (edition === 'RIVATON_2026') house.limits.maxima.ceilingHeight.meters = 2.7
    else delete house.limits.maxima.ceilingHeight
    const report = await simulate(compile(house, teachingClimate(siteOf(house))), { indicators: ['bbio'] })
    const ceilings = houseCeilings({
      ...house.limits.maxima, permitDepositDate: date, noiseZone: house.noiseZone, habitableArea: house.geometry.shabM2,
      climateZone: house.site.climateZone, altitude: house.site.altitude, airConditioned: system === 'air-air'
    })
    const reported = report.limits.maxima.value
    expect(ceilings.edition).toBe(edition)
    expect(reported.edition).toBe(edition)
    // Bit for bit, including the exact Bbio threshold used for a comparison.
    expect(ceilings.bbio.maximum).toBe(distancesToMaxima(report).bbio.maximum)
    for (const key of ['cep', 'cepNr']) expect(ceilings[key].maximum).toBe(reported[key].raw)
    for (const key of ['bbio', 'cep', 'cepNr']) expect(ceilings[key].coefficients).toStrictEqual(reported[key].coefficients)
  }, 30000)

  it.each([
    ['ceilings.permitDepositDate', { permitDepositDate: '2021-12-31' }],
    ['ceilings.permitDepositDate', { permitDepositDate: '2025-02-29' }],
    ['ceilings.climateZone', { climateZone: 'H4' }],
    ['ceilings.altitude', { altitude: -1 }],
    ['ceilings.altitude', { altitude: NaN }],
    ['ceilings.habitableArea', { habitableArea: 0 }],
    ['ceilings.noiseZone', { noiseZone: 'BR4' }],
    ['ceilings.noiseBasis', { noiseBasis: 'GUESS' }],
    ['ceilings.airConditioned', { airConditioned: 'no' }],
    ['ceilings.applicability', { applicability: 'OTHER' }],
    ['ceilings.constraint', { constraint: null }],
    ['ceilings.constraint', { constraint: { basis: 'CHAPTER_V_ESTABLISHED', category: 2 } }],
    ['ceilings.constraint', { ...hot, altitude: 400 }],
    ['ceilings.finishedAtticFloorAreaBelow1p8', { finishedAtticFloorAreaBelow1p8: -1 }],
    ['ceilings.ceilingHeight', { ceilingHeight: height(2.5) }],
    ['ceilings.ceilingHeight', { permitDepositDate: '2026-07-01' }],
    ['ceilings.ceilingHeight', { permitDepositDate: '2026-07-01', ceilingHeight: height(0) }],
    ['ceilings.permitYear', { permitYear: 2025 }]
  ])('refuses %s (case %#)', (path, change) => {
    expect(refusal(() => houseCeilings(facts(change)))).toEqual([path])
  })
})

const floor = { wallThickness: 0.35, effectiveFloorResistance: 3, surfaceConditions: { kind: 'CONVENTIONAL', heatFlow: 'DOWNWARD' } }
const slab = { area: 100, perimeter: 40, soilConductivity: 2, ...floor, insulation: { kind: 'CONTINUOUS' } }
const buried = { id: 'garden', name: 'Wall against the garden', groupId: 'g', area: 10, orientation: 'N',
  soilConductivity: 2, depth: 1, floor, wall: { layerResistance: 3, surfaceConditions: { kind: 'CONVENTIONAL' } } }

const crawlSpace = { area: 100, floorPerimeter: 40, voidPerimeter: 40, wallThickness: 0.35, soilConductivity: 2, groundInsulationResistance: 0,
  groundSurfaceConditions: { kind: 'CONVENTIONAL', heatFlow: 'DOWNWARD' }, aboveGroundHeight: 0.6, aboveGroundWallUValue: 2.5, depth: 0.2,
  ventilationOpeningArea: 0.08, wind: { kind: 'CONVENTIONAL_NO_MEASUREMENT' }, windProtection: 'AVERAGE',
  floor: { uValue: 0.25, intermediateLinearBridges: [{ coefficient: 0.1, length: 20 }], intermediatePointBridges: [0.5, 0.5] } }

describe('a floor over a ventilated crawl space', () => {
  // Annexe IV §4.3.1.2.3.2, Formulas 253 to 257. B′ = 5 m and dg = 0.35 + 2 × (0.17 + 0 + 0.04) = 0.77 m.
  const ground = 4 / (5 * Math.PI + 0.77) * Math.log(5 * Math.PI / 0.77 + 1)

  it('puts the floor, the ground and the outside air in series and in parallel', () => {
    const found = crawlSpaceFloor(crawlSpace)
    // Formula 254: 0.25 + (0.1 × 20 + 0.5 + 0.5) / 100.
    expect(found.floorUValue).toBeCloseTo(0.28, 12)
    expect(found.groundUValue).toBeCloseTo(ground, 12)
    // Formula 257: 2 × 0.6 × 2.5 / 5 = 0.6 for the walls, 1450 × 0.08 / 40 × 4 × 0.05 / 5 = 0.116 for the wind.
    expect(found.exteriorUValue).toBeCloseTo(0.716, 12)
    // Formula 255. Ug = 0.7424, so 1 / (1 / 0.28 + 1 / 1.4584) = 0.2349, written with two figures.
    expect(found.unroundedUValue).toBeCloseTo(1 / (1 / 0.28 + 1 / (ground + 0.716)), 12)
    expect(found.uValue).toBe(0.23)
    plain(found)
  })

  it('takes a measured wind in place of the 4 m/s of the text', () => {
    // 1450 × 0.002 × 2 × 0.05 / 5 = 0.058.
    expect(crawlSpaceFloor({ ...crawlSpace, wind: { kind: 'MEASURED', speed: 2 } }).exteriorUValue).toBeCloseTo(0.658, 12)
  })

  it('counts the walls in the ground from more than 0.5 m of depth', () => {
    expect(crawlSpaceFloor({ ...crawlSpace, depth: 0.5 }).groundUValue).toBeCloseTo(ground, 12)
    const buriedWall = { layerResistance: 0.2, surfaceConditions: { kind: 'CONVENTIONAL' } }
    // z = 1 m. Formula 30: dt + z / 2 = 1.27 m. Formula 33: dw = 2 × (0.2 + 0.13 + 0.04) = 0.74 m, below dg, which takes its place.
    const bottom = 4 / (5 * Math.PI + 1.27) * Math.log(5 * Math.PI / 1.27 + 1)
    const wall = 4 / Math.PI * (1 + 0.5 * 0.74 / 1.74) * Math.log(1 / 0.74 + 1)
    // Formula 256: the walls count by z × p / A = 0.4.
    expect(crawlSpaceFloor({ ...crawlSpace, depth: 1, buriedWall }).groundUValue).toBeCloseTo(bottom + 0.4 * wall, 12)
  })

  it.each([
    ['crawlSpace.area', { area: 0 }],
    ['crawlSpace.voidPerimeter', { voidPerimeter: undefined }],
    ['crawlSpace.soilConductivity', { soilConductivity: { kind: 'SOURCE_NO_SOIL_INFORMATION' } }],
    ['crawlSpace.groundSurfaceConditions.heatFlow', { groundSurfaceConditions: { kind: 'CONVENTIONAL' } }],
    ['crawlSpace.floor.uValue', { floor: { ...crawlSpace.floor, uValue: 0 } }],
    ['crawlSpace.floor.intermediateLinearBridges', { floor: { uValue: 0.25, intermediatePointBridges: [] } }],
    ['crawlSpace.aboveGroundWallUValue', { aboveGroundWallUValue: undefined }],
    ['crawlSpace.buriedWall', { depth: 0.6 }],
    ['crawlSpace.ventilationOpeningArea', { ventilationOpeningArea: 0 }],
    ['crawlSpace.wind', { wind: undefined }],
    ['crawlSpace.wind.speed', { wind: { kind: 'MEASURED' } }],
    ['crawlSpace.windProtection', { windProtection: undefined }],
    ['crawlSpace.airChangesPerHour', { airChangesPerHour: 1 }],
    // dg = 0.35 + 2 × (3 + 0.21) = 6.77 m ≥ B′: the text has no formula for so much insulation on the ground.
    ['crawlSpace', { groundInsulationResistance: 3 }]
  ])('refuses %s (case %#)', (path, change) => {
    expect(refusal(() => crawlSpaceFloor({ ...crawlSpace, ...change }))).toEqual([path])
  })
})

describe('surfaces in contact with the ground', () => {
  // Annexe IV §4.3.1.2.2.2.1. B′ = 2 × 100 / 40 = 5 m and dt = 0.35 + 2 × (Rf + 0.17 + 0.04).
  it('calculates each branch of the slab formulas', () => {
    // dt = 6.77 ≥ B′. Formula 248: 2 / (0.457 × 5 + 6.77) = 2 / 9.055.
    const insulated = slabOnGround(slab)
    expect(insulated.unroundedUValue).toBeCloseTo(0.2208724, 7)
    expect(insulated.uValue).toBe(0.22)
    plain(insulated)
    // dt = 1.77 < B′. Formula 247: 4 / (5π + 1.77) × ln(5π / 1.77 + 1).
    expect(slabOnGround({ ...slab, effectiveFloorResistance: 0.5 }).unroundedUValue)
      .toBeCloseTo(4 / (5 * Math.PI + 1.77) * Math.log(5 * Math.PI / 1.77 + 1), 12)
    // Formulas 246, 249 and 251 with D = 1 m, Rn = 1.5 and dn = 0.06, so d′ = 2.94 m.
    const edge = { kind: 'PERIPHERAL_HORIZONTAL', extent: 1, resistance: 1.5, thickness: 0.06 }
    const psi = -2 / Math.PI * (Math.log(1 / 6.77 + 1) - Math.log(1 / (6.77 + 2.94) + 1))
    expect(slabOnGround({ ...slab, insulation: edge }).unroundedUValue).toBeCloseTo(2 / 9.055 + 2 * psi / 5, 12)
  })

  it('calculates the wall of formulas 32 and 33 and exposes it to the ground only', () => {
    // dw = 2 × (3 + 0.13 + 0.04) = 6.34 m, below dt = 6.77 m.
    const u = 4 / Math.PI * (1 + 0.5 * 6.34 / 7.34) * Math.log(1 / 6.34 + 1)
    const wall = buriedWall(buried)
    expect(wall).toStrictEqual({ id: 'garden', name: 'Wall against the garden', groupId: 'g', area: 10, orientation: 'N',
      inclination: 90, bFactor: 1, uValue: Number(u.toPrecision(2)), opaqueSolar: { exposure: 'NOT_EXPOSED', reason: 'GROUND_CONTACT' } })
    expect(wall.uValue).toBe(0.27)
    plain(wall)
    expect(buriedWall({ ...buried, orientation: 22.5 }).orientation).toBe(22.5)
  })

  it('feeds a bioclimatic declaration', async () => {
    const shell = exampleShell()
    const climate = teachingClimate(siteOf(shell))
    const declared = authorBioclimatic(shell)
    const { envelope, zones: [zone] } = declared.building
    const group = zone.groups[0]
    // The compact author calculates the same slab and airflow from the same dimensions.
    const { wallThickness, soilConductivity, effectiveFloorResistance, insulation } = shell.envelope.slab
    const { uValue } = slabOnGround({ area: 80, perimeter: 36, wallThickness, soilConductivity, effectiveFloorResistance,
      insulation, surfaceConditions: floor.surfaceConditions })
    expect(uValue).toBe(envelope.floors[0].uValue)
    const { source, ...rooms } = shell.wetRooms
    expect(source).toBeTruthy()
    const { weighted } = hygieneFlows({ numberOfMainRooms: 4, ...rooms })
    expect(weighted).toBe(group.residentialBbioVentilationSystems[0].hygieneFlow)

    // Bury 10 m² of the 23 m² north wall.
    envelope.walls[0].area = 13
    const run = async wall => {
      const input = JSON.parse(JSON.stringify(declared))
      input.building.envelope.walls.push(JSON.parse(JSON.stringify(wall)))
      return (await simulate(compileBioclimatic(input, climate))).bbio
    }
    const wall = buriedWall({ ...buried, groupId: group.id })
    const before = await run({ ...envelope.walls[0], id: 'garden', area: 10 })
    const after = await run(wall)
    const byHand = await run({ id: 'garden', name: 'By hand', groupId: group.id, area: 10, orientation: 'N', inclination: 90,
      uValue: 0.27, opaqueSolar: { exposure: 'NOT_EXPOSED', reason: 'GROUND_CONTACT' } })
    expect(after.status).toBe('computed')
    expect(after.value).toBe(byHand.value)
    expect(after.value).not.toBe(before.value)
  }, 30000)

  it.each([
    ['slab.area', { area: 0 }],
    ['slab.perimeter', { perimeter: '40' }],
    ['slab.wallThickness', { wallThickness: -0.1 }],
    ['slab.soilConductivity', { soilConductivity: Infinity }],
    ['slab.effectiveFloorResistance', { effectiveFloorResistance: null }],
    ['slab.surfaceConditions', { surfaceConditions: 'CONVENTIONAL' }],
    ['slab.surfaceConditions.heatFlow', { surfaceConditions: { kind: 'CONVENTIONAL' } }],
    ['slab.surfaceConditions.exteriorResistance', { surfaceConditions: { kind: 'SPECIFIC', interiorResistance: 0.1 } }],
    ['slab.insulation.kind', { insulation: { kind: 'NONE' } }],
    ['slab.insulation.extent', { insulation: { kind: 'PERIPHERAL_VERTICAL' } }],
    // dt = 0.35 + 2 × (−1 + 0.21) is negative.
    ['slab', { effectiveFloorResistance: -1 }],
    ['slab.depth', { depth: 1 }]
  ])('refuses %s (case %#)', (path, change) => {
    expect(refusal(() => slabOnGround({ ...slab, ...change }))).toEqual([path])
  })

  it.each([
    ['buriedWall.id', { id: ' ' }],
    ['buriedWall.area', { area: -10 }],
    ['buriedWall.orientation', { orientation: 'H' }],
    ['buriedWall.orientation', { orientation: 361 }],
    ['buriedWall.depth', { depth: 0 }],
    ['buriedWall.soilConductivity', { soilConductivity: 0 }],
    ['buriedWall.floor', { floor: null }],
    ['buriedWall.floor.wallThickness', { floor: { ...floor, wallThickness: '0.35' } }],
    ['buriedWall.wall.layerResistance', { wall: { ...buried.wall, layerResistance: -1 } }],
    ['buriedWall.wall.surfaceConditions.kind', { wall: { layerResistance: 3, surfaceConditions: { kind: 'OTHER' } } }],
    ['buriedWall', { floor: { ...floor, effectiveFloorResistance: -1 } }],
    ['buriedWall.uValue', { uValue: 0.3 }]
  ])('refuses %s (case %#)', (path, change) => {
    expect(refusal(() => buriedWall({ ...buried, ...change }))).toEqual([path])
  })
})

describe('air and climate zones', () => {
  const rooms = { numberOfMainRooms: 5, numberOfBathroomsWithWc: 0, numberOfBathroomsWithoutWc: 2,
    numberOfOtherWetRooms: 0, numberOfSeparateWcs: 2 }

  it('weights the conventional airflow of a dwelling over a week', () => {
    // Arrêté du 24 mars 1982: 45 + 2 × 30 + 2 × 15 = 135 m³/h, above the 105 minimum. The kitchen adds 135 − 45.
    const flows = hygieneFlows(rooms)
    expect(flows).toStrictEqual({ base: 135, peak: 225, weighted: 142.5 })
    plain(flows)
  })

  it.each([
    ['rooms.numberOfMainRooms', { numberOfMainRooms: 8 }],
    ['rooms.numberOfMainRooms', { numberOfMainRooms: 0 }],
    ['rooms.numberOfOtherWetRooms', { numberOfOtherWetRooms: 0.5 }],
    ['rooms.numberOfSeparateWcs', { numberOfMainRooms: 1 }],
    ['rooms.area', { area: 90 }]
  ])('refuses %s (case %#)', (path, change) => {
    expect(refusal(() => hygieneFlows({ ...rooms, ...change }))).toEqual([path])
  })

  it('gives the density of the dry air in a double-flow unit', () => {
    // Annexe III §6.3: 1.2 × (273 + 20) / (273 + θ).
    expect(dryAirDensity(20)).toBe(1.2)
    expect(dryAirDensity(19)).toBeCloseTo(351.6 / 292, 12)
    for (const value of [NaN, '19', 101]) expect(refusal(() => dryAirDensity(value))).toEqual(['temperatureC'])
  })

  it('lists the zone of the 96 metropolitan departments', () => {
    const entries = Object.entries(departmentClimateZones)
    expect(entries).toHaveLength(96)
    expect(new Set(entries.map(([, zone]) => zone))).toEqual(new Set(['H1a', 'H1b', 'H1c', 'H2a', 'H2b', 'H2c', 'H2d', 'H3']))
    for (const [department, zone] of entries) expect(climateZoneFor(department)).toBe(zone)
    expect(departmentClimateZones).toMatchObject({ '01': 'H1c', '2A': 'H3', '18': 'H2b', '75': 'H1a' })
    expect(Object.isFrozen(departmentClimateZones)).toBe(true)
  })
})
