/**
 * Type definitions for Th-BCE 2020 simulation modes
 *
 * Defines the three calculation modes:
 * - Th-B: For Bbio (bioclimatic needs) calculation
 * - Th-C: For Cep (primary energy consumption) calculation
 * - Th-D: For DH (summer discomfort degree-hours) calculation
 */

/**
 * Simulation mode enumeration
 * Maps to the three Th-BCE 2020 calculation methods
 */
export enum SimulationMode {
  /** Th-B mode for Bbio calculation */
  TH_B = 'TH_B',
  /** Th-C mode for Cep calculation */
  TH_C = 'TH_C',
  /** Th-D mode for DH calculation */
  TH_D = 'TH_D',
}

/**
 * Solar shading control mode
 */
/**
 * @source 🔧 Shading control labels for type checks and mode selection.
 * Annexe III §5.9.3.6 (A7010–7012) distinguishes Th-BC control from its Th-D adaptive overlay;
 * these labels select API branches, not numeric Mode codes or proof of complete GPM support.
 */
export const SOLAR_SHADING_MODES = ['Th-BC', 'Th-D'] as const;
export type SolarShadingMode = (typeof SOLAR_SHADING_MODES)[number];

/**
 * Ventilation air density calculation mode
 * - 'outdoor': Use outdoor air density (ρext) - Th-B mode
 * - 'supply': Use supply air density (ρair_soufflé) - Th-C/D modes
 * - 'conventional': Use conventional density - specific scenarios
 */
/**
 * @source 🔧 Dimensionless labels for choosing a density convention. Annexe III §5.6.3.1.1,
 * Eqs. 131 and 133 distinguish outdoor and supply air. Each calculation still
 * needs the appropriate temperature and humidity to determine density.
 */
export const VENTILATION_DENSITY_MODES = ['outdoor', 'supply', 'conventional'] as const;
export type VentilationDensityMode = (typeof VENTILATION_DENSITY_MODES)[number];

/**
 * Solar blind management types for different control strategies
 */
/**
 * @source 🔧 Engineering four-label shading-management vocabulary for API typing and membership guards.
 * The labels are not printed Type-GPM codes, product classifications or complete control laws.
 * Matrix selection supports fixed and suntracking controls only.
 */
export const SOLAR_MANAGEMENT_TYPES = ['fixed', 'mobile', 'suntracking', 'sunprotection'] as const;
export type SolarManagementType = (typeof SOLAR_MANAGEMENT_TYPES)[number];

/**
 * Building domain usage types (residential vs non-residential)
 */
/**
 * @source 🔧 Building domain labels for API types and usage selection.
 * This residential/non-residential split is not the full regulatory usage inventory and assigns
 * no occupancy, hygiene flow, density or conventional parameter. Label membership alone neither
 * admits a building family nor verifies the downstream usage-to-density selection.
 */
export const BUILDING_DOMAIN_USAGES = ['residential', 'non-residential'] as const;
export type BuildingDomainUsage = (typeof BUILDING_DOMAIN_USAGES)[number];

/**
 * Conventional parameters for Th-B mode
 * These are standardized values used for regulatory calculations
 */
export interface ConventionalParameters {
  /** Lighting power density (W/m²) - REQ-008 */
  lightingPower: number;

  /** Ventilation rate (m³/h/m²) - REQ-017 */
  ventilationRate: number;

  /** Equipment power when occupied (W/m²) */
  equipmentPowerOccupied: number;

  /** Equipment power when unoccupied (W/m²) */
  equipmentPowerUnoccupied: number;

  /** Additional conventional parameters can be added as needed */
  [key: string]: number | string | boolean | undefined;
}

/**
 * Mode-specific configuration
 * Defines behavior flags and parameters for each calculation mode
 */
export interface ModeConfiguration {
  /** The simulation mode this configuration is for */
  mode: SimulationMode;

  /** Whether to use conventional values (Th-B) or actual values (Th-C/D) */
  useConventionalValues: boolean;

  /** Whether to apply setpoint corrections (Th-C/D only) */
  applySetpointCorrections: boolean;

  /** Whether to activate sequential thermal inertia (Th-D only) */
  activateSequentialInertia: boolean;

  /** Whether to activate annual thermal inertia (Th-D only) */
  activateAnnualInertia: boolean;

  /** Whether to use Bbio-specific window opening rules (Th-B only) */
  windowOpeningRuleForBBIO: boolean;

  /** Solar shading control mode */
  solarShadingMode: SolarShadingMode;

  /** Ventilation air density calculation mode - REQ-020 */
  ventilationDensityMode: VentilationDensityMode;

  /** Heat recovery efficiency (0-1) - REQ-009: Fixed at 0.5 for Th-B */
  heatRecoveryEfficiency?: number;

  /** Fan power (W) - REQ-009: Fixed at 0 for Th-B */
  fanPower?: number;

  /**
   * Function to get conventional parameters
   * Only defined for Th-B mode
   */
  getConventionalParameters?: () => ConventionalParameters;
}

/**
 * Mode validation error
 */
export class InvalidModeError extends Error {
  constructor(mode: string) {
    super(`Invalid simulation mode: ${mode}`);
    this.name = 'InvalidModeError';
  }
}

/**
 * Extract the string values of an enum. This requires an enum object at runtime.
 */
function enumValues<E extends Record<string, string>>(e: E): Array<E[keyof E]> {
  return Object.values(e) as Array<E[keyof E]>;
}

/**
 * Typed array of all SimulationMode values
 * Immutable at runtime, properly typed at compile time
 */
/**
 * @source 🔧 Engineering runtime membership list derived from the string SimulationMode enum and frozen
 * for isSimulationMode, normalizeSimulationMode and ModeValidator checks. TH_B/TH_C/TH_D are
 * API identities, not the source numerical Mode codes (Annexe III Table1, A895). Membership
 * validates a label, not numeric defaults, mode configuration completeness or indicator support.
 */
export const SIMULATION_MODE_VALUES: readonly SimulationMode[] = Object.freeze(
  enumValues(SimulationMode)
);

/**
 * Type guard to check if a value is a valid SimulationMode
 * @param value - Value to check
 * @returns True if value is a valid SimulationMode
 */
export function isSimulationMode(value: unknown): value is SimulationMode {
  return typeof value === 'string' && SIMULATION_MODE_VALUES.includes(value as SimulationMode);
}

/**
 * Normalize a string or SimulationMode to a valid SimulationMode
 * @param mode - String or SimulationMode to normalize
 * @returns Valid SimulationMode
 * @throws InvalidModeError if mode is not valid
 */
export function normalizeSimulationMode(mode: string | SimulationMode): SimulationMode {
  if (isSimulationMode(mode)) {
    return mode;
  }
  throw new InvalidModeError(String(mode));
}

/**
 * Assert that a code path should never be reached
 * Used in switch statements to ensure exhaustive handling at compile time
 * @param x - The value that should be of type 'never'
 * @throws Error with the unexpected value for debugging
 */
export function assertUnreachable(x: never): never {
  const repr = typeof x === 'string' ? x : String(x);
  throw new Error(`Unhandled case: ${repr}`);
}
