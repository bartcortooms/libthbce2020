/** REQ-055/078: bounded compact declaration transport; native fan equations/authorization remain unchanged. */
import { validateCeilingFanInstallation, type DhCeilingFanGeometry, type DhCeilingFanSystem, type DhFanProductStatus } from '../core/thermal-model/dh-ceiling-fan.js';
import type { Area, Length, CubicMetersPerHour, Watts } from '../utils/units.js';
import { squareMeters, meters, cubicMetersPerHour, watts } from '../utils/units.js';
import { captureFanEnsembleRecord, captureDhCeilingFanEnsemble, DhCeilingFanEnsembleInputError,
  type DhCeilingFanEnsemble } from '../core/thermal-model/dh-ceiling-fan-ensemble.js';

/** One explicitly installed manual DAY type in an actual enclosed living room; no inferred room/product operands. */
export interface CompactCeilingFan {
  count: 1;
  mounting: 'CEILING_FIXED';
  period: 'DAY';
  control: 'MANUAL';
  servedRoom: { kind: 'ENCLOSED_LIVING_ROOM'; activity: 'DAY'; id: string; area: Area; ceilingHeight: Length; source: string };
  maxFlow: CubicMetersPerHour;
  maxPower: Watts;
  flowStatus: DhFanProductStatus;
  powerStatus: DhFanProductStatus;
  source: string;
  basis: 'ACTUAL_DECLARATION' | 'REFERENCE_EQUIPMENT';
}
const record = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);
const named = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0;
const status = (value: unknown) => value === 'CERTIFIED' || value === 'JUSTIFIED' || value === 'DECLARED';
export function validateCompactCeilingFan(value: unknown): Array<{ inputPath: string; message: string }> {
  const reasons: Array<{ inputPath: string; message: string }> = [];
  const need = (condition: boolean, path: string, message: string) => {
    if (!condition) reasons.push({ inputPath: `ceilingFan${path}`, message });
  };
  if (!record(value)) return [{ inputPath: 'ceilingFan', message: 'A supplied fan must be one complete declaration object; omit it only when absent.' }];
  const fields = ['count', 'mounting', 'period', 'control', 'servedRoom', 'maxFlow', 'maxPower', 'flowStatus', 'powerStatus', 'source', 'basis'];
  for (const key of Object.keys(value)) need(fields.includes(key), `.${key}`, 'Unknown compact fan operand; native ownership and manual thresholds are adapter/source-owned.');
  need(value.count === 1, '.count', 'This compact slice requires explicitly declared count1, not a missing count or multiple types/devices.');
  need(value.mounting === 'CEILING_FIXED', '.mounting', 'Explicitly elect a ceiling-fixed installed fan.');
  need(value.period === 'DAY', '.period', 'This compact slice admits explicitly declared DAY use only.');
  need(value.control === 'MANUAL', '.control', 'This compact slice admits explicit MANUAL control only.');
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
export function authorCompactCeilingFan(input: CompactCeilingFan, fanTypeId: string, geometry: Omit<DhCeilingFanGeometry, 'airConditioned'>): DhCeilingFanSystem {
  const fan: DhCeilingFanSystem = { kind: 'RESIDENTIAL_CEILING_FAN', fanTypeId, groupId: geometry.groupId,
    usage: 'INDIVIDUAL_HOUSE', count: input.count, mounting: input.mounting, period: input.period, control: input.control,
    servedRoom: { id: input.servedRoom.id, activity: input.servedRoom.activity, groupId: geometry.groupId,
      area: input.servedRoom.area, ceilingHeight: input.servedRoom.ceilingHeight },
    maxFlow: input.maxFlow, maxPower: input.maxPower, flowStatus: input.flowStatus, powerStatus: input.powerStatus };
  validateCeilingFanInstallation(fan, geometry);
  return fan;
}

/** REQ-055. The ensemble declares each room and fan type separately from the single DAY fan. */
export type CompactEnsembleRoomFan<P extends 'DAY' | 'NIGHT'> = Omit<CompactCeilingFan, 'count' | 'period' | 'servedRoom'> & {
  fanTypeId: string; count: number; period: P;
  servedRoom: { kind: P extends 'DAY' ? 'ENCLOSED_LIVING_ROOM' : 'ENCLOSED_BEDROOM';
    activity: P; id: string; area: Area; ceilingHeight: Length; source: string };
};
export interface CompactCeilingFanEnsemble {
  kind: 'SEPARATE_DAY_NIGHT_ROOMS'; ensembleId: string;
  ownership: { kind: 'DISJOINT_ENCLOSED_ROOMS_DISTINCT_TYPES'; source: string };
  day: CompactEnsembleRoomFan<'DAY'>;
  night: CompactEnsembleRoomFan<'NIGHT'>;
}
function ensembleNeed(condition: boolean, path: string, message: string): asserts condition {
  if (!condition) throw new DhCeilingFanEnsembleInputError(path, message);
}
function compactRoomFan<P extends 'DAY' | 'NIGHT'>(value: unknown, period: P, path: string): CompactEnsembleRoomFan<P> {
  const fan = captureFanEnsembleRecord(value, ['fanTypeId', 'count', 'mounting', 'period', 'control', 'servedRoom',
    'maxFlow', 'maxPower', 'flowStatus', 'powerStatus', 'source', 'basis'], path);
  ensembleNeed(named(fan.fanTypeId), `${path}.fanTypeId`, 'Identify the actual type/control grouping.');
  ensembleNeed(typeof fan.count === 'number' && Number.isSafeInteger(fan.count) && fan.count >= 1, `${path}.count`, 'Declare actual positive integer device count.');
  ensembleNeed(fan.mounting === 'CEILING_FIXED', `${path}.mounting`, 'Declare actual ceiling-fixed mounting.');
  ensembleNeed(fan.control === 'MANUAL', `${path}.control`, 'This ensemble admits actual MANUAL control.');
  ensembleNeed(fan.period === period, `${path}.period`, `Declare ${period} type activity.`);
  const room = captureFanEnsembleRecord(fan.servedRoom, ['kind', 'activity', 'id', 'area', 'ceilingHeight', 'source'], `${path}.servedRoom`);
  const roomKind = period === 'DAY' ? 'ENCLOSED_LIVING_ROOM' : 'ENCLOSED_BEDROOM';
  ensembleNeed(room.kind === roomKind, `${path}.servedRoom.kind`, `Declare actual ${roomKind}.`);
  ensembleNeed(room.activity === period, `${path}.servedRoom.activity`, 'Actual room activity must match its type.');
  ensembleNeed(named(room.id), `${path}.servedRoom.id`, 'Identify the actual enclosed room.');
  ensembleNeed(named(room.source), `${path}.servedRoom.source`, 'Attribute actual room geometry/activity.');
  ensembleNeed(typeof room.area === 'number' && Number.isFinite(room.area) && room.area > 0, `${path}.servedRoom.area`, 'Declare finite positive actual room area.');
  ensembleNeed(typeof room.ceilingHeight === 'number' && Number.isFinite(room.ceilingHeight) && room.ceilingHeight > 0, `${path}.servedRoom.ceilingHeight`, 'Declare finite positive actual room height.');
  ensembleNeed(typeof fan.maxFlow === 'number' && Number.isFinite(fan.maxFlow) && fan.maxFlow > 0, `${path}.maxFlow`, 'Declare finite positive actual maximum flow.');
  ensembleNeed(typeof fan.maxPower === 'number' && Number.isFinite(fan.maxPower) && fan.maxPower >= 0, `${path}.maxPower`, 'Declare finite nonnegative actual maximum power; zero is valid.');
  ensembleNeed(fan.flowStatus === 'CERTIFIED' || fan.flowStatus === 'JUSTIFIED' || fan.flowStatus === 'DECLARED', `${path}.flowStatus`, 'Declare independent flow status.');
  ensembleNeed(fan.powerStatus === 'CERTIFIED' || fan.powerStatus === 'JUSTIFIED' || fan.powerStatus === 'DECLARED', `${path}.powerStatus`, 'Declare independent power status.');
  ensembleNeed(named(fan.source), `${path}.source`, 'Attribute actual product/control evidence.');
  ensembleNeed(fan.basis === 'ACTUAL_DECLARATION' || fan.basis === 'REFERENCE_EQUIPMENT', `${path}.basis`, 'Declare actual/reference equipment basis.');
  // Conditional room kind follows the already checked period, without replacing any authored geometry.
  const servedRoom = { kind: roomKind, activity: period, id: room.id, area: squareMeters(room.area),
    ceilingHeight: meters(room.ceilingHeight), source: room.source };
  return { fanTypeId: fan.fanTypeId, count: fan.count, mounting: 'CEILING_FIXED', control: 'MANUAL', period,
    servedRoom: servedRoom as CompactEnsembleRoomFan<P>['servedRoom'], maxFlow: cubicMetersPerHour(fan.maxFlow),
    maxPower: watts(fan.maxPower), flowStatus: fan.flowStatus, powerStatus: fan.powerStatus, source: fan.source, basis: fan.basis };
}
/** Capture both room records and their ownership before assembling the fan installation. */
export function captureCompactCeilingFanEnsemble(value: unknown): CompactCeilingFanEnsemble {
  const path = 'ceilingFanEnsemble';
  const selected = captureFanEnsembleRecord(value, ['kind', 'ensembleId', 'ownership', 'day', 'night'], path);
  ensembleNeed(selected.kind === 'SEPARATE_DAY_NIGHT_ROOMS', `${path}.kind`, 'Select separate actual DAY/NIGHT rooms.');
  ensembleNeed(named(selected.ensembleId), `${path}.ensembleId`, 'Identify the actual ensemble.');
  const owner = captureFanEnsembleRecord(selected.ownership, ['kind', 'source'], `${path}.ownership`);
  ensembleNeed(owner.kind === 'DISJOINT_ENCLOSED_ROOMS_DISTINCT_TYPES', `${path}.ownership.kind`, 'Attest actual disjoint enclosed rooms and distinct type/control groupings; IDs alone do not prove these facts.');
  ensembleNeed(named(owner.source), `${path}.ownership.source`, 'Attribute the actual installation ownership facts.');
  return { kind: 'SEPARATE_DAY_NIGHT_ROOMS', ensembleId: selected.ensembleId,
    ownership: { kind: 'DISJOINT_ENCLOSED_ROOMS_DISTINCT_TYPES', source: owner.source },
    day: compactRoomFan(selected.day, 'DAY', `${path}.day`), night: compactRoomFan(selected.night, 'NIGHT', `${path}.night`) };
}
/** @source ✅ §8.32.1/§8.32.3.2, Eq1661/Eqs1666–1667; native producers own corrections/history. */
export function authorCompactCeilingFanEnsemble(input: CompactCeilingFanEnsemble,
  geometry: Omit<DhCeilingFanGeometry, 'airConditioned'>): DhCeilingFanEnsemble {
  const fan = <P extends 'DAY' | 'NIGHT'>(value: CompactEnsembleRoomFan<P>) => ({
    kind: 'RESIDENTIAL_CEILING_FAN' as const, fanTypeId: value.fanTypeId, groupId: geometry.groupId,
    usage: 'INDIVIDUAL_HOUSE' as const, count: value.count, mounting: value.mounting, period: value.period, control: value.control,
    servedRoom: { id: value.servedRoom.id, activity: value.servedRoom.activity, groupId: geometry.groupId,
      area: value.servedRoom.area, ceilingHeight: value.servedRoom.ceilingHeight },
    maxFlow: value.maxFlow, maxPower: value.maxPower, flowStatus: value.flowStatus, powerStatus: value.powerStatus,
    declaration: { source: value.source, roomSource: value.servedRoom.source, basis: value.basis } });
  return captureDhCeilingFanEnsemble({ kind: 'RESIDENTIAL_DAY_NIGHT_FAN_ENSEMBLE', ensembleId: input.ensembleId,
    groupId: geometry.groupId, usage: 'INDIVIDUAL_HOUSE', ownership: input.ownership,
    day: fan(input.day), night: fan(input.night) }, geometry, 'ceilingFanEnsemble');
}
