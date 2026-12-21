/**
 * Protection-mobile air passage for natural bay opening.
 *
 * REQ-024 / REQ-027 — Annexe III Table 40 and Equation 239:
 *
 *   Aouvmax_ac_PM = Aouvmax × (Rprot × Taux_passage_air_PM + 1 − Rprot)
 *
 * Runtime classes are protected-only (0..4). Source class 5 is the separate
 * no-protection state and must be normalized at the input boundary rather
 * than admitted here.
 */

import type { ProtectedPmAirPassageClass, Window } from '../building/types.js';
import { squareMeters, type SquareMeters } from '../../utils/units.js';

/** Stable machine-readable reasons for protected-bay input rejection. */
export type ProtectedPmAirPassageInputErrorCode =
  | 'INVALID_PROTECTED_CLASS'
  | 'MISSING_PROTECTED_CLASS'
  | 'CLASS_WITHOUT_PROTECTION'
  | 'TYPE_LEVEL_CLASS_WITHOUT_BAY_CLASS'
  | 'CONFLICTING_CLASS_DECLARATIONS'
  | 'NO_PROTECTION_CLASS_WITH_PROTECTION';

/** A fail-fast protected-bay input/declaration error. */
export class ProtectedPmAirPassageInputError extends Error {
  constructor(
    readonly code: ProtectedPmAirPassageInputErrorCode,
    message: string
  ) {
    super(message);
    this.name = 'ProtectedPmAirPassageInputError';
  }
}

/** @source ✅ Annexe III Table 40 — exact protected-class air-passage rates. */
export const PROTECTED_PM_AIR_PASSAGE_RATE_BY_CLASS = Object.freeze({
  0: 0,
  1: 0.1,
  2: 0.25,
  3: 0.5,
  4: 0.75,
} satisfies Record<ProtectedPmAirPassageClass, number>);

function formatReceived(value: unknown): string {
  if (value === undefined) return 'undefined';
  if (typeof value === 'number' && !Number.isFinite(value)) return String(value);
  return JSON.stringify(value);
}

/** Strictly parse a protected Table 40 class without coercion or defaults. */
export function parseProtectedPmAirPassageClass(
  value: unknown,
  fieldPath: string
): ProtectedPmAirPassageClass {
  if (
    typeof value !== 'number' ||
    !Number.isFinite(value) ||
    !Number.isInteger(value) ||
    value < 0 ||
    value > 4
  ) {
    throw new ProtectedPmAirPassageInputError(
      'INVALID_PROTECTED_CLASS',
      `${fieldPath} must be an explicit protected Typo_PM integer 0, 1, 2, 3, or 4; ` +
        `received ${formatReceived(value)}. No protection is represented separately, not as ` +
        `protected class 5, and the class is never coerced or defaulted.`
    );
  }
  return value as ProtectedPmAirPassageClass;
}

/** Validate the runtime PM/class pairing at a named bay boundary. */
export function validateProtectedPmAirPassageDeclaration(
  bay: Pick<Window, 'pmType' | 'pmAirPassageClass'>,
  bayPath: string
): void {
  if (bay.pmType === undefined) {
    if (bay.pmAirPassageClass !== undefined) {
      throw new ProtectedPmAirPassageInputError(
        'CLASS_WITHOUT_PROTECTION',
        `${bayPath}.pmAirPassageClass (raw Typo_PM) is declared as ` +
          `${formatReceived(bay.pmAirPassageClass)}, but ${bayPath}.pmType is absent. ` +
          `Protected classes 0..4 require an actual protection mobile.`
      );
    }
    return;
  }

  if (bay.pmAirPassageClass === undefined) {
    throw new ProtectedPmAirPassageInputError(
      'MISSING_PROTECTED_CLASS',
      `${bayPath}.pmAirPassageClass (raw Typo_PM) is required when ` +
        `${bayPath}.pmType='${bay.pmType}' is declared. Provide one explicit per-bay class ` +
        `0..4; protection labels and roller-shutter boxes do not determine it.`
    );
  }

  parseProtectedPmAirPassageClass(
    bay.pmAirPassageClass,
    `${bayPath}.pmAirPassageClass (raw Typo_PM)`
  );
}

/** Return the exact Table 40 air-passage rate for a protected class. */
export function getProtectedPmAirPassageRate(
  pmClass: unknown
): number {
  const validClass = parseProtectedPmAirPassageClass(pmClass, 'Table 40 Typo_PM');
  return PROTECTED_PM_AIR_PASSAGE_RATE_BY_CLASS[validClass];
}

/** Validate and return a GPM-produced Rprot value without clamping. */
export function requireRprotFraction(value: unknown, context: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 1) {
    throw new Error(
      `${context} must be a finite Rprot in [0, 1]; received ${formatReceived(value)}. ` +
        `The hourly protection state is rejected rather than clamped, coerced, or defaulted.`
    );
  }
  return value;
}

function requireFiniteNonNegativeAouvmax(value: SquareMeters, context: string): void {
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(
      `${context} must be a finite non-negative Aouvmax; received ${formatReceived(value)}.`
    );
  }
}

/**
 * Apply Equation 239 to one protected bay.
 *
 * This computes the achievable maximum. The caller still applies
 * `min(Rouv × Aouvmax, Aouvmax_ac_PM)` per bay before summing bays.
 */
export function computeProtectedPmEffectiveMaximumOpening(
  aouvMaxM2: SquareMeters,
  rprot: number,
  pmClass: ProtectedPmAirPassageClass
): SquareMeters {
  requireFiniteNonNegativeAouvmax(aouvMaxM2, 'Equation 239 Aouvmax');
  const validRprot = requireRprotFraction(rprot, 'Equation 239 Rprot');
  const validClass = parseProtectedPmAirPassageClass(pmClass, 'Equation 239 Typo_PM');
  const rate = getProtectedPmAirPassageRate(validClass);
  // @source ✅ Annexe III Eq. 239.
  return squareMeters(aouvMaxM2 * (validRprot * rate + 1 - validRprot));
}

/** Explicit shared boundary for protected and separate no-protection bays. */
export type BayPmAirPassageState =
  | { kind: 'no-protection' }
  | {
      kind: 'protected';
      rprot: number;
      pmClass: ProtectedPmAirPassageClass;
    };

/**
 * Return one bay's achievable maximum opening without treating a missing
 * protected class as no protection.
 */
export function computeBayEffectiveMaximumOpening(
  aouvMaxM2: SquareMeters,
  state: BayPmAirPassageState
): SquareMeters {
  requireFiniteNonNegativeAouvmax(aouvMaxM2, 'Bay Aouvmax');
  if (state.kind === 'no-protection') return aouvMaxM2;
  return computeProtectedPmEffectiveMaximumOpening(aouvMaxM2, state.rprot, state.pmClass);
}
