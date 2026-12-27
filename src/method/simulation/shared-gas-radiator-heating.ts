/** REQ-102: one common boiler, separately attributable radiator and instantaneous ECS services. */
import { prepareSharedNaturalGasCondensingBoiler, calculateSharedNaturalGasCondensingBoilerHour,
  type SharedNaturalGasCondensingBoilerDeclaration, type SharedNaturalGasCondensingBoilerState,
  type SharedBoilerServiceRequest, type SharedNaturalGasCondensingBoilerHourRequest } from '../core/generation/shared-natural-gas-condensing-boiler.js';
import type { HotWaterLoopHour } from '../core/thermal-model/hot-water-loop.js';
import type { calculateSharedHpGroupHydraulicHour } from '../core/thermal-model/underfloor-hydraulic-hour.js';
import { demandShare, type OthersCarry, type PlantBeside, type ZoneOnPlantHour } from '../core/thermal-model/zones-on-one-plant.js';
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
/** AMB-220: the state between two hours. With two zones on the boiler it has what the other still has to get. No declaration has this. */
export interface WithOthersCarry { readonly othersCarry?: OthersCarry }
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
type Generation = ReturnType<typeof calculateSharedNaturalGasCondensingBoilerHour>;
const perHome = (key: string) => /(Energy|Power)$/.test(key);
/** What each home has of a boiler for several: the part `share` of every energy and power. */
function forEachHome<T extends object>(hour: T, share: (key: string) => number): T {
  return Object.freeze(Object.fromEntries(Object.entries(hour).map(([key, value]) => [key, typeof value === 'number' && perHome(key) ? value * share(key) : value]))) as T;
}
/** The part of one home in the heat, in the hot water and in the floor area behind the boiler. */
interface HomeParts { readonly heating: number; readonly ecs: number; readonly area: number }
function generationOfHome(whole: Generation, parts: HomeParts): Generation {
  const service = (own: Generation['ecs'], part: number) => ({ ...forEachHome(own, () => part),
    gas: { ...own.gas, energy: wattHours(own.gas.energy * part) }, electricity: { ...own.electricity, energy: wattHours(own.electricity.energy * part) } });
  const ecs = service(whole.ecs, parts.ecs), heating = service(whole.heating, parts.heating);
  const sum = (key: string) => (ecs as unknown as Record<string, number>)[key]! + (heating as unknown as Record<string, number>)[key]!;
  const total = Object.fromEntries((['requestedEnergy', 'remainingEnergy', 'suppliedEnergy', 'thermalLossEnergy', 'gasEnergy', 'auxiliaryEnergy'] as const).map(key => [key, wattHours(sum(key))]));
  // Eq. 2362: the heat that the boiler gives to the rooms, and its power, go by floor area.
  return { ...forEachHome(whole, () => parts.area), ...total, ecs, heating };
}

/** AMB-220: what both zones ask of the boiler, and the part of a home of this zone in it. */
function withOtherZone(request: PlantRequest, { zone: { homes, areaShare }, other, carry }: PlantBeside) {
  const part = (fresh: number, others: number) => demandShare(homes * fresh, others, areaShare);
  const heating = part(request.fresh.heatingWh, other.heatingWh), ecs = part(request.fresh.hotWaterWh, other.hotWaterWh);
  const together = ({ requestedEnergyIncludingCarry, waterTemperatureC }: SharedBoilerServiceRequest, others: number): SharedBoilerServiceRequest =>
    ({ requestedEnergyIncludingCarry: wattHours(requestedEnergyIncludingCarry * homes + others), waterTemperatureC });
  return { heating: together(request.heating, other.heatingWh + carry.heatingWh), ecs: together(request.ecs, other.hotWaterWh + carry.hotWaterWh), zoneParts: { heating, ecs },
    parts: { heating: heating / homes, ecs: ecs / homes, area: areaShare / homes } };
}

/** The request of one home. `fresh` is what it asks in this hour, without what was left over from earlier hours. */
export interface PlantRequest extends Omit<SharedNaturalGasCondensingBoilerHourRequest, 'previous'> {
  readonly fresh: { readonly heatingWh: number; readonly hotWaterWh: number };
}

/**
 * One hour of the boiler. The requests and the result are those of one home, and the boiler itself works for `homes` equal ones (AMB-218): its
 * default efficiency (Eqs. 1072 and 1073) and its load follow from its whole power. Its history is that of the machine. With `beside` it
 * also works for the other zone (AMB-220).
 */
export function advanceSharedGasRadiatorGeneration(boiler: ReturnType<typeof prepareSharedNaturalGasCondensingBoiler>,
  { fresh, ...request }: PlantRequest, previous: SharedGasHeatingCheckpoint, homes = 1, beside?: PlantBeside) {
  if (!Number.isFinite(previous.recoveredGenerationHeat.convective) || !Number.isFinite(previous.recoveredGenerationHeat.radiative)) {
    throw new Error('Shared gas requires explicit finite signed prior recovery.');
  }
  const equal = ({ requestedEnergyIncludingCarry, waterTemperatureC }: SharedBoilerServiceRequest): SharedBoilerServiceRequest =>
    ({ requestedEnergyIncludingCarry: wattHours(requestedEnergyIncludingCarry * homes), waterTemperatureC });
  const asked = beside === undefined ? { heating: equal(request.heating), ecs: equal(request.ecs), parts: { heating: 1 / homes, ecs: 1 / homes, area: 1 / homes }, zoneParts: undefined }
    : withOtherZone({ ...request, fresh }, beside);
  const whole = calculateSharedNaturalGasCondensingBoilerHour(boiler, { ...request, ecs: asked.ecs, heating: asked.heating, previous: previous.boiler });
  const generation = homes === 1 && beside === undefined ? whole : generationOfHome(whole, asked.parts), { zoneParts } = asked;
  return { generation, injectedGenerationRecovery: { ...previous.recoveredGenerationHeat }, nextState: {
    boiler: whole.nextState, recoveredGenerationHeat: recoverGasGeneration(generation.componentAmbientEnergy),
    ...(zoneParts === undefined ? {} : { othersCarry: { heatingWh: whole.heating.remainingEnergy * (1 - zoneParts.heating), hotWaterWh: whole.ecs.remainingEnergy * (1 - zoneParts.ecs) } }) } };
}

/** What this zone asks of the plant in one hour, for the calculation of the other (AMB-220). */
export function zoneOnPlantHour({ network, designMeanC, heatingAuthorized, drawnWh, water }: {
  readonly network: ReturnType<typeof calculateSharedHpGroupHydraulicHour>; readonly designMeanC: number; readonly heatingAuthorized: boolean;
  /** Of one home, at the taps. */
  readonly drawnWh: number;
  readonly water: { readonly pipeLoss: number; readonly loop?: HotWaterLoopHour };
}, homes: number): ZoneOnPlantHour {
  if (network.ofZone === undefined) throw new Error('Two zones on one plant need the heating circuits of each.');
  const hotWaterWh = homes * (drawnWh + water.pipeLoss), { loop } = water;
  return { circuit: network.ofZone, heatingWh: homes * network.generationFreshRequest, networkMeanC: network.generationNetworkMeanC, designMeanC, relaunch: network.relaunch,
    heatingAuthorized, drawnWh: hotWaterWh - homes * (loop === undefined ? 0 : loop.insideLossWh + loop.outsideLossWh), hotWaterWh };
}
