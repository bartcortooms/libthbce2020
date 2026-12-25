/** REQ-052: group water balance, without a cooling/dehumidification emitter. */
import {
  type CubicMeters, type KilogramsPerCubicMeter, type KilogramsPerKilogram,
  kilogramsPerKilogram,
} from '../../utils/units.js';

export interface DhMoistureEndpoint {
  readonly groupId: string;
  readonly endHour: number;
  readonly humidity: KilogramsPerKilogram;
}

export interface DhMoistureInlet {
  readonly id: string;
  /** Q_maj from the actual §5.6 flow producer, kg/s. */
  readonly massFlowKgPerS: number;
  /** Actual inlet water content; conventional site correction can be signed. */
  readonly humidityKgPerKg: number;
}

export interface DhMoistureHourInput {
  readonly groupId: string;
  readonly endHour: number;
  readonly previous: DhMoistureEndpoint;
  readonly volume: CubicMeters;
  readonly previousAirDensity: KilogramsPerCubicMeter;
  readonly inlets: readonly DhMoistureInlet[];
  /** Eq.830 occupants plus admitted process sources, excluding direct kitchen/WC extraction. */
  readonly internalProductionKgPerS: number;
  /**
   * AMB-064 (R2): no cooling emitter with local fans (Gest_VCV > 0) is admitted, so Q_m_recirc_eff = 0,
   * Eq834 holds and Q_sys_lat = 0 (Eqs836/838); a dehumidification kernel (Eqs819–823, 829–838) does not exist.
   */
  readonly dehumidification: 'NONE';
}

export interface DhMoistureHourResult {
  readonly endpoint: DhMoistureEndpoint;
  readonly meanHumidity: KilogramsPerKilogram;
  readonly incomingWaterKg: number;
  readonly internalWaterKg: number;
  /** Eq829 equal incoming/outgoing dry-air flow convention, integrated over the hour. */
  readonly outgoingWaterKg: number;
  readonly storedWaterChangeKg: number;
}

/** Calculated Eq834 water, for either sign; never a caller's initial humidity. The value keeps the older number 835. */
export const BBIO_CALCULATED_WATER_PROVENANCE = 'annex-iii-bbio-eq835-calculated-water' as const;
export type BbioCalculatedWater = number & { readonly __brand: 'BbioCalculatedWater' };

export function bbioCalculatedWater(value: number): BbioCalculatedWater {
  if (!Number.isFinite(value)) throw new Error('Calculated Bbio water must be finite kg/kg.');
  return value as BbioCalculatedWater;
}

export interface BbioMoistureEndpoint extends Omit<DhMoistureEndpoint, 'humidity'> {
  readonly humidity: BbioCalculatedWater;
  readonly humidityProvenance: typeof BBIO_CALCULATED_WATER_PROVENANCE;
}
export type BbioMoisturePrevious = DhMoistureEndpoint | BbioMoistureEndpoint;
export interface BbioMoistureHourInput extends Omit<DhMoistureHourInput, 'previous'> {
  readonly previous: BbioMoisturePrevious;
}
export interface BbioMoistureHourResult extends Omit<DhMoistureHourResult, 'endpoint' | 'meanHumidity'> {
  readonly endpoint: BbioMoistureEndpoint;
  readonly meanHumidity: BbioCalculatedWater;
}

function nonnegative(value: number, name: string): number {
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`DH moisture requires finite nonnegative ${name}; received ${String(value)}.`);
  }
  return value;
}

/**
 * @source ✅ Annexe III §8.3.3.1–.3, Eqs829–834, no dehumidification;
 * §13.5.3.1 disables air conditioning in Th-D.
 * AMB-039: no initial value is invented here; startup is a separate explicit policy.
 * The zero-inlet branch is the exact Eq829 limit, not a replacement flow.
 */
export function calculateDhMoistureHour(input: DhMoistureHourInput): DhMoistureHourResult {
  const result = evaluateMoistureHour(input, false);
  return { ...result,
    endpoint: { ...result.endpoint, humidity: kilogramsPerKilogram(result.endpoint.humidity) },
    meanHumidity: kilogramsPerKilogram(result.meanHumidity) };
}

/**
 * @source ✅ Annexe III §8.3.3.3 Eq834 and its h+1/Eq132 note.
 * Conventional site water can be signed. This calculated continuation does
 * not change the caller's nonnegative initial state or the generic C/D entry.
 */
export function calculateBbioMoistureHour(input: BbioMoistureHourInput): BbioMoistureHourResult {
  const result = evaluateMoistureHour(input, true);
  return { ...result,
    endpoint: { ...result.endpoint, humidity: bbioCalculatedWater(result.endpoint.humidity),
      humidityProvenance: BBIO_CALCULATED_WATER_PROVENANCE },
    meanHumidity: bbioCalculatedWater(result.meanHumidity) };
}

/** One arithmetic path; the two entry contracts retain distinct output domains. */
function evaluateMoistureHour(input: BbioMoistureHourInput, calculatedBbio: boolean) {
  if (!input || typeof input.groupId !== 'string' || input.groupId.trim().length === 0 ||
      !Number.isInteger(input.endHour) || input.endHour < 1 || input.endHour > 8760 ||
      input.dehumidification !== 'NONE') { // AMB-064: dehumidifying emitters are refused upstream.
    throw new Error('DH moisture requires a group, end-hour 1..8760 and explicit NONE dehumidification.');
  }
  if (input.previous?.groupId !== input.groupId || input.previous.endHour !== input.endHour - 1) {
    throw new Error('DH moisture requires the same group’s immediately preceding endpoint.');
  }
  let previous: number;
  if (calculatedBbio && 'humidityProvenance' in input.previous) {
    if (input.previous.humidityProvenance !== BBIO_CALCULATED_WATER_PROVENANCE || input.previous.endHour === 0) {
      throw new Error('Bbio moisture requires an actual calculated predecessor after its nonnegative initial state.');
    }
    previous = bbioCalculatedWater(input.previous.humidity);
  } else previous = nonnegative(input.previous.humidity, 'previous humidity kg/kg');
  const volume = nonnegative(input.volume, 'group volume m³');
  const density = nonnegative(input.previousAirDensity, 'previous density kg/m³');
  if (volume === 0 || density === 0) throw new Error('DH moisture requires positive volume and air density.');
  const production = nonnegative(input.internalProductionKgPerS, 'internal water production kg/s');
  if (!Array.isArray(input.inlets)) throw new Error('DH moisture requires an explicit inlet list.');
  const ids = new Set<string>();
  let flow = 0;
  let water = 0;
  for (const inlet of input.inlets) {
    if (!inlet || typeof inlet.id !== 'string' || inlet.id.trim().length === 0 || ids.has(inlet.id)) {
      throw new Error('DH moisture inlet identities must be nonempty and unique.');
    }
    ids.add(inlet.id);
    const massFlow = nonnegative(inlet.massFlowKgPerS, 'inlet mass flow kg/s');
    if (!Number.isFinite(inlet.humidityKgPerKg)) throw new Error('DH moisture inlet water content must be finite.');
    flow += massFlow;
    water += massFlow * inlet.humidityKgPerKg;
  }
  const airMass = volume * density;
  // ✅ One hour, Eq834. These are source arithmetic identities, not missing-input defaults.
  const durationS = 3600;
  let finalHumidity: number;
  let meanHumidity: number;
  if (flow === 0) {
    const increase = production * durationS / airMass;
    finalHumidity = previous + increase;
    meanHumidity = previous + increase / 2;
  } else {
    const x = flow * durationS / airMass;
    const equilibrium = (water + production) / flow;
    const difference = equilibrium - previous;
    finalHumidity = previous + difference * -Math.expm1(-x);
    // 🔧 Stable evaluation of 1-(1-exp(-x))/x near zero; numerical algebra only.
    const meanFraction = x < 1e-4
      ? x * (1 / 2 + x * (-1 / 6 + x * (1 / 24 + x * (-1 / 120 + x / 720))))
      : 1 + Math.expm1(-x) / x;
    meanHumidity = previous + difference * meanFraction;
  }
  if (calculatedBbio) {
    bbioCalculatedWater(finalHumidity);
    bbioCalculatedWater(meanHumidity);
  } else {
    nonnegative(finalHumidity, 'calculated endpoint humidity');
    nonnegative(meanHumidity, 'calculated mean humidity');
  }
  const incomingWaterKg = water * durationS;
  const internalWaterKg = production * durationS;
  const outgoingWaterKg = flow * meanHumidity * durationS;
  const storedWaterChangeKg = airMass * (finalHumidity - previous);
  if (![incomingWaterKg, internalWaterKg, outgoingWaterKg, storedWaterChangeKg].every(Number.isFinite)) {
    throw new Error('DH moisture balance overflowed its finite input domain.');
  }
  return {
    endpoint: { groupId: input.groupId, endHour: input.endHour, humidity: finalHumidity },
    meanHumidity, incomingWaterKg, internalWaterKg,
    outgoingWaterKg, storedWaterChangeKg,
  };
}
