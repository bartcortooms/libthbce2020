/* global process, console */
// Import the open typical years into this folder in a compact form.
//   node examples/weather/import.mjs <folder holding H1a.csv, H1a_Th-D.csv, H1a.provenance.json, …> <stations.json>
// Each zone becomes <zone>.csv.gz (the typical year without its two sun columns) and <zone>.summer.csv.gz
// (only the hours where the summer-comfort year differs). examples/studio/weather.js rebuilds both
// texts byte for byte; this script refuses a year it could not rebuild.
import { readFileSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { withSun } from './sun.js'

const [from, stationsFile] = process.argv.slice(2)
if (!from || !stationsFile) throw new Error('Give the source folder and the stations file.')
const here = dirname(fileURLToPath(import.meta.url))
const stations = JSON.parse(readFileSync(stationsFile, 'utf8'))
const zones = ['H1a', 'H1b', 'H1c', 'H2a', 'H2b', 'H2c', 'H2d', 'H3']
const index = {}
for (const zone of zones) {
  const bare = text => text.split('\n').map(line => line.split(',').slice(0, 8).join(','))
  const full = readFileSync(join(from, zone + '.csv'), 'utf8'), fullSummer = readFileSync(join(from, zone + '_Th-D.csv'), 'utf8')
  const { lat, lon } = stations[zone]
  if (withSun(bare(full).join('\n'), lat, lon) !== full || withSun(bare(fullSummer).join('\n'), lat, lon) !== fullSummer)
    throw new Error(zone + ': the sun columns are not the ones this page computes.')
  const a = bare(full), b = bare(fullSummer), year = a.join('\n')
  if (a.length !== b.length || a[0] !== b[0]) throw new Error(zone + ': the two years do not line up.')
  const changed = b.filter((line, row) => row > 0 && line !== a[row])
  writeFileSync(join(here, zone + '.csv.gz'), gzipSync(year, { level: 9 }))
  writeFileSync(join(here, zone + '.summer.csv.gz'), gzipSync([b[0], ...changed].join('\n'), { level: 9 }))
  const typical = JSON.parse(readFileSync(join(from, zone + '.provenance.json'), 'utf8'))
  const heat = JSON.parse(readFileSync(join(from, zone + '_Th-D.provenance.json'), 'utf8'))
  const { station, mf_num_poste: post, alt } = stations[zone]
  // Air temperature at the station: the files carry it brought to sea level.
  const air = lines => lines.slice(1).filter(Boolean).map(line => Number(line.split(',')[1]) - 0.005 * alt)
  const mean = values => values.reduce((sum, value) => sum + value, 0) / values.length
  index[zone] = {
    station, post, latitude: lat, longitude: lon, altitude: alt,
    months: typical.monthsSelected.map(item => item.year),
    meanC: +mean(air(a)).toFixed(2), maxC: +Math.max(...air(a)).toFixed(1), heatwaveMaxC: +Math.max(...air(b)).toFixed(1),
    method: typical.method, columns: typical.columns, sources: typical.sources, attribution: typical.attribution,
    summer: { method: heat.method, window: heat.window, columns: heat.columns }
  }
}
writeFileSync(join(here, 'provenance.json'), JSON.stringify(index, null, 1) + '\n')
// What the page itself needs, as a module that both the bundler and Node load without ceremony.
const brief = Object.fromEntries(zones.map(zone => {
  const { station, post, latitude, longitude, altitude, months, attribution, summer, meanC, maxC, heatwaveMaxC } = index[zone]
  return [zone, { station, post, latitude, longitude, altitude, months, meanC, maxC, heatwaveMaxC, attribution, heatwaveFrom: summer.window.from, heatwaveHours: summer.window.hours }]
}))
writeFileSync(join(here, 'stations.js'), '// Written by import.mjs from provenance.json. Do not edit.\nexport default ' + JSON.stringify(brief, null, 1) + '\n')
console.log('Imported', zones.length, 'zones')
