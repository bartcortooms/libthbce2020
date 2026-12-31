/**
 * REQ-065 / REQ-082: the exterior-air ECS-mode performance matrix of §8.23.3.4.1,
 * shared by the double-service machine and the ECS-only thermodynamic water heater.
 * Only matrix preprocessing, interpolation and operating limits live here; each
 * machine keeps its own part-load and idle arithmetic.
 */
import { type Celsius, type Watts, watts } from '../../utils/units.js';
import { completeMeasuredCop, type MatrixSpecBase } from './heating-thermodynamic-matrix.js';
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
/** ✅ Annexe III Figure 127 (p. 784): temperatures of the extracted air, °C. The water has the same rows as Figure 126. */
export const ECS_EXTRACTED_AIR_C: readonly number[] = [5, 10, 15, 20, 25, 30];
/** ✅ Pivot of Figure 127: extracted air at 20 °C and water at 45 °C. Zero-based column. */
export const ECS_EXTRACTED_AIR_PIVOT_COLUMN = 3;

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
 * at outdoor7°C / mean generator-water45°C. Other cells use Tables178/179.
 * This is an explicit product declaration; a tapping-cycle COP alone does not establish the pair.
 */
export interface AirWaterHeatPumpEcsMeasuredPivotProduct extends Pick<AirWaterHeatPumpEcsProduct,
  'kind' | 'service' | 'limits'> {
  readonly performance: {
    readonly kind: 'MEASURED_PIVOT'; readonly status: MeasuredPerformanceStatus;
    readonly copPivot: number; readonly absorbedPowerPivotW: Watts;
  };
}
/**
 * §8.23.3.4.1.1, Tableau 177 (p. 782): several measured points, in the order in which the table lets them be entered: water at
 * 45, 35, 25, 55, 15, 65 and 5 °C and air at 7, 2, 20, −7 and 35 °C. The rest follows from Tableaux 178 and 179.
 */
export interface AirWaterHeatPumpEcsMeasuredCellsProduct extends Pick<AirWaterHeatPumpEcsProduct,
  'kind' | 'service' | 'limits'> {
  readonly performance: {
    readonly kind: 'MEASURED_CELLS';
    /** Both lists rise. */
    readonly airTemperaturesC: readonly Celsius[];
    readonly downstreamWaterTemperaturesC: readonly Celsius[];
    /** Rows are water, columns outdoor air. */
    readonly cop: readonly (readonly number[])[];
    readonly absorbedPowerW: readonly (readonly Watts[])[];
    readonly performanceStatus: readonly (readonly MeasuredPerformanceStatus[])[];
  };
}
export type AirWaterHeatPumpEcsInput = AirWaterHeatPumpEcsProduct | AirWaterHeatPumpEcsConventionalProduct;
/**
 * A machine that takes its heat from the extracted ventilation air (Annexe III Fig. 127, p. 784). The pivot is measured with
 * extracted air at 20 °C and water at 45 °C.
 */
export interface ExtractedAirWaterEcsProduct {
  readonly kind: 'AIR_EXTRACT_WATER_ECS';
  readonly service: 'ECS';
  /** `minimumOutdoorAirC` applies to the source, which is the extracted air here (`Theta_min_am`, p. 814). */
  readonly limits: EcsOperatingLimits;
  /** One pair at the pivot, or several measured points in the order of Figure 127: water as in Figure 126 and air at 20, 15, 25, 10, 30 and 5 °C. */
  readonly performance: EcsPivot | AirWaterHeatPumpEcsMeasuredCellsProduct['performance'];
}
type EcsPivot = AirWaterHeatPumpEcsConventionalProduct['performance'] | AirWaterHeatPumpEcsMeasuredPivotProduct['performance'];

/** ✅ Rows 5…65 °C of the water, the same for outdoor and extracted air (Tables 178–179 and 181–182). */
const COP_BY_WATER: readonly number[] = [1.8, 1.6, 1.4, 1.2, 1, .8, .6];
const POWER_BY_WATER: readonly number[] = [1.40, 1.30, 1.20, 1.10, 1, .90, .80];

/** What turns one measured pair into a whole table. Only the columns of the source differ between the two sorts of air. */
interface PivotTable {
  readonly pivotColumn: number;
  /** Val_Util_Max, the highest COP that a declared value may give, and 0.8 times it for a machine without any value. */
  readonly maximumCop: number;
  readonly defaultCop: number;
  readonly copBySource: readonly number[];
  readonly powerBySource: readonly number[];
}
/** ✅ §8.23.3.4.1, Tables 178 and 179. */
const OUTDOOR_AIR_TABLE: PivotTable = { pivotColumn: ECS_PIVOT_COLUMN, maximumCop: 2.7, defaultCop: 2.16,
  copBySource: [.50, .80, 1, 1.25, 1.50], powerBySource: [.86, .95, 1, 1.13, 1.28] };
/** ✅ Figure 126 and Tableau 177 (p. 782): the rows and columns that may be entered, by their number. */
const OUTDOOR_AIR_CELLS = (label: string): MatrixSpecBase => ({ label, figure: 'Figure 126',
  downstreamAxisKey: 'downstreamWaterTemperaturesC', upstreamAxisKey: 'airTemperaturesC', downstreamC: ECS_WATER_C, upstreamC: ECS_AIR_C,
  pivotRow: ECS_PIVOT_ROW, pivotColumn: ECS_PIVOT_COLUMN, valUtilMax: OUTDOOR_AIR_TABLE.maximumCop,
  selections: { downstream: [[4], [3, 4], [2, 3, 4], [2, 3, 4, 5], [1, 2, 3, 4, 5], [1, 2, 3, 4, 5, 6], [0, 1, 2, 3, 4, 5, 6]],
    upstream: [[2], [1, 2], [1, 2, 3], [0, 1, 2, 3], [0, 1, 2, 3, 4]] } });
/** ✅ §8.23.3.4.1, Tables 180 to 182 (p. 785). */
const EXTRACTED_AIR_TABLE: PivotTable = { pivotColumn: ECS_EXTRACTED_AIR_PIVOT_COLUMN, maximumCop: 3.2, defaultCop: 2.56,
  copBySource: [.7, .8, .9, 1, 1.1, 1.2], powerBySource: [.85, .90, .95, 1, 1.05, 1.10] };
/** ✅ Figure 127 (p. 784): the rows and columns that may be entered, by their number. */
const EXTRACTED_AIR_CELLS = (label: string): MatrixSpecBase => ({ ...OUTDOOR_AIR_CELLS(label), figure: 'Figure 127', upstreamC: ECS_EXTRACTED_AIR_C,
  pivotColumn: ECS_EXTRACTED_AIR_PIVOT_COLUMN, valUtilMax: EXTRACTED_AIR_TABLE.maximumCop,
  selections: { downstream: OUTDOOR_AIR_CELLS(label).selections!.downstream, upstream: [[3], [2, 3], [2, 3, 4], [1, 2, 3, 4], [1, 2, 3, 4, 5], [0, 1, 2, 3, 4, 5]] } });
export interface PreparedAirWaterHeatPumpEcsProduct extends Omit<AirWaterHeatPumpEcsProduct, 'performanceStatus' | 'kind'> {
  readonly kind: AirWaterHeatPumpEcsProduct['kind'] | 'GROUND_SOURCE_WATER_ECS' | 'EXTRACTED_AIR_WATER_ECS';
  readonly cellProvenance: readonly (readonly PerformanceCellProvenance[])[];
  readonly inputPerformanceKind: 'FULL_MEASURED' | 'SOURCE_DEFAULT_COP' | 'DECLARED_COP' | 'MEASURED_PIVOT' | 'MEASURED_CELLS';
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

/** The whole table from one pair of COP and power at the pivot. */
function tableOfPivot(pivot: EcsPivot, table: PivotTable, label: string, admitMeasuredPivot: boolean): Omit<PreparedEcsMatrix, 'limits'> {
  const admitted = pivot && (pivot.kind === 'SOURCE_DEFAULT_COP' || pivot.kind === 'DECLARED_COP' ||
    (admitMeasuredPivot && pivot.kind === 'MEASURED_PIVOT'));
  if (!admitted) {
    throw new Error(admitMeasuredPivot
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
  // ✅ §8.23.3.1: a certified pivot stays as it is, a justified one loses 10 %. A declared one loses 20 % and is at most
  // Val_Util_Max, and without a value it is 80 % of that (§8.23.3.4.1, Eqs. 1256–1257).
  const pivotCop = pivot.kind === 'SOURCE_DEFAULT_COP' ? table.defaultCop
    : pivot.kind === 'DECLARED_COP' ? Math.min(.8 * pivot.declaredCopPivot, table.maximumCop)
      : pivot.copPivot * (pivot.status === 'JUSTIFIED' ? 0.9 : 1);
  const usefulEcsCop = COP_BY_WATER.map(water => table.copBySource.map(air => pivotCop * water * air));
  // The measured power at the pivot is used « sans modification ».
  const absorbedPowerW = POWER_BY_WATER.map(water => table.powerBySource.map(air => watts(pivot.absorbedPowerPivotW * water * air)));
  const pivotProvenance: PerformanceCellProvenance = pivot.kind === 'SOURCE_DEFAULT_COP' ? 'SOURCE_DEFAULT_PIVOT'
    : pivot.kind === 'DECLARED_COP' ? 'DECLARED_PIVOT' : pivot.status;
  const cellProvenance = COP_BY_WATER.map((_, i) => table.copBySource.map((__, j) =>
    i === ECS_PIVOT_ROW && j === table.pivotColumn ? pivotProvenance : 'SOURCE_DERIVED' as const));
  return { cop: usefulEcsCop, usefulEcsCop, absorbedPowerW, cellProvenance, inputPerformanceKind: pivot.kind };
}

function requireLimits(limits: EcsOperatingLimits, label: string): EcsOperatingLimits {
  if (!limits || !['NONE', 'EITHER', 'BOTH'].includes(limits.selector)) {
    throw new Error(`${label} ECS operating-limit selector is required.`);
  }
  if (limits.selector !== 'NONE') {
    finite(label, 'ecs.limits.minimumOutdoorAirC', limits.minimumOutdoorAirC, -50, 100);
    finite(label, 'ecs.limits.maximumDownstreamWaterC', limits.maximumDownstreamWaterC, -50, 100);
  }
  return limits;
}

function refuseSecondTable(ecs: object, label: string): void {
  for (const key of ['airTemperaturesC', 'downstreamWaterTemperaturesC', 'cop', 'absorbedPowerW', 'performanceStatus']) {
    if (Object.hasOwn(ecs, key)) throw new Error(`${label} ECS performance conflicts with measured ${key} beside it.`);
  }
}

/** The whole table from its measured part. A justified COP counts for 90 %, and a measured value stays. */
function tableOfCells(performance: AirWaterHeatPumpEcsMeasuredCellsProduct['performance'], spec: MatrixSpecBase, table: PivotTable): Omit<PreparedEcsMatrix, 'limits'> {
  const { usefulCop, absorbedPowerW, cellProvenance } = completeMeasuredCop(spec, performance, {
    copDownstream: COP_BY_WATER, copUpstream: table.copBySource, powerDownstream: POWER_BY_WATER, powerUpstream: table.powerBySource });
  return { cop: usefulCop, usefulEcsCop: usefulCop, absorbedPowerW, cellProvenance, inputPerformanceKind: 'MEASURED_CELLS' };
}

/** AMB-171. The table of a machine on extracted air, from one pair or from several measured points (Tables 180 to 182, p. 785). */
export function prepareExtractedAirEcsMatrix(ecs: ExtractedAirWaterEcsProduct, label: string): PreparedEcsMatrix {
  if (ecs.performance?.kind === 'MEASURED_CELLS') return { ...tableOfCells(ecs.performance, EXTRACTED_AIR_CELLS(`${label} ecs`), EXTRACTED_AIR_TABLE), limits: requireLimits(ecs.limits, label) };
  return { ...tableOfPivot(ecs.performance, EXTRACTED_AIR_TABLE, label, true), limits: requireLimits(ecs.limits, label) };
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
    refuseSecondTable(ecs, label);
    ({ cop, absorbedPowerW, usefulEcsCop, cellProvenance, inputPerformanceKind } =
      tableOfPivot(ecs.performance, OUTDOOR_AIR_TABLE, label, options.admitMeasuredPivot));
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
      return raw * (status === 'JUSTIFIED' ? 0.9 : 1); // ✅ §8.23.3.4.1.2 → Eq1238.
    }));
    cellProvenance = measured.performanceStatus;
    inputPerformanceKind = 'FULL_MEASURED';
  }
  const limits = requireLimits(ecs.limits, label);
  return { cop, absorbedPowerW, usefulEcsCop, cellProvenance, inputPerformanceKind, limits };
}

/**
 * ✅ §8.23.3.4.1.2–.3 (pp. 782–783): a justified COP counts for 90 %. Eq. 1256 completes the column of 7 °C from the pivot, and
 * Eq. 1257 each row from its own value in that column. A measured value stays.
 */
export function completeAirWaterEcsMatrix(ecs: AirWaterHeatPumpEcsMeasuredCellsProduct, label: string): PreparedEcsMatrix {
  refuseSecondTable(ecs, label);
  return { ...tableOfCells(ecs.performance, OUTDOOR_AIR_CELLS(`${label} ecs`), OUTDOOR_AIR_TABLE), limits: requireLimits(ecs.limits, label) };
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

/** ✅ §8.23.3.7.1 Eqs1283–1288: bilinear interpolation, held constant outside the grid. */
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
