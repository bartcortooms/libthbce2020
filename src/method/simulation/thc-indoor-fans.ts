/** AMB-262: the local fans of ducted indoor units in the calculation of energy use, Th-C (Annexe III §8.1.3.8.1 to 8.1.3.8.4, pp. 524 to 527). */
import type { IndoorUnitFans } from '../core/generation/air-to-air-cooling.js';
import { type WattHours, wattHours } from '../utils/units.js';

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
  return Math.max(needs.heat, needs.cold) > needs.areaM2 * MIDDLE_SPEED_WH_PER_M2 ? 'MIDDLE' : 'LOW';
}

/** Eqs. 812 and 813: the electricity of the hour. All of it warms the air of the rooms in the next one (Tableau 324, p. 1336). */
export function indoorFanElectricity(fans: IndoorUnitFans, needs: IndoorFanNeeds): WattHours {
  const powers = { STOPPED: 0, VERY_LOW: fans.veryLowSpeedW ?? 0, LOW: fans.lowSpeedW, MIDDLE: fans.middleSpeedW, HIGH: fans.highSpeedW };
  return wattHours(powers[indoorFanSpeed(fans, needs)]);
}
