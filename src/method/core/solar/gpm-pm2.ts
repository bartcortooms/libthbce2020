/**
 * REQ-024: Second protection mobile (PM2, anti-glare) — Annexe III §5.9.3.5.
 * PM2 is luminous-only: it affects daylight/lighting, never the thermal path.
 *
 * Spec: if Etp** < Ecl2_occ1 → Rprot2 = Rprot2occ0 + (1 − Rprot2occ0)·(Etp** ÷ Ecl2_occ1);
 * else Rprot2 = 1. Convention Rprot2occ0 = 0; in inoccupation Rprot2 = 0.
 * PM2 applies only to the unshaded portion of PM1.
 *
 * The caller selects the Ecl2 column in Figures 35 and 38. A branch without
 * a threshold returns undefined.
 */
export function computeRprot2LuminousOnly(
  etpLux: number,
  options: { occupied: boolean; ecl2?: number }
): number | undefined {
  if (!options.occupied) return 0;
  const ecl2 = options.ecl2;
  if (ecl2 === undefined) return undefined;
  if (!isFinite(etpLux) || etpLux < 0) return 0;
  if (!isFinite(ecl2) || ecl2 <= 0) return undefined;
  const ratio = etpLux / ecl2;
  if (ratio >= 1) return 1;
  if (ratio <= 0) return 0;
  return ratio; // Rprot2occ0 = 0 conventionally, so the law reduces to the ratio
}
