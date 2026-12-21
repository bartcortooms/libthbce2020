/**
 * Building-specific modulation coefficients
 * Mbcombles, Mbbruit, Mccombles, Mccat, Micombles
 */

import { BuildingUsage, ClimateZone, NoiseZone, ConstraintCategory } from '../types.js';
import { decimal, divide, multiply, type ExactRegulatoryValue } from '../bbio-dh-precision.js';

/**
 * Calculate Mbcombles coefficient for Bbio_max (attic modulation)
 * @param buildingUsage Building usage type
 * @param surfaceCombles Converted-attic floor area below 1.8m in m²; MI requires explicit zero when absent
 * @param surfaceRef Reference surface in m²
 * @returns Mbcombles coefficient
 */
export function calculateMbcombles(buildingUsage: BuildingUsage, surfaceCombles: number | undefined, surfaceRef: number): number {
  const result = calculateMbcomblesValue(buildingUsage, surfaceCombles, surfaceRef, false);
  if (typeof result !== 'number') throw new Error('Numeric Bbio attic calculation returned an exact carrier.');
  return result;
}
export function calculateMbcomblesExact(buildingUsage: BuildingUsage, surfaceCombles: number | undefined, surfaceRef: number): ExactRegulatoryValue {
  const result = calculateMbcomblesValue(buildingUsage, surfaceCombles, surfaceRef, true);
  if (typeof result === 'number') throw new Error('Exact Bbio attic calculation returned a numeric projection.');
  return result;
}
function calculateMbcomblesValue(
  buildingUsage: BuildingUsage,
  surfaceCombles: number | undefined,
  surfaceRef: number,
  exact: boolean
): number | ExactRegulatoryValue {
  if (!Object.values(BuildingUsage).includes(buildingUsage)) {
    throw new Error(`Unknown building usage: ${buildingUsage}`);
  }
  if (buildingUsage !== BuildingUsage.MAISON_INDIVIDUELLE) {
    return exact === true ? decimal(0) : 0; // Only applies to individual houses
  }

  // ✅ Annexe R.172-4, post-RETEX 2024, Chapitre III.I.1 (PDF p6):
  // Mbcombles = 0.4 * Scombles / Sref. Missing area is not authored zero.
  if (surfaceCombles === undefined || !Number.isFinite(surfaceCombles) || surfaceCombles < 0) {
    throw new Error(
      `surfaceCombles must be explicit, finite and >= 0 for individual housing; received ${surfaceCombles}`
    );
  }
  if (!Number.isFinite(surfaceRef) || surfaceRef <= 0) {
    throw new Error(
      `surfaceRef must be finite and > 0 for attic modulation; received ${surfaceRef}`
    );
  }

  // AMB-067: preserve the source ratio before binary64 multiplication/division.
  return exact === true ? divide(multiply(decimal(0.4), decimal(surfaceCombles)), decimal(surfaceRef))
    : (0.4 * surfaceCombles) / surfaceRef;
}

/**
 * Calculate Mbbruit coefficient for Bbio_max (noise exposure modulation)
 * @param buildingUsage Building usage type
 * @param climateZone Climate zone
 * @param noiseZone Noise exposure zone
 * @param constraintCategory Office building/part's authored Chapter V external-constraint category
 * @returns Mbbruit coefficient
 */
export function calculateMbbruit(
  buildingUsage: BuildingUsage,
  climateZone: ClimateZone,
  noiseZone: NoiseZone | undefined,
  constraintCategory?: ConstraintCategory
): number {
  if (!Object.values(BuildingUsage).includes(buildingUsage)) {
    throw new Error(`Unknown building usage: ${buildingUsage}`);
  }
  if (!Object.values(ClimateZone).includes(climateZone)) {
    throw new Error(`Unknown climate zone: ${climateZone}`);
  }
  if (noiseZone !== undefined && !Object.values(NoiseZone).includes(noiseZone)) {
    throw new Error(`noiseZone must be BR1, BR2 or BR3; received ${noiseZone}`);
  }
  if (buildingUsage === BuildingUsage.BUREAUX) {
    // ✅ Annexe R.172-4, post-RETEX 2024, Chapitre III.I.3 (PDF p9):
    // BR1 / BR2,BR3 / Cat3 -> 0 / 0 / 0.4. Chapter V defines Cat3
    // independently of BR. Even BR1 cannot suppress an authored Cat3.
    if (
      constraintCategory !== ConstraintCategory.CATEGORY_1 &&
      constraintCategory !== ConstraintCategory.CATEGORY_2 &&
      constraintCategory !== ConstraintCategory.CATEGORY_3
    ) {
      throw new Error(
        `constraintCategory must be explicit as 1, 2 or 3 for the office building/part; received ${constraintCategory}`
      );
    }
    return constraintCategory === ConstraintCategory.CATEGORY_3 ? 0.4 : 0;
  }
  // ✅ Annexe R.172-4, post-RETEX 2024, Chapitre III.I.1–2 (PDF pp7–8).
  // Require the operand only where the residential table depends on it.
  const residentialNoiseRequired =
    (buildingUsage === BuildingUsage.MAISON_INDIVIDUELLE &&
      (climateZone === ClimateZone.H2d || climateZone === ClimateZone.H3)) ||
    (buildingUsage === BuildingUsage.LOGEMENT_COLLECTIF &&
      (climateZone === ClimateZone.H1c ||
        climateZone === ClimateZone.H2c ||
        climateZone === ClimateZone.H2d ||
        climateZone === ClimateZone.H3));
  if (residentialNoiseRequired && noiseZone === undefined) {
    throw new Error(
      `noiseZone is required for ${buildingUsage} in ${climateZone}; supply BR1, BR2 or BR3`
    );
  }
  if (noiseZone === NoiseZone.BR1) {
    return 0;
  }

  switch (buildingUsage) {
    case BuildingUsage.MAISON_INDIVIDUELLE:
      // BR2/BR3 only affect H2d and H3 zones
      if (
        (noiseZone === NoiseZone.BR2 || noiseZone === NoiseZone.BR3) &&
        (climateZone === ClimateZone.H2d || climateZone === ClimateZone.H3)
      ) {
        return 0.1;
      }
      return 0;

    case BuildingUsage.LOGEMENT_COLLECTIF:
      if (noiseZone === NoiseZone.BR2 || noiseZone === NoiseZone.BR3) {
        switch (climateZone) {
          case ClimateZone.H1c:
          case ClimateZone.H2c:
            return 0.1;
          case ClimateZone.H2d:
          case ClimateZone.H3:
            return 0.2;
          default:
            return 0;
        }
      }
      return 0;

    case BuildingUsage.ENSEIGNEMENT_PRIMAIRE:
    case BuildingUsage.ENSEIGNEMENT_SECONDAIRE:
      return 0; // No noise modulation for schools

    default:
      return 0;
  }
}

/**
 * Calculate Mccombles coefficient for Cep_max (attic modulation)
 * Same as Mbcombles
 */
export const calculateMccombles = calculateMbcombles;

/**
 * Calculate Mccat coefficient for Cep_max (constraint category modulation)
 * @param buildingUsage Building usage type
 * @param constraintCategory External constraint category
 * @param climateZone Climate zone
 * @returns Mccat coefficient
 */
export function calculateMccat(
  buildingUsage: BuildingUsage,
  constraintCategory: ConstraintCategory | undefined,
  climateZone: ClimateZone
): number {
  if (!constraintCategory || constraintCategory === ConstraintCategory.CATEGORY_1) {
    return 0; // No modulation for category 1
  }

  switch (buildingUsage) {
    case BuildingUsage.MAISON_INDIVIDUELLE:
    case BuildingUsage.LOGEMENT_COLLECTIF:
      if (
        constraintCategory === ConstraintCategory.CATEGORY_2 &&
        (climateZone === ClimateZone.H2d || climateZone === ClimateZone.H3)
      ) {
        return 0.1;
      }
      return 0;

    case BuildingUsage.BUREAUX:
      return 0; // No constraint category modulation for offices

    case BuildingUsage.ENSEIGNEMENT_PRIMAIRE:
    case BuildingUsage.ENSEIGNEMENT_SECONDAIRE:
      if (constraintCategory === ConstraintCategory.CATEGORY_2) {
        return 0.05;
      }
      return 0;

    default:
      return 0;
  }
}

/**
 * Calculate Micombles coefficient for Ic_construction_max (attic modulation)
 * Same as Mbcombles for individual houses, 0 for others
 */
export const calculateMicombles = calculateMbcombles;
