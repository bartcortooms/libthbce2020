import { captureOwnData, captureOwnedField } from '../core/own-data.js';
import { validateCeilingFanInstallation, type DhCeilingFanSystem, type DhFanRoom } from '../core/thermal-model/dh-ceiling-fan.js';
import { captureDhCeilingFanEnsemble, isDhCeilingFanEnsemble, type DhCeilingFanEnsemble } from '../core/thermal-model/dh-ceiling-fan-ensemble.js';
import { prepareNaturalGasCondensingBoiler, calculateNaturalGasCondensingBoilerHour, type NaturalGasCondensingBoilerHourRequest, type PreparedNaturalGasCondensingBoiler, type NaturalGasCondensingBoilerDeclaration,
  type NaturalGasCondensingBoilerState, type BoilerElectricityOnOneLine } from '../core/generation/natural-gas-condensing-boiler.js';
import { calculateSharedHpGroupHydraulicHour, deriveUnderfloorIntergroupMaximum, requireSharedHpHydronicPairing,
  type HydronicRadiatorHydraulicCircuit } from '../core/thermal-model/underfloor-hydraulic-hour.js';
import type { DhSingleHydronicRadiatorEmitterInput } from '../core/thermal-model/dh-heating-emission.js';
import { requireHeatingOnlyHydraulicControl } from './heating-only-air-water-thd-floor-demand-hour.js';
import type { HydraulicHeatingGenerationControl } from '../core/generation/hydraulic-heating-temperature.js';
import type { SharedHpThDUnderfloorPredecessor } from './residential-shared-hp-thd-demand-hour.js';
import type { Building } from '../core/building/types.js';
import { celsius, wattHours, type Celsius, type WattHours } from '../utils/units.js';

export const GAS_RADIATOR_TOPOLOGY = 'NATURAL_GAS_CONDENSING_RADIATORS_INSTANTANEOUS_ELECTRIC_ECS' as const;
export interface GasRadiatorHeatingInstallation {
  readonly generator: NaturalGasCondensingBoilerDeclaration;
  readonly emitter: DhSingleHydronicRadiatorEmitterInput;
  readonly hydraulic: HydronicRadiatorHydraulicCircuit;
  /** ✅ §8.17.3.5.10 Eq1010: constant water, or the temperature of the radiator network. */
  readonly generationControl: HydraulicHeatingGenerationControl;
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

export function captureGasRadiatorHeatingInstallation(input: GasRadiatorHeatingInstallation): GasRadiatorHeatingInstallation {
  return captureOwnData(input, 'gasHeatingInstallation');
}

/** ✅ §8.7 Eqs851/854–862: one running hour, which refuses a circuit that the year could not calculate. */
function requireRadiatorCircuit(hydraulic: HydronicRadiatorHydraulicCircuit): void {
  calculateSharedHpGroupHydraulicHour(hydraulic, { groupId: hydraulic.groupId, emitterWaterRequest: wattHours(1),
    meanIndoorAirC: celsius(19), outdoorAirC: celsius(0), unheatedBufferFactor: 1, relaunch: false });
}

/** The radiators with their circuit and temperature law, behind the generator of this group: a boiler, or the substation of a heat network. */
export function requireRadiatorsOf(installation: Omit<GasRadiatorHeatingInstallation, 'generator'> & { readonly generator: { readonly groupId: string; readonly generationId: string } }, groupId: string): void {
  const { generator, emitter, hydraulic, generationControl } = installation;
  if (Object.keys(installation).some(key => !['generator', 'emitter', 'hydraulic', 'generationControl',
    'unheatedBufferFactor', 'source', 'basis'].includes(key)) || !installation.source?.trim() ||
      !installation.basis?.trim() || generator?.groupId !== groupId || hydraulic?.groupId !== groupId ||
      hydraulic.generationId !== generator.generationId || emitter?.kind !== 'SINGLE_HYDRONIC_RADIATOR' ||
      !Number.isFinite(installation.unheatedBufferFactor) || installation.unheatedBufferFactor < 0 ||
      installation.unheatedBufferFactor > 1 || !hydraulic.temperatureControl || !hydraulic.network) {
    throw new Error('Gas heating requires one attributed radiator installation with its own circuit and temperature law.');
  }
  requireSharedHpHydronicPairing(emitter, hydraulic);
  requireHeatingOnlyHydraulicControl(generationControl, deriveUnderfloorIntergroupMaximum(hydraulic));
  requireRadiatorCircuit(hydraulic);
  if (generationControl.generatorMaximumC !== 100 || (generationControl.kind === 'CONSTANT' &&
      (generationControl.constantWaterC < 30 || generationControl.constantWaterC > 100))) throw new Error('Condensing boiler active design must obey source 30–100°C limits.');
}

/** §8.7 Eq900 / §8.17 Eq983: the mean water temperature at the design point, not a guessed boiler rating. */
export function prepareGasRadiatorHeating(input: GasRadiatorHeatingInstallation, groupId: string, oneLine?: BoilerElectricityOnOneLine) {
  const installation = captureGasRadiatorHeatingInstallation(input), { generator } = installation;
  requireRadiatorsOf(installation, groupId);
  return Object.freeze({ installation, boiler: prepareNaturalGasCondensingBoiler(generator, oneLine) });
}

/** §8.17.3.5.8: heated heating ambient20°C; unheated location uses actual btherm. */
export function gasHeatingAmbient(installation: GasRadiatorHeatingInstallation, authorized: boolean,
  outdoorC: Celsius): Celsius {
  const reference = authorized ? 20 : 23; // ✅ heating-only authorization / otherwise branch.
  return celsius(installation.generator.location === 'HEATED_VOLUME' ? reference
    : installation.unheatedBufferFactor * outdoorC + (1 - installation.unheatedBufferFactor) * reference);
}

/** §11.1.3.2 Eq2362 and Eqs2364–2365: count-one/full-area component output, recovered once at h+1. */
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
  readonly count: 1; readonly period: 'DAY'; readonly usage: 'INDIVIDUAL_HOUSE'; readonly servedRoom: DhFanRoom;
};
/** The fans of a house with a gas boiler, a gas water heater or a heating-only heat pump on radiators: that one fan, or an ensemble (AMB-106). */
export type HouseCeilingFans = GasDayCeilingFan | DhCeilingFanEnsemble;
/** Capture and check the installed fans against the one group of the house. Undefined when it has none. */
export function captureHouseCeilingFans(owner: object & { readonly building: Building }, key: 'ceilingFan' | 'comfortEnhancement'): HouseCeilingFans | undefined {
  const geometry = () => { const { id, area, volume } = owner.building.zones[0].groups[0]; return { groupId: id, area, volume }; };
  if (isDhCeilingFanEnsemble(Object.getOwnPropertyDescriptor(owner, key)?.value))
    return captureDhCeilingFanEnsemble(captureOwnedField(owner, key, key), geometry(), key);
  const fan = captureGasDayCeilingFan(owner, key, key);
  if (fan !== undefined) validateCeilingFanInstallation(fan, geometry());
  return fan;
}
/** Inspect selected own-data before annual/public spreads; explicit D NONE differs from omitted C. */
export function captureGasDayCeilingFan(owner: object, key: 'ceilingFan' | 'comfortEnhancement', path: string): GasDayCeilingFan | undefined {
  const descriptor = Object.getOwnPropertyDescriptor(owner, key);
  if (!descriptor && !(key in owner) && key === 'ceilingFan') return undefined;
  if (!descriptor || !descriptor.enumerable || !('value' in descriptor)) throw new Error(`${path} requires stable enumerable own data.`);
  if (key === 'ceilingFan' && descriptor.value === undefined) return undefined;
  if (key === 'comfortEnhancement' && descriptor.value === 'NONE') return undefined;
  const fan = captureOwnedField<DhCeilingFanSystem>(owner, key, path);
  if (!fan || typeof fan !== 'object' || fan.kind !== 'RESIDENTIAL_CEILING_FAN' || fan.usage !== 'INDIVIDUAL_HOUSE' ||
      fan.count !== 1 || fan.period !== 'DAY' || fan.control !== 'MANUAL' || fan.mounting !== 'CEILING_FIXED' || fan.servedRoom?.activity !== 'DAY')
    throw new Error(`${path} requires one actual ceiling-fixed MANUAL DAY fan and DAY served room in the uncooled gas house.`);
  const keys = ['kind', 'fanTypeId', 'groupId', 'count', 'mounting', 'usage', 'period', 'control', 'servedRoom', 'maxFlow', 'maxPower', 'flowStatus', 'powerStatus'];
  for (const field of Object.keys(fan)) if (!keys.includes(field)) throw new Error(`${path}.${field} is not a declared MANUAL DAY fan operand.`);
  for (const field of Object.keys(fan.servedRoom)) if (!['activity', 'id', 'groupId', 'area', 'ceilingHeight'].includes(field)) throw new Error(`${path}.servedRoom.${field} is not a declared room operand.`);
  return { ...fan, count: 1, period: 'DAY', control: 'MANUAL', usage: 'INDIVIDUAL_HOUSE' } as GasDayCeilingFan;
}
