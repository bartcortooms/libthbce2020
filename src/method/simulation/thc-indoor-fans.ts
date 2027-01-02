/** AMB-262: the local fans of ducted indoor units in the calculation of energy use, Th-C (Annexe III §8.1.3.8.1 to 8.1.3.8.4, pp. 524 to 527). */
import type { IndoorUnitFans } from '../core/generation/air-to-air-cooling.js';
import { type CoilOfRooms, evaporatorCoil, modulatedCoil } from '../core/thermal-model/air-drying.js';
import { type Celsius, type WattHours, wattHours } from '../utils/units.js';

/** Tableau 81 (p. 507): above this need of the hour the fans run at middle speed, Wh/m². It is the same for heat and for cold. */
const MIDDLE_SPEED_WH_PER_M2 = 20;

export interface IndoorFanNeeds {
  readonly areaM2: number;
  readonly heatingAuthorized: boolean;
  readonly coolingAuthorized: boolean;
  /** The heating or the cooling restarts after an absence. */
  readonly restarting: boolean;
  readonly heat: WattHours;
  /** The cold that lowers the temperature, without that which dries the air. */
  readonly cold: WattHours;
  /** What the units can do. Omit for units that heat and cool. */
  readonly serves?: { readonly heat: boolean; readonly cold: boolean };
}
export type IndoorFanSpeed = 'STOPPED' | 'VERY_LOW' | 'LOW' | 'MIDDLE' | 'HIGH';

/** Eqs. 811 and 812. The need of a unit and the area that it serves have the same share, so all units run at the same speed. */
export function indoorFanSpeed(fans: IndoorUnitFans, needs: IndoorFanNeeds): IndoorFanSpeed {
  if (!needs.heatingAuthorized && !needs.coolingAuthorized) return 'STOPPED';
  if (needs.restarting) return 'HIGH';
  if (needs.heat === 0 && needs.cold === 0) {
    if (fans.control === 'STOPS_WITHOUT_NEED') return 'STOPPED';
    return fans.veryLowSpeedW === undefined ? 'LOW' : 'VERY_LOW';
  }
  return speedForNeed(needs);
}
/** Eq. 812: at exactly 20 Wh/m² the speed is still low. The need is that of the emitter itself (`Qsys_ch` and `Qsys_fr`, Eq. 810), so units that only heat do not run faster for cold. */
const speedForNeed = ({ heat, cold, areaM2, serves = { heat: true, cold: true } }: Pick<IndoorFanNeeds, 'heat' | 'cold' | 'areaM2' | 'serves'>): IndoorFanSpeed => Math.max(serves.heat ? heat : 0, serves.cold ? cold : 0) > areaM2 * MIDDLE_SPEED_WH_PER_M2 ? 'MIDDLE' : 'LOW';

/**
 * Eqs. 811 and 812 for fans that people set by hand: they choose the speed for the need of the hour in which they arrive, and then leave it, also at night.
 * After a restart it stays high until people next arrive in an hour without one. A season that opens finds the fans off (AMB-424).
 */
export function fanSpeedByHand(needs: IndoorFanNeeds, arriving: boolean, before: IndoorFanSpeed): IndoorFanSpeed {
  if (!needs.heatingAuthorized && !needs.coolingAuthorized) return 'STOPPED';
  if (needs.restarting) return 'HIGH';
  return arriving ? speedForNeed(needs) : before;
}

/** Eqs. 812 and 813: the electricity of the hour. All of it warms the air of the rooms in the next one (Tableau 324, p. 1336). */
export function indoorFanElectricity(fans: IndoorUnitFans, needs: IndoorFanNeeds): WattHours {
  const powers = { STOPPED: 0, VERY_LOW: fans.veryLowSpeedW ?? 0, LOW: fans.lowSpeedW, MIDDLE: fans.middleSpeedW, HIGH: fans.highSpeedW };
  return wattHours(powers[indoorFanSpeed(fans, needs)]);
}

/** The coil of each emitter in this hour (Eqs. 814 and 817 to 823). Coils at 9 °C dry the group as one (AMB-262), others each their own rooms (AMB-270). */
export function coilsOfHour(fans: IndoorUnitFans, needs: IndoorFanNeeds, meanAirC: Celsius, previousAirDensity: number): readonly CoilOfRooms[] {
  if (fans.modulatedCoils === undefined) return [{ share: 1, coil: evaporatorCoil(needs.cold, meanAirC) }];
  const speed = indoorFanSpeed(fans, needs);
  return fans.modulatedCoils.map(({ share, highSpeedM3PerHour, middleSpeedM3PerHour, lowSpeedM3PerHour }) => {
    const airM3PerHour = { STOPPED: 0, VERY_LOW: 0, LOW: lowSpeedM3PerHour, MIDDLE: middleSpeedM3PerHour, HIGH: highSpeedM3PerHour }[speed];
    return { share, coil: modulatedCoil(wattHours(needs.cold * share), meanAirC, previousAirDensity * airM3PerHour / 3600) };
  });
}

/** AMB-271, Eqs. 828 and 837: the cold for drying of each generation, that of its own coils. Undefined where the coils name none: coils at 9 °C dry by their part of the need. */
export function dryingOfGenerations({ modulatedCoils = [] }: IndoorUnitFans, ofRooms: readonly number[]): ReadonlyMap<string, number> | undefined {
  const sums = new Map<string, number>();
  for (const [i, { generationId }] of modulatedCoils.entries()) if (generationId !== undefined) sums.set(generationId, (sums.get(generationId) ?? 0) + ofRooms[i]!);
  return sums.size > 0 ? sums : undefined;
}
