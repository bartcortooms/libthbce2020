/** REQ-047 / AMB-047: literal Th-D Eqs353/357 histories from accepted daily endpoints. */
import { HOURS_PER_YEAR } from '../calendar/conventional-calendar.js';
import { type Kelvin, celsius, celsiusToKelvin, kelvinToCelsius } from '../../utils/units.js';
import { requireDhTemperature } from './dh-inertia.js';

export type DhAdditionalInertiaKind = 'sequential' | 'annual';

/** @source ✅ Annexe III §5.21.3.10 Eqs353/357; Eq315 gives Nbjseq=14 days. */
const HISTORY_DIVISORS = { sequential: 24, annual: 24 * 14 } as const;
/** @source ✅ Annexe III notes following Eqs353/357, distinct history inputs in °C. */
const INITIAL_HISTORY_C = { sequential: 18, annual: 19 } as const;
/**
 * @source ✅ Annexe III §5.21.3.10 notes following Eqs354/358: both nodes start at18°C.
 * AMB-047 assigns this prescribed start to the first recurrence's predecessor;
 * it is not a stationary unknown or the annual history's19°C initialization.
 */
export const DH_ADDITIONAL_INERTIA_INITIAL_TEMPERATURE: Kelvin = celsiusToKelvin(celsius(18));

function requireKind(kind: DhAdditionalInertiaKind): void {
  if (kind !== 'sequential' && kind !== 'annual') {
    throw new Error('DH inertia history requires an explicit sequential or annual kind.');
  }
}

/** Source-prescribed first24h / first336h history, also frozen during startup trials. */
export function initialDhAdditionalInertiaHistoryMean(kind: DhAdditionalInertiaKind): Kelvin {
  requireKind(kind);
  return celsiusToKelvin(celsius(INITIAL_HISTORY_C[kind]));
}

export interface DhDailyMassHistoryEndpoint {
  readonly groupId: string;
  readonly endHour: number;
  readonly dailyMass: Kelvin;
}

/**
 * A bounded single-group history, independent of numerical/trial evaluations.
 * Reads never advance it. Only the caller's accepted daily endpoint is pushed;
 * extra-node temperatures and their first recurrence remain separate owners.
 */
export class DhAdditionalInertiaHistory {
  private readonly groupId: string;
  private lastEndHour = 0;
  private readonly dailyMassC: number[];

  constructor(input: { readonly groupId: string; readonly initialDailyMass: Kelvin }) {
    if (!input || typeof input.groupId !== 'string' || !input.groupId.trim()) {
      throw new Error('DH inertia history requires an identified group and its actual daily endpoint0.');
    }
    this.groupId = input.groupId;
    this.dailyMassC = [kelvinToCelsius(requireDhTemperature(input.initialDailyMass, 'initial daily mass endpoint0'))];
  }

  private requireNextHour(endHour: number): void {
    if (!Number.isSafeInteger(endHour) || endHour < 1 || endHour > HOURS_PER_YEAR ||
        endHour !== this.lastEndHour + 1) {
      throw new Error(`DH inertia history for '${this.groupId}' requires next contiguous endHour ${this.lastEndHour + 1} within 1..${HOURS_PER_YEAR}; received ${String(endHour)}.`);
    }
  }

  /**
   * @source ✅ Annexe III §5.21.3.10 Eqs353/357 and their initialization notes.
   * AMB-047 retains inclusive bounds: h25 uses endpoints0..24 divided by24;
   * h337 uses0..336 divided by336. This is not a normalized arithmetic mean.
   * Celsius is essential: the weights do not sum to one, so Kelvin averaging
   * would introduce a spurious offset. Convert only the final result to Kelvin.
   */
  getHistoryMean(kind: DhAdditionalInertiaKind, endHour: number): Kelvin {
    requireKind(kind);
    this.requireNextHour(endHour);
    const divisor = HISTORY_DIVISORS[kind];
    if (endHour <= divisor) return initialDhAdditionalInertiaHistoryMean(kind);
    const count = divisor + 1;
    if (this.dailyMassC.length < count) throw new Error('DH inertia history is missing a required accepted daily endpoint.');
    let sumC = 0;
    for (let index = this.dailyMassC.length - count; index < this.dailyMassC.length; index++) {
      sumC += this.dailyMassC[index];
    }
    const meanC = sumC / divisor;
    if (!Number.isFinite(meanC)) throw new Error('DH inertia Celsius history is not finitely representable.');
    // Preserve the ordinary physical-temperature refusal; never clip the
    // literal equation's result or silently normalize by the sample count.
    return celsiusToKelvin(celsius(meanC));
  }

  /** Commit exactly one actual endpoint after successful thermal/emission evaluation. */
  push(endpoint: DhDailyMassHistoryEndpoint): void {
    if (!endpoint || endpoint.groupId !== this.groupId) {
      throw new Error(`DH inertia endpoint ownership must match group '${this.groupId}'.`);
    }
    this.requireNextHour(endpoint.endHour);
    const temperatureC = kelvinToCelsius(requireDhTemperature(endpoint.dailyMass, 'accepted daily mass endpoint'));
    // All validation precedes mutation, so a rejected attempt leaves the same
    // expected hour and history available for a corrected accepted endpoint.
    this.dailyMassC.push(temperatureC);
    if (this.dailyMassC.length > HISTORY_DIVISORS.annual + 1) this.dailyMassC.shift();
    this.lastEndHour = endpoint.endHour;
  }
}
