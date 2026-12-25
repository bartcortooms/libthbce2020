/** The heat that a floor cooled with the ground takes out of the rooms in one hour, for Th-C and for Th-D alike. */
import { COOLED_FLOOR_CONVECTIVE_SHARE, COOLED_FLOOR_SENSOR_AIR_SHARE, type GroundCoolingHour, type GroundCoolingOffer } from '../generation/ground-cooling.js';
import type { DynamicBehaviorLineResult } from './behavior-line.js';
import { type Celsius, type Watts, kelvinToCelsius, watts } from '../../utils/units.js';

export interface GroundCooledRooms {
  readonly hour: GroundCoolingHour;
  /** Power of the floor in the rooms, 0 or negative. */
  readonly power: Watts;
}

/**
 * ✅ pp. 977 and 978: the need follows from the line of the group (§8.1.3.4, Eqs. 803–808), with the set temperature of a
 * cooling system. Then the floor gives what it can (Eq. 1612). `free` are the means of the hour without any emitter (Eq. 1608).
 * 🔧 AMB-138: the need has no variation in space or time of an emitter, because §8.31 names none.
 */
export function coolRoomsWithGround(offer: GroundCoolingOffer | undefined, heating: boolean, rooms: {
  readonly line: (convectiveShare: number, sensorAirShare: number) => DynamicBehaviorLineResult;
  readonly free: () => { readonly airC: Celsius; readonly radiantC: Celsius } }): GroundCooledRooms | undefined {
  if (offer === undefined) return undefined;
  if (offer.cool === undefined) return { hour: offer.rest, power: watts(0) };
  if (heating) throw new Error('The ground may not cool rooms that are heated (Annexe III p. 978).');
  const line = rooms.line(COOLED_FLOOR_CONVECTIVE_SHARE, COOLED_FLOOR_SENSOR_AIR_SHARE), setpointC = kelvinToCelsius(offer.setpoint);
  const neededW = line.thetaSd0 > setpointC ? Math.max(0, -(line.a0 + line.a1 * setpointC)) : 0;
  if (neededW === 0) return { hour: offer.rest, power: watts(0) };
  const { airC, radiantC } = rooms.free();
  const hour = offer.cool(neededW, airC, radiantC);
  return { hour, power: watts(hour.removedWh === 0 ? 0 : -hour.removedWh) };
}
