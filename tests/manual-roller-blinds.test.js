// Roller blinds worked by hand in Bbio, summer comfort and the whole year (Annexe III §5.9.3, Figure 38 and Tableau 34).
import { describe, expect, it } from 'vitest'
import { compile, exampleHouse, exampleShading, loadClimate, simulate, siteOf, teachingClimate, tryCompile } from 'libthbce2020'

function house (kind, change = {}) {
  const found = exampleHouse(kind)
  Object.assign(found.envelope.windowTypes.clear, exampleShading().envelope.windowTypes.clear,
    { pmType: 'store_enroulable', gpmControl: 'manual', pmMotorized: false, pmStoreIsExterior: true, ...change })
  return found
}
const site = siteOf(exampleHouse('electric')), calm = teachingClimate(site)
/** The invented year with a gust of 12 m/s every fifth hour, 10.8 m/s at the house. The invented year itself never reaches 10. */
function gusts (scenario) {
  const degrees = value => (value * 180 / Math.PI).toFixed(3)
  const rows = Array.from({ length: 8760 }, (_, h) => {
    const row = calm.hour(scenario, h)
    return [h, row.outdoorC, row.skyC, 1000 * row.humidityKgPerKg, row.directNormalWm2, row.diffuseHorizontalWm2,
      degrees(row.solarElevationRad), degrees(row.solarAzimuthRad), h % 5 ? row.windMs : 12, row.coldWaterC].join(',')
  })
  return { csv: ['h,Te0,Teciel,we0,IDn,Idi,Gamma,Psi,Vent,Teau', ...rows].join('\n'), source: 'Invented for this test', id: scenario }
}

/** Figure 38, p. 200, homes: winter, between seasons, summer after a cooler day and after one that reached 26.5 °C. */
const figure38 = {
  hand: { closed: [0.1, 0.1, 0.15, 0.2], full: [100000, 80000, 60000, 40000], night: 0.1, empty: [0.1, 0.2, 0.3, 0.4], emptyNight: 0.2, floor: 0.7 },
  motor: { closed: [0.1, 0.1, 0.2, 0.3], full: [100000, 60000, 50000, 30000], night: 0.1, empty: [0.1, 0.2, 0.3, 0.6], emptyNight: 0.1, floor: 0.8 }
}

describe('roller blinds worked by hand', () => {
  it.each([['hand', true], ['motor', true], ['hand', false]])('close every hour as Figure 38 and Table 34 say: %s, outside %s', async (drive, outside) => {
    const windy = await loadClimate({ location: site, thBC: gusts('Th-BC'), thD: gusts('Th-D') })
    const table = figure38[drive]
    const report = await simulate(compile(house('electric', { pmMotorized: drive === 'motor', pmStoreIsExterior: outside }), windy),
      { indicators: ['dh'], hours: Array.from({ length: 8760 }, (_, hour) => hour) })
    expect(report.dh.status).toBe('computed')
    const seen = { hotDay: 0, hotNight: 0, wind: 0, empty: 0 }
    for (const [hour, row] of report.hours.comfort.entries()) {
      const warm = row.previousDayMaxOperativeC >= 26.5, hot = row.adaptiveComfortPeriod && warm
      const at = row.season === 'winter' ? 0 : row.season === 'mid' ? 1 : warm ? 3 : 2
      const wind = outside && row.occupied && 0.9 * row.windMPerS >= 10
      for (const { illuminanceLux: lux, shade } of row.bays) {
        const least = value => hot ? Math.max(table.floor, value) : value, night = value => hot ? 0.5 : value
        const people = lux > 0 ? least(table.closed[at]) + (1 - least(table.closed[at])) * Math.min(1, lux / table.full[at]) : night(table.night)
        // In an empty home the hour counts as day or night by the calendar, not by the light.
        const candidates = row.occupied ? [lux > 0 ? least(table.empty[at]) : night(table.emptyNight)] : [least(table.empty[at]), night(table.emptyNight)]
        const wanted = candidates.map(empty => wind ? 0 : row.occupied ? (people + empty) / 2 : empty)
        expect(Math.min(...wanted.map(value => Math.abs(value - shade.rprot))), `hour ${hour}: ${shade.rprot}, not ${wanted}`).toBeLessThan(1e-10)
        if (hot && row.occupied) seen[lux > 0 ? 'hotDay' : 'hotNight']++
        if (wind) seen.wind++
        if (!row.occupied) seen.empty++
      }
    }
    expect(seen.hotDay).toBeGreaterThan(100)
    expect(seen.hotNight).toBeGreaterThan(100)
    expect(seen.empty).toBeGreaterThan(1000)
    if (outside) expect(seen.wind).toBeGreaterThan(1000)
  }, 120000)

  it.each(['electric', 'air-water'])('are calculated in all results: %s', async kind => {
    const report = await simulate(compile(house(kind), calm))
    for (const name of ['bbio', 'dh', 'cep', 'cepNr', 'finalEnergy']) expect(report[name].status, JSON.stringify(report[name].error)).toBe('computed')
  }, 120000)

  it('need to say whether they hang outside and have a motor', () => {
    for (const field of ['pmStoreIsExterior', 'pmMotorized']) {
      const found = house('electric')
      delete found.envelope.windowTypes.clear[field]
      const result = tryCompile(found, calm)
      expect(result.status).toBe('invalid')
      expect(result.issues.map(issue => issue.path)).toContain('envelope.windowTypes.clear.' + field)
    }
  })
})
