/** REQ-107: §8.2.4.2 complementary manually regulated wood, with actual regulated principal service. */
import { captureManualLogOwnData } from '../generation/manual-log-own-data.js';
import { kelvinDifference } from '../../utils/units.js';
import { resolveDhSingleJouleEmitter, NON_DUCTED_AIR_SERVED_AREA_SUM_RELATIVE_TOLERANCE,
  type PairedJouleRoom, type PairedJouleEmitter, type DhSingleJouleEmitter } from './dh-heating-emission.js';

export interface ManualLogHeatedRoom extends PairedJouleRoom {
  readonly use: 'DAY' | 'NIGHT' | 'BATHROOM';
  readonly part: 'A' | 'B' | 'BATH';
  readonly levelId: string;
  readonly principalEmitter: 'A_ELECTRIC' | 'B_ELECTRIC' | 'AB_ELECTRIC' | 'BATH_ELECTRIC';
  readonly additionalEmitterReservation: 'NONE' | 'PRESENT';
}
export interface ManualLogRoomConnection {
  readonly firstRoomId: string;
  readonly secondRoomId: string;
  readonly kind: 'OPEN_PASSAGE' | 'OPENABLE_DOOR' | 'NON_OPENABLE_BARRIER';
  readonly source: string;
}
export interface ManualLogStoveEmitter {
  readonly emitterId: string;
  readonly generatorId: string;
  readonly generationId: string;
  readonly stoveRoomId: string;
  readonly type: 'NON_ACCUMULATION_LOG';
  readonly stopControl: 'MANUAL';
  readonly temperatureRegulation: 'MANUAL';
  readonly presenceDetection: 'NONE';
  readonly localFans: 'NONE';
  readonly backLoss: 'NONE';
  readonly source: string;
}
export interface ManualLogPrincipalJouleEmitter extends PairedJouleEmitter {
/** @source ✅ §8.2.4.2: principal system has manual stop and automatic indoor-temperature regulation. */
  readonly stopControl: 'MANUAL';
  readonly temperatureRegulation: 'ROOM_THERMOSTAT';
}
export type ManualLogPrincipalOwnership =
  | { readonly kind: 'COMMON_AB'; readonly electricAB: ManualLogPrincipalJouleEmitter }
  | { readonly kind: 'DISTINCT_AB'; readonly electricA: ManualLogPrincipalJouleEmitter; readonly electricB: ManualLogPrincipalJouleEmitter };
export interface ManualLogComplementaryEmitterInput {
  readonly kind: 'MANUAL_LOG_STOVE_PRINCIPAL_ELECTRIC_BATH_ELECTRIC';
  readonly groupId: string;
  readonly groupAreaM2: number;
  readonly levelId: string;
  readonly rooms: readonly ManualLogHeatedRoom[];
  readonly connections: readonly ManualLogRoomConnection[];
  readonly roomCoverage: 'COMPLETE_ACTUAL_ROOMS';
  readonly levelInventory: readonly { readonly levelId: string; readonly areaM2: number; readonly source: string }[];
  readonly generationScope: 'EACH_SERVES_ONLY_THIS_GROUP';
  readonly programming: 'ONE_GROUP_COMMON_PROGRAMMING';
  readonly distribution: 'FICTITIOUS_LOSSLESS_ID_TYPE_0';
  readonly stove: ManualLogStoveEmitter;
  readonly electricOwnership: ManualLogPrincipalOwnership;
  readonly electricBath: PairedJouleEmitter;
  readonly source: string;
}
function record(value: unknown, keys: readonly string[], path: string): void {
  if (value === null || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).length !== keys.length || keys.some(key => !Object.hasOwn(value, key)))
    throw new Error(`${path} requires its complete closed own-data declaration.`);
}
function named(value: unknown, path: string): void {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`${path} requires an actual nonempty identity or source.`);
}
function positive(value: number, path: string): void {
  if (!Number.isFinite(value) || value <= 0) throw new Error(`${path} requires a finite positive actual area.`);
}
/** 🔧 The relative tolerance of 1e-9 covers arithmetic rounding only. All room areas are required. */
function areaCloses(actual: number, declared: number): boolean {
  const difference = actual - declared;
  return Number.isFinite(actual) && difference <= NON_DUCTED_AIR_SERVED_AREA_SUM_RELATIVE_TOLERANCE * declared &&
    difference >= -NON_DUCTED_AIR_SERVED_AREA_SUM_RELATIVE_TOLERANCE * declared;
}
/**
 * @source ✅ Adopted Annexe III §8.2.4.2/.2.1, A18840–18862; Tables84/86/89,
 * A18056–18166 and §8.1.3.1.7–.8 Eqs797–799. Primary principal A/B is regulated;
 * complementary wood fresh shares are .5A+.25B, never pellet1A+.5B.
 */
export function resolveManualLogComplementaryEmission(declaration: ManualLogComplementaryEmitterInput) {
  const input = captureManualLogOwnData(declaration, 'manualLogHeatingInstallation.emitter');
  record(input, ['kind', 'groupId', 'groupAreaM2', 'levelId', 'rooms', 'connections', 'roomCoverage', 'levelInventory',
    'generationScope', 'programming', 'distribution', 'stove', 'electricOwnership', 'electricBath', 'source'], 'manual log emitter');
  named(input.groupId, 'groupId'); named(input.levelId, 'stove levelId'); named(input.source, 'emitter.source');
  positive(input.groupAreaM2, 'groupAreaM2');
  if (input.kind !== 'MANUAL_LOG_STOVE_PRINCIPAL_ELECTRIC_BATH_ELECTRIC' || input.roomCoverage !== 'COMPLETE_ACTUAL_ROOMS' ||
      input.generationScope !== 'EACH_SERVES_ONLY_THIS_GROUP' || input.programming !== 'ONE_GROUP_COMMON_PROGRAMMING' ||
      input.distribution !== 'FICTITIOUS_LOSSLESS_ID_TYPE_0' || !Array.isArray(input.rooms) || input.rooms.length < 3 ||
      !Array.isArray(input.connections) || !Array.isArray(input.levelInventory) || input.levelInventory.length < 1 || input.levelInventory.length > 2)
    throw new Error('Manual log requires complete actual A/B/bath rooms, one/two levels and common-group fictitious distribution.');
  const ownership = input.electricOwnership;
  if (ownership.kind === 'COMMON_AB') record(ownership, ['kind', 'electricAB'], 'common A/B owner');
  else if (ownership.kind === 'DISTINCT_AB') record(ownership, ['kind', 'electricA', 'electricB'], 'distinct A/B owners');
  else throw new Error('Principal A/B Joule requires explicit common or distinct actual ownership.');
  const levels = new Map<string, number>();
  for (const level of input.levelInventory) {
    record(level, ['levelId', 'areaM2', 'source'], 'actual level'); named(level.levelId, 'levelId'); named(level.source, 'level.source');
    positive(level.areaM2, 'level.areaM2');
    if (levels.has(level.levelId)) throw new Error('Actual level IDs must be unique.');
    levels.set(level.levelId, level.areaM2);
  }
  const rooms = new Map<string, ManualLogHeatedRoom>(), areas = { A: 0, B: 0, bath: 0 };
  for (const room of input.rooms) {
    record(room, ['roomId', 'areaM2', 'source', 'use', 'part', 'levelId', 'principalEmitter', 'additionalEmitterReservation'], 'actual room');
    named(room.roomId, 'roomId'); named(room.source, 'room.source'); positive(room.areaM2, 'room.areaM2');
    if (rooms.has(room.roomId) || !levels.has(room.levelId) || !['DAY', 'NIGHT', 'BATHROOM'].includes(room.use) ||
        !['A', 'B', 'BATH'].includes(room.part) || !['NONE', 'PRESENT'].includes(room.additionalEmitterReservation))
      throw new Error('Manual log rooms require unique actual IDs, owned levels, source and supported A/B/bath use.');
    const required = room.part === 'BATH' ? 'BATH_ELECTRIC' : ownership.kind === 'COMMON_AB' ? 'AB_ELECTRIC' : room.part === 'A' ? 'A_ELECTRIC' : 'B_ELECTRIC';
    if (room.principalEmitter !== required || (room.part === 'A' && room.use !== 'DAY') ||
        (room.part === 'BATH') !== (room.use === 'BATHROOM')) throw new Error('Every room requires its actual principal Joule owner; A is day space and bathrooms have separate service.');
    if (room.part === 'A') areas.A += room.areaM2;
    else if (room.part === 'B') areas.B += room.areaM2;
    else if (room.part === 'BATH') areas.bath += room.areaM2;
    else throw new Error('Actual room part must identify A, B or bathroom service.');
    rooms.set(room.roomId, room);
  }
  for (const [levelId, area] of levels) {
    const actual = [...rooms.values()].filter(room => room.levelId === levelId).reduce((sum, room) => sum + room.areaM2, 0);
    if (!areaCloses(actual, area)) throw new Error('Complete actual rooms must close each declared useful level area.');
  }
  if (areas.A <= 0 || areas.B <= 0 || areas.bath <= 0 || areas.A + areas.B > 100 ||
      !areaCloses(areas.A + areas.B + areas.bath, input.groupAreaM2)) throw new Error('Complete A/B/bath useful areas must close the group; connected A+B must be at most100m².');
  const stove = input.stove;
  record(stove, ['emitterId', 'generatorId', 'generationId', 'stoveRoomId', 'type', 'stopControl', 'temperatureRegulation',
    'presenceDetection', 'localFans', 'backLoss', 'source'], 'log stove emitter');
  for (const key of ['emitterId', 'generatorId', 'generationId', 'stoveRoomId', 'source'] as const) named(stove[key], `stove.${key}`);
  if (stove.type !== 'NON_ACCUMULATION_LOG' || stove.stopControl !== 'MANUAL' || stove.temperatureRegulation !== 'MANUAL' ||
      stove.presenceDetection !== 'NONE' || stove.localFans !== 'NONE' || stove.backLoss !== 'NONE' ||
      rooms.get(stove.stoveRoomId)?.part !== 'A' || rooms.get(stove.stoveRoomId)?.levelId !== input.levelId)
    throw new Error('Actual log stove requires manually regulated non-accumulation A placement and explicit absent extras.');
  const edgeIds = new Set<string>();
  for (const edge of input.connections) {
    record(edge, ['firstRoomId', 'secondRoomId', 'kind', 'source'], 'room connection'); named(edge.source, 'connection.source');
    const a = rooms.get(edge.firstRoomId), b = rooms.get(edge.secondRoomId), key = JSON.stringify([edge.firstRoomId, edge.secondRoomId].sort());
    if (!a || !b || a === b || edgeIds.has(key) || !['OPEN_PASSAGE', 'OPENABLE_DOOR', 'NON_OPENABLE_BARRIER'].includes(edge.kind))
      throw new Error('Room boundaries require unique actual endpoints and an explicit supported connection.');
    if (a.part === 'A' && b.part === 'A' && edge.kind !== 'OPEN_PASSAGE') throw new Error('A door excludes the other room from actual stove day space A.');
    edgeIds.add(key);
  }
  const reachable = (onlyA: boolean): Set<string> => {
    const reached = new Set([stove.stoveRoomId]); let changed = true;
    while (changed) {
      changed = false;
      for (const edge of input.connections) {
        if (edge.kind === 'NON_OPENABLE_BARRIER' || (onlyA && (edge.kind !== 'OPEN_PASSAGE' ||
            rooms.get(edge.firstRoomId)?.part !== 'A' || rooms.get(edge.secondRoomId)?.part !== 'A'))) continue;
        if (reached.has(edge.firstRoomId) && !reached.has(edge.secondRoomId)) { reached.add(edge.secondRoomId); changed = true; }
        if (reached.has(edge.secondRoomId) && !reached.has(edge.firstRoomId)) { reached.add(edge.firstRoomId); changed = true; }
      }
    }
    return reached;
  };
  const connected = reachable(false), daySpace = reachable(true);
  for (const room of rooms.values()) if ((room.part === 'A' && !daySpace.has(room.roomId)) || (room.part === 'B' && !connected.has(room.roomId)))
    throw new Error('Each actual A/B room must prove its stove-space/aerodynamic connection, including upper levels.');
  const electric = (emitter: PairedJouleEmitter | ManualLogPrincipalJouleEmitter, parts: readonly ManualLogHeatedRoom['part'][]): DhSingleJouleEmitter => {
    const principal = parts.some(part => part !== 'BATH');
    record(emitter, ['emitterId', 'generatorId', 'generationId', 'rooms', 'convectionCategory', 'spatialClass', 'ceilingBand',
      'temporalControl', 'servedEnergyRatio', 'presenceDetection', 'localFans', 'backLoss', 'boost', 'source',
      ...(principal ? ['stopControl', 'temperatureRegulation'] : [])], 'principal Joule emitter');
    if (principal && (!('stopControl' in emitter) || emitter.stopControl !== 'MANUAL' ||
        !('temperatureRegulation' in emitter) || emitter.temperatureRegulation !== 'ROOM_THERMOSTAT'))
      throw new Error('Actual principal A/B heating requires manual stop and automatic indoor temperature regulation.');
    for (const key of ['emitterId', 'generatorId', 'generationId', 'source'] as const) named(emitter[key], `electric.${key}`);
    if (emitter.boost !== 'NONE' || !Array.isArray(emitter.rooms)) throw new Error('Principal Joule requires actual rooms and explicit absent boost.');
    const actual = [...rooms.values()].filter(room => parts.includes(room.part)), listed = new Set<string>();
    for (const room of emitter.rooms) {
      record(room, ['roomId', 'areaM2', 'source'], 'owned electric room');
      const expected = rooms.get(room.roomId);
      if (!expected || !parts.includes(expected.part) || listed.has(room.roomId) || room.areaM2 !== expected.areaM2 || room.source !== expected.source)
        throw new Error('Electric room IDs/areas/sources must exactly match their own actual service inventory.');
      listed.add(room.roomId);
    }
    if (listed.size !== actual.length) throw new Error('Every actual principal/bath room must have complete electric service.');
    return resolveDhSingleJouleEmitter({ kind: 'CONVENTIONAL_SINGLE_JOULE', convectionCategory: emitter.convectionCategory,
      spatialClass: emitter.spatialClass, ceilingBand: emitter.ceilingBand, temporalControl: emitter.temporalControl,
      servedAreaRatio: 1, servedEnergyRatio: emitter.servedEnergyRatio, presenceDetection: emitter.presenceDetection,
      localFans: emitter.localFans, backLoss: emitter.backLoss });
  };
  const selected = ownership.kind === 'COMMON_AB' ? [ownership.electricAB] : [ownership.electricA, ownership.electricB];
  for (const key of ['emitterId', 'generatorId', 'generationId'] as const)
    if (new Set([stove[key], input.electricBath[key], ...selected.map(emitter => emitter[key])]).size !== selected.length + 2)
      throw new Error('Stove, principal and bathroom emission/generation identities must be distinct actual owners.');
  const bath = electric(input.electricBath, ['BATH']);
  const ratios = { stove: (.5 * areas.A + .25 * areas.B) / input.groupAreaM2,
    electricA: .5 * areas.A / input.groupAreaM2, electricB: .75 * areas.B / input.groupAreaM2,
    electricBath: areas.bath / input.groupAreaM2 };
  const sum = ratios.stove + ratios.electricA + ratios.electricB + ratios.electricBath;
  if (!Number.isFinite(sum) || sum <= 0 || !areaCloses(sum, 1)) throw new Error('Actual log service contributions must close the complete group.');
  const shares = ownership.kind === 'COMMON_AB'
    ? { stove: ratios.stove / sum, electricAB: (ratios.electricA + ratios.electricB) / sum, electricBath: ratios.electricBath / sum }
    : { stove: ratios.stove / sum, electricA: ratios.electricA / sum, electricB: ratios.electricB / sum, electricBath: ratios.electricBath / sum };
  const contributions = ownership.kind === 'COMMON_AB'
    ? [{ share: (ratios.electricA + ratios.electricB) / sum, emitter: electric(ownership.electricAB, ['A', 'B']) }]
    : [{ share: ratios.electricA / sum, emitter: electric(ownership.electricA, ['A']) },
      { share: ratios.electricB / sum, emitter: electric(ownership.electricB, ['B']) }];
  const servedLevels = new Set([...rooms.values()].filter(room => room.part !== 'BATH').map(room => room.levelId));
  // ✅ Table84 actual served levels .9/1.4K; Table89 manual2.5K, Table86 nonaccumulation.5 and Psd.5.
  const stoveSpatial = servedLevels.size === 1 ? .9 : 1.4;
  const equivalent: DhSingleJouleEmitter = {
    convectiveFraction: shares.stove * .5 + shares.electricBath * bath.convectiveFraction + contributions.reduce((sum, x) => sum + x.share * x.emitter.convectiveFraction, 0),
    sensorAirFraction: .5,
    spatialVariation: kelvinDifference(shares.stove * stoveSpatial + shares.electricBath * bath.spatialVariation + contributions.reduce((sum, x) => sum + x.share * x.emitter.spatialVariation, 0)),
    temporalVariation: kelvinDifference(shares.stove * 2.5 + shares.electricBath * bath.temporalVariation + contributions.reduce((sum, x) => sum + x.share * x.emitter.temporalVariation, 0)),
    presenceCorrection: kelvinDifference(0), backLossFraction: 0,
  };
  return { equivalent, shares, areas };
}
