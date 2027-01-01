/** REQ-053: secondary ECS recovery needed by the actual first Th-D family. */
import { UsageType } from '../building/types.js';
import type { HotWaterLoop } from './hot-water-loop.js';
import type { ThermalGroup } from '../types.js';
import { prepareDhMiEcsDemand, type DhMiEcsDemandEmitter } from './dh-ecs-demand.js';
import { scenarioTime } from '../calendar/conventional-calendar.js';
import { isVacationDay } from '../internal-gains/schedule-matrices.js';
import {
  type Celsius, type Kelvin, type Length, type WattHours, type Watts,
  celsius, kelvinToCelsius, meters, wattHours, watts,
} from '../../utils/units.js';

/** Explicit installed topology; no storage, primary network or water recovery. */
export interface DhDomesticHotWaterInput {
  readonly kind: 'SINGLE_DWELLING_INSTANTANEOUS_JOULE' | 'COLLECTIVE_IDENTICAL_NETWORKS_INSTANTANEOUS_JOULE' |
    'SINGLE_DWELLING_INSTANTANEOUS_SHARED_GAS' | 'SINGLE_DWELLING_INSTANTANEOUS_STANDALONE_GAS';
  readonly groupId: string;
  /** Entered length per identical circuit (method delta_lvc=1). */
  readonly heatedPipeLength: Length;
  readonly pipeInternalDiameter: Length;
  readonly identicalNetworks: number;
  readonly distributionTemperature: Celsius;
  readonly outsidePipe: 'NONE';
  /** A loop of the building behind a gas boiler that heats several homes (AMB-195 and AMB-218). */
  readonly primaryNetwork: 'NONE' | HotWaterLoop;
  readonly storage: 'NONE';
  readonly greywaterRecovery: 'NONE';
  /** Positive nominal residential demand, full-share shower/thermostatic emitter. */
  readonly drawSchedule: 'RESIDENTIAL_CONVENTIONAL_POSITIVE_DEMAND';
}

/** REQ-067: selected direct secondary draw from an indirect-charged ECS tank. */
export interface DhStorageSecondaryDistributionInput {
  readonly kind: 'SINGLE_DWELLING_DIRECT_STORAGE_SECONDARY_ECS';
  readonly groupId: string;
  readonly networkId: string;
  readonly storageAssemblyId: string;
  readonly heatedPipeLength: Length;
  readonly pipeInternalDiameter: Length;
  readonly identicalNetworks: number;
  readonly distributionTemperature: Celsius;
  readonly outsidePipe: 'NONE';
  readonly primaryNetwork: 'NONE';
  readonly greywaterRecovery: 'NONE';
  /** It also gives the number of cold plugs in an hour with a draw (Table 279): 3 in homes, 2 in offices. */
  readonly drawSchedule: 'RESIDENTIAL_CONVENTIONAL_POSITIVE_DEMAND' | 'OFFICE_CONVENTIONAL_DEMAND';
  /** Table 279, for a use that is neither housing nor offices. Omit for these. */
  readonly coldPlugsPerHour?: 2 | 3 | 4;
}

/** REQ-053 / AMB-068: explicit election of the default length (Eq1729; the name keeps an earlier number). Entered numbers keep their meaning. */
export type HeatedEcsPipeLength = Length | { readonly kind: 'SOURCE_EQ1730' };
export type DhDomesticHotWaterDeclaration = Omit<DhDomesticHotWaterInput, 'heatedPipeLength'> & {
  readonly heatedPipeLength: HeatedEcsPipeLength;
};
export type DhStorageSecondaryDistributionDeclaration = Omit<DhStorageSecondaryDistributionInput, 'heatedPipeLength' | 'drawSchedule'> & {
  readonly heatedPipeLength: HeatedEcsPipeLength;
  readonly drawSchedule: 'RESIDENTIAL_CONVENTIONAL_POSITIVE_DEMAND';
};

/** Actual building ownership, available at native preparation rather than in an hourly loss calculator. */
export interface EcsHeatedLengthContext {
  readonly group: Pick<ThermalGroup, 'id' | 'area'>;
  readonly usage: UsageType;
}
export interface EcsHeatedLengthProvenance {
  readonly choice: 'SOURCE_EQ1730';
  readonly source: 'Annexe III §9.7.3.1.3 Eq1729; §9.6.3.2.2 Eq1682';
  readonly groupId: string;
  readonly emitterId: string;
  readonly servedAreaM2: number;
  readonly heatedPipeLengthM: number;
}

/** ✅ Eq1729: habitation Lvc = 6 A_served / 80 m; Eq1682 supplies the actual emitter-served area.
 * AMB-068 leaves the default/count interaction unresolved: this election admits count1 only.
 * The numeric hourly Eq1732 body below remains independent of declaration resolution.
 */
export function resolveEcsHeatedPipeLength<T extends DhDomesticHotWaterDeclaration | Omit<DhStorageSecondaryDistributionDeclaration, 'outsidePipe' | 'primaryNetwork' | 'drawSchedule'>>(
  declaration: T, context?: EcsHeatedLengthContext, emitter?: DhMiEcsDemandEmitter,
): { readonly secondary: Omit<T, 'heatedPipeLength'> & { readonly heatedPipeLength: Length };
  readonly provenance?: EcsHeatedLengthProvenance } {
  if (!declaration) throw new Error('ECS heated length requires an explicit secondary declaration.');
  if (context && emitter && emitter.usage !== context.usage) throw new Error('The ECS emitter must have the usage of its own zone.');
  const value = declaration.heatedPipeLength;
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value < 0) throw new Error('ECS entered heated length must be finite and nonnegative.');
    return { secondary: { ...declaration, heatedPipeLength: value } };
  }
  if (!value || typeof value !== 'object' || Array.isArray(value) || value.kind !== 'SOURCE_EQ1730' ||
      Reflect.ownKeys(value).length !== 1 || !Object.hasOwn(value, 'kind')) {
    throw new Error('ECS heated length requires an entered number or exact {kind:SOURCE_EQ1730} election.');
  }
  if (declaration.identicalNetworks !== 1) throw new Error('AMB-068: SOURCE_EQ1730 requires exactly one network; entered countN remains supported.');
  if (!context || (context.usage !== UsageType.SINGLE_FAMILY_HOUSE && context.usage !== UsageType.COLLECTIVE_HOUSING) || !context.group ||
      typeof context.group.id !== 'string' || !context.group.id.trim() ||
      !Number.isFinite(context.group.area) || context.group.area <= 0 || !emitter) {
    throw new Error('SOURCE_EQ1730 requires the actual group of one house or flat, its zone usage and owned ECS emitter.');
  }
  const preparedEmitter = prepareDhMiEcsDemand(emitter);
  if (declaration.groupId !== context.group.id || preparedEmitter.groupId !== context.group.id ||
      emitter.groupArea !== context.group.area ||
      ('networkId' in declaration && declaration.networkId !== preparedEmitter.secondaryNetworkId)) {
    throw new Error('SOURCE_EQ1730 requires matching actual group area, emitter and storage secondary network ownership.');
  }
  const servedAreaM2 = context.group.area * emitter.servedAreaShare;
  const heatedPipeLength = meters(6 * servedAreaM2 / 80);
  if (!Number.isFinite(heatedPipeLength)) throw new Error('SOURCE_EQ1730 derived heated length must be finite.');
  return { secondary: { ...declaration, heatedPipeLength }, provenance: Object.freeze({
    choice: 'SOURCE_EQ1730', source: 'Annexe III §9.7.3.1.3 Eq1729; §9.6.3.2.2 Eq1682',
    groupId: context.group.id, emitterId: preparedEmitter.emitterId, servedAreaM2, heatedPipeLengthM: heatedPipeLength,
  }) };
}

export interface DhDomesticHotWaterHourInput {
  readonly hour: number;
  readonly groupId: string;
  readonly meanAirTemperature: Kelvin;
  /** Genuine Eq1693 nonzero demand; annual caller uses the scenario below. */
  readonly drawOccurred: boolean;
  readonly previousDraw: { readonly endHour: number; readonly occurred: boolean };
}

export interface DhRecoveredWaterHeat {
  /** One-hour Wh converted to W for injection at the NEXT timestep. */
  readonly convective: Watts;
  readonly radiative: Watts;
}

export interface DhDomesticHotWaterHourResult {
  readonly endHour: number;
  readonly drawOccurred: boolean;
  readonly pipeVolumeLitres: number;
  readonly successiveDrawFactor: number;
  readonly pipeLoss: WattHours;
  readonly unrecoveredLoss: WattHours;
  readonly recoveredForNextHour: DhRecoveredWaterHeat;
}

/** ✅ Table 279 (p. 1072): cold plugs in an hour with a draw. */
const COLD_PLUGS = { RESIDENTIAL_CONVENTIONAL_POSITIVE_DEMAND: 3, OFFICE_CONVENTIONAL_DEMAND: 2 } as const;

/** ✅ §9.7 Eqs1730–1732 and §11.1 Eqs2357/2364–2365: same direct secondary network for both generator families. */
function calculateDirectSecondaryDistribution(
  system: Pick<DhDomesticHotWaterInput, 'groupId' | 'heatedPipeLength' | 'pipeInternalDiameter' |
    'identicalNetworks' | 'distributionTemperature' | 'outsidePipe' | 'primaryNetwork' |
    'greywaterRecovery'> & Pick<DhStorageSecondaryDistributionInput, 'drawSchedule' | 'coldPlugsPerHour'>,
  input: DhDomesticHotWaterHourInput,
): DhDomesticHotWaterHourResult {
  for (const key of ['outsidePipe', 'primaryNetwork', 'greywaterRecovery'] as const) {
    if (system[key] !== 'NONE') throw new Error(`DH ECS ${key} must explicitly be NONE in this supported family.`);
  }
  if (!input || typeof system.groupId !== 'string' || system.groupId.length === 0 || input.groupId !== system.groupId) {
    throw new Error('DH ECS requires matching nonempty group ownership.');
  }
  if (!Number.isInteger(input.hour) || input.hour < 1 || !input.previousDraw ||
      input.previousDraw.endHour !== input.hour - 1 || typeof input.drawOccurred !== 'boolean' ||
      typeof input.previousDraw.occurred !== 'boolean') {
    throw new Error('DH ECS requires current draw and genuine immediately preceding draw state.');
  }
  if (!Number.isFinite(system.heatedPipeLength) || system.heatedPipeLength < 0 ||
      !Number.isFinite(system.pipeInternalDiameter) || system.pipeInternalDiameter <= 0 ||
      !Number.isInteger(system.identicalNetworks) || system.identicalNetworks < 1) {
    throw new Error('DH ECS requires nonnegative entered length, positive diameter and positive integer network count.');
  }
  celsius(system.distributionTemperature);
  if (!Number.isFinite(system.distributionTemperature) || system.distributionTemperature < 40) {
    throw new Error('DH ECS distribution temperature must be explicitly at least mixed-water temperature 40°C.');
  }
  const room = kelvinToCelsius(input.meanAirTemperature);
  if (!Number.isFinite(room)) throw new Error('DH ECS requires finite actual mean room temperature.');
  const volume = system.heatedPipeLength * Math.PI * system.pipeInternalDiameter ** 2 / 4 * 1000;
  const plugs = system.coldPlugsPerHour ?? COLD_PLUGS[system.drawSchedule];
  const successive = input.drawOccurred ? (input.previousDraw.occurred ? (plugs - 1) / plugs : 1) : 0;
  // Eq1732 deliberately has no max(0,...) for the heated-volume limb.
  const loss = 1.163 * volume * (system.distributionTemperature - room) * plugs * successive * system.identicalNetworks;
  if (!Number.isFinite(loss)) throw new Error('DH ECS secondary loss must be finite.');
  return {
    endHour: input.hour, drawOccurred: input.drawOccurred,
    pipeVolumeLitres: volume, successiveDrawFactor: successive,
    pipeLoss: wattHours(loss), unrecoveredLoss: wattHours(.4 * loss),
    recoveredForNextHour: { convective: watts(.3 * loss), radiative: watts(.3 * loss) },
  };
}

export function calculateDhStorageSecondaryDistributionHour(
  system: DhStorageSecondaryDistributionInput, input: DhDomesticHotWaterHourInput,
): DhDomesticHotWaterHourResult {
  if (!system || system.kind !== 'SINGLE_DWELLING_DIRECT_STORAGE_SECONDARY_ECS' ||
      !system.storageAssemblyId?.trim() || !system.networkId?.trim() ||
      system.identicalNetworks !== 1 || !Object.hasOwn(COLD_PLUGS, system.drawSchedule)) {
    throw new Error('DH ECS storage secondary requires one identified direct single-house network and draw schedule.');
  }
  return calculateDirectSecondaryDistribution(system, input);
}

/**
 * @source ✅ Annexe III §4.1.3.6.8 Eq46; ch15 maison individuelle ECS rows:
 * every day has nonzero cells8,9,18..22; the annual factor is nonzero except
 * December week4. Only zero/nonzero is needed in §9.7 Eq1731: no rounded
 * weekly factor is normalized or used as a full demand calculation here.
 * §9.6 Eq1693: positive nominal/corrected volume and Teau<40 imply Qw>0.
 * The caller must supply the hourly cold-water temperature from the weather record.
 * Flats draw water in cell 23 too (sheet LC of the scenarios workbook, AMB-181).
 */
export function getResidentialDhWaterDraw(iteration: number, coldWaterTemperature: Celsius,
  usage: UsageType = UsageType.SINGLE_FAMILY_HOUSE): boolean {
  const time = scenarioTime(iteration);
  celsius(coldWaterTemperature);
  if (!Number.isFinite(coldWaterTemperature) || coldWaterTemperature >= 40) {
    throw new Error('DH ECS positive-demand branch requires genuine finite hourly cold water below 40°C.');
  }
  const cell = time.cell;
  return !isVacationDay(time.dayOfYear) && (cell === 8 || cell === 9 || (cell >= 18 && cell <= (usage === UsageType.COLLECTIVE_HOUSING ? 23 : 22)));
}

/**
 * @source ✅ Annexe III §9.7 Eqs1730–1732/Table279; §11.1.1 next-hour
 * injection; Table324 and Eqs2357/2364/2365 (60% recovered, half convective).
 * §8.18 Eqs1065/1070 and §8.18.3.3 set direct Joule generator losses to zero;
 * no generator output or consumption calculation is needed for that result.
 * REQ-102: the selected shared-gas instantaneous limb reuses only §9.7 secondary
 * distribution; its actual boiler losses, auxiliary and recovery remain in §8.19.
 * No predecessor is synthesized here, including hour1 (REQ-052 owns startup).
 */
export function calculateDhDomesticHotWaterHour(
  system: DhDomesticHotWaterInput,
  input: DhDomesticHotWaterHourInput
): DhDomesticHotWaterHourResult {
  if (!system || (system.kind !== 'SINGLE_DWELLING_INSTANTANEOUS_JOULE' &&
      system.kind !== 'COLLECTIVE_IDENTICAL_NETWORKS_INSTANTANEOUS_JOULE' &&
      system.kind !== 'SINGLE_DWELLING_INSTANTANEOUS_SHARED_GAS' &&
      system.kind !== 'SINGLE_DWELLING_INSTANTANEOUS_STANDALONE_GAS') ||
      system.drawSchedule !== 'RESIDENTIAL_CONVENTIONAL_POSITIVE_DEMAND') {
    throw new Error('DH ECS requires its explicit residential instantaneous topology and draw schedule.');
  }
  if (system.storage !== 'NONE') throw new Error('DH ECS instantaneous storage must explicitly be NONE.');
  return calculateDirectSecondaryDistribution(system, input);
}
