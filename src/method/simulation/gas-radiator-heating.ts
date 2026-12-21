import type { DhCeilingFanSystem } from '../core/thermal-model/dh-ceiling-fan.js';
import { prepareNaturalGasCondensingBoiler, calculateNaturalGasCondensingBoilerHour, type NaturalGasCondensingBoilerHourRequest, type PreparedNaturalGasCondensingBoiler, type NaturalGasCondensingBoilerDeclaration,
  type NaturalGasCondensingBoilerState } from '../core/generation/natural-gas-condensing-boiler.js';
import { deriveUnderfloorIntergroupMaximum, requireSharedHpHydronicPairing,
  type HydronicRadiatorHydraulicCircuit } from '../core/thermal-model/underfloor-hydraulic-hour.js';
import type { DhSingleHydronicRadiatorEmitterInput } from '../core/thermal-model/dh-heating-emission.js';
import { requireHeatingOnlyHydraulicControl } from './heating-only-air-water-thd-floor-demand-hour.js';
import type { HydraulicHeatingGenerationControl } from '../core/generation/hydraulic-heating-temperature.js';
import type { SharedHpThDUnderfloorPredecessor } from './residential-shared-hp-thd-demand-hour.js';
import { celsius, wattHours, type Celsius, type WattHours } from '../utils/units.js';

export const GAS_RADIATOR_TOPOLOGY = 'NATURAL_GAS_CONDENSING_RADIATORS_INSTANTANEOUS_ELECTRIC_ECS' as const;
export interface GasRadiatorHeatingInstallation {
  readonly generator: NaturalGasCondensingBoilerDeclaration;
  readonly emitter: DhSingleHydronicRadiatorEmitterInput;
  readonly hydraulic: HydronicRadiatorHydraulicCircuit;
  readonly generationControl: Extract<HydraulicHeatingGenerationControl, { kind: 'CONSTANT' }>;
  readonly unheatedBufferFactor: number;
  readonly source: string;
  readonly basis: string;
}
export interface GasDhHeatingCheckpoint extends GasHeatingCheckpoint {
  readonly hydraulic: SharedHpThDUnderfloorPredecessor;
  readonly undersizedHours: number;
  readonly startupConvention: 'CALLER_AUTHORED_MODE_OWNED';
}
export interface GasHeatingCheckpoint {
  readonly boiler: NaturalGasCondensingBoilerState;
  readonly recoveredGenerationHeat: { readonly convective: WattHours; readonly radiative: WattHours };
}

/** Original declaration address retained across compact own-data capture boundaries. */
export class GasOwnDataInputError extends Error {
  constructor(readonly inputPath: string, message: string) {
    super(`${inputPath} ${message}`);
    this.name = 'GasOwnDataInputError';
  }
}

/** Selected gas own-data transport, inspected completely before any dependent getter can run. */
export function captureGasOwnData<T>(input: T, path: string): T {
  const ancestors = new Set<object>();
  const visit = (value: unknown, field: string): void => {
    if (value === null || typeof value !== 'object') {
      if (typeof value === 'number' && !Number.isFinite(value)) throw new GasOwnDataInputError(field, 'must be finite.');
      if (!['string', 'number', 'boolean'].includes(typeof value)) throw new GasOwnDataInputError(field, 'must be explicit JSON data.');
      return;
    }
    if (ancestors.has(value)) throw new GasOwnDataInputError(field, 'contains cyclic data.');
    if (!Array.isArray(value) && ![Object.prototype, null].includes(Object.getPrototypeOf(value))) throw new GasOwnDataInputError(field, 'requires own plain data.');
    ancestors.add(value);
    for (const key of Reflect.ownKeys(value)) {
      const descriptor = Object.getOwnPropertyDescriptor(value, key)!;
      if (Array.isArray(value) && key === 'length') continue;
      if (typeof key !== 'string' || !descriptor.enumerable || !Object.hasOwn(descriptor, 'value')) throw new GasOwnDataInputError(field, 'contains hidden, symbolic or accessor operands.');
      visit(descriptor.value, `${field}.${key}`);
    }
    ancestors.delete(value);
  };
  visit(input, path);
  const captured = globalThis.structuredClone<T>(input);
  const freeze = (value: unknown): void => {
    if (value !== null && typeof value === 'object') { for (const child of Object.values(value)) freeze(child); Object.freeze(value); }
  };
  freeze(captured);
  return captured;
}
export function captureGasOwnedField<T>(owner: object, key: string, path: string): T {
  const descriptor = Object.getOwnPropertyDescriptor(owner, key);
  if (!descriptor || !descriptor.enumerable || !Object.hasOwn(descriptor, 'value')) throw new GasOwnDataInputError(path, 'requires an enumerable own data field.');
  return captureGasOwnData<T>(descriptor.value, path);
}
export function captureGasRadiatorHeatingInstallation(input: GasRadiatorHeatingInstallation): GasRadiatorHeatingInstallation {
  return captureGasOwnData(input, 'gasHeatingInstallation');
}

/** §8.7 Eq901 / §8.17 Eq984: actual constant-return mean design, not a guessed boiler rating. */
export function prepareGasRadiatorHeating(input: GasRadiatorHeatingInstallation, groupId: string) {
  const installation = captureGasRadiatorHeatingInstallation(input);
  const { generator, emitter, hydraulic, generationControl } = installation;
  if (Object.keys(installation).some(key => !['generator', 'emitter', 'hydraulic', 'generationControl',
    'unheatedBufferFactor', 'source', 'basis'].includes(key)) || !installation.source?.trim() ||
      !installation.basis?.trim() || generator?.groupId !== groupId || hydraulic?.groupId !== groupId ||
      hydraulic.generationId !== generator.generationId || emitter?.kind !== 'SINGLE_HYDRONIC_RADIATOR' ||
      !Number.isFinite(installation.unheatedBufferFactor) || installation.unheatedBufferFactor < 0 ||
      installation.unheatedBufferFactor > 1 || hydraulic.flowControl !== 'CONSTANT_INTERMITTENT' ||
      hydraulic.temperatureControl?.kind !== 'CONSTANT_RETURN' || generationControl?.kind !== 'CONSTANT' ||
      hydraulic.intergroup?.kind !== 'NO_PHYSICAL_BRANCH' || !hydraulic.network) {
    throw new Error('Gas heating requires one attributed actual constant-return/intermittent radiator installation.');
  }
  requireSharedHpHydronicPairing(emitter, hydraulic);
  requireHeatingOnlyHydraulicControl(generationControl, deriveUnderfloorIntergroupMaximum(hydraulic));
  if (generationControl.constantWaterC < 30 || generationControl.generatorMaximumC !== 100 ||
      generationControl.constantWaterC > 100) throw new Error('Condensing boiler active design must obey source 30–100°C limits.');
  return Object.freeze({ installation, boiler: prepareNaturalGasCondensingBoiler(generator) });
}

/** §8.17.3.5.8: heated heating ambient20°C; unheated location uses actual btherm. */
export function gasHeatingAmbient(installation: GasRadiatorHeatingInstallation, authorized: boolean,
  outdoorC: Celsius): Celsius {
  const reference = authorized ? 20 : 23; // ✅ heating-only authorization / otherwise branch.
  return celsius(installation.generator.location === 'HEATED_VOLUME' ? reference
    : installation.unheatedBufferFactor * outdoorC + (1 - installation.unheatedBufferFactor) * reference);
}

/** §11.1.3.2 Eq2363 and Eqs2365–2366: count-one/full-area component output, recovered once at h+1. */
export function recoverGasGeneration(componentAmbientEnergy: WattHours) {
  if (!Number.isFinite(componentAmbientEnergy)) throw new Error('Gas source-modeled component ambient energy must be finite signed Wh.');
  const convective = wattHours(componentAmbientEnergy * .6 * .5);
  return { convective, radiative: wattHours(componentAmbientEnergy * .6 - convective) };
}

/** REQ-099: accepted adjacent generation step; a disabled new hour still injects prior signed output. */
export function advanceGasRadiatorGeneration(boiler: PreparedNaturalGasCondensingBoiler,
  request: Omit<NaturalGasCondensingBoilerHourRequest, 'previous'>, previous: GasHeatingCheckpoint) {
  if (!previous || !Number.isFinite(previous.recoveredGenerationHeat?.convective) ||
      !Number.isFinite(previous.recoveredGenerationHeat?.radiative)) {
    throw new Error('Gas generation requires explicit finite signed prior recovery.');
  }
  const generation = calculateNaturalGasCondensingBoilerHour(boiler, { ...request, previous: previous.boiler });
  return { generation, injectedGenerationRecovery: { ...previous.recoveredGenerationHeat },
    nextState: { boiler: generation.nextState, recoveredGenerationHeat: recoverGasGeneration(generation.componentAmbientEnergy) } };
}

export function requireGasHeatingCheckpoint(checkpoint: GasHeatingCheckpoint, installation: GasRadiatorHeatingInstallation,
  endHour: number): void {
  const boiler = checkpoint?.boiler;
  if (!boiler || boiler.endHour !== endHour || boiler.groupId !== installation.generator.groupId ||
      boiler.generatorId !== installation.generator.generatorId || boiler.generationId !== installation.generator.generationId ||
      !Number.isFinite(boiler.suppliedEnergy) || boiler.suppliedEnergy < 0 || !Number.isFinite(boiler.waterTemperatureC) ||
      !Number.isFinite(checkpoint.recoveredGenerationHeat?.convective) || !Number.isFinite(checkpoint.recoveredGenerationHeat?.radiative)) {
    throw new Error('Gas heating requires independently owned adjacent supplied/water and generation-recovery predecessors.');
  }
  celsius(boiler.waterTemperatureC);
}

/** REQ-055/078: one explicitly installed gas-house MANUAL DAY fan; no fan law is redefined. */
export type GasDayCeilingFan = Extract<DhCeilingFanSystem, { readonly control: 'MANUAL' }> & {
  readonly count: 1; readonly period: 'DAY'; readonly usage: 'INDIVIDUAL_HOUSE';
};
/** Inspect selected own-data before annual/public spreads; explicit D NONE differs from omitted C. */
export function captureGasDayCeilingFan(owner: object, key: 'ceilingFan' | 'comfortEnhancement', path: string): GasDayCeilingFan | undefined {
  const descriptor = Object.getOwnPropertyDescriptor(owner, key);
  if (!descriptor && !(key in owner) && key === 'ceilingFan') return undefined;
  if (!descriptor || !descriptor.enumerable || !('value' in descriptor)) throw new Error(`${path} requires stable enumerable own data.`);
  if (key === 'ceilingFan' && descriptor.value === undefined) return undefined;
  if (key === 'comfortEnhancement' && descriptor.value === 'NONE') return undefined;
  const fan = captureGasOwnedField<DhCeilingFanSystem>(owner, key, path);
  if (!fan || typeof fan !== 'object' || fan.kind !== 'RESIDENTIAL_CEILING_FAN' || fan.usage !== 'INDIVIDUAL_HOUSE' ||
      fan.count !== 1 || fan.period !== 'DAY' || fan.control !== 'MANUAL' || fan.mounting !== 'CEILING_FIXED' || fan.servedRoom?.activity !== 'DAY')
    throw new Error(`${path} requires one actual ceiling-fixed MANUAL DAY fan and DAY served room in the uncooled gas house.`);
  const keys = ['kind', 'fanTypeId', 'groupId', 'count', 'mounting', 'usage', 'period', 'control', 'servedRoom', 'maxFlow', 'maxPower', 'flowStatus', 'powerStatus'];
  for (const field of Object.keys(fan)) if (!keys.includes(field)) throw new Error(`${path}.${field} is not a declared MANUAL DAY fan operand.`);
  for (const field of Object.keys(fan.servedRoom)) if (!['activity', 'id', 'groupId', 'area', 'ceilingHeight'].includes(field)) throw new Error(`${path}.servedRoom.${field} is not a declared room operand.`);
  return { ...fan, count: 1, period: 'DAY', control: 'MANUAL', usage: 'INDIVIDUAL_HOUSE' };
}
