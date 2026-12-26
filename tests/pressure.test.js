import { describe, expect, it } from 'vitest'
import { createExternalAirState, createInternalAirState, createSupplyAirState } from '../dist/method/core/ventilation/air-state.js'
import { solveZoneAirflow } from '../dist/method/core/ventilation/zone-airflow.js'

// Equal 19 °C dry states give exactly 1.2 kg/m³ and zero stack pressure.
const zone = {
  zoneId: 'z', hour: 1, siteAltitude: 0, floorAboveGround: 0,
  externalAir: createExternalAirState(19, 0)
}
const fixed = { kind: 'fixed-exterior', groupId: 'a', module: 20, reverseFlowFactor: 1 }
const inlet = { ...fixed, usage: 'COLLECTIVE_HOUSING', zoneHeight: 2 }
const coefficient = 0.68 * Math.sqrt(2 / 1.2) * (1e-4 * 20 * Math.sqrt(10 / 20))

function group(groupId, mechanical) {
  return {
    geometry: {
      groupId, zoneId: 'z',
      heights: { deltaPermeaVerticale: 0, low: 0.5, high: 1.5, roof: 2 },
      pressureCoefficients: { windward: 0.05, leeward: -0.05, roof: 0 },
      coefficients: {
        facadeWindwardLow: 1, facadeWindwardHigh: 1,
        facadeLeewardLow: 1, facadeLeewardHigh: 1, roof: 2
      }
    },
    previous: { groupId, endHour: 0, air: createInternalAirState(19, 0) },
    mechanical
  }
}

describe('zone pressure balance and final flow records', () => {
  it('feeds signed diagnostic masses to the pressure root only for the matching installed group', () => {
    const input = {
      ...zone, solvePurpose: 'INSTALLED_C_D', hall: 'none', windSpeed: 0, airInlets: 'none',
      groups: [group('a', { kind: 'extraction-only', extractFlow: 3 })]
    }
    const mass = { kind: 'OWN_HYPOTHESIS:VENT_AIR', groupId: 'a', supplyKgPerS: 0, extractKgPerS: -0.002 }
    // Six units of leakage at one pascal supply 6 m³/h, or 0.002 kg/s at 19 °C.
    const adjusted = solveZoneAirflow(input, mass)
    expect(adjusted.pibPa).toBeCloseTo(-1, 8)
    expect(adjusted.groups[0].extractMassFlow).toBe(-0.002)
    expect(solveZoneAirflow(input).groups[0].extractMassFlow).toBeCloseTo(-0.001, 12)
    for (const bad of [{ supplyKgPerS: 0.1 }, { extractKgPerS: 0 }, { extractKgPerS: 1 },
      { extractKgPerS: NaN }, { supplyKgPerS: Infinity }, { groupId: 'b' }, { kind: 'unknown' }]) {
      expect(() => solveZoneAirflow(input, { ...mass, ...bad })).toThrow(/comparison/)
    }
    expect(() => solveZoneAirflow({ ...input, solvePurpose: 'BBIO' }, mass)).toThrow(/comparison/)
  })

  // Annexe III p. 133: the pressure at the floor is « uniforme par définition dans toute la zone » (AMB-170).
  it('drives air between groups by their own height only, at any altitude of the site', () => {
    const leaks = { facadeWindwardLow: 1, facadeWindwardHigh: 1, facadeLeewardLow: 1, facadeLeewardHigh: 1 }
    const warm = (groupId, theta) => {
      const own = group(groupId, { kind: 'explicit', supplyFlow: 0, supplyAir: createSupplyAirState(19, 0), extractFlow: 0 })
      return { ...own, geometry: { ...own.geometry, heights: { deltaPermeaVerticale: 0, low: 1, high: 1, roof: 2 }, coefficients: leaks },
        previous: { ...own.previous, air: createInternalAirState(theta, 0) } }
    }
    const exchange = (siteAltitude, floorAboveGround) => solveZoneAirflow({
      ...zone, siteAltitude, floorAboveGround, solvePurpose: 'BBIO', hall: 'fictitious', windSpeed: 0, airInlets: 'none',
      groups: [warm('cool', 19), warm('warm', 20)]
    }).groups.map(own => own.hallMassFlow)
    // By hand. Outdoors and the cool group have 1.2 kg/m³, the warm group 1.2 × 292 / 293. One metre above the floor
    // this makes N = 9.81 × (1.2 − 1.19590) = 0.0402 Pa. Air enters the cool group at x and leaves the warm one at N − x:
    // 1.2 x^(2/3) = 1.19590 (N − x)^(2/3), so x = 0.02002 Pa. Four leaks then pass 4 × 1.2 × x^(2/3) / 3600 kg/s.
    const ratio = 292 / 293
    const N = 9.81 * 1.2 * (1 - ratio)
    const x = N * ratio ** 1.5 / (1 + ratio ** 1.5)
    const flow = 4 * 1.2 * x ** (2 / 3) / 3600
    expect(flow).toBeCloseTo(9.836e-5, 8)
    for (const [altitude, floor] of [[0, 0], [500, 0], [500, 6], [0, -3]]) {
      const [cool, warmer] = exchange(altitude, floor)
      expect(cool).toBeCloseTo(-flow, 9)
      expect(warmer).toBeCloseTo(flow, 9)
    }
  })

  it('retains the single-group midpoint and raw residual with four fixed inlet quarters', () => {
    // At Pib = −1 Pa the five defects supply 6 m³/h, plus the whole Eq141 inlet.
    const extractFlow = 6 + coefficient * 3600
    const result = solveZoneAirflow({
      ...zone, solvePurpose: 'INSTALLED_C_D', hall: 'none', windSpeed: 0, airInlets: inlet,
      groups: [group('a', { kind: 'extraction-only', extractFlow })]
    })
    // The ±100 Pa bracket first reaches the 1e-9 Pa stop after 38 halvings.
    const width = 200 / 2 ** 38
    const drop = (Math.floor(1 / width) + 0.5) * width
    expect(result.pibPa).toBe(-drop)
    const [owner] = result.groups
    const facade = drop ** (2 / 3)
    const volumes = [facade, facade, facade, facade, 2 * facade]
    expect(owner.components.map(flow => flow.volumeFlow)).toStrictEqual(volumes)
    const quarter = coefficient * Math.sqrt(drop) * 3600 / 4
    const quarterMass = 1.2 * quarter / 3600
    expect(owner.passiveInlets).toStrictEqual([
      'facade-windward-low', 'facade-windward-high', 'facade-leeward-low', 'facade-leeward-high'
    ].map((id, i) => ({
      id, heightM: 1.84, pressureCoefficient: i < 2 ? 0.05 : -0.05,
      deltaPressurePa: drop, volumeFlow: quarter, massFlow: quarterMass
    })))
    const defects = volumes.reduce((sum, volume) => sum + 1.2 * volume / 3600, 0)
    const inlets = quarterMass + quarterMass + quarterMass + quarterMass
    const residual = defects + inlets - 1.2 * extractFlow / 3600
    expect(result.massBalanceResidual).toBe(residual)
    expect(owner.hallMassFlow).toBe(-residual)
  })

  it('preserves opposite Hall transfers and signed wind flows for the actual inlet owner', () => {
    const result = solveZoneAirflow({
      ...zone, solvePurpose: 'BBIO', hall: 'fictitious', windSpeed: 2,
      airInlets: {
        kind: 'group-fixed-exterior', usage: 'COLLECTIVE_HOUSING', zoneHeight: 2,
        groups: [fixed, { groupId: 'b', kind: 'none' }]
      },
      groups: [
        group('a', { kind: 'explicit', supplyFlow: 30, supplyAir: createSupplyAirState(19, 0), extractFlow: 0 }),
        group('b', { kind: 'extraction-only', extractFlow: 30 })
      ]
    })
    // Symmetric ±0.12 Pa facade pressures cancel locally, leaving only the mechanical transfer.
    expect(result.pibPa).toBe(0)
    expect(result.massBalanceResidual).toBe(-0)
    expect(result.groups.map(g => g.hallMassFlow)).toStrictEqual([-0.01, 0.01])
    const [a, b] = result.groups
    const quarter = coefficient / 4 * Math.sqrt(0.12) * 3600
    const quarterMass = 1.2 * (coefficient / 4) * Math.sqrt(0.12)
    expect(a.passiveInlets.map(flow => flow.massFlow)).toStrictEqual([quarterMass, quarterMass, -quarterMass, -quarterMass])
    expect(a.passiveInlets.map(flow => flow.fixedPressureLaw.neutralPressurePa)).toStrictEqual([0.12, 0.12, -0.12, -0.12])
    expect(b.passiveInlets).toStrictEqual([])
    expect(a.volumeFlowTotals).toStrictEqual({
      leakageEnteringM3PerH: 2 * 0.12 ** (2 / 3), leakageLeavingM3PerH: -2 * 0.12 ** (2 / 3),
      inletEnteringM3PerH: 2 * quarter, inletLeavingM3PerH: -2 * quarter
    })
  })

  it('returns the regulating inlet records at the final interpolated pressure', () => {
    // At 10 Pa the midpoint of the two flows has the low law at 4 Pa
    // and a 75% high-pressure coefficient at 16 Pa.
    const midpoint = (2 + 0.75 * 4) / 2
    const extractFlow = 6 * 10 ** (2 / 3) + coefficient * midpoint * 3600
    const result = solveZoneAirflow({
      ...zone, solvePurpose: 'BBIO', hall: 'none', windSpeed: 0,
      airInlets: {
        ...inlet, kind: 'pressure-regulating-exterior', highPressureModule: 15,
        lowerThresholdPa: 4, upperThresholdPa: 16
      },
      groups: [group('a', { kind: 'extraction-only', extractFlow })]
    })
    expect(result.pibPa).toBeCloseTo(-10, 8)
    const flows = result.groups[0].passiveInlets
    expect(flows.length).toBe(4)
    for (const flow of flows) {
      expect(flow.pressureRegulatingLaw.kind).toBe('pressure-regulating-exterior')
      expect(flow.deltaPressurePa).toBe(-result.pibPa)
      expect(flow.volumeFlow).toBeCloseTo(coefficient * midpoint * 3600 / 4, 8)
      expect(flow.massFlow).toBeCloseTo(1.2 * coefficient * midpoint / 4, 11)
    }
    expect(result.massBalanceResidual).toBeCloseTo(0, 10)
  })

  it('still rejects overflowing hourly volume at a trial pressure even when mass stays finite', () => {
    expect(() => solveZoneAirflow({
      ...zone, solvePurpose: 'BBIO', hall: 'none', windSpeed: 100,
      airInlets: {
        ...inlet, kind: 'pressure-regulating-exterior', highPressureModule: Number.MAX_VALUE,
        lowerThresholdPa: 4, upperThresholdPa: 16
      },
      groups: [group('a', { kind: 'extraction-only', extractFlow: 0 })]
    })).toThrow('Pressure-regulating inlet evaluation overflowed or underflowed; no physical flow is clamped.')
  })
})
