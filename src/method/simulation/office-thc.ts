/**
 * The energy that one group of offices uses in a year: heating, hot water, lamps and fans, and the appliances beside them.
 * @source ✅ Annexe III, calculation Th-C. The parts of the hour are those of the year of a home (residential-thc-hour.ts): the season of the group and that of
 * its equipment from the next day, the restart after an absence (§8.5), the heaters (§8.1 and §8.18) and hot water (§9.5 to §9.10).
 * What differs is the timetable, the installed lamps and the ventilation. Interpretations: AMB-385 to AMB-389, AMB-396, AMB-397 and AMB-398.
 */
import type { Building } from '../core/building/types.js';
import { HOURS_PER_YEAR, scenarioTime } from '../core/calendar/conventional-calendar.js';
import type { AnnualWeatherData } from '../core/climate/types.js';
import { BUREAUX_REFERENCE_WEEK_OCCUPIED_HOURS, BUREAUX_SETPOINTS, getBureauxSetpointScenario, getBureauxVentilationIndicator, getBureauxZoneOccupancy } from '../core/internal-gains/bureaux-scenario.js';
import { DhOperativeDayMaximum } from '../core/solar/dh-manual-shutter.js';
import { saisonGpmFromSeasonType } from '../core/solar/gpm-control.js';
import { bbioCalculatedWater, calculateDhMoistureHour } from '../core/thermal-model/dh-moisture.js';
import { calculateThCHeatingStep, resolveThCDailyInertia } from '../core/thermal-model/thc-heating-step.js';
import { createBbioInternalAirState, createWeatherExternalAirState } from '../core/ventilation/air-state.js';
import { prepareThCBayOpenings } from '../core/ventilation/dh-bay-opening.js';
import { prepareOfficeVentilation } from '../core/ventilation/office-ventilation.js';
import { CalculationMode } from '../utils/constants.js';
import { celsius, celsiusToKelvin, kelvinToCelsius, kilogramsPerKilogram, metersPerSecond, squareMeters, watts, wattsPerKelvin, type Celsius } from '../utils/units.js';
import { ModuleIntegrator } from './module-integrator.js';
import { START_C, type OfficeEquipment } from './office-dh.js';
import { NO_HEAT, prepareOfficeHeating } from './office-heating.js';
import { prepareOfficeHotWater } from './office-hot-water.js';
import { moistureOf, openingWindows, prepareOfficeRooms, requireOffice, withoutCooling } from './office-hour.js';
import { thcBayHeatingSeasonWithoutCooling } from './residential-thc-hour.js';
import { calculateThCHeatingRelaunch, ResidentialThCSeason, resolveThCHeatingProgramming, type ThCTimetable } from './thc-hourly-controls.js';

/** Wh of electricity by use, and the heat from a network. */
export interface OfficeUses { readonly heating: number; readonly hotWater: number; readonly lighting: number; readonly ventilation: number; readonly pumps: number; readonly appliances: number; readonly networkHeat: number }
export interface OfficeEnergyHour {
  readonly hour: number;
  readonly uses: OfficeUses;
  readonly heatingSeason: boolean;
  readonly restarting: boolean;
  readonly heatingAskedWh: number;
  readonly heatingGivenWh: number;
  /** What the coil of the ventilation unit asks for the supplied air. It is not in `heatingAskedWh`. */
  readonly suppliedAirAskedWh: number;
  readonly hotWater: ReturnType<ReturnType<typeof prepareOfficeHotWater>['advance']>;
  readonly unitRuns: boolean;
  readonly end: { readonly airC: number; readonly massC: number; readonly operativeC: number };
}

/** °C and hours of offices, for the season and the restart. */
export const officeTimetable = (): ThCTimetable => ({
  referenceWeekOccupiedHours: BUREAUX_REFERENCE_WEEK_OCCUPIED_HOURS, heatingC: BUREAUX_SETPOINTS.heating.normal, coolingC: BUREAUX_SETPOINTS.cooling.normal,
  at(iteration) {
    // After the last hour of the year comes the first one again (AMB-398).
    const { dayOfYear, hourOfDay } = scenarioTime(iteration % HOURS_PER_YEAR), selector = getBureauxSetpointScenario(dayOfYear, hourOfDay);
    const period = selector === 1 ? 'normal' : selector === 0 ? 'reducedShort' : 'reducedLong';
    return { selector, occupied: getBureauxZoneOccupancy(dayOfYear, hourOfDay), heating: BUREAUX_SETPOINTS.heating[period], cooling: BUREAUX_SETPOINTS.cooling[period] };
  }
});

/** Refuses equipment whose use of energy is not calculated. */
export function requireOfficeEnergy(actual: Building, { heating, hotWater, ventilation: { unit } }: OfficeEquipment) {
  const group = requireOffice(actual, 'Cep');
  if (actual.zones[0].isCooled) throw new Error('The Cep of offices with cooling is not calculated yet.');
  if (heating === undefined || hotWater === undefined) throw new Error('The Cep of offices needs their heating and their hot water.');
  if ((unit !== 'NONE' && unit.preheating !== undefined) !== (heating.kind === 'HEAT_NETWORK' && heating.airUnit !== undefined)) {
    throw new Error('The coil that warms the supplied air needs a circuit on a heat network: give officeEquipment.ventilation.unit.preheating and officeEquipment.heating.airUnit together.');
  }
  return { group, heating, hotWater };
}

export function calculateOfficeEnergyYear({ building: actual, weather, equipment }: { readonly building: Building; readonly weather: AnnualWeatherData; readonly equipment: OfficeEquipment },
  onHour?: (hour: OfficeEnergyHour) => void): OfficeUses {
  const { group, heating: declared, hotWater } = requireOfficeEnergy(actual, equipment), groupId = group.id, building = withoutCooling(actual), timetable = officeTimetable();
  const inertia = { id: groupId, area: squareMeters(group.area), inertiaClass: group.inertiaClass, ...(group.customInertia ? { customInertia: group.customInertia } : {}) };
  const { programming } = resolveThCHeatingProgramming({ kind: declared.restart, exteriorBaseTemperature: { kind: 'SOURCE_DEPARTMENT_ALTITUDE' } }, building.location);
  const season = new ResidentialThCSeason(group.area, [], 0, 'UNCOOLED', weather.data.map<number>(row => row.temperature), undefined, undefined, timetable);
  const integrator = new ModuleIntegrator(building, weather, undefined, CalculationMode.TH_C), rooms = prepareOfficeRooms(building, resolveThCDailyInertia(inertia), equipment);
  const windows = openingWindows(building.envelope.windows, groupId);
  const openings = prepareThCBayOpenings(building, windows, { endHour: 0, states: windows === 'NONE' ? [] : windows.bayIds.map(bayId => ({ groupId, bayId, endHour: 0, interval: { lower: 0, upper: 0 } })) }, undefined, equipment.automaticWindows);
  const ventilation = prepareOfficeVentilation(equipment.ventilation), dayMaximum = new DhOperativeDayMaximum({ groupId }), water = prepareOfficeHotWater(hotWater, group, 'TH_C');
  const heaters = prepareOfficeHeating(declared, equipment.heatingEmitter, group, building.location);

  const from = equipment.start ?? { airC: START_C, surfaceC: START_C, massC: START_C, operativeC: START_C, humidityKgPerKg: Math.max(0, weather.getHour(0).humidityRatio) };
  let thermal = { endHour: 0, air: celsiusToKelvin(celsius(from.airC)), resolution: celsiusToKelvin(celsius(from.surfaceC)), mass: celsiusToKelvin(celsius(from.massC)) };
  let humidity: Parameters<typeof calculateDhMoistureHour>[0]['previous']['humidity'] = kilogramsPerKilogram(from.humidityKgPerKg);
  let operative = celsiusToKelvin(celsius(from.operativeC)), target: Celsius = celsius(0), tank = water.start, fanHeat = 0, pipeHeat: { readonly convective: number; readonly radiative: number } = NO_HEAT;
  const total = { heating: 0, hotWater: 0, lighting: 0, ventilation: 0, pumps: 0, appliances: 0, networkHeat: 0 };

  for (let iteration = 0; iteration < weather.data.length; iteration++) {
    const endHour = iteration + 1, previous = { endHour: iteration, operativeTemperature: operative }, climate = weather.getHour(iteration), { dayOfYear, hourOfDay } = scenarioTime(iteration), control = timetable.at(iteration);
    const own = season.getAuthorization(), { authorized } = season.effectiveForNextHour(), outdoor = celsiusToKelvin(climate.temperature);
    const restart = calculateThCHeatingRelaunch({ endHour, programming, effectiveHeatingAuthorized: authorized, outdoorTemperature: climate.temperature, previous: { endHour: iteration, target },
      scenarioLookahead: Array.from({ length: 7 }, (_, offset) => timetable.at(iteration + offset).selector) }, timetable);
    target = restart.target;
    integrator.setPrevDayMaxOperative(new Map([[groupId, dayMaximum.advance({ groupId, endHour, previous })]]));
    integrator.setPrevHourOperative(new Map([[groupId, kelvinToCelsius(operative)]]));
    const solar = integrator.calculateSolarGains(iteration, climate, new Map([[groupId, saisonGpmFromSeasonType(own.seasonType)]])).byGroup.get(groupId)!;
    const gains = rooms.routeGains(iteration, integrator, solar, { convective: watts(tank.recovered.convective + pipeHeat.convective), radiative: watts(tank.recovered.radiative + pipeHeat.radiative) });
    // AMB-077: windows follow the season of the group itself.
    const opened = openings?.advance({ groupId, endHour, previousOperative: { endHour: iteration, temperature: operative }, previousAir: { endHour: iteration, temperature: thermal.air },
      outdoorTemperature: outdoor, windSpeed: metersPerSecond(climate.windSpeed), legalHour: hourOfDay, occupied: control.occupied, isHeatingSeasonWithoutCooling: thcBayHeatingSeasonWithoutCooling(own), inCoolingSeason: false,
      occupiedCoolingSetpoint: celsiusToKelvin(timetable.coolingC), pm1Closures: openings.protectedBays.map(bay => integrator.getThCProtectedRprot(endHour, groupId, bay)) });
    const previousAir = createBbioInternalAirState(kelvinToCelsius(thermal.air), bbioCalculatedWater(humidity)), externalAir = createWeatherExternalAirState(climate);
    const supplied = ventilation.advance({ hour: endHour, externalAir, previousAir, previousOperativeC: kelvinToCelsius(operative), inUse: getBureauxVentilationIndicator(dayOfYear, hourOfDay), legalHour: hourOfDay,
      heatingSeason: authorized, coolingSeason: season.inSeasonAsIfCooled() }); // Eq. 411: passive cooling has a season in offices without cooling too.
    const air = rooms.balanceAir({ hour: endHour, climate, externalAir, previousAir, ventilation: supplied, throughWindowsKgPerS: opened?.massFlowKgPerS ?? 0 });
    const heating = calculateThCHeatingStep({ groupId, endHour, inertia, previous: thermal, externalTemperature: outdoor,
      externalConductances: { Hgei: wattsPerKelvin(air.heatCapacityFlow), Hges: gains.Hges, ...rooms.massSource },
      baseFluxes: { φi: watts(gains.airW + fanHeat + air.enteringAirCorrectionW), φs: gains.surfaceW, φmq: gains.massW, φsl: watts(solar.fs2 + solar.ftvc), φsh: solar.envelopeRadiation },
      emitter: heaters.emitter, heatingSetpoint: celsiusToKelvin(control.heating), restartHeatingSetpoint: celsiusToKelvin(target), effectiveHeatingAuthorized: authorized });
    const moisture = calculateDhMoistureHour({ groupId, endHour, previous: { groupId, endHour: iteration, humidity }, volume: group.volume, previousAirDensity: previousAir.density, inlets: air.moist,
      internalProductionKgPerS: moistureOf(group, dayOfYear, hourOfDay), dehumidification: 'NONE' });
    const drawn = water.advance(endHour, climate, heating.meanTemperatures.air, tank);
    const heat = heaters.advance({ endHour, askedWh: heating.emitterEnergyRequest, airUnitWh: supplied.unit?.preheatingW ?? 0, authorized, restarting: restart.active, outdoorC: climate.temperature, indoorC: kelvinToCelsius(heating.meanTemperatures.air) });
    season.append({ iteration, occupied: control.occupied, thetaOpZeroPowerC: heating.behaviorLine.thetaSd0, qSysChWh: heating.emitterEnergyRequest });

    thermal = heating.finalState;
    humidity = moisture.endpoint.humidity;
    operative = heating.operativeTemperature;
    tank = drawn.next;
    fanHeat = heat.fansWh;
    pipeHeat = heat.recovered;
    const uses: OfficeUses = { heating: heat.consumedWh, hotWater: drawn.electricityWh, lighting: gains.lampsW, ventilation: supplied.fansW + heat.fansWh, pumps: heat.pumpsWh, networkHeat: heat.networkWh, appliances: gains.appliancesW };
    for (const use of Object.keys(total) as (keyof OfficeUses)[]) total[use] += uses[use];
    onHour?.({ hour: endHour, uses, heatingSeason: own.heatingAuthorized, restarting: restart.active, heatingAskedWh: heating.emitterEnergyRequest, heatingGivenWh: heat.suppliedWh, suppliedAirAskedWh: supplied.unit?.preheatingW ?? 0, hotWater: drawn, unitRuns: supplied.unit !== undefined && supplied.unit.blown.fan > 0,
      end: { airC: kelvinToCelsius(thermal.air), massC: kelvinToCelsius(thermal.mass), operativeC: kelvinToCelsius(operative) } });
  }
  return total;
}
