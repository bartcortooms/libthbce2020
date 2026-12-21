/**
 * Regulatory threshold types for Th-BCE 2020
 * Based on Annexe R172-4 with 2022 and 2024 updates
 */

import { Meters, SquareMeters, KgCO2PerSquareMeter } from '../../utils/units.js';
import type { ExactRegulatoryValue, BBIO_DH_PRECISION_POLICY } from './bbio-dh-precision.js';

export enum ClimateZone {
  H1a = 'H1a',
  H1b = 'H1b',
  H1c = 'H1c',
  H2a = 'H2a',
  H2b = 'H2b',
  H2c = 'H2c',
  H2d = 'H2d',
  H3 = 'H3',
}

export enum BuildingUsage {
  MAISON_INDIVIDUELLE = 'MAISON_INDIVIDUELLE',
  LOGEMENT_COLLECTIF = 'LOGEMENT_COLLECTIF',
  BUREAUX = 'BUREAUX',
  ENSEIGNEMENT_PRIMAIRE = 'ENSEIGNEMENT_PRIMAIRE',
  ENSEIGNEMENT_SECONDAIRE = 'ENSEIGNEMENT_SECONDAIRE',
}

export enum NoiseZone {
  BR1 = 'BR1',
  BR2 = 'BR2',
  BR3 = 'BR3',
}

export enum ConstraintCategory {
  CATEGORY_1 = 1,
  CATEGORY_2 = 2,
  CATEGORY_3 = 3,
}

export type AltitudeBand = '<400m' | '400-800m' | '>800m';

export interface ModulationCoefficients {
  geographic: number; // Mbgéo, Mcgéo, Migéo
  combles: number; // Mbcombles, Mccombles, Micombles
  surfaceMoy: number; // Mbsurf_moy, Mcsurf_moy, Misurf_moy
  surfaceTot: number; // Mbsurf_tot, Mcsurf_tot, Misurf_tot
  noise?: number; // Mbbruit
  constraints?: number; // Mccat
  infrastructure?: number; // Miinfra
  vrd?: number; // Mivrd
  pv?: number; // Mipv
  defaultData?: number; // Mided
}

export interface RegulatoryInput {
  buildingUsage: BuildingUsage;
  climateZone: ClimateZone;
  altitude: Meters; // in meters
  surfaceRef: SquareMeters; // Sref in m²
  /** Bbio: required for housing; same-scope Sref / NL, not scenario A_lgt. */
  surfaceMoyLgt?: SquareMeters;
  /** Bbio: MI requires explicit converted-attic floor area below 1.8m, including zero. */
  surfaceCombles?: SquareMeters;
  /** Bbio: building/part exposure required for MI H2d/H3 and LC H1c/H2c/H2d/H3. */
  noiseZone?: NoiseZone;
  constraintCategory?: ConstraintCategory;
  permitYear: number; // Year of building permit application
  /** Residential Bbio requires the full filing date in 2026 to distinguish ceiling editions. */
  permitDepositDate?: string;
  districtHeating?: boolean; // Connected to district heating network
  gasReadyPlot?: boolean; // Special provision for gas-connected plots
  isAirConditioned?: boolean; // For DH threshold calculations
  numberOfDwellings?: number; // NL for multi-dwelling buildings

  // For Icconstruction modulation
  impactLot1?: KgCO2PerSquareMeter; // VRD impact in kg CO2/m²
  impactLot2?: KgCO2PerSquareMeter; // Foundations impact in kg CO2/m²
  impactLot13?: KgCO2PerSquareMeter; // PV impact in kg CO2/m²
  impactDed?: KgCO2PerSquareMeter; // Default data impact in kg CO2/m²
}

export interface ThresholdResult<T extends ModulationCoefficients = ModulationCoefficients> {
  value: number;
  coefficients: T;
  details: {
    baseValue: number;
    formula: string;
    [key: string]: unknown;
  };
}

export interface BbioThresholdResult
  extends ThresholdResult<ModulationCoefficients & { noise: number; hsp?: number }> {
  bbioMax: number;
  /** AMB-067: exact source ceiling; value remains a numeric raw projection. */
  exactThreshold: ExactRegulatoryValue;
  precisionPolicy: typeof BBIO_DH_PRECISION_POLICY;
}

export interface CepThresholdResult extends ThresholdResult {
  cepMax: number;
  cepNrMax: number;
}

export interface ICenergieThresholdResult extends ThresholdResult {
  icenergieMax: number;
}

export interface ICconstructionThresholdResult extends ThresholdResult {
  icconstructionMax: number;
}

export interface DHThresholdResult {
  dhMax: number;
  details: {
    category: ConstraintCategory;
    climateZone: ClimateZone;
    isAirConditioned: boolean;
    surfaceMoyLgt?: number;
  };
}

export interface ComplianceResult {
  indicator: string;
  value: number;
  threshold: number;
  isCompliant: boolean;
  margin: number; // positive if compliant, negative if not
  marginPercent: number;
}
