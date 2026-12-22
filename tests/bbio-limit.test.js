import { describe, expect, it } from 'vitest'
import {
  authorBioclimatic, bioclimaticDeclaration, compile, compileBioclimatic, distancesToMaxima, exampleCollective,
  exampleHouse, exampleShell, simulate, siteOf, teachingClimate, tryCompile
} from 'libthbce2020'

const applicability = 'ORDINARY_NEW_METROPOLITAN_RESIDENTIAL_FULL_R172_4'
const climate = teachingClimate(siteOf(exampleShell()))
const ceilingHeight = { basis: 'SREF_WEIGHTED_HABITABLE_MEAN', meters: 2.9, source: 'Test mean over all 76 m²' }
function dated(permitDepositDate) {
  const input = exampleShell()
  input.bbioFiling = { applicability, permitDepositDate, finishedAtticFloorAreaBelow1p8: 0 }
  return input
}

describe('an optional ceiling for the building before equipment selection', () => {
  // R.172-4 III.I.1. H2b below 400 m, 76 m², zero attic. Mbsurf_moy adds 49−0.5×76
  // before 2025 and 49−0.49×76 thereafter. The July 2.9 m HSP adds 63×0.16.
  it.each([
    ['2022-01-01', 'BEFORE_RETEX_2024', 74],
    ['2024-12-31', 'BEFORE_RETEX_2024', 74],
    ['2025-01-01', 'RETEX_2024', 74.76],
    ['2026-04-30', 'RETEX_2024', 74.76],
    ['2026-05-01', 'GTM_2026', 74.76],
    ['2026-06-30', 'GTM_2026', 74.76],
    ['2026-07-01', 'RIVATON_2026', 84.84]
  ])('binds the dated SHAB ceiling for %s without changing conventional needs', async (date, edition, maximum) => {
    const input = dated(date)
    if (edition === 'RIVATON_2026') input.bbioFiling.ceilingHeight = { ...ceilingHeight }
    const model = compile(input, climate)
    const expanded = bioclimaticDeclaration(model)
    expect(expanded.bbioFiling).toStrictEqual(input.bbioFiling)
    input.bbioFiling.finishedAtticFloorAreaBelow1p8 = 12
    const report = await simulate(model)
    expect(report.bbio.value).toBeCloseTo(109.2912441947, 7)
    expect(report.limits.bbio.value.details.residentialBbio.permit).toMatchObject({ edition, permitDepositDate: date })
    expect(distancesToMaxima(report).bbio).toMatchObject({ maximum, above: true })
    expect(Object.keys(report.limits)).toEqual(['bbio'])
  }, 15000)

  it('uses the same exact ceiling as a complete study with the same filing facts', async () => {
    const house = exampleHouse('electric')
    const shell = dated(house.permitDepositDate)
    const { noiseBasis, ceilingHeight } = house.limits.maxima
    Object.assign(shell.bbioFiling, { noiseBasis, ceilingHeight })
    const expanded = JSON.parse(JSON.stringify(authorBioclimatic(shell)))
    const model = compileBioclimatic(expanded, climate)
    const a = await simulate(model)
    const b = await simulate(compile(house, climate), { indicators: ['bbio'] })
    expect(a.limits.bbio.value.exactThreshold).toStrictEqual(b.limits.maxima.value.bbio.exactThreshold)
    expect(distancesToMaxima(a).bbio).toStrictEqual(distancesToMaxima(b).bbio)
    a.limits.bbio.value.details.residentialBbio.permit.edition = 'mutated'
    expect(bioclimaticDeclaration(model)).toStrictEqual(expanded)
  }, 15000)

  it('calculates the collective ceiling from the whole inventory and actual dwelling count', async () => {
    const input = exampleCollective()
    input.bbioFiling = { applicability, permitDepositDate: '2025-09-11' }
    const report = await simulate(compileBioclimatic(input, climate))
    // R.172-4 II.I and III.I.2. Mean = 180/3. Points = 65 + (−6 + 0.1 × 60) + (19.5 − 0.015 × 180).
    expect(distancesToMaxima(report).bbio.maximum).toBe(81.8)
    expect(report.limits.bbio.value.details.residentialBbio.dwellingCount).toBe(3)
    input.bbioFiling.finishedAtticFloorAreaBelow1p8 = 0
    expect(() => compileBioclimatic(input, climate)).toThrow(/finishedAtticFloorAreaBelow1p8/)
  }, 15000)

  it.each([
    ['permitDepositDate', f => { f.permitDepositDate = '2026-02-29' }],
    ['permitDepositDate', f => { f.permitDepositDate = '2021-12-31' }],
    ['applicability', f => { delete f.applicability }],
    ['surfaceRef', f => { f.surfaceRef = 75 }],
    ['noiseBasis', f => { f.noiseBasis = 'UNKNOWN' }],
    ['finishedAtticFloorAreaBelow1p8', f => { delete f.finishedAtticFloorAreaBelow1p8 }],
    ['finishedAtticFloorAreaBelow1p8', f => { f.finishedAtticFloorAreaBelow1p8 = 3.9 }],
    ['ceilingHeight', f => { f.permitDepositDate = '2026-07-01' }],
    ['ceilingHeight', f => { f.ceilingHeight = ceilingHeight }],
    ['ceilingHeight', f => { f.permitDepositDate = '2026-07-01'; f.ceilingHeight = { ...ceilingHeight, source: '' } }]
  ])('points to invalid or incompatible %s inputs', (field, edit) => {
    const shell = dated('2025-03-16')
    edit(shell.bbioFiling)
    expect(tryCompile(shell, climate).issues[0].path).toBe('bbioFiling.' + field)
  })

  it('requires established noise exposure where BR affects an individual house', () => {
    const shell = dated('2025-01-02')
    shell.site = { department: '13', climateZone: 'H3', postalCode: '13001', altitude: 30, latitude: 43.3, longitude: 5.37, timeZone: 1 }
    const local = teachingClimate(siteOf(shell))
    expect(tryCompile(shell, local).issues[0].path).toBe('bbioFiling.noiseBasis')
    shell.noiseZone = 'BR2'
    shell.bbioFiling.noiseBasis = 'CHAPTER_V_ESTABLISHED'
    expect(tryCompile(shell, local).status).toBe('compiled')
  })
})
