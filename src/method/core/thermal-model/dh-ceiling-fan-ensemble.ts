/** REQ-055/078, AMB-106: any number of actual types with their own rooms and control, one physical MI group. */
import { prepareDhCeilingFan, exceeds, fanActivityRatio, fanCoverageRefusal, type DhFanControl, type DhFanRoom, type DhCeilingFanSystem, type DhCeilingFanState,
  type DhCeilingFanGates, type DhCeilingFanGeometry, type DhCeilingFanHourInput, type DhCeilingFanHourResult } from './dh-ceiling-fan.js';
import { scenarioTime } from '../calendar/conventional-calendar.js';
import { squareMeters, meters, cubicMetersPerHour, watts, wattHours, kelvin, kelvinDifference } from '../../utils/units.js';

export interface DhFanDeclaration {
  readonly source: string;
  readonly roomSource: string;
  readonly basis: 'ACTUAL_DECLARATION' | 'REFERENCE_EQUIPMENT';
}
type FanUsage = DhCeilingFanSystem['usage'];
export type DhEnsembleRoomFan = DhCeilingFanSystem & {
  readonly period: 'DAY' | 'NIGHT';
  readonly servedRooms: readonly DhFanRoom[];
  readonly declaration: DhFanDeclaration;
};
export interface DhCeilingFanEnsemble {
  readonly kind: 'RESIDENTIAL_DAY_NIGHT_FAN_ENSEMBLE';
  readonly ensembleId: string;
  readonly groupId: string;
  readonly usage: FanUsage;
  /** AMB-229: the flats whose fans and rooms are declared here together. The mean home has an equal part of them. A house has none. */
  readonly homes?: number;
  /** Actual installation attestation, not an inference from distinct IDs.
   * All room areas are useful-area subsets on the same basis as geometry.area. */
  readonly ownership: { readonly kind: 'DISJOINT_ENCLOSED_ROOMS_DISTINCT_TYPES'; readonly source: string };
  /** One entry per type of fan (§8.32.1). Fans of one type can hang in several rooms. */
  readonly types: readonly DhEnsembleRoomFan[];
}
export type DhCeilingFanInstallation = DhCeilingFanSystem | DhCeilingFanEnsemble;
export interface DhCeilingFanEnsembleState {
  readonly ensembleId: string; readonly groupId: string; readonly endHour: number;
  readonly types: readonly DhCeilingFanState[];
}
export interface DhCeilingFanEnsembleHourResult {
  readonly state: DhCeilingFanEnsembleState;
  readonly types: readonly DhCeilingFanHourResult[];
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
export function captureFanEnsembleRecord(value: unknown, keys: readonly string[], path: string,
  optional: readonly string[] = []): Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value) ||
      (Object.getPrototypeOf(value) !== Object.prototype && Object.getPrototypeOf(value) !== null))
    fail(path, 'Declare a plain own-data ensemble record; inherited operands are not declarations.');
  const result: Record<string, unknown> = {};
  for (const key of Reflect.ownKeys(value)) {
    if (typeof key !== 'string' || !(keys.includes(key) || optional.includes(key)))
      fail(typeof key === 'string' ? `${path}.${key}` : path, 'Unexpected ensemble operand.');
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (!descriptor || !descriptor.enumerable || !('value' in descriptor))
      fail(`${path}.${key}`, 'Ensemble operands require stable own enumerable data, never accessors or hidden fields.');
    result[key] = descriptor.value;
  }
  for (const key of keys) if (!Object.hasOwn(result, key)) fail(`${path}.${key}`, 'Required explicit ensemble operand.');
  return result;
}
/** The same for a list with at least one item. */
export function captureFanEnsembleList(value: unknown, path: string): readonly unknown[] {
  if (!Array.isArray(value) || value.length === 0) fail(path, 'Declare a list with at least one item.');
  return Array.from({ length: value.length }, (_, index) => {
    const descriptor = Object.getOwnPropertyDescriptor(value, index);
    if (!descriptor || !descriptor.enumerable || !('value' in descriptor))
      fail(`${path}[${index}]`, 'Ensemble operands require stable own enumerable data, never accessors or hidden fields.');
    return descriptor.value as unknown;
  });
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
type FanThresholds = NonNullable<DhFanControl['thresholds']>;
export type CapturedFanControl =
  | Extract<DhFanControl, { readonly control: 'MANUAL' | 'THERMOSTAT' }>
  | { readonly control: 'FULLY_AUTOMATIC'; readonly thresholds: FanThresholds; readonly trigger: number };
/**
 * AMB-400: the control of one type, with the settings that this control has. Table 258 has conventional values for a control by
 * hand alone, so those of a product are required. Only the start of a fully automatic control has a default, 0 (p. 998).
 * `trigger` names the field of its temperature, and `lowest` is 0 °C in the unit of that field (Table 256).
 */
export function captureFanControl(fan: Record<string, unknown>, path: string, trigger: string, lowest: number): CapturedFanControl {
  const { control, thresholds } = fan;
  if (control !== 'MANUAL' && control !== 'THERMOSTAT' && control !== 'FULLY_AUTOMATIC') fail(`${path}.control`, 'Declare MANUAL, THERMOSTAT or FULLY_AUTOMATIC control (§8.32.3.2.4, p. 997).');
  if (control !== 'FULLY_AUTOMATIC' && fan[trigger] !== undefined) fail(`${path}.${trigger}`, 'Only a FULLY_AUTOMATIC control has a temperature of its own to start at (§8.32.3.2.4.3, p. 998).');
  if (control === 'MANUAL') {
    if (thresholds !== undefined) fail(`${path}.thresholds`, 'The differences of a control by hand are conventional (Table 258, p. 998). Leave them out.');
    return { control };
  }
  if (thresholds === undefined) fail(`${path}.thresholds`, 'Declare the settings of this control: stopDrop, maximumRise and startRise in K. The method has no conventional values for them (p. 998).');
  const own = captureFanEnsembleRecord(thresholds, ['stopDrop', 'maximumRise', ...(control === 'THERMOSTAT' ? ['startRise'] : [])],
    `${path}.thresholds`, control === 'THERMOSTAT' ? [] : ['startRise']);
  const difference = (name: string) => kelvinDifference(numeric(own[name], `${path}.thresholds.${name}`, true));
  const settings = { stopDrop: difference('stopDrop'), maximumRise: difference('maximumRise') };
  if (control === 'THERMOSTAT') return { control, thresholds: Object.freeze({ ...settings, startRise: difference('startRise') }) };
  const start = fan[trigger];
  if (typeof start !== 'number' || !Number.isFinite(start) || start < lowest)
    fail(`${path}.${trigger}`, 'Declare the temperature that starts this FULLY_AUTOMATIC control, 0 °C or more. The method has no conventional value for it (p. 998).');
  return { control, thresholds: Object.freeze({ ...settings, ...(own.startRise === undefined ? {} : { startRise: difference('startRise') }) }), trigger: start };
}
function controlOf(fan: Record<string, unknown>, path: string): DhFanControl {
  const found = captureFanControl(fan, path, 'absoluteTrigger', 273.15);
  return found.control === 'FULLY_AUTOMATIC' ? { control: found.control, thresholds: found.thresholds, absoluteTrigger: kelvin(found.trigger) } : found;
}
function captureFanRoom(value: unknown, period: 'DAY' | 'NIGHT', groupId: string, path: string): DhFanRoom {
  const room = captureFanEnsembleRecord(value, ['activity', 'id', 'groupId', 'area', 'ceilingHeight'], path);
  if (room.activity !== period) fail(`${path}.activity`, 'Actual room activity must match its type.');
  if (room.groupId !== groupId) fail(`${path}.groupId`, 'Actual room must belong to its group.');
  return Object.freeze({ activity: period, id: named(room.id, `${path}.id`), groupId, area: squareMeters(numeric(room.area, `${path}.area`)),
    ceilingHeight: meters(numeric(room.ceilingHeight, `${path}.ceilingHeight`)) });
}
function captureRoomFan(value: unknown, geometry: Omit<DhCeilingFanGeometry, 'airConditioned'>, usage: FanUsage, path: string): DhEnsembleRoomFan {
  const fan = captureFanEnsembleRecord(value, ['kind', 'fanTypeId', 'groupId', 'count', 'mounting', 'usage',
    'servedRooms', 'maxFlow', 'maxPower', 'flowStatus', 'powerStatus', 'period', 'control', 'declaration'], path, ['thresholds', 'absoluteTrigger']);
  if (fan.kind !== 'RESIDENTIAL_CEILING_FAN') fail(`${path}.kind`, 'Declare an actual ceiling-fan type.');
  if (fan.groupId !== geometry.groupId) fail(`${path}.groupId`, 'Type must belong to the actual physical group.');
  const period: 'DAY' | 'NIGHT' = fan.period === 'DAY' || fan.period === 'NIGHT' ? fan.period : fail(`${path}.period`, 'This type serves DAY or NIGHT activity.');
  if (fan.mounting !== 'CEILING_FIXED') fail(`${path}.mounting`, 'Declare actual ceiling-fixed installation.');
  if (fan.usage !== usage) fail(`${path}.usage`, 'Every type has the usage of its ensemble.');
  const count = numeric(fan.count, `${path}.count`);
  if (!Number.isSafeInteger(count)) fail(`${path}.count`, 'Declare a positive integer actual device count.');
  const servedRooms = Object.freeze(captureFanEnsembleList(fan.servedRooms, `${path}.servedRooms`)
    .map((room, index) => captureFanRoom(room, period, geometry.groupId, `${path}.servedRooms[${index}]`)));
  const declaration = captureFanEnsembleRecord(fan.declaration, ['source', 'roomSource', 'basis'], `${path}.declaration`);
  const snapshot = { kind: 'RESIDENTIAL_CEILING_FAN' as const, fanTypeId: named(fan.fanTypeId, `${path}.fanTypeId`),
    groupId: geometry.groupId, count, mounting: 'CEILING_FIXED' as const, usage,
    period, ...controlOf(fan, path), servedRooms,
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
    ['ensembleId', 'ownership', 'types'].some(key => Object.hasOwn(value, key));
}

/** Each type and each room counts once, and the rooms of all types together obey the test of p. 997. */
function requireDistinctCoverage(types: readonly DhEnsembleRoomFan[], usage: FanUsage, area: number, path: string, typePaths: readonly string[]): void {
  const typeIds = new Set<string>(), roomIds = new Set<string>();
  types.forEach((type, index) => {
    if (typeIds.has(type.fanTypeId)) fail(`${typePaths[index]}.fanTypeId`, 'Actual types require distinct identities. Fans of one type form one entry with all their rooms (§8.32.1, p. 989).');
    typeIds.add(type.fanTypeId);
    for (const { id } of type.servedRooms) {
      if (roomIds.has(id)) fail(typePaths[index], `Room '${id}' is declared twice, and an enclosed room admits one type of fan only (§8.32.1, p. 989).`);
      roomIds.add(id);
    }
  });
  const roomArea = (type: DhEnsembleRoomFan) => type.servedRooms.reduce((sum, room) => sum + room.area, 0);
  // ✅ Table256 Agr and §8.32.3.2.1/.3: disjoint useful room areas are subsets of the same actual group area.
  if (exceeds(types.reduce((sum, type) => sum + roomArea(type), 0), area))
    fail(`${path}.ownership`, 'Disjoint room useful areas on the group basis cannot exceed the actual group useful area.');
  // ✅ §8.32.3.2.3, p. 997: sum over the types of one activity, after the limit of 15 m² per fan as printed (AMB-106).
  // No unprinted whole-ensemble coverage cap is added.
  for (const period of ['DAY', 'NIGHT'] as const) {
    const coverage = types.filter(type => type.period === period)
      .reduce((sum, type) => sum + Math.min(15 * type.count, roomArea(type)), 0) / area;
    const ratio = fanActivityRatio(usage, period);
    if (exceeds(coverage, ratio)) fail(path, fanCoverageRefusal(period, coverage, ratio));
  }
}

function capturedHomes(value: unknown, usage: FanUsage, path: string): number {
  if (usage === 'INDIVIDUAL_HOUSE') return value === undefined ? 1 : fail(path, 'Only the fans of flats are declared for several homes together. Leave this out for a house.');
  if (!Number.isSafeInteger(value) || (value as number) < 1) fail(path, 'Give the number of flats whose fans and rooms are declared here together.');
  return value as number;
}

/**
 * @source ✅ §8.32.1, §8.32.3.2.3/Table257: actual rooms/types and activity sums (AMB-444).
 * `typePaths` names the types as their author declared them, for the refusals.
 */
export function captureDhCeilingFanEnsemble(value: unknown, home: Omit<DhCeilingFanGeometry, 'airConditioned'>,
  path = 'ceilingFan', typePaths?: readonly string[]): DhCeilingFanEnsemble {
  const ensemble = captureFanEnsembleRecord(value, ['kind', 'ensembleId', 'groupId', 'usage', 'ownership', 'types'], path, ['homes']);
  if (ensemble.kind !== 'RESIDENTIAL_DAY_NIGHT_FAN_ENSEMBLE') fail(`${path}.kind`, 'Declare the separate DAY/NIGHT ensemble.');
  if (ensemble.groupId !== home.groupId) fail(`${path}.groupId`, 'Ensemble must belong to the actual physical group.');
  const usage: FanUsage = ensemble.usage === 'INDIVIDUAL_HOUSE' || ensemble.usage === 'COLLECTIVE_HOUSING' ? ensemble.usage
    : fail(`${path}.usage`, 'Declare INDIVIDUAL_HOUSE or COLLECTIVE_HOUSING.');
  const homes = capturedHomes(ensemble.homes, usage, `${path}.homes`);
  const geometry = { ...home, homes };
  const ownership = captureFanEnsembleRecord(ensemble.ownership, ['kind', 'source'], `${path}.ownership`);
  if (ownership.kind !== 'DISJOINT_ENCLOSED_ROOMS_DISTINCT_TYPES') fail(`${path}.ownership.kind`,
    'Attest actual disjoint enclosed rooms and distinct actual types with common control within each type; IDs alone do not prove it.');
  const declared = captureFanEnsembleList(ensemble.types, `${path}.types`);
  const paths = typePaths === undefined ? declared.map((_, index) => `${path}.types[${index}]`) : typePaths;
  const types = Object.freeze(declared.map((type, index) => captureRoomFan(type, geometry, usage, paths[index])));
  requireDistinctCoverage(types, usage, geometry.area * homes, path, paths);
  return Object.freeze({ kind: 'RESIDENTIAL_DAY_NIGHT_FAN_ENSEMBLE', ensembleId: named(ensemble.ensembleId, `${path}.ensembleId`),
    groupId: geometry.groupId, usage, ...(usage === 'COLLECTIVE_HOUSING' ? { homes } : {}), ownership: Object.freeze({
      kind: 'DISJOINT_ENCLOSED_ROOMS_DISTINCT_TYPES', source: named(ownership.source, `${path}.ownership.source`) }), types });
}

/**
 * @source ✅ §8.32 Eq1660 activity sums/Eq1661 selector, Eqs1665–1666 group sums;
 * §11.1 Table324/Eq2355: all motor heat is next-hour convective recovery.
 * AMB-048/049/050/051 retain raw endpoints, authorization, count once and own night history.
 */
export function prepareDhCeilingFanEnsemble(system: DhCeilingFanEnsemble, geometry: DhCeilingFanGeometry) {
  if (geometry.airConditioned !== false) fail('ceilingFan', 'Ensemble operation requires an effective non-cooled MI group.');
  const captured = captureDhCeilingFanEnsemble(system, geometry);
  const types = captured.types.map(type => ({ period: type.period, fan: prepareDhCeilingFan(type, { ...geometry, homes: captured.homes ?? 1 }) }));
  const initialState: DhCeilingFanEnsembleState = Object.freeze({ ensembleId: captured.ensembleId, groupId: captured.groupId,
    endHour: 0, types: Object.freeze(types.map(({ fan }) => fan.initialState)) });
  const sourceForcesOff = (input: DhCeilingFanGates) => types.every(({ fan }) => fan.sourceForcesOff(input));
  const evaluate = (input: Omit<DhCeilingFanHourInput, 'previousState'> & { readonly previousState: DhCeilingFanEnsembleState }): DhCeilingFanEnsembleHourResult => {
    const prior = input.previousState;
    if (!prior || prior.ensembleId !== captured.ensembleId || prior.groupId !== captured.groupId || prior.endHour !== input.endHour - 1 ||
        prior.types?.length !== types.length)
      fail('ceilingFan.previousState', 'Require this ensemble\'s own consecutive predecessor, with each type\'s own state.');
    const results = types.map(({ fan }, index) => fan.evaluate({ ...input, previousState: prior.types[index] }));
    const { hourOfDay } = scenarioTime(input.endHour - 1);
    const active = hourOfDay > 22 || hourOfDay <= 6 ? 'NIGHT' : 'DAY';
    const total = (of: (result: DhCeilingFanHourResult) => number) => results.reduce((sum, result) => sum + of(result), 0);
    return Object.freeze({ state: Object.freeze({ ensembleId: captured.ensembleId, groupId: captured.groupId,
      endHour: input.endHour, types: Object.freeze(results.map(({ state }) => state)) }), types: Object.freeze(results),
      power: watts(total(result => result.power)), electricity: wattHours(total(result => result.electricity)),
      recoveredForNextHour: watts(total(result => result.recoveredForNextHour)),
      // Eq1660: the sum of the types of this activity. Never add the credit of the other one.
      comfortCorrection: kelvinDifference(results.reduce((sum, result, index) =>
        types[index].period === active ? sum + result.comfortCorrection : sum, 0)) });
  };
  return Object.freeze({ initialState, sourceForcesOff, evaluate });
}
