import { type Kilowatts, type Percent, type Watts, type WattHours,
  kilowatts, kilowattsToWatts, percent, watts, hours, wattHours } from '../../utils/units.js';

interface ManualLogStoveOwner {
  readonly generatorId: string;
  readonly generationId: string;
  readonly groupId: string;
}
/** REQ-107: closed selected product: indoor non-accumulation manually regulated log stove with actual manual stop. */
export interface ManualLogStoveDeclaration extends ManualLogStoveOwner {
  readonly kind: 'MANUAL_LOG_STOVE';
  readonly fuel: 'WOOD_LOGS';
  readonly service: 'HEATING_ONLY';
  readonly count: 1;
  readonly location: 'INDOORS_HEATED_VOLUME';
  readonly accumulation: 'NONE';
  readonly temperatureRegulation: 'MANUAL';
  readonly stopControl: 'MANUAL';
  readonly productId: string;
  readonly testingStandard: 'NF_EN_13240';
  /** @source ✅ Annexe III §8.22 Table142: tested Pngen in kW, never silently reinterpreted as W. */
  readonly nominalPowerKW: Kilowatts;
  /** @source ✅ Annexe III §8.22 Table142: actual tested average efficiency in percent. */
  readonly efficiencyPercent: Percent;
  readonly performanceSource: string;
  /** @source ✅ Annexe III §8.22 Table142/Eq1235: actual process auxiliary W; independent of ventilation/fans. */
  readonly auxiliaryPower: Watts;
  readonly auxiliarySource: string;
  readonly source: string;
  readonly basis: 'ACTUAL_DECLARATION' | 'REFERENCE_EQUIPMENT';
}
export interface PreparedManualLogStove extends ManualLogStoveOwner {
  readonly declaration: ManualLogStoveDeclaration;
  readonly nominalPower: Watts;
  readonly nominalLossEnergy: WattHours;
}
export interface ManualLogStoveHourRequest extends ManualLogStoveOwner {
  readonly endHour: number;
  readonly enabled: boolean;
  /** Caller assembles this actual owner's fresh request and own carried remainder. */
  readonly requestedEnergyIncludingCarry: WattHours;
}
export class ManualLogStoveInputError extends Error {
  constructor(readonly inputPath: string, message: string) {
    super(`${inputPath}: ${message}`); this.name = 'ManualLogStoveInputError';
  }
}
function fail(path: string, message: string): never { throw new ManualLogStoveInputError(path, message); }
function captureRecord(value: unknown, expected: readonly string[], path: string): Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value) ||
    (Object.getPrototypeOf(value) !== Object.prototype && Object.getPrototypeOf(value) !== null))
    fail(path, 'Require a plain own-data record, not inherited operands.');
  const result: Record<string, unknown> = {};
  // Inspect ALL descriptors before discriminants, ownership or numeric operands are read.
  for (const key of Reflect.ownKeys(value)) {
    if (typeof key !== 'string' || !expected.includes(key)) fail(path, 'Unexpected or symbolic operand.');
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (!descriptor || !descriptor.enumerable || !('value' in descriptor))
      fail(`${path}.${key}`, 'Require stable enumerable own data; accessors and hidden fields are unsupported.');
    Object.defineProperty(result, key, { value: descriptor.value, enumerable: true });
  }
  for (const key of expected) if (!Object.hasOwn(result, key)) fail(`${path}.${key}`, 'Required explicit operand.');
  return result;
}
function named(value: unknown, path: string): string {
  if (typeof value !== 'string' || !value.trim()) fail(path, 'Require a nonempty actual identity or source.');
  return value;
}
function finite(value: unknown, path: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) fail(path, 'Require an explicit finite numeric value.');
  return value;
}
function nonnegative(value: unknown, path: string): number {
  const result = finite(value, path); if (result < 0) fail(path, 'Require a nonnegative actual value.'); return result;
}
/** Complete source/identity/ratings snapshot; suitable for raw cross-mode pairing and JSON transport. */
export function captureManualLogStoveDeclaration(value: unknown): ManualLogStoveDeclaration {
  const path = 'manualLogStove';
  const input = captureRecord(value, ['kind', 'fuel', 'service', 'count', 'location', 'accumulation',
    'temperatureRegulation', 'stopControl', 'generatorId', 'generationId', 'groupId', 'productId',
    'testingStandard', 'nominalPowerKW', 'efficiencyPercent', 'performanceSource', 'auxiliaryPower',
    'auxiliarySource', 'source', 'basis'], path);
  if (input.kind !== 'MANUAL_LOG_STOVE' || input.fuel !== 'WOOD_LOGS' || input.service !== 'HEATING_ONLY' || input.count !== 1 ||
    input.location !== 'INDOORS_HEATED_VOLUME' || input.accumulation !== 'NONE' ||
    input.temperatureRegulation !== 'MANUAL' || input.stopControl !== 'MANUAL')
    fail(path, 'Selected scope requires one indoor non-accumulation manual-regulation/manual-stop heating-only manual log stove.');
  if (input.testingStandard !== 'NF_EN_13240') fail(`${path}.testingStandard`, 'Declare the log appliance tested under NF EN 13240.');
  if (input.basis !== 'ACTUAL_DECLARATION' && input.basis !== 'REFERENCE_EQUIPMENT')
    fail(`${path}.basis`, 'Declare actual installation or explicitly elected reference equipment.');
  // ✅ §8.22 Table142 ranges; zero power/efficiency cannot enter the source load/loss denominators.
  const nominalPowerKW = finite(input.nominalPowerKW, `${path}.nominalPowerKW`);
  if (nominalPowerKW <= 0 || nominalPowerKW > 100) fail(`${path}.nominalPowerKW`, 'Require tested nominal power greater than 0 and at most 100 kW.');
  const efficiencyPercent = finite(input.efficiencyPercent, `${path}.efficiencyPercent`);
  if (efficiencyPercent <= 0 || efficiencyPercent > 100) fail(`${path}.efficiencyPercent`, 'Require tested efficiency greater than 0 and at most 100 percent.');
  return Object.freeze({ kind: 'MANUAL_LOG_STOVE', fuel: 'WOOD_LOGS', service: 'HEATING_ONLY', count: 1,
    location: 'INDOORS_HEATED_VOLUME', accumulation: 'NONE', temperatureRegulation: 'MANUAL', stopControl: 'MANUAL',
    generatorId: named(input.generatorId, `${path}.generatorId`), generationId: named(input.generationId, `${path}.generationId`),
    groupId: named(input.groupId, `${path}.groupId`), productId: named(input.productId, `${path}.productId`), testingStandard: 'NF_EN_13240',
    nominalPowerKW: kilowatts(nominalPowerKW), efficiencyPercent: percent(efficiencyPercent),
    performanceSource: named(input.performanceSource, `${path}.performanceSource`), auxiliaryPower: watts(nonnegative(input.auxiliaryPower, `${path}.auxiliaryPower`)),
    auxiliarySource: named(input.auxiliarySource, `${path}.auxiliarySource`), source: named(input.source, `${path}.source`), basis: input.basis });
}
const preparedObjects = new WeakSet<PreparedManualLogStove>();
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §8.22.2–3, Table 142 and Eqs. 1227–1230.
 * 🔧 AMB-075, DEC-008: Eq1229 prints ((100−eta)/eta)*Pngen as Wh although Pngen is tested kW.
 * Elected dimensional correction converts that nominal-loss operand to W exactly once;
 * it is not an official erratum and does not reinterpret the captured kW declaration.
 */
export function prepareManualLogStove(value: unknown): PreparedManualLogStove {
  const declaration = captureManualLogStoveDeclaration(value);
  // ✅ Eqs1227/1228 independently require their printed 1000*kW capacity/load conversion.
  const nominalPower = kilowattsToWatts(declaration.nominalPowerKW);
  // AMB-075, DEC-008: only this equation's nominal-loss term receives the elected exact-once kW→W conversion.
  const nominalLossEnergy = wattHours(nonnegative((100 - declaration.efficiencyPercent) / declaration.efficiencyPercent *
    kilowattsToWatts(declaration.nominalPowerKW) * hours(1), 'manualLogStove.nominalLossEnergy'));
  const result: PreparedManualLogStove = Object.freeze({ declaration, generatorId: declaration.generatorId,
    generationId: declaration.generationId, groupId: declaration.groupId, nominalPower, nominalLossEnergy });
  preparedObjects.add(result); return result;
}
/**
 * @source ✅ Annexe III §8.22.3, Eqs. 1226–1238 and Table 143.
 * Type401/heating only; count1. No gas PCI conversion, boiler standby or separate room recovery.
 * One full hour; each mode owns authorization, requested carry and shortage counters externally.
 */
export function calculateManualLogStoveHour(system: PreparedManualLogStove, value: ManualLogStoveHourRequest) {
  if (!preparedObjects.has(system)) fail('manualLogStove', 'Use the prepared immutable stove; raw or JSON-cloned prepared objects are unsupported.');
  const input = captureRecord(value, ['generatorId', 'generationId', 'groupId', 'endHour', 'enabled', 'requestedEnergyIncludingCarry'], 'request');
  for (const key of ['generatorId', 'generationId', 'groupId'] as const)
    if (input[key] !== system[key]) fail(`request.${key}`, 'Request must belong to this actual stove.');
  const endHour = finite(input.endHour, 'request.endHour');
  if (!Number.isSafeInteger(endHour) || endHour < 1) fail('request.endHour', 'Require a positive safe-integer complete hour.');
  if (typeof input.enabled !== 'boolean') fail('request.enabled', 'Declare actual mode-owned generation authorization.');
  const requestedEnergy = wattHours(nonnegative(input.requestedEnergyIncludingCarry, 'request.requestedEnergyIncludingCarry'));
  const maximumEnergy = wattHours(system.nominalPower * hours(1));
  const availableEnergy = wattHours(input.enabled ? maximumEnergy : 0);
  const suppliedEnergy = wattHours(Math.min(requestedEnergy, availableEnergy));
  const loadingRatio = suppliedEnergy / maximumEnergy; // ✅ Eq1228 actual positive nominal denominator.
  const thermalLossEnergy = wattHours(nonnegative(loadingRatio * system.nominalLossEnergy, 'manualLogStove.hour.thermalLossEnergy'));
  const woodEnergy = wattHours(nonnegative(suppliedEnergy + thermalLossEnergy, 'manualLogStove.hour.woodEnergy'));
  const auxiliaryEnergy = wattHours(nonnegative(loadingRatio * system.declaration.auxiliaryPower * hours(1), 'manualLogStove.hour.auxiliaryEnergy'));
  // ✅ Eqs1228/1231/1235: positive supplied heat has a positive load, and a positive declared nominal loss or
  // auxiliary power then gives a positive load-weighted loss/auxiliary. A binary64 underflow of any of these
  // to zero would imply loss-free heating (Eq. 1237) or omit auxiliary electricity.
  if (suppliedEnergy > 0 && (loadingRatio === 0 || (system.nominalLossEnergy > 0 && thermalLossEnergy === 0) ||
      (system.declaration.auxiliaryPower > 0 && auxiliaryEnergy === 0)))
    fail('manualLogStove.hour.loadingRatio', `Positive supplied heat ${suppliedEnergy} Wh over capacity ${maximumEnergy} Wh gives load ${loadingRatio}, ` +
      `loss ${thermalLossEnergy} Wh and auxiliary ${auxiliaryEnergy} Wh that underflow to 0; the request is not representable.`);
  return Object.freeze({ generatorId: system.generatorId, generationId: system.generationId, groupId: system.groupId,
    service: 'HEATING_ONLY' as const, endHour, enabled: input.enabled, requestedEnergy,
    maximumPower: system.nominalPower, maximumEnergy, availableEnergy, suppliedEnergy,
    remainingEnergy: wattHours(requestedEnergy - suppliedEnergy), loadingRatio, thermalLossEnergy, woodEnergy, auxiliaryEnergy,
    // ✅ Eq1236: supplied stove heat is already represented in ideal emission; no second room gain.
    componentAmbientEnergy: wattHours(0),
    // Eq1237 is undefined at zero fuel; null is an observation limit, not an invented off-load efficiency.
    efficiency: woodEnergy > 0 ? suppliedEnergy / woodEnergy : null,
    wood: Object.freeze({ endUse: 'HEATING' as const, sourceUse: 1 as const, carrier: 'WOOD' as const, sourceCarrier: 40 as const, energy: woodEnergy }),
    electricity: Object.freeze({ endUse: 'HEATING' as const, sourceUse: 1 as const, carrier: 'ELECTRICITY' as const, sourceCarrier: 50 as const, energy: auxiliaryEnergy }) });
}
