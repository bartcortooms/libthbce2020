/**
 * Type definitions for annual simulation in Th-BCE 2020
 */

import type { BbioComparisonProfile } from './bbio-comparison.js';
import type { Building, NoiseZone } from '../core/building/types.js';
import type { ClimateData } from '../core/climate/types.js';
import type { OwnSeasonDates, SeasonalAuthorization } from '../core/seasonal/types.js';
import type { SeasonDiagnostics } from '../core/seasonal/season-authorization-thb.js';
import { VentilationConfig } from '../core/ventilation/types.js';
import { Power, CubicMetersPerHour, SquareMeters, Temperature } from '../utils/units.js';
import type { BbioHour } from './bbio-hour.js';
export type { BbioHour, BbioGroupHour, BbioTemperatures, BbioFlows } from './bbio-hour.js';
import { DaylightAutonomyCounters, DaylightAccessRates } from '../core/lighting/index.js';
import type { LedgerEmitter } from './ledger/energy-ledger.js';
import type { EnvelopePermeabilityReport, WinterEnvelopeLossReport, ZoneLinearBridgeLengthRecap, ZoneEnvelopeSurfaceRecap } from './winter-envelope-losses.js';
import type { BbioBaySolarTrace } from './module-integrator.js';
import type { SharedZoneBbioDeclaration, SharedZoneBbioHourResult, SharedZoneBbioResult } from './shared-zone-bbio.js';
import type { IndicativeAirflowReport } from './indicative-airflow.js';
import type { BbioInitialHumidity, OrdinaryBbioMoistureResult } from './ordinary-bbio-moisture.js';

export interface SimulationConfig {
  building: Building;
  climateData: ClimateData;
  startHour?: number; // Default: 0 (January 1, 00:00)
  endHour?: number; // Default: 8759 (December 31, 23:00)
  timeStep?: number; // Default: 3600 seconds (1 hour)
  ventilationConfig?: VentilationConfig;
  diagnostics?: DiagnosticOptions;
  initialization: InitializationConfig;
  /** Ordinary residential Th-B requires every actual group's explicit endHour0 water. */
  initialHumidity?: BbioInitialHumidity;
  /** AMB-039 selected topology; AMB-078 only for FICTITIOUS Hall. Own starts remain inside this declaration. */
  sharedZoneBbio?: SharedZoneBbioDeclaration;
  /** Our own hypothesis in place of a published rule. Absent for the published method. */
  comparisonProfile?: BbioComparisonProfile;
  /** Called synchronously after a completed hour, independently of retention. */
  onHour?: (hour: BbioHour) => void;
  /** Capture individual bay terms only for hours selected for observation. */
  observeBays?: (hour: number) => boolean;
  /**
   * Optional observer for equation-cited LedgerEntry records of hourly needs
   * and heat-balance terms. Without an observer no ledger entries are built.
   */
  ledger?: LedgerEmitter;
}

export interface InitializationConfig {
  mode: 'fixed';
  fixed: {
    /** Explicit °C or each group's declared heating setpoint. */
    air: 'setpoint' | number;
    /** AMB-034: authored Eq. 365 predecessor θmq in °C. */
    mass: number;
  };
}

/** Controls data retention only. Physical and energy checks always run. */
export interface DiagnosticOptions {
  /** Retain each HourlyResults object. The streaming callback needs no retention. */
  saveHourly?: boolean;
  /** Retain the completed building daylight factor series for standalone comparisons. */
  saveDaylight?: boolean;
  /** Collect the per-group opening and thermal-control trace used by reference diagnostics. */
  controlTrace?: boolean;
  /**
   * Retain actual successful-pass bay optical/manual-shutter operands (no recalculation).
   * Supported only for Th-B single-family exterior manual PM1 volets with PM2 absent.
   * @source ✅ Annexe III §3.2.3.17–18, §5.9 Eq.176/183/178, §5.10 Eqs.219–221.
   * Disabled/absent allocates no bay trace. Hourly retention still requires saveHourly.
   */
  baySolarTrace?: boolean;
}

export interface HourlyResults {
  hour: number; // 0-8759
  /** Building-level group-mean Cas 2 node temperatures at the end of this hour. */
  temperatures: NodeTemperatures;
  /** Hourly powers; conductance losses are evaluated from Cas 1 timestep means. */
  energyFlows: EnergyFlows;
  needs: HeatingCoolingNeeds;
  /** Post-hour §4.6 states: decisions apply to the following hour, per group. */
  seasonalByGroup: ReadonlyMap<string, {
    authorization: SeasonalAuthorization;
    diagnostics: SeasonDiagnostics;
  }>;
  /** Present only when DiagnosticOptions.controlTrace is explicitly enabled. */
  controlTrace?: HourlyControlTrace;
  /** Same physical hour's actual bay operands; emitted only after its complete solar pass succeeds. */
  baySolarTrace?: readonly BbioBaySolarTrace[];
  /** Actual moist-route pressure/transport/moisture (absent Hall for a singleton), retained only with saveHourly. */
  sharedZoneBbio?: SharedZoneBbioHourResult | readonly SharedZoneBbioHourResult[];
}

/** Actual Table 42 / Eq. 240 result for an eligible bay, before and after its PM cap. */
export interface BayOpeningTrace {
  /** Position in envelope.windows; textual identifiers need not be unique. */
  bayIndex: number;
  bayId: string;
  noiseZone: NoiseZone;
  cpr: number;
  rouv: number;
  aouvMax: SquareMeters;
  aouvRequested: SquareMeters;
  aouvTotal: SquareMeters;
}

/** Inputs and result of the natural-opening control law for one group and hour. */
export interface NaturalVentilationOpeningTrace {
  /** Effective §5.13.3.2.3 Httf used in this hour, in metres. */
  openingStackHeightM: number;
  naturalVentilationFlow: CubicMetersPerHour;
  /** Per-bay operands; no group-wide Rouv is defined for mixed exposure. */
  bayOpenings: readonly BayOpeningTrace[];
  /** Sum of Rouv(h) * Aouvmax,b before protection caps. */
  aouvRequested: SquareMeters;
  /** Aouv(h) after protection caps. */
  aouvTotal: SquareMeters;
  /** Number of bays for which the protection cap reduced Aouv(h). */
  pmCapHitCount: number;
}

export interface GroupControlTrace extends NaturalVentilationOpeningTrace {
  groupId: string;
  /** Current-hour zero-power sensed temperature theta_sd,0(h). */
  thetaSd0: Temperature;
  /** Scenario-selected heating target consumed by Eq. 802/807 this hour. */
  heatingSetpoint: Temperature;
  /** Scenario-selected cooling target consumed by Eq. 802/807 this hour. */
  coolingSetpoint: Temperature;
  /** Whether the already-computed behavior-line result engaged heating. */
  heatingEngaged: boolean;
  /** Whether the already-computed behavior-line result engaged cooling. */
  coolingEngaged: boolean;
}

export interface HourlyControlTrace {
  groups: readonly GroupControlTrace[];
}

/**
 * Annual-simulation node values are Cas 2 end-of-timestep endpoints.
 * The thermal solver returns Cas 1 timestep means separately.
 */
export interface NodeTemperatures {
  interior: number; // θi - Interior air node temperature (°C)
  surface: number; // θs - Fictive surface node used to reconstruct θrm (°C), AMB-004
  mass: number; // θmq - Mass node temperature (°C)
  operative: number; // θop - Operative temperature derived from θi and θs (°C)
  exterior: number; // θe - Exterior temperature (°C)
}

/**
 * Hourly heat-balance drivers (W).
 *
 * AMB-040: produced gains come from upstream totals. Injected gains are
 * the powers reaching the RC nodes and entering the first-law balance.
 * The hourly check for each group requires produced − pre-injection loss
 * = injected. It detects omitted or duplicate flows using the routing
 * calculation's Eq. 361 bay loss (REQ-035).
 */
export interface EnergyFlows {
  solarGains: Power; // W - Solar gains as INJECTED into the RC nodes (Fs1 limbs + Fs3 + opaque forcing)
  internalGains: Power; // W - Internal gains as INJECTED into the RC nodes (convective + routed radiative)
  /**
   * W - Solar gains PRODUCED before the Eq. 346 / Eqs. 351-352 split: Fs1 + Fs3 +
   * opaque forcing. No solar limb is reduced before injection (Eq. 361 is
   * bay-only for INTERNAL gain, REQ-035/REQ-005), so this must equal
   * `solarGains` every hour. The opaque term is the same Eq. 344 RC input on
   * both bases: this identity reconciles the Fs1/Fs3 split only; the opaque
   * path is covered by the first-law check.
   */
  solarGainsProduced: Power;
  /**
   * W - Internal gains PRODUCED by the zone sources, scaled to the group:
   * convective + full radiative P_rad (Eqs. 347-350 input), computed from the
   * zone totals independently of the routing helper.
   */
  internalGainsProduced: Power;
  /**
   * W - Signed internal bay exchange BEFORE injection: the Eq. 361 share of the bay
   * limb re-emitted through the glazing (§5.21.3.11). The only legitimate
   * gap between `internalGainsProduced` and `internalGains`; negative Hges
   * makes this exchange negative. The first law uses internalGains directly.
   */
  internalGainsPreInjectionLoss: Power;
  /**
   * W - Share of the emitted system radiative power lost through the bays:
   * bayLossShare·φsys-rad with bayLossShare = Hges/(his·Atparois), the
   * AMB-040 net reading of the Eq. 372 frs (REQ-025). Signed as the product of
   * emission and effective Hges; either sign can reverse it. First law:
   * heatingPower − coolingPower − systemRadiativeBayLoss is what the system
   * injects into the RC nodes.
   */
  systemRadiativeBayLoss: Power;
  ventilationLoss: Power; // W - Ventilation heat loss
  transmissionLoss: Power; // W - Transmission heat loss
  heatingPower: Power; // W - Heating power
  coolingPower: Power; // W - Cooling power
  /**
   * W - Thermal mass storage rate (Cmq·Δθmq/Δt).
   * Positive = charging the mass, negative = discharging.
   * First law per hour: gains − losses − storageChange ≈ 0
   * (this is the term the hourly energy-balance check needs — without it the
   * "imbalance" is just the mass dynamics, not an error).
   */
  storageChange: Power;
}

export interface HeatingCoolingNeeds {
  heating: number; // Wh
  cooling: number; // Wh
  heatingAuthorized: boolean; // Seasonal authorization
  coolingAuthorized: boolean; // Seasonal authorization
}

/** Diagnostic evidence, not a claim of official source approval. */
export interface EngineeringAssumptionReport {
  readonly id: 'AMB-039' | 'AMB-043' | 'AMB-072' | 'AMB-073' | 'AMB-078';
  readonly authority: 'ENGINEERING_ASSUMPTION';
  readonly message: string;
  readonly affectedComponents: readonly string[];
}

export interface SimulationResults {
  /** AMB-079: completed owned monthly Wh and explicit coverage, independent of hourly/ledger retention. */
  bbioNeeds?: import('./bbio-needs.js').BbioNeedsHistory;
  /** Always emitted by AnnualSimulation: partial/missing-partition reports name their unavailability. */
  bbioNeedsReport?: import('./bbio-needs.js').BbioNeedsReport;
  /** Actual engineering-assumption use, retained even when logging is quiet; not a complete inventory. */
  engineeringAssumptions: readonly EngineeringAssumptionReport[];
  /** Actual shared-zone moisture successors, needs and conditional mixing summary, without an hourly trace allocation. */
  sharedZoneBbio?: SharedZoneBbioResult | readonly SharedZoneBbioResult[];
  /** Detached actual ordinary Th-B water successors; no normative startup or accuracy claim. */
  ordinaryBbioMoisture?: OrdinaryBbioMoistureResult;
  config: SimulationConfig;
  /**
   * Completed hourly timesteps, retained only when diagnostics.saveHourly is true.
   * Empty by default; this does not affect annual or other non-hourly outputs.
   */
  hourlyResults: HourlyResults[];
  annualTotals: AnnualTotals;
  /**
   * §4.6.3.4.1 project outputs, always emitted by AnnualSimulation even without
   * hourly retention. Dates project only consecutive recorded daily decisions;
   * partial/resumed histories cannot establish transitions in missing history.
   * Optional here because callers may supply conditioned, unsimulated results.
   */
  ownSeasonDatesByGroup?: ReadonlyMap<string, OwnSeasonDates>;
  /**
   * Building-total ventilation quantities kept separate by their regulatory
   * conventions. Eq. 333 varies with the hourly air state; Eq. 382 is the
   * constant C_VEN_BBIO component coefficient for this Th-B run.
   */
  annualVentilation: AnnualVentilationSummary;
  /** §13.1.3.5 envelope and conventional winter-ventilation recap, independent of hourly retention. */
  winterEnvelopeLosses?: WinterEnvelopeLossReport;
  /** Static Eqs. 2400–2401 effective Q4, weighted by the actual prepared permeability areas. */
  envelopePermeability?: EnvelopePermeabilityReport;
  /** Static Eq.2399 owned linear lengths and their per-zone SREF ratios, independent of annual coverage. */
  linearBridgeLengthRecaps?: ZoneLinearBridgeLengthRecap[];
  /** Static Eqs.2388–2392 owned envelope m² and expressly defined per-SREF ratios. */
  envelopeSurfaceRecaps?: ZoneEnvelopeSurfaceRecap[];
  /** §13.1.3.7: six signed group means over occupied hours of a complete actual hourly year. */
  indicativeAirflow?: IndicativeAirflowReport;
  gpmDiagnostics: {
    gpmActivationByOrientation: Record<string, { hours: number; events: number; count: number }>;
    totalActiveHours: number;
  };
  /**
   * REQ-028: hourly building-level CTRLecl_einat (≡ residential C2,
   * §7.1.3.6.2/§7.1.3.6.4), area-weighted over residential groups.
   * Offices use the sum of actual controlled local powers divided by the
   * sum of their unattenuated powers (REQ-039), after each local C2 branch.
   * Available to standalone LightingNeedsCalculator diagnostics. Completed
   * Bbio uses actual owned C_ECL Wh (AMB-079), not this reconstructed series.
   * Present only with saveDaylight and contains only completed hours.
   */
  hourlyDaylightC2?: number[];
  /** §7.1.3.5: autonomie en lumière naturelle per group (reporting only). */
  daylightAutonomy?: DaylightAutonomyReport[];
}

export interface AnnualVentilationSummary {
  /** Annual observations of the gross, humidity-aware Eq. 333 Hgei. */
  eq333: {
    sampleCount: number;
    minWPerK: number;
    maxWPerK: number;
    meanWPerK: number;
    timeIntegralWhPerK: number;
  };
  /**
   * C_VEN_BBIO Eq. 382 Hvent = 0,34 · Q_supply,cond · (1 − ε).
   *
   * For the habitation family the conventional supply flow is a run constant
   * (REQ-017 Dugd-weighted scalar), so `coefficientWPerK` IS that constant
   * and `variation` is absent. For Bureaux (REQ-039) the flow is selected
   * hourly by the ch. 15 Ivent (§6.2.3.2.2.1 Eqs 400–402), so Eq. 382 takes
   * two values over the year: `coefficientWPerK` is then the time-weighted
   * mean and `variation` carries the observed range.
   */
  eq382: {
    coefficientWPerK: number;
    variation?: {
      sampleCount: number;
      minWPerK: number;
      maxWPerK: number;
      timeIntegralWhPerK: number;
    };
  };
}

/**
 * §7.1.3.5 — autonomie en lumière naturelle, group-level report
 * (reporting/diagnostic only; zero effect on Bbio).
 */
export interface DaylightAutonomyReport {
  groupId: string;
  counters: DaylightAutonomyCounters;
  /** Taux_occ_einat_sup (%) — undefined when no authorized daytime hour */
  tauxOccEinatSup: number | undefined;
  access: DaylightAccessRates;
}

export interface AnnualTotals {
  heatingNeeds: number; // kWh/year - Total heating needs
  coolingNeeds: number; // kWh/year - Total cooling needs
  ventilationLosses?: number; // kWh/year - Total ventilation losses (optional for analysis)
  heatingHours: number; // Hours with heating demand
  coolingHours: number; // Hours with cooling demand
  maxHeatingPower: number; // W - Peak heating power
  maxCoolingPower: number; // W - Peak cooling power
  averageTemperature: number; // °C - Annual average interior temp
}

// Error types for simulation
export class SimulationError extends Error {
  constructor(
    message: string,
    public hour: number,
    public details?: unknown
  ) {
    super(`Simulation error at hour ${hour}: ${message}`);
    this.name = 'SimulationError';
  }
}

export class EnergyBalanceError extends SimulationError {
  constructor(hour: number, scope: string, residualW: number, toleranceW: number) {
    super(`${scope}: energy imbalance ${residualW} W exceeds tolerance ${toleranceW} W`, hour);
    this.name = 'EnergyBalanceError';
  }
}

/**
 * A gain was produced upstream but neither injected into the RC nodes nor
 * declared as a pre-injection loss (or vice versa). Distinct from
 * EnergyBalanceError: the first law can close perfectly while a routing limb
 * is missing, because the injected basis is self-consistent by construction.
 */
export class GainInjectionError extends SimulationError {
  constructor(hour: number, detail: string) {
    super(detail, hour);
    this.name = 'GainInjectionError';
  }
}

/**
 * Constants for simulation
 */
export const SIMULATION_CONSTANTS = {
  /**
   * Hours in a standard year
   * @source ✅ Annexe IV, Table 35 - Annual period bounds (0 to 8760h)
   * @value 8760
   */
  HOURS_PER_YEAR: 8760,

  /**
   * Seconds per hour
   * @source ✅ Hourly timestep specified throughout Annexe III
   * @value 3600
   */
  SECONDS_PER_HOUR: 3600,

  /**
   * Minimum allowed temperature
   * @source 🔧 Engineering assumption - Physical bounds check
   * @units °C
   * @value -50
   */
  TEMP_MIN: -50, // °C - Minimum allowed temperature

  /**
   * Maximum allowed temperature
   * @source 🔧 Engineering assumption - Physical bounds check
   * @units °C
   * @value 100
   */
  TEMP_MAX: 100, // °C - Maximum allowed temperature
} as const;
