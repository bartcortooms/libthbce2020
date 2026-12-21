import { describe, expect, it } from 'vitest'
import { compileBioclimatic, exampleCollective, prepare, replayBbio, simulate, siteOf, teachingClimate } from 'libthbce2020'

// Work backwards from A=21, S=20, M=19, P=18, O=10 °C. With D=100 W/K the
// mass must store 200 W. The two boundary corrections are already in the inputs.
const ordinary = {
  replay: 'kernel', previousMassC: 18,
  model: { airOutsideWK: 20, surfaceOutsideWK: 10, massOutsideWK: 10,
    airSurfaceWK: 100, surfaceMassWK: 100, capacityJK: 360000 },
  inputs: { outdoorC: 10, airW: 320, surfaceW: 100, massW: 190 },
  flows: { enteringAirCorrectionW: 30, glazingReemissionW: 20 }
}
const signed = {
  replay: 'signed', previousMassC: 18,
  model: { airOutsideWK: 50, surfaceOutsideWK: -5, massOutsideWK: -10,
    airSurfaceWK: 200, surfaceMassWK: 300, capacityJK: 360000 },
  inputs: { outdoorC: 10, airW: 750, surfaceW: 50, massW: -190 },
  flows: { enteringAirCorrectionW: 35, glazingReemissionW: -3 }
}
const isolated = {
  ...signed, replay: 'isolated',
  model: { ...signed.model, surfaceMassWK: 0, massOutsideWK: 0 },
  inputs: { ...signed.inputs, surfaceW: -250, massW: 0 }
}

function closes(result) {
  const { equation365, checks, flows } = result
  for (const residualW of Object.values(checks)) expect(residualW).toBeCloseTo(0, 7)
  expect(flows.residualW).toBeCloseTo(0, 7)
  expect(equation365.residualW).toBeLessThanOrEqual(equation365.toleranceW)
  expect(result.state.previousMassC).toBe(result.end.massC)
}

describe('one-hour Th-B replay', () => {
  it('distinguishes mean and endpoint, and separates the corrected annual losses from raw exchanges', () => {
    const r = replayBbio(ordinary)
    closes(r)
    expect(r.mean.airC).toBeCloseTo(21, 11)
    expect(r.mean.surfaceC).toBeCloseTo(20, 11)
    expect(r.mean.massC).toBeCloseTo(19, 11)
    // Eqs. 369–371 with hci = 2.5 and hrs = 6.6.
    expect(r.mean.radiantC).toBeCloseTo(20 - 25 / 66, 11)
    expect(r.mean.operativeC).toBeCloseTo((41 - 25 / 66) / 2, 11)
    expect(r.end.airC).toBeCloseTo(21 + 25 / 38, 11)
    expect(r.end.surfaceC).toBeCloseTo(20 + 15 / 19, 11)
    expect(r.end.massC).toBeCloseTo(20, 11)
    expect(r.flows.airOutsideW).toBeCloseTo(-220, 10)
    expect(r.flows.ventilationLossW).toBeCloseTo(220 - 30, 10)
    expect(r.flows.transmissionLossW).toBeCloseTo(100 + 90 - 20, 10)
    expect(r.flows.storageW).toBeCloseTo(200, 10)
    expect(r.equation365.matrixWK).toEqual([[120, -100, 0], [-100, 210, -50], [0, -100, 155]])
    expect(r.equation365.rhsW).toEqual([320, 500, 550])
    expect(replayBbio(JSON.parse(JSON.stringify(r))).end).toEqual(r.end)
  })

  it('keeps negative conductances on both exterior paths without relaxing the ordinary kernel', () => {
    expect(() => prepare(signed.model)).toThrow(/nonnegative/)
    const r = replayBbio(signed)
    closes(r)
    expect(r.mean.airC).toBeCloseTo(21, 11)
    expect(r.mean.surfaceC).toBeCloseTo(20, 11)
    expect(r.mean.massC).toBeCloseTo(19, 11)
    // U1 = 40, U2 = 35, surface moves 300/335 K for the final 1 K of mass.
    expect(r.end.surfaceC).toBeCloseTo(20 + 60 / 67, 11)
    expect(r.end.airC).toBeCloseTo(21 + 48 / 67, 11)
    expect(r.flows.surfaceToAirW).toBeCloseTo(-200, 10)
    expect(r.flows.massToSurfaceW).toBeCloseTo(-300, 10)
    expect(r.flows.surfaceOutsideW).toBeCloseTo(50, 10)
    expect(r.flows.massOutsideW).toBeCloseTo(90, 10)
    expect(r.flows.transmissionLossW).toBeCloseTo(-50 - 90 + 3, 10)
    expect(r.flows.ventilationLossW).toBeCloseTo(515, 10)
  })

  it('uses the supplied mass injection where HTH exceeds Hgmqs and Eq. 339 reverses sign', () => {
    // T=600, M=300 gives E=-600 and kappa=-1. D=1000. At the same means
    // the mass node needs 2000 - 5400 - 300 = -3700 W net input.
    const r = replayBbio({
      ...signed, model: { ...signed.model, surfaceOutsideWK: 20, massOutsideWK: -600, capacityJK: 3600000 },
      inputs: { ...signed.inputs, surfaceW: 300, massW: -3700 }
    })
    closes(r)
    expect(r.mean.massC).toBeCloseTo(19, 11)
    expect(r.end.massC).toBeCloseTo(20, 11)
    expect(r.end.surfaceC).toBeCloseTo(20 + 5 / 6, 11)
    expect(r.end.airC).toBeCloseTo(21 + 2 / 3, 11)
    expect(r.flows.storageW).toBeCloseTo(2000, 10)
  })

  it('solves a signed surface path with a small reduced surface diagonal and a negative net conductance', () => {
    // U2 = -190 W/K, Hgmqs = 200 W/K. The mass row has the stronger
    // scaled pivot (200/3105 > 10/200). Cas 2 moves the surface 20 K for 1 K of mass.
    const r = replayBbio({
      ...signed, previousMassC: 19,
      model: { ...ordinary.model, airOutsideWK: 200, airSurfaceWK: 200, surfaceOutsideWK: -290,
        surfaceMassWK: 200, capacityJK: 10800000 },
      inputs: { outdoorC: 10, airW: 2000, surfaceW: -2900, massW: 6100 }
    })
    closes(r)
    expect(r.mean.operativeC).toBeCloseTo(20, 10)
    expect(r.end.massC).toBeCloseTo(21, 10)
    expect(r.end.surfaceC).toBeCloseTo(40, 10)
    expect(r.end.airC).toBeCloseTo(30, 10)
  })

  it.each([360000, Number.MIN_VALUE * 3600])('retains the isolated predecessor with capacity %s J/K', capacityJK => {
    const r = replayBbio({ ...isolated, model: { ...isolated.model, capacityJK } })
    closes(r)
    expect(r.mean.massC).toBe(18)
    expect(r.end.massC).toBe(18)
    expect(r.mean.airC).toBeCloseTo(21, 10)
    expect(r.end.surfaceC).toBeCloseTo(20, 10)
    expect(r.equation365.massOriginC).toBe(18)
    expect(r.equation365.solutionK[2]).toBe(0)
    expect(r.flows.storageW).toBe(0)
    expect(() => prepare({ ...r.model, surfaceOutsideWK: 5 })).toThrow(/surfaceMassWK/)
  })

  it('preserves the two evaluations for a declared zero capacity with positive exchange area', () => {
    const r = replayBbio({ ...ordinary, model: { ...ordinary.model, capacityJK: 0 },
      inputs: { ...ordinary.inputs, massW: -10 } })
    closes(r)
    expect(r.flows.storageW).toBe(0)
    expect(r.mean.massC).toBeCloseTo(19, 10)
    expect(r.end.massC).toBeCloseTo(20, 10)
  })

  it('refuses inconsistent branch tags, missing terms, nonphysical paths and lost positive capacity', () => {
    for (const [input, replay] of [[ordinary, 'signed'], [signed, 'kernel'], [isolated, 'signed'], [ordinary, 'other']])
      expect(() => replayBbio({ ...input, replay })).toThrow(/branch/)
    for (const changes of [{ capacityJK: 0 }, { massOutsideWK: 1 }, { capacityJK: Number.MIN_VALUE }])
      expect(() => replayBbio({ ...isolated, model: { ...isolated.model, ...changes } })).toThrow(/capacityJK/)
    expect(() => replayBbio({ ...isolated, inputs: { ...isolated.inputs, massW: 1 } })).toThrow(/massW/)
    for (const changes of [{ airSurfaceWK: 0 }, { surfaceMassWK: -1 }, { airOutsideWK: -1 }, { capacityJK: -1 },
      { airOutsideWK: 0 }, { surfaceOutsideWK: Infinity }, { massOutsideWK: null }])
      expect(() => replayBbio({ ...ordinary, model: { ...ordinary.model, ...changes } })).toThrow(RangeError)
    expect(() => replayBbio({ ...ordinary, inputs: { ...ordinary.inputs, airW: NaN } })).toThrow(/airW/)
    expect(() => replayBbio({ ...ordinary, flows: { glazingReemissionW: 0 } })).toThrow(/enteringAirCorrectionW/)
    expect(() => replayBbio({ ...ordinary, previousMassC: 101 })).toThrow(/previousMassC/)
    // Valid means (20, 20, 84 °C) would imply a mass endpoint of 150 °C.
    expect(() => replayBbio({ ...ordinary, inputs: { outdoorC: 10, airW: 200, surfaceW: -6300, massW: 20340 } }))
      .toThrow(/end.massC/)
  })

  it('guards centered and endpoint singularities separately, even at zero forcing', () => {
    const zero = { replay: 'signed', previousMassC: 10,
      inputs: { outdoorC: 10, airW: 0, surfaceW: 0, massW: 0 },
      flows: { enteringAirCorrectionW: 0, glazingReemissionW: 0 } }
    const model = { airOutsideWK: 0, surfaceOutsideWK: 0, massOutsideWK: -2,
      airSurfaceWK: 1, surfaceMassWK: 1, capacityJK: 3600 }
    for (const massOutsideWK of [-2, -2 + 1e-14])
      expect(() => replayBbio({ ...zero, model: { ...model, massOutsideWK } })).toThrow(/centered/)
    expect(() => replayBbio({ ...zero, model: { ...model, surfaceOutsideWK: -1, massOutsideWK: 1 } }))
      .toThrow(/endpoint/)
    expect(() => replayBbio({ ...zero, replay: 'isolated', model: { ...model, surfaceMassWK: 0, massOutsideWK: 0 } }))
      .toThrow(/centered/)
  })
})

it('replays three actual Th-B owners from a single teaching year, including both custom-inertia branches', async () => {
  const input = exampleCollective()
  const [ground, middle] = input.building.zones[0].groups
  // Table 52 direct entries in m²/m² and kJ/(m² K). The middle flat has
  // M = 9.1 × 60 × 0.001 = 0.546 W/K, below T = 71.5 × 0.23 W/K.
  ground.inertiaClass = middle.inertiaClass = 0
  ground.customInertia = { Amq_surf: 0, Cmq_surf: 165 }
  middle.customInertia = { Amq_surf: 0.001, Cmq_surf: 165 }
  for (const bay of input.building.envelope.windows) {
    bay.uValue = 4
    bay.assembledSolarFactors.c = { sw1: 0.12, sw2: 0.04, sw3: 0 }
  }
  const hours = [0, 1, 1477, 1673, 4380, 8759]
  const study = compileBioclimatic(input, teachingClimate(siteOf(input)))
  const report = await simulate(study, { hours, ledger: true })
  if (report.bbio.status !== 'computed') throw new Error(JSON.stringify(report.bbio).slice(0, 500))
  expect(report.hours.bbio.map(h => h.hour)).toEqual(hours)
  const expected = { ground: 'isolated', middle: 'signed', top: 'kernel' }
  for (const hour of report.hours.bbio) {
    expect(hour.groups).toHaveLength(3)
    for (const g of hour.groups) {
      expect(g.replay).toBe(expected[g.groupId])
      const { replay, model, inputs, previousMassC, flows } = g
      const r = replayBbio({ replay, model, inputs, previousMassC, flows })
      closes(r)
      for (const stage of ['mean', 'end']) {
        for (const node of ['airC', 'surfaceC', 'massC', 'operativeC'])
          expect(r[stage][node]).toBeCloseTo(g[stage][node], 9)
      }
      for (const flow of ['storageW', 'ventilationLossW', 'transmissionLossW', 'residualW'])
        expect(r.flows[flow]).toBeCloseTo(flows[flow], 7)
    }
  }
  // The east bay sees little light while other walls are lit. Eqs. 289/300
  // give nonnegative solar power. Its Eq. 344 coefficient is negative here.
  const flat = report.hours.bbio.find(h => h.hour === 1673).groups.find(g => g.groupId === 'middle')
  const ledger = report.hours.ledger.find(e =>
    e.hour === 1673 && e.subjectId === 'middle' && e.component === 'solar-gain-opaque')
  const { opaqueSolar, bridgeSolar, opaqueColdSky, bridgeColdSky } = ledger.envelopeRadiation
  const kappa = 0.546 / (0.546 - 71.5 * 0.23)
  const fs1 = flat.bays.reduce((sum, bay) => sum + bay.fs1W, 0)
  expect(fs1).toBeGreaterThanOrEqual(0)
  expect(opaqueSolar).toBeGreaterThan(0)
  expect(fs1 + kappa * (opaqueSolar + bridgeSolar)).toBeLessThan(0)
  expect(flat.flows.envelopeBoundaryW).toBeCloseTo(
    kappa * (opaqueSolar + bridgeSolar + opaqueColdSky + bridgeColdSky), 9)
}, 90000)
