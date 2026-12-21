/** REQ-055/078: two actual room/type controls, one physical MI group. */
import { prepareDhCeilingFan, type DhCeilingFanSystem, type DhCeilingFanState,
  type DhCeilingFanGeometry, type DhCeilingFanHourInput, type DhCeilingFanHourResult } from './dh-ceiling-fan.js';
import { scenarioTime } from '../calendar/conventional-calendar.js';
import { squareMeters, meters, cubicMetersPerHour, watts, wattHours, kelvinDifference } from '../../utils/units.js';

export interface DhFanDeclaration {
  readonly source: string;
  readonly roomSource: string;
  readonly basis: 'ACTUAL_DECLARATION' | 'REFERENCE_EQUIPMENT';
}
export type DhEnsembleRoomFan = DhCeilingFanSystem & {
  readonly usage: 'INDIVIDUAL_HOUSE'; readonly control: 'MANUAL';
  readonly declaration: DhFanDeclaration;
};
export interface DhCeilingFanEnsemble {
  readonly kind: 'RESIDENTIAL_DAY_NIGHT_FAN_ENSEMBLE';
  readonly ensembleId: string;
  readonly groupId: string;
  readonly usage: 'INDIVIDUAL_HOUSE';
  /** Actual installation attestation, not an inference from distinct IDs.
   * Both room areas are useful-area subsets on the same basis as geometry.area. */
  readonly ownership: { readonly kind: 'DISJOINT_ENCLOSED_ROOMS_DISTINCT_TYPES'; readonly source: string };
  readonly day: DhEnsembleRoomFan & { readonly period: 'DAY' };
  readonly night: DhEnsembleRoomFan & { readonly period: 'NIGHT' };
}
export type DhCeilingFanInstallation = DhCeilingFanSystem | DhCeilingFanEnsemble;
export interface DhCeilingFanEnsembleState {
  readonly ensembleId: string; readonly groupId: string; readonly endHour: number;
  readonly day: DhCeilingFanState; readonly night: DhCeilingFanState;
}
export interface DhCeilingFanEnsembleHourResult {
  readonly state: DhCeilingFanEnsembleState;
  readonly types: { readonly day: DhCeilingFanHourResult; readonly night: DhCeilingFanHourResult };
  readonly power: DhCeilingFanHourResult['power'];
  readonly electricity: DhCeilingFanHourResult['electricity'];
  readonly recoveredForNextHour: DhCeilingFanHourResult['recoveredForNextHour'];
  readonly comfortCorrection: DhCeilingFanHourResult['comfortCorrection'];
}
export class DhCeilingFanEnsembleInputError extends Error {
  constructor(readonly inputPath: string, message: string) { super(message); this.name = 'DhCeilingFanEnsembleInputError'; }
}
function fail(path: string, message: string): never { throw new DhCeilingFanEnsembleInputError(path, message); }

/** Inspect ensemble descriptors before reading the discriminant or values. */
export function captureFanEnsembleRecord(value: unknown, keys: readonly string[], path: string): Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value) ||
      (Object.getPrototypeOf(value) !== Object.prototype && Object.getPrototypeOf(value) !== null))
    fail(path, 'Declare a plain own-data ensemble record; inherited operands are not declarations.');
  const result: Record<string, unknown> = {};
  for (const key of Reflect.ownKeys(value)) {
    if (typeof key !== 'string' || !keys.includes(key))
      fail(typeof key === 'string' ? `${path}.${key}` : path, 'Unexpected ensemble operand.');
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (!descriptor || !descriptor.enumerable || !('value' in descriptor))
      fail(`${path}.${key}`, 'Ensemble operands require stable own enumerable data, never accessors or hidden fields.');
    result[key] = descriptor.value;
  }
  for (const key of keys) if (!Object.hasOwn(result, key)) fail(`${path}.${key}`, 'Required explicit ensemble operand.');
  return result;
}
function named(value: unknown, path: string): string {
  if (typeof value !== 'string' || !value.trim()) fail(path, 'Name the actual identity or source.');
  return value;
}
function numeric(value: unknown, path: string, zeroValid = false): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || (zeroValid ? value < 0 : value <= 0))
    fail(path, `Declare a finite ${zeroValid ? 'nonnegative' : 'positive'} actual value.`);
  return value;
}
function status(value: unknown, path: string): 'CERTIFIED' | 'JUSTIFIED' | 'DECLARED' {
  if (value !== 'CERTIFIED' && value !== 'JUSTIFIED' && value !== 'DECLARED') fail(path, 'Declare independent CERTIFIED/JUSTIFIED/DECLARED status.');
  return value;
}
function basis(value: unknown, path: string): 'ACTUAL_DECLARATION' | 'REFERENCE_EQUIPMENT' {
  if (value !== 'ACTUAL_DECLARATION' && value !== 'REFERENCE_EQUIPMENT') fail(path, 'Declare actual or reference equipment basis.');
  return value;
}
function captureRoomFan<P extends 'DAY' | 'NIGHT'>(value: unknown, period: P,
  geometry: Omit<DhCeilingFanGeometry, 'airConditioned'>, path: string): DhEnsembleRoomFan & { readonly period: P } {
  const fan = captureFanEnsembleRecord(value, ['kind', 'fanTypeId', 'groupId', 'count', 'mounting', 'usage',
    'servedRoom', 'maxFlow', 'maxPower', 'flowStatus', 'powerStatus', 'period', 'control', 'declaration'], path);
  if (fan.kind !== 'RESIDENTIAL_CEILING_FAN') fail(`${path}.kind`, 'Declare an actual ceiling-fan type.');
  if (fan.groupId !== geometry.groupId) fail(`${path}.groupId`, 'Type must belong to the actual physical group.');
  if (fan.period !== period) fail(`${path}.period`, `This type serves ${period} activity.`);
  if (fan.control !== 'MANUAL') fail(`${path}.control`, 'This ensemble requires actual MANUAL type control.');
  if (fan.mounting !== 'CEILING_FIXED') fail(`${path}.mounting`, 'Declare actual ceiling-fixed installation.');
  if (fan.usage !== 'INDIVIDUAL_HOUSE') fail(`${path}.usage`, 'This ensemble supports individual housing.');
  const count = numeric(fan.count, `${path}.count`);
  if (!Number.isSafeInteger(count)) fail(`${path}.count`, 'Declare a positive integer actual device count.');
  const room = captureFanEnsembleRecord(fan.servedRoom, ['activity', 'id', 'groupId', 'area', 'ceilingHeight'], `${path}.servedRoom`);
  if (room.activity !== period) fail(`${path}.servedRoom.activity`, 'Actual room activity must match its type.');
  if (room.groupId !== geometry.groupId) fail(`${path}.servedRoom.groupId`, 'Actual room must belong to its group.');
  const declaration = captureFanEnsembleRecord(fan.declaration, ['source', 'roomSource', 'basis'], `${path}.declaration`);
  const snapshot = { kind: 'RESIDENTIAL_CEILING_FAN' as const, fanTypeId: named(fan.fanTypeId, `${path}.fanTypeId`),
    groupId: geometry.groupId, count, mounting: 'CEILING_FIXED' as const, usage: 'INDIVIDUAL_HOUSE' as const,
    period, control: 'MANUAL' as const,
    servedRoom: Object.freeze({ activity: period, id: named(room.id, `${path}.servedRoom.id`), groupId: geometry.groupId,
      area: squareMeters(numeric(room.area, `${path}.servedRoom.area`)),
      ceilingHeight: meters(numeric(room.ceilingHeight, `${path}.servedRoom.ceilingHeight`)) }),
    maxFlow: cubicMetersPerHour(numeric(fan.maxFlow, `${path}.maxFlow`)), maxPower: watts(numeric(fan.maxPower, `${path}.maxPower`, true)),
    flowStatus: status(fan.flowStatus, `${path}.flowStatus`), powerStatus: status(fan.powerStatus, `${path}.powerStatus`),
    declaration: Object.freeze({ source: named(declaration.source, `${path}.declaration.source`),
      roomSource: named(declaration.roomSource, `${path}.declaration.roomSource`), basis: basis(declaration.basis, `${path}.declaration.basis`) }) };
  // REQ-055: reuse complete source product, room, coverage and control validation.
  try { prepareDhCeilingFan(snapshot, { ...geometry, airConditioned: false }); }
  catch (error) { fail(path, error instanceof Error ? error.message : String(error)); }
  return Object.freeze(snapshot);
}

/** Distinguish an ensemble from a single fan without invoking a property getter. */
export function isDhCeilingFanEnsemble(value: unknown): value is DhCeilingFanEnsemble {
  if (value === null || typeof value !== 'object') return false;
  const descriptor = Object.getOwnPropertyDescriptor(value, 'kind');
  if (descriptor && (!descriptor.enumerable || !('value' in descriptor)))
    fail('ceilingFan.kind', 'Fan kind requires stable own enumerable data.');
  // Inherited ensemble discriminants may not masquerade as a singular declaration.
  if (!descriptor && 'kind' in value) fail('ceilingFan.kind', 'Fan kind must be an own declaration.');
  return descriptor?.value === 'RESIDENTIAL_DAY_NIGHT_FAN_ENSEMBLE' ||
    ['ensembleId', 'ownership', 'day', 'night'].some(key => Object.hasOwn(value, key));
}

/** @source ✅ §8.32.1, §8.32.3.2.3/Table258: actual rooms/types and strict activity sums. */
export function captureDhCeilingFanEnsemble(value: unknown, geometry: Omit<DhCeilingFanGeometry, 'airConditioned'>,
  path = 'ceilingFan'): DhCeilingFanEnsemble {
  const ensemble = captureFanEnsembleRecord(value, ['kind', 'ensembleId', 'groupId', 'usage', 'ownership', 'day', 'night'], path);
  if (ensemble.kind !== 'RESIDENTIAL_DAY_NIGHT_FAN_ENSEMBLE') fail(`${path}.kind`, 'Declare the separate DAY/NIGHT ensemble.');
  if (ensemble.groupId !== geometry.groupId) fail(`${path}.groupId`, 'Ensemble must belong to the actual physical group.');
  if (ensemble.usage !== 'INDIVIDUAL_HOUSE') fail(`${path}.usage`, 'This ensemble requires individual housing.');
  const ownership = captureFanEnsembleRecord(ensemble.ownership, ['kind', 'source'], `${path}.ownership`);
  if (ownership.kind !== 'DISJOINT_ENCLOSED_ROOMS_DISTINCT_TYPES') fail(`${path}.ownership.kind`,
    'Attest two actual disjoint enclosed rooms and distinct actual types with common control within each type; IDs alone do not prove it.');
  const day = captureRoomFan(ensemble.day, 'DAY', geometry, `${path}.day`);
  const night = captureRoomFan(ensemble.night, 'NIGHT', geometry, `${path}.night`);
  if (day.fanTypeId === night.fanTypeId) fail(`${path}.night.fanTypeId`, 'Actual DAY and NIGHT types require distinct identities.');
  if (day.servedRoom.id === night.servedRoom.id) fail(`${path}.night.servedRoom.id`, 'Separate actual rooms require distinct identities.');
  // ✅ Table257 Agr and §8.32.3.2.1/.3: disjoint useful room areas are subsets of the same actual group area.
  if (day.servedRoom.area + night.servedRoom.area > geometry.area)
    fail(`${path}.ownership`, 'Disjoint room useful areas on the group basis cannot exceed the actual group useful area.');
  // Exactly one type per activity here; each prepared strict R test is its entire activity sum.
  // No unprinted whole-ensemble coverage cap or invented room-area partition is added.
  return Object.freeze({ kind: 'RESIDENTIAL_DAY_NIGHT_FAN_ENSEMBLE', ensembleId: named(ensemble.ensembleId, `${path}.ensembleId`),
    groupId: geometry.groupId, usage: 'INDIVIDUAL_HOUSE', ownership: Object.freeze({
      kind: 'DISJOINT_ENCLOSED_ROOMS_DISTINCT_TYPES', source: named(ownership.source, `${path}.ownership.source`) }), day, night });
}

/**
 * @source ✅ §8.32 Eq1661 activity sums/Eq1662 selector, Eqs1666–1667 group sums;
 * §11.1 Table328/Eq2356: all motor heat is next-hour convective recovery.
 * AMB-048/049/050/051 retain raw endpoints, authorization, count once and own night history.
 */
export function prepareDhCeilingFanEnsemble(system: DhCeilingFanEnsemble, geometry: DhCeilingFanGeometry) {
  if (geometry.airConditioned !== false) fail('ceilingFan', 'Ensemble operation requires an actual non-cooled MI group.');
  const captured = captureDhCeilingFanEnsemble(system, geometry);
  const day = prepareDhCeilingFan(captured.day, geometry), night = prepareDhCeilingFan(captured.night, geometry);
  const initialState: DhCeilingFanEnsembleState = Object.freeze({ ensembleId: captured.ensembleId, groupId: captured.groupId,
    endHour: 0, day: day.initialState, night: night.initialState });
  const sourceForcesOff = (input: Parameters<typeof day.sourceForcesOff>[0]) =>
    day.sourceForcesOff(input) && night.sourceForcesOff(input);
  const evaluate = (input: Omit<DhCeilingFanHourInput, 'previousState'> & { readonly previousState: DhCeilingFanEnsembleState }): DhCeilingFanEnsembleHourResult => {
    const prior = input.previousState;
    if (!prior || prior.ensembleId !== captured.ensembleId || prior.groupId !== captured.groupId || prior.endHour !== input.endHour - 1)
      fail('ceilingFan.previousState', 'Require this ensemble\'s own consecutive predecessor, with each type\'s own state.');
    const d = day.evaluate({ ...input, previousState: prior.day });
    const n = night.evaluate({ ...input, previousState: prior.night });
    const nightHour = scenarioTime(input.endHour - 1).hourOfDay > 22 || scenarioTime(input.endHour - 1).hourOfDay <= 6;
    return Object.freeze({ state: Object.freeze({ ensembleId: captured.ensembleId, groupId: captured.groupId,
      endHour: input.endHour, day: d.state, night: n.state }), types: Object.freeze({ day: d, night: n }),
      power: watts(d.power + n.power), electricity: wattHours(d.electricity + n.electricity),
      recoveredForNextHour: watts(d.recoveredForNextHour + n.recoveredForNextHour),
      // Distinct activity sums each contain exactly one actual type. Select once, never add both credits.
      comfortCorrection: kelvinDifference(nightHour ? n.comfortCorrection : d.comfortCorrection) });
  };
  return Object.freeze({ initialState, sourceForcesOff, evaluate });
}
