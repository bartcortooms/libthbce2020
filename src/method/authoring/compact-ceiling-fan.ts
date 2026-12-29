/** REQ-055/078: bounded compact declaration transport; native fan equations/authorization remain unchanged. */
import { validateCeilingFanInstallation, type DhAutomaticFanIncrements, type DhCeilingFanGeometry, type DhCeilingFanSystem, type DhFanControl,
  type DhFanProductStatus, type DhFanThresholdIncrements } from '../core/thermal-model/dh-ceiling-fan.js';
import type { Area, Length, CubicMetersPerHour, Watts } from '../utils/units.js';
import { squareMeters, meters, cubicMetersPerHour, watts, celsius, celsiusToKelvin } from '../utils/units.js';
import { captureFanEnsembleRecord, captureFanEnsembleList, captureFanControl, captureDhCeilingFanEnsemble, DhCeilingFanEnsembleInputError,
  type DhCeilingFanEnsemble, type DhCeilingFanInstallation } from '../core/thermal-model/dh-ceiling-fan-ensemble.js';

/**
 * AMB-400: who sets the speed (§8.32.3.2.4, pp. 997 and 998). By hand the temperatures are conventional. A thermostat follows the setpoint
 * and the comfort limit, and a fully automatic control starts at a temperature of its own, `absoluteTriggerC` in °C. Both need the settings of the product.
 */
export type CompactFanControl =
  | { control: 'MANUAL'; thresholds?: never; absoluteTriggerC?: never }
  | { control: 'THERMOSTAT'; thresholds: DhFanThresholdIncrements; absoluteTriggerC?: never }
  | { control: 'FULLY_AUTOMATIC'; thresholds: DhAutomaticFanIncrements; absoluteTriggerC: number };
interface CompactFanProduct {
  mounting: 'CEILING_FIXED';
  maxFlow: CubicMetersPerHour;
  maxPower: Watts;
  flowStatus: DhFanProductStatus;
  powerStatus: DhFanProductStatus;
  source: string;
  basis: 'ACTUAL_DECLARATION' | 'REFERENCE_EQUIPMENT';
}
/** One explicitly installed DAY type in an actual enclosed living room; no inferred room/product operands. */
export type CompactCeilingFan = CompactFanProduct & CompactFanControl & {
  count: 1;
  period: 'DAY';
  servedRoom: { kind: 'ENCLOSED_LIVING_ROOM'; activity: 'DAY'; id: string; area: Area; ceilingHeight: Length; source: string };
};
function compactFanControl(fan: Record<string, unknown>, path: string): CompactFanControl {
  const found = captureFanControl(fan, path, 'absoluteTriggerC', 0);
  return found.control === 'FULLY_AUTOMATIC' ? { control: found.control, thresholds: found.thresholds, absoluteTriggerC: found.trigger } : found;
}
/** The control of a type, as the calculation takes it. */
const installedControl = (fan: CompactFanControl): DhFanControl => fan.control === 'MANUAL' ? { control: fan.control }
  : fan.control === 'THERMOSTAT' ? { control: fan.control, thresholds: fan.thresholds }
    : { control: fan.control, thresholds: fan.thresholds, absoluteTrigger: celsiusToKelvin(celsius(fan.absoluteTriggerC)) };
const record = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);
const named = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0;
const status = (value: unknown): value is DhFanProductStatus => value === 'CERTIFIED' || value === 'JUSTIFIED' || value === 'DECLARED';
export function validateCompactCeilingFan(value: unknown): Array<{ inputPath: string; message: string }> {
  const reasons: Array<{ inputPath: string; message: string }> = [];
  const need = (condition: boolean, path: string, message: string) => {
    if (!condition) reasons.push({ inputPath: `ceilingFan${path}`, message });
  };
  if (!record(value)) return [{ inputPath: 'ceilingFan', message: 'A supplied fan must be one complete declaration object; omit it only when absent.' }];
  const fields = ['count', 'mounting', 'period', 'control', 'thresholds', 'absoluteTriggerC', 'servedRoom', 'maxFlow', 'maxPower', 'flowStatus', 'powerStatus', 'source', 'basis'];
  for (const key of Object.keys(value)) need(fields.includes(key), `.${key}`, 'Unknown compact fan operand; native ownership is adapter-owned.');
  need(value.count === 1, '.count', 'This compact slice requires explicitly declared count1, not a missing count or multiple types/devices.');
  need(value.mounting === 'CEILING_FIXED', '.mounting', 'Explicitly elect a ceiling-fixed installed fan.');
  need(value.period === 'DAY', '.period', 'This compact slice admits explicitly declared DAY use only.');
  try { compactFanControl(value, 'ceilingFan'); } catch (error) {
    if (!(error instanceof DhCeilingFanEnsembleInputError)) throw error;
    reasons.push({ inputPath: error.inputPath, message: error.message });
  }
  need(typeof value.maxFlow === 'number' && Number.isFinite(value.maxFlow) && value.maxFlow > 0, '.maxFlow', 'Declare finite positive actual maximum flow in m³/h.');
  need(typeof value.maxPower === 'number' && Number.isFinite(value.maxPower) && value.maxPower >= 0, '.maxPower', 'Declare finite nonnegative actual maximum power in W; explicit zero is valid.');
  need(status(value.flowStatus), '.flowStatus', 'Declare the independent maximum-flow CERTIFIED/JUSTIFIED/DECLARED status.');
  need(status(value.powerStatus), '.powerStatus', 'Declare the independent maximum-power CERTIFIED/JUSTIFIED/DECLARED status.');
  need(named(value.source), '.source', 'Name the product/installation evidence; it does not manufacture certification.');
  need(value.basis === 'ACTUAL_DECLARATION' || value.basis === 'REFERENCE_EQUIPMENT', '.basis', 'Elect actual or reference fan equipment explicitly.');
  if (!record(value.servedRoom)) need(false, '.servedRoom', 'Declare one actual enclosed living room, not an inferred SHAB share.');
  else {
    const room = value.servedRoom, keys = ['kind', 'activity', 'id', 'area', 'ceilingHeight', 'source'];
    for (const key of Object.keys(room)) need(keys.includes(key), `.servedRoom.${key}`, 'Unknown served-room operand; group ownership belongs to the adapter.');
    need(room.kind === 'ENCLOSED_LIVING_ROOM' && room.activity === 'DAY', '.servedRoom', 'Explicitly declare an enclosed DAY living room.');
    need(named(room.id), '.servedRoom.id', 'Identify the actual enclosed room.');
    need(named(room.source), '.servedRoom.source', 'Name actual room geometry/activity evidence.');
    for (const field of ['area', 'ceilingHeight'] as const) need(typeof room[field] === 'number' && Number.isFinite(room[field]) && room[field] > 0,
      `.servedRoom.${field}`, 'Declare the actual finite positive room area(m²)/ceiling height(m); neither is inferred from the group.');
  }
  return reasons;
}
/** Native preparation enforces strict coverage, actual room geometry and independent product correction. */
function authorCompactCeilingFan(input: CompactCeilingFan, fanTypeId: string, geometry: Omit<DhCeilingFanGeometry, 'airConditioned'>): DhCeilingFanSystem {
  const fan: DhCeilingFanSystem = { kind: 'RESIDENTIAL_CEILING_FAN', fanTypeId, groupId: geometry.groupId,
    usage: 'INDIVIDUAL_HOUSE', count: input.count, mounting: input.mounting, period: input.period, ...installedControl(input),
    servedRoom: { id: input.servedRoom.id, activity: input.servedRoom.activity, groupId: geometry.groupId,
      area: input.servedRoom.area, ceilingHeight: input.servedRoom.ceilingHeight },
    maxFlow: input.maxFlow, maxPower: input.maxPower, flowStatus: input.flowStatus, powerStatus: input.powerStatus };
  validateCeilingFanInstallation(fan, geometry);
  return fan;
}

type EnsemblePeriod = 'DAY' | 'NIGHT';
/** One enclosed room with fans: a living room or another occupied room of the day, such as a study, or a bedroom. */
export interface CompactFanRoom<P extends EnsemblePeriod> {
  kind: P extends 'DAY' ? 'ENCLOSED_LIVING_ROOM' | 'ENCLOSED_DAY_ROOM' : 'ENCLOSED_BEDROOM';
  activity: P; id: string; area: Area; ceilingHeight: Length; source: string;
}
/** REQ-055, AMB-106. One type: the same model of fan, in one room (`servedRoom`) or in several (`servedRooms`). `count` is the number of fans in all of them together. */
export type CompactEnsembleRoomFan<P extends EnsemblePeriod> = CompactFanProduct & CompactFanControl & {
  fanTypeId: string; count: number; period: P;
} & (
  | { servedRoom: CompactFanRoom<P>; servedRooms?: never }
  | { servedRooms: Array<CompactFanRoom<P>>; servedRoom?: never }
);
/** The fans for the day, for the night or for both. A list holds one entry per type, when the rooms do not all have the same model. */
export interface CompactCeilingFanEnsemble {
  kind: 'SEPARATE_DAY_NIGHT_ROOMS'; ensembleId: string;
  ownership: { kind: 'DISJOINT_ENCLOSED_ROOMS_DISTINCT_TYPES'; source: string };
  day?: CompactEnsembleRoomFan<'DAY'> | Array<CompactEnsembleRoomFan<'DAY'>>;
  night?: CompactEnsembleRoomFan<'NIGHT'> | Array<CompactEnsembleRoomFan<'NIGHT'>>;
}
type CapturedFanType = CompactFanProduct & CompactFanControl & {
  /** Where the type stands in the declaration, such as `ceilingFanEnsemble.night` or `ceilingFanEnsemble.night[1]`. */
  path: string; fanTypeId: string; count: number; period: EnsemblePeriod; servedRooms: ReadonlyArray<CompactFanRoom<EnsemblePeriod>>;
};
/** The checked ensemble, with all its types in one list. */
export interface CapturedCeilingFanEnsemble {
  ensembleId: string; ownership: CompactCeilingFanEnsemble['ownership']; types: readonly CapturedFanType[];
}
function ensembleNeed(condition: boolean, path: string, message: string): asserts condition {
  if (!condition) throw new DhCeilingFanEnsembleInputError(path, message);
}
function compactFanRoom(value: unknown, period: EnsemblePeriod, path: string): CompactFanRoom<EnsemblePeriod> {
  const room = captureFanEnsembleRecord(value, ['kind', 'activity', 'id', 'area', 'ceilingHeight', 'source'], path);
  // §8.32.3.2.3, p. 996: any room of the occupied premises, not the living room alone.
  const kinds = period === 'DAY' ? ['ENCLOSED_LIVING_ROOM', 'ENCLOSED_DAY_ROOM'] as const : ['ENCLOSED_BEDROOM'] as const;
  const kind = kinds.find(known => known === room.kind);
  ensembleNeed(kind !== undefined, `${path}.kind`, `Declare actual ${kinds.join(' or ')}.`);
  ensembleNeed(room.activity === period, `${path}.activity`, 'Actual room activity must match its type.');
  ensembleNeed(named(room.id), `${path}.id`, 'Identify the actual enclosed room.');
  ensembleNeed(named(room.source), `${path}.source`, 'Attribute actual room geometry/activity.');
  ensembleNeed(typeof room.area === 'number' && Number.isFinite(room.area) && room.area > 0, `${path}.area`, 'Declare finite positive actual room area.');
  ensembleNeed(typeof room.ceilingHeight === 'number' && Number.isFinite(room.ceilingHeight) && room.ceilingHeight > 0, `${path}.ceilingHeight`, 'Declare finite positive actual room height.');
  return { kind, activity: period, id: room.id, area: squareMeters(room.area), ceilingHeight: meters(room.ceilingHeight), source: room.source };
}
function compactFanRooms(fan: Record<string, unknown>, period: EnsemblePeriod, path: string): Array<CompactFanRoom<EnsemblePeriod>> {
  ensembleNeed(fan.servedRoom === undefined || fan.servedRooms === undefined, `${path}.servedRooms`, 'Declare one servedRoom or a list servedRooms, never both.');
  if (fan.servedRooms === undefined) return [compactFanRoom(fan.servedRoom, period, `${path}.servedRoom`)];
  return captureFanEnsembleList(fan.servedRooms, `${path}.servedRooms`)
    .map((room, index) => compactFanRoom(room, period, `${path}.servedRooms[${index}]`));
}
function compactRoomFan(value: unknown, period: EnsemblePeriod, path: string): CapturedFanType {
  const fan = captureFanEnsembleRecord(value, ['fanTypeId', 'count', 'mounting', 'period', 'control',
    'maxFlow', 'maxPower', 'flowStatus', 'powerStatus', 'source', 'basis'], path, ['servedRoom', 'servedRooms', 'thresholds', 'absoluteTriggerC']);
  ensembleNeed(named(fan.fanTypeId), `${path}.fanTypeId`, 'Identify the actual type/control grouping.');
  ensembleNeed(typeof fan.count === 'number' && Number.isSafeInteger(fan.count) && fan.count >= 1, `${path}.count`, 'Declare actual positive integer device count.');
  ensembleNeed(fan.mounting === 'CEILING_FIXED', `${path}.mounting`, 'Declare actual ceiling-fixed mounting.');
  const control = compactFanControl(fan, path);
  ensembleNeed(fan.period === period, `${path}.period`, `Declare ${period} type activity.`);
  const servedRooms = compactFanRooms(fan, period, path);
  // §8.32.3.2.3, p. 996: only the rooms in which these fans are installed count.
  ensembleNeed(fan.count >= servedRooms.length, `${path}.count`, 'Declare at least one fan for every room: count is the number of fans in all rooms of this type together.');
  ensembleNeed(typeof fan.maxFlow === 'number' && Number.isFinite(fan.maxFlow) && fan.maxFlow > 0, `${path}.maxFlow`, 'Declare finite positive actual maximum flow.');
  ensembleNeed(typeof fan.maxPower === 'number' && Number.isFinite(fan.maxPower) && fan.maxPower >= 0, `${path}.maxPower`, 'Declare finite nonnegative actual maximum power; zero is valid.');
  ensembleNeed(status(fan.flowStatus), `${path}.flowStatus`, 'Declare independent flow status.');
  ensembleNeed(status(fan.powerStatus), `${path}.powerStatus`, 'Declare independent power status.');
  ensembleNeed(named(fan.source), `${path}.source`, 'Attribute actual product/control evidence.');
  ensembleNeed(fan.basis === 'ACTUAL_DECLARATION' || fan.basis === 'REFERENCE_EQUIPMENT', `${path}.basis`, 'Declare actual/reference equipment basis.');
  return { path, fanTypeId: fan.fanTypeId, count: fan.count, mounting: 'CEILING_FIXED', ...control, period, servedRooms,
    maxFlow: cubicMetersPerHour(fan.maxFlow), maxPower: watts(fan.maxPower), flowStatus: fan.flowStatus, powerStatus: fan.powerStatus,
    source: fan.source, basis: fan.basis };
}
/** Capture every type with its rooms, and their ownership, before assembling the fan installation. */
export function captureCompactCeilingFanEnsemble(value: unknown): CapturedCeilingFanEnsemble {
  const path = 'ceilingFanEnsemble';
  const selected = captureFanEnsembleRecord(value, ['kind', 'ensembleId', 'ownership'], path, ['day', 'night']);
  ensembleNeed(selected.kind === 'SEPARATE_DAY_NIGHT_ROOMS', `${path}.kind`, 'Select separate actual DAY/NIGHT rooms.');
  ensembleNeed(named(selected.ensembleId), `${path}.ensembleId`, 'Identify the actual ensemble.');
  const owner = captureFanEnsembleRecord(selected.ownership, ['kind', 'source'], `${path}.ownership`);
  ensembleNeed(owner.kind === 'DISJOINT_ENCLOSED_ROOMS_DISTINCT_TYPES', `${path}.ownership.kind`, 'Attest actual disjoint enclosed rooms and distinct type/control groupings; IDs alone do not prove these facts.');
  ensembleNeed(named(owner.source), `${path}.ownership.source`, 'Attribute the actual installation ownership facts.');
  const types = ([['day', 'DAY'], ['night', 'NIGHT']] as const).flatMap(([key, period]) => {
    const declared = selected[key], at = `${path}.${key}`;
    if (declared === undefined) return [];
    return Array.isArray(declared) ? captureFanEnsembleList(declared, at).map((fan, index) => compactRoomFan(fan, period, `${at}[${index}]`))
      : [compactRoomFan(declared, period, at)];
  });
  ensembleNeed(types.length > 0, path, 'Declare fans for the day, for the night or for both.');
  return { ensembleId: selected.ensembleId, ownership: { kind: 'DISJOINT_ENCLOSED_ROOMS_DISTINCT_TYPES', source: owner.source }, types };
}
/** @source ✅ §8.32.1/§8.32.3.2, Eq1660/Eqs1665–1666; native producers own corrections/history. */
function authorCompactCeilingFanEnsemble(input: CapturedCeilingFanEnsemble,
  geometry: Omit<DhCeilingFanGeometry, 'airConditioned'>): DhCeilingFanEnsemble {
  const { groupId } = geometry;
  return captureDhCeilingFanEnsemble({ kind: 'RESIDENTIAL_DAY_NIGHT_FAN_ENSEMBLE', ensembleId: input.ensembleId,
    groupId, usage: 'INDIVIDUAL_HOUSE', ownership: input.ownership,
    types: input.types.map(type => ({
      kind: 'RESIDENTIAL_CEILING_FAN', fanTypeId: type.fanTypeId, groupId,
      usage: 'INDIVIDUAL_HOUSE', count: type.count, mounting: type.mounting, period: type.period, ...installedControl(type),
      servedRooms: type.servedRooms.map(({ id, activity, area, ceilingHeight }) => ({ id, activity, groupId, area, ceilingHeight })),
      maxFlow: type.maxFlow, maxPower: type.maxPower, flowStatus: type.flowStatus, powerStatus: type.powerStatus,
      declaration: { source: type.source, roomSource: [...new Set(type.servedRooms.map(room => room.source))].join('; '), basis: type.basis } })) },
  geometry, 'ceilingFanEnsemble', input.types.map(type => type.path));
}

/** The fans of a declaration, whichever way they are written, for every kind of installation. */
export function compactInstalledFans(single: CompactCeilingFan | undefined, ensemble: CapturedCeilingFanEnsemble | undefined) {
  const products = [...(single === undefined ? [] : [{ path: 'ceilingFan', basis: single.basis }]),
    ...(ensemble === undefined ? [] : ensemble.types.map(({ path, basis }) => ({ path, basis })))];
  return {
    installed: products.length > 0,
    bases: products.map(({ basis }) => basis),
    /** The products with this basis, by their path in the declaration. */
    declared: (basis: CompactCeilingFan['basis']): string[] => products.filter(product => product.basis === basis).map(({ path }) => path),
    /** Where each part of the assembled fans comes from, once for either calculation. */
    claims(fanPath: string): Array<readonly [string, string, string]> {
      const facts: Array<readonly [string, string]> = single === undefined ? [] : [['', single.source], ['.servedRoom', single.servedRoom.source]];
      if (ensemble !== undefined) facts.push(['.ownership', ensemble.ownership.source], ...ensemble.types.flatMap((type, index) => [
        [`.types[${index}]`, type.source] as const,
        ...type.servedRooms.map((room, at) => [`.types[${index}].servedRooms[${at}]`, room.source] as const)]));
      return facts.flatMap(([part, source]) => ['thc.ceilingFan', 'dh.comfortEnhancement']
        .map(target => [`${fanPath}.fan${part}`, source, `Explicit compact input or selected initial convention: ${target}${part}.`] as const));
    },
    derivations: ensemble === undefined ? [] : [{ inputPath: 'ceilingFanEnsemble', outputPath: 'thc.ceilingFan / dh.comfortEnhancement',
      rule: 'REQ-055/078 §8.32.1 actual disjoint rooms/distinct type controls; Eq1660 activity sums and Eqs1665–1666 group sums, AMB048–051 and AMB-106' }],
    /** The assembled fans, or the reason why the method or this group does not admit them. */
    author(fanTypeId: string, geometry: Omit<DhCeilingFanGeometry, 'airConditioned'>):
      { readonly fan?: DhCeilingFanInstallation; readonly refused?: { inputPath: string; message: string } } {
      try {
        if (ensemble !== undefined) return { fan: authorCompactCeilingFanEnsemble(ensemble, geometry) };
        return single === undefined ? {} : { fan: authorCompactCeilingFan(single, fanTypeId, geometry) };
      } catch (error) {
        return { refused: { inputPath: error instanceof DhCeilingFanEnsembleInputError ? error.inputPath : products[0].path, message: String(error) } };
      }
    }
  };
}
