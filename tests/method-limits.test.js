// Limits and modulations of Bbio, Cep, Cep,nr and DH for houses, and the climate zones, cell by cell.
// Every expected value was read in the published text, not in src/: the annex to article R. 172-4 of the
// Code de la construction et de l'habitation, in its four successive editions (A to D below). See docs/sources.md.
import { describe, expect, it } from 'vitest'
import { calculateResidentialMiMaximaRaw } from '../dist/method/core/regulatory/calculators/residential-mi-maxima-raw.js'
import { calculateResidentialDhMaximumRaw } from '../dist/method/core/regulatory/calculators/dh-maximum-raw.js'
import { DEPARTMENT_CLIMATE_ZONES } from '../dist/method/core/regulatory/climate-zones.js'
import { residentialEdition } from '../dist/method/core/regulatory/residential-edition.js'

const EDITIONS = [
  ['A', 'BEFORE_RETEX_2024', '2024-06-01'], // permits before 2025
  ['B', 'RETEX_2024', '2025-06-01'], // from 1 January 2025
  ['C', 'GTM_2026', '2026-05-15'], // from 1 May 2026
  ['D', 'RIVATON_2026', '2026-08-01'] // from 1 July 2026
]
const ZONES = ['H1a', 'H1b', 'H1c', 'H2a', 'H2b', 'H2c', 'H2d', 'H3']
/** Printed altitude rows, with an altitude inside each and the two limits, 400 and 800 m, which belong to the middle row. */
const ALTITUDES = { low: [0, 399], middle: [400, 800], high: [801, 1500] }

function limits (edition, options = {}) {
  const { zone = 'H2b', altitude = 100, area = 100, attic = 0, noise = 'BR1', category = 1, height = 2.5 } = options
  const [, name, date] = EDITIONS.find(([letter]) => letter === edition)
  return calculateResidentialMiMaximaRaw({
    partId: 'p', edition: name, permitDepositDate: date, applicability: { partId: 'p', kind: 'ORDINARY_NEW_METROPOLITAN_RESIDENTIAL_FULL_R172_4' },
    climateZone: zone, altitudeMeters: altitude, habitableReferenceArea: area, dwellingCount: 1, finishedAtticFloorAreaBelow1p8: attic,
    noise: { partId: 'p', basis: 'CHAPTER_V_ESTABLISHED', zone: noise }, constraint: { partId: 'p', basis: 'CHAPTER_V_ESTABLISHED', category },
    airConditioned: category === 2, ...(edition === 'D' && { ceilingHeight: { partId: 'p', basis: 'UNIFORM_HABITABLE_CEILING_HEIGHT', meters: height, source: 'test' } })
  })
}

/** Name every wrong cell of a zone × altitude table. */
function wrongCells (edition, table, read) {
  const wrong = []
  for (const [row, values] of Object.entries(table)) {
    for (const altitude of ALTITUDES[row]) {
      values.forEach((value, i) => {
        const actual = read(limits(edition, { zone: ZONES[i], altitude }))
        if (Math.abs(actual - value) > 1e-12) wrong.push(`${ZONES[i]} at ${altitude} m: the text gives ${value}, the code ${actual}`)
      })
    }
  }
  return wrong
}

// A pp. 11–12, B pp. 11–12, C pp. 32–33, D pp. 34–35: « Coefficient Mbgéo », « Coefficient Mcgéo », maisons individuelles ou accolées.
const MBGEO = {
  low: [0.15, 0.2, 0.2, -0.05, 0, -0.1, 0.05, -0.1],
  middle: [0.4, 0.5, 0.45, 0.15, 0.3, 0.05, 0.1, -0.05],
  high: [0.75, 0.85, 0.75, 0.55, 0.65, 0.35, 0.25, 0.1]
}
const MCGEO = {
  low: [0.1, 0.15, 0.1, -0.05, 0, -0.1, -0.1, -0.15],
  middle: [0.4, 0.5, 0.4, 0.15, 0.3, 0.05, 0, -0.1],
  high: [0.75, 0.85, 0.75, 0.55, 0.6, 0.35, 0.25, 0.15]
}
/** Edition A differs below 400 m in H2d (−0.15) and H3 (−0.20). */
const MCGEO_A = { ...MCGEO, low: [0.1, 0.15, 0.1, -0.05, 0, -0.1, -0.15, -0.2] }

describe.each(EDITIONS)('houses, edition %s of the annex to article R. 172-4 (%s)', (edition) => {
  it('starts from Bbio 63 points, Cep 75 and Cep,nr 55 kWh/m² (chapter II)', () => {
    const { bbio, cep, cepNr } = limits(edition)
    expect([bbio.base, cep.base, cepNr.base]).toEqual([63, 75, 55])
  })

  it('Mbgéo and Mcgéo: 8 zones × 3 altitude rows', () => {
    expect(wrongCells(edition, MBGEO, result => result.bbio.coefficients.geo)).toEqual([])
    expect(wrongCells(edition, edition === 'A' ? MCGEO_A : MCGEO, result => result.cep.coefficients.geo)).toEqual([])
    expect(wrongCells(edition, edition === 'A' ? MCGEO_A : MCGEO, result => result.cepNr.coefficients.geo)).toEqual([])
  })

  // Mbsurf_moy is a number of points over 63 and Mcsurf_moy over 55, for Cep as for Cep,nr.
  it.each([60, 90, 100, 100.5, 120, 150, 151, 240])('Mbsurf_moy and Mcsurf_moy for a house of %d m²', (area) => {
    const { bbio, cep, cepNr } = limits(edition, { area })
    const bbioPoints = edition === 'A'
      ? (area <= 100 ? 49 - 0.5 * area : area <= 150 ? 19 - 0.2 * area : -11)
      : (area <= 100 ? 49 - 0.49 * area : area <= 150 ? 18 - 0.18 * area : -9)
    const cepPoints = area <= 100 ? 49.5 - 0.55 * area : area <= 150 ? 14.5 - 0.2 * area : -15.5
    expect(bbio.coefficients.surfaceMoy * 63).toBeCloseTo(bbioPoints, 10)
    expect(cep.coefficients.surfaceMoy * 55).toBeCloseTo(cepPoints, 10)
    expect(cepNr.coefficients.surfaceMoy * 55).toBeCloseTo(cepPoints, 10)
  })

  it('Mbcombles = Mccombles = 0.4 × attic floor under 1.80 m / Sref, and no modulation for the total area', () => {
    const { bbio, cep } = limits(edition, { area: 120, attic: 30 })
    expect([bbio.coefficients.combles, cep.coefficients.combles]).toEqual([0.1, 0.1])
    expect([bbio.coefficients.surfaceTot, cep.coefficients.surfaceTot]).toEqual([0, 0])
  })

  it('Mbbruit is 0.1 in BR2 and BR3 of H2d and H3 only; Mccat is 0.1 for category 2', () => {
    const noisy = ['BR1', 'BR2', 'BR3'].map(noise => ZONES.filter(zone => limits(edition, { zone, noise }).bbio.coefficients.bruit !== 0))
    expect(noisy).toEqual([[], ['H2d', 'H3'], ['H2d', 'H3']])
    for (const zone of ['H2d', 'H3']) {
      expect(limits(edition, { zone, noise: 'BR2' }).bbio.coefficients.bruit).toBe(0.1)
      expect(limits(edition, { zone, noise: 'BR2' }).cep.coefficients.category).toBe(0)
      expect(limits(edition, { zone, noise: 'BR2', category: 2 }).cep.coefficients.category).toBe(0.1)
    }
  })

  it('adds the modulations to 1 and multiplies the mean limit', () => {
    // House of 90 m² in H1b at 500 m with 9 m² of low attic: 0.5 + 0.04 + the area modulation.
    const { bbio, cep, cepNr } = limits(edition, { zone: 'H1b', altitude: 500, area: 90, attic: 9 })
    expect(bbio.raw).toBeCloseTo(63 * 1.54 + (edition === 'A' ? 4 : 4.9), 10)
    expect(cepNr.raw).toBeCloseTo(55 * 1.54, 10)
    expect(cep.raw).toBeCloseTo(75 * 1.54, 10)
  })
})

describe('ceiling height, edition D only (pp. 34–35)', () => {
  // MbHSP = min(HSP; 2.9) / 2.5 − 1 above 2.5 m, halved above 150 m². McHSP is half of that, or a quarter above 150 m².
  it.each([[2.4, 100, 0, 0], [2.5, 100, 0, 0], [2.7, 100, 0.08, 0.04], [2.9, 150, 0.16, 0.08], [3.5, 100, 0.16, 0.08], [2.7, 151, 0.04, 0.02], [3.5, 200, 0.08, 0.04]])(
    'ceiling at %d m, %d m²: Bbio +%d, Cep +%d', (height, area, bbio, cep) => {
      const change = (indicator, base) => (limits('D', { height, area })[indicator].raw - limits('D', { area })[indicator].raw) / base
      expect(change('bbio', 63)).toBeCloseTo(bbio, 10)
      expect(change('cep', 75)).toBeCloseTo(cep, 10)
      expect(change('cepNr', 55)).toBeCloseTo(cep, 10)
    })
})

describe('DH limits (A p. 23, B p. 24, C p. 87, D p. 100)', () => {
  const dh = ([, edition, permitDepositDate], usage, category, zone, airConditioned, area) => calculateResidentialDhMaximumRaw({
    partId: 'p', edition, permitDepositDate, applicability: { partId: 'p', kind: 'ORDINARY_NEW_METROPOLITAN_RESIDENTIAL_FULL_R172_4' }, usage, climateZone: zone, airConditioned,
    constraint: { partId: 'p', basis: 'CHAPTER_V_ESTABLISHED', category }, ...(area && { dwellings: { partId: 'p', habitableReferenceArea: area * 4, count: 4 } })
  }).dhMaxRaw

  it.each(EDITIONS)('edition %s: houses 1250 °C·h in category 1 and 1850 in category 2', (...edition) => {
    for (const zone of ZONES) expect(dh(edition, 'MAISON_INDIVIDUELLE', 1, zone, false), zone).toBe(1250)
    for (const zone of ['H2d', 'H3']) expect(dh(edition, 'MAISON_INDIVIDUELLE', 2, zone, true), zone).toBe(1850)
  })

  it.each(EDITIONS)('edition %s: collective housing, by mean dwelling area', (...edition) => {
    expect(dh(edition, 'LOGEMENT_COLLECTIF', 1, 'H1a', false, 50)).toBe(1250)
    for (const [area, cooled, category2] of [[15, 1600, 2600], [20, 1600, 2600], [40, 1500, 2350], [60, 1400, 2100], [80, 1400, 2100]]) {
      expect(dh(edition, 'LOGEMENT_COLLECTIF', 1, 'H3', true, area), `category 1, cooled, ${area} m²`).toBeCloseTo(cooled, 8)
      expect(dh(edition, 'LOGEMENT_COLLECTIF', 2, 'H3', true, area), `category 2, ${area} m²`).toBeCloseTo(category2, 8)
    }
  })
})

describe('climate zone of each département (annex to article R. 172-4, chapter IV)', () => {
  const PRINTED = {
    H1a: '02 14 27 28 59 60 61 62 75 76 77 78 80 91 92 93 94 95',
    H1b: '08 10 45 51 52 54 55 57 58 67 68 70 88 89 90',
    H1c: '01 03 05 15 19 21 23 25 38 39 42 43 63 69 71 73 74 87',
    H2a: '22 29 35 50 56',
    H2b: '16 17 18 36 37 41 44 49 53 72 79 85 86',
    H2c: '09 12 24 31 32 33 40 46 47 64 65 81 82',
    H2d: '04 07 26 48 84',
    H3: '06 11 13 2A 2B 30 34 66 83'
  }
  it('has the 96 metropolitan départements in the printed zones', () => {
    const expected = Object.fromEntries(Object.entries(PRINTED).flatMap(([zone, list]) => list.split(' ').map(department => [department, zone])))
    expect(Object.keys(expected)).toHaveLength(96)
    const wrong = Object.entries(expected).filter(([department, zone]) => DEPARTMENT_CLIMATE_ZONES[department] !== zone)
      .map(([department, zone]) => `${department}: the text gives ${zone}, the code ${DEPARTMENT_CLIMATE_ZONES[department]}`)
    expect(wrong).toEqual([])
  })

  it('changes edition on the printed dates', () => {
    expect(['2022-01-01', '2024-12-31', '2025-01-01', '2026-04-30', '2026-05-01', '2026-06-30', '2026-07-01'].map(residentialEdition))
      .toEqual(['BEFORE_RETEX_2024', 'BEFORE_RETEX_2024', 'RETEX_2024', 'RETEX_2024', 'GTM_2026', 'GTM_2026', 'RIVATON_2026'])
  })
})
