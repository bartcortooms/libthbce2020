/** REQ-103: independently owned type104 ECS generation, carry and next-hour recovery. */
import { prepareInstantaneousNaturalGasWaterHeater, calculateInstantaneousNaturalGasWaterHeaterHour,
  type InstantaneousNaturalGasWaterHeaterDeclaration, type InstantaneousNaturalGasWaterHeaterState,
  type InstantaneousNaturalGasWaterHeaterHourRequest, type NoDefaultLoss } from '../core/generation/instantaneous-natural-gas-water-heater.js';
import { captureOwnData } from '../core/own-data.js';
import { recoverGasGeneration } from './gas-radiator-heating.js';
import { celsius, type Celsius, type WattHours } from '../utils/units.js';

export const STANDALONE_GAS_ECS_TOPOLOGY = 'DIRECT_JOULE_WITH_STANDALONE_INSTANTANEOUS_GAS_ECS' as const;
export interface StandaloneGasHotWaterInstallation {
  readonly generator: InstantaneousNaturalGasWaterHeaterDeclaration;
  /** Actual generation temperature, distinct from the secondary draw/emission temperature. */
  readonly operatingWaterC: number;
  readonly operatingWaterSource: string;
  /** §8.4 Eq839 + §8.17.3.5.8: this dedicated ECS generation has neither heating nor cooling. */
  readonly generationAmbient: { readonly heatingServiceIndicator: 0; readonly coolingServiceIndicator: 0;
    readonly source: string;
    readonly unheatedBufferFactor: 'NOT_APPLICABLE_HEATED_VOLUME' |
      { readonly kind: 'CONSTANT'; readonly value: number; readonly source: string } |
      { readonly kind: 'HOURLY'; readonly values: readonly number[]; readonly source: string };
    /** §8.4 daily procedure is Th-C only; this retains the explicitly elected Th-D topology extension. */
    readonly thDModeExtension: 'DEDICATED_ECS_GENERATION_AMBIENT' };
  readonly source: string;
  readonly basis: 'ACTUAL_DECLARATION' | 'REFERENCE_EQUIPMENT';
}
export interface StandaloneGasHotWaterCheckpoint {
  readonly waterHeater: InstantaneousNaturalGasWaterHeaterState;
  readonly recoveredGenerationHeat: { readonly convective: WattHours; readonly radiative: WattHours };
}
export interface StandaloneGasDhHotWaterCheckpoint extends StandaloneGasHotWaterCheckpoint {
  readonly remainingEnergy: WattHours;
  readonly undersizedHours: number;
  readonly startupConvention: 'CALLER_AUTHORED_MODE_OWNED';
}
export function prepareStandaloneGasHotWater(raw: StandaloneGasHotWaterInstallation, groupId: string, hypothesis?: NoDefaultLoss) {
  const installation = captureOwnData(raw, 'standaloneGasHotWaterInstallation');
  if (Object.keys(installation).some(key => !['generator', 'operatingWaterC', 'operatingWaterSource', 'generationAmbient', 'source', 'basis'].includes(key)) ||
      !Number.isFinite(installation.operatingWaterC) || installation.operatingWaterC < -50 || installation.operatingWaterC > 100 ||
      typeof installation.operatingWaterSource !== 'string' || !installation.operatingWaterSource.trim() ||
      typeof installation.source !== 'string' || !installation.source.trim() ||
      !['ACTUAL_DECLARATION', 'REFERENCE_EQUIPMENT'].includes(installation.basis)) {
    throw new Error('Standalone gas ECS requires explicit attributed actual operating water and installation basis.');
  }
  const ambient = installation.generationAmbient;
  if (!ambient || Object.keys(ambient).some(key => !['heatingServiceIndicator', 'coolingServiceIndicator', 'source', 'unheatedBufferFactor', 'thDModeExtension'].includes(key)) || ambient.heatingServiceIndicator !== 0 || ambient.coolingServiceIndicator !== 0 ||
      typeof ambient.source !== 'string' || !ambient.source.trim() || ambient.thDModeExtension !== 'DEDICATED_ECS_GENERATION_AMBIENT') {
    throw new Error('Standalone gas ECS requires attributed generation service indicators0/0 and the explicit Th-D ambient scope election.');
  }
  const factor = ambient.unheatedBufferFactor;
  const valid = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1;
  if (installation.generator.location === 'HEATED_VOLUME' ? factor !== 'NOT_APPLICABLE_HEATED_VOLUME'
    : factor === 'NOT_APPLICABLE_HEATED_VOLUME' || !factor || typeof factor.source !== 'string' || !factor.source.trim() ||
      (factor.kind === 'CONSTANT' ? !valid(factor.value) || Object.keys(factor).some(key => !['kind', 'value', 'source'].includes(key)) : factor.kind !== 'HOURLY' || !Array.isArray(factor.values) ||
        factor.values.length !== 8760 || Object.keys(factor).some(key => !['kind', 'values', 'source'].includes(key)) || factor.values.some(value => !valid(value)))) {
    throw new Error('Standalone gas ECS requires its actual location and explicit sourced constant or hourly unheated btherm.');
  }
  if (installation.generator.basis !== installation.basis) throw new Error('Standalone gas ECS installation and product must retain the same declared basis.');
  const waterHeater = prepareInstantaneousNaturalGasWaterHeater(installation.generator, hypothesis);
  if (waterHeater.groupId !== groupId) throw new Error('Standalone gas ECS belongs to its actual served group.');
  return Object.freeze({ installation, waterHeater });
}
/** ✅ §8.17.3.5.8: separate house heating never authorizes this dedicated ECS generation. */
export function standaloneGasGenerationAmbient(installation: StandaloneGasHotWaterInstallation, outdoorC: Celsius, iteration: number): Celsius {
  if (!Number.isSafeInteger(iteration) || iteration < 0 || iteration >= 8760 || !Number.isFinite(outdoorC)) throw new Error('Standalone gas ambient needs an actual annual hour and outdoor temperature.');
  if (installation.generator.location === 'HEATED_VOLUME') return celsius(23);
  const factor = installation.generationAmbient.unheatedBufferFactor;
  if (factor === 'NOT_APPLICABLE_HEATED_VOLUME') throw new Error('Unheated standalone gas ambient requires its authored btherm.');
  const value = factor.kind === 'CONSTANT' ? factor.value : factor.values[iteration];
  if (!Number.isFinite(value) || value < 0 || value > 1) throw new Error('Unheated gas btherm must be finite in[0,1].');
  return celsius(value * outdoorC + (1 - value) * 23);
}
export function requireStandaloneGasHotWaterCheckpoint(raw: StandaloneGasHotWaterCheckpoint,
  installation: StandaloneGasHotWaterInstallation, endHour: number): StandaloneGasHotWaterCheckpoint {
  const checkpoint = captureOwnData(raw, 'standaloneGasHotWaterCheckpoint');
  const history = checkpoint?.waterHeater, owner = installation.generator;
  if (!history || history.endHour !== endHour || history.generatorId !== owner.generatorId ||
      history.generationId !== owner.generationId || history.groupId !== owner.groupId ||
      !Number.isFinite(checkpoint.recoveredGenerationHeat?.convective) || !Number.isFinite(checkpoint.recoveredGenerationHeat.radiative)) {
    throw new Error('Standalone gas ECS requires its own contiguous generation and recovered-energy predecessor.');
  }
  return checkpoint;
}
/** Source §8.20.3.9 supplies component ambient exchange; §11.1 recovers once at h+1. */
export function standaloneGasHotWaterHour(waterHeater: ReturnType<typeof prepareInstantaneousNaturalGasWaterHeater>,
  request: Omit<InstantaneousNaturalGasWaterHeaterHourRequest, 'previous'>, previous: StandaloneGasHotWaterCheckpoint) {
  const generation = calculateInstantaneousNaturalGasWaterHeaterHour(waterHeater, { ...request, previous: previous.waterHeater });
  return { generation, injectedGenerationRecovery: { ...previous.recoveredGenerationHeat }, nextState: {
    waterHeater: generation.nextState, recoveredGenerationHeat: recoverGasGeneration(generation.componentAmbientEnergy) } };
}
