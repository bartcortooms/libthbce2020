import type { Window } from '../building/types.js';

/**
 * Our hypothesis ASSUMED_SHUTTER_LIMITS (AMB-267): the temperature limits, in °C, of an automatic shutter whose limits nobody declared.
 * Found by fitting. The text gives no value (Annexe III Table 33, p. 181).
 */
export const assumedShutterLimits = { tophLimHighC: 25, tophLimLowC: 24 } as const;

/** The temperature limits of an automatic shutter or roller blind and how it goes from one to the other. The published method takes those of the declaration. */
export function shutterTemperatures({ tophLimHighC, tophLimLowC, temperaturesAssumed }: NonNullable<Window['gpmAutoController']>, hypothesis: boolean) {
  return hypothesis && temperaturesAssumed ? { ...assumedShutterLimits, switchesByDirection: true }
    : { tophLimHighC: tophLimHighC!, tophLimLowC: tophLimLowC! };
}
