import { HOURS_PER_YEAR } from './method/core/calendar/conventional-calendar.js'
import { AnnualWeatherDataImpl } from './method/core/climate/climate-data.js'
import { deriveIlluminance } from './method/core/climate/illuminance-derivation.js'
import { ClimateZone, type AnnualWeatherData, type WeatherData } from './method/core/climate/types.js'
import { weatherSolarAzimuthRadians, weatherSolarElevationRadians } from './method/core/climate/weather-solar-angles.js'
import { celsius, type Degrees, kilogramsPerKilogram, meters, metersPerSecond, wattsPerSquareMeter } from './method/utils/units.js'
import { loadConventionalWeatherCsv, loadThCWeatherCsv, type WeatherLocationInput, type WeatherScenario } from './method/weather.js'
import type { ResidentialEvaluationWeather } from './method/authoring/residential-evaluation-types.js'

export type ClimateLocation = WeatherLocationInput
export type ClimateScenario = WeatherScenario

export interface ClimateSource {
  readonly id: string
  readonly source: string
}

/** Information retained in a study and its JSON report. */
export interface PreparedClimateSource extends ClimateSource {
  /** SHA-256 of the UTF-8 CSV text before parsing. Omitted for teaching years and when Web Crypto is unavailable. */
  readonly csvSha256?: string
}

export interface ClimateCsv extends ClimateSource {
  /** Raw conventional CSV text before any site correction. */
  readonly csv: string
}

type ThBCCsv = ClimateCsv & { readonly bbioOnly?: boolean }

export type ClimateInput = { readonly location: ClimateLocation } & (
  | { readonly thBC: ThBCCsv, readonly thD?: ClimateCsv }
  | { readonly thBC?: ThBCCsv, readonly thD: ClimateCsv }
)

/** Site-corrected observation. Hour is the zero-based UTC row, not a local clock hour. */
export interface ClimateHour {
  readonly hour: number
  readonly month: number
  readonly dayOfYear: number
  readonly outdoorC: number
  readonly skyC: number
  readonly coldWaterC?: number
  readonly directNormalWm2: number
  readonly diffuseHorizontalWm2: number
  readonly solarElevationRad: number
  /** Clockwise from south, negative towards the east. */
  readonly solarAzimuthRad: number
  readonly humidityKgPerKg: number
  readonly windMs: number
  readonly directNormalLux: number
  readonly diffuseHorizontalLux: number
  /** Raw station Hr0 when supplied, without a site correction. */
  readonly relativeHumidityPct?: number
  readonly windDirectionDeg?: number
}

export interface Climate {
  readonly kind: 'provided' | 'synthetic'
  readonly location: ClimateLocation
  readonly sources: { readonly thBC?: PreparedClimateSource, readonly thD?: PreparedClimateSource }
  /** These flags describe the weather alone, independently of building and equipment support. */
  readonly available: { readonly bbio: boolean, readonly thc: boolean, readonly dh: boolean }
  readonly hour: (scenario: ClimateScenario, hour: number) => ClimateHour
}

const prepared = new WeakMap<Climate, ResidentialEvaluationWeather>()

/** @internal Keep the actual years out of the public object and its JSON representation. */
export function weatherFor(climate: Climate): ResidentialEvaluationWeather {
  const values = prepared.get(climate)
  if (values === undefined) throw new TypeError('Expected a climate from loadClimate or teachingClimate')
  return values
}

function captureLocation(input: ClimateLocation): ClimateLocation {
  if (!input || typeof input !== 'object') throw new TypeError('Supply a climate location')
  const { zone, latitude, longitude, altitude, timeZone } = input
  if (!Object.values(ClimateZone).some(value => value === zone)) throw new RangeError('Unknown climate zone ' + zone)
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) throw new RangeError('Invalid climate latitude in degrees')
  if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) throw new RangeError('Invalid climate longitude in degrees')
  if (!Number.isFinite(altitude) || altitude < 0) throw new RangeError('Invalid climate altitude in metres')
  if (!Number.isFinite(timeZone)) throw new RangeError('Supply an explicit timeZone offset in hours')
  return Object.freeze({ zone, latitude, longitude, altitude, timeZone })
}

/** Compare the whole declared site before using corrected weather in a study. */
export function assertClimateLocation(climate: Climate, location: ClimateLocation): void {
  weatherFor(climate)
  const expected = captureLocation(location)
  for (const key of ['zone', 'latitude', 'longitude', 'altitude', 'timeZone'] as const) {
    if (climate.location[key] !== expected[key]) {
      throw new RangeError(`Climate ${key} ${climate.location[key]} differs from the building's ${expected[key]}`)
    }
  }
}

function inspectHour(row: WeatherData): ClimateHour {
  if (row.directNormalIlluminance === undefined || row.diffuseHorizontalIlluminance === undefined) {
    throw new Error('Missing prepared illuminance at hour ' + row.hour)
  }
  return Object.freeze({
    hour: row.hour, month: row.month, dayOfYear: row.dayOfYear,
    outdoorC: row.temperature, skyC: row.skyTemperature,
    ...(row.coldWaterTemperature === undefined ? {} : { coldWaterC: row.coldWaterTemperature }),
    directNormalWm2: row.directNormalRadiation, diffuseHorizontalWm2: row.diffuseHorizontalRadiation,
    solarElevationRad: row.solarElevation, solarAzimuthRad: row.solarAzimuth,
    humidityKgPerKg: row.humidityRatio, windMs: row.windSpeed,
    directNormalLux: row.directNormalIlluminance, diffuseHorizontalLux: row.diffuseHorizontalIlluminance,
    ...(row.relativeHumidity === undefined ? {} : { relativeHumidityPct: row.relativeHumidity }),
    ...(row.windDirection === undefined ? {} : { windDirectionDeg: row.windDirection })
  })
}

function assemble(kind: Climate['kind'], location: ClimateLocation, weather: ResidentialEvaluationWeather): Climate {
  // A single Th-BC data object serves both Bbio and final energy. Freeze it just once.
  const { bbio, thc, dh } = weather
  for (const year of [bbio, dh]) {
    if (year === undefined) continue
    for (const row of year.data.data) Object.freeze(row)
    Object.freeze(year.data.data)
    Object.freeze(year.data.location)
    Object.freeze(year.data)
    Object.freeze(year.provenance)
    Object.freeze(year)
  }
  if (thc !== undefined) Object.freeze(thc)

  const climate: Climate = Object.freeze({
    kind, location,
    sources: Object.freeze({
      ...(bbio === undefined ? {} : { thBC: bbio.provenance }),
      ...(dh === undefined ? {} : { thD: dh.provenance })
    }),
    available: Object.freeze({ bbio: bbio !== undefined, thc: thc !== undefined, dh: dh !== undefined }),
    hour(scenario: ClimateScenario, hour: number) {
      if (!Number.isInteger(hour) || hour < 0 || hour >= HOURS_PER_YEAR) {
        throw new RangeError('Climate hour must be an integer in [0, 8759]')
      }
      const year = scenario === 'Th-BC' ? bbio : scenario === 'Th-D' ? dh : undefined
      if (year === undefined) throw new RangeError('Unavailable weather scenario ' + scenario)
      return inspectHour(year.data.getHour(hour))
    }
  })
  prepared.set(climate, Object.freeze(weather))
  return climate
}

function captureCsv(input: ClimateCsv, scenario: ClimateScenario) {
  if (!input || typeof input !== 'object') throw new TypeError('Supply CSV text and provenance for ' + scenario)
  const { csv, source, id } = input
  if (typeof csv !== 'string') throw new TypeError('Supply CSV text for ' + scenario)
  if (typeof source !== 'string' || source.trim() === '' || typeof id !== 'string' || id.trim() === '') {
    throw new TypeError('Supply a nonempty source and id for ' + scenario)
  }
  return { csv, provenance: { source, id } }
}

// Different archives can use the same filename for different weather years.
// Capture both input records before the first await. Preserve only metadata in the report.
async function identify(input: ReturnType<typeof captureCsv>): Promise<PreparedClimateSource> {
  const subtle = globalThis.crypto?.subtle
  if (subtle === undefined) return input.provenance
  const hash = await subtle.digest('SHA-256', new TextEncoder().encode(input.csv))
  const csvSha256 = Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('')
  return { ...input.provenance, csvSha256 }
}

/**
 * Prepare raw CSVs once. No Th-D year is inferred from Th-BC, or vice versa.
 * Use thBC.bbioOnly for a Bbio-only file without hourly cold-water temperatures.
 */
export async function loadClimate(input: ClimateInput): Promise<Climate> {
  const location = captureLocation(input?.location)
  const { thBC, thD } = input
  if (thBC === undefined && thD === undefined) throw new TypeError('Supply thBC or thD weather')
  const bc = thBC === undefined ? undefined : captureCsv(thBC, 'Th-BC')
  const d = thD === undefined ? undefined : captureCsv(thD, 'Th-D')
  const bbioOnly = thBC?.bbioOnly
  if (bbioOnly !== undefined && typeof bbioOnly !== 'boolean') throw new TypeError('thBC.bbioOnly must be boolean')

  const weather: ResidentialEvaluationWeather = {}
  if (bc !== undefined) {
    const provenance = await identify(bc)
    if (bbioOnly === true) {
      weather.bbio = { ...await loadConventionalWeatherCsv(bc.csv, location, 'Th-BC'), provenance }
    } else {
      const loaded = await loadThCWeatherCsv(bc.csv, location)
      weather.thc = { ...loaded, provenance }
      weather.bbio = { scenario: 'Th-BC', data: loaded.data, provenance }
    }
  }
  if (d !== undefined) {
    weather.dh = { ...await loadConventionalWeatherCsv(d.csv, location, 'Th-D'), provenance: await identify(d) }
  }
  return assemble('provided', location, weather)
}

// 🔧 Invented mid-hour forcing for classroom experiments. The simplified solar
// orbit and sinusoidal amplitudes describe no station and have no regulatory role.
function teachingYear(site: ClimateLocation, scenario: ClimateScenario): AnnualWeatherData {
  const radians = Math.PI / 180
  const latitude = site.latitude * radians
  const months = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
  const rows: WeatherData[] = []
  for (const [month, length] of months.entries()) {
    for (let dayOfMonth = 1; dayOfMonth <= length; dayOfMonth++) {
      const dayOfYear = rows.length / 24 + 1
      const season = (1 + Math.cos(2 * Math.PI * (dayOfYear - 201) / 365)) / 2
      const declination = 23.44 * radians * Math.sin(2 * Math.PI * (dayOfYear - 81) / 365)
      const wave = scenario === 'Th-D' ? 7 * Math.exp(-(((dayOfYear - 205) / 6) ** 2)) : 0

      for (let utc = 0; utc < 24; utc++) {
        const hour = rows.length
        const localSun = utc + 0.5 + site.longitude / 15
        const angle = (localSun - 12) * 15 * radians
        const west = Math.cos(declination) * Math.sin(angle)
        const south = Math.sin(latitude) * Math.cos(declination) * Math.cos(angle) - Math.cos(latitude) * Math.sin(declination)
        const up = Math.sin(latitude) * Math.sin(declination) + Math.cos(latitude) * Math.cos(declination) * Math.cos(angle)
        const elevation = Math.atan2(Math.max(0, up), Math.hypot(west, south))
        const sun = Math.sin(elevation)
        const front = Math.sin(2 * Math.PI * hour / (24 * 5))
        const beam = (720 + 120 * front) * Math.sqrt(sun)
        const diffuse = (135 - 35 * front) * sun
        const air = 2 + 23 * season + 1.25 * front + wave +
          (3.5 + 2 * season) * Math.cos((localSun - 15) * 15 * radians)
        rows.push({
          hour, month: month + 1, dayOfMonth, dayOfYear, dayOfWeek: 1 + (dayOfYear - 1) % 7,
          temperature: celsius(air), skyTemperature: celsius(air - 9 - front),
          coldWaterTemperature: celsius(13 + 4 * Math.cos(2 * Math.PI * (dayOfYear - 240) / 365)),
          solarElevation: weatherSolarElevationRadians(elevation, 'teaching year'),
          solarAzimuth: weatherSolarAzimuthRadians(Math.atan2(west, south), 'teaching year'),
          directNormalRadiation: wattsPerSquareMeter(beam), diffuseHorizontalRadiation: wattsPerSquareMeter(diffuse),
          ...deriveIlluminance(beam, diffuse, elevation / radians),
          humidityRatio: kilogramsPerKilogram((2.9 + 7.3 * season + 0.25 * front) / 1000),
          windSpeed: metersPerSecond(2.7 + 1.4 * front + 0.5 * Math.cos(angle))
        })
      }
    }
  }
  // Coordinates use signed degrees. Wrapping a negative longitude to 0…360
  // would break site identity. The generic constructor corrects altitude once.
  return new AnnualWeatherDataImpl({
    zone: site.zone as ClimateZone, altitude: meters(site.altitude), latitude: site.latitude as Degrees,
    longitude: site.longitude as Degrees, timeZone: site.timeZone
  }, rows)
}

/** A deterministic, intentionally synthetic year pair for teaching only. */
export function teachingClimate(location: ClimateLocation): Climate {
  const site = captureLocation(location)
  const provenance = (scenario: ClimateScenario) => ({
    source: 'Synthetic teaching climate, no station measurements',
    id: ['teaching-v1', scenario, site.zone, site.latitude, site.longitude, site.altitude, site.timeZone].join(':')
  })
  const bc = { scenario: 'Th-BC', data: teachingYear(site, 'Th-BC'), provenance: provenance('Th-BC') } as const
  return assemble('synthetic', site, {
    bbio: bc,
    thc: { ...bc, coldWaterTemperatureSource: 'EXPLICIT_HOURLY' },
    dh: { scenario: 'Th-D', data: teachingYear(site, 'Th-D'), provenance: provenance('Th-D'),
      coldWaterTemperatureSource: 'EXPLICIT_HOURLY' }
  })
}
