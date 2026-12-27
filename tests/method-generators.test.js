// Default performance of heat pumps, gas boilers and photovoltaic modules, and the Bbio weights.
// Every expected value was read in Annexe III (arrêté du 4 août 2021, consolidated edition, its own page numbers), not in src/.
import { describe, expect, it } from 'vitest'
import { compile, exampleHouse, simulate, siteOf, teachingClimate } from 'libthbce2020'
import { AIR_AIR_HEATING_MATRIX } from '../dist/method/core/generation/air-to-air-heat-pump.js'
import { AIR_AIR_COOLING_EER_CNN, AIR_AIR_COOLING_PABS_CNN } from '../dist/method/core/generation/air-to-air-cooling.js'
import { completeAirWaterEcsMatrix, prepareAirWaterEcsMatrix } from '../dist/method/core/generation/air-water-ecs-matrix.js'
import { prepareNaturalGasCondensingBoiler } from '../dist/method/core/generation/natural-gas-condensing-boiler.js'
import { PV_CONNECTION_MISMATCH_FACTOR } from '../dist/method/core/generation/photovoltaic-field.js'

const close = values => values.map(value => expect.closeTo(value, 10))

describe('air-to-air heat pump (§8.23.3.3.2 and §8.23.3.5.2)', () => {
  it('heating, below 100 kW: tables 154 and 155, pp. 766–767', () => {
    const { copDownstream, copUpstream, powerDownstream, powerUpstream } = AIR_AIR_HEATING_MATRIX.defaults
    // Inside 5, 10, 15, 20 and 25 °C, relative to 20 °C. Outside −15, −7, 2, 7 and 20 °C, relative to 7 °C; −15 is printed relative to −7.
    expect(copDownstream).toEqual([1.3, 1.2, 1.1, 1, 0.9])
    expect(copUpstream).toEqual(close([0.5 * 0.8, 0.5, 0.8, 1, 1.25]))
    expect(powerDownstream).toEqual([1.15, 1.1, 1.05, 1, 0.95])
    expect(powerUpstream).toEqual(close([0.86 * 0.92, 0.86, 0.95, 1, 1.13]))
  })
  it('cooling: tables 199 and 200, p. 797', () => {
    // Inside relative to 27 °C, outside relative to 35 °C.
    expect(AIR_AIR_COOLING_EER_CNN).toEqual({ downstream22: 0.9, downstream32: 1.075, downstream37: 1.15, upstream5: 1.6, upstream15: 1.4, upstream25: 1.2, upstream45: 0.8 })
    expect(AIR_AIR_COOLING_PABS_CNN).toEqual({ downstream22: 0.95, downstream32: 1.05, downstream37: 1.1, upstream5: 1.3, upstream15: 1.2, upstream25: 1.1, upstream45: 0.9 })
  })
})

describe('air-to-water heat pump for hot water: tables 178 and 179, p. 783', () => {
  // Rows: water at 5 to 65 °C, relative to 45 °C. Columns: outside −7, 2, 7, 20 and 35 °C, relative to 7 °C. Default COP 2.7 × 0.8.
  const { cop, absorbedPowerW } = prepareAirWaterEcsMatrix({ performance: { kind: 'SOURCE_DEFAULT_COP', absorbedPowerPivotW: 1000 }, limits: { selector: 'NONE' } }, 'test', { admitMeasuredPivot: false })
  it.each([[5, 1.8, 1.4], [15, 1.6, 1.3], [25, 1.4, 1.2], [35, 1.2, 1.1], [45, 1, 1], [55, 0.8, 0.9], [65, 0.6, 0.8]])('water at %i °C: COP × %d, power × %d', (water, forCop, forPower) => {
    const row = (water - 5) / 10
    expect(cop[row]).toEqual(close([0.5, 0.8, 1, 1.25, 1.5].map(air => 2.16 * forCop * air)))
    expect(absorbedPowerW[row]).toEqual(close([0.86, 0.95, 1, 1.13, 1.28].map(air => 1000 * forPower * air)))
  })
})

describe('air-to-water heat pump with several measured points for hot water: tableau 177, p. 782', () => {
  const measured = { kind: 'MEASURED_CELLS', airTemperaturesC: [2, 7], downstreamWaterTemperaturesC: [35, 45], cop: [[3, 4], [2.5, 3]],
    absorbedPowerW: [[1000, 1100], [1200, 1300]], performanceStatus: [['CERTIFIED', 'CERTIFIED'], ['CERTIFIED', 'JUSTIFIED']] }
  const table = (change = {}, beside = {}) => completeAirWaterEcsMatrix({ kind: 'AIR_OUTDOOR_WATER_ECS', service: 'ECS', limits: { selector: 'NONE' },
    performance: { ...measured, ...change }, ...beside }, 'test')

  it('keeps them, and completes the column of 7 °C before each row (Eqs. 1256 and 1257)', () => {
    const { usefulEcsCop, absorbedPowerW, cellProvenance } = table()
    // Rows 35 °C (index 3), 45 °C (4) and 55 °C (5); columns -7, 2, 7, 20 and 35 °C. The justified 3 counts as 2.7.
    // At 35 °C the ratios apply to the 4 that was measured there, and not to 1.2 times the pivot.
    const wanted = { 3: [[2, 3, 4, 5, 6], [946, 1000, 1100, 1243, 1408]], 4: [[1.35, 2.5, 2.7, 3.375, 4.05], [1118, 1200, 1300, 1469, 1664]],
      5: [[1.08, 1.728, 2.16, 2.7, 3.24], [1006.2, 1111.5, 1170, 1322.1, 1497.6]] }
    for (const [row, [cop, power]] of Object.entries(wanted)) {
      cop.forEach((value, column) => expect(usefulEcsCop[row][column], `COP ${row} ${column}`).toBeCloseTo(value, 10))
      power.forEach((value, column) => expect(absorbedPowerW[row][column], `power ${row} ${column}`).toBeCloseTo(value, 8))
    }
    expect(cellProvenance[4]).toEqual(['SOURCE_DERIVED', 'CERTIFIED', 'JUSTIFIED', 'SOURCE_DERIVED', 'SOURCE_DERIVED'])
  })

  it('refuses another choice of temperatures, a missing value and a second table', () => {
    expect(() => table({ airTemperaturesC: [7, 20] })).toThrow(/airTemperaturesC/)
    expect(() => table({ downstreamWaterTemperaturesC: [45, 55] })).toThrow(/downstreamWaterTemperaturesC/)
    expect(() => table({ cop: [[3, 4]] })).toThrow(/performance.cop/)
    expect(() => table({ cop: [[3, 0], [2.5, 3]] })).toThrow(/performance.cop/)
    expect(() => table({}, { cop: [] })).toThrow(/conflicts/)
  })

  it('gives the house the same year as the whole table that follows from them, and another than its pivot alone', async () => {
    const input = exampleHouse('air-water'), weather = teachingClimate(siteOf(input))
    const cep = async performance => {
      const study = exampleHouse('air-water')
      const { performance: _p, airTemperaturesC: _a, downstreamWaterTemperaturesC: _d, cop: _c, absorbedPowerW: _w, performanceStatus: _s, ...ecs } = study.installation.hp.ecs
      void [_p, _a, _d, _c, _w, _s]
      study.installation.hp.ecs = { ...ecs, ...performance }
      const { cep: result } = await simulate(compile(study, weather), { indicators: ['cep'] })
      expect(result).toMatchObject({ status: 'computed' })
      return result.value
    }
    const { usefulEcsCop, absorbedPowerW } = table()
    const whole = { airTemperaturesC: [-7, 2, 7, 20, 35], downstreamWaterTemperaturesC: [5, 15, 25, 35, 45, 55, 65], cop: usefulEcsCop, absorbedPowerW,
      performanceStatus: usefulEcsCop.map(row => row.map(() => 'CERTIFIED')) }
    const several = await cep({ performance: measured })
    expect(several).toBeCloseTo(await cep(whole), 10)
    const one = await cep({ performance: { kind: 'MEASURED_PIVOT', status: 'JUSTIFIED', copPivot: 3, absorbedPowerPivotW: 1300 } })
    expect(Math.abs(one - several)).toBeGreaterThan(0.1)
  }, 60000)
})

describe('gas condensing boiler without product data (§8.19.3.1.4, pp. 699–701)', () => {
  const election = { status: 'SOURCE_DEFAULT', source: 'test' }
  const boiler = kilowatts => prepareNaturalGasCondensingBoiler({
    kind: 'NATURAL_GAS_CONDENSING_BOILER', fuel: 'NATURAL_GAS', technology: 'CONDENSING', service: 'HEATING_ONLY', count: 1, productId: 'p', source: 'test', basis: 'REFERENCE_EQUIPMENT',
    location: 'HEATED_VOLUME', generatorId: 'b', generationId: 'n', groupId: 'g', nominalPower: kilowatts * 1000, intermediatePower: kilowatts * 300, nominalEfficiency: election,
    intermediateEfficiency: election, standbyLoss: election, standbyAuxiliary: election, intermediateAuxiliary: election, nominalAuxiliary: election, wallLossCategory: 1
  })
  // Eqs. 1072 and 1073 with table 118: 94 + log Pn at full load and 103 + log Pn at part load, over the 1.11 of natural gas in table 116.
  it.each([[10, 95, 104], [100, 96, 105]])('%i kW: %d at full load and %d at part load, in percent of the net value', (kilowatts, full, part) => {
    expect(boiler(kilowatts).nominalEfficiencyPercentPCS).toBeCloseTo(full / 1.11, 10)
    expect(boiler(kilowatts).intermediateEfficiencyPercentPCS).toBeCloseTo(part / 1.11, 10)
  })
})

it('photovoltaic modules lose 3 % in connections and mismatch: Fm = 0.97, table 327, p. 1348', () => expect(PV_CONNECTION_MISMATCH_FACTOR).toBe(0.97))
