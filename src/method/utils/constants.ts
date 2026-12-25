/**
 * Physical and regulatory constants for Th-BCE 2020 calculations
 * All values from official regulatory documents
 */

// Thermal coefficients (W/(m²·K))
export const THERMAL_CONSTANTS = {
  /**
   * Convective internal heat transfer coefficient
   * @source ✅ Annexe II, Section 7.15.2.2
   * @units W/(m²·K)
   * @value 2.5
   */
  hci: 2.5,

  /**
   * Radiative internal heat transfer coefficient
   * @source ✅ Annexe II, Section 7.15.2.2
   * @units W/(m²·K)
   * @value 5.5
   */
  hri: 5.5,

  /**
   * Corrected radiative coefficient (1.2 × hri)
   * @source ✅ Annexe II, Section 7.15.2.2
   * @units W/(m²·K)
   * @value 6.6
   */
  hrs: 6.6,

  /**
   * Total internal surface exchange (hci + hrs)
   * @source ✅ Annexe II, Section 7.15.2.2
   * @units W/(m²·K)
   * @value 9.1
   */
  his: 9.1,

  /**
   * Global exterior exchange coefficient h_e (convective and radiative).
   * @source ✅ Annexe III, Sections 5.10.2 and 5.19.2
   * @units W/(m²·K)
   * @value 25.0
   */
  hce: 25.0,

  /**
   * REQ-003: global exterior exchange coefficient (convective + radiative).
   * Used in the source equations that explicitly name h_e (for example Eqs.
   * 222 and 306); it is not authority to remove films from declared U-values.
   * @source ✅ Annexe III, Sections 5.10.2 and 5.19.2
   * @units W/(m²·K)
   * @value 25.0
   */
  h_e: 25.0,

} as const;

// Conventional values
export const CONVENTIONAL_VALUES = {
  /**
   * Sensed temperature weight for thermal behavior line
   * θsd = Psd·θi + (1−Psd)·θrm
   * @source ✅ Annexe III, §8.1.3.1.1 (Bbio conventional emitter: Psd_ch = Psd_fr = 0.5);
   *   also Annexe II, Section 7.15.3
   * @units dimensionless
   * @value 0.5
   */
  Psd: 0.5,

  /**
   * Convective share of the energy transmitted by the emitter to the group
   * (Pem,conv). The radiative remainder (1−Pem) is split frs/frm per Eq. 372.
   * @source ✅ Annexe III, §8.1.3.1.1 (Bbio conventional emitter:
   *   Pemconv_ch = Pemconv_fr = 0.5)
   * @units dimensionless
   * @value 0.5
   */
  PemConv: 0.5,

  /**
   * Solar to air fraction (10%)
   * @source 🔧 Engineering assumption - specification silent
   * @units dimensionless
   * @value 0.1
   */
  fsa: 0.1,

  /**
   * W/m² for behavior line calculation
   * @source ✅ Annexe II, Section 7.15.3.2
   * @units W/m²
   * @value 10
   */
  testPower: 10,

  /**
   * °C·h for season determination
   * @source ✅ Annexe II, Section 7.11.1
   * @units °C·h
   * @value 40
   */
  discomfortThreshold: 40,

  /**
   * Wh/m² for season end
   * @source ✅ Annexe II, Section 7.11.1
   * @units Wh/m²
   * @value 2
   */
  needsThreshold: 2,

  /**
   * Initial Eq. 365 mass-node endpoint temperature
   * @source 🔧 AMB-034: the specification initializes the distinct
   *   θmq,24h moving average in Eq. 353, but does not initialize θmq(h-1)
   * @units °C
   * @value 18
   * @note REQ-016: 18°C is an engineering assumption for the initial endpoint.
   */
  initialMassTemp: 18,

  /**
   * Atparois = 4.5 × Agr
   * @source ✅ Annexe II, Section 7.15.2.2
   * @units dimensionless
   * @value 4.5
   */
  totalInternalSurfaceRatio: 4.5,
} as const;

// Time periods
export const TIME_PERIODS = {
  /**
   * Conventional heating start period
   * @source ✅ Annexe II, Section 7.11.1 - First 8 weeks of year
   * @units weeks
   * @value 8
   */
  heatingWeeks: 8,

  /**
   * Cooling season start day
   * @source ✅ Annexe II, Section 7.11.1 - July 1st
   * @units day of year
   * @value 183 (July 1)
   */
  coolingStartDay: 183,

  /**
   * Cooling season end day
   * @source ✅ Annexe II, Section 7.11.1 - September 3rd
   * @units day of year
   * @value 246 (Sept 3)
   */
  coolingEndDay: 246,

  /**
   * Rolling average period for degree-hours
   * @source ✅ Annexe II, Section 7.11.1 - 4-week rolling window
   * @units hours
   * @value 672 (28 days × 24 hours)
   */
  rollingAverageHours: 672,

  /**
   * Sequential inertia period
   * @source ✅ Annexe III, Table 54 - 14-day sequential inertia
   * @units days
   * @value 14
   */
  sequenceDays: 14,

  /**
   * Hours in a standard year
   * @source ✅ Physical constant
   * @units hours
   * @value 8760 (365 days × 24 hours)
   */
  hoursPerYear: 8760,
} as const;

// Physical constants
export const PHYSICAL_CONSTANTS = {
  /**
   * Specific heat of dry air
   * @source ✅ Annexe II, Section 7.7
   * @units J/(kg·K)
   * @value 1006
   */
  Ca: 1006,

  /**
   * Specific heat of water vapor
   * @source ✅ Annexe II, Section 7.7
   * @units J/(kg·K)
   * @value 1830
   */
  Cv: 1830,

  /**
   * Latent heat of vaporization
   * @source ✅ Annexe II, Section 7.7
   * @units J/kg
   * @value 2501000
   */
  Hfg: 2501000,

  /**
   * Air density
   * @source ✅ Annexe II, Section 7.7
   * @units kg/m³
   * @value 1.2
   */
  rhoAir: 1.2,

  /**
   * Stefan-Boltzmann constant
   * @source ✅ Physical constant
   * @units W/(m²·K⁴)
   * @value 5.67e-8
   */
  stefanBoltzmann: 5.67e-8,
} as const;

// Calculation modes
export enum CalculationMode {
  TH_B = 0, // Bbio calculation
  TH_C = 1, // Cep calculation
  TH_D = 2, // DH (summer comfort) calculation
}

// Inertia classes
export enum InertiaClass {
  CUSTOM = 0,
  VERY_LIGHT = 1,
  LIGHT = 2,
  MEDIUM = 3,
  HEAVY = 4,
  VERY_HEAVY = 5,
}

/**
 * Inertia parameters by class
 * @source ✅ Annexe III §5.21.3.3 Tableau 53 (classes d'inertie quotidienne: Amq_surf, Cmq_surf); Amq = Amq_surf × A per Eq. 317
 */
export const INERTIA_PARAMETERS = {
  [InertiaClass.VERY_LIGHT]: { Amq_surf: 2.5, Cmq_surf: 80 },
  [InertiaClass.LIGHT]: { Amq_surf: 2.5, Cmq_surf: 110 },
  [InertiaClass.MEDIUM]: { Amq_surf: 2.5, Cmq_surf: 165 },
  [InertiaClass.HEAVY]: { Amq_surf: 3.0, Cmq_surf: 260 },
  [InertiaClass.VERY_HEAVY]: { Amq_surf: 3.5, Cmq_surf: 370 },
} as const;

// Ventilation parameters for Th-B mode
export const VENTILATION_THB = {
  /**
   * Conventional exchanger efficiency fixed for every Th-B calculation.
   * @source ✅ Annexe II §5.2.1; Annexe III §6.1.2 Table 55 and §6.1.3
   * @units dimensionless
   * @value 0.5
   */
  heatRecoveryEfficiency: 0.5,

  /**
   * Zero for Bbio
   * @source ✅ Annexe III §6.1.3.1, Eqs. 374-375
   * @units W
   * @value 0
   */
  fanPower: 0,

  /**
   * Double flux VMC
   * @source ✅ Annexe II §5.2.1; Annexe III §6.1.3
   * @value DOUBLE_FLUX
   */
  flowType: 'DOUBLE_FLUX',

  /**
   * Constant flow
   * @source ✅ Annexe II §5.2.1; Annexe III §6.1.3
   * @value CONSTANT
   */
  flowRate: 'CONSTANT',
} as const;

// Emission system convective fractions
// Source: Annexe III, Tableaux 85 & 86
export const EMISSION_CONVECTIVE_FRACTIONS = {
  heating: {
    none: 0, // No heating emitter
    hotAirBlowing: 0.95, // Convectors, fan coils, air heaters
    wallRadiant: 0.7, // Radiant panels, hot water radiators
    floorHeating: 0.5, // Floor heating, gas radiant tubes
    wallHeating: 0.35, // Heating walls, ceiling panels
    ceilingRadiant: 0.2, // Electric infrared radiant
  },
  cooling: {
    coldAirBlowing: 0.95, // Fan coils
    waterCoil: 0.8, // Water coil cooling emitters
    coolingBeam: 0.7, // Cooling beam
    ceilingRadiant: 0.3, // Radiant cooling ceiling
    floorRadiant: 0.2, // Radiant cooling floor
  },
} as const;
