/**
 * Solar calculation types for Th-BCE 2020
 * Source: Annexe III Section 5.5-5.6
 */

/**
 * Solar position for a given time and location
 */
export interface SolarPosition {
  elevation: number; // γ - Solar elevation angle (radians)
  azimuth: number; // Generic compass azimuth clockwise from north (radians)
  declination: number; // δ - Solar declination (radians)
  hourAngle: number; // ω - Hour angle (radians)
}

/**
 * Surface orientation
 */
export interface SurfaceOrientation {
  tilt: number; // β - Tilt angle from horizontal (radians)
  azimuth: number; // α - Azimuth angle from north (radians)
}

/**
 * Solar irradiance on a tilted surface
 */
export interface SurfaceIrradiance {
  direct: number; // Direct irradiance (W/m²)
  diffuse: number; // Diffuse irradiance (W/m²)
  reflected: number; // Ground-reflected irradiance (W/m²)
  total: number; // Total irradiance (W/m²)
}

/**
 * Solar heat gains through a window
 */
import type { Power } from '../../utils/units.js';

export interface WindowSolarGains {
  Fs1: Power; // Short-wave radiation directly transmitted (W)
  Fs2: Power; // Long-wave radiation and convection to external temp (W)
  Fs3: Power; // Ventilated air gap heat transfer (W)
  total: Power; // Total solar gain (W)
}

/**
 * Shading factors
 */
export interface ShadingFactors {
  permanent: number; // Fp - Permanent shading factor (0-1)
  movable: number; // Fm - Movable shading factor (0-1)
  horizon: number; // Fh - Horizon shading factor (0-1)
  total: number; // Combined shading factor (0-1)
}

/**
 * Window optical properties
 */
export interface WindowOpticalProperties {
  transmittance: number; // τ - Solar transmittance (0-1)
  absorptance: number; // α - Solar absorptance (0-1)
  reflectance: number; // ρ - Solar reflectance (0-1)
  gValue: number; // g - Solar heat gain coefficient (0-1)
  frameRatio: number; // Frame to total area ratio (0-1)
}

/**
 * Parameters for solar calculations
 */
export interface SolarCalculationParams {
  latitude: number; // φ - Latitude (radians)
  longitude: number; // λ - Longitude (radians)
  timeZone: number; // Time zone offset from UTC (hours)
  dayOfYear: number; // Day of year (1-365)
  hour: number; // Legal (clock) time hour in timeZone, no DST (0-24, can be fractional) — NOT solar time
}

/**
 * Solar calculation constants
 *
 * Parameter source legend:
 * ✅ = Authoritative source (regulatory text)
 * 📋 = Q&A clarification
 * 🔧 = Engineering assumption
 */
export const SOLAR_CONSTANTS = {
  /**
   * Earth's eccentricity correction factor coefficients
   * @source ✅ Spencer (1971) solar position algorithm
   * @units dimensionless
   */
  ECCENTRICITY_A: 1.00011,
  ECCENTRICITY_B: 0.034221,
  ECCENTRICITY_C: 0.00128,
  ECCENTRICITY_D: 0.000719,
  ECCENTRICITY_E: 0.000077,

  /**
   * Equation of time coefficients
   * @source ✅ Spencer (1971) solar position algorithm
   * @units dimensionless
   */
  EOT_A: 0.000075,
  EOT_B: 0.001868,
  EOT_C: 0.032077,
  EOT_D: 0.014615,
  EOT_E: 0.040849,

  /**
   * Solar constant - Extraterrestrial solar irradiance
   * @source ✅ ISO 52010-1:2017 standard value
   * @units W/m²
   */
  SOLAR_CONSTANT: 1367, // W/m²

  /**
   * Default ground reflectance (albedo)
   * @source ✅ Annexe II, Section 6.3.1 - Standard albedo
   * @units dimensionless (0-1)
   */
  DEFAULT_GROUND_REFLECTANCE: 0.2,

  /**
   * Conversion factors
   * @source 🔧 Mathematical constants
   * @units radians/degree and degrees/radian
   */
  DEG_TO_RAD: Math.PI / 180,
  RAD_TO_DEG: 180 / Math.PI,
};
