import { getRawValue, radians } from '../../utils/units.js';
import type { Radians } from '../../utils/units.js';

declare const weatherSolarElevationBrand: unique symbol;
declare const weatherSolarAzimuthBrand: unique symbol;

/**
 * Conventional-weather solar height gamma in radians.
 *
 * @source ✅ Th-BCE 2020 Annexe III §3.1.2: Gamma is the solar height in
 * radians and belongs to [0, pi/2].
 */
export type WeatherSolarElevationRadians = Radians & {
  readonly [weatherSolarElevationBrand]: 'Annexe III §3.1.2 Gamma';
};

/**
 * Conventional-weather solar azimuth psi in radians.
 *
 * The origin is south and the positive direction is clockwise: morning
 * (sunrise/east) values are negative and evening (sunset/west) values are
 * positive.
 *
 * @source ✅ Th-BCE 2020 Annexe III §§3.1.2 and 3.2.3.1.
 */
export type WeatherSolarAzimuthRadians = Radians & {
  readonly [weatherSolarAzimuthBrand]: 'Annexe III §3.1.2 Psi';
};

export interface WeatherSolarAngles {
  /** Gamma: solar height in [0, pi/2]. */
  gamma: WeatherSolarElevationRadians;
  /** Psi: clockwise from south in [-pi, pi]. */
  psi: WeatherSolarAzimuthRadians;
}

export function weatherSolarElevationRadians(
  value: number,
  context: string
): WeatherSolarElevationRadians {
  if (!Number.isFinite(value) || value < 0 || value > Math.PI / 2) {
    throw new Error(
      `Invalid conventional-weather solar height Gamma ${context}: ${String(value)} rad. ` +
        'Annexe III §3.1.2 requires a finite value in [0, pi/2].'
    );
  }
  return radians(value) as WeatherSolarElevationRadians;
}

export function weatherSolarAzimuthRadians(
  value: number,
  context: string
): WeatherSolarAzimuthRadians {
  if (!Number.isFinite(value) || value < -Math.PI || value > Math.PI) {
    throw new Error(
      `Invalid conventional-weather solar azimuth Psi ${context}: ${String(value)} rad. ` +
        'Annexe III §§3.1.2 and 3.2.3.1 require a finite clockwise-from-south ' +
        'value in [-pi, pi].'
    );
  }
  return radians(value) as WeatherSolarAzimuthRadians;
}

/**
 * Revalidate the pair at the hourly calculation boundary.
 *
 * The runtime validation is intentional even though WeatherData carries
 * branded fields: external objects and deserialized inputs can bypass
 * compile-time types. Consumers receive one immutable pair and must use it
 * for every Annexe III §3.2 surface calculation in that hour.
 */
export function requireWeatherSolarAngles(
  weather: {
    solarElevation: Radians;
    solarAzimuth: Radians;
  },
  context: string
): WeatherSolarAngles {
  return Object.freeze({
    gamma: weatherSolarElevationRadians(getRawValue(weather.solarElevation), context),
    psi: weatherSolarAzimuthRadians(getRawValue(weather.solarAzimuth), context),
  });
}
