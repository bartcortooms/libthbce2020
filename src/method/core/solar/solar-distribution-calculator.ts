/**
 * REQ-018: Geometry-based solar distribution calculator
 * Calculates frmd and frld coefficients from building surface areas
 *
 * Per Th-BCE 2020 specification equations (349)-(352):
 * - fsa (air fraction) is fixed at 0.1
 * - Spec ratios: frmd_spec = Amq / (Atparois - Abaies)
 * - Spec ratios: frld_spec = (Atparois - Amq - Abaies) / (Atparois - Abaies)
 *
 * This module returns FINAL SCALED coefficients:
 * - frmd = frmd_spec × (1 - fsa) = frmd_spec × 0.9
 * - frld = frld_spec × (1 - fsa) = frld_spec × 0.9
 * - Ensures fsa + frmd + frld = 1.0 exactly
 *
 * IMPORTANT: Uses AREA RATIOS ONLY, not absorptance weighting
 * Absorptance is handled at the bay calculation stage per Th-BCE 2020
 *
 * WARNING: Downstream code must NOT multiply by (1 - fsa) again
 */

import { SquareMeters } from '../../utils/units.js';
import { validateSolarCoefficients as validateCoefficients } from './coefficient-validator.js';

/**
 * Solar distribution coefficients
 * These determine how solar gains are distributed internally
 */
export interface SolarDistributionCoefficients {
  /** Fraction to air node (fixed at 0.1 per spec) */
  fsa: number;
  /** Derived share to heavy mass surfaces; may exceed one. */
  frmd: number;
  /** Derived share to light internal surfaces; may be negative. */
  frld: number;
}

/**
 * Input parameters for solar distribution calculation
 */
export interface SolarDistributionInput {
  /** Heavy mass surface area (Amq) */
  heavyMassArea: SquareMeters;
  /** Total internal surface area (Atparois) */
  totalInternalSurfaceArea: SquareMeters;
  /** Total glazing area (Abaies) */
  totalGlazingArea: SquareMeters;
}

/**
 * Calculate solar distribution coefficients based on building geometry
 *
 * REQ-018: Implements Th-BCE 2020 area ratios per equations (349)-(352)
 * The specification defines pure ratios: frmd_spec = Amq / (Atparois - Abaies)
 * This function returns FINAL SCALED coefficients:
 * - frmd = frmd_spec × (1 - fsa) where fsa = 0.1
 * - frld = frld_spec × (1 - fsa)
 * - Ensures fsa + frmd + frld = 1.0 exactly
 *
 * IMPORTANT: These are final coefficients. Do NOT multiply by (1 - fsa) again
 * in downstream code as the scaling is already applied here.
 *
 * @param input Building surface areas
 * @returns Final scaled solar distribution coefficients (sum = 1.0)
 */
export function calculateSolarDistribution(
  input: SolarDistributionInput
): Readonly<SolarDistributionCoefficients> {
  // Areas in Th-BCE 2020 nomenclature. Every input is a regulatory
  // geometry quantity: non-finite, negative or zero total surface fails fast
  // instead of falling back to fixed fractions (NO SILENT DEFAULTS).
  const Atparois = input.totalInternalSurfaceArea;
  const Amq = input.heavyMassArea;
  const Abaies = input.totalGlazingArea;
  if (!Number.isFinite(Atparois) || Atparois <= 0) {
    throw new Error(`Solar distribution (Eqs. 351/352) requires Atparois > 0; received ${String(Atparois)} m².`);
  }
  if (!Number.isFinite(Amq) || Amq < 0) {
    throw new Error(`Solar distribution (Eqs. 351/352) requires Amq >= 0; received ${String(Amq)} m².`);
  }
  if (!Number.isFinite(Abaies) || Abaies < 0) {
    throw new Error(`Solar distribution (Eqs. 351/352) requires Abaies >= 0; received ${String(Abaies)} m².`);
  }

  // Opaque (non-glazed) internal surface area: the Eq. 351/352 denominator
  const opaqueArea = Atparois - Abaies;

  // Fixed air fraction per specification
  const fsa = 0.1;

  // Eqs. 351/352 divide by Atparois − Abaies: a non-positive denominator is
  // invalid geometry, not a case to default.
  if (opaqueArea <= 0) {
    throw new Error(
      `Solar distribution (Eqs. 351/352) requires Atparois − Abaies > 0; received ${Atparois} − ${Abaies} m².`
    );
  }

  // Calculate area ratios per specification equations (349)-(352)
  // NO absorptance weighting - pure geometry
  // Eqs. 351/352 are finite signed ratios when Amq exceeds the positive
  // denominator. Amq is an equivalent daily exchange area, not a disjoint
  // subset of Atparois (Annexe IV §6.3.2, Table 90). Do not cap or normalize it.
  const frmd_ratio = Amq / opaqueArea;

  // Distribute remaining 90% (1 - fsa) proportionally
  const remainingFraction = 1.0 - fsa;
  const frmd = frmd_ratio * remainingFraction;

  // Calculate frld as residual to ensure exact sum of 1.0
  // This keeps fsa exactly 0.1 and avoids normalization
  const frld = remainingFraction - frmd;

  const coefficients = { fsa, frmd, frld };

  // Validate before returning
  validateCoefficients(coefficients);

  return Object.freeze(coefficients);
}
