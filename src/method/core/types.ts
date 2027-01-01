import type { OpeningStackHeightInput } from './ventilation/opening-stack-height.js';
import type { Meters } from '../utils/units.js';
import type { WindowToUnheatedSpace } from './ventilation/opening-hypotheses.js';
import type { RoomLightingInput } from './lighting/room-lighting.js';
import type { RegulatoryReferenceSurfaceBasis, RegulatoryReferenceSurfaceProvenance } from './building/types.js';
/**
 * Core type definitions for Th-BCE 2020 implementation
 */

import {
  Temperature,
  Power,
  EnergyDensity,
  Area,
  Volume,
  Length,
  ThermalConductance,
  ThermalCapacityPerArea,
  PowerDensity,
  Velocity,
  Angle,
  Hours,
  Seconds,
  Percent,
  KilowattHoursPerSquareMeter,
} from '../utils/units.js';
import type {
  ResidentialBbioVentilationSystemAuthoringInput,
} from './ventilation/types.js';

/**
 * Building type enumeration
 */
export type BuildingType = 'SINGLE_FAMILY' | 'COLLECTIVE' | 'OFFICE' | 'EDUCATION';

/**
 * Temperature state of the RC network representing the thermal state of a zone
 * at a specific timestep in the simulation.
 */
export interface TemperatureState {
  /** Indoor air temperature - represents the bulk air temperature */
  θi: Temperature;
  /** Surface temperature - average temperature of interior surfaces */
  θs: Temperature;
  /** Daily mass temperature - temperature of thermal mass with daily time constant */
  θmq: Temperature;
  /** Sequential mass temperature - for Th-C/D modes only */
  θms?: Temperature;
  /** Annual mass temperature - for Th-C/D modes only */
  θma?: Temperature;
  /** Hours from start of simulation (0-8759 for annual) */
  timestamp: Hours;
}

/**
 * Heat fluxes applied to the RC network nodes.
 * All values are in Watts (W) and positive values represent heat gains.
 */
export interface HeatFluxes {
  /** Convective flux to air node - includes internal gains and system power */
  φi: Power;
  /** Radiative flux to surface node - includes shortwave solar and internal radiative gains */
  φs: Power;
  /** Radiative flux to mass node - includes longwave solar and internal radiative gains */
  φmq: Power;
  /** Glazing-path Fs2 + Ftvc forcing applied through the equivalent surface temperature */
  φsl: Power;
  /** Opaque-surface solar forcing Φ_sh_s applied through Eq. 344's θ_em */
  φsh: Power;
}

/**
 * Solar gains transmitted through windows.
 * Based on Th-BCE 2020 window solar model.
 */
export interface SolarGains {
  /** Short-wave radiation transmitted directly */
  Fs1: Power;
  /** Long-wave radiation from window heating */
  Fs2: Power;
  /** Convective gains from ventilated window gaps */
  Fs3: Power;
  /** Cold sky radiation losses through windows - negative value */
  Ftvc: Power;
}

/**
 * Internal heat gains from occupants, equipment, and lighting.
 * All values are in Watts (W) for the specific zone.
 */
export interface InternalGains {
  /** Convective heat from occupants - typically 40% of metabolic rate */
  occupantConvective: Power;
  /** Radiative heat from occupants - typically 60% of metabolic rate */
  occupantRadiative: Power;
  /** Convective heat from equipment - varies by equipment type */
  equipmentConvective: Power;
  /** Radiative heat from equipment - varies by equipment type */
  equipmentRadiative: Power;
  /** Convective heat from lighting - typically 50% of lighting power */
  lightingConvective: Power;
  /** Radiative heat from lighting - typically 50% of lighting power */
  lightingRadiative: Power;
}

/**
 * Heat transfer coefficients for the RC network.
 * All values are in W/K and represent conductances between nodes.
 */
export interface HeatTransferCoefficients {
  /** Internal surface exchange coefficient - between air and surface nodes */
  Hgis: ThermalConductance;
  /** Mass to surface coefficient - between mass and surface nodes */
  Hgmqs: ThermalConductance;
  /** Air renewal coefficient - ventilation heat loss */
  Hgei: ThermalConductance;
  /** External to mass coefficient - ground coupling */
  Hgem: ThermalConductance;
  /** External to surface coefficient - envelope heat loss */
  Hges: ThermalConductance;
  /**
   * Producer-derived declared Amq=0 branch of Eqs339/344, at fixed finite HTH!=0.
   * Bare Hgmqs=Hgem=0 does not identify this removable source endpoint.
   * Separate from the signed positive-area Eq339 coupling below.
   */
  zeroExchangeArea?: {
    HTH: ThermalConductance;
    /** Eq344 product multiplier Hgmqs/(Hgmqs-HTH), computed by the producer. */
    opaqueSourceMultiplier: number;
  };
  /**
   * Producer-derived Eqs339/344 pair for positive M and signed T<0 or T>M.
   * Required whenever Hgmqs>0 and Hgem<0: E alone loses the opaque coupling.
   * Absent for 0<=T<M; that branch retains its five-scalar shape/arithmetic.
   */
  eq339Coupling?: {
    HTH: ThermalConductance;
    /** Stable Eq344 factor M/(M-T), paired with Eq339 E=T*factor. */
    opaqueSourceMultiplier: number;
  };
}

/** Actual group SHAB/SU; ownership is the containing group and its source zone. */
export interface GroupRegulatoryReferenceSurface {
  value: Area;
  basis: RegulatoryReferenceSurfaceBasis;
  provenance: RegulatoryReferenceSurfaceProvenance;
}

/**
 * Thermal group representing a zone with uniform thermal behavior.
 * Multiple thermal groups can exist within a functional zone.
 *
 * Note: Envelope components (walls, windows, etc.) are stored separately
 * in Building.envelope with groupId references, not aggregated here.
 */
export interface ThermalGroup {
  /** Unique identifier for the thermal group */
  id: string;
  /** Human-readable name */
  name: string;
  /** Floor area - used for energy intensity calculations */
  area: Area;
  /** REQ-039 / AMB-079: actual group SHAB/SU for ventilation and reporting; never inferred from physical area. */
  regulatoryReferenceSurface?: GroupRegulatoryReferenceSurface;
  /** Volume - used for ventilation calculations */
  volume: Volume;
  /** Type_inertie_quo: 0=custom; 1–5 are the Table 53 classes, very light to very heavy. */
  inertiaClass: number;
  /** The explicit daily pair for class 0 only; cannot override a Table 53 class. */
  customInertia?: {
    /** Effective mass area per floor area (dimensionless) */
    Amq_surf: number;
    /** Effective heat capacity per floor area */
    Cmq_surf: ThermalCapacityPerArea;
  };
  /** The scenario of the use sets the temperatures of every hour: this can only be 19 °C or that of the use (Annexe III p. 59). */
  heatingSetpoint?: Temperature;
  /** As the heating setpoint: 26 °C. */
  coolingSetpoint?: Temperature;
  /** Height under ceiling in meters - used for volume calculation and UI */
  height?: Length;
  /** Reference to parent zone ID - for groups within building zones */
  zoneId?: string;
  /**
   * Authored δtrav_surv for collective housing (Annexe III Table 43).
   *
   * This input belongs to the thermal group because collective groups may
   * differ. It must be omitted for usages whose value is conventional
   * (individual housing and the supported education/office usages).
   */
  surventilationTraversant?: boolean;
  /** Explicit §5.13.3.2.3 applicability and opening geometry.
   * Missing input is retained for metadata-only imports and rejected before simulation. */
  openingStackHeight?: OpeningStackHeightInput;
  /** From the bottom of the lowest to the top of the highest window that opens, where a described or drawn house declares another height
   * than the text asks for (AMB-238). No calculation uses it: the report warns with it. */
  windowSpan?: Meters;
  /** Windows of a study file that open towards an unheated space. The published method does not open them, and only our own hypothesis reads this. */
  windowsToUnheatedSpaces?: readonly WindowToUnheatedSpace[];
  /**
   * Application-authored residential Bbio conventional hygiene flow.
   *
   * The current supported subset accepts exactly one explicitly identified
   * system per group. Its scalar is already Dugd-weighted; the Th-B adapter
   * expands it to corrected §6.2's four internal component inputs. Runtime
   * validation rejects missing/malformed values, ownership mismatches,
   * duplicates, and additional systems.
   */
  residentialBbioVentilationSystems?: readonly ResidentialBbioVentilationSystemAuthoringInput[];
  /**
   * Explicit §7.1 lighting locals and area scope for a normal-volume Bureaux group.
   * Required for offices, omitted for the conventional habitation path.
   * These project area/daylight shares never borrow the ch.15 gain ratios.
   */
  roomLighting?: RoomLightingInput;
}

/**
 * Hourly climate data for simulation.
 * Based on typical meteorological year (TMY) data for French climate zones.
 */
export interface ClimateData {
  /** Dry bulb temperature */
  temperature: Temperature;
  /** Relative humidity */
  humidity: Percent;
  /** Direct normal irradiation - beam radiation */
  solarDirect: PowerDensity;
  /** Diffuse horizontal irradiation - sky radiation */
  solarDiffuse: PowerDensity;
  /** Wind speed at 10m height */
  windSpeed: Velocity;
  /** Wind direction from north */
  windDirection: Angle;
  /** Sky temperature for longwave radiation */
  skyTemperature: Temperature;
}

/**
 * Seasonal authorization state for heating and cooling.
 * Tracks discomfort and rolling averages for season determination.
 */
export interface SeasonState {
  /** Whether heating is currently authorized */
  heatingAuthorized: boolean;
  /** Whether cooling is currently authorized */
  coolingAuthorized: boolean;
  /** Cumulative heating discomfort - temperature below setpoint */
  heatingDiscomfort: number; // °C·h - keeping as number as it's a compound unit
  /** Cumulative cooling discomfort - temperature above setpoint */
  coolingDiscomfort: number; // °C·h - keeping as number as it's a compound unit
  /** Rolling 4-week heating needs array for season end detection */
  heatingNeeds: EnergyDensity[];
  /** Rolling 4-week cooling needs array for season end detection */
  coolingNeeds: EnergyDensity[];
}

/**
 * Configuration parameters for running a simulation.
 */
export interface SimulationParams {
  /** Calculation mode: 0=Th-B (bioclimatic), 1=Th-C (with cooling), 2=Th-D (detailed HVAC) */
  mode: number;
  /** Hour of year to start simulation: 0 = January 1 at 00:00 */
  startHour: Hours;
  /** Hour of year to end simulation: 8759 = December 31 at 23:00 */
  endHour: Hours;
  /** Heating setpoint temperature - typically 19°C for residential */
  heatingSetpoint: Temperature;
  /** Cooling setpoint temperature - typically 28°C for residential */
  coolingSetpoint: Temperature;
}

/**
 * Results from an annual or partial-year simulation.
 */
export interface SimulationResults {
  /** Hourly temperature states for each timestep */
  hourlyTemperatures: TemperatureState[];
  /** Hourly heating and cooling power needs */
  hourlyNeeds: {
    /** Heating power density for each hour */
    heating: PowerDensity[];
    /** Cooling power density for each hour */
    cooling: PowerDensity[];
  };
  /** Annual totals normalized by floor area */
  totalNeeds: {
    /** Total heating energy */
    heating: KilowattHoursPerSquareMeter;
    /** Total cooling energy */
    cooling: KilowattHoursPerSquareMeter;
    /** Total lighting energy */
    lighting: KilowattHoursPerSquareMeter;
  };
  /** Final seasonal authorization state */
  seasonalData: SeasonState;
  /** Bbio indicator value (points) - only for full year simulations */
  bbio?: number;
}

/**
 * Interface for RC network temperature solvers.
 * Implementations must maintain energy conservation.
 */
export interface RCNetworkSolver {
  /**
   * Advances the thermal state by one timestep.
   * @param previousState - Temperature state at previous timestep
   * @param fluxes - Heat gains/losses for current timestep
   * @param coefficients - Heat transfer coefficients
   * @param externalTemp - Outdoor temperature
   * @param deltaTime - Timestep duration
   * @returns New temperature state
   */
  step(
    previousState: TemperatureState,
    fluxes: HeatFluxes,
    coefficients: HeatTransferCoefficients,
    externalTemp: Temperature,
    deltaTime: Seconds
  ): TemperatureState;
}
