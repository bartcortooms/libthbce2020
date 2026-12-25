/**
 * REQ-065 / REQ-082: the exterior-air ECS-mode performance matrix of §8.23.3.4.1,
 * shared by the double-service machine and the ECS-only thermodynamic water heater.
 * Only matrix preprocessing, interpolation and operating limits live here; each
 * machine keeps its own part-load and idle arithmetic.
 */
import { type Celsius, type Watts, watts } from '../../utils/units.js';
import type { MeasuredPerformanceStatus, PerformanceCellProvenance } from './air-water-heat-pump.js';

/** ✅ Annexe III §8.23.3.4.1.1 Figure 126: ECS air/water grid. */
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §8.23.3.4.1.1, Figure126 (A28214–28226): upstream outdoor-air columns
 * [-7,2,7,20,35] in °C, ordered by matrix coordinate rather than the separate data-entry priority.
 */
export const ECS_AIR_C: readonly number[] = [-7, 2, 7, 20, 35];
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §8.23.3.4.1.1, Figure126 (A28216–28226): downstream water rows
 * [5,15,25,35,45,55,65] in °C; these are matrix coordinates, not storage setpoints or priority codes.
 */
export const ECS_WATER_C: readonly number[] = [5, 15, 25, 35, 45, 55, 65];
/** ✅ Figure 126: pivot θamont = 7 °C, θaval = 45 °C at indices (5,3), zero-based (4,2). */
/**
 * @source 🔧 Engineering zero-based row index4 of the printed(5,3) ECS pivot in Arrêté du 4 août 2021, Annexe III
 * §8.23.3.4.1.2 (A28245), selecting θaval=45°C in Figure126. Unitless index, derived by subtracting1 from the printed row.
 */
export const ECS_PIVOT_ROW = 4;
/**
 * @source 🔧 Engineering zero-based column index2 of the printed(5,3) ECS pivot in Arrêté du 4 août 2021, Annexe III
 * §8.23.3.4.1.2 (A28245), selecting θamont=7°C in Figure126. Unitless index, derived by subtracting1 from the printed column.
 */
export const ECS_PIVOT_COLUMN = 2;

export interface AirWaterHeatPumpEcsProduct {
  readonly kind: 'AIR_OUTDOOR_WATER_ECS';
  readonly service: 'ECS';
  readonly airTemperaturesC: readonly Celsius[];
  readonly downstreamWaterTemperaturesC: readonly Celsius[];
  readonly cop: readonly (readonly number[])[];
  readonly absorbedPowerW: readonly (readonly Watts[])[];
  readonly performanceStatus: readonly (readonly MeasuredPerformanceStatus[])[];
  readonly limits: EcsOperatingLimits;
}
export type EcsOperatingLimits =
  | { readonly selector: 'NONE';
      /** With selector NONE, both limits are inactive. */
      readonly minimumOutdoorAirC?: Celsius; readonly maximumDownstreamWaterC?: Celsius }
  | { readonly selector: 'EITHER' | 'BOTH';
      readonly minimumOutdoorAirC: Celsius; readonly maximumDownstreamWaterC: Celsius };
export interface AirWaterHeatPumpEcsConventionalProduct extends Pick<AirWaterHeatPumpEcsProduct,
  'kind' | 'service' | 'limits'> {
  readonly performance: {
    readonly kind: 'SOURCE_DEFAULT_COP'; readonly absorbedPowerPivotW: Watts;
  } | {
    readonly kind: 'DECLARED_COP'; readonly declaredCopPivot: number;
    readonly absorbedPowerPivotW: Watts;
  };
}
/**
 * §8.23.3.1 / Figure126: one corresponding CERTIFIED/JUSTIFIED COP/Pabs pair
 * at outdoor7°C / mean generator-water45°C. Other cells use Tables179/180.
 * This is an explicit product declaration; a tapping-cycle COP alone does not establish the pair.
 */
export interface AirWaterHeatPumpEcsMeasuredPivotProduct extends Pick<AirWaterHeatPumpEcsProduct,
  'kind' | 'service' | 'limits'> {
  readonly performance: {
    readonly kind: 'MEASURED_PIVOT'; readonly status: MeasuredPerformanceStatus;
    readonly copPivot: number; readonly absorbedPowerPivotW: Watts;
  };
}
export type AirWaterHeatPumpEcsInput = AirWaterHeatPumpEcsProduct | AirWaterHeatPumpEcsConventionalProduct;
export interface PreparedAirWaterHeatPumpEcsProduct extends Omit<AirWaterHeatPumpEcsProduct, 'performanceStatus' | 'kind'> {
  readonly kind: AirWaterHeatPumpEcsProduct['kind'] | 'GROUND_SOURCE_WATER_ECS';
  readonly cellProvenance: readonly (readonly PerformanceCellProvenance[])[];
  readonly inputPerformanceKind: 'FULL_MEASURED' | 'SOURCE_DEFAULT_COP' | 'DECLARED_COP' | 'MEASURED_PIVOT';
}
export interface PreparedEcsMatrix {
  readonly cop: readonly (readonly number[])[];
  readonly absorbedPowerW: readonly (readonly Watts[])[];
  readonly usefulEcsCop: readonly (readonly number[])[];
  readonly cellProvenance: readonly (readonly PerformanceCellProvenance[])[];
  readonly inputPerformanceKind: PreparedAirWaterHeatPumpEcsProduct['inputPerformanceKind'];
  readonly limits: EcsOperatingLimits;
}

function finite(label: string, name: string, value: number | undefined, minimum: number, maximum = Infinity): void {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < minimum || value > maximum) {
    throw new Error(`${label} ${name} must be finite in [${minimum}, ${maximum}]; received ${value}.`);
  }
}

function axis(label: string, name: string, actual: readonly Celsius[], expected: readonly number[]): void {
  if (!Array.isArray(actual) || actual.length !== expected.length ||
      expected.some((value, i) => actual[i] !== value)) {
    throw new Error(`${label} ${name} must match complete ECS Figure 126 coordinates.`);
  }
}

function matrix(label: string, name: string, values: readonly (readonly unknown[])[]): void {
  if (!Array.isArray(values) || values.length !== ECS_WATER_C.length ||
      ECS_WATER_C.some((_, i) => !Array.isArray(values[i]) || values[i].length !== ECS_AIR_C.length ||
        ECS_AIR_C.some((__, j) => !Object.hasOwn(values[i], j)))) {
    throw new Error(`${label} ${name} requires all 35 measured ECS Figure 126 cells.`);
  }
}

/**
 * REQ-065 / REQ-082. ✅ Annexe III §8.23.3.1 and §8.23.3.4.1.2–.3: measured or
 * conventional ECS preprocessing. Both the shared machine (REQ-065) and ECS-only
 * generator (REQ-082) explicitly admit a measured pivot; their hourly laws stay separate.
 */
export function prepareAirWaterEcsMatrix(
  ecs: AirWaterHeatPumpEcsInput | AirWaterHeatPumpEcsMeasuredPivotProduct, label: string,
  options: { readonly admitMeasuredPivot: boolean },
): PreparedEcsMatrix {
  let cop: readonly (readonly number[])[];
  let absorbedPowerW: readonly (readonly Watts[])[];
  let usefulEcsCop: readonly (readonly number[])[];
  let cellProvenance: readonly (readonly PerformanceCellProvenance[])[];
  let inputPerformanceKind: PreparedEcsMatrix['inputPerformanceKind'];
  if ('performance' in ecs) {
    for (const key of ['airTemperaturesC', 'downstreamWaterTemperaturesC', 'cop',
      'absorbedPowerW', 'performanceStatus'] as const) {
      if (Object.hasOwn(ecs, key)) {
        throw new Error(`${label} conventional ECS performance conflicts with measured ${key}.`);
      }
    }
    const pivot = ecs.performance;
    const admitted = pivot && (pivot.kind === 'SOURCE_DEFAULT_COP' || pivot.kind === 'DECLARED_COP' ||
      (options.admitMeasuredPivot && pivot.kind === 'MEASURED_PIVOT'));
    if (!admitted) {
      throw new Error(options.admitMeasuredPivot
        ? `${label} ECS requires explicit measured (CERTIFIED/JUSTIFIED), source-default or declared COP pivot status.`
        : `${label} ECS requires explicit source-default or declared COP pivot status.`);
    }
    finite(label, 'ecs.performance.absorbedPowerPivotW', pivot.absorbedPowerPivotW, Number.MIN_VALUE);
    if (pivot.kind === 'DECLARED_COP') finite(label, 'ecs.performance.declaredCopPivot', pivot.declaredCopPivot, Number.MIN_VALUE);
    if (pivot.kind === 'MEASURED_PIVOT') {
      if (pivot.status !== 'CERTIFIED' && pivot.status !== 'JUSTIFIED') {
        throw new Error(`${label} ecs.performance.status must be CERTIFIED or JUSTIFIED for a measured pivot.`);
      }
      finite(label, 'ecs.performance.copPivot', pivot.copPivot, Number.MIN_VALUE);
    }
    // ✅ §8.23.3.1: certified pivot uncorrected, justified −10 %, declared −20 % capped
    // at Val_Util_Max = 2,7, default = 2,7 × 0,8 = 2,16 (§8.23.3.4.1, Tables179–180/Eqs1257–1258).
    const pivotCop = pivot.kind === 'SOURCE_DEFAULT_COP' ? 2.16
      : pivot.kind === 'DECLARED_COP' ? Math.min(.8 * pivot.declaredCopPivot, 2.7)
        : pivot.copPivot * (pivot.status === 'JUSTIFIED' ? 0.9 : 1);
    // ✅ Table 179 Cnnav_cop rows 5…65 °C (row 7 = 65 °C from J Eq1310, REQ-082) and Cnnam_cop columns.
    const copWater = [1.8, 1.6, 1.4, 1.2, 1, .8, .6];
    const copAir = [.50, .80, 1, 1.25, 1.50];
    // ✅ Table 180 Cnnav_Pabs / Cnnam_Pabs; the measured Pabs pivot is used « sans modification ».
    const powerWater = [1.40, 1.30, 1.20, 1.10, 1, .90, .80];
    const powerAir = [.86, .95, 1, 1.13, 1.28];
    usefulEcsCop = copWater.map(water => copAir.map(air => pivotCop * water * air));
    cop = usefulEcsCop;
    absorbedPowerW = powerWater.map(water => powerAir.map(air => watts(pivot.absorbedPowerPivotW * water * air)));
    const pivotProvenance: PerformanceCellProvenance = pivot.kind === 'SOURCE_DEFAULT_COP' ? 'SOURCE_DEFAULT_PIVOT'
      : pivot.kind === 'DECLARED_COP' ? 'DECLARED_PIVOT' : pivot.status;
    cellProvenance = ECS_WATER_C.map((_, i) => ECS_AIR_C.map((__, j) =>
      i === ECS_PIVOT_ROW && j === ECS_PIVOT_COLUMN ? pivotProvenance : 'SOURCE_DERIVED'));
    inputPerformanceKind = pivot.kind;
  } else {
    const measured = ecs;
    axis(label, 'ecs.airTemperaturesC', measured.airTemperaturesC, ECS_AIR_C);
    axis(label, 'ecs.downstreamWaterTemperaturesC', measured.downstreamWaterTemperaturesC, ECS_WATER_C);
    matrix(label, 'ecs.cop', measured.cop);
    matrix(label, 'ecs.absorbedPowerW', measured.absorbedPowerW);
    matrix(label, 'ecs.performanceStatus', measured.performanceStatus);
    cop = measured.cop;
    absorbedPowerW = measured.absorbedPowerW;
    usefulEcsCop = measured.cop.map((row, i) => row.map((raw, j) => {
      finite(label, `ecs.cop[${i}][${j}]`, raw, Number.MIN_VALUE);
      finite(label, `ecs.absorbedPowerW[${i}][${j}]`, measured.absorbedPowerW[i][j], Number.MIN_VALUE);
      const status = measured.performanceStatus[i][j];
      if (status !== 'CERTIFIED' && status !== 'JUSTIFIED') {
        throw new Error(`${label} ecs.performanceStatus[${i}][${j}] requires measured CERTIFIED or JUSTIFIED; sparse/declared/default ECS cells are unsupported.`);
      }
      return raw * (status === 'JUSTIFIED' ? 0.9 : 1); // ✅ §8.23.3.4.1.2 → Eq1239.
    }));
    cellProvenance = measured.performanceStatus;
    inputPerformanceKind = 'FULL_MEASURED';
  }
  const limits = ecs.limits;
  if (!limits || !['NONE', 'EITHER', 'BOTH'].includes(limits.selector)) {
    throw new Error(`${label} ECS operating-limit selector is required.`);
  }
  if (limits.selector !== 'NONE') {
    finite(label, 'ecs.limits.minimumOutdoorAirC', limits.minimumOutdoorAirC, -50, 100);
    finite(label, 'ecs.limits.maximumDownstreamWaterC', limits.maximumDownstreamWaterC, -50, 100);
  }
  return { cop, absorbedPowerW, usefulEcsCop, cellProvenance, inputPerformanceKind, limits };
}

function bracket(value: number, points: readonly number[]): readonly [number, number, number] {
  const last = points.length - 1;
  if (value <= points[0]) return [0, 0, 0];
  if (value >= points[last]) return [last, last, 0];
  for (let upper = 1; upper <= last; upper++) {
    if (value <= points[upper]) return [upper - 1, upper,
      (value - points[upper - 1]) / (points[upper] - points[upper - 1])];
  }
  throw new Error('Air/water ECS interpolation bracket is unreachable.');
}

/** ✅ §8.23.3.7.1 Eqs1284–1289: bilinear interpolation, held constant outside the grid. */
export function interpolateEcs(values: readonly (readonly number[])[], airC: number, waterC: number,
  upstreamC: readonly number[] = ECS_AIR_C): number {
  const [j0, j1, a] = bracket(airC, upstreamC);
  const [i0, i1, b] = bracket(waterC, ECS_WATER_C);
  return (1 - a) * (1 - b) * values[i0][j0] + a * (1 - b) * values[i0][j1] +
    (1 - a) * b * values[i1][j0] + a * b * values[i1][j1];
}

/** ✅ §8.23.3.7.3 heating/ECS algorithm: Lim_Theta 0 none, 1 either, 2 both. */
export function ecsOutsideLimits(limits: EcsOperatingLimits, outdoorAirC: number, downstreamWaterC: number): boolean {
  const belowAir = limits.selector !== 'NONE' && limits.minimumOutdoorAirC !== undefined &&
    outdoorAirC < limits.minimumOutdoorAirC;
  const aboveWater = limits.selector !== 'NONE' && limits.maximumDownstreamWaterC !== undefined &&
    downstreamWaterC > limits.maximumDownstreamWaterC;
  return limits.selector === 'EITHER' ? belowAir || aboveWater :
    limits.selector === 'BOTH' ? belowAir && aboveWater : false;
}
