/**
 * Generic project-coordinate solar-position calculations.
 *
 * These standard engineering utilities support diagnostics and non-regulatory
 * callers. REQ-034 deliberately excludes them from the main Bbio annual
 * surface path, whose Gamma/Psi authority is the conventional weather hour.
 */

import { SolarPosition, SolarCalculationParams, SOLAR_CONSTANTS } from './types.js';

/**
 * Calculate a generic solar position for a project coordinate and clock time.
 */
export function calculateSolarPosition(params: SolarCalculationParams): SolarPosition {
  const { latitude, longitude, timeZone, dayOfYear, hour } = params;

  // Solar declination
  const declination = calculateDeclination(dayOfYear);

  // Equation of time (minutes)
  const equationOfTime = calculateEquationOfTime(dayOfYear);

  // Solar time correction
  const solarTimeCorrection =
    equationOfTime + 4 * (longitude * SOLAR_CONSTANTS.RAD_TO_DEG - timeZone * 15);

  // True solar time
  const trueSolarTime = hour + solarTimeCorrection / 60;

  // Hour angle, normalized to [−π, π] per Annexe III §3.1.2 nomenclature:
  // "Angle horaire du soleil avec le midi pour origine, sens horaire
  // (négatif au lever, positif au coucher)". When the timeZone frame is far
  // from the longitude's natural zone (a valid input), true solar time
  // leaves [0, 24) and the raw angle leaves [−π, π]. Wrapping prevents an
  // incorrect azimuth quadrant and leaves angles with |x| < π unchanged.
  const rawHourAngle = (trueSolarTime - 12) * 15 * SOLAR_CONSTANTS.DEG_TO_RAD;
  const hourAngle = rawHourAngle - 2 * Math.PI * Math.round(rawHourAngle / (2 * Math.PI));

  // Solar elevation
  const elevation = calculateElevation(latitude, declination, hourAngle);

  // Solar azimuth
  const azimuth = calculateAzimuth(latitude, declination, hourAngle, elevation);

  return {
    elevation,
    azimuth,
    declination,
    hourAngle,
  };
}

/**
 * Calculate solar declination angle
 * δ = 23.45° * sin(360° * (284 + n) / 365)
 */
function calculateDeclination(dayOfYear: number): number {
  const dayAngle = (2 * Math.PI * (dayOfYear - 1)) / 365;

  // More accurate formula using Fourier series
  const declination =
    0.006918 -
    0.399912 * Math.cos(dayAngle) +
    0.070257 * Math.sin(dayAngle) -
    0.006758 * Math.cos(2 * dayAngle) +
    0.000907 * Math.sin(2 * dayAngle) -
    0.002697 * Math.cos(3 * dayAngle) +
    0.00148 * Math.sin(3 * dayAngle);

  return declination;
}

/**
 * Calculate equation of time (in minutes)
 * Accounts for Earth's elliptical orbit and axial tilt
 */
function calculateEquationOfTime(dayOfYear: number): number {
  const dayAngle = (2 * Math.PI * (dayOfYear - 1)) / 365;

  const eot =
    229.18 *
    (SOLAR_CONSTANTS.EOT_A +
      SOLAR_CONSTANTS.EOT_B * Math.cos(dayAngle) -
      SOLAR_CONSTANTS.EOT_C * Math.sin(dayAngle) -
      SOLAR_CONSTANTS.EOT_D * Math.cos(2 * dayAngle) -
      SOLAR_CONSTANTS.EOT_E * Math.sin(2 * dayAngle));

  return eot;
}

/**
 * Calculate solar elevation angle
 * sin(γ) = sin(φ) * sin(δ) + cos(φ) * cos(δ) * cos(ω)
 */
function calculateElevation(latitude: number, declination: number, hourAngle: number): number {
  const sinElevation =
    Math.sin(latitude) * Math.sin(declination) +
    Math.cos(latitude) * Math.cos(declination) * Math.cos(hourAngle);

  return Math.asin(Math.max(-1, Math.min(1, sinElevation)));
}

/**
 * Calculate solar azimuth angle
 * Measured from north, positive clockwise
 */
function calculateAzimuth(
  latitude: number,
  declination: number,
  hourAngle: number,
  elevation: number
): number {
  // At the horizon the denominator tends to cos(latitude) and the derivative
  // of cosAzimuth with respect to elevation tends to −tan(latitude). Both
  // are well behaved for non-polar sites. Near the zenith, cos(elevation)
  // tends to zero and the azimuth becomes ill-conditioned.
  const cosAzimuth =
    (Math.sin(declination) - Math.sin(elevation) * Math.sin(latitude)) /
    (Math.cos(elevation) * Math.cos(latitude));

  // Ensure value is in valid range
  const clampedCosAzimuth = Math.max(-1, Math.min(1, cosAzimuth));
  let azimuth = Math.acos(clampedCosAzimuth);

  // Adjust for correct quadrant
  if (hourAngle > 0) {
    azimuth = 2 * Math.PI - azimuth;
  }

  return azimuth;
}

/**
 * Calculate sunrise and sunset times
 * Returns hour of day (0-24) or null if sun doesn't rise/set
 */
export function calculateSunriseSunset(
  latitude: number,
  dayOfYear: number
): { sunrise: number | null; sunset: number | null } {
  const declination = calculateDeclination(dayOfYear);

  // Hour angle at sunrise/sunset
  const cosHourAngle = -Math.tan(latitude) * Math.tan(declination);

  // Check for polar day/night
  if (cosHourAngle > 1) {
    // Polar night - sun never rises
    return { sunrise: null, sunset: null };
  } else if (cosHourAngle < -1) {
    // Polar day - sun never sets
    return { sunrise: 0, sunset: 24 };
  }

  const hourAngle = Math.acos(cosHourAngle);
  const hourAngleDegrees = hourAngle * SOLAR_CONSTANTS.RAD_TO_DEG;

  // Convert to hours
  const sunrise = 12 - hourAngleDegrees / 15;
  const sunset = 12 + hourAngleDegrees / 15;

  return { sunrise, sunset };
}

/**
 * Calculate extraterrestrial radiation
 * Accounts for Earth's varying distance from the sun
 */
export function calculateExtraterrestrialRadiation(dayOfYear: number): number {
  const dayAngle = (2 * Math.PI * (dayOfYear - 1)) / 365;

  const eccentricityCorrection =
    SOLAR_CONSTANTS.ECCENTRICITY_A +
    SOLAR_CONSTANTS.ECCENTRICITY_B * Math.cos(dayAngle) +
    SOLAR_CONSTANTS.ECCENTRICITY_C * Math.sin(dayAngle) +
    SOLAR_CONSTANTS.ECCENTRICITY_D * Math.cos(2 * dayAngle) +
    SOLAR_CONSTANTS.ECCENTRICITY_E * Math.sin(2 * dayAngle);

  return SOLAR_CONSTANTS.SOLAR_CONSTANT * eccentricityCorrection;
}
