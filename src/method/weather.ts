/** Browser/worker-safe weather entry point: no filesystem or network access. */
import type { AnnualWeatherData, ClimateLocation } from './core/climate/types.js';
import { ClimateZone } from './core/climate/types.js';
import { parseWeatherCSV } from './core/climate/weather-loader.js';
import { AnnualWeatherDataImpl } from './core/climate/climate-data.js';
import { meters, type Degrees } from './utils/units.js';

export type WeatherScenario = 'Th-BC' | 'Th-D';

/** Explicit project metadata; coordinates are signed degrees, altitude is metres. */
export interface WeatherLocationInput {
  readonly zone: `${ClimateZone}`;
  readonly altitude: number;
  readonly latitude: number;
  readonly longitude: number;
  readonly timeZone: number;
}

export interface BbioWeatherYear {
  readonly scenario: 'Th-BC';
  readonly data: AnnualWeatherData;
}

export interface DhWeatherYear {
  readonly scenario: 'Th-D';
  readonly data: AnnualWeatherData;
  /** The parser checked the Teau column and every hourly value. */
  readonly coldWaterTemperatureSource: 'EXPLICIT_HOURLY';
}

/** Th-C uses the Th-BC climate scenario and requires genuine hourly ECS water data. */
export interface ThCWeatherYear extends BbioWeatherYear {
  readonly coldWaterTemperatureSource: 'EXPLICIT_HOURLY';
}
export type ScenarioWeatherYear = BbioWeatherYear | DhWeatherYear;

/**
 * Load an uncorrected conventional CSV year with explicit scenario metadata.
 *
 * The existing parser validates all 8760 rows and applies its established
 * project-altitude correction exactly once. The scenario is the caller's
 * declaration: CSV contents cannot authenticate Th-BC/Th-D origin. This
 * function neither converts scenarios nor certifies a file as official.
 *
 * Send CSV text and metadata across a worker boundary and call this inside
 * the worker. The returned year has methods and is not a JSON transport type.
 */
export function loadConventionalWeatherCsv(
  content: string,
  metadata: WeatherLocationInput,
  scenario: 'Th-D'
): Promise<DhWeatherYear>;
export function loadConventionalWeatherCsv(
  content: string,
  metadata: WeatherLocationInput,
  scenario: 'Th-BC'
): Promise<BbioWeatherYear>;
export function loadConventionalWeatherCsv(
  content: string,
  metadata: WeatherLocationInput,
  scenario: WeatherScenario
): Promise<ScenarioWeatherYear>;
export async function loadConventionalWeatherCsv(
  content: string,
  metadata: WeatherLocationInput,
  scenario: WeatherScenario
): Promise<ScenarioWeatherYear> {
  if (scenario !== 'Th-BC' && scenario !== 'Th-D') {
    throw new Error(`Unsupported weather scenario: ${String(scenario)}. Use Th-BC or Th-D.`);
  }
  const location = requireWeatherLocation(content, metadata);
  if (scenario === 'Th-D') {
    const data = new AnnualWeatherDataImpl(location, parseWeatherCSV(content, 'EXPLICIT_HOURLY'));
    return { scenario, data, coldWaterTemperatureSource: 'EXPLICIT_HOURLY' };
  }
  return { scenario, data: new AnnualWeatherDataImpl(location, parseWeatherCSV(content)) };
}

/** REQ-062: actual Th-BC climate with required hourly Teau; no Bbio fallback. */
export async function loadThCWeatherCsv(content: string, metadata: WeatherLocationInput): Promise<ThCWeatherYear> {
  const location = requireWeatherLocation(content, metadata);
  return { scenario: 'Th-BC', coldWaterTemperatureSource: 'EXPLICIT_HOURLY',
    data: new AnnualWeatherDataImpl(location, parseWeatherCSV(content, 'EXPLICIT_HOURLY')) };
}

function requireWeatherLocation(content: string, metadata: WeatherLocationInput): ClimateLocation {
  if (typeof content !== 'string') {
    throw new Error('Conventional weather CSV content must be a string.');
  }
  if (metadata === null || typeof metadata !== 'object') {
    throw new Error('Weather location metadata must be provided explicitly.');
  }
  const zone = Object.values(ClimateZone).find((candidate) => candidate === metadata.zone);
  if (zone === undefined) {
    throw new Error(`Unsupported weather climate zone: ${String(metadata.zone)}.`);
  }
  for (const field of ['altitude', 'latitude', 'longitude', 'timeZone'] as const) {
    if (!Number.isFinite(metadata[field])) {
      throw new Error(`Weather location ${field} must be an explicit finite number.`);
    }
  }
  if (metadata.altitude < 0) {
    throw new Error('Weather location altitude must be >= 0 metres.');
  }
  if (metadata.latitude < -90 || metadata.latitude > 90) {
    throw new Error('Weather location latitude must be between -90 and 90 degrees.');
  }
  if (metadata.longitude < -180 || metadata.longitude > 180) {
    throw new Error('Weather location longitude must be between -180 and 180 degrees.');
  }
  const location: ClimateLocation = {
    zone,
    altitude: meters(metadata.altitude),
    // Validated geographic coordinates remain signed; degrees() wraps angles
    // to [0, 360), which would turn a western longitude into an eastern one.
    latitude: metadata.latitude as Degrees,
    longitude: metadata.longitude as Degrees,
    timeZone: metadata.timeZone,
  };
  return location;
}
