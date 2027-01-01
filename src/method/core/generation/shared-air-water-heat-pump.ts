import { resolveHeatingEmitterTypology, type HydronicHeatingHeatPumpDeclaration, type HeatingEmitterTypologyContext } from './heating-emitter-typology.js';
import { type Celsius, type WattHours, hours, wattHours, watts } from '../../utils/units.js';
import {
  calculateAirWaterHeatPumpHour, prepareAirWaterHeatPump,
  type AirWaterHeatPumpProduct, type AirWaterHeatPumpInput, type PreparedAirWaterHeatPump, type AirWaterHeatPumpHourRequest,
  type SmallHeatPumpInFrost } from './air-water-heat-pump.js';
import {
  ECS_AIR_C, ECS_WATER_C, completeAirWaterEcsMatrix, prepareAirWaterEcsMatrix, interpolateEcs, ecsOutsideLimits,
  type AirWaterHeatPumpEcsProduct, type AirWaterHeatPumpEcsInput, type AirWaterHeatPumpEcsMeasuredPivotProduct, type AirWaterHeatPumpEcsMeasuredCellsProduct,
  type PreparedAirWaterHeatPumpEcsProduct, type PreparedEcsMatrix,
} from './air-water-ecs-matrix.js';

export type { AirWaterHeatPumpEcsProduct, EcsOperatingLimits, AirWaterHeatPumpEcsConventionalProduct,
  AirWaterHeatPumpEcsInput, AirWaterHeatPumpEcsMeasuredPivotProduct, AirWaterHeatPumpEcsMeasuredCellsProduct, PreparedAirWaterHeatPumpEcsProduct } from './air-water-ecs-matrix.js';
const preparedBrand: unique symbol = Symbol('prepared-shared-air-water-heat-pump');

/** One physical machine with two service-specific complete measured modes. */
export interface SharedAirWaterHeatPumpProduct {
  readonly kind: 'SHARED_AIR_OUTDOOR_WATER';
  readonly generatorId: string;
  readonly generationId: string;
  readonly groupId: string;
  readonly heating: AirWaterHeatPumpProduct;
  readonly ecs: AirWaterHeatPumpEcsProduct;
}
/** The two service modes select their measured or conventional pivots independently. */
export interface SharedAirWaterHeatPumpInput extends Omit<SharedAirWaterHeatPumpProduct, 'heating' | 'ecs'> {
  readonly heating: AirWaterHeatPumpInput;
  readonly ecs: AirWaterHeatPumpEcsInput | AirWaterHeatPumpEcsMeasuredPivotProduct | AirWaterHeatPumpEcsMeasuredCellsProduct;
}

/** Raw installed heating election; generic shared preparation still consumes numeric inputs. */
export interface SharedAirWaterHeatPumpDeclaration extends Omit<SharedAirWaterHeatPumpInput, 'heating'> {
  readonly heating: HydronicHeatingHeatPumpDeclaration;
}
export function resolveSharedHeatingEmitterTypology(input: SharedAirWaterHeatPumpDeclaration,
  context?: HeatingEmitterTypologyContext) {
  const resolved = resolveHeatingEmitterTypology(input.heating, context);
  const product: SharedAirWaterHeatPumpInput = { ...input, heating: resolved.product };
  return { product, ...(resolved.provenance === undefined ? {} : { provenance: resolved.provenance }) };
}

export interface PreparedSharedAirWaterHeatPump extends Omit<SharedAirWaterHeatPumpProduct, 'kind' | 'heating' | 'ecs'> {
  readonly [preparedBrand]: true;
  readonly kind: SharedAirWaterHeatPumpProduct['kind'] | 'SHARED_GROUND_WATER' | 'SHARED_EXTRACTED_AIR_WATER';
  readonly heating: PreparedAirWaterHeatPump;
  readonly ecs: PreparedAirWaterHeatPumpEcsProduct;
  readonly usefulEcsCop: readonly (readonly number[])[];
}

export interface SharedAirWaterHeatPumpHourRequest {
  readonly generatorId: string;
  readonly generationId: string;
  readonly groupId: string;
  readonly endHour: number;
  readonly outdoorAirC: Celsius;
  /** True when this shared machine is dispatched only for ECS in this hour. */
  readonly ecsOnly: boolean;
  /** The rooms are in a season of theirs, and another call calculates what the machine does for them. It then counts the power at rest too (p. 819). */
  readonly roomsApart?: true;
  /** Outside the heating season the machine only warms a buffer tank. Its power at rest then counts once, with the hot water (p. 819, AMB-632). */
  readonly outsideHeatingSeason?: true;
  /** Our hypothesis HOT_WATER_TIME_PER_MACHINE: the time of hot water leaves this many times as much out of the heating. Once in the published method (Eq. 1293). */
  readonly hotWaterTimeCounted?: number;
  readonly ecs: {
    readonly generatorId: string;
    readonly generationId: string;
    readonly groupId: string;
    readonly service: 'ECS';
    /** The storage assembly that authored this ECS request; no storage physics here. */
    readonly storageAssemblyId: string;
    readonly requestedEnergyIncludingCarry: WattHours;
    /** Actual generation/storage ECS downstream-water operating temperature. */
    readonly downstreamWaterC: Celsius;
    readonly authorized: boolean;
  };
  readonly heating: {
    readonly generatorId: string;
    readonly generationId: string;
    readonly groupId: string;
    readonly service: 'HEATING';
    readonly requestedEnergyIncludingCarry: WattHours;
    /** REQ-063/AMB-059: generation-selected heating operating temperature. */
    readonly operatingWaterC: Celsius;
    readonly authorized: boolean;
  };
}

function finite(name: string, value: number | undefined, minimum: number, maximum = Infinity): void {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < minimum || value > maximum) {
    throw new Error(`Shared air/water heat pump ${name} must be finite in [${minimum}, ${maximum}]; received ${value}.`);
  }
}

/** REQ-065. ✅ Annexe III §8.23.3.1 and §8.23.3.4.1.2: measured or conventional ECS preprocessing. */
export function prepareSharedAirWaterHeatPump(product: SharedAirWaterHeatPumpInput, hypothesis?: SmallHeatPumpInFrost): PreparedSharedAirWaterHeatPump {
  if (!product || product.kind !== 'SHARED_AIR_OUTDOOR_WATER' || !product.ecs ||
      product.ecs.kind !== 'AIR_OUTDOOR_WATER_ECS' || product.ecs.service !== 'ECS') {
    throw new Error('Shared air/water heat pump requires actual heating and ECS modes of one product.');
  }
  const heating = prepareAirWaterHeatPump(product.heating, hypothesis);
  for (const key of ['generatorId', 'generationId', 'groupId'] as const) {
    if (product[key] !== heating[key]) throw new Error(`Shared air/water heat pump ${key} must match heating mode.`);
  }
  const { ecs } = product, label = 'Shared air/water heat pump';
  return assembleSharedHeatPump(product, heating, ECS_AIR_C, hasMeasuredCells(ecs)
    ? completeAirWaterEcsMatrix(ecs, label) : prepareAirWaterEcsMatrix(ecs, label, { admitMeasuredPivot: true }));
}

const hasMeasuredCells = (ecs: SharedAirWaterHeatPumpInput['ecs']): ecs is AirWaterHeatPumpEcsMeasuredCellsProduct =>
  'performance' in ecs && ecs.performance?.kind === 'MEASURED_CELLS';

/** One machine from its two completed modes. `upstreamC` are the columns of its hot-water table: air, or the ground. */
export function assembleSharedHeatPump(product: Pick<PreparedSharedAirWaterHeatPump, 'kind' | 'generatorId' | 'generationId' | 'groupId'> &
  { readonly ecs: Pick<PreparedAirWaterHeatPumpEcsProduct, 'kind' | 'service'> },
  heating: PreparedAirWaterHeatPump, upstreamC: readonly number[], tables: PreparedEcsMatrix): PreparedSharedAirWaterHeatPump {
  const { cop, absorbedPowerW, usefulEcsCop, cellProvenance, inputPerformanceKind, limits } = tables;
  return Object.freeze({
    ...product, [preparedBrand]: true as const, heating,
    ecs: Object.freeze({ ...product.ecs,
      airTemperaturesC: Object.freeze(upstreamC.map(value => value as Celsius)),
      downstreamWaterTemperaturesC: Object.freeze(ECS_WATER_C.map(value => value as Celsius)),
      cop: Object.freeze(cop.map(row => Object.freeze([...row]))),
      absorbedPowerW: Object.freeze(absorbedPowerW.map(row => Object.freeze([...row]))),
      cellProvenance: Object.freeze(cellProvenance.map(row => Object.freeze([...row]))),
      inputPerformanceKind,
      limits: Object.freeze({ ...limits }),
    }),
    usefulEcsCop: Object.freeze(usefulEcsCop.map(row => Object.freeze(row))),
  });
}

/** REQ-065/067: the same prepared ECS point sampler for dispatch and AMB-060's pre-view cap.
 * ✅ §8.23.3.7.2 full-load supplied power = useful COP × absorbed power, per machine.
 * No authorization, heating allocation or requested energy selects this product capacity.
 */
export function sampleSharedEcsFullLoadPoint(product: PreparedSharedAirWaterHeatPump,
  outdoorAirC: Celsius, downstreamWaterC: Celsius) {
  if (!product || product[preparedBrand] !== true) throw new Error('Shared ECS point requires its actual prepared product.');
  finite('outdoorAirC', outdoorAirC, -50, 100);
  finite('ecs.downstreamWaterC', downstreamWaterC, -50, 100);
  const cop = interpolateEcs(product.usefulEcsCop, outdoorAirC, downstreamWaterC, product.ecs.airTemperaturesC);
  const absorbedPower = interpolateEcs(product.ecs.absorbedPowerW, outdoorAirC, downstreamWaterC, product.ecs.airTemperaturesC);
  finite('interpolated ECS COP', cop, Number.MIN_VALUE);
  finite('interpolated ECS Pabs', absorbedPower, Number.MIN_VALUE);
  const fullLoadSuppliedPower = watts(cop * absorbedPower);
  finite('ECS full supplied power', fullLoadSuppliedPower, Number.MIN_VALUE);
  const outsideLimits = ecsOutsideLimits(product.ecs.limits, outdoorAirC, downstreamWaterC);
  return Object.freeze({ generatorId: product.generatorId, generationId: product.generationId, groupId: product.groupId,
    outdoorAirC, downstreamWaterC, identicalMachines: product.heating.identicalMachines,
    cop, absorbedPower: watts(absorbedPower), fullLoadSuppliedPower, outsideLimits,
    availableFullLoadPowerPerMachine: watts(outsideLimits ? 0 : fullLoadSuppliedPower) });
}

/**
 * Heating portion of an hour after allocating time to domestic hot water.
 * The caller supplies the remaining fraction. Full availability also covers a
 * heating-only machine. Keep this adjustment separate from the machine curves.
 */
export function calculateAllocatedAirWaterHeating(
  product: PreparedAirWaterHeatPump, request: AirWaterHeatPumpHourRequest,
) {
  const nativeHeating = calculateAirWaterHeatPumpHour(product, request);
  const heatingAvailableFraction = request.availableFraction;
  let heating = nativeHeating;
  // 🔧 AMB-082: integrate positive heating compressor/cycling over the available
  // mode duration, retaining native auxiliary/idle and the already reduced capacity.
  // These are group Wh: Rdim is already applied. Sum the scaled components once.
  if (nativeHeating.suppliedEnergy > 0 && heatingAvailableFraction < 1) {
    const compressorEnergy = wattHours(heatingAvailableFraction * nativeHeating.compressorEnergy);
    const cyclingEnergy = wattHours(heatingAvailableFraction * nativeHeating.cyclingEnergy);
    const consumedEnergy = wattHours(compressorEnergy + cyclingEnergy + nativeHeating.auxiliaryEnergy);
    heating = { ...nativeHeating, compressorEnergy, cyclingEnergy, consumedEnergy,
      effectiveCop: nativeHeating.suppliedEnergy / consumedEnergy,
      // ✅ §8.23.3.7.7 Eq1332: signed MIN excludes auxiliary and backup energy.
      sourceExchangeEnergy: wattHours(Math.min(0, compressorEnergy + cyclingEnergy - nativeHeating.suppliedEnergy)),
      electricity: { ...nativeHeating.electricity, energy: consumedEnergy } };
  }
  if (heating.suppliedEnergy > 0 && (!Number.isFinite(heating.consumedEnergy) || heating.consumedEnergy <= 0)) {
    throw new Error(`Air/water heat pump cannot represent positive heating supply ${heating.suppliedEnergy} Wh with electricity ${heating.consumedEnergy} Wh.`);
  }
  if (heating.suppliedEnergy > 0 && (heating.effectiveCop === null ||
      !Number.isFinite(heating.effectiveCop) || heating.effectiveCop <= 0)) {
    throw new Error(`Air/water heat pump positive heating supply requires a finite positive effective COP; received ${heating.effectiveCop}.`);
  }
  if (heating.suppliedEnergy > 0 && (heating.compressorRuntimeFraction <= 0 || heating.compressorEnergy <= 0)) {
    throw new Error('Air/water heat pump positive heating supply requires positive compressor time and energy.');
  }
  return heating;
}

/** The heating of an hour in which the power at rest counts with another use. */
function withoutRest<H extends ReturnType<typeof calculateAllocatedAirWaterHeating>>(heating: H): H {
  const consumedEnergy = wattHours(heating.consumedEnergy - heating.auxiliaryEnergy);
  return { ...heating, consumedEnergy, auxiliaryEnergy: wattHours(0), effectiveCop: heating.suppliedEnergy > 0 ? heating.suppliedEnergy / consumedEnergy : null,
    electricity: { ...heating.electricity, energy: consumedEnergy } };
}

/** REQ-065. ✅ Annexe III §§8.17.3.4, 8.23.3.7.2/.5–.8: ECS first, then heating.
 * 🔧 AMB-076. Convert ECS operation to the fraction of the hour used.
 */
export function calculateSharedAirWaterHeatPumpHour(
  product: PreparedSharedAirWaterHeatPump, request: SharedAirWaterHeatPumpHourRequest,
) {
  if (!product || product[preparedBrand] !== true || !request || !request.ecs || !request.heating) {
    throw new Error('Shared air/water heat pump hour requires prepared product and both owned service requests.');
  }
  for (const key of ['generatorId', 'generationId', 'groupId'] as const) {
    if (request[key] !== product[key]) throw new Error(`Shared air/water heat pump hour ${key} ownership mismatch.`);
    if (request.ecs[key] !== product[key] || request.heating[key] !== product[key]) {
      throw new Error(`Shared air/water heat pump ECS and heating ${key} requests must match the one machine.`);
    }
  }
  if (!Number.isSafeInteger(request.endHour) || request.endHour < 1) {
    throw new Error('Shared air/water heat pump endHour must be a positive safe integer.');
  }
  if (request.ecs.service !== 'ECS' || request.heating.service !== 'HEATING') {
    throw new Error('Shared air/water heat pump service requests must be ECS and HEATING.');
  }
  if (typeof request.ecs.storageAssemblyId !== 'string' || !request.ecs.storageAssemblyId.trim()) {
    throw new Error('Shared air/water heat pump ECS request requires an actual storageAssemblyId.');
  }
  if (typeof request.ecsOnly !== 'boolean' || typeof request.ecs.authorized !== 'boolean' ||
      typeof request.heating.authorized !== 'boolean' || request.ecsOnly === (request.heating.authorized || request.roomsApart === true)) {
    throw new Error('Shared air/water heat pump requires coherent explicit ecsOnly and heating authorization.');
  }
  finite('outdoorAirC', request.outdoorAirC, -50, 100);
  finite('ecs.downstreamWaterC', request.ecs.downstreamWaterC, -50, 100);
  finite('ecs.requestedEnergyIncludingCarry', request.ecs.requestedEnergyIncludingCarry, 0);
  finite('heating.requestedEnergyIncludingCarry', request.heating.requestedEnergyIncludingCarry, 0);
  const point = sampleSharedEcsFullLoadPoint(product, request.outdoorAirC, request.ecs.downstreamWaterC);
  const ecsCop = point.cop;
  const ecsPabs = point.absorbedPower;
  const ecsFullPower = point.fullLoadSuppliedPower;
  const outsideLimits = point.outsideLimits;
  const ecsAvailablePower = watts(request.ecs.authorized && !outsideLimits ? ecsFullPower : 0);
  const rdim = product.heating.identicalMachines;
  const ecsRequestedPerMachine = request.ecs.requestedEnergyIncludingCarry / rdim / hours(1);
  const ecsSuppliedPerMachine = Math.min(ecsRequestedPerMachine, ecsAvailablePower);
  const ecsRuntimeFraction = ecsAvailablePower > 0 ? ecsSuppliedPerMachine / ecsAvailablePower : 0;
  const ecsOperating = ecsSuppliedPerMachine > 0;
  const idlePerMachine = product.heating.idlePowerPerMachine;
  // AMB-058's positive-load compressor aggregate PabsPC-Waux0 must be
  // positive at the actual ECS operating point. Idle-only hours use §.7.6.
  if (ecsOperating && ecsPabs <= idlePerMachine) {
    throw new Error(`Shared air/water heat pump interpolated ECS Pabs ${ecsPabs} W must exceed common Waux0 ${idlePerMachine} W during positive ECS operation.`);
  }
  // 🔧 AMB-076: §8.23.3.7.5's part-hour full-load prose is elected over
  // Eqs1321/1327's unweighted operating account. Keep Eq1322's extra idle.
  // ✅ §8.23.3.7.6: when ECS owns an idle-only hour, use Waux0 once.
  const restsApart = request.outsideHeatingSeason === true && request.ecs.authorized, restsWithWater = request.ecsOnly || restsApart;
  const ecsAdditionalIdlePerMachine = ecsOperating && restsWithWater ? (1 - ecsRuntimeFraction) * idlePerMachine : 0;
  const ecsAbsorbedPerMachine = ecsOperating ? ecsRuntimeFraction * ecsPabs + ecsAdditionalIdlePerMachine :
    restsWithWater && request.ecs.authorized ? idlePerMachine : 0;
  const heatingAvailableFraction = request.heating.authorized ? Math.max(0, 1 - ecsRuntimeFraction * (request.hotWaterTimeCounted ?? 1)) : 0;
  const allocated = calculateAllocatedAirWaterHeating(product.heating, {
    generatorId: request.heating.generatorId, generationId: request.heating.generationId, groupId: request.heating.groupId,
    service: 'HEATING', endHour: request.endHour,
    requestedEnergyIncludingCarry: request.heating.requestedEnergyIncludingCarry,
    outdoorAirC: request.outdoorAirC, operatingWaterC: request.heating.operatingWaterC,
    availableFraction: heatingAvailableFraction,
    authorized: request.heating.authorized,
  }), heating = restsApart ? withoutRest(allocated) : allocated;
  // ✅ Eqs1295/1319/1329–1330 and generation Eq1028: retain the original group
  // request when MIN fulfills it, avoiding a quotient round-trip remainder.
  // Positive availability keeps disabled subnormal requests from being treated as fulfilled.
  const ecsSuppliedEnergy = wattHours((request.ecs.requestedEnergyIncludingCarry === 0 || ecsAvailablePower > 0) &&
    ecsSuppliedPerMachine === ecsRequestedPerMachine
    ? request.ecs.requestedEnergyIncludingCarry : ecsSuppliedPerMachine * rdim * hours(1));
  const ecsConsumedEnergy = wattHours(ecsAbsorbedPerMachine * rdim * hours(1));
  if (ecsSuppliedEnergy > 0 && (ecsRuntimeFraction === 0 || ecsConsumedEnergy === 0)) {
    throw new Error(`Shared air/water heat pump cannot represent positive ECS supply ${ecsSuppliedEnergy} Wh with runtime fraction ${ecsRuntimeFraction} and electricity ${ecsConsumedEnergy} Wh.`);
  }
  const ecsEffectiveCop = ecsSuppliedEnergy > 0 ? ecsSuppliedEnergy / ecsConsumedEnergy : null;
  // AMB-058 retains the full-load compressor aggregate and seasonal auxiliary
  // classification; AMB-076 converts that power over the elected ECS duration.
  // Exclude running LR*Waux0 and Eq1322's extra idle from compressor energy.
  // ✅ §8.23.3.7.7 Eq1333 keeps MIN(0,...) and its signed source convention.
  const ecsCompressorAggregate = ecsPabs - idlePerMachine;
  const ecsSourceExchangeEnergy = wattHours((ecsOperating ?
    Math.min(0, ecsRuntimeFraction * ecsCompressorAggregate - ecsSuppliedPerMachine) : 0) * rdim * hours(1));
  const ecsRemainingEnergy = wattHours(request.ecs.requestedEnergyIncludingCarry - ecsSuppliedEnergy);
  const totalConsumedEnergy = wattHours(ecsConsumedEnergy + heating.consumedEnergy);
  const totalSuppliedEnergy = wattHours(ecsSuppliedEnergy + heating.suppliedEnergy);
  const totalSourceExchangeEnergy = wattHours(ecsSourceExchangeEnergy + heating.sourceExchangeEnergy);
  const commonIdleAuxiliaryEnergy = wattHours((request.ecs.authorized || request.heating.authorized ? idlePerMachine : 0) * rdim * hours(1));
  if ([ecsSuppliedEnergy, ecsConsumedEnergy, ecsRemainingEnergy, totalConsumedEnergy,
    totalSuppliedEnergy, commonIdleAuxiliaryEnergy, ecsSourceExchangeEnergy, totalSourceExchangeEnergy]
    .some(value => !Number.isFinite(value)) || (ecsEffectiveCop !== null && !Number.isFinite(ecsEffectiveCop))) {
    throw new Error('Shared air/water heat pump hourly result is non-finite.');
  }
  return {
    generatorId: product.generatorId, generationId: product.generationId, groupId: product.groupId,
    endHour: request.endHour, ecsOnly: request.ecsOnly,
    ecsRuntimeFraction, heatingAvailableFraction,
    ecs: {
      service: 'ECS' as const, requestedEnergy: request.ecs.requestedEnergyIncludingCarry,
      storageAssemblyId: request.ecs.storageAssemblyId,
      suppliedEnergy: ecsSuppliedEnergy, remainingEnergy: ecsRemainingEnergy,
      consumedEnergy: ecsConsumedEnergy, sourceExchangeEnergy: ecsSourceExchangeEnergy,
      additionalIdleAuxiliaryEnergy: wattHours(ecsAdditionalIdlePerMachine * rdim * hours(1)),
      fullLoadCop: ecsCop, fullLoadAbsorbedPower: watts(ecsPabs), fullLoadSuppliedPower: ecsFullPower,
      availablePower: ecsAvailablePower, outsideLimits,
      loadingRatio: ecsRuntimeFraction, effectiveCop: ecsEffectiveCop,
      electricity: { endUse: 'ECS' as const, sourceUse: 3 as const,
        carrier: 'ELECTRICITY' as const, sourceCarrier: 50 as const, energy: ecsConsumedEnergy },
    },
    heating,
    totalSuppliedEnergy, totalConsumedEnergy, totalSourceExchangeEnergy,
    // ✅ §8.23.3.7.8 Eq1337 Waux_pro: a single common machine value. It is
    // diagnostic and is already represented in source-defined service Pabs.
    commonIdleAuxiliaryEnergy,
    electricity: { carrier: 'ELECTRICITY' as const, sourceCarrier: 50 as const,
      heatingEnergy: heating.consumedEnergy, ecsEnergy: ecsConsumedEnergy, totalEnergy: totalConsumedEnergy },
  };
}
