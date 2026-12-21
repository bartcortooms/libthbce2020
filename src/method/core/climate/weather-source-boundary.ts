import { Celsius, celsius } from '../../utils/units.js';
import type { WeatherData } from './types.js';
import type { SourceWe0HumidityRatio } from './weather-humidity.js';

/**
 * Require the actual hourly Teau only at a consumer that uses it. Annexe III
 * §3.1.3.4 corrects an existing Teau0; §9.6 Eq1694 consumes site cold water.
 * A Bbio-only hour may omit it, and a provenance label cannot supply a value.
 */
export function requireHourlyColdWaterTemperature(
  data: Pick<WeatherData, 'hour' | 'coldWaterTemperature'>,
  context: string,
): Celsius {
  const value = data.coldWaterTemperature;
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`${context}: weather hour ${data.hour} requires explicit finite Teau (°C).`);
  }
  return celsius(value);
}

declare const sourceTe0Brand: unique symbol;
const rawConventionalWeatherHourBrand: unique symbol = Symbol(
  'validated conventional-weather hour'
);

/**
 * Raw conventional-weather dry-bulb temperature at sea level (`Te0`).
 *
 * Annexe III §3.1.2 bounds the source value to [-20, 50] °C. This is
 * deliberately narrower than the generic Celsius constructor's engineering
 * safety guard: source validation and runtime numerical protection are
 * different boundaries.
 */
export type SourceTe0 = Celsius & {
  readonly [sourceTe0Brand]: 'Annexe III §3.1.2 Te0';
};

export function sourceTe0(value: number, context: string): SourceTe0 {
  if (!Number.isFinite(value) || value < -20 || value > 50) {
    throw new Error(
      `Invalid conventional-weather Te0 ${context}: ${value} °C. ` +
        'Annexe III §3.1.2 requires -20 to 50 °C.'
    );
  }

  return celsius(value) as SourceTe0;
}

type ValidatedConventionalWeatherHourInput = Omit<
  WeatherData,
  'temperature' | 'humidityRatio' | 'humidityRatioSource'
> & {
  temperature: SourceTe0;
  humidityRatio: SourceWe0HumidityRatio;
  humidityRatioSource?: never;
};

/**
 * One raw hour that crossed the complete conventional-weather CSV validator.
 *
 * The runtime brand is intentionally non-enumerable: spreading the hour while
 * producing site-corrected weather must not leave an object that can be
 * altitude-corrected a second time.
 */
export type RawConventionalWeatherHour = WeatherData & {
  readonly [rawConventionalWeatherHourBrand]: true;
};

/**
 * Complete the validated raw-weather boundary after every source field has
 * been parsed. Its input requires the narrower Te0 and we0-derived types, so a
 * generic WeatherData object cannot be relabeled without bypassing the type
 * system.
 */
export function validatedConventionalWeatherHour(
  data: ValidatedConventionalWeatherHourInput
): RawConventionalWeatherHour {
  return Object.defineProperty(data, rawConventionalWeatherHourBrand, {
    value: true,
    enumerable: false,
    configurable: false,
    writable: false,
  }) as unknown as RawConventionalWeatherHour;
}

export function isRawConventionalWeatherHour(
  data: WeatherData
): data is RawConventionalWeatherHour {
  return (data as Partial<RawConventionalWeatherHour>)[rawConventionalWeatherHourBrand] === true;
}
