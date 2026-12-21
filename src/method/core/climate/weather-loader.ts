/**
 * Weather data file loader for Th-BCE 2020
 * Handles various weather file formats
 */

import { WeatherData, ClimateLocation, ClimateZone } from './types.js';
import { AnnualWeatherDataImpl } from './climate-data.js';
import { logger } from '../../utils/logger.js';
import { deriveIlluminance } from './illuminance-derivation.js';
import {
  sourceWe0,
  sourceWe0ToHumidityRatio,
  SourceWe0HumidityRatio,
} from './weather-humidity.js';
import {
  RawConventionalWeatherHour,
  sourceTe0,
  validatedConventionalWeatherHour,
} from './weather-source-boundary.js';
import {
  celsius,
  wattsPerSquareMeter,
  kilogramsPerKilogram,
  percent,
  metersPerSecond,
  degrees,
} from '../../utils/units.js';
import {
  weatherSolarAzimuthRadians,
  weatherSolarElevationRadians,
} from './weather-solar-angles.js';

/**
 * Weather file formats supported
 */
export enum WeatherFileFormat {
  CSV = 'csv',
  JSON = 'json',
  EPW = 'epw', // EnergyPlus Weather format
}

type WeatherColumn =
  | 'hour'
  | 'temperature'
  | 'skyTemperature'
  | 'coldWaterTemp'
  | 'directRadiation'
  | 'diffuseRadiation'
  | 'solarElevation'
  | 'solarAzimuth'
  | 'sourceWe0'
  | 'relativeHumidity'
  | 'windSpeed'
  | 'windDirection'
  | 'directIlluminance'
  | 'diffuseIlluminance';

type WeatherColumnMap = Record<WeatherColumn, number>;

interface ParsedWeatherHeader {
  readonly original: string;
  readonly name: string;
  readonly unit: string | undefined;
}

/**
 * @source 🔧 Engineering normalized-header alias contract for the fourteen WeatherColumn fields; unitless strings, not a prescribed regulatory vocabulary.
 * Annexe III §3.1.2 Table 1 supplies field meanings (A874–924; J4865–4881), not every English/French alias.
 * we0 remains the explicit g/kg-dry-air source carrier; ambiguous humidityratio, duplicate mappings and incompatible units stay rejected.
 */
const COLUMN_ALIASES: Readonly<Record<WeatherColumn, readonly string[]>> = {
  hour: ['h', 'htsmd', 'hourofyear'],
  temperature: ['te0', 'temperatureexterieuredairsecauniveaudelamer'],
  skyTemperature: ['teciel', 'skytemperature', 'temperatureduciel'],
  coldWaterTemp: ['teau', 'teau0', 'coldwatertemperature'],
  directRadiation: [
    'dirn',
    'idn',
    'rdirn',
    'directnormalradiation',
    'directnormalirradiance',
  ],
  diffuseRadiation: [
    'diff',
    'idi',
    'rdiff',
    'diffusehorizontalradiation',
    'diffusehorizontalirradiance',
  ],
  solarElevation: ['gamma', 'solarelevation', 'hauteurangulairedusoleil'],
  solarAzimuth: ['psi', 'solarazimuth', 'orientationdusoleil'],
  sourceWe0: ['we0'],
  relativeHumidity: ['hr0', 'hr', 'relativehumidity', 'humiditerelative'],
  windSpeed: ['vent', 'windspeed', 'vitesseduvent'],
  windDirection: ['dirvent', 'winddirection', 'directionduvent'],
  directIlluminance: [
    'edn',
    'directnormalilluminance',
    'eclairementdirectnormal',
  ],
  diffuseIlluminance: [
    'edi',
    'diffusehorizontalilluminance',
    'eclairementdiffushorizontal',
  ],
};

/**
 * @source 🔧 Engineering minimum CSV intake set: nine fields for this Bbio parser, informed by Annexe III §3.1.2 Table 1 (A874–924).
 * Unitless field keys; this is not the complete regulatory climate nomenclature or an ECS/DH sufficiency claim.
 * Explicit-hourly Teau requirements and §3.1.3.5 illuminance derivation remain separate; absent Teau is unavailable, never a fabricated temperature.
 */
const REQUIRED_BBIO_COLUMNS: readonly WeatherColumn[] = [
  'hour',
  'temperature',
  'skyTemperature',
  'directRadiation',
  'diffuseRadiation',
  'solarElevation',
  'solarAzimuth',
  'sourceWe0',
  'windSpeed',
];

/**
 * @source 🔧 Engineering diagnostic labels for the fourteen parser fields; unitless display strings.
 * Annexe III §3.1.2 Table 1 names the physical quantities (A874–924; J4865–4881), but these selected spellings are not a normative interchange schema.
 * Labels supply neither units, numeric values nor missing columns.
 */
const COLUMN_LABELS: Readonly<Record<WeatherColumn, string>> = {
  hour: 'h',
  temperature: 'Te0',
  skyTemperature: 'Teciel',
  coldWaterTemp: 'Teau',
  directRadiation: 'IDn',
  diffuseRadiation: 'Idi',
  solarElevation: 'Gamma',
  solarAzimuth: 'Psi',
  sourceWe0: 'we0',
  relativeHumidity: 'Hr0',
  windSpeed: 'Vent',
  windDirection: 'DirVent',
  directIlluminance: 'EDn',
  diffuseIlluminance: 'Edi',
};

/**
 * Units accepted by this file carrier. Unitless canonical names inherit the
 * source-defined/distributed unit. Explicit annotations must match exactly;
 * no numeric unit conversion is guessed here.
 *
 * Teciel(C) and degree-valued Gamma/Psi are the licensed CSV carrier
 * spellings. REQ-034 validates their source ranges and converts them exactly
 * once to the §3.1.2 radian carriers. AMB-027 separately owns only the
 * degree-valued Gamma input to the §3.1.3.5 luminous-efficacy polynomial.
 */
/**
 * @source 🔧 Engineering accepted unit spellings for this CSV carrier, anchored to Annexe III §3.1.2 Table 1 (A874–924; J4865–4881).
 * Raw carriers use hours, °C, W/m², g/kg dry air, percent, m/s, degrees and lux; accepted strings are parser representation, not printed source constants.
 * CSV Gamma/Psi degrees convert once to REQ-034 radian carriers; AMB-027 separately owns the illuminance-polynomial unit. Teciel Celsius intake is distinct from Kelvin outputs.
 */
const COLUMN_UNITS: Readonly<Record<WeatherColumn, readonly string[]>> = {
  hour: ['h'],
  temperature: ['c', 'degc'],
  skyTemperature: ['c', 'degc'],
  coldWaterTemp: ['c', 'degc'],
  directRadiation: ['w/m2', 'wm-2'],
  diffuseRadiation: ['w/m2', 'wm-2'],
  solarElevation: ['deg', 'degree', 'degrees'],
  solarAzimuth: ['deg', 'degree', 'degrees'],
  sourceWe0: ['g/kg', 'g/kgas', 'gkg-1'],
  relativeHumidity: ['%', 'percent'],
  windSpeed: ['m/s', 'ms-1'],
  windDirection: ['deg', 'degree', 'degrees'],
  directIlluminance: ['lux', 'lx'],
  diffuseIlluminance: ['lux', 'lx'],
};

/**
 * Parse weather data from CSV format
 * Expected columns match the regulatory format
 */
export function parseWeatherCSV(
  csvContent: string,
  requiredColdWaterTemperatureSource?: 'EXPLICIT_HOURLY'
): RawConventionalWeatherHour[] {
  const lines = csvContent.trim().split(/\r?\n/);
  if (lines.length !== 8761) {
    throw new Error(`Weather CSV must contain one header and 8760 hourly rows, got ${lines.length}`);
  }

  const headers = lines[0].split(',').map((h) => h.trim());

  // Map headers to expected fields
  const columnMap = createColumnMap(headers);
  if (requiredColdWaterTemperatureSource === 'EXPLICIT_HOURLY' && columnMap.coldWaterTemp < 0) {
    throw new Error(
      'This weather consumer requires an explicit hourly Teau column; Bbio may leave it unavailable.'
    );
  }

  const data: RawConventionalWeatherHour[] = [];

  for (let i = 1; i <= 8760; i++) {
    if (i >= lines.length) {
      throw new Error(`Missing data: expected 8760 hours, found ${lines.length - 1}`);
    }

    const values = lines[i].split(',').map((v) => v.trim());

    // Parse required fields
    const hour = i - 1; // 0-based hour
    const dayOfYear = Math.floor(hour / 24) + 1;
    const month = getMonthFromDayOfYear(dayOfYear);
    const dayOfMonth = getDayOfMonth(dayOfYear);
    const dayOfWeek = ((dayOfYear - 1) % 7) + 1;

    const sourceHour = parseRequiredInteger(values, columnMap.hour, 'h', hour);
    if (sourceHour !== hour) {
      throw new Error(
        `Invalid weather field 'h' at row ${i}: expected source hour ${hour}, got ${sourceHour}`
      );
    }

    const rawTemperature = parseRequiredNumber(values, columnMap.temperature, 'Te0', hour);
    const temperature = sourceTe0(rawTemperature, `at hour ${hour}`);
    const sourceHumidity = parseRequiredNumber(values, columnMap.sourceWe0, 'we0', hour);
    let humidityRatio: SourceWe0HumidityRatio;
    try {
      // Annexe III §3.1.2: conventional-weather we0 is g/kg. Convert once at
      // the source boundary; §3.1.3.4 applies the altitude limb downstream.
      humidityRatio = sourceWe0ToHumidityRatio(sourceWe0(sourceHumidity));
    } catch (error) {
      throw new Error(`Invalid weather field 'we0' at hour ${hour}: ${errorMessage(error)}`, { cause: error });
    }

    const directRadiation = parseSourceRange(
      values,
      columnMap.directRadiation,
      'IDn',
      hour,
      0,
      1370
    );
    const diffuseRadiation = parseSourceRange(
      values,
      columnMap.diffuseRadiation,
      'Idi',
      hour,
      0,
      1370
    );
    const gammaDegrees = parseSourceRange(
      values,
      columnMap.solarElevation,
      'Gamma',
      hour,
      0,
      90
    );
    const psiDegrees = parseSourceRange(
      values,
      columnMap.solarAzimuth,
      'Psi',
      hour,
      -180,
      180
    );
    const windSpeed = parseSourceRange(
      values,
      columnMap.windSpeed,
      'Vent',
      hour,
      0,
      Number.POSITIVE_INFINITY
    );
    const skyTemperature = parseCelsiusField(
      values,
      columnMap.skyTemperature,
      'Teciel',
      hour
    );
    const relativeHumidity =
      columnMap.relativeHumidity >= 0
        ? percent(
            parseSourceRange(
              values,
              columnMap.relativeHumidity,
              'Hr0',
              hour,
              0,
              100
            )
          )
        : undefined;
    const coldWaterTemperature =
      columnMap.coldWaterTemp >= 0
        ? parseCelsiusField(values, columnMap.coldWaterTemp, 'Teau', hour)
        : undefined;
    const windDirection =
      columnMap.windDirection >= 0
        ? degrees(parseRequiredNumber(values, columnMap.windDirection, 'DirVent', hour))
        : undefined;

    const weatherHour = validatedConventionalWeatherHour({
      hour,
      dayOfWeek,
      dayOfMonth,
      month,
      dayOfYear,

      temperature,
      skyTemperature,
      ...(coldWaterTemperature === undefined ? {} : { coldWaterTemperature }),

      directNormalRadiation: wattsPerSquareMeter(directRadiation),
      diffuseHorizontalRadiation: wattsPerSquareMeter(diffuseRadiation),

      solarElevation: weatherSolarElevationRadians(
        (gammaDegrees * Math.PI) / 180,
        `at source hour ${hour}`
      ),
      solarAzimuth: weatherSolarAzimuthRadians(
        (psiDegrees * Math.PI) / 180,
        `at source hour ${hour}`
      ),

      humidityRatio,
      ...(relativeHumidity === undefined ? {} : { relativeHumidity }),

      windSpeed: metersPerSecond(windSpeed),
      ...(windDirection === undefined ? {} : { windDirection }),
    });

    // Natural illuminance (EDn/Edi): use file columns when present; otherwise
    // DERIVE per Annexe III §3.1.3.5 — the distributed RE2020 weather files
    // carry only irradiance, and the climate sheet defines the conversion
    // (polynomial beam efficacy in sun elevation; stepped diffuse efficacy).
    if (columnMap.directIlluminance >= 0) {
      weatherHour.directNormalIlluminance = parseSourceRange(
        values,
        columnMap.directIlluminance,
        'EDn',
        hour,
        0,
        Number.POSITIVE_INFINITY
      );
    }
    if (columnMap.diffuseIlluminance >= 0) {
      weatherHour.diffuseHorizontalIlluminance = parseSourceRange(
        values,
        columnMap.diffuseIlluminance,
        'Edi',
        hour,
        0,
        Number.POSITIVE_INFINITY
      );
    }
    if (columnMap.directIlluminance < 0 || columnMap.diffuseIlluminance < 0) {
      const derived = deriveIlluminance(directRadiation, diffuseRadiation, gammaDegrees);
      if (columnMap.directIlluminance < 0) {
        weatherHour.directNormalIlluminance = derived.directNormalIlluminance;
      }
      if (columnMap.diffuseIlluminance < 0) {
        weatherHour.diffuseHorizontalIlluminance = derived.diffuseHorizontalIlluminance;
      }
    }

    data.push(weatherHour);
  }

  return data;
}

/**
 * Create column mapping from headers
 */
function createColumnMap(headers: string[]): WeatherColumnMap {
  const map: WeatherColumnMap = {
    hour: -1,
    temperature: -1,
    skyTemperature: -1,
    coldWaterTemp: -1,
    directRadiation: -1,
    diffuseRadiation: -1,
    solarElevation: -1,
    solarAzimuth: -1,
    sourceWe0: -1,
    relativeHumidity: -1,
    windSpeed: -1,
    windDirection: -1,
    directIlluminance: -1,
    diffuseIlluminance: -1,
  };

  const aliasOwners = new Map<string, WeatherColumn[]>();
  for (const [field, aliases] of Object.entries(COLUMN_ALIASES) as [
    WeatherColumn,
    readonly string[],
  ][]) {
    for (const alias of aliases) {
      const owners = aliasOwners.get(alias) ?? [];
      owners.push(field);
      aliasOwners.set(alias, owners);
    }
  }

  headers.forEach((header, index) => {
    const parsed = parseWeatherHeader(header);
    const normalized = normalizeHeaderName(parsed.name);
    if (normalized === 'humidityratio') {
      throw new Error(
        `Unsupported weather header '${header}': humidity-ratio units are ambiguous; use conventional we0 (g/kg).`
      );
    }

    const owners = aliasOwners.get(normalized) ?? [];
    if (owners.length > 1) {
      throw new Error(
        `Ambiguous weather header '${header}' maps to multiple fields: ${owners.join(', ')}`
      );
    }
    if (owners.length === 0) {
      return;
    }

    const field = owners[0];
    validateHeaderUnit(parsed, field);
    if (map[field] >= 0) {
      throw new Error(
        `Duplicate weather mapping for '${field}': headers '${headers[map[field]]}' and '${header}'`
      );
    }
    map[field] = index;
  });

  for (const field of REQUIRED_BBIO_COLUMNS) {
    if (map[field] < 0) {
      throw new Error(
        `Required Bbio weather field '${field}' not found. ` +
          `Accepted aliases: ${COLUMN_ALIASES[field].join(', ')}`
      );
    }
  }

  // Illuminance (EDn/Edi): the distributed RE2020 files carry no such
  // columns — the parser derives them per Annexe III §3.1.3.5. Log which
  // path applies so a header mismatch stays diagnosable.
  if (map.directIlluminance < 0 || map.diffuseIlluminance < 0) {
    logger.info(
      'Weather CSV: no natural-illuminance columns mapped ' +
        `(EDn ${map.directIlluminance >= 0 ? 'found' : 'absent'}, ` +
        `Edi ${map.diffuseIlluminance >= 0 ? 'found' : 'absent'}); ` +
        'deriving EDn/Edi from irradiance per Annexe III §3.1.3.5. ' +
        `Headers seen: [${headers.join(' | ')}].`
    );
  }

  return map;
}

function parseWeatherHeader(header: string): ParsedWeatherHeader {
  const original = header.trim();
  const unitMatch = original.match(/^(.*?)\s*\(([^()]*)\)\s*$/);
  if (!unitMatch) {
    return { original, name: original, unit: undefined };
  }
  return {
    original,
    name: unitMatch[1].trim(),
    unit: normalizeUnit(unitMatch[2]),
  };
}

function normalizeHeaderName(header: string): string {
  return header
    .toLowerCase()
    .trim()
    .replace(/γ/g, 'gamma')
    .replace(/ψ/g, 'psi')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

function normalizeUnit(unit: string): string {
  return unit
    .toLowerCase()
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/°/g, 'deg')
    .replace(/²/g, '2')
    .replace(/\^/g, '')
    .replace(/[·.]/g, '')
    .replace(/\s+/g, '');
}

function validateHeaderUnit(header: ParsedWeatherHeader, field: WeatherColumn): void {
  if (header.unit === undefined) {
    return;
  }
  // The distributed files spell the degree-valued CSV carriers as
  // `Gamma ()` / `Psi ()`. The empty annotation is accepted only for those
  // exact canonical fields; REQ-034 range validation and radian conversion
  // occur below at the parsed-hour boundary.
  if (header.unit === '' && (field === 'solarElevation' || field === 'solarAzimuth')) {
    return;
  }
  const accepted = COLUMN_UNITS[field];
  if (!accepted.includes(header.unit)) {
    throw new Error(
      `Incompatible weather unit '${header.unit || '(empty)'}' for field ` +
        `'${COLUMN_LABELS[field]}' in header '${header.original}'. ` +
        `Accepted explicit units: ${accepted.join(', ')}`
    );
  }
}

function parseRequiredNumber(
  values: string[],
  column: number,
  field: string,
  hour: number
): number {
  const raw = values[column];
  if (raw === undefined || raw === '') {
    throw new Error(`Missing weather field '${field}' at hour ${hour}`);
  }

  const value = Number(raw);
  if (!Number.isFinite(value)) {
    throw new Error(`Invalid weather field '${field}' at hour ${hour}: '${raw}' is not finite`);
  }
  return value;
}

function parseRequiredInteger(
  values: string[],
  column: number,
  field: string,
  hour: number
): number {
  const value = parseRequiredNumber(values, column, field, hour);
  if (!Number.isInteger(value)) {
    throw new Error(`Invalid weather field '${field}' at hour ${hour}: ${value} is not an integer`);
  }
  return value;
}

function parseSourceRange(
  values: string[],
  column: number,
  field: string,
  hour: number,
  minimum: number,
  maximum: number
): number {
  const value = parseRequiredNumber(values, column, field, hour);
  if (value < minimum || value > maximum) {
    const upper = Number.isFinite(maximum) ? `${maximum}` : '+∞';
    throw new Error(
      `Invalid weather field '${field}' at hour ${hour}: ${value} is outside [${minimum}, ${upper}]`
    );
  }
  return value;
}

function parseCelsiusField(
  values: string[],
  column: number,
  field: string,
  hour: number
) {
  const value = parseRequiredNumber(values, column, field, hour);
  try {
    return celsius(value);
  } catch (error) {
    throw new Error(`Invalid weather field '${field}' at hour ${hour}: ${errorMessage(error)}`, { cause: error });
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Load weather data from file content
 */
export async function loadWeatherData(
  content: string,
  location: ClimateLocation,
  format: WeatherFileFormat = WeatherFileFormat.CSV
): Promise<AnnualWeatherDataImpl> {
  let weatherData: WeatherData[];

  switch (format) {
    case WeatherFileFormat.CSV:
      weatherData = parseWeatherCSV(content);
      break;

    case WeatherFileFormat.JSON:
      throw new Error(
        'JSON weather ingestion is not a supported regulatory boundary. ' +
          'Use a validated 8760-row conventional CSV through WeatherDataService.'
      );

    case WeatherFileFormat.EPW:
      throw new Error('EPW weather input is unsupported. Supply a conventional 8760-row CSV.');

    default:
      throw new Error(`Unsupported weather file format: ${format}`);
  }

  return new AnnualWeatherDataImpl(location, weatherData);
}

/**
 * Generate synthetic weather data for testing
 * Creates realistic patterns but not for actual calculations
 */
export function generateSyntheticWeatherData(_zone: ClimateZone): WeatherData[] {
  const data: WeatherData[] = [];

  for (let hour = 0; hour < 8760; hour++) {
    const hourOfDay = hour % 24;
    const dayOfYear = Math.floor(hour / 24) + 1;
    const month = getMonthFromDayOfYear(dayOfYear);

    // Simple sinusoidal temperature variation
    const yearProgress = dayOfYear / 365;
    const dayProgress = hourOfDay / 24;

    // Annual variation
    const baseTemp = 15 + 10 * Math.sin((yearProgress - 0.25) * 2 * Math.PI);
    // Daily variation
    const temp = baseTemp + 5 * Math.sin((dayProgress - 0.25) * 2 * Math.PI);

    // Solar position (simplified)
    const solarNoon = 12;
    const solarElevation = Math.max(
      0,
      (Math.PI / 4) *
        (1 + 0.5 * Math.sin((yearProgress - 0.25) * 2 * Math.PI)) *
        Math.cos(((hourOfDay - solarNoon) * Math.PI) / 12)
    );

    // Solar radiation
    const clearSkyRadiation = solarElevation > 0 ? 800 * Math.sin(solarElevation) : 0;
    const directRadiation = clearSkyRadiation * 0.8;
    const diffuseRadiation = clearSkyRadiation * 0.2;

    data.push({
      hour,
      dayOfWeek: ((dayOfYear - 1) % 7) + 1,
      dayOfMonth: getDayOfMonth(dayOfYear),
      month,
      dayOfYear,

      temperature: celsius(temp),
      skyTemperature: celsius(temp - 10), // Simplified
      coldWaterTemperature: celsius(10 + 5 * Math.sin(yearProgress * 2 * Math.PI)),

      directNormalRadiation: wattsPerSquareMeter(directRadiation),
      diffuseHorizontalRadiation: wattsPerSquareMeter(diffuseRadiation),

      solarElevation: weatherSolarElevationRadians(
        solarElevation,
        `in synthetic hour ${hour}`
      ),
      solarAzimuth: weatherSolarAzimuthRadians(
        ((hourOfDay - 12) * Math.PI) / 12,
        `in synthetic hour ${hour}`
      ),

      humidityRatio: kilogramsPerKilogram(0.008),
      relativeHumidity: percent(60 + 20 * Math.sin(yearProgress * 2 * Math.PI)),

      windSpeed: metersPerSecond(3 + 2 * Math.random()),
      windDirection: degrees(Math.random() * 360),
    });
  }

  return data;
}

/**
 * Helper functions for date calculations
 */
function getMonthFromDayOfYear(dayOfYear: number): number {
  const monthDays = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  let day = dayOfYear;

  for (let month = 0; month < 12; month++) {
    if (day <= monthDays[month]) {
      return month + 1;
    }
    day -= monthDays[month];
  }

  return 12; // December for any overflow
}

function getDayOfMonth(dayOfYear: number): number {
  const monthDays = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  let day = dayOfYear;

  for (let month = 0; month < 12; month++) {
    if (day <= monthDays[month]) {
      return day;
    }
    day -= monthDays[month];
  }

  return 31; // Last day of December for overflow
}
