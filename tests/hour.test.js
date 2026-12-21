import { describe, expect, it } from 'vitest'
import { prepare } from '../dist/index.js'
import { simulateDayPair } from '../examples/house.js'

const network = { airOutsideWK: 20, surfaceOutsideWK: 10, massOutsideWK: 10,
  airSurfaceWK: 100, surfaceMassWK: 100, capacityJK: 360000 }
const forcing = { outdoorC: 10, airW: 320, surfaceW: 100, massW: 190 }
const start = { previousMassC: 18 }
const zero = { outdoorC: 10, airW: 0, surfaceW: 0, massW: 0 }

describe('centered thermal hour', () => {
  it('recovers a hand-balanced solution and evaluates the endpoint separately', () => {
    // At 21, 20, 19 °C, the three nodes lose 220, 100, 90 W outdoors.
    // 100 W passes across each internal link. The remaining 200 W heats mass by 2 K.
    const r = prepare(network).explain(start, forcing)
    expect(r.mean.airC).toBeCloseTo(21, 11)
    expect(r.mean.surfaceC).toBeCloseTo(20, 11)
    expect(r.mean.massC).toBeCloseTo(19, 11)
    expect(r.flows.storageW).toBeCloseTo(200, 10)
    expect(r.end.massC).toBeCloseTo(20, 11)
    expect(r.end.surfaceC).toBeCloseTo(20 + 15/19, 11)
    expect(r.end.airC).toBeCloseTo(21 + 25/38, 11)
    expect(r.state.previousMassC).toBe(r.end.massC)
  })

  it('preserves equilibrium at nonzero outdoor temperature with all links active', () => {
    const r = prepare(network).step({ previousMassC: 10 }, zero)
    expect(r.end).toEqual({ airC: 10, surfaceC: 10, massC: 10 })
  })

  it('stores exactly the net inputs in an insulated group', () => {
    const isolated = prepare({ ...network, airOutsideWK: 0, surfaceOutsideWK: 0, massOutsideWK: 0 })
    expect(isolated.step(start, forcing).end.massC).toBeCloseTo(18 + 610/100, 11)
  })

  it('handles zero capacity with a connected boundary and zero outdoor air exchange', () => {
    const model = prepare({ ...network, capacityJK: 0, airOutsideWK: 0 })
    const r = model.step(start, zero)
    expect(r.mean.massC).toBeCloseTo(10, 11)
    expect(r.end.massC).toBeCloseTo(2, 11)
  })

  it('rejects missing data, invalid links, singular systems and invalid temperatures', () => {
    expect(() => prepare({ ...network, airSurfaceWK: 0 })).toThrow(/positive/)
    expect(() => prepare({ ...network, massOutsideWK: -1 })).toThrow(/massOutsideWK/)
    expect(() => prepare({ ...network, capacityJK: 0, airOutsideWK: 0,
      surfaceOutsideWK: 0, massOutsideWK: 0 })).toThrow(/balance/)
    const m = prepare(network)
    expect(() => m.step(start, {outdoorC: 10})).toThrow(/airW/)
    expect(() => m.step(start, { ...zero, massW: NaN })).toThrow(/massW/)
    expect(() => m.step(start, { ...zero, airW: 1e6 })).toThrow(/outside/)
  })

  it('can retry with the same predecessor after a failure and replay a trace', () => {
    const config = { ...network }, conditions = { ...forcing }
    const model = prepare(config)
    const previous = Object.freeze({ ...start })
    const r = model.explain(previous, conditions)
    conditions.airW = NaN
    config.airSurfaceWK = 0
    expect(() => model.step(previous, conditions)).toThrow(/airW/)
    expect(model.step(previous, forcing)).toEqual(prepare(r.model).step(r, r.inputs))
    expect(model.step(previous, forcing).mean).toEqual(r.mean)
  })
})

it.each([[1, 20], [0.6, 16], [2, 22]])('balances all 48 hours at %s× and %s°C', (inertia, setpointC) => {
  const hours = simulateDayPair({ inertia, setpointC })
  expect(hours).toHaveLength(48)
  let previousMassC = 19
  for (const r of hours) {
    const f = r.flows, q = r.inputs
    expect(r.previousMassC).toBe(previousMassC)
    expect(q.airW + f.airOutsideW + f.surfaceToAirW).toBeCloseTo(0, 7)
    expect(q.surfaceW + f.surfaceOutsideW - f.surfaceToAirW + f.massToSurfaceW).toBeCloseTo(0, 7)
    expect(q.massW + f.massOutsideW - f.massToSurfaceW).toBeCloseTo(f.storageW, 7)
    expect(f.residualW).toBeCloseTo(0, 7)
    expect(r.mean.airC).toBeCloseTo(Math.max(r.freeAirC, setpointC), 10)
    expect(r.heatingW).toBeGreaterThanOrEqual(0)
    previousMassC = r.end.massC
  }
})

it('records inherited input fields as plain data for JSON replay', () => {
  const trace = prepare(network).explain(start, Object.create(forcing))
  const copy = JSON.parse(JSON.stringify(trace))
  expect(copy.inputs).toEqual(forcing)
  expect(prepare(copy.model).step(copy, copy.inputs).end).toEqual(trace.end)
})

it('separates load response from weather and preceding temperatures', () => {
  const model = prepare(network)
  const base = model.step(start, zero)
  const loaded = model.step(start, forcing)
  const delta = model.response(forcing)
  for (const timing of ['mean', 'end']) {
    for (const node of ['air', 'surface', 'mass']) {
      expect(delta[timing][node + 'K']).toBeCloseTo(
        loaded[timing][node + 'C'] - base[timing][node + 'C'], 10)
    }
  }
  expect(model.response({ ...zero, airW: 1e5 }).mean.airK).toBeGreaterThan(100)
  expect(() => model.response({ ...zero, surfaceW: Infinity })).toThrow(/surfaceW/)
})
