/**
 * Engineering convention for the first hour (AMB-039).
 * Solve only unspecified physical predecessors. The caller freezes the actual
 * first hour and preserves every source-prescribed initial counter/history.
 */
import { bbioCalculatedWater, type BbioCalculatedWater } from './dh-moisture.js';
import {
  type Kelvin, type KilogramsPerKilogram, type KilogramsPerCubicMeter,
  kelvin, kilogramsPerCubicMeter, isValidTemperature,
  TemperatureRangeError,
} from '../../utils/units.js';

export interface DhExtractionStartupState {
  readonly air: Kelvin;
  readonly resolution: Kelvin;
  readonly mass: Kelvin;
  readonly groupHumidity: KilogramsPerKilogram | BbioCalculatedWater;
}

export interface DhStationaryStartupState extends DhExtractionStartupState {
  /** VMC DF Eq564 density, distinct from moisture-corrected group density. */
  readonly previousSupplyDensity: KilogramsPerCubicMeter;
}

export interface DhExtractionStartupResidual {
  readonly air: number;
  readonly resolution: number;
  readonly mass: number;
  readonly groupHumidity: number;
}

export interface DhStationaryStartupResidual extends DhExtractionStartupResidual {
  readonly previousSupplyDensity: number;
}

interface StartupStartDiagnostic<S, R> {
  readonly seed: S;
  /** Where the search began, if the first hour from the seed itself reached a temperature that cannot exist. */
  readonly movedStart?: S;
  readonly state: S;
  readonly iterations: number;
  readonly evaluations: number;
  /** Signed F(state)-state in K, kg/kg, kg/m³ respectively. */
  readonly residual: R;
  readonly scaledResidualNorm: number;
  readonly scaledNewtonCorrectionNorm: number;
}

export interface DhStartupResult<S, R> {
  readonly state: S;
  readonly provenance: 'engineering:first-hour-stationary-boundary';
  readonly diagnostics: {
    readonly starts: readonly StartupStartDiagnostic<S, R>[];
    readonly absoluteTolerances: R;
    readonly maximumScaledStartDisagreement: number;
    /** Local Jacobian/residual and supplied-start agreement do not prove global uniqueness. */
    readonly localVerificationOnly: true;
  };
}

export type DhStationaryStartupStartDiagnostic = StartupStartDiagnostic<DhStationaryStartupState, DhStationaryStartupResidual>;
export type DhStationaryStartupResult = DhStartupResult<DhStationaryStartupState, DhStationaryStartupResidual>;
export type DhExtractionStartupResult = DhStartupResult<DhExtractionStartupState, DhExtractionStartupResidual>;

type Vector = number[];
/** @source 🔧 Numerical coordinate scales only: K, kg/kg, kg/m³; no physical seed. */
const SCALES: Readonly<Vector> = [1, 1, 1, .01, 1];
/** @source 🔧 Fixed numerical resolution, set before reference comparison; native units. */
const TOLERANCES: Readonly<Vector> = [1e-7, 1e-7, 1e-7, 1e-10, 1e-9];
/** @source 🔧 Bounded nonlinear solve and line search; neither advances physical time. */
const MAX_ITERATIONS = 60;
/** @source 🔧 At most 24 halvings of a Newton step, without clipping a physical state. */
const MAX_BACKTRACKS = 24;
/**
 * @source 🔧 AMB-039. A seed far from the setpoint can ask for so much heat in its one hour that the water passes 100 °C.
 * It then begins halfway to the mean of all seeds, at most so many times. Distinct seeds stay distinct.
 */
const MAX_SEED_MOVES = 4;
/** @source 🔧 Relative forward-difference step for the actual-coordinate residual Jacobian. */
const DIFFERENCE_STEP = 1e-6;
/** @source 🔧 Relative numerical pivot threshold, after row scaling. */
const PIVOT_THRESHOLD = 1e-10;
/** @source 🔧 Multi-start comparison allowance in units of fixed numerical tolerance. */
const AGREEMENT_TOLERANCES = 10;

/** AMB-368: no room gets drier than the outdoor air, which the altitude can take to 0 − 0.0025 × 900 / 1000 = −0.00225 kg/kg (pp. 31–32). The rest is for rounding. */
const LEAST_WATER = -0.0023;

function raw(state: DhStationaryStartupState): Vector {
  if (state === undefined || state === null) throw new Error('DH stationary startup requires a complete five-component state.');
  return [state.air, state.resolution, state.mass, state.groupHumidity, state.previousSupplyDensity];
}

function admissible(values: readonly number[]): boolean {
  // Convert the three temperatures to Celsius for the shared range check.
  return values.length === 5 && values.every(Number.isFinite) &&
    values.slice(0, 3).every(value => isValidTemperature(value - 273.15)) &&
    values[3] >= LEAST_WATER && values[4] > 0;
}

function checkedState(values: Vector, context: string): DhStationaryStartupState {
  if (!admissible(values)) {
    throw new Error(`DH stationary startup ${context} is inadmissible: finite thermal-domain Kelvin, kg/kg not below ${LEAST_WATER} and positive kg/m³ required; received ${JSON.stringify(values)}.`);
  }
  return Object.freeze({ air: kelvin(values[0]), resolution: kelvin(values[1]), mass: kelvin(values[2]),
    groupHumidity: bbioCalculatedWater(values[3]), previousSupplyDensity: kilogramsPerCubicMeter(values[4]) });
}

function residualRecord(values: readonly number[]): DhStationaryStartupResidual {
  return { air: values[0], resolution: values[1], mass: values[2],
    groupHumidity: values[3], previousSupplyDensity: values[4] };
}

/** Local actual-coordinate linear solve, with scaled partial pivoting and a residual check. */
function solveLinear(source: readonly (readonly number[])[], sourceRhs: readonly number[]): Vector {
  const dimension = sourceRhs.length;
  const matrix = source.map(row => [...row]);
  const rhs = [...sourceRhs];
  const rowScales = matrix.map(row => Math.max(...row.map(value => Math.abs(value))));
  if (matrix.some(row => row.some(value => !Number.isFinite(value))) || rowScales.some(value => value === 0) ||
      rhs.some(value => !Number.isFinite(value))) {
    throw new Error('DH stationary startup has a singular or non-finite local Jacobian; a locally isolated solution is not established.');
  }
  for (let column = 0; column < dimension; column++) {
    let pivot = column;
    for (let row = column + 1; row < dimension; row++) {
      if (Math.abs(matrix[row][column]) / rowScales[row] > Math.abs(matrix[pivot][column]) / rowScales[pivot]) pivot = row;
    }
    if (Math.abs(matrix[pivot][column]) <= PIVOT_THRESHOLD * rowScales[pivot]) {
      throw new Error('DH stationary startup has a singular or ill-conditioned local Jacobian; a locally isolated solution is not established.');
    }
    [matrix[column], matrix[pivot]] = [matrix[pivot], matrix[column]];
    [rhs[column], rhs[pivot]] = [rhs[pivot], rhs[column]];
    [rowScales[column], rowScales[pivot]] = [rowScales[pivot], rowScales[column]];
    for (let row = column + 1; row < dimension; row++) {
      const multiplier = matrix[row][column] / matrix[column][column];
      matrix[row][column] = 0;
      for (let inner = column + 1; inner < dimension; inner++) matrix[row][inner] -= multiplier * matrix[column][inner];
      rhs[row] -= multiplier * rhs[column];
    }
  }
  const solution: Vector = Array.from({ length: dimension }, () => 0);
  for (let row = dimension - 1; row >= 0; row--) {
    let remainder = rhs[row];
    for (let column = row + 1; column < dimension; column++) remainder -= matrix[row][column] * solution[column];
    solution[row] = remainder / matrix[row][row];
  }
  if (solution.some(value => !Number.isFinite(value))) throw new Error('DH stationary startup Newton correction is non-finite.');
  for (let row = 0; row < dimension; row++) {
    const terms = source[row].map((coefficient, column) => coefficient * solution[column]);
    const error = terms.reduce((sum, value) => sum + value, 0) - sourceRhs[row];
    const scale = Math.max(1, Math.abs(sourceRhs[row]) + terms.reduce((sum, value) => sum + Math.abs(value), 0));
    if (Math.abs(error) > 256 * Number.EPSILON * scale) throw new Error('DH stationary startup linear solve failed its backward-error check.');
  }
  return solution;
}

/**
 * @source 🔧 AMB-039. Solve for a stationary state under first-hour conditions.
 * Numerical seeds are starting guesses, never accepted physical initial values.
 * Every supplied distinct start must converge and agree. A nonsingular local
 * Jacobian and multi-start agreement are bounded checks, not global uniqueness.
 *
 * The callback must be deterministic/pure and freeze first-hour forcings and
 * source-prescribed histories. Each call receives a frozen copy of the five
 * unknowns. A trial that reaches a temperature outside the valid range is no
 * state of the house: a start moves towards the mean of the seeds and a step
 * gets shorter. If that does not help, and for every other callback error, the
 * error propagates; no physical fallback is attempted.
 */
export function solveDhStationaryStartup(
  initialNumericalSeeds: readonly DhStationaryStartupState[],
  evaluateFrozenFirstHour: (state: Readonly<DhStationaryStartupState>) => DhStationaryStartupState
): DhStationaryStartupResult {
  return solveStartup(initialNumericalSeeds, evaluateFrozenFirstHour,
    { raw, checkedState, admissible, residualRecord, scales: SCALES, tolerances: TOLERANCES });
}

function extractionRaw(state: DhExtractionStartupState): Vector {
  if (state === undefined || state === null) throw new Error('DH extraction startup requires a complete four-component state.');
  return [state.air, state.resolution, state.mass, state.groupHumidity];
}
function extractionAdmissible(values: readonly number[]): boolean {
  return values.length === 4 && values.every(Number.isFinite) &&
    values.slice(0, 3).every(value => isValidTemperature(value - 273.15)) && values[3] >= LEAST_WATER;
}
function checkedExtractionState(values: Vector, context: string): DhExtractionStartupState {
  if (!extractionAdmissible(values)) throw new Error(`DH extraction startup ${context} is inadmissible: finite thermal-domain Kelvin and kg/kg not below ${LEAST_WATER} required; received ${JSON.stringify(values)}.`);
  return Object.freeze({ air: kelvin(values[0]), resolution: kelvin(values[1]), mass: kelvin(values[2]),
    groupHumidity: bbioCalculatedWater(values[3]) });
}
function extractionResidualRecord(values: readonly number[]): DhExtractionStartupResidual {
  return { air: values[0], resolution: values[1], mass: values[2], groupHumidity: values[3] };
}

/**
 * REQ-054; AMB-039: same engineering first-hour policy on the four actual
 * extraction-only predecessors. No supply circuit or dummy density coordinate.
 * @source 🔧 Stationarity is an engineering choice where the method supplies no initializer.
 */
export function solveDhExtractionStartup(
  initialNumericalSeeds: readonly DhExtractionStartupState[],
  evaluateFrozenFirstHour: (state: Readonly<DhExtractionStartupState>) => DhExtractionStartupState
): DhExtractionStartupResult {
  return solveStartup(initialNumericalSeeds, evaluateFrozenFirstHour,
    { raw: extractionRaw, checkedState: checkedExtractionState, admissible: extractionAdmissible,
      residualRecord: extractionResidualRecord, scales: SCALES.slice(0, 4), tolerances: TOLERANCES.slice(0, 4) });
}

/** The result, or the error if a temperature was reached that cannot exist. Every other error propagates. */
function possible<T>(calculate: () => T): T | TemperatureRangeError {
  try { return calculate(); }
  catch (error) {
    if (error instanceof TemperatureRangeError) return error;
    throw error;
  }
}

/** The first of so many points from which the hour can be calculated. If there is none, the error of the first. */
function firstPossible(attempts: number, pointOf: (attempt: number) => Vector, evaluate: (point: Vector) => Vector) {
  let first: TemperatureRangeError | undefined;
  for (let attempt = 0; attempt < attempts; attempt++) {
    const point = pointOf(attempt);
    const residual = possible(() => evaluate(point));
    if (!(residual instanceof TemperatureRangeError)) return { attempt, point, residual };
    first ??= residual;
  }
  throw first!;
}

function solveStartup<S, R>(
  initialNumericalSeeds: readonly S[], evaluateFrozenFirstHour: (state: Readonly<S>) => S,
  coordinates: { raw: (state: S) => Vector; checkedState: (values: Vector, context: string) => S;
    admissible: (values: readonly number[]) => boolean; residualRecord: (values: readonly number[]) => R;
    scales: readonly number[]; tolerances: readonly number[] }
): DhStartupResult<S, R> {
  const { raw, checkedState, admissible, residualRecord, scales, tolerances } = coordinates;
  const dimension = scales.length;
  // Magnitudes measure numerical error; physical signs are never altered.
  const norm = (values: readonly number[]) => Math.max(...values.map((value, index) =>
    Math.abs(value) * scales[index] / tolerances[index]));
  if (!Array.isArray(initialNumericalSeeds) || initialNumericalSeeds.length < 2 || typeof evaluateFrozenFirstHour !== 'function') {
    throw new Error('DH stationary startup requires at least two distinct explicit numerical seeds and a frozen-first-hour evaluator.');
  }
  const seeds = initialNumericalSeeds.map((seed, index) => checkedState(raw(seed), `numerical seed ${index}`));
  // The fourth coordinate. A caller's own water is never negative; only the state that is looked for can be (AMB-368).
  if (seeds.some(seed => raw(seed)[3] < 0)) throw new Error('DH stationary startup numerical seeds need a nonnegative humidity in kg/kg.');
  if (new Set(seeds.map(seed => JSON.stringify(raw(seed)))).size !== seeds.length) {
    throw new Error('DH stationary startup numerical seeds must be distinct for multi-start verification.');
  }
  const middle = scales.map((scale, index) =>
    seeds.reduce((sum, seed) => sum + raw(seed)[index], 0) / seeds.length / scale);
  const starts = seeds.map((seed, startIndex): StartupStartDiagnostic<S, R> => {
    let evaluations = 0;
    const evaluate = (point: Vector): Vector => {
      const state = checkedState(point.map((value, index) => value * scales[index]) as Vector, `trial for start ${startIndex}`);
      const next = checkedState(raw(evaluateFrozenFirstHour(state)), `evaluator output for start ${startIndex}`);
      evaluations++;
      return raw(next).map((value, index) => value / scales[index] - point[index]) as Vector;
    };
    const seedPoint = raw(seed).map((value, index) => value / scales[index]) as Vector;
    const start = firstPossible(MAX_SEED_MOVES + 1, move =>
      seedPoint.map((value, index) => value + (1 - 2 ** -move) * (middle[index] - value)) as Vector, evaluate);
    const movedStart = start.attempt === 0 ? undefined
      : checkedState(start.point.map((value, index) => value * scales[index]) as Vector, `moved start ${startIndex}`);
    let { point, residual } = start;
    for (let iteration = 0; iteration <= MAX_ITERATIONS; iteration++) {
      const jacobian = Array.from({ length: dimension }, () => Array.from({ length: dimension }, () => 0));
      for (let column = 0; column < dimension; column++) {
        const h = DIFFERENCE_STEP * Math.max(1, Math.abs(point[column]));
        const shiftedBy = (step: number) => point.map((value, index) => index === column ? value + step : value) as Vector;
        const forward = admissible(shiftedBy(h).map((value, index) => value * scales[index]));
        const { point: probe, residual: shifted } = forward
          ? firstPossible(2, side => shiftedBy(side === 0 ? h : -h), evaluate)
          : firstPossible(1, () => shiftedBy(-h), evaluate);
        const step = probe[column] - point[column];
        for (let row = 0; row < dimension; row++) jacobian[row][column] = (shifted[row] - residual[row]) / step;
      }
      const correction = solveLinear(jacobian, residual.map(value => -value));
      const residualNorm = norm(residual);
      const correctionNorm = norm(correction);
      if (residualNorm <= 1 && correctionNorm <= 1) {
        const verified = evaluate(point);
        if (norm(verified) > 1 || norm(verified.map((value, index) => value - residual[index])) > 1) {
          throw new Error('DH stationary startup frozen evaluator is not repeatable at the accepted state.');
        }
        return { seed, ...(movedStart === undefined ? {} : { movedStart }), state: checkedState(point.map((value, index) => value * scales[index]) as Vector, 'accepted state'),
          iterations: iteration, evaluations, residual: residualRecord(verified.map((value, index) => value * scales[index])),
          scaledResidualNorm: norm(verified), scaledNewtonCorrectionNorm: correctionNorm };
      }
      if (iteration === MAX_ITERATIONS) break;
      let accepted: { point: Vector; residual: Vector } | undefined;
      for (let backtrack = 0; backtrack < MAX_BACKTRACKS; backtrack++) {
        const factor = 2 ** -backtrack;
        const trial = point.map((value, index) => value + factor * correction[index]) as Vector;
        if (!admissible(trial.map((value, index) => value * scales[index]))) continue;
        const next = possible(() => evaluate(trial));
        if (!(next instanceof TemperatureRangeError) && norm(next) < residualNorm) {
          accepted = { point: trial, residual: next };
          break;
        }
      }
      if (accepted === undefined) throw new Error(`DH stationary startup did not converge for numerical start ${startIndex}: no admissible residual-reducing Newton step.`);
      point = accepted.point;
      residual = accepted.residual;
    }
    throw new Error(`DH stationary startup did not converge within ${MAX_ITERATIONS} iterations for numerical start ${startIndex}.`);
  });
  const state = starts[0].state;
  const first = raw(state);
  const maximumScaledStartDisagreement = Math.max(...starts.map(start =>
    norm(raw(start.state).map((value, index) => (value - first[index]) / scales[index]))));
  if (maximumScaledStartDisagreement > AGREEMENT_TOLERANCES) {
    throw new Error(`DH stationary startup solutions disagree across numerical starts (${maximumScaledStartDisagreement} tolerance units); uniqueness is not established.`);
  }
  return { state, provenance: 'engineering:first-hour-stationary-boundary',
    diagnostics: { starts, absoluteTolerances: residualRecord(tolerances), maximumScaledStartDisagreement, localVerificationOnly: true } };
}
