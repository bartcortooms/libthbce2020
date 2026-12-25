/** REQ-054; AMB-046: bounded actual residential SF extraction in Th-D. */
import { resolveFixedSfPeakDuration, type FixedSfPeakDuration } from './fixed-sf-peak-duration.js';
import { type HumidityAwareAirState } from './air-state.js';
import { type InfiltrationMechanicalTerms } from './infiltration-calculator.js';
import { calculateFixedResidentialMouth, calculateAssessedHygroResidentialMouth, type AssessedHygroResidentialMouthInput, type AssessedHygroResidentialMouthResult, type FixedResidentialMouthResult, type FixedResidentialMouthInput } from './residential-installed-mouth.js';
import { requireZoneMoistAir } from './zone-airflow.js';
import { cubicMetersPerHour } from '../../utils/units.js';

/** One extraction system: the outlets of a duct network as one mouth, and the fan that serves it. */
export interface DhExtractionUnit {
  readonly systemId: string;
  readonly extract: FixedResidentialMouthInput & { readonly systemKind: 'SINGLE_FLOW'; readonly direction: 'EXTRACT' };
  readonly fans: {
    readonly extractBaseW: number;
    readonly extractPeakW: number;
    readonly peakHoursPerWeek: FixedSfPeakDuration;
  };
}

export interface DhSingleFlowExtractionSystem extends DhExtractionUnit {
  readonly kind: 'FIXED_RESIDENTIAL_SINGLE_FLOW_EXTRACTION';
  readonly groupId: string;
  readonly usage: 'INDIVIDUAL_HOUSE' | 'COLLECTIVE_HOUSING';
  /** AMB-155: further extraction systems of the same group, each with its own outlets, ducts and fan. */
  readonly otherSystems?: readonly DhExtractionUnit[];
  readonly extras: {
    readonly mechanicalSupply: 'NONE';
    readonly heatRecovery: 'NONE';
    readonly exhaustAirRecovery: 'NONE';
    readonly climaticWell: 'NONE';
    readonly hydraulicWell: 'NONE';
    readonly mechanicalOverventilation: 'NONE';
    readonly recirculation: 'NONE';
  };
}

/** REQ-061: same extraction-only assembly, explicitly assessed hygro flow. */
export interface DhAssessedHygroExtractionSystem extends Omit<DhSingleFlowExtractionSystem, 'kind' | 'extract' | 'fans' | 'otherSystems'> {
  readonly kind: 'ASSESSED_HYGRO_RESIDENTIAL_SINGLE_FLOW_EXTRACTION';
  readonly extract: AssessedHygroResidentialMouthInput;
  readonly fans: { readonly extractBaseW: number; readonly extractPeakW: number; readonly peakHoursPerWeek: number };
}
export type DhResidentialExtractionSystem = DhSingleFlowExtractionSystem | DhAssessedHygroExtractionSystem;

export interface DhSingleFlowExtractionHourInput {
  readonly hour: number;
  readonly groupId: string;
  readonly previousGroup: { readonly endHour: number; readonly air: HumidityAwareAirState<'internal'> };
}

/** @source ✅ Annexe III §6.5 Eqs640–642, weekly residential fan weighting. */
const HOURS_PER_WEEK = 168;

type AnyUnit = Pick<DhResidentialExtractionSystem, 'systemId' | 'extract' | 'fans'>;

function fanPowerW(system: DhResidentialExtractionSystem, fans: AnyUnit['fans'], hoursPerWeek: number): number {
  if (system.kind === 'ASSESSED_HYGRO_RESIDENTIAL_SINGLE_FLOW_EXTRACTION' &&
      fans.peakHoursPerWeek !== system.extract.assessment.peakHoursPerWeek) {
    throw new Error('Assessed hygro fan duration must match the applicable aggregate extraction Dugd.');
  }
  const watts = ((HOURS_PER_WEEK - hoursPerWeek) * fans.extractBaseW +
    hoursPerWeek * fans.extractPeakW) / HOURS_PER_WEEK;
  if (!Number.isFinite(watts)) throw new Error('DH single-flow calculated fan power must be finite.');
  return watts;
}

/** @param totalBaseFlow Base flow of all systems of the group, when there are several. */
function calculateUnit(system: DhResidentialExtractionSystem, unit: AnyUnit, totalBaseFlow: number | undefined) {
  const mouth = unit.extract;
  if (!mouth || mouth.systemKind !== 'SINGLE_FLOW' || mouth.direction !== 'EXTRACT' ||
      mouth.usage !== system.usage || mouth.groupId !== system.groupId || mouth.systemId !== unit.systemId) {
    throw new Error('DH single-flow requires one matching actual extraction mouth.');
  }
  const assessed = system.kind === 'ASSESSED_HYGRO_RESIDENTIAL_SINGLE_FLOW_EXTRACTION';
  const fixed = mouth as FixedResidentialMouthInput;
  if (!assessed && !(fixed.baseFlow > 0)) throw new Error('DH single-flow requires a positive base flow.');
  const fans = unit.fans;
  if (!fans) throw new Error('DH single-flow requires explicit fan powers and peak duration.');
  for (const key of ['extractBaseW', 'extractPeakW'] as const) {
    if (!Number.isFinite(fans[key]) || fans[key] < 0) throw new Error(`DH single-flow requires finite nonnegative ${key}.`);
  }
  const duration = resolveFixedSfPeakDuration(fans.peakHoursPerWeek, { kind: system.kind, usage: system.usage,
    groupId: system.groupId, systemId: unit.systemId, fans, extract: mouth });
  // AMB-045: ordinary equality remains required; REQ-061 uses the explicit hygro note4 rule.
  const extractMouth: FixedResidentialMouthResult | AssessedHygroResidentialMouthResult = assessed
    ? calculateAssessedHygroResidentialMouth(mouth as AssessedHygroResidentialMouthInput)
    : calculateFixedResidentialMouth(fixed, totalBaseFlow === undefined ? undefined
      : { ductShare: fixed.baseFlow / totalBaseFlow, peakHoursPerWeek: duration.hoursPerWeek });
  return { systemId: unit.systemId, extractMouth, peakHoursPerWeek: duration.hoursPerWeek,
    provenance: duration.provenance, extractFanW: fanPowerW(system, fans, duration.hoursPerWeek) };
}

/**
 * AMB-155. The same calculation for each system of the group (§§6.2 and 6.5 have the index s), the first one first.
 * The systems share the default ducts of the house by base flow (note on p. 340).
 */
export function calculateExtractionUnits(system: DhResidentialExtractionSystem) {
  const others = otherExtractionUnits(system);
  if (others.length === 0) return [calculateUnit(system, system, undefined)] as const;
  // A system with others beside it is a fixed one.
  const first = system as DhSingleFlowExtractionSystem, units: readonly DhExtractionUnit[] = [first, ...others];
  if (new Set(units.map(({ systemId }) => systemId)).size !== units.length || !units.every(({ systemId }) => systemId?.trim())) {
    throw new Error('Each extraction system of a group needs an identity of its own.');
  }
  const totalBaseFlow = units.reduce((sum, { extract }) => sum + (extract?.baseFlow ?? NaN), 0);
  return [calculateUnit(system, first, totalBaseFlow), ...others.map(unit => calculateUnit(system, unit, totalBaseFlow))] as const;
}

/** The systems beside the first. An evaluation of a humidity-controlled system does not say how to add another (AMB-155). */
function otherExtractionUnits(system: DhResidentialExtractionSystem): readonly DhExtractionUnit[] {
  const others = (system as { otherSystems?: unknown }).otherSystems;
  if (others === undefined) return [];
  if (system.kind !== 'FIXED_RESIDENTIAL_SINGLE_FLOW_EXTRACTION') {
    throw new Error('Only fixed extraction admits another extraction system beside it.');
  }
  if (!Array.isArray(others) || others.length === 0 || !others.every(unit => unit !== null && typeof unit === 'object')) {
    throw new Error('Declare otherSystems as a list of at least one extraction system, or leave it out.');
  }
  return others as readonly DhExtractionUnit[];
}

/**
 * @source ✅ Corrected §6.2 fixed mouth; §5.6 Eq154 with Eq132 moist19 density;
 * §6.5.3.2.2 Eqs640–642,645–646. Contextual Th-D applicability: AMB-046.
 * Stateless: the caller owns the preceding group endpoint. Eqs647–653 exhaust
 * temperatures have no downstream consumer in this explicit family and are not
 * evaluated. Fan electricity is diagnostic, never a room or replacement-air gain.
 */
export function calculateDhSingleFlowExtractionHour(
  system: DhResidentialExtractionSystem, input: DhSingleFlowExtractionHourInput
) {
  if (!system || (system.kind !== 'FIXED_RESIDENTIAL_SINGLE_FLOW_EXTRACTION' &&
      system.kind !== 'ASSESSED_HYGRO_RESIDENTIAL_SINGLE_FLOW_EXTRACTION') ||
      (system.usage !== 'INDIVIDUAL_HOUSE' && system.usage !== 'COLLECTIVE_HOUSING') ||
      !system.groupId?.trim() || !system.systemId?.trim()) {
    throw new Error('DH single-flow requires an identified supported residential extraction system.');
  }
  if (!input || input.groupId !== system.groupId || !Number.isSafeInteger(input.hour) || input.hour < 1 ||
      input.previousGroup?.endHour !== input.hour - 1) {
    throw new Error('DH single-flow requires matching group, hour and genuine preceding endpoint.');
  }
  requireZoneMoistAir(input.previousGroup.air, 'internal');
  for (const key of ['mechanicalSupply', 'heatRecovery', 'exhaustAirRecovery', 'climaticWell',
    'hydraulicWell', 'mechanicalOverventilation', 'recirculation'] as const) {
    if (system.extras?.[key] !== 'NONE') throw new Error(`DH single-flow ${key} must be explicitly absent.`);
  }
  const units = calculateExtractionUnits(system);
  const [{ extractMouth, provenance }] = units;
  // §6.5 with the sentence above Eq. 2504 (p. 1390): the flows of the systems add up, and so does the electricity of their fans.
  const extractFlow = cubicMetersPerHour(units.reduce((sum, unit) => sum + unit.extractMouth.groupFlow, 0));
  const extractFanW = units.reduce((sum, unit) => sum + unit.extractFanW, 0);
  const extractGroupMassKgPerS = -input.previousGroup.air.density * extractFlow / 3600;
  if (!Number.isFinite(extractGroupMassKgPerS)) throw new Error('DH single-flow calculated extraction mass must be finite.');
  const pressureMechanical: Extract<InfiltrationMechanicalTerms, { kind: 'extraction-only' }> = {
    kind: 'extraction-only', extractFlow,
  };
  return {
    groupId: system.groupId, systemId: system.systemId, hour: input.hour,
    extractMouth, pressureMechanical,
    ...(provenance === undefined ? {} : { peakDurationProvenance: provenance }),
    diagnostics: {
      extractGroupMassKgPerS,
      extractFanW, fanElectricityWh: extractFanW,
      exhaustThermal: 'NOT_EVALUATED_NO_DOWNSTREAM_CONSUMER' as const,
    },
  };
}

export type DhSingleFlowExtractionHourResult = ReturnType<typeof calculateDhSingleFlowExtractionHour>;
