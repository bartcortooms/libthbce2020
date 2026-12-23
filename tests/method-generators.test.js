// Default performance of heat pumps, gas boilers and photovoltaic modules, and the Bbio weights.
// Every expected value was read in Annexe III (arrêté du 4 août 2021, consolidated edition, its own page numbers), not in src/.
import { describe, expect, it } from 'vitest'
import { AIR_AIR_HEATING_MATRIX } from '../dist/method/core/generation/air-to-air-heat-pump.js'
import { AIR_AIR_COOLING_EER_CNN, AIR_AIR_COOLING_PABS_CNN } from '../dist/method/core/generation/air-to-air-cooling.js'
import { prepareAirWaterEcsMatrix } from '../dist/method/core/generation/air-water-ecs-matrix.js'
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
