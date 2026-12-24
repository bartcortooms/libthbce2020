import type { Window } from '../building/types.js';

/**
 * A manual shutter, or an automatically managed shutter or roller blind with every declaration that
 * §5.9.3 reads and Table 33 gives no conventional value for. This is what Th-C and Th-D calculate.
 */
export function isSupportedShutter(bay: Pick<Window, 'pmType' | 'gpmControl' | 'pmMotorized' | 'gpmClockType' |
  'gpmAutoController' | 'pmDetecPres' | 'pmStoreIsExterior'>): boolean {
  if (bay.gpmControl === 'manual') return bay.pmType === 'volet' && typeof bay.pmMotorized === 'boolean';
  return bay.gpmControl === 'auto' && (bay.pmType === 'volet' || (bay.pmType === 'store_enroulable' && typeof bay.pmStoreIsExterior === 'boolean')) &&
    bay.gpmClockType !== undefined && bay.gpmAutoController !== undefined && typeof bay.pmDetecPres === 'boolean';
}
