/** REQ-054; AMB-046: bounded actual residential SF extraction in Th-D. */
import { resolveFixedSfPeakDuration, type FixedSfPeakDuration } from './fixed-sf-peak-duration.js';
import { type HumidityAwareAirState } from './air-state.js';
import { type InfiltrationMechanicalTerms } from './infiltration-calculator.js';
import { calculateFixedResidentialMouth, calculateAssessedHygroResidentialMouth, type AssessedHygroResidentialMouthInput, type AssessedHygroResidentialMouthResult, type FixedResidentialMouthResult, type FixedResidentialMouthInput } from './residential-installed-mouth.js';
import { requireZoneMoistAir } from './zone-airflow.js';

export interface DhSingleFlowExtractionSystem {
  readonly kind: 'FIXED_RESIDENTIAL_SINGLE_FLOW_EXTRACTION';
  readonly groupId: string;
  readonly systemId: string;
  readonly usage: 'INDIVIDUAL_HOUSE' | 'COLLECTIVE_HOUSING';
  readonly extract: FixedResidentialMouthInput & { readonly systemKind: 'SINGLE_FLOW'; readonly direction: 'EXTRACT' };
  readonly fans: {
    readonly extractBaseW: number;
    readonly extractPeakW: number;
    readonly peakHoursPerWeek: FixedSfPeakDuration;
  };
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
export interface DhAssessedHygroExtractionSystem extends Omit<DhSingleFlowExtractionSystem, 'kind' | 'extract' | 'fans'> {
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
  const mouth = system.extract;
  if (!mouth || mouth.systemKind !== 'SINGLE_FLOW' || mouth.direction !== 'EXTRACT' ||
      mouth.usage !== system.usage || mouth.groupId !== system.groupId || mouth.systemId !== system.systemId) {
    throw new Error('DH single-flow requires one matching actual extraction mouth.');
  }
  // AMB-045: ordinary equality remains required; REQ-061 uses the explicit hygro note4 rule.
  const extractMouth: FixedResidentialMouthResult | AssessedHygroResidentialMouthResult = system.kind === 'ASSESSED_HYGRO_RESIDENTIAL_SINGLE_FLOW_EXTRACTION'
    ? calculateAssessedHygroResidentialMouth(system.extract) : calculateFixedResidentialMouth(system.extract);
  if (system.kind === 'FIXED_RESIDENTIAL_SINGLE_FLOW_EXTRACTION' && system.extract.baseFlow <= 0) throw new Error('DH single-flow requires positive independently equal base/peak flows.');
  const fans = system.fans;
  if (!fans) throw new Error('DH single-flow requires explicit fan powers and peak duration.');
  for (const key of ['extractBaseW', 'extractPeakW'] as const) {
    if (!Number.isFinite(fans[key]) || fans[key] < 0) throw new Error(`DH single-flow requires finite nonnegative ${key}.`);
  }
  const duration = resolveFixedSfPeakDuration(fans.peakHoursPerWeek, system);
  if (system.kind === 'ASSESSED_HYGRO_RESIDENTIAL_SINGLE_FLOW_EXTRACTION' &&
      fans.peakHoursPerWeek !== system.extract.assessment.peakHoursPerWeek) {
    throw new Error('Assessed hygro fan duration must match the applicable aggregate extraction Dugd.');
  }
  const extractFanW = ((HOURS_PER_WEEK - duration.hoursPerWeek) * fans.extractBaseW +
    duration.hoursPerWeek * fans.extractPeakW) / HOURS_PER_WEEK;
  if (!Number.isFinite(extractFanW)) throw new Error('DH single-flow calculated fan power must be finite.');
  const extractGroupMassKgPerS = -input.previousGroup.air.density * extractMouth.groupFlow / 3600;
  if (!Number.isFinite(extractGroupMassKgPerS)) throw new Error('DH single-flow calculated extraction mass must be finite.');
  const pressureMechanical: Extract<InfiltrationMechanicalTerms, { kind: 'extraction-only' }> = {
    kind: 'extraction-only', extractFlow: extractMouth.groupFlow,
  };
  return {
    groupId: system.groupId, systemId: system.systemId, hour: input.hour,
    extractMouth, pressureMechanical,
    ...(duration.provenance === undefined ? {} : { peakDurationProvenance: duration.provenance }),
    diagnostics: {
      extractGroupMassKgPerS,
      extractFanW, fanElectricityWh: extractFanW,
      exhaustThermal: 'NOT_EVALUATED_NO_DOWNSTREAM_CONSUMER' as const,
    },
  };
}

export type DhSingleFlowExtractionHourResult = ReturnType<typeof calculateDhSingleFlowExtractionHour>;
