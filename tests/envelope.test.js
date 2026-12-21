import { describe, it, expect } from 'vitest'
import { compileEnvelope, exteriorLayers, rectangularSurfaces } from '../dist/envelope.js'
import { prepare } from '../dist/kernel.js'

function rectangle() {
  return {
    widthM: 10, depthM: 5, heightM: 3,
    wall: { uWPerM2K: 0.25 }, roof: { uWPerM2K: 0.1 }, floor: { uWPerM2K: 0.5 },
    windows: [
      { id: 'sun', facade: 'south', areaM2: 6, uWPerM2K: 1.5 },
      { id: 'view', facade: 'north', areaM2: 4, uWPerM2K: 1 }
    ]
  }
}

function building() {
  return { groupAreaM2: 50, inertia: 3, surfaces: rectangularSurfaces(rectangle()),
    bridges: [{ id: 'junction', lengthM: 25, psiWPerMK: 0.2 }] }
}

describe('Exterior components and one-group RC reduction', () => {
  it('deducts each window once and routes windows separately from junctions and opaque walls', () => {
    const { report: r, at } = compileEnvelope(building())
    expect(r.surfaces.map(s => [s.id, s.grossAreaM2, s.netAreaM2, s.conductanceWK])).toEqual([
      ['north', 30, 26, 6.5], ['east', 15, 15, 3.75], ['south', 30, 24, 6],
      ['west', 15, 15, 3.75], ['roof', 50, 50, 5], ['floor', 50, 50, 25]
    ])
    expect(r.windows.map(w => [w.id, w.surfaceId, w.conductanceWK])).toEqual([
      ['view', 'north', 4], ['sun', 'south', 9]
    ])
    expect(r).toMatchObject({ groupAreaM2: 50, totalInternalAreaM2: 225, exchangeAreaM2: 125,
      windowAreaM2: 10, opaqueWK: 50, bridgesWK: 5, windowsWK: 13, transmissionWK: 68 })
    const { model, air } = at({ streams: [
      { massKgPerS: 0.03, humidityKgPerKg: 0.01 }, { massKgPerS: 0.01, humidityKgPerKg: 0 }
    ] })
    expect(air.kind).toBe('streams')
    expect(air.streams[0].conductanceWK).toBeCloseTo(30.729, 11)
    expect(model.airOutsideWK).toBeCloseTo(40.789, 11)
    expect(model.airSurfaceWK).toBeCloseTo(34125 / 44, 11)
    expect(model.surfaceMassWK).toBeCloseTo(1137.5, 11)
    expect(model.surfaceOutsideWK).toBe(13)
    expect(model.massOutsideWK).toBeCloseTo(25025 / 433, 11)
    expect(model.capacityJK).toBe(8250000)
    // Two series resistances recover the declared 55 W/K opaque + bridge path.
    expect(1 / (1 / model.massOutsideWK + 1 / model.surfaceMassWK)).toBeCloseTo(55, 11)
  })

  it('reproduces a hand-balanced hour and attributes both exterior branches', () => {
    // At 22, 21, 20 °C, the three nodes lose 120, 143 and 250250/433 W.
    // 34125/44 W flows air → surface and 1137.5 W flows surface → mass.
    const forcing = { outdoorC: 10, airW: 120 + 34125/44, surfaceW: 143 - 34125/44 + 1137.5,
      massW: 250250/433 - 1137.5 }
    const model = compileEnvelope(building()).at({ conductanceWK: 10 })
    const trace = model.explain({ previousMassC: 20 }, forcing)
    expect(trace.mean.airC).toBeCloseTo(22, 11)
    expect(trace.mean.surfaceC).toBeCloseTo(21, 11)
    expect(trace.mean.massC).toBeCloseTo(20, 11)
    expect(trace.flows.storageW).toBeCloseTo(0, 9)
    const byId = Object.fromEntries(trace.transmission.map(t => [t.id, t.outsideW]))
    expect(byId.north).toBeCloseTo(-6.5 * 4550 / 433, 10)
    expect(byId.junction).toBeCloseTo(-5 * 4550 / 433, 10)
    expect(byId.view).toBeCloseTo(-44, 10)
    expect(byId.sun).toBeCloseTo(-99, 10)
    expect(Object.values(byId).reduce((a, b) => a + b, 0)).toBeCloseTo(-143 - 250250 / 433, 9)
    const saved = JSON.parse(JSON.stringify(trace))
    expect(prepare(saved.model).step(saved, saved.inputs).end).toEqual(trace.end)
  })

  it('captures immutable reports and uses a new air conductance without changing the prior plan', () => {
    const input = building()
    const { report, at } = compileEnvelope(input)
    const still = at({ streams: [] })
    input.surfaces[0].construction.uWPerM2K = 7
    input.surfaces[0].windows[0].areaM2 = 9
    input.bridges[0].lengthM = 30
    expect(report.surfaces[0].assembly.uWPerM2K).toBe(0.25)
    expect(report.windows[0].areaM2).toBe(4)
    expect(report.bridges[0].lengthM).toBe(25)
    expect(() => { report.windows[0].areaM2 = 90 }).toThrow()
    expect(at({ conductanceWK: 40 }).model).toEqual({ ...still.model, airOutsideWK: 40 })
    expect(still.model.airOutsideWK).toBe(0)
  })

  it('retains the declared zero-transmission and custom zero-capacity cases', () => {
    const input = { groupAreaM2: 50, inertia: { capacityKJPerM2K: 0, exchangeAreaRatio: 2 },
      surfaces: [{ id: 'face', kind: 'wall', grossAreaM2: 1, construction: { uWPerM2K: 1 },
        windows: [{ id: 'all-glass', areaM2: 1, uWPerM2K: 0 }] }], bridges: [] }
    const envelope = compileEnvelope(input)
    expect(envelope.report.transmissionWK).toBe(0)
    const plan = envelope.at({ conductanceWK: 10 })
    const result = plan.explain({ previousMassC: 14 }, { outdoorC: 10, airW: 0, surfaceW: 0, massW: 0 })
    expect(result.mean.massC).toBeCloseTo(10, 10)
    expect(result.end.massC).toBeCloseTo(6, 10)
    expect(result.transmission.map(row => row.outsideW)).toEqual([0, 0])
    expect(() => envelope.at({ conductanceWK: 0 })).toThrow(/mass balance/)
  })

  it.each([[1, 125, 4000000], [2, 125, 5500000], [3, 125, 8250000], [4, 150, 13000000], [5, 175, 18500000]])(
    'scales Table 53 class %s by the declared group area', (inertia, exchangeAreaM2, capacityJK) => {
      expect(compileEnvelope({ ...building(), inertia }).report).toMatchObject({ exchangeAreaM2, capacityJK })
    })
})

describe('Exterior construction films and useful layer properties', () => {
  it.each([['horizontal', 4.17, 0.24], ['upward', 4.14, 0.24], ['downward', 4.21, 0.24]])(
    'applies %s films once and preserves the unrounded intermediate', (direction, resistance, u) => {
      const construction = exteriorLayers(direction, [{ id: 'insulation', thicknessM: 0.16, conductivityWPerMK: 0.04 }])
      const surfaces = [{ id: 'shell', kind: direction === 'horizontal' ? 'wall' : direction === 'upward' ? 'roof' : 'floor',
        grossAreaM2: 15, construction, windows: [] }]
      const { report } = compileEnvelope({ groupAreaM2: 50, inertia: 3, surfaces, bridges: [] })
      const { assembly } = report.surfaces[0]
      expect(assembly.layers[0]).toMatchObject({ kind: 'solid', thicknessM: 0.16, conductivityWPerMK: 0.04, resistanceM2KPerW: 4 })
      expect(assembly.totalM2KPerW).toBeCloseTo(resistance, 12)
      expect(assembly.planeU).toBeCloseTo(1 / resistance, 12)
      expect(assembly.uWPerM2K).toBe(u)
      expect(report.opaqueWK).toBeCloseTo(3.6, 10)
    })

  it('preserves direct U and distinguishes specific films from layer resistances', () => {
    const input = building()
    input.surfaces[0].construction = { uWPerM2K: 0.2367 }
    input.surfaces[1].construction = { insideFilmM2KPerW: 0.133, outsideFilmM2KPerW: 0.039,
      layers: [{ id: 'layer', resistanceM2KPerW: 4.83 }], corrections: 'none' }
    const { surfaces } = compileEnvelope(input).report
    expect(surfaces[0].conductanceWK).toBeCloseTo(26 * 0.2367, 11)
    expect(surfaces[1].assembly).toMatchObject({ totalM2KPerW: 5, expression: '0.20', uWPerM2K: 0.2 })
  })
})

describe('Reject unsupported or incomplete declarations', () => {
  it.each([
    [b => { b.surfaces[0].windows[0].areaM2 = 31 }, /netAreaM2/],
    [b => { b.bridges[0].id = 'view' }, /duplicates/],
    [b => { b.inertia = 0 }, /inertia/],
    [b => { b.groupAreaM2 = '50' }, /groupAreaM2/],
    [b => { b.surfaces[0].construction.uWPerM2K = NaN }, /uWPerM2K/],
    [b => { b.surfaces[0].thermalReductionFactor = 0.5 }, /thermalReductionFactor/],
    [b => { b.surfaces[0].construction.layers = [] }, /layers/],
    [b => { b.surfaces[0].construction = exteriorLayers('horizontal',
      [{ id: 'core', thicknessM: 0.1, conductivityWPerMK: 0 }]) }, /conductivity/],
    [b => { b.bridges[0].psiWPerMK = -1 }, /psiWPerMK/],
    [b => { delete b.surfaces[0].windows }, /windows/],
    [b => { b.surfaces[0].windows = Array(1) }, /missing/],
    [b => { b.surfaces[0].windows[0].areaM2 = Number.MIN_VALUE
      b.surfaces[0].windows[0].uWPerM2K = 0.25 }, /conductanceWK/]
  ])('refuses bad input at the relevant field (%#)', (change, expected) => {
    const b = building()
    change(b)
    expect(() => compileEnvelope(b)).toThrow(expected)
  })

  it('distinguishes singular and signed Eq 339 from large but admissible U', () => {
    const b = { groupAreaM2: 1, inertia: 1,
      surfaces: [{ id: 'face', kind: 'wall', grossAreaM2: 1, construction: { uWPerM2K: 20 }, windows: [] }],
      bridges: [] }
    expect(compileEnvelope(b).report.massOutsideWK).toBeCloseTo(20 * 22.75 / 2.75, 10)
    b.surfaces[0].construction.uWPerM2K = 22.75
    expect(() => compileEnvelope(b)).toThrow(/singular/)
    b.surfaces[0].construction.uWPerM2K = 23
    expect(() => compileEnvelope(b)).toThrow(/signed/)
  })

  it('does not silently lose a facade, humidity, flow sign or an independent ventilation operand', () => {
    const shell = rectangle()
    shell.windows[0].facade = 'unknown'
    expect(() => rectangularSurfaces(shell)).toThrow(/facade/)
    const { at } = compileEnvelope(building())
    expect(() => at({ streams: [{ massKgPerS: 1 }] })).toThrow(/humidityKgPerKg/)
    expect(() => at({ streams: [{ massKgPerS: -1, humidityKgPerKg: 0 }] })).toThrow(/massKgPerS/)
    expect(() => at({ streams: [], conductanceWK: 25 })).toThrow(/streams/)
  })
})
