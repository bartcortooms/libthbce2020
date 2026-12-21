/**
 * Surface modulation coefficients
 * Mbsurf_moy, Mbsurf_tot, Mcsurf_moy, Mcsurf_tot, Misurf_moy, Misurf_tot
 */

import { BuildingUsage } from '../types.js';
import { decimal, add, subtract, multiply, divide, compare, type ExactRegulatoryValue } from '../bbio-dh-precision.js';

// One branch/table serves numeric diagnostics and exact Bbio thresholds (AMB-067).
function linear(offset: number, slope: number, operation: '+' | '-', area: number, exact: boolean | undefined, exactArea?: ExactRegulatoryValue): number | ExactRegulatoryValue {
  if (exact === true) {
    const term = multiply(decimal(slope), exactArea === undefined ? decimal(area) : exactArea);
    return operation === '+' ? add(decimal(offset), term) : subtract(decimal(offset), term);
  }
  return operation === '+' ? offset + slope * area : offset - slope * area;
}
function coefficient(points: number | ExactRegulatoryValue, base: number): number | ExactRegulatoryValue {
  return typeof points === 'number' ? points / base : divide(points, decimal(base));
}
function constant(value: number, exact: boolean | undefined): number | ExactRegulatoryValue {
  return exact === true ? decimal(value) : value;
}

/**
 * ✅ Décret n° 2024-1258, art. 3 (RETEX 2024). The amended table applies
 * from 1 January 2025. For 2022–2024 use the table in décret n° 2021-1004.
 * The filing year is sufficient to choose between these two tables.
 */
export const RETEX_2024_FIRST_PERMIT_YEAR = 2025;

/** First year RE2020 thresholds apply to housing (décret n° 2021-1004 Art1). */
const RE2020_FIRST_PERMIT_YEAR = 2022;

/**
 * Maisons individuelles ou accolées: Mbsurf_moy × Bbio_maxmoyen, in points.
 *
 * Annexe R.172-4, Chapter III.I.1, p. 7 of the ministry consolidation.
 * Décret n° 2024-1258 changes the individual-house table for filings from 2025.
 */
function individualHouseMbsurfMoyPoints(
  surfaceMoyLgt: number,
  permitYear: number,
  exact: boolean | undefined,
  exactMean?: ExactRegulatoryValue
): number | ExactRegulatoryValue {
  const atMost = (bound: number) => exactMean === undefined
    ? surfaceMoyLgt <= bound : compare(exactMean, decimal(bound)) <= 0;
  if (permitYear < RETEX_2024_FIRST_PERMIT_YEAR) {
    // ✅ Annexe R.172-4 before RETEX 2024 (décret n° 2021-1004, as consolidated
    // through décret n° 2022-305), Chapitre III.I.1, ministry PDF p7.
    if (atMost(100)) return linear(49, 0.5, '-', surfaceMoyLgt, exact, exactMean);
    if (atMost(150)) return linear(19, 0.2, '-', surfaceMoyLgt, exact, exactMean);
    return constant(-11, exact);
  }
  // ✅ Annexe R.172-4 post-RETEX 2024 (décret n° 2024-1258), Chapitre III.I.1,
  // ministry PDF p7; unchanged in the post-décret-2026-200 consolidation.
  if (atMost(100)) return linear(49, 0.49, '-', surfaceMoyLgt, exact, exactMean);
  if (atMost(150)) return linear(18, 0.18, '-', surfaceMoyLgt, exact, exactMean);
  return constant(-9, exact);
}

/**
 * Calculate Mbsurf_moy for Bbio_max based on average dwelling surface
 * @param buildingUsage Building usage type
 * @param surfaceMoyLgt Smoy_lgt = same building/part Sref / NL in m²; required for residential usages
 * @param bbioMaxMoyen Base Bbio_max value
 * @param permitYear Authored permit/declaration filing year (never today's
 *   date). Selects the individual-house table: décret 2021-1004 for 2022-2024,
   *   décret 2024-1258 from 2025. Décret 2026-200 preserves this table and
   *   adds MbHSP separately. Both editions use the same collective housing
   *   table. Every residential calculation requires a valid filing year.
 * @param exactMean Optional original SHAB/NL ratio for an owned residential part;
 *   selects the same source branch for numeric diagnostics and exact assembly.
 * @returns Mbsurf_moy coefficient
 */
export function calculateMbsurfMoy(
  buildingUsage: BuildingUsage,
  surfaceMoyLgt: number | undefined,
  bbioMaxMoyen: number,
  permitYear: number,
  exactMean?: ExactRegulatoryValue
): number {
  const result = calculateMbsurfMoyValue(buildingUsage, surfaceMoyLgt, bbioMaxMoyen, permitYear, false, exactMean);
  if (typeof result !== 'number') throw new Error('Numeric Bbio surface calculation returned an exact carrier.');
  return result;
}
export function calculateMbsurfMoyExact(
  buildingUsage: BuildingUsage,
  surfaceMoyLgt: number | undefined,
  bbioMaxMoyen: number,
  permitYear: number,
  exactMean?: ExactRegulatoryValue
): ExactRegulatoryValue {
  const result = calculateMbsurfMoyValue(buildingUsage, surfaceMoyLgt, bbioMaxMoyen, permitYear, true, exactMean);
  if (typeof result === 'number') throw new Error('Exact Bbio surface calculation returned a numeric projection.');
  return result;
}
function calculateMbsurfMoyValue(
  buildingUsage: BuildingUsage,
  surfaceMoyLgt: number | undefined,
  bbioMaxMoyen: number,
  permitYear: number,
  exact: boolean,
  exactMean?: ExactRegulatoryValue
): number | ExactRegulatoryValue {
  if (!Object.values(BuildingUsage).includes(buildingUsage)) {
    throw new Error(`Unknown building usage: ${buildingUsage}`);
  }
  if (
    buildingUsage !== BuildingUsage.MAISON_INDIVIDUELLE &&
    buildingUsage !== BuildingUsage.LOGEMENT_COLLECTIF
  ) {
    return constant(0, exact);
  }
  // ✅ Annexe R.172-4, Chapitre I.XI (PDF p2, same text before and after
  // RETEX 2024) and III.I.1–2 (PDF pp7–8).
  // Scenario A_lgt is a different area and cannot stand in for this operand.
  if (surfaceMoyLgt === undefined || !Number.isFinite(surfaceMoyLgt) || surfaceMoyLgt <= 0) {
    throw new Error(
      `surfaceMoyLgt (same-scope Sref / NL) must be explicit, finite and > 0 for ${buildingUsage}; received ${surfaceMoyLgt}`
    );
  }
  if (!Number.isFinite(bbioMaxMoyen) || bbioMaxMoyen <= 0) {
    throw new Error(`bbioMaxMoyen must be finite and > 0; received ${bbioMaxMoyen}`);
  }
  if (!Number.isInteger(permitYear) || permitYear < RE2020_FIRST_PERMIT_YEAR) {
    throw new Error(
      `permitYear (authored permit/declaration filing year) must be an integer from ${RE2020_FIRST_PERMIT_YEAR} for ${buildingUsage} Mbsurf_moy; received ${permitYear}`
    );
  }
  if (exactMean !== undefined && compare(exactMean, decimal(0)) <= 0) {
    throw new Error('Original residential SHAB/NL ratio must be positive.');
  }
  const atMost = (bound: number) => exactMean === undefined
    ? surfaceMoyLgt <= bound : compare(exactMean, decimal(bound)) <= 0;

  switch (buildingUsage) {
    case BuildingUsage.MAISON_INDIVIDUELLE:
      return coefficient(individualHouseMbsurfMoyPoints(surfaceMoyLgt, permitYear, exact, exactMean), bbioMaxMoyen);

    case BuildingUsage.LOGEMENT_COLLECTIF:
      if (atMost(80)) {
        return coefficient(linear(-6, 0.1, '+', surfaceMoyLgt, exact, exactMean), bbioMaxMoyen);
      } else if (atMost(120)) {
        return coefficient(linear(-2, 0.05, '+', surfaceMoyLgt, exact, exactMean), bbioMaxMoyen);
      } else {
        return coefficient(constant(4, exact), bbioMaxMoyen);
      }

    default:
      return constant(0, exact); // No surface modulation for other building types
  }
}

/**
 * Calculate Mbsurf_tot for Bbio_max based on total reference surface
 * @param buildingUsage Building usage type
 * @param surfaceRef Total reference surface of all same-usage parts in m² (Chapter II.I)
 * @param bbioMaxMoyen Base Bbio_max value
 * @param permitYear Authored permit/declaration year; required for offices above 500m²
 * @returns Mbsurf_tot coefficient
 */
export function calculateMbsurfTot(buildingUsage: BuildingUsage, surfaceRef: number, bbioMaxMoyen: number, permitYear?: number): number {
  const result = calculateMbsurfTotValue(buildingUsage, surfaceRef, bbioMaxMoyen, permitYear, false);
  if (typeof result !== 'number') throw new Error('Numeric Bbio surface calculation returned an exact carrier.');
  return result;
}
export function calculateMbsurfTotExact(buildingUsage: BuildingUsage, surfaceRef: number, bbioMaxMoyen: number, permitYear: number | undefined, exactArea?: ExactRegulatoryValue): ExactRegulatoryValue {
  const result = calculateMbsurfTotValue(buildingUsage, surfaceRef, bbioMaxMoyen, permitYear, true, exactArea);
  if (typeof result === 'number') throw new Error('Exact Bbio surface calculation returned a numeric projection.');
  return result;
}
function calculateMbsurfTotValue(
  buildingUsage: BuildingUsage,
  surfaceRef: number,
  bbioMaxMoyen: number,
  permitYear: number | undefined,
  exact: boolean,
  exactArea?: ExactRegulatoryValue
): number | ExactRegulatoryValue {
  const atMost = (bound: number) => exact === true && exactArea !== undefined
    ? compare(exactArea, decimal(bound)) <= 0 : surfaceRef <= bound;
  switch (buildingUsage) {
    case BuildingUsage.MAISON_INDIVIDUELLE:
      return constant(0, exact); // No total surface modulation for houses

    case BuildingUsage.LOGEMENT_COLLECTIF:
      if (atMost(1300)) {
        return coefficient(linear(19.5, 0.015, '-', surfaceRef, exact, exactArea), bbioMaxMoyen);
      } else {
        return constant(0, exact);
      }

    case BuildingUsage.BUREAUX: {
      // ✅ Annexe R.172-4, post-RETEX 2024, Chapitre III.I.3 (PDF p9).
      // Chapter II.I requires the sum of all same-usage parts' Sref. For
      // the current single-use caller this equals its whole-building Sref.
      // The year selects the permit/declaration column, never today's date.
      if (!Number.isFinite(surfaceRef) || atMost(0)) {
        throw new Error(`surfaceRef must be finite and > 0 for offices; received ${surfaceRef}`);
      }
      if (!Number.isFinite(bbioMaxMoyen) || bbioMaxMoyen <= 0) {
        throw new Error(`bbioMaxMoyen must be finite and > 0; received ${bbioMaxMoyen}`);
      }
      if (permitYear !== undefined && (!Number.isInteger(permitYear) || permitYear < 2022)) {
        throw new Error(
          `permitYear must be an explicit integer from 2022 for the office table; received ${permitYear}`
        );
      }
      if (atMost(500)) {
        // Every published year column contains this same numerator.
        return coefficient(linear(24, 0.06, '-', surfaceRef, exact, exactArea), bbioMaxMoyen);
      }
      if (permitYear === undefined) {
        throw new Error('permitYear is required for office surfaceRef above 500m².');
      }
      if (atMost(4000)) {
        if (permitYear <= 2024) {
          return coefficient(linear(-5.55, 0.0009, '-', surfaceRef, exact, exactArea), bbioMaxMoyen);
        } else if (permitYear <= 2027) {
          return coefficient(linear(-4.9, 0.0022, '-', surfaceRef, exact, exactArea), bbioMaxMoyen);
        } else {
          return coefficient(linear(-3.8, 0.0044, '-', surfaceRef, exact, exactArea), bbioMaxMoyen);
        }
      } else if (atMost(10000)) {
        if (permitYear <= 2024) {
          return coefficient(linear(-5.55, 0.0009, '-', surfaceRef, exact, exactArea), bbioMaxMoyen);
        } else if (permitYear <= 2027) {
          return coefficient(linear(-9.7, 0.001, '-', surfaceRef, exact, exactArea), bbioMaxMoyen);
        } else {
          return coefficient(constant(-21.4, exact), bbioMaxMoyen);
        }
      } else {
        if (permitYear <= 2024) {
          return coefficient(constant(-14.55, exact), bbioMaxMoyen);
        } else if (permitYear <= 2027) {
          return coefficient(constant(-19.7, exact), bbioMaxMoyen);
        } else {
          return coefficient(constant(-21.4, exact), bbioMaxMoyen);
        }
      }
    }

    case BuildingUsage.ENSEIGNEMENT_PRIMAIRE:
      if (atMost(500)) {
        return coefficient(linear(35, 0.05, '-', surfaceRef, exact, exactArea), bbioMaxMoyen);
      } else if (atMost(1000)) {
        return coefficient(linear(20, 0.02, '-', surfaceRef, exact, exactArea), bbioMaxMoyen);
      } else {
        return constant(0, exact);
      }

    case BuildingUsage.ENSEIGNEMENT_SECONDAIRE:
      if (atMost(500)) {
        return coefficient(linear(45, 0.045, '-', surfaceRef, exact, exactArea), bbioMaxMoyen);
      } else if (atMost(1000)) {
        return coefficient(linear(45, 0.045, '-', surfaceRef, exact, exactArea), bbioMaxMoyen);
      } else {
        return constant(0, exact);
      }

    default:
      return constant(0, exact);
  }
}

/**
 * Calculate Mcsurf_moy for Cep_max based on average dwelling surface
 * @param buildingUsage Building usage type
 * @param surfaceMoyLgt Average dwelling surface in m²
 * @param cepNrMaxMoyen Base Cep,nr_max value
 * @returns Mcsurf_moy coefficient
 */
export function calculateMcsurfMoy(
  buildingUsage: BuildingUsage,
  surfaceMoyLgt: number | undefined,
  cepNrMaxMoyen: number
): number {
  if (!surfaceMoyLgt) return 0;

  switch (buildingUsage) {
    case BuildingUsage.MAISON_INDIVIDUELLE:
      if (surfaceMoyLgt <= 100) {
        return (49.5 - 0.55 * surfaceMoyLgt) / cepNrMaxMoyen;
      } else if (surfaceMoyLgt <= 150) {
        return (14.5 - 0.2 * surfaceMoyLgt) / cepNrMaxMoyen;
      } else {
        return -15.5 / cepNrMaxMoyen;
      }

    case BuildingUsage.LOGEMENT_COLLECTIF:
      if (surfaceMoyLgt <= 40) {
        return (45 - 1 * surfaceMoyLgt) / cepNrMaxMoyen;
      } else if (surfaceMoyLgt <= 80) {
        return (15 - 0.25 * surfaceMoyLgt) / cepNrMaxMoyen;
      } else if (surfaceMoyLgt <= 120) {
        return (3 - 0.1 * surfaceMoyLgt) / cepNrMaxMoyen;
      } else {
        return -9 / cepNrMaxMoyen;
      }

    default:
      return 0;
  }
}

/**
 * Calculate Mcsurf_tot for Cep_max based on total reference surface
 * @param buildingUsage Building usage type
 * @param surfaceRef Reference surface in m²
 * @param cepNrMaxMoyen Base Cep,nr_max value
 * @returns Mcsurf_tot coefficient
 */
export function calculateMcsurfTot(
  buildingUsage: BuildingUsage,
  surfaceRef: number,
  cepNrMaxMoyen: number
): number {
  switch (buildingUsage) {
    case BuildingUsage.MAISON_INDIVIDUELLE:
      return 0;

    case BuildingUsage.LOGEMENT_COLLECTIF:
      if (surfaceRef <= 1300) {
        return (13 - 0.01 * surfaceRef) / cepNrMaxMoyen;
      } else {
        return 0;
      }

    case BuildingUsage.BUREAUX:
      if (surfaceRef <= 500) {
        return (18 - 0.032 * surfaceRef) / cepNrMaxMoyen;
      } else if (surfaceRef <= 1500) {
        return (6 - 0.008 * surfaceRef) / cepNrMaxMoyen;
      } else {
        return -6 / cepNrMaxMoyen;
      }

    case BuildingUsage.ENSEIGNEMENT_PRIMAIRE:
    case BuildingUsage.ENSEIGNEMENT_SECONDAIRE:
      if (surfaceRef <= 500) {
        return (12.5 - 0.025 * surfaceRef) / cepNrMaxMoyen;
      } else {
        return 0;
      }

    default:
      return 0;
  }
}

/**
 * Calculate Misurf_moy for Ic_construction_max based on average dwelling surface
 * @param buildingUsage Building usage type
 * @param surfaceMoyLgt Average dwelling surface in m²
 * @returns Misurf_moy coefficient (dimensionless)
 */
export function calculateMisurfMoy(
  buildingUsage: BuildingUsage,
  surfaceMoyLgt: number | undefined
): number {
  if (!surfaceMoyLgt) return 0;

  switch (buildingUsage) {
    case BuildingUsage.MAISON_INDIVIDUELLE:
      if (surfaceMoyLgt <= 120) {
        return 0.36 - (3.6 * surfaceMoyLgt) / 1000;
      } else {
        return -0.072;
      }

    case BuildingUsage.LOGEMENT_COLLECTIF:
      if (surfaceMoyLgt <= 40) {
        // Note: The formula in the document has Ic_construction_max_moyen in denominator
        // but the coefficient is applied multiplicatively, so we return the numerator
        return (100 - 2.5 * surfaceMoyLgt) / 1000; // Convert to dimensionless
      } else {
        return 0;
      }

    default:
      return 0;
  }
}

/**
 * Calculate Misurf_tot for Ic_construction_max based on total reference surface
 * @param buildingUsage Building usage type
 * @param surfaceRef Reference surface in m²
 * @returns Misurf_tot coefficient (dimensionless)
 */
export function calculateMisurfTot(buildingUsage: BuildingUsage, surfaceRef: number): number {
  switch (buildingUsage) {
    case BuildingUsage.MAISON_INDIVIDUELLE:
      return 0;

    case BuildingUsage.LOGEMENT_COLLECTIF:
      if (surfaceRef <= 1300) {
        return -0.104 + (0.8 * surfaceRef) / 10000;
      } else if (surfaceRef < 4000) {
        return 0.0455 - (0.35 * surfaceRef) / 10000;
      } else {
        return -0.0945;
      }

    case BuildingUsage.BUREAUX:
      if (surfaceRef <= 2500) {
        return 0.034 - (0.86 * surfaceRef) / 10000;
      } else {
        return -0.181;
      }

    case BuildingUsage.ENSEIGNEMENT_PRIMAIRE:
    case BuildingUsage.ENSEIGNEMENT_SECONDAIRE:
      if (surfaceRef <= 10000) {
        return 0.084 - (0.21 * surfaceRef) / 10000;
      } else {
        return -0.126;
      }

    default:
      return 0;
  }
}
