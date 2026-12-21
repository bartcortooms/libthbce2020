import { describe, expect, it } from 'vitest'
import {
  compile, exampleFloorCet, exampleHouse, prepareAirWaterHeating, simulate, siteOf, teachingClimate
} from 'libthbce2020'

const example = () => exampleHouse('air-water').installation.hp.heating
const request = { outdoorC: 7, operatingWaterC: 32.5, requestedWh: 4900, assignedFraction: 1, authorized: true }

describe('one air/water heating hour', () => {
  it('derives the pivot from explicit source data and keeps copies independent', () => {
    const input = example()
    const pump = prepareAirWaterHeating(input)
    input.performance.absorbedPowerPivotW = 1
    expect(pump.matrix.outdoorC).toEqual([-15, -7, 2, 7, 20])
    expect(pump.matrix.waterC).toEqual([23.5, 32.5, 42.5, 51, 60])
    expect(pump.matrix.provenance[1][3]).toBe('SOURCE_DEFAULT_PIVOT')
    expect(pump.matrix.cop[1][3]).toBeCloseTo(0.8 * 3.5, 12)
    expect(pump.matrix.absorbedW[1][3]).toBe(1750)
    expect(pump.idlePowerPerMachineW).toBe(35)
    expect(() => { pump.matrix.cop[1][3] = 4 }).toThrow()
    const hot = pump.step(request)
    expect(hot.suppliedWh).toBeCloseTo(4900, 9)
    expect(hot.consumedWh).toBeCloseTo(1750, 9)
    expect(hot.auxiliaryWh).toBe(35)
    expect(hot.effectiveCop).toBeCloseTo(2.8, 12)
    hot.suppliedWh = 0
    expect(pump.step(request).suppliedWh).toBeCloseTo(4900, 9)
  })

  it('interpolates COP and electrical power independently, then applies capacity per machine', () => {
    // At 4.5 °C the weights for the 2 °C and 7 °C columns are each one half.
    // Water at 37.5 °C also splits rows 32.5 and 42.5 evenly.
    const pump = prepareAirWaterHeating({ ...example(), identicalMachines: 2 })
    const test = pump.step({ ...request, outdoorC: 4.5, operatingWaterC: 37.5, assignedFraction: 0.5 })
    const cop = 2.8 * 0.90 * 0.90
    const inputW = 1750 * 0.975 * 0.95
    expect(test.fullLoadCop).toBeCloseTo(cop, 12)
    expect(test.fullLoadAbsorbedW).toBeCloseTo(inputW, 9)
    expect(test.availableW).toBeCloseTo(cop * inputW / 2, 9)
    expect(test.suppliedWh).toBeCloseTo(cop * inputW, 9)
    expect(test.remainingWh).toBeCloseTo(4900 - cop * inputW, 9)
  })

  it('uses the assigned half-hour for running electricity, preserving auxiliary and idle terms', () => {
    const pump = prepareAirWaterHeating(example())
    const point = { ...request, assignedFraction: 0.5 }
    const row = pump.step(point)
    // 7 °C / 32.5 °C pivot, 1750 W absorbed, 35 W fixed auxiliary and 2.8 full-load COP.
    expect(row.suppliedWh).toBeCloseTo(2450, 9)
    expect(row.remainingWh).toBeCloseTo(2450, 9)
    expect(row.compressorRuntimeFraction).toBeCloseTo(0.5, 12)
    expect(row.compressorWh).toBeCloseTo((1750 - 35) / 2, 9)
    expect(row.cyclingWh).toBe(0)
    expect(row.auxiliaryWh).toBe(35)
    expect(row.consumedWh).toBeCloseTo(892.5, 9)
    expect(row.effectiveCop).toBeCloseTo(2450 / 892.5, 12)
    expect(row.sourceExchangeWh).toBeCloseTo(857.5 - 2450, 9)
    expect(pump.step({ ...point, requestedWh: 0 }).consumedWh).toBe(17.5)
  })

  it('rejects positive group heat with unrepresentable electricity or COP', () => {
    const pumpAtPivot = prepareAirWaterHeating(example())
    // A subnormal request can have a finite ratio to the auxiliary while runtime rounds to zero.
    expect(() => pumpAtPivot.step({ ...request, requestedWh: 1000 * Number.MIN_VALUE })).toThrow(/positive compressor/)
    for (const ratio of [0, 0.02]) {
      const pump = prepareAirWaterHeating({
        ...example(), identicalMachines: 2, idleRatio: { status: 'CERTIFIED', ratio }
      })
      expect(() => pump.step({ ...request, requestedWh: Number.MIN_VALUE })).toThrow(/positive heating supply/)
    }
  })

  it.each([
    ['EITHER', -7, 45, false], ['EITHER', -7.01, 45, true], ['EITHER', -7, 45.01, true],
    ['BOTH', -7.01, 45, false], ['BOTH', -7, 45.01, false], ['BOTH', -7.01, 45.01, true]
  ])('tests %s at %s °C air and %s °C water', (selector, outdoorC, operatingWaterC, cut) => {
    const limits = { selector, minimumOutdoorAirC: -7, maximumDepartureWaterC: 45 }
    const pump = prepareAirWaterHeating({ ...example(), limits })
    const row = pump.step({ ...request, outdoorC, operatingWaterC })
    expect(row.outsideLimits).toBe(cut)
    expect(row.availableFraction).toBe(cut ? 0 : 1)
    if (cut) {
      expect(row.remainingWh).toBe(4900)
      expect(row.auxiliaryWh).toBe(35)
      expect(row.effectiveCop).toBeNull()
    } else expect(row.suppliedWh).toBeGreaterThan(0)
  })

  it('distinguishes an unauthorized machine, an idle hour, no available time and no cutoffs', () => {
    const pump = prepareAirWaterHeating(example())
    expect(pump.step({ ...request, authorized: false }).consumedWh).toBe(0)
    expect(pump.step({ ...request, requestedWh: 0 }).consumedWh).toBe(35)
    expect(pump.step({ ...request, assignedFraction: 0 }).suppliedWh).toBe(0)
    expect(pump.step({ ...request, outdoorC: -10, operatingWaterC: 46 }).suppliedWh).toBeGreaterThan(0)
  })

  it('refuses unrepresentable derived cells before exposing a performance matrix', () => {
    const product = example()
    product.performance.absorbedPowerPivotW = Number.MAX_VALUE
    expect(() => prepareAirWaterHeating(product)).toThrow(/derived absorbed power/)
    product.performance = { ...example().performance, kind: 'DECLARED_COP', declaredCopPivot: Number.MIN_VALUE }
    expect(() => prepareAirWaterHeating(product)).toThrow(/derived COP/)
  })

  it('accepts a measured grid, including a declared status for each cell', () => {
    const { performance, ...common } = example()
    const temperatures = [-15, -7, 2, 7, 20]
    const grid = n => temperatures.map(() => temperatures.map(() => n))
    const measured = { ...common, airTemperaturesC: temperatures, meanWaterTemperaturesC: [23.5, 32.5, 42.5, 51, 60],
      cop: grid(3), absorbedPowerW: grid(1200), performanceStatus: grid('CERTIFIED') }
    const pump = prepareAirWaterHeating(measured)
    expect(pump.step(request).suppliedWh).toBeCloseTo(3600, 9)
    expect(pump.matrix.provenance[3][2]).toBe('CERTIFIED')
    expect(() => prepareAirWaterHeating({ ...measured, performance })).toThrow()
  })

  it('validates actual point operands and active product fields before use', () => {
    const pump = prepareAirWaterHeating(example())
    for (const key of Object.keys(request)) {
      const bad = { ...request }
      delete bad[key]
      expect(() => pump.step(bad)).toThrow()
    }
    const source = { kind: 'SOURCE_HEATING_EMITTER_TYPOLOGY' }
    expect(() => prepareAirWaterHeating({ ...example(), compressor: { kind: 'ON_OFF', emitterTypology: source } }))
      .toThrow(/numeric emitter/)
    expect(() => prepareAirWaterHeating({ ...example(), limits: { selector: 'EITHER', minimumOutdoorAirC: -7 } }))
      .toThrow(/maximumDepartureWaterC/)
    expect(() => prepareAirWaterHeating({ ...example(), ineffective: 1 })).toThrow(/ineffective/)
    expect(() => pump.step({ ...request, requestedWh: -1 })).toThrow()
    expect(() => pump.step({ ...request, assignedFraction: 1.1 })).toThrow()
    expect(() => pump.step({ ...request, outdoorC: NaN })).toThrow()
    expect(() => pump.step({ ...request, guessedWaterC: 12 })).toThrow(/guessedWaterC/)
  })

  it('replays a shared heating hour after hot water has used part of the interval', async () => {
    const house = exampleHouse('air-water')
    const pump = prepareAirWaterHeating(house.installation.hp.heating)
    const study = compile(house, teachingClimate(siteOf(house)))
    const report = await simulate(study, { indicators: ['finalEnergy'], hours: [0, 1, 7, 789, 4444, 8759] })
    expect(report.finalEnergy.status).toBe('computed')
    expect(report.hours.energy.some(({ airWater: hp }) =>
      hp.suppliedWh > 0 && hp.ecsRuntimeFraction > 0 && hp.assignedFraction < 1)).toBe(true)
    for (const { airWater: observed, outdoorC } of report.hours.energy) {
      const { authorized, operatingWaterC, assignedFraction, requestedWh } = observed
      const step = pump.step({ outdoorC, authorized, operatingWaterC, assignedFraction, requestedWh })
      for (const key of Object.keys(step)) expect(step[key]).toBe(observed[key])
    }
  }, 30000)

  it('agrees with the complete heating-only machine at actual annual operating points', async () => {
    const house = exampleFloorCet()
    const product = { ...house.installation.heatingGenerator }
    delete product.source
    delete product.basis
    const pump = prepareAirWaterHeating(product)
    const study = compile(house, teachingClimate(siteOf(house)))
    const report = await simulate(study, { indicators: ['finalEnergy'], hours: [0, 7, 12, 4320, 8000] })
    expect(report.finalEnergy.status).toBe('computed')
    expect(report.hours.energy.some(row => row.airWater.suppliedWh > 0)).toBe(true)
    for (const { airWater: observed, outdoorC } of report.hours.energy) {
      const { authorized, operatingWaterC, assignedFraction, requestedWh } = observed
      const step = pump.step({ outdoorC, authorized, operatingWaterC, assignedFraction, requestedWh })
      for (const key of Object.keys(step)) expect(step[key]).toBe(observed[key])
    }
  }, 30000)
})
