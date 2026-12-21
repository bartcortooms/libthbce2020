/* global process, console */
// Import the prospective weather years published by ADEME, Météo-France, CSTB and DHUP
// ("Données climatiques prospectives pour le bâtiment", Licence Ouverte 2.0) in a compact form.
//   node examples/weather/import-future.mjs <folder holding tracc-2c.csv, tracc-2c-vague-de-chaleur.csv, …>
// Download: https://data.ademe.fr/data-fair/api/v1/datasets/donnees-climatiques-prospectives-france-{2c|27c|4c}[-vague-de-chaleur]/raw
// The two sun columns are left out: the page computes them (sun.js).
// Each zone and warming level becomes <zone>.<level>.csv.gz (the typical year) and
// <zone>.<level>.summer.csv.gz (the hours where the year with a heatwave differs).
import { readFileSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { sun } from './sun.js'

const [from] = process.argv.slice(2)
if (!from) throw new Error('Give the folder holding the six published files.')
const here = dirname(fileURLToPath(import.meta.url))
const zoneOf = { TRAPPES: 'H1a', NANCY: 'H1b', MACON: 'H1c', RENNES: 'H2a', TOURS: 'H2b', AGEN: 'H2c', CARPENTRAS: 'H2d', MARIGNANE: 'H3' }
const levels = { '2c': 'tracc-2c', '27c': 'tracc-27c', '4c': 'tracc-4c' }
const days = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
const rad = Math.PI / 180

// Cold-water temperature: the mains correlation of Hendron & Burch (2007) on the year's daily means.
function mains(daily) {
  const fahrenheit = celsius => celsius * 9 / 5 + 32
  const mean = values => values.reduce((a, b) => a + b, 0) / values.length
  const monthly = days.map((length, month) => mean(daily.slice(days.slice(0, month).reduce((a, b) => a + b, 0)).slice(0, length)))
  const average = fahrenheit(mean(daily)), swing = (Math.max(...monthly) - Math.min(...monthly)) * 9 / 5
  const ratio = 0.4 + 0.01 * (average - 44), lag = 35 - (average - 44)
  return daily.map((_, index) => (average + 6 + ratio * swing / 2 * Math.sin((0.986 * (index + 1 - 15 - lag) - 90) * rad) - 32) * 5 / 9)
}

// Humidity ratio in g/kg from relative humidity, air temperature and pressure (Magnus), as for the
// typical years of today. The published specific humidity is rounded to 1 g/kg, too coarse to use.
function ratio(relative, celsius, hPa) {
  const vapour = Math.max(0, Math.min(100, relative)) / 100 * 6.1094 * Math.exp(17.625 * celsius / (celsius + 243.04))
  return 622 * vapour / (hPa - vapour)
}

// The method accepts outdoor air from -20 to 50 °C and up to 25 g/kg (Annexe III §3.1.2), on the values
// brought to sea level. A few published hours lie beyond: they are held at the limit and counted.
const hottest = 50, wettest = 25
let capped

function read(file) {
  const [header, ...lines] = readFileSync(join(from, file + '.csv'), 'utf8').trim().split(/\r?\n/)
  const names = header.split(';'), at = name => names.indexOf(name)
  const stations = {}
  for (const line of lines) {
    const cells = line.split(';')
    const number = name => Number(cells[at(name)].replace(',', '.'))
    const station = stations[cells[0]] ??= { latitude: number('LATITUDE'), longitude: number('LONGITUDE'), altitude: number('ALTITUDE'), rows: [] }
    station.rows.push({ month: number('MOIS'), day: number('JOUR'), hour: number('HEURE'), t: number('T2m'), w: ratio(number('Hur'), number('T2m'), number('Ps')),
      wind: number('FF'), sky: number('Tc'), direct: number('Rdn'), diffuse: number('Rdi') })
  }
  return stations
}

function csv({ latitude, longitude, altitude, rows }, label, water) {
  if (rows.length !== 8760) throw new Error(label + ': expected 8,760 hours, found ' + rows.length)
  rows.forEach((row, index) => {
    const start = days.slice(0, row.month - 1).reduce((a, b) => a + b, 0)
    if ((start + row.day - 1) * 24 + row.hour !== index) throw new Error(label + ': hours are not in calendar order at row ' + index)
  })
  const lines = ['h,te0 (C),we0 (g/kg),dirN (W/m2),diff (W/m2),Teciel(C),Vent(m/s),Teau(C)']
  capped = { hot: 0, humid: 0 }
  rows.forEach((row, index) => {
    const [height] = sun(latitude, longitude, index - 0.5)
    const te0 = row.t + 0.005 * altitude, we0 = row.w + 0.0025 * altitude
    if (te0 > hottest) capped.hot++
    if (we0 > wettest) capped.humid++
    // The library expects temperature and humidity brought to sea level and corrects them for the site.
    lines.push([index, Math.min(hottest, te0).toFixed(2), Math.min(wettest, we0).toFixed(3),
      (height > 0 ? Math.max(0, row.direct) : 0).toFixed(0), (height > 0 ? Math.max(0, row.diffuse) : 0).toFixed(0),
      row.sky.toFixed(1), Math.max(0, row.wind).toFixed(1), (water[Math.floor(index / 24)] + 0.005 * altitude).toFixed(1)].join(','))
  })
  return lines
}

const summary = {}
for (const [level, file] of Object.entries(levels)) {
  const typical = read(file), heat = read(file + '-vague-de-chaleur')
  for (const [name, zone] of Object.entries(zoneOf)) {
    // One cold-water curve for both years, from the typical one, so that the heatwave year differs only where its weather does.
    const water = mains(Array.from({ length: 365 }, (_, day) => typical[name].rows.slice(day * 24, day * 24 + 24).reduce((sum, row) => sum + row.t, 0) / 24))
    const year = csv(typical[name], name + ' ' + level, water), cappedYear = capped
    const summer = csv(heat[name], name + ' ' + level + ' heatwave', water), cappedSummer = capped
    const changed = summer.filter((line, row) => row > 0 && line !== year[row])
    writeFileSync(join(here, zone + '.' + level + '.csv.gz'), gzipSync(year.join('\n') + '\n', { level: 9 }))
    writeFileSync(join(here, zone + '.' + level + '.summer.csv.gz'), gzipSync([summer[0], ...changed].join('\n'), { level: 9 }))
    const mean = rows => rows.reduce((sum, row) => sum + row.t, 0) / rows.length
    const max = rows => Math.max(...rows.map(row => row.t))
    ;(summary[zone] ??= {})[level] = { meanC: +mean(typical[name].rows).toFixed(2), maxC: +max(typical[name].rows).toFixed(1),
      heatwaveMaxC: +max(heat[name].rows).toFixed(1), heatwaveHours: changed.length,
      cappedHours: { year: cappedYear, heatwave: cappedSummer } }
  }
}
writeFileSync(join(here, 'future.js'), '// Written by import-future.mjs. Do not edit.\nexport default ' + JSON.stringify(summary, null, 1) + '\n')
console.log(JSON.stringify(summary.H2b), JSON.stringify(summary.H2a))
