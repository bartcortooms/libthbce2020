/**
 * Solar distribution coefficient validation
 * Ensures coefficients meet Th-BCE 2020 requirements
 */

import type { SolarDistributionCoefficients } from './solar-distribution-calculator.js';

/**
 * Epsilon tolerance for coefficient sum validation
 * Accounts for floating point arithmetic precision
 */
export const SOLAR_COEFFICIENT_EPSILON = 1e-6;

/**
 * Validate solar distribution coefficients
 *
 * Requirements:
 * 1. All coefficients must be finite numbers (not NaN or Infinity)
 * 2. fsa is in [0, 1]; the mass share is non-negative; the light share may be signed
 * 3. Sum must equal 1.0 (within epsilon tolerance)
 *
 * @param coefficients - The coefficients to validate
 * @throws Error if validation fails with detailed message
 */
export function validateSolarCoefficients(coefficients: SolarDistributionCoefficients): void {
  const { fsa, frmd, frld } = coefficients;

  // Check for finite numbers first
  if (!Number.isFinite(fsa) || !Number.isFinite(frmd) || !Number.isFinite(frld)) {
    throw new Error('Solar coefficients must be finite numbers');
  }

  // Validate individual ranges
  if (fsa < 0 || fsa > 1) {
    throw new Error(`fsa must be in [0,1], got ${fsa}`);
  }
  // Non-negative Amq over a positive denominator keeps the mass share
  // non-negative. Its upper bound and the light share's lower bound are
  // not physical input bounds: Eqs. 351/352 permit a signed light remainder.
  if (frmd < 0) {
    throw new Error(`frmd must be non-negative, got ${frmd}`);
  }
  if (frld > 1) {
    throw new Error(`frld must not exceed 1, got ${frld}`);
  }

  // Validate sum equals 1.0
  const sum = fsa + frmd + frld;
  const delta = Math.abs(sum - 1.0);
  if (delta > SOLAR_COEFFICIENT_EPSILON) {
    throw new Error(
      `Solar distribution coefficients must sum to 1.0 ` +
        `(got ${sum.toFixed(6)}, delta=${delta.toFixed(8)}). ` +
        `fsa=${fsa}, frmd=${frmd}, frld=${frld}`
    );
  }
}

/**
 * Safe coefficient validation that returns boolean
 * Useful for conditional logic without try-catch
 *
 * @param coefficients - The coefficients to validate
 * @returns true if valid, false otherwise
 */
export function isValidSolarCoefficients(coefficients: SolarDistributionCoefficients): boolean {
  try {
    validateSolarCoefficients(coefficients);
    return true;
  } catch {
    return false;
  }
}
