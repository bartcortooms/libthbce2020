/**
 * REQ-049: installed fixed-rate residential mouth, corrected Annexe III §6.2.
 * A shared component, not Th-D system dispatch or an annual humidity producer.
 */
import { type CubicMetersPerHour, type SquareMeters, cubicMetersPerHour } from '../../utils/units.js';

export interface FixedResidentialMouthInput {
  readonly groupId: string;
  readonly systemId: string;
  readonly mouthId: string;
  readonly usage: 'INDIVIDUAL_HOUSE' | 'COLLECTIVE_HOUSING';
  readonly systemKind: 'SINGLE_FLOW' | 'DOUBLE_FLOW';
  readonly direction: 'EXTRACT' | 'SUPPLY';
  /** Independent authored operands. Unequal values need an admitted control law. */
  readonly baseFlow: CubicMetersPerHour;
  readonly peakFlow: CubicMetersPerHour;
  /** A line of Table 58. The third line gives the value of the evaluation of the system, here for balanced ventilation only. */
  readonly overrun: 'UNCERTIFIED' | 'CERTIFIED_AUTOREGULATING' | { readonly evaluated: number };
  readonly leakageClass: 'A' | 'B' | 'C' | 'DEFAULT';
  readonly ducts:
    | {
        /** REQ-056 / Eq424: actual collective extraction circuit, raw peak flow. */
        readonly kind: 'CONVENTIONAL_COLLECTIVE_SINGLE_FLOW';
      }
    | {
        /** Eq421: whole dwelling circuit; no implicit sharing between mouths. */
        readonly kind: 'CONVENTIONAL_SINGLE_MOUTH';
        readonly dwellingShab: SquareMeters;
        /**
         * AMB-053: Ratfuitevc under the default-area selector. The input's
         * declared value when the file carries one; otherwise the explicit
         * Tableau 60 « Par défaut » MI value. Never inferred when missing.
         * The 61 in the source is the number of an older edition. It keeps its name.
         */
        readonly heatedVolumeLeakageRatio:
          | { readonly source: 'DECLARED'; readonly value: number }
          | { readonly source: 'TABLE61_DEFAULT' };
      }
    | {
        readonly kind: 'DECLARED';
        readonly area: SquareMeters;
        readonly heatedVolumeLeakageFraction: number;
        /** §6.2 footnote: MI declared area requires a reception airtightness test. */
        readonly airtightnessTestAtReception?: 'PERFORMED';
      };
}

export interface FixedResidentialMouthResult {
  readonly groupId: string;
  readonly systemId: string;
  readonly mouthId: string;
  readonly direction: 'EXTRACT' | 'SUPPLY';
  readonly overrunFactor: number;
  readonly ductAreaM2: number;
  readonly heatedVolumeLeakageFraction: number;
  readonly outsideHeatedVolumeDuctAreaM2: number;
  readonly ductPressurePa: number;
  readonly regulatedFlow: CubicMetersPerHour;
  readonly networkLeakageFlow: CubicMetersPerHour;
  /** Magnitude of Eq428/429: only the heated-volume leakage reaches the group. */
  readonly groupFlow: CubicMetersPerHour;
  /** Magnitude of Eq430/431: the fan sees the entire network leakage. */
  readonly fanFlow: CubicMetersPerHour;
  /** Source sign convention: extraction negative, supply positive; units m³/h. */
  readonly signedGroupFlowM3PerHour: number;
  readonly signedFanFlowM3PerHour: number;
}

/** AMB-155 and AMB-156: what a network needs to know when the group has other networks on the same side. */
export interface OneOfSeveralNetworks {
  /** Its base flow over that of all networks (note on p. 340). Used for default ducts only. */
  readonly ductShare: number;
  /** Dugd, for a network with two flows. */
  readonly peakHoursPerWeek: number;
}

/** @source ✅ Corrected Annexe III §6.2.3.4 Table59, m³/(s·m²) at 1Pa. */
export const NETWORK_LEAKAGE = { A: .027e-3, B: .009e-3, C: .003e-3, DEFAULT: .0675e-3 } as const;

function nonnegative(value: number, name: string): number {
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`Installed residential mouth requires finite nonnegative ${name}; got ${String(value)}.`);
  }
  return value;
}

/** ✅ Table 58, p. 338. The line must be selected explicitly, even for zero flow. */
function overrunFactorOf({ overrun, systemKind }: FixedResidentialMouthInput): number {
  if (overrun === 'UNCERTIFIED') return 1.30;
  if (overrun === 'CERTIFIED_AUTOREGULATING') return 1.15;
  // AMB-432. Extraction with an evaluation has a declaration of its own (REQ-061).
  if (systemKind === 'DOUBLE_FLOW' && Number.isFinite(overrun?.evaluated) && overrun.evaluated > 0) return overrun.evaluated;
  throw new Error('Installed residential mouth requires an explicit supported Table58 certification branch.');
}

/**
 * @source ✅ Corrected §6.2 Eqs387–390,403–405,412–413,419–421,428–431,
 *   AMB-053: declared Ratfuitevc on the default-area branch (Eqs428–435 and the Eq395 exterior area),
 *   Tables58–60; DF Eqs415–418,422–423,432–439. AMB-045: this fixed-rate branch does not choose between Eq403 and
 *   Eqs404/405: base=peak makes both give the same flow for every controller.
 * No Bbio Cdep=1 or zero-network convention enters an installed system.
 */
export function calculateFixedResidentialMouth(input: FixedResidentialMouthInput, beside?: OneOfSeveralNetworks): FixedResidentialMouthResult {
  if (!input) throw new Error('Installed residential mouth input is required.');
  const base = nonnegative(input.baseFlow, 'base flow in m³/h');
  const peak = nonnegative(input.peakFlow, 'peak flow in m³/h');
  if (base !== peak && beside === undefined) {
    throw new Error('Variable residential mouth flow remains unsupported: Eq403 versus Eqs404/405 control selection is unresolved; provide independently authored equal base/peak flows.');
  }
  const overrunFactor = overrunFactorOf(input);
  if (beside === undefined) return calculateResidentialMouthNetwork(input, base, peak, overrunFactor);
  const { ductShare, peakHoursPerWeek: hours } = beside;
  if (!(ductShare > 0 && ductShare <= 1)) throw new Error('A network beside others takes a share of the default ducts above 0 and at most 1.');
  if (peak < base || !(hours >= 0 && hours <= 168)) throw new Error('Give a high flow that is not below the normal flow, and 0 to 168 hours a week for it.');
  // AMB-156: Eq. 403, the mean over the week. Equal flows stay as they are given.
  const regulated = base === peak ? base : (peak * hours + base * (168 - hours)) / 168;
  return calculateResidentialMouthNetwork(input, regulated, peak, overrunFactor, ductShare);
}

/** REQ-061: actual assessed aggregate, without invented per-room allocation. */
export interface AssessedHygroResidentialMouthInput extends Omit<FixedResidentialMouthInput, 'baseFlow' | 'peakFlow' | 'overrun' | 'systemKind' | 'direction'> {
  readonly systemKind: 'SINGLE_FLOW';
  readonly direction: 'EXTRACT';
  readonly assessment: {
    readonly id: string;
    readonly certification: 'CERTIFIED_HYGRO_COVERED_BY_ASSESSMENT';
    readonly equivalentFlow: CubicMetersPerHour;
    readonly peakFlow: CubicMetersPerHour;
    /** Trace to installed kitchen/WC Qtemp + other-room hygiene flows. */
    readonly installedCompositionReference: string;
    /** Assessment basis for the supplied inlet topology/pressure characteristic;
     * no additional hourly RH or equivalent-inlet mapping may be outstanding. */
    readonly inletCharacteristicReference: string;
    readonly peakHoursPerWeek: number;
    /** Applicable assessment/linked-control duration rule, not Bbio's 14h. */
    readonly durationReference: string;
    readonly overrunFactor: number;
  };
}

/** @source ✅ Corrected §6.2.3.1.1 hygro base, §6.2.3.2.2.2 note4, Table58/Eq412. */
export function calculateAssessedHygroResidentialMouth(input: AssessedHygroResidentialMouthInput) {
  if (!input || input.systemKind !== 'SINGLE_FLOW' || input.direction !== 'EXTRACT') {
    throw new Error('Assessed hygro requires an actual single-flow extraction circuit.');
  }
  const assessment = input.assessment;
  if (!assessment || assessment.certification !== 'CERTIFIED_HYGRO_COVERED_BY_ASSESSMENT') {
    throw new Error('Assessed hygro requires an identified third-party assessment and applicable certified components.');
  }
  for (const key of ['id', 'installedCompositionReference', 'inletCharacteristicReference', 'durationReference'] as const) {
    if (typeof assessment[key] !== 'string' || !assessment[key].trim()) {
      throw new Error(`Assessed hygro requires explicit assessment ${key}.`);
    }
  }
  const equivalent = nonnegative(assessment.equivalentFlow, 'assessed Qvarepspec');
  const peak = nonnegative(assessment.peakFlow, 'assessed aggregate peak flow');
  const duration = nonnegative(assessment.peakHoursPerWeek, 'assessed Dugd');
  const overrun = nonnegative(assessment.overrunFactor, 'assessed Cdep');
  if (equivalent === 0 || peak === 0 || overrun === 0) {
    throw new Error('Assessed hygro requires positive Qvarepspec, aggregate peak and Cdep.');
  }
  if (duration >= 168) throw new Error('Assessed hygro supports Dugd below 168 h/week; singular or greater durations are unsupported.');
  const derived = nonnegative((168 * equivalent - duration * peak) / (168 - duration), 'derived assessed base flow');
  // A circuit without a higher flow at mealtimes has two equal flows, which the division may put a last digit apart.
  const base = derived > peak && derived <= peak * (1 + 1e-12) ? peak : derived;
  if (base > peak) throw new Error('Assessed hygro derived base exceeds the assessed aggregate peak.');
  return { ...calculateResidentialMouthNetwork(input, equivalent, peak, overrun),
    assessment: { ...assessment, derivedBaseFlow: cubicMetersPerHour(base),
      regulatedFlowProvenance: 'ASSESSED_ENERGY_EQUIVALENT_SECTION_6_2_NOTE_4' as const } };
}

export type AssessedHygroResidentialMouthResult = ReturnType<typeof calculateAssessedHygroResidentialMouth>;

/** Shared actual duct/leakage chain; raw peak remains distinct from regulated flow. */
function calculateResidentialMouthNetwork(
  input: Omit<FixedResidentialMouthInput, 'baseFlow' | 'peakFlow' | 'overrun'>,
  regulated: number, peak: number, overrunFactor: number, ductShare = 1
): FixedResidentialMouthResult {
  if (!input || (input.usage !== 'INDIVIDUAL_HOUSE' && input.usage !== 'COLLECTIVE_HOUSING') ||
      (input.systemKind !== 'SINGLE_FLOW' && input.systemKind !== 'DOUBLE_FLOW')) {
    throw new Error('Installed residential mouth requires explicit residential usage and SINGLE_FLOW or DOUBLE_FLOW scope.');
  }
  if (input.usage === 'COLLECTIVE_HOUSING') {
    if (input.systemKind === 'SINGLE_FLOW' && input.direction !== 'EXTRACT') {
      throw new Error('Collective single-flow installed mouth requires EXTRACT.');
    }
    // REQ-051: collective DF Eqs426/427 use active CH maxima, not SF peak.
    // AMB-053. Declare duct area and leakage separately for each collective circuit.
    if (input.systemKind === 'DOUBLE_FLOW' && input.ducts?.kind !== 'DECLARED') {
      throw new Error('Collective double-flow requires DECLARED duct area and heated-volume leakage fraction on each circuit.');
    }
  }
  for (const key of ['groupId', 'systemId', 'mouthId'] as const) {
    if (typeof input[key] !== 'string' || input[key].trim().length === 0) {
      throw new Error(`Installed residential mouth requires a nonempty ${key}.`);
    }
  }
  if (input.direction !== 'EXTRACT' && input.direction !== 'SUPPLY') {
    throw new Error('Installed residential mouth requires explicit EXTRACT or SUPPLY direction.');
  }
  if (!Object.hasOwn(NETWORK_LEAKAGE, input.leakageClass)) {
    throw new Error('Installed residential mouth requires explicit Table59 leakage class A, B, C or DEFAULT.');
  }
  let area: number;
  let heatedFraction: number;
  switch (input.ducts?.kind) {
    case 'CONVENTIONAL_SINGLE_MOUTH': {
      if (input.usage !== 'INDIVIDUAL_HOUSE') throw new Error('MI SHAB duct-area branch cannot supply a collective circuit.');
      const shab = nonnegative(input.ducts.dwellingShab, 'dwelling SHAB in m²');
      if (shab === 0) throw new Error('Conventional single-mouth duct area requires positive dwelling SHAB.');
      area = .05 * shab * ductShare; // ✅ Eq421 / Table60: MI Ratsurfcond=.05.
      // AMB-053: the declared Ratfuitevc (nomenclature input bounded 0..1) is
      // consumed on the default-area branch; Table60's MI .25 (« Par défaut »)
      // applies only when the file declares none, and must be selected explicitly.
      const ratio = input.ducts.heatedVolumeLeakageRatio;
      if (ratio?.source === 'DECLARED') {
        if (!Number.isFinite(ratio.value) || ratio.value < 0 || ratio.value > 1) {
          throw new Error(`Installed residential mouth declared Ratfuitevc must be finite within [0, 1]; got ${String(ratio.value)}.`);
        }
        heatedFraction = ratio.value;
      } else if (ratio?.source === 'TABLE61_DEFAULT') {
        heatedFraction = .25; // ✅ Table60: MI « Par défaut » value when none is declared.
      } else {
        throw new Error('Conventional single-mouth ducts require an explicit Ratfuitevc source (DECLARED value or TABLE61_DEFAULT); none is inferred.');
      }
      break;
    }
    case 'CONVENTIONAL_COLLECTIVE_SINGLE_FLOW':
      if (input.usage !== 'COLLECTIVE_HOUSING') throw new Error('Collective raw-peak duct-area branch requires collective usage.');
      // REQ-056: corrected Eqs387/424, Table60; peak is BEFORE Cdep/leakage.
      area = .05 * peak;
      // AMB-053 and REQ-056. The collective circuit uses Table 60’s heated fraction of 0.5.
      heatedFraction = .5;
      break;
    case 'DECLARED':
      if (input.usage === 'INDIVIDUAL_HOUSE' && input.ducts.airtightnessTestAtReception !== 'PERFORMED') {
        throw new Error('Declared individual-house duct area requires an airtightness test at reception (§6.2.3.4 footnote), including zero area.');
      }
      area = nonnegative(input.ducts.area, 'declared duct area in m²');
      heatedFraction = nonnegative(input.ducts.heatedVolumeLeakageFraction, 'heated-volume leakage fraction');
      if (heatedFraction > 1) throw new Error('Heated-volume leakage fraction must not exceed 1.');
      break;
    default: throw new Error('Installed residential mouth requires an explicit supported duct-area branch.');
  }
  const exceeded = nonnegative(overrunFactor * regulated, 'Cdep-adjusted flow');
  // ✅ Table60: mechanical single/double-flow is high pressure, MI80Pa; zero-flow
  // exception directly below Table59. Printed exponent is .667, not 2/3.
  const ductPressurePa = exceeded === 0 ? 0 : input.usage === 'COLLECTIVE_HOUSING' ? 160 : 80;
  const leakage = 3600 * NETWORK_LEAKAGE[input.leakageClass] * area * Math.pow(ductPressurePa, .667);
  const groupFlow = nonnegative(exceeded + heatedFraction * leakage, 'calculated group flow');
  const fanFlow = nonnegative(exceeded + leakage, 'calculated fan flow');
  const sign = input.direction === 'EXTRACT' ? -1 : 1;
  return {
    groupId: input.groupId, systemId: input.systemId, mouthId: input.mouthId,
    direction: input.direction, overrunFactor, ductAreaM2: area, ductPressurePa,
    heatedVolumeLeakageFraction: heatedFraction,
    outsideHeatedVolumeDuctAreaM2: area * (1 - heatedFraction),
    regulatedFlow: cubicMetersPerHour(regulated), networkLeakageFlow: cubicMetersPerHour(leakage),
    groupFlow: cubicMetersPerHour(groupFlow), fanFlow: cubicMetersPerHour(fanFlow),
    signedGroupFlowM3PerHour: sign * groupFlow,
    signedFanFlowM3PerHour: sign * fanFlow,
  };
}
