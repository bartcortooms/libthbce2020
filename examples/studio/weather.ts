// The weather bundled with the page, one set of years per climate zone.
// Today: typical years built from Météo-France station records 2000–2018. Future: the prospective
// years published by ADEME, Météo-France, CSTB and DHUP for the French reference warming levels.
// Both are open data (Licence Ouverte 2.0) and neither is the conventional RE2020 weather, which
// may not be redistributed. See examples/weather/README.md.
import type { ClimateCsv } from '../../dist/index.js'
import stations from '../weather/stations.ts'
import future from '../weather/future.ts'
import { withSun } from '../weather/sun.ts'
import { gunzip } from './bytes.ts'
import { unpackTable } from './table.ts'
import { whole } from './whole.ts'
import type { Table } from './table.ts'
import type { Future, Zone } from './types.ts'

export const zones = Object.keys(stations) as Zone[]
/** 'now' is the climate of 2000–2018; the others are warming levels for France since pre-industrial times. */
export const climates: Future[] = ['now', '2c', '27c', '4c']

// Where each zone's reference station stands. The house is declared at the station so that the
// weather, the sun and the regulatory modulations describe one place.
const places: Record<Zone, [department: string, postalCode: string]> = {
  H1a: ['78', '78190'],
  H1b: ['54', '54270'],
  H1c: ['71', '71000'],
  H2a: ['35', '35136'],
  H2b: ['37', '37210'],
  H2c: ['47', '47000'],
  H2d: ['84', '84200'],
  H3: ['13', '13700']
}
const cities: Record<Zone, string> = {
  H1a: 'Trappes',
  H1b: 'Nancy',
  H1c: 'Mâcon',
  H2a: 'Rennes',
  H2b: 'Tours',
  H2c: 'Agen',
  H2d: 'Carpentras',
  H3: 'Marseille'
}

export const cityOf = (zone: Zone) => cities[zone]
export const stationOf = (zone: Zone) => stations[zone]
/** Mean and peak air temperature of a zone's years, in °C, as read from the files themselves. */
export const figuresOf = (zone: Zone, climate: Future = 'now') =>
  climate === 'now' ? stations[zone] : future[zone]?.[climate]

/** The site of a zone's reference station, as a house declares it. */
export function siteOfZone(zone: Zone) {
  const station = stations[zone]
  if (!station) throw new RangeError('Unknown climate zone ' + zone)
  const [department, postalCode] = places[zone]
  return {
    climateZone: zone,
    altitude: station.altitude,
    latitude: station.latitude,
    longitude: station.longitude,
    timeZone: 1,
    department,
    postalCode
  }
}

/** The summer-comfort year: the typical year with the hours of its heatwave put in. */
export function withHeatwave(year: string, changedRows: string) {
  const changed = new Map<string, string>()
  for (const line of changedRows.split('\n').slice(1)) if (line) changed.set(line.slice(0, line.indexOf(',')), line)
  return year
    .split('\n')
    .map((line, row) => (row === 0 ? line : (changed.get(line.slice(0, line.indexOf(','))) ?? line)))
    .join('\n')
}

const unpack = async ({ block, ...table }: Table & { block: string }) => unpackTable(table, await gunzip(block))

interface Years {
  thBC: ClimateCsv
  thD: ClimateCsv
}
const years = new Map<string, Promise<Years>>()
/** Both raw CSV texts of a zone under a climate, as `loadClimate` takes them. */
export function openYears(zone: Zone, climate: Future = 'now'): Promise<Years> {
  const key = zone + '.' + climate
  if (!years.has(key)) {
    const opening = (async () => {
      await whole()
      const packed = JSON.parse(document.getElementById('open-weather')!.textContent)[key]
      if (!packed) throw new RangeError('No bundled weather for ' + key)
      const { station, latitude, longitude } = stations[zone]
      const [year, changed] = await Promise.all([unpack(packed.year), unpack(packed.summer)])
      const source =
        climate === 'now'
          ? 'Open typical year · Météo-France station ' + station + ' 2000–2018'
          : 'Prospective year, France at +' +
            { '2c': '2', '27c': '2.7', '4c': '4' }[climate] +
            ' °C · ADEME, Météo-France, CSTB, DHUP · ' +
            station
      return {
        thBC: { csv: withSun(year, latitude, longitude), id: 'open-' + key + '-typical', source },
        thD: {
          csv: withSun(withHeatwave(year, changed), latitude, longitude),
          id: 'open-' + key + '-heatwave',
          source: source + ' · with a heatwave'
        }
      }
    })()
    years.set(key, opening)
    // A failure is not kept, so the next house can try again.
    opening.catch(() => years.delete(key))
  }
  return years.get(key)!
}
