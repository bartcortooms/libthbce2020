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
import { L } from './i18n.ts'
import { fetchAhead, part } from './pieces.ts'
import { unpackTable } from './table.ts'
import type { Table } from './table.ts'
import type { Future, Rules, Zone } from './types.ts'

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
/**
 * By how many °C the page lowers the air temperature of a summer-comfort year. The method takes 0.005 °C per metre of
 * altitude off a temperature at sea level. In the official Th-D file of H1c that seems to have been left out before: its
 * temperatures are too low by just this for the station (docs/errors-in-the-text.md). The page does the same to its own
 * year of today, so that the DH closest to official results comes closer to them. By the text nothing is lowered.
 */
export const lowering = (zone: Zone, climate: Future, by: Rules) =>
  zone === 'H1c' && climate === 'now' && by === 'closest' ? 0.005 * stations[zone].altitude : 0
/** Mean and peak air temperature of a zone's years, in °C, at its station, as the page calculates with them. */
export const figuresOf = (zone: Zone, climate: Future, by: Rules) =>
  climate === 'now'
    ? { ...stations[zone], heatwaveMaxC: stations[zone].heatwaveMaxC - lowering(zone, climate, by) }
    : future[zone]?.[climate]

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

/** A year with every air temperature lower by so many °C, and the rest as it was. */
export function cooled(year: string, by: number) {
  if (!by) return year
  const [header, ...rows] = year.split('\n'),
    at = header.split(',').indexOf('te0 (C)')
  if (at < 0) throw new RangeError('This year has no air temperature')
  return [
    header,
    ...rows.map(line =>
      line
        ? line
            .split(',')
            .with(at, (Number(line.split(',')[at]) - by).toFixed(3))
            .join(',')
        : line
    )
  ].join('\n')
}

const unpack = async ({ block, ...table }: Table & { block: string }) => unpackTable(table, await gunzip(block))

/** The part of the page with a zone under a climate: today, or the three warmer ones together (build.js). */
export const partOf = (zone: Zone, climate: Future) => `weather-${zone}-${climate === 'now' ? 'now' : 'future'}`
/** Fetches the weather of a house on screen, so that its first change does not wait for it. */
export const readyWeather = (zone: Zone, climate: Future) => fetchAhead(partOf(zone, climate))
const weatherHere = () => L('la météo de ce lieu', 'the weather of this place')

interface Years {
  thBC: ClimateCsv
  thD: ClimateCsv
}
const years = new Map<string, Promise<Years>>()
/** Those that are unpacked. */
const opened = new Map<string, Years>()
const nameOfYears = (zone: Zone, climate: Future, by: Rules) =>
  zone + '.' + climate + (lowering(zone, climate, by) ? '.lowered' : '')
/** The same as `openYears`, at once, where they were asked for before. */
export const yearsNow = (zone: Zone, climate: Future, by: Rules) => opened.get(nameOfYears(zone, climate, by))
/**
 * Both raw CSV texts of a zone under a climate, as `loadClimate` takes them, for the rules that they are calculated with.
 * A lowered year has a name of its own, because the workers know a year by its name.
 */
export function openYears(zone: Zone, climate: Future, by: Rules): Promise<Years> {
  const key = zone + '.' + climate,
    less = lowering(zone, climate, by),
    name = nameOfYears(zone, climate, by)
  if (!years.has(name)) {
    const opening = (async () => {
      const packed = JSON.parse((await part(partOf(zone, climate), weatherHere)) || '{}')[key]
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
          csv: withSun(cooled(withHeatwave(year, changed), less), latitude, longitude),
          id: 'open-' + key + '-heatwave' + (less ? '-lowered' : ''),
          source: source + ' · with a heatwave' + (less ? ` · air ${less.toFixed(3)} °C lower` : '')
        }
      }
    })()
    years.set(name, opening)
    // A failure is not kept, so the next house can try again.
    opening.then(
      found => opened.set(name, found),
      () => years.delete(name)
    )
  }
  return years.get(name)!
}
