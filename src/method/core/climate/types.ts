/**
 * Climate data types for Th-BCE 2020
 * Source: Annexe III - Weather data specifications
 */

import {
  Celsius,
  HeatFlux,
  Degrees,
  KilogramsPerKilogram,
  Percent,
  MetersPerSecond,
  GramsPerKilogram,
  Meters,
  celsius,
} from '../../utils/units.js';
import type { ConventionalSiteWe } from './weather-humidity.js';
import { CONVENTIONAL_SITE_WE_PROVENANCE } from './weather-humidity.js';
import type {
  WeatherSolarAzimuthRadians,
  WeatherSolarElevationRadians,
} from './weather-solar-angles.js';

export type WeatherHumidityRatio = KilogramsPerKilogram | ConventionalSiteWe;

/**
 * French climate zones as defined in RE2020
 * Source: Annexe III Section 4.2
 */
export enum ClimateZone {
  H1a = 'H1a', // Northeast
  H1b = 'H1b', // East
  H1c = 'H1c', // Central/Mountain
  H2a = 'H2a', // West
  H2b = 'H2b', // Northwest
  H2c = 'H2c', // Southwest
  H2d = 'H2d', // Southeast coastal
  H3 = 'H3', // Mediterranean
}

/**
 * Altitude bands for correction calculations
 * Source: Found in altitude correction research
 */
export enum AltitudeBand {
  LOW = 100, // ≤ 400m actual → 100m corrected
  MEDIUM = 500, // 400-800m actual → 500m corrected
  HIGH = 900, // > 800m actual → 900m corrected
}

/**
 * Weather data for one hour. Consumers require their actual physical fields;
 * a Bbio-only carrier need not provide cold-water temperature.
 */
export interface WeatherData {
  // Time identifiers
  hour: number; // Hour of year (0-8759)
  dayOfWeek: number; // 1=Monday, 7=Sunday
  dayOfMonth: number; // 1-31
  month: number; // 1-12
  dayOfYear: number; // 1-365

  // Temperature data
  temperature: Celsius; // Te - Outdoor air temperature (°C)
  skyTemperature: Celsius; // Teciel - Sky temperature (°C)
  coldWaterTemperature?: Celsius; // Teau - unavailable unless explicitly supplied (°C)

  // Solar radiation
  directNormalRadiation: HeatFlux; // IDn - Direct normal radiation (W/m²)
  diffuseHorizontalRadiation: HeatFlux; // Idi - Diffuse horizontal radiation (W/m²)

  // Solar geometry
  /** Gamma: source weather solar height in [0, pi/2] radians. */
  solarElevation: WeatherSolarElevationRadians;
  /** Psi: source weather azimuth in [-pi, pi], clockwise from south. */
  solarAzimuth: WeatherSolarAzimuthRadians;

  // Humidity
  humidityRatio: WeatherHumidityRatio; // we - kg water/kg dry air
  /**
   * Present only after the literal §3.1.3.4 conventional-weather altitude
   * correction. Absence means a generic, non-negative kg/kg producer; callers
   * must not infer provenance from the numeric sign or magnitude.
   */
  humidityRatioSource?: typeof CONVENTIONAL_SITE_WE_PROVENANCE;
  // Hr is not present in conventional RE2020 weather files (they provide
  // we0). It remains available only for inputs that explicitly supply it.
  relativeHumidity?: Percent; // Hr - Relative humidity (%)

  // Wind
  windSpeed: MetersPerSecond; // Vent - Wind speed at 10m (m/s)
  // Th-BC files can omit dirVent. Bbio does not require wind direction.
  windDirection?: Degrees; // dirVent - Wind direction (degrees)

  // Daylight (optional, for lighting calculations)
  directNormalIlluminance?: number; // EDn - Direct normal illuminance (lux)
  diffuseHorizontalIlluminance?: number; // Edi - Diffuse horizontal illuminance (lux)
}

/**
 * Climate zone characteristics
 */
export interface ClimateZoneData {
  zone: ClimateZone;
  baseTemperature: Celsius; // Base design temperature (°C)
  coldWaterTemperature: Celsius; // Annual average cold water temp (°C)
  heatingDegreeDays: number; // Annual heating degree days
  coolingDegreeDays: number; // Annual cooling degree days
}

/**
 * Location-specific climate parameters
 */
export interface ClimateLocation {
  zone: ClimateZone;
  altitude: Meters; // Actual altitude in meters
  latitude: Degrees; // Degrees
  longitude: Degrees; // Degrees
  timeZone: number; // Hours from UTC
}

/**
 * Altitude correction parameters
 */
export interface AltitudeCorrection {
  altitudeBand: AltitudeBand; // Corrected altitude value
  temperatureCorrection: Celsius; // °C to subtract
  humidityCorrection: GramsPerKilogram; // g/kg to subtract (before /1000)
}

/**
 * Annual weather data collection
 */
export interface AnnualWeatherData {
  location: ClimateLocation;
  data: WeatherData[]; // 8760 hourly records

  /**
   * Get weather data for a specific hour of the year
   * @param hour Hour of year (0-8759)
   */
  getHour(hour: number): WeatherData;

  /**
   * Get interpolated weather data for fractional hour
   * @param hour Can be fractional (e.g., 100.5)
   */
  getInterpolated(hour: number): WeatherData;
}

/**
 * Climate zone base data
 * @source ✅ Annexe III, Section 4.2 and 5.2 - Climate zone characteristics
 * @units Various - temperatures in °C, degree-days dimensionless
 */
export const CLIMATE_ZONE_DATA: Record<ClimateZone, ClimateZoneData> = {
  [ClimateZone.H1a]: {
    zone: ClimateZone.H1a,
    /**
     * Base design temperature
     * @source ✅ Annexe III, Section 4.2 - Zone H1a
     * @units °C
     */
    baseTemperature: celsius(-9),
    /**
     * Annual average cold water temperature
     * @source ✅ Annexe III, table of θcw by climate zone, p. 1697 - "12.4°C"
     * @units °C
     */
    coldWaterTemperature: celsius(12.4),
    /**
     * Annual heating degree days
     * @source 🔧 Engineering estimate based on climate data
     * @units degree-days
     */
    heatingDegreeDays: 2800,
    /**
     * Annual cooling degree days
     * @source 🔧 Engineering estimate based on climate data
     * @units degree-days
     */
    coolingDegreeDays: 50,
  },
  [ClimateZone.H1b]: {
    zone: ClimateZone.H1b,
    /**
     * Base design temperature
     * @source ✅ Annexe III, Section 4.2 - Zone H1b
     * @units °C
     */
    baseTemperature: celsius(-9),
    /**
     * Annual average cold water temperature
     * @source ✅ Annexe III, table of θcw by climate zone, p. 1697 - "12.0°C"
     * @units °C
     */
    coldWaterTemperature: celsius(12.0),
    /**
     * Annual heating degree days
     * @source 🔧 Engineering estimate based on climate data
     * @units degree-days
     */
    heatingDegreeDays: 2700,
    /**
     * Annual cooling degree days
     * @source 🔧 Engineering estimate based on climate data
     * @units degree-days
     */
    coolingDegreeDays: 100,
  },
  [ClimateZone.H1c]: {
    zone: ClimateZone.H1c,
    /**
     * Base design temperature
     * @source ✅ Annexe III, Section 4.2 - Zone H1c
     * @units °C
     */
    baseTemperature: celsius(-9),
    /**
     * Annual average cold water temperature
     * @source ✅ Annexe III, table of θcw by climate zone, p. 1697 - "12.8°C"
     * @units °C
     */
    coldWaterTemperature: celsius(12.8),
    /**
     * Annual heating degree days
     * @source 🔧 Engineering estimate based on climate data
     * @units degree-days
     */
    heatingDegreeDays: 3000,
    /**
     * Annual cooling degree days
     * @source 🔧 Engineering estimate based on climate data
     * @units degree-days
     */
    coolingDegreeDays: 20,
  },
  [ClimateZone.H2a]: {
    zone: ClimateZone.H2a,
    /**
     * Base design temperature
     * @source ✅ Annexe III, Section 4.2 - Zone H2a
     * @units °C
     */
    baseTemperature: celsius(-6),
    /**
     * Annual average cold water temperature
     * @source ✅ Annexe III, table of θcw by climate zone, p. 1697 - "13.4°C"
     * @units °C
     */
    coldWaterTemperature: celsius(13.4),
    /**
     * Annual heating degree days
     * @source 🔧 Engineering estimate based on climate data
     * @units degree-days
     */
    heatingDegreeDays: 2400,
    /**
     * Annual cooling degree days
     * @source 🔧 Engineering estimate based on climate data
     * @units degree-days
     */
    coolingDegreeDays: 150,
  },
  [ClimateZone.H2b]: {
    zone: ClimateZone.H2b,
    /**
     * Base design temperature
     * @source ✅ Annexe III, Section 4.2 - Zone H2b
     * @units °C
     */
    baseTemperature: celsius(-6),
    /**
     * Annual average cold water temperature
     * @source ✅ Annexe III, table of θcw by climate zone, p. 1697 - "13.3°C"
     * @units °C
     */
    coldWaterTemperature: celsius(13.3),
    /**
     * Annual heating degree days
     * @source 🔧 Engineering estimate based on climate data
     * @units degree-days
     */
    heatingDegreeDays: 2300,
    /**
     * Annual cooling degree days
     * @source 🔧 Engineering estimate based on climate data
     * @units degree-days
     */
    coolingDegreeDays: 200,
  },
  [ClimateZone.H2c]: {
    zone: ClimateZone.H2c,
    /**
     * Base design temperature
     * @source ✅ Annexe III, Section 4.2 - Zone H2c
     * @units °C
     */
    baseTemperature: celsius(-6),
    /**
     * Annual average cold water temperature
     * @source ✅ Annexe III, table of θcw by climate zone, p. 1697 - "15.1°C"
     * @units °C
     */
    coldWaterTemperature: celsius(15.1),
    /**
     * Annual heating degree days
     * @source 🔧 Engineering estimate based on climate data
     * @units degree-days
     */
    heatingDegreeDays: 2200,
    /**
     * Annual cooling degree days
     * @source 🔧 Engineering estimate based on climate data
     * @units degree-days
     */
    coolingDegreeDays: 300,
  },
  [ClimateZone.H2d]: {
    zone: ClimateZone.H2d,
    /**
     * Base design temperature
     * @source ✅ Annexe III, Section 4.2 - Zone H2d
     * @units °C
     */
    baseTemperature: celsius(-6),
    /**
     * Annual average cold water temperature
     * @source ✅ Annexe III, table of θcw by climate zone, p. 1697 - "15.8°C"
     * @units °C
     */
    coldWaterTemperature: celsius(15.8),
    /**
     * Annual heating degree days
     * @source 🔧 Engineering estimate based on climate data
     * @units degree-days
     */
    heatingDegreeDays: 2000,
    /**
     * Annual cooling degree days
     * @source 🔧 Engineering estimate based on climate data
     * @units degree-days
     */
    coolingDegreeDays: 400,
  },
  [ClimateZone.H3]: {
    zone: ClimateZone.H3,
    /**
     * Base design temperature
     * @source ✅ Annexe III, Section 4.2 - Zone H3
     * @units °C
     */
    baseTemperature: celsius(-3),
    /**
     * Annual average cold water temperature
     * @source ✅ Annexe III, table of θcw by climate zone, p. 1697 - "16.8°C"
     * @units °C
     */
    coldWaterTemperature: celsius(16.8),
    /**
     * Annual heating degree days
     * @source 🔧 Engineering estimate based on climate data
     * @units degree-days
     */
    heatingDegreeDays: 1400,
    /**
     * Annual cooling degree days
     * @source 🔧 Engineering estimate based on climate data
     * @units degree-days
     */
    coolingDegreeDays: 600,
  },
};

/** Complete annual series of weather observations. */
export type ClimateData = AnnualWeatherData;
