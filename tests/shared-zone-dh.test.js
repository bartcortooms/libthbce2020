// The air that thermal groups of one zone exchange in an hour of DH, against values worked out by hand.
import { describe, expect, it } from 'vitest'
import { createInternalAirState, createWeatherExternalAirState } from '../dist/method/core/ventilation/air-state.js'
import { balanceOfZone, runGroupsOfZone } from '../dist/method/simulation/shared-zone-dh.js'

const outside = createWeatherExternalAirState({ temperature: 20, humidityRatio: 0.01 })
const kelvins = celsius => celsius + 273.15

/**
 * An hour without wind and with the same air everywhere, so that only the extraction moves air. A leak of coefficient C lets in
 * C·ΔP^(2/3) m³/h, and ΔP is the same for all leaks of the zone. So a group takes the part C/ΣC of all the air extracted, and the
 * rest of what it extracts comes from the Hall.
 */
const request = (groupId, leaks, extractFlow, { hour = 1, humidity = 0.01, temperature = 20 } = {}) => ({ comparisonMassFlows: undefined, zone: {
  solvePurpose: 'INSTALLED_C_D', zoneId: 'zone', hour, hall: 'fictitious', airInlets: 'none', siteAltitude: 500, floorAboveGround: 3, externalAir: outside, windSpeed: 0,
  groups: [{ previous: { groupId, endHour: hour - 1, air: createInternalAirState(temperature, humidity) }, mechanical: { kind: 'extraction-only', extractFlow },
    geometry: { groupId, zoneId: 'zone', surfaces: { facadeAreaM2: 1, roofAreaM2: 0 }, facadeRatio: 1, roofRatio: 0, pressureCoefficients: { windward: 0, leeward: 0, roof: 0 },
      heights: { low: 0.625, high: 1.875, roof: 2.5, deltaPermeaVerticale: 0 },
      coefficients: { facadeWindwardLow: leaks / 4, facadeWindwardHigh: leaks / 4, facadeLeewardLow: leaks / 4, facadeLeewardHigh: leaks / 4, roof: undefined } } }]
} })

/** A year of one hour, which ends at `endC` and notes the air that came in and the order of the groups. */
function group (seen, { id, homes = 1, leaks, extract, endC, humidity }) {
  function * year () {
    const answer = yield request(id, leaks / homes, extract / homes, { humidity })
    seen.push({ id, ...answer })
    return { id, finalState: { air: kelvins(endC) } }
  }
  return { groupId: id, homes, year: year(), endAir: ({ finalState }) => finalState.air, within: body => body() }
}
const massOf = m3PerHour => m3PerHour * outside.density / 3600

/** ΣC = 80 and 160 m³/h extracted: 2 m³/h for each unit of leak. */
const groups = [
  { id: 'receives', leaks: 10, extract: 40, endC: 21 },              // 20 from outside, 20 from the Hall
  { id: 'gives a little', leaks: 10, extract: 10, endC: 24 },        // 20 from outside, 10 to the Hall
  { id: 'receives, two homes', homes: 2, leaks: 40, extract: 100, endC: 22 }, // 80 from outside, 20 from the Hall
  { id: 'gives more', leaks: 20, extract: 10, endC: 28 }             // 40 from outside, 30 to the Hall
]

describe('one hour of a zone with several groups', () => {
  it('shares the extracted air by the leaks, and passes the rest through the Hall', () => {
    const flow = balanceOfZone(groups.map(({ id, leaks, extract }) => request(id, leaks, extract)), groups.map(() => 1))
    // ΔP^(2/3) = 2, so the zone is 2^1.5 Pa below the air outside.
    expect(flow.pibPa).toBeCloseTo(-(2 ** 1.5), 9)
    const expected = [20, -10, 20, -30].map(massOf)
    flow.groups.forEach(({ hallMassFlow }, i) => expect(hallMassFlow).toBeCloseTo(expected[i], 12))
    expect(flow.groups.reduce((sum, { hallMassFlow }) => sum + hallMassFlow, 0)).toBeCloseTo(0, 12)
  })

  it('ends the hour of those that give first, and mixes their air of this hour', () => {
    const seen = []
    const results = runGroupsOfZone(groups.map(one => group(seen, one)))
    expect(seen.map(({ id }) => id)).toEqual(['gives a little', 'gives more', 'receives', 'receives, two homes'])
    expect(results.map(({ id }) => id)).toEqual(groups.map(({ id }) => id))
    expect(seen.slice(0, 2).map(({ fromGroups }) => fromGroups)).toEqual([[], []])
    // (10 × 24 + 30 × 28) / 40 = 27 °C.
    for (const { fromGroups: [entering, ...others] } of seen.slice(2)) {
      expect(others).toEqual([])
      expect(entering.air.temperature).toBeCloseTo(27, 9)
      expect(entering.air.humidityRatio).toBeCloseTo(0.01, 12)
    }
    expect(seen[2].fromGroups[0].massFlowKgPerS).toBeCloseTo(massOf(20), 12)
    // Two homes share 20 m³/h, and everything else that is counted for their mean home.
    expect(seen[3].fromGroups[0].massFlowKgPerS).toBeCloseTo(massOf(10), 12)
    const [mean] = seen[3].pressure.groups
    expect(mean.hallMassFlow).toBeCloseTo(massOf(10), 12)
    expect(mean.extractMassFlow).toBeCloseTo(-massOf(50), 12)
    expect(mean.volumeFlowTotals.leakageEnteringM3PerH).toBeCloseTo(40, 9)
  })

  it('takes the water of the hour before, by the mass that each group gives', () => {
    const seen = []
    runGroupsOfZone(groups.map((one, i) => group(seen, { ...one, humidity: [0.01, 0.006, 0.01, 0.014][i] })))
    const [little, more, receives] = seen.map(({ pressure }) => pressure.groups[0].hallMassFlow)
    expect(receives).toBeGreaterThan(0)
    expect(seen[2].fromGroups[0].air.humidityRatio).toBeCloseTo((little * 0.006 + more * 0.014) / (little + more), 12)
  })

  it('lets a group that is the Hall end its hour between the others', () => {
    const seen = []
    // Now the third group is the Hall. It takes 40 m³/h from the two that give, and passes 20 on.
    runGroupsOfZone(groups.map(one => group(seen, one)), 'receives, two homes')
    expect(seen.map(({ id }) => id)).toEqual(['gives a little', 'gives more', 'receives, two homes', 'receives'])
    const [little, more] = seen[2].fromGroups
    expect([little.air.temperature, more.air.temperature].map(value => Math.round(value * 1e9) / 1e9)).toEqual([24, 28])
    expect(little.massFlowKgPerS).toBeCloseTo(massOf(10) / 2, 12)
    expect(more.massFlowKgPerS).toBeCloseTo(massOf(30) / 2, 12)
    // The receiver gets the air of the Hall itself, at its 22 °C, and no longer the mixture of 27 °C.
    expect(seen[3].fromGroups[0].air.temperature).toBeCloseTo(22, 9)
    expect(seen[3].fromGroups[0].massFlowKgPerS).toBeCloseTo(massOf(20), 12)
  })

  it('moves nothing between groups that only rounding tells apart', () => {
    for (const homes of [[1, 3], [3, 1], [7, 11]]) {
      const seen = []
      runGroupsOfZone(homes.map((count, i) => group(seen, { id: 'g' + i, homes: count, leaks: 10.1 * count, extract: 33.3 * count, endC: 20 + i })))
      expect(seen.map(({ id }) => id)).toEqual(['g0', 'g1'])
      expect(seen.map(({ fromGroups }) => fromGroups)).toEqual([[], []])
    }
  })

  it('refuses groups that do not have the same hour or weather', () => {
    const [one, other] = [request('a', 10, 10), request('b', 10, 10)]
    expect(() => balanceOfZone([one, { ...other, zone: { ...other.zone, windSpeed: 1 } }], [1, 1])).toThrow('same hour, weather')
  })
})
