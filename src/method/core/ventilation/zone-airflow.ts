/**
 * REQ-023: Annexe III §5.6, one pressure per zone with genuine Eq.132 states.
 * This component does not supply the annual humidity initializer (AMB-039).
 * Its explicit topology has a fictitious/real Hall, or no Hall for one group.
 * Residential inlets retain their actual group owners with no vertical transfer.
 */
import {
  HumidityAwareAirRole,
  HumidityAwareAirState,
  createConventionalExternalAirState,
  createConventionalSupplyAirState,
  createExternalAirState,
  createInternalAirState,
  createBbioInternalAirState,
  createSupplyAirState,
  densityRuleOf,
  isZoneAirDensityConvention,
} from './air-state.js';
import { BBIO_CALCULATED_WATER_PROVENANCE, bbioCalculatedWater } from '../thermal-model/dh-moisture.js';
import {
  GroupInfiltrationGeometry,
  InfiltrationDefectFlow,
  InfiltrationMechanicalTerms,
  permeabilityFlow,
  DEFECT_HEIGHT_CAP_NO_VERTICAL_TRANSFER_M,
  DEFECT_HEIGHT_CAP_VERTICAL_TRANSFER_M,
  DEFECT_LOW_HEIGHT_FRACTION,
  DEFECT_HIGH_HEIGHT_FRACTION,
} from './infiltration-calculator.js';
import {
  PassiveInletFlow, FIXED_INLET_HEIGHT_FRACTION, type GroupedFixedExteriorAirInlets,
  calculateFixedExteriorInletCoefficient, validateGroupedFixedExteriorAirInlets,
} from './fixed-exterior-inlet.js';
import { type ExteriorAirInlets, type GroupedPressureRegulatingExteriorAirInlets,
  evaluateExteriorInletFlow, interpolateExteriorInletEndpoints, validateExteriorAirInlets,
  validateGroupedPressureRegulatingExteriorAirInlets } from './exterior-inlet.js';
import { conventionalSiteWe, CONVENTIONAL_SITE_WE_PROVENANCE } from '../climate/weather-humidity.js';
import {
  Length, Velocity, celsius, cubicMetersPerHour, getRawValue, kilogramsPerKilogram,
} from '../../utils/units.js';

export interface GroupAirEndpoint {
  groupId: string;
  endHour: number;
  air: HumidityAwareAirState<'internal'>;
}

export interface ZoneAirflowGroup {
  geometry: GroupInfiltrationGeometry;
  previous: GroupAirEndpoint;
  mechanical: Extract<InfiltrationMechanicalTerms, { kind: 'explicit' | 'extraction-only' }>;
}

/**
 * Our own hypothesis, for a Th-D comparison only. The caller supplies signed group masses
 * in kg/s, excluding any duct leakage outside the heated volume.
 * The ordinary §5.6 pressure calculation retains Eqs154/156/157.
 */
export type DhComparisonMassFlows = {
  readonly kind: 'OWN_HYPOTHESIS:VENT_AIR';
  readonly groupId: string;
  readonly supplyKgPerS: number;
  readonly extractKgPerS: number;
};

export interface ZoneAirflowInput {
  /** Explicit caller purpose; inlet-only admission is confined to the selected Bbio route. */
  solvePurpose: 'BBIO' | 'INSTALLED_C_D';
  zoneId: string;
  hour: number;
  hall: 'fictitious' | 'none' | 'real';
  /** Actual circulation group; present only for the real-Hall topology. */
  hallGroupId?: string;
  airInlets: 'none' | ExteriorAirInlets | GroupedFixedExteriorAirInlets | GroupedPressureRegulatingExteriorAirInlets;
  /** Table21 z, non-negative site altitude. Moves no flow (AMB-170). */
  siteAltitude: Length;
  /** Table21 h_plancher, signed relative to exterior ground. Moves no flow (AMB-170). */
  floorAboveGround: Length;
  externalAir: HumidityAwareAirState<'external'>;
  /** V_ventc, already locally corrected by the caller. */
  windSpeed: Velocity;
  groups: readonly ZoneAirflowGroup[];
}

export interface ZoneGroupAirflow {
  readonly groupId: string;
  readonly components: readonly InfiltrationDefectFlow[];
  /** Eqs141/146/160, separate from leakage and mechanical heat recovery. */
  readonly passiveInlets: readonly PassiveInletFlow[];
  /** §5.6.3.10: actual final signed m³/h sums, excluding mechanical/Hall/opening flows. */
  readonly volumeFlowTotals: {
    readonly leakageEnteringM3PerH: number;
    readonly leakageLeavingM3PerH: number;
    readonly inletEnteringM3PerH: number;
    readonly inletLeavingM3PerH: number;
  };
  /** Mechanical masses used in Eq167, positive supplied and negative extracted kg/s. */
  readonly supplyMassFlow: number;
  readonly extractMassFlow: number;
  /** Raw Eq168/170 local balance at pibPa, kg/s; with no Hall this is solely pressure residual evidence. */
  readonly hallMassFlow: number;
}

export interface ZoneAirflowResult {
  readonly zoneId: string;
  readonly hour: number;
  readonly hall: 'fictitious' | 'none' | 'real';
  readonly hallGroupId?: string;
  /** Literal Eqs135–137 coordinate, retaining z+h_plancher in every component. */
  readonly pibPa: number;
  /** Unmodified numerical Eq167 residual, kg/s; no physical flow is clamped. */
  readonly massBalanceResidual: number;
  readonly groups: readonly ZoneGroupAirflow[];
  /**
   * Exact source identity: Eq167 is Nf(P)=0, hence each Eq168 Hall transfer is0.
   * All fields above remain the unmodified floating-point pressure evaluation.
   */
  readonly analyticalNoExchange?: 'IDENTICAL_TWO_GROUP_FLOW_FUNCTIONS' | 'IDENTICAL_N_GROUP_FLOW_FUNCTIONS';
  /** Numerical-resolution approximation, distinct from exact analytical zero. */
  readonly numericalResolution?: NumericalHallResolution;
}

export interface NumericalHallResolution {
  readonly kind: 'NUMERICALLY_UNRESOLVED';
  readonly zoneBalanceErrorBound: number;
  readonly rootCorrectionBound: number;
  readonly groups: readonly {
    readonly groupId: string;
    readonly localBalanceErrorBound: number;
    readonly hallUncertaintyBound: number;
    readonly omittedMassFlowUpperBound: number;
  }[];
}

type FixedInletPressureLaw = NonNullable<PassiveInletFlow['fixedPressureLaw']>;
type RegulatingInletPressureLaw = NonNullable<PassiveInletFlow['pressureRegulatingLaw']>;

function regulatingInletFlow(law: RegulatingInletPressureLaw, delta: number, quantity: 'volume' | 'mass'): number {
  const lowCoefficient = quantity === 'volume' ? law.lowVolumeCoefficient : law.lowMassCoefficient;
  const highCoefficient = quantity === 'volume' ? law.highVolumeCoefficient : law.highMassCoefficient;
  const reverseCoefficient = quantity === 'volume' ? law.reverseVolumeCoefficient : law.reverseMassCoefficient;
  if (delta < 0) return -reverseCoefficient * Math.sqrt(-delta);
  if (delta <= law.lowerThresholdPa) return lowCoefficient * Math.sqrt(delta);
  if (delta > law.upperThresholdPa) return highCoefficient * Math.sqrt(delta);
  const low = lowCoefficient * Math.sqrt(law.lowerThresholdPa);
  const high = highCoefficient * Math.sqrt(law.upperThresholdPa);
  return interpolateExteriorInletEndpoints(low, high, law.lowerThresholdPa, law.upperThresholdPa, delta);
}

function regulatingInletHasStructuralZero(law: RegulatingInletPressureLaw, delta: number): boolean {
  if (delta === 0) return true;
  if (delta < 0) return law.reverseFlowFactor === 0 || law.lowPressureModuleIsZero;
  return delta <= law.lowerThresholdPa ? law.lowPressureModuleIsZero : law.highPressureModuleIsZero;
}

/** Keep structural zeros distinct from lost positive coefficients/endpoints. */
function validRegulatingInletCoefficients(law: Omit<RegulatingInletPressureLaw, 'kind' | 'neutralPressurePa'>): boolean {
  if (typeof law.lowPressureModuleIsZero !== 'boolean' || typeof law.highPressureModuleIsZero !== 'boolean' ||
      ![law.lowerThresholdPa, law.upperThresholdPa, law.lowVolumeCoefficient,
        law.highVolumeCoefficient, law.reverseVolumeCoefficient, law.lowMassCoefficient, law.highMassCoefficient,
        law.reverseMassCoefficient, law.reverseFlowFactor].every(Number.isFinite) ||
      law.lowerThresholdPa < 0 || law.upperThresholdPa <= law.lowerThresholdPa ||
      law.reverseFlowFactor < 0 || law.reverseFlowFactor > 1 ||
      law.reverseVolumeCoefficient !== law.reverseFlowFactor * law.lowVolumeCoefficient ||
      (law.lowPressureModuleIsZero ? law.lowVolumeCoefficient !== 0 || law.lowMassCoefficient !== 0 ||
        law.reverseVolumeCoefficient !== 0 || law.reverseMassCoefficient !== 0 :
        law.lowVolumeCoefficient <= 0 || law.lowMassCoefficient <= 0) ||
      (law.reverseFlowFactor === 0 || law.lowPressureModuleIsZero ? law.reverseMassCoefficient !== 0 :
        law.reverseVolumeCoefficient <= 0 || law.reverseMassCoefficient <= 0) ||
      (law.highPressureModuleIsZero ? (!law.lowPressureModuleIsZero && law.lowerThresholdPa !== 0) ||
        law.highVolumeCoefficient !== 0 || law.highMassCoefficient !== 0 :
        law.highVolumeCoefficient <= 0 || law.highMassCoefficient <= 0)) return false;
  for (const [lowCoefficient, highCoefficient] of [
    [law.lowVolumeCoefficient, law.highVolumeCoefficient], [law.lowMassCoefficient, law.highMassCoefficient],
  ]) {
    const low = lowCoefficient * Math.sqrt(law.lowerThresholdPa);
    const high = highCoefficient * Math.sqrt(law.upperThresholdPa);
    if (!Number.isFinite(low) || !Number.isFinite(high) || high < low ||
        (law.lowerThresholdPa > 0 && !law.lowPressureModuleIsZero && low === 0) ||
        (!law.highPressureModuleIsZero && high === 0)) return false;
  }
  return true;
}

function sameRegulatingInletPressureLaw(left: RegulatingInletPressureLaw, right: RegulatingInletPressureLaw): boolean {
  return left.kind === right.kind && left.neutralPressurePa === right.neutralPressurePa &&
    left.lowerThresholdPa === right.lowerThresholdPa && left.upperThresholdPa === right.upperThresholdPa &&
    left.lowVolumeCoefficient === right.lowVolumeCoefficient && left.highVolumeCoefficient === right.highVolumeCoefficient &&
    left.reverseVolumeCoefficient === right.reverseVolumeCoefficient && left.lowMassCoefficient === right.lowMassCoefficient &&
    left.highMassCoefficient === right.highMassCoefficient && left.reverseMassCoefficient === right.reverseMassCoefficient &&
    left.reverseFlowFactor === right.reverseFlowFactor && left.lowPressureModuleIsZero === right.lowPressureModuleIsZero &&
    left.highPressureModuleIsZero === right.highPressureModuleIsZero;
}

function sameInletPressureLaw(
  left: Pick<PassiveInletFlow, 'fixedPressureLaw' | 'pressureRegulatingLaw'>,
  right: Pick<PassiveInletFlow, 'fixedPressureLaw' | 'pressureRegulatingLaw'>
): boolean {
  if (left.pressureRegulatingLaw !== undefined || right.pressureRegulatingLaw !== undefined) {
    return left.fixedPressureLaw === undefined && right.fixedPressureLaw === undefined &&
      left.pressureRegulatingLaw !== undefined && right.pressureRegulatingLaw !== undefined &&
      sameRegulatingInletPressureLaw(left.pressureRegulatingLaw, right.pressureRegulatingLaw);
  }
  return left.fixedPressureLaw !== undefined && right.fixedPressureLaw !== undefined &&
    sameFixedInletPressureLaw(left.fixedPressureLaw, right.fixedPressureLaw);
}

function matchesEvaluatedRegulatingInlet(inlet: PassiveInletFlow, pibPa: number): boolean {
  const law = inlet.pressureRegulatingLaw;
  if (law === undefined || law.kind !== 'pressure-regulating-exterior' || inlet.fixedPressureLaw !== undefined ||
      !validRegulatingInletCoefficients(law) ||
      ![law.neutralPressurePa, inlet.deltaPressurePa, inlet.volumeFlow, inlet.massFlow].every(Number.isFinite) ||
      inlet.deltaPressurePa !== law.neutralPressurePa - pibPa) return false;
  const structuralZero = regulatingInletHasStructuralZero(law, inlet.deltaPressurePa);
  if (inlet.deltaPressurePa !== 0 && !structuralZero && (inlet.volumeFlow === 0 || inlet.massFlow === 0)) return false;
  return inlet.volumeFlow === regulatingInletFlow(law, inlet.deltaPressurePa, 'volume') * 3600 &&
    inlet.massFlow === regulatingInletFlow(law, inlet.deltaPressurePa, 'mass');
}

function matchesEvaluatedInlet(inlet: PassiveInletFlow, pibPa: number): boolean {
  return inlet.pressureRegulatingLaw === undefined ? matchesEvaluatedFixedInlet(inlet, pibPa)
    : matchesEvaluatedRegulatingInlet(inlet, pibPa);
}

function sameFixedInletPressureLaw(left: FixedInletPressureLaw, right: FixedInletPressureLaw): boolean {
  return left.kind === right.kind && left.neutralPressurePa === right.neutralPressurePa &&
    left.forwardVolumeCoefficient === right.forwardVolumeCoefficient &&
    left.reverseVolumeCoefficient === right.reverseVolumeCoefficient &&
    left.forwardMassCoefficient === right.forwardMassCoefficient &&
    left.reverseMassCoefficient === right.reverseMassCoefficient && left.reverseFlowFactor === right.reverseFlowFactor;
}

/** The stored coefficients are the actual grouped fixed-law operands, not inferred densities. */
function matchesEvaluatedFixedInlet(inlet: PassiveInletFlow, pibPa: number): boolean {
  const law = inlet.fixedPressureLaw;
  if (law === undefined || inlet.pressureRegulatingLaw !== undefined || law.kind !== 'fixed-exterior' ||
      ![law.neutralPressurePa, law.forwardVolumeCoefficient, law.reverseVolumeCoefficient,
        law.forwardMassCoefficient, law.reverseMassCoefficient, law.reverseFlowFactor,
        inlet.deltaPressurePa, inlet.volumeFlow, inlet.massFlow].every(Number.isFinite) ||
      law.forwardVolumeCoefficient <= 0 || law.forwardMassCoefficient <= 0 ||
      law.reverseVolumeCoefficient < 0 || law.reverseMassCoefficient < 0 ||
      law.reverseFlowFactor < 0 || law.reverseFlowFactor > 1 ||
      law.reverseVolumeCoefficient !== law.reverseFlowFactor * law.forwardVolumeCoefficient ||
      (law.reverseFlowFactor === 0
        ? law.reverseMassCoefficient !== 0 : law.reverseVolumeCoefficient === 0 || law.reverseMassCoefficient === 0) ||
      inlet.deltaPressurePa !== law.neutralPressurePa - pibPa) return false;
  const delta = inlet.deltaPressurePa;
  const root = Math.sqrt(Math.abs(delta));
  const volumeFlow = (delta >= 0 ? law.forwardVolumeCoefficient * root : -law.reverseVolumeCoefficient * root) * 3600;
  const massFlow = delta >= 0 ? law.forwardMassCoefficient * root : -law.reverseMassCoefficient * root;
  return inlet.volumeFlow === volumeFlow && inlet.massFlow === massFlow;
}

/**
 * REQ-023: §5.6.3.5 prescribes a numerical root, without a precision.
 * 🔧 This bounded approximation concerns the stored prepared operands.
 * Away from a defect's pressure cusp, one subtraction has error <=4eps D;
 * x^(2/3) has relative condition <=1. The eight-eps pow/product allowance
 * and 16x margin follow infiltration-calculator's V8 few-ulp arithmetic premise,
 * also applied to Math.sqrt for fixed inlet evaluation.
 * Fixed inlet limbs use their stored donor-density coefficients. Across their
 * square-root cusp, |m(d)-m(d')| <= (a+ + a-)sqrt(|d-d'|), including r=0.
 * For regulating inlets, rounded endpoint anchors L/H define the proof-only
 * continuous monotone comparison law: L sqrt(d/P1), the L/H chord, then
 * H sqrt(d/P2), with the unchanged reverse limb. P1=0 has no low interval.
 * H>=L preserves a rounded plateau; the raw sqrt/chord evaluation is unchanged.
 * Its discrepancy from that comparison law, endpoint/interpolation arithmetic,
 * and pressure variation across both thresholds are bounded separately below.
 * No density is inferred; unsupported underflow/nonfinite arithmetic and defect
 * density switches remain uncertified. This is not proof of physical zero flow.
 */
export function assessNumericalHallResolution(flow: ZoneAirflowResult): NumericalHallResolution | undefined {
  if (flow.analyticalNoExchange !== undefined || flow.hall !== 'fictitious' || flow.groups.length < 2 ||
      new Set(flow.groups.map(group => group.groupId)).size !== flow.groups.length || !Number.isFinite(flow.pibPa) ||
      !Number.isFinite(flow.massBalanceResidual)) return undefined;
  // Every resolved pair transports, even when smaller than this error budget.
  if (flow.groups.some(group => group.hallMassFlow < 0) && flow.groups.some(group => group.hallMassFlow > 0)) return undefined;
  const eps = Number.EPSILON, minimumNormal = 2 ** -1022;
  const gamma = (operations: number) => operations * eps / (1 - operations * eps);
  const outward = (value: number) => value * (1 + eps);
  const addBound = (sum: number, bound: number) => outward(sum + bound);
  const productError = gamma(8);
  const localErrors: number[] = [];
  if (!flow.groups.some(group => group.components.some(component => component.coefficient > 0))) return undefined;
  for (const group of flow.groups) {
    if (![group.supplyMassFlow, group.extractMassFlow, group.hallMassFlow].every(Number.isFinite)) return undefined;
    const terms = [...group.components.map(component => component.massFlow), ...group.passiveInlets.map(inlet => inlet.massFlow),
      group.supplyMassFlow, group.extractMassFlow];
    if (terms.some(term => !Number.isFinite(term) || (term !== 0 && Math.abs(term) < minimumNormal))) return undefined;
    const defectMass = group.components.reduce((sum, component) => sum + component.massFlow, 0);
    const rawHall = group.passiveInlets.length === 0 ? -(defectMass + group.supplyMassFlow + group.extractMassFlow)
      : -(defectMass + group.passiveInlets.reduce((sum, inlet) => sum + inlet.massFlow, 0) +
        group.supplyMassFlow + group.extractMassFlow);
    if (rawHall !== group.hallMassFlow) throw new Error('Numerical Hall resolution must retain actual Eq168 accounting.');
    let componentError = 0;
    for (const component of group.components) {
      if (![component.coefficient, component.deltaPressurePa, component.volumeFlow].every(Number.isFinite) || component.coefficient < 0) return undefined;
      if (component.coefficient === 0) {
        if (component.massFlow !== 0 || component.volumeFlow !== 0) return undefined;
        continue;
      }
      const delta = Math.abs(component.deltaPressurePa);
      // |neutral|+|p| <= 2(|p|+|reported delta|), including subtraction rounding.
      const pressureError = 4 * eps * 2 * (Math.abs(flow.pibPa) + delta);
      if (delta < minimumNormal || delta <= pressureError || Math.abs(component.volumeFlow) < minimumNormal ||
          component.massFlow === 0 || Math.sign(component.massFlow) !== Math.sign(component.volumeFlow) ||
          Math.sign(component.volumeFlow) !== Math.sign(component.deltaPressurePa)) return undefined;
      componentError = addBound(componentError,
        outward((pressureError / delta + productError) / (1 - productError) * Math.abs(component.massFlow)));
    }
    for (const inlet of group.passiveInlets) {
      if (inlet.pressureRegulatingLaw !== undefined) {
        if (!matchesEvaluatedRegulatingInlet(inlet, flow.pibPa)) return undefined;
        const law = inlet.pressureRegulatingLaw;
        // Both authored modules zero define an exact zero law at every
        // pressure. Keep its record/identity without a fictitious 0/0 budget.
        if (law.lowPressureModuleIsZero && law.highPressureModuleIsZero) continue;
        const coefficients = [law.lowVolumeCoefficient, law.highVolumeCoefficient, law.reverseVolumeCoefficient,
          law.lowMassCoefficient, law.highMassCoefficient, law.reverseMassCoefficient];
        const span = law.upperThresholdPa - law.lowerThresholdPa;
        if (coefficients.some(coefficient => coefficient !== 0 && coefficient < minimumNormal) ||
            (law.lowerThresholdPa !== 0 && law.lowerThresholdPa < minimumNormal) || span < minimumNormal) return undefined;
        const delta = Math.abs(inlet.deltaPressurePa);
        const structuralZero = regulatingInletHasStructuralZero(law, inlet.deltaPressurePa);
        if ((delta !== 0 && delta < minimumNormal) || (delta !== 0 && !structuralZero &&
            (Math.abs(inlet.volumeFlow) < minimumNormal || Math.abs(inlet.massFlow) < minimumNormal))) return undefined;
        // These deterministic anchors are exact operands of the comparison
        // law, not a correction to any reported mass or volume flow.
        const low = law.lowMassCoefficient * Math.sqrt(law.lowerThresholdPa);
        const high = law.highMassCoefficient * Math.sqrt(law.upperThresholdPa);
        const difference = high - low;
        const lowVolume = law.lowVolumeCoefficient * Math.sqrt(law.lowerThresholdPa);
        const highVolume = law.highVolumeCoefficient * Math.sqrt(law.upperThresholdPa);
        if ([low, high, difference, lowVolume, highVolume].some(value => value !== 0 && value < minimumNormal)) return undefined;
        const pressureMagnitude = addBound(Math.abs(law.neutralPressurePa), Math.abs(flow.pibPa));
        const pressureError = outward(4 * eps * pressureMagnitude);
        if (!Number.isFinite(pressureError) || (pressureMagnitude !== 0 && pressureError < minimumNormal)) return undefined;

        // Endpoint normalization and active sqrt/product evaluation each have
        // the existing gamma8 few-ulp allowance. gamma16/(1-gamma16) covers
        // both; middle evaluation also needs an absolute endpoint/chord bound.
        const regulatingError = gamma(16);
        const inMiddle = inlet.deltaPressurePa > law.lowerThresholdPa && inlet.deltaPressurePa <= law.upperThresholdPa;
        if (inMiddle) {
          const numerator = inlet.deltaPressurePa - law.lowerThresholdPa;
          const fraction = numerator / span;
          const product = fraction * difference;
          if (![numerator, fraction, product].every(Number.isFinite) || numerator < minimumNormal || fraction < minimumNormal ||
              (difference !== 0 && product < minimumNormal)) return undefined;
        }
        const evaluationMagnitude = inMiddle ? addBound(addBound(low, high), Math.abs(inlet.massFlow)) : Math.abs(inlet.massFlow);
        const evaluationError = outward(regulatingError / (1 - regulatingError) * evaluationMagnitude);
        if (evaluationMagnitude !== 0 && evaluationError < minimumNormal) return undefined;

        const normalizedLow = law.lowerThresholdPa === 0 ? 0 : outward((1 + productError) * law.lowMassCoefficient);
        const normalizedHigh = outward((1 + productError) * law.highMassCoefficient);
        const coefficientSum = addBound(addBound(law.reverseMassCoefficient, normalizedLow), normalizedHigh);
        const rootError = outward(coefficientSum * outward(Math.sqrt(pressureError)));
        // Four rounding operations cover the endpoint difference, knot span,
        // division and outward evaluation of the exact nonnegative chord slope.
        const slopeError = gamma(4);
        const slope = difference === 0 ? 0 : outward(difference / span / (1 - slopeError));
        const linearError = outward(slope * pressureError);
        if (![coefficientSum, rootError, slope, linearError, evaluationError].every(Number.isFinite) ||
            (pressureError !== 0 && coefficientSum !== 0 && rootError < minimumNormal) ||
            (difference !== 0 && slope < minimumNormal) ||
            (slope !== 0 && pressureError !== 0 && linearError < minimumNormal)) return undefined;
        // Globally |Δf| <= (a_reverse+a_low+a_high)sqrt(E)+middleSlope*E,
        // including zero, either knot, r=0 and the source M′=0/P1=0 branch.
        const inletError = addBound(addBound(rootError, linearError), evaluationError);
        if (!Number.isFinite(inletError) || (inletError !== 0 && inletError < minimumNormal)) return undefined;
        componentError = addBound(componentError, inletError);
        continue;
      }
      if (!matchesEvaluatedFixedInlet(inlet, flow.pibPa)) return undefined;
      const law = inlet.fixedPressureLaw!;
      const coefficients = [law.forwardVolumeCoefficient, law.forwardMassCoefficient,
        law.reverseVolumeCoefficient, law.reverseMassCoefficient];
      if (coefficients.some(coefficient => coefficient !== 0 && coefficient < minimumNormal)) return undefined;
      const delta = Math.abs(inlet.deltaPressurePa);
      const structuralZero = inlet.deltaPressurePa < 0 && law.reverseFlowFactor === 0;
      if ((delta !== 0 && delta < minimumNormal) || (delta !== 0 && !structuralZero &&
          (Math.abs(inlet.volumeFlow) < minimumNormal || Math.abs(inlet.massFlow) < minimumNormal))) return undefined;
      const pressureMagnitude = addBound(Math.abs(law.neutralPressurePa), Math.abs(flow.pibPa));
      const pressureError = outward(4 * eps * pressureMagnitude);
      if (!Number.isFinite(pressureError) || (pressureMagnitude !== 0 && pressureError < minimumNormal)) return undefined;
      let inletError: number;
      if (delta > pressureError) {
        // For either stable limb, sqrt has relative pressure condition <=1.
        inletError = outward((outward(pressureError / delta) + productError) /
          (1 - productError) * Math.abs(inlet.massFlow));
      } else {
        // The absolute Holder bound remains finite at zero and across the
        // outdoor/own-moist-density switch; structural r=0 needs no fake mass.
        const coefficientSum = addBound(law.forwardMassCoefficient, law.reverseMassCoefficient);
        const pressureFlowError = outward(coefficientSum * outward(Math.sqrt(pressureError)));
        const evaluationError = outward(outward(productError / (1 - productError)) * Math.abs(inlet.massFlow));
        if (pressureError !== 0 && pressureFlowError < minimumNormal) return undefined;
        inletError = addBound(pressureFlowError, evaluationError);
      }
      if (!Number.isFinite(inletError) || (inletError !== 0 && inletError < minimumNormal)) return undefined;
      componentError = addBound(componentError, inletError);
    }
    // This also covers the two separate envelope reductions and the three
    // additions joining defect, inlet, supply and extract totals.
    const additionError = gamma(terms.length + 1);
    const sumMagnitude = terms.reduce((sum, term) => addBound(sum, Math.abs(term)), 0);
    const error = outward(16 * addBound(componentError, outward(additionError / (1 - additionError) * sumMagnitude)));
    if (!Number.isFinite(error) || error < 0) return undefined;
    localErrors.push(error);
  }
  const rawResidual = -flow.groups.reduce((sum, group) => sum + group.hallMassFlow, 0);
  if (rawResidual !== flow.massBalanceResidual) throw new Error('Numerical Hall resolution must retain actual Eq167 accounting.');
  const outerError = gamma(flow.groups.length);
  const zoneBalanceErrorBound = addBound(localErrors.reduce(addBound, 0),
    outward(outerError / (1 - outerError) * flow.groups.reduce((sum, group) => addBound(sum, Math.abs(group.hallMassFlow)), 0)));
  if (!Number.isFinite(zoneBalanceErrorBound) || Math.abs(rawResidual) > zoneBalanceErrorBound) return undefined;
  // All exact local balances are monotone in the same direction. Moving p to
  // the exact zone root changes any local balance by <=|F(p)|, without a slope.
  const rootCorrectionBound = outward(Math.abs(rawResidual) + zoneBalanceErrorBound);
  const groups = flow.groups.map((group, index) => {
    const hallUncertaintyBound = outward(localErrors[index] + rootCorrectionBound);
    return { groupId: group.groupId, localBalanceErrorBound: localErrors[index], hallUncertaintyBound,
      omittedMassFlowUpperBound: outward(Math.abs(group.hallMassFlow) + hallUncertaintyBound) };
  });
  if (groups.some((group, index) => !Number.isFinite(group.omittedMassFlowUpperBound) ||
      Math.abs(flow.groups[index].hallMassFlow) > group.hallUncertaintyBound)) return undefined;
  return { kind: 'NUMERICALLY_UNRESOLVED', zoneBalanceErrorBound, rootCorrectionBound, groups };
}

/** Recompute the bounded approximation from unmodified evaluated records. */
export function hasNumericalHallResolution(flow: ZoneAirflowResult): boolean {
  const declared = flow.numericalResolution;
  if (declared === undefined) return false;
  const expected = assessNumericalHallResolution(flow);
  if (expected === undefined || declared.kind !== expected.kind ||
      declared.zoneBalanceErrorBound !== expected.zoneBalanceErrorBound || declared.rootCorrectionBound !== expected.rootCorrectionBound ||
      !Array.isArray(declared.groups) || declared.groups.length !== expected.groups.length ||
      declared.groups.some((group, index) => {
        const actual = expected.groups[index];
        return group.groupId !== actual.groupId || group.localBalanceErrorBound !== actual.localBalanceErrorBound ||
          group.hallUncertaintyBound !== actual.hallUncertaintyBound || group.omittedMassFlowUpperBound !== actual.omittedMassFlowUpperBound;
      })) throw new Error('Numerical Hall resolution does not match actual no-pair records and their machine-derived error budget.');
  return true;
}

/** Consume the exact-function classification without erasing its raw numerical evidence. */
export function hasAnalyticalNoExchange(flow: ZoneAirflowResult): boolean {
  if (flow.analyticalNoExchange === undefined) return false;
  const first = flow.groups[0];
  const matchingCount = flow.groups.length === 2
    ? flow.analyticalNoExchange === 'IDENTICAL_TWO_GROUP_FLOW_FUNCTIONS'
    : flow.groups.length > 2 && flow.analyticalNoExchange === 'IDENTICAL_N_GROUP_FLOW_FUNCTIONS';
  if (!matchingCount || flow.hall !== 'fictitious' || !first ||
      new Set(flow.groups.map(group => group.groupId)).size !== flow.groups.length ||
      flow.groups.some(group => group.supplyMassFlow !== first.supplyMassFlow || group.extractMassFlow !== first.extractMassFlow ||
        group.hallMassFlow !== first.hallMassFlow || group.components.length !== first.components.length ||
        group.passiveInlets.length !== first.passiveInlets.length ||
        !group.passiveInlets.every((inlet, index) => {
          const other = first.passiveInlets[index];
          return matchesEvaluatedInlet(inlet, flow.pibPa) && matchesEvaluatedInlet(other, flow.pibPa) &&
            sameInletPressureLaw(inlet, other) &&
            inlet.id === other.id && inlet.heightM === other.heightM && inlet.pressureCoefficient === other.pressureCoefficient &&
            inlet.deltaPressurePa === other.deltaPressurePa && inlet.volumeFlow === other.volumeFlow && inlet.massFlow === other.massFlow;
        }) ||
        !group.components.every((component, index) => {
          const other = first.components[index];
          return component.id === other.id && component.heightM === other.heightM &&
            component.pressureCoefficient === other.pressureCoefficient && component.coefficient === other.coefficient &&
            component.deltaPressurePa === other.deltaPressurePa && component.volumeFlow === other.volumeFlow &&
            component.massFlow === other.massFlow;
        }))) {
    throw new Error('Analytical no-exchange requires matching complete evaluated group flow records and their actual group count.');
  }
  for (const group of flow.groups) {
    const defectMass = group.components.reduce((sum, component) => sum + component.massFlow, 0);
    const rawHall = group.passiveInlets.length === 0 ? -(defectMass + group.supplyMassFlow + group.extractMassFlow)
      : -(defectMass + group.passiveInlets.reduce((sum, inlet) => sum + inlet.massFlow, 0) +
        group.supplyMassFlow + group.extractMassFlow);
    if (!Number.isFinite(rawHall) || rawHall !== group.hallMassFlow) {
      throw new Error('Analytical no-exchange must retain the actual evaluated Eq168 group residuals.');
    }
  }
  const rawResidual = -flow.groups.reduce((sum, group) => sum + group.hallMassFlow, 0);
  if (!Number.isFinite(rawResidual) || rawResidual !== flow.massBalanceResidual) {
    throw new Error('Analytical no-exchange must retain the actual evaluated Eq167 zone residual.');
  }
  return true;
}

/** Reject forged/malformed states as well as missing humidity at this public boundary. */
export function requireZoneMoistAir<Role extends HumidityAwareAirRole>(
  air: HumidityAwareAirState<Role>, role: Role
): void {
  const equation = { external: '131', internal: '132', supply: '133' }[role];
  if (!air || air.role !== role || air.sourceEquation !== equation ||
      !isZoneAirDensityConvention(air.densityConvention)) {
    throw new Error(`Zone airflow requires an Eq.${equation} ${role} moist-air state.`);
  }
  if (![air.temperature, air.humidityRatio, air.density].every(Number.isFinite)) {
    throw new Error(`Zone airflow ${role} temperature, humidity and density must be explicitly finite.`);
  }
  const temperature = celsius(getRawValue(air.temperature)), rule = densityRuleOf(air);
  let checked: HumidityAwareAirState<HumidityAwareAirRole>;
  if (air.humidityRatioProvenance === CONVENTIONAL_SITE_WE_PROVENANCE && role !== 'internal') {
    const humidity = conventionalSiteWe(getRawValue(air.humidityRatio), 'zone airflow');
    checked = role === 'external'
      ? createConventionalExternalAirState(temperature, humidity, rule)
      : createConventionalSupplyAirState(temperature, humidity, rule);
  } else if (air.humidityRatioProvenance === BBIO_CALCULATED_WATER_PROVENANCE && role === 'internal') {
    checked = createBbioInternalAirState(temperature, bbioCalculatedWater(getRawValue(air.humidityRatio)), rule);
  } else {
    if (air.humidityRatioProvenance !== 'generic-nonnegative-kg-per-kg') {
      throw new Error(`Unsupported ${role} humidity provenance for zone airflow.`);
    }
    const humidity = kilogramsPerKilogram(getRawValue(air.humidityRatio));
    checked = role === 'external' ? createExternalAirState(temperature, humidity, rule)
      : role === 'internal' ? createInternalAirState(temperature, humidity, rule)
        : createSupplyAirState(temperature, humidity, rule);
  }
  if (getRawValue(air.density) !== getRawValue(checked.density)) {
    throw new Error(`Zone airflow Eq.${equation} density disagrees with its temperature/humidity.`);
  }
}

/** @source ✅ Annexe III §5.6.2 nomenclature, Eqs136/137. */
const GRAVITY = 9.81;
/** 🔧 Single-group stopping tolerance. Section 5.6.3.5 specifies no numerical precision. */
const SINGLE_GROUP_PRESSURE_PRECISION_PA = 1e-9;
/** Far above the rounding of the balance, and a few bisections above the precision. */
const ROOT_MARGIN_PA = 1e-8;
/**
 * Sign of an exact sum of stored operands, only for Bbio inlet-only
 * uniqueness. Magnitude-ordered error-free additions retain
 * hi+lo exactly in binary64 (including gradual underflow); the last nonzero
 * nonoverlapping partial gives the sign. Overflow refuses. Math.abs only
 * orders magnitudes; it never changes a physical signed term. No epsilon or
 * replacement mass enters the pressure balance or returned flow records.
 */
function inletOnlyStoredSumSign(terms: readonly number[]): -1 | 0 | 1 {
  const partials: number[] = [];
  for (const term of terms) {
    if (!Number.isFinite(term)) throw new Error('Bbio inlet-only exact stored sum requires finite operands.');
    let high = term, count = 0;
    for (let partial of partials) {
      if (Math.abs(high) < Math.abs(partial)) [high, partial] = [partial, high];
      const sum = high + partial;
      if (!Number.isFinite(sum)) throw new Error('Bbio inlet-only exact stored sum is not finitely representable.');
      const low = partial - (sum - high);
      if (low !== 0) partials[count++] = low;
      high = sum;
    }
    partials.length = count;
    if (high !== 0) partials.push(high);
  }
  if (partials.length === 0) return 0;
  return partials[partials.length - 1] < 0 ? -1 : 1;
}

function inletOnlyMechanicalSign(groups: readonly Pick<ZoneGroupAirflow, 'supplyMassFlow' | 'extractMassFlow'>[]): -1 | 0 | 1 {
  return inletOnlyStoredSumSign(groups.flatMap(group => [group.supplyMassFlow, group.extractMassFlow]));
}

/** A certified nonzero zero-tail sign must survive actual Eq168/167 accounting. */
function requireInletOnlyZeroTailRawSign(mechanicalTerms: readonly number[], sign: -1 | 0 | 1): void {
  let rawHall = 0;
  for (let index = 0; index < mechanicalTerms.length; index += 2) {
    rawHall += -(mechanicalTerms[index] + mechanicalTerms[index + 1]);
  }
  const rawSign = rawHall === 0 ? 0 : rawHall > 0 ? -1 : 1;
  if (!Number.isFinite(rawHall) || rawSign !== sign) {
    throw new Error('Bbio inlet-only zero-tail balance is numerically unresolved in actual Eq.167 accounting.');
  }
}

/**
 * REQ-023/061: Figure21/Eqs141–146 and167 permit zero leakage. The sum of
 * continuous nonincreasing quarter laws has a nonunique root only where all
 * quarters are flat on one common positive-width interval. Their actual neutral
 * pressures matter: individual middle plateaus need not overlap. A shared
 * endpoint alone is not a nonunique interval.
 *
 * Use the endpoint comparison only for this numerical proof. A middle rise
 * within the 16× rounding allowance at the endpoints is unresolved, so the
 * bound includes the entire variation. Every common interval must exclude
 * zero. This withholds near-plateau cases instead of promoting rounded L==H
 * into an exact source reading or choosing a pressure on a numerical plateau.
 * Structural zero tails instead use the exact stored mechanical-mass sign.
 * Actual subtraction cells are carried independently: a source point or gap
 * can still produce a broad raw-coordinate band. A possible zero on more than
 * one canonical pressure in that band refuses. This is a local representation
 * control, not a true-root pressure-accuracy or Hall-transport certificate.
 */
function requireUniqueRegulatingInletOnlyRoot(
  laws: readonly RegulatingInletPressureLaw[], mechanicalTerms: readonly number[]
): void {
  if (laws.length === 0) throw new Error('Bbio inlet-only Eq.167 requires an actual prepared regulating inlet law.');
  const mechanicalSign = inletOnlyStoredSumSign(mechanicalTerms);
  const forward = laws.some(law => law.highMassCoefficient > 0);
  const reverse = laws.some(law => law.reverseMassCoefficient > 0);
  if ((!forward && mechanicalSign < 0) || (!reverse && mechanicalSign > 0)) {
    throw new Error('Bbio inlet-only Eq.167 has no pressure root: the actual regulating tails cannot balance net mechanical flow.');
  }
  if ((!forward || !reverse) && mechanicalSign === 0) {
    throw new Error('Bbio inlet-only Eq.167 pressure is nonunique: regulating inlets have a zero-balance tail plateau.');
  }
  type Limit = { neutral: number; threshold: number };
  type Flat = { lower: Limit | undefined; upper: Limit | undefined; rawLower: bigint; rawUpper: bigint;
    terms: number[]; variation: number };
  // Compare exact n-P endpoints without rounding their subtraction, so a narrow
  // overlap or a single shared endpoint cannot become a different root domain.
  const compare = (left: Limit, right: Limit) => inletOnlyStoredSumSign([
    left.neutral, -left.threshold, -right.neutral, right.threshold,
  ]);
  const eps = Number.EPSILON, minimumNormal = 2 ** -1022;
  const gamma = (operations: number) => operations * eps / (1 - operations * eps);
  // Signed magnitude-bit ranks order every finite binary64 pressure, with both
  // signed zeros represented by rank0. No nonfinite P is decoded. Each search
  // halves an integer range shorter than2^64, so at most64 iterations suffice.
  const maximumRank = 0x7fefffffffffffffn, signBit = 0x8000000000000000n;
  const pressureBits = new DataView(new ArrayBuffer(8));
  const pressureAt = (rank: bigint): number => {
    pressureBits.setBigUint64(0, rank < 0n ? signBit | -rank : rank);
    return pressureBits.getFloat64(0);
  };
  const rawCell = (neutral: number, minimumDelta: number, maximumDelta: number): { rawLower: bigint; rawUpper: bigint } => {
    // fl(n-P) is monotone on finite-P ranks. Inclusive native comparisons
    // preserve threshold ties. Search may see an overflowed subtraction, but
    // the two finite delta limits exclude it from the resulting cell.
    let low = -maximumRank, high = maximumRank;
    while (low < high) {
      const middle = low + (high - low) / 2n;
      if (neutral - pressureAt(middle) <= maximumDelta) high = middle;
      else low = middle + 1n;
    }
    const rawLower = low;
    low = -maximumRank; high = maximumRank;
    while (low < high) {
      const middle = low + (high - low + 1n) / 2n;
      if (neutral - pressureAt(middle) >= minimumDelta) low = middle;
      else high = middle - 1n;
    }
    const rawUpper = low;
    const lowerDelta = neutral - pressureAt(rawLower), upperDelta = neutral - pressureAt(rawUpper);
    if (rawLower > rawUpper || !Number.isFinite(lowerDelta) || !Number.isFinite(upperDelta) ||
        lowerDelta < minimumDelta || lowerDelta > maximumDelta || upperDelta < minimumDelta || upperDelta > maximumDelta) {
      return { rawLower: maximumRank, rawUpper: -maximumRank }; // Empty, never a physical no-root classification.
    }
    return { rawLower, rawUpper };
  };
  let common: Flat[] = [{ lower: undefined, upper: undefined, rawLower: -maximumRank, rawUpper: maximumRank,
    terms: [...mechanicalTerms], variation: 0 }];
  for (const law of laws) {
    const limit = (threshold: number): Limit => ({ neutral: law.neutralPressurePa, threshold });
    const flats: Flat[] = [];
    if (law.highMassCoefficient === 0) {
      // With M′=0, either M=0 or P1=0. Only the reverse limb can be active.
      flats.push({ lower: undefined, upper: law.reverseMassCoefficient === 0 ? undefined : limit(0), terms: [0], variation: 0,
        ...rawCell(law.neutralPressurePa, law.reverseMassCoefficient === 0 ? -Number.MAX_VALUE : 0, Number.MAX_VALUE) });
    } else {
      if (law.reverseMassCoefficient === 0) {
        const threshold = law.lowPressureModuleIsZero ? law.lowerThresholdPa : 0;
        flats.push({ lower: limit(threshold), upper: undefined, terms: [0], variation: 0,
          ...rawCell(law.neutralPressurePa, -Number.MAX_VALUE, threshold) });
      }
      const low = law.lowMassCoefficient * Math.sqrt(law.lowerThresholdPa);
      const high = law.highMassCoefficient * Math.sqrt(law.upperThresholdPa);
      const allowance = 16 * gamma(8) * (low + high);
      if (!Number.isFinite(allowance) || (high > 0 && allowance < minimumNormal)) {
        throw new Error('Bbio inlet-only regulating plateau error bound is not finitely representable.');
      }
      if (high - low <= allowance) {
        flats.push({ lower: limit(law.upperThresholdPa), upper: limit(law.lowerThresholdPa), terms: [low],
          variation: (high - low + allowance) * (1 + eps),
          ...rawCell(law.neutralPressurePa, law.lowerThresholdPa, law.upperThresholdPa) });
      }
    }
    const next: Flat[] = [];
    for (const previous of common) for (const flat of flats) {
      const lower = previous.lower === undefined ? flat.lower : flat.lower === undefined ? previous.lower
        : compare(previous.lower, flat.lower) >= 0 ? previous.lower : flat.lower;
      const upper = previous.upper === undefined ? flat.upper : flat.upper === undefined ? previous.upper
        : compare(previous.upper, flat.upper) <= 0 ? previous.upper : flat.upper;
      const rawLower = previous.rawLower > flat.rawLower ? previous.rawLower : flat.rawLower;
      const rawUpper = previous.rawUpper < flat.rawUpper ? previous.rawUpper : flat.rawUpper;
      // Neither an exact-empty nor a raw-empty intersection may resurrect at a
      // later quarter. Keep a candidate while either domain still contributes.
      if (lower !== undefined && upper !== undefined && compare(lower, upper) >= 0 && rawLower > rawUpper) continue;
      const variation = (previous.variation + flat.variation) * (1 + eps);
      if (!Number.isFinite(variation) || (variation > 0 && variation < minimumNormal)) {
        throw new Error('Bbio inlet-only regulating plateau variation is not finitely representable.');
      }
      next.push({ lower, upper, rawLower, rawUpper, terms: [...previous.terms, ...flat.terms], variation });
    }
    common = next;
    if (common.length === 0) return;
  }
  for (const flat of common) {
    const exactWidth = flat.lower === undefined || flat.upper === undefined || compare(flat.lower, flat.upper) < 0;
    // Exact source plateaus remain independent of finite lattice cardinality.
    // A discarded source point/gap with at most one raw coordinate is not a
    // broad numerical band, including the resolved ordinary−45Pa touch hand.
    if (!exactWidth && flat.rawLower >= flat.rawUpper) continue;
    const refusal = exactWidth
      ? 'Bbio inlet-only Eq.167 pressure is nonunique or numerically unresolved on a common regulating plateau.'
      : 'Bbio inlet-only Eq.167 pressure-coordinate band is numerically unresolved on a regulating plateau.';
    const sign = inletOnlyStoredSumSign(flat.terms);
    if (sign === 0) throw new Error(refusal);
    if (flat.variation === 0 && flat.terms.slice(mechanicalTerms.length).every(term => term === 0)) {
      // The source sign can be known while the unmodified per-group/zone
      // reduction rounds it to zero. Such a plateau cannot steer raw bisection.
      requireInletOnlyZeroTailRawSign(mechanicalTerms, sign);
      continue;
    }
    const residual = flat.terms.reduce((sum, term) => sum + term, 0);
    const magnitude = flat.terms.reduce((sum, term) => sum + Math.abs(term), 0);
    // Covers endpoint evaluation plus the actual per-group and zone reductions;
    // no tolerance changes a physical mass or a returned raw residual.
    const error = (flat.variation + 16 * gamma(flat.terms.length + mechanicalTerms.length + 8) * magnitude) * (1 + eps);
    if (![residual, magnitude, error].every(Number.isFinite) || (magnitude > 0 && error < minimumNormal)) {
      throw new Error('Bbio inlet-only regulating plateau balance bound is not finitely representable.');
    }
    if (Math.abs(residual) <= error) {
      throw new Error(refusal);
    }
  }
}

/**
 * Two pressures around the root of a decreasing balance, where it is strictly
 * positive and strictly negative. Ridders' method approaches the root; both
 * returned pressures are evaluated. Without a strict sign the given bracket is
 * returned, so the caller evaluates every midpoint.
 */
function locateRoot(balance: (pibPa: number) => number, low: number, high: number): readonly [number, number] {
  let a = low, b = high, fa = balance(a), fb = balance(b);
  if (!(fa > 0 && fb < 0)) return [low, high];
  let guess = Infinity;
  for (let i = 0; i < 12 && b - a > ROOT_MARGIN_PA; i++) {
    const middle = (a + b) / 2, fm = balance(middle);
    if (fm === 0) return [low, high];
    const next = middle + (middle - a) * fm / Math.sqrt(fm * fm - fa * fb);
    if (fm > 0) { a = middle; fa = fm; } else { b = middle; fb = fm; }
    if (Math.abs(next - guess) < ROOT_MARGIN_PA) {
      // The estimate is still: the root lies between its two sides, if their signs confirm it.
      const left = Math.max(a, next - ROOT_MARGIN_PA), right = Math.min(b, next + ROOT_MARGIN_PA);
      if ((left === a || balance(left) > 0) && (right === b || balance(right) < 0)) return [left, right];
    }
    guess = next;
    const fn = next > a && next < b ? balance(next) : 0;
    if (fn > 0) { a = next; fa = fn; } else if (fn < 0) { b = next; fb = fn; }
  }
  return [a, b];
}

/** The leaks and the inlets of a zone are counted from one zone height (§5.6.3.2.2 and §5.6.3.3.1). */
function matchesInletHeight(heights: GroupInfiltrationGeometry['heights'] | undefined, zoneHeight: number): boolean {
  if (!heights) return false;
  const cap = heights.deltaPermeaVerticale === 1 ? DEFECT_HEIGHT_CAP_VERTICAL_TRANSFER_M : DEFECT_HEIGHT_CAP_NO_VERTICAL_TRANSFER_M;
  const height = Math.min(zoneHeight, cap);
  // Under our hypothesis for homes the roof leak is at the top of the zone, also above the cap.
  return (heights.roof === height || heights.roof === zoneHeight) && heights.low === DEFECT_LOW_HEIGHT_FRACTION * height && heights.high === DEFECT_HIGH_HEIGHT_FRACTION * height;
}

/**
 * Eqs135–137,151,156/157,161,167–170. A single root preserves nonzero
 * group residuals, whose opposites are the inter-group Hall exchanges.
 */
export function solveZoneAirflow(input: ZoneAirflowInput, comparison?: DhComparisonMassFlows): ZoneAirflowResult {
  if (input.solvePurpose !== 'BBIO' && input.solvePurpose !== 'INSTALLED_C_D') {
    throw new Error('Zone airflow requires an explicit BBIO or INSTALLED_C_D solvePurpose.');
  }
  if (!input.zoneId?.trim() || !Number.isSafeInteger(input.hour) || input.hour < 1 ||
      (input.hall !== 'fictitious' && input.hall !== 'none' && input.hall !== 'real') || !input.groups?.length) {
    throw new Error('Zone airflow requires an identified hour/zone, groups and explicit Hall topology.');
  }
  if (input.hall === 'real' ? input.groups.length < 2 || typeof input.hallGroupId !== 'string' ||
      !input.hallGroupId.trim() || input.groups.filter(group => group?.geometry?.groupId === input.hallGroupId).length !== 1
    : input.hallGroupId !== undefined) {
    throw new Error('Real-Hall airflow requires exactly one owned Hall group among the complete zone groups; other topologies have no Hall group owner.');
  }
  if (comparison !== undefined && (comparison?.kind !== 'OWN_HYPOTHESIS:VENT_AIR' ||
      input.solvePurpose !== 'INSTALLED_C_D' || input.groups.length !== 1 || input.hall === 'real')) {
    throw new Error('Th-D airflow comparison requires OWN_HYPOTHESIS:VENT_AIR and one installed group without a real Hall.');
  }
  let resolvedAirInlets = input.airInlets;
  if (resolvedAirInlets !== 'none' && resolvedAirInlets?.kind === 'group-pressure-regulating-exterior') {
    const declaration = resolvedAirInlets;
    validateGroupedPressureRegulatingExteriorAirInlets(declaration);
    if ((input.hall !== 'fictitious' && input.hall !== 'real') || input.groups.length < 2 || declaration.groups.length !== input.groups.length ||
        input.groups.some(group => !declaration.groups.some(inlet => inlet.groupId === group?.geometry?.groupId))) {
      throw new Error('Grouped pressure-regulating exterior inlets require every actual source-zone group exactly once.');
    }
    if (declaration.groups.every(group => group.kind === 'none')) resolvedAirInlets = 'none';
  }
  if (resolvedAirInlets !== 'none' && resolvedAirInlets?.kind === 'group-fixed-exterior') {
    const declaration = resolvedAirInlets;
    validateGroupedFixedExteriorAirInlets(declaration);
    if ((input.hall !== 'fictitious' && input.hall !== 'real') || input.groups.length < 2 || declaration.groups.length !== input.groups.length ||
        input.groups.some(group => !declaration.groups.some(inlet => inlet.groupId === group?.geometry?.groupId))) {
      throw new Error('Grouped fixed exterior inlets require every actual source-zone group exactly once.');
    }
    // An explicit absence for every group means that the zone has no air inlets.
    if (declaration.groups.every(group => group.kind === 'none')) resolvedAirInlets = 'none';
  }
  const airInlets = resolvedAirInlets;
  const groupedInlets = airInlets !== 'none' && airInlets?.kind === 'group-fixed-exterior' ? airInlets : undefined;
  const groupedRegulatingInlets = airInlets !== 'none' && airInlets?.kind === 'group-pressure-regulating-exterior' ? airInlets : undefined;
  const ungroupedInlets = airInlets !== 'none' && airInlets?.kind !== 'group-fixed-exterior' &&
    airInlets?.kind !== 'group-pressure-regulating-exterior' ? airInlets : undefined;
  if (input.hall === 'none' && (input.groups.length !== 1 ||
      (airInlets !== 'none' && airInlets?.kind !== 'fixed-exterior' && airInlets?.kind !== 'pressure-regulating-exterior'))) {
    throw new Error('No-Hall airflow requires exactly one real group and explicit none, fixed-exterior or pressure-regulating-exterior inlets.');
  }
  if (airInlets !== 'none' && airInlets?.kind !== 'group-fixed-exterior' &&
      airInlets?.kind !== 'group-pressure-regulating-exterior') {
    validateExteriorAirInlets(airInlets);
    if (input.groups.length !== 1 || input.groups[0]?.geometry?.groupId !== airInlets.groupId) {
      throw new Error('Exterior inlet ownership requires exactly one matching residential group.');
    }
  }
  if (airInlets !== 'none') {
    const zoneHeight = getRawValue(airInlets.zoneHeight);
    if (input.groups.some(group => !matchesInletHeight(group?.geometry?.heights, zoneHeight))) {
      throw new Error('Exterior inlet zoneHeight must match the heights of the residential leakage geometry.');
    }
  }
  requireZoneMoistAir(input.externalAir, 'external');
  if (![input.siteAltitude, input.floorAboveGround, input.windSpeed].every(Number.isFinite)) {
    throw new Error('Zone airflow requires explicit finite altitudes and corrected wind.');
  }
  const altitude = getRawValue(input.siteAltitude);
  const wind = getRawValue(input.windSpeed);
  if (altitude < 0 || wind < 0) {
    throw new Error('Table21 site altitude and corrected wind must be non-negative; floor altitude remains signed.');
  }
  // AMB-170: P_ib is « uniforme par définition » at the floor of the zone (p. 133), so Eqs. 136 and 137 count
  // heights from that floor. Counted from sea level, as pp. 149 and 152 print them, a group that is 1 K warmer than
  // another at 500 m would be 20 Pa apart from it at one and the same floor.
  const rhoExt = getRawValue(input.externalAir.density);
  const totalInletModule = groupedInlets === undefined ? undefined : groupedInlets.groups.reduce((sum, group) =>
    group.kind === 'none' ? sum : sum + getRawValue(group.module), 0);
  const zoneInletCoefficient = totalInletModule === undefined ? undefined
    : calculateFixedExteriorInletCoefficient(cubicMetersPerHour(totalInletModule));
  const ids = new Set<string>();
  const prepared = Array.from(input.groups, group => {
    if (!group) throw new Error('Zone airflow is missing an authored group entry.');
    const { geometry, previous, mechanical } = group;
    if (!geometry?.groupId?.trim() || ids.has(geometry.groupId) || geometry.zoneId !== input.zoneId ||
        previous?.groupId !== geometry.groupId || previous.endHour !== input.hour - 1) {
      throw new Error('Zone airflow needs unique group ownership and each genuine h-1 air endpoint.');
    }
    ids.add(geometry.groupId);
    requireZoneMoistAir(previous.air, 'internal');
    if (mechanical?.kind !== 'explicit' && mechanical?.kind !== 'extraction-only') {
      throw new Error('Zone airflow requires explicit supply/extract or extraction-only terms.');
    }
    const extract = getRawValue(mechanical.extractFlow);
    if (!Number.isFinite(extract) || extract < 0) {
      throw new Error('Zone airflow extract volume must be finite non-negative m³/h.');
    }
    let supply: number;
    if (mechanical.kind === 'explicit') {
      requireZoneMoistAir(mechanical.supplyAir, 'supply');
      supply = getRawValue(mechanical.supplyFlow);
      if (!Number.isFinite(supply) || supply < 0) {
        throw new Error('Zone airflow supply volume must be finite non-negative m³/h.');
      }
    } else {
      if ('supplyAir' in mechanical || 'supplyFlow' in mechanical) {
        throw new Error('Extraction-only mechanical terms must not carry a supply circuit or state.');
      }
      // REQ-054: Eq154 has only extraction; exterior replacement is solved by Eq167.
      supply = 0;
    }
    const rhoInt = getRawValue(previous.air.density);
    let supplyMassFlow: number;
    let extractMassFlow: number;
    if (comparison === undefined) {
      supplyMassFlow = mechanical.kind === 'explicit' ? getRawValue(mechanical.supplyAir.density) * supply / 3600 : 0;
      extractMassFlow = -rhoInt * extract / 3600;
    } else {
      const { groupId, supplyKgPerS, extractKgPerS } = comparison;
      if (groupId !== geometry.groupId) {
        throw new Error('Th-D comparison masses must belong to the pressure group.');
      }
      if (!Number.isFinite(supplyKgPerS) || supplyKgPerS < 0 || (supplyKgPerS === 0) !== (supply === 0) ||
          !Number.isFinite(extractKgPerS) || extractKgPerS > 0 || (extractKgPerS === 0) !== (extract === 0)) {
        throw new Error('Th-D comparison requires finite signed kg/s, positive for supply, negative for extract and zero exactly for zero volume.');
      }
      supplyMassFlow = supplyKgPerS;
      extractMassFlow = extractKgPerS;
    }
    const { coefficients: c, heights: h, pressureCoefficients: cp } = geometry;
    const defects = [
      { id: 'facade-windward-low' as const, height: h.low, cp: cp.windward, coefficient: c.facadeWindwardLow },
      { id: 'facade-windward-high' as const, height: h.high, cp: cp.windward, coefficient: c.facadeWindwardHigh },
      { id: 'facade-leeward-low' as const, height: h.low, cp: cp.leeward, coefficient: c.facadeLeewardLow },
      { id: 'facade-leeward-high' as const, height: h.high, cp: cp.leeward, coefficient: c.facadeLeewardHigh },
      ...(c.roof === undefined ? [] : [{ id: 'roof' as const, height: h.roof, cp: cp.roof, coefficient: c.roof }]),
    ].map(defect => {
      if (![defect.height, defect.cp, defect.coefficient].every(Number.isFinite) ||
          defect.height < 0 || defect.coefficient < 0) {
        throw new Error(`Invalid leakage geometry for group '${geometry.groupId}'.`);
      }
      const heightM = defect.height;
      return {
        ...defect, heightM,
        neutralPressure: 0.5 * defect.cp * rhoExt * wind * wind - GRAVITY * heightM * (rhoExt - rhoInt),
      };
    });
    const ownInlets = groupedInlets === undefined ? undefined : groupedInlets.groups.find(inlet => inlet.groupId === geometry.groupId);
    const ownRegulatingInlets = groupedRegulatingInlets === undefined
      ? input.hall === 'none' && ungroupedInlets?.kind === 'pressure-regulating-exterior' ? ungroupedInlets : undefined
      : groupedRegulatingInlets.groups.find(inlet => inlet.groupId === geometry.groupId);
    let fixedCoefficients: Omit<FixedInletPressureLaw, 'kind' | 'neutralPressurePa'> | undefined;
    let regulatingCoefficients: Omit<RegulatingInletPressureLaw, 'kind' | 'neutralPressurePa'> | undefined;
    if (ownInlets !== undefined && ownInlets.kind === 'fixed-exterior') {
      if (totalInletModule === undefined || zoneInletCoefficient === undefined) {
        throw new Error('Grouped fixed inlets are missing their prepared zone characteristic.');
      }
      // Eq148 and Table26 distribute the reference characteristic by M_g/Sum M.
      // Eq146 then applies this owner's r exactly once, never the zone's signed curve.
      const moduleRatio = getRawValue(ownInlets.module) / totalInletModule;
      const forwardVolumeCoefficient = zoneInletCoefficient * moduleRatio / 4;
      const reverseVolumeCoefficient = ownInlets.reverseFlowFactor * forwardVolumeCoefficient;
      const forwardMassCoefficient = rhoExt * forwardVolumeCoefficient;
      const reverseMassCoefficient = rhoInt * reverseVolumeCoefficient;
      if (![moduleRatio, forwardVolumeCoefficient, reverseVolumeCoefficient, forwardMassCoefficient, reverseMassCoefficient].every(Number.isFinite) ||
          moduleRatio <= 0 || forwardVolumeCoefficient <= 0 || forwardMassCoefficient <= 0 ||
          (ownInlets.reverseFlowFactor > 0 && (reverseVolumeCoefficient <= 0 || reverseMassCoefficient <= 0))) {
        throw new Error('Grouped fixed inlet coefficients overflowed or underflowed; no structural absence may be inferred.');
      }
      fixedCoefficients = { forwardVolumeCoefficient, reverseVolumeCoefficient, forwardMassCoefficient, reverseMassCoefficient,
        reverseFlowFactor: ownInlets.reverseFlowFactor };
    }
    if (ownRegulatingInlets?.kind === 'pressure-regulating-exterior') {
      const thresholds = groupedRegulatingInlets === undefined ? ungroupedInlets : groupedRegulatingInlets;
      if (thresholds === undefined || thresholds.kind === 'fixed-exterior') {
        throw new Error('Pressure-regulating inlets are missing their actual common thresholds.');
      }
      // Eqs147–149/Table26: each owner's endpoint curve/4 is the zone curve
      // times its pressure-dependent flow share. No zero limb needs a 0/0 ratio.
      const lowPressureModuleIsZero = ownRegulatingInlets.module === 0;
      const lowVolumeCoefficient = lowPressureModuleIsZero ? 0 : calculateFixedExteriorInletCoefficient(ownRegulatingInlets.module) / 4;
      const highPressureModuleIsZero = ownRegulatingInlets.highPressureModule === 0;
      const highVolumeCoefficient = highPressureModuleIsZero ? 0
        : calculateFixedExteriorInletCoefficient(ownRegulatingInlets.highPressureModule) / 4;
      const reverseVolumeCoefficient = ownRegulatingInlets.reverseFlowFactor * lowVolumeCoefficient;
      regulatingCoefficients = {
        lowerThresholdPa: thresholds.lowerThresholdPa, upperThresholdPa: thresholds.upperThresholdPa,
        lowVolumeCoefficient, highVolumeCoefficient, reverseVolumeCoefficient,
        lowMassCoefficient: rhoExt * lowVolumeCoefficient, highMassCoefficient: rhoExt * highVolumeCoefficient,
        reverseMassCoefficient: rhoInt * reverseVolumeCoefficient,
        reverseFlowFactor: ownRegulatingInlets.reverseFlowFactor, lowPressureModuleIsZero, highPressureModuleIsZero,
      };
      if (!validRegulatingInletCoefficients(regulatingCoefficients)) {
        throw new Error('Prepared pressure-regulating inlet coefficients/endpoints are non-monotone, non-finite or lost positive flow to underflow.');
      }
    }
    // A single inlet declaration is evaluated as four quarter shares below.
    const inlets = airInlets === 'none' || ownInlets?.kind === 'none' || ownRegulatingInlets?.kind === 'none'
      ? [] : defects.filter(defect => defect.id !== 'roof').map(defect => {
      // P. 149: one height without air between storeys, and otherwise a quarter and three quarters, as for the leaks (p. 152).
      const heightM = h.deltaPermeaVerticale === 1 && !h.inletsBelow3M ? defect.height
        : FIXED_INLET_HEIGHT_FRACTION * Math.min(h.roof, DEFECT_HEIGHT_CAP_NO_VERTICAL_TRANSFER_M);
      const neutralPressure = 0.5 * defect.cp * rhoExt * wind * wind - GRAVITY * heightM * (rhoExt - rhoInt);
      if ((fixedCoefficients !== undefined || regulatingCoefficients !== undefined) && !Number.isFinite(neutralPressure)) {
        throw new Error('Grouped exterior inlet neutral pressure is not finitely representable.');
      }
      return {
        id: defect.id as PassiveInletFlow['id'], heightM, cp: defect.cp,
        neutralPressure,
        ...(fixedCoefficients === undefined ? {} : { fixedPressureLaw: {
          kind: 'fixed-exterior' as const, neutralPressurePa: neutralPressure, ...fixedCoefficients,
        } }),
        ...(regulatingCoefficients === undefined ? {} : { pressureRegulatingLaw: {
          kind: 'pressure-regulating-exterior' as const, neutralPressurePa: neutralPressure, ...regulatingCoefficients,
        } }),
      };
    });
    return {
      groupId: geometry.groupId, rhoInt, defects, inlets,
      supplyMassFlow,
      extractMassFlow,
    };
  });
  const hasPositiveLeakage = prepared.some(group => group.defects.some(defect => defect.coefficient > 0));
  if (!hasPositiveLeakage) {
    // The installed Th-C and Th-D models require positive leakage for a unique pressure.
    if (input.solvePurpose === 'INSTALLED_C_D') {
      throw new Error('Eq.167 cannot determine a unique pressure without any positive leakage coefficient.');
    }
    if (airInlets === 'none') {
      throw new Error('Bbio inlet-only Eq.167 cannot establish a unique pressure without an actual fixed inlet law.');
    }
    for (const [index, group] of prepared.entries()) {
      const mechanical = input.groups[index].mechanical;
      if (![group.supplyMassFlow, group.extractMassFlow].every(Number.isFinite) ||
          (mechanical.kind === 'explicit' && mechanical.supplyFlow > 0 && group.supplyMassFlow <= 0) ||
          (mechanical.extractFlow > 0 && group.extractMassFlow >= 0)) {
        throw new Error('Bbio inlet-only mechanical mass overflowed or underflowed; no positive flow is structural absence.');
      }
    }
    if (ungroupedInlets?.kind === 'fixed-exterior') {
      // For a single declaration, quarter the Eq. 141/Table 25 coefficient before
      // applying the Eq. 146 reverse-flow factor once.
      const forwardVolumeCoefficient = calculateFixedExteriorInletCoefficient(ungroupedInlets.module) / 4;
      const reverseVolumeCoefficient = ungroupedInlets.reverseFlowFactor * forwardVolumeCoefficient;
      for (const group of prepared) {
        const forwardMassCoefficient = rhoExt * forwardVolumeCoefficient;
        const reverseMassCoefficient = group.rhoInt * reverseVolumeCoefficient;
        if (![forwardVolumeCoefficient, reverseVolumeCoefficient, forwardMassCoefficient, reverseMassCoefficient].every(Number.isFinite) ||
            forwardVolumeCoefficient <= 0 || forwardMassCoefficient <= 0 ||
            (ungroupedInlets.reverseFlowFactor > 0 && (reverseVolumeCoefficient <= 0 || reverseMassCoefficient <= 0))) {
          throw new Error('Bbio inlet-only fixed inlet coefficients overflowed or underflowed; no structural absence may be inferred.');
        }
        for (const inlet of group.inlets) {
          if (!Number.isFinite(inlet.neutralPressure)) throw new Error('Bbio inlet-only neutral pressure is not finitely representable.');
          inlet.fixedPressureLaw = { kind: 'fixed-exterior', neutralPressurePa: inlet.neutralPressure,
            forwardVolumeCoefficient, reverseVolumeCoefficient, forwardMassCoefficient, reverseMassCoefficient,
            reverseFlowFactor: ungroupedInlets.reverseFlowFactor };
        }
      }
    }
    if (groupedRegulatingInlets !== undefined || ungroupedInlets?.kind === 'pressure-regulating-exterior') {
      const laws: RegulatingInletPressureLaw[] = [];
      for (const group of prepared) for (const inlet of group.inlets) {
        if (inlet.pressureRegulatingLaw === undefined) throw new Error('Bbio inlet-only regulating quarter is missing its prepared law.');
        laws.push(inlet.pressureRegulatingLaw);
      }
      requireUniqueRegulatingInletOnlyRoot(laws, prepared.flatMap(group => [group.supplyMassFlow, group.extractMassFlow]));
    } else {
      if (!prepared.some(group => group.inlets.some(inlet => inlet.fixedPressureLaw !== undefined))) {
        throw new Error('Bbio inlet-only Eq.167 cannot establish a unique pressure without positive fixed-inlet conductance.');
      }
      // Fixed inlet laws are monotone in Pib. Any positive reverse limb makes
      // their sum strictly decreasing everywhere. With every r=0, it decreases
      // up to the largest neutral pressure, then equals the mechanical constant.
      // Negative constant -> one root; exact zero -> plateau; positive -> no root.
      if (!prepared.some(group => group.inlets.some(inlet => inlet.fixedPressureLaw !== undefined &&
          inlet.fixedPressureLaw.reverseMassCoefficient > 0))) {
        const sign = inletOnlyMechanicalSign(prepared);
        if (sign === 0) throw new Error('Bbio inlet-only Eq.167 pressure is nonunique: zero-reverse inlets have a zero-balance plateau.');
        if (sign > 0) throw new Error('Bbio inlet-only Eq.167 has no pressure root: zero-reverse inlets cannot remove net mechanical supply.');
        requireInletOnlyZeroTailRawSign(prepared.flatMap(group => [group.supplyMassFlow, group.extractMassFlow]), sign);
      }
    }
  }
  // Eq167 probes need only the signed mass balance. Keep separate ordered
  // sums for defects, inlets and Hall transfers even when omitting records.
  type EvaluatedGroup = Omit<ZoneGroupAirflow, 'volumeFlowTotals'>;
  const balance = (pibPa: number, records?: EvaluatedGroup[]): number => {
    let hallMass = 0;
    for (const group of prepared) {
      const components: InfiltrationDefectFlow[] | undefined = records === undefined ? undefined : [];
      let defectMass = 0;
      for (const defect of group.defects) {
        const deltaPressurePa = defect.neutralPressure - pibPa;
        const volumeFlow = permeabilityFlow(defect.coefficient, deltaPressurePa);
        const massFlow = (deltaPressurePa > 0 ? rhoExt : group.rhoInt) * volumeFlow / 3600;
        defectMass += massFlow;
        components?.push({
          id: defect.id, heightM: defect.heightM, pressureCoefficient: defect.cp,
          coefficient: defect.coefficient, deltaPressurePa, volumeFlow, massFlow,
        });
      }
      const passiveInlets: PassiveInletFlow[] | undefined = records === undefined ? undefined : [];
      let inletMass = 0;
      for (const inlet of group.inlets) {
        const deltaPressurePa = inlet.neutralPressure - pibPa;
        if (inlet.pressureRegulatingLaw !== undefined) {
          const law = inlet.pressureRegulatingLaw;
          const volumeFlow = regulatingInletFlow(law, deltaPressurePa, 'volume') * 3600;
          const massFlow = regulatingInletFlow(law, deltaPressurePa, 'mass');
          const structuralZero = regulatingInletHasStructuralZero(law, deltaPressurePa);
          if (!Number.isFinite(deltaPressurePa) || !Number.isFinite(volumeFlow) || !Number.isFinite(massFlow) ||
              (deltaPressurePa !== 0 && !structuralZero && (volumeFlow === 0 || massFlow === 0))) {
            throw new Error('Pressure-regulating inlet evaluation overflowed or underflowed; no physical flow is clamped.');
          }
          inletMass += massFlow;
          passiveInlets?.push({ id: inlet.id, heightM: inlet.heightM, pressureCoefficient: inlet.cp, deltaPressurePa,
            volumeFlow, massFlow, pressureRegulatingLaw: law });
        } else if (inlet.fixedPressureLaw !== undefined) {
          const law = inlet.fixedPressureLaw;
          const root = Math.sqrt(Math.abs(deltaPressurePa));
          const volumeFlow = (deltaPressurePa >= 0 ? law.forwardVolumeCoefficient * root : -law.reverseVolumeCoefficient * root) * 3600;
          const massFlow = deltaPressurePa >= 0 ? law.forwardMassCoefficient * root : -law.reverseMassCoefficient * root;
          const structuralZero = deltaPressurePa < 0 && law.reverseFlowFactor === 0;
          if (!Number.isFinite(deltaPressurePa) || !Number.isFinite(volumeFlow) || !Number.isFinite(massFlow) ||
              (deltaPressurePa !== 0 && !structuralZero && (volumeFlow === 0 || massFlow === 0))) {
            throw new Error('Grouped fixed inlet evaluation overflowed or underflowed; no physical flow is clamped.');
          }
          inletMass += massFlow;
          passiveInlets?.push({ id: inlet.id, heightM: inlet.heightM, pressureCoefficient: inlet.cp, deltaPressurePa,
            volumeFlow, massFlow, fixedPressureLaw: law });
        } else {
          if (ungroupedInlets === undefined) {
            throw new Error('Grouped fixed inlet evaluation is missing its prepared pressure law.');
          }
          const volumeFlow = evaluateExteriorInletFlow(ungroupedInlets, deltaPressurePa) / 4;
          // Eq160's printed inequalities are missing; §5.6.1 and §§5.6.3.8–10
          // identify the exterior donor for inflow and the internal donor for outflow.
          const massFlow = (deltaPressurePa > 0 ? rhoExt : group.rhoInt) * volumeFlow / 3600;
          inletMass += massFlow;
          passiveInlets?.push({ id: inlet.id, heightM: inlet.heightM, pressureCoefficient: inlet.cp,
            deltaPressurePa, volumeFlow, massFlow });
        }
      }
      const hallMassFlow = -(defectMass + inletMass + group.supplyMassFlow + group.extractMassFlow);
      hallMass += hallMassFlow;
      if (components !== undefined && passiveInlets !== undefined) {
        records?.push({
          groupId: group.groupId, components, passiveInlets,
          supplyMassFlow: group.supplyMassFlow, extractMassFlow: group.extractMassFlow, hallMassFlow,
        });
      }
    }
    const residual = -hallMass;
    if (!Number.isFinite(residual)) throw new Error('Non-finite Eq.167 mass balance.');
    return residual;
  };
  // Monotone root; no guessed physical pressure if the bracket cannot be found.
  let low = -100;
  let high = 100;
  for (let expansion = 0; expansion < 20 && !(balance(low) >= 0 && balance(high) <= 0); expansion++) {
    low *= 2;
    high *= 2;
  }
  if (!(balance(low) >= 0 && balance(high) <= 0)) throw new Error('Cannot bracket the zone Eq.167 pressure.');
  // Hall transfer between groups needs adjacent representable pressures to
  // distinguish donors from receivers. A single group has no inter-group
  // transfer and uses the pressure tolerance below. No flow is clamped.
  const interGroupHall = prepared.length > 1;
  // The bisection only consumes the sign of a monotone balance. Outside a
  // narrow interval that already holds the root, the sign is known: the same
  // midpoints are visited and the same pressure is returned, without their evaluation.
  const [positiveUpTo, negativeFrom] = interGroupHall ? [low, high] : locateRoot(balance, low, high);
  for (let iteration = 0; iteration < 200 &&
      (interGroupHall || high - low > SINGLE_GROUP_PRESSURE_PRECISION_PA); iteration++) {
    const middle = (low + high) / 2;
    if (interGroupHall && (middle === low || middle === high)) break;
    if (middle <= positiveUpTo) { low = middle; continue; }
    if (middle >= negativeFrom) { high = middle; continue; }
    const residual = balance(middle);
    if (residual === 0) { low = middle; high = middle; break; }
    if (residual > 0) low = middle;
    else high = middle;
  }
  const pibPa = interGroupHall ? (balance(low) <= -balance(high) ? low : high) : (low + high) / 2;
  let identicalFunctions = false;
  if (input.hall === 'fictitious' && prepared.length >= 2 &&
      (airInlets === 'none' || groupedInlets !== undefined || groupedRegulatingInlets !== undefined)) {
    const first = prepared[0];
    // Equality is structural, never inferred from a small residual or similar
    // states. After source-state validation, only prepared operands enter f(P);
    // their exact equality proves f_i(P)=f(P) for every P, so Eq167 Nf(P)=0
    // analytically makes each Eq168 Hall transfer0. Raw T/w may differ.
    identicalFunctions = prepared.slice(1).every(group => first.rhoInt === group.rhoInt &&
      first.supplyMassFlow === group.supplyMassFlow && first.extractMassFlow === group.extractMassFlow &&
      first.defects.length === group.defects.length && first.inlets.length === group.inlets.length &&
      first.inlets.every((inlet, index) => {
        const other = group.inlets[index];
        return sameInletPressureLaw(inlet, other) &&
          inlet.id === other.id && inlet.heightM === other.heightM && inlet.cp === other.cp;
      }) && first.defects.every((defect, index) => {
        const other = group.defects[index];
        return defect.id === other.id && defect.heightM === other.heightM && defect.cp === other.cp &&
          defect.coefficient === other.coefficient && defect.neutralPressure === other.neutralPressure;
      }));
  }
  // REQ-023 / §5.6.3.10.1–2: project only the final evaluated records.
  // Both laws already expose signed m³/h; no mass/donor-density conversion
  // or second inlet quarter belongs in these four output sums.
  const evaluated: EvaluatedGroup[] = [];
  const massBalanceResidual = balance(pibPa, evaluated);
  const groups: ZoneGroupAirflow[] = evaluated.map(group => {
    let leakageEnteringM3PerH = 0, leakageLeavingM3PerH = 0;
    let inletEnteringM3PerH = 0, inletLeavingM3PerH = 0;
    for (const part of group.components) {
      leakageEnteringM3PerH += Math.max(part.volumeFlow, 0);
      leakageLeavingM3PerH += Math.min(part.volumeFlow, 0);
    }
    for (const part of group.passiveInlets) {
      inletEnteringM3PerH += Math.max(part.volumeFlow, 0);
      inletLeavingM3PerH += Math.min(part.volumeFlow, 0);
    }
    const volumeFlowTotals = { leakageEnteringM3PerH, leakageLeavingM3PerH, inletEnteringM3PerH, inletLeavingM3PerH };
    if (!Object.values(volumeFlowTotals).every(Number.isFinite)) {
      throw new Error(`Group '${group.groupId}': signed airflow volume totals must remain finite m³/h.`);
    }
    return { ...group, volumeFlowTotals };
  });
  // Eq167 cannot balance nonzero mechanical mass on an all-zero inlet tail.
  // The pressure-width tolerance can select that tail when the unique
  // source root lies closer to its threshold than this representation resolves.
  // This local postcondition is not a certificate for other steep-root outputs.
  if (input.solvePurpose === 'BBIO' && !hasPositiveLeakage &&
      (groupedRegulatingInlets !== undefined || ungroupedInlets?.kind === 'pressure-regulating-exterior') &&
      groups.every(group => group.passiveInlets.every(inlet => inlet.pressureRegulatingLaw !== undefined &&
        regulatingInletHasStructuralZero(inlet.pressureRegulatingLaw, inlet.deltaPressurePa))) &&
      inletOnlyMechanicalSign(groups) !== 0) {
    throw new Error('Bbio inlet-only Eq.167 selected pressure is numerically unresolved on a regulating zero tail.');
  }
  const result: ZoneAirflowResult = {
    zoneId: input.zoneId, hour: input.hour, hall: input.hall, pibPa,
    ...(input.hall === 'real' ? { hallGroupId: input.hallGroupId } : {}),
    massBalanceResidual, groups,
    ...(identicalFunctions ? { analyticalNoExchange: prepared.length === 2
      ? 'IDENTICAL_TWO_GROUP_FLOW_FUNCTIONS' as const : 'IDENTICAL_N_GROUP_FLOW_FUNCTIONS' as const } : {}),
  };
  // A singleton has no inter-group transport. Its raw local/zone residuals
  // remain numerical pressure evidence, without acquiring an N-group witness.
  // A real Hall always owns an RC/water state. Its own exterior balance is
  // not a self-transfer, and it needs no fictitious donor/receiver-pair witness.
  if (input.hall !== 'fictitious') return result;
  const numericalResolution = assessNumericalHallResolution(result);
  return numericalResolution === undefined ? result : { ...result, numericalResolution };
}
