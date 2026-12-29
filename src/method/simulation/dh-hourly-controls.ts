/** REQ-046 / REQ-050: conventional controls of homes and offices prepared for genuine Th-D. */
import { UsageType, type Zone } from '../core/building/types.js';
import { HOURS_PER_YEAR, scenarioTime } from '../core/calendar/conventional-calendar.js';
import type { AnnualWeatherData } from '../core/climate/types.js';
import { BUREAUX_SETPOINTS, getBureauxSetpointScenario, getBureauxZoneOccupancy } from '../core/internal-gains/bureaux-scenario.js';
import { referenceWeekOccupiedHours } from '../core/internal-gains/conventional-scenario.js';
import { getResidentialSetpointScenario, getResidentialZoneOccupancy } from '../core/internal-gains/schedule-matrices.js';
import { SimulationMode } from '../core/modes/types.js';
import type { DhSeasonHourControl } from '../core/seasonal/season-authorization-thd.js';
import { calculateResidentialDhRawComfortInputs } from '../indicators/dh/comfort-inputs.js';
import { RESIDENTIAL_SETPOINTS } from '../utils/residential-setpoints.js';
import { celsiusToKelvin, type Celsius, type Kelvin } from '../utils/units.js';

export interface ResidentialDhHourlyControlInput {
  readonly mode: SimulationMode.TH_D;
  readonly weather: AnnualWeatherData;
  /** Weather has already received the site's altitude correction exactly once. */
  readonly temperatureBasis: 'SITE_CORRECTED';
  readonly zone: Pick<Zone, 'id' | 'usage'>;
  readonly groupId: string;
}

export interface PreparedDhControlHour extends DhSeasonHourControl {
  readonly iteration: number;
  readonly endHour: number;
  readonly zoneOccupied: boolean;
  readonly heatingSetpointKelvin: Kelvin;
  readonly coolingSetpointKelvin: Kelvin;
  readonly occupiedCoolingSetpointKelvin: Kelvin;
  readonly rawComfortTemperatureKelvin: Kelvin;
  readonly rollingOutdoorTemperatureKelvin: Kelvin;
}

export interface PreparedResidentialDhControls {
  readonly mode: SimulationMode.TH_D;
  readonly zoneId: string;
  readonly groupId: string;
  readonly nbHOccRef: number;
  readonly firstAdaptiveUtcDay: number;
  readonly lastAdaptiveUtcDay: number;
  /** UTC array index is iteration; endHour is iteration+1. */
  readonly hourlyControls: readonly PreparedDhControlHour[];
}

interface Timetable {
  readonly scenario: (dayOfYear: number, hourOfDay: number) => number;
  readonly occupied: (dayOfYear: number, hourOfDay: number) => boolean;
  /** Setpoints in normal use, in a stop of less than 48 hours and in a longer one. */
  readonly heating: readonly [Celsius, Celsius, Celsius];
  readonly cooling: readonly [Celsius, Celsius, Celsius];
}
const homes: Timetable = { scenario: getResidentialSetpointScenario, occupied: getResidentialZoneOccupancy,
  heating: [RESIDENTIAL_SETPOINTS.heating.comfort, RESIDENTIAL_SETPOINTS.heating.reducedShort, RESIDENTIAL_SETPOINTS.heating.reducedLong],
  cooling: [RESIDENTIAL_SETPOINTS.cooling.comfort, RESIDENTIAL_SETPOINTS.cooling.reducedShort, RESIDENTIAL_SETPOINTS.cooling.reducedLong] };
const offices: Timetable = { scenario: getBureauxSetpointScenario, occupied: getBureauxZoneOccupancy,
  heating: [BUREAUX_SETPOINTS.heating.normal, BUREAUX_SETPOINTS.heating.reducedShort, BUREAUX_SETPOINTS.heating.reducedLong],
  cooling: [BUREAUX_SETPOINTS.cooling.normal, BUREAUX_SETPOINTS.cooling.reducedShort, BUREAUX_SETPOINTS.cooling.reducedLong] };
type TimetabledUsage = UsageType.SINGLE_FAMILY_HOUSE | UsageType.COLLECTIVE_HOUSING | UsageType.OFFICE;
const timetables: Readonly<Record<TimetabledUsage, Timetable>> =
  { [UsageType.SINGLE_FAMILY_HOUSE]: homes, [UsageType.COLLECTIVE_HOUSING]: homes, [UsageType.OFFICE]: offices };
const isTimetabled = (usage: UsageType): usage is TimetabledUsage => usage in timetables;

/**
 * @source ✅ Annexe III §2.1.1.3 and ch15 residential scenario tables;
 * §4.1.3.6.1 Eq30, §4.1.3.6.11 Eq49, §4.6 Eq66; §13.5.3.3–.5.
 * This composes the shared scenario tables and REQ046 comfort equations.
 * It does not run a Bbio simulation, infer weather-file identity from its
 * numbers, or apply a sensation correction before actual equipment is evaluated.
 */
export function prepareResidentialDhHourlyControls(
  input: ResidentialDhHourlyControlInput
): PreparedResidentialDhControls {
  if (input === undefined || input === null || input.mode !== SimulationMode.TH_D ||
      input.temperatureBasis !== 'SITE_CORRECTED') {
    throw new Error('DH hourly controls require explicit Th-D and site-corrected annual weather.');
  }
  if (input.zone === undefined || input.zone === null || typeof input.zone.id !== 'string' ||
      input.zone.id.trim().length === 0 ||
      !isTimetabled(input.zone.usage)) {
    throw new Error('DH hourly controls require a named zone of homes or offices.');
  }
  const usage = input.zone.usage;
  if (input.weather === undefined || input.weather === null || !Array.isArray(input.weather.data) ||
      input.weather.data.length !== HOURS_PER_YEAR) {
    throw new Error('DH hourly controls require exactly8760 ordered site-corrected weather hours.');
  }
  const weather = Array.from(input.weather.data, (record, iteration) => {
    if (record === undefined || record === null || record.hour !== iteration || !Number.isFinite(record.temperature)) {
      throw new Error(`DH hourly controls require weather hour ${iteration} with finite site temperature.`);
    }
    return { endHour: iteration + 1, outdoorTemperature: celsiusToKelvin(record.temperature) };
  });
  const { scenario, occupied, heating, cooling } = timetables[usage];
  const scenarios = weather.map(({ endHour }) => {
    const { dayOfYear, hourOfDay } = scenarioTime(endHour - 1);
    const selector = scenario(dayOfYear, hourOfDay);
    const period = selector === 1 ? 0 : selector === 0 ? 1 : 2;
    return {
      endHour, zoneOccupied: occupied(dayOfYear, hourOfDay),
      heatingSetpointC: heating[period],
      coolingSetpointC: cooling[period],
      // §13.5 always uses the occupied normal target, including absent hours.
      occupiedCoolingSetpoint: celsiusToKelvin(cooling[0]),
    };
  });
  const comfort = calculateResidentialDhRawComfortInputs({
    mode: input.mode, groupId: input.groupId, usage,
    temperatureBasis: input.temperatureBasis,
    hourlyWeather: weather, hourlyScenarios: scenarios,
  });
  return {
    mode: input.mode, groupId: input.groupId, zoneId: input.zone.id,
    nbHOccRef: referenceWeekOccupiedHours(usage),
    firstAdaptiveUtcDay: comfort.firstAdaptiveUtcDay, lastAdaptiveUtcDay: comfort.lastAdaptiveUtcDay,
    hourlyControls: comfort.hourlyInputs.map((hour, iteration) => ({
      iteration, endHour: hour.endHour, zoneOccupied: hour.zoneOccupied,
      adaptivePeriod: hour.adaptiveComfortPeriod,
      heatingSetpointC: scenarios[iteration].heatingSetpointC,
      coolingSetpointC: scenarios[iteration].coolingSetpointC,
      heatingSetpointKelvin: celsiusToKelvin(scenarios[iteration].heatingSetpointC),
      coolingSetpointKelvin: celsiusToKelvin(scenarios[iteration].coolingSetpointC),
      occupiedCoolingSetpointKelvin: scenarios[iteration].occupiedCoolingSetpoint,
      rawComfortTemperatureKelvin: hour.rawComfortTemperature,
      rollingOutdoorTemperatureKelvin: hour.rollingOutdoorTemperature,
    })),
  };
}
