/**
 * Hours in a row in which a generation does not meet its demand (§8.17.3, Eqs. 1059–1061, p. 688).
 * AMB-164: a generation has one count for heating and hot water together, and it stops while heating restarts.
 */

/**
 * @param unmet What the generators left to the next hour, for each service of this generation.
 * Hot water that a storage tank did not deliver is not a shortfall of the generators: leave it out.
 */
export function countUndersizedHours(previous: number, unmet: readonly number[], heatingRestarts: boolean): number {
  return !heatingRestarts && unmet.some(energy => energy > 0) ? previous + 1 : 0;
}

/** Eqs. 1060 and 1061: more than 6 and more than 72 hours in a row. */
export function undersizingOf(consecutiveHours: number) {
  return { consecutiveHours, shortThresholdExceeded: consecutiveHours > 6, longThresholdExceeded: consecutiveHours > 72 };
}
