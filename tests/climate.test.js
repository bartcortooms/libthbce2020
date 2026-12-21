import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { compare, compile, exampleHouse, simulate, siteOf } from 'libthbce2020'
import { assertClimateLocation, loadClimate, teachingClimate, weatherFor } from '../dist/climate.js'

const site = { zone: 'H1a', latitude: 47.2, longitude: 2.6, altitude: 120, timeZone: 1 }

// Invented unit-test rows. Give a single hour sunlight for an exact γ=30°, ψ=−60° case.
const columns = 'h,Te0,Teciel,we0,IDn,Idi,Gamma,Psi,Vent'
function source(water) {
  const csv = [columns + (water ? ',Teau' : '')]
  for (let h = 0; h < 8760; h++) {
    const solar = h === 9 ? '150,50,30,-60' : '0,0,0,0'
    csv.push(h + ',10,2,6,' + solar + ',3' + (water ? ',11' : ''))
  }
  return { csv: csv.join('\n'), source: 'Synthetic unit test', id: 'toy' }
}

describe('climate preparation', () => {
  it('prepares Th-BC once and keeps the separate Th-D source connected to its own hours', async () => {
    const thBC = source(true)
    const thD = { ...thBC, id: 'toy-hot', csv: thBC.csv.replace('9,10,2,6,150', '9,23,2,6,150') }
    const location = { ...site, longitude: -3, altitude: 800 }
    const pending = loadClimate({ location, thBC, thD })
    location.altitude = 801
    thD.id = 'later'
    const climate = await pending

    expect(climate.kind).toBe('provided')
    expect(climate.sources.thD.id).toBe('toy-hot')
    expect(climate.location.longitude).toBe(-3)
    expect(climate.location.altitude).toBe(800)
    expect(climate.available).toEqual({ bbio: true, thc: true, dh: true })
    const { bbio, thc, dh } = weatherFor(climate)
    expect(bbio.data === thc.data).toBe(true)
    expect(bbio.data === dh.data).toBe(false)
    expect(climate.hour('Th-D', 9).outdoorC).toBe(20.5)
    const hour = climate.hour('Th-BC', 9)
    // Annexe III §3.1.3.4, altitude 800 m maps to 500 m.
    expect(hour.outdoorC).toBe(7.5)
    expect(hour.coldWaterC).toBe(8.5)
    expect(hour.humidityKgPerKg).toBeCloseTo(0.00475, 12)
    expect(hour.skyC).toBe(2)
    expect(hour.solarElevationRad).toBeCloseTo(Math.PI / 6, 12)
    expect(hour.solarAzimuthRad).toBeCloseTo(-Math.PI / 3, 12)
    // §3.1.3.5, 150 W/m² > 120 W/m² selects 128 lm/W diffuse efficacy.
    expect(hour.diffuseHorizontalLux).toBe(6400)
    expect(hour.directNormalLux).toBeGreaterThan(0)
    expect(hour.relativeHumidityPct).toBeUndefined()
    expect(hour.windDirectionDeg).toBeUndefined()
  })

  it('distinguishes different CSV years with the same name in saved reports', async () => {
    const input = exampleHouse('electric')
    const location = siteOf(input)
    const weather = { ...source(true), source: 'Local archive', id: 'H2b_Th-D.csv' }
    // A cold-only parser fixture has no adaptive period. Add hot days to make a runnable Th-D year.
    const before = weather.csv.split('\n').map((line, i) =>
      i > 4000 && i <= 5000 ? line.replace(',10,2,6,', ',25,17,6,') : line).join('\n')
    const changed = before.replace('4009,25,17,6,', '4009,29,17,6,')
    expect(before === changed).toBe(false)
    async function read(csv) {
      const climate = await loadClimate({ location, thD: { ...weather, csv } })
      const report = await simulate(compile(input, climate), { indicators: ['dh'] })
      expect(report.dh.status).toBe('computed')
      const json = JSON.stringify(report)
      expect(json.includes(columns)).toBe(false)
      return JSON.parse(json)
    }
    const a = await read(before)
    const b = await read(changed)
    expect(a.climate.sources.thD.id).toBe(b.climate.sources.thD.id)
    expect(a.climate.sources.thD.csvSha256).toBe(createHash('sha256').update(before, 'utf8').digest('hex'))
    expect(b.climate.sources.thD.csvSha256).toBe(createHash('sha256').update(changed, 'utf8').digest('hex'))
    expect(compare(a, b).notes.join(' ')).toContain('Th-D CSV contents differ')
    expect(compare(a, a).notes).toEqual([])
    delete b.climate.sources.thD.csvSha256
    expect(compare(a, b).notes.join(' ')).toContain('could not be checked')
  }, 30000)

  it('admits explicit Bbio-only climate without inventing hourly cold water', async () => {
    const thBC = source(false)
    const climate = await loadClimate({ location: site, thBC: { ...thBC, bbioOnly: true } })
    expect(climate.available).toEqual({ bbio: true, thc: false, dh: false })
    expect(climate.hour('Th-BC', 8759).coldWaterC).toBeUndefined()
    expect(() => climate.hour('Th-D', 0)).toThrow(/Th-D/)
    await expect(loadClimate({ location: site, thBC })).rejects.toThrow(/Teau/)
    await expect(loadClimate({ location: site, thD: thBC })).rejects.toThrow(/Teau/)
  })

  it('prepares a Th-D year independently without claiming Th-C coverage', async () => {
    const climate = await loadClimate({ location: { ...site, altitude: 801 }, thD: source(true) })
    expect(climate.available).toEqual({ bbio: false, thc: false, dh: true })
    expect(climate.hour('Th-D', 0).outdoorC).toBe(5.5)
    expect(() => climate.hour('Th-BC', 0)).toThrow(/Th-BC/)
  })

  it('rejects invalid locations, source claims, years and solar units', async () => {
    const thBC = source(true)
    await expect(loadClimate({ location: site })).rejects.toThrow(/thBC or thD/)
    await expect(loadClimate({ location: site, thBC: { ...thBC, source: ' ' } })).rejects.toThrow(/source/)
    await expect(loadClimate({ location: site, thBC: { ...thBC, bbioOnly: 1 } })).rejects.toThrow(/bbioOnly/)
    await expect(loadClimate({ location: site, thBC: { ...thBC, csv: columns } })).rejects.toThrow(/8760/)
    await expect(loadClimate({ location: site, thBC: { ...thBC, csv: thBC.csv.replace('Gamma', 'Gamma (rad)') } }))
      .rejects.toThrow(/unit/)
    for (const change of [{ latitude: NaN }, { altitude: -1 }, { longitude: 181 }, { timeZone: undefined }, { zone: 'H4' }]) {
      expect(() => teachingClimate({ ...site, ...change })).toThrow()
    }
  })
})

describe('two synthetic teaching scenarios', () => {
  it('keeps hours inspectable, time ordered and detached from caller inputs', () => {
    const location = { ...site }
    const climate = teachingClimate(location)
    location.zone = 'H3'
    expect(climate.kind).toBe('synthetic')
    expect(climate.sources.thBC.source).toMatch(/synthetic/i)
    expect(climate.sources.thBC.id).not.toBe(climate.sources.thD.id)
    expect(climate.location.zone).toBe('H1a')
    expect(climate.hour('Th-BC', 0)).toMatchObject({
      hour: 0, month: 1, dayOfYear: 1, directNormalWm2: 0, diffuseHorizontalLux: 0
    })
    expect(climate.hour('Th-D', 8759)).toMatchObject({ hour: 8759, month: 12, dayOfYear: 365 })
    expect(Object.isFrozen(climate.hour('Th-D', 12))).toBe(true)
    expect(() => { climate.sources.thD.id = 'fake' }).toThrow()
    expect(() => weatherFor(JSON.parse(JSON.stringify(climate)))).toThrow(/climate/)
    for (const hour of [-1, 0.1, 8760, NaN]) expect(() => climate.hour('Th-BC', hour)).toThrow(/integer/)
    expect(() => climate.hour('Th-C', 0)).toThrow(/scenario/)
    expect(() => assertClimateLocation(climate, site)).not.toThrow()
    for (const [field, value] of Object.entries({ zone: 'H2a', altitude: 121, longitude: -2, latitude: 43, timeZone: 2 })) {
      expect(() => assertClimateLocation(climate, { ...site, [field]: value })).toThrow(field)
    }
  })

  it('places the sun on the right side of the house and includes a hot spell only in Th-D', () => {
    const climate = teachingClimate(site)
    const hotDay = (205 - 1) * 24
    const am = climate.hour('Th-BC', hotDay + 8)
    const pm = climate.hour('Th-BC', hotDay + 15)
    expect(am.solarAzimuthRad).toBeLessThan(0)
    expect(pm.solarAzimuthRad).toBeGreaterThan(0)
    expect(am.directNormalWm2).toBeGreaterThan(0)
    expect(pm.directNormalWm2).toBeGreaterThan(0)
    expect(climate.hour('Th-D', hotDay + 15).outdoorC - pm.outdoorC).toBeCloseTo(7, 10)
    const high = teachingClimate({ ...site, altitude: 900 })
    expect(high.hour('Th-BC', hotDay + 15).outdoorC).toBeCloseTo(pm.outdoorC - 4, 10)
    const winter = high.hour('Th-D', 24 * 18 + 2)
    expect(winter.humidityKgPerKg).toBeGreaterThan(0)
    expect(winter.coldWaterC).toBeGreaterThan(0)
  })
})
