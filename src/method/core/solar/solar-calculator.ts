/**
 * Solar calculation facade.
 *
 * REQ-034 weather-angle methods own the main Bbio annual surface path.
 * Coordinate/time methods remain generic utilities for other callers.
 */

import {
  SolarPosition,
  SolarCalculationParams,
  SurfaceOrientation,
  SurfaceIrradiance,
  WindowSolarGains,
  WindowOpticalProperties,
  ShadingFactors,
} from './types.js';

import {
  calculateSolarPosition,
  calculateSunriseSunset,
  calculateExtraterrestrialRadiation,
} from './solar-position.js';

import {
  calculateSurfaceIrradiance,
  calculateIncidenceAngle,
  calculateHorizonShading,
} from './surface-irradiance.js';

import { calculateWindowSolarGains, calculateCombinedShading } from './window-solar-gains.js';
import { calculateWeatherSurfaceIrradiance } from './surface-irradiance.js';
import type { WeatherSolarAngles } from '../climate/weather-solar-angles.js';

/**
 * Facade for both explicitly separated weather-authoritative regulatory
 * calculations and generic coordinate/time utilities.
 */
export class SolarCalculator {
  private latitude: number;
  private longitude: number;
  private timeZone: number;

  constructor(latitude: number, longitude: number, timeZone: number) {
    /**
     * Convert latitude to radians for the generic coordinate/time utilities.
     * @source 🔧 Mathematical unit conversion for the retained engineering helper.
     */
    this.latitude = (latitude * Math.PI) / 180; // Convert to radians
    this.longitude = (longitude * Math.PI) / 180;
    this.timeZone = timeZone;
  }

  /**
   * Calculate a generic project-coordinate solar position for diagnostics or
   * non-regulatory callers. The main Bbio annual path must not call this.
   */
  getSolarPosition(dayOfYear: number, hour: number): SolarPosition {
    const params: SolarCalculationParams = {
      latitude: this.latitude,
      longitude: this.longitude,
      timeZone: this.timeZone,
      dayOfYear,
      hour,
    };

    return calculateSolarPosition(params);
  }

  /**
   * Calculate sunrise and sunset times
   */
  getSunriseSunset(dayOfYear: number): { sunrise: number | null; sunset: number | null } {
    return calculateSunriseSunset(this.latitude, dayOfYear);
  }

  /**
   * Generic coordinate/time surface irradiance for non-regulatory callers.
   */
  getSurfaceIrradiance(
    directNormalRadiation: number,
    diffuseHorizontalRadiation: number,
    solarPosition: SolarPosition,
    surface: SurfaceOrientation,
    groundReflectance: number = 0.2 // Default ground reflectance - 🔧 Typical value for soil/grass
  ): SurfaceIrradiance {
    return calculateSurfaceIrradiance(
      directNormalRadiation,
      diffuseHorizontalRadiation,
      solarPosition,
      surface,
      this.latitude,
      groundReflectance
    );
  }

  /**
   * REQ-034 regulatory annual-path surface irradiance. The conventional
   * weather hour, not project coordinates or a recomputed mid-hour position,
   * owns Gamma and Psi.
   */
  getWeatherSurfaceIrradiance(
    directNormalRadiation: number,
    diffuseHorizontalRadiation: number,
    solarAngles: WeatherSolarAngles,
    surface: SurfaceOrientation,
    groundReflectance: number
  ): SurfaceIrradiance {
    return calculateWeatherSurfaceIrradiance(
      directNormalRadiation,
      diffuseHorizontalRadiation,
      solarAngles,
      surface,
      groundReflectance
    );
  }

  /**
   * Generic coordinate/time surface illuminance for retained non-regulatory
   * callers. Its arithmetic mirrors the older irradiance helper but it is not
   * the REQ-034 annual-path implementation.
   */
  getSurfaceIlluminance(
    directNormalIlluminance: number, // EDn (lux)
    diffuseHorizontalIlluminance: number, // Edi (lux)
    solarPosition: SolarPosition,
    surface: SurfaceOrientation,
    groundAlbedoEcl: number = 0.2 // retained generic-helper default
  ): SurfaceIrradiance {
    return calculateSurfaceIrradiance(
      directNormalIlluminance,
      diffuseHorizontalIlluminance,
      solarPosition,
      surface,
      this.latitude,
      groundAlbedoEcl
    );
  }

  /**
   * REQ-034 regulatory annual-path natural illuminance. It deliberately
   * shares the exact weather-angle primitive used by irradiance.
   */
  getWeatherSurfaceIlluminance(
    directNormalIlluminance: number,
    diffuseHorizontalIlluminance: number,
    solarAngles: WeatherSolarAngles,
    surface: SurfaceOrientation,
    groundAlbedoEcl: number
  ): SurfaceIrradiance {
    return calculateWeatherSurfaceIrradiance(
      directNormalIlluminance,
      diffuseHorizontalIlluminance,
      solarAngles,
      surface,
      groundAlbedoEcl
    );
  }

  /**
   * Calculate window solar gains
   */
  getWindowSolarGains(
    irradiance: SurfaceIrradiance,
    windowArea: number,
    opticalProperties: WindowOpticalProperties,
    shadingFactors: ShadingFactors
  ): WindowSolarGains {
    return calculateWindowSolarGains(irradiance, windowArea, opticalProperties, shadingFactors);
  }

  /**
   * Calculate solar gains for a window at a specific time
   * Combines all calculations
   */
  calculateWindowGainsAtTime(
    dayOfYear: number,
    hour: number,
    directNormalRadiation: number,
    diffuseHorizontalRadiation: number,
    windowArea: number,
    windowOrientation: SurfaceOrientation,
    windowProperties: WindowOpticalProperties,
    permanentShading: number = 1,
    movableShading: number = 1,
    horizonAngle: number = 0,
    groundReflectance: number = 0.2
  ): WindowSolarGains {
    // Get solar position
    const solarPosition = this.getSolarPosition(dayOfYear, hour);

    // Calculate horizon shading
    const horizonShading = calculateHorizonShading(
      solarPosition.elevation,
      (horizonAngle * Math.PI) / 180
    );

    // Combined shading
    const shadingFactors = calculateCombinedShading(
      permanentShading,
      movableShading,
      horizonShading
    );

    // Surface irradiance
    const irradiance = this.getSurfaceIrradiance(
      directNormalRadiation,
      diffuseHorizontalRadiation,
      solarPosition,
      windowOrientation,
      groundReflectance
    );

    // Window solar gains
    return this.getWindowSolarGains(irradiance, windowArea, windowProperties, shadingFactors);
  }

  /**
   * Calculate daily total solar gains
   */
  calculateDailyGains(
    dayOfYear: number,
    hourlyRadiation: Array<{ direct: number; diffuse: number }>,
    windowArea: number,
    windowOrientation: SurfaceOrientation,
    windowProperties: WindowOpticalProperties,
    shadingSchedule?: (hour: number) => number
  ): { Fs1: number; Fs2: number; Fs3: number; total: number } {
    let totalFs1 = 0;
    let totalFs2 = 0;
    let totalFs3 = 0;

    for (let hour = 0; hour < 24; hour++) {
      const radiation = hourlyRadiation[hour];
      const movableShading = shadingSchedule ? shadingSchedule(hour) : 1;

      const gains = this.calculateWindowGainsAtTime(
        dayOfYear,
        hour,
        radiation.direct,
        radiation.diffuse,
        windowArea,
        windowOrientation,
        windowProperties,
        1, // permanent shading
        movableShading
      );

      totalFs1 += gains.Fs1;
      totalFs2 += gains.Fs2;
      totalFs3 += gains.Fs3;
    }

    return {
      Fs1: totalFs1,
      Fs2: totalFs2,
      Fs3: totalFs3,
      total: totalFs1 + totalFs2 + totalFs3,
    };
  }

  /**
   * Get extraterrestrial radiation for a day
   */
  getExtraterrestrialRadiation(dayOfYear: number): number {
    return calculateExtraterrestrialRadiation(dayOfYear);
  }

  /**
   * Calculate incidence angle
   */
  getIncidenceAngle(solarPosition: SolarPosition, surface: SurfaceOrientation): number {
    return calculateIncidenceAngle(solarPosition, surface, this.latitude);
  }
}
