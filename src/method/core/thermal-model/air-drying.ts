/**
 * AMB-262: a cooling coil in the air of the room takes water from it, and that takes cold too (Annexe III §8.1.3.8.5, Eqs. 817 to 823,
 * p. 527, and §8.3.3, Eqs. 829 to 837, pp. 546 to 550). The coil keeps one temperature. Several units with such coils dry the air
 * as one: the share of each in the rooms stands above and below the line in Eqs. 831 to 833 and disappears. Coils that differ dry
 * their own rooms, and the group has the mean of these (Eqs. 837 and 838, AMB-270).
 */
import { type Celsius, type WattHours, wattHours } from '../../utils/units.js';
import { VENTILATION_CONSTANTS } from '../ventilation/types.js';
import { bbioCalculatedWater, calculateDhMoistureHour, type DhMoistureHourInput, type DhMoistureHourResult } from './dh-moisture.js';

/** Eq. 817 (p. 527): the evaporator of an air conditioner, °C. */
const EVAPORATOR_C = 9;
/** Tableau 89 (p. 545): the heat that a kilogram of condensing water gives off, kJ/kg. */
const CONDENSATION_KJ_PER_KG = 2500;
const HOUR_S = 3600;

export interface CoolingCoil {
  /** Air that takes the temperature of the coil, kg/s. */
  readonly cooledAirKgPerS: number;
  /** Humidity of saturated air at that temperature, kg/kg. */
  readonly saturatedHumidity: number;
}

/** Eq. 823. */
const saturationAt = (coilC: number) => 1e-3 * Math.exp(18.8161 - 4110.34 / (coilC + 235));

/** Eqs. 817, 821, 822 and 823: the air that the coil must cool to its own temperature to give the cold of this hour. */
export function evaporatorCoil(coldNeed: WattHours, meanAirC: Celsius): CoolingCoil {
  const saturatedHumidity = saturationAt(EVAPORATOR_C);
  const cooledAirKgPerS = coldNeed > 0 && meanAirC > EVAPORATOR_C
    ? coldNeed / (VENTILATION_CONSTANTS.AIR_SPECIFIC_HEAT * (meanAirC - EVAPORATOR_C)) : 0;
  return { cooledAirKgPerS, saturatedHumidity };
}

/** Eq. 819 (p. 527): the part of the air of the fan that a coil with a modulated flow cools. The rest passes unchanged. */
const COOLED_PART = 0.8;
/** AMB-270, Eqs. 819, 820 and 823: a coil that is only as cold as the need of this hour asks, and never below the evaporator, or below the mean of its water (Eq. 818). */
export function modulatedCoil(coldNeed: WattHours, meanAirC: Celsius, fanAirKgPerS: number, coldestC: number = EVAPORATOR_C): CoolingCoil & { readonly temperatureC: number } {
  const air = COOLED_PART * fanAirKgPerS;
  const temperatureC = air > 0 ? Math.max(coldestC, meanAirC - coldNeed / (VENTILATION_CONSTANTS.AIR_SPECIFIC_HEAT * air)) : meanAirC;
  return { temperatureC, cooledAirKgPerS: coldNeed > 0 ? air : 0, saturatedHumidity: saturationAt(temperatureC) };
}
/** The coil of the rooms of one emitter, and the part of the group that they are. */
export interface CoilOfRooms { readonly share: number; readonly coil: CoolingCoil }

export interface DryingHourResult extends DhMoistureHourResult {
  /** Eq. 836, as a positive amount: the cold that the drying takes. */
  readonly dryingEnergy: WattHours;
  readonly driedWaterKg: number;
}

/** A part of the hour with the same air over the coil: Eqs. 831 (end), 832 (mean) and 833 (time). */
interface Course { readonly end: (seconds: number) => number; readonly mean: (seconds: number) => number; readonly timeTo: (humidity: number) => number }
function courseOf(start: number, vapourKgPerS: number, renewedKgPerS: number, airKg: number): Course {
  if (renewedKgPerS === 0) {
    const rise = vapourKgPerS / airKg; // The limit without entering air: the humidity rises in a straight line.
    return { end: s => start + rise * s, mean: s => start + rise * s / 2, timeTo: humidity => (humidity - start) / rise };
  }
  const change = vapourKgPerS / renewedKgPerS - start, rate = renewedKgPerS / airKg;
  return { end: s => start - change * Math.expm1(-rate * s), mean: s => s === 0 ? start : start + change * (1 + Math.expm1(-rate * s) / (rate * s)),
    timeTo: humidity => -Math.log1p(-(humidity - start) / change) / rate };
}

interface Part { readonly seconds: number; readonly mean: number; readonly dries: boolean }

/** Eq. 835: the coil dries the air during the whole hour, until the air is as dry as the coil can make it, or from the time the air is damp enough. */
function partsOf(start: number, coil: CoolingCoil, vapour: number, air: number, airKg: number): { readonly parts: readonly Part[]; readonly end: number } {
  const { saturatedHumidity: limit, cooledAirKgPerS: cooled } = coil;
  const wet = (from: number) => courseOf(from, vapour + cooled * limit, air + cooled, airKg), dry = (from: number) => courseOf(from, vapour, air, airKg);
  if (start >= limit) {
    const course = wet(start), end = course.end(HOUR_S);
    if (vapour >= air * limit || end >= limit) return { parts: [{ seconds: HOUR_S, mean: course.mean(HOUR_S), dries: true }], end };
    const seconds = course.timeTo(limit), rest = HOUR_S - seconds, after = dry(limit);
    return { parts: [{ seconds, mean: course.mean(seconds), dries: true }, { seconds: rest, mean: after.mean(rest), dries: false }], end: after.end(rest) };
  }
  const course = dry(start), end = course.end(HOUR_S);
  if (end <= limit) return { parts: [{ seconds: HOUR_S, mean: course.mean(HOUR_S), dries: false }], end };
  const seconds = course.timeTo(limit), rest = HOUR_S - seconds, after = wet(limit);
  return { parts: [{ seconds, mean: course.mean(seconds), dries: false }, { seconds: rest, mean: after.mean(rest), dries: true }], end: after.end(rest) };
}

/** The water of a group in an hour of Th-C. Without air over the coil it is that of a group which nothing dries (Eq. 834). */
export function calculateDryingHour(input: DhMoistureHourInput, coil: CoolingCoil): DryingHourResult {
  const undried = calculateDhMoistureHour(input);
  if (coil.cooledAirKgPerS === 0) return { ...undried, dryingEnergy: wattHours(0), driedWaterKg: 0 };
  const air = input.inlets.reduce((sum, inlet) => sum + inlet.massFlowKgPerS, 0), airKg = input.volume * input.previousAirDensity;
  const { parts, end } = partsOf(input.previous.humidity, coil, (undried.incomingWaterKg + undried.internalWaterKg) / HOUR_S, air, airKg);
  const driedWaterKg = parts.reduce((sum, { seconds, mean, dries }) => sum + (dries ? seconds * coil.cooledAirKgPerS * Math.max(0, mean - coil.saturatedHumidity) : 0), 0);
  const meanHumidity = bbioCalculatedWater(parts.reduce((sum, { seconds, mean }) => sum + seconds * mean, 0) / HOUR_S);
  return { ...undried, endpoint: { ...undried.endpoint, humidity: bbioCalculatedWater(end) }, meanHumidity,
    outgoingWaterKg: air * meanHumidity * HOUR_S, storedWaterChangeKg: airKg * (end - input.previous.humidity),
    dryingEnergy: wattHours(driedWaterKg * CONDENSATION_KJ_PER_KG / 3.6), driedWaterKg };
}

/** AMB-270, Eqs. 829 to 838: each emitter dries its own part of the rooms, all of which start with the air of the group. The parts add up to one. */
export function calculateDryingOfRooms(input: DhMoistureHourInput, rooms: readonly CoilOfRooms[]): DryingHourResult & { /** The cold of each, in the same order, Wh. */ readonly ofRooms: readonly number[] } {
  if (rooms.length === 1) {
    const only = calculateDryingHour(input, rooms[0]!.coil);
    return { ...only, ofRooms: [only.dryingEnergy] };
  }
  const undried = calculateDhMoistureHour(input);
  const dried = rooms.map(({ share, coil }) => ({ share, hour: calculateDryingHour(input, { ...coil, cooledAirKgPerS: coil.cooledAirKgPerS / share }) }));
  const mean = (of: (hour: DryingHourResult) => number) => dried.reduce((sum, { share, hour }) => sum + share * of(hour), 0);
  return { ...undried, endpoint: { ...undried.endpoint, humidity: bbioCalculatedWater(mean(({ endpoint }) => endpoint.humidity)) }, meanHumidity: bbioCalculatedWater(mean(({ meanHumidity }) => meanHumidity)),
    outgoingWaterKg: mean(({ outgoingWaterKg }) => outgoingWaterKg), storedWaterChangeKg: mean(({ storedWaterChangeKg }) => storedWaterChangeKg),
    dryingEnergy: wattHours(mean(({ dryingEnergy }) => dryingEnergy)), driedWaterKg: mean(({ driedWaterKg }) => driedWaterKg), ofRooms: dried.map(({ share, hour }) => share * hour.dryingEnergy) };
}
