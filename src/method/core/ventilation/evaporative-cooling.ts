/**
 * Water that evaporates in the stale air of a balanced ventilation unit, before the heat exchanger.
 * @source ✅ Annexe III §6.3.3.4.2 (p. 363) and §6.3.3.4.5.3 (pp. 375–376), Eqs. 476–486, and p. 386, Eqs. 566 and 567. Readings: AMB-388. Closest to official results: AMB-653.
 */
import { VENTILATION_CONSTANTS } from './types.js';

/** ✅ Eq. 477: the numbers of the formula for saturated air. */
const A = 18.8161, B = 4110.34, C = 235;
/** ✅ Table 61 (p. 347): efficiency of the humidifier. */
export const HUMIDIFIER_EFFICIENCY = 0.8;
/** ✅ Table 61 (p. 352): heat that evaporates one kg of water, J/kg. */
export const EVAPORATION_HEAT = 2501000;
/** ✅ Eq. 476: °C that air cools for each gram of water, and the step of the loop in g/kg. */
const FALL_C_PER_GRAM = 2.5, STEP = 0.1;
/** ✅ §6.3.3.4.2: the rooms must be above the setting of the unit, and always above this. */
export const LOWEST_BASE_TEMPERATURE_C = 22;

/** Water in saturated air, kg/kg (Eqs. 477 and 541). */
export const saturatedKgPerKg = (temperatureC: number) => 0.001 * Math.exp(A - B / (temperatureC + C));

/** FADIAB, Eq. 476: water in g/kg that air takes up until it is saturated, without heat from outside. */
export function adiabaticWaterGramsPerKg(temperatureC: number, humidityKgPerKg: number): number {
  const start = 1000 * Math.max(humidityKgPerKg, 0.00001);
  const room = (gain: number) => (temperatureC + C - FALL_C_PER_GRAM * gain) * (A - Math.log(start + gain)) - B;
  let gain = Math.max(0, 0.2545 * temperatureC - 0.3636 * start), after = room(gain);
  if (after <= 0) return gain;
  let before = after;
  while (after > 0) {
    gain += STEP;
    before = after;
    after = room(gain);
  }
  return gain - STEP * after / (after - before);
}

/** ✅ Eqs. 566 and 568, p. 386: W that the pump of the humidifier uses for the water that the air takes up, in kg/s as Eq. 486 gives it (AMB-388). */
export const pumpOfHumidifierW = (waterKgPerS: number) => (-0.0057 * waterKgPerS ** 2 - 0.7842 * waterKgPerS + 18778) * (waterKgPerS / 3600) / (-3e-7 * waterKgPerS ** 2 + 0.0004 * waterKgPerS + 0.0031);

/** Our hypothesis EVAPORATION_AS_PRINTED (AMB-653), for a comparison with official results: Eqs. 478 to 482 as they stand. */
export type EvaporationRule = 'OWN_HYPOTHESIS:EVAPORATION_AS_PRINTED';
export const evaporationRule = (taken: boolean): EvaporationRule | undefined => taken ? 'OWN_HYPOTHESIS:EVAPORATION_AS_PRINTED' : undefined;

/**
 * The stale air behind the humidifier. Air that is already more humid than the limit passes unchanged.
 * With `rule` the grams of Eq. 476 count as kilograms, so the limit of Eq. 479 decides alone. Such air cannot exist.
 */
export function coolByEvaporation(temperatureC: number, humidityKgPerKg: number, rule?: EvaporationRule) {
  const limit = HUMIDIFIER_EFFICIENCY * saturatedKgPerKg(temperatureC);
  const reached = () => humidityKgPerKg + HUMIDIFIER_EFFICIENCY * adiabaticWaterGramsPerKg(temperatureC, humidityKgPerKg) / 1000;
  const humidity = rule ? limit : Math.max(humidityKgPerKg, Math.min(reached(), limit));
  return { temperatureC: temperatureC - EVAPORATION_HEAT / VENTILATION_CONSTANTS.AIR_SPECIFIC_HEAT * (humidity - humidityKgPerKg), humidityKgPerKg: humidity };
}
