import { describe, expect, it } from 'vitest'
import { calculateSolarDistribution } from '../dist/method/core/solar/solar-distribution-calculator.js'
import { RCNetwork3Node } from '../dist/method/core/thermal-model/rc-network.js'
import { assertCompleteDistribution } from '../dist/method/simulation/invariants/distribution-completeness.js'
import { logger } from '../dist/method/utils/logger.js'
import { createInvariantChecker, InvariantViolation } from '../dist/method/validation/invariants/invariant-checker.js'
import {
  reportInvariantViolations, SimulationDiagnostics, withInvariantViolationScope
} from '../dist/method/validation/invariants/invariant-violation-log.js'

const check = createInvariantChecker().checkAll
const state = {
  indoorTemp: 293.15, surfaceTemp: 292.15, massTemp: 291.15, exteriorTemp: 283.15,
  heatingPower: 0, coolingPower: 0, solarGains: 0, internalGains: 0,
  ventilationLoss: 0, transmissionLoss: 0, timeStep: 3600
}
const source = 'annual simulation hour'

describe('hourly physics guards', () => {
  it('rejects invalid shares without clamping signed geometric distributions', () => {
    const shares = calculateSolarDistribution({
      heavyMassArea: 120, totalInternalSurfaceArea: 100, totalGlazingArea: 20
    })
    expect(Object.isFrozen(shares)).toBe(true)
    expect(shares.frmd).toBeCloseTo(1.35, 12)
    expect(shares.frld).toBeCloseTo(-0.45, 12)
    expect(() => assertCompleteDistribution(shares, 'solar')).not.toThrow()
    expect(() => assertCompleteDistribution({ air: 0.1, mass: 0.8 }, 'solar')).toThrow(/solar.*sum=/)
    expect(() => assertCompleteDistribution({ air: 1, mass: NaN }, 'solar')).toThrow(/mass.*finite/)
  })

  it('throws on malformed quantities even when collecting diagnostics', () => {
    const diagnostics = new SimulationDiagnostics()
    for (const invalid of [
      { indoorTemp: 373.16 }, { exteriorTemp: 223.14 }, { massTemp: NaN },
      { heatingPower: Infinity }, { coolingPower: -1 }, { internalGains: -1 },
      { solarGains: NaN }, { transmissionLoss: NaN }, { ventilationLoss: Infinity },
      { timeStep: 0 }, { storedEnergy: 0 }, { previousStoredEnergy: NaN, storedEnergy: 0 }
    ]) {
      expect(() => diagnostics.run(() => check({ ...state, ...invalid }))).toThrow(InvariantViolation)
    }
    expect(diagnostics.report().advisories).toHaveLength(0)
  })

  it('balances heat removal and signed losses against stored energy in joules', () => {
    // Removing 100 W with a 10 W inward flow for 3600 s releases 324 kJ.
    const cooled = {
      ...state, coolingPower: 100, ventilationLoss: -10, previousStoredEnergy: 324000, storedEnergy: 0
    }
    expect(check(cooled)).toHaveLength(0)
    expect(() => check({ ...cooled, coolingPower: 101 })).toThrow(/Energy balance/)
    expect(check({ ...state, indoorTemp: 304.15, exteriorTemp: 300.15, coolingPower: 120 }))
      .toMatchObject([{ invariant: 'Cooling causality', magnitude: 1 }])
  })

  it('keeps the mass-node tolerance inclusive and separates heating observations', () => {
    const heating = { ...state, heatingPower: 120 }
    expect(check({ ...heating, massTemp: state.indoorTemp + 0.001 })).toHaveLength(0)
    expect(check({ ...heating, massTemp: state.exteriorTemp - 0.001 })).toHaveLength(0)
    const observations = check({ ...heating, indoorTemp: state.exteriorTemp - 2 })
    expect(observations).toMatchObject([
      { invariant: 'Heating causality', magnitude: 2 },
      { invariant: 'Temperature ordering' }
    ])
  })

  it('distinguishes opaque solar forcing from equipment heat in the same thermal state', () => {
    const diagnostics = new SimulationDiagnostics()
    const rc = RCNetwork3Node.fromRawValues(1, 360)
    const previous = { θi: 18, θs: 18, θmq: 18, timestamp: 0 }
    const fluxes = { φi: 0, φs: 0, φmq: 0, φsl: 0, φsh: 1000 }
    const coefficients = { Hgis: 100, Hgmqs: 100, Hgei: 20, Hgem: 10, Hges: 10 }
    const { meanTemperatures: mean } = diagnostics.run(() =>
      rc.stepDetailed(previous, fluxes, coefficients, 10, 3600)
    )
    // Eqs. 344–345 and 365. In exterior-relative coordinates s = 15m/19.
    // 200(m − 8) = 1100 − (10 + 400/19)m, including φsh × (1 + 10/100).
    expect(mean.θmq).toBeCloseTo(10 + 2700 / (210 + 400 / 19), 10)
    expect(mean.θmq).toBeGreaterThan(mean.θi)
    expect(diagnostics.report().advisories).toHaveLength(0)
    const sameTemperatures = {
      ...state, indoorTemp: mean.θi + 273.15, surfaceTemp: mean.θs + 273.15, massTemp: mean.θmq + 273.15
    }
    expect(check(sameTemperatures)).toHaveLength(0)
    expect(check({ ...sameTemperatures, heatingPower: 1000 }))
      .toMatchObject([{ invariant: 'Temperature ordering' }])
    expect(() => rc.stepDetailed(previous, { ...fluxes, φsh: NaN }, coefficients, 10, 3600))
      .toThrow(/Invalid flux φsh/)
  })
})

describe('simulation diagnostics', () => {
  it('keeps bounded, detached samples, the earliest worst hour and exact totals', () => {
    const diagnostics = new SimulationDiagnostics()
    diagnostics.run(() => withInvariantViolationScope('Th-B', () => {
      for (let at = 0; at < 8760; at++) {
        const massTemp = at === 500 || at === 750 ? 300.15 : 295.15
        reportInvariantViolations(source, at, check({ ...state, massTemp, heatingPower: 500 }))
        logger.warn('Hour ' + at)
      }
    }))
    const { advisories, messages } = diagnostics.report()
    expect(advisories).toHaveLength(1)
    expect(advisories[0]).toMatchObject({
      scope: 'Th-B', source, invariant: 'Temperature ordering', count: 8760, worst: { at: 500 }
    })
    expect(advisories[0].worst.magnitude).toBeCloseTo(6.999, 10)
    expect(advisories[0].first.map(item => item.at)).toEqual([0, 1, 2, 3, 4])
    expect(messages).toHaveLength(33)
    expect(messages.at(-1)).toMatchObject({ message: 'Additional messages omitted', count: 8728 })
    advisories[0].first[0].violation.context.massTemp = 999
    expect(diagnostics.report().advisories[0].first[0].violation.context.massTemp).toBeCloseTo(22, 10)
  })

  it('restores nested scopes on errors and isolates interleaved promise continuations', async () => {
    const first = new SimulationDiagnostics()
    const second = new SimulationDiagnostics()
    const fault = new Error('test failure')
    first.run(() => withInvariantViolationScope('outer', () => {
      logger.warn('once per component', { component: 'wall' })
      expect(() => second.run(() => {
        logger.error('early failure')
        throw fault
      })).toThrow(fault)
      logger.warn('once per component', { component: 'wall' })
    }))
    const pending = first.run(async () => {
      await Promise.resolve()
      first.run(() => logger.warn('first'))
    })
    const other = second.run(async () => {
      await Promise.resolve()
      second.run(() => logger.warn('second'))
    })
    // Neither study owns the stack while it waits for an asynchronous result.
    expect(() => logger.error('outside')).toThrow('outside')
    await Promise.all([pending, other])
    expect(first.report().messages).toEqual([
      { scope: 'outer', level: 'warn', message: 'once per component component=wall', count: 2 },
      { scope: 'study', level: 'warn', message: 'first', count: 1 }
    ])
    expect(second.report().messages).toEqual([
      { scope: 'study', level: 'error', message: 'early failure', count: 1 },
      { scope: 'study', level: 'warn', message: 'second', count: 1 }
    ])
  })
})
