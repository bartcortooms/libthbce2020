/** REQ-027 / AMB-023 / AMB-042 / AMB-048 / AMB-055: bounded manual Th-D bays. */
import { UsageType, type NoiseZone, type ProtectedPmAirPassageClass } from '../building/types.js';
import { HOURS_PER_YEAR, scenarioTime } from '../calendar/conventional-calendar.js';
import { SimulationMode } from '../modes/types.js';
import type { UsageWithBlinds } from '../solar/gpm-families.js';
import { figure34UsageParameters } from '../solar/gpm-constants.js';
import { type Area, type Kelvin, type KelvinDifference, kelvinToCelsius, kelvinDifference, squareMeters } from '../../utils/units.js';
import { computeCpr, DELTA_THETA_EXT_INT_MANUAL_C, OPENING_WIDTH_C, THETA_EI_SEUIL_BAS_C, THETA_EI_SEUIL_HAUT_C } from './bay-opening.js';
import { computeBayEffectiveMaximumOpening } from './pm-air-passage.js';

/**
 * @source 🔧 AMB-055. Annexe III §5.13.3.1.1 requires physical closure during
 * absence. It leaves the Th-D memory transition unspecified, so retain the temperature state.
 */
export const DH_BAY_ABSENCE_MEMORY_CONVENTION = 'engineering:AMB-055:resume-temperature-only-memory' as const;

/** A set of admissible latent ratios, never an assigned physical opening. */
export interface DhBayOpeningState {
  readonly groupId: string;
  readonly bayId: string;
  readonly endHour: number;
  readonly interval: { readonly lower: number; readonly upper: number };
}

/** Actual same-hour PM1 producer output; no missing closure or class fallback. */
export type DhBayOpeningProtection = 'NONE' | {
  readonly kind: 'MANUAL_PM1';
  readonly groupId: string;
  readonly bayId: string;
  readonly endHour: number;
  readonly rprot: number;
  readonly pmClass: ProtectedPmAirPassageClass;
};

/** Our own hypotheses for a comparison of DH. The published method takes none. */
export interface WindowHypotheses {
  /** Eqs. 242 and 243 without the term Δθconf_adapt. */
  readonly atSetpoint: boolean;
  /** Figure 62 in all hours with people at home, in place of AMB-042. */
  readonly followNight: boolean;
}

export interface DhBayOpeningControlInput {
  readonly hypotheses?: WindowHypotheses | undefined;
  readonly mode: SimulationMode.TH_D;
  readonly usage: UsageWithBlinds;
  readonly protection: DhBayOpeningProtection;
  readonly groupId: string;
  readonly bayId: string;
  readonly endHour: number;
  readonly previous: DhBayOpeningState;
  readonly previousOperative: { readonly endHour: number; readonly temperature: Kelvin };
  readonly legalHour: number;
  readonly occupied: boolean;
  readonly isHeatingSeasonWithoutCooling: boolean;
  readonly occupiedCoolingSetpoint: Kelvin;
  /** Uncorrected θop_conf_ch, not terminal DH or an equipment-shifted limit. */
  readonly rawComfortLimit: Kelvin;
  /** Whether the day is in the adaptive comfort period, from the running mean outdoor temperature (§3.1.3, p. 32). */
  readonly adaptiveComfortPeriod: boolean;
  readonly outdoorTemperature: Kelvin;
  readonly noiseZone: NoiseZone;
  /** Eq238: whole bay area × independently authored global opening fraction. */
  readonly maximumOpeningArea: Area;
}

export interface DhBayOpeningControlResult {
  readonly state: DhBayOpeningState;
  readonly openingArea: Area;
  /** Eq240 demand can remain nonunique even when the PM cap identifies area. */
  readonly requestedRatioInterval: { readonly lower: number; readonly upper: number };
  readonly requestedAreaInterval: { readonly lower: Area; readonly upper: Area };
  readonly effectiveMaximumOpeningArea: Area;
  readonly cpr: number;
  readonly modExt: number;
  readonly multiplier: number;
  readonly adaptiveOffset: KelvinDifference;
}

function requireIdentity(input: { readonly groupId: string; readonly bayId: string }): void {
  if (!input || typeof input.groupId !== 'string' || !input.groupId.trim() ||
      typeof input.bayId !== 'string' || !input.bayId.trim()) {
    throw new Error('DH opening control requires explicit group and bay identity.');
  }
}

function state(groupId: string, bayId: string, endHour: number, lower: number, upper: number): DhBayOpeningState {
  return Object.freeze({ groupId, bayId, endHour, interval: Object.freeze({ lower, upper }) });
}

/**
 * @source 🔧 REQ-027: the source supplies no first ratio. Omission retains
 * the entire admissible set [0,1]; a caller-authored predecessor supplies
 * an exact point, never a selected default or an extra stationary unknown.
 */
export function createDhBayOpeningInitialState(input: {
  readonly groupId: string;
  readonly bayId: string;
  readonly initialTemperatureOnlyRatio?: number;
}): DhBayOpeningState {
  requireIdentity(input);
  const ratio = input.initialTemperatureOnlyRatio;
  if (ratio === undefined) return state(input.groupId, input.bayId, 0, 0, 1);
  if (!Number.isFinite(ratio) || ratio < 0 || ratio > 1) {
    throw new Error(`DH opening '${input.bayId}' initial temperature-only ratio must be finite within [0,1].`);
  }
  return state(input.groupId, input.bayId, 0, ratio, ratio);
}

function temperatureC(value: Kelvin, name: string): number {
  if (!Number.isFinite(value)) throw new Error(`DH opening ${name} must be finite Kelvin.`);
  return kelvinToCelsius(value);
}

/**
 * @source ✅ Annexe III §5.13.3.1 Eq240, Figure61/Eq241, Table42,
 * Figure62/Eqs242–243; §13.5.3.4 Eq2546.
 * §5.12 Table40/Eq239 and §5.13.3.2.5 Eqs248–250 cap the requested
 * area, including the explicitly zero-cap case, without altering hysteresis.
 * AMB-048: the offset is 0 on days outside the adaptive comfort period, as the
 * sentence under Eq. 2546 says (p. 1402). The equation itself shows no test.
 *
 * Pure next-step proposal: an unsupported physical area throws before any
 * state publication. The annual owner commits only a successful thermal hour.
 */
export function computeDhBayOpeningControl(input: DhBayOpeningControlInput): DhBayOpeningControlResult {
  if (!input || input.mode !== SimulationMode.TH_D) throw new Error('DH opening requires Th-D.');
  return computeResidentialBayOpeningControl(input);
}

export type ThCBayOpeningControlInput = Omit<DhBayOpeningControlInput, 'mode' | 'rawComfortLimit' | 'adaptiveComfortPeriod' | 'hypotheses'> & {
  readonly mode: SimulationMode.TH_C;
};

/** REQ-060, AMB-055: explicit Th-C memory, without the mode-only Th-D adaptive offset. */
export function computeThCBayOpeningControl(input: ThCBayOpeningControlInput): DhBayOpeningControlResult {
  if (!input || input.mode !== SimulationMode.TH_C || input.previous?.interval?.lower !== input.previous?.interval?.upper) {
    throw new Error('Th-C opening requires Th-C and an explicit point-valued predecessor.');
  }
  return computeResidentialBayOpeningControl(input);
}

const usagesWithWindows: ReadonlySet<UsageType> = new Set([UsageType.SINGLE_FAMILY_HOUSE, UsageType.COLLECTIVE_HOUSING, UsageType.OFFICE]);

function isInAdaptivePeriod({ adaptiveComfortPeriod }: DhBayOpeningControlInput): boolean {
  if (typeof adaptiveComfortPeriod !== 'boolean') throw new Error('DH opening requires the explicit adaptive comfort period of its day.');
  return adaptiveComfortPeriod;
}

function computeResidentialBayOpeningControl(input: DhBayOpeningControlInput | ThCBayOpeningControlInput): DhBayOpeningControlResult {
  requireIdentity(input);
  if ((input.mode !== SimulationMode.TH_D && input.mode !== SimulationMode.TH_C) || !usagesWithWindows.has(input.usage)) {
    throw new Error('DH opening control supports only explicit Th-D or Th-C manual bays of homes and offices.');
  }
  if (!Number.isSafeInteger(input.endHour) || input.endHour < 1 || input.endHour > HOURS_PER_YEAR ||
      !input.previous || input.previous.groupId !== input.groupId || input.previous.bayId !== input.bayId ||
      input.previous.endHour !== input.endHour - 1) {
    throw new Error(`DH opening '${input.bayId}' requires its own immediately preceding state and endHour within 1..${HOURS_PER_YEAR}.`);
  }
  const prior = input.previous.interval;
  if (!prior || !Number.isFinite(prior.lower) || !Number.isFinite(prior.upper) ||
      prior.lower < 0 || prior.upper > 1 || prior.lower > prior.upper) {
    throw new Error(`DH opening '${input.bayId}' requires an ordered admissible interval within [0,1].`);
  }
  if (input.legalHour !== scenarioTime(input.endHour - 1).hourOfDay) {
    throw new Error('DH opening legal hour must match the physical endHour through the conventional calendar.');
  }
  if (typeof input.occupied !== 'boolean' || typeof input.isHeatingSeasonWithoutCooling !== 'boolean') {
    throw new Error('DH opening requires explicit occupation and own-group heating-season booleans.');
  }
  if (!input.previousOperative || input.previousOperative.endHour !== input.endHour - 1) {
    throw new Error('DH opening requires its immediately preceding corrected final operative endpoint.');
  }
  const operativeC = temperatureC(input.previousOperative.temperature, 'operative predecessor');
  const outdoorC = temperatureC(input.outdoorTemperature, 'outdoor temperature');
  const coolingC = temperatureC(input.occupiedCoolingSetpoint, 'occupied normal cooling setpoint');
  // ✅ §13.5.3.4 limits this offset to Th-D; Th-C Eqs242–243 have no adaptive term.
  const hypotheses = input.mode === SimulationMode.TH_D ? input.hypotheses : undefined;
  const adaptiveOffset = kelvinDifference(input.mode === SimulationMode.TH_D && isInAdaptivePeriod(input) && !hypotheses?.atSetpoint
    ? Math.max(0, temperatureC(input.rawComfortLimit, 'raw discomfort limit') - coolingC) : 0);
  if (!Number.isFinite(input.maximumOpeningArea) || input.maximumOpeningArea <= 0) {
    throw new Error('DH opening maximum area must be explicit finite positive m²; fixed bays are excluded by the caller.');
  }
  const protection = input.protection;
  if (protection !== 'NONE' && (!protection || protection.kind !== 'MANUAL_PM1' ||
      protection.groupId !== input.groupId || protection.bayId !== input.bayId || protection.endHour !== input.endHour)) {
    throw new Error('DH opening protection requires explicit NONE or an owned same-hour MANUAL_PM1 record.');
  }
  const effectiveMaximumOpeningArea = computeBayEffectiveMaximumOpening(input.maximumOpeningArea,
    protection === 'NONE' ? { kind: 'no-protection' }
      : { kind: 'protected', rprot: protection.rprot, pmClass: protection.pmClass });
  const cpr = computeCpr(input.legalHour, input.noiseZone, input.isHeatingSeasonWithoutCooling, input.occupied);
  const openingUpperC = coolingC + adaptiveOffset + (input.isHeatingSeasonWithoutCooling ? 1 : -1);
  const openingLowerC = openingUpperC - OPENING_WIDTH_C; // 🔧 AMB-217
  const closingUpperC = openingUpperC - 2;
  const closingLowerC = openingUpperC - 3;
  let lower: number;
  let upper: number;
  if (!input.occupied) {
    // AMB-055. Th-D and Th-C preserve the temperature-memory
    // interval during absence. Eq. 240 closes the bay without evaluating Figure 62.
    lower = prior.lower;
    upper = prior.upper;
  } else if (hypotheses?.followNight || (input.legalHour > 7 && input.legalHour < 23)) {
    const floor = operativeC <= openingLowerC ? 0
      : operativeC >= openingUpperC ? 1 : (operativeC - openingLowerC) / OPENING_WIDTH_C;
    const ceiling = operativeC <= closingLowerC ? 0
      : operativeC >= closingUpperC ? 1 : operativeC - closingLowerC;
    // AMB-166: exact image of a monotone Figure62 map; no sampled initial ratios.
    lower = Math.min(ceiling, Math.max(prior.lower, floor));
    upper = Math.min(ceiling, Math.max(prior.upper, floor));
  } else {
    // AMB-042. In occupied night hours Th-D and Th-C carry the latent state.
    // Th-B evaluates Figure 62 during all occupied hours.
    lower = prior.lower;
    upper = prior.upper;
  }
  // Figure61, WITHOUT Th-B's cooling-authorization or θiifr−1 caps. AMB-162: shut at exactly the limit.
  const exteriorUpperC = operativeC - DELTA_THETA_EXT_INT_MANUAL_C;
  const modExt = outdoorC <= THETA_EI_SEUIL_BAS_C || outdoorC >= exteriorUpperC ? 0
    : outdoorC >= THETA_EI_SEUIL_HAUT_C ? 1
      : (outdoorC - THETA_EI_SEUIL_BAS_C) / (THETA_EI_SEUIL_HAUT_C - THETA_EI_SEUIL_BAS_C);
  const multiplier = (input.occupied ? 1 : 0) * figure34UsageParameters(input.usage).pocc * cpr * modExt;
  const requestedRatioInterval = Object.freeze({ lower: multiplier * lower, upper: multiplier * upper });
  const requestedAreaInterval = Object.freeze({
    lower: squareMeters(requestedRatioInterval.lower * input.maximumOpeningArea),
    upper: squareMeters(requestedRatioInterval.upper * input.maximumOpeningArea),
  });
  // Eqs248–249: min(requested, cap), not requested multiplied by a PM fraction.
  // The zero-cap note gives zero physical area without a 0/0 ratio. Equality
  // identifies only this hour's area; the latent interval is never collapsed.
  const areaLower = Math.min(requestedAreaInterval.lower, effectiveMaximumOpeningArea);
  const areaUpper = Math.min(requestedAreaInterval.upper, effectiveMaximumOpeningArea);
  if (areaLower !== areaUpper) {
    throw new Error(`Unsupported DH opening '${input.bayId}' at endHour ${input.endHour}: unresolved latent interval [${lower},${upper}] gives distinct areas [${areaLower},${areaUpper}] m².`);
  }
  return { state: state(input.groupId, input.bayId, input.endHour, lower, upper),
    openingArea: squareMeters(areaLower), requestedRatioInterval, requestedAreaInterval,
    effectiveMaximumOpeningArea, cpr, modExt, multiplier, adaptiveOffset };
}
