/**
 * Validation utilities for solar distribution coefficients
 * Ensures finite source-derived coefficients retain their algebraic closure
 */

import { IntegratedSolarCoefficients } from './solar-distribution-integration.js';
import { logger } from '../../utils/logger.js';

const COEFFICIENT_EPSILON = 1e-6;

/**
 * Validate integrated solar coefficients for 3-node model
 * @param coefficients Integrated coefficients to validate
 * @throws Error if coefficients are invalid
 */
export function validateIntegratedCoefficients(coefficients: IntegratedSolarCoefficients): void {
  // Check finiteness
  if (
    !Number.isFinite(coefficients.fsa) ||
    !Number.isFinite(coefficients.frsd) ||
    !Number.isFinite(coefficients.frmd) ||
    !Number.isFinite(coefficients.frld)
  ) {
    throw new Error('Integrated solar coefficients must be finite numbers');
  }

  // Check individual ranges [0, 1]
  if (coefficients.fsa < 0 || coefficients.fsa > 1) {
    throw new Error(`fsa must be in [0,1], got ${coefficients.fsa}`);
  }
  // The mapped light-surface share may be negative and the mass share
  // may exceed one; these are Eqs. 351/352 results, not physical percentages.
  if (coefficients.frsd > 1) {
    throw new Error(`frsd must not exceed 1, got ${coefficients.frsd}`);
  }
  if (coefficients.frmd < 0) {
    throw new Error(`frmd must be non-negative, got ${coefficients.frmd}`);
  }

  // frld should always be 0 in 3-node model
  if (coefficients.frld !== 0) {
    logger.warn('frld should be 0 in 3-node model', { frld: coefficients.frld });
  }

  // Check sum of active coefficients (excluding frld)
  const sum = coefficients.fsa + coefficients.frsd + coefficients.frmd;

  if (Math.abs(sum - 1.0) > COEFFICIENT_EPSILON) {
    throw new Error(
      `Integrated solar coefficients must sum to 1.0 ` +
        `(got ${sum.toFixed(6)}). ` +
        `fsa=${coefficients.fsa}, frsd=${coefficients.frsd}, frmd=${coefficients.frmd}`
    );
  }

  logger.debug('Integrated coefficients validated', {
    coefficients,
    sum: sum.toFixed(6),
  });
}

/**
 * Create validated and frozen integrated coefficients
 * @param fsa Fraction to air node
 * @param frsd Fraction to surface node
 * @param frmd Fraction to mass node
 * @returns Frozen, validated coefficients
 */
export function createValidatedIntegratedCoefficients(
  fsa: number,
  frsd: number,
  frmd: number
): Readonly<IntegratedSolarCoefficients> {
  const coefficients: IntegratedSolarCoefficients = {
    fsa,
    frsd,
    frmd,
    frld: 0, // Always 0 in 3-node model
  };

  validateIntegratedCoefficients(coefficients);
  return Object.freeze(coefficients);
}
