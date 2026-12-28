import { describe, expect, it } from 'vitest'
import { HouseInputError, compile, compileBioclimatic, compileDeclaration, declaration, distancesToMaxima, exampleCollective, exampleHouse, exampleShell,
  flatCeilings, simulate, siteOf, teachingClimate } from 'libthbce2020'
import { flatsOf } from './flats-fixture.js'

const applicability = 'ORDINARY_NEW_METROPOLITAN_RESIDENTIAL_FULL_R172_4', established = 'CHAPTER_V_ESTABLISHED'
const height = meters => ({ basis: 'UNIFORM_HABITABLE_CEILING_HEIGHT', meters, source: 'Test height' })
const noise = noiseZone => ({ noiseZone, noiseBasis: established })
/** 30 flats of 60 m² in H2b below 400 m. Every term of the annex is then 0: 60 m² gives −6 + 0.1 × 60 and 15 − 0.25 × 60, and 1,800 m² is above 1,300. */
const facts = (change = {}) => ({ permitDepositDate: '2025-06-01', climateZone: 'H2b', altitude: 120, habitableArea: 1800, dwellings: 30,
  airConditioned: false, applicability, constraint: { basis: established, category: 1 }, heatNetwork: 'NONE', ...change })
const zones = ['H1a', 'H1b', 'H1c', 'H2a', 'H2b', 'H2c', 'H2d', 'H3']

function refusal(run) {
  try { run() } catch (error) {
    expect(error).toBeInstanceOf(HouseInputError)
    return error.issues.map(issue => issue.path)
  }
  throw new Error('Expected a refusal.')
}

/** Bbio in points above 65, and the energy terms in points of the 70 of Cep,nr. */
function expected(ceilings, points, energy) {
  expect(ceilings.bbio.maximum).toBeCloseTo(65 + points, 10)
  expect(ceilings.cep.maximum).toBeCloseTo(85 * (1 + energy / 70), 10)
  expect(ceilings.cepNr.maximum).toBeCloseTo(70 + energy, 10)
  for (const { maximum, base, coefficients } of Object.values(ceilings).filter(item => typeof item === 'object')) {
    expect(coefficients.combles).toBe(0)
    expect(base * (1 + Object.values(coefficients).reduce((sum, value) => sum + value, 0))).toBeCloseTo(maximum, 10)
  }
  expect(JSON.parse(JSON.stringify(ceilings))).toStrictEqual(ceilings)
}

describe('ceilings of a building of flats from its filing facts (AMB-289)', () => {
  // Annex to R. 172-4, III.I.2 and III.II.2. Rows below 400 m, from 400 to 800 m and above.
  it.each([
    [399, [0.1, 0.2, 0.15, -0.1, 0, -0.1, 0, -0.1], [0.05, 0.05, 0.05, -0.1, 0, -0.15, -0.1, -0.15]],
    [400, [0.4, 0.5, 0.45, 0.2, 0.3, 0.1, 0.2, -0.05], [0.35, 0.4, 0.35, 0.2, 0.2, 0.05, 0.05, -0.1]],
    [801, [0.8, 0.85, 0.75, 0.6, 0.65, 0.4, 0.4, 0.15], [0.55, 0.65, 0.55, 0.45, 0.5, 0.3, 0.3, 0.15]]
  ])('has the climate and altitude terms of the tables at %s m', (altitude, bbio, energy) => {
    zones.forEach((climateZone, i) => {
      const ceilings = flatCeilings(facts({ climateZone, altitude, ...noise('BR1') }))
      expected(ceilings, 65 * bbio[i], 70 * energy[i])
      expect([ceilings.bbio.coefficients.geo, ceilings.cep.coefficients.geo, ceilings.cepNr.coefficients.geo]).toEqual([bbio[i], energy[i], energy[i]])
    })
  })

  // Mbsurf_moy: −6 + 0.1 S, −2 + 0.05 S, 4. Mcsurf_moy: 45 − S, 15 − 0.25 S, 3 − 0.1 S, −9. Both in points.
  it.each([[30, -3, 15], [40, -2, 5], [50, -1, 2.5], [80, 2, -5], [100, 3, -7], [120, 4, -9], [150, 4, -9]])('follows the mean flat of %s m²', (mean, points, energy) => {
    expected(flatCeilings(facts({ habitableArea: 100 * mean, dwellings: 100 })), points, energy)
  })

  // Mbsurf_tot: 19.5 − 0.015 Sref. Mcsurf_tot: 13 − 0.01 Sref. The mean flat stays 60 m².
  it.each([[300, 5, 15, 10], [1200, 20, 1.5, 1], [1320, 22, 0, 0]])('follows the total area of %s m²', (habitableArea, dwellings, points, energy) => {
    expected(flatCeilings(facts({ habitableArea, dwellings })), points, energy)
  })

  it('adds the term for noise in H1c, H2c, H2d and H3 only, and asks for the class there only', () => {
    const terms = [0, 0, 0.1, 0, 0, 0.1, 0.2, 0.2]
    zones.forEach((climateZone, i) => {
      for (const noiseZone of ['BR2', 'BR3']) expect(flatCeilings(facts({ climateZone, ...noise(noiseZone) })).bbio.coefficients.bruit).toBe(terms[i])
      if (terms[i]) expect(refusal(() => flatCeilings(facts({ climateZone })))).toEqual(['ceilings.noiseZone'])
      else expect(flatCeilings(facts({ climateZone })).bbio.coefficients.bruit).toBe(0)
    })
  })

  it('adds 0.1 to the energy maxima in category 2, not to that of Bbio', () => {
    const hot = { climateZone: 'H3', airConditioned: true, ...noise('BR2'), constraint: { basis: established, category: 2 } }
    // H3: Mbgéo −0.1 and Mbbruit 0.2; Mcgéo −0.15 and Mccat 0.1.
    expected(flatCeilings(facts(hot)), 6.5, -3.5)
    for (const change of [{ airConditioned: false }, { altitude: 400 }, { climateZone: 'H2c' }, noise('BR1')]) {
      expect(refusal(() => flatCeilings(facts({ ...hot, ...change })))).toEqual(['ceilings.constraint'])
    }
  })

  // (min(HSP; 2.9) / 2.5 − 1) / 1.5 for Bbio and / 4 for the energy maxima, from July 2026.
  it.each([[2.4, 0, 0], [2.7, 0.08 / 1.5, 0.02], [3.5, 0.16 / 1.5, 0.04]])('counts a ceiling height of %s m from July 2026', (meters, bbio, energy) => {
    const ceilings = flatCeilings(facts({ permitDepositDate: '2026-07-01', ceilingHeight: height(meters) }))
    expected(ceilings, 65 * bbio, 70 * energy)
    expect(ceilings.bbio.coefficients.hsp).toBeCloseTo(bbio, 12)
    expect(ceilings.cep.coefficients.hsp).toBeCloseTo(energy, 12)
  })

  it('gives the same maxima for every permit from 2022 to June 2026', () => {
    const [first, ...others] = ['2022-01-01', '2024-12-31', '2025-01-01', '2026-04-30', '2026-06-30'].map(permitDepositDate => flatCeilings(facts({ permitDepositDate, habitableArea: 900, dwellings: 20 })))
    // 45 m²: −6 + 4.5 and 19.5 − 13.5; 15 − 11.25 and 13 − 9.
    expected(first, 4.5, 7.75)
    for (const { bbio, cep, cepNr } of others) expect({ bbio, cep, cepNr }).toStrictEqual({ bbio: first.bbio, cep: first.cep, cepNr: first.cepNr })
  })

  // III.II, table of Icénergie_maxmoyen, and the sentence on classed networks: 560 for a permit before 31 December 2027.
  it.each([
    ['2024-12-31', { NONE: 560, CONNECTED: 560, CLASSED: 560, undefined: 560 }], ['2025-01-01', { NONE: 260, CONNECTED: 320, CLASSED: 560, undefined: undefined }],
    ['2027-12-30', { NONE: 260, CONNECTED: 320, CLASSED: 560, undefined: undefined }], ['2027-12-31', { NONE: 260, CONNECTED: 320, CLASSED: 320, undefined: undefined }],
    ['2028-01-01', { NONE: 260, CONNECTED: 260, CLASSED: 260, undefined: 260 }]
  ])('has the base of Ic énergie of %s by the heat network', (permitDepositDate, bases) => {
    const later = permitDepositDate >= '2026-07-01' ? { ceilingHeight: height(2.5) } : {}
    for (const [network, base] of Object.entries(bases)) {
      const heatNetwork = network === 'undefined' ? undefined : network, given = facts({ permitDepositDate, habitableArea: 5000, dwellings: 100, ...later })
      delete given.heatNetwork
      // 50 m²: 2.5 points of 70.
      const { icEnergie, cep } = flatCeilings({ ...given, ...(heatNetwork ? { heatNetwork } : {}) })
      expect(icEnergie?.base).toBe(base)
      if (base) expect(icEnergie.maximum).toBeCloseTo(base * (1 + 2.5 / 70), 10)
      expect(cep.maximum).toBeCloseTo(85 * (1 + 2.5 / 70), 10)
    }
  })

  it('takes the mean flat of each zone and shares the maxima out by area (AMB-299)', () => {
    const two = { habitableArea: 1500, dwellings: 29, zones: [{ habitableArea: 600, dwellings: 20 }, { habitableArea: 900, dwellings: 9 }] }
    // 30 and 100 m²: (600 × −3 + 900 × 3) / 1500 and (600 × 15 − 900 × 7) / 1500. The total area is that of the building.
    expected(flatCeilings(facts(two)), 0.6, 1.8)
    // Equal means change nothing.
    expected(flatCeilings(facts({ zones: [{ habitableArea: 600, dwellings: 10 }, { habitableArea: 1200, dwellings: 20 }] })), 0, 0)
    for (const wrong of [[], [{ habitableArea: 600, dwellings: 20 }], [{ habitableArea: 600, dwellings: 19 }, { habitableArea: 900, dwellings: 9 }], null]) {
      expect(refusal(() => flatCeilings(facts({ ...two, zones: wrong })))).toEqual(['ceilings.zones'])
    }
  })

  it.each([
    ['permitDepositDate', { permitDepositDate: '2021-12-31' }], ['climateZone', { climateZone: 'H4' }], ['altitude', { altitude: -1 }],
    ['habitableArea', { habitableArea: 0 }], ['dwellings', { dwellings: 0 }], ['dwellings', { dwellings: 1.5 }], ['noiseZone', noise('BR4')],
    ['noiseBasis', { noiseZone: 'BR1' }], ['noiseBasis', { noiseBasis: established }], ['airConditioned', { airConditioned: undefined }],
    ['applicability', { applicability: 'OTHER' }], ['constraint', { constraint: undefined }], ['constraint', { constraint: { basis: established, category: 3 } }],
    ['heatNetwork', { heatNetwork: 'YES' }], ['ceilingHeight', { ceilingHeight: height(2.5) }], ['ceilingHeight', { permitDepositDate: '2026-07-01' }],
    ['ceilingHeight', { permitDepositDate: '2026-07-01', ceilingHeight: height(0) }], ['finishedAtticFloorAreaBelow1p8', { finishedAtticFloorAreaBelow1p8: 0 }]
  ])('refuses %s (case %#)', (path, change) => {
    expect(refusal(() => flatCeilings(facts(change)))).toEqual(['ceilings.' + path])
  })
})

describe('the same ceilings in the report of a study', () => {
  const climate = teachingClimate(siteOf(exampleShell()))

  it('equal the Bbio ceiling of an envelope alone', async () => {
    const input = exampleCollective()
    input.bbioFiling = { applicability, permitDepositDate: '2026-07-01', ceilingHeight: height(2.7) }
    const report = await simulate(compileBioclimatic(input, climate))
    const { bbio } = flatCeilings(facts({ permitDepositDate: '2026-07-01', habitableArea: 180, dwellings: 3, ceilingHeight: height(2.7) }))
    expect(bbio.maximum).toBe(distancesToMaxima(report).bbio.maximum)
  }, 30000)

  it('stand in limits.maxima of a study with equipment, or are refused with a reason', async () => {
    const house = exampleHouse('electric'), site = teachingClimate(siteOf(house))
    const study = flatsOf(declaration(compile(house, site)), 4), { building, permitDepositDate } = study, partId = building.id
    const maxima = { partId, usage: 'LOGEMENT_COLLECTIF', edition: 'RIVATON_2026', permitDepositDate, applicability: { partId, kind: applicability }, climateZone: 'H2b',
      altitudeMeters: building.location.altitude, habitableReferenceArea: 304, dwellingCount: 4, airConditioned: false, constraint: { partId, basis: established, category: 1 },
      ceilingHeight: { partId, ...height(2.5) } }
    const run = change => simulate(compileDeclaration({ ...study, limits: { maxima: { ...maxima, ...change } } }, site), { indicators: ['bbio'] })
    const report = await run({})
    // Four flats of 76 m²: 65 − 6 + 7.6 + 19.5 − 4.56, and 15 − 19 + 13 − 3.04 points of 70.
    expect(distancesToMaxima(report).bbio.maximum).toBeCloseTo(81.54, 10)
    expect(report.limits.maxima.value.cepNr.raw).toBeCloseTo(75.96, 10)
    expect(report.limits.maxima.value.cep.raw).toBeCloseTo(85 * 75.96 / 70, 10)
    for (const [change, path] of [[{ dwellingCount: 5 }, 'limits.maxima.dwellingCount'], [{ habitableReferenceArea: 300 }, 'limits.maxima.habitableReferenceArea']]) {
      expect((await run(change)).limits.maxima).toMatchObject({ status: 'unsupported', reasons: [{ inputPaths: expect.arrayContaining([path]) }] })
    }
    delete maxima.usage
    expect((await run({})).limits.maxima).toMatchObject({ status: 'unsupported', reasons: [{ inputPaths: expect.arrayContaining(['limits.maxima.usage']) }] })
  }, 60000)
})
