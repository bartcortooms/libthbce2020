/**
 * Annexe IV §1.5.1 explicit-loss and §1.5.2 table b factors for unheated attics.
 *
 * The selector consumes explicit source-shaped inputs only. It does not infer
 * insulation, geometry, ventilation class, or a missing coefficient.
 *
 * REQ-022
 * AMB-022
 * AMB-035
 */

import { calculateUnheatedBufferLossReduction, type UnheatedBufferLossInput } from './unheated-buffer-reduction.js';
import type { Watts, WattsPerKelvin } from '../../utils/units.js';

declare const RESOLVED_ATTIC_B_FACTOR_TYPE: unique symbol;

export type AtticInsulationState = 'INSULATED' | 'NON_INSULATED';
export type AtticUsageFamily = 'MI' | 'LC' | 'TERTIARY';

export interface ExplicitAtticRatioSource {
  kind: 'EXPLICIT_RATIO';
  aiuOverAue: number;
}

export interface AtticAreaRatioSource {
  kind: 'ATTRIBUTABLE_AREAS';
  aiuArea: number;
  aueArea: number;
}

export type AtticRatioSource = ExplicitAtticRatioSource | AtticAreaRatioSource;

export interface ExplicitAtticUvSource {
  kind: 'EXPLICIT_UV';
  uvUe: number;
}

export interface AtticTable6UvSource {
  kind: 'TABLE_6';
  usageFamily: AtticUsageFamily;
  ao: number;
  ac: number;
}

export type AtticUvSource = ExplicitAtticUvSource | AtticTable6UvSource;

export interface AtticBFactorSelectorInput {
  buildingId: string;
  atticId: string;
  aiuInsulation: AtticInsulationState;
  aueInsulation: AtticInsulationState;
  ratioSource: AtticRatioSource;
  uvSource: AtticUvSource;
}

/** ✅ §1.5.1 Formulas4–6; Annexe III §5.4.3.2.2 Eqs110–111. */
export interface AtticBFactorLossInput {
  buildingId: string;
  /** Identifier of the roof component below the attic. */
  atticId: string;
  kind: 'UNHEATED_ATTIC';
  solarized: false;
  dhwHeatRejection: Watts;
  /** Complete attributable attic-wide balance, not one component's partial H/Q. */
  losses: UnheatedBufferLossInput;
}

export type AtticBFactorInputErrorCode =
  | 'MISSING_ATTIC_AIU_INSULATION_STATE'
  | 'MISSING_ATTIC_AUE_INSULATION_STATE'
  | 'MISSING_ATTIC_RATIO_SOURCE'
  | 'MISSING_ATTIC_UV_SOURCE'
  | 'INVALID_ATTIC_OWNER'
  | 'INVALID_ATTIC_CLASSIFICATION'
  | 'UNSUPPORTED_ATTIC_HEAT_REJECTION'
  | 'CONFLICTING_ATTIC_METHODS'
  | 'INVALID_ATTIC_AIU_INSULATION_STATE'
  | 'INVALID_ATTIC_AUE_INSULATION_STATE'
  | 'INVALID_ATTIC_RATIO_SOURCE'
  | 'CONFLICTING_ATTIC_RATIO_SOURCES'
  | 'INVALID_ATTIC_UV_SOURCE'
  | 'CONFLICTING_ATTIC_UV_SOURCES'
  | 'UNSUPPORTED_ATTIC_USAGE_FAMILY'
  | 'UNASSIGNED_ATTIC_TABLE6_BOUNDARY'
  | 'UNSUPPORTED_ATTIC_UV_INTERPOLATION'
  | 'ATTIC_UV_OUT_OF_RANGE';

export class AtticBFactorInputError extends Error {
  readonly name = 'AtticBFactorInputError';

  constructor(
    readonly code: AtticBFactorInputErrorCode,
    readonly buildingId: string,
    readonly atticId: string,
    readonly field: string,
    detail: string
  ) {
    super(
      `Building ${buildingId}, attic ${atticId}: ${field} ${detail} ` +
        `[${code}]`
    );
  }
}

interface AtticBFactorToken {
  readonly value: number;
  readonly [RESOLVED_ATTIC_B_FACTOR_TYPE]: true;
}

export interface SelectedAtticBFactor extends AtticBFactorToken {
  readonly source: 'DEFAULT_TABLE';
  readonly tableId: 2 | 3 | 4 | 5;
  readonly ratioIntervalId: string;
  readonly uvUe: number;
}

export interface CalculatedAtticBFactor extends AtticBFactorToken {
  readonly source: 'EXPLICIT_LOSS_BALANCE';
  readonly heatedToBufferLoss: WattsPerKelvin;
  readonly bufferToExteriorLoss: WattsPerKelvin;
}

export type ResolvedAtticBFactor = SelectedAtticBFactor | CalculatedAtticBFactor;

interface IssuedAtticBFactor {
  value: number;
  buildingId: string;
  atticId: string;
}

const issuedAtticBFactors = new WeakMap<
  ResolvedAtticBFactor,
  IssuedAtticBFactor
>();

interface Rational {
  numerator: bigint;
  denominator: bigint;
}

interface RatioInterval {
  id: string;
  upper: number | null;
}

/**
 * @source ✅ Arrêté du 4 août 2021, Annexe IV §1.5.2, Tables 2–5: Uv,ue columns in W/(m².K).
 * Exact printed anchors; JORF 15 August 2021 pp.1517/1519–1521 (printed22/24–26).
 */
const UV_UE_ANCHORS = [0, 0.3, 1.5, 3, 7, 9] as const;

/**
 * @source ✅ Arrêté du 4 août 2021, Annexe IV §1.5.2, Tables 2–5: dimensionless Aiu/Aue rows.
 * JORF pp.1517/1519–1521 (printed22/24–26): inclusive upper bounds,
 * exclusive preceding bounds, then >50; one discrete row, never ratio interpolation (REQ-022).
 */
const RATIO_INTERVALS: readonly RatioInterval[] = [
  { id: 'le-0.25', upper: 0.25 },
  { id: '0.25-to-0.50', upper: 0.5 },
  { id: '0.50-to-0.75', upper: 0.75 },
  { id: '0.75-to-1.00', upper: 1 },
  { id: '1.00-to-1.25', upper: 1.25 },
  { id: '1.25-to-2.00', upper: 2 },
  { id: '2.00-to-2.50', upper: 2.5 },
  { id: '2.50-to-3.00', upper: 3 },
  { id: '3.00-to-3.50', upper: 3.5 },
  { id: '3.50-to-4.00', upper: 4 },
  { id: '4.00-to-6.00', upper: 6 },
  { id: '6.00-to-8.00', upper: 8 },
  { id: '8.00-to-10.0', upper: 10 },
  { id: '10.0-to-25.0', upper: 25 },
  { id: '25.0-to-50.0', upper: 50 },
  { id: 'gt-50.0', upper: null },
] as const;

type TableId = 2 | 3 | 4 | 5;
type AtticBTable = readonly (readonly number[])[];

/**
 * @source ✅ Arrêté du 4 août 2021, Annexe IV §1.5.2, Tables 2–5: dimensionless b cells.
 * JORF pp.1517/1519–1521 (printed22/24–26); rows RATIO_INTERVALS, columns UV_UE_ANCHORS.
 * Aue/Aiu insulation: 2 non-insulated/insulated, 3 non-insulated/non-insulated,
 * 4 insulated/non-insulated, 5 insulated/insulated.
 * AMB-035 remains unresolved: only Tables3/5 permit intermediate Uv,ue under its provisional contract.
 */
const TABLES: Readonly<Record<TableId, AtticBTable>> = {
  2: [
    [0.95, 0.95, 1, 1, 1, 1],
    [0.95, 0.95, 0.95, 0.95, 1, 1],
    [0.9, 0.95, 0.95, 0.95, 0.95, 1],
    [0.85, 0.9, 0.9, 0.95, 0.95, 0.95],
    [0.85, 0.9, 0.9, 0.9, 0.95, 0.95],
    [0.8, 0.8, 0.85, 0.9, 0.9, 0.95],
    [0.75, 0.8, 0.8, 0.85, 0.9, 0.9],
    [0.7, 0.75, 0.8, 0.85, 0.9, 0.9],
    [0.65, 0.75, 0.75, 0.8, 0.85, 0.9],
    [0.65, 0.7, 0.75, 0.8, 0.85, 0.9],
    [0.55, 0.6, 0.65, 0.7, 0.8, 0.85],
    [0.45, 0.55, 0.6, 0.65, 0.75, 0.8],
    [0.4, 0.5, 0.5, 0.6, 0.7, 0.75],
    [0.35, 0.4, 0.45, 0.5, 0.6, 0.7],
    [0.2, 0.25, 0.3, 0.35, 0.45, 0.5],
    [0.1, 0.15, 0.15, 0.2, 0.25, 0.3],
  ],
  3: [
    [0.8, 0.85, 0.85, 0.9, 0.95, 0.95],
    [0.65, 0.75, 0.75, 0.8, 0.85, 0.9],
    [0.55, 0.65, 0.7, 0.75, 0.8, 0.85],
    [0.5, 0.55, 0.6, 0.7, 0.75, 0.8],
    [0.45, 0.5, 0.55, 0.65, 0.7, 0.8],
    [0.35, 0.4, 0.45, 0.5, 0.6, 0.7],
    [0.3, 0.35, 0.4, 0.45, 0.55, 0.65],
    [0.25, 0.3, 0.35, 0.4, 0.5, 0.6],
    [0.2, 0.3, 0.3, 0.4, 0.5, 0.55],
    [0.2, 0.25, 0.3, 0.35, 0.45, 0.5],
    [0.15, 0.2, 0.2, 0.25, 0.35, 0.4],
    [0.1, 0.15, 0.15, 0.2, 0.3, 0.35],
    [0.1, 0.1, 0.15, 0.2, 0.25, 0.3],
    [0.05, 0.1, 0.1, 0.15, 0.2, 0.25],
    [0.05, 0.05, 0.05, 0.05, 0.1, 0.15],
    [0, 0, 0, 0.05, 0.05, 0.05],
  ],
  4: [
    [0.35, 0.5, 0.6, 0.65, 0.75, 0.85],
    [0.2, 0.35, 0.45, 0.5, 0.6, 0.7],
    [0.15, 0.25, 0.35, 0.4, 0.5, 0.65],
    [0.15, 0.2, 0.25, 0.35, 0.4, 0.55],
    [0.1, 0.15, 0.25, 0.3, 0.35, 0.5],
    [0.05, 0.1, 0.15, 0.2, 0.25, 0.4],
    [0.05, 0.1, 0.15, 0.15, 0.2, 0.35],
    [0.05, 0.1, 0.1, 0.15, 0.2, 0.3],
    [0.05, 0.05, 0.1, 0.1, 0.15, 0.25],
    [0.05, 0.05, 0.1, 0.1, 0.15, 0.25],
    [0, 0.05, 0.05, 0.05, 0.1, 0.2],
    [0, 0.05, 0.05, 0.05, 0.1, 0.15],
    [0, 0.05, 0.05, 0.05, 0.05, 0.1],
    [0, 0, 0.05, 0.05, 0.05, 0.1],
    [0, 0, 0, 0, 0, 0.05],
    [0, 0, 0, 0, 0, 0],
  ],
  5: [
    [0.8, 0.9, 0.9, 0.95, 0.95, 0.95],
    [0.65, 0.8, 0.85, 0.85, 0.9, 0.95],
    [0.55, 0.7, 0.75, 0.8, 0.85, 0.9],
    [0.5, 0.65, 0.7, 0.75, 0.85, 0.9],
    [0.45, 0.6, 0.65, 0.75, 0.8, 0.9],
    [0.35, 0.45, 0.55, 0.65, 0.7, 0.8],
    [0.3, 0.4, 0.5, 0.55, 0.65, 0.8],
    [0.25, 0.35, 0.45, 0.55, 0.6, 0.75],
    [0.2, 0.35, 0.4, 0.5, 0.6, 0.7],
    [0.2, 0.3, 0.4, 0.45, 0.55, 0.7],
    [0.15, 0.25, 0.3, 0.35, 0.45, 0.6],
    [0.1, 0.2, 0.25, 0.3, 0.4, 0.55],
    [0.1, 0.15, 0.2, 0.25, 0.35, 0.45],
    [0.05, 0.1, 0.15, 0.2, 0.25, 0.4],
    [0.05, 0.05, 0.1, 0.1, 0.15, 0.25],
    [0, 0.05, 0.05, 0.05, 0.05, 0.1],
  ],
};

function knownOwner(value: unknown): string {
  return typeof value === 'string' && value.trim().length > 0 ? value : '<unknown>';
}

function receivedOwner(value: unknown): string {
  return typeof value === 'string' ? JSON.stringify(value) : String(value);
}

function owner(value: unknown, field: 'buildingId' | 'atticId', counterpart: unknown): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new AtticBFactorInputError(
      'INVALID_ATTIC_OWNER',
      field === 'buildingId' ? '<missing>' : knownOwner(counterpart),
      field === 'atticId' ? '<missing>' : knownOwner(counterpart),
      field,
      `must be a non-empty string; received ${receivedOwner(value)}.`
    );
  }
  return value;
}

function rationalFromNumber(value: number): Rational {
  const text = value.toString().toLowerCase();
  const [coefficient, exponentText] = text.split('e');
  const exponent = exponentText === undefined ? 0 : Number(exponentText);
  const negative = coefficient.startsWith('-');
  const unsigned = negative ? coefficient.slice(1) : coefficient;
  const [integerDigits, fractionalDigits = ''] = unsigned.split('.');
  const digits = `${integerDigits}${fractionalDigits}`;
  const scale = exponent - fractionalDigits.length;
  let numerator = BigInt(digits);
  if (negative) numerator = -numerator;
  if (scale >= 0) {
    return { numerator: numerator * (10n ** BigInt(scale)), denominator: 1n };
  }
  return { numerator, denominator: 10n ** BigInt(-scale) };
}

function compare(left: Rational, right: Rational): number {
  const difference =
    left.numerator * right.denominator - right.numerator * left.denominator;
  return difference < 0n ? -1 : difference > 0n ? 1 : 0;
}

function subtract(left: Rational, right: Rational): Rational {
  return {
    numerator:
      left.numerator * right.denominator -
      right.numerator * left.denominator,
    denominator: left.denominator * right.denominator,
  };
}

function add(left: Rational, right: Rational): Rational {
  return {
    numerator:
      left.numerator * right.denominator +
      right.numerator * left.denominator,
    denominator: left.denominator * right.denominator,
  };
}

function multiply(left: Rational, right: Rational): Rational {
  return {
    numerator: left.numerator * right.numerator,
    denominator: left.denominator * right.denominator,
  };
}

function divide(left: Rational, right: Rational): Rational {
  if (right.numerator === 0n) {
    throw new Error('Cannot divide an exact attic-selector rational by zero.');
  }
  const sign = right.numerator < 0n ? -1n : 1n;
  return {
    numerator: left.numerator * right.denominator * sign,
    denominator: left.denominator * right.numerator * sign,
  };
}

function toNumber(value: Rational): number {
  return Number(value.numerator) / Number(value.denominator);
}

function requireFinite(
  value: unknown,
  input: Pick<AtticBFactorSelectorInput, 'buildingId' | 'atticId'>,
  field: string,
  code: AtticBFactorInputErrorCode
): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new AtticBFactorInputError(
      code,
      input.buildingId,
      input.atticId,
      field,
      `must be a finite number; received ${String(value)}.`
    );
  }
  return value;
}

function requirePositive(
  value: unknown,
  input: Pick<AtticBFactorSelectorInput, 'buildingId' | 'atticId'>,
  field: string,
  code: AtticBFactorInputErrorCode
): number {
  const finite = requireFinite(value, input, field, code);
  if (finite <= 0) {
    throw new AtticBFactorInputError(
      code,
      input.buildingId,
      input.atticId,
      field,
      `must be greater than zero; received ${finite}.`
    );
  }
  return finite;
}

function requireInsulationState(
  value: unknown,
  field: 'aiuInsulation' | 'aueInsulation',
  input: Pick<AtticBFactorSelectorInput, 'buildingId' | 'atticId'>
): AtticInsulationState {
  if (value === undefined) {
    throw new AtticBFactorInputError(
      field === 'aiuInsulation'
        ? 'MISSING_ATTIC_AIU_INSULATION_STATE'
        : 'MISSING_ATTIC_AUE_INSULATION_STATE',
      input.buildingId,
      input.atticId,
      field,
      'is required; no insulation state may be inferred.'
    );
  }
  if (value !== 'INSULATED' && value !== 'NON_INSULATED') {
    throw new AtticBFactorInputError(
      field === 'aiuInsulation'
        ? 'INVALID_ATTIC_AIU_INSULATION_STATE'
        : 'INVALID_ATTIC_AUE_INSULATION_STATE',
      input.buildingId,
      input.atticId,
      field,
      `must be INSULATED or NON_INSULATED; received ${String(value)}.`
    );
  }
  return value;
}

function hasOwn(value: object, field: string): boolean {
  return Object.prototype.hasOwnProperty.call(value, field);
}

function resolveRatio(
  source: unknown,
  input: Pick<AtticBFactorSelectorInput, 'buildingId' | 'atticId'>
): Rational {
  if (source === undefined) {
    throw new AtticBFactorInputError(
      'MISSING_ATTIC_RATIO_SOURCE',
      input.buildingId,
      input.atticId,
      'ratioSource',
      'is required as either an explicit Aiu/Aue ratio or attributable positive areas.'
    );
  }
  if (typeof source !== 'object' || source === null || Array.isArray(source)) {
    throw new AtticBFactorInputError(
      'INVALID_ATTIC_RATIO_SOURCE',
      input.buildingId,
      input.atticId,
      'ratioSource',
      'must be a typed ratio-source object.'
    );
  }
  const record = source as Record<string, unknown>;
  const declaresRatio = hasOwn(record, 'aiuOverAue');
  const declaresAreas = hasOwn(record, 'aiuArea') || hasOwn(record, 'aueArea');
  if (declaresRatio && declaresAreas) {
    throw new AtticBFactorInputError(
      'CONFLICTING_ATTIC_RATIO_SOURCES',
      input.buildingId,
      input.atticId,
      'ratioSource',
      'declares both an explicit ratio and attributable areas.'
    );
  }
  if (record.kind === 'EXPLICIT_RATIO' && declaresRatio && !declaresAreas) {
    return rationalFromNumber(
      requirePositive(
        record.aiuOverAue,
        input,
        'ratioSource.aiuOverAue',
        'INVALID_ATTIC_RATIO_SOURCE'
      )
    );
  }
  if (record.kind === 'ATTRIBUTABLE_AREAS' && declaresAreas && !declaresRatio) {
    if (!hasOwn(record, 'aiuArea') || !hasOwn(record, 'aueArea')) {
      throw new AtticBFactorInputError(
        'INVALID_ATTIC_RATIO_SOURCE',
        input.buildingId,
        input.atticId,
        'ratioSource',
        'must declare both aiuArea and aueArea.'
      );
    }
    const aiu = requirePositive(
      record.aiuArea,
      input,
      'ratioSource.aiuArea',
      'INVALID_ATTIC_RATIO_SOURCE'
    );
    const aue = requirePositive(
      record.aueArea,
      input,
      'ratioSource.aueArea',
      'INVALID_ATTIC_RATIO_SOURCE'
    );
    return divide(rationalFromNumber(aiu), rationalFromNumber(aue));
  }
  throw new AtticBFactorInputError(
    'INVALID_ATTIC_RATIO_SOURCE',
    input.buildingId,
    input.atticId,
    'ratioSource',
    `has an invalid discriminator or field set; received kind=${String(record.kind)}.`
  );
}

function resolveUvUe(
  source: unknown,
  input: Pick<AtticBFactorSelectorInput, 'buildingId' | 'atticId'>
): Rational {
  if (source === undefined) {
    throw new AtticBFactorInputError(
      'MISSING_ATTIC_UV_SOURCE',
      input.buildingId,
      input.atticId,
      'uvSource',
      'is required as either explicit Uv,ue or a complete Table-6 derivation.'
    );
  }
  if (typeof source !== 'object' || source === null || Array.isArray(source)) {
    throw new AtticBFactorInputError(
      'INVALID_ATTIC_UV_SOURCE',
      input.buildingId,
      input.atticId,
      'uvSource',
      'must be a typed UV-source object.'
    );
  }
  const record = source as Record<string, unknown>;
  const declaresUv = hasOwn(record, 'uvUe');
  const declaresTable6 =
    hasOwn(record, 'usageFamily') || hasOwn(record, 'ao') || hasOwn(record, 'ac');
  if (declaresUv && declaresTable6) {
    throw new AtticBFactorInputError(
      'CONFLICTING_ATTIC_UV_SOURCES',
      input.buildingId,
      input.atticId,
      'uvSource',
      'declares both explicit Uv,ue and Table-6 inputs.'
    );
  }
  if (record.kind === 'EXPLICIT_UV' && declaresUv && !declaresTable6) {
    const uvUe = requireFinite(
      record.uvUe,
      input,
      'uvSource.uvUe',
      'INVALID_ATTIC_UV_SOURCE'
    );
    if (uvUe < 0 || uvUe > 9) {
      throw new AtticBFactorInputError(
        'ATTIC_UV_OUT_OF_RANGE',
        input.buildingId,
        input.atticId,
        'uvSource.uvUe',
        `must be within the source table domain [0, 9]; received ${uvUe}.`
      );
    }
    return rationalFromNumber(uvUe);
  }
  if (record.kind !== 'TABLE_6' || declaresUv) {
    throw new AtticBFactorInputError(
      'INVALID_ATTIC_UV_SOURCE',
      input.buildingId,
      input.atticId,
      'uvSource',
      `has an invalid discriminator or field set; received kind=${String(record.kind)}.`
    );
  }
  if (
    !hasOwn(record, 'usageFamily') ||
    !hasOwn(record, 'ao') ||
    !hasOwn(record, 'ac')
  ) {
    throw new AtticBFactorInputError(
      'INVALID_ATTIC_UV_SOURCE',
      input.buildingId,
      input.atticId,
      'uvSource',
      'must declare usageFamily, ao, and ac for Table 6.'
    );
  }
  if (record.usageFamily === 'TERTIARY') {
    throw new AtticBFactorInputError(
      'UNSUPPORTED_ATTIC_USAGE_FAMILY',
      input.buildingId,
      input.atticId,
      'uvSource.usageFamily',
      'has no Table-6 attic row for TERTIARY usage.'
    );
  }
  if (record.usageFamily !== 'MI' && record.usageFamily !== 'LC') {
    throw new AtticBFactorInputError(
      'INVALID_ATTIC_UV_SOURCE',
      input.buildingId,
      input.atticId,
      'uvSource.usageFamily',
      `must be MI, LC, or TERTIARY; received ${String(record.usageFamily)}.`
    );
  }
  const ao = requireFinite(
    record.ao,
    input,
    'uvSource.ao',
    'INVALID_ATTIC_UV_SOURCE'
  );
  if (ao < 0) {
    throw new AtticBFactorInputError(
      'INVALID_ATTIC_UV_SOURCE',
      input.buildingId,
      input.atticId,
      'uvSource.ao',
      `must be non-negative; received ${ao}.`
    );
  }
  const ac = requirePositive(
    record.ac,
    input,
    'uvSource.ac',
    'INVALID_ATTIC_UV_SOURCE'
  );
  const aoOverAc = divide(rationalFromNumber(ao), rationalFromNumber(ac));
  const lower = rationalFromNumber(0.0003);
  const upper = rationalFromNumber(0.003);
  if (compare(aoOverAc, lower) === 0 || compare(aoOverAc, upper) === 0) {
    throw new AtticBFactorInputError(
      'UNASSIGNED_ATTIC_TABLE6_BOUNDARY',
      input.buildingId,
      input.atticId,
      'uvSource.ao/ac',
      `equals an unassigned printed boundary (${toNumber(aoOverAc)}).`
    );
  }
  if (compare(aoOverAc, lower) < 0) return rationalFromNumber(0.3);
  if (compare(aoOverAc, upper) < 0) return rationalFromNumber(3);
  return rationalFromNumber(9);
}

function selectTable(
  aiuInsulation: AtticInsulationState,
  aueInsulation: AtticInsulationState
): TableId {
  if (aiuInsulation === 'INSULATED' && aueInsulation === 'NON_INSULATED') return 2;
  if (aiuInsulation === 'NON_INSULATED' && aueInsulation === 'NON_INSULATED') return 3;
  if (aiuInsulation === 'NON_INSULATED' && aueInsulation === 'INSULATED') return 4;
  return 5;
}

function selectRatioRow(ratio: Rational): { rowIndex: number; intervalId: string } {
  for (const [rowIndex, interval] of RATIO_INTERVALS.entries()) {
    if (
      interval.upper === null ||
      compare(ratio, rationalFromNumber(interval.upper)) <= 0
    ) {
      return { rowIndex, intervalId: interval.id };
    }
  }
  throw new Error('The exhaustive Annexe IV attic ratio intervals were not exhaustive.');
}

function selectTableValue(
  tableId: TableId,
  rowIndex: number,
  uvUe: Rational,
  input: Pick<AtticBFactorSelectorInput, 'buildingId' | 'atticId'>
): number {
  const anchorIndex = UV_UE_ANCHORS.findIndex(
    (anchor) => compare(uvUe, rationalFromNumber(anchor)) === 0
  );
  if (anchorIndex >= 0) {
    return TABLES[tableId][rowIndex][anchorIndex];
  }
  if (tableId === 2 || tableId === 4) {
    throw new AtticBFactorInputError(
      'UNSUPPORTED_ATTIC_UV_INTERPOLATION',
      input.buildingId,
      input.atticId,
      'uvSource.uvUe',
      `must equal one of [${UV_UE_ANCHORS.join(', ')}] for Table ${tableId}; ` +
        `received ${toNumber(uvUe)}.`
    );
  }

  for (let index = 0; index < UV_UE_ANCHORS.length - 1; index += 1) {
    const lower = rationalFromNumber(UV_UE_ANCHORS[index]);
    const upper = rationalFromNumber(UV_UE_ANCHORS[index + 1]);
    if (compare(uvUe, lower) > 0 && compare(uvUe, upper) < 0) {
      const position = divide(subtract(uvUe, lower), subtract(upper, lower));
      const lowerValue = rationalFromNumber(TABLES[tableId][rowIndex][index]);
      const upperValue = rationalFromNumber(TABLES[tableId][rowIndex][index + 1]);
      return toNumber(
        add(lowerValue, multiply(subtract(upperValue, lowerValue), position))
      );
    }
  }
  throw new AtticBFactorInputError(
    'ATTIC_UV_OUT_OF_RANGE',
    input.buildingId,
    input.atticId,
    'uvSource.uvUe',
    `is outside the source table domain [0, 9]; received ${toNumber(uvUe)}.`
  );
}

export function selectAtticBFactor(
  declaredInput: AtticBFactorSelectorInput
): SelectedAtticBFactor {
  const rawInput =
    typeof declaredInput === 'object' &&
    declaredInput !== null &&
    !Array.isArray(declaredInput)
      ? (declaredInput as Partial<AtticBFactorSelectorInput>)
      : {};
  const buildingId = owner(rawInput.buildingId, 'buildingId', rawInput.atticId);
  const atticId = owner(rawInput.atticId, 'atticId', rawInput.buildingId);
  const input = { buildingId, atticId };
  if ('losses' in rawInput) {
    throw new AtticBFactorInputError('CONFLICTING_ATTIC_METHODS', buildingId, atticId, 'losses',
      'cannot accompany a table-selector request; select the explicit-loss method deliberately.');
  }
  const aiuInsulation = requireInsulationState(
    rawInput.aiuInsulation,
    'aiuInsulation',
    input
  );
  const aueInsulation = requireInsulationState(
    rawInput.aueInsulation,
    'aueInsulation',
    input
  );
  const ratio = resolveRatio(
    rawInput.ratioSource,
    input
  );
  const uvUe = resolveUvUe(
    rawInput.uvSource,
    input
  );
  const tableId = selectTable(aiuInsulation, aueInsulation);
  const { rowIndex, intervalId } = selectRatioRow(ratio);
  const value = selectTableValue(tableId, rowIndex, uvUe, input);
  if (!Number.isFinite(value) || value < 0 || value > 1) {
    throw new Error(
      `Annexe IV Table ${tableId} produced invalid b=${value} for ` +
        `building ${buildingId}, attic ${atticId}.`
    );
  }
  const resolved = Object.freeze({
    source: 'DEFAULT_TABLE',
    value,
    tableId,
    ratioIntervalId: intervalId,
    uvUe: toNumber(uvUe),
  }) as unknown as SelectedAtticBFactor;
  issuedAtticBFactors.set(resolved, { value, buildingId, atticId });
  return resolved;
}

/**
 * ✅ Preferred Annexe IV §1.5.1 Formula4, with complete Formula5/6 H/Q.
 * Explicit non-solarized/zero-rejection classification preserves prior b at
 * the constant hourly boundary (Annexe III Eqs110–111). REQ-022.
 * No geometry producer, table fallback, additional film or numeric bypass.
 */
export function calculateAtticBFactorFromLosses(declaredInput: AtticBFactorLossInput): CalculatedAtticBFactor {
  if (typeof declaredInput !== 'object' || declaredInput === null || Array.isArray(declaredInput)) {
    throw new Error('Explicit attic losses require an authored input declaration.');
  }
  const buildingId = owner(declaredInput.buildingId, 'buildingId', declaredInput.atticId);
  const atticId = owner(declaredInput.atticId, 'atticId', declaredInput.buildingId);
  if (declaredInput.kind !== 'UNHEATED_ATTIC' || declaredInput.solarized !== false) {
    throw new AtticBFactorInputError('INVALID_ATTIC_CLASSIFICATION', buildingId, atticId, 'kind/solarized',
      'requires an explicitly non-solarized UNHEATED_ATTIC.');
  }
  if (declaredInput.dhwHeatRejection !== 0) {
    throw new AtticBFactorInputError('UNSUPPORTED_ATTIC_HEAT_REJECTION', buildingId, atticId, 'dhwHeatRejection',
      'requires explicit zero for the constant attic reduction.');
  }
  for (const field of ['aiuInsulation', 'aueInsulation', 'ratioSource', 'uvSource', 'bFactor', 'atticBFactor'] as const) {
    if (field in declaredInput) {
      throw new AtticBFactorInputError('CONFLICTING_ATTIC_METHODS', buildingId, atticId, field,
        'conflicts with the explicit complete-loss method.');
    }
  }
  const losses = calculateUnheatedBufferLossReduction(declaredInput.losses, `Building ${buildingId}, attic ${atticId}`);
  const resolved = Object.freeze({
    source: 'EXPLICIT_LOSS_BALANCE', value: losses.b,
    heatedToBufferLoss: losses.heatedToBufferLoss, bufferToExteriorLoss: losses.bufferToExteriorLoss,
  }) as unknown as CalculatedAtticBFactor;
  issuedAtticBFactors.set(resolved, { value: losses.b, buildingId, atticId });
  return resolved;
}

export function resolvedAtticBFactorValue(
  resolved: ResolvedAtticBFactor | undefined,
  expectedOwner: Pick<AtticBFactorSelectorInput, 'buildingId' | 'atticId'>,
  context: string
): number {
  const issued =
    resolved !== undefined && typeof resolved === 'object' && resolved !== null
      ? issuedAtticBFactors.get(resolved)
      : undefined;
  if (issued === undefined) {
    throw new Error(
      `${context} requires the exact b-factor token object returned by selectAtticBFactor or calculateAtticBFactorFromLosses; ` +
        'a direct numeric assignment, forged object, or copied token cannot satisfy the attic selector contract.'
    );
  }
  if (
    issued.buildingId !== expectedOwner.buildingId ||
    issued.atticId !== expectedOwner.atticId
  ) {
    throw new Error(
      `${context} carries a b-factor token issued for building ${issued.buildingId}, ` +
        `attic ${issued.atticId}; expected building ${expectedOwner.buildingId}, ` +
        `attic ${expectedOwner.atticId}. Attic b-factor tokens cannot be reused across owners.`
    );
  }
  return issued.value;
}
