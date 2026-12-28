import type { Window } from '../core/building/types.js';
import { validateGpmDaySchedule } from '../core/solar/gpm-control.js';
import { prepareManualVenetianOptics, prepareManualVenetianThDOptics, prepareSunTrackingOptics } from '../core/solar/manual-venetian-optics.js';

type ShutterControl = Pick<Window, 'pmType' | 'gpmControl' | 'pmMotorized' | 'gpmClockType' | 'gpmDaySchedule' |
  'gpmAutoController' | 'pmDetecPres' | 'pmStoreIsExterior'>;
type Need = (condition: boolean, inputPath: string, message: string) => void;
const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

/** Refuses a control that lacks a value of §5.9.3 or Table 33. No setting of an automatic control has a default. */
export function requireShutterControl(type: ShutterControl, path: string, need: Need): void {
  const venetian = type.pmType === 'store_venitien';
  need(venetian || type.pmType === 'volet' || type.pmType === 'store_enroulable', `${path}.pmType`, 'Declare a shutter, a roller blind or a Venetian blind.');
  if (venetian) return requireVenetianControl(type, path, need);
  need(type.pmType !== 'store_enroulable' || typeof type.pmStoreIsExterior === 'boolean', `${path}.pmStoreIsExterior`, 'State whether the roller blind hangs outside.');
  if (type.gpmControl === 'manual') {
    need(typeof type.pmMotorized === 'boolean', `${path}.pmMotorized`, 'State whether the shutter or blind worked by hand has a motor.');
    return;
  }
  need(type.gpmControl === 'auto', `${path}.gpmControl`, 'Declare manual or auto management.');
  need(typeof type.pmDetecPres === 'boolean', `${path}.pmDetecPres`, 'State whether the control has a presence detector.');
  requireClock(type, path, need);
  const settings = type.gpmAutoController;
  need(finite(settings?.eclimAutoLux) && settings.eclimAutoLux >= 0, `${path}.gpmAutoController.eclimAutoLux`,
    'Give the light limit of the installed control in lux. The method has no conventional value (Table 33).');
  need(finite(settings?.tophLimHighC) && finite(settings.tophLimLowC) && settings.tophLimHighC >= settings.tophLimLowC,
    `${path}.gpmAutoController`, 'Give both temperature limits of the installed control, the upper one not below the lower one. The method has no conventional value (Table 33).');
  need(settings?.temperaturesAssumed === undefined || settings.temperaturesAssumed === true, `${path}.gpmAutoController.temperaturesAssumed`,
    'Give true when nobody declared the temperature limits, and leave it out otherwise.');
  if (type.pmType === 'store_enroulable') {
    need(type.pmStoreIsExterior !== true || (finite(settings?.vventlimAutoMs) && settings.vventlimAutoMs >= 0),
      `${path}.gpmAutoController.vventlimAutoMs`, 'Give the wind speed from which the control raises an exterior blind. The method has no conventional value (Table 33).');
  }
}

/** A Venetian blind looks at the light and the wind, not at the temperature (Annexe III Eqs. 194 to 197, AMB-212). */
function requireVenetianControl(type: ShutterControl, path: string, need: Need): void {
  need(typeof type.pmStoreIsExterior === 'boolean', `${path}.pmStoreIsExterior`, 'State whether the Venetian blind hangs outside.');
  need(type.pmMotorized === undefined && type.pmDetecPres === undefined, path,
    'Leave pmMotorized and pmDetecPres out: the method has one table for people who work a Venetian blind (Figure 41).');
  if (type.gpmControl === 'manual') return;
  need(type.gpmControl === 'auto', `${path}.gpmControl`, 'Declare manual or auto management.');
  requireClock(type, path, need);
  const settings = type.gpmAutoController;
  need(finite(settings?.eclimAutoLux) && settings.eclimAutoLux >= 0, `${path}.gpmAutoController.eclimAutoLux`,
    'Give the light limit of the installed control in lux. The method has no conventional value (Table 33).');
  need(settings?.tophLimHighC === undefined && settings?.tophLimLowC === undefined && settings?.temperaturesAssumed === undefined, `${path}.gpmAutoController`,
    'Leave the temperature limits out: the control of a Venetian blind does not use them (Eqs. 194 and 195).');
  need(type.pmStoreIsExterior !== true || (finite(settings?.vventlimAutoMs) && settings.vventlimAutoMs >= 0), `${path}.gpmAutoController.vventlimAutoMs`,
    'Give the wind speed from which the control raises an exterior blind. The method has no conventional value (Table 33).');
}

const venetianFactors = ['manualVenetianOptics', 'manualVenetianOpticsThC', 'manualVenetianOpticsThD'] as const, plainFactors = ['protectedAssembledSolarFactors', 'protectedLightTransmission'] as const;
type ProtectedFactors = Pick<Window, typeof venetianFactors[number] | typeof plainFactors[number]>;
/** The factors of the covered window: by the position of the slats for a Venetian blind, one set for a shutter or a roller blind. */
export function protectedFactorsOf(type: ShutterControl & ProtectedFactors): ProtectedFactors {
  const keys = type.pmType === 'store_venitien' ? venetianFactors : plainFactors;
  return Object.fromEntries(keys.map(key => [key, type[key]]));
}
/** The input paths of those factors, as the sources name them. */
export const protectedFactorPaths = ({ pmType }: ShutterControl) => pmType === 'store_venitien' ? [...venetianFactors]
  : ['protectedAssembledSolarFactors.c', 'protectedAssembledSolarFactors.e', 'protectedLightTransmission'];

/** Refuses a protected type without the factors of its protection, or with those of the other kind. */
export function requireProtectedFactors(type: ShutterControl & ProtectedFactors, path: string, need: Need): void {
  if (type.pmType !== 'store_venitien') {
    need(type.protectedAssembledSolarFactors?.c !== undefined && type.protectedAssembledSolarFactors.e !== undefined && type.protectedLightTransmission !== undefined, path,
      'A protected type needs independent protected c/e, light, U and control declarations.');
    need(venetianFactors.every(key => type[key] === undefined), path, 'Factors by the position of the slats belong to a Venetian blind.');
    return;
  }
  need(plainFactors.every(key => type[key] === undefined), path, 'A Venetian blind has its factors by the position of the slats, not one set for the covered window.');
  try {
    for (const key of ['manualVenetianOptics', 'manualVenetianOpticsThC'] as const) {
      const optics = type[key];
      if (optics?.kind !== 'SUN_TRACKING_BAY') prepareManualVenetianOptics(optics!);
      else if (type.gpmControl === 'auto') prepareSunTrackingOptics(optics);
      else throw new Error('Slats that follow the sun belong to an automatic control. Those of a blind worked by hand stand at 45° (Annexe III p. 234).');
    }
    prepareManualVenetianThDOptics(type.manualVenetianOpticsThD!);
  } catch (error) { need(false, path, error instanceof Error ? error.message : String(error)); }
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
