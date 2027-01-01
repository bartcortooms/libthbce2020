// AMB-368: above 800 m the correction for altitude takes 2.25 g/kg from the moisture of the outdoor air (Annexe III §3.1.3, pp. 31 and 32), also where it held less.
import { describe, expect, it } from 'vitest'
import { loadFast } from '../fast/index.js'
import { compareCep } from '../fast/bridge/test/compare-cep.js'
import { compareDh } from '../fast/bridge/test/compare-dh.js'
import { summerOf, yearOf } from '../fast/bridge/test/weather.js'
import { closestToOfficialResults, compile, compileDeclaration, declaration, exampleHouse, loadClimate, simulate, siteOf, teachingClimate, withComfortProfile, withEnergyProfile } from '../dist/index.js'
import { calculateDryingHour, evaporatorCoil } from '../dist/method/core/thermal-model/air-drying.js'
import { calculateDhMoistureHour } from '../dist/method/core/thermal-model/dh-moisture.js'
import { solveDhExtractionStartup } from '../dist/method/core/thermal-model/dh-stationary-startup.js'

/** An example house at 1,000 m in H1a. */
function house(kind) {
  const example = exampleHouse(kind), full = globalThis.structuredClone(declaration(compile(example, teachingClimate(siteOf(example)))))
  Object.assign(full.building.location, { climateZone: 'H1a', department: '60', postalCode: '60000', altitude: 1000 })
  for (const part of ['dh', 'thc']) full.installation.house[part].siteAltitude = 1000
  return full
}
/** The open years of H1a. `dryHours`: as invented, with air that holds no moisture in so many first hours of the year. */
function years(full, dryHours = 0) {
  const dry = ({ csv, id, source }) => ({ id, source, csv: csv.split('\n').map((row, line) => line < 1 || line > dryHours ? row : row.split(',').with(2, '0').join(',')).join('\n') })
  return loadClimate({ location: siteOf(full), thBC: dry(yearOf('H1a')), thD: dry(summerOf('H1a')) })
}
const lowest = values => values.reduce((a, b) => Math.min(a, b))

describe('a house at 1,000 m in H1a, where the air of the rooms holds slightly less than no moisture', () => {
  // The extract fan with electric heaters, a heat pump water heater, and balanced ventilation. In the open year it is one hour of February.
  // With 48 dry hours the DH also begins below zero, because its first hour is one that repeats itself.
  for (const [kind, dryHours, profile] of [['electric', 0, 'published'], ['air-air', 48, 'closest'], ['double-flow', 48, 'published']]) {
    it(`${kind}, ${dryHours} hours without moisture, ${profile}: the library and the fast calculation agree`, async () => {
      const full = house(kind), study = compileDeclaration(full, await years(full, dryHours))
      const report = await simulate(study, { indicators: ['dh', 'cep'], hours: 'all' })
      const rooms = [report.hours.comfort.map(({ end }) => end.humidityKgPerKg), report.hours.energy.map(({ humidityKgPerKg }) => humidityKgPerKg)]
      for (const year of rooms) {
        expect(lowest(year)).toBeLessThan(0)
        expect(lowest(year)).toBeGreaterThan(-0.00225)
      }
      if (dryHours) expect(rooms[0][0]).toBeLessThan(0)
      // The Cep takes over the difference in the DH, through the lump sum for cooling (docs/fast.md).
      for (const [found, most] of [[await compareDh(withComfortProfile(study, profile), 1e-6), 1e-6], [await compareCep(withEnergyProfile(study, profile), 1e-6), 1e-3]]) {
        expect(found.library ?? found.refused).toBeUndefined()
        expect(found.ledResult).toBeLessThan(most)
        expect(found.first).toBeUndefined()
      }
    })
  }
})

describe('one hour by hand (Eqs. 829 to 834)', () => {
  // 240 m³ of 1.25 kg/m³ is 300 kg of air. 0.05 kg/s enters with (1.25 − 2.25) / 1000 = −0.001 kg/kg, and people give 0.00001 kg/s.
  // The humidity goes to −0.001 + 0.00001 / 0.05 = −0.0008. In an hour the air is renewed 0.05 × 3600 / 300 = 0.6 times: e^−0.6 = 0.548811636.
  const hour = { groupId: 'rooms', endHour: 2, previous: { groupId: 'rooms', endHour: 1, humidity: 0.0002 }, volume: 240, previousAirDensity: 1.25,
    inlets: [{ id: 'outside', massFlowKgPerS: 0.05, humidityKgPerKg: -0.001 }], internalProductionKgPerS: 0.00001, dehumidification: 'NONE' }

  it('goes below zero with the outdoor air, and on from there', () => {
    const { endpoint, meanHumidity } = calculateDhMoistureHour(hour)
    expect(endpoint.humidity).toBeCloseTo(-0.0008 + 0.001 * 0.548811636, 12)
    expect(meanHumidity).toBeCloseTo(-0.0008 + 0.001 * (1 - 0.548811636) / 0.6, 12)
    const next = calculateDhMoistureHour({ ...hour, endHour: 3, previous: endpoint })
    expect(next.endpoint.humidity).toBeCloseTo(-0.0008 + 0.001 * 0.548811636 ** 2, 12)
  })
  it('is the same with a cold coil, which takes no water from air so dry', () => {
    const { endpoint, meanHumidity } = calculateDhMoistureHour(hour), dried = calculateDryingHour(hour, evaporatorCoil(1000, 26))
    expect(dried.endpoint.humidity).toBeCloseTo(endpoint.humidity, 15)
    expect(dried.meanHumidity).toBeCloseTo(meanHumidity, 15)
    expect([dried.driedWaterKg, dried.dryingEnergy]).toEqual([0, 0])
  })
})

describe('a value that a caller gives', () => {
  it('is still never negative at the start of the energy year', async () => {
    const full = house('electric')
    full.installation.house.thc.initialCheckpoint.state.humidity = -0.0001
    const climate = await years(full)
    let stopped
    try { stopped = JSON.stringify((await simulate(compileDeclaration(full, climate), { indicators: ['cep'] })).cep) } catch (error) { stopped = error.message }
    expect(stopped).toMatch(/humidity/i)
  })
  it('is still never negative as a guess for the first hour of the DH, whose answer can be', () => {
    const state = (temperature, groupHumidity) => ({ air: temperature, resolution: temperature, mass: temperature, groupHumidity })
    const hourOf = ({ air, resolution, mass, groupHumidity }) => ({ air: 290 + air / 100, resolution: 290 + resolution / 100, mass: 290 + mass / 100, groupHumidity: groupHumidity / 2 - 0.0005 })
    expect(solveDhExtractionStartup([state(288, 0.006), state(298, 0.006)], hourOf).state.groupHumidity).toBeCloseTo(-0.001, 9)
    expect(() => solveDhExtractionStartup([state(288, -0.0001), state(298, 0.006)], hourOf)).toThrow('nonnegative humidity')
  })
})

describe('a house on which the fast calculation stops', () => {
  it.each([
    ['a storage of two weeks that gives off heat over a larger area than that of a day', 'LIBRARY', 'heat storage', ({ house: { dh } }) => {
      dh.inertia = { ...dh.inertia, sequential: { type: 0, capacityPerArea: 900 }, sequentialExchangeAreaRatio: 50 }
    }]
  ])('is a refusal of the fast calculation with a code, not an error: %s', async (_, code, words, change) => {
    const full = globalThis.structuredClone(declaration(compile(exampleHouse('electric'), teachingClimate(siteOf(exampleHouse('electric'))))))
    change(full.installation)
    const study = closestToOfficialResults(compileDeclaration(full, teachingClimate(siteOf(full)))), fast = await loadFast()
    for (const key of ['dh', 'cep']) {
      expect(fast[key](study)).toMatchObject({ refused: code, reason: expect.stringContaining(words) })
      expect((await simulate(study, { indicators: [key] }))[key].value).toBeUndefined()
    }
    // The same calculator goes on with the next house.
    expect(fast.dh(compile(exampleHouse('electric'), teachingClimate(siteOf(exampleHouse('electric'))))).dh).toBeGreaterThan(0)
  })
  it('goes on with a tank that stays cold, as the library does, and says so (AMB-290)', async () => {
    const full = globalThis.structuredClone(declaration(compile(exampleHouse('electric'), teachingClimate(siteOf(exampleHouse('electric'))))))
    full.installation.components.find(({ kind }) => kind === 'DIRECT_JOULE_TANK_HOT_WATER').system.generator.nominalPower = 100
    const study = compileDeclaration(full, teachingClimate(siteOf(full))), found = (await loadFast()).cep(study), { dh, cep } = await simulate(study, { indicators: ['dh', 'cep'] })
    expect(found.coldTank).toBe(true)
    expect(found.dh).toBeCloseTo(dh.value, 1)
    expect(found.cep).toBeCloseTo(cep.value, 1)
  })
})
