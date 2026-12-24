/**
 * Type-safe units system for Th-BCE 2020 calculations
 *
 * Uses branded types to ensure unit safety at compile time.
 * All units follow the International System of Units (SI).
 */

// Branded types for type safety
export type Celsius = number & { readonly __brand: 'Celsius' };
export type Kelvin = number & { readonly __brand: 'Kelvin' };
export type Watts = number & { readonly __brand: 'Watts' };
export type WattsPerMeter = number & { readonly __brand: 'WattsPerMeter' };
export type KelvinDifference = number & { readonly __brand: 'KelvinDifference' };
export type PerSquareMeter = number & { readonly __brand: 'PerSquareMeter' };
export type MillimetersPerDay = number & { readonly __brand: 'MillimetersPerDay' };
/** Rain correction f*x: W/(m²·K) per (mm/day). */
export type InvertedRoofRainFactor = number & { readonly __brand: 'InvertedRoofRainFactor' };
export type Kilowatts = number & { readonly __brand: 'Kilowatts' };
export type WattHours = number & { readonly __brand: 'WattHours' };
export type KilowattHours = number & { readonly __brand: 'KilowattHours' };
export type SquareMeters = number & { readonly __brand: 'SquareMeters' };
export type Hours = number & { readonly __brand: 'Hours' };
export type Seconds = number & { readonly __brand: 'Seconds' };
export type WattsPerSquareMeter = number & { readonly __brand: 'WattsPerSquareMeter' };
export type WattHoursPerSquareMeter = number & { readonly __brand: 'WattHoursPerSquareMeter' };
export type KilowattHoursPerSquareMeter = number & {
  readonly __brand: 'KilowattHoursPerSquareMeter';
};
export type WattsPerKelvin = number & { readonly __brand: 'WattsPerKelvin' };
export type WattsPerSquareMeterKelvin = number & { readonly __brand: 'WattsPerSquareMeterKelvin' };
export type WattsPerMeterKelvin = number & { readonly __brand: 'WattsPerMeterKelvin' };
export type SquareMeterKelvinPerWatt = number & { readonly __brand: 'SquareMeterKelvinPerWatt' };
export type Joules = number & { readonly __brand: 'Joules' };
export type Kilojoules = number & { readonly __brand: 'Kilojoules' };
export type JoulesPerKelvin = number & { readonly __brand: 'JoulesPerKelvin' };
export type KilojoulesPerKelvin = number & { readonly __brand: 'KilojoulesPerKelvin' };
export type KilojoulesPerKelvinSquareMeter = number & {
  readonly __brand: 'KilojoulesPerKelvinSquareMeter';
};
export type CubicMeters = number & { readonly __brand: 'CubicMeters' };
export type Meters = number & { readonly __brand: 'Meters' };
export type MetersPerSecond = number & { readonly __brand: 'MetersPerSecond' };
export type Degrees = number & { readonly __brand: 'Degrees' };
export type Percent = number & { readonly __brand: 'Percent' };
export type Radians = number & { readonly __brand: 'Radians' };
export type KilogramsPerKilogram = number & { readonly __brand: 'KilogramsPerKilogram' };
export type GramsPerKilogram = number & { readonly __brand: 'GramsPerKilogram' };
export type KilogramsPerCubicMeter = number & {
  readonly __brand: 'KilogramsPerCubicMeter';
};
export type KgCO2 = number & { readonly __brand: 'KgCO2' };
export type KgCO2PerSquareMeter = number & { readonly __brand: 'KgCO2PerSquareMeter' };
export type CubicMetersPerHour = number & { readonly __brand: 'CubicMetersPerHour' };
export type CubicMetersPerHourPerSquareMeter = number & {
  readonly __brand: 'CubicMetersPerHourPerSquareMeter';
};
export type KilowattHoursPerSquareMeterPerYear = number & {
  readonly __brand: 'KilowattHoursPerSquareMeterPerYear';
};
export type DegreeHours = number & { readonly __brand: 'DegreeHours' };

// Type aliases for clarity
export type HeatFlux = WattsPerSquareMeter;
export type Temperature = Celsius;
export type Power = Watts;
export type Energy = WattHours;
export type EnergyDensity = WattHoursPerSquareMeter;
export type Area = SquareMeters;
export type Volume = CubicMeters;
export type Length = Meters;
export type ThermalConductance = WattsPerKelvin;
export type ThermalTransmittance = WattsPerSquareMeterKelvin;
export type LinearThermalTransmittance = WattsPerMeterKelvin;
export type ThermalCapacity = JoulesPerKelvin;
export type ThermalCapacityPerArea = KilojoulesPerKelvinSquareMeter;
export type PowerDensity = WattsPerSquareMeter;
export type Velocity = MetersPerSecond;
export type Angle = Degrees;
export type CarbonEmissions = KgCO2;
export type CarbonEmissionsDensity = KgCO2PerSquareMeter;

// Physical constants
/**
 * Offset to convert between Celsius and Kelvin
 * @source ✅ Physical constant
 * @value 273.15
 */
const KELVIN_OFFSET = 273.15;

// Temperature bounds for validation
/**
 * Minimum valid temperature in Celsius
 * @source ✅ Th-BCE 2020 specification - equipment operating range
 * @value -50°C
 */
const MIN_VALID_TEMP_CELSIUS = -50;

/**
 * Maximum valid temperature in Celsius
 * @source ✅ Th-BCE 2020 specification - equipment operating range
 * @value 100°C
 */
const MAX_VALID_TEMP_CELSIUS = 100;

/**
 * The RC solver can cross a nominal temperature bound slightly when a heat
 * flux acts near that bound. The tolerance admits small excursions while
 * preserving the computed temperature.
 * @source 🔧 Engineering allowance for temperature validation
 * @value 0.2°C
 */
const TEMPERATURE_TOLERANCE = 0.2;

// Constructor functions
export function celsius(value: number): Celsius {
  validateTemperature(value);
  return value as Celsius;
}

export function kelvin(value: number): Kelvin {
  if (isNaN(value)) {
    throw new Error('Kelvin cannot be NaN');
  }
  if (value < 0) {
    throw new Error(`Invalid Kelvin temperature: ${value}. Must be >= 0`);
  }
  return value as Kelvin;
}

export function watts(value: number): Watts {
  return value as Watts;
}

export function kilowatts(value: number): Kilowatts {
  return value as Kilowatts;
}

export function wattHours(value: number): WattHours {
  return value as WattHours;
}

export function kilowattHours(value: number): KilowattHours {
  return value as KilowattHours;
}

export function squareMeters(value: number): SquareMeters {
  if (value < 0) {
    throw new Error(`Invalid area: ${value}. Must be >= 0`);
  }
  return value as SquareMeters;
}

export function hours(value: number): Hours {
  return value as Hours;
}

export function seconds(value: number): Seconds {
  return value as Seconds;
}

export function wattsPerSquareMeter(value: number): WattsPerSquareMeter {
  return value as WattsPerSquareMeter;
}

export function wattHoursPerSquareMeter(value: number): WattHoursPerSquareMeter {
  return value as WattHoursPerSquareMeter;
}

export function kilowattHoursPerSquareMeter(value: number): KilowattHoursPerSquareMeter {
  return value as KilowattHoursPerSquareMeter;
}

export function wattsPerKelvin(value: number): WattsPerKelvin {
  return value as WattsPerKelvin;
}

export function wattsPerSquareMeterKelvin(value: number): WattsPerSquareMeterKelvin {
  return value as WattsPerSquareMeterKelvin;
}

export function wattsPerMeterKelvin(value: number): WattsPerMeterKelvin {
  return value as WattsPerMeterKelvin;
}

/** Area-normalized thermal resistance, m²·K/W; not a transmittance in W/(m²·K). */
export function squareMeterKelvinPerWatt(value: number): SquareMeterKelvinPerWatt {
  return value as SquareMeterKelvinPerWatt;
}

export function wattsPerMeter(value: number): WattsPerMeter {
  return value as WattsPerMeter;
}

/** Signed temperature difference, not an absolute Kelvin temperature. */
export function kelvinDifference(value: number): KelvinDifference {
  return value as KelvinDifference;
}

export function perSquareMeter(value: number): PerSquareMeter {
  return value as PerSquareMeter;
}

export function millimetersPerDay(value: number): MillimetersPerDay {
  return value as MillimetersPerDay;
}

export function invertedRoofRainFactor(value: number): InvertedRoofRainFactor {
  return value as InvertedRoofRainFactor;
}

export function joules(value: number): Joules {
  return value as Joules;
}

export function kilojoules(value: number): Kilojoules {
  return value as Kilojoules;
}

export function joulesPerKelvin(value: number): JoulesPerKelvin {
  return value as JoulesPerKelvin;
}

export function kilojoulesPerKelvin(value: number): KilojoulesPerKelvin {
  return value as KilojoulesPerKelvin;
}

export function kilojoulesPerKelvinSquareMeter(value: number): KilojoulesPerKelvinSquareMeter {
  return value as KilojoulesPerKelvinSquareMeter;
}

export function cubicMeters(value: number): CubicMeters {
  if (value < 0) {
    throw new Error(`Invalid volume: ${value}. Must be >= 0`);
  }
  return value as CubicMeters;
}

export function meters(value: number): Meters {
  return value as Meters;
}

export function metersPerSecond(value: number): MetersPerSecond {
  return value as MetersPerSecond;
}

export function degrees(value: number): Degrees {
  if (!isFinite(value)) {
    throw new Error(`Invalid degrees value: ${value}. Must be a finite number`);
  }
  // Normalize to 0-360 range
  const normalized = value % 360;
  return (normalized < 0 ? normalized + 360 : normalized) as Degrees;
}

export function percent(value: number): Percent {
  if (!Number.isFinite(value) || value < 0 || value > 100) {
    throw new Error(`Invalid percentage: ${value}. Must be between 0 and 100`);
  }
  return value as Percent;
}

export function radians(value: number): Radians {
  return value as Radians;
}

export function kilogramsPerKilogram(value: number): KilogramsPerKilogram {
  // Component-specific limits, such as the conventional weather bound on
  // we0, apply at the point where the component consumes the ratio.
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`Invalid humidity ratio: ${value}. Must be finite and >= 0 kg/kg`);
  }
  return value as KilogramsPerKilogram;
}

export function gramsPerKilogram(value: number): GramsPerKilogram {
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`Invalid humidity ratio: ${value}. Must be finite and >= 0 g/kg`);
  }
  return value as GramsPerKilogram;
}

export function kilogramsPerCubicMeter(value: number): KilogramsPerCubicMeter {
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`Invalid density: ${value}. Must be finite and > 0 kg/m³`);
  }
  return value as KilogramsPerCubicMeter;
}

export function kgCO2(value: number): KgCO2 {
  if (value < 0) {
    throw new Error(`Invalid carbon emissions: ${value}. Must be >= 0`);
  }
  return value as KgCO2;
}

export function kgCO2PerSquareMeter(value: number): KgCO2PerSquareMeter {
  if (value < 0) {
    throw new Error(`Invalid carbon emissions density: ${value}. Must be >= 0`);
  }
  return value as KgCO2PerSquareMeter;
}

export function cubicMetersPerHour(value: number): CubicMetersPerHour {
  if (value < 0) {
    throw new Error(`Invalid flow rate: ${value}. Must be >= 0`);
  }
  return value as CubicMetersPerHour;
}

export function cubicMetersPerHourPerSquareMeter(value: number): CubicMetersPerHourPerSquareMeter {
  if (value < 0) {
    throw new Error(`Invalid flow rate per area: ${value}. Must be >= 0`);
  }
  return value as CubicMetersPerHourPerSquareMeter;
}

export function kilowattHoursPerSquareMeterPerYear(
  value: number
): KilowattHoursPerSquareMeterPerYear {
  return value as KilowattHoursPerSquareMeterPerYear;
}

export function degreeHours(value: number): DegreeHours {
  return value as DegreeHours;
}

// Conversion functions
export function celsiusToKelvin(temp: Celsius): Kelvin {
  return kelvin(temp + KELVIN_OFFSET);
}

export function kelvinToCelsius(temp: Kelvin): Celsius {
  const celsiusValue = temp - KELVIN_OFFSET;
  return celsius(celsiusValue);
}

export function wattsToKilowatts(power: Watts): Kilowatts {
  return kilowatts(power / 1000);
}

export function kilowattsToWatts(power: Kilowatts): Watts {
  return watts(power * 1000);
}

export function wattHoursToKilowattHours(energy: WattHours): KilowattHours {
  return kilowattHours(energy / 1000);
}

export function kilowattHoursToWattHours(energy: KilowattHours): WattHours {
  return wattHours(energy * 1000);
}

export function hoursToSeconds(time: Hours): Seconds {
  return seconds(time * 3600);
}

export function secondsToHours(time: Seconds): Hours {
  return hours(time / 3600);
}

export function joulesToKilojoules(energy: Joules): Kilojoules {
  return kilojoules(energy / 1000);
}

export function kilojoulesToJoules(energy: Kilojoules): Joules {
  return joules(energy * 1000);
}

export function joulesPerKelvinToKilojoulesPerKelvin(
  capacity: JoulesPerKelvin
): KilojoulesPerKelvin {
  return kilojoulesPerKelvin(capacity / 1000);
}

export function kilojoulesPerKelvinToJoulesPerKelvin(
  capacity: KilojoulesPerKelvin
): JoulesPerKelvin {
  return joulesPerKelvin(capacity * 1000);
}

/**
 * Convert thermal capacity per area to total thermal capacity
 * Cmq_surf (kJ/(K·m²)) × area (m²) = Cmq (kJ/K) → convert to J/K
 */
export function thermalCapacityPerAreaToTotalCapacity(
  capacityPerArea: KilojoulesPerKelvinSquareMeter,
  area: SquareMeters
): JoulesPerKelvin {
  const kilojoulesPerKelvin = capacityPerArea * area;
  return kilojoulesPerKelvinToJoulesPerKelvin(kilojoulesPerKelvin as KilojoulesPerKelvin);
}

// Angle conversions
export function degreesToRadians(angle: Degrees): Radians {
  return radians((angle * Math.PI) / 180);
}

export function radiansToDegrees(angle: Radians): Degrees {
  return degrees((angle * 180) / Math.PI);
}

// Humidity conversions
export function gramsPerKilogramToKilogramsPerKilogram(
  humidity: GramsPerKilogram
): KilogramsPerKilogram {
  return kilogramsPerKilogram(humidity / 1000);
}

export function kilogramsPerKilogramToGramsPerKilogram(
  humidity: KilogramsPerKilogram
): GramsPerKilogram {
  return gramsPerKilogram(humidity * 1000);
}

// Unit conversions for energy density
export function wattHoursPerSquareMeterToKilowattHoursPerSquareMeter(
  density: WattHoursPerSquareMeter
): KilowattHoursPerSquareMeter {
  return kilowattHoursPerSquareMeter(density / 1000);
}

export function kilowattHoursPerSquareMeterToWattHoursPerSquareMeter(
  density: KilowattHoursPerSquareMeter
): WattHoursPerSquareMeter {
  return wattHoursPerSquareMeter(density * 1000);
}

// Carbon emission conversions
/**
 * Carbon Emissions × Area = Total Carbon Emissions
 */
export function carbonDensityAreaToTotal(density: KgCO2PerSquareMeter, area: SquareMeters): KgCO2 {
  return kgCO2(density * area);
}

/**
 * Total Carbon Emissions / Area = Carbon Emissions Density
 */
export function carbonTotalAreaToDensity(total: KgCO2, area: SquareMeters): KgCO2PerSquareMeter {
  if (area === 0) {
    throw new Error('Cannot divide by zero area');
  }
  return kgCO2PerSquareMeter(total / area);
}

// Validation functions

/** A temperature that nothing in a house reaches. Its own class, so that a numerical search can tell a trial that cannot exist from any other error. */
export class TemperatureRangeError extends Error {}

/**
 * Validate temperature is within acceptable bounds.
 *
 * Allows TEMPERATURE_TOLERANCE (±0.2°C) beyond the strict -50/100°C bounds
 * to handle floating-point precision and physical edge cases.
 * See TEMPERATURE_TOLERANCE documentation for detailed rationale.
 */
export function validateTemperature(tempCelsius: number): void {
  if (!isFinite(tempCelsius)) {
    throw new Error('Temperature must be a finite number');
  }

  if (
    tempCelsius < MIN_VALID_TEMP_CELSIUS - TEMPERATURE_TOLERANCE ||
    tempCelsius > MAX_VALID_TEMP_CELSIUS + TEMPERATURE_TOLERANCE
  ) {
    throw new TemperatureRangeError(
      `Temperature ${tempCelsius}°C is outside valid range [${MIN_VALID_TEMP_CELSIUS}, ${MAX_VALID_TEMP_CELSIUS}] (±${TEMPERATURE_TOLERANCE}°C tolerance)`
    );
  }
}

/**
 * Check if temperature is within the valid range.
 *
 * Returns true if temperature is within -50/100°C ± TEMPERATURE_TOLERANCE.
 * Used for validation checks that shouldn't throw errors.
 */
export function isValidTemperature(tempCelsius: number): boolean {
  return (
    isFinite(tempCelsius) &&
    tempCelsius >= MIN_VALID_TEMP_CELSIUS - TEMPERATURE_TOLERANCE &&
    tempCelsius <= MAX_VALID_TEMP_CELSIUS + TEMPERATURE_TOLERANCE
  );
}

// Utility operations for physics calculations

/**
 * Power × Time = Energy
 */
export function powerTimeToEnergy(power: Watts, time: Hours): WattHours {
  return wattHours(power * time);
}

/**
 * Energy / Time = Power
 */
export function energyTimeToPower(energy: WattHours, time: Hours): Watts {
  if (time === 0) {
    throw new Error('Cannot divide by zero time');
  }
  return watts(energy / time);
}

/**
 * Energy / Area = Energy Density
 */
export function energyAreaToDensity(
  energy: WattHours,
  area: SquareMeters
): WattHoursPerSquareMeter {
  if (area === 0) {
    throw new Error('Cannot divide by zero area');
  }
  return wattHoursPerSquareMeter(energy / area);
}

/**
 * Power / Area = Power Density
 */
export function powerAreaToDensity(power: Watts, area: SquareMeters): WattsPerSquareMeter {
  if (area === 0) {
    throw new Error('Cannot divide by zero area');
  }
  return wattsPerSquareMeter(power / area);
}

/**
 * Energy Density × Area = Energy
 */
export function densityAreaToEnergy(
  density: WattHoursPerSquareMeter,
  area: SquareMeters
): WattHours {
  return wattHours(density * area);
}

/**
 * Power Density × Area = Power
 */
export function densityAreaToPower(density: WattsPerSquareMeter, area: SquareMeters): Watts {
  return watts(density * area);
}

// Export utility for raw values when needed
export function getRawValue<T extends { readonly __brand: string }>(value: T): number {
  // Defensive checks to prevent silent NaN propagation
  if (value === undefined || value === null) {
    throw new Error(
      'getRawValue called with undefined/null value. ' +
        'This likely indicates a missing property or interface mismatch.'
    );
  }

  // Note: We can't check if it's a branded type at runtime since branded types
  // are just numbers at runtime. TypeScript will catch type errors at compile time.
  const raw = value as unknown as number;

  // Check for NaN - should never happen with properly constructed branded types
  if (isNaN(raw)) {
    throw new Error('getRawValue produced NaN. This indicates a serious calculation error.');
  }

  return raw;
}

// Formatting functions for typed values with units
export function formatWatts(power: Watts, decimals: number = 1): string {
  const raw = Math.abs(getRawValue(power));
  const sign = getRawValue(power) < 0 ? '-' : '';

  if (raw >= 1e9) {
    return `${sign}${(raw / 1e9).toFixed(decimals)}GW`;
  } else if (raw >= 1e6) {
    return `${sign}${(raw / 1e6).toFixed(decimals)}MW`;
  } else if (raw >= 1e3) {
    return `${sign}${(raw / 1e3).toFixed(decimals)}kW`;
  } else if (raw < 1 && raw > 0) {
    return `${sign}${(raw * 1e3).toFixed(decimals)}mW`;
  } else {
    return `${sign}${raw.toFixed(decimals)}W`;
  }
}

export function formatKilowatts(power: Kilowatts, decimals: number = 2): string {
  return formatWatts(kilowattsToWatts(power), decimals);
}

export function formatWattHours(energy: WattHours, decimals: number = 1): string {
  const raw = Math.abs(getRawValue(energy));
  const sign = getRawValue(energy) < 0 ? '-' : '';

  if (raw >= 1e12) {
    return `${sign}${(raw / 1e12).toFixed(decimals)}TWh`;
  } else if (raw >= 1e9) {
    return `${sign}${(raw / 1e9).toFixed(decimals)}GWh`;
  } else if (raw >= 1e6) {
    return `${sign}${(raw / 1e6).toFixed(decimals)}MWh`;
  } else if (raw >= 1e3) {
    return `${sign}${(raw / 1e3).toFixed(decimals)}kWh`;
  } else {
    return `${sign}${raw.toFixed(decimals)}Wh`;
  }
}

export function formatKilowattHours(energy: KilowattHours, decimals: number = 2): string {
  return formatWattHours(kilowattHoursToWattHours(energy), decimals);
}

export function formatCelsius(temp: Celsius, decimals: number = 1): string {
  return `${getRawValue(temp).toFixed(decimals)}°C`;
}

export function formatHours(time: Hours, decimals: number = 0): string {
  return `${getRawValue(time).toFixed(decimals)}h`;
}

export function formatSquareMeters(area: SquareMeters, decimals: number = 1): string {
  const raw = Math.abs(getRawValue(area));
  const sign = getRawValue(area) < 0 ? '-' : '';

  if (raw >= 1e6) {
    return `${sign}${(raw / 1e6).toFixed(decimals)}km²`;
  } else if (raw < 0.01 && raw > 0) {
    if (raw < 0.0001) {
      return `${sign}${(raw * 1e6).toFixed(decimals)}mm²`;
    } else {
      return `${sign}${(raw * 1e4).toFixed(decimals)}cm²`;
    }
  } else {
    return `${sign}${raw.toFixed(decimals)}m²`;
  }
}

export function formatWattsPerKelvin(coeff: WattsPerKelvin, decimals: number = 1): string {
  return `${getRawValue(coeff).toFixed(decimals)}W/K`;
}

export function formatJoules(energy: Joules, decimals: number = 1): string {
  const raw = Math.abs(getRawValue(energy));
  const sign = getRawValue(energy) < 0 ? '-' : '';

  if (raw >= 1e9) {
    return `${sign}${(raw / 1e9).toFixed(decimals)}GJ`;
  } else if (raw >= 1e6) {
    return `${sign}${(raw / 1e6).toFixed(decimals)}MJ`;
  } else if (raw >= 1e3) {
    return `${sign}${(raw / 1e3).toFixed(decimals)}kJ`;
  } else {
    return `${sign}${raw.toFixed(decimals)}J`;
  }
}

export function formatKilojoules(energy: Kilojoules, decimals: number = 1): string {
  return formatJoules(kilojoulesToJoules(energy), decimals);
}

export function formatThermalCapacity(capacity: ThermalCapacity, decimals: number = 0): string {
  const raw = Math.abs(getRawValue(capacity));
  const sign = getRawValue(capacity) < 0 ? '-' : '';

  if (raw >= 1e9) {
    return `${sign}${(raw / 1e9).toFixed(decimals)}GJ/K`;
  } else if (raw >= 1e6) {
    return `${sign}${(raw / 1e6).toFixed(decimals)}MJ/K`;
  } else if (raw >= 1e3) {
    return `${sign}${(raw / 1e3).toFixed(decimals)}kJ/K`;
  } else {
    return `${sign}${raw.toFixed(decimals)}J/K`;
  }
}

export function formatCubicMeters(volume: CubicMeters, decimals: number = 1): string {
  const raw = Math.abs(getRawValue(volume));
  const sign = getRawValue(volume) < 0 ? '-' : '';

  if (raw < 0.001 && raw > 0) {
    return `${sign}${(raw * 1e6).toFixed(decimals)}mL`;
  } else if (raw < 1 && raw > 0) {
    return `${sign}${(raw * 1e3).toFixed(decimals)}L`;
  } else {
    return `${sign}${raw.toFixed(decimals)}m³`;
  }
}

export function formatMeters(length: Meters, decimals: number = 1): string {
  const raw = Math.abs(getRawValue(length));
  const sign = getRawValue(length) < 0 ? '-' : '';

  if (raw >= 1000) {
    return `${sign}${(raw / 1000).toFixed(decimals)}km`;
  } else if (raw < 0.01 && raw > 0) {
    return `${sign}${(raw * 1000).toFixed(decimals)}mm`;
  } else if (raw < 1 && raw > 0) {
    return `${sign}${(raw * 100).toFixed(decimals)}cm`;
  } else {
    return `${sign}${raw.toFixed(decimals)}m`;
  }
}

export function formatPercent(value: Percent, decimals: number = 1): string {
  return `${getRawValue(value).toFixed(decimals)}%`;
}

export function formatDegrees(angle: Degrees, decimals: number = 1): string {
  return `${getRawValue(angle).toFixed(decimals)}°`;
}

export function formatSeconds(time: Seconds, decimals: number = 1): string {
  const raw = Math.abs(getRawValue(time));
  const sign = getRawValue(time) < 0 ? '-' : '';

  if (raw >= 3600) {
    const hours = raw / 3600;
    return `${sign}${hours.toFixed(decimals)}h`;
  } else if (raw >= 60) {
    const minutes = raw / 60;
    return `${sign}${minutes.toFixed(decimals)}min`;
  } else {
    return `${sign}${raw.toFixed(decimals)}s`;
  }
}

export function formatKelvin(temp: Kelvin, decimals: number = 1): string {
  return `${getRawValue(temp).toFixed(decimals)}K`;
}

export function formatWattsPerSquareMeter(
  density: WattsPerSquareMeter,
  decimals: number = 1
): string {
  return `${getRawValue(density).toFixed(decimals)} W/m²`;
}

export function formatWattHoursPerSquareMeter(
  density: WattHoursPerSquareMeter,
  decimals: number = 1
): string {
  return `${getRawValue(density).toFixed(decimals)} Wh/m²`;
}

export function formatKilowattHoursPerSquareMeter(
  density: KilowattHoursPerSquareMeter,
  decimals: number = 1
): string {
  return `${getRawValue(density).toFixed(decimals)} kWh/m²`;
}

export function formatWattsPerMeterKelvin(
  coeff: WattsPerMeterKelvin,
  decimals: number = 1
): string {
  return `${getRawValue(coeff).toFixed(decimals)} W/(m·K)`;
}

export function formatWattsPerSquareMeterKelvin(
  coeff: WattsPerSquareMeterKelvin,
  decimals: number = 2
): string {
  return `${getRawValue(coeff).toFixed(decimals)} W/(m²·K)`;
}

export function formatDegreeHours(value: DegreeHours, decimals: number = 0): string {
  return `${getRawValue(value).toFixed(decimals)} °C·h`;
}
