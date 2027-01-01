import type { Building, Window } from '../building/types.js';

/**
 * A shutter or a roller blind, managed by hand or automatically, with every declaration that
 * §5.9.3 reads and Table 33 gives no conventional value for. This is what Th-C and Th-D calculate.
 */
export function isSupportedShutter(bay: Pick<Window, 'pmType' | 'gpmControl' | 'pmMotorized' | 'gpmClockType' |
  'gpmAutoController' | 'pmDetecPres' | 'pmStoreIsExterior'>): boolean {
  if (bay.pmType !== 'volet' && (bay.pmType !== 'store_enroulable' || typeof bay.pmStoreIsExterior !== 'boolean')) return false;
  if (bay.gpmControl === 'manual') return typeof bay.pmMotorized === 'boolean';
  return bay.gpmControl === 'auto' &&
    bay.gpmClockType !== undefined && bay.gpmAutoController !== undefined && typeof bay.pmDetecPres === 'boolean';
}

/**
 * Whether the window says if it has a second protection, and has none without a first one. ✅ Annexe III p. 179: the screen against glare
 * comes beside the first protection, and Figures 56 to 58 (p. 215) have no limit for a window without one.
 */
export const isSecondProtectionKnown = ({ hasSecondPM, pmType }: Pick<Window, 'hasSecondPM' | 'pmType'>): boolean =>
  hasSecondPM === false || (hasSecondPM === true && pmType !== undefined);

type VenetianControl = Pick<Window, 'pmType' | 'gpmControl' | 'gpmClockType' | 'gpmAutoController' | 'pmStoreIsExterior'>;
/**
 * A Venetian blind managed by hand, or automatically with the clock and the limits that Table 33 gives no conventional value for.
 * The limit for the wind belongs to a blind outside.
 */
export function hasVenetianControl(bay: VenetianControl): boolean {
  if (bay.pmType !== 'store_venitien') return false;
  if (bay.gpmControl === 'manual') return true;
  return bay.gpmControl === 'auto' && bay.gpmClockType !== undefined && bay.gpmAutoController !== undefined && typeof bay.pmStoreIsExterior === 'boolean' &&
    (!bay.pmStoreIsExterior || bay.gpmAutoController.vventlimAutoMs !== undefined);
}

/** Whether the factors of the window belong to its control: only an automatic blind turns its slats after the sun. */
const slatsFitControl = (bay: Pick<Window, 'gpmControl'>, optics: { readonly kind: string } | undefined) =>
  optics !== undefined && (optics.kind !== 'SUN_TRACKING_BAY' || bay.gpmControl === 'auto');

/** What Th-C and Th-D calculate of a Venetian blind: a vertical window to the outside air, with the factors declared for that calculation. */
export function isSupportedVenetian(bay: Window, building: Pick<Building, 'solarizedBuffers'>, factors: 'manualVenetianOpticsThC' | 'manualVenetianOpticsThD'): boolean {
  return hasVenetianControl(bay) && bay.inclination === 90 && bay.baySolar?.exposure === 'EXTERIOR_AIR' && bay.nonSolarizedBuffer === undefined &&
    !building.solarizedBuffers?.some(buffer => buffer.interfaceIds.includes(bay.id)) && slatsFitControl(bay, bay[factors]);
}
