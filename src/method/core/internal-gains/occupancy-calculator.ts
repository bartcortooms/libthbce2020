/**
 * Residential N_adeq occupancy, Annexe III §4.1.3.6.3.1.
 */

import { UsageType } from '../building/types.js';
import { referenceSurfaceSumAllowance } from '../building/regulatory-reference-surface.js';

/** ✅ Annexe III §4.1.3.6.3.1 Eq32: A_lgt = A_z / Nb_lgt for MI. */
export function requireMiDwellingAreaIdentity(zoneArea: number, dwellingArea: number, numberOfDwellings: number,
  zoneAreaTermCount: number): void {
  const total = dwellingArea * numberOfDwellings;
  const scale = Math.max(zoneArea, total);
  if (!Number.isFinite(zoneArea) || zoneArea <= 0 || !Number.isFinite(dwellingArea) || dwellingArea <= 0 ||
      !Number.isInteger(numberOfDwellings) || numberOfDwellings <= 0 || !Number.isFinite(total)) {
    throw new Error(`MI occupancy Eq32 requires averageDwellingArea (${dwellingArea}) × numberOfDwellings (${numberOfDwellings}) to equal actual zone area (${zoneArea} m²).`);
  }
  if (!Number.isSafeInteger(zoneAreaTermCount) || zoneAreaTermCount <= 0) {
    throw new Error('MI occupancy Eq32 requires the explicit positive number of actual group-area terms in the zone sum.');
  }
  // Binary64 only: N positive-area additions, one product and one comparison
  // difference. The shared helper gives gamma_(count+1), outward-rounded;
  // passing N+1 budgets all N+2 operations. No physical-area tolerance/floor.
  const allowance = referenceSurfaceSumAllowance(zoneArea, total, zoneAreaTermCount + 1);
  if (scale - Math.min(zoneArea, total) > allowance) {
    throw new Error(`MI occupancy Eq32 requires averageDwellingArea (${dwellingArea}) × numberOfDwellings (${numberOfDwellings}) to equal actual zone area (${zoneArea} m²).`);
  }
}

/**
 * Calculate number of adult equivalents (N_adeq) for a building
 * according to Annexe III formulas
 */
export class OccupancyCalculator {
  /**
   * Calculate N_adeq for a dwelling
   *
   * @param usageType - Building usage type
   * @param dwellingArea - Average dwelling area in m² (A_lgt)
   * @param numberOfDwellings - Explicit positive integer number of dwellings (Nb_lgt)
   * @returns Number of adult equivalents (N_adeq)
   */
  static calculateNadeq(
    usageType: UsageType,
    dwellingArea: number,
    numberOfDwellings: number
  ): number {
    // Only calculate for residential buildings
    if (usageType !== UsageType.SINGLE_FAMILY_HOUSE && usageType !== UsageType.COLLECTIVE_HOUSING) {
      throw new Error(`N_adeq calculation not defined for usage type ${usageType}`);
    }
    if (!Number.isFinite(dwellingArea) || dwellingArea <= 0) {
      throw new Error('N_adeq requires an explicit positive finite dwellingArea (A_lgt).');
    }
    if (!Number.isInteger(numberOfDwellings) || numberOfDwellings <= 0) {
      throw new Error('N_adeq requires an explicit positive integer numberOfDwellings (Nb_lgt).');
    }

    const isIndividualHouse = usageType === UsageType.SINGLE_FAMILY_HOUSE;

    // Calculate N_max based on dwelling type and area
    let nMax: number;

    if (isIndividualHouse) {
      // Individual houses (maisons individuelles)
      if (dwellingArea < 30) {
        nMax = 1; // ✅ Annexe III, formule for A_lgt < 30m²
      } else if (dwellingArea <= 70) {
        nMax = 1.75 - 0.01875 * (70 - dwellingArea); // ✅ Annexe III, formule for 30 ≤ A_lgt ≤ 70m²
      } else {
        nMax = 0.025 * dwellingArea; // ✅ Annexe III, formule for A_lgt > 70m²
      }
    } else {
      // Collective housing (logements collectifs)
      if (dwellingArea < 10) {
        nMax = 1; // ✅ Annexe III, formule for A_lgt < 10m²
      } else if (dwellingArea <= 50) {
        nMax = 1.75 - 0.01875 * (50 - dwellingArea); // ✅ Annexe III, formule for 10 ≤ A_lgt ≤ 50m²
      } else {
        nMax = 0.035 * dwellingArea; // ✅ Annexe III, formule for A_lgt > 50m²
      }
    }

    // Calculate N_adeq based on N_max
    let nAdeqPerDwelling: number;
    if (nMax < 1.75) {
      nAdeqPerDwelling = nMax;
    } else {
      nAdeqPerDwelling = 1.75 + 0.3 * (nMax - 1.75); // ✅ Annexe III, formule for N_max ≥ 1.75
    }

    // Total N_adeq for all dwellings
    return numberOfDwellings * nAdeqPerDwelling;
  }

  /**
   * Calculate occupancy density (persons/m²).
   * with existing code
   *
   * @param usageType - Building usage type
   * @param totalArea - Total area of all dwellings
   * @param dwellingArea - Average dwelling area
   * @param numberOfDwellings - Number of dwellings
   * @param zoneAreaTermCount - Actual group count used to sum the zone area (numerical error budget)
   * @returns Occupancy density in persons/m²
   */
  static calculateDensity(
    usageType: UsageType,
    totalArea: number,
    dwellingArea: number,
    numberOfDwellings: number,
    zoneAreaTermCount: number
  ): number {
    const nAdeq = this.calculateNadeq(usageType, dwellingArea, numberOfDwellings);
    if (usageType === UsageType.SINGLE_FAMILY_HOUSE) requireMiDwellingAreaIdentity(totalArea, dwellingArea, numberOfDwellings, zoneAreaTermCount);
    return nAdeq / totalArea;
  }

  // REQ-039. Section 4.1.3.6.3.2, Eq. 38 uses the ch. 15 nominal density of
  // each non-residential room type, e.g. 0.1 persons/m² in standard offices
  // and 0.42 persons/m² in meeting rooms. There is no single zone density.
}
