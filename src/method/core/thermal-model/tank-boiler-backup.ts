/** AMB-227: a boiler as the second heater of a tank, through an exchanger of its own (Annexe III §9.13.3 and §9.14, type 1, Table 291). */
import type { Celsius } from '../../utils/units.js';
import type { SharedChargeExchangerDeclaration } from './dh-indirect-hp-storage.js';
import { prepareTankBackupControl, type TankBackupControl } from './indirect-tank-joule-backup.js';

export interface TankBoilerBackup extends TankBackupControl {
  readonly kind: 'TANK_BACKUP_BY_BOILER';
  /** The boiler of `boilerBackup`, which also heats the rooms. */
  readonly generatorId: string;
  /** Its exchanger. `relativeHeight` counts upward from the bottom of `zone`, as a part of the height of the tank. */
  readonly chargeExchanger: SharedChargeExchangerDeclaration;
}
/** What the thermostat asks of the second heater for one tank. */
export interface TankBackupRequest {
  readonly requestedWh: number;
  /** The water that leaves the heater, if it can give at most this power to one tank. */
  readonly waterC: (powerW: number) => Celsius;
}
/** Asks the second heater for that heat, and gives what one tank got and the electricity for it. */
export type TankBackupHeat = (request: TankBackupRequest) => { readonly suppliedWh: number; readonly electricityWh: number };

const KEYS = ['kind', 'generatorId', 'zone', 'sensorZone', 'chargeExchanger', 'programming', 'hysteresis', 'heatedFraction', 'source', 'basis'];

export function prepareTankBoilerBackup(value: TankBoilerBackup, baseGeneratorId: string) {
  const unknown = Object.keys(value).find(key => !KEYS.includes(key));
  if (unknown !== undefined) throw new Error(`backup.${unknown}: unknown field of a boiler that also warms the tank.`);
  const control = prepareTankBackupControl(value, baseGeneratorId);
  // Table 281: the backup heats the two upper zones, with a part `fraction` of the water, or the whole tank.
  const below = [0, (1 - control.fraction) / 2, 1 - control.fraction, 1 - control.fraction / 2][value.zone - 1]!;
  // Eq. 1782. The rounding of the shares is no fault of the declaration.
  if (below + value.chargeExchanger.relativeHeight > 1 + 1e-9) {
    throw new Error('backup.chargeExchanger.relativeHeight: from its zone up, the tank is lower than this exchanger.');
  }
  return Object.freeze({ ...value, ...control });
}
