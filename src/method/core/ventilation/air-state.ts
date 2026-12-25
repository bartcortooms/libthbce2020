import {
  Celsius,
  KilogramsPerCubicMeter,
  KilogramsPerKilogram,
  getRawValue,
  kilogramsPerKilogram,
  kilogramsPerCubicMeter,
} from '../../utils/units.js';
import type { WeatherData } from '../climate/types.js';
import { BBIO_CALCULATED_WATER_PROVENANCE, bbioCalculatedWater, type BbioCalculatedWater } from '../thermal-model/dh-moisture.js';
import { VENTILATION_CONSTANTS } from './types.js';
import {
  CONVENTIONAL_SITE_WE_PROVENANCE,
  ConventionalSiteWe,
  conventionalSiteWe,
} from '../climate/weather-humidity.js';

/** @source ✅ Annexe III §5.6.3.1.1, Eqs. 131-133 — rho(19 °C, dry) = 1.2 kg/m³. */
export const RHO_REF_KG_PER_M3 = 1.2;

/** @source ✅ Annexe III §5.6.3.1.1, Eqs. 131-133 — humidity-aware reference is 19 °C. */
export const HUMIDITY_AWARE_REFERENCE_TEMPERATURE_C = 19;

/** @source ✅ Annexe III §5.13.3.3, Eq. 255 — natural-opening dry-air reference is 19 °C. */
const NATURAL_OPENING_REFERENCE_TEMPERATURE_C = 19;

/** @source ✅ Annexe III §6.3 — CTA/double-flow dry-air reference is 20 °C. */
const CTA_DRY_REFERENCE_TEMPERATURE_C = 20;

/** @source ✅ Annexe III §5.6.3.1.1, Table 21 and Eqs. 131-133 — M_air / M_water = 28.976 / 18. The table wraps the last digit. */
const AIR_TO_WATER_MOLAR_MASS_RATIO = 28.976 / 18;

/** @source ✅ Annexe III §5.6.3.1.1 and §5.13.3.3 — conventional reference density. */
export const REFERENCE_AIR_DENSITY = kilogramsPerCubicMeter(RHO_REF_KG_PER_M3);

export type HumidityAwareAirRole = 'external' | 'internal' | 'supply';
export type DryAirRole = 'natural-opening-external' | 'cta-air' | 'supply-fan-air';
export type VentilationHumidityRatio = KilogramsPerKilogram | ConventionalSiteWe | BbioCalculatedWater;
export type HumidityRatioProvenance =
  | 'generic-nonnegative-kg-per-kg'
  | typeof CONVENTIONAL_SITE_WE_PROVENANCE
  | typeof BBIO_CALCULATED_WATER_PROVENANCE;

export type AirDensityConvention =
  | 'annex-iii-5.6-humidity-aware-19c'
  | 'annex-iii-5.13-dry-19c'
  | 'annex-iii-6.3-dry-20c'
  | 'annex-iii-6.5-dry-19c';

export interface HumidityAwareAirState<Role extends HumidityAwareAirRole> {
  readonly role: Role;
  readonly densityConvention: 'annex-iii-5.6-humidity-aware-19c';
  readonly sourceEquation: '131' | '132' | '133';
  readonly temperature: Celsius;
  readonly humidityRatio: VentilationHumidityRatio;
  readonly humidityRatioProvenance: HumidityRatioProvenance;
  readonly density: KilogramsPerCubicMeter;
}

export interface DryAirState<Role extends DryAirRole> {
  readonly role: Role;
  readonly densityConvention: 'annex-iii-5.13-dry-19c' | 'annex-iii-6.3-dry-20c' | 'annex-iii-6.5-dry-19c';
  readonly sourceEquation: '255' | '6.3-dry-air' | '670';
  readonly temperature: Celsius;
  readonly density: KilogramsPerCubicMeter;
}

export type VentilationAirState =
  | HumidityAwareAirState<HumidityAwareAirRole>
  | DryAirState<DryAirRole>;

export interface AirStateDiagnostic {
  readonly role: HumidityAwareAirRole | DryAirRole;
  readonly densityConvention: AirDensityConvention;
  readonly sourceEquation:
    | HumidityAwareAirState<HumidityAwareAirRole>['sourceEquation']
    | DryAirState<DryAirRole>['sourceEquation'];
  readonly temperatureC: number;
  readonly humidityRatioKgPerKg?: number;
  readonly humidityRatioProvenance?: HumidityRatioProvenance;
  readonly densityKgPerM3: number;
}

function humidityAwareDensity(
  temperature: Celsius,
  humidityRatio: VentilationHumidityRatio,
  provenance: HumidityRatioProvenance
): KilogramsPerCubicMeter {
  const theta = getRawValue(temperature);
  // Validate at the component boundary as well as in the branded constructor:
  // callers crossing JavaScript/JSON boundaries can bypass TypeScript brands.
  const omega = humidityRatio as unknown as number;
  if (provenance === CONVENTIONAL_SITE_WE_PROVENANCE) {
    conventionalSiteWe(omega, 'at the §5.6 humidity-aware air-state boundary');
  } else if (provenance === BBIO_CALCULATED_WATER_PROVENANCE) {
    bbioCalculatedWater(omega);
    const numerator = 1 + omega;
    const denominator = 1 + omega * AIR_TO_WATER_MOLAR_MASS_RATIO;
    const heatCapacity = VENTILATION_CONSTANTS.AIR_SPECIFIC_HEAT + VENTILATION_CONSTANTS.WATER_VAPOR_SPECIFIC_HEAT * omega;
    if (![numerator, denominator, heatCapacity].every(value => Number.isFinite(value) && value > 0)) {
      throw new Error('Calculated Bbio water requires positive finite Eq132 factors and moist-air heat capacity.');
    }
  } else if (!Number.isFinite(omega) || omega < 0) {
    throw new Error(
      `Generic humidity-aware air state requires a finite, non-negative humidity ratio in kg/kg; got ${omega}`
    );
  }
  const temperatureFactor = (273 + HUMIDITY_AWARE_REFERENCE_TEMPERATURE_C) / (273 + theta);
  const humidityFactor = (1 + omega) / (1 + omega * AIR_TO_WATER_MOLAR_MASS_RATIO);
  return kilogramsPerCubicMeter(RHO_REF_KG_PER_M3 * temperatureFactor * humidityFactor);
}

function humidityAwareState<Role extends HumidityAwareAirRole>(
  role: Role,
  sourceEquation: HumidityAwareAirState<Role>['sourceEquation'],
  temperature: Celsius,
  humidityRatio: VentilationHumidityRatio,
  humidityRatioProvenance: HumidityRatioProvenance
): HumidityAwareAirState<Role> {
  return {
    role,
    densityConvention: 'annex-iii-5.6-humidity-aware-19c',
    sourceEquation,
    temperature,
    humidityRatio,
    humidityRatioProvenance,
    density: humidityAwareDensity(temperature, humidityRatio, humidityRatioProvenance),
  };
}

/** Annexe III §5.6.3.1.1 Eq. 131. */
export function createExternalAirState(
  temperature: Celsius,
  humidityRatio: KilogramsPerKilogram
): HumidityAwareAirState<'external'> {
  return humidityAwareState(
    'external',
    '131',
    temperature,
    humidityRatio,
    'generic-nonnegative-kg-per-kg'
  );
}

/** Annexe III §§3.1.3.4 and 5.6.3.1.1 Eq. 131. */
export function createConventionalExternalAirState(
  temperature: Celsius,
  humidityRatio: ConventionalSiteWe
): HumidityAwareAirState<'external'> {
  const checked = conventionalSiteWe(
    getRawValue(humidityRatio),
    'at the Eq. 131 external-air boundary'
  );
  return humidityAwareState(
    'external',
    '131',
    temperature,
    checked,
    CONVENTIONAL_SITE_WE_PROVENANCE
  );
}

/**
 * Annexe III §5.6.3.1.1 Eq. 132.
 *
 * Humidity is deliberately mandatory and generic input remains nonnegative.
 * Calculated Bbio successors have their own constructor below; outdoor/dry
 * air cannot substitute for the actual owned group predecessor.
 */
export function createInternalAirState(
  temperature: Celsius,
  humidityRatio: KilogramsPerKilogram
): HumidityAwareAirState<'internal'> {
  return humidityAwareState(
    'internal',
    '132',
    temperature,
    humidityRatio,
    'generic-nonnegative-kg-per-kg'
  );
}

/** Annexe III §8.3.3.3 h+1 note and §5.6.3.1.1 Eq132, for calculated water. */
export function createBbioInternalAirState(
  temperature: Celsius,
  humidityRatio: BbioCalculatedWater
): HumidityAwareAirState<'internal'> {
  return humidityAwareState('internal', '132', temperature, bbioCalculatedWater(humidityRatio),
    BBIO_CALCULATED_WATER_PROVENANCE);
}

/** Preserve the actual previous-water lineage while replacing its thermal operand. */
export function createInternalAirStateFromPrevious(
  temperature: Celsius,
  previous: HumidityAwareAirState<'internal'>
): HumidityAwareAirState<'internal'> {
  if (previous.role !== 'internal' || previous.sourceEquation !== '132' ||
      previous.densityConvention !== 'annex-iii-5.6-humidity-aware-19c') {
    throw new Error('Internal air temperature replacement requires an owned Eq132 predecessor.');
  }
  if (previous.humidityRatioProvenance === BBIO_CALCULATED_WATER_PROVENANCE) {
    return createBbioInternalAirState(temperature, bbioCalculatedWater(getRawValue(previous.humidityRatio)));
  }
  if (previous.humidityRatioProvenance !== 'generic-nonnegative-kg-per-kg') {
    throw new Error('Internal air temperature replacement requires generic or calculated Bbio water.');
  }
  return createInternalAirState(temperature, kilogramsPerKilogram(getRawValue(previous.humidityRatio)));
}

/** Annexe III §5.6.3.1.1 Eq. 133. */
export function createSupplyAirState(
  temperature: Celsius,
  humidityRatio: KilogramsPerKilogram
): HumidityAwareAirState<'supply'> {
  return humidityAwareState(
    'supply',
    '133',
    temperature,
    humidityRatio,
    'generic-nonnegative-kg-per-kg'
  );
}

/** Annexe III §§3.1.3.4, 5.6.3.1.1 Eq. 133 and 6.1.3.3 Eq. 381. */
export function createConventionalSupplyAirState(
  temperature: Celsius,
  humidityRatio: ConventionalSiteWe
): HumidityAwareAirState<'supply'> {
  const checked = conventionalSiteWe(
    getRawValue(humidityRatio),
    'at the Eq. 133 supply-air boundary'
  );
  return humidityAwareState(
    'supply',
    '133',
    temperature,
    checked,
    CONVENTIONAL_SITE_WE_PROVENANCE
  );
}

/** Annexe III §6.1.3.3 Eq. 381: copy exterior `we` to the supply role. */
export function createSupplyAirStateFromExternal(
  temperature: Celsius,
  externalAir: HumidityAwareAirState<'external'>
): HumidityAwareAirState<'supply'> {
  const value = getRawValue(externalAir.humidityRatio);
  if (externalAir.humidityRatioProvenance === CONVENTIONAL_SITE_WE_PROVENANCE) {
    return createConventionalSupplyAirState(
      temperature,
      conventionalSiteWe(value, 'while copying exterior we through Eq. 381')
    );
  }
  return createSupplyAirState(temperature, kilogramsPerKilogram(value));
}

/**
 * Convert an hourly weather record to the exact Eq. 131 role without
 * inferring humidity provenance from its numeric value.
 */
export function createWeatherExternalAirState(
  weather: Pick<WeatherData, 'hour' | 'temperature' | 'humidityRatio' | 'humidityRatioSource'>
): HumidityAwareAirState<'external'> {
  const value = getRawValue(weather.humidityRatio);
  if (weather.humidityRatioSource === CONVENTIONAL_SITE_WE_PROVENANCE) {
    return createConventionalExternalAirState(
      weather.temperature,
      conventionalSiteWe(value, `at weather hour ${weather.hour}`)
    );
  }
  return createExternalAirState(weather.temperature, kilogramsPerKilogram(value));
}

/** Annexe III §5.13.3.3 Eq. 255: dry-air window-opening convention at 19 °C. */
export function createNaturalOpeningExternalAirState(
  temperature: Celsius
): DryAirState<'natural-opening-external'> {
  const theta = getRawValue(temperature);
  return {
    role: 'natural-opening-external',
    densityConvention: 'annex-iii-5.13-dry-19c',
    sourceEquation: '255',
    temperature,
    density: kilogramsPerCubicMeter(
      RHO_REF_KG_PER_M3 * ((273 + NATURAL_OPENING_REFERENCE_TEMPERATURE_C) / (273 + theta))
    ),
  };
}

/** Annexe III §6.3 CTA/double-flow dry-air convention at 20 °C. */
export function createCtaDryAirState(temperature: Celsius): DryAirState<'cta-air'> {
  const theta = getRawValue(temperature);
  return {
    role: 'cta-air',
    densityConvention: 'annex-iii-6.3-dry-20c',
    sourceEquation: '6.3-dry-air',
    temperature,
    density: kilogramsPerCubicMeter(
      RHO_REF_KG_PER_M3 * ((273 + CTA_DRY_REFERENCE_TEMPERATURE_C) / (273 + theta))
    ),
  };
}

/** Annexe III §6.5 Eq. 670, p. 410: air blown in by a system without extraction, dry, at 19 °C. */
export function createSupplyFanDryAirState(temperature: Celsius): DryAirState<'supply-fan-air'> {
  return {
    role: 'supply-fan-air', densityConvention: 'annex-iii-6.5-dry-19c', sourceEquation: '670', temperature,
    density: kilogramsPerCubicMeter(
      RHO_REF_KG_PER_M3 * ((273 + NATURAL_OPENING_REFERENCE_TEMPERATURE_C) / (273 + getRawValue(temperature)))
    ),
  };
}

export function toAirStateDiagnostic(state: VentilationAirState): AirStateDiagnostic {
  const diagnostic: AirStateDiagnostic = {
    role: state.role,
    densityConvention: state.densityConvention,
    sourceEquation: state.sourceEquation,
    temperatureC: getRawValue(state.temperature),
    densityKgPerM3: getRawValue(state.density),
  };
  if ('humidityRatio' in state) {
    return {
      ...diagnostic,
      humidityRatioKgPerKg: getRawValue(state.humidityRatio),
      humidityRatioProvenance: state.humidityRatioProvenance,
    };
  }
  return diagnostic;
}
