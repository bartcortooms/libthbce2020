/**
 * Centralized thermal exchange coefficients
 * Based on Th-BCE 2020 normative values
 *
 * @source Th-BCE 2020 nomenclature and equations
 */

import { ValidationError, CalculationError } from '../../utils/error-builder.js';

/**
 * Interior convective heat transfer coefficient
 * @source ✅ Th-BCE 2020 nomenclature
 * @units W/(m²·K)
 */
export const HCI_INTERIOR_CONVECTIVE = 2.5;

/**
 * Interior radiative heat transfer coefficient
 * @source ✅ Th-BCE 2020 nomenclature
 * @units W/(m²·K)
 */
export const HRI_INTERIOR_RADIATIVE = 5.5;

/**
 * Surface radiative heat transfer coefficient
 * Defined as 1.2 × hri per specification
 * @source ✅ Th-BCE 2020: hrs = 1.2 × hri
 * @units W/(m²·K)
 */
export const HRS_SURFACE_RADIATIVE = 1.2 * HRI_INTERIOR_RADIATIVE; // = 6.6

/**
 * Calculate the mean radiant temperature reconstruction coefficient (ptrm).
 *
 * AMB-004: θs is a fictive resolution temperature (§5.21.1), not a physical
 * surface temperature. Equations 369–370 undo its mixing with air temperature:
 * ptrm = 1 + hci/hrs. This coefficient is not a convex averaging weight.
 *
 * @source ✅ Annexe III, §5.21.3.13, Eqs. 369–370; §5.21.3.4, Eqs. 323–325
 * @param hci Interior convective coefficient (default: 2.5 W/(m²·K))
 * @param hrs Surface radiative coefficient (default: 6.6 W/(m²·K); must be positive)
 * @returns ptrm coefficient (≈ 1.3787879 with conventional coefficients)
 */
export function calculatePtrm(
  hci: number = HCI_INTERIOR_CONVECTIVE,
  hrs: number = HRS_SURFACE_RADIATIVE
): number {
  // Check for non-finite inputs
  if (!Number.isFinite(hci) || !Number.isFinite(hrs)) {
    throw new Error(`Coefficients must be finite: hci=${hci}, hrs=${hrs}`);
  }
  // Check for negative values
  if (hci < 0 || hrs < 0) {
    throw new ValidationError('Heat transfer coefficients must be non-negative')
      .withValue('hci', hci, 2)
      .withValue('hrs', hrs, 2)
      .withSuggestion('Ensure coefficients are positive values')
      .atLocation('thermal-coefficients.ts', 'calculatePtrm', 52)
      .build();
  }
  // Equation 370 requires a nonzero radiative denominator, even if hci is zero.
  if (hrs === 0) {
    throw new CalculationError('Cannot calculate ptrm with zero surface radiative coefficient')
      .withValue('hci', hci)
      .withValue('hrs', hrs)
      .withContext('formula', 'ptrm = 1 + hci / hrs')
      .withSuggestion('Provide hrs > 0 for the radiant-temperature reconstruction')
      .atLocation('thermal-coefficients.ts', 'calculatePtrm')
      .build();
  }
  const ptrm = 1 + hci / hrs;
  if (!Number.isFinite(ptrm)) {
    throw new CalculationError('Calculated ptrm must be finite')
      .withValue('hci', hci)
      .withValue('hrs', hrs)
      .withContext('formula', 'ptrm = 1 + hci / hrs')
      .atLocation('thermal-coefficients.ts', 'calculatePtrm')
      .build();
  }
  return ptrm;
}

/**
 * Get operative temperature weighting coefficient (ptop)
 *
 * REQ-021: Per Equation 314, ptop = 0.5
 * This makes operative temperature the average of radiant and air temperatures
 *
 * @returns ptop coefficient (always 0.5)
 */
export function getPtop(): number {
  return 0.5;
}

/**
 * Thermal coefficient configuration for testing
 * Allows overriding default values for property-based testing
 */
export interface ThermalCoefficientConfig {
  hci?: number;
  hri?: number;
  hrs?: number;
}

/**
 * Get thermal coefficients with optional overrides
 * Primarily for testing different coefficient values
 */
export function getThermalCoefficients(config?: ThermalCoefficientConfig) {
  const hci = config?.hci ?? HCI_INTERIOR_CONVECTIVE;
  const hri = config?.hri ?? HRI_INTERIOR_RADIATIVE;
  const hrs = config?.hrs ?? HRS_SURFACE_RADIATIVE;

  return {
    hci,
    hri,
    hrs,
    ptrm: calculatePtrm(hci, hrs),
    ptop: getPtop(),
  };
}

/**
 * Validate thermal coefficient relationships
 * Ensures coefficients maintain expected relationships
 */
export function validateCoefficients(config?: ThermalCoefficientConfig): boolean {
  // Get raw config values, handling potential invalids
  const hci = config?.hci ?? HCI_INTERIOR_CONVECTIVE;
  const hri = config?.hri ?? HRI_INTERIOR_RADIATIVE;
  const hrs = config?.hrs ?? HRS_SURFACE_RADIATIVE;

  // Check basic validity
  if (!Number.isFinite(hci) || !Number.isFinite(hri) || !Number.isFinite(hrs)) {
    return false;
  }
  if (hci <= 0 || hri <= 0 || hrs <= 0) {
    return false;
  }

  // Check expected relationship: hrs ≈ 1.2 × hri
  // Allow 5% tolerance for testing variations
  const expectedHrs = 1.2 * hri;
  const tolerance = 0.05 * expectedHrs;
  if (Math.abs(hrs - expectedHrs) > tolerance) {
    return false;
  }

  // AMB-004: Eq. 370 is a reconstruction coefficient, at least 1 for hci >= 0.
  // Use try-catch since calculatePtrm validates inputs
  try {
    const ptrm = calculatePtrm(hci, hrs);
    if (!Number.isFinite(ptrm) || ptrm < 1) {
      return false;
    }
  } catch {
    return false;
  }

  return true;
}
