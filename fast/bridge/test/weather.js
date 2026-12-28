// The open years of the eight climate zones, which the repository has under examples/weather.
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import stations from '../../../examples/weather/stations.ts'
import { withSun } from '../../../examples/weather/sun.ts'
const folder = new URL('../../../examples/weather/', import.meta.url)

export function yearOf(zone) {
  const { latitude, longitude, station } = stations[zone]
  return { csv: withSun(gunzipSync(readFileSync(new URL(zone + '.csv.gz', folder))).toString(), latitude, longitude), id: 'open-' + zone, source: 'Open typical year of ' + station, bbioOnly: true }
}

/** The year for the DH: the same with the 902 hours of the heatwave of 2003 in it. */
export function summerOf(zone) {
  const { latitude, longitude, station } = stations[zone]
  const [year, wave] = ['', '.summer'].map(part => gunzipSync(readFileSync(new URL(zone + part + '.csv.gz', folder))).toString().trimEnd().split('\n'))
  const hot = new Map(wave.slice(1).map(row => [row.slice(0, row.indexOf(',')), row]))
  const csv = [year[0], ...year.slice(1).map(row => hot.get(row.slice(0, row.indexOf(','))) ?? row)].join('\n') + '\n'
  return { csv: withSun(csv, latitude, longitude), id: 'open-summer-' + zone, source: 'Open summer year of ' + station }
}
