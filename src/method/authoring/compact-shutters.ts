import type { Window } from '../core/building/types.js';
import { validateGpmDaySchedule } from '../core/solar/gpm-control.js';

type ShutterControl = Pick<Window, 'pmType' | 'gpmControl' | 'pmMotorized' | 'gpmClockType' | 'gpmDaySchedule' |
  'gpmAutoController' | 'pmDetecPres' | 'pmStoreIsExterior'>;
type Need = (condition: boolean, inputPath: string, message: string) => void;
const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

/** Refuses a control that lacks a value of §5.9.3 or Table 33. No setting of an automatic control has a default. */
export function requireShutterControl(type: ShutterControl, path: string, need: Need): void {
  if (type.gpmControl === 'manual') {
    need(type.pmType === 'volet', `${path}.pmType`, 'With manual management the compact route admits only a shutter.');
    need(typeof type.pmMotorized === 'boolean', `${path}.pmMotorized`, 'State whether the manual shutter has a motor.');
    return;
  }
  need(type.gpmControl === 'auto', `${path}.gpmControl`, 'Declare manual or auto management.');
  need(type.pmType === 'volet' || type.pmType === 'store_enroulable', `${path}.pmType`,
    'With automatic management the compact route admits a shutter or a roller blind.');
  need(typeof type.pmDetecPres === 'boolean', `${path}.pmDetecPres`, 'State whether the control has a presence detector.');
  requireClock(type, path, need);
  const settings = type.gpmAutoController;
  need(finite(settings?.eclimAutoLux) && settings.eclimAutoLux >= 0, `${path}.gpmAutoController.eclimAutoLux`,
    'Give the light limit of the installed control in lux. The method has no conventional value (Table 33).');
  need(finite(settings?.tophLimHighC) && finite(settings.tophLimLowC) && settings.tophLimHighC >= settings.tophLimLowC,
    `${path}.gpmAutoController`, 'Give both temperature limits of the installed control, the upper one not below the lower one. The method has no conventional value (Table 33).');
  if (type.pmType === 'store_enroulable') {
    need(typeof type.pmStoreIsExterior === 'boolean', `${path}.pmStoreIsExterior`, 'State whether the roller blind hangs outside.');
    need(type.pmStoreIsExterior !== true || (finite(settings?.vventlimAutoMs) && settings.vventlimAutoMs >= 0),
      `${path}.gpmAutoController.vventlimAutoMs`, 'Give the wind speed from which the control raises an exterior blind. The method has no conventional value (Table 33).');
  }
}

function requireClock(type: ShutterControl, path: string, need: Need): void {
  need(type.gpmClockType === 0 || type.gpmClockType === 1 || type.gpmClockType === 2, `${path}.gpmClockType`,
    'Declare the clock: 0 none, 1 twilight, 2 set times.');
  if (type.gpmClockType !== 2) return;
  try { validateGpmDaySchedule(type.gpmDaySchedule); }
  catch (error) { need(false, `${path}.gpmDaySchedule`, error instanceof Error ? error.message : String(error)); }
}

const controlKeys = ['gpmControl', 'pmMotorized', 'gpmClockType', 'gpmDaySchedule', 'gpmAutoController', 'pmDetecPres',
  'pmStoreIsExterior'] as const;
/** The declared control of a window type, without the keys it leaves out. */
export function shutterControlOf(type: ShutterControl): ShutterControl {
  return Object.fromEntries(controlKeys.filter(key => type[key] !== undefined).map(key => [key, type[key]]));
}
