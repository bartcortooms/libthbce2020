/** REQ-058: explicit-checkpoint base-only direct Joule ECS storage, §§9.9–9.10. */
import { type Kelvin, type Watts, type WattHours, type WattsPerKelvin,
  kelvin, kelvinToCelsius, watts, wattHours, wattsPerKelvin } from '../../utils/units.js';

/** Actual tank/drawn water litres, deliberately distinct from mixed40°C litres. */
export type HotWaterLitres = number & { readonly __brand: 'HotWaterLitres' };
export type DhStorageTemperatures = readonly [Kelvin, Kelvin, Kelvin, Kelvin];
interface StorageOwner {
  readonly tankId: string;
  readonly groupId: string;
  readonly generationId: string;
}
interface DirectJouleStorageCommon extends StorageOwner {
  readonly kind: 'BASE_ONLY_DIRECT_JOULE_ECS_TANK';
  readonly volume: HotWaterLitres;
  readonly maximumTemperature: Kelvin;
}
/** Explicit actual Joule tank nature; source status is an English API election. The default is in Table 282 (p. 1091).
 * The status says 283, the number of an older edition, and keeps its name. */
export type DhDirectJouleStorageSystem = DirectJouleStorageCommon & (
  { readonly lossStatus: 'CERTIFIED' | 'JUSTIFIED'; readonly lossCoefficient: WattsPerKelvin; readonly orientation?: never }
  | { readonly lossStatus: 'SOURCE_DEFAULT_TABLE_283_JOULE'; readonly orientation: 'HORIZONTAL' | 'VERTICAL'; readonly lossCoefficient?: never });
export interface JouleTankStandingLossProvenance {
  readonly lossStatus: 'SOURCE_DEFAULT_TABLE_283_JOULE';
  readonly orientation: 'HORIZONTAL' | 'VERTICAL';
  readonly volume: HotWaterLitres;
  readonly dailyStandingLossKwh: number;
  readonly effectiveLossCoefficient: WattsPerKelvin;
  /** Table 282 (p. 1091). The value keeps the older number. */
  readonly source: 'ANNEXE_III_9.9.3.1_TABLE_283_EQ_1768';
}
/** Boundary failure identifies the actual declaration field, not unrelated kernel execution. */
export class JouleTankLossInputError extends Error {
  constructor(readonly code: 'MISSING_INPUT' | 'INVALID_DECLARATION',
    readonly operand: 'volume' | 'lossStatus' | 'lossCoefficient' | 'orientation', message: string) {
    super(message); this.name = 'JouleTankLossInputError';
  }
}
/** ✅ REQ-058: Table282 (A40357), Eq1768 (A40366); Qpr kWh/day → W/K once. */
export function resolveJouleTankStandingLoss(system: { readonly volume: unknown; readonly lossStatus: unknown; readonly lossCoefficient?: unknown; readonly orientation?: unknown }) {
  function fail(operand: JouleTankLossInputError['operand'], value: unknown, message: string): never {
    throw new JouleTankLossInputError(value === undefined || value === null ? 'MISSING_INPUT' : 'INVALID_DECLARATION', operand, message);
  }
  if (typeof system.volume !== 'number' || !Number.isFinite(system.volume) || system.volume <= 0) fail('volume', system.volume, 'Joule tank requires actual positive total litres.');
  if (system.lossStatus === 'SOURCE_DEFAULT_TABLE_283_JOULE') {
    if (system.lossCoefficient !== undefined || Object.prototype.hasOwnProperty.call(system, 'lossCoefficient'))
      throw new JouleTankLossInputError('INVALID_DECLARATION', 'lossCoefficient', 'Source Table282 tank cannot also enter a loss coefficient.');
    if (system.orientation !== 'HORIZONTAL' && system.orientation !== 'VERTICAL')
      fail('orientation', system.orientation, 'Source Table282 tank requires actual HORIZONTAL or VERTICAL orientation.');
    const dailyStandingLossKwh = system.orientation === 'HORIZONTAL' ? .939 + .0104 * system.volume
      : system.volume >= 75 ? .224 + .0663 * system.volume ** (2 / 3) : .1474 + .0719 * system.volume ** (2 / 3);
    const sourceUa = dailyStandingLossKwh * 1000 / (45 * 24);
    if (!Number.isFinite(sourceUa)) fail('volume', system.volume, 'Actual litres produce an unrepresentable Table282 loss coefficient.');
    const effectiveLossCoefficient = wattsPerKelvin(sourceUa);
    const provenance: JouleTankStandingLossProvenance = Object.freeze({ lossStatus: system.lossStatus,
      orientation: system.orientation, volume: hotWaterLitres(system.volume), dailyStandingLossKwh, effectiveLossCoefficient,
      source: 'ANNEXE_III_9.9.3.1_TABLE_283_EQ_1768' });
    return { effectiveLossCoefficient, provenance };
  }
  if (system.lossStatus !== 'CERTIFIED' && system.lossStatus !== 'JUSTIFIED')
    fail('lossStatus', system.lossStatus, 'Joule tank requires an explicit measured or source Table282 loss status.');
  if (system.orientation !== undefined) fail('orientation', system.orientation, 'Measured Joule tank cannot also elect a source orientation.');
  if (typeof system.lossCoefficient !== 'number' || !Number.isFinite(system.lossCoefficient) || system.lossCoefficient < 0)
    fail('lossCoefficient', system.lossCoefficient, 'Measured Joule tank requires a finite nonnegative entered W/K coefficient.');
  return { effectiveLossCoefficient: wattsPerKelvin(finite(system.lossCoefficient *
    (system.lossStatus === 'CERTIFIED' ? 1 : 1.1), 'effective loss coefficient')), provenance: undefined };
}
export interface DhStorageCheckpoint extends StorageOwner {
  readonly endHour: number;
  /** Bottom1 through top4; an actual completed, mixed/capped checkpoint. */
  readonly temperatures: DhStorageTemperatures;
}
export interface DhDirectJouleStoragePlanInput extends StorageOwner {
  readonly endHour: number;
  readonly previous: DhStorageCheckpoint;
  readonly generationAmbient: Kelvin;
  readonly enteringWater: Kelvin;
  readonly downstreamTarget: Kelvin;
  /** Generation owns fresh+carry assembly; this component never adds carry again. */
  readonly requestedDrawEnergyIncludingCarry: WattHours;
}
export interface DhDirectJouleStorageHourInput extends DhDirectJouleStoragePlanInput {
  /** Actual supplied energy; no thermostat or nominal-power inference. */
  readonly suppliedBaseHeat: WattHours;
}
export interface DhStorageDrawIteration {
  readonly iteration: number;
  readonly hotWaterDraw: HotWaterLitres;
  readonly deliveredEnergy: WattHours;
  readonly remainingDemand: WattHours;
  readonly temperatures: DhStorageTemperatures;
  readonly capRemovedEnergy: WattHours;
}
/** REQ-073: immutable draw/loss snapshot; only its owning prepared tank may finish it. */
export interface DhDirectJouleStoragePlan extends StorageOwner {
  readonly endHour: number;
  readonly previousTemperatures: DhStorageTemperatures;
  readonly postDrawTemperatures: DhStorageTemperatures;
  readonly drawIterations: readonly DhStorageDrawIteration[];
  readonly hotWaterDraw: HotWaterLitres;
  readonly deliveredEnergy: WattHours;
  readonly remainingDemand: WattHours;
  readonly standingLossByZone: readonly Watts[];
  readonly standingLoss: Watts;
  readonly standingLossEnergy: WattHours;
  readonly capRemovedDuringDraw: WattHours;
}
export interface DhDirectJouleStorageHourResult {
  readonly checkpoint: DhStorageCheckpoint;
  readonly postDrawTemperatures: DhStorageTemperatures;
  readonly drawIterations: readonly DhStorageDrawIteration[];
  readonly hotWaterDraw: HotWaterLitres;
  readonly deliveredEnergy: WattHours;
  readonly remainingDemand: WattHours;
  readonly standingLossByZone: readonly Watts[];
  readonly standingLoss: Watts;
  readonly standingLossEnergy: WattHours;
  readonly suppliedBaseHeat: WattHours;
  readonly capRemovedEnergy: WattHours;
  readonly storedEnergyChange: WattHours;
  readonly conservationResidual: WattHours;
}

/** @source ✅ §9.9.3.1/Table281: four zones and water1kg/L ×1.163Wh/(kg.K). */
const ZONES = 4;
/** @source ✅ Table281 water volumetric heat capacity, Wh/(L.K). */
const WATER_HEAT_CAPACITY = 1.163;
/** @source ✅ Source hourly timestep; Eq1770W → Eq1786Wh. */
const TIMESTEP_HOURS = 1;
/** @source ✅ Eq1950: four direct-draw iterations for base alone. */
const MAX_DRAW_ITERATIONS = 4;

function finite(value: number, name: string): number {
  if (!Number.isFinite(value)) throw new Error(`DH storage ${name} must be finite; received ${String(value)}.`);
  return value;
}
function nonnegative(value: number, name: string): number {
  if (finite(value, name) < 0) throw new Error(`DH storage ${name} must be nonnegative.`);
  return value;
}
function positive(value: number, name: string): number {
  if (nonnegative(value, name) === 0) throw new Error(`DH storage ${name} must be positive.`);
  return value;
}
export function hotWaterLitres(value: number): HotWaterLitres {
  return nonnegative(value, 'actual water litres') as HotWaterLitres;
}
function temperature(value: Kelvin, name: string): Kelvin {
  finite(value, name);
  kelvinToCelsius(value); // Validate against the shared physical temperature range.
  return value;
}
function frozenTemperatures(values: readonly number[]): DhStorageTemperatures {
  if (values.length !== ZONES) throw new Error('DH storage requires exactly four temperatures.');
  const result = values.map((v, i) => temperature(kelvin(finite(v, `zone${i + 1}`)), `zone${i + 1}`));
  return Object.freeze([result[0], result[1], result[2], result[3]]);
}
function owners(value: StorageOwner, expected: StorageOwner): void {
  if (!value || value.tankId !== expected.tankId || value.groupId !== expected.groupId ||
      value.generationId !== expected.generationId) throw new Error('DH storage tank/group/generation ownership mismatch.');
}

/** @source ✅ Eqs1778/1779: volume-weighted adjacent inversion pooling, then cap. */
function mixAndCap(values: readonly number[], maximum: number, zoneCapacity: number) {
  // Equal-volume family: a pooled block's weight is its number of zones.
  const blocks: { mean: number; count: number }[] = [];
  for (const value of values) {
    blocks.push({ mean: finite(value, 'pre-mix temperature'), count: 1 });
    while (blocks.length > 1 && blocks[blocks.length - 2].mean > blocks[blocks.length - 1].mean) {
      const right = blocks.pop()!;
      const left = blocks.pop()!;
      const count = left.count + right.count;
      blocks.push({ count, mean: finite(left.mean * left.count + right.mean * right.count, 'mixing energy numerator') / count });
    }
  }
  let capRemoved = 0;
  const capped: number[] = [];
  for (const block of blocks) {
    const value = Math.min(block.mean, maximum);
    capRemoved = finite(capRemoved + (block.mean - value) * zoneCapacity * block.count, 'cap removed energy');
    for (let i = 0; i < block.count; i++) capped.push(value);
  }
  return { temperatures: frozenTemperatures(capped), capRemoved };
}

/** @source ✅ §§9.9.3.1–.2/9.10.3.1.1; REQ-058. No initial-state or control defaults. */
export function prepareDhDirectJouleStorage(system: DhDirectJouleStorageSystem) {
  if (!system || system.kind !== 'BASE_ONLY_DIRECT_JOULE_ECS_TANK') {
    throw new Error('DH storage requires an explicit base-only direct Joule ECS tank.');
  }
  for (const key of ['tankId', 'groupId', 'generationId'] as const) {
    if (typeof system[key] !== 'string' || system[key].trim().length === 0) throw new Error(`DH storage requires ${key}.`);
  }
  const owner = Object.freeze({ tankId: system.tankId, groupId: system.groupId, generationId: system.generationId });
  const lossResolution = resolveJouleTankStandingLoss(system);
  const volume = positive(system.volume, 'tank volume');
  const zoneVolume = positive(volume / ZONES, 'zone volume');
  const zoneCapacity = positive(finite(zoneVolume * WATER_HEAT_CAPACITY, 'zone heat capacity'), 'zone heat capacity');
  const maximum = temperature(system.maximumTemperature, 'maximum temperature');
  // ✅ Table281 product parameter theta_max has exact0..100°C bounds.
  const maximumCelsius = kelvinToCelsius(maximum);
  if (maximumCelsius < 0 || maximumCelsius > 100) throw new Error('DH storage product maximum must be within0..100°C.');
  const effectiveLoss = lossResolution.effectiveLossCoefficient;
  const zoneLossCoefficient = effectiveLoss / ZONES;
  const authoredPlans = new WeakSet<object>();

  const planHour = (input: DhDirectJouleStoragePlanInput): DhDirectJouleStoragePlan => {
    owners(input, owner);
    owners(input.previous, owner);
    if (!Number.isSafeInteger(input.endHour) || input.endHour < 1 || input.previous.endHour !== input.endHour - 1) {
      throw new Error('DH storage requires consecutive explicit checkpoint/hour chronology.');
    }
    if (!Array.isArray(input.previous.temperatures)) throw new Error('DH storage requires four explicit checkpoint temperatures.');
    const previous = frozenTemperatures(input.previous.temperatures);
    if (previous.some((v, i) => v > maximum || (i > 0 && v < previous[i - 1]))) {
      throw new Error('DH storage previous checkpoint must be ordered bottom-to-top and within maximum.');
    }
    const ambient = temperature(input.generationAmbient, 'generation ambient');
    const cold = temperature(input.enteringWater, 'entering water');
    const target = temperature(input.downstreamTarget, 'downstream target');
    const requested = nonnegative(input.requestedDrawEnergyIncludingCarry, 'total requested energy including carry');
    const losses = previous.map(t => finite(zoneLossCoefficient * (t - ambient), 'standing loss'));
    const lossPower = finite(losses.reduce((a, b) => a + b, 0), 'total standing loss');
    const lossEnergy = finite(lossPower * TIMESTEP_HOURS, 'standing loss energy');
    let temperatures = previous, remaining = requested, draw = 0, delivered = 0, capRemoved = 0;
    const iterations: DhStorageDrawIteration[] = [];
    for (let i = 1; i <= MAX_DRAW_ITERATIONS && remaining > 0; i++) {
      if (temperatures[3] <= target) break; // Eqs1795/1798, unchanged water cannot reopen the gate.
      const perLitre = positive(finite(WATER_HEAT_CAPACITY * (temperatures[3] - cold), 'draw energy per litre'), 'draw energy per litre');
      const available = finite(perLitre * zoneVolume, 'single-iteration available energy');
      // Algebraic form of Eq1794 avoids a negative residual from quotient/product roundoff.
      const removed = Math.min(remaining, available);
      const litres = positive(Math.min(remaining / perLitre, zoneVolume), 'representable positive draw');
      const fraction = litres / zoneVolume;
      const snapshot = temperatures;
      const piston = snapshot.map((t, z) => finite(t * (1 - fraction) + (z === 0 ? cold : snapshot[z - 1]) * fraction, 'piston temperature'));
      const mixed = mixAndCap(piston, maximum, zoneCapacity);
      temperatures = mixed.temperatures;
      remaining -= removed;
      delivered = finite(delivered + removed, 'delivered energy');
      draw = finite(draw + litres, 'total draw litres');
      capRemoved = finite(capRemoved + mixed.capRemoved, 'total cap removed energy');
      iterations.push(Object.freeze({ iteration: i, hotWaterDraw: hotWaterLitres(litres), deliveredEnergy: wattHours(removed),
        remainingDemand: wattHours(remaining), temperatures, capRemovedEnergy: wattHours(mixed.capRemoved) }));
    }
    const postDraw = temperatures;
    const plan: DhDirectJouleStoragePlan = Object.freeze({ ...owner, endHour: input.endHour,
      previousTemperatures: previous, postDrawTemperatures: postDraw, drawIterations: Object.freeze(iterations),
      hotWaterDraw: hotWaterLitres(draw), deliveredEnergy: wattHours(delivered), remainingDemand: wattHours(remaining),
      standingLossByZone: Object.freeze(losses.map(watts)), standingLoss: watts(lossPower),
      standingLossEnergy: wattHours(lossEnergy), capRemovedDuringDraw: wattHours(capRemoved) });
    authoredPlans.add(plan);
    return plan;
  };

  const finishHour = (plan: DhDirectJouleStoragePlan, suppliedBaseHeat: WattHours): DhDirectJouleStorageHourResult => {
    if (!plan || !authoredPlans.has(plan)) throw new Error('DH storage finish requires its owned prepared draw plan.');
    owners(plan, owner);
    if (!Number.isSafeInteger(plan.endHour) || plan.endHour < 1) throw new Error('DH storage finish requires the planned hour.');
    const supplied = nonnegative(suppliedBaseHeat, 'actual supplied base heat');
    const heated = plan.postDrawTemperatures.map((t, z) => finite(t +
      ((z === 0 ? supplied : 0) - plan.standingLossByZone[z] * TIMESTEP_HOURS) / zoneCapacity, 'heated temperature'));
    const final = mixAndCap(heated, maximum, zoneCapacity);
    const capRemoved = finite(plan.capRemovedDuringDraw + final.capRemoved, 'total cap removed energy');
    const change = finite(final.temperatures.reduce((sum, t, z) => sum +
      (t - plan.previousTemperatures[z]) * zoneCapacity, 0), 'stored energy change');
    const residual = finite(change - supplied + plan.deliveredEnergy + plan.standingLossEnergy + capRemoved, 'conservation residual');
    authoredPlans.delete(plan);
    return Object.freeze({ checkpoint: Object.freeze({ ...owner, endHour: plan.endHour, temperatures: final.temperatures }),
      postDrawTemperatures: plan.postDrawTemperatures, drawIterations: plan.drawIterations, hotWaterDraw: plan.hotWaterDraw,
      deliveredEnergy: plan.deliveredEnergy, remainingDemand: plan.remainingDemand, standingLossByZone: plan.standingLossByZone,
      standingLoss: plan.standingLoss, standingLossEnergy: plan.standingLossEnergy, suppliedBaseHeat: wattHours(supplied),
      capRemovedEnergy: wattHours(capRemoved), storedEnergyChange: wattHours(change), conservationResidual: wattHours(residual) });
  };
  const evaluate = (input: DhDirectJouleStorageHourInput): DhDirectJouleStorageHourResult =>
    finishHour(planHour(input), input.suppliedBaseHeat);
  return Object.freeze({ ...owner, volume: hotWaterLitres(volume), zoneVolume: hotWaterLitres(zoneVolume),
    ...(lossResolution.provenance === undefined ? {} : { standingLossProvenance: lossResolution.provenance }),
    effectiveLossCoefficient: wattsPerKelvin(effectiveLoss), planHour, finishHour, evaluate });
}
