import type { Building } from '../core/building/types.js';
import { SIMULATION_CONSTANTS, type InitializationConfig } from './types.js';

/**
 * AMB-034: the Eq. 365 predecessor is supplied independently of the Eq. 353
 * moving average. Air and surface start together. A 'setpoint' start reads
 * the declared group value only and cannot select a conventional schedule.
 */
export function initialAirByGroup(
  building: Building,
  initialization: InitializationConfig,
): ReadonlyMap<string, number> {
  const starts = new Map<string, number>();
  if (initialization?.mode !== 'fixed' || initialization.fixed == null) {
    throw new Error('Bbio requires explicit fixed initial air and mass temperatures in °C.');
  }
  const { air, mass } = initialization.fixed;
  const valid = (value: unknown): value is number =>
    typeof value === 'number' && Number.isFinite(value) &&
    value >= SIMULATION_CONSTANTS.TEMP_MIN && value <= SIMULATION_CONSTANTS.TEMP_MAX;
  if (!valid(mass)) throw new RangeError('Bbio initial mass temperature must be finite in [-50, 100] °C.');
  for (const zone of building.zones) {
    for (const group of zone.groups) {
      if (starts.has(group.id)) throw new Error(`Duplicate thermal group '${group.id}'.`);
      const value = air === 'setpoint' ? group.heatingSetpoint : air;
      if (!valid(value) || (air === 'setpoint' && value === 0)) {
        const name = air === 'setpoint' ? 'nonzero heating setpoint' : 'air temperature';
        throw new RangeError(`Bbio group '${group.id}' requires an explicit initial ${name} in [-50, 100] °C.`);
      }
      starts.set(group.id, value);
    }
  }
  if (starts.size === 0) throw new Error('Bbio requires a building with thermal groups.');
  return starts;
}
