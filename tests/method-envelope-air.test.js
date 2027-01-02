// Air, openings, shutters, inertia, unheated spaces and ground floors, cell by cell.
// Every expected value was read in the published text, not in src/:
//   AIII = Annexe III of the arrêté du 4 août 2021, consolidated edition of the ministry (1,854 pages; page numbers are its own).
//   THB  = Annexe IV, Règles Th-Bat 2020, edition of 29 April 2026 (its own page numbers).
// See docs/sources.md. The shutter matrices (figures 35 to 46) are pictures in the PDF: they were read on the page images.
import { describe, expect, it } from 'vitest'
import * as air from '../dist/method/core/ventilation/infiltration-calculator.js'
import {
  createExternalAirState, createInternalAirState, createInternalAirStateFromPrevious, createNaturalOpeningExternalAirState, createSupplyAirState, createSupplyAirStateFromExternal
} from '../dist/method/core/ventilation/air-state.js'
import { computeProtectedPmEffectiveMaximumOpening, getProtectedPmAirPassageRate } from '../dist/method/core/ventilation/pm-air-passage.js'
import { computeCpr, computeModExtManualThB, computeRouvThetaOpManualThB, computeSurventilationFlow } from '../dist/method/core/ventilation/bay-opening.js'
import { computeJourManual, computeManualRprot, resolveAutoLimb, saisonGpmFromSeasonType } from '../dist/method/core/solar/gpm-control.js'
import { STORE_ENROULABLE_DEROGATION_HAB, STORE_ENROULABLE_MANUAL_HAB, VOLET_DEROGATION_HAB, VOLET_MANUAL_HAB } from '../dist/method/core/solar/gpm-tables.js'
import { AUTO_RES_VENITIEN, AUTO_RES_VOLET_STORE } from '../dist/method/core/solar/gpm-tables-auto.js'
import { ECLIM_MANU_SV_LUX, figure34UsageParameters, TOPJ1_LIM_MANU_C, VVENTLIM_MANU_SE_MS, VVENTLIM_MANU_SV_MS } from '../dist/method/core/solar/gpm-constants.js'
import { computeDhManualShutterRprot } from '../dist/method/core/solar/dh-manual-shutter.js'
import { getDailyInertiaParameters } from '../dist/method/core/building/thermal-inertia.js'
import { resolveDhGroupInertia } from '../dist/method/core/thermal-model/dh-inertia.js'
import { calculateUnheatedBufferLossReduction } from '../dist/method/core/building/unheated-buffer-reduction.js'
import { selectAtticBFactor } from '../dist/method/core/building/attic-b-factor.js'
import { calculateSlabOnGroundUValue } from '../dist/method/core/building/slab-on-ground.js'
import { calculateUnheatedSubfloorTransmittance } from '../dist/method/core/building/unheated-subfloor-transmittance.js'
import { calculateAltitudeCorrection } from '../dist/method/core/climate/climate-data.js'

describe('infiltration (AIII §5.6, pp. 143–154)', () => {
  // Table 23, p. 145, roof column above 80°, which §5.6.3.1.3 makes conventional. Order: windward, leeward, roof.
  const TABLE_23 = {
    BELOW_15_M: { exposed: [0.5, -0.7, -0.7], average: [0.25, -0.5, -0.6], sheltered: [0.05, -0.3, -0.5] },
    FROM_15_TO_50_M: { exposed: [0.65, -0.7, -0.7], average: [0.45, -0.5, -0.6], sheltered: [0.25, -0.3, -0.5] },
    ABOVE_50_M: { exposed: [0.8, -0.7, -0.7] }
  }
  const values = ({ windward, leeward, roof }) => [windward, leeward, roof]
  it.each(Object.entries(TABLE_23).flatMap(([band, rows]) => Object.entries(rows).map(([exposure, row]) => [band, exposure, row])))('table 23, %s, %s', (band, exposure, row) => {
    // Table 23 applies to dwellings open to several fronts, table 24 to the others (p. 146).
    expect(values(air.resolveInfiltrationPressureCoefficients(exposure, true, band))).toEqual(row)
  })
  it('table 24, one front only: +0.05, −0.05 and 0', () => {
    expect(values(air.resolveInfiltrationPressureCoefficients('average', false, 'BELOW_15_M'))).toEqual([0.05, -0.05, 0])
  })

  it('gives 1/4 of the façade leakage to each of the four façade defects and the whole roof leakage to the roof (eqs. 150 and 151, pp. 151–153)', () => {
    // C = area × Q4 / 4^(2/3) for each surface, here with 80 m² of façade, 60 m² of roof and Q4 = 0.6.
    const surfaces = { facadeAreaM2: 80, roofAreaM2: 60 }
    const zone = air.calculateZonePermeabilityCoefficients([{ surfaces, q4PaSurf: 0.6 }])
    expect(zone.facade).toBeCloseTo(48 / 4 ** (2 / 3), 10)
    expect(zone.roof).toBeCloseTo(36 / 4 ** (2 / 3), 10)
    const { coefficients } = air.distributeGroupDefectCoefficients(zone, surfaces, surfaces)
    for (const key of ['facadeWindwardLow', 'facadeWindwardHigh', 'facadeLeewardLow', 'facadeLeewardHigh']) expect(coefficients[key], key).toBeCloseTo(12 / 4 ** (2 / 3), 10)
    expect(coefficients.roof).toBeCloseTo(36 / 4 ** (2 / 3), 10)
    // Eq. 151: at 4 Pa each defect lets through its share of Q4; the flow keeps the sign of the pressure difference.
    expect(air.permeabilityFlow(coefficients.roof, 4)).toBeCloseTo(36, 10)
    expect(air.permeabilityFlow(coefficients.roof, -32)).toBeCloseTo(-144, 10)
  })

  it('places the defects at 0.25, 0.75 and 1 times the height, 3 m at most in a dwelling (eq. 138 and pp. 146–149)', () => {
    for (const usage of [1, 2]) expect(air.resolveVerticalPermeabilityIndicator(usage, 7.5)).toBe(0)
    expect(air.resolveDefectHeights(1, 2.4)).toMatchObject({ low: expect.closeTo(0.6, 12), high: expect.closeTo(1.8, 12), roof: 2.4 })
    expect(air.resolveDefectHeights(1, 5)).toMatchObject({ low: 0.75, high: 2.25, roof: 3 })
  })

  it('counts up to 15 m in a dwelling from 3 m, only under our own hypothesis (pp. 146, 149 and 152)', () => {
    const heights = zone => air.resolveDefectHeights(2, zone, 'OWN_HYPOTHESIS:AIR_BETWEEN_STOREYS')
    expect(heights(2.8)).toEqual(air.resolveDefectHeights(2, 2.8))
    expect(heights(3)).toMatchObject({ deltaPermeaVerticale: 1, low: 0.75, high: 2.25, roof: 3 })
    expect(heights(10)).toMatchObject({ deltaPermeaVerticale: 1, low: 2.5, high: 7.5, roof: 10 })
    expect(heights(24)).toMatchObject({ low: 3.75, high: 11.25, roof: 24 })
    // The air inlets keep the one height of p. 149 for a dwelling.
    expect([2.8, 10].map(zone => heights(zone).inletsBelow3M)).toEqual([undefined, true])
    // Published, for other uses than homes: the list of p. 152 caps the roof as well.
    expect(air.resolveDefectHeights(16, 24)).toMatchObject({ low: 3.75, high: 11.25, roof: 15 })
  })

  it('puts the leak of the roof at the top of a zone above 15 m where nobody sleeps, only under our own hypothesis (p. 152, tables 28 and 29)', () => {
    const heights = (usage, zone) => air.resolveDefectHeights(usage, zone, undefined, 'OWN_HYPOTHESIS:ROOF_LEAK_AT_ZONE_HEIGHT')
    expect(heights(16, 24)).toEqual({ deltaPermeaVerticale: 1, low: 3.75, high: 11.25, roof: 24 })
    expect(heights(16, 12)).toEqual(air.resolveDefectHeights(16, 12))
    // Homes have their own hypothesis, and where people sleep no air passes between storeys.
    for (const usage of [2, 19, 20]) expect(heights(usage, 24)).toEqual(air.resolveDefectHeights(usage, 24))
  })

  it('reads the roof column of Table 23 at the mean slope by area, only under our own hypothesis (p. 145)', () => {
    const surface = (id, inclination, area) => ({ id, groupId: 'g', inclination, area })
    const roofOf = (roofs, winterTraversant = true, rule = 'OWN_HYPOTHESIS:ROOF_BY_SLOPE') => air.prepareInfiltrationGeometry({
      zones: [{ id: 'z', usage: 2, groups: [{ id: 'g' }], infiltrationGeometry: { hZone: 5, winterTraversant, pressureHeightBand: 'BELOW_15_M' } }],
      envelope: { q4PaSurf: 0.6, walls: [surface('w', 90, 100)], windows: [], roofs }
    }, 'average', undefined, rule ?? undefined).get('g').pressureCoefficients.roof
    expect([5, 20, 40].map(slope => roofOf([surface('r', slope, 50)]))).toEqual([-0.6, -0.5, -0.2])
    // Half flat and half at 35°: 17.5° on average. A small steep part leaves a flat roof flat.
    expect(roofOf([surface('a', 0, 50), surface('b', 35, 50)])).toBe(-0.5)
    expect(roofOf([surface('a', 0, 90), surface('b', 50, 10)])).toBe(-0.6)
    expect(roofOf([surface('r', 40, 50)], true, null)).toBe(-0.6)
    // Table 24, for a zone that air does not cross, has no slope.
    expect(roofOf([surface('r', 40, 50)], false)).toBe(0)
  })

  it('counts a surface within 30° of the vertical as a façade and a flatter one as a roof', () => {
    expect([90, 75, 61, 59, 30, 0].map(tilt => air.classifyLossSurface(tilt, 'surface'))).toEqual(['facade', 'facade', 'facade', 'roof', 'roof', 'roof'])
  })
})

describe('air (AIII §5.6.3, p. 141–142)', () => {
  const density = (celsius, water, ma) => 1.2 * 292 / (273 + celsius) * (1 + water) / (1 + water * ma / 18)
  // Table 21, p. 141: reference 1.2 kg/m³ at 19 °C, water 18 g/mol. Eqs. 131 to 133, p. 142.
  it.each([['outside', createExternalAirState], ['inside', createInternalAirState], ['supply', createSupplyAirState]])('density of humid air, eqs. 131 to 133: %s', (_name, create) => {
    for (const [celsius, water] of [[-9, 0.001], [19, 0], [19, 0.006], [35, 0.02]]) {
      // Table 21 prints 28,976 g/mol for air, its last figure wrapped onto a second line.
      expect(create(celsius, water).density / density(celsius, water, 28.976), `${celsius} °C, ${water} kg/kg`).toBeCloseTo(1, 12)
    }
  })
  // AMB-626. By hand: 1.2 × 292 / 278 = 1.260432 kg/m³ at 5 °C; with 6 g/kg of water eq. 131 has the factor 1.006 / 1.0096587 = 0.9963763.
  it.each([['outside', createExternalAirState], ['inside', createInternalAirState], ['supply', createSupplyAirState]])('our rule for the density leaves out the water, and nothing else: %s', (_name, create) => {
    const rule = 'OWN_HYPOTHESIS:AIR_DENSITY_WITHOUT_HUMIDITY', dry = create(5, 0.006, rule), printed = create(5, 0.006)
    expect(dry.density).toBeCloseTo(1.260432, 6)
    expect(printed.density / dry.density).toBeCloseTo(0.9963763, 7)
    expect(create(5, 0, rule).density).toBe(create(5, 0).density)
    expect([dry.humidityRatio, dry.temperature]).toEqual([printed.humidityRatio, printed.temperature])
  })
  it('keeps the rule in the air states that are made from another', () => {
    const rule = 'OWN_HYPOTHESIS:AIR_DENSITY_WITHOUT_HUMIDITY'
    const outside = createExternalAirState(5, 0.006, rule), inside = createInternalAirState(20, 0.009, rule)
    expect(createSupplyAirStateFromExternal(17, outside).density).toBe(1.2 * (292 / 290))
    expect(createInternalAirStateFromPrevious(24, inside).density).toBe(1.2 * (292 / 297))
  })
  it('uses dry air through the windows, eq. 255', () => {
    for (const celsius of [-5, 19, 34]) expect(createNaturalOpeningExternalAirState(celsius).density).toBeCloseTo(1.2 * 292 / (273 + celsius), 10)
  })
  it('lowers temperature by 0.005 °C and humidity by 0.0025 g/kg per metre, at 100, 500 or 900 m by altitude row (p. 31)', () => {
    for (const [altitude, metres] of [[0, 100], [399, 100], [401, 500], [799, 500], [801, 900]]) {
      const correction = calculateAltitudeCorrection(altitude)
      expect(correction.temperatureCorrection, `${altitude} m`).toBeCloseTo(0.005 * metres, 10)
      expect(correction.humidityCorrection, `${altitude} m`).toBeCloseTo(0.0025 * metres, 10)
    }
  })
})

describe('window opening (AIII §5.13, pp. 253–269)', () => {
  it('lets air through a closed protection by its class, table 40 and eq. 239 (pp. 253–254)', () => {
    const rates = [0, 0.1, 0.25, 0.5, 0.75]
    rates.forEach((rate, protectionClass) => {
      expect(getProtectedPmAirPassageRate(protectionClass), `class ${protectionClass}`).toBe(rate)
      expect(computeProtectedPmEffectiveMaximumOpening(2, 0.4, protectionClass)).toBeCloseTo(2 * (0.4 * rate + 0.6), 12)
    })
  })

  it('table 42, p. 261: occupants open less in noise, at night and while heating', () => {
    // Day is 7h to 21h and night 22h to 6h.
    for (let hour = 0; hour < 24; hour++) {
      const day = hour >= 7 && hour <= 21
      const row = (heating, occupied) => ['BR1', 'BR2', 'BR3'].map(noise => computeCpr(hour, noise, heating, occupied))
      expect(row(false, true), `${hour}h`).toEqual(day ? [1, 0.7, 0.7] : [1, 0.3, 0.3])
      expect(row(true, true), `${hour}h, heating`).toEqual([0.3, 0.3, 0.3])
      expect(row(false, false), `${hour}h, empty`).toEqual([0, 0, 0])
    }
  })

  it('opens between 10 °C and 18 °C outside, eq. 244', () => {
    // θiifr = 26 °C, previous operative temperature 27 °C. Closed above min(26 − 1; 27 + 3).
    for (const [outside, share] of [[9, 0], [10, 0], [14, 0.5], [18, 1], [24.9, 1], [25.1, 0]]) expect(computeModExtManualThB(outside, 27, 26, true), `${outside} °C`).toBeCloseTo(share, 12)
    expect(computeModExtManualThB(20, 27, 26, false)).toBe(0)
    // With θiifr = 16 °C the upper threshold is 15 °C, not 18.
    expect(computeModExtManualThB(12.5, 27, 16, true)).toBeCloseTo(0.5, 12)
    // Operative 19 °C: closed above 22 °C.
    expect([21.9, 22.1].map(outside => computeModExtManualThB(outside, 19, 26, true))).toEqual([1, 0])
    // Our own hypothesis for the days without that authorisation: Figure 61 with Eq. 241 as p. 261 has them, up to 3 °C above indoors.
    for (const [outside, share] of [[10, 0], [14, 0.5], [18, 1], [25.1, 1], [29.9, 1], [30.1, 0]]) expect(computeModExtManualThB(outside, 27, 26, 'GENERAL_RULE')).toBeCloseTo(share, 12)
  })

  it('opens on return to a room that cools down as equation 345 of 2012 has it (AMB-364)', () => {
    const ratio = (thetaOpPrevC, prevRatio = 0, isHeatingSeasonWithoutCooling = false, heatingSeasonRiseC = 1) => computeRouvThetaOpManualThB({
      thetaOpPrevC, prevRatio, occupied: true, thetaIifrC: 26, isHeatingSeasonWithoutCooling, heatingSeasonRiseC, returnToCoolingRoom: true
    })
    // From shut: shut below 23 °C, where windows begin to shut, half open up to 25 °C, where they are fully open.
    for (const [theta, share] of [[21.9, 0], [22.3, 0], [22.9, 0], [23, 0.5], [24.45, 0.5], [24.9, 0.5], [25, 1], [26, 1]]) expect(ratio(theta), `${theta} °C`).toBe(share)
    // From open, the line on which windows shut is the most, from 1 at 23 to 0 at 22 °C.
    expect([ratio(22.7, 1), ratio(22.7, 0.2), ratio(24.9, 1)]).toEqual([expect.closeTo(0.7, 12), 0.2, 0.5])
    // In the heating season both are 1 to 2 °C higher.
    expect([24.9, 25, 25.9, 26].map(theta => ratio(theta, 0, true, 0))).toEqual([0, 0.5, 0.5, 1])
  })

  it('follows the inside temperature with hysteresis, figure 62 (AMB-217)', () => {
    const ratio = (thetaOpPrevC, prevRatio, isHeatingSeasonWithoutCooling = false, occupied = true) =>
      computeRouvThetaOpManualThB({ thetaOpPrevC, prevRatio, occupied, thetaIifrC: 26, isHeatingSeasonWithoutCooling })
    // Outside the heating season: opening from 24 to 25 °C, closing from 23 down to 22 °C. While heating, 2 °C higher.
    for (const shift of [0, 2]) {
      const heating = shift === 2
      expect(ratio(23.9 + shift, 0, heating)).toBe(0)
      expect(ratio(24.5 + shift, 0, heating)).toBeCloseTo(0.5, 12)
      // Between the two lines a shut window stays shut and an open one stays open.
      expect([0, 1].map(before => ratio(23.5 + shift, before, heating))).toEqual([0, 1])
      expect(ratio(25.1 + shift, 0, heating)).toBe(1)
      expect(ratio(23.1 + shift, 1, heating)).toBe(1)
      expect(ratio(22.5 + shift, 1, heating)).toBeCloseTo(0.5, 12)
      expect(ratio(21.9 + shift, 1, heating)).toBe(0)
    }
    expect(ratio(27, 1, false, false)).toBe(0)
    // Our hypothesis for the heating season: open from 25 to 26 °C, and shut from 25 to 24 °C as printed.
    const ours = (thetaOpPrevC, prevRatio) => computeRouvThetaOpManualThB({ thetaOpPrevC, prevRatio, occupied: true, thetaIifrC: 26, isHeatingSeasonWithoutCooling: true, heatingSeasonRiseC: 0 })
    expect([[25, 0], [25.4, 0], [26, 0], [25, 1], [24.6, 1], [24, 1]].map(([theta, before]) => ours(theta, before))).toEqual([0, 0.4, 1, 1, 0.6, 0].map(share => expect.closeTo(share, 12)))
  })

  it('moves air by wind and buoyancy, eq. 251 and table 41: Cw 0.001, Cst 0.0035', () => {
    // Free area 0.8 m², wind 3 m/s, height 1.5 m and 4 K: the stronger of 0.001 V² and 0.0035 H Δθ.
    expect(computeSurventilationFlow(0.8, 0.5, 3, 1.5, 4, false)).toBeCloseTo(3600 * 0.4 * Math.sqrt(0.0035 * 1.5 * 4), 8)
    expect(computeSurventilationFlow(0.8, 0.5, 5, 1.5, 0, false)).toBeCloseTo(3600 * 0.4 * Math.sqrt(0.001 * 25), 8)
  })
})

describe('shutters and blinds of a dwelling (AIII §5.9, pp. 180–218)', () => {
  const SEASONS = ['winter', 'mid', 'summer_below', 'summer_above']
  const percent = record => SEASONS.map(season => Math.round(record[season] * 1000) / 10)
  const occupied = matrix => [percent(matrix.Rprot0), SEASONS.map(season => matrix.Eclman[season] / 1000), percent(matrix.RprotWithPm2), matrix.nightRprot * 100]
  const empty = matrix => [percent(matrix.RprotDay), matrix.nightRprot * 100]
  // Columns: winter, mid-season, summer below 26.5 °C, summer from 26.5 °C. Rows: closure in the dark (%), light that closes
  // everything (klux), closure with a second protection (%), then the closure at night (%).
  it.each([
    ['figure 35, shutter, no motor', VOLET_MANUAL_HAB.nonMotorized.occ, [[15, 15, 20, 25], [100, 100, 80, 60], [15, 15, 20, 40], 80]],
    ['figure 35, shutter, motor', VOLET_MANUAL_HAB.motorized.occ, [[10, 10, 20, 30], [100, 100, 60, 40], [10, 10, 20, 40], 90]],
    ['figure 35, shutter, override without detector', VOLET_DEROGATION_HAB.sansDetecteur, [[10, 10, 20, 30], [100, 100, 60, 40], [10, 10, 20, 50], 80]],
    ['figure 35, shutter, override with detector', VOLET_DEROGATION_HAB.avecDetecteur, [[10, 10, 20, 30], [100, 100, 50, 30], [10, 10, 20, 50], 90]],
    ['figure 38, roller blind, no motor', STORE_ENROULABLE_MANUAL_HAB.nonMotorized.occ, [[10, 10, 15, 20], [100, 80, 60, 40], [10, 10, 15, 40], 10]],
    ['figure 38, roller blind, motor', STORE_ENROULABLE_MANUAL_HAB.motorized.occ, [[10, 10, 20, 30], [100, 60, 50, 30], [10, 10, 20, 50], 10]],
    ['figure 38, roller blind, override without detector', STORE_ENROULABLE_DEROGATION_HAB.sansDetecteur, [[10, 10, 20, 30], [100, 60, 50, 30], [10, 10, 20, 50], 10]],
    ['figure 38, roller blind, override with detector', STORE_ENROULABLE_DEROGATION_HAB.avecDetecteur, [[10, 10, 20, 30], [60, 60, 40, 30], [10, 10, 20, 50], 10]]
  ])('%s, occupied', (_name, matrix, expected) => expect(occupied(matrix)).toEqual(expected))

  it.each([
    ['figure 35, shutter, no motor', VOLET_MANUAL_HAB.nonMotorized.inocc, [[20, 20, 20, 40], 70]],
    ['figure 35, shutter, motor', VOLET_MANUAL_HAB.motorized.inocc, [[10, 10, 20, 50], 80]],
    ['figure 38, roller blind, no motor', STORE_ENROULABLE_MANUAL_HAB.nonMotorized.inocc, [[10, 20, 30, 40], 20]],
    ['figure 38, roller blind, motor', STORE_ENROULABLE_MANUAL_HAB.motorized.inocc, [[10, 20, 30, 60], 10]]
  ])('%s, empty', (_name, matrix, expected) => expect(empty(matrix)).toEqual(expected))

  // Figure 44, p. 205, and figure 46: day below the light limit, day above it, night; each hot then cool.
  const automatic = (matrix, presence) => ['winter', 'mid', 'summer'].map(season => {
    const { day, night } = matrix[presence][season]
    return [day.etpBelow, day.etpAbove, night].flatMap(({ high, low }) => [high * 100, low * 100])
  })
  it('figure 44, automatic shutter or roller blind', () => {
    expect(automatic(AUTO_RES_VOLET_STORE, 'occ')).toEqual([[0, 0, 0, 0, 100, 100], [0, 0, 50, 0, 100, 100], [50, 0, 100, 75, 50, 90]])
    expect(automatic(AUTO_RES_VOLET_STORE, 'inocc')).toEqual([[0, 0, 0, 0, 100, 100], [0, 0, 50, 0, 100, 100], [100, 75, 100, 75, 50, 50]])
  })
  it('figure 46, automatic Venetian blind: below the light limit, above it, night', () => {
    for (const presence of ['occ', 'inocc']) {
      expect(automatic(AUTO_RES_VENITIEN, presence).map(row => [row[0], row[2], row[4]])).toEqual([[0, 0, 100], [0, 50, 100], [100, 100, 50]])
    }
  })

  it('table 33 and figure 34: limits, and the share of bays someone can operate', () => {
    expect([TOPJ1_LIM_MANU_C, VVENTLIM_MANU_SE_MS, VVENTLIM_MANU_SV_MS, ECLIM_MANU_SV_LUX]).toEqual([26.5, 10, 10, 15000])
    expect([1, 2, 3].map(figure34UsageParameters)).toEqual([{ pocc: 0.5, pderog: 0.25 }, { pocc: 0.7, pderog: 0.25 }, { pocc: 0.5, pderog: 0.25 }])
  })

  const shutter = input => computeManualRprot({ pmType: 'volet', usage: 1, motorized: false, hasSecondPM: false, etpLux: 0, ioccGpm: 1, saisonGpm: 'winter', prevDayMaxOperativeC: 20, poccZ: 0.5, ...input })
  it('eqs. 177, 178 and 186: closes in proportion to the light, on the bays someone can operate', () => {
    // Winter, 50 klux: 0.15 + 0.85 × 50/100 = 0.575 for half of the bays and 0.20 for the other half.
    const { rprotOccupiedShare, partGpm, rprot } = shutter({ etpLux: 50000 })
    expect([rprotOccupiedShare, partGpm]).toEqual([0.575, 0.5])
    expect(rprot).toBeCloseTo((0.575 + 0.2) / 2, 12)
    expect(shutter({ etpLux: 120000 }).rprotOccupiedShare).toBe(1)
    expect(shutter({ etpLux: 50000, ioccGpm: 0 })).toMatchObject({ partGpm: 0, rprot: 0.2 })
    // Table 33: the summer columns change when the day before reached 26.5 °C.
    const summer = prevDayMaxOperativeC => shutter({ etpLux: 30000, saisonGpm: 'summer', prevDayMaxOperativeC }).rprotOccupiedShare
    expect([summer(26.4), summer(26.6)]).toEqual([0.5, 0.625].map(value => expect.closeTo(value, 12)))
  })

  it('figure 41, p. 203: Venetian blind below and from 15,000 lux, at night, and in an empty dwelling', () => {
    const venetian = (saisonGpm, etpLux, ioccGpm) => computeManualRprot({ pmType: 'store_venitien', mode: 0, usage: 1, hasSecondPM: false, etpLux, ioccGpm, saisonGpm, storeIsExterior: true, windSpeedMs: 3 })
    const row = season => [venetian(season, 14999, 1).rprotOccupiedShare, venetian(season, 15000, 1).rprotOccupiedShare, venetian(season, 0, -1).rprotUnoccupiedShare, venetian(season, 20000, 0).rprotUnoccupiedShare]
    expect(['winter', 'mid', 'summer'].map(row)).toEqual([[0.2, 0.6, 0.7, 0.4], [0.1, 0.4, 0.7, 0.2], [0.2, 0.7, 0.7, 0.4]])
  })

  it('raises an exterior blind from 10 m/s of wind (eqs. 192 and 196), and never a shutter', () => {
    const blind = windSpeedMs => shutter({ pmType: 'store_enroulable', etpLux: 50000, storeIsExterior: true, windSpeedMs }).rprot
    expect(blind(9.9)).toBeGreaterThan(0)
    expect(blind(10)).toBe(0)
    expect(shutter({ etpLux: 50000, windSpeedMs: 20 }).rprot).toBeGreaterThan(0)
  })

  it('takes the shutter season from the heating and cooling seasons, eq. 181', () => {
    expect([1, 2, 3, 4].map(saisonGpmFromSeasonType)).toEqual(['summer', 'mid', 'winter', 'mid'])
  })

  it('keeps the branch reached outside the band, figure 31', () => {
    expect(resolveAutoLimb(26.1, 26, 24, 'low')).toBe('high')
    expect(resolveAutoLimb(23.9, 26, 24, 'high')).toBe('low')
    for (const branch of ['high', 'low']) expect(resolveAutoLimb(25, 26, 24, branch)).toBe(branch)
  })

  it('closes more on hot days of the adaptive comfort period, table 34, p. 218 (Th-D)', () => {
    const hot = (pmMotorized, etpLux, ioccGpm, adaptiveComfortPeriod = true, previousDayMaxOperativeC = 27) => computeDhManualShutterRprot({
      mode: 'TH_D', usage: 1, pmType: 'volet', gpmControl: 'manual', pmMotorized, hasSecondPM: false, etpLux, ioccGpm, saisonGpm: 'summer', adaptiveComfortPeriod, previousDayMaxOperativeC })
    expect(hot(true, 0.0001, 1).jour).toBe(computeJourManual(1, 0.0001))
    // Closure in the dark is at least 80 % with a motor and 70 % without; eq. 177 then adds light over 40 or 60 klux.
    expect(hot(true, 5000, 1).rprotOccupiedShare).toBeCloseTo(0.8 + 0.2 * 5 / 40, 12)
    expect(hot(false, 5000, 1).rprotOccupiedShare).toBeCloseTo(0.7 + 0.3 * 5 / 60, 12)
    expect([hot(true, 5000, 0).rprotUnoccupiedShare, hot(false, 5000, 0).rprotUnoccupiedShare]).toEqual([0.8, 0.7])
    // Not hot the day before: the ordinary summer column.
    expect(hot(true, 5000, 0, true, 26).rprotUnoccupiedShare).toBe(0.2)
  })

  it('does so for a roller blind too, with 50 % at night and the wind of eqs. 192 and 193 (Th-D)', () => {
    const blind = (pmMotorized, etpLux, ioccGpm, { wind = 3, storeIsExterior = true, day = 27, adaptiveComfortPeriod = true } = {}) => computeDhManualShutterRprot({
      mode: 'TH_D', usage: 1, pmType: 'store_enroulable', gpmControl: 'manual', pmMotorized, hasSecondPM: false, etpLux, ioccGpm, saisonGpm: 'summer', adaptiveComfortPeriod,
      previousDayMaxOperativeC: day, storeIsExterior, windSpeedMs: wind })
    // Figure 38 after a hot day: fully down at 30 klux with a motor and at 40 without. Table 34 raises the start to 80 and 70 %.
    expect(blind(true, 6000, 1).rprotOccupiedShare).toBeCloseTo(0.8 + 0.2 * 6 / 30, 12)
    expect(blind(false, 6000, 1).rprotOccupiedShare).toBeCloseTo(0.7 + 0.3 * 6 / 40, 12)
    expect([blind(true, 6000, 0).rprotUnoccupiedShare, blind(false, 6000, 0).rprotUnoccupiedShare]).toEqual([0.8, 0.7])
    // At night 50 %, more than the 10 and 20 % of Figure 38.
    expect(blind(false, 0, 1)).toMatchObject({ rprotOccupiedShare: 0.5, rprotUnoccupiedShare: 0.5, rprot: 0.5 })
    expect(blind(false, 0, -1).rprot).toBe(0.5)
    // Outside the adaptive period, or after a cooler day, Figure 38 alone.
    expect(blind(false, 0, 1, { adaptiveComfortPeriod: false })).toMatchObject({ rprotOccupiedShare: 0.1, rprotUnoccupiedShare: 0.2 })
    expect(blind(false, 6000, 1, { day: 26 }).rprotOccupiedShare).toBeCloseTo(0.15 + 0.85 * 6 / 60, 12)
    // From 10 m/s people at home raise it, when it hangs outside.
    expect([blind(true, 6000, 1, { wind: 10 }).rprot, blind(true, 6000, 1, { wind: 9.99 }).rprot > 0]).toEqual([0, true])
    expect(blind(true, 6000, 1, { wind: 10, storeIsExterior: false }).rprot).toBe(blind(true, 6000, 1).rprot)
    expect(blind(true, 6000, 0, { wind: 10 }).rprot).toBe(0.8)
    expect(() => blind(true, 6000, 1, { wind: Number.NaN })).toThrow(/wind/)
    expect(() => blind(true, 6000, 1, { storeIsExterior: null })).toThrow(/Prot_ext/)
  })
})

describe('inertia (AIII pp. 312–313)', () => {
  // Table 53: Amq / A, and Cmq in kJ/K per m² of floor.
  it.each([[1, 2.5, 80], [2, 2.5, 110], [3, 2.5, 165], [4, 3, 260], [5, 3.5, 370]])('table 53, daily class %i', (inertiaClass, amqSurf, cmqSurf) => {
    expect(getDailyInertiaParameters(inertiaClass)).toEqual({ amqSurf, cmqSurf })
  })
  // Table 54 numbers its classes otherwise: 1 default, 2 very light, 3 light, 4 medium, 5 heavy. The first two take Cmq. Light is the 260 of the Th-Bat rules (AMB-099).
  const TABLE_54 = [[1, 110], [2, 110], [3, 260], [4, 500], [5, 850]]
  it.each(TABLE_54)('table 54, sequential class %i: Cms = %i, as the comfort calculation uses it', (type, cms) => {
    const inertia = resolveDhGroupInertia({ area: 100, daily: { inertiaClass: 2 }, sequential: { type }, annual: { type: 1 }, sequentialExchangeAreaRatio: 2, annualExchangeAreaRatio: 1.5 })
    expect(inertia.sequential.capacityDifference).toBeCloseTo((cms - 110) * 100 * 1000, 3)
    expect(inertia.annual.capacityDifference).toBe(0)
  })
})

// THB §1.5.2, tables 2 to 5, pp. 22–25. Columns: UV,ue = 0, 0.3, 1.5, 3, 7 and 9 W/(m²·K). Rows: Aiu/Aue up to the limit below, then above 50.
const RATIO_LIMITS = [0.25, 0.5, 0.75, 1, 1.25, 2, 2.5, 3, 3.5, 4, 6, 8, 10, 25, 50]
const UV = [0, 0.3, 1.5, 3, 7, 9]
const ATTIC_B = {
  2: [
    [0.95, 0.95, 1, 1, 1, 1],
    [0.95, 0.95, 0.95, 0.95, 1, 1],
    [0.9, 0.95, 0.95, 0.95, 0.95, 1],
    [0.85, 0.9, 0.9, 0.95, 0.95, 0.95],
    [0.85, 0.9, 0.9, 0.9, 0.95, 0.95],
    [0.8, 0.8, 0.85, 0.9, 0.9, 0.95],
    [0.75, 0.8, 0.8, 0.85, 0.9, 0.9],
    [0.7, 0.75, 0.8, 0.85, 0.9, 0.9],
    [0.65, 0.75, 0.75, 0.8, 0.85, 0.9],
    [0.65, 0.7, 0.75, 0.8, 0.85, 0.9],
    [0.55, 0.6, 0.65, 0.7, 0.8, 0.85],
    [0.45, 0.55, 0.6, 0.65, 0.75, 0.8],
    [0.4, 0.5, 0.5, 0.6, 0.7, 0.75],
    [0.35, 0.4, 0.45, 0.5, 0.6, 0.7],
    [0.2, 0.25, 0.3, 0.35, 0.45, 0.5],
    [0.1, 0.15, 0.15, 0.2, 0.25, 0.3]
  ],
  3: [
    [0.8, 0.85, 0.85, 0.9, 0.95, 0.95],
    [0.65, 0.75, 0.75, 0.8, 0.85, 0.9],
    [0.55, 0.65, 0.7, 0.75, 0.8, 0.85],
    [0.5, 0.55, 0.6, 0.7, 0.75, 0.8],
    [0.45, 0.5, 0.55, 0.65, 0.7, 0.8],
    [0.35, 0.4, 0.45, 0.5, 0.6, 0.7],
    [0.3, 0.35, 0.4, 0.45, 0.55, 0.65],
    [0.25, 0.3, 0.35, 0.4, 0.5, 0.6],
    [0.2, 0.3, 0.3, 0.4, 0.5, 0.55],
    [0.2, 0.25, 0.3, 0.35, 0.45, 0.5],
    [0.15, 0.2, 0.2, 0.25, 0.35, 0.4],
    [0.1, 0.15, 0.15, 0.2, 0.3, 0.35],
    [0.1, 0.1, 0.15, 0.2, 0.25, 0.3],
    [0.05, 0.1, 0.1, 0.15, 0.2, 0.25],
    [0.05, 0.05, 0.05, 0.05, 0.1, 0.15],
    [0, 0, 0, 0.05, 0.05, 0.05]
  ],
  4: [
    [0.35, 0.5, 0.6, 0.65, 0.75, 0.85],
    [0.2, 0.35, 0.45, 0.5, 0.6, 0.7],
    [0.15, 0.25, 0.35, 0.4, 0.5, 0.65],
    [0.15, 0.2, 0.25, 0.35, 0.4, 0.55],
    [0.1, 0.15, 0.25, 0.3, 0.35, 0.5],
    [0.05, 0.1, 0.15, 0.2, 0.25, 0.4],
    [0.05, 0.1, 0.15, 0.15, 0.2, 0.35],
    [0.05, 0.1, 0.1, 0.15, 0.2, 0.3],
    [0.05, 0.05, 0.1, 0.1, 0.15, 0.25],
    [0.05, 0.05, 0.1, 0.1, 0.15, 0.25],
    [0, 0.05, 0.05, 0.05, 0.1, 0.2],
    [0, 0.05, 0.05, 0.05, 0.1, 0.15],
    [0, 0.05, 0.05, 0.05, 0.05, 0.1],
    [0, 0, 0.05, 0.05, 0.05, 0.1],
    [0, 0, 0, 0, 0, 0.05],
    [0, 0, 0, 0, 0, 0]
  ],
  5: [
    [0.8, 0.9, 0.9, 0.95, 0.95, 0.95],
    [0.65, 0.8, 0.85, 0.85, 0.9, 0.95],
    [0.55, 0.7, 0.75, 0.8, 0.85, 0.9],
    [0.5, 0.65, 0.7, 0.75, 0.85, 0.9],
    [0.45, 0.6, 0.65, 0.75, 0.8, 0.9],
    [0.35, 0.45, 0.55, 0.65, 0.7, 0.8],
    [0.3, 0.4, 0.5, 0.55, 0.65, 0.8],
    [0.25, 0.35, 0.45, 0.55, 0.6, 0.75],
    [0.2, 0.35, 0.4, 0.5, 0.6, 0.7],
    [0.2, 0.3, 0.4, 0.45, 0.55, 0.7],
    [0.15, 0.25, 0.3, 0.35, 0.45, 0.6],
    [0.1, 0.2, 0.25, 0.3, 0.4, 0.55],
    [0.1, 0.15, 0.2, 0.25, 0.35, 0.45],
    [0.05, 0.1, 0.15, 0.2, 0.25, 0.4],
    [0.05, 0.05, 0.1, 0.1, 0.15, 0.25],
    [0, 0.05, 0.05, 0.05, 0.05, 0.1]
  ]
}

describe('unheated spaces (THB §1.5, pp. 21–27)', () => {
  const pick = (table, ratio, uvSource) => selectAtticBFactor({ buildingId: 'b', atticId: 'a',
    aiuInsulation: table === 2 || table === 5 ? 'INSULATED' : 'NON_INSULATED', aueInsulation: table === 4 || table === 5 ? 'INSULATED' : 'NON_INSULATED',
    ratioSource: { kind: 'EXPLICIT_RATIO', aiuOverAue: ratio }, uvSource }).value

  it.each([[2, 'ceiling insulated, roof not'], [3, 'neither insulated'], [4, 'roof insulated, ceiling not'], [5, 'both insulated']])('table %i (%s): 16 rows × 6 columns', (table) => {
    const wrong = []
    ATTIC_B[table].forEach((row, i) => row.forEach((value, j) => {
      // Each row holds at its upper limit and just above the previous one.
      for (const ratio of [RATIO_LIMITS[i] ?? 80, (RATIO_LIMITS[i - 1] ?? 0.1) + 0.001]) {
        const actual = pick(table, ratio, { kind: 'EXPLICIT_UV', uvUe: UV[j] })
        if (Math.abs(actual - value) > 1e-12) wrong.push(`Aiu/Aue ${ratio}, UV ${UV[j]}: the text gives ${value}, the code ${actual}`)
      }
    }))
    expect(wrong).toEqual([])
  })

  it('table 6, p. 26: an attic is strongly, weakly or very weakly ventilated at Ao/Ac 0.003 and 0.0003', () => {
    const attic = ao => pick(2, 1, { kind: 'TABLE_6', usageFamily: 'MI', ao, ac: 100 })
    // Table 2, ratio 1: 0.95 with UV = 9, 0.95 with 3 and 0.90 with 0.3.
    expect([1, 0.1, 0.01].map(attic)).toEqual([0.95, 0.95, 0.9])
    // Table 3, ratio 1: 0.80, 0.70 and 0.55, which tells the three rows apart.
    expect([1, 0.1, 0.01].map(ao => pick(3, 1, { kind: 'TABLE_6', usageFamily: 'MI', ao, ac: 100 }))).toEqual([0.8, 0.7, 0.55])
  })

  it('b = Due / (Due + Diu), with 0.33 Wh/(m³·K) for air (formulas 4 to 6)', () => {
    const { b } = calculateUnheatedBufferLossReduction({ heatedToBufferTransmission: 20, bufferToExteriorTransmission: 60, airFromHeatedVolume: 10, airFromExterior: 100 })
    expect(b).toBeCloseTo(93 / (93 + 23.3), 12)
  })
})

describe('ground floors (THB §4.3.1.2, pp. 249–256)', () => {
  const slab = (effectiveFloorResistance, soilConductivity = 2) => calculateSlabOnGroundUValue({ area: 100, perimeter: 40, wallThickness: 0.3, soilConductivity, effectiveFloorResistance,
    surfaceConditions: { kind: 'CONVENTIONAL', heatFlow: 'DOWNWARD' }, insulation: { kind: 'CONTINUOUS' } })
  it('slab on the ground, formulas 242 to 247, with surface resistances 0.17 and 0.04', () => {
    // B′ = 2 × 100 / 40 = 5 m. Insulated, dt = 0.3 + 2 × (0.17 + 3 + 0.04) = 6.72 m ≥ B′: U = 2 / (0.457 × 5 + 6.72).
    expect(slab(3)).toBeCloseTo(2 / 9.005, 10)
    // Bare, dt = 0.72 m < B′: U = 2 × 2 / (5π + 0.72) × ln(5π / 0.72 + 1).
    expect(slab(0)).toBeCloseTo(4 / (5 * Math.PI + 0.72) * Math.log(5 * Math.PI / 0.72 + 1), 10)
  })

  // Table 64, p. 255: wind protection 0.02 sheltered, 0.05 average, 0.10 exposed.
  it.each([['SHELTERED', 0.02], ['AVERAGE', 0.05], ['EXPOSED', 0.1]])('ventilated crawl space, %s site: fw = %d (formulas 253, 255 and 257)', (windProtection, fw) => {
    const { groundUValue, exteriorUValue, unroundedUValue } = calculateUnheatedSubfloorTransmittance({
      kind: 'NATURALLY_VENTILATED_CRAWLSPACE', area: 100, floorPerimeter: 40, voidPerimeter: 40, wallThickness: 0.3, soilConductivity: 2, groundInsulationResistance: 0,
      groundSurfaceConditions: { kind: 'CONVENTIONAL', heatFlow: 'DOWNWARD' }, aboveGroundHeight: 0.5, aboveGroundWallUValue: 1, depth: 0, ventilationOpeningArea: 0.1,
      wind: { kind: 'CONVENTIONAL_NO_MEASUREMENT' }, windProtection, floor: { uValue: 0.3, intermediateLinearBridges: [], intermediatePointBridges: [] }
    })
    // Ground as a bare slab. Ux = 2 h Uw / B′ + 1450 ε v fw / B′ with ε = 0.1/40 and v = 4 m/s.
    const ground = 4 / (5 * Math.PI + 0.72) * Math.log(5 * Math.PI / 0.72 + 1)
    const outside = 2 * 0.5 / 5 + 1450 * 0.1 / 40 * 4 * fw / 5
    expect(groundUValue).toBeCloseTo(ground, 10)
    expect(exteriorUValue).toBeCloseTo(outside, 10)
    expect(unroundedUValue).toBeCloseTo(1 / (1 / 0.3 + 1 / (ground + outside)), 10)
  })
})
