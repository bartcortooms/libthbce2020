/** The checks, the mixing of the zones and the constants that all four-zone tanks with a heat exchanger share (Annexe III §9.9). */
import { kelvin, kelvinToCelsius, type Kelvin } from '../../utils/units.js';
import type { DhStorageTemperatures } from './dh-joule-storage.js';
import type { IndirectHpStorageOwner } from './dh-indirect-hp-storage.js';

/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §9.9.1/.2, Tableau 281 (A40238/40263): four tank zones, dimensionless count.
 * This does not imply equal zone volumes for type 1; its declared f_aux still determines those volumes.
 */
export const ZONES = 4;
/** ✅ Annexe III Table281: water1kg/L ×1.163Wh/(kg.K). */
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §9.9.2, Tableau 281 (A40319–40320): rho_w=1 kg/L and Cw=1.163 Wh/(kg.K).
 * Their product is 1.163 Wh/(L.K), the volumetric heat capacity used with explicitly declared litres.
 */
export const WATER_HEAT_CAPACITY = 1.163;
/** ✅ §9.14 Eq1948, ECS-only base tank setpoint. */
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §9.14.3.1.5, Eq 1948 (A42900–42904): base and backup ECS-only setpoints 55°C.
 * Absolute Celsius temperature; the source says it is not parameterizable. Distribution departure constraints remain separate.
 */
export const INDIRECT_HP_ECS_SETPOINT_C = 55;
/** ✅ §9.9 first-hour prescribed water, distinct from engineering predecessors. */
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §9.9.3.2.1 (A40421; J44665): first previous tank-zone water temperature 50°C.
 * Absolute Celsius; AMB-060/062 engineering prehistory and AMB-063 charge correction remain distinct from this printed water start.
 */
export const INITIAL_WATER_C = 50;

/**
 * @source 🔧 Engineering diagnostic label for the shared indirect heat-pump tank; unitless error text.
 * No physical operand, certified product, source-mandated identifier or default is supplied by this spelling.
 */
export const SHARED_LABEL = 'Indirect HP storage';
/** The part of the loss of a tank that the rooms receive as warm air, and as much again as radiation: half of 60 % (Eqs. 2362 to 2365), times the share of the group (AMB-367). */
export function recoveredLossShare({ kind, lossShare = 1 }: { readonly kind: 'HEATED_VOLUME'; readonly lossShare?: number } | { readonly kind: 'OUTSIDE_HEATED_VOLUME'; readonly lossShare?: never }): number {
  if (kind !== 'HEATED_VOLUME') return 0;
  if (!Number.isFinite(lossShare) || lossShare <= 0) throw new Error('position.lossShare is the part of the loss of the tank that counts for its group: a number above 0.');
  return .3 * lossShare;
}
/**
 * Eq. 1815 asks what the tank lacks below its setpoint and what it loses, and Eq. 1786 puts in just that. A full charge therefore ends at the setpoint.
 * Rounding can leave it 1e-13 K below, and then Eq. 1813 would start another charge an hour later.
 */
export const withoutRounding = (temperatures: readonly number[], setpoint: Kelvin): readonly number[] => temperatures.map(t => Math.abs(t - setpoint) < 1e-9 ? setpoint : t);
/** Label-parameterised checks: the shared tank keeps its messages byte-identical, a CET tank names itself. */
export function storageChecks(label: string) {
  const finite = (value: number, name: string): number => {
    if (!Number.isFinite(value)) throw new Error(`${label} ${name} must be finite; received ${String(value)}.`);
    return value;
  };
  const nonnegative = (value: number, name: string): number => {
    if (finite(value, name) < 0) throw new Error(`${label} ${name} must be nonnegative.`);
    return value;
  };
  const positive = (value: number, name: string): number => {
    if (nonnegative(value, name) === 0) throw new Error(`${label} ${name} must be positive.`);
    return value;
  };
  const requireTemperature = (value: Kelvin, name: string): Kelvin => {
    finite(value, name);
    kelvinToCelsius(value);
    return value;
  };
  const fourTemperatures = (values: readonly number[]): DhStorageTemperatures => {
    if (!Array.isArray(values) || values.length !== ZONES) throw new Error(`${label} requires four zone temperatures.`);
    const result = values.map((value, i) => requireTemperature(kelvin(finite(value, `zone${i + 1}`)), `zone${i + 1}`));
    return Object.freeze([result[0], result[1], result[2], result[3]]);
  };
  const identity = (value: IndirectHpStorageOwner, owner: IndirectHpStorageOwner): void => {
    if (!value || (['assemblyId', 'tankId', 'groupId', 'generationId', 'generatorId'] as const)
      .some(key => value[key] !== owner[key])) throw new Error(`${label} assembly/tank/group/generation/generator ownership mismatch.`);
  };
  /** ✅ §9.9 Eqs1778–1779, equal-volume inversion pooling and temperature cap. */
  const mixAndCap = (values: readonly number[], maximum: number, zoneCapacity: number) => {
    const blocks: { mean: number; count: number }[] = [];
    for (const value of values) {
      blocks.push({ mean: finite(value, 'pre-mix temperature'), count: 1 });
      while (blocks.length > 1 && blocks[blocks.length - 2].mean > blocks[blocks.length - 1].mean) {
        const right = blocks.pop()!; const left = blocks.pop()!;
        const count = left.count + right.count;
        blocks.push({ mean: finite((left.mean * left.count + right.mean * right.count) / count, 'mixed temperature'), count });
      }
    }
    let capRemoved = 0;
    const capped: number[] = [];
    for (const block of blocks) {
      const cappedTemperature = Math.min(block.mean, maximum);
      capRemoved = finite(capRemoved + (block.mean - cappedTemperature) * zoneCapacity * block.count, 'cap removed energy');
      for (let i = 0; i < block.count; i++) capped.push(cappedTemperature);
    }
    return { temperatures: fourTemperatures(capped), capRemoved };
  };
  return { finite, nonnegative, positive, requireTemperature, fourTemperatures, identity, mixAndCap };
}
