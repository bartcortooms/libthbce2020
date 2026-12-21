/**
 * Type definitions for Bbio (bioclimatic needs) calculation
 * According to Th-BCE 2020 method
 */

import {
  WattHours,
  KilowattHoursPerSquareMeter,
  SquareMeters,
  Meters,
  Percent,
} from '../../utils/units.js';
import { RegulatoryReferenceSurface, UsageType } from '../../core/building/types.js';
import type { ThermalBridgeRatioResult } from './thermal-bridge-ratio.js';

/**
 * Components of the Bbio calculation
 * All values in kWh/m²/year before weighting
 */
export interface BbioComponents {
  /** Annual heating needs (Bes_Chauffage) */
  heatingNeeds: KilowattHoursPerSquareMeter;

  /** Annual cooling needs (Bes_Froid) */
  coolingNeeds: KilowattHoursPerSquareMeter;

  /** Annual artificial lighting needs (Bes_Eclairage) */
  lightingNeeds: KilowattHoursPerSquareMeter;
}

/**
 * Weighting coefficients for Bbio calculation
 * According to equation 126 in Annexe II
 */
export interface BbioCoefficients {
  /** α1 - Coefficient for heating needs (value: 2) */
  readonly alpha1: 2;

  /** α2 - Coefficient for cooling needs (value: 2) */
  readonly alpha2: 2;

  /** β - Coefficient for lighting needs (value: 5) */
  readonly beta: 5;
}

/**
 * Result of Bbio calculation
 */
export interface BbioResult {
  /** Component values in kWh/m²/year */
  components: BbioComponents;

  /** Weighted components (after applying coefficients) */
  weightedComponents: {
    heating: number; // α1 × Bes_Chauffage
    cooling: number; // α2 × Bes_Froid
    lighting: number; // β × Bes_Eclairage
  };

  /** Total Bbio in points */
  totalBbio: number;

  /** The one explicit SREF contract used by every Bbio component. */
  referenceSurface: RegulatoryReferenceSurface;

  /** Maximum allowed Bbio (if applicable) */
  maxBbio?: number;

  /** Whether building meets Bbio requirement */
  isCompliant?: boolean;
  /** A caller-provided numeric maximum is not an AMB-067 source-ceiling verdict. */
  complianceBasis?: 'CALLER_SUPPLIED_NUMERIC_MAXIMUM' | 'AMB_067_SOURCE_RATIONAL';

  /** Regulatory compliance details (if regulatory input provided) */
  regulatoryCompliance?: {
    bbioMax: number;
    margin: number;
    /** Absolute margin capped at 100%. rawMarginPercent preserves the sign and full magnitude. */
    marginPercent: Percent;
    rawMarginPercent: number;
    exactThreshold: import('../../core/regulatory/bbio-dh-precision.js').ExactRegulatoryValue;
    precisionPolicy: typeof import('../../core/regulatory/bbio-dh-precision.js').BBIO_DH_PRECISION_POLICY;
    reportedBbio: number;
    coefficients: {
      geographic: number;
      combles: number;
      surfaceMoy: number;
      surfaceTot: number;
      noise?: number;
    };
  };
}

/** Building-backed Th-B result; energy-only aggregation has no bridge geometry. */
export interface BbioSimulationResult extends BbioResult {
  /** AMB-079: required group/zone/building quantities with explicitly elected normalization. */
  needsOutputs: import('../../simulation/bbio-needs.js').BbioNeedsOutputs;
  thermalBridgeRatio: ThermalBridgeRatioResult;
  /** Actual producer totals, before SREF normalization; retained for building aggregation. */
  annualEnergy: { heating: WattHours; cooling: WattHours; lighting: WattHours };
}

/**
 * Configuration for Bbio calculation
 */
export interface BbioConfig {
  /** Include detailed breakdown in results */
  includeBreakdown?: boolean;

  /** Caller-supplied comparison in points. regulatoryInput takes precedence when present. */
  maxBbio?: number;

  /** Regulatory input for automatic Bbio_max calculation */
  regulatoryInput?: {
    climateZone: 'H1a' | 'H1b' | 'H1c' | 'H2a' | 'H2b' | 'H2c' | 'H2d' | 'H3';
    altitude: Meters;
    /** Required for housing: same building/part Sref / NL, not scenario A_lgt. */
    surfaceMoyLgt?: SquareMeters;
    /** MI requires explicit converted-attic floor area below 1.8m, including zero. */
    surfaceCombles?: SquareMeters;
    /** Building/part exposure; required for MI H2d/H3 and LC H1c/H2c/H2d/H3. */
    noiseZone?: 'BR1' | 'BR2' | 'BR3';
    /** Required for offices: same building/part's Chapter V category, distinct from BR exposure. */
    constraintCategory?: 1 | 2 | 3;
    permitYear: number;
    /** Residential filing date. Required from 2026, with this ceiling applicable through 2026-04-30. */
    permitDepositDate?: string;
  };
}

/**
 * Input data for Bbio calculation
 */
export interface BbioInput {
  /** Annual heating energy in Wh */
  annualHeatingEnergy: WattHours;

  /** Annual cooling energy in Wh */
  annualCoolingEnergy: WattHours;

  /** Annual lighting energy in Wh */
  annualLightingEnergy: WattHours;

  /** One source-traceable SREF; never a generic floor-area proxy. */
  referenceSurface: RegulatoryReferenceSurface;

  /** Unique Annexe III Table 4 usage applying to this single-usage input. */
  usage: UsageType;
}

/**
 * Regulatory coefficients for Bbio calculation
 * REQ-002: Annexe II §5.2.1 Eq. 126 fixes these constants at 2/2/5.
 */
export const BBIO_COEFFICIENTS: BbioCoefficients = Object.freeze({
  alpha1: 2, // Heating
  alpha2: 2, // Cooling
  beta: 5, // Lighting
});
