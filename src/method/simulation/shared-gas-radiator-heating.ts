/** REQ-102: one common boiler, separately attributable radiator and instantaneous ECS services. */
import { prepareSharedNaturalGasCondensingBoiler, calculateSharedNaturalGasCondensingBoilerHour,
  type SharedNaturalGasCondensingBoilerDeclaration, type SharedNaturalGasCondensingBoilerState,
  type SharedNaturalGasCondensingBoilerHourRequest } from '../core/generation/shared-natural-gas-condensing-boiler.js';
import { captureOwnData } from '../core/own-data.js';
import { prepareGasRadiatorHeating, recoverGasGeneration,
  type GasRadiatorHeatingInstallation } from './gas-radiator-heating.js';
import { celsius, type Celsius, type WattHours } from '../utils/units.js';
import type { SharedHpThDUnderfloorPredecessor } from './residential-shared-hp-thd-demand-hour.js';

export const SHARED_GAS_RADIATOR_TOPOLOGY = 'SHARED_NATURAL_GAS_CONDENSING_RADIATORS_INSTANTANEOUS_ECS' as const;
export interface SharedGasRadiatorHeatingInstallation extends Omit<GasRadiatorHeatingInstallation, 'generator'> {
  readonly generator: SharedNaturalGasCondensingBoilerDeclaration;
  /** Actual ECS generation operating-water declaration, distinct from draw/emission temperature. */
  readonly ecsOperatingWaterC: number;
  readonly ecsOperatingWaterSource: string;
}
export interface SharedGasHeatingCheckpoint {
  readonly boiler: SharedNaturalGasCondensingBoilerState;
  readonly recoveredGenerationHeat: { readonly convective: WattHours; readonly radiative: WattHours };
}
export interface SharedGasDhHeatingCheckpoint extends SharedGasHeatingCheckpoint {
  readonly hydraulic: SharedHpThDUnderfloorPredecessor;
  readonly undersizedHours: number;
  readonly ecsRemainingEnergy: WattHours;
  readonly ecsUndersizedHours: number;
  readonly startupConvention: 'CALLER_AUTHORED_MODE_OWNED';
}
export function prepareSharedGasRadiatorHeating(raw: SharedGasRadiatorHeatingInstallation, groupId: string) {
  const installation = captureOwnData(raw, 'sharedGasInstallation');
  const { generator, ecsOperatingWaterC, ecsOperatingWaterSource, ...hydraulicInstallation } = installation;
  if (Object.keys(installation).some(key => !['generator', 'emitter', 'hydraulic', 'generationControl',
    'unheatedBufferFactor', 'source', 'basis', 'ecsOperatingWaterC', 'ecsOperatingWaterSource'].includes(key)) ||
      !Number.isFinite(ecsOperatingWaterC) || ecsOperatingWaterC < -50 || ecsOperatingWaterC > 100 ||
      typeof ecsOperatingWaterSource !== 'string' || !ecsOperatingWaterSource.trim()) {
    throw new Error('Shared gas installation requires an explicit attributed ECS operating-water temperature.');
  }
  // Same physical radiator/circuit validation, not a second installed machine or hourly generator.
  // Preprocessing products share §8.19 Tables118–120; retain the true shared declaration separately.
  prepareGasRadiatorHeating({ ...hydraulicInstallation, generator: { ...generator, service: 'HEATING_ONLY' } }, groupId);
  return Object.freeze({ installation, boiler: prepareSharedNaturalGasCondensingBoiler(generator) });
}
export function sharedGasGenerationAmbient(installation: SharedGasRadiatorHeatingInstallation,
  heatingAuthorized: boolean, outdoorC: Celsius): Celsius {
  const reference = heatingAuthorized ? 20 : 23; // ✅ §8.17.3.5.8 heating / ECS-only generation ambient.
  return celsius(installation.generator.location === 'HEATED_VOLUME' ? reference
    : installation.unheatedBufferFactor * outdoorC + (1 - installation.unheatedBufferFactor) * reference);
}
export function requireSharedGasHeatingCheckpoint(raw: SharedGasHeatingCheckpoint,
  installation: SharedGasRadiatorHeatingInstallation, endHour: number): SharedGasHeatingCheckpoint {
  const checkpoint = captureOwnData(raw, 'sharedGasCheckpoint');
  const boiler = checkpoint?.boiler, owner = installation.generator;
  if (!boiler || boiler.endHour !== endHour || boiler.generatorId !== owner.generatorId ||
      boiler.generationId !== owner.generationId || boiler.groupId !== owner.groupId ||
      !Number.isFinite(checkpoint.recoveredGenerationHeat?.convective) || !Number.isFinite(checkpoint.recoveredGenerationHeat?.radiative)) {
    throw new Error('Shared gas requires its own contiguous two-service and generation-recovery predecessor.');
  }
  for (const service of ['heating', 'ecs'] as const) {
    const state = boiler[service];
    if (!state || !Number.isFinite(state.suppliedEnergy) || state.suppliedEnergy < 0 ||
        !Number.isFinite(state.waterTemperatureC) || state.waterTemperatureC < -50 || state.waterTemperatureC > 100 ||
        !Number.isFinite(state.runtimeRatio) || state.runtimeRatio < 0 || state.runtimeRatio > 1) {
      throw new Error(`Shared gas requires actual adjacent ${service} supplied heat, water and runtime.`);
    }
  }
  return checkpoint;
}
export function advanceSharedGasRadiatorGeneration(boiler: ReturnType<typeof prepareSharedNaturalGasCondensingBoiler>,
  request: Omit<SharedNaturalGasCondensingBoilerHourRequest, 'previous'>, previous: SharedGasHeatingCheckpoint) {
  if (!Number.isFinite(previous.recoveredGenerationHeat.convective) || !Number.isFinite(previous.recoveredGenerationHeat.radiative)) {
    throw new Error('Shared gas requires explicit finite signed prior recovery.');
  }
  const generation = calculateSharedNaturalGasCondensingBoilerHour(boiler, { ...request, previous: previous.boiler });
  return { generation, injectedGenerationRecovery: { ...previous.recoveredGenerationHeat }, nextState: {
    boiler: generation.nextState, recoveredGenerationHeat: recoverGasGeneration(generation.componentAmbientEnergy) } };
}
