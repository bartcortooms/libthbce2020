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
