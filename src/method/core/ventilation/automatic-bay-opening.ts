/**
 * A window with an automatic control that opens it against the heat, with the default settings of the text or with settings of its own.
 * @source ✅ Annexe III §5.13.3.1.3 (p. 264), Eqs. 246 and 247, with Figures 61 and 62 and Eqs. 241 to 243. Readings: AMB-394, and AMB-584 for own settings.
 */
import { DELTA_THETA_EXT_INT_AUTOMATIC_C, OPENING_WIDTH_C, THETA_EI_SEUIL_BAS_C, THETA_EI_SEUIL_HAUT_C } from './bay-opening.js';

/** ✅ Pderog_ouv, Table 41 (p. 259): where people are, half of the windows within their reach are no longer left to the control. */
const OVERRULED_SHARE = 0.5;

/** The settings of a control for one season: the four temperatures of Figure 62 (p. 262), and the limits of the air outdoors of Figure 61 (p. 261). */
export interface AutomaticOpeningSettings {
  /** θfer2, θfer1, θouv1 and θouv2, in °C: the window is shut at the first or below. It shuts from the second, opens from the third and is open at the fourth. */
  readonly shutAtC: number;
  readonly shutsBelowC: number;
  readonly opensAboveC: number;
  readonly openAtC: number;
  /** θei_seuil_bas and θei_seuil_haut, in °C: shut at the first or below, and open as far as the rooms ask from the second. */
  readonly outdoorShutAtC: number;
  readonly outdoorOpenAtC: number;
  /** Δθext_int: how much colder than the rooms it must be outdoors. Below 0 the window stays open while it is a little warmer outdoors. */
  readonly outdoorColderByK: number;
}
/** The control of one window with settings of its own for each season (p. 264). */
export interface AutomaticWindow {
  readonly id: string;
  /** The heating season, also when cooling is allowed in it. */
  readonly heatingSeason: AutomaticOpeningSettings;
  readonly betweenSeasons: AutomaticOpeningSettings;
  readonly coolingSeason: AutomaticOpeningSettings;
}

/** Whether the temperatures are in the order of Figures 61 and 62. */
export const areAutomaticOpeningSettings = (own: AutomaticOpeningSettings | undefined): own is AutomaticOpeningSettings => own !== undefined && own !== null &&
  [own.shutAtC, own.shutsBelowC, own.opensAboveC, own.openAtC, own.outdoorShutAtC, own.outdoorOpenAtC, own.outdoorColderByK].every(Number.isFinite) &&
  own.shutAtC < own.shutsBelowC && own.shutsBelowC <= own.opensAboveC && own.opensAboveC < own.openAtC && own.outdoorShutAtC < own.outdoorOpenAtC;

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
  /** Those of the window for the season of this hour. Without them it has the default ones. */
  readonly settings?: AutomaticOpeningSettings;
}

/** Eqs. 241 to 243 without the term for the adaptive comfort limit, and 2 °C between the air outdoors and that of the rooms (p. 264). */
function defaultSettings({ occupiedCoolingSetpointC, isHeatingSeasonWithoutCooling }: AutomaticOpeningHour): AutomaticOpeningSettings {
  const open = occupiedCoolingSetpointC + (isHeatingSeasonWithoutCooling ? 1 : -1);
  return { shutAtC: open - 3, shutsBelowC: open - 2, opensAboveC: open - OPENING_WIDTH_C, openAtC: open,
    outdoorShutAtC: THETA_EI_SEUIL_BAS_C, outdoorOpenAtC: THETA_EI_SEUIL_HAUT_C, outdoorColderByK: DELTA_THETA_EXT_INT_AUTOMATIC_C };
}

/** Figure 62: between the opening and the closing line the window stays as it was. */
function byRoomTemperature({ previousRatio, operativeC }: AutomaticOpeningHour, { shutAtC, shutsBelowC, opensAboveC, openAtC }: AutomaticOpeningSettings): number {
  const share = (from: number, to: number) => Math.min(1, Math.max(0, (operativeC - from) / (to - from)));
  return Math.min(share(shutAtC, shutsBelowC), Math.max(previousRatio, share(opensAboveC, openAtC)));
}

/** The control works day and night and in empty rooms. The factor for noise and burglary belongs to people (Eq. 246). */
export function automaticBayOpening(hour: AutomaticOpeningHour): { readonly ratio: number; readonly opening: number } {
  const { operativeC, outdoorC, occupied, reachableShare, byHand, settings = defaultSettings(hour) } = hour, ratio = byRoomTemperature(hour, settings);
  const { outdoorShutAtC, outdoorOpenAtC, outdoorColderByK } = settings;
  const moderation = outdoorC <= outdoorShutAtC || outdoorC >= operativeC - outdoorColderByK ? 0
    : Math.min(1, (outdoorC - outdoorShutAtC) / (outdoorOpenAtC - outdoorShutAtC));
  const automatic = occupied ? 1 - reachableShare * OVERRULED_SHARE : 1; // Eq. 247
  return { ratio, opening: (1 - automatic) * byHand + automatic * moderation * ratio };
}
