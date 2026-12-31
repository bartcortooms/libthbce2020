import type { NoiseZone, Window } from '../building/types.js';
import type { WindowHypotheses } from './dh-bay-opening-control.js';

/** Our own hypotheses about open windows, for a comparison only. The published method takes none. */
export interface OpeningHypotheses {
  /** HOUSE_HEIGHT_AS_ENTERED: a house keeps the height of its file, also at 4 m or less. */
  readonly heightAsEntered: boolean;
  /** WINDOWS_TO_UNHEATED_SPACES: these windows count in the open area. */
  readonly bufferWindows: boolean;
  /** WIND_SECTOR_LIMIT: a direction on the limit of two wind sectors belongs to the sector before it, and not to the one after. */
  readonly limitInSectorBefore: boolean;
  /** ROOF_WINDOWS_IN_WIND_SECTORS: a window below 60° counts in the sector of its direction too. */
  readonly roofWindowsInSectors: boolean;
}
/** The four rules, as one of the calculations has them. */
export const openingHypotheses = (uses: (id: 'HOUSE_HEIGHT_AS_ENTERED' | 'WINDOWS_TO_UNHEATED_SPACES' | 'WIND_SECTOR_LIMIT' | 'ROOF_WINDOWS_IN_WIND_SECTORS') => boolean): OpeningHypotheses =>
  ({ heightAsEntered: uses('HOUSE_HEIGHT_AS_ENTERED'), bufferWindows: uses('WINDOWS_TO_UNHEATED_SPACES'),
    limitInSectorBefore: uses('WIND_SECTOR_LIMIT'), roofWindowsInSectors: uses('ROOF_WINDOWS_IN_WIND_SECTORS') });

type HandId = 'WINDOWS_FOLLOW_NIGHT' | 'WINDOWS_ON_RETURN' | 'WINDOWS_IN_HEATING_SEASON';
/** The rules for windows opened by hand, for DH and Cep. The adaptive term of the first exists only in DH. */
export const windowHypotheses = (atSetpoint: boolean, uses: (id: HandId) => boolean): WindowHypotheses =>
  ({ atSetpoint, followNight: uses('WINDOWS_FOLLOW_NIGHT'), onReturn: uses('WINDOWS_ON_RETURN'), heatingSeason: uses('WINDOWS_IN_HEATING_SEASON') });

/**
 * A window of a study file that opens towards an unheated space. The published method leaves it out of the open area
 * (§5.13.1, p. 255) and nothing there reads this record. Its loss of heat is that of a wall in the envelope. A shutter is not kept.
 */
export interface WindowToUnheatedSpace {
  readonly id: string;
  /** m² */
  readonly area: number;
  readonly orientation: Window['orientation'];
  /** Degrees from horizontal. */
  readonly inclination: number;
  /** The largest share that opens, above 0 and up to 1. */
  readonly aouvMaxFraction: number;
  readonly noiseZone: NoiseZone;
}

/** The windows of a group towards unheated spaces that count: none in the published method. */
export function bufferWindowsOf(group: { readonly id: string; readonly windowsToUnheatedSpaces?: readonly WindowToUnheatedSpace[] },
  hypotheses: OpeningHypotheses | undefined): readonly WindowToUnheatedSpace[] {
  if (!hypotheses?.bufferWindows || group.windowsToUnheatedSpaces === undefined) return [];
  const ids = new Set<string>();
  for (const { id, area, inclination, aouvMaxFraction: share, noiseZone } of group.windowsToUnheatedSpaces) {
    if (!id || ids.has(id) || !(area > 0 && area < Infinity) || !(inclination >= 0 && inclination <= 90) || !(share > 0 && share <= 1) ||
        !['BR1', 'BR2', 'BR3'].includes(noiseZone)) {
      throw new Error(`Group '${group.id}' windowsToUnheatedSpaces: each needs its own id, a positive area, a tilt from 0 to 90°, an opening share above 0 and up to 1, and a noise class.`);
    }
    ids.add(id);
  }
  return group.windowsToUnheatedSpaces;
}
