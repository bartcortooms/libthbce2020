/**
 * Type definitions for ventilation calculations in Th-BCE 2020
 */

import {
  Temperature,
  ThermalConductance,
  Power,
  CubicMetersPerHour,
} from '../../utils/units.js';
import type {
  AirStateDiagnostic,
  VentilationAirState,
  VentilationHumidityRatio,
} from './air-state.js';

export interface VentilationConfig {
  /**
   * Mechanical supply flow consumed by the sensible heat-loss calculation.
   *
   * A scalar declaration supplies one flow. Residential Th-B resolves supply
   * and extract separately and records the extract flow in diagnostics.
   */
  flowRate: CubicMetersPerHour;
  /** Separately resolved extract flow when the caller has that topology. */
  extractFlowRate?: CubicMetersPerHour;
  heatRecoveryEfficiency: number; // 0.5 for Th-B mode (fraction 0-1)
  fanPower: Power; // 0 for Th-B mode
}

/**
 * Inputs actually consumed by the ventilation thermal/enthalpy calculation.
 * Full callers may still carry fanPower, but this primitive does not consume
 * it; ModuleIntegrator therefore need not invent one at the Cep/DH boundary.
 */
export type VentilationThermalConfig = Omit<VentilationConfig, 'fanPower'> &
  Partial<Pick<VentilationConfig, 'fanPower'>>;

/**
 * Application-facing residential Bbio input for one system `s` serving one
 * thermal group `g`.
 *
 * FAQ-006 supplies the already-Dugd-weighted conventional hygiene scalar and
 * CYPE directly documents copying the group scalar to all four fields.
 * Pleiades corroborates the construction and per-period supply/extract
 * equality, not equality between periods.
 */
export interface ResidentialBbioVentilationSystemAuthoringInput {
  /** Stable identity of ventilation system `s`; must be non-empty. */
  systemId: string;
  /** Identity of owning thermal group `g`; must match the containing group. */
  groupId: string;
  /** Strictly positive, already-Dugd-weighted conventional Bbio hygiene flow. */
  hygieneFlow: CubicMetersPerHour;
}

/**
 * Lower-level Annexe III §6.2 residential Bbio component inputs for one
 * system `s` serving one thermal group `g`.
 *
 * Table 56 and Eqs. 387-390 define four independent non-negative m³/h
 * quantities. This remains an explicit internal contract and legally accepts
 * unequal supply/extract values; it is not the application authoring shape.
 */
export interface ResidentialBbioVentilationSystemInput {
  /** Stable identity of ventilation system `s`; must be non-empty. */
  systemId: string;
  /** Identity of owning thermal group `g`; must match the containing group. */
  groupId: string;
  /** q_spec,rep,conv_base/pointe^(g,s), separately authored. */
  extract: {
    base: CubicMetersPerHour;
    peak: CubicMetersPerHour;
  };
  /** q_spec,souffle,conv_base/pointe^(g,s), separately authored. */
  supply: {
    base: CubicMetersPerHour;
    peak: CubicMetersPerHour;
  };
}

/** Eq. 403 flows after independent base/peak weighting for one `g,s`. */
export interface ResidentialBbioVentilationFlows {
  systemId: string;
  groupId: string;
  extract: CubicMetersPerHour;
  supply: CubicMetersPerHour;
}

export interface VentilationResults {
  /**
   * Hour-h air-renewal coefficient Hgei from Annexe III Eq. 333.
   *
   * This is the gross humidity-aware heat-capacity flow of every entering
   * stream. Heat recovery belongs in the entering-air temperature, not in
   * this coefficient.
   */
  hourlyAirRenewalCoefficient: ThermalConductance;
  /**
   * Algebraically equivalent exterior-referenced coefficient used by the
   * current RC adapter. Unlike Hgei, this folds heat recovery into the
   * mechanical limb and therefore must never be reported as Eq. 333 or 382.
   */
  exteriorReferencedAirRenewalCoefficient: ThermalConductance;
  /**
   * C_VEN_BBIO output Hvent from Eq. 382 for a Th-B invocation only:
   * 0.34 × conventional supply × (1 - epsilon), with epsilon fixed at 0.5.
   */
  conventionalBbioHventCoefficient?: ThermalConductance;
  supplyAirTemperature: Temperature; // °C - Temperature after heat recovery
  massFlow: number; // kg/s - Total mass flow rate
  totalMassFlow: number; // kg/s - Total mass flow rate (alias for massFlow)
  enthalpyFlow: Power; // W - Total enthalpy flow
  equivalentTemperature: Temperature; // °C - θei,eq
  /**
   * Present only when windows are open. An absent value means no natural ventilation.
   */
  naturalVentilationFlow?: CubicMetersPerHour; // m³/h
  /**
   * Raw ventilation flows before any processing
   * Used to avoid double application of heat recovery
   */
  rawFlows?: {
    /** Mechanical supply entering Eq. 382 / the sensible heat-loss path. */
    mechanicalSupplyFlow: CubicMetersPerHour;
    /**
     * Separate extract flow for the Th-B topology. A scalar flow declaration
     * supplies no independent extract value.
     */
    mechanicalExtractFlow?: CubicMetersPerHour;
    naturalFlow: CubicMetersPerHour; // m³/h - Natural ventilation flow
    infiltrationFlow: CubicMetersPerHour; // m³/h - Infiltration flow
    heatRecoveryEfficiency: number; // 0-1 - Heat recovery efficiency used
    airStates: {
      external: AirStateDiagnostic;
      supply: AirStateDiagnostic;
      naturalOpening: AirStateDiagnostic;
    };
  };
}

export interface AirStream {
  type: 'mechanical' | 'natural' | 'infiltration' | 'hall';
  flowRate: CubicMetersPerHour; // m³/h
  temperature: Temperature; // °C
  airState: VentilationAirState;
  humidityRatio: VentilationHumidityRatio;
  massFlow: number; // kg/s
}

export interface VentilationState {
  mechanicalVentilation: AirStream;
  naturalVentilation: AirStream;
  infiltration: AirStream;
  totalMassFlow: number; // kg/s
  /** Eq. 333 gross humidity-aware heat-capacity flow, before heat recovery. */
  hourlyAirRenewalCoefficient: ThermalConductance;
  /** Current RC adapter form: heat recovery folded into the mechanical limb. */
  exteriorReferencedAirRenewalCoefficient: ThermalConductance;
}

/**
 * Ventilation system constants for Th-BCE 2020
 */
export const VENTILATION_CONSTANTS = {
  /**
   * Specific heat capacity of dry air
   * @source ✅ Standard thermodynamic properties
   * @units J/(kg·K)
   */
  AIR_SPECIFIC_HEAT: 1006,

  /**
   * Specific heat capacity of water vapor
   * @source ✅ Standard thermodynamic properties
   * @units J/(kg·K)
   */
  WATER_VAPOR_SPECIFIC_HEAT: 1830,

  /**
   * Latent heat of vaporization of water
   * @source ✅ Standard thermodynamic properties at 0°C
   * @units J/kg
   */
  WATER_LATENT_HEAT: 2501000,

  /**
   * Reference pressure for envelope permeability calculations
   * @source ✅ EN 13829 standard reference pressure
   * @units Pa
   */
  REFERENCE_PRESSURE: 4,

  /**
   * Wind pressure difference coefficient for window opening model
   * @source ✅ Th-BCE 2020 Tableau 41 - dCp = 0.75
   * @units dimensionless
   * Used in traversant flow formula Qv_surv_ouv with dCp^0.5
   */
  WIND_PRESSURE_DIFF_COEFF: 0.75,

  /**
   * Wind coefficient for natural ventilation flow
   * @source ✅ Th-BCE 2020 Tableau 41 - Cw = 0.001
   * @units dimensionless
   */
  WIND_COEFF_CW: 0.001,

  /**
   * Stack effect coefficient for natural ventilation flow
   * @source ✅ Th-BCE 2020 Tableau 41 - Cst = 0.0035
   * @units dimensionless
   */
  STACK_COEFF_CST: 0.0035,

  /**
   * Maximum wind speed for natural ventilation calculations
   * @source ✅ Th-BCE 2020 Tableau 41 - Vventmax = 3 m/s
   * @units m/s
   */
  MAX_WIND_SPEED_VVENTMAX: 3,

  /**
   * Discharge coefficient for window openings
   * @source ✅ Th-BCE 2020 Tableau 41 - Cd_go = 0.6
   * @units dimensionless
   */
  DISCHARGE_COEFF_WINDOW: 0.6,

  /**
   * Conventional exchanger efficiency fixed for every Th-B calculation.
   * Project-system topology and actual efficiency do not select this value.
   * @source ✅ Annexe II §5.2.1; Annexe III §6.1.2 Table 55 and §6.1.3
   * @units fraction (0-1)
   */
  THB_HEAT_RECOVERY_EFFICIENCY: 0.5,

  /**
   * Fan power consumption for Th-B mode
   * @source ✅ REQ-009: Zero fan power for Th-B mode
   * @units W
   */
  THB_FAN_POWER: 0,
} as const;
