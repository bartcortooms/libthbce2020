import { UsageType } from '../../core/building/types.js';
import { HOURS_PER_DAY, HOURS_PER_YEAR, scenarioTime } from '../../core/calendar/conventional-calendar.js';
import { SimulationMode } from '../../core/modes/types.js';
import { celsius, celsiusToKelvin, kelvin, kelvinToCelsius, type Kelvin } from '../../utils/units.js';
import type { GroupDhHour } from './group-dh.js';

/** A genuine Th-D weather record, after the site's altitude correction. */
export interface DhOutdoorHour {
  readonly endHour: number;
  readonly outdoorTemperature: Kelvin;
}

export interface DhAdaptiveComfortClimateInput {
  readonly mode: SimulationMode.TH_D;
  /** Explicitly prevents treating raw sea-level Te0 as the corrected site Te. */
  readonly temperatureBasis: 'SITE_CORRECTED';
  readonly hourlyWeather: readonly DhOutdoorHour[];
}

export interface DhAdaptiveComfortHour {
  readonly endHour: number;
  /** θrm, held constant over the UTC day, independently of legal time. */
  readonly rollingOutdoorTemperature: Kelvin;
  readonly adaptiveComfortPeriod: boolean;
}

export interface DhAdaptiveComfortClimateResult {
  readonly firstAdaptiveUtcDay: number;
  readonly lastAdaptiveUtcDay: number;
  readonly hourlyInputs: readonly DhAdaptiveComfortHour[];
}

export interface DhComfortScenarioHour {
  readonly endHour: number;
  readonly zoneOccupied: boolean;
  /** θiifr+, the occupied normal cooling setpoint, including unoccupied hours. */
  readonly occupiedCoolingSetpoint: Kelvin;
}

export interface ResidentialDhComfortInput extends DhAdaptiveComfortClimateInput {
  readonly groupId: string;
  readonly usage: UsageType.SINGLE_FAMILY_HOUSE | UsageType.COLLECTIVE_HOUSING;
  /** Explicit absence, not an unspecified/unknown correction of zero. */
  readonly comfortEnhancement: 'NONE';
  readonly hourlyScenarios: readonly DhComfortScenarioHour[];
}

export interface ResidentialDhComfortHour extends Omit<GroupDhHour, 'operativeTemperature'> {
  readonly rollingOutdoorTemperature: Kelvin;
}

export interface ResidentialDhComfortResult {
  readonly mode: SimulationMode.TH_D;
  readonly groupId: string;
  readonly firstAdaptiveUtcDay: number;
  readonly lastAdaptiveUtcDay: number;
  /** Still requires genuine Th-D end-step operative temperatures before DH aggregation. */
  readonly hourlyInputs: readonly ResidentialDhComfortHour[];
}

/** Raw §13.5 threshold; active equipment is evaluated later with physical history. */
export type ResidentialDhRawComfortInput = Omit<ResidentialDhComfortInput, 'comfortEnhancement'>;
export interface ResidentialDhRawComfortHour extends Omit<ResidentialDhComfortHour, 'correctedComfortTemperature'> {
  readonly rawComfortTemperature: Kelvin;
}
export interface ResidentialDhRawComfortResult extends Omit<ResidentialDhComfortResult, 'hourlyInputs'> {
  readonly hourlyInputs: readonly ResidentialDhRawComfortHour[];
}

function validateTemperature(value: Kelvin, field: string, endHour: number): void {
  if (!Number.isFinite(value)) {
    throw new Error(`DH end-hour ${endHour}: ${field} must be finite Kelvin.`);
  }
  kelvinToCelsius(value);
}

function validateEndHour(record: { readonly endHour: number }, expected: number): void {
  if (typeof record !== 'object' || record === null || record.endHour !== expected) {
    throw new Error(`DH requires an explicit ordered record for end-hour ${expected}.`);
  }
}

/**
 * Produce the climate inputs for terminal DH, from all 8760 genuine Th-D hours.
 *
 * REQ-046: §4.5.3.2.1 explicitly initializes the same θrm at j=1. This resolves
 * the contrary printed IHJ=1 condition in §3.1.3.6 using the duplicate definition,
 * not a guessed prior-December state. No-crossing years remain unsupported:
 * the published search does not assign boundaries in that case.
 *
 * @source ✅ Annexe III §§3.1.3.6–.8, §4.5.3.2.1, §13.5.3.3.
 */
export function calculateDhAdaptiveComfortClimate(
  input: DhAdaptiveComfortClimateInput
): DhAdaptiveComfortClimateResult {
  if (input.mode !== SimulationMode.TH_D || input.temperatureBasis !== 'SITE_CORRECTED') {
    throw new Error(
      'DH comfort climate requires explicit Th-D, site-corrected outdoor temperatures.'
    );
  }
  if (!Array.isArray(input.hourlyWeather) || input.hourlyWeather.length !== HOURS_PER_YEAR) {
    throw new Error(`DH comfort climate requires all ${HOURS_PER_YEAR} hourly weather records.`);
  }
  for (let index = 0; index < HOURS_PER_YEAR; index += 1) {
    const hour = input.hourlyWeather[index];
    validateEndHour(hour, index + 1);
    validateTemperature(hour.outdoorTemperature, 'outdoorTemperature', index + 1);
  }

  /** @source ✅ §4.5.3.2.1: θrm(j=1)=0°C; each following UTC day uses 0.8/0.2. */
  let rollingTemperature = celsiusToKelvin(celsius(0));
  /** @source ✅ §3.1.3.7: inclusive θrm >=16°C search. */
  const adaptiveBoundary = celsiusToKelvin(celsius(16));
  const dailyTemperatures: Kelvin[] = [];
  let firstAdaptiveUtcDay: number | undefined;
  let lastAdaptiveUtcDay: number | undefined;
  for (let dayIndex = 0; dayIndex < HOURS_PER_YEAR / HOURS_PER_DAY; dayIndex += 1) {
    if (dayIndex > 0) {
      // The incremental mean keeps Kelvin units and avoids a large absolute-temperature sum.
      let previousDayMean = input.hourlyWeather[(dayIndex - 1) * HOURS_PER_DAY].outdoorTemperature;
      for (let hourIndex = 1; hourIndex < HOURS_PER_DAY; hourIndex += 1) {
        const temperature =
          input.hourlyWeather[(dayIndex - 1) * HOURS_PER_DAY + hourIndex].outdoorTemperature;
        previousDayMean = kelvin(
          previousDayMean + (temperature - previousDayMean) / (hourIndex + 1)
        );
      }
      // Algebraically 0.8 θrm(j−1) + 0.2 θei,moy(j), in Kelvin.
      rollingTemperature = kelvin(
        rollingTemperature + 0.2 * (previousDayMean - rollingTemperature)
      );
    }
    dailyTemperatures.push(rollingTemperature);
    if (rollingTemperature >= adaptiveBoundary) {
      if (firstAdaptiveUtcDay === undefined) firstAdaptiveUtcDay = dayIndex + 1;
      lastAdaptiveUtcDay = dayIndex + 1;
    }
  }
  if (firstAdaptiveUtcDay === undefined || lastAdaptiveUtcDay === undefined) {
    throw new Error(
      'Unsupported DH adaptive period: no UTC day reaches θrm >=16°C; published search boundaries are undefined.'
    );
  }
  return {
    firstAdaptiveUtcDay,
    lastAdaptiveUtcDay,
    hourlyInputs: input.hourlyWeather.map(({ endHour }) => {
      const dayIndex = Math.floor((endHour - 1) / HOURS_PER_DAY);
      return {
        endHour,
        rollingOutdoorTemperature: dailyTemperatures[dayIndex],
        adaptiveComfortPeriod:
          dayIndex + 1 >= firstAdaptiveUtcDay && dayIndex + 1 <= lastAdaptiveUtcDay,
      };
    }),
  };
}

/**
 * Produce dwelling gate/threshold operands for the terminal DH contract.
 *
 * REQ-046: the daytime category-1 MAX is capped by the explicit prose at
 * θiifr+ +2°C; the printed cap expression itself is malformed in both carriers.
 * The occupied setpoint applies at night. This is the RAW threshold, before
 * any §13.5.3.5 sensation correction or AMB048 adaptive-control offset.
 *
 * @source ✅ Annexe III §13.5.3.3 Tables 343–344 and Eqs.2543–2544;
 * §13.5.3.5 Eq.2547; legal time: REQ-037.
 */
export function calculateResidentialDhRawComfortInputs(
  input: ResidentialDhRawComfortInput
): ResidentialDhRawComfortResult {
  if (typeof input.groupId !== 'string' || input.groupId.trim().length === 0) {
    throw new Error('DH comfort inputs require a nonempty groupId.');
  }
  if (
    input.usage !== UsageType.SINGLE_FAMILY_HOUSE &&
    input.usage !== UsageType.COLLECTIVE_HOUSING
  ) {
    throw new Error('DH comfort inputs currently support only individual or collective dwellings.');
  }
  if (!Array.isArray(input.hourlyScenarios) || input.hourlyScenarios.length !== HOURS_PER_YEAR) {
    throw new Error(`DH comfort inputs require all ${HOURS_PER_YEAR} hourly scenario records.`);
  }
  const climate = calculateDhAdaptiveComfortClimate(input);
  const hourlyInputs = climate.hourlyInputs.map((hour, index): ResidentialDhRawComfortHour => {
    const scenario = input.hourlyScenarios[index];
    validateEndHour(scenario, hour.endHour);
    if (typeof scenario.zoneOccupied !== 'boolean') {
      throw new Error(`DH end-hour ${hour.endHour} requires explicit Boolean zone occupancy.`);
    }
    validateTemperature(scenario.occupiedCoolingSetpoint, 'occupiedCoolingSetpoint', hour.endHour);
    // AMB-160: legal time at the start of the hour, so the day of Eq. 2544 runs from 7:00 to 23:00.
    const legalHour = scenarioTime(hour.endHour - 1).hourOfDay;
    let comfortTemperature = scenario.occupiedCoolingSetpoint;
    if (legalHour > 6 && legalHour <= 22) {
      // The affine law is defined in Celsius; convert explicitly at this boundary.
      const adaptiveTemperature = celsiusToKelvin(
        celsius(0.33 * kelvinToCelsius(hour.rollingOutdoorTemperature) + 20.8)
      );
      comfortTemperature = kelvin(
        Math.min(
          scenario.occupiedCoolingSetpoint + 2,
          Math.max(scenario.occupiedCoolingSetpoint, adaptiveTemperature)
        )
      );
    }
    return {
      ...hour,
      zoneOccupied: scenario.zoneOccupied,
      rawComfortTemperature: comfortTemperature,
    };
  });
  return {
    mode: SimulationMode.TH_D,
    groupId: input.groupId,
    firstAdaptiveUtcDay: climate.firstAdaptiveUtcDay,
    lastAdaptiveUtcDay: climate.lastAdaptiveUtcDay,
    hourlyInputs,
  };
}

/**
 * REQ-046: explicit NONE makes §13.5 Eq2547 an identity. Active equipment
 * belongs to its genuine hourly producer; it cannot be assigned zero here.
 * @source ✅ Annexe III §13.5.3.5 Eq2547.
 */
export function calculateResidentialDhComfortInputs(
  input: ResidentialDhComfortInput
): ResidentialDhComfortResult {
  if (input.comfortEnhancement !== 'NONE') {
    throw new Error(
      'DH comfort inputs require explicitly absent comfort-enhancement equipment (NONE).'
    );
  }
  const raw = calculateResidentialDhRawComfortInputs(input);
  return { ...raw, hourlyInputs: raw.hourlyInputs.map(({ rawComfortTemperature, ...hour }) => ({
    ...hour, correctedComfortTemperature: rawComfortTemperature,
  })) };
}
