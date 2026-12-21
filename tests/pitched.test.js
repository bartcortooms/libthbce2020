import { describe, expect, it } from 'vitest'
import {
  compile, declaration, exampleAttic, examplePitched, indicators, inspectDrawing,
  simulate, siteOf, teachingClimate, tryCompile
} from 'libthbce2020'

const climate = teachingClimate(siteOf(examplePitched()))

function inspect(input) {
  const result = inspectDrawing(input)
  if (result.status !== 'ready') throw new Error(JSON.stringify(result.reasons))
  return result
}

describe('same exterior roof with two heating boundaries', () => {
  it('keeps the floors, profile, openings and installation fixed in independently editable drawings', () => {
    const heated = examplePitched()
    const attic = exampleAttic()
    expect(heated.house.roofProfile).toStrictEqual(attic.house.roofProfile)
    expect(heated.house.levels.map(l => l.drawing.bays)).toStrictEqual(attic.house.levels.map(l => l.drawing.bays))
    expect(heated.regulatorySurface).toStrictEqual(attic.regulatorySurface)
    expect(heated.installation).toStrictEqual(attic.installation)
    expect(heated.limits.maxima.ceilingHeight).toMatchObject({ basis: 'SREF_WEIGHTED_HABITABLE_MEAN', meters: 2.9 })
    expect(attic.limits.maxima.ceilingHeight).toMatchObject({ basis: 'UNIFORM_HABITABLE_CEILING_HEIGHT', meters: 2.5 })
    for (const input of [heated, attic]) {
      const { geometry, surfaces, junctions } = inspect(input)
      // Interior (9 − 2 × 0.3) × (5.4 − 2 × 0.3), one solid band outside the air volume.
      expect(surfaces.groundFloorM2).toBeCloseTo(40.32, 10)
      expect(surfaces.heatedFloorsM2).toBeCloseTo(80.64, 10)
      expect(surfaces.habitableM2).toBe(76)
      expect(surfaces.windowsM2).toBe(13)
      const intermediate = junctions.filter(j => j.kind === 'WALL_INTERMEDIATE_FLOOR')
      expect(intermediate.reduce((sum, j) => sum + j.lengthM, 0)).toBeCloseTo(26.4, 10)
      const roof = geometry.pitchedRoof
      // 5:12:13 right triangle. The 300 mm normal offset projects to 325 mm vertically.
      expect(roof.interiorRidgeHeightM).toBeCloseTo(3.8, 10)
      expect(roof.interiorEavesHeightM).toBeCloseTo(2.8, 10)
      for (const slope of roof.slopes) {
        expect(slope.lossAreaM2).toBeCloseTo(21.84, 10) // 8.4 × 2.6
        expect(slope.receiverAreaM2).toBeCloseTo(26.325, 10) // 9 × 2.925
      }
    }
    const original = JSON.parse(JSON.stringify(heated))
    heated.house.levels[0].drawing.exteriorVertices[0].yM = 2
    heated.envelope.roofConstructions.tiles.uValue = 0.1
    expect(examplePitched()).toStrictEqual(original)
    expect(attic.house.levels[0].drawing.exteriorVertices[0].yM).toBe(0)
  })

  it('includes the gable triangles, two sloping roof areas and a single heated ridge', () => {
    const input = examplePitched()
    const { geometry, surfaces, junctions } = inspect(input)
    expect(surfaces.roofBoundary).toBe('OCCUPIED_GABLE')
    expect(surfaces.roofOrCeilingM2).toBeCloseTo(43.68, 10)
    expect(surfaces.heatedVolumeM3).toBeCloseTo(233.856, 10) // 40.32 × (2.5 + 2.8 + 1/2)
    expect(surfaces.grossWallsM2).toBeCloseTo(144.72, 10) // 26.4 × 5.3 + 2 × 4.8 / 2
    expect(surfaces.opaqueWallsM2).toBeCloseTo(131.72, 10)
    expect(geometry.pitchedRoof.hZoneM).toBeCloseTo(6.6, 10)
    const ridges = junctions.filter(j => j.kind === 'ROOF_RIDGE')
    expect(ridges).toHaveLength(1)
    expect(ridges[0].lengthM).toBeCloseTo(8.4, 10)
    const { building, cep } = declaration(compile(input, climate))
    expect(building.envelope.roofs.map(r => r.orientation)).toEqual(['N', 'S'])
    expect(cep.thermalInputRoute.occupiedGableRoof.slopes.map(r => r.roofId))
      .toEqual(building.envelope.roofs.map(r => r.id))
    expect(cep.thermalInputRoute.nonSolarizedAttics).toEqual([])
    expect(building.envelope.roofs.reduce((sum, roof) => sum + roof.uValue * roof.area, 0)).toBeCloseTo(6.9888, 10)
  })

  it('uses the complete unheated enclosure when reducing the ceiling transfer', () => {
    const input = exampleAttic()
    const { geometry, surfaces, junctions } = inspect(input)
    expect(surfaces.roofBoundary).toBe('LOST_ATTIC')
    expect(surfaces.roofOrCeilingM2).toBeCloseTo(40.32, 10)
    expect(surfaces.heatedVolumeM3).toBeCloseTo(201.6, 10)
    expect(surfaces.grossWallsM2).toBeCloseTo(132, 10)
    expect(surfaces.opaqueWallsM2).toBeCloseTo(119, 10)
    expect(geometry.pitchedRoof.hZoneM).toBeCloseTo(5.3, 10)
    expect(geometry.pitchedRoof.attic.volumeM3).toBeCloseTo(24.192, 10)
    expect(junctions.some(j => j.kind === 'ROOF_RIDGE')).toBe(false)
    const model = compile(input, climate)
    const { building, cep } = declaration(model)
    expect(building.envelope.roofs).toHaveLength(1)
    const ceiling = building.envelope.roofs[0]
    expect(ceiling.underAttic).toBe(true)
    expect(ceiling.opaqueSolar).toBeUndefined()
    const table = cep.thermalInputRoute.nonSolarizedAttics[0].table
    expect(table.ratioSource.aiuArea).toBeCloseTo(40.32, 10)
    // Both slopes, both gables and the 0.1 m high wall above the ceiling band.
    expect(table.ratioSource.aueArea).toBeCloseTo(51.12, 10) // 43.68 + 4.8 + 2.64
    // Annexe IV §1.5.2 Table 5. 0.75 < 40.32/51.12 ≤ 1 and Uv,ue = 3.
    expect(model.derived.atticB).toBe(0.75)
    expect(ceiling.declaredEffectiveBoundary.bTherm * ceiling.area * ceiling.uValue).toBeCloseTo(4.8384, 10)
  })

  it.each([
    [examplePitched, d => { d.house.roofProfile.inclinationDegrees = 30 }, 'house.roofProfile.inclinationDegrees'],
    [examplePitched, d => { d.envelope.junctionConstructions.pop() }, 'envelope.junctionConstructions'],
    [examplePitched, d => { d.regulatorySurface.levels[1].levelId = 'ground' }, 'regulatorySurface.levels[1]'],
    [exampleAttic, d => { delete d.house.atticCeiling }, 'house.atticCeiling'],
    [exampleAttic, d => { delete d.envelope.attic.selector.uvSource }, 'envelope.attic.selector']
  ])('refuses missing or inconsistent roof inputs at %s %s %s', (make, edit, path) => {
    const input = make()
    edit(input)
    const result = tryCompile(input, climate)
    expect(result.status).toBe('invalid')
    expect(result.issues.map(issue => issue.path)).toContain(path)
  })

  it.each([['heated gable', examplePitched], ['unheated attic', exampleAttic]])(
    'computes all five annual measures for the %s on 76 m² of habitable area', async (_label, make) => {
      const model = compile(make(), climate)
      for (const mode of ['bbio', 'dh', 'thc']) expect(model.preflight[mode].status).toBe('ready')
      const report = await simulate(model)
      for (const indicator of indicators) {
        const result = report[indicator]
        if (result.status !== 'computed') throw new Error(indicator + ' · ' + JSON.stringify(result).slice(0, 500))
        expect(Number.isFinite(result.value)).toBe(true)
      }
      expect(report.limits.maxima.status).toBe('computed')
      expect(report.bbio.detail.referenceSurface.value).toBe(76)
      const { heating, cooling, lighting } = report.bbio.detail.annualEnergy
      expect(report.bbio.value).toBeCloseTo((2 * (heating + cooling) + 5 * lighting) / 76000, 8)
      expect(report.months).toHaveLength(12)
      expect(report.months.reduce((sum, m) => sum + m.dh, 0)).toBeCloseTo(report.dh.value, 8)
      expect(report.months.reduce((sum, m) => sum + m.finalEnergy.importedKWh, 0)).toBeCloseTo(report.finalEnergy.value, 7)
      const allowance = report.cep.detail.coolingForfait.finalKwhPerM2
      expect(report.cep.value).toBeCloseTo(2.3 * (report.finalEnergy.value / 76 + allowance), 8)
      expect(report.cepNr.value).toBeCloseTo(report.cep.value, 8)
    }, 90000)
})
