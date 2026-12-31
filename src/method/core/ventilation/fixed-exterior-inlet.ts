/**
 * Fixed exterior air inlets only: Annexe III §5.6.3.2, Eqs141/146/148.
 * Explicit singleton and complete group-owned declarations; no buffer preconditioning.
 */
import type { CubicMetersPerHour, Length } from '../../utils/units.js';
import { getRawValue } from '../../utils/units.js';
import type { InfiltrationDefectId } from './infiltration-calculator.js';

/** §5.6.3.2 names no use: `WITHOUT_HOMES` is that of offices and teaching (AMB-585). */
const INLET_USAGES = ['INDIVIDUAL_HOUSE', 'COLLECTIVE_HOUSING', 'WITHOUT_HOMES'] as const;
export const isInletUsage = (usage: unknown) => INLET_USAGES.some(known => known === usage);

export interface FixedExteriorAirInlets {
  kind: 'fixed-exterior';
  usage: typeof INLET_USAGES[number];
  groupId: string;
  /** Total authored zone module M, m³/h (Table21), before four-way distribution. */
  module: CubicMetersPerHour;
  /** Eq146: explicit r in [0,1]; absence of anti-return must be declared as 1. */
  reverseFlowFactor: number;
  /** Same authored h_zone used to prepare the zone's leakage geometry. */
  zoneHeight: Length;
}

/** Every actual group declares absence or its own pre-redistribution Eq148 module M_g. */
export type FixedExteriorAirInletGroup =
  | { readonly groupId: string; readonly kind: 'none' }
  | { readonly groupId: string; readonly kind: 'fixed-exterior'; readonly module: CubicMetersPerHour; readonly reverseFlowFactor: number };

export interface GroupedFixedExteriorAirInlets {
  readonly kind: 'group-fixed-exterior';
  readonly usage: FixedExteriorAirInlets['usage'];
  /** One actual authored source-zone height, shared by every owner's conventional inlet positions. */
  readonly zoneHeight: Length;
  /** Complete unique owner set; no area/count allocation or independent zone total. */
  readonly groups: readonly FixedExteriorAirInletGroup[];
}

export interface PassiveInletFlow {
  id: Exclude<InfiltrationDefectId, 'roof'>;
  /** Eqs135–137: height above the floor of the zone, m (AMB-170). */
  heightM: number;
  pressureCoefficient: number;
  deltaPressurePa: number;
  /** Signed m³/h; positive exterior-to-group. Eq141 m³/s is converted explicitly. */
  volumeFlow: number;
  /** Eq160: signed kg/s, using the donor-side moist-air density. */
  massFlow: number;
  /** Actual prepared N-group law, retaining both limbs even at a zero evaluated pressure gap. */
  readonly fixedPressureLaw?: {
    readonly kind: 'fixed-exterior';
    readonly neutralPressurePa: number;
    /** Nonnegative m³/(s√Pa) coefficients, before the explicit hourly-volume conversion. */
    readonly forwardVolumeCoefficient: number;
    readonly reverseVolumeCoefficient: number;
    /** Nonnegative kg/(s√Pa) coefficients at the actual exterior/prior interior donor densities. */
    readonly forwardMassCoefficient: number;
    readonly reverseMassCoefficient: number;
    /** Explicit r distinguishes a structural zero reverse limb from arithmetic underflow. */
    readonly reverseFlowFactor: number;
  };
  /** Actual complete piecewise law; never certified by a fixed-only witness. */
  readonly pressureRegulatingLaw?: {
    readonly kind: 'pressure-regulating-exterior';
    readonly neutralPressurePa: number;
    readonly lowerThresholdPa: number;
    readonly upperThresholdPa: number;
    /** Nonnegative m³/(s√Pa) coefficients for the low, high and reverse limbs. */
    readonly lowVolumeCoefficient: number;
    readonly highVolumeCoefficient: number;
    readonly reverseVolumeCoefficient: number;
    /** Actual exterior/prior-interior donor coefficients, kg/(s√Pa). */
    readonly lowMassCoefficient: number;
    readonly highMassCoefficient: number;
    readonly reverseMassCoefficient: number;
    readonly reverseFlowFactor: number;
    /** Source M=0 is distinct from positive-coefficient underflow. */
    readonly lowPressureModuleIsZero: boolean;
    /** Source M′=0 is distinct from positive-coefficient underflow. */
    readonly highPressureModuleIsZero: boolean;
  };
}

/** @source ✅ Annexe III §5.6.2 Table21 and §5.6.3.2.1 Eq141. */
const REFERENCE_PRESSURE_PA = 20;
const REFERENCE_DENSITY_KG_PER_M3 = 1.2;
const DISCHARGE_COEFFICIENT = 0.68;

/** @source ✅ Annexe III Table21 R_H_EA and §5.6.3.2.2, δ_perméa_verticale=0. */
export const FIXED_INLET_HEIGHT_FRACTION = 0.92;

function validateFlowParameters(module: CubicMetersPerHour, reverseFlowFactor: number): void {
  if (!Number.isFinite(module) || getRawValue(module) <= 0) {
    throw new Error('A present fixed exterior inlet requires an explicit positive finite module in m³/h; declare none for absence.');
  }
  if (!Number.isFinite(reverseFlowFactor) || reverseFlowFactor < 0 || reverseFlowFactor > 1) {
    throw new Error('Fixed exterior inlet reverseFlowFactor must be explicitly finite in [0,1].');
  }
}

/** Shared owner/height context, independently of the fixed or regulating module domain. */
export function hasResidentialExteriorInletContext(
  input: Pick<FixedExteriorAirInlets, 'usage' | 'groupId' | 'zoneHeight'>
): boolean {
  return isInletUsage(input.usage) &&
    typeof input.groupId === 'string' && input.groupId.trim().length > 0 &&
    Number.isFinite(input.zoneHeight) && getRawValue(input.zoneHeight) > 0;
}

/** Descriptor guard shared by annual preflight and the hourly pressure boundary. */
export function validateFixedExteriorAirInlets(input: FixedExteriorAirInlets): void {
  if (!input || input.kind !== 'fixed-exterior' ||
      !isInletUsage(input.usage) ||
      typeof input.groupId !== 'string' || !input.groupId.trim()) {
    throw new Error('Fixed exterior inlets require an identified residential group and fixed-exterior topology.');
  }
  validateFlowParameters(input.module, input.reverseFlowFactor);
  if (!hasResidentialExteriorInletContext(input)) {
    throw new Error('Fixed exterior inlets require an explicit positive finite zoneHeight in m.');
  }
}

/** Validate only the declared fixed-law inventory; each caller checks its complete actual zone ownership. */
export function validateGroupedFixedExteriorAirInlets(input: GroupedFixedExteriorAirInlets): void {
  if (!input || input.kind !== 'group-fixed-exterior' ||
      !isInletUsage(input.usage) ||
      !Number.isFinite(input.zoneHeight) || input.zoneHeight <= 0 || !Array.isArray(input.groups) || input.groups.length < 2 ||
      Object.keys(input).some(key => !['kind', 'usage', 'zoneHeight', 'groups'].includes(key))) {
    throw new Error('Grouped fixed exterior inlets require residential usage, an explicit positive zoneHeight and a complete group inventory.');
  }
  const ids = new Set<string>();
  let totalModule = 0;
  for (const group of input.groups) {
    if (!group || typeof group.groupId !== 'string' || !group.groupId.trim() || ids.has(group.groupId) ||
        (group.kind !== 'none' && group.kind !== 'fixed-exterior')) {
      throw new Error('Grouped fixed exterior inlets require unique identified owners with explicit none or fixed-exterior declarations.');
    }
    ids.add(group.groupId);
    if (group.kind === 'none') {
      if (Object.keys(group).some(key => !['groupId', 'kind'].includes(key))) {
        throw new Error('An absent group inlet cannot carry a module, reverse factor or another undeclared field.');
      }
    } else {
      if (Object.keys(group).some(key => !['groupId', 'kind', 'module', 'reverseFlowFactor'].includes(key))) {
        throw new Error('A group fixed inlet requires only its actual owner, module and reverse factor.');
      }
      validateFlowParameters(group.module, group.reverseFlowFactor);
      totalModule += getRawValue(group.module);
      if (!Number.isFinite(totalModule)) throw new Error('The summed group fixed-inlet zone module is not finitely representable.');
    }
  }
}

/** @source ✅ Annexe III §5.6.3.2.1 Eq141: the reference coefficient C, m³/(s√Pa). */
export function calculateFixedExteriorInletCoefficient(module: CubicMetersPerHour): number {
  if (!Number.isFinite(module) || getRawValue(module) <= 0) {
    throw new Error('A present fixed exterior inlet requires an explicit positive finite module in m³/h; declare none for absence.');
  }
  const areaM2 = 1e-4 * getRawValue(module) * Math.sqrt(10 / REFERENCE_PRESSURE_PA);
  return DISCHARGE_COEFFICIENT * Math.sqrt(2 / REFERENCE_DENSITY_KG_PER_M3) * areaM2;
}

/**
 * @source ✅ Annexe III §5.6.3.2.1, Eqs141/146; Table21 constants.
 * The fixed branch has ΔP1=∞. Module M is m³/h, but A=1e-4 M sqrt(10/20)
 * is m² and C sqrt(ΔP) is m³/s. Return signed m³/h for the airflow boundary.
 */
export function calculateFixedExteriorInletFlow(
  module: CubicMetersPerHour, reverseFlowFactor: number, deltaPressurePa: number
): number {
  validateFlowParameters(module, reverseFlowFactor);
  if (!Number.isFinite(deltaPressurePa)) throw new Error('Fixed exterior inlet pressure must be finite Pa.');
  const coefficient = calculateFixedExteriorInletCoefficient(module);
  const volumeM3PerSecond = deltaPressurePa >= 0
    ? coefficient * Math.sqrt(deltaPressurePa)
    : -reverseFlowFactor * coefficient * Math.sqrt(-deltaPressurePa);
  const volumeM3PerHour = volumeM3PerSecond * 3600;
  if (!Number.isFinite(volumeM3PerHour)) throw new Error('Fixed exterior inlet flow is not finitely representable.');
  return volumeM3PerHour;
}
