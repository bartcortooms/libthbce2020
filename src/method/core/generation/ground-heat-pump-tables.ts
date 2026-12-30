/**
 * The tables of COP and absorbed power of a machine that takes its heat from the ground and gives it to water
 * (Annexe III §8.23.3.1, §8.23.3.3 and §8.23.3.4). Rows are temperatures of the water, columns those of the source.
 */
import { type Watts, watts } from '../../utils/units.js';
import type { HeatingMatrixSpec, MeasuredPerformanceStatus, PerformanceCellProvenance } from './heating-thermodynamic-matrix.js';
import type { GroundSourceDeclaration } from './ground-source.js';

/** Performance of one service. The same three forms serve heating and hot water. */
export type GroundHeatPumpPerformance =
  /** Nothing is known but the power: the COP at the reference point is 0.8 times the largest value the method accepts. */
  | { readonly kind: 'SOURCE_DEFAULT_COP'; readonly absorbedPowerPivotW: number }
  /** The maker states a COP without a test: 0.8 of it counts, up to that largest value. */
  | { readonly kind: 'DECLARED_COP'; readonly declaredCopPivot: number; readonly absorbedPowerPivotW: number }
  | MeasuredGroundPerformance;

/**
 * Tested values, for the whole table or for the first rows and columns in the order of the method. The library
 * completes the rest. Rows and columns are written from cold to warm.
 */
export interface MeasuredGroundPerformance {
  readonly kind: 'MEASURED';
  readonly waterTemperaturesC: readonly number[];
  readonly sourceTemperaturesC: readonly number[];
  readonly cop: readonly (readonly number[])[];
  readonly absorbedPowerW: readonly (readonly number[])[];
  readonly performanceStatus: readonly (readonly MeasuredPerformanceStatus[])[];
}

/** One printed table. A ratio is that to the cell of its parent, which is completed before it. */
export interface GroundTable extends HeatingMatrixSpec {
  /** Rows and columns in the order in which they are entered, the pivot first. */
  readonly rowOrder: readonly number[];
  readonly columnOrder: readonly number[];
}
export interface GroundTables {
  readonly cop: readonly (readonly number[])[];
  readonly usefulCop: readonly (readonly number[])[];
  readonly absorbedPowerW: readonly (readonly Watts[])[];
  readonly cellProvenance: readonly (readonly PerformanceCellProvenance[])[];
}

/** @internal The rows of sheets 8.23 and 16.6 have the same factors. */
export const HEATING_WATER = {
  downstreamC: [23.5, 32.5, 42.5, 51, 60], rowOrder: [32.5, 42.5, 51, 23.5, 60], pivotRow: 1,
  // ✅ Tables 163/164 and 172/173: 51 °C is a share of 42.5 °C, and 60 °C a share of 51 °C.
  copDownstream: [1.1, 1, 0.8, 0.8 * 0.8, 0.8 * 0.8 * 0.8],
  powerDownstream: [1.09, 1, 0.9, 0.9 * 0.915, 0.9 * 0.915 * 0.91]
} as const;
/** @internal */
export const HOT_WATER = {
  downstreamC: [5, 15, 25, 35, 45, 55, 65], rowOrder: [45, 35, 25, 55, 15, 65, 5], pivotRow: 4,
  copDownstream: [1.8, 1.6, 1.4, 1.2, 1, 0.8, 0.6], powerDownstream: [1.4, 1.3, 1.2, 1.1, 1, 0.9, 0.8]
} as const;
const WATER_CIRCUIT = {
  upstreamC: [-6.5, -1.5, 3.5, 8.5, 13.5], columnOrder: [-1.5, 3.5, 8.5, -6.5, 13.5], pivotColumn: 1,
  copUpstream: [0.9, 1, 1.1, 1.2, 1.3], powerUpstream: [0.95, 1, 1.05, 1.1, 1.15]
} as const;
/** 🔧 AMB-136: the pivot is at 4 °C and the second column at 1.5 °C, although two sentences and one index say otherwise. */
const REFRIGERANT_IN_SOIL = {
  upstreamC: [-4, 1.5, 4, 6.5], columnOrder: [4, 1.5, -4, 6.5], pivotColumn: 2,
  copUpstream: [0.8, 0.95, 1, 1.07], powerUpstream: [1, 1, 1, 1]
} as const;

type Rows = typeof HEATING_WATER | typeof HOT_WATER;
/** The columns of a printed table: the temperatures of the source, with the ratios to the column of the pivot. */
interface Columns {
  readonly upstreamC: readonly number[];
  readonly columnOrder: readonly number[];
  readonly pivotColumn: number;
  readonly copUpstream: readonly number[];
  readonly powerUpstream: readonly number[];
}

/** @internal */
export function table(label: string, figure: string, copTable: string, valUtilMax: number, rows: Rows, columns: Columns): GroundTable {
  return Object.freeze({
    mode: 'HEATING', label, figure, copTable, valUtilMax, defaultPivotCop: 0.8 * valUtilMax,
    upstreamC: columns.upstreamC, downstreamC: rows.downstreamC, upstreamAxisKey: 'sourceTemperaturesC', downstreamAxisKey: 'waterTemperaturesC',
    pivotRow: rows.pivotRow, pivotColumn: columns.pivotColumn, rowOrder: rows.rowOrder, columnOrder: columns.columnOrder,
    defaults: Object.freeze({ copDownstream: rows.copDownstream, copUpstream: columns.copUpstream,
      powerDownstream: rows.powerDownstream, powerUpstream: columns.powerUpstream })
  });
}

export const GROUND_TABLES: Readonly<Record<GroundSourceDeclaration['kind'], { readonly heating: GroundTable; readonly ecs: GroundTable }>> = Object.freeze({
  WATER_CIRCUIT_IN_GROUND: Object.freeze({
    // ✅ Pp. 772–773: Figure 121, Tables 162–164.
    heating: table('Ground water-circuit heat pump, heating', 'Figure 121', 'Table 163', 3.7, HEATING_WATER, WATER_CIRCUIT),
    // ✅ Pp. 792–793: Figure 131, Tables 192–194.
    ecs: table('Ground water-circuit heat pump, hot water', 'Figure 131', 'Table 193', 3.7, HOT_WATER, WATER_CIRCUIT)
  }),
  REFRIGERANT_PIPES_IN_GROUND: Object.freeze({
    // ✅ Pp. 778–779.
    heating: table('Refrigerant-in-ground heat pump, heating', 'Figure 124', 'Table 172', 3.8, HEATING_WATER, REFRIGERANT_IN_SOIL),
    // ✅ Pp. 790–791.
    ecs: table('Refrigerant-in-ground heat pump, hot water', 'Figure 130', 'Table 190', 3.0, HOT_WATER, REFRIGERANT_IN_SOIL)
  })
});

/** Keeps the address of the refused field, below `performance`. */
export class GroundPerformanceInputError extends Error {
  constructor(readonly field: string, message: string) {
    super(`performance${field === '' ? '' : '.'}${field}: ${message}`);
    this.name = 'GroundPerformanceInputError';
  }
}
function requireField(ok: boolean, field: string, message: string): asserts ok {
  if (!ok) throw new GroundPerformanceInputError(field, message);
}
const positive = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0;

const FIELDS: Readonly<Record<GroundHeatPumpPerformance['kind'], readonly string[]>> = {
  SOURCE_DEFAULT_COP: ['kind', 'absorbedPowerPivotW'],
  DECLARED_COP: ['kind', 'declaredCopPivot', 'absorbedPowerPivotW'],
  MEASURED: ['kind', 'waterTemperaturesC', 'sourceTemperaturesC', 'cop', 'absorbedPowerW', 'performanceStatus']
};

/** The entered rows or columns as places in the table. They must be the first ones in the order of the method (p. 757). */
function places(values: unknown, axis: readonly number[], order: readonly number[], field: string): readonly number[] {
  requireField(Array.isArray(values) && values.length > 0 && values.length <= axis.length, field, 'enter at least the reference temperature.');
  const wanted = axis.filter(value => order.slice(0, values.length).includes(value));
  requireField(wanted.every((value, i) => value === values[i]), field, `with ${values.length} of them the method asks for ${wanted.join(', ')} °C, from cold to warm.`);
  return wanted.map(value => axis.indexOf(value));
}

interface Cells {
  readonly cop: (number | undefined)[][];
  readonly power: (number | undefined)[][];
  readonly provenance: PerformanceCellProvenance[][];
}
const grid = <T>(spec: GroundTable, value: T): T[][] => spec.downstreamC.map(() => spec.upstreamC.map(() => value));

/** ✅ Eq. 1238, p. 763: a certified COP counts in full and a justified one for 0.9. The power counts as measured. */
function enterMeasured(spec: GroundTable, performance: MeasuredGroundPerformance, cells: Cells): void {
  const rows = places(performance.waterTemperaturesC, spec.downstreamC, spec.rowOrder, 'waterTemperaturesC');
  const columns = places(performance.sourceTemperaturesC, spec.upstreamC, spec.columnOrder, 'sourceTemperaturesC');
  for (const field of ['cop', 'absorbedPowerW', 'performanceStatus'] as const) {
    const values: unknown = performance[field];
    requireField(Array.isArray(values) && values.length === rows.length &&
      values.every(row => Array.isArray(row) && row.length === columns.length), field, `enter ${rows.length} rows of ${columns.length} values.`);
  }
  rows.forEach((row, i) => columns.forEach((column, j) => {
    const cop = performance.cop[i]![j], power = performance.absorbedPowerW[i]![j], status = performance.performanceStatus[i]![j];
    requireField(positive(cop), `cop[${i}][${j}]`, 'enter a measured COP above 0.');
    requireField(positive(power), `absorbedPowerW[${i}][${j}]`, 'enter a measured power in W above 0.');
    requireField(status === 'CERTIFIED' || status === 'JUSTIFIED', `performanceStatus[${i}][${j}]`, 'choose CERTIFIED or JUSTIFIED.');
    cells.cop[row]![column] = cop * (status === 'JUSTIFIED' ? 0.9 : 1);
    cells.power[row]![column] = power;
    cells.provenance[row]![column] = status;
  }));
}

/** ✅ Eq. 1238 and pp. 750 and 763: a declared COP counts for 0.8, up to `Val_util_max`. Without one, 0.8 × `Val_util_max` counts. */
function enterPivot(spec: GroundTable, performance: Exclude<GroundHeatPumpPerformance, MeasuredGroundPerformance>, cells: Cells): void {
  requireField(positive(performance.absorbedPowerPivotW), 'absorbedPowerPivotW', 'enter the power absorbed at the reference point in W.');
  const declared = performance.kind === 'DECLARED_COP';
  requireField(!declared || positive(performance.declaredCopPivot), 'declaredCopPivot', 'enter the declared COP at the reference point.');
  const { pivotRow, pivotColumn } = spec;
  cells.cop[pivotRow]![pivotColumn] = declared ? Math.min(0.8 * performance.declaredCopPivot, spec.valUtilMax) : spec.defaultPivotCop;
  cells.power[pivotRow]![pivotColumn] = performance.absorbedPowerPivotW;
  cells.provenance[pivotRow]![pivotColumn] = declared ? 'DECLARED_PIVOT' : 'SOURCE_DEFAULT_PIVOT';
}

/** The row from which an empty row is completed. In heating, 51 °C follows 42.5 °C and 60 °C follows 51 °C. */
function parentRow(spec: GroundTable, row: number): number {
  return spec.downstreamC.length === HEATING_WATER.downstreamC.length && row > spec.pivotRow ? row - 1 : spec.pivotRow;
}

/** ✅ Eqs. 1247–1248, 1253–1254, 1256, 1261 and 1262: first the empty cells of the pivot column, then those of each row. */
function complete(spec: GroundTable, values: (number | undefined)[][], down: readonly number[], up: readonly number[]): number[][] {
  const byDistance = spec.downstreamC.map((_, row) => row).sort((a, b) => Math.abs(a - spec.pivotRow) - Math.abs(b - spec.pivotRow));
  for (const row of byDistance) {
    const parent = parentRow(spec, row);
    values[row]![spec.pivotColumn] ??= values[parent]![spec.pivotColumn]! * down[row]! / down[parent]!;
  }
  return values.map(row => row.map((value, column) => value ?? row[spec.pivotColumn]! * up[column]!));
}

/** Complete the table of one service from what was entered. Refuses with the address of the field. */
export function prepareGroundTables(spec: GroundTable, performance: GroundHeatPumpPerformance): GroundTables {
  requireField(performance !== null && typeof performance === 'object' && Object.hasOwn(FIELDS, performance.kind), 'kind',
    'choose SOURCE_DEFAULT_COP, DECLARED_COP or MEASURED.');
  for (const key of Object.keys(performance)) requireField(FIELDS[performance.kind].includes(key), key, 'unknown field for this kind of performance.');
  const cells: Cells = { cop: grid(spec, undefined), power: grid(spec, undefined), provenance: grid(spec, 'SOURCE_DERIVED') };
  if (performance.kind === 'MEASURED') enterMeasured(spec, performance, cells);
  else enterPivot(spec, performance, cells);
  const { copDownstream, copUpstream, powerDownstream, powerUpstream } = spec.defaults;
  const usefulCop = complete(spec, cells.cop, copDownstream, copUpstream);
  const absorbedPowerW = complete(spec, cells.power, powerDownstream, powerUpstream).map(row => row.map(value => watts(value)));
  return { cop: usefulCop, usefulCop, absorbedPowerW, cellProvenance: cells.provenance };
}
