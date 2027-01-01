import { type Celsius, type Watts, type WattHours, hours, wattHours, watts } from '../../utils/units.js';
import {
  type HeatingMatrixSpec, type IdleRatioInput, type CompressorControl, type MeasuredPerformanceStatus,
  type PerformanceCellProvenance, type SourceCompleteMeasuredHeatingPerformance, type HeatingPerformanceCompletion, prepareAirWaterHeatingMatrix, prepareHeatingControl, validateOperatingLimits,
  calculateHeatingHourCore, pivotCell, type PreparedAirWaterHeatingMatrix,
} from './heating-thermodynamic-matrix.js';

export type { MeasuredPerformanceStatus, PerformanceCellProvenance, IdleRatioInput, CompressorControl }
  from './heating-thermodynamic-matrix.js';

/** ✅ Annexe III §8.23.3.3.1.1, Figure 117/Table 150: fixed air/water heating grid. */
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §8.23.3.3.1.1, Figure117 / Tableau150 (A27245–27281):
 * upstream outdoor-air columns[-15,-7,2,7,20]°C in matrix-coordinate order; pivot7°C.
 */
const AIR_C: readonly number[] = [-15, -7, 2, 7, 20];
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §8.23.3.3.1.1, Figure117 / Tableau150 (A27247–27269):
 * downstream mean-water rows[23.5,32.5,42.5,51,60]°C; Figure117 separately prints departure/return pairs.
 * These mean grid coordinates do not create a product or select the hourly generation temperature.
 */
const WATER_C: readonly number[] = [23.5, 32.5, 42.5, 51, 60];
const preparedBrand: unique symbol = Symbol('prepared-air-water-heat-pump');

/**
 * ✅ Annexe III §8.23.3.3.1 « PAC air extérieur / eau » (Sys_Thermo_Ch = 1): Figure 117
 * axes, pivot θamont = 7 °C / θaval = 32,5 °C at (2,4) (zero-based (1,3)), Val_Util_Max
 * 3,5 (default pivot 0,8 × 3,5 = 2,8), Tables 151/152 below-100 kW coefficients with
 * the water ratios chained from 32,5 °C and −15 °C chained from −7 °C.
 */
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §8.23.3.3.1, Figure117 (A27236–27255): Val_Util_Max=3.5; pivot7/32.5°C
 * at printed(2,4), zero-based(1,3). Eq1238 gives the derived default COP pivot0.8×3.5=2.8, dimensionless.
 * Tableau151 below-100kW COP and Tableau152 separate Pabs ratios are dimensionless; Eq1239 and the row pass Eq1240
 * chain water51/60°C from preceding rows and air-15°C from -7°C. Axis coordinates are °C; labels/keys are API representation.
 * AMB-059 identifies the comparison operand for the operating limits.
 */
export const AIR_WATER_HEATING_MATRIX: HeatingMatrixSpec = Object.freeze({
  mode: 'HEATING', label: 'Air/water heat pump', figure: 'Figure 117', copTable: 'Table 151',
  upstreamC: AIR_C, downstreamC: WATER_C,
  upstreamAxisKey: 'airTemperaturesC', downstreamAxisKey: 'meanWaterTemperaturesC',
  pivotRow: 1, pivotColumn: 3, valUtilMax: 3.5, defaultPivotCop: 2.8,
  defaults: Object.freeze({
    copDownstream: [1.10, 1, .8, .8 * .8, .8 * .8 * .8],
    copUpstream: [.50 * .80, .50, .80, 1, 1.25],
    powerDownstream: [1.09, 1, .90, .90 * .915, .90 * .915 * .91],
    powerUpstream: [.86 * .92, .86, .95, 1, 1.13],
  }),
});

/** Our own hypothesis, for a comparison only: the share of Table 151 for machines of 100 kW and more also holds for smaller ones. */
export type SmallHeatPumpInFrost = 'OWN_HYPOTHESIS:SMALL_HEAT_PUMP_IN_FROST';
const FROST_MATRIX: HeatingMatrixSpec = Object.freeze({ ...AIR_WATER_HEATING_MATRIX,
  defaults: Object.freeze({ ...AIR_WATER_HEATING_MATRIX.defaults, copUpstream: [.60 * .80, .60, .80, 1, 1.25] }) });

export type HeatingOperatingLimits =
  | { readonly selector: 'NONE';
      /** With selector NONE, both limits are inactive. */
      readonly minimumOutdoorAirC?: Celsius; readonly maximumDepartureWaterC?: Celsius }
  | { readonly selector: 'EITHER' | 'BOTH';
      readonly minimumOutdoorAirC: Celsius; readonly maximumDepartureWaterC: Celsius };

/** Full measured product matrix; rows are water temperatures, columns are outdoor air. */
export interface AirWaterHeatPumpProduct {
  readonly kind: 'AIR_OUTDOOR_WATER_HEATING';
  readonly generatorId: string;
  readonly generationId: string;
  readonly groupId: string;
  readonly service: 'HEATING';
  readonly identicalMachines: number;
  readonly airTemperaturesC: readonly Celsius[];
  readonly meanWaterTemperaturesC: readonly Celsius[];
  readonly cop: readonly (readonly number[])[];
  readonly absorbedPowerW: readonly (readonly Watts[])[];
  readonly performanceStatus: readonly (readonly MeasuredPerformanceStatus[])[];
  readonly idleRatio: IdleRatioInput;
  readonly compressor: CompressorControl;
  /** Theta_max_av is named for departure in prose; AMB-059 uses printed θaval. */
  readonly limits: HeatingOperatingLimits;
}

/** §8.23.3.1 status2: no measured cells, but Pabs pivot remains a real product input. */
export interface AirWaterHeatPumpConventionalProduct extends Pick<AirWaterHeatPumpProduct,
  'kind' | 'generatorId' | 'generationId' | 'groupId' | 'service' | 'identicalMachines' |
  'idleRatio' | 'compressor' | 'limits'> {
  readonly performance: {
    readonly kind: 'SOURCE_DEFAULT_COP'; readonly absorbedPowerPivotW: Watts;
    readonly nominalHeatingPowerAt7W: Watts;
  } | {
    readonly kind: 'DECLARED_COP'; readonly declaredCopPivot: number;
    readonly absorbedPowerPivotW: Watts; readonly nominalHeatingPowerAt7W: Watts;
  };
}
/** REQ-063: explicit source completion of a prescribed partial Table150 measured rectangle. */
export interface AirWaterHeatPumpSparseMeasuredProduct extends Pick<AirWaterHeatPumpProduct,
  'kind' | 'generatorId' | 'generationId' | 'groupId' | 'service' | 'identicalMachines' |
  'idleRatio' | 'compressor' | 'limits'> {
  readonly performance: SourceCompleteMeasuredHeatingPerformance;
}
export type AirWaterHeatPumpInput = AirWaterHeatPumpProduct | AirWaterHeatPumpConventionalProduct | AirWaterHeatPumpSparseMeasuredProduct;
export type { SourceCompleteMeasuredHeatingPerformance, HeatingPerformanceCompletion } from './heating-thermodynamic-matrix.js';

export interface PreparedAirWaterHeatPump extends Omit<AirWaterHeatPumpProduct, 'performanceStatus' | 'kind'> {
  readonly [preparedBrand]: true;
  readonly kind: AirWaterHeatPumpProduct['kind'] | 'GROUND_SOURCE_WATER_HEATING' | 'EXTRACTED_AIR_WATER_HEATING';
  /** The printed table that this machine is read from. Its columns are outdoor air, the ground, or extracted air alone or mixed. */
  readonly matrixSpec: HeatingMatrixSpec;
  readonly usefulCop: readonly (readonly number[])[];
  readonly cellProvenance: readonly (readonly PerformanceCellProvenance[])[];
  /** Full-grid cop remains raw; source-completed cop/usefulCop are both effective, corrected matrices. */
  readonly inputPerformanceKind: 'FULL_MEASURED' | 'SOURCE_DEFAULT_COP' | 'DECLARED_COP' | 'MEASURED_CELLS' | 'SOURCE_COMPLETE_MEASURED_HEATING';
  readonly performance?: AirWaterHeatPumpConventionalProduct['performance'] | SourceCompleteMeasuredHeatingPerformance;
  readonly heatingPerformanceCompletion?: HeatingPerformanceCompletion;
  readonly idlePowerPerMachine: Watts;
  readonly continuousMinimumLoadingRatio: number | null;
  readonly continuousCopRatioAtMinimum: number | null;
}

export interface AirWaterHeatPumpHourRequest {
  readonly generatorId: string;
  readonly generationId: string;
  readonly groupId: string;
  readonly service: 'HEATING';
  readonly endHour: number;
  /** Already assembled by generation management, including any predecessor carry. */
  readonly requestedEnergyIncludingCarry: WattHours;
  readonly outdoorAirC: Celsius;
  /** REQ-063/AMB-059: generation-owned θaval,ch^gen(h), selected under §8.17.3.5.10.1. */
  readonly operatingWaterC: Celsius;
  /** Fraction of this hour available for heating after shared hot-water dispatch. */
  readonly availableFraction: number;
  readonly authorized: boolean;
}

function finite(name: string, value: number | undefined, minimum: number, maximum = Infinity): void {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < minimum || value > maximum) {
    throw new Error(`Air/water heat pump ${name} must be finite in [${minimum}, ${maximum}]; received ${value}.`);
  }
}

/**
 * REQ-063. ✅ Annexe III §8.23.3.1 and §8.23.3.3.1.2, Eq1238:
 * preprocess complete measured, prescribed partial measured or no-measured conventional inputs once.
 * Measured Pabs stays measured; conventional Pabs requires an explicit pivot.
 * Partial selected measurements remain in a detached frozen performance record; derived cells carry source dependencies.
 */
export function prepareAirWaterHeatPump(product: AirWaterHeatPumpInput, hypothesis?: SmallHeatPumpInFrost): PreparedAirWaterHeatPump {
  if (!product || product.kind !== 'AIR_OUTDOOR_WATER_HEATING' || product.service !== 'HEATING') {
    throw new Error('Air/water heat pump requires an actual air-outdoor/water HEATING product.');
  }
  const spec = hypothesis === undefined ? AIR_WATER_HEATING_MATRIX : FROST_MATRIX;
  return assembleHydronicHeatPump(product, spec, () => prepareAirWaterHeatingMatrix(spec, product));
}

/** Everything of a machine that heats water except its tables and its source: §8.23.3.6 is the same for air and for the ground. */
export interface HydronicHeatPumpParts extends Pick<AirWaterHeatPumpProduct, 'generatorId' | 'generationId' | 'groupId' | 'service' |
  'identicalMachines' | 'idleRatio' | 'compressor' | 'limits'> {
  readonly kind: PreparedAirWaterHeatPump['kind'];
}

/** Check and freeze one machine with the completed tables of `spec`. The lower limit in `limits` is that of its own source. */
export function assembleHydronicHeatPump(product: HydronicHeatPumpParts, spec: HeatingMatrixSpec,
  tables: () => PreparedAirWaterHeatingMatrix): PreparedAirWaterHeatPump {
  for (const key of ['generatorId', 'generationId', 'groupId'] as const) {
    if (typeof product[key] !== 'string' || !product[key].trim()) {
      throw new Error(`Air/water heat pump requires nonempty ${key}.`);
    }
  }
  if (!Number.isSafeInteger(product.identicalMachines) || product.identicalMachines < 1) {
    throw new Error('Air/water heat pump identicalMachines (Rdim) must be a positive safe integer.');
  }
  const { cop, absorbedPowerW, usefulCop, cellProvenance, inputPerformanceKind, sourceMeasuredPerformance, heatingPerformanceCompletion } =
    tables();
  const { idlePowerPerMachine, continuousMinimumLoadingRatio, continuousCopRatioAtMinimum } = prepareHeatingControl(
    spec.label, product.idleRatio, product.compressor,
    pivotCell(spec, absorbedPowerW)); // pivot 7/32.5°C for air, -1.5/32.5°C for a water circuit in the ground
  validateOperatingLimits(spec.label, product.limits, product.limits?.selector === 'NONE' ? [] : [
    ['limits.minimumOutdoorAirC', product.limits?.minimumOutdoorAirC],
    ['limits.maximumDepartureWaterC', product.limits?.maximumDepartureWaterC]]);
  return Object.freeze({
    ...product, [preparedBrand]: true as const, matrixSpec: spec,
    ...(sourceMeasuredPerformance === undefined ? {} : { performance: sourceMeasuredPerformance, heatingPerformanceCompletion }),
    airTemperaturesC: Object.freeze([...spec.upstreamC.map(value => value as Celsius)]),
    meanWaterTemperaturesC: Object.freeze([...spec.downstreamC.map(value => value as Celsius)]),
    cop: Object.freeze(cop.map(row => Object.freeze([...row]))),
    absorbedPowerW: Object.freeze(absorbedPowerW.map(row => Object.freeze([...row]))),
    cellProvenance: Object.freeze(cellProvenance.map(row => Object.freeze([...row]))),
    inputPerformanceKind,
    idleRatio: Object.freeze({ ...product.idleRatio }),
    compressor: Object.freeze(product.compressor.kind === 'VARIABLE'
      ? { ...product.compressor, continuous: Object.freeze({ ...product.compressor.continuous }) }
      : { ...product.compressor }),
    limits: Object.freeze({ ...product.limits }),
    usefulCop: Object.freeze(usefulCop.map(row => Object.freeze([...row]))),
    idlePowerPerMachine, continuousMinimumLoadingRatio, continuousCopRatioAtMinimum,
  });
}

/** REQ-063. ✅ Annexe III §8.23.3.7, Eqs1283–1336: one owned heating hour. */
export function calculateAirWaterHeatPumpHour(product: PreparedAirWaterHeatPump, request: AirWaterHeatPumpHourRequest) {
  if (!product || !request || product[preparedBrand] !== true) {
    throw new Error('Air/water heat pump hour requires a prepared product and request.');
  }
  for (const key of ['generatorId', 'generationId', 'groupId'] as const) {
    if (request[key] !== product[key]) throw new Error(`Air/water heat pump hour ${key} does not match product ownership.`);
  }
  if (request.service !== 'HEATING') throw new Error('Air/water heat pump hour requires HEATING service.');
  if (!Number.isSafeInteger(request.endHour) || request.endHour < 1) throw new Error('Air/water heat pump endHour must be a positive safe integer.');
  finite('requestedEnergyIncludingCarry', request.requestedEnergyIncludingCarry, 0);
  finite('outdoorAirC', request.outdoorAirC, -50, 100);
  finite('operatingWaterC', request.operatingWaterC, -50, Infinity);
  finite('availableFraction', request.availableFraction, 0, 1);
  if (typeof request.authorized !== 'boolean') throw new Error('Air/water heat pump authorized must be explicit boolean.');

  const core = calculateHeatingHourCore({ spec: product.matrixSpec, usefulCop: product.usefulCop,
    absorbedPowerW: product.absorbedPowerW, control: product, compressor: product.compressor,
    limits: { selector: product.limits.selector, minimumUpstreamC: product.limits.minimumOutdoorAirC,
      maximumDownstreamC: product.limits.maximumDepartureWaterC },
    identicalMachines: product.identicalMachines, requestedEnergyIncludingCarry: request.requestedEnergyIncludingCarry,
    upstreamC: request.outdoorAirC, downstreamC: request.operatingWaterC,
    availableFraction: request.availableFraction, authorized: request.authorized });
  const { fullLoadCop, fullLoadAbsorbedPower, fullLoadSuppliedPower, availablePower, availableFraction,
    outsideLimits, loadingRatio, compressorRuntimeFraction, suppliedPerMachine, compressorPerMachine,
    cyclingPerMachine, auxiliaryPerMachine } = core;
  const rdim = product.identicalMachines;
  // ✅ Eqs1295/1298/1329–1330 and generation Eq1028: preserve fulfilled group
  // demand when MIN selects its request operand; retain actual capacity otherwise.
  const suppliedEnergy = wattHours((request.requestedEnergyIncludingCarry === 0 || availablePower > 0) &&
    suppliedPerMachine === request.requestedEnergyIncludingCarry / rdim / hours(1)
    ? request.requestedEnergyIncludingCarry : suppliedPerMachine * rdim * hours(1));
  const consumedEnergy = wattHours((compressorPerMachine + cyclingPerMachine + auxiliaryPerMachine) * rdim * hours(1));
  const auxiliaryEnergy = wattHours(auxiliaryPerMachine * rdim * hours(1));
  // ✅ Eq1332 is a signed upstream exchange, capped at zero in heating mode.
  const sourceExchangeEnergy = wattHours(Math.min(0, compressorPerMachine + cyclingPerMachine - suppliedPerMachine) * rdim * hours(1));
  if ([suppliedEnergy, consumedEnergy, auxiliaryEnergy, sourceExchangeEnergy,
    compressorPerMachine, cyclingPerMachine].some(value => !Number.isFinite(value))) {
    throw new Error('Air/water heat pump hourly energy result is non-finite.');
  }
  return {
    generatorId: product.generatorId, generationId: product.generationId, groupId: product.groupId,
    service: 'HEATING' as const, endHour: request.endHour,
    requestedEnergy: request.requestedEnergyIncludingCarry,
    suppliedEnergy, remainingEnergy: wattHours(request.requestedEnergyIncludingCarry - suppliedEnergy),
    consumedEnergy, auxiliaryEnergy,
    compressorEnergy: wattHours(compressorPerMachine * rdim * hours(1)),
    cyclingEnergy: wattHours(cyclingPerMachine * rdim * hours(1)), sourceExchangeEnergy,
    fullLoadCop, fullLoadAbsorbedPower: watts(fullLoadAbsorbedPower), fullLoadSuppliedPower,
    availablePower, availableFraction, outsideLimits, loadingRatio, compressorRuntimeFraction,
    effectiveCop: suppliedEnergy > 0 ? suppliedEnergy / consumedEnergy : null,
    electricity: { endUse: 'HEATING' as const, sourceUse: 1 as const,
      carrier: 'ELECTRICITY' as const, sourceCarrier: 50 as const, energy: consumedEnergy },
  };
}
