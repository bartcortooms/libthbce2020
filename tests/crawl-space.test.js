// A house over a ventilated crawl space, in place of a slab on the ground. The formulas are tested in building-inputs.test.js.
import { describe, expect, it } from 'vitest'
import { authorBioclimatic, bioclimaticDeclaration, compile, compileBioclimatic, compileShape, declaration, exampleFloorCooling, exampleHouse, exampleShell,
  exportRsee, simulate, siteOf, teachingClimate, tryCompile } from 'libthbce2020'

const climate = teachingClimate(siteOf(exampleHouse('electric')))
const crawlSpace = { floor: { uValue: 0.25, intermediateLinearBridges: [], intermediatePointBridges: [] }, wallThickness: 0.35, soilConductivity: 2,
  groundInsulationResistance: 0, aboveGroundHeight: 0.6, aboveGroundWallUValue: 2.5, depth: 0.2, ventilationOpeningArea: 0.08,
  wind: { kind: 'CONVENTIONAL_NO_MEASUREMENT' }, windProtection: 'AVERAGE', source: 'Invented teaching value' }
const raised = (house, change = {}) => {
  delete house.envelope.slab
  house.envelope.crawlSpace = { ...globalThis.structuredClone(crawlSpace), ...change }
  house.geometry.floorAboveGroundM = 0.6
  return house
}
/** Formulas 253 to 257 by hand, with dg = 0.35 + 2 × 0.21 = 0.77 m, for a floor of U = 0.25 W/(m²·K). */
const byHand = (areaM2, perimeterM) => {
  const b = 2 * areaM2 / perimeterM
  const ground = 4 / (Math.PI * b + 0.77) * Math.log(Math.PI * b / 0.77 + 1)
  const outside = 2 * 0.6 * 2.5 / b + 1450 * 0.08 / perimeterM * 4 * 0.05 / b
  return 1 / (1 / 0.25 + 1 / (ground + outside))
}
const paths = house => {
  const result = tryCompile(house, climate)
  expect(result.status).toBe('invalid')
  return result.issues.map(({ path }) => path)
}
const ready = study => { for (const [mode, { status, issues }] of Object.entries(study.preflight)) expect(status, mode + ' ' + JSON.stringify(issues)).toBe('ready') }

describe('a house over a crawl space', () => {
  it('has one floor to outdoors with the U of the whole path (Annexe IV §§1.4.3 and 4.3.1.2.3.2)', () => {
    const { building } = declaration(compile(raised(exampleHouse('electric')), climate)), [floor] = building.envelope.floors
    expect(floor).toMatchObject({ type: 'UNHEATED_SPACE', bFactor: 1, area: 80, perimeter: 36, uValue: Number(byHand(80, 36).toPrecision(2)) })
  })

  it('gives the four results, and those of a slab with the same equivalent U', { timeout: 60000 }, async () => {
    const study = compile(raised(exampleHouse('electric')), climate)
    ready(study)
    const { bbio, dh, cep, cepNr } = await simulate(study)
    for (const one of [bbio, dh, cep, cepNr]) expect(one.status).toBe('computed')
    // The Bbio of a slab whose own U is set to the same value: b is 1 for both, and neither gets sun or sky.
    const declared = bioclimaticDeclaration(study), [floor] = declared.building.envelope.floors
    Object.assign(floor, { type: 'GROUND_CONTACT' })
    expect((await simulate(compileBioclimatic(declared, climate), { indicators: ['bbio'] })).bbio.value).toBeCloseTo(bbio.value, 9)
  })

  it.each(['air-air', 'air-water'])('takes other equipment: %s', kind => { ready(compile(raised(exampleHouse(kind)), climate)) })

  it('takes heating pipes in its floor', () => { ready(compile(raised(exampleFloorCooling()), climate)) })

  it('takes the conductivity of the text for a soil of which nothing is known (Annexe IV §2.1.3.3)', () => {
    const soilConductivity = { kind: 'SOURCE_NO_SOIL_INFORMATION', siteConductivity: 'UNAVAILABLE', soilNature: 'UNAVAILABLE', source: 'No soil study' }
    const study = compile(raised(exampleHouse('electric'), { soilConductivity }), climate)
    ready(study)
    // 2 W/(m·K), as in the declaration with a number.
    expect(study.derived.slabUe).toBe(compile(raised(exampleHouse('electric')), climate).derived.slabUe)
    expect(study.derived.soilConductivityProvenance).toBeDefined()
  })

  it('asks for a number for the soil where the edition of the permit has no value', { timeout: 60000 }, async () => {
    const soilConductivity = { kind: 'SOURCE_NO_SOIL_INFORMATION', siteConductivity: 'UNAVAILABLE', soilNature: 'UNAVAILABLE', source: 'No soil study' }
    const house = raised(exampleHouse('electric'), { soilConductivity })
    house.permitDepositDate = '2025-06-01'
    delete house.limits.maxima.ceilingHeight
    expect(paths(house)).toContain('envelope.crawlSpace.soilConductivity')
    house.envelope.crawlSpace.soilConductivity = 2
    const study = compile(house, climate), { bbio, dh, cep } = await simulate(study)
    ready(study)
    expect([bbio, dh, cep].map(({ status }) => status)).toEqual(['computed', 'computed', 'computed'])
  })

  it('has the same Bbio without equipment', { timeout: 30000 }, async () => {
    const shell = await simulate(compile(raised(exampleShell()), climate)), house = await simulate(compile(raised(exampleHouse('electric')), climate), { indicators: ['bbio'] })
    expect(shell.bbio.value).toBe(house.bbio.value)
  })

  it('is written in a study file by its equivalent U', () => {
    const input = authorBioclimatic(raised(exampleShell())), { xml, report } = exportRsee(input)
    expect(report.approximated.find(({ code }) => code === 'GROUND_FLOOR').count).toBe(1)
    expect(xml).toContain(`<Uk>${input.building.envelope.floors[0].uValue}</Uk>`)
  })

  it('takes the area and the perimeter of a described shape (AMB-296)', () => {
    const { geometry, envelope, ...house } = raised(exampleHouse('electric')), junction = { psiValue: 0.1, sfC: 0, sfE: 0, source: 'Invented' }
    expect(geometry).toBeDefined()
    // An L of outer walls of 0.35 m: 10.7 × 8.7 m without a corner of 4 × 3 m.
    const outline = [[0, 0], [10.7, 0], [10.7, 5.7], [6.7, 5.7], [6.7, 8.7], [0, 8.7]].map(([xM, yM]) => ({ xM, yM }))
    const shape = { outline, rotationClockwiseDegrees: 0, wallThicknessM: 0.35, sides: outline.map((_, i) => ({ id: 's' + i, beyond: 'OUTSIDE' })),
      levels: [{ heightM: 2.5, habitableM2: 64, mainRooms: 4, openings: [{ id: 'a', sideId: 's0', typeId: 'clear', startM: 1, sillM: 0.2, widthM: 5, heightM: 2 }] }],
      roof: { kind: 'FLAT' }, source: 'Invented' }
    const { wall, roof, windowTypes } = envelope
    const study = compileShape({ ...house, shape, envelope: { wall, roof, windowTypes, crawlSpace: envelope.crawlSpace,
      junctions: { wallRoof: junction, wallFloor: junction, outsideCorner: junction, insideCorner: junction } } }, climate)
    ready(study)
    const [floor] = bioclimaticDeclaration(study).building.envelope.floors
    // Inside: 10 × 8 m without 4 × 3 m, and a perimeter of 2 × (10 + 8) m.
    expect(floor).toMatchObject({ area: 68, perimeter: 36, uValue: Number(byHand(68, 36).toPrecision(2)) })
  })

  it.each([
    ['envelope.slab', house => { delete house.envelope.crawlSpace }],
    ['envelope.crawlSpace', house => { house.envelope.slab = exampleHouse('electric').envelope.slab }],
    ['envelope.crawlSpace.source', house => { delete house.envelope.crawlSpace.source }],
    ['envelope.crawlSpace.wind', house => { delete house.envelope.crawlSpace.wind }],
    ['envelope.crawlSpace.windProtection', house => { delete house.envelope.crawlSpace.windProtection }],
    ['envelope.crawlSpace.soilConductivity', house => { delete house.envelope.crawlSpace.soilConductivity }],
    ['envelope.crawlSpace.ventilationOpeningArea', house => { house.envelope.crawlSpace.ventilationOpeningArea = 0 }],
    ['envelope.crawlSpace.floor.intermediatePointBridges', house => { delete house.envelope.crawlSpace.floor.intermediatePointBridges }],
    ['envelope.crawlSpace.area', house => { house.envelope.crawlSpace.area = 80 }],
    ['geometry.floorAboveGroundM', house => { house.geometry.floorAboveGroundM = 0 }]
  ])('refuses %s (case %#)', (path, edit) => {
    const house = raised(exampleHouse('electric'))
    edit(house)
    expect(paths(house)).toContain(path)
  })
})
