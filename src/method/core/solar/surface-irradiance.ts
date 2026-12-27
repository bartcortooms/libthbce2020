/**
 * Surface irradiance calculations.
 *
 * REQ-034 functions consume conventional-weather angles for the regulatory
 * annual path. The older SolarPosition functions below remain generic
 * coordinate/time utilities and are not regulatory path owners.
 */

import { SolarPosition, SurfaceOrientation, SurfaceIrradiance, SOLAR_CONSTANTS } from './types.js';
import { logger } from '../../utils/logger.js';
import type { WeatherSolarAngles } from '../climate/weather-solar-angles.js';
import { repositoryRadiansToAnnexRadians, type AnnexAzimuthRadians } from './orientation-conventions.js';

function requireFiniteNonNegative(value: number, name: string, context: string): void {
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(
      `${context}: ${name} must be finite and non-negative; received ${String(value)}.`
    );
  }
}

function requireRegulatorySurface(surface: SurfaceOrientation, context: string): void {
  if (!Number.isFinite(surface.tilt) || surface.tilt < 0 || surface.tilt > Math.PI) {
    throw new Error(
      `${context}: component inclination beta must be finite and within [0, pi]; ` +
        `received ${String(surface.tilt)}.`
    );
  }
  repositoryRadiansToAnnexRadians(surface.azimuth);
}

/** A checked surface that does not turn: what its azimuth and inclination give is the same every hour. */
export interface FixedSurface extends SurfaceOrientation {
  /** α, clockwise from south. */
  readonly annexAzimuth: AnnexAzimuthRadians;
  readonly sinTilt: number;
  readonly cosTilt: number;
}

export function fixedSurface(surface: SurfaceOrientation, context = 'Weather-hour surface calculation'): FixedSurface {
  requireRegulatorySurface(surface, context);
  return { azimuth: surface.azimuth, tilt: surface.tilt, annexAzimuth: repositoryRadiansToAnnexRadians(surface.azimuth),
    sinTilt: Math.sin(surface.tilt), cosTilt: Math.cos(surface.tilt) };
}

/**
 * REQ-034 — Annexe III §3.2.3.2 Eq. (7) front-face cosine.
 *
 * Gamma and psi come directly from the conventional weather hour. Convert
 * component azimuth α in radians from north to the south-origin convention.
 */
export function calculateWeatherIncidenceCosine(
  solarAngles: WeatherSolarAngles,
  surface: SurfaceOrientation
): number {
  return incidenceCosine(solarAngles, fixedSurface(surface, 'Weather-hour incidence'));
}

function incidenceCosine(solarAngles: WeatherSolarAngles, surface: FixedSurface): number {
  const cosTheta =
    Math.cos(solarAngles.gamma) * surface.sinTilt * Math.cos(solarAngles.psi - surface.annexAzimuth) +
    Math.sin(solarAngles.gamma) * surface.cosTilt;

  // Eq. (7) caps theta at pi/2; the clamp also contains round-off at |cos|=1.
  return Math.max(0, Math.min(1, cosTheta));
}

/**
 * REQ-034 — source-weather surface components for either irradiance (W/m²)
 * or natural illuminance (lux), Annexe III §3.2.3.2–3.2.3.7 Eqs. (7)–(16).
 */
export function calculateWeatherSurfaceIrradiance(
  directNormal: number,
  diffuseHorizontal: number,
  solarAngles: WeatherSolarAngles,
  surface: SurfaceOrientation,
  groundReflectance: number
): SurfaceIrradiance {
  return fixedSurfaceIrradiance(directNormal, diffuseHorizontal, solarAngles, fixedSurface(surface), groundReflectance);
}

/** The same calculation for a surface that is asked for hour after hour. */
export function fixedSurfaceIrradiance(
  directNormal: number,
  diffuseHorizontal: number,
  solarAngles: WeatherSolarAngles,
  surface: FixedSurface,
  groundReflectance: number
): SurfaceIrradiance {
  const context = 'Weather-hour surface calculation';
  requireFiniteNonNegative(directNormal, 'direct-normal input', context);
  requireFiniteNonNegative(diffuseHorizontal, 'diffuse-horizontal input', context);
  if (!Number.isFinite(groundReflectance) || groundReflectance < 0 || groundReflectance > 1) {
    throw new Error(
      `${context}: ground reflectance must be finite and within [0, 1]; ` +
        `received ${String(groundReflectance)}.`
    );
  }

  // The cosine is within [0, 1], so an hour without sun has no direct part whatever its angle.
  const direct = directNormal === 0 ? 0 : directNormal * incidenceCosine(solarAngles, surface);
  const diffuse = (diffuseHorizontal * (1 + surface.cosTilt)) / 2;
  // Eq. (11): global horizontal input for the reflected limb uses the same
  // weather Gamma as Eq. (7), with no coordinate/time recomputation.
  const globalHorizontal = directNormal * Math.sin(solarAngles.gamma) + diffuseHorizontal;
  const reflected =
    (globalHorizontal * groundReflectance * (1 - Math.abs(surface.cosTilt))) / 2;

  return {
    direct,
    diffuse,
    reflected,
    total: direct + diffuse + reflected,
  };
}

/**
 * Calculate generic coordinate/time solar incidence on a tilted surface.
 * cos(θ) = sin(δ)sin(φ)cos(β) - sin(δ)cos(φ)sin(β)cos(γ)
 *         + cos(δ)cos(φ)cos(β)cos(ω) + cos(δ)sin(φ)sin(β)cos(γ)cos(ω)
 *         + cos(δ)sin(β)sin(γ)sin(ω)
 *
 * The formula (Duffie & Beckman, eq. 1.6.2) is defined for a surface azimuth γ
 * measured FROM SOUTH (0 = south, east negative, west positive), while
 * SurfaceOrientation.azimuth is measured FROM NORTH (0 = north, 90° = east)
 * everywhere else in this codebase. The conversion is γ = azimuth − π.
 * Passing the from-north azimuth directly swaps N↔S and E↔W for direct beam
 * radiation (north façades received the south façade's sun).
 */
export function calculateIncidenceAngle(
  solarPosition: SolarPosition,
  surface: SurfaceOrientation,
  latitude: number
): number {
  const { declination, hourAngle } = solarPosition;
  const { tilt, azimuth } = surface;

  // Convert from-north compass azimuth to the from-south convention (γ) the formula requires
  const gamma = azimuth - Math.PI;

  const cosIncidence =
    Math.sin(declination) * Math.sin(latitude) * Math.cos(tilt) -
    Math.sin(declination) * Math.cos(latitude) * Math.sin(tilt) * Math.cos(gamma) +
    Math.cos(declination) * Math.cos(latitude) * Math.cos(tilt) * Math.cos(hourAngle) +
    Math.cos(declination) *
      Math.sin(latitude) *
      Math.sin(tilt) *
      Math.cos(gamma) *
      Math.cos(hourAngle) +
    Math.cos(declination) * Math.sin(tilt) * Math.sin(gamma) * Math.sin(hourAngle);

  // Return angle, ensuring it's between 0 and π/2
  return Math.acos(Math.max(0, Math.min(1, cosIncidence)));
}

/**
 * Calculate generic coordinate/time irradiance on a tilted surface.
 *
 * This utility is retained for diagnostics and non-regulatory callers. Use
 * calculateWeatherSurfaceIrradiance for the main Bbio annual path.
 */
export function calculateSurfaceIrradiance(
  directNormalRadiation: number,
  diffuseHorizontalRadiation: number,
  solarPosition: SolarPosition,
  surface: SurfaceOrientation,
  latitude: number,
  groundReflectance: number = SOLAR_CONSTANTS.DEFAULT_GROUND_REFLECTANCE
): SurfaceIrradiance {
  const { elevation } = solarPosition;
  const { tilt } = surface;

  // Direct component
  let direct = 0;
  if (elevation > 0 && directNormalRadiation > 0) {
    const incidenceAngle = calculateIncidenceAngle(solarPosition, surface, latitude);
    const cosIncidence = Math.cos(incidenceAngle);

    if (solarPosition.hourAngle !== undefined && Math.abs(solarPosition.hourAngle + 25.97) < 1) {
      logger.debug('Direct radiation debug:', {
        elevation: (elevation * 180) / Math.PI,
        directNormalRadiation,
        incidenceAngle: (incidenceAngle * 180) / Math.PI,
        cosIncidence,
        surface: {
          azimuth: (surface.azimuth * 180) / Math.PI,
          tilt: (surface.tilt * 180) / Math.PI,
        },
      });
    }

    // Only count direct radiation if sun is in front of surface
    if (cosIncidence > 0.001) {
      // Small threshold to avoid floating point issues
      direct = directNormalRadiation * cosIncidence;
    }
  }

  // Diffuse component - isotropic sky model
  const diffuse = (diffuseHorizontalRadiation * (1 + Math.cos(tilt))) / 2;

  // Ground-reflected component
  const globalHorizontal = calculateGlobalHorizontalRadiation(
    directNormalRadiation,
    diffuseHorizontalRadiation,
    elevation
  );
  const reflected = (globalHorizontal * groundReflectance * (1 - Math.cos(tilt))) / 2;

  return {
    direct,
    diffuse,
    reflected,
    total: direct + diffuse + reflected,
  };
}

/**
 * Calculate global horizontal radiation from direct normal and diffuse
 */
function calculateGlobalHorizontalRadiation(
  directNormalRadiation: number,
  diffuseHorizontalRadiation: number,
  solarElevation: number
): number {
  const directHorizontal =
    solarElevation > 0 ? directNormalRadiation * Math.sin(solarElevation) : 0;

  return directHorizontal + diffuseHorizontalRadiation;
}

/**
 * Calculate view factors for a surface
 * Used for more accurate diffuse radiation calculations
 */
export function calculateViewFactors(tilt: number): {
  sky: number;
  ground: number;
} {
  return {
    sky: (1 + Math.cos(tilt)) / 2,
    ground: (1 - Math.cos(tilt)) / 2,
  };
}

/**
 * Calculate effective sky temperature for radiative exchange
 * Used when calculating long-wave radiation exchange
 */
export function calculateEffectiveSkyTemperature(
  skyTemperature: number,
  _solarElevation: number,
  surface: SurfaceOrientation
): number {
  // For horizontal surfaces, use sky temperature directly
  if (Math.abs(surface.tilt) < 0.01) {
    return skyTemperature;
  }

  // For tilted surfaces, consider view factor to sky
  const viewFactorSky = calculateViewFactors(surface.tilt).sky;

  // Weighted average between sky and ground temperature
  // Assuming ground is at air temperature
  return skyTemperature * viewFactorSky;
}

/**
 * Calculate shading factor from horizon obstruction
 * Simple model based on obstruction angle
 */
export function calculateHorizonShading(solarElevation: number, obstructionAngle: number): number {
  if (solarElevation <= obstructionAngle) {
    return 0; // Fully shaded
  }
  return 1; // Not shaded
}

/**
 * Calculate monthly average daily irradiation
 * Useful for seasonal calculations
 */
export function calculateMonthlyIrradiation(
  hourlyIrradiation: number[],
  daysInMonth: number
): number {
  const hoursInMonth = daysInMonth * 24;
  const startHour = 0; // Would be calculated based on month
  const endHour = startHour + hoursInMonth;

  let totalIrradiation = 0;
  for (let h = startHour; h < endHour && h < hourlyIrradiation.length; h++) {
    totalIrradiation += hourlyIrradiation[h];
  }

  // Convert to daily average (Wh/m²/day)
  return totalIrradiation / daysInMonth;
}
