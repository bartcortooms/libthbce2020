/**
 * Hourly first-law residual in W: gains − losses − storage-change rate.
 * Sum magnitudes for the reference flow so cancellation cannot shrink the scale.
 *
 * 🔧 The absolute floor covers near-idle hours. The relative term accounts for
 * rounding that grows with the building's heat flows. In five synthetic years
 * varying insulation, glazing and envelope area, the largest measured absolute
 * residual was 2.00e-10 W and the largest ratio to gross flow was 1.26e-13.
 * Both margins leave room for aggregation while keeping sign errors and
 * double-counted heat visible.
 */

export const ENERGY_BALANCE_TOLERANCE = {
  /**
   * Absolute tolerance floor
   * @source 🔧 Engineering margin on measured solver numerics (see module doc)
   * @units W
   * @value 0.1
   */
  FLOOR_W: 0.1,

  /**
   * Relative tolerance as a fraction of the hour's gross energy flow
   * @source 🔧 Engineering margin on measured solver numerics (see module doc)
   * @units dimensionless (W per W of gross flow)
   * @value 1e-6
   */
  RELATIVE: 1e-6,
} as const;

/**
 * Scale-aware energy-balance tolerance for one hour.
 *
 * @param grossFlowW sum of the magnitudes of every balance term (W):
 *   |solar| + |internal| + |heating| + |ventilation| + |transmission| +
 *   |cooling| + |storage-change rate|
 * @returns maximum acceptable |gains − losses − storage| residual (W)
 */
export function energyBalanceToleranceW(grossFlowW: number): number {
  if (!Number.isFinite(grossFlowW) || grossFlowW < 0) {
    throw new Error(
      `energyBalanceToleranceW: gross energy flow must be a non-negative finite number, got ${grossFlowW}`
    );
  }
  return Math.max(
    ENERGY_BALANCE_TOLERANCE.FLOOR_W,
    ENERGY_BALANCE_TOLERANCE.RELATIVE * grossFlowW
  );
}
