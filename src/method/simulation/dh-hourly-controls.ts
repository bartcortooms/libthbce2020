/** REQ-046 / REQ-050: conventional controls of homes, offices and teaching prepared for genuine Th-D. */
import type { UsageType, Zone } from '../core/building/types.js';
import { HOURS_PER_YEAR, scenarioTime } from '../core/calendar/conventional-calendar.js';
import type { AnnualWeatherData } from '../core/climate/types.js';
import { referenceWeekOccupiedHours } from '../core/internal-gains/conventional-scenario.js';
import { hasSummer, isHome, useScenario, type UseWithSummer } from '../core/internal-gains/use-scenarios.js';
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
  readonly occupied: (dayOfYear: number, hourOfDay: number) => boolean;
  readonly heatingC: (dayOfYear: number, hourOfDay: number) => Celsius;
  readonly coolingC: (dayOfYear: number, hourOfDay: number) => Celsius;
  /** The setpoint in normal use. */
  readonly normalCoolingC: Celsius;
}
/** In normal use, in a stop of less than 48 hours and in a longer one. */
const ofState = (scenario: number, normal: Celsius, reducedShort: Celsius, reducedLong: Celsius) => scenario === 1 ? normal : scenario === 0 ? reducedShort : reducedLong;
const { heating, cooling } = RESIDENTIAL_SETPOINTS;
const homes: Timetable = { occupied: getResidentialZoneOccupancy, normalCoolingC: cooling.comfort,
  heatingC: (day, hour) => ofState(getResidentialSetpointScenario(day, hour), heating.comfort, heating.reducedShort, heating.reducedLong),
  coolingC: (day, hour) => ofState(getResidentialSetpointScenario(day, hour), cooling.comfort, cooling.reducedShort, cooling.reducedLong) };
function timetableOf(usage: UsageType.SINGLE_FAMILY_HOUSE | UsageType.COLLECTIVE_HOUSING | UseWithSummer): Timetable {
  if (isHome(usage)) return homes;
  const use = useScenario(usage);
  return { occupied: use.isOccupied, heatingC: use.heatingSetpoint, coolingC: use.coolingSetpoint, normalCoolingC: use.normalSetpoints().cooling };
}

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
      !(isHome(input.zone.usage) || hasSummer(input.zone.usage))) {
    throw new Error('DH hourly controls require a named zone of homes, offices or teaching.');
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
  const { occupied, heatingC, coolingC, normalCoolingC } = timetableOf(usage);
  const scenarios = weather.map(({ endHour }) => {
    const { dayOfYear, hourOfDay } = scenarioTime(endHour - 1);
    return {
      endHour, zoneOccupied: occupied(dayOfYear, hourOfDay),
      heatingSetpointC: heatingC(dayOfYear, hourOfDay),
      coolingSetpointC: coolingC(dayOfYear, hourOfDay),
      // §13.5 always uses the occupied normal target, including absent hours.
      occupiedCoolingSetpoint: celsiusToKelvin(normalCoolingC),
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
