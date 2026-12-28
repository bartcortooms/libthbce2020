import { describe, expect, it } from 'vitest'
import { compile, compileDeclaration, declaration, importRseeEnergy, simulate, residentialEdition, exampleDrawing, exampleHouse, siteOf, teachingClimate, tryCompile } from 'libthbce2020'
import { calculateResidentialMiMaximaRaw } from '../dist/method/core/regulatory/calculators/residential-mi-maxima-raw.js'
import { planOf } from '../dist/study.js'
import { admitResidentialCep, evaluateResidentialLimits } from '../dist/method/authoring/residential-evaluation-house.js'
import { assessResidentialPlanarBridgeInputs, composedHeatingFloor } from '../dist/method/authoring/residential-later-cep-admission.js'
import { residentialAssumptionWarnings } from '../dist/method/authoring/residential-assumption-paths.js'
import { syntheticRsee } from './rsee-fixture.js'

const weather = teachingClimate(siteOf(exampleHouse('electric')))

function filing(system, date) {
  const house = system === 'drawing' ? exampleDrawing() : exampleHouse(system)
  house.permitDepositDate = date
  if (date < '2026-07-01') delete house.limits.maxima.ceilingHeight
  return house
}

// Exercise the exact envelope admission and raw-limit paths without repeating the two dependency years.
async function selected(house, climate = weather) {
  const model = compile(house, climate)
  const { getBuilding, stages } = planOf(model).plan
  const graph = stages.graph.value
  const request = { ...declaration(model), requestedIndicators: ['CEP', 'CEP_NR'] }
  const limits = {}
  await evaluateResidentialLimits(request, limits, getBuilding)
  const admit = () => admitResidentialCep(request, getBuilding(), graph.groupCooled, composedHeatingFloor(graph))
  expect(assessResidentialPlanarBridgeInputs(request)).toBeUndefined()
  expect(residentialAssumptionWarnings(request)).toEqual([])
  return { request, limits, admit, admission: admit() }
}

function refused(house, path, climate = weather) {
  const result = tryCompile(house, climate)
  expect(result.status).toBe('invalid')
  expect(result.issues.map(issue => issue.path)).toContain(path)
}

describe('pre-RETEX ordinary single-house permits', () => {
  it('distinguishes scope from dates and admits only the matching edition', async () => {
    expect(residentialEdition('2021-12-31')).toBeUndefined()
    expect(residentialEdition('2022-01-01')).toBe('BEFORE_RETEX_2024')
    expect(residentialEdition('2023-12-31')).toBe('BEFORE_RETEX_2024')
    expect(residentialEdition('2024-02-29')).toBe('BEFORE_RETEX_2024')
    expect(residentialEdition('2024-04-31')).toBeUndefined()
    expect(residentialEdition('2025-01-01')).toBe('RETEX_2024')
    const { request, admit } = await selected(filing('electric', '2024-12-31'))
    request.cep.edition = 'RETEX_2024'
    expect(admit).toThrow(/matching residential edition/)
    const declaration = request.limits.maxima
    expect(() => calculateResidentialMiMaximaRaw({ ...declaration, edition: 'RETEX_2024' })).toThrow(/matching/)
    expect(() => calculateResidentialMiMaximaRaw({ ...declaration, permitDepositDate: '2021-12-31' })).toThrow(/matching/)
  })

  // Annexe R.172-4, MI III.I.1. At H2b under 400 m with BR1 and zero attic, only Mbsurf_moy varies.
  it.each([[76, 74], [100, 62], [125, 57], [150, 52], [170, 52]])(
    'agrees with the original Bbio table for %s m² in both representations', async (area, points) => {
      const { request } = await selected(filing('electric', '2024-03-01'))
      const limit = calculateResidentialMiMaximaRaw({ ...request.limits.maxima, habitableReferenceArea: area })
      expect(limit.source.artifact).toBe('ANNEXE_R172_4_BEFORE_RETEX_2024')
      expect(limit.bbio.raw).toBeCloseTo(points, 11)
      expect(limit.bbio.exactThreshold).toEqual({ numerator: String(points), denominator: '1' })
    })

  // Ch III.II.1 p.11 of the 2022 consolidation and décret 2024-1258 art.2 II 4°.
  it.each([
    ['H3', 399.99, 2, 67.5, 49.5, 71.25, 52.25],
    ['H2d', 399.99, 2, 71.25, 52.25, 75, 55],
    ['H3', 400, 1, 67.5, 49.5, 67.5, 49.5],
    ['H2d', 800, 1, 75, 55, 75, 55],
    ['H3', 800.01, 1, 86.25, 63.25, 86.25, 63.25]
  ])('selects Mcgéo in %s at %s m with category %s', async (climateZone, altitudeMeters, category, cep, nr, later, laterNr) => {
    const { request } = await selected(filing('air-air', '2024-12-31'))
    const base = request.limits.maxima
    const input = { ...base, climateZone, altitudeMeters, airConditioned: true, habitableReferenceArea: 90,
      noise: { ...base.noise, zone: 'BR2' }, constraint: { ...base.constraint, category } }
    const before = calculateResidentialMiMaximaRaw(input)
    const after = calculateResidentialMiMaximaRaw({ ...input, edition: 'RETEX_2024', permitDepositDate: '2025-01-01' })
    expect(before.cep.raw).toBeCloseTo(cep, 11)
    expect(before.cepNr.raw).toBeCloseTo(nr, 11)
    expect(after.cep.raw).toBeCloseTo(later, 11)
    expect(after.cepNr.raw).toBeCloseTo(laterNr, 11)
    if (climateZone === 'H3' && category === 2) {
      expect(before.bbio.raw).toBeCloseTo(67, 11)
      expect(after.bbio.raw).toBeCloseTo(67.9, 11)
    }
  })

  it('applies the 2024 annual cooling allowance once and includes the radiator circuit pump', async () => {
    const input = filing('air-water', '2024-12-23')
    const result = await simulate(compile(input, weather))
    for (const key of ['bbio', 'dh', 'finalEnergy', 'cep', 'cepNr']) {
      if (result[key].status !== 'computed') throw new Error(key + ' ' + JSON.stringify(result[key]).slice(0, 400))
    }
    const physical = result.finalEnergy.detail.annual
    expect(physical.electricity.imported.distributionAuxiliary).toBeGreaterThan(0)
    expect(physical.electricity.imported.cooling).toBe(0)
    expect(physical.heatingNeed.emitterRequestWh).toBe(physical.heatingNeed.usefulRoomWh)
    expect(physical.services.heating.freshDemand).toBeGreaterThan(physical.heatingNeed.emitterRequestWh)
    // Annexe III §13.3.3.1 Eq. 2493 and Tables 335–336. Uncooled MI in H2b below 400 m.
    const extra = 0.011 * Math.max(0, Math.min(1250, result.dh.value) - 350)
    expect(extra).toBeGreaterThan(0)
    for (const measure of [result.cep, result.cepNr]) {
      expect(measure.detail.edition).toMatchObject({ id: 'BEFORE_RETEX_2024', permitDepositDate: '2024-12-23', category: 1 })
      expect(measure.detail).not.toHaveProperty('thermalInputRoute')
      expect(measure.value).toBeCloseTo(result.finalEnergy.value * 2.3 / 76 + extra, 9)
      expect(measure.detail.coolingForfait.finalKwhPerM2).toBeCloseTo(extra / 2.3, 10)
    }
    expect(result.limits.maxima.value.bbio.raw).toBeCloseTo(74, 10)
    expect(result.limits.dh.value.dhMaxRaw).toBe(1250)
  }, 60000)
})

describe('compact filing editions', () => {
  it.each([
    ['2022-01-01', 'BEFORE_RETEX_2024', 'electric'],
    ['2023-09-15', 'BEFORE_RETEX_2024', 'air-water'],
    ['2024-01-01', 'BEFORE_RETEX_2024', 'drawing'],
    ['2024-02-29', 'BEFORE_RETEX_2024', 'gas'],
    ['2024-12-23', 'BEFORE_RETEX_2024', 'air-water'],
    ['2024-12-31', 'BEFORE_RETEX_2024', 'electric'],
    ['2025-01-01', 'RETEX_2024', 'electric'],
    ['2026-04-30', 'RETEX_2024', 'drawing'],
    ['2026-05-01', 'GTM_2026', 'air-water'],
    ['2026-06-30', 'GTM_2026', 'gas'],
    ['2026-07-01', 'RIVATON_2026', 'pellet'],
    ['2028-02-29', 'RIVATON_2026', 'electric']
  ])('binds filing %s to %s for %s', async (date, edition, system) => {
    const house = filing(system, date)
    const { request, limits, admission } = await selected(house)
    const partId = request.building.id
    const scope = {
      partId, edition, permitDepositDate: date,
      applicability: { partId, kind: house.limits.maxima.applicability },
      constraint: { partId, ...house.limits.maxima.constraint },
      climateZone: house.site.climateZone, airConditioned: false
    }
    expect(admission.edition).toBe(edition)
    expect(request.cep).toMatchObject({ partId, edition, constraint: house.limits.maxima.constraint })
    expect(request.limits.maxima).toMatchObject({ ...scope, dwellingCount: 1, habitableReferenceArea: 76 })
    expect(request.limits.dh).toEqual({ ...scope, usage: 'MAISON_INDIVIDUELLE' })
    expect(limits.maxima).toMatchObject({ status: 'computed', value: { edition, permitDepositDate: date, partId } })
    expect(limits.dh).toMatchObject({ status: 'computed', value: {
      edition, permitDepositDate: date, partId, row: 'MI_CATEGORY_1', dhMaxRaw: 1250
    } })
    const claims = request.assumptions.map(item => item.inputPath)
    expect(claims.includes('building.envelope.floors[0].uValue')).toBe(true)
    expect(claims.includes('limits.maxima.ceilingHeight')).toBe(edition === 'RIVATON_2026')
    if (edition === 'RETEX_2024' || edition === 'BEFORE_RETEX_2024') {
      expect(request.cep).not.toHaveProperty('thermalInputRoute')
      expect(claims.some(path => path.startsWith('cep.thermalInputRoute.'))).toBe(false)
    } else {
      expect(request.cep.thermalInputRoute).toMatchObject({
        kind: 'DECLARED_ASSEMBLED_ENVELOPE_2026', thBatEdition: '2026-04-29', appliesToPartId: partId
      })
      expect(claims).toContain('cep.thermalInputRoute.groundFloorUe[0].slab.soilConductivity')
    }
    // Both declarations must remain independently editable after export.
    request.limits.dh.constraint.category = 2
    expect(request.limits.maxima.constraint.category).toBe(1)
  })

  it('changes the HSP modulation in July and preserves the earlier surface arithmetic', async () => {
    const rows = []
    for (const date of ['2026-04-30', '2026-05-01', '2026-07-01']) {
      const input = filing('electric', date)
      input.geometry.heightM = 2.9
      if (input.limits.maxima.ceilingHeight) input.limits.maxima.ceilingHeight.meters = 2.9
      const { limits } = await selected(input)
      rows.push(limits.maxima.value)
    }
    const [april, may, july] = rows
    expect(april.bbio.coefficients).not.toHaveProperty('hsp')
    expect(may.cep.coefficients).not.toHaveProperty('hsp')
    // R172-4 Chapter III.I.1 and III.II.1. At 76 m² and 2.9 m, MbHSP = 0.16 and McHSP = 0.08.
    for (const [indicator, increase] of [['bbio', 63 * 0.16], ['cep', 75 * 0.08], ['cepNr', 55 * 0.08]]) {
      expect(april[indicator].raw).toBe(may[indicator].raw)
      expect(july[indicator].raw - may[indicator].raw).toBeCloseTo(increase, 10)
    }
  })

  it('keeps the GTM source audit active for both the route and the ground floor', async () => {
    const input = filing('electric', '2026-06-30')
    const soil = { kind: 'SOURCE_NO_SOIL_INFORMATION', siteConductivity: 'UNAVAILABLE',
      soilNature: 'UNAVAILABLE', source: 'Test with neither site measurement nor soil classification' }
    input.envelope.slab.soilConductivity = soil
    const { request, admit, admission } = await selected(input)
    expect(admission.soilConductivityProvenance[0]).toMatchObject({ ...soil, conductivity: 2 })
    const route = request.cep.thermalInputRoute
    expect(route.groundFloorUe[0].slab.soilConductivity).toEqual(soil)
    delete request.cep.thermalInputRoute
    expect(admit).toThrow()
    request.cep.thermalInputRoute = route
    request.assumptions = request.assumptions.filter(item =>
      item.inputPath !== 'cep.thermalInputRoute.groundFloorUe[0].slab.soilConductivity')
    expect(admit).toThrow()
    input.permitDepositDate = '2026-04-30'
    refused(input, 'envelope.slab.soilConductivity')
  })

  it('preserves actual planar junction ownership on the independent pre-Cep check', async () => {
    const house = filing('electric', '2026-04-30')
    house.envelope.bridges[0] = {
      lengthM: 6, psiValue: 0.18, source: 'Invented wall junction',
      solar: { kind: 'PLANAR_JUNCTION', planeFacade: 'SOUTH', integration: 'SIMPLIFIED',
        association: 'ACTUAL_NON_INTEGRATED_ORDINARY_EXTERIOR_WALL_JUNCTION',
        associationSource: 'One south wall junction', lengthSource: 'Six metre junction',
        factor: { kind: 'CALCULATED', psiC: 0.21, psiCSource: 'Independent C coefficient',
          absorptivity: 0.6, absorptivitySource: 'Declared plane finish' } }
    }
    const { request } = await selected(house)
    expect(request.cep.edition).toBe('RETEX_2024')
    expect(request.cep.thermalInputRoute.planarBridgeJunctions[0].bridgeId).toBe(request.building.envelope.linearThermalBridges[0].id)
    delete request.cep.thermalInputRoute
    expect(assessResidentialPlanarBridgeInputs(request).inputPaths).toContain('cep.thermalInputRoute')
  })

  it('uses the cooled Chapter V category for DH and the other maxima on the same part', async () => {
    const input = filing('air-air', '2026-06-30')
    input.site = { department: '13', postalCode: '13001', climateZone: 'H3', altitude: 120,
      latitude: 43.3, longitude: 5.4, timeZone: 1 }
    input.noiseZone = 'BR2'
    input.limits.maxima.constraint.category = 2
    const hot = teachingClimate(siteOf(input))
    const { request, limits } = await selected(input, hot)
    expect(request.limits.dh).toMatchObject({ airConditioned: true, climateZone: 'H3', constraint: { category: 2 } })
    expect(limits.dh).toMatchObject({ status: 'computed', value: { row: 'MI_CATEGORY_2', dhMaxRaw: 1850 } })
    expect(limits.maxima.value.dwelling.constraintCategory).toBe(2)
    input.noiseZone = 'BR1'
    refused(input, 'limits.maxima.constraint', hot)
    input.noiseZone = 'BR2'
    input.site.altitude = 400
    refused(input, 'limits.maxima.constraint', teachingClimate(siteOf(input)))
    input.site.altitude = 120
    delete input.limits
    refused(input, 'limits', hot)
  })

  it('leaves all raw ceilings optional on an uncooled house', async () => {
    const input = filing('electric', '2026-07-01')
    delete input.limits
    const { request, limits } = await selected(input)
    expect(request).not.toHaveProperty('limits')
    expect(limits).toEqual({})
    expect(request.cep.constraint.category).toBe(1)
  })

  it.each(['2021-12-31', '2024-02-30', '2026-02-29', '2026-06-31', '2026-7-01', '2026-07-01T00:00:00Z', null])(
    'refuses a missing, invalid or unsupported filing date %s', date => {
      const input = exampleHouse('electric')
      input.permitDepositDate = date
      refused(input, 'permitDepositDate')
    })

  it.each([
    ['limits.maxima.ceilingHeight', input => { input.permitDepositDate = '2026-06-30' }],
    ['limits.maxima.ceilingHeight', input => { delete input.limits.maxima.ceilingHeight }],
    ['limits.maxima.ceilingHeight', input => { input.limits.maxima.ceilingHeight.source = '' }],
    ['limits.maxima.edition', input => { input.limits.maxima.edition = 'RETEX_2024' }],
    ['limits.maxima.constraint.partId', input => { input.limits.maxima.constraint.partId = 'stray' }],
    ['limits.maxima.constraint', input => { input.limits.maxima.constraint.category = 2 }],
    ['limits.dh', input => { input.limits.dh = { airConditioned: true } }]
  ])('refuses a missing, extraneous or conflicting compact declaration at %s', (path, edit) => {
    const input = exampleHouse('electric')
    edit(input)
    refused(input, path)
  })
})

// AMB-232. A study file has finished values only. The marks of March 2026 in Annexe III change no equation for homes.
describe('finished values with a permit from May 2026', () => {
  const kind = 'FINISHED_VALUES_NOT_CHECKED_2026', source = 'Values of an invented study file'
  const study = (date, edition, route) => {
    const { declaration: copy } = importRseeEnergy(syntheticRsee({ buildings: [{ exact: true, energy: true }] }))
    copy.permitDepositDate = date
    copy.cep = { ...copy.cep, edition, ...(route ? { thermalInputRoute: { kind, appliesToPartId: copy.building.id, source, ...route } } : {}) }
    return copy
  }
  const cepOf = async declared => (await simulate(compileDeclaration(declared, teachingClimate(siteOf(declared))), { indicators: ['cep'] })).cep

  it('gives the Cep of the day before, and says that nobody checked the values', async () => {
    const april = await cepOf(study('2026-04-30', 'RETEX_2024')), may = await cepOf(study('2026-05-01', 'GTM_2026', {}))
    expect(may.status).toBe('computed')
    expect(may.value).toBe(april.value)
    expect(may.detail.thermalInputRoute).toEqual({ kind, appliesToPartId: expect.any(String), source })
    expect(april.detail).not.toHaveProperty('thermalInputRoute')
  }, 60000)

  it.each([
    ['without the statement', '2026-05-01', 'GTM_2026', undefined, /assembled-envelope route/],
    ['without a source', '2026-07-01', 'RIVATON_2026', { source: ' ' }, /where the finished values come from/],
    ['for another part', '2026-07-01', 'RIVATON_2026', { appliesToPartId: 'elsewhere' }, /same evaluated building part/],
    ['with a piece of the other route', '2026-07-01', 'RIVATON_2026', { groundFloorUe: [] }, /only a kind, a part and a source/],
    ['with an older permit', '2026-04-30', 'RETEX_2024', {}, /need a permit from 1 May 2026/]
  ])('refuses Cep %s', (name, date, edition, route, reason) => {
    const request = { ...study(date, edition, route), requestedIndicators: ['CEP'] }
    expect(() => admitResidentialCep(request, request.building, false, undefined)).toThrow(reason)
  })
})
