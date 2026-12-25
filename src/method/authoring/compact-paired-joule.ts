/** REQ-097. Declare one ordinary Joule heater paired with a towel heater. */
import type { CompactDirectJouleInstallation } from './compact-residential.js';
import type { PairedJouleEmitter, PairedJouleRoom, PairedJouleTowelEmitterInput, DhHeatingTemporalControl } from '../core/thermal-model/dh-heating-emission.js';
import { requirePairedJouleHeatingInstallation } from '../simulation/paired-joule-towel-generation-hour.js';
import type { DirectJouleGenerator } from '../core/generation/direct-joule.js';
import { watts, kelvinDifference } from '../utils/units.js';

/** Serializable, explicitly selected native Joule control status; temperature differences are declared in K. */
export type CompactPairedJouleTemporalControl =
  | { status: 'SOURCE_DEFAULT'; shutoff: 'TOTAL_SHUTOFF' | 'NO_TOTAL_SHUTOFF' }
  | { status: 'CERTIFIED'; variationK: number }
  | { status: 'JUSTIFIED'; measuredVariationK: number };

/** Every served room repeats its actual inventory ID, area and source; no capacity-derived room allocation. */
export interface CompactPairedJouleHeating {
  rooms: readonly PairedJouleRoom[];
  ordinaryRooms: readonly PairedJouleRoom[];
  towel: {
    rooms: readonly PairedJouleRoom[];
    emitter: Pick<PairedJouleEmitter, 'ceilingBand' | 'source'> & {
      /** Table82 classA is an integrated heated floor, incompatible with this ordinary unheated-slab family. */
      spatialClass: Exclude<PairedJouleEmitter['spatialClass'], 'A'>;
      temporalControl: CompactPairedJouleTemporalControl;
      convectionCategory: 'WALL_RADIANT';
    };
    generator: { nominalPowerW: number; source: string };
  };
  source: string;
}
/** Actual hour-zero heating stocks; the native checkpoint admits a consecutive counter no greater than its hour0. */
export interface CompactPairedJouleInitial {
  ordinary: { remainingEnergyWh: number; undersizedHours: 0; source: string };
  towel: { remainingEnergyWh: number; undersizedHours: 0; source: string };
}

function closed(value: unknown, keys: readonly string[], path: string): asserts value is Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) throw new Error(`${path}: declare a complete record.`);
  for (const key of Object.keys(value)) if (!keys.includes(key)) throw new Error(`${path}.${key}: unsupported paired field; none is ignored.`);
}
function sourced(value: unknown, path: string): void {
  if (typeof value !== 'string' || value.trim() === '') throw new Error(`${path}: attribute the actual declaration.`);
}
export function requireCompactPairedJouleInitial(value: unknown): asserts value is CompactPairedJouleInitial {
  closed(value, ['ordinary', 'towel'], 'initial.pairedJouleHeating');
  for (const role of ['ordinary', 'towel'] as const) {
    const previous = value[role], path = `initial.pairedJouleHeating.${role}`;
    closed(previous, ['remainingEnergyWh', 'undersizedHours', 'source'], path);
    sourced(previous.source, `${path}.source`);
    if (typeof previous.remainingEnergyWh !== 'number' || !Number.isFinite(previous.remainingEnergyWh) || previous.remainingEnergyWh < 0)
      throw new Error(`${path}.remainingEnergyWh: declare the actual finite nonnegative stock in Wh.`);
    if (previous.undersizedHours !== 0) throw new Error(`${path}.undersizedHours: native hour-zero checkpoints admit exactly0; supplied counters are never reset.`);
  }
}

/** REQ-097/104: the compact status record as the native one, for the paired and the single Joule emitters alike. */
export function nativeJouleTemporalControl(value: CompactPairedJouleTemporalControl): DhHeatingTemporalControl {
  if (value?.status === 'SOURCE_DEFAULT') return globalThis.structuredClone(value);
  if (value?.status === 'CERTIFIED') return { ...globalThis.structuredClone(value), variationK: kelvinDifference(value.variationK) };
  if (value?.status === 'JUSTIFIED') return { ...globalThis.structuredClone(value), measuredVariationK: kelvinDifference(value.measuredVariationK) };
  throw new Error('Joule temporal control requires an explicit SOURCE_DEFAULT, CERTIFIED or JUSTIFIED status.');
}

/** Adapter-owned identities and literal closed topology; source weights/controls/products are validated by the native owner. */
export function authorCompactPairedJouleHeating(i: CompactDirectJouleInstallation, buildingId: string, groupId: string, areaM2: number): {
  emitter: PairedJouleTowelEmitterInput; ordinary: DirectJouleGenerator; towel: DirectJouleGenerator;
} {
  const pair = i.pairedHeating;
  closed(i.heatingProgramming, ['kind', 'exteriorBaseTemperature'], 'installation.heatingProgramming');
  closed(pair, ['rooms', 'ordinaryRooms', 'towel', 'source'], 'installation.pairedHeating');
  sourced(pair.source, 'installation.pairedHeating.source');
  closed(pair.towel, ['rooms', 'emitter', 'generator'], 'installation.pairedHeating.towel');
  closed(pair.towel.emitter, ['convectionCategory', 'spatialClass', 'ceilingBand', 'temporalControl', 'source'], 'installation.pairedHeating.towel.emitter');
  closed(pair.towel.generator, ['nominalPowerW', 'source'], 'installation.pairedHeating.towel.generator');
  // REQ-097 / REQ-079: Table82 A18041 defines classA as « plancher chauffant »; this family elects an unheated slab.
  const towelSpatialClass: unknown = pair.towel.emitter.spatialClass;
  if (towelSpatialClass === 'A')
    throw new Error('installation.pairedHeating.towel.emitter.spatialClass: Table82 class A is a heated floor, incompatible with the elected unheated slab.');
  closed(i.emitter, ['convectionCategory', 'spatialClass', 'ceilingBand', 'temporalControl', 'source'], 'installation.emitter');
  closed(i.heatingGenerator, ['nominalPowerW', 'source'], 'installation.heatingGenerator');
  sourced(pair.towel.generator.source, 'installation.pairedHeating.towel.generator.source');
  const ordinary: DirectJouleGenerator = { kind: 'DIRECT_JOULE', generatorId: `${buildingId}-heating-joule`,
    generationId: `${buildingId}-heating-generation`, groupId, service: 'HEATING', nominalPower: watts(i.heatingGenerator.nominalPowerW) };
  const towel: DirectJouleGenerator = { kind: 'DIRECT_JOULE', generatorId: `${buildingId}-towel-joule`,
    generationId: `${buildingId}-towel-generation`, groupId, service: 'HEATING', nominalPower: watts(pair.towel.generator.nominalPowerW) };
  if (typeof i.emitter.temporalControl === 'string') throw new Error('installation.emitter.temporalControl: paired heating requires an explicit native SOURCE_DEFAULT, CERTIFIED or JUSTIFIED status.');
  const emitter: PairedJouleTowelEmitterInput = { kind: 'ORDINARY_JOULE_AND_WALL_RADIANT_TOWEL', groupId,
    groupAreaM2: areaM2, rooms: globalThis.structuredClone(pair.rooms), source: pair.source,
    roomCoverage: 'ALL_ROOMS_DISJOINT', generationScope: 'EACH_SERVES_ONLY_THIS_GROUP',
    programming: 'ONE_GROUP_COMMON_PROGRAMMING', distribution: 'FICTITIOUS_LOSSLESS_ID_TYPE_0',
    ordinary: { ...globalThis.structuredClone(i.emitter), temporalControl: nativeJouleTemporalControl(i.emitter.temporalControl),
      emitterId: `${buildingId}-ordinary-emitter`, generatorId: ordinary.generatorId, generationId: ordinary.generationId,
      rooms: globalThis.structuredClone(pair.ordinaryRooms), servedEnergyRatio: 1, presenceDetection: 'NONE', localFans: 'NONE', backLoss: 'NONE', boost: 'NONE' },
    towel: { ...globalThis.structuredClone(pair.towel.emitter), temporalControl: nativeJouleTemporalControl(pair.towel.emitter.temporalControl), emitterId: `${buildingId}-towel-emitter`,
      generatorId: towel.generatorId, generationId: towel.generationId, rooms: globalThis.structuredClone(pair.towel.rooms),
      servedEnergyRatio: 1, presenceDetection: 'NONE', localFans: 'NONE', backLoss: 'NONE', boost: 'NONE' } };
  requirePairedJouleHeatingInstallation(emitter, { ordinary, towel }, groupId, areaM2);
  return { emitter, ordinary, towel };
}
