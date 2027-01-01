/**
 * A humidifier that moistens the supply air of an air handling unit in winter.
 * @source ✅ Annexe III §6.3.3.4.9.2, Eqs. 526 to 537, pp. 381 and 382, and p. 386, Eqs. 568 and 569. Readings: AMB-661.
 */
import { adiabaticWaterGramsPerKg, EVAPORATION_HEAT, HUMIDIFIER_EFFICIENCY, pumpOfHumidifierW, saturatedKgPerKg } from './evaporative-cooling.js';
import { VENTILATION_CONSTANTS } from './types.js';

/** `humidity`: the kg of water vapour per kg of dry air to which it brings the air (`W_cons`). Above this nobody would declare it: air of 30 °C can hold no more than 0.027. */
const HIGHEST_HUMIDITY = 0.03;
export type WinterHumidifier =
  /** Steam keeps the air at its temperature. Its heat comes from the water of the heating, or from electricity (`heatedBy`). */
  | { readonly by: 'STEAM'; readonly humidity: number; readonly heatedBy?: 'ELECTRICITY' }
  /** Water that is sprayed, trickles or evaporates takes its heat from the air, and a pump moves it. */
  | { readonly by: 'EVAPORATION'; readonly humidity: number };

export const isHumidity = (value: number | undefined): value is number => value !== undefined && value > 0 && value <= HIGHEST_HUMIDITY;
export function requireHumidifier(humidifier: WinterHumidifier | undefined): void {
  if (humidifier === undefined) return;
  if (!['STEAM', 'EVAPORATION'].includes(humidifier.by)) throw new Error("Office ventilation: humidifier.by is 'STEAM' or 'EVAPORATION'.");
  if (!isHumidity(humidifier.humidity)) throw new Error(`Office ventilation: humidifier.humidity is the water in kg per kg of dry air, above 0 and at most ${HIGHEST_HUMIDITY}.`);
  const { heatedBy } = humidifier as { readonly heatedBy?: unknown };
  if (heatedBy !== undefined && (humidifier.by !== 'STEAM' || heatedBy !== 'ELECTRICITY')) throw new Error("Office ventilation: heatedBy of a humidifier is 'ELECTRICITY' for steam, or absent for the water of the heating.");
}

interface AirAtHumidifier { readonly temperatureC: number; readonly humidity: number; readonly kgPerS: number; /** In the heating season, and without extra ventilation (Eq. 778, p. 469). */ readonly on: boolean }
/** The air behind it, the W of its steam and those of its pump. */
export function moistened(humidifier: WinterHumidifier | undefined, { temperatureC, humidity, kgPerS, on }: AirAtHumidifier) {
  if (humidifier === undefined || !on) return { temperatureC, humidity, steamW: 0, pumpW: 0 };
  const steam = humidifier.by === 'STEAM';
  const limit = steam ? saturatedKgPerKg(temperatureC) : humidity + HUMIDIFIER_EFFICIENCY * adiabaticWaterGramsPerKg(temperatureC, humidity) / 1000; // Eqs. 526 and 530
  const after = Math.min(limit, Math.max(humidity, humidifier.humidity)), waterKgPerS = kgPerS * Math.max(after - humidity, 0); // Eqs. 527, 531 and 534
  if (steam) return { temperatureC, humidity: after, steamW: EVAPORATION_HEAT * waterKgPerS, pumpW: 0 }; // Eqs. 528 and 529
  return { temperatureC: temperatureC - EVAPORATION_HEAT / VENTILATION_CONSTANTS.AIR_SPECIFIC_HEAT * (after - humidity), humidity: after, steamW: 0, pumpW: pumpOfHumidifierW(waterKgPerS) }; // Eqs. 532, 533 and 568
}
