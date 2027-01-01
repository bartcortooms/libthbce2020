import { describe, expect, it } from 'vitest'
import { compile, exampleFloorCet, simulate, siteOf, teachingClimate } from 'libthbce2020'
import { solveDhExtractionStartup } from '../dist/method/core/thermal-model/dh-stationary-startup.js'
import { validateTemperature } from '../dist/method/utils/units.js'

const state = celsius => ({ air: celsius + 273.15, resolution: celsius + 273.15, mass: celsius + 273.15, groupHumidity: 0.006 })
// Every hour goes half of the way to 20 °C and 0.007 kg/kg, so that is the state that stays the same.
const halfway = given => ({ air: (given.air + 293.15) / 2, resolution: (given.resolution + 293.15) / 2,
  mass: (given.mass + 293.15) / 2, groupHumidity: (given.groupHumidity + 0.007) / 2 })
// As a floor with little water: the colder the mass, the hotter the water, and below 17 °C it would pass 100 °C.
const withWater = given => { validateTemperature(35 + 65 * Math.max(0, 293.15 - given.mass) / 3); return halfway(given) }

describe('search for the state before the first hour', () => {
  it('begins at the seeds themselves when that is possible', () => {
    const { state: found, diagnostics } = solveDhExtractionStartup([state(18), state(25)], withWater)
    expect(found.mass).toBeCloseTo(293.15, 6)
    for (const start of diagnostics.starts) expect(start).not.toHaveProperty('movedStart')
  })

  it('begins closer to the other seeds when a seed asks for water above 100 °C, and finds the same state', () => {
    const { state: found, diagnostics } = solveDhExtractionStartup([state(13), state(25)], withWater)
    expect(found.air).toBeCloseTo(293.15, 6)
    expect(found.mass).toBeCloseTo(293.15, 6)
    expect(found.groupHumidity).toBeCloseTo(0.007, 9)
    // The mean is 19 °C. Halfway is 16 °C, which is still too cold, and then 17.5 °C.
    expect(diagnostics.starts[0].seed.mass).toBeCloseTo(286.15, 9)
    expect(diagnostics.starts[0].movedStart.mass).toBeCloseTo(290.65, 9)
    expect(diagnostics.starts[1]).not.toHaveProperty('movedStart')
  })

  it('takes a shorter step when a step leads to an impossible temperature', () => {
    // Flat far from the answer, so that the first step from 60 °C goes far below 0 °C.
    let refused = 0
    const flat = given => {
      const away = given.mass - 293.15
      if (away < -30) refused++
      validateTemperature(away < -30 ? 101 : 20)
      return { ...halfway(given), mass: given.mass - 10 * Math.atan(away / 5) }
    }
    expect(solveDhExtractionStartup([state(60), state(21)], flat).state.mass).toBeCloseTo(293.15, 6)
    expect(refused).toBeGreaterThan(0)
  })

  it('keeps the error of the seed when no start is possible, and every other error', () => {
    expect(() => solveDhExtractionStartup([state(15), state(25)], () => validateTemperature(101.5))).toThrow('101.5°C is outside valid range')
    let calls = 0
    expect(() => solveDhExtractionStartup([state(15), state(25)], () => { calls++; throw new Error('no such pump') })).toThrow('no such pump')
    expect(calls).toBe(1)
  })
})

describe('heated floor with a small constant flow (issue 151)', () => {
  const climate = teachingClimate(siteOf(exampleFloorCet()))
  const annual = async seeds => {
    const house = exampleFloorCet()
    Object.assign(house.installation.hydraulic, { nominalFlowM3PerHour: 0.4, flowControl: 'CONSTANT_CONTINUOUS',
      temperatureControl: { kind: 'OUTDOOR_MODULATED', designDepartureC: 35,
        minimumDepartureC: { kind: 'SOURCE_TABLE96_HEATING_MINIMUM_DEPARTURE' },
        limitOutdoorC: { kind: 'SOURCE_TABLE96_HEATING_OUTDOOR_LIMIT' }, baseOutdoorC: { kind: 'SOURCE_DEPARTMENT_ALTITUDE' } } })
    house.initial.thDStartupSeeds.forEach((seed, index) =>
      Object.assign(seed, { airC: seeds[index], resolutionC: seeds[index], massC: seeds[index] }))
    const { dh, cep } = await simulate(compile(house, climate), { indicators: ['dh', 'cep'] })
    return { dh: dh.value, cep: cep.value }
  }

  it('gives a DH and a Cep, whatever the trial temperatures', async () => {
    // 19 and 21 °C gave these results before the search was changed. Cep was taken again for AMB-161 and AMB-315, and both for AMB-217.
    const expected = await annual([19, 21])
    expect(expected.dh).toBeCloseTo(1768.22543170052, 6)
    expect(expected.cep).toBeCloseTo(105.39701643972, 6)
    for (const seeds of [[15, 25], [10, 30]]) {
      const result = await annual(seeds)
      expect(result.dh).toBeCloseTo(expected.dh, 6)
      expect(result.cep).toBeCloseTo(expected.cep, 6)
    }
  }, 90000)
})
