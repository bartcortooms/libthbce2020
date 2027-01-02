/**
 * AMB-632. A tank with water of the heating circuit between a heat pump and the rooms (Annexe III §9.9 and §9.14, service 1).
 * The heat pump keeps the tank at its set temperature. The circuit takes its warm water from the top and gives it back at the bottom.
 * AMB-633: the cold from the ground goes past it to the floor, because such a tank never serves cooling.
 */
import { celsius, celsiusToKelvin, kelvinToCelsius, kelvin, watts, wattHours, type Celsius, type Kelvin, type Watts } from '../../utils/units.js';
import { scenarioTime } from '../calendar/conventional-calendar.js';
import { recordDiagnostic } from '../../validation/invariants/invariant-violation-log.js';
import type { SharedHpGroupHydraulicCircuit } from './underfloor-hydraulic-hour.js';
import type { WaterAtTank } from './zones-on-one-plant.js';
import { hotWaterLitres, type DhStorageTemperatures, type HotWaterLitres } from './dh-joule-storage.js';
import { countUndersizedHours } from '../generation/undersized-hours.js';
import { programmingAllows, resolveIndirectHpStandingLoss, type IndirectHpStorageSystem, type StandingLossDeclaration } from './dh-indirect-hp-storage.js';
import { INITIAL_WATER_C, WATER_HEAT_CAPACITY, ZONES, recoveredLossShare, storageChecks, withoutRounding } from './tank-checks.js';

const LABEL = 'Buffer tank for heating';
/** ✅ Eq. 1950, p. 1157: the circuit takes at most this many times the water of one zone in an hour. */
const DRAWS = 4;
/** ✅ Table 284, p. 1102: the highest set temperature. */
const HIGHEST_SETPOINT_C = 110;

/** ✅ Eq. 1061, p. 688: hours in a row with heat owed before the method gives its second message. */
const LONGEST_OWED_HOURS = 72;

export type HeatingBufferTank = StandingLossDeclaration & {
  /** The water of the circuit itself, with pipes at the top and the bottom and no exchanger. */
  readonly kind: 'HEATING_BUFFER_TANK_ON_PIPES';
  readonly volume: HotWaterLitres;
  /** The heat pump keeps the water at this temperature all year. It is at least the highest departure temperature of the circuit (p. 1156). */
  readonly setpointC: Celsius;
  readonly maximumTemperature: Kelvin;
  readonly controller: IndirectHpStorageSystem['controller'];
  /** The tank stands where its heat pump stands (p. 1156), so this is the place of the hot water tank too. */
  readonly position: { readonly kind: 'HEATED_VOLUME' } | { readonly kind: 'OUTSIDE_HEATED_VOLUME'; readonly bufferThermalCoefficient: number };
  readonly source: string;
};

export interface HeatingBufferState {
  readonly temperatures: DhStorageTemperatures;
  /** At the sensor of the thermostat, an hour before the last one (Eq. 1813), and the loss of that zone then (Eq. 1814). */
  readonly olderSensorTemperature: Kelvin;
  readonly previousSensorLoss: Watts;
  /** The water of the circuit when it last flowed. Undefined before that. */
  readonly lastFlow?: CircuitWater;
  readonly belowSetpointHours: number;
  /** Hours in a row that ended with heat still owed to the rooms, as the method counts them: it starts again when the heating restarts (Eq. 1059). */
  readonly owedHours: number;
  readonly recoveredForNextHour: { readonly convective: Watts; readonly radiative: Watts };
}
interface CircuitWater { readonly departureC: number; readonly returnC: number }

export interface HeatingBufferHourInput {
  readonly endHour: number;
  readonly previous: HeatingBufferState;
  readonly ambient: Kelvin;
  /** What the circuit asks, with what it did not get before. */
  readonly requestWh: number;
  /** The heat pump may heat the rooms in this hour. The tank itself stays warm all year. */
  readonly inSeason: boolean;
  /** Its water in this hour. Undefined when it stands still. */
  readonly water: CircuitWater | undefined;
}

const { finite, nonnegative, positive, fourTemperatures, mixAndCap } = storageChecks(LABEL);

/**
 * ✅ Eqs. 1787 to 1789, pp. 1097 to 1099: warm water enters at the top and pushes the rest down, one zone at a time, until the heat is in.
 * As in the specification, each pass takes the volume that the heat still left makes of the coldest water.
 */
export function pushWarmWaterIn(start: readonly number[], heatWh: number, enteringK: number, zoneLitres: number): { readonly temperatures: readonly number[]; readonly withoutPlaceWh: number } {
  let temperatures = start, left = heatWh;
  for (let pass = 0; pass < ZONES && left > 0 && temperatures[0]! < enteringK; pass++) {
    const before = temperatures, wanted = left / (WATER_HEAT_CAPACITY * (enteringK - before[0]!)), litres = Math.min(wanted, zoneLitres);
    temperatures = before.map((t, z) => t + ((before[z + 1] ?? enteringK) - t) * (litres / zoneLitres));
    left = wanted <= zoneLitres ? 0 : left - WATER_HEAT_CAPACITY * litres * (enteringK - before[0]!);
  }
  return { temperatures, withoutPlaceWh: left };
}

/** ✅ Eqs. 1791 to 1799, pp. 1105 and 1106, and Eqs. 1773 to 1779: the circuit takes water only while the top is warmer than what must leave. */
export function drawForTheRooms(start: DhStorageTemperatures, requestWh: number, water: CircuitWater | undefined, zoneLitres: number, maximumK: number) {
  let temperatures = start, left = requestWh, litres = 0, cappedWh = 0;
  if (water === undefined) return { temperatures, left, litres, cappedWh };
  const departureK = celsiusToKelvin(celsius(water.departureC)), returnK = celsiusToKelvin(celsius(water.returnC));
  for (let pass = 0; pass < DRAWS && left > 0 && temperatures[3] > departureK; pass++) {
    const before = temperatures, perLitre = positive(WATER_HEAT_CAPACITY * (before[3] - returnK), 'heat in a litre'), wanted = left / perLitre, drawn = Math.min(wanted, zoneLitres);
    const mixed = mixAndCap(before.map((t, z) => t + ((z === 0 ? returnK : before[z - 1]!) - t) * (drawn / zoneLitres)), maximumK, WATER_HEAT_CAPACITY * zoneLitres);
    temperatures = mixed.temperatures;
    left = wanted <= zoneLitres ? 0 : left - perLitre * drawn;
    litres += drawn; cappedWh += mixed.capRemoved;
  }
  return { temperatures, left, litres, cappedWh };
}

function sensorOf(controller: HeatingBufferTank['controller']) {
  const zone = controller?.baseSensorZone, hysteresis = controller?.hysteresis;
  if (![1, 2, 3, 4].includes(zone)) throw new Error(`${LABEL} requires controller.baseSensorZone 1, 2, 3 or 4.`);
  if (!['PERMANENT', 'NIGHT_ONLY', 'DAY_ONLY'].includes(controller.programming)) throw new Error(`${LABEL} requires controller.programming PERMANENT, NIGHT_ONLY or DAY_ONLY.`);
  if (hysteresis?.status !== 'ENTERED' && hysteresis?.status !== 'SOURCE_DEFAULT_2K') throw new Error(`${LABEL} requires controller.hysteresis, entered or SOURCE_DEFAULT_2K.`);
  const kelvins = hysteresis.status === 'ENTERED' ? finite(hysteresis.kelvin, 'hysteresis') : 2;
  if (kelvins < 0 || kelvins > 20) throw new Error(`${LABEL} hysteresis must be between 0 and 20 K.`);
  return { sensor: zone - 1, hysteresisK: kelvins, programming: controller.programming };
}

function requirePosition(position: HeatingBufferTank['position']): void {
  if (position?.kind === 'HEATED_VOLUME') return;
  if (position?.kind !== 'OUTSIDE_HEATED_VOLUME') throw new Error(`${LABEL} requires position HEATED_VOLUME or OUTSIDE_HEATED_VOLUME.`);
  const b = position.bufferThermalCoefficient;
  if (!Number.isFinite(b) || b < 0 || b > 1) throw new Error(`${LABEL} outside the heated volume requires bufferThermalCoefficient between 0 and 1.`);
}

/** `highestDepartureC` is the departure temperature of the circuit in its design. */
export function prepareHeatingBufferTank(tank: HeatingBufferTank, highestDepartureC: number) {
  if (tank?.kind !== 'HEATING_BUFFER_TANK_ON_PIPES') throw new Error(`${LABEL} requires kind HEATING_BUFFER_TANK_ON_PIPES.`);
  const { effectiveUa: lossUa } = resolveIndirectHpStandingLoss(tank, LABEL), zoneLitres = tank.volume / ZONES, zoneUa = lossUa / ZONES, zoneCapacity = WATER_HEAT_CAPACITY * zoneLitres;
  const setpointC = finite(tank.setpointC, 'setpointC'), maximumC = kelvinToCelsius(kelvin(finite(tank.maximumTemperature, 'maximumTemperature')));
  if (typeof tank.source !== 'string' || !tank.source.trim()) throw new Error(`${LABEL} requires source.`);
  if (setpointC > HIGHEST_SETPOINT_C) throw new Error(`${LABEL} setpointC is at most ${HIGHEST_SETPOINT_C} °C (Annexe III Table 284).`);
  if (setpointC < highestDepartureC) throw new Error(`${LABEL} setpointC is ${setpointC} °C, below the ${highestDepartureC} °C at which the water leaves for the rooms on the coldest days. Annexe III p. 1156 does not allow that.`);
  if (maximumC < setpointC) throw new Error(`${LABEL} maximumTemperature is below setpointC.`);
  requirePosition(tank.position);
  const { sensor, hysteresisK, programming } = sensorOf(tank.controller), recoveredEach = recoveredLossShare(tank.position), setpoint = celsiusToKelvin(celsius(setpointC)), maximum = tank.maximumTemperature;

  const recovered = (lossWh: number) => { const each = watts(recoveredEach === 0 ? 0 : recoveredEach * lossWh); return Object.freeze({ convective: each, radiative: each }); };
  /** The water is at 50 °C in the hour before the year, as in every tank, or as warm as the tank may be. */
  const initialState = (ambient: Kelvin): HeatingBufferState => {
    const start = celsiusToKelvin(celsius(Math.min(INITIAL_WATER_C, maximumC)));
    return Object.freeze({ temperatures: fourTemperatures([start, start, start, start]), olderSensorTemperature: start, previousSensorLoss: watts(zoneUa * (start - ambient)),
      belowSetpointHours: 0, owedHours: 0, recoveredForNextHour: recovered(lossUa * (start - ambient)) });
  };
  /** The draws of the circuit and what the thermostat then asks of the heat pump. No heat of this hour serves these draws (p. 1160). */
  const plan = ({ endHour, previous, ambient, requestWh: askedWh, inSeason, water }: HeatingBufferHourInput) => {
    nonnegative(askedWh, 'heating request');
    // ✅ P. 677: outside the heating season nothing is made for the rooms. What they are still owed waits for the next season, as without a tank.
    const requestWh = inSeason ? askedWh : 0, waitingWh = askedWh - requestWh;
    const lastFlow = water ?? previous.lastFlow, before = previous.temperatures, losses = before.map(t => zoneUa * (t - ambient)), lossWh = losses.reduce((a, b) => a + b, 0);
    const drawn = drawForTheRooms(before, requestWh, lastFlow, zoneLitres, maximum);
    const atSensor = before[sensor]!, band = setpoint - hysteresisK;
    // ✅ The thermostat: a draw or the hysteresis (Eq. 1813, p. 1110), and not above the set temperature by more than the loss of an hour (Eq. 1814, p. 1110).
    const calls = drawn.litres > 0 || atSensor < band || (atSensor < setpoint && previous.olderSensorTemperature < atSensor);
    const active = programmingAllows(programming, scenarioTime(endHour - 1).hourOfDay) && calls && atSensor < setpoint + previous.previousSensorLoss / zoneCapacity;
    const chargeWh = active ? Math.max(0, zoneCapacity * drawn.temperatures.reduce((sum, t) => sum + setpoint - t, 0) + lossWh) : 0; // Eq. 1815
    // The heat pump warms water of the bottom to the set temperature, and works at the mean of the two.
    const operatingWaterC = celsius((kelvinToCelsius(kelvin((before[0] + drawn.temperatures[0]) / 2)) + setpointC) / 2);
    return Object.freeze({ previous, lastFlow, drawn, losses, lossWh, requestWh, waitingWh, chargeRequestWh: wattHours(chargeWh), operatingWaterC });
  };
  const finish = ({ previous, lastFlow, drawn, losses, lossWh, requestWh, waitingWh, chargeRequestWh, operatingWaterC }: ReturnType<typeof plan>, suppliedWh: number, restarting: boolean) => {
    nonnegative(suppliedWh, 'heat of the heat pump');
    if (suppliedWh > chargeRequestWh + 1e-6) throw new Error(`${LABEL} received more heat than it asked.`);
    const pushed = pushWarmWaterIn(drawn.temperatures.map((t, z) => t - losses[z]! / zoneCapacity), suppliedWh, setpoint, zoneLitres);
    const mixed = mixAndCap(pushed.temperatures, maximum, zoneCapacity), temperatures = fourTemperatures(withoutRounding(mixed.temperatures, setpoint));
    const deliveredWh = requestWh - drawn.left, aboveMaximumWh = drawn.cappedWh + mixed.capRemoved + pushed.withoutPlaceWh;
    const storedChangeWh = temperatures.reduce((sum, t, z) => sum + (t - previous.temperatures[z]!) * zoneCapacity, 0), residualWh = suppliedWh - deliveredWh - lossWh - aboveMaximumWh - storedChangeWh;
    if (Math.abs(residualWh) > 1e-3) throw new Error(`${LABEL} does not close its energy balance: ${residualWh} Wh.`);
    const owedWh = drawn.left + waitingWh, owedHours = countUndersizedHours(previous.owedHours, [owedWh], restarting);
    const state: HeatingBufferState = Object.freeze({ temperatures, olderSensorTemperature: previous.temperatures[sensor]!, previousSensorLoss: watts(losses[sensor]!), ...(lastFlow && { lastFlow }),
      belowSetpointHours: temperatures[3] < setpoint ? previous.belowSetpointHours + 1 : 0, owedHours, recoveredForNextHour: recovered(lossWh) });
    return Object.freeze({ state, hour: Object.freeze({ operatingWaterC, chargeRequestWh, suppliedWh: wattHours(suppliedWh), deliveredWh: wattHours(deliveredWh), owedWh: wattHours(owedWh), owedHours, lossWh: wattHours(lossWh),
      aboveMaximumWh: wattHours(aboveMaximumWh), storedChangeWh: wattHours(storedChangeWh), drawnLitres: hotWaterLitres(drawn.litres), topC: kelvinToCelsius(temperatures[3]), residualWh: wattHours(residualWh) }) });
  };
  return Object.freeze({ setpointC, lossUa, initialState, plan, finish });
}
export type HeatingBufferHour = ReturnType<ReturnType<typeof prepareHeatingBufferTank>['finish']>['hour'];

/** What the rooms get in the next hour of the heat that the tank lost. */
export const recoveredFromBufferTank = (checkpoint: { readonly buffer?: HeatingBufferState } | undefined): { readonly convective: number; readonly radiative: number } =>
  checkpoint?.buffer?.recoveredForNextHour ?? { convective: 0, radiative: 0 };

interface PlantWithBufferTank {
  readonly bufferTank?: HeatingBufferTank;
  readonly storage: Pick<IndirectHpStorageSystem, 'position'>;
  readonly heatingBackup?: unknown; readonly boilerBackup?: unknown; readonly unlikeHomes?: unknown; readonly homes?: number; readonly tanks?: number; readonly servesOtherUses?: true;
}
/** What a buffer tank cannot stand beside, with the field that says so. */
export function bufferTankIssue(plant: PlantWithBufferTank): { readonly at: string; readonly message: string } | undefined {
  const { bufferTank: tank, storage } = plant;
  if (tank === undefined) return undefined;
  const refused = (['heatingBackup', 'boilerBackup', 'unlikeHomes'] as const).find(key => plant[key] !== undefined);
  if (refused !== undefined) return { at: refused, message: 'A buffer tank for heating is calculated behind a heat pump that is the only heater of the rooms. Leave out the second heater or the buffer tank.' };
  if (!plant.servesOtherUses && ((plant.homes ?? 1) !== 1 || (plant.tanks ?? 1) !== 1)) return { at: 'bufferTank', message: 'A buffer tank for heating is calculated for the heat pump of one house, or for one that also serves other uses (AMB-692).' };
  const b = ({ position }: { position?: { kind: string; bufferThermalCoefficient?: number } }) => position?.kind === 'OUTSIDE_HEATED_VOLUME' ? position.bufferThermalCoefficient : 'inside';
  if (b(tank) !== b(storage)) return { at: 'bufferTank.position', message: 'The buffer tank and the hot water tank stand where the heat pump stands (Annexe III p. 1156), so their position is the same.' };
  return undefined;
}
/** The departure temperature of a circuit on the coldest days. */
type DesignWater = Pick<SharedHpGroupHydraulicCircuit, 'temperatureControl' | 'nominalEmitterDropK'>;
export const highestDepartureOf = ({ temperatureControl: control, nominalEmitterDropK, radiators }: DesignWater & { readonly radiators?: DesignWater }): number =>
  Math.max(control.kind === 'CONSTANT_RETURN' ? control.designReturnC + nominalEmitterDropK : control.designDepartureC, radiators === undefined ? -Infinity : highestDepartureOf(radiators));

/** The tank of the heating circuit of a house, or undefined when there is none. */
export function prepareBufferTankOf(plant: PlantWithBufferTank, circuit: SharedHpGroupHydraulicCircuit | undefined) {
  const issue = bufferTankIssue(plant);
  if (issue !== undefined) throw new Error(`Shared heat pump ${issue.at}: ${issue.message}`);
  if (plant.bufferTank === undefined) return undefined;
  if (circuit === undefined) throw new Error(`${LABEL} requires the heating circuit behind it.`);
  return prepareHeatingBufferTank(plant.bufferTank, highestDepartureOf(circuit));
}

/** AMB-692: a buffer tank for several uses, with its state from hour to hour. All of them draw from it together. */
export function prepareCommonBufferTank(tank: HeatingBufferTank, highestDepartureC: number) {
  const prepared = prepareHeatingBufferTank(tank, highestDepartureC);
  let previous: HeatingBufferState | undefined;
  return {
    start(ambient: Kelvin) { previous = prepared.initialState(ambient); return previous.recoveredForNextHour; },
    ask(hour: Omit<HeatingBufferHourInput, 'previous' | 'water'> & { readonly water: WaterAtTank }) {
      const plan = prepared.plan({ ...hour, previous: previous!, water: hour.water.flowM3PerHour > 0 ? hour.water : undefined });
      return { chargeRequestWh: plan.chargeRequestWh, operatingWaterC: plan.operatingWaterC,
        finish(suppliedWh: number, restarting: boolean) { const { state, hour: done } = prepared.finish(plan, suppliedWh, restarting); previous = state; return { ...done, recovered: state.recoveredForNextHour }; } };
    }
  };
}
/** What one home or one use has of the hour of that tank: what it asks decides on the heat, and its floor area on what the tank loses among the rooms (Eqs. 996, 998 and 2362). */
export function partOfBufferTank({ state, hour }: { readonly state: HeatingBufferState; readonly hour: HeatingBufferHour }, parts: { readonly heating: number; readonly area: number }) {
  const { convective, radiative } = state.recoveredForNextHour, scaled = Object.fromEntries(Object.entries(hour).map(([key, value]) => [key, /Wh$|Litres$/.test(key) ? value * parts.heating : value])) as unknown as HeatingBufferHour;
  return { state: Object.freeze({ ...state, recoveredForNextHour: Object.freeze({ convective: watts(convective * parts.area), radiative: watts(radiative * parts.area) }) }), hour: Object.freeze(scaled) };
}

/** What the method says when a tank keeps the rooms waiting, and what it means here. It comes once for each such period. */
export function reportOwedHeat(owedHours: number): void {
  if (owedHours === LONGEST_OWED_HOURS + 1) recordDiagnostic('warn', 'The buffer tank left the heating short for more than 72 hours in a row (Annexe III Eq. 1061, p. 688). ' +
    'It gives its water at most once an hour in this calculation. A larger or warmer tank gives more. The rooms count as warm all the same, and the heat that is still owed uses no electricity yet, so the Cep is too low.');
}
