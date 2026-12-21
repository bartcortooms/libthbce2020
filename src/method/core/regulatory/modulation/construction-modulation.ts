/**
 * Construction-specific modulation coefficients for Ic_construction_max
 * Miinfra, Mivrd, Mipv, Mided
 */

import { BuildingUsage } from '../types.js';
import { KgCO2PerSquareMeter, kgCO2PerSquareMeter, SquareMeters } from '../../../utils/units.js';

/**
 * Calculate Miinfra coefficient (foundation and infrastructure impact)
 * @param buildingUsage Building usage type
 * @param impactLot2 Impact of lot 2 (foundations) in kg CO2/m²
 * @returns Miinfra coefficient in kg CO2/m²
 */
export function calculateMiinfra(
  buildingUsage: BuildingUsage,
  impactLot2: KgCO2PerSquareMeter | undefined
): KgCO2PerSquareMeter {
  if (!impactLot2 || impactLot2 < 0) return kgCO2PerSquareMeter(0);

  let threshold: KgCO2PerSquareMeter;
  switch (buildingUsage) {
    case BuildingUsage.MAISON_INDIVIDUELLE:
    case BuildingUsage.LOGEMENT_COLLECTIF:
    case BuildingUsage.BUREAUX:
      threshold = kgCO2PerSquareMeter(40); // kg CO2/m²
      break;
    case BuildingUsage.ENSEIGNEMENT_PRIMAIRE:
    case BuildingUsage.ENSEIGNEMENT_SECONDAIRE:
      threshold = kgCO2PerSquareMeter(60); // kg CO2/m²
      break;
    default:
      return kgCO2PerSquareMeter(0);
  }

  return kgCO2PerSquareMeter(Math.max(0, impactLot2 - threshold));
}

/**
 * Calculate Mivrd coefficient (roads and networks impact)
 * @param buildingUsage Building usage type
 * @param impactLot1 Impact of lot 1 (VRD) in kg CO2/m²
 * @returns Mivrd coefficient in kg CO2/m²
 */
export function calculateMivrd(
  buildingUsage: BuildingUsage,
  impactLot1: KgCO2PerSquareMeter | undefined
): KgCO2PerSquareMeter {
  if (!impactLot1 || impactLot1 < 0) return kgCO2PerSquareMeter(0);

  let threshold: KgCO2PerSquareMeter;
  switch (buildingUsage) {
    case BuildingUsage.MAISON_INDIVIDUELLE:
      threshold = kgCO2PerSquareMeter(20); // kg CO2/m²
      break;
    case BuildingUsage.LOGEMENT_COLLECTIF:
    case BuildingUsage.BUREAUX:
      threshold = kgCO2PerSquareMeter(10); // kg CO2/m²
      break;
    case BuildingUsage.ENSEIGNEMENT_PRIMAIRE:
    case BuildingUsage.ENSEIGNEMENT_SECONDAIRE:
      threshold = kgCO2PerSquareMeter(20); // kg CO2/m²
      break;
    default:
      return kgCO2PerSquareMeter(0);
  }

  return kgCO2PerSquareMeter(Math.max(0, impactLot1 - threshold));
}

/**
 * Calculate Mipv coefficient (photovoltaic installation impact)
 * @param buildingUsage Building usage type
 * @param impactLot13 Impact of lot 13 (PV) in kg CO2/m²
 * @param surfaceRef Reference surface in m² (for office threshold check)
 * @returns Mipv coefficient in kg CO2/m²
 */
export function calculateMipv(
  buildingUsage: BuildingUsage,
  impactLot13: KgCO2PerSquareMeter | undefined,
  surfaceRef?: SquareMeters
): KgCO2PerSquareMeter {
  if (!impactLot13 || impactLot13 < 0) return kgCO2PerSquareMeter(0);

  // Special condition for offices: only applies if building footprint > 1000 m²
  if (buildingUsage === BuildingUsage.BUREAUX && surfaceRef && surfaceRef <= 1000) {
    return kgCO2PerSquareMeter(0);
  }

  // Same threshold for all building types
  const threshold = kgCO2PerSquareMeter(20); // kg CO2/m²

  return kgCO2PerSquareMeter(Math.max(0, impactLot13 - threshold));
}

/**
 * Calculate Mided coefficient (default data penalty)
 * @param buildingUsage Building usage type
 * @param impactDed Impact of default data in kg CO2/m²
 * @param permitYear Year of building permit
 * @returns Mided coefficient in kg CO2/m²
 */
export function calculateMided(
  buildingUsage: BuildingUsage,
  impactDed: KgCO2PerSquareMeter | undefined,
  permitYear: number
): KgCO2PerSquareMeter {
  if (!impactDed || impactDed < 0) return kgCO2PerSquareMeter(0);

  let threshold: KgCO2PerSquareMeter;
  let factor: number;

  // Determine threshold based on building type
  switch (buildingUsage) {
    case BuildingUsage.MAISON_INDIVIDUELLE:
      threshold = kgCO2PerSquareMeter(370); // kg CO2/m²
      break;
    case BuildingUsage.LOGEMENT_COLLECTIF:
      threshold = kgCO2PerSquareMeter(250); // kg CO2/m²
      break;
    case BuildingUsage.BUREAUX:
      threshold = kgCO2PerSquareMeter(275); // kg CO2/m²
      break;
    case BuildingUsage.ENSEIGNEMENT_PRIMAIRE:
    case BuildingUsage.ENSEIGNEMENT_SECONDAIRE:
      threshold = kgCO2PerSquareMeter(300); // kg CO2/m²
      break;
    default:
      return kgCO2PerSquareMeter(0);
  }

  // Determine factor based on year
  if (permitYear <= 2024) {
    factor = 0.3; // Penalty for excessive default data
  } else if (permitYear <= 2027) {
    factor = 0; // No penalty in transition period
  } else {
    factor = -0.3; // Bonus for avoiding default data
  }

  const excess = impactDed - threshold;
  const modulation = excess > 0 ? factor * excess : 0;
  // Apply factor but ensure result is non-negative
  return kgCO2PerSquareMeter(Math.max(0, modulation));
}
