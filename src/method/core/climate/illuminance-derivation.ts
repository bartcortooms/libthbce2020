/**
 * ✅ Annexe III §3.1.3.5 « Calcul des données EDn et Edi » derives natural
 * illuminance (EDn, Edi) from the weather file irradiances (IDn, Idi).
 *
 *   EDn = IDn × P(γ)   with γ the sun elevation in DEGREES and P the
 *                      6th-degree polynomial below (lm/W; ≈107 lm/W at 45°)
 *   Edi = k × Idi      with k = 124 if IDn < 1 W/m², 128 if IDn > 120 W/m²,
 *                      116 otherwise (lm/W)
 *
 * Coefficients transcribed verbatim from the source. The polynomial can go
 * negative for γ near/below the horizon; EDn is clamped to ≥ 0 (IDn is 0 at
 * night anyway, so the clamp only guards numerical edge cases).
 *
 * AMB-027. Section 3.1.2 lists solar elevation in radians. Section 3.1.3.5
 * gives no unit for the polynomial. Here γ is in degrees, consistent with the
 * RT2012 illuminance model in EDF BuildSysPro 3.7.0. That model converts the
 * angle to radians only for trigonometric functions.
 */

/** P(γ) — direct-beam luminous efficacy [lm/W], γ in degrees. ✅ §3.1.3.5 */
export function directLuminousEfficacy(sunElevationDegrees: number): number {
  const g = sunElevationDegrees;
  return (
    -1.0375321e-8 * g ** 6 +
    2.90312257e-6 * g ** 5 -
    3.31804423e-4 * g ** 4 +
    1.99283162e-2 * g ** 3 -
    6.72171072e-1 * g ** 2 +
    1.24650445e1 * g +
    2.38954889
  );
}

/** k — diffuse luminous efficacy [lm/W], stepped on IDn. ✅ §3.1.3.5 */
export function diffuseLuminousEfficacy(directNormalIrradianceWm2: number): number {
  if (directNormalIrradianceWm2 < 1) return 124;
  if (directNormalIrradianceWm2 > 120) return 128;
  return 116;
}

export interface DerivedIlluminance {
  directNormalIlluminance: number; // EDn (lux)
  diffuseHorizontalIlluminance: number; // Edi (lux)
}

/**
 * Derive EDn/Edi per §3.1.3.5 from the weather file's irradiance and sun
 * elevation. Used by the CSV loader when the file has no illuminance
 * columns — which is the normal case for the distributed RE2020 files.
 */
export function deriveIlluminance(
  directNormalIrradianceWm2: number,
  diffuseHorizontalIrradianceWm2: number,
  sunElevationDegrees: number
): DerivedIlluminance {
  const eDn = directNormalIrradianceWm2 * directLuminousEfficacy(sunElevationDegrees);
  const eDi = diffuseHorizontalIrradianceWm2 * diffuseLuminousEfficacy(directNormalIrradianceWm2);
  return {
    directNormalIlluminance: Math.max(0, eDn),
    diffuseHorizontalIlluminance: Math.max(0, eDi),
  };
}
