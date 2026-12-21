/**
 * Climate data handling for Th-BCE 2020
 * Implements weather data loading and altitude corrections
 */

import {
  WeatherData,
  AnnualWeatherData,
  ClimateLocation,
  ClimateZone,
  AltitudeBand,
  AltitudeCorrection,
  CLIMATE_ZONE_DATA,
} from './types.js';

import {
  Celsius,
  celsius,
  degrees,
  degreesToRadians,
  kilogramsPerKilogram,
  gramsPerKilogram,
  gramsPerKilogramToKilogramsPerKilogram,
  wattsPerSquareMeter,
  metersPerSecond,
  Meters,
  percent,
  getRawValue,
} from '../../utils/units.js';
import {
  weatherSolarAzimuthRadians,
  weatherSolarElevationRadians,
} from './weather-solar-angles.js';
import {
  CONVENTIONAL_SITE_WE_PROVENANCE,
  conventionalSiteWe,
} from './weather-humidity.js';
import type { WeatherHumidityRatio } from './types.js';
import {
  isRawConventionalWeatherHour,
  requireHourlyColdWaterTemperature,
  type RawConventionalWeatherHour,
} from './weather-source-boundary.js';

/**
 * Determine altitude band for corrections
 * @source ✅ Annexe III §3.1.3.4 - altcorr = 100/500/900 m
 */
export function getAltitudeBand(altitude: Meters): AltitudeBand {
  const altValue = getRawValue(altitude);
  if (!Number.isFinite(altValue) || altValue < 0) {
    throw new Error(
      `Invalid project altitude: ${altValue} m. Annexe III §3.1.2 requires a finite value >= 0 m.`
    );
  }
  if (altValue <= 400) return AltitudeBand.LOW;
  if (altValue <= 800) return AltitudeBand.MEDIUM;
  return AltitudeBand.HIGH;
}

/**
 * Calculate altitude corrections
 * @source ✅ Annexe III §3.1.3.4
 */
export function calculateAltitudeCorrection(altitude: Meters): AltitudeCorrection {
  const altitudeBand = getAltitudeBand(altitude);

  return {
    altitudeBand,
    // §3.1.3.4: Te = Te0 - 0.005*altcorr and
    // we = (we0 - 0.0025*altcorr)/1000.
    temperatureCorrection: celsius(0.005 * altitudeBand), // -0.005°C per meter
    humidityCorrection: gramsPerKilogram(0.0025 * altitudeBand), // -0.0025 g/kg per meter
  };
}

/**
 * Apply altitude corrections to weather data
 * §3.1.3.4 applies the Bbio weather correction to Te, we and Teau when
 * supplied. An absent Teau stays unavailable; no ECS input is manufactured.
 * Teciel, radiation, solar geometry and wind retain source values.
 */
export function applyAltitudeCorrections(
  data: RawConventionalWeatherHour,
  correction: AltitudeCorrection
): WeatherData {
  if (!isRawConventionalWeatherHour(data)) {
    throw new Error(
      'Altitude correction requires a raw hour from the validated conventional-weather CSV boundary.'
    );
  }

  const corrected = applyCommonAltitudeCorrections(data, correction);
  const humidityCorrection = gramsPerKilogramToKilogramsPerKilogram(correction.humidityCorrection);

  return {
    ...corrected,
    humidityRatio: conventionalSiteWe(
      getRawValue(data.humidityRatio) - getRawValue(humidityCorrection),
      `at weather hour ${data.hour}`
    ),
    humidityRatioSource: CONVENTIONAL_SITE_WE_PROVENANCE,
  };
}

function applyGenericAltitudeCorrections(
  data: WeatherData,
  correction: AltitudeCorrection
): WeatherData {
  if (data.humidityRatioSource !== undefined) {
    throw new Error(
      `Generic weather hour ${data.hour} unexpectedly carries conventional humidity provenance.`
    );
  }
  const corrected = applyCommonAltitudeCorrections(data, correction);
  const humidityCorrection = gramsPerKilogramToKilogramsPerKilogram(correction.humidityCorrection);
  const sourceHumidity = getRawValue(data.humidityRatio);
  const humidityCorrectionValue = getRawValue(humidityCorrection);
  const correctedHumidity = sourceHumidity - humidityCorrectionValue;
  if (correctedHumidity < 0) {
    throw new Error(
      `Generic weather hour ${data.hour} humidity ${sourceHumidity} kg/kg minus ` +
        `${humidityCorrectionValue} kg/kg (altitude band ${correction.altitudeBand} m) ` +
        'would be negative; signed site humidity requires the validated conventional-weather CSV boundary.'
    );
  }

  return {
    ...corrected,
    // Generic weather requires a nonnegative humidity ratio after altitude correction.
    humidityRatio: kilogramsPerKilogram(correctedHumidity),
  };
}

function applyCommonAltitudeCorrections(
  data: WeatherData,
  correction: AltitudeCorrection
): WeatherData {
  const coldWaterTemperature = data.coldWaterTemperature === undefined ? undefined
    : celsius(getRawValue(requireHourlyColdWaterTemperature(data, 'Weather altitude correction')) -
      getRawValue(correction.temperatureCorrection));
  return {
    ...data,
    temperature: celsius(
      getRawValue(data.temperature) - getRawValue(correction.temperatureCorrection)
    ),
    ...(coldWaterTemperature === undefined ? {} : { coldWaterTemperature }),

    // Teciel is not named by §3.1.3.4 and therefore remains unchanged, as do
    // radiation, solar geometry and wind.
    skyTemperature: data.skyTemperature,
    directNormalRadiation: data.directNormalRadiation,
    diffuseHorizontalRadiation: data.diffuseHorizontalRadiation,
    windSpeed: data.windSpeed,
    windDirection: data.windDirection,
  };
}

/**
 * Implementation of annual weather data
 */
export class AnnualWeatherDataImpl implements AnnualWeatherData {
  location: ClimateLocation;
  data: WeatherData[];
  private altitudeCorrection: AltitudeCorrection;

  constructor(location: ClimateLocation, rawData: WeatherData[]) {
    if (rawData.length !== 8760) {
      throw new Error(`Weather data must contain 8760 hours, got ${rawData.length}`);
    }

    this.location = location;
    this.altitudeCorrection = calculateAltitudeCorrection(location.altitude);

    if (rawData.every(isRawConventionalWeatherHour)) {
      this.data = rawData.map((hourData) =>
        applyAltitudeCorrections(hourData, this.altitudeCorrection)
      );
    } else if (rawData.some(isRawConventionalWeatherHour)) {
      throw new Error(
        'Weather data cannot mix validated conventional-weather hours with generic weather hours.'
      );
    } else {
      // Only a validated conventional hour can carry a signed site correction.
      this.data = rawData.map((hourData) =>
        applyGenericAltitudeCorrections(hourData, this.altitudeCorrection)
      );
    }
  }

  /**
   * Get weather data for specific hour
   */
  getHour(hour: number): WeatherData {
    if (hour < 0 || hour >= 8760) {
      throw new Error(`Hour ${hour} out of range [0, 8759]`);
    }
    return this.data[Math.floor(hour)];
  }

  /**
   * Get interpolated weather data for fractional hour
   * Linear interpolation between adjacent hours
   */
  getInterpolated(hour: number): WeatherData {
    if (hour < 0 || hour >= 8760) {
      throw new Error(`Hour ${hour} out of range [0, 8760)`);
    }

    const h1 = Math.floor(hour);
    const h2 = Math.min(h1 + 1, 8759);
    const fraction = hour - h1;

    if (fraction === 0 || h1 === h2) {
      return this.data[h1];
    }

    const data1 = this.data[h1];
    const data2 = this.data[h2];
    const coldWater1 = data1.coldWaterTemperature === undefined ? undefined
      : requireHourlyColdWaterTemperature(data1, 'Weather interpolation');
    const coldWater2 = data2.coldWaterTemperature === undefined ? undefined
      : requireHourlyColdWaterTemperature(data2, 'Weather interpolation');
    const coldWaterTemperature = coldWater1 === undefined || coldWater2 === undefined ? undefined
      : celsius(lerp(getRawValue(coldWater1), getRawValue(coldWater2), fraction));

    // Linear interpolation for continuous values
    return {
      // Time values from first hour
      hour: hour,
      dayOfWeek: data1.dayOfWeek,
      dayOfMonth: data1.dayOfMonth,
      month: data1.month,
      dayOfYear: data1.dayOfYear,

      // Interpolate continuous values - temperature
      temperature: celsius(
        lerp(getRawValue(data1.temperature), getRawValue(data2.temperature), fraction)
      ),
      skyTemperature: celsius(
        lerp(getRawValue(data1.skyTemperature), getRawValue(data2.skyTemperature), fraction)
      ),
      ...(coldWaterTemperature === undefined ? {} : { coldWaterTemperature }),

      // Solar radiation
      directNormalRadiation: wattsPerSquareMeter(
        lerp(
          getRawValue(data1.directNormalRadiation),
          getRawValue(data2.directNormalRadiation),
          fraction
        )
      ),
      diffuseHorizontalRadiation: wattsPerSquareMeter(
        lerp(
          getRawValue(data1.diffuseHorizontalRadiation),
          getRawValue(data2.diffuseHorizontalRadiation),
          fraction
        )
      ),

      // Solar angles
      solarElevation: weatherSolarElevationRadians(
        lerp(getRawValue(data1.solarElevation), getRawValue(data2.solarElevation), fraction),
        `at interpolated hour ${hour}`
      ),
      solarAzimuth: weatherSolarAzimuthRadians(
        lerpAngle(getRawValue(data1.solarAzimuth), getRawValue(data2.solarAzimuth), fraction),
        `at interpolated hour ${hour}`
      ),

      // Humidity
      ...interpolateHumidity(data1, data2, fraction),
      ...(data1.relativeHumidity !== undefined && data2.relativeHumidity !== undefined
        ? {
            relativeHumidity: percent(
              lerp(
                getRawValue(data1.relativeHumidity),
                getRawValue(data2.relativeHumidity),
                fraction
              )
            ),
          }
        : {}),

      // Wind
      windSpeed: metersPerSecond(
        lerp(getRawValue(data1.windSpeed), getRawValue(data2.windSpeed), fraction)
      ),
      ...(data1.windDirection !== undefined && data2.windDirection !== undefined
        ? {
            windDirection: degrees(
              (lerpAngle(
                getRawValue(degreesToRadians(data1.windDirection)),
                getRawValue(degreesToRadians(data2.windDirection)),
                fraction
              ) *
                180) /
                Math.PI
            ),
          }
        : {}),

      // Optional daylight values
      directNormalIlluminance:
        data1.directNormalIlluminance && data2.directNormalIlluminance
          ? lerp(data1.directNormalIlluminance, data2.directNormalIlluminance, fraction)
          : undefined,
      diffuseHorizontalIlluminance:
        data1.diffuseHorizontalIlluminance && data2.diffuseHorizontalIlluminance
          ? lerp(data1.diffuseHorizontalIlluminance, data2.diffuseHorizontalIlluminance, fraction)
          : undefined,
    };
  }

  /**
   * Get average temperature for the year
   */
  getAnnualAverageTemperature(): Celsius {
    const sum = this.data.reduce((acc, hour) => acc + getRawValue(hour.temperature), 0);
    return celsius(sum / this.data.length);
  }

  /**
   * Get design conditions
   */
  getDesignConditions(): {
    winterDesignTemp: Celsius;
    summerDesignTemp: Celsius;
    winterDesignHumidity: WeatherHumidityRatio;
    summerDesignHumidity: WeatherHumidityRatio;
  } {
    // Sort temperatures
    const temps = [...this.data].map((d) => getRawValue(d.temperature)).sort((a, b) => a - b);
    const humidities = [...this.data]
      .map((d) => getRawValue(d.humidityRatio))
      .sort((a, b) => a - b);

    // Use 1% and 99% percentiles
    const index1 = Math.floor(this.data.length * 0.01);
    const index99 = Math.floor(this.data.length * 0.99);

    const hasConventionalHumidity = this.data.every(
      (hour) => hour.humidityRatioSource === CONVENTIONAL_SITE_WE_PROVENANCE
    );
    const hasGenericHumidity = this.data.every(
      (hour) => hour.humidityRatioSource === undefined
    );
    if (!hasConventionalHumidity && !hasGenericHumidity) {
      throw new Error('Cannot derive design conditions from mixed humidity provenance.');
    }

    const designHumidity = (value: number, context: string): WeatherHumidityRatio =>
      hasConventionalHumidity
        ? conventionalSiteWe(value, context)
        : kilogramsPerKilogram(value);

    return {
      winterDesignTemp: celsius(temps[index1]),
      summerDesignTemp: celsius(temps[index99]),
      winterDesignHumidity: designHumidity(
        humidities[index1],
        'at the annual winter-design percentile'
      ),
      summerDesignHumidity: designHumidity(
        humidities[index99],
        'at the annual summer-design percentile'
      ),
    };
  }
}

function interpolateHumidity(
  data1: WeatherData,
  data2: WeatherData,
  fraction: number
): Pick<WeatherData, 'humidityRatio' | 'humidityRatioSource'> {
  const value = lerp(
    getRawValue(data1.humidityRatio),
    getRawValue(data2.humidityRatio),
    fraction
  );
  const source1 = data1.humidityRatioSource;
  const source2 = data2.humidityRatioSource;

  if (
    source1 === CONVENTIONAL_SITE_WE_PROVENANCE &&
    source2 === CONVENTIONAL_SITE_WE_PROVENANCE
  ) {
    return {
      humidityRatio: conventionalSiteWe(value, 'during hourly interpolation'),
      humidityRatioSource: CONVENTIONAL_SITE_WE_PROVENANCE,
    };
  }
  if (source1 === undefined && source2 === undefined) {
    return { humidityRatio: kilogramsPerKilogram(value) };
  }
  throw new Error(
    `Cannot interpolate mixed humidity provenance at hours ${data1.hour} and ${data2.hour}`
  );
}

/**
 * Linear interpolation
 */
function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Angular interpolation (handles wrap-around)
 */
function lerpAngle(a: number, b: number, t: number): number {
  // Normalize angles to [-π, π]
  const normalizeAngle = (angle: number) => {
    while (angle > Math.PI) angle -= 2 * Math.PI;
    while (angle < -Math.PI) angle += 2 * Math.PI;
    return angle;
  };

  a = normalizeAngle(a);
  b = normalizeAngle(b);

  // Handle wrap-around
  let diff = b - a;
  if (diff > Math.PI) diff -= 2 * Math.PI;
  if (diff < -Math.PI) diff += 2 * Math.PI;

  return normalizeAngle(a + diff * t);
}

/**
 * Get base external temperature for a climate zone
 * Used for heating system sizing
 */
export function getBaseTemperature(zone: ClimateZone, altitude: Meters): Celsius {
  const baseData = CLIMATE_ZONE_DATA[zone];
  const correction = calculateAltitudeCorrection(altitude);

  return celsius(
    getRawValue(baseData.baseTemperature) - getRawValue(correction.temperatureCorrection)
  );
}
