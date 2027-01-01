/**
 * REQ-061: exterior-inlet characteristics and Eqs147–149 owner allocation, §5.6.3.2.
 * AMB-636: inlets behind a sunspace let in outdoor air too (p. 159).
 */
import type { CubicMetersPerHour, Length } from '../../utils/units.js';
import { type FixedExteriorAirInlets, calculateFixedExteriorInletFlow, hasResidentialExteriorInletContext, isInletUsage,
  validateFixedExteriorAirInlets } from './fixed-exterior-inlet.js';

export interface PressureRegulatingExteriorAirInlets extends Omit<FixedExteriorAirInlets, 'kind'> {
  readonly kind: 'pressure-regulating-exterior';
  /** Authored M′ (m³/h), using the same Table21 20Pa reference as M. */
  readonly highPressureModule: CubicMetersPerHour;
  readonly lowerThresholdPa: number;
  readonly upperThresholdPa: number;
}
export type ExteriorAirInlets = FixedExteriorAirInlets | PressureRegulatingExteriorAirInlets;
export type ExteriorAirInletsDeclaration = Omit<FixedExteriorAirInlets, 'zoneHeight'> |
  Omit<PressureRegulatingExteriorAirInlets, 'zoneHeight'>;

export type PressureRegulatingExteriorAirInletGroup =
  | { readonly groupId: string; readonly kind: 'none' }
  | { readonly groupId: string; readonly kind: 'pressure-regulating-exterior'; readonly module: CubicMetersPerHour;
      readonly highPressureModule: CubicMetersPerHour; readonly reverseFlowFactor: number };

/** Eqs147–149: one common characteristic regime, with each actual owner's M/M′/r. */
export interface GroupedPressureRegulatingExteriorAirInlets {
  readonly kind: 'group-pressure-regulating-exterior';
  readonly usage: FixedExteriorAirInlets['usage'];
  readonly zoneHeight: Length;
  readonly lowerThresholdPa: number;
  readonly upperThresholdPa: number;
  readonly groups: readonly PressureRegulatingExteriorAirInletGroup[];
}

function validateRegulatingThresholds(lower: number, upper: number): void {
  if (!Number.isFinite(lower) || !Number.isFinite(upper) || lower < 0 || upper <= lower) {
    throw new Error('Pressure-regulating inlet requires finite ordered thresholds 0 ≤ ΔP1 < ΔP2.');
  }
}

/** @source ✅ §5.6.3.2.1 Figure21/Eqs141–146, printed monotonicity condition. */
export function validateExteriorAirInlets(input: ExteriorAirInlets): void {
  if (input?.kind === 'fixed-exterior') return validateFixedExteriorAirInlets(input);
  if (!input || input.kind !== 'pressure-regulating-exterior') {
    throw new Error('Exterior inlet requires an explicit supported fixed-exterior or pressure-regulating-exterior characteristic.');
  }
  if (!hasResidentialExteriorInletContext(input)) {
    throw new Error('Pressure-regulating exterior inlets require an identified residential group and positive finite zoneHeight.');
  }
  if (!Number.isFinite(input.module) || input.module < 0) {
    throw new Error('Pressure-regulating inlet requires nonnegative finite module M.');
  }
  if (!Number.isFinite(input.reverseFlowFactor) || input.reverseFlowFactor < 0 || input.reverseFlowFactor > 1) {
    throw new Error('Pressure-regulating inlet reverseFlowFactor must be explicitly finite in [0,1].');
  }
  if (!Number.isFinite(input.highPressureModule) || input.highPressureModule < 0) {
    throw new Error('Pressure-regulating inlet requires nonnegative finite highPressureModule M′.');
  }
  validateRegulatingThresholds(input.lowerThresholdPa, input.upperThresholdPa);
  // Structural source zero, independently of an underflowed P1/P2 or product.
  if (input.module > 0 && input.highPressureModule === 0 && input.lowerThresholdPa !== 0) {
    throw new Error('A zero pressure-regulating highPressureModule requires lowerThresholdPa = 0.');
  }
  if (input.highPressureModule < input.module * Math.sqrt(input.lowerThresholdPa / input.upperThresholdPa)) {
    throw new Error('Pressure-regulating inlet violates C′ ≥ C sqrt(ΔP1/ΔP2): its characteristic must be monotone.');
  }
}

/** Complete declared inventory; the consuming zone also checks its actual owner set. */
export function validateGroupedPressureRegulatingExteriorAirInlets(input: GroupedPressureRegulatingExteriorAirInlets): void {
  if (!input || input.kind !== 'group-pressure-regulating-exterior' ||
      !isInletUsage(input.usage) ||
      !Number.isFinite(input.zoneHeight) || input.zoneHeight <= 0 || !Array.isArray(input.groups) || input.groups.length < 2 ||
      Object.keys(input).some(key => !['kind', 'usage', 'zoneHeight', 'lowerThresholdPa', 'upperThresholdPa', 'groups'].includes(key))) {
    throw new Error('Grouped pressure-regulating exterior inlets require residential usage, positive zoneHeight and a complete group inventory.');
  }
  validateRegulatingThresholds(input.lowerThresholdPa, input.upperThresholdPa);
  const ids = new Set<string>();
  let totalModule = 0, totalHighModule = 0;
  for (const group of input.groups) {
    if (!group || typeof group.groupId !== 'string' || !group.groupId.trim() || ids.has(group.groupId) ||
        (group.kind !== 'none' && group.kind !== 'pressure-regulating-exterior')) {
      throw new Error('Grouped pressure-regulating inlets require unique owners with explicit none or pressure-regulating-exterior declarations.');
    }
    ids.add(group.groupId);
    if (group.kind === 'none') {
      if (Object.keys(group).some(key => !['groupId', 'kind'].includes(key))) {
        throw new Error('An absent group inlet cannot carry a module, reverse factor or another undeclared field.');
      }
      continue;
    }
    if (Object.keys(group).some(key => !['groupId', 'kind', 'module', 'highPressureModule', 'reverseFlowFactor'].includes(key))) {
      throw new Error('A group pressure-regulating inlet requires only its actual owner, M, M′ and reverse factor; thresholds belong to the zone.');
    }
    validateExteriorAirInlets({ ...group, usage: input.usage, zoneHeight: input.zoneHeight,
      lowerThresholdPa: input.lowerThresholdPa, upperThresholdPa: input.upperThresholdPa });
    totalModule += group.module;
    totalHighModule += group.highPressureModule;
    if (!Number.isFinite(totalModule) || !Number.isFinite(totalHighModule)) {
      throw new Error('Summed group pressure-regulating inlet modules are not finitely representable.');
    }
  }
}

/** Eq145's existing operation order, shared by volume and mass evaluations. */
export function interpolateExteriorInletEndpoints(low: number, high: number, lower: number, upper: number, pressure: number): number {
  const fraction = (pressure - lower) / (upper - lower);
  return low + fraction * (high - low);
}

/**
 * @source ✅ §5.6.3.2.1 Eqs141,143–146, Table21 reference pressure20Pa.
 * Signed m³/h. Reverse flow uses M, never M′ or the positive regulating limbs.
 * With validated nonnegative endpoints and monotonicity, Eq145's absolute value
 * is the nonnegative linear interpolation itself; no negative result is repaired.
 */
export function calculateExteriorInletFlow(input: ExteriorAirInlets, deltaPressurePa: number): number {
  validateExteriorAirInlets(input);
  return evaluateExteriorInletFlow(input, deltaPressurePa);
}

/** The same law for inlets that `validateExteriorAirInlets` has accepted: a pressure search evaluates it many times. */
export function evaluateExteriorInletFlow(input: ExteriorAirInlets, deltaPressurePa: number): number {
  if (!Number.isFinite(deltaPressurePa)) throw new Error('Exterior inlet pressure must be finite Pa.');
  if (input.kind === 'fixed-exterior') {
    return calculateFixedExteriorInletFlow(input.module, input.reverseFlowFactor, deltaPressurePa);
  }
  if (deltaPressurePa <= input.lowerThresholdPa) {
    return input.module === 0 ? 0 : calculateFixedExteriorInletFlow(input.module, input.reverseFlowFactor, deltaPressurePa);
  }
  if (deltaPressurePa > input.upperThresholdPa) {
    return input.highPressureModule === 0 ? 0
      : calculateFixedExteriorInletFlow(input.highPressureModule, input.reverseFlowFactor, deltaPressurePa);
  }
  const low = input.module === 0 ? 0 : calculateFixedExteriorInletFlow(input.module, input.reverseFlowFactor, input.lowerThresholdPa);
  const high = input.highPressureModule === 0 ? 0
    : calculateFixedExteriorInletFlow(input.highPressureModule, input.reverseFlowFactor, input.upperThresholdPa);
  const flow = interpolateExteriorInletEndpoints(low, high, input.lowerThresholdPa, input.upperThresholdPa, deltaPressurePa);
  if (!Number.isFinite(flow) || flow < 0) throw new Error('Pressure-regulating inlet flow must be finite and nonnegative.');
  return flow;
}
