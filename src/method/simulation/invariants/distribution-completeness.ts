/** 🔧 Numerical closure tolerance for the unit sum of a power distribution. */
const DISTRIBUTION_TOLERANCE = 0.0001;

/**
 * Check the shares before injecting the power into the network. A share may
 * be signed (REQ-018). Non-finite shares or a non-unit sum invalidate the run.
 */
export function assertCompleteDistribution(
  distribution: Readonly<Record<string, number>>,
  context: string
): void {
  let sum = 0;
  for (const [key, value] of Object.entries(distribution)) {
    if (!Number.isFinite(value)) {
      throw new Error(`Invalid distribution for ${context}: ${key}=${value} must be finite`);
    }
    sum += value;
  }
  if (!Number.isFinite(sum) || Math.abs(sum - 1) > DISTRIBUTION_TOLERANCE) {
    throw new Error(
      `Distribution incomplete for ${context}: sum=${sum} (expected 1). ` +
        Object.entries(distribution).map(([key, value]) => `${key}=${value}`).join(', ')
    );
  }
}
