/** REQ-102: one common boiler, separately attributable radiator and instantaneous ECS services. */
import { prepareSharedNaturalGasCondensingBoiler, calculateSharedNaturalGasCondensingBoilerHour,
  type SharedNaturalGasCondensingBoilerDeclaration, type SharedNaturalGasCondensingBoilerState,
  type SharedNaturalGasCondensingBoilerHourRequest } from '../core/generation/shared-natural-gas-condensing-boiler.js';
import { captureOwnData } from '../core/own-data.js';
import { prepareGasRadiatorHeating, recoverGasGeneration,
  type GasRadiatorHeatingInstallation } from './gas-radiator-heating.js';
import { celsius, wattHours, type Celsius, type WattHours } from '../utils/units.js';
import type { SharedHpThDUnderfloorPredecessor } from './residential-shared-hp-thd-demand-hour.js';

export const SHARED_GAS_RADIATOR_TOPOLOGY = 'SHARED_NATURAL_GAS_CONDENSING_RADIATORS_INSTANTANEOUS_ECS' as const;
export interface SharedGasRadiatorHeatingInstallation extends Omit<GasRadiatorHeatingInstallation, 'generator'> {
  readonly generator: SharedNaturalGasCondensingBoilerDeclaration;
  /** Actual ECS generation operating-water declaration, distinct from draw/emission temperature. */
  readonly ecsOperatingWaterC: number;
  readonly ecsOperatingWaterSource: string;
  /** AMB-218: the number of homes that the boiler heats. Its powers are those of the machine as it stands. Without this it is the boiler of one home. */
  readonly homes?: number;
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
  const { generator, ecsOperatingWaterC, ecsOperatingWaterSource, homes = 1, ...hydraulicInstallation } = installation;
  if (Object.keys(installation).some(key => !['generator', 'emitter', 'hydraulic', 'generationControl',
    'unheatedBufferFactor', 'source', 'basis', 'ecsOperatingWaterC', 'ecsOperatingWaterSource', 'homes'].includes(key)) ||
      !Number.isFinite(ecsOperatingWaterC) || ecsOperatingWaterC < -50 || ecsOperatingWaterC > 100 ||
      typeof ecsOperatingWaterSource !== 'string' || !ecsOperatingWaterSource.trim()) {
    throw new Error('Shared gas installation requires an explicit attributed ECS operating-water temperature.');
  }
  if (!Number.isInteger(homes) || homes < 1) throw new Error('homes: give the number of homes that the boiler heats, from 1 up.');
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
/** What each home has of a boiler for several: its part of every energy and power. */
function forEachHome<T extends object>(hour: T, homes: number): T {
  return Object.freeze(Object.fromEntries(Object.entries(hour).map(([key, value]) => [key, typeof value === 'number' && /(Energy|Power)$/.test(key) ? value / homes : value]))) as T;
}

/**
 * One hour of the boiler. The requests and the result are those of one home, and the boiler itself works for `homes` equal ones (AMB-218): its
 * default efficiency (Eqs. 1072 and 1073) and its load follow from its whole power. Its history is that of the machine.
 */
export function advanceSharedGasRadiatorGeneration(boiler: ReturnType<typeof prepareSharedNaturalGasCondensingBoiler>,
  request: Omit<SharedNaturalGasCondensingBoilerHourRequest, 'previous'>, previous: SharedGasHeatingCheckpoint, homes = 1) {
  if (!Number.isFinite(previous.recoveredGenerationHeat.convective) || !Number.isFinite(previous.recoveredGenerationHeat.radiative)) {
    throw new Error('Shared gas requires explicit finite signed prior recovery.');
  }
  const together = ({ requestedEnergyIncludingCarry, waterTemperatureC }: SharedNaturalGasCondensingBoilerHourRequest['ecs']) =>
    ({ requestedEnergyIncludingCarry: wattHours(requestedEnergyIncludingCarry * homes), waterTemperatureC });
  const whole = calculateSharedNaturalGasCondensingBoilerHour(boiler, { ...request, ecs: together(request.ecs), heating: together(request.heating), previous: previous.boiler });
  const service = (own: typeof whole.ecs) => ({ ...forEachHome(own, homes), gas: { ...own.gas, energy: wattHours(own.gas.energy / homes) }, electricity: { ...own.electricity, energy: wattHours(own.electricity.energy / homes) } });
  const generation = homes === 1 ? whole : { ...forEachHome(whole, homes), ecs: service(whole.ecs), heating: service(whole.heating) };
  return { generation, injectedGenerationRecovery: { ...previous.recoveredGenerationHeat }, nextState: {
    boiler: generation.nextState, recoveredGenerationHeat: recoverGasGeneration(generation.componentAmbientEnergy) } };
}
