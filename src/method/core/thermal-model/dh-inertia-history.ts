/** REQ-047 / AMB-047: literal Th-D Eqs353/357 histories from accepted daily endpoints. */
import { HOURS_PER_YEAR } from '../calendar/conventional-calendar.js';
import { type Kelvin, celsius, celsiusToKelvin, kelvinToCelsius } from '../../utils/units.js';
import { requireDhTemperature } from './dh-inertia.js';

export type DhAdditionalInertiaKind = 'sequential' | 'annual';
/**
 * AMB-319: the yearly mass follows a mean over 336 places. Once they are full, every hour moves all values one place to the front, the last
 * place keeps its value, and the new temperature goes to place 14, not to the last one. So 14 places have the last 14 hours, and the other
 * 322 fill up with the temperature of hour 336 of the year. The two-week mass keeps its printed mean.
 */
export type SlowStorageStandsStill = 'OWN_HYPOTHESIS:SLOW_STORAGE_STANDS_STILL';
const MOVING_HOURS = 14;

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
  private readonly standsStill: boolean;
  /** AMB-319: the sum of places 15 to 336, °C, and the temperature of hour 336, which stays in the last one. */
  private keptC = 0;
  private lastPlaceC = 0;

  constructor(input: { readonly groupId: string; readonly initialDailyMass: Kelvin; readonly rule?: SlowStorageStandsStill | undefined }) {
    if (!input || typeof input.groupId !== 'string' || !input.groupId.trim()) {
      throw new Error('DH inertia history requires an identified group and its actual daily endpoint0.');
    }
    this.groupId = input.groupId;
    this.standsStill = input.rule !== undefined;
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
    if (this.standsStill && kind === 'annual') return this.meanThatStandsStill(divisor);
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

  /** AMB-319. In places 1 to 14 the hours from 337 replace the hours 1 to 14, one by one. */
  private meanThatStandsStill(divisor: number): Kelvin {
    const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);
    const recent = Math.min(this.lastEndHour - divisor, MOVING_HOURS);
    // The history has the hours up to the last one, so hour n stands n − lastEndHour − 1 from its end.
    const first = this.dailyMassC.length - 1 - this.lastEndHour;
    const front = [...this.dailyMassC.slice(first + recent + 1, first + MOVING_HOURS + 1), ...(recent ? this.dailyMassC.slice(-recent) : [])];
    return celsiusToKelvin(celsius((this.keptC + sum(front)) / divisor));
  }

  /** AMB-319: places 15 to 336 fill up, and then lose their first value each hour and repeat the last. */
  private fillPlaces(endHour: number, temperatureC: number): void {
    const places = HISTORY_DIVISORS.annual, kept = places - MOVING_HOURS;
    if (endHour > MOVING_HOURS && endHour <= places) this.keptC += temperatureC;
    if (endHour === places) this.lastPlaceC = temperatureC;
    // The value that leaves is 322 hours old. From hour 658 on it is that of hour 336 itself.
    if (endHour > places && endHour - kept < places) this.keptC += this.lastPlaceC - this.dailyMassC[this.dailyMassC.length - 1 - kept];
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
    this.fillPlaces(endpoint.endHour, temperatureC);
    this.lastEndHour = endpoint.endHour;
  }
}
