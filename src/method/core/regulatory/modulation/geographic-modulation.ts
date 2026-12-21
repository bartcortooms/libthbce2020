/**
 * Geographic modulation coefficients (Mbgéo, Mcgéo, Migéo)
 * Based on climate zone and altitude
 */

import { BuildingUsage, ClimateZone } from '../types.js';
import { getAltitudeBand } from '../climate-zones.js';
import {
  MBGEO_MAISON,
  MBGEO_LOGEMENT_COLLECTIF,
  MBGEO_BUREAUX,
  MBGEO_ENSEIGNEMENT,
  MCGEO_MAISON,
  MCGEO_LOGEMENT_COLLECTIF,
  MCGEO_BUREAUX,
  MCGEO_ENSEIGNEMENT,
} from '../constants.js';

/**
 * Calculate Mbgéo coefficient for Bbio_max
 * @param buildingUsage Building usage type
 * @param climateZone Climate zone
 * @param altitude Altitude in meters
 * @returns Mbgéo coefficient
 */
export function calculateMbgeo(
  buildingUsage: BuildingUsage,
  climateZone: ClimateZone,
  altitude: number
): number {
  const altitudeBand = getAltitudeBand(altitude);

  let table;
  switch (buildingUsage) {
    case BuildingUsage.MAISON_INDIVIDUELLE:
      table = MBGEO_MAISON;
      break;
    case BuildingUsage.LOGEMENT_COLLECTIF:
      table = MBGEO_LOGEMENT_COLLECTIF;
      break;
    case BuildingUsage.BUREAUX:
      table = MBGEO_BUREAUX;
      break;
    case BuildingUsage.ENSEIGNEMENT_PRIMAIRE:
    case BuildingUsage.ENSEIGNEMENT_SECONDAIRE:
      table = MBGEO_ENSEIGNEMENT;
      break;
    default:
      return 0;
  }

  return table[altitudeBand][climateZone] ?? 0;
}

/**
 * Calculate Mcgéo coefficient for Cep_max
 * @param buildingUsage Building usage type
 * @param climateZone Climate zone
 * @param altitude Altitude in meters
 * @returns Mcgéo coefficient
 */
export function calculateMcgeo(
  buildingUsage: BuildingUsage,
  climateZone: ClimateZone,
  altitude: number
): number {
  const altitudeBand = getAltitudeBand(altitude);

  let table;
  switch (buildingUsage) {
    case BuildingUsage.MAISON_INDIVIDUELLE:
      table = MCGEO_MAISON;
      break;
    case BuildingUsage.LOGEMENT_COLLECTIF:
      table = MCGEO_LOGEMENT_COLLECTIF;
      break;
    case BuildingUsage.BUREAUX:
      table = MCGEO_BUREAUX;
      break;
    case BuildingUsage.ENSEIGNEMENT_PRIMAIRE:
    case BuildingUsage.ENSEIGNEMENT_SECONDAIRE:
      table = MCGEO_ENSEIGNEMENT;
      break;
    default:
      return 0;
  }

  return table[altitudeBand][climateZone] ?? 0;
}

/**
 * Calculate Migéo coefficient for Ic_construction_max
 * @param buildingUsage Building usage type
 * @param climateZone Climate zone
 * @param altitude Altitude in meters
 * @returns Migéo coefficient in kg CO2/m²
 */
export function calculateMigeo(
  buildingUsage: BuildingUsage,
  climateZone: ClimateZone,
  altitude: number
): number {
  // Migéo only applies to H2d and H3 zones below 400m altitude
  if (altitude >= 400) return 0;
  if (climateZone !== ClimateZone.H2d && climateZone !== ClimateZone.H3) return 0;

  switch (buildingUsage) {
    case BuildingUsage.MAISON_INDIVIDUELLE:
    case BuildingUsage.LOGEMENT_COLLECTIF:
      return 30; // kg CO2/m²
    case BuildingUsage.BUREAUX:
      return 50; // kg CO2/m²
    case BuildingUsage.ENSEIGNEMENT_PRIMAIRE:
    case BuildingUsage.ENSEIGNEMENT_SECONDAIRE:
      return 0; // No geographic modulation for schools
    default:
      return 0;
  }
}
