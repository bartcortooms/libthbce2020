import { describe, expect, it } from 'vitest'
import { bbioControl, comfortTemperatures, prepareResponse, systemSplit } from '../dist/response.js'

// 20 m² group with 90 m² internal and 45 m² mass exchange area. No outdoor
// exchange, so 200 W for an hour raises the mass endpoint by exactly 2 K.
const insulated = {
  airOutsideWK: 0, surfaceOutsideWK: 0, massOutsideWK: 0, capacityJK: 360000,
  airSurfaceWK: 40950 / 132, surfaceMassWK: 409.5
}
const room = prepareResponse(insulated, 20)
const start = { previousMassC: 18 }
const zero = { outdoorC: 18, airW: 0, surfaceW: 0, massW: 0 }
const targets = { heatingC: 19, coolingC: 26, heatingAuthorized: true, coolingAuthorized: true }
const conventional = bbioControl(targets)

describe('dynamic response matrix', () => {
  it('recovers the physical radiant temperature from the fictive node', () => {
    // Radiation from uniform 18 °C surfaces, ambient air at 20 °C.
    const surfaceC = (6.6 * 18 + 2.5 * 20) / 9.1
    const t = comfortTemperatures({ airC: 20, surfaceC, massC: 18 })
    expect(t.radiantC).toBeCloseTo(18, 12)
    expect(t.operativeC).toBeCloseTo(19, 12)
  })

  it('balances all three probes, evaluating both mean and end from the same start', () => {
    const m = room.matrix(start, zero)
    expect(m.testPowerW).toBe(200)
    expect(m.free.mean).toEqual({ airC: 18, surfaceC: 18, massC: 18, radiantC: 18, operativeC: 18 })
    expect(m.free.end).toEqual(m.free.mean)
    for (const [phase, massC] of [['mean', 19], ['end', 20]]) {
      // 200 W crosses air→surface then surface→mass. ΔA−S=528/819, ΔS−M=400/819.
      const conv = m.convective[phase]
      expect(conv.massC).toBeCloseTo(massC, 12)
      expect(conv.surfaceC).toBeCloseTo(massC + 400/819, 12)
      expect(conv.airC).toBeCloseTo(massC + 928/819, 12)
      expect(conv.radiantC).toBeCloseTo(massC + 200/819, 12)
      expect(conv.operativeC).toBeCloseTo(massC + 564/819, 12)
      // 100 W directly into mass, 100 W via surface. No convective flux.
      const rad = m.radiative[phase]
      expect(rad.massC).toBeCloseTo(massC, 12)
      for (const node of ['airC', 'surfaceC', 'radiantC', 'operativeC'])
        expect(rad[node]).toBeCloseTo(massC + 200/819, 12)
    }
  })

  it('intersects the mean sensed temperature and propagates only the actual endpoint', () => {
    const r = room.step(start, zero, conventional)
    // Equal blend of the two independently balanced mean operative responses.
    expect(r.line.deltaK).toBeCloseTo(1201/819, 12)
    expect(r.line.slopeWK).toBeCloseTo(163800/1201, 10)
    expect(r.line.interceptW).toBeCloseTo(-18 * 163800/1201, 9)
    expect(r.heatingW).toBeCloseTo(163800/1201, 10)
    expect(r.coolingW).toBe(0)
    expect(r.mean.operativeC).toBeCloseTo(19, 12)
    expect(r.end.operativeC).toBeCloseTo(19 + 819/1201, 12)
    expect(r.state.previousMassC).toBeCloseTo(18 + 1638/1201, 12)
    expect(r.flows.storageW).toBeCloseTo(r.heatingW, 10)
  })

  it('preserves small positive responses even when the absolute probe temperatures round together', () => {
    const large = Object.fromEntries(Object.entries(insulated).map(([k, v]) => [k, v * 1e20]))
    const line = prepareResponse(large, 20).line(start, zero, conventional.heating)
    expect(line.freeC).toBe(line.probeC)
    expect(line.deltaK * 1e20).toBeCloseTo(1201/819, 12)
    expect(line.slopeWK / 1e20).toBeCloseTo(163800/1201, 10)
  })

  it('rejects a physical probe outside the kernel domain even when the free hour is valid', () => {
    const light = prepareResponse({ ...insulated, capacityJK: 3600 }, 20)
    expect(() => light.matrix(start, zero)).toThrow(/end.massC/)
    expect(() => light.step(start, zero, conventional)).toThrow(/end.massC/)
  })
})

describe('emission and authorization', () => {
  it.each([[18, 'heating', 19], [27, 'cooling', 26]])(
    'accounts for glazing losses once at %s °C', (initialC, selection, targetC) => {
      const network = { ...insulated, surfaceOutsideWK: 40.95 }
      const result = prepareResponse(network, 20).step({ previousMassC: initialC }, { ...zero, outdoorC: initialC }, conventional)
      expect(result.selected).toBe(selection)
      expect(result.mean.operativeC).toBeCloseTo(targetC, 11)
      const p = result.deliveredW
      expect(p).toBe(result.heatingW - result.coolingW)
      expect(result.injection.bayLossW).toBeCloseTo(p * 0.025, 11)
      expect(result.injection.surfaceW).toBeCloseTo(p * 0.225, 11)
      expect(result.injection.massW).toBeCloseTo(p * 0.25, 11)
      expect(result.injection.airW).toBeCloseTo(p * 0.5, 11)
      expect(p + result.flows.surfaceOutsideW - result.injection.bayLossW)
        .toBeCloseTo(result.flows.storageW, 10)
    })

  it('preserves signed surface shares when equivalent mass area exceeds internal area', () => {
    const split = systemSplit({ ...insulated, surfaceMassWK: 910, surfaceOutsideWK: 91 })
    expect(split.massShare).toBeCloseTo(10/9, 12)
    expect(split.surfaceShare).toBeCloseTo(-2/9, 12)
    expect(split.bayLossShare).toBeCloseTo(1/9, 12)
  })

  it('selects by current free-hour mean, with strict inequalities at both boundaries', () => {
    for (const previousMassC of [19, 26]) {
      const neutral = room.step({ previousMassC }, zero, conventional)
      expect(neutral.selected).toBe('none')
      expect(neutral.deliveredW).toBe(0)
      expect(neutral.end.massC).toBeCloseTo(previousMassC, 12)
    }
    const warm = room.step(start, { ...zero, massW: 1800 }, conventional)
    expect(warm.matrix.free.mean.operativeC).toBeCloseTo(27, 12)
    expect(warm.selected).toBe('cooling')
    expect(warm.requestedW).toBeCloseTo(-163800/1201, 10)
    expect(warm.coolingW).toBeCloseTo(163800/1201, 10)
  })

  it('distinguishes no cooling system, seasonal refusal and a finite capacity', () => {
    const hot = { previousMassC: 27 }
    const off = room.step(hot, zero, { ...conventional, cooled: false })
    expect(off.requestedW).toBeLessThan(0)
    expect(off.crossingW).toBe(0)
    expect(off.end.operativeC).toBeCloseTo(27, 12)
    const closed = room.step(hot, zero, bbioControl({ ...targets, coolingAuthorized: false }))
    expect(closed.crossingW).toBeLessThan(0)
    expect(closed.authorizedW).toBe(0)
    expect(closed.unmetW).toBe(closed.requestedW)
    const capped = room.step(hot, zero, { ...conventional, cooling: { ...conventional.cooling, capacityW: 60 } })
    expect(capped.authorizedW).toBe(capped.requestedW)
    expect(capped.deliveredW).toBe(-60)
    expect(capped.coolingW).toBe(60)
    expect(capped.unmetW).toBeCloseTo(-163800/1201 + 60, 10)
    expect(capped.mean.operativeC).toBeCloseTo(27 - (60/200) * (1201/819), 12)
  })

  it('applies signed corrections, then heating priority, then authorization and operative drift', () => {
    const heating = { ...conventional.heating, setpointC: 16, restartC: 20,
      presenceK: -0.5, spatialK: 1, temporalK: 0.5 }
    const cooling = { ...conventional.cooling, restartC: 19, spatialK: -1, temporalK: -1 }
    const r = room.step(start, zero, { heating, cooling, cooled: true })
    expect(r.heatingC).toBe(21)
    expect(r.coolingC).toBe(17)
    expect(r.selected).toBe('heating')
    expect(r.mean.operativeC).toBeCloseTo(21, 12)
    expect(r.mean.correctedOperativeC).toBeCloseTo(19.5, 12)
    const off = room.step(start, zero, { heating: { ...heating, authorized: false }, cooling, cooled: true })
    expect(off.deliveredW).toBe(0)
    expect(off.mean.correctedOperativeC).toBe(18)
  })

  it('respects distinct sensor and emitter weights and can replay from JSON', () => {
    const heating = { ...conventional.heating, sensorAirShare: 1, convectiveShare: 0.8 }
    const r = room.step(start, zero, { ...conventional, heating })
    expect(r.mean.airC).toBeCloseTo(19, 12)
    expect(r.mean.operativeC).toBeLessThan(19)
    expect(r.injection.airW).toBeCloseTo(0.8 * r.deliveredW, 12)
    const record = JSON.parse(JSON.stringify(r))
    expect(prepareResponse(record.model, record.areaM2).step(record, record.base, record.control)).toEqual(r)
  })

  it('refuses malformed declarations and freezes the network used by every trial', () => {
    const mutable = { ...insulated }
    const prepared = prepareResponse(mutable, 20)
    mutable.surfaceOutsideWK = 500
    expect(prepared.matrix(start, zero).split.bayLossShare).toBe(0)
    expect(() => prepareResponse(insulated, 0)).toThrow(/areaM2/)
    expect(() => bbioControl({ ...targets, heatingAuthorized: undefined })).toThrow(/heatingAuthorized/)
    expect(() => room.step(start, zero, { ...conventional,
      cooling: { ...conventional.cooling, sensorAirShare: 2 } })).toThrow(/sensorAirShare/)
    expect(() => room.step(start, zero, { ...conventional,
      heating: { ...conventional.heating, capacityW: -1 } })).toThrow(/capacityW/)
  })
})
