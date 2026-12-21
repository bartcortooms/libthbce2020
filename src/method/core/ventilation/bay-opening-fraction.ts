/**
 * REQ-027 / AMB-025: Table 35 defines Rouvmax,b on the whole bay area,
 * including fixed parts, in [0,1]. Eq. 238 consumes the authored fraction;
 * Table 44's type/angle-specific values cannot supply an unknown input.
 */
export function requireBayOpeningFraction(value: unknown, context: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 1) {
    throw new Error(
      `${context}.aouvMaxFraction requires an explicit finite Rouvmax,b in [0, 1]; ` +
      `received ${String(value)}. Supply the whole-bay fraction, including fixed parts, ` +
      `or an attributable Table 44 type/angle mapping; use explicit 0 for a fixed bay.`
    );
  }
  return value;
}
