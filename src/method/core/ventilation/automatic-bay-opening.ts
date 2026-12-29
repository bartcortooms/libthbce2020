/**
 * A window with an automatic control that opens it against the heat, with the default settings of the text.
 * @source ✅ Annexe III §5.13.3.1.3 (p. 264), Eqs. 246 and 247, with Figures 61 and 62 and Eqs. 241 to 243. Readings: AMB-394.
 */
import { DELTA_THETA_EXT_INT_AUTOMATIC_C, OPENING_WIDTH_C, THETA_EI_SEUIL_BAS_C, THETA_EI_SEUIL_HAUT_C } from './bay-opening.js';

/** ✅ Pderog_ouv, Table 41 (p. 259): where people are, half of the windows within their reach are no longer left to the control. */
const OVERRULED_SHARE = 0.5;

export interface AutomaticOpeningHour {
  /** Rouv_θop_auto of the previous hour. */
  readonly previousRatio: number;
  /** °C in the rooms at the end of the previous hour, and outdoors. */
  readonly operativeC: number;
  readonly outdoorC: number;
  /** θiifr+ of occupied hours, °C. */
  readonly occupiedCoolingSetpointC: number;
  readonly isHeatingSeasonWithoutCooling: boolean;
  readonly occupied: boolean;
  /** Pocc: share of the windows that somebody can reach. */
  readonly reachableShare: number;
  /** Opening of the same window by hand in this hour, with all factors of Eq. 240. */
  readonly byHand: number;
}

/** Figure 62: between the opening and the closing line the window stays as it was. */
function byRoomTemperature({ previousRatio, operativeC, occupiedCoolingSetpointC, isHeatingSeasonWithoutCooling }: AutomaticOpeningHour): number {
  // Eqs. 242 and 243 without the term for the adaptive comfort limit (p. 264).
  const open = occupiedCoolingSetpointC + (isHeatingSeasonWithoutCooling ? 1 : -1), share = (from: number, width: number) => Math.min(1, Math.max(0, (operativeC - from) / width));
  return Math.min(share(open - 3, 1), Math.max(previousRatio, share(open - OPENING_WIDTH_C, OPENING_WIDTH_C)));
}

/** The control works day and night and in empty rooms. The factor for noise and burglary belongs to people (Eq. 246). */
export function automaticBayOpening(hour: AutomaticOpeningHour): { readonly ratio: number; readonly opening: number } {
  const { operativeC, outdoorC, occupied, reachableShare, byHand } = hour, ratio = byRoomTemperature(hour);
  const moderation = outdoorC <= THETA_EI_SEUIL_BAS_C || outdoorC >= operativeC - DELTA_THETA_EXT_INT_AUTOMATIC_C ? 0
    : Math.min(1, (outdoorC - THETA_EI_SEUIL_BAS_C) / (THETA_EI_SEUIL_HAUT_C - THETA_EI_SEUIL_BAS_C));
  const automatic = occupied ? 1 - reachableShare * OVERRULED_SHARE : 1; // Eq. 247
  return { ratio, opening: (1 - automatic) * byHand + automatic * moderation * ratio };
}
