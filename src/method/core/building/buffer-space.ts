/**
 * Buffer space module for Th-BCE 2020
 * Implements Article R 155-1 requirements for solarized buffer spaces
 */

import { BuildingType } from '../types.js';

/**
 * Buffer space definition according to Article R 155-1
 * A buffer space is an unheated volume (e.g., veranda, sunroom) that can be solarized
 */
export interface BufferSpace {
  /** Unique identifier for the buffer space */
  id: string;

  /** Total floor area of the buffer space in m² */
  floorArea: number;

  /** Total area of glazed surfaces in contact with exterior (excluding floor) in m² */
  glazedArea: number;

  /** Total area of all surfaces in contact with exterior (excluding floor) in m² */
  totalExteriorArea: number;

  /** Whether the space has heating equipment */
  hasHeatingEquipment: boolean;

  /** Whether the space has external ventilation openings */
  hasExternalVentilation: boolean;

  /** Whether the space allows ventilation of the main dwelling */
  allowsDwellingVentilation: boolean;

  /** Whether the space constitutes a covered courtyard */
  isCoveredCourtyard: boolean;

  /** Type of building this buffer space belongs to */
  buildingType: BuildingType;
}

/**
 * B factor ranges for thermal behavior line calculations
 * Based on whether the buffer space is solarized or not
 */
export interface BFactorRange {
  min: number;
  max: number;
}

/**
 * Check if a buffer space meets the criteria for being solarized
 * According to Article R 155-1 of the construction code
 *
 * @param space - The buffer space to evaluate
 * @returns true if the space qualifies as solarized
 */
export function isSolarizedSpace(space: BufferSpace): boolean {
  // Cannot be solarized if it has heating equipment
  if (space.hasHeatingEquipment) {
    return false;
  }

  // Cannot be solarized if it's a covered courtyard
  if (space.isCoveredCourtyard) {
    return false;
  }

  // Must have external ventilation
  if (!space.hasExternalVentilation) {
    return false;
  }

  // Must allow dwelling ventilation
  if (!space.allowsDwellingVentilation) {
    return false;
  }

  // Calculate glazing percentage (excluding floor)
  const glazingPercentage = (space.glazedArea / space.totalExteriorArea) * 100;

  // Required glazing percentage depends on building type
  const requiredGlazingPercentage = space.buildingType === 'SINGLE_FAMILY' ? 80 : 60;

  return glazingPercentage >= requiredGlazingPercentage;
}

/**
 * Get the appropriate b factor range for a buffer space
 * ✅ Solarized criteria from Article R 155-1
 * 🔧 B factor ranges are engineering assumptions (not in specification)
 *
 * @param space - The buffer space to evaluate
 * @returns The b factor range for thermal calculations
 */
export function getBFactorRange(space: BufferSpace): BFactorRange {
  if (isSolarizedSpace(space)) {
    // 🔧 Engineering assumption for solarized spaces
    return { min: -2, max: 10 };
  } else {
    // 🔧 Engineering assumption for non-solarized spaces
    return { min: -5, max: 1 };
  }
}

/**
 * Validate that a b factor is within the appropriate range
 *
 * @param bFactor - The b factor to validate
 * @param space - The buffer space associated with this b factor
 * @returns true if the b factor is valid
 */
export function validateBFactor(bFactor: number, space: BufferSpace): boolean {
  const range = getBFactorRange(space);
  return bFactor >= range.min && bFactor <= range.max;
}
