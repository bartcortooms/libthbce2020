/**
 * REQ-063 / REQ-083 / REQ-088: the mode-aware (heating or cooling) performance matrix and
 * the general part-load hour of an electric compression thermodynamic generator (Annexe III
 * §8.23.3.1, §8.23.3.3, §8.23.3.5, §8.23.3.6, §8.23.3.7), parameterised by technology and
 * mode. Each technology supplies only its printed axes, pivot indices, Val_Util_Max and Cnn
 * coefficients; the status corrections, defaults chaining, interpolation, limits and the
 * Eqs1295–1334 hour are shared. The air/water heating kernel (REQ-063), the air/air heating
 * kernel (REQ-083) and the air/air cooling and reversible kernel (REQ-088) delegate here.
 *
 * Mode-specific parts (REQ-088):
 * - the nominal-power class of the default ratios exists only in heating (Tables 151/154
 *   « inférieure à 100 kW »); the cooling Tables 199/200 carry no class;
 * - the source-default Taux is per mode: « En mode chauffage ou ECS : Taux = 0,02 »,
 *   « En mode refroidissement : Taux = 0,01 » (A 29511–29514); a reversible machine takes one
 *   Waux,0 on the heating pivot with the heating default (A 29516–29518), so the caller elects
 *   the mode whose pivot and default apply;
 * - the §8.23.3.7.3 limits: heating Theta_min_am / Theta_max_av, cooling Theta_max_am /
 *   Theta_min_av, each comparing the printed θamont(h) / θaval(h) operands (AMB-059);
 * - the zero-load Waux,0 share is an explicit caller input: §8.23.3.7.6 books it by season
 *   type and category through generation management; this module never decides a season.
 */
import { type Celsius, type Watts, celsius, hours, watts } from '../../utils/units.js';

/**
 * ✅ Annexe III §8.23.3.6.2, Table 216 (minutes), « Mode chauffage et/ou refroidissement » rows
 * keyed on Typo_emetteur_ch / Typo_emetteur_fr (A 27003).
 */
export const HEATING_EMITTER_DFOU0_MIN: Readonly<Record<1 | 2 | 3 | 4, number>> = { 1: 32, 2: 19, 3: 6, 4: 2 };
/** ✅ Annexe III §8.23.3.6.2: « Deq est conventionnellement fixée à 0,5 minutes ». */
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §8.23.3.6.2 (A29524): Deq is conventionally0.5 minutes.
 * Fixed cycling-irreversibility duration for the general heating/cooling part-load route.
 */
export const HEATING_DEQ_MIN = 0.5;

/** ✅ Annexe III §8.23.3.6.1: heating Taux source default (elected by status SOURCE_DEFAULT). */
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §8.23.3.6.1 (A29511–29512): Taux=0.02 for heating/ECS under Statut_taux2.
 * Dimensionless source-default ratio selected only by explicit SOURCE_DEFAULT, not a missing-input fallback.
 */
export const HEATING_DEFAULT_IDLE_RATIO = 0.02;
/**
 * ✅ Annexe III §8.23.3.6.1 (A 29513–29514, J Eq1333): « En mode refroidissement : Taux = 0,01 », the
 * mono-service cooling Taux source default (elected by status SOURCE_DEFAULT). A reversible
 * machine does not use it: its default « est celle du mode chauffage » (A 29518).
 */
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §8.23.3.6.1 (A29513–29518): cooling Taux=0.01, dimensionless,
 * for elected mono-service cooling defaults. Reversible/double/triple-service Waux0 uses the heating pivot/default instead.
 */
export const COOLING_DEFAULT_IDLE_RATIO = 0.01;
/** ✅ Annexe III §8.23.3.6.3 Eq1280: LRcontmin source default (elected by status SOURCE_DEFAULT). */
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §8.23.3.6.3, Eq1280 (A29567): LRcontmin=0.4 for Statut_Fonctionnement_Continu2.
 * Dimensionless minimum continuous load ratio, elected by explicit SOURCE_DEFAULT; the shared route applies it per heating/cooling mode.
 */
export const HEATING_DEFAULT_LRCONTMIN = 0.4;
/** ✅ Annexe III §8.23.3.6.3 Eq1281: CcP source default (elected by status SOURCE_DEFAULT). */
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §8.23.3.6.3, Eq1281 (A29568): CcP_LRcontmin=1 for Statut_Fonctionnement_Continu2.
 * Dimensionless COP/EER ratio at minimum versus full load, elected by explicit SOURCE_DEFAULT; applied per mode.
 */
export const HEATING_DEFAULT_CCP = 1;

/** The generator mode of one matrix: COP in heating, EER in cooling (§8.23.3.1). */
export type ThermodynamicMode = 'HEATING' | 'COOLING';

/** Source-default Taux per elected pivot mode (§8.23.3.6.1). */
/**
 * @source 🔧 Engineering lookup by elected HEATING/COOLING pivot mode of Annexe III §8.23.3.6.1 Taux defaults.
 * Values are dimensionless; the English keys are API labels. The caller retains shared-machine pivot ownership and selects the mode.
 */
const DEFAULT_IDLE_RATIO: Readonly<Record<ThermodynamicMode, number>> = {
  /**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §8.23.3.6.1 (A29511–29512): heating/ECS source-default Taux=0.02, dimensionless.
 * This map member refers to HEATING_DEFAULT_IDLE_RATIO; selection remains explicit.
 */
  HEATING: HEATING_DEFAULT_IDLE_RATIO, /**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §8.23.3.6.1 (A29513–29514): mono-service cooling source-default Taux=0.01, dimensionless.
 * This map member refers to COOLING_DEFAULT_IDLE_RATIO; shared/reversible machines retain the heating default.
 */
  COOLING: COOLING_DEFAULT_IDLE_RATIO };

export type MeasuredPerformanceStatus = 'CERTIFIED' | 'JUSTIFIED';
export type PerformanceCellProvenance = MeasuredPerformanceStatus |
  'SOURCE_DEFAULT_PIVOT' | 'DECLARED_PIVOT' | 'SOURCE_DERIVED';
export type IdleRatioInput =
  | { readonly status: 'CERTIFIED' | 'JUSTIFIED'; readonly ratio: number }
  | { readonly status: 'SOURCE_DEFAULT' };
/** The share of the cooling mode of a machine that also heats (AMB-318). `THAT_OF_THE_MACHINE`: it has one entered share for all its modes, that of its heating (AMB-560). */
export type CoolingIdleRatioInput = IdleRatioInput | { readonly status: 'THAT_OF_THE_MACHINE' };
export type CompressorControl =
  | { readonly kind: 'ON_OFF'; readonly emitterTypology: 1 | 2 | 3 | 4 }
  | { readonly kind: 'VARIABLE'; readonly emitterTypology: 1 | 2 | 3 | 4;
      readonly continuous: { readonly status: 'CERTIFIED' | 'JUSTIFIED'; readonly minimumLoadingRatio: number;
        readonly copRatioAtMinimum: number } | { readonly status: 'SOURCE_DEFAULT' } };

/** Axes, pivot and cap shared by every printed matrix, whatever the mode. */
export interface MatrixSpecBase {
  readonly label: string;
  readonly figure: string;
  readonly upstreamC: readonly number[];
  readonly downstreamC: readonly number[];
  /** Measured-product axis property names, validated against the printed axes. */
  readonly upstreamAxisKey: string;
  readonly downstreamAxisKey: string;
  /** Zero-based pivot indices. */
  readonly pivotRow: number;
  readonly pivotColumn: number;
  readonly valUtilMax: number;
  /** The rows and columns to measure for each count of temperatures, where the machine takes a part of the table. */
  readonly selections?: { readonly downstream: readonly (readonly number[])[]; readonly upstream: readonly (readonly number[])[] };
  /** The one column that is completed from another than that of the pivot: -15 °C from -7 °C in heating. */
  readonly chained?: { readonly column: number; readonly from: number };
}

/**
 * One technology's printed heating matrix. Rows are downstream (aval) temperatures,
 * columns upstream (amont) temperatures, as in Figures 117 and 118. Default
 * coefficients are the below-100 kW class of the technology's COP table, already
 * chained to the pivot row/column; the product `pivot × downstream[i] × upstream[j]`
 * is Eqs1241–1242 (J Eqs1295–1296): the pivot column is filled from the downstream
 * ratios first, then every row from the upstream ratios.
 */
export interface HeatingMatrixSpec extends MatrixSpecBase {
  readonly mode: 'HEATING';
  /** Printed COP default table, named in the 100 kW class refusal. */
  readonly copTable: string;
  /** ✅ Eq1238 « 0,8 × Val_util_max », printed value. */
  readonly defaultPivotCop: number;
  readonly defaults: {
    readonly copDownstream: readonly number[];
    readonly copUpstream: readonly number[];
    readonly powerDownstream: readonly number[];
    readonly powerUpstream: readonly number[];
  };
}

/** Our own hypothesis, for a comparison only: the share of Tables 151 and 154 for machines of 100 kW and more at −7 °C also holds for smaller ones (AMB-720). */
export type SmallHeatPumpInFrost = 'OWN_HYPOTHESIS:SMALL_HEAT_PUMP_IN_FROST';
/** @source ✅ Tables 151 and 154, the class above 100 kW: Cnnam_COP(−7, 7) = 0.60 and Cnnam_COP(−15, −7) = 0.80. The other numbers of both classes are equal. */
export const matrixInFrost = (spec: HeatingMatrixSpec): HeatingMatrixSpec => {
  const [, , cool, pivot, mild] = spec.defaults.copUpstream;
  return Object.freeze({ ...spec, defaults: Object.freeze({ ...spec.defaults, copUpstream: Object.freeze([.60 * .80, .60, cool, pivot, mild]) }) });
};

/**
 * One technology's printed cooling matrix (§8.23.3.5): rows downstream (aval), columns
 * upstream (amont). The EER and Pabs default ratios carry no nominal-power class. The product
 * `pivot × downstream[i] × upstream[j]` is the printed equations' order (pivot column from the
 * downstream Cnnav first, then every row from its pivot-column cell by Cnnam), which the
 * equations govern although the prose states the opposite order (A 28928).
 */
export interface CoolingMatrixSpec extends MatrixSpecBase {
  readonly mode: 'COOLING';
  /** Printed EER and Pabs default tables. */
  readonly eerTable: string;
  readonly pabsTable: string;
  /** ✅ §8.23.3.3.1.2 applied to EER_util: default pivot « 0,8 × Val_util_max », printed value. */
  readonly defaultPivotEer: number;
  readonly defaults: {
    readonly eerDownstream: readonly number[];
    readonly eerUpstream: readonly number[];
    readonly powerDownstream: readonly number[];
    readonly powerUpstream: readonly number[];
  };
}

export type ConventionalHeatingPerformance =
  | { readonly kind: 'SOURCE_DEFAULT_COP'; readonly absorbedPowerPivotW: Watts; readonly nominalHeatingPowerAt7W: Watts }
  | { readonly kind: 'DECLARED_COP'; readonly declaredCopPivot: number; readonly absorbedPowerPivotW: Watts;
      readonly nominalHeatingPowerAt7W: Watts };

interface MeasuredCells {
  readonly kind: 'MEASURED_CELLS';
  readonly outdoorAirTemperaturesC: readonly Celsius[];
  readonly indoorAirTemperaturesC: readonly Celsius[];
  /** Rows are indoor air, columns outdoor air. */
  readonly absorbedPowerW: readonly (readonly Watts[])[];
  readonly performanceStatus: readonly (readonly MeasuredPerformanceStatus[])[];
}
/** §8.23.3.3.2, Tableau 153: the measured part of the heating table of an air/air machine. The rest follows from the default ratios. */
export interface MeasuredHeatingCells extends MeasuredCells {
  readonly cop: readonly (readonly number[])[];
  readonly nominalHeatingPowerAt7W: Watts;
}
/** §8.23.3.5.2, Tableau 198: the same for cooling. */
export interface MeasuredCoolingCells extends MeasuredCells { readonly eer: readonly (readonly number[])[] }

/** REQ-063: Table150 selected measured rectangle; rows/columns retain canonical Figure117 order. */
export interface SourceCompleteMeasuredHeatingPerformance {
  readonly kind: 'SOURCE_COMPLETE_MEASURED_HEATING';
  readonly downstreamSelectionCount: 1 | 2 | 3 | 4 | 5;
  readonly upstreamSelectionCount: 1 | 2 | 3 | 4 | 5;
  readonly meanWaterTemperaturesC: readonly Celsius[];
  readonly airTemperaturesC: readonly Celsius[];
  readonly cop: readonly (readonly number[])[];
  readonly absorbedPowerW: readonly (readonly Watts[])[];
  readonly performanceStatus: readonly (readonly MeasuredPerformanceStatus[])[];
  readonly nominalHeatingPowerAt7W: Watts;
  /** Attributed measurement record, not authentication of an accredited certificate. */
  readonly measurementProvenance: { readonly source: string; readonly basis: string };
}

/** Immediate source dependency for a derived cell; measured cells have no completion dependency. */
export interface HeatingCompletionDependency {
  readonly row: number;
  readonly column: number;
  readonly copRatio: number;
  readonly absorbedPowerRatio: number;
}
export interface HeatingPerformanceCompletion {
  /** Tables 150 to 152 (pp. 762–765). The value keeps the older numbers. */
  readonly source: 'ANNEXE_III_TABLE151_EQ1239_EQ1240_TABLE152_TABLE153';
  readonly dependencies: readonly (readonly (HeatingCompletionDependency | null)[])[];
}
export interface PreparedAirWaterHeatingMatrix extends Omit<PreparedHeatingMatrix, 'inputPerformanceKind'> {
  readonly inputPerformanceKind: PreparedHeatingMatrix['inputPerformanceKind'] | 'SOURCE_COMPLETE_MEASURED_HEATING';
  readonly sourceMeasuredPerformance?: SourceCompleteMeasuredHeatingPerformance;
  readonly heatingPerformanceCompletion?: HeatingPerformanceCompletion;
}

/** §8.23.3.1 Statut_données_PC = 2 in cooling: declared (Statut_val_pivot_fr = 1) or default EER pivot. */
export type ConventionalCoolingPerformance =
  | { readonly kind: 'SOURCE_DEFAULT_EER'; readonly absorbedPowerPivotW: Watts }
  | { readonly kind: 'DECLARED_EER'; readonly declaredEerPivot: number; readonly absorbedPowerPivotW: Watts };

export interface PreparedHeatingMatrix {
  readonly cop: readonly (readonly number[])[];
  readonly absorbedPowerW: readonly (readonly Watts[])[];
  readonly usefulCop: readonly (readonly number[])[];
  readonly cellProvenance: readonly (readonly PerformanceCellProvenance[])[];
  readonly inputPerformanceKind: 'FULL_MEASURED' | 'SOURCE_DEFAULT_COP' | 'DECLARED_COP' | 'MEASURED_CELLS';
}

export interface PreparedCoolingMatrix {
  readonly eer: readonly (readonly number[])[];
  readonly absorbedPowerW: readonly (readonly Watts[])[];
  readonly usefulEer: readonly (readonly number[])[];
  readonly cellProvenance: readonly (readonly PerformanceCellProvenance[])[];
  readonly inputPerformanceKind: 'FULL_MEASURED' | 'SOURCE_DEFAULT_EER' | 'DECLARED_EER' | 'MEASURED_CELLS';
}

export interface PreparedHeatingControl {
  readonly idlePowerPerMachine: Watts;
  readonly continuousMinimumLoadingRatio: number | null;
  readonly continuousCopRatioAtMinimum: number | null;
}

/** Normalised §8.23.3.7.3 heating limits: Lim_Theta 0/1/2 as NONE/EITHER/BOTH. */
export interface HeatingLimitView {
  readonly selector: 'NONE' | 'EITHER' | 'BOTH';
  readonly minimumUpstreamC: number | undefined;
  readonly maximumDownstreamC: number | undefined;
}

/** Normalised §8.23.3.7.3 cooling limits (Lim_θ_fr 0/1/2): Theta_max_am and Theta_min_av. */
export interface CoolingLimitView {
  readonly selector: 'NONE' | 'EITHER' | 'BOTH';
  readonly maximumUpstreamC: number | undefined;
  readonly minimumDownstreamC: number | undefined;
}

function finite(label: string, name: string, value: number | undefined, minimum: number, maximum = Infinity): void {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < minimum || value > maximum) {
    throw new Error(`${label} ${name} must be finite in [${minimum}, ${maximum}]; received ${value}.`);
  }
}

function axes(spec: MatrixSpecBase, name: string, actual: unknown, expected: readonly number[]): void {
  if (!Array.isArray(actual) || actual.length !== expected.length ||
      expected.some((value, i) => actual[i] !== value)) {
    throw new Error(`${spec.label} ${name} must match the complete ${spec.figure} grid.`);
  }
}

function matrix(spec: MatrixSpecBase, name: string, values: unknown): void {
  const rows = values as readonly (readonly unknown[])[];
  if (!Array.isArray(rows) || rows.length !== spec.downstreamC.length ||
      spec.downstreamC.some((_, i) => !Array.isArray(rows[i]) || rows[i].length !== spec.upstreamC.length ||
        spec.upstreamC.some((__, j) => !Object.hasOwn(rows[i], j)))) {
    throw new Error(`${spec.label} ${name} requires all ${spec.downstreamC.length * spec.upstreamC.length} measured ${spec.figure} cells.`);
  }
}

/** REQ-063. @source ✅ AnnexeIII Table150 (A27257–27281): dimensionless priority-set indices in canonical Figure117 coordinate order. */
const WATER_SELECTIONS: readonly (readonly number[])[] = [[1], [1, 2], [1, 2, 3], [0, 1, 2, 3], [0, 1, 2, 3, 4]];
const AIR_SELECTIONS: readonly (readonly number[])[] = [[3], [1, 3], [1, 2, 3], [1, 2, 3, 4], [0, 1, 2, 3, 4]];

/** Closed caller record: inherited fields cannot stand in for selected measurements/provenance. */
function measuredRecord(value: unknown, path: string, keys: readonly string[]): Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value) ||
      (Object.getPrototypeOf(value) !== Object.prototype && Object.getPrototypeOf(value) !== null)) {
    throw new Error(`Air/water heat pump ${path} requires an own-field record.`);
  }
  const record = value as Record<string, unknown>;
  for (const key of Reflect.ownKeys(record)) {
    if (typeof key !== 'string' || !keys.includes(key)) throw new Error(`Air/water heat pump ${path}.${String(key)} is unexpected.`);
  }
  for (const key of keys) if (!Object.hasOwn(record, key)) throw new Error(`Air/water heat pump ${path}.${key} is required as an own field.`);
  return record;
}

function selectedArray(value: unknown, length: number, path: string): readonly unknown[] {
  if (!Array.isArray(value) || value.length !== length || Object.getPrototypeOf(value) !== Array.prototype ||
      Reflect.ownKeys(value).some(key => key !== 'length' && (typeof key !== 'string' || !Array.from({ length }, (_, i) => String(i)).includes(key)))) {
    throw new Error(`Air/water heat pump ${path} requires exactly ${length} selected entries without extra fields.`);
  }
  for (let i = 0; i < length; i++) if (!Object.hasOwn(value, i)) throw new Error(`Air/water heat pump ${path}[${i}] is missing.`);
  return value;
}

/** REQ-063. @source ✅ AnnexeIII Eqs1238–1240 and Tables151/152 (A27286–27379): one justified COP correction, measured-preserving ordered completion with separate dimensionless COP/Pabs ratios, below100kW at7°C. */
function prepareSourceMeasuredAirWater(spec: HeatingMatrixSpec, product: Record<string, unknown>): PreparedAirWaterHeatingMatrix {
  if (spec.mode !== 'HEATING' || spec.figure !== 'Figure 117' || product.kind !== 'AIR_OUTDOOR_WATER_HEATING' ||
      product.service !== 'HEATING') throw new Error('SOURCE_COMPLETE_MEASURED_HEATING requires actual air/water HEATING Figure117.');
  for (const key of [spec.upstreamAxisKey, spec.downstreamAxisKey, 'cop', 'absorbedPowerW', 'performanceStatus']) {
    if (key in product) throw new Error(`Air/water heat pump performance conflicts with measured ${key}.`);
  }
  measuredRecord(product, 'product', ['kind', 'generatorId', 'generationId', 'groupId', 'service', 'identicalMachines',
    'performance', 'idleRatio', 'compressor', 'limits']);
  const raw = measuredRecord(product.performance, 'performance', ['kind', 'downstreamSelectionCount', 'upstreamSelectionCount',
    'meanWaterTemperaturesC', 'airTemperaturesC', 'cop', 'absorbedPowerW', 'performanceStatus', 'nominalHeatingPowerAt7W', 'measurementProvenance']);
  const count = (name: string): 1 | 2 | 3 | 4 | 5 => {
    const value = raw[name];
    if (value !== 1 && value !== 2 && value !== 3 && value !== 4 && value !== 5) throw new Error(`Air/water heat pump performance.${name} requires Table150 count1..5.`);
    return value;
  };
  const downstreamCount = count('downstreamSelectionCount'), upstreamCount = count('upstreamSelectionCount');
  if (downstreamCount === 5 && upstreamCount === 5) throw new Error('Air/water heat pump performance requires a partial Table 150 rectangle. Declare a complete 5×5 grid as full measured performance.');
  const rating = raw.nominalHeatingPowerAt7W;
  if (typeof rating !== 'number' || !Number.isFinite(rating) || rating <= 0 || rating >= 100_000) {
    throw new Error('Air/water heat pump performance.nominalHeatingPowerAt7W requires actual positive power strictly below100000W; exactly100kW is source-unassigned and above100kW completion is unsupported.');
  }
  const provenance = measuredRecord(raw.measurementProvenance, 'performance.measurementProvenance', ['source', 'basis']);
  const attribution = (key: 'source' | 'basis'): string => {
    const value = provenance[key];
    if (typeof value !== 'string' || !value.trim()) throw new Error(`Air/water heat pump performance.measurementProvenance.${key} requires nonempty attribution.`);
    return value;
  };
  const source = attribution('source'), basis = attribution('basis');
  const waterIndices = WATER_SELECTIONS[downstreamCount - 1], airIndices = AIR_SELECTIONS[upstreamCount - 1];
  const water = selectedArray(raw.meanWaterTemperaturesC, downstreamCount, 'performance.meanWaterTemperaturesC');
  const air = selectedArray(raw.airTemperaturesC, upstreamCount, 'performance.airTemperaturesC');
  water.forEach((value, i) => { if (value !== spec.downstreamC[waterIndices[i]]) throw new Error(`Air/water heat pump performance.meanWaterTemperaturesC[${i}] must match Table150 priority coordinates.`); });
  air.forEach((value, j) => { if (value !== spec.upstreamC[airIndices[j]]) throw new Error(`Air/water heat pump performance.airTemperaturesC[${j}] must match Table150 priority coordinates.`); });
  const rawCop: number[][] = [], rawPower: Watts[][] = [], rawStatus: MeasuredPerformanceStatus[][] = [];
  const effective: (number | undefined)[][] = Array.from({ length: 5 }, () => Array<number | undefined>(5).fill(undefined));
  const power: (Watts | undefined)[][] = Array.from({ length: 5 }, () => Array<Watts | undefined>(5).fill(undefined));
  const cellProvenance: PerformanceCellProvenance[][] = Array.from({ length: 5 }, () => Array<PerformanceCellProvenance>(5).fill('SOURCE_DERIVED'));
  const dependencies: (HeatingCompletionDependency | null)[][] = Array.from({ length: 5 }, () => Array<HeatingCompletionDependency | null>(5).fill(null));
  const copRows = selectedArray(raw.cop, downstreamCount, 'performance.cop');
  const powerRows = selectedArray(raw.absorbedPowerW, downstreamCount, 'performance.absorbedPowerW');
  const statusRows = selectedArray(raw.performanceStatus, downstreamCount, 'performance.performanceStatus');
  waterIndices.forEach((row, i) => {
    const cs = selectedArray(copRows[i], upstreamCount, `performance.cop[${i}]`);
    const ps = selectedArray(powerRows[i], upstreamCount, `performance.absorbedPowerW[${i}]`);
    const ss = selectedArray(statusRows[i], upstreamCount, `performance.performanceStatus[${i}]`);
    rawCop.push([]); rawPower.push([]); rawStatus.push([]);
    airIndices.forEach((column, j) => {
      const c = cs[j], p = ps[j], status = ss[j];
      if (typeof c !== 'number' || !Number.isFinite(c) || c <= 0) throw new Error(`Air/water heat pump performance.cop[${i}][${j}] requires finite positive measured COP.`);
      if (typeof p !== 'number' || !Number.isFinite(p) || p <= 0) throw new Error(`Air/water heat pump performance.absorbedPowerW[${i}][${j}] requires finite positive measured W.`);
      if (status !== 'CERTIFIED' && status !== 'JUSTIFIED') throw new Error(`Air/water heat pump performance.performanceStatus[${i}][${j}] requires CERTIFIED or JUSTIFIED.`);
      rawCop[i].push(c); rawPower[i].push(watts(p)); rawStatus[i].push(status);
      effective[row][column] = c * (status === 'JUSTIFIED' ? 0.9 : 1);
      power[row][column] = watts(p); cellProvenance[row][column] = status;
    });
  });
  const fill = (row: number, column: number, parentRow: number, parentColumn: number, copRatio: number, powerRatio: number) => {
    if (effective[row][column] !== undefined) return;
    const anchor = effective[parentRow][parentColumn], anchorPower = power[parentRow][parentColumn];
    if (anchor === undefined || anchorPower === undefined) throw new Error('Air/water heat pump completion requires its preceding source anchor.');
    effective[row][column] = anchor * copRatio; power[row][column] = watts(anchorPower * powerRatio);
    dependencies[row][column] = Object.freeze({ row: parentRow, column: parentColumn, copRatio, absorbedPowerRatio: powerRatio });
  };
  // ✅ Eqs1239–1240/Table151/152: water pivot column first, then each air row; retain measured intermediate anchors.
  fill(0, 3, 1, 3, 1.10, 1.09); fill(2, 3, 1, 3, 0.8, 0.90);
  fill(3, 3, 2, 3, 0.8, 0.915); fill(4, 3, 3, 3, 0.8, 0.91);
  for (let row = 0; row < 5; row++) {
    fill(row, 1, row, 3, spec.defaults.copUpstream[1], 0.86); fill(row, 2, row, 3, 0.80, 0.95);
    fill(row, 4, row, 3, 1.25, 1.13); fill(row, 0, row, 1, 0.80, 0.92);
  }
  const completedCop = effective.map((row, i) => row.map((value, j) => {
    if (value === undefined || !Number.isFinite(value) || value <= 0) throw new Error(`Air/water heat pump completed COP[${i}][${j}] is invalid.`);
    return value;
  }));
  const completedPower = power.map((row, i) => row.map((value, j) => {
    if (value === undefined || !Number.isFinite(value) || value <= 0) throw new Error(`Air/water heat pump completed Pabs[${i}][${j}] is invalid.`);
    return value;
  }));
  const sourceMeasuredPerformance: SourceCompleteMeasuredHeatingPerformance = Object.freeze({
    kind: 'SOURCE_COMPLETE_MEASURED_HEATING', downstreamSelectionCount: downstreamCount,
    upstreamSelectionCount: upstreamCount,
    meanWaterTemperaturesC: Object.freeze(waterIndices.map(i => celsius(spec.downstreamC[i]))),
    airTemperaturesC: Object.freeze(airIndices.map(j => celsius(spec.upstreamC[j]))),
    cop: Object.freeze(rawCop.map(row => Object.freeze(row))), absorbedPowerW: Object.freeze(rawPower.map(row => Object.freeze(row))),
    performanceStatus: Object.freeze(rawStatus.map(row => Object.freeze(row))), nominalHeatingPowerAt7W: watts(rating),
    measurementProvenance: Object.freeze({ source, basis }),
  });
  return { cop: completedCop, usefulCop: completedCop, absorbedPowerW: completedPower, cellProvenance,
    inputPerformanceKind: 'SOURCE_COMPLETE_MEASURED_HEATING', sourceMeasuredPerformance,
    heatingPerformanceCompletion: Object.freeze({ source: 'ANNEXE_III_TABLE151_EQ1239_EQ1240_TABLE152_TABLE153',
      dependencies: Object.freeze(dependencies.map(row => Object.freeze(row))) }) };
}

/** Partial measured grids require the air/water preparation defined for Table 150. */
export function prepareAirWaterHeatingMatrix(spec: HeatingMatrixSpec,
  product: object & { readonly kind: 'AIR_OUTDOOR_WATER_HEATING' }): PreparedAirWaterHeatingMatrix {
  const record = product as Record<string, unknown>;
  if (record.performance !== null && typeof record.performance === 'object' &&
      'kind' in record.performance && record.performance.kind === 'SOURCE_COMPLETE_MEASURED_HEATING') {
    return prepareSourceMeasuredAirWater(spec, record);
  }
  return prepareHeatingMatrix(spec, product);
}

/** ✅ Only the default-COP ratios are classed by nominal power. Exactly 100 kW is unassigned, and the class above is not implemented. */
function requireSmallMachine({ label, copTable }: HeatingMatrixSpec, power: Watts): void {
  finite(label, 'performance.nominalHeatingPowerAt7W', power, Number.MIN_VALUE);
  if (power >= 100_000) {
    throw new Error(`${label} selected ${copTable} class requires nominal heating power at 7°C strictly below 100 kW; the printed above-100 kW default class is not implemented and exactly 100 kW is source-unassigned.`);
  }
}

type Cell = number | undefined;
/** Eqs. 1241 and 1242, and 1265 and 1266: first the column of the pivot, then every row. A measured value stays. */
function completeCells({ pivotRow, pivotColumn, chained }: MatrixSpecBase, measured: readonly (readonly Cell[])[], downstream: readonly number[], upstream: readonly number[]) {
  const pivot = measured[pivotRow][pivotColumn]!;
  return measured.map((row, i) => {
    const middle = row[pivotColumn] ?? pivot * downstream[i], direct = upstream.map((ratio, j) => j === pivotColumn ? middle : row[j] ?? middle * ratio);
    return direct.map((value, j) => chained && j === chained.column ? row[j] ?? direct[chained.from] * upstream[j] / upstream[chained.from] : value);
  });
}

/** The measured cells on the grid of the table, with the correction of Eq. 1238 for a justified value. */
function measuredCells(spec: MatrixSpecBase, performance: Record<string, unknown>, coefficient: 'cop' | 'eer') {
  const { label, selections } = spec;
  const temperatures = (key: string, printed: readonly number[], choices: readonly (readonly number[])[] = []) => {
    const given = performance[key], found = Array.isArray(given) ? choices.find(choice => choice.length === given.length) : undefined;
    if (!found || found.some((index, i) => printed[index] !== (given as unknown[])[i])) {
      throw new Error(`${label} performance.${key} requires a printed selection of the ${spec.figure} temperatures, with that of the pivot.`);
    }
    return found;
  };
  const rows = temperatures(spec.downstreamAxisKey, spec.downstreamC, selections?.downstream);
  const columns = temperatures(spec.upstreamAxisKey, spec.upstreamC, selections?.upstream);
  const grid = <T>(name: string, read: (value: unknown, path: string) => T) => {
    const values = performance[name] as readonly (readonly unknown[])[] | undefined;
    if (!Array.isArray(values) || values.length !== rows.length || values.some(row => !Array.isArray(row) || row.length !== columns.length)) {
      throw new Error(`${label} performance.${name} requires one value for each measured pair of temperatures.`);
    }
    return spec.downstreamC.map((_, i) => spec.upstreamC.map((__, j) => {
      const row = rows.indexOf(i), column = columns.indexOf(j);
      return row < 0 || column < 0 ? undefined : read(values[row][column], `performance.${name}[${row}][${column}]`);
    }));
  };
  const number = (value: unknown, path: string) => { finite(label, path, value as number, Number.MIN_VALUE); return value as number; };
  const status = grid('performanceStatus', (value, path) => {
    if (value !== 'CERTIFIED' && value !== 'JUSTIFIED') throw new Error(`${label} ${path} requires CERTIFIED or JUSTIFIED.`);
    return value;
  });
  const raw = grid(coefficient, number), power = grid('absorbedPowerW', number);
  return { power, useful: raw.map((row, i) => row.map((value, j) => value === undefined ? undefined : value * (status[i][j] === 'JUSTIFIED' ? 0.9 : 1))),
    cellProvenance: status.map(row => row.map(value => value ?? 'SOURCE_DERIVED' as const)) };
}
/** The whole table of an electric machine from its measured part: rows are the downstream temperatures, and each ratio is to the pivot. */
export function completeMeasuredCop(spec: MatrixSpecBase, performance: object,
  ratios: Pick<HeatingMatrixSpec['defaults'], 'copDownstream' | 'copUpstream' | 'powerDownstream' | 'powerUpstream'>) {
  const { power, useful, cellProvenance } = measuredCells(spec, performance as Record<string, unknown>, 'cop');
  return { usefulCop: completeCells(spec, useful, ratios.copDownstream, ratios.copUpstream),
    absorbedPowerW: completeCells(spec, power, ratios.powerDownstream, ratios.powerUpstream) as Watts[][], cellProvenance };
}
const isMeasuredCells = (performance: unknown): performance is Record<string, unknown> =>
  performance !== null && typeof performance === 'object' && (performance as { kind?: unknown }).kind === 'MEASURED_CELLS';

function completeHeating(spec: HeatingMatrixSpec, performance: Record<string, unknown>): PreparedHeatingMatrix {
  requireSmallMachine(spec, performance.nominalHeatingPowerAt7W as Watts);
  const table = completeMeasuredCop(spec, performance, spec.defaults);
  return { ...table, cop: table.usefulCop, inputPerformanceKind: 'MEASURED_CELLS' };
}
function completeCooling(spec: CoolingMatrixSpec, performance: Record<string, unknown>): PreparedCoolingMatrix {
  const { power, useful, cellProvenance } = measuredCells(spec, performance, 'eer'), { eerDownstream, eerUpstream, powerDownstream, powerUpstream } = spec.defaults;
  const usefulEer = completeCells(spec, useful, eerDownstream, eerUpstream);
  return { eer: usefulEer, usefulEer, absorbedPowerW: completeCells(spec, power, powerDownstream, powerUpstream) as Watts[][], cellProvenance, inputPerformanceKind: 'MEASURED_CELLS' };
}

/**
 * ✅ Annexe III §8.23.3.1 and the technology's status/default chapter (Eq1238):
 * complete measured matrix (Statut_données_PC = 1, all cells certified/justified) or
 * no-measured conventional pivot (Statut_données_PC = 2). The owning air/water wrapper
 * additionally admits prescribed partial Table150 measured rectangles.
 */
export function prepareHeatingMatrix(spec: HeatingMatrixSpec, product: object): PreparedHeatingMatrix {
  const label = spec.label;
  const record = product as Record<string, unknown>;
  if ('performance' in product) {
    for (const key of [spec.upstreamAxisKey, spec.downstreamAxisKey, 'cop', 'absorbedPowerW', 'performanceStatus']) {
      if (Object.hasOwn(product, key)) {
        throw new Error(`${label} conventional performance conflicts with measured ${key}.`);
      }
    }
    if (spec.selections && isMeasuredCells(record.performance)) return completeHeating(spec, record.performance);
    const pivot = record.performance as ConventionalHeatingPerformance | undefined;
    if (!pivot || (pivot.kind !== 'SOURCE_DEFAULT_COP' && pivot.kind !== 'DECLARED_COP')) {
      throw new Error(`${label} requires explicit source-default or declared heating COP pivot status.`);
    }
    finite(label, 'performance.absorbedPowerPivotW', pivot.absorbedPowerPivotW, Number.MIN_VALUE);
    requireSmallMachine(spec, pivot.nominalHeatingPowerAt7W);
    if (pivot.kind === 'DECLARED_COP') finite(label, 'performance.declaredCopPivot', pivot.declaredCopPivot, Number.MIN_VALUE);
    // ✅ Eq1238: declared pivot MIN(0,8 × Val_COP_ch; Val_util_max), default 0,8 × Val_util_max;
    // then the downstream ratios on the pivot column and the upstream ratios on each row.
    const pivotCop = pivot.kind === 'SOURCE_DEFAULT_COP' ? spec.defaultPivotCop
      : Math.min(.8 * pivot.declaredCopPivot, spec.valUtilMax);
    const { copDownstream, copUpstream, powerDownstream, powerUpstream } = spec.defaults;
    // A representable pivot can still produce a zero or infinite cell at the grid edges.
    const usefulCop = copDownstream.map((down, i) => copUpstream.map((up, j) => {
      const value = pivotCop * down * up;
      finite(label, `derived COP[${i}][${j}]`, value, Number.MIN_VALUE);
      return value;
    }));
    const absorbedPowerW = powerDownstream.map((down, i) => powerUpstream.map((up, j) => {
      const value = pivot.absorbedPowerPivotW * down * up;
      finite(label, `derived absorbed power[${i}][${j}]`, value, Number.MIN_VALUE);
      return watts(value);
    }));
    const cellProvenance = spec.downstreamC.map((_, i) => spec.upstreamC.map((__, j) =>
      i === spec.pivotRow && j === spec.pivotColumn
        ? pivot.kind === 'SOURCE_DEFAULT_COP' ? 'SOURCE_DEFAULT_PIVOT' as const : 'DECLARED_PIVOT' as const
        : 'SOURCE_DERIVED' as const));
    return { cop: usefulCop, absorbedPowerW, usefulCop, cellProvenance, inputPerformanceKind: pivot.kind };
  }
  axes(spec, spec.upstreamAxisKey, record[spec.upstreamAxisKey], spec.upstreamC);
  axes(spec, spec.downstreamAxisKey, record[spec.downstreamAxisKey], spec.downstreamC);
  matrix(spec, 'cop', record.cop);
  matrix(spec, 'absorbedPowerW', record.absorbedPowerW);
  matrix(spec, 'performanceStatus', record.performanceStatus);
  const cop = record.cop as readonly (readonly number[])[];
  const absorbedPowerW = record.absorbedPowerW as readonly (readonly Watts[])[];
  const status = record.performanceStatus as readonly (readonly MeasuredPerformanceStatus[])[];
  const usefulCop = cop.map((row, i) => row.map((raw, j) => {
    finite(label, `cop[${i}][${j}]`, raw, Number.MIN_VALUE);
    finite(label, `absorbedPowerW[${i}][${j}]`, absorbedPowerW[i][j], Number.MIN_VALUE);
    const cell = status[i][j];
    if (cell !== 'CERTIFIED' && cell !== 'JUSTIFIED') {
      throw new Error(`${label} performanceStatus[${i}][${j}] requires CERTIFIED or JUSTIFIED measured data; sparse/declared/default product cells are unsupported.`);
    }
    return raw * (cell === 'JUSTIFIED' ? 0.9 : 1); // ✅ Eq1238 COR = 2: × 0,9.
  }));
  return { cop, absorbedPowerW, usefulCop, cellProvenance: status, inputPerformanceKind: 'FULL_MEASURED' };
}

/**
 * REQ-088. ✅ Annexe III §8.23.3.1 and the technology's cooling chapter: complete measured EER
 * matrix (Statut_données_PC = 1, every cell certified or justified; COR = 2 × 0,9) or
 * no-measured conventional pivot (Statut_données_PC = 2): « On applique la procédure décrite au
 * § 8.23.3.3.1.2 pour EER_util » (A 28914), i.e. declared MIN(0,8 × Val_EER; Val_util_max) and
 * default 0,8 × Val_util_max, then the Cnn chaining. No nominal-power class applies.
 */
export function prepareCoolingMatrix(spec: CoolingMatrixSpec, product: object): PreparedCoolingMatrix {
  const label = spec.label;
  const record = product as Record<string, unknown>;
  if ('performance' in product) {
    for (const key of [spec.upstreamAxisKey, spec.downstreamAxisKey, 'eer', 'absorbedPowerW', 'performanceStatus']) {
      if (Object.hasOwn(product, key)) {
        throw new Error(`${label} conventional cooling performance conflicts with measured ${key}.`);
      }
    }
    if (spec.selections && isMeasuredCells(record.performance)) return completeCooling(spec, record.performance);
    const pivot = record.performance as ConventionalCoolingPerformance | undefined;
    if (!pivot || (pivot.kind !== 'SOURCE_DEFAULT_EER' && pivot.kind !== 'DECLARED_EER')) {
      throw new Error(`${label} requires explicit source-default or declared cooling EER pivot status.`);
    }
    finite(label, 'performance.absorbedPowerPivotW', pivot.absorbedPowerPivotW, Number.MIN_VALUE);
    if (pivot.kind === 'DECLARED_EER') finite(label, 'performance.declaredEerPivot', pivot.declaredEerPivot, Number.MIN_VALUE);
    // ✅ §8.23.3.3.1.2 for EER_util: declared pivot « réduction de 20 % … plafonnée », default imposed.
    const pivotEer = pivot.kind === 'SOURCE_DEFAULT_EER' ? spec.defaultPivotEer
      : Math.min(.8 * pivot.declaredEerPivot, spec.valUtilMax);
    const { eerDownstream, eerUpstream, powerDownstream, powerUpstream } = spec.defaults;
    const usefulEer = eerDownstream.map(down => eerUpstream.map(up => pivotEer * down * up));
    const absorbedPowerW = powerDownstream.map(down => powerUpstream.map(up => watts(pivot.absorbedPowerPivotW * down * up)));
    const cellProvenance = spec.downstreamC.map((_, i) => spec.upstreamC.map((__, j) =>
      i === spec.pivotRow && j === spec.pivotColumn
        ? pivot.kind === 'SOURCE_DEFAULT_EER' ? 'SOURCE_DEFAULT_PIVOT' as const : 'DECLARED_PIVOT' as const
        : 'SOURCE_DERIVED' as const));
    return { eer: usefulEer, absorbedPowerW, usefulEer, cellProvenance, inputPerformanceKind: pivot.kind };
  }
  axes(spec, spec.upstreamAxisKey, record[spec.upstreamAxisKey], spec.upstreamC);
  axes(spec, spec.downstreamAxisKey, record[spec.downstreamAxisKey], spec.downstreamC);
  matrix(spec, 'eer', record.eer);
  matrix(spec, 'absorbedPowerW', record.absorbedPowerW);
  matrix(spec, 'performanceStatus', record.performanceStatus);
  const eer = record.eer as readonly (readonly number[])[];
  const absorbedPowerW = record.absorbedPowerW as readonly (readonly Watts[])[];
  const status = record.performanceStatus as readonly (readonly MeasuredPerformanceStatus[])[];
  const usefulEer = eer.map((row, i) => row.map((raw, j) => {
    finite(label, `eer[${i}][${j}]`, raw, Number.MIN_VALUE);
    finite(label, `absorbedPowerW[${i}][${j}]`, absorbedPowerW[i][j], Number.MIN_VALUE);
    const cell = status[i][j];
    if (cell !== 'CERTIFIED' && cell !== 'JUSTIFIED') {
      throw new Error(`${label} performanceStatus[${i}][${j}] requires CERTIFIED or JUSTIFIED measured data; sparse/declared/default product cells are unsupported.`);
    }
    return raw * (cell === 'JUSTIFIED' ? 0.9 : 1); // ✅ Eq1238 COR = 2 applied to EER_util: × 0,9.
  }));
  return { eer, absorbedPowerW, usefulEer, cellProvenance: status, inputPerformanceKind: 'FULL_MEASURED' };
}

/**
 * ✅ §8.23.3.6.1: Waux,0 = Taux × Pabs(ipivot, jpivot). `pivotMode` elects whose pivot Pabs the
 * caller passes and whose source-default Taux applies: the machine's own mode when mono-service;
 * HEATING for a reversible machine (« en fonction de la puissance absorbée … au point pivot du
 * mode chauffage. La valeur par défaut de Taux est celle du mode chauffage »). Certified Taux is
 * unchanged, justified × 1,1.
 */
export function prepareIdlePower(label: string, pivotMode: ThermodynamicMode, idleRatio: IdleRatioInput,
  pivotAbsorbedPower: Watts): { readonly ratio: number; readonly idlePowerPerMachine: Watts } {
  if (!idleRatio || !['CERTIFIED', 'JUSTIFIED', 'SOURCE_DEFAULT'].includes(idleRatio.status)) {
    throw new Error(`${label} idleRatio requires explicit certified, justified or source-default status.`);
  }
  if (!Object.hasOwn(DEFAULT_IDLE_RATIO, pivotMode)) throw new Error(`${label} idle pivot mode must be HEATING or COOLING.`);
  let ratio: number;
  if (idleRatio.status === 'SOURCE_DEFAULT') {
    ratio = DEFAULT_IDLE_RATIO[pivotMode];
  } else {
    finite(label, 'idleRatio.ratio', idleRatio.ratio, 0, 1);
    ratio = idleRatio.ratio * (idleRatio.status === 'JUSTIFIED' ? 1.1 : 1);
  }
  finite(label, 'corrected idle ratio', ratio, 0, 1);
  return { ratio, idlePowerPerMachine: watts(ratio * pivotAbsorbedPower) };
}

/** The lowest load without stops that a compressor of variable speed is declared with, or the default of §8.23.3.6.3. */
export type ContinuousPoint = Extract<CompressorControl, { kind: 'VARIABLE' }>['continuous'];

/** ✅ §8.23.3.6.3, Eqs. 1280 and 1281, and the check of Eq. 1282 (§8.23.3.6.4) against the corrected Taux (pp. 809 and 810). */
export function prepareContinuousPoint(label: string, c: ContinuousPoint | undefined, ratio: number): {
  readonly continuousMinimumLoadingRatio: number; readonly continuousCopRatioAtMinimum: number } {
  if (!c || !['CERTIFIED', 'JUSTIFIED', 'SOURCE_DEFAULT'].includes(c.status)) {
    throw new Error(`${label} VARIABLE compressor requires explicit continuous status.`);
  }
  let continuousMinimumLoadingRatio: number = HEATING_DEFAULT_LRCONTMIN;
  let continuousCopRatioAtMinimum: number = HEATING_DEFAULT_CCP;
  if (c.status !== 'SOURCE_DEFAULT') {
    finite(label, 'continuous.minimumLoadingRatio', c.minimumLoadingRatio, Number.MIN_VALUE, 1);
    finite(label, 'continuous.copRatioAtMinimum', c.copRatioAtMinimum, Number.MIN_VALUE, 2);
    continuousMinimumLoadingRatio = c.minimumLoadingRatio + (c.status === 'JUSTIFIED' ? 0.05 : 0);
    continuousCopRatioAtMinimum = c.copRatioAtMinimum * (c.status === 'JUSTIFIED' ? 0.9 : 1);
  }
  if (continuousMinimumLoadingRatio <= 0 || continuousMinimumLoadingRatio >= 1 ||
      continuousMinimumLoadingRatio * 0.3 < continuousCopRatioAtMinimum * ratio) {
    throw new Error(`${label} continuous LRcontmin, Ccp and Taux fail §8.23.3.6.4 coherence.`);
  }
  return { continuousMinimumLoadingRatio, continuousCopRatioAtMinimum };
}

/**
 * ✅ §8.23.3.6.3 (LRcontmin/CcP statuses « pour chaque mode », Eqs1280–1281) and §8.23.3.6.4
 * coherence against the machine's corrected Taux.
 */
export function prepareContinuousControl(label: string, compressor: CompressorControl, ratio: number): {
  readonly continuousMinimumLoadingRatio: number | null; readonly continuousCopRatioAtMinimum: number | null } {
  if (!compressor || (compressor.kind !== 'ON_OFF' && compressor.kind !== 'VARIABLE') ||
      typeof compressor.emitterTypology !== 'number' ||
      !Object.hasOwn(HEATING_EMITTER_DFOU0_MIN, compressor.emitterTypology)) {
    throw new Error(`${label} compressor requires ON_OFF or VARIABLE and emitter typology 1–4.`);
  }
  if (compressor.kind === 'ON_OFF') return { continuousMinimumLoadingRatio: null, continuousCopRatioAtMinimum: null };
  return prepareContinuousPoint(label, compressor.continuous, ratio);
}

/**
 * ✅ §8.23.3.6.1 (mono-service heating Waux,0 = Taux × Pabs(ipivot, jpivot) of the mode),
 * §8.23.3.6.3 (LRcontmin/CcP statuses, Eqs1280–1281) and §8.23.3.6.4 coherence.
 */
/** The power at rest in cooling under the rule STANDBY_OF_COOLING_MODE. `ofMachine` is that of the heating mode. */
export function prepareCoolingIdlePower(label: string, idleRatio: CoolingIdleRatioInput = { status: 'SOURCE_DEFAULT' }, pivotAbsorbedPower: Watts, ofMachine: ReturnType<typeof prepareIdlePower>): ReturnType<typeof prepareIdlePower> {
  return idleRatio.status === 'THAT_OF_THE_MACHINE' ? ofMachine : prepareIdlePower(label, 'COOLING', idleRatio, pivotAbsorbedPower);
}

export function prepareHeatingControl(label: string, idleRatio: IdleRatioInput, compressor: CompressorControl,
  pivotAbsorbedPower: Watts): PreparedHeatingControl {
  const { ratio, idlePowerPerMachine } = prepareIdlePower(label, 'HEATING', idleRatio, pivotAbsorbedPower);
  return { idlePowerPerMachine, ...prepareContinuousControl(label, compressor, ratio) };
}

/** ✅ §8.23.3.7.3: explicit limit selector and finite thresholds when active (either mode). */
export function validateOperatingLimits(label: string, limits: { readonly selector: string } | undefined,
  thresholds: readonly (readonly [string, number | undefined])[]): void {
  if (!limits || !['NONE', 'EITHER', 'BOTH'].includes(limits.selector)) {
    throw new Error(`${label} requires explicit operating-limit selector.`);
  }
  if (limits.selector !== 'NONE') {
    for (const [name, value] of thresholds) finite(label, name, value, -50, 100);
  }
}

function bracket(label: string, value: number, points: readonly number[]): readonly [number, number, number] {
  const last = points.length - 1;
  if (value <= points[0]) return [0, 0, 0];
  if (value >= points[last]) return [last, last, 0];
  for (let upper = 1; upper <= last; upper++) {
    if (value <= points[upper]) return [upper - 1, upper, (value - points[upper - 1]) / (points[upper] - points[upper - 1])];
  }
  throw new Error(`${label} interpolation bracket is unreachable.`);
}

/** ✅ §8.23.3.7.1 Eqs1283–1288 (Eq1287 COP, Eq1288 EER): bilinear, held constant outside the grid. */
export function interpolateMatrix(spec: MatrixSpecBase, values: readonly (readonly number[])[],
  upstreamC: number, downstreamC: number): number {
  const [j0, j1, a] = bracket(spec.label, upstreamC, spec.upstreamC);
  const [i0, i1, b] = bracket(spec.label, downstreamC, spec.downstreamC);
  return (1 - a) * (1 - b) * values[i0][j0] + a * (1 - b) * values[i0][j1] +
    (1 - a) * b * values[i1][j0] + a * b * values[i1][j1];
}

/**
 * ✅ §8.23.3.7.3 « En mode chauffage et/ou ECS » (A 29802/29805): θamont(h) < Theta_min_am,
 * θaval(h) > Theta_max_av. AMB-059: the printed θaval(h) operand, despite departure prose.
 */
function heatingOutsideLimits(limits: HeatingLimitView, upstreamC: number, downstreamC: number): boolean {
  const belowAir = limits.selector !== 'NONE' && limits.minimumUpstreamC !== undefined &&
    upstreamC < limits.minimumUpstreamC;
  const aboveWater = limits.selector !== 'NONE' && limits.maximumDownstreamC !== undefined &&
    downstreamC > limits.maximumDownstreamC;
  return limits.selector === 'EITHER' ? belowAir || aboveWater :
    limits.selector === 'BOTH' ? belowAir && aboveWater : false;
}

/**
 * ✅ §8.23.3.7.3 « En mode refroidissement » (A 29825, A 29838): « θamont(h) > Theta_max_am ou
 * si θaval(h) < Theta_min_av » (Lim_Theta = 1), « et si » (Lim_Theta = 2); Eq1297 then sets
 * Pfou_pc = 0 and Qrest_act = Qreq_act. AMB-059 extended to cooling: the printed θaval(h) is
 * compared although the prose speaks of « la température départ aval » (A 29813).
 */
function coolingOutsideLimits(limits: CoolingLimitView, upstreamC: number, downstreamC: number): boolean {
  const aboveAir = limits.selector !== 'NONE' && limits.maximumUpstreamC !== undefined &&
    upstreamC > limits.maximumUpstreamC;
  const belowDownstream = limits.selector !== 'NONE' && limits.minimumDownstreamC !== undefined &&
    downstreamC < limits.minimumDownstreamC;
  return limits.selector === 'EITHER' ? aboveAir || belowDownstream :
    limits.selector === 'BOTH' ? aboveAir && belowDownstream : false;
}

/**
 * ✅ §8.23.3.7.4.2, Eqs. 1305–1317 (pp. 816 and 817): a compressor of variable speed at part load. It follows the load down to
 * LRcontmin and switches on and off below it. `runtime` is the part of the time that it runs. Heating, cooling and a water heater
 * (AMB-243) share this rule, each with its own Dfou0.
 */
export function variableCompressorAtPartLoad({ label, performanceName, minimum, copRatio, idle, fullLoadAbsorbedPower, availablePower,
  suppliedPerMachine, loadingRatio, dfou0Min }: {
  readonly label: string; readonly performanceName: 'COP' | 'EER'; readonly minimum: number; readonly copRatio: number; readonly idle: number;
  readonly fullLoadAbsorbedPower: number; readonly availablePower: number; readonly suppliedPerMachine: number; readonly loadingRatio: number;
  readonly dfou0Min: number }): { readonly compressor: number; readonly cycling: number; readonly runtime: number } {
  const fullCompressor = fullLoadAbsorbedPower - idle;
  const netFullCop = availablePower / fullCompressor; // ✅ Eq1306 uses the already reduced Pfou_pc_brut.
  // ✅ Eq. 1307 (p. 816) prints this denominator. Eq. 1308 at the lowest continuous
  // load then gives the COP_LRcontmin_net of Eq. 1313.
  const denominator = minimum * fullLoadAbsorbedPower - copRatio * idle;
  if (denominator <= 0) throw new Error(`${label} VARIABLE minimum net-${performanceName} denominator is nonpositive.`);
  const netMinimumRatio = minimum * fullCompressor * copRatio / denominator;
  const netMinimumCop = netFullCop * netMinimumRatio;
  if (netMinimumCop <= 0) throw new Error(`${label} VARIABLE net ${performanceName} is nonpositive.`);
  if (loadingRatio >= minimum) {
    const netCop = netFullCop * (1 + (netMinimumRatio - 1) * (1 - loadingRatio) / (1 - minimum));
    if (netCop <= 0) throw new Error(`${label} VARIABLE interpolated net ${performanceName} is nonpositive.`);
    return { compressor: suppliedPerMachine / netCop, cycling: 0, runtime: 1 };
  }
  const minimumCompressor = availablePower * minimum / netMinimumCop; // ✅ Eqs1312–1313 use the reduced Pfou_pc_brut.
  const cyclingRatio = loadingRatio / minimum;
  return { compressor: minimumCompressor * cyclingRatio,
    cycling: minimumCompressor * HEATING_DEQ_MIN * cyclingRatio * (1 - cyclingRatio) / dfou0Min, runtime: cyclingRatio }; // ✅ Eqs1312–1317.
}

interface HourCoreOperands {
  readonly absorbedPowerW: readonly (readonly number[])[];
  readonly control: PreparedHeatingControl;
  readonly compressor: CompressorControl;
  readonly identicalMachines: number;
  readonly requestedEnergyIncludingCarry: number;
  readonly upstreamC: number;
  readonly downstreamC: number;
  /** Eq1293 share of Pfou_pc_brut; zero when A 29750 blocks heating under a cooling request. */
  readonly availableFraction: number;
  /** Generation-management authorisation of the mode this hour (§8.17 Aut_ch / Aut_fr). */
  readonly authorized: boolean;
  /** Share of Waux,0 booked by this mode at zero load or outside limits (§8.23.3.7.6 Eqs1324–1325). */
  readonly idleShare: number;
}

export type ThermodynamicHourCoreInput =
  | (HourCoreOperands & { readonly mode: 'HEATING'; readonly spec: HeatingMatrixSpec;
      readonly usefulPerformance: readonly (readonly number[])[]; readonly limits: HeatingLimitView })
  | (HourCoreOperands & { readonly mode: 'COOLING'; readonly spec: CoolingMatrixSpec;
      readonly usefulPerformance: readonly (readonly number[])[]; readonly limits: CoolingLimitView });

/**
 * REQ-063 / REQ-083 / REQ-088. ✅ Annexe III §8.23.3.7, Eqs1283–1331: one hour of one mode of a
 * prepared matrix. In cooling « Le calcul … est identique, à ceci prêt que COP_LR est remplacé
 * par EER_LR » (A 29899, A 29966) and Eq1290 is Pabs_pc × EER_pc. The caller validated ownership
 * and finite request operands, and elects the Waux,0 share.
 */
export function calculateThermodynamicHourCore(input: ThermodynamicHourCoreInput) {
  const label = input.spec.label;
  if (input.spec.mode !== input.mode) throw new Error(`${label} hour mode ${input.mode} does not match its ${input.spec.mode} matrix.`);
  finite(label, 'idleShare', input.idleShare, 0, 1);
  const performanceName = input.mode === 'HEATING' ? 'COP' : 'EER';
  // ✅ §8.17.3.5.10.1/§8.23.3.1: generation supplies its operating temperatures;
  // each performance grid is interpolated independently at that point.
  const fullLoadPerformance = interpolateMatrix(input.spec, input.usefulPerformance, input.upstreamC, input.downstreamC);
  const fullLoadAbsorbedPower = interpolateMatrix(input.spec, input.absorbedPowerW, input.upstreamC, input.downstreamC);
  finite(label, `interpolated ${performanceName}`, fullLoadPerformance, Number.MIN_VALUE);
  finite(label, 'interpolated Pabs', fullLoadAbsorbedPower, Number.MIN_VALUE);
  const idle = input.control.idlePowerPerMachine;
  if (fullLoadAbsorbedPower <= idle) throw new Error(`${label} interpolated Pabs must exceed zero-load auxiliary power.`);
  const outsideLimits = input.mode === 'HEATING'
    ? heatingOutsideLimits(input.limits, input.upstreamC, input.downstreamC)
    : coolingOutsideLimits(input.limits, input.upstreamC, input.downstreamC);
  const modeShare = input.authorized ? input.availableFraction : 0;
  const availableFraction = outsideLimits ? 0 : modeShare;
  // ✅ §8.23.3.7.2: Pfou_pc_brut = Pabs_pc × COP_pc (heating) or × EER_pc (Eq1290, cooling).
  const fullLoadSuppliedPower = watts(fullLoadPerformance * fullLoadAbsorbedPower);
  finite(label, 'fullLoadSuppliedPower', fullLoadSuppliedPower, Number.MIN_VALUE);
  const availablePower = watts(fullLoadSuppliedPower * availableFraction);
  finite(label, 'availablePower', availablePower, 0);
  const requestedPerMachine = input.requestedEnergyIncludingCarry / input.identicalMachines / hours(1); // ✅ Eq1295.
  const suppliedPerMachine = Math.min(requestedPerMachine, availablePower);
  const loadingRatio = availablePower > 0 ? suppliedPerMachine / availablePower : 0;
  // ✅ §8.23.3.7.4 Eqs1303/1310/1317 retain full Waux0 under positive load. §8.23.3.7.6
  // Eqs1324/1325 book the idle Waux0 at zero load or outside limits, for the share the caller
  // elects from generation management (authorisation, season type, category, ECS time share).
  // AMB-167: the full Waux0 also when hot water took a part of the hour.
  const auxiliaryPerMachine = suppliedPerMachine > 0 ? idle : idle * input.idleShare;
  let compressorPerMachine = 0;
  let cyclingPerMachine = 0;
  let compressorRuntimeFraction = 0;
  const dfou0 = HEATING_EMITTER_DFOU0_MIN[input.compressor.emitterTypology];
  if (suppliedPerMachine > 0) {
    const fullCompressor = fullLoadAbsorbedPower - idle;
    if (input.compressor.kind === 'ON_OFF') {
      compressorPerMachine = fullCompressor * loadingRatio;
      cyclingPerMachine = fullCompressor * HEATING_DEQ_MIN * loadingRatio * (1 - loadingRatio) / dfou0; // ✅ Eqs1300–1303.
      compressorRuntimeFraction = availableFraction * loadingRatio;
    } else {
      const minimum = input.control.continuousMinimumLoadingRatio;
      const copRatio = input.control.continuousCopRatioAtMinimum;
      if (minimum === null || copRatio === null) throw new Error(`${label} missing prepared VARIABLE control.`);
      const part = variableCompressorAtPartLoad({ label, performanceName, minimum, copRatio, idle, fullLoadAbsorbedPower,
        availablePower, suppliedPerMachine, loadingRatio, dfou0Min: dfou0 });
      compressorPerMachine = part.compressor;
      cyclingPerMachine = part.cycling;
      compressorRuntimeFraction = availableFraction * part.runtime;
    }
  }
  return { fullLoadPerformance, fullLoadAbsorbedPower, fullLoadSuppliedPower, availablePower, availableFraction,
    outsideLimits, loadingRatio, compressorRuntimeFraction, suppliedPerMachine, compressorPerMachine,
    cyclingPerMachine, auxiliaryPerMachine };
}

export interface HeatingHourCoreInput {
  readonly spec: HeatingMatrixSpec;
  readonly usefulCop: readonly (readonly number[])[];
  readonly absorbedPowerW: readonly (readonly number[])[];
  readonly control: PreparedHeatingControl;
  readonly compressor: CompressorControl;
  readonly limits: HeatingLimitView;
  readonly identicalMachines: number;
  readonly requestedEnergyIncludingCarry: number;
  readonly upstreamC: number;
  readonly downstreamC: number;
  readonly availableFraction: number;
  readonly authorized: boolean;
}

/**
 * REQ-063 / REQ-083. ✅ Annexe III §8.23.3.7, Eqs1283–1336: one heating hour of a prepared
 * matrix. The mono-service or shared heating caller books Waux0 for its authorised share of
 * the machine-hour (Eq1324/Eq1325), exactly as before the mode-aware generalisation.
 */
export function calculateHeatingHourCore(input: HeatingHourCoreInput) {
  const { fullLoadPerformance, ...rest } = calculateThermodynamicHourCore({ mode: 'HEATING', spec: input.spec,
    usefulPerformance: input.usefulCop, absorbedPowerW: input.absorbedPowerW, control: input.control,
    compressor: input.compressor, limits: input.limits, identicalMachines: input.identicalMachines,
    requestedEnergyIncludingCarry: input.requestedEnergyIncludingCarry, upstreamC: input.upstreamC,
    downstreamC: input.downstreamC, availableFraction: input.availableFraction, authorized: input.authorized,
    idleShare: input.authorized ? input.availableFraction : 0 });
  return { fullLoadCop: fullLoadPerformance, ...rest };
}

/** Typed zero-based pivot COP/EER/Pabs lookup, e.g. for Waux0. */
export function pivotCell<T>(spec: MatrixSpecBase, values: readonly (readonly T[])[]): T {
  return values[spec.pivotRow][spec.pivotColumn];
}
