/** REQ-102: one coordinated shared natural-gas boiler, with independent adjacent service histories. */
import { type WattHours, watts, wattHours } from '../../utils/units.js';
import { captureNaturalGasCondensingBoilerDeclaration, correctedEfficiencyPercentPCS, HIGHER_OVER_LOWER, lowestWaterOf, prepareNaturalGasCondensingBoiler, WALL_LOSSES_AT_WORK,
  type BoilerTechnology, type NaturalGasBoilerProduct, type PreparedNaturalGasCondensingBoiler, electricityOfWorkingBoiler, type BoilerElectricityOnOneLine, type BoilerRules, lossInUse } from './natural-gas-condensing-boiler.js';

interface Owner { readonly generatorId: string; readonly generationId: string; readonly groupId: string }
interface SharedNaturalGasBoiler extends NaturalGasBoilerProduct {
  readonly service: 'HEATING_AND_ECS';
  /** `Rdim`: the number of equal boilers that divide the work (AMB-222). The powers and losses are those of one. */
  readonly count: number;
}
export type SharedNaturalGasCondensingBoilerDeclaration = SharedNaturalGasBoiler & (
  { readonly kind: 'NATURAL_GAS_CONDENSING_BOILER'; readonly technology: 'CONDENSING' } |
  { readonly kind: 'NATURAL_GAS_BOILER'; readonly technology: 'NON_CONDENSING' });
export interface PreparedSharedNaturalGasCondensingBoiler extends Omit<PreparedNaturalGasCondensingBoiler, 'declaration'> {
  readonly declaration: SharedNaturalGasCondensingBoilerDeclaration;
  /** The kind of boiler for Tables 116, 120 and 122. A wood boiler has the equations of a gas boiler with other data (AMB-280). */
  readonly technology: BoilerTechnology;
  readonly hypothesis?: HotWaterAtFullLoad;
  /** AMB-339: `standbyLoss` is that of the boiler as warm as it is kept, and does not follow the temperatures (Eq. 1120 of the 2012 method). */
  readonly standbyLossAsKept?: true;
  /** AMB-651: the higher over the lower heating value of wood in the method of 2012, and its line for the efficiency above part load. */
  readonly higherOverLowerOf2012?: number;
}
export interface SharedBoilerServiceState {
  readonly suppliedEnergy: WattHours;
  readonly waterTemperatureC: number;
  /** Actual fraction of the full corrected service capacity, including explicit zero at idle. */
  readonly runtimeRatio: number;
}
export interface SharedNaturalGasCondensingBoilerState extends Owner {
  readonly endHour: number;
  readonly ecs: SharedBoilerServiceState;
  readonly heating: SharedBoilerServiceState;
}
export interface SharedBoilerServiceRequest {
  readonly requestedEnergyIncludingCarry: WattHours;
  readonly waterTemperatureC: number;
}
export interface SharedNaturalGasCondensingBoilerHourRequest extends Owner {
  readonly endHour: number;
  readonly heatingEnabled: boolean;
  readonly ecsEnabled: boolean;
  readonly ambientTemperatureC: number;
  /** Around the substation for hot water alone, whose generation never heats the rooms (AMB-497). Left out when one machine does both. */
  readonly hotWaterAmbientC?: number;
  readonly ecs: SharedBoilerServiceRequest;
  readonly heating: SharedBoilerServiceRequest;
  readonly previous: SharedNaturalGasCondensingBoilerState;
}
export class SharedNaturalGasCondensingBoilerInputError extends Error {
  constructor(readonly inputPath: string, message: string) {
    super(`${inputPath}: ${message}`); this.name = 'SharedNaturalGasCondensingBoilerInputError';
  }
}
function fail(path: string, message: string): never { throw new SharedNaturalGasCondensingBoilerInputError(path, message); }
function record(value: unknown, path: string): Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value) ||
    (Object.getPrototypeOf(value) !== Object.prototype && Object.getPrototypeOf(value) !== null))
    fail(path, 'Require a plain own-data declaration.');
  const result: Record<string, unknown> = {};
  // Inspect every descriptor before any dependent discriminant or operand is read.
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
function number(value: unknown, path: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) fail(path, 'Require a finite numeric value.');
  return value;
}
function nonnegative(value: unknown, path: string): number {
  const result = number(value, path); if (result < 0) fail(path, 'Require a nonnegative value.'); return result;
}
function positive(value: unknown, path: string): number {
  const result = number(value, path); if (result <= 0) fail(path, 'Require positive finite capacity or efficiency.'); return result;
}
function temperature(value: unknown, path: string): number {
  const result = number(value, path);
  if (result < -50 || result > 100) fail(path, 'Actual temperature must lie within -50 to 100 degrees Celsius.');
  return result;
}

/** The powers and defaults of Eqs. 1072 to 1077 do not depend on the use, on the number of boilers, or on whether they condense. */
const sameProduct = { service: 'HEATING_ONLY', count: 1 } as const, asCondensing = { kind: 'NATURAL_GAS_CONDENSING_BOILER', technology: 'CONDENSING' } as const;
/** A valid shared boiler in the words of one for heating only. */
export const asHeatingOnlyBoiler = (boiler: SharedNaturalGasCondensingBoilerDeclaration) => ({ ...boiler, ...sameProduct, ...asCondensing });
/** Own-data capture precedes product projection; the shared raw service is retained, not relabeled. */
export function captureSharedNaturalGasCondensingBoilerDeclaration(value: unknown): SharedNaturalGasCondensingBoilerDeclaration {
  const input = record(value, 'boiler');
  if (input.service !== 'HEATING_AND_ECS') fail('boiler.service', 'Require one shared HEATING_AND_ECS boiler.');
  // One common preprocessing uses the unchanged product/status equations; no hour is dispatched here.
  const { count, technology } = input, condensing = technology !== 'NON_CONDENSING';
  if (!condensing && input.kind !== 'NATURAL_GAS_BOILER') fail('boiler.kind', 'A boiler that does not condense is a NATURAL_GAS_BOILER.');
  if (typeof count !== 'number' || !Number.isInteger(count) || count < 1) fail('boiler.count', 'Give the number of equal boilers, from 1 up.');
  const product = captureNaturalGasCondensingBoilerDeclaration({ ...input, ...sameProduct, ...(condensing ? {} : asCondensing) });
  return Object.freeze({ ...product, service: 'HEATING_AND_ECS', count, ...(condensing ? {} : { kind: 'NATURAL_GAS_BOILER', technology: 'NON_CONDENSING' }) } as SharedNaturalGasCondensingBoilerDeclaration);
}
const preparedObjects = new WeakSet<PreparedSharedNaturalGasCondensingBoiler>();
/** AMB-314 and AMB-381: hot water at full load outside the heating season too, and then the fuel of Eq. 1090 at rest, for a comparison with official results. */
export type HotWaterAtFullLoad = 'OWN_HYPOTHESIS:HOT_WATER_AT_FULL_LOAD';
/** ✅ Annexe III §8.19.3.1, Tables116–119, Eqs1072–1077: unchanged common product preprocessing. */
export function prepareSharedNaturalGasCondensingBoiler(value: unknown, hypothesis?: HotWaterAtFullLoad, oneLine?: BoilerElectricityOnOneLine, rules?: BoilerRules): PreparedSharedNaturalGasCondensingBoiler {
  const declaration = captureSharedNaturalGasCondensingBoilerDeclaration(value);
  const prepared = prepareNaturalGasCondensingBoiler(asHeatingOnlyBoiler(declaration), oneLine, declaration.technology === 'CONDENSING' ? rules : undefined);
  return registered({ ...prepared, declaration, technology: declaration.technology, ...(hypothesis === undefined ? {} : { hypothesis }) });
}
function registered(boiler: PreparedSharedNaturalGasCondensingBoiler): PreparedSharedNaturalGasCondensingBoiler {
  const result = Object.freeze(boiler);
  preparedObjects.add(result); return result;
}
/** The same machine with wood as its fuel. Its values must be those of a wood boiler, and none a default of a gas boiler. */
export const prepareSharedBoilerForWood = (value: unknown, standbyLossAsKept: boolean, oneLine?: BoilerElectricityOnOneLine, fullLoad?: HotWaterAtFullLoad, heat?: BoilerRules['heat'], higherOverLowerOf2012?: number) => {
  const boiler = prepareSharedNaturalGasCondensingBoiler(value, fullLoad, oneLine), onPCS = HIGHER_OVER_LOWER.WOOD / (higherOverLowerOf2012 ?? HIGHER_OVER_LOWER.WOOD);
  return registered({ ...boiler, technology: 'WOOD', nominalEfficiencyPercentPCS: boiler.nominalEfficiencyPercentPCS * onPCS, intermediateEfficiencyPercentPCS: boiler.intermediateEfficiencyPercentPCS * onPCS,
    ...(standbyLossAsKept ? { standbyLossAsKept } : {}), ...(heat === undefined ? {} : { rules: { heat } }), ...(higherOverLowerOf2012 === undefined ? {} : { higherOverLowerOf2012 }) });
};
function ratio(value: unknown, path: string): number {
  const result = nonnegative(value, path); if (result > 1) fail(path, 'Require a fraction in [0,1].'); return result;
}
// Seven elementary rounded operations span correction, capacity, runtime and the two-service sum.
// Four epsilons bound their unit-roundoff accumulation at this fraction scale; this is not a physical tolerance.
const RUNTIME_ROUNDOFF = 4 * Number.EPSILON;
function serviceState(system: PreparedSharedNaturalGasCondensingBoiler, value: unknown, path: string): SharedBoilerServiceState {
  const input = record(value, path); keys(input, ['suppliedEnergy', 'waterTemperatureC', 'runtimeRatio'], path);
  const suppliedEnergy = wattHours(nonnegative(input.suppliedEnergy, `${path}.suppliedEnergy`));
  const waterTemperatureC = temperature(input.waterTemperatureC, `${path}.waterTemperatureC`);
  const runtimeRatio = ratio(input.runtimeRatio, `${path}.runtimeRatio`);
  if ((suppliedEnergy > 0) !== (runtimeRatio > 0)) fail(path, 'Actual supplied heat and runtime must agree on activity.');
  if (suppliedEnergy > 0 && waterTemperatureC < lowestWaterOf(system.technology, system.declaration, system.rules)) fail(`${path}.waterTemperatureC`, 'Prior active water must retain its corrected operating temperature.');
  if (suppliedEnergy > 0) {
    const correctedEfficiency = positive(correctedEfficiencyPercentPCS(system.nominalEfficiencyPercentPCS, 'nominal', waterTemperatureC, system.technology, system.rules?.efficiency), `${path}.correctedEfficiency`);
    const correctedCapacity = positive(system.declaration.nominalPower * correctedEfficiency / system.nominalEfficiencyPercentPCS, `${path}.correctedCapacity`);
    const expectedRuntime = positive(suppliedEnergy / correctedCapacity, `${path}.expectedRuntime`);
    const difference = runtimeRatio - expectedRuntime;
    const budget = RUNTIME_ROUNDOFF * Math.max(1, runtimeRatio, expectedRuntime);
    if (difference > budget || difference < -budget || expectedRuntime > 1 + RUNTIME_ROUNDOFF)
      fail(`${path}.runtimeRatio`, 'Prior runtime must equal actual supplied energy divided by its corrected capacity (Eq1084).');
  }
  return Object.freeze({ suppliedEnergy, waterTemperatureC, runtimeRatio });
}
function serviceRequest(value: unknown, path: string) {
  const input = record(value, path); keys(input, ['requestedEnergyIncludingCarry', 'waterTemperatureC'], path);
  return Object.freeze({ requestedEnergy: wattHours(nonnegative(input.requestedEnergyIncludingCarry, `${path}.requestedEnergyIncludingCarry`)),
    waterTemperatureC: temperature(input.waterTemperatureC, `${path}.waterTemperatureC`) });
}
/**
 * ✅ Arrêté du 4 août 2021, Annexe III §§8.17.3.4 and 8.19.3.3–6, Eqs. 1081–1118.
 * Hot water takes priority. In an hour in which the boiler may also heat, hot water accounts for its
 * running time at full load and heating for the time that is left (AMB-098). Auxiliaries follow AMB-069
 * and fuel at rest AMB-070.
 * Total activity determines ambient heat. The caller applies §11.1 recovery
 * and injects it at the next hour.
 * `heatingLeftOut`: the last heater of a cascade while the heating restarts. Nothing of its heating counts, also not what it burns at rest
 * in the time that hot water leaves (p. 670, AMB-081). Hot water stays as it is.
 */
export function calculateSharedNaturalGasCondensingBoilerHour(system: PreparedSharedNaturalGasCondensingBoiler,
  value: SharedNaturalGasCondensingBoilerHourRequest, heatingLeftOut = false) {
  if (!preparedObjects.has(system)) fail('boiler', 'Require the original prepared immutable shared boiler.');
  const input = record(value, 'request');
  keys(input, ['generatorId', 'generationId', 'groupId', 'endHour', 'heatingEnabled', 'ecsEnabled',
    'ambientTemperatureC', 'ecs', 'heating', 'previous'], 'request');
  const previous = record(input.previous, 'request.previous');
  keys(previous, ['generatorId', 'generationId', 'groupId', 'endHour', 'ecs', 'heating'], 'request.previous');
  for (const key of ['generatorId', 'generationId', 'groupId'] as const) {
    if (input[key] !== system[key] || previous[key] !== system[key]) fail(`request.${key}`, 'Request and adjacent history must belong to the prepared shared owner.');
  }
  const endHour = number(input.endHour, 'request.endHour');
  if (!Number.isSafeInteger(endHour) || endHour < 1) fail('request.endHour', 'Require a positive safe-integer complete hour.');
  if (previous.endHour !== endHour - 1) fail('request.previous.endHour', 'Require actual adjacent history, including explicit hour zero.');
  if (typeof input.heatingEnabled !== 'boolean' || typeof input.ecsEnabled !== 'boolean') fail('request', 'Explicit service authorizations required.');
  const priorEcs = serviceState(system, previous.ecs, 'request.previous.ecs');
  const priorHeating = serviceState(system, previous.heating, 'request.previous.heating');
  if (priorEcs.runtimeRatio + priorHeating.runtimeRatio > 1 + RUNTIME_ROUNDOFF) fail('request.previous', 'Prior services cannot exceed the single boiler runtime.');
  const ecsInput = serviceRequest(input.ecs, 'request.ecs'), heatingInput = serviceRequest(input.heating, 'request.heating');
  if (heatingLeftOut && heatingInput.requestedEnergy > 0) fail('request.heating', 'A boiler that is left out of the heating is asked for no heat.');
  const ambient = temperature(input.ambientTemperatureC, 'request.ambientTemperatureC');
  function standby(water: number): number {
    if (system.standbyLossAsKept) return system.standbyLoss;
    return nonnegative(system.standbyLoss * (Math.max(0, water - ambient) / 30) ** 1.25, 'boiler.hour.standbyLoss');
  }
  /** Losses and electricity of a service in its part of the hour, by the load in that part (Eqs. 1086–1097). */
  function partLoad(suppliedEnergy: number, time: number, power: { maximum: number; intermediate: number },
    loss: { nominal: number; intermediate: number; standby: number }, percent: { nominal: number; intermediate: number }) {
    const wood = system.higherOverLowerOf2012;
    if (system.rules?.efficiency !== undefined || wood !== undefined) return { lossAtRest: 0, auxiliary: electricityOfWorkingBoiler(system, suppliedEnergy, power, time),
      loss: time * lossInUse(suppliedEnergy / time, { maximum: power.maximum, intermediate: system.declaration.intermediatePower }, percent, loss.standby,
        // AMB-651: for wood the number of the efficiency at part load, on the lower heating value, comes off the full power.
        wood === undefined ? power.maximum : power.maximum - system.intermediateEfficiencyPercentPCS * wood) };
    const intermediateEnergy = power.intermediate * time;
    const low = suppliedEnergy <= intermediateEnergy;
    const fraction = low ? suppliedEnergy / intermediateEnergy
      : (suppliedEnergy - intermediateEnergy) / (power.maximum * time - intermediateEnergy);
    return { lossAtRest: 0, loss: time * (low ? fraction * loss.intermediate + (1 - fraction) * loss.standby
      : fraction * loss.nominal + (1 - fraction) * loss.intermediate),
    auxiliary: electricityOfWorkingBoiler(system, suppliedEnergy, power, time) };
  }
  /** Hot water in its running time at full load. The rest of the hour belongs to heating, or without it to hot water, at rest (AMB-098, AMB-314). */
  function atFullLoad(runningTime: number, nominalLoss: number, restLoss: number | undefined) {
    const rest = restLoss === undefined ? 0 : 1 - runningTime;
    return { loss: runningTime * nominalLoss + rest * (restLoss ?? 0), lossAtRest: rest * (restLoss ?? 0), auxiliary: runningTime * system.nominalAuxiliary + rest * system.standbyAuxiliary };
  }
  function operate(service: 'ECS' | 'HEATING', request: ReturnType<typeof serviceRequest>, enabled: boolean, availableFraction: number,
    idleLoss: () => number, idleAuthorized: boolean, hourShared: boolean) {
    const operatingWater = enabled && request.requestedEnergy > 0 ? Math.max(lowestWaterOf(system.technology, system.declaration, system.rules), request.waterTemperatureC) : request.waterTemperatureC;
    let maximumPower = watts(0), intermediatePower = watts(0), availableEnergy = wattHours(0), suppliedEnergy = wattHours(0);
    let thermalLossEnergy = wattHours(0), gasEnergy = wattHours(0), auxiliaryEnergy = wattHours(0);
    let nominalPercentPCS: number | undefined, intermediatePercentPCS: number | undefined;
    if (enabled) {
      // Eq1099 gives Qfou,ch=0 when Rpuisdispo=0, so ECS saturation enters the zero-delivery branch below:
      // no time is left, so heating counts neither losses nor electricity at rest (AMB-098).
      if (request.requestedEnergy > 0 && availableFraction > 0) {
        nominalPercentPCS = positive(correctedEfficiencyPercentPCS(system.nominalEfficiencyPercentPCS, 'nominal', operatingWater, system.technology, system.rules?.efficiency), 'boiler.hour.nominalEfficiency');
        intermediatePercentPCS = positive(correctedEfficiencyPercentPCS(system.intermediateEfficiencyPercentPCS, 'intermediate', operatingWater, system.technology, system.rules?.efficiency), 'boiler.hour.intermediateEfficiency');
        maximumPower = watts(positive(system.declaration.nominalPower * nominalPercentPCS / system.nominalEfficiencyPercentPCS, 'boiler.hour.maximumPower'));
        intermediatePower = watts(positive(system.declaration.intermediatePower * intermediatePercentPCS / system.intermediateEfficiencyPercentPCS, 'boiler.hour.intermediatePower'));
        // AMB-574: warm water can make the power at part load the larger one. The boiler then cycles at every load.
        availableEnergy = wattHours(maximumPower * availableFraction);
        suppliedEnergy = wattHours(Math.min(request.requestedEnergy, availableEnergy));
        const nominalLoss = maximumPower * (100 / nominalPercentPCS - 1), intermediateLoss = intermediatePower * (100 / intermediatePercentPCS - 1);
        const runningTime = suppliedEnergy / maximumPower;
        const part = service === 'ECS' && (hourShared || system.hypothesis !== undefined)
          ? atFullLoad(runningTime, nominalLoss, hourShared ? undefined : standby(operatingWater))
          : partLoad(suppliedEnergy, availableFraction, { maximum: maximumPower, intermediate: intermediatePower },
            { nominal: nominalLoss, intermediate: intermediateLoss, standby: standby(operatingWater) }, { nominal: nominalPercentPCS, intermediate: intermediatePercentPCS });
        thermalLossEnergy = wattHours(number(part.loss, 'boiler.hour.thermalLossEnergy'));
        auxiliaryEnergy = wattHours(nonnegative(part.auxiliary, 'boiler.hour.auxiliaryEnergy'));
        // AMB-381: at rest the fuel is the loss itself (Eq. 1090). At work it is on the lower heating value (Eq. 1098).
        gasEnergy = wattHours(nonnegative((suppliedEnergy + thermalLossEnergy - part.lossAtRest) / (system.higherOverLowerOf2012 ?? HIGHER_OVER_LOWER[system.technology]) + part.lossAtRest, 'boiler.hour.gasEnergy'));
      } else if (idleAuthorized) {
        thermalLossEnergy = wattHours(nonnegative(idleLoss(), 'boiler.hour.idleLoss'));
        gasEnergy = thermalLossEnergy;
        auxiliaryEnergy = wattHours(availableFraction * system.standbyAuxiliary);
      }
    }
    const runtimeRatio = maximumPower > 0 ? suppliedEnergy / maximumPower : 0;
    const state = Object.freeze({ suppliedEnergy, waterTemperatureC: suppliedEnergy > 0 ? operatingWater : request.waterTemperatureC, runtimeRatio });
    return Object.freeze({ service, enabled, endHour, requestedEnergy: request.requestedEnergy,
      maximumPower, intermediatePower, maximumEnergy: wattHours(maximumPower), availableEnergy, availableFraction,
      suppliedEnergy, remainingEnergy: wattHours(request.requestedEnergy - suppliedEnergy), thermalLossEnergy, gasEnergy, auxiliaryEnergy,
      loadingRatio: availableEnergy > 0 ? suppliedEnergy / availableEnergy : 0, runtimeRatio,
      correctedEfficiencies: Object.freeze({ nominalPercentPCS, intermediatePercentPCS }), state,
      gas: Object.freeze({ endUse: service, carrier: 'NATURAL_GAS' as const, energy: gasEnergy }),
      electricity: Object.freeze({ endUse: service, carrier: 'ELECTRICITY' as const, energy: auxiliaryEnergy }) });
  }
  const ecs = operate('ECS', ecsInput, input.ecsEnabled, 1,
    () => priorEcs.runtimeRatio * standby(priorEcs.waterTemperatureC), !input.heatingEnabled, input.heatingEnabled);
  const availableHeatingFraction = 1 - ecs.runtimeRatio;
  const heating = operate('HEATING', heatingInput, input.heatingEnabled, availableHeatingFraction, () => {
    if (ecs.runtimeRatio > 0) return availableHeatingFraction * standby(ecs.state.waterTemperatureC);
    if (priorHeating.suppliedEnergy > 0) return availableHeatingFraction * standby(priorHeating.waterTemperatureC);
    if (priorEcs.suppliedEnergy > 0) return priorEcs.runtimeRatio * standby(priorEcs.waterTemperatureC);
    return 0;
  }, !heatingLeftOut, input.heatingEnabled);
  const suppliedEnergy = wattHours(nonnegative(ecs.suppliedEnergy + heating.suppliedEnergy, 'boiler.hour.suppliedEnergy'));
  const thermalLossEnergy = wattHours(number(ecs.thermalLossEnergy + heating.thermalLossEnergy, 'boiler.hour.thermalLossEnergy'));
  const gasEnergy = wattHours(nonnegative(ecs.gasEnergy + heating.gasEnergy, 'boiler.hour.gasEnergy'));
  const auxiliaryEnergy = wattHours(nonnegative(ecs.auxiliaryEnergy + heating.auxiliaryEnergy, 'boiler.hour.auxiliaryEnergy'));
  const throughWalls = lossThroughWalls(system, ecs, heating);
  const componentAmbientEnergy = wattHours(number(system.declaration.location === 'HEATED_VOLUME' ? throughWalls + auxiliaryEnergy : 0, 'boiler.hour.componentAmbientEnergy'));
  const state: SharedNaturalGasCondensingBoilerState = Object.freeze({ generatorId: system.generatorId,
    generationId: system.generationId, groupId: system.groupId, endHour, ecs: ecs.state, heating: heating.state });
  return Object.freeze({ generatorId: system.generatorId, generationId: system.generationId, groupId: system.groupId,
    service: 'HEATING_AND_ECS' as const, endHour, ecs, heating, availableHeatingFraction,
    requestedEnergy: wattHours(nonnegative(ecs.requestedEnergy + heating.requestedEnergy, 'boiler.hour.requestedEnergy')),
    remainingEnergy: wattHours(nonnegative(ecs.remainingEnergy + heating.remainingEnergy, 'boiler.hour.remainingEnergy')),
    maximumPower: watts(number(ecs.runtimeRatio * ecs.maximumPower + availableHeatingFraction * heating.maximumPower, 'boiler.hour.maximumPower')),
    suppliedEnergy, thermalLossEnergy, gasEnergy, auxiliaryEnergy, componentAmbientEnergy,
    loadingRatio: ecs.runtimeRatio + heating.runtimeRatio,
    efficiency: gasEnergy > 0 ? suppliedEnergy / gasEnergy : 0, state, nextState: state });
}

interface SuppliedAndLost { readonly suppliedEnergy: number; readonly thermalLossEnergy: number }
/** ✅ Eq. 1118: what the walls of the boiler give to the air around it, by Table 122 in an hour with work and by Table 121 at rest. */
function lossThroughWalls({ technology, declaration: { wallLossCategory }, rules }: PreparedSharedNaturalGasCondensingBoiler, ecs: SuppliedAndLost, heating: SuppliedAndLost): number {
  const atWork = WALL_LOSSES_AT_WORK[technology], atRest = wallLossCategory === 1 ? .5 : wallLossCategory === 2 ? .75 : 1;
  if (rules?.heat !== undefined) return atRest * ecs.thermalLossEnergy + (heating.suppliedEnergy > 0 ? atWork : atRest) * heating.thermalLossEnergy;
  return (ecs.suppliedEnergy + heating.suppliedEnergy > 0 ? atWork : atRest) * (ecs.thermalLossEnergy + heating.thermalLossEnergy);
}

/** What is bought in place of gas: heat from a network, when a substation does the work of the boiler (AMB-251), or wood (AMB-280). */
export interface InPlaceOfGas { readonly networkEnergy?: WattHours; readonly woodEnergy?: WattHours }
export type OwnHour = ReturnType<typeof calculateSharedNaturalGasCondensingBoilerHour>;
type BoilerHour = Omit<OwnHour, 'ecs' | 'heating'> & InPlaceOfGas & { readonly ecs: OwnHour['ecs'] & InPlaceOfGas; readonly heating: OwnHour['heating'] & InPlaceOfGas };
export type SharedBoilerHour = BoilerHour;
/** Parts of the hot water, of the heating and of the heat for the rooms around it. */
export interface BoilerParts { readonly heating: number; readonly ecs: number; readonly area: number }
const IN_PLACE_OF_GAS = ['networkEnergy', 'woodEnergy'] as const;
const scaled = <T extends object>(hour: T, by: number): T =>
  Object.freeze(Object.fromEntries(Object.entries(hour).map(([key, value]) => [key, typeof value === 'number' && /(Energy|Power)$/.test(key) ? value * by : value]))) as T;

/** The energies and powers of an hour times the given parts. Its state stays that of the machine. */
export function partOfBoilerHour(whole: BoilerHour, parts: BoilerParts): BoilerHour {
  const service = (own: BoilerHour['ecs'], part: number) => ({ ...scaled(own, part),
    gas: { ...own.gas, energy: wattHours(own.gas.energy * part) }, electricity: { ...own.electricity, energy: wattHours(own.electricity.energy * part) } });
  const ecs = service(whole.ecs, parts.ecs), heating = service(whole.heating, parts.heating);
  const sum = (key: string) => (ecs as unknown as Record<string, number>)[key]! + (heating as unknown as Record<string, number>)[key]!;
  const total = Object.fromEntries((['requestedEnergy', 'remainingEnergy', 'suppliedEnergy', 'thermalLossEnergy', 'gasEnergy', 'auxiliaryEnergy', ...IN_PLACE_OF_GAS.filter(key => whole[key] !== undefined)] as const).map(key => [key, wattHours(sum(key))]));
  // Eq. 2362: the heat that the boiler gives to the rooms, and its power, go by floor area.
  return { ...scaled(whole, parts.area), ...total, ecs, heating };
}

/**
 * AMB-222: one hour of all equal boilers. Each gets the same part of both requests (Eqs. 1081 and 1099) and does the same, so the results are
 * those of one times their number (p. 708). What is left over is the request less the heat of all, not `Rdim` times what one leaves.
 */
export function calculateSharedBoilersHour(system: PreparedSharedNaturalGasCondensingBoiler, request: SharedNaturalGasCondensingBoilerHourRequest, heatingLeftOut = false): BoilerHour {
  const { count } = system.declaration;
  if (count === 1) return calculateSharedNaturalGasCondensingBoilerHour(system, request, heatingLeftOut);
  const each = ({ requestedEnergyIncludingCarry, waterTemperatureC }: SharedBoilerServiceRequest): SharedBoilerServiceRequest =>
    ({ requestedEnergyIncludingCarry: wattHours(requestedEnergyIncludingCarry / count), waterTemperatureC });
  return partOfBoilerHour(calculateSharedNaturalGasCondensingBoilerHour(system, { ...request, ecs: each(request.ecs), heating: each(request.heating) }, heatingLeftOut), { heating: count, ecs: count, area: count });
}
