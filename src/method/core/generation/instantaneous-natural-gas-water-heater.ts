/** REQ-103 / AMB-074: dedicated type104 gas ECS; percentage/minimum elections remain explicit. */
import { type Watts, type WattHours, watts, wattHours } from '../../utils/units.js';
interface Owner { readonly generatorId: string; readonly generationId: string; readonly groupId: string }
export type WaterHeaterEfficiencyElection =
  | { readonly status: 'CERTIFIED'; readonly percentPCI: number; readonly source: string }
  | { readonly status: 'SOURCE_DEFAULT'; readonly source: string };
export type WaterHeaterPowerElection =
  | { readonly status: 'ACTUAL'; readonly powerW: number; readonly source: string }
  | { readonly status: 'SOURCE_DEFAULT'; readonly source: string };
export type WaterHeaterMinimumElection =
  | { readonly status: 'ACTUAL'; readonly temperatureC: number; readonly source: string }
  | { readonly status: 'SOURCE_DEFAULT'; readonly source: string };
export interface InstantaneousNaturalGasWaterHeaterDeclaration extends Owner {
  readonly kind: 'INSTANTANEOUS_NATURAL_GAS_WATER_HEATER'; readonly type: 104;
  readonly fuel: 'NATURAL_GAS'; readonly service: 'ECS_ONLY'; readonly pilot: 'NONE'; readonly count: 1;
  readonly productId: string; readonly source: string; readonly basis: 'ACTUAL_DECLARATION' | 'REFERENCE_EQUIPMENT';
  readonly nominalPowerKW: number; readonly nominalEfficiency: WaterHeaterEfficiencyElection;
  readonly standbyLossAt30: WaterHeaterPowerElection; readonly nominalAuxiliary: WaterHeaterPowerElection;
  readonly standbyAuxiliaryPowerW: number; readonly standbyAuxiliarySource: string;
  readonly minimumWaterTemperature: WaterHeaterMinimumElection;
  readonly connection: 'PERMANENT' | 'ISOLATED'; readonly location: 'HEATED_VOLUME' | 'UNHEATED';
  readonly wallLossCategory: 1 | 2 | 3;
}
export interface PreparedInstantaneousNaturalGasWaterHeater extends Owner {
  readonly declaration: InstantaneousNaturalGasWaterHeaterDeclaration;
  readonly maximumPower: Watts; readonly nominalEfficiencyPercentPCI: number;
  readonly standbyLossAt30: Watts; readonly nominalAuxiliary: Watts; readonly standbyAuxiliary: Watts;
  readonly minimumWaterTemperatureC: number;
}
export interface InstantaneousNaturalGasWaterHeaterState extends Owner {
  readonly endHour: number; readonly suppliedEnergy: WattHours; readonly runtimeRatio: number;
  readonly waterTemperatureC: number;
  /** Eq1165 last-active QP0: separate from adjacent-hour activity, retained across idle/disabled hours. */
  readonly lastActiveStandbyLossEnergy: WattHours;
}
export interface InstantaneousNaturalGasWaterHeaterHourRequest extends Owner {
  readonly endHour: number; readonly ecsEnabled: boolean; readonly requestedEnergyIncludingCarry: WattHours;
  readonly waterTemperatureC: number; readonly ambientTemperatureC: number;
  readonly previous: InstantaneousNaturalGasWaterHeaterState;
}
export class InstantaneousNaturalGasWaterHeaterInputError extends Error {
  constructor(readonly inputPath: string, message: string) {
    super(`${inputPath}: ${message}`); this.name = 'InstantaneousNaturalGasWaterHeaterInputError';
  }
}
function fail(path: string, message: string): never { throw new InstantaneousNaturalGasWaterHeaterInputError(path, message); }
function record(value: unknown, path: string): Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value) ||
    (Object.getPrototypeOf(value) !== Object.prototype && Object.getPrototypeOf(value) !== null))
    fail(path, 'Require a plain own-data declaration.');
  const result: Record<string, unknown> = {};
  for (const key of Reflect.ownKeys(value)) {
    if (typeof key !== 'string') fail(path, 'Symbol operands are unsupported.');
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (!descriptor || !descriptor.enumerable || !('value' in descriptor))
      fail(`${path}.${key}`, 'Require enumerable own data; accessors and hidden fields are unsupported.');
    Object.defineProperty(result, key, { value: descriptor.value, enumerable: true });
  }
  return result;
}
function keys(value: Record<string, unknown>, expected: readonly string[], path: string): void {
  for (const key of Object.keys(value)) if (!expected.includes(key)) fail(`${path}.${key}`, 'Unexpected operand.');
  for (const key of expected) if (!Object.hasOwn(value, key)) fail(`${path}.${key}`, 'Required explicit operand.');
}
function named(value: unknown, path: string): string {
  if (typeof value !== 'string' || !value.trim()) fail(path, 'Require a nonempty identity or source.'); return value;
}
function finite(value: unknown, path: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) fail(path, 'Require a finite numeric value.'); return value;
}
function nonnegative(value: unknown, path: string): number {
  const result = finite(value, path); if (result < 0) fail(path, 'Require a nonnegative value.'); return result;
}
function positive(value: unknown, path: string): number {
  const result = finite(value, path); if (result <= 0) fail(path, 'Require a positive value.'); return result;
}
function temperature(value: unknown, path: string): number {
  const result = finite(value, path); if (result < -50 || result > 100) fail(path, 'Require actual temperature in [-50,100] Celsius.'); return result;
}
function powerElection(value: unknown, path: string): WaterHeaterPowerElection {
  const input = record(value, path);
  if (input.status === 'SOURCE_DEFAULT') {
    keys(input, ['status', 'source'], path); return Object.freeze({ status: 'SOURCE_DEFAULT', source: named(input.source, `${path}.source`) });
  }
  keys(input, ['status', 'powerW', 'source'], path);
  if (input.status !== 'ACTUAL') fail(`${path}.status`, 'Require ACTUAL or elected SOURCE_DEFAULT.');
  return Object.freeze({ status: 'ACTUAL', powerW: nonnegative(input.powerW, `${path}.powerW`), source: named(input.source, `${path}.source`) });
}
/** Our own hypothesis, for a comparison only: a loss at rest that nobody declared counts as zero. */
export type NoDefaultLoss = 'OWN_HYPOTHESIS:GAS_HEATER_WITHOUT_DEFAULT_LOSS';
const DEFAULT_LOSS_PERCENT = 1.5;
const preparedObjects = new WeakSet<PreparedInstantaneousNaturalGasWaterHeater>();
/** ✅ AnnexeIII §8.20 Tables124–128, Eqs1120/1123: kW capacity and percent efficiency normalized once. */
export function prepareInstantaneousNaturalGasWaterHeater(value: unknown, hypothesis?: NoDefaultLoss): PreparedInstantaneousNaturalGasWaterHeater {
  const input = record(value, 'waterHeater');
  keys(input, ['generatorId', 'generationId', 'groupId', 'kind', 'type', 'fuel', 'service', 'pilot', 'count', 'productId', 'source', 'basis',
    'nominalPowerKW', 'nominalEfficiency', 'standbyLossAt30', 'nominalAuxiliary', 'standbyAuxiliaryPowerW', 'standbyAuxiliarySource',
    'minimumWaterTemperature', 'connection', 'location', 'wallLossCategory'], 'waterHeater');
  if (input.kind !== 'INSTANTANEOUS_NATURAL_GAS_WATER_HEATER' || input.type !== 104 || input.fuel !== 'NATURAL_GAS' ||
    input.service !== 'ECS_ONLY' || input.pilot !== 'NONE' || input.count !== 1)
    fail('waterHeater', 'Require one pilot-free type104 natural-gas ECS_ONLY water heater.');
  if (input.basis !== 'ACTUAL_DECLARATION' && input.basis !== 'REFERENCE_EQUIPMENT') fail('waterHeater.basis', 'Explicit declaration basis required.');
  if (input.connection !== 'PERMANENT' && input.connection !== 'ISOLATED') fail('waterHeater.connection', 'Explicit connection required.');
  if (input.location !== 'HEATED_VOLUME' && input.location !== 'UNHEATED') fail('waterHeater.location', 'Explicit location required.');
  if (input.wallLossCategory !== 1 && input.wallLossCategory !== 2 && input.wallLossCategory !== 3) fail('waterHeater.wallLossCategory', 'Require Table131 category1/2/3.');
  const nominalPowerKW = positive(input.nominalPowerKW, 'waterHeater.nominalPowerKW');
  const maximumPower = watts(positive(1000 * nominalPowerKW, 'waterHeater.maximumPower'));
  const eta = record(input.nominalEfficiency, 'waterHeater.nominalEfficiency');
  let nominalEfficiency: WaterHeaterEfficiencyElection;
  let nominalEfficiencyPercentPCI: number;
  if (eta.status === 'SOURCE_DEFAULT') {
    keys(eta, ['status', 'source'], 'waterHeater.nominalEfficiency');
    if (nominalPowerKW === 10) fail('waterHeater.nominalEfficiency', 'Table126 has no exact10kW default; require certified efficiency.');
    nominalEfficiencyPercentPCI = nominalPowerKW < 10 ? 82 : 84;
    nominalEfficiency = Object.freeze({ status: 'SOURCE_DEFAULT', source: named(eta.source, 'waterHeater.nominalEfficiency.source') });
  } else {
    keys(eta, ['status', 'percentPCI', 'source'], 'waterHeater.nominalEfficiency');
    if (eta.status !== 'CERTIFIED') fail('waterHeater.nominalEfficiency.status', 'Type104 requires CERTIFIED or SOURCE_DEFAULT.');
    nominalEfficiencyPercentPCI = positive(eta.percentPCI, 'waterHeater.nominalEfficiency.percentPCI');
    nominalEfficiency = Object.freeze({ status: 'CERTIFIED', percentPCI: nominalEfficiencyPercentPCI, source: named(eta.source, 'waterHeater.nominalEfficiency.source') });
  }
  // §8.20.3.3 requires PCS efficiency strictly below unity; entered efficiency is percentPCI.
  if (nominalEfficiencyPercentPCI / 100 / 1.11 >= 1) fail('waterHeater.nominalEfficiency', 'PCS efficiency must remain strictly below unity.');
  const standbyLossAt30 = powerElection(input.standbyLossAt30, 'waterHeater.standbyLossAt30');
  const nominalAuxiliary = powerElection(input.nominalAuxiliary, 'waterHeater.nominalAuxiliary');
  const minimum = record(input.minimumWaterTemperature, 'waterHeater.minimumWaterTemperature');
  let minimumWaterTemperature: WaterHeaterMinimumElection;
  let minimumWaterTemperatureC: number;
  if (minimum.status === 'SOURCE_DEFAULT') {
    keys(minimum, ['status', 'source'], 'waterHeater.minimumWaterTemperature');
    // AMB-074: detailed §8.20.3.2.2 default20 overrides contrary nomenclature30 by explicit election.
    minimumWaterTemperatureC = 20;
    minimumWaterTemperature = Object.freeze({ status: 'SOURCE_DEFAULT', source: named(minimum.source, 'waterHeater.minimumWaterTemperature.source') });
  } else {
    keys(minimum, ['status', 'temperatureC', 'source'], 'waterHeater.minimumWaterTemperature');
    if (minimum.status !== 'ACTUAL') fail('waterHeater.minimumWaterTemperature.status', 'Require ACTUAL or SOURCE_DEFAULT.');
    minimumWaterTemperatureC = temperature(minimum.temperatureC, 'waterHeater.minimumWaterTemperature.temperatureC');
    if (minimumWaterTemperatureC < 20) fail('waterHeater.minimumWaterTemperature.temperatureC', 'Entered minimum must lie in [20,100].');
    minimumWaterTemperature = Object.freeze({ status: 'ACTUAL', temperatureC: minimumWaterTemperatureC, source: named(minimum.source, 'waterHeater.minimumWaterTemperature.source') });
  }
  const declaration: InstantaneousNaturalGasWaterHeaterDeclaration = Object.freeze({
    generatorId: named(input.generatorId, 'waterHeater.generatorId'), generationId: named(input.generationId, 'waterHeater.generationId'),
    groupId: named(input.groupId, 'waterHeater.groupId'), productId: named(input.productId, 'waterHeater.productId'), source: named(input.source, 'waterHeater.source'),
    kind: 'INSTANTANEOUS_NATURAL_GAS_WATER_HEATER', type: 104, fuel: 'NATURAL_GAS', service: 'ECS_ONLY', pilot: 'NONE', count: 1,
    basis: input.basis, connection: input.connection, location: input.location, wallLossCategory: input.wallLossCategory,
    nominalPowerKW, nominalEfficiency, standbyLossAt30, nominalAuxiliary, minimumWaterTemperature,
    standbyAuxiliaryPowerW: nonnegative(input.standbyAuxiliaryPowerW, 'waterHeater.standbyAuxiliaryPowerW'),
    standbyAuxiliarySource: named(input.standbyAuxiliarySource, 'waterHeater.standbyAuxiliarySource') });
  const result = Object.freeze({ generatorId: declaration.generatorId, generationId: declaration.generationId, groupId: declaration.groupId,
    declaration, maximumPower, nominalEfficiencyPercentPCI, minimumWaterTemperatureC,
    standbyLossAt30: watts(nonnegative(standbyLossAt30.status === 'ACTUAL' ? standbyLossAt30.powerW : maximumPower * (hypothesis === undefined ? DEFAULT_LOSS_PERCENT : 0) / 100, 'waterHeater.standbyLossAt30W')),
    nominalAuxiliary: watts(nominalAuxiliary.status === 'ACTUAL' ? nominalAuxiliary.powerW : 0), standbyAuxiliary: watts(declaration.standbyAuxiliaryPowerW) });
  preparedObjects.add(result); return result;
}
/** ✅ §8.20.3.5–.10 Eqs1127/1138–1146/1158/1160/1163–1172; one complete hour, no generation recovery here. */
export function calculateInstantaneousNaturalGasWaterHeaterHour(system: PreparedInstantaneousNaturalGasWaterHeater,
  value: InstantaneousNaturalGasWaterHeaterHourRequest) {
  if (!preparedObjects.has(system)) fail('waterHeater', 'Require the original prepared immutable water heater.');
  const input = record(value, 'request');
  keys(input, ['generatorId', 'generationId', 'groupId', 'endHour', 'ecsEnabled', 'requestedEnergyIncludingCarry', 'waterTemperatureC', 'ambientTemperatureC', 'previous'], 'request');
  const prior = record(input.previous, 'request.previous');
  keys(prior, ['generatorId', 'generationId', 'groupId', 'endHour', 'suppliedEnergy', 'runtimeRatio', 'waterTemperatureC', 'lastActiveStandbyLossEnergy'], 'request.previous');
  for (const key of ['generatorId', 'generationId', 'groupId'] as const)
    if (input[key] !== system[key] || prior[key] !== system[key]) fail(`request.${key}`, 'Request and adjacent state must match the prepared owner.');
  const endHour = finite(input.endHour, 'request.endHour');
  if (!Number.isSafeInteger(endHour) || endHour < 1) fail('request.endHour', 'Require positive safe-integer endHour.');
  if (prior.endHour !== endHour - 1) fail('request.previous.endHour', 'Require adjacent predecessor, including explicit hourzero.');
  const priorSupplied = nonnegative(prior.suppliedEnergy, 'request.previous.suppliedEnergy');
  const priorRuntime = nonnegative(prior.runtimeRatio, 'request.previous.runtimeRatio');
  const priorWater = temperature(prior.waterTemperatureC, 'request.previous.waterTemperatureC');
  const priorLoss = wattHours(nonnegative(prior.lastActiveStandbyLossEnergy, 'request.previous.lastActiveStandbyLossEnergy'));
  const expectedRuntime = priorSupplied / system.maximumPower;
  // A two-operation capacity/runtime identity permits only machine roundoff, never excess physical capacity.
  const difference = priorRuntime - expectedRuntime;
  if (priorSupplied > system.maximumPower || priorRuntime > 1 ||
    (priorSupplied > 0) !== (priorRuntime > 0) || difference > 4 * Number.EPSILON || difference < -4 * Number.EPSILON)
    fail('request.previous.runtimeRatio', 'Prior runtime must equal actual supplied energy divided by nominal capacity.');
  if (priorSupplied > 0 && priorWater < system.minimumWaterTemperatureC) fail('request.previous.waterTemperatureC', 'Prior active water must retain its corrected minimum.');
  if (typeof input.ecsEnabled !== 'boolean') fail('request.ecsEnabled', 'Require explicit dedicated ECS authorization.');
  const requestedEnergy = wattHours(nonnegative(input.requestedEnergyIncludingCarry, 'request.requestedEnergyIncludingCarry'));
  const actualWater = temperature(input.waterTemperatureC, 'request.waterTemperatureC');
  const ambient = temperature(input.ambientTemperatureC, 'request.ambientTemperatureC');
  const waterTemperatureC = Math.max(actualWater, system.minimumWaterTemperatureC); // Eq1119 explicit source correction.
  const availableEnergy = wattHours(input.ecsEnabled ? system.maximumPower : 0);
  const suppliedEnergy = wattHours(Math.min(requestedEnergy, availableEnergy));
  const runtimeRatio = suppliedEnergy / system.maximumPower;
  // AnnexeIII §8.20.3.7.2 Eq1141 Qfouact=MIN(Qreqact,Pmax), Eq1142 Tcharge=Qfouact/Pmax; §8.20.3.7.3 Eq1143 Rfonctecs=Tcharge.
  // An underflow to zero would make a positive delivery inconsistent with
  // the runtime recorded for the next hour. Reject it without clamping.
  if (suppliedEnergy > 0 && runtimeRatio <= 0)
    fail('request.requestedEnergyIncludingCarry', `Supplied energy ${suppliedEnergy} Wh over maximum power ${system.maximumPower} W ` +
      `gives runtime ${runtimeRatio}: a positive runtime is unrepresentable in binary64 (underflow).`);
  let currentStandbyLossEnergy = wattHours(0), thermalLossEnergy = wattHours(0), gasEnergy = wattHours(0), auxiliaryEnergy = wattHours(0);
  let firingGasEnergy = wattHours(0), standbyGasEnergy = wattHours(0);
  if (input.ecsEnabled) {
    currentStandbyLossEnergy = wattHours(nonnegative(100 * system.standbyLossAt30 / system.nominalEfficiencyPercentPCI *
      (Math.max(0, waterTemperatureC - ambient) / 30) ** 1.25, 'waterHeater.hour.standbyLoss'));
    if (suppliedEnergy > 0) {
      standbyGasEnergy = wattHours((1 - runtimeRatio) * currentStandbyLossEnergy);
      thermalLossEnergy = wattHours(nonnegative((100 - system.nominalEfficiencyPercentPCI / 1.11) * suppliedEnergy * 1.11 / system.nominalEfficiencyPercentPCI +
        standbyGasEnergy, 'waterHeater.hour.thermalLoss'));
      // AMB-074: elected percent correction to printed ECS fuel; PCI is not the modeled PCS loss basis.
      firingGasEnergy = wattHours(100 * suppliedEnergy / system.nominalEfficiencyPercentPCI);
      gasEnergy = wattHours(nonnegative(firingGasEnergy + standbyGasEnergy, 'waterHeater.hour.gasEnergy'));
      auxiliaryEnergy = wattHours(nonnegative(runtimeRatio * system.nominalAuxiliary + (1 - runtimeRatio) * system.standbyAuxiliary, 'waterHeater.hour.auxiliaryEnergy'));
    } else {
      thermalLossEnergy = wattHours(system.declaration.connection === 'PERMANENT' ?
        (priorSupplied > 0 ? Math.max(currentStandbyLossEnergy, priorLoss) : currentStandbyLossEnergy) :
        nonnegative(priorRuntime * priorLoss, 'waterHeater.hour.idleLoss'));
      standbyGasEnergy = thermalLossEnergy;
      gasEnergy = standbyGasEnergy;
      auxiliaryEnergy = wattHours(system.standbyAuxiliary);
    }
  }
  const wallShare = suppliedEnergy > 0 ? .30 : system.declaration.wallLossCategory === 1 ? .5 : system.declaration.wallLossCategory === 2 ? .75 : 1;
  const componentAmbientEnergy = wattHours(nonnegative(system.declaration.location === 'HEATED_VOLUME' ?
    wallShare * thermalLossEnergy + auxiliaryEnergy : 0, 'waterHeater.hour.componentAmbientEnergy'));
  const nextState: InstantaneousNaturalGasWaterHeaterState = Object.freeze({ generatorId: system.generatorId, generationId: system.generationId, groupId: system.groupId,
    endHour, suppliedEnergy, runtimeRatio, waterTemperatureC, lastActiveStandbyLossEnergy: suppliedEnergy > 0 ? currentStandbyLossEnergy : priorLoss });
  return Object.freeze({ maximumPower: system.maximumPower, availableEnergy, requestedEnergy, suppliedEnergy,
    remainingEnergy: wattHours(nonnegative(requestedEnergy - suppliedEnergy, 'waterHeater.hour.remainingEnergy')),
    thermalLossEnergy, gasEnergy, firingGasEnergy, standbyGasEnergy, auxiliaryEnergy, runtimeRatio,
    ambientTemperatureC: ambient, currentStandbyLossEnergy, componentAmbientEnergy,
    effectiveEfficiency: suppliedEnergy > 0 ? system.nominalEfficiencyPercentPCI / 100 : 0, nextState });
}
