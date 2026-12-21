/**
 * AMB-067. The library uses exact decimal arithmetic for Bbio/DH comparisons.
 * This engineering convention leaves the thermal calculations in binary64.
 */
/** 🔧 @source AMB-067: attributed policy identity, not a regulatory parameter. */
export const BBIO_DH_PRECISION_POLICY = 'RAW_DECIMAL_HALF_UP' as const;

/** JSON-safe exact ratio; never serialize bigint or label an approximate number exact. */
export interface ExactRegulatoryValue {
  readonly numerator: string;
  readonly denominator: string;
}

export type RegulatoryIndicatorOperand =
  | { readonly representation: 'RAW_SHORTEST_DECIMAL'; readonly value: number }
  | { readonly representation: 'REPORTED_ONE_DECIMAL'; readonly value: number };

function ratio(numerator: bigint, denominator: bigint): ExactRegulatoryValue {
  if (denominator === 0n) throw new Error('Regulatory ratio denominator cannot be zero.');
  if (denominator < 0n) { numerator = -numerator; denominator = -denominator; }
  let a = numerator < 0n ? -numerator : numerator;
  let b = denominator;
  while (b !== 0n) { const remainder = a % b; a = b; b = remainder; }
  return Object.freeze({ numerator: (numerator / a).toString(), denominator: (denominator / a).toString() });
}

function assertExact(value: ExactRegulatoryValue): void {
  if (value === null || typeof value !== 'object' || typeof value.numerator !== 'string' ||
    !/^-?(0|[1-9]\d*)$/.test(value.numerator) || typeof value.denominator !== 'string' ||
    !/^[1-9]\d*$/.test(value.denominator)) {
    throw new Error('Bbio/DH exact carrier requires integer numerator and positive integer denominator strings.');
  }
}

/** Raw numeric API meaning is its shortest round-trip decimal, including exponent notation. */
export function decimal(value: number): ExactRegulatoryValue {
  if (!Number.isFinite(value)) throw new Error('Bbio/DH decimal operand must be finite.');
  const [mantissa, exponentText] = value.toString().split('e');
  const exponent = exponentText === undefined ? 0 : Number(exponentText);
  const negative = mantissa.startsWith('-');
  const unsigned = negative ? mantissa.slice(1) : mantissa;
  const [whole, fraction] = unsigned.split('.');
  const digits = fraction === undefined ? whole : whole + fraction;
  const scale = (fraction === undefined ? 0 : fraction.length) - exponent;
  const numerator = BigInt(digits) * (negative ? -1n : 1n);
  return scale >= 0 ? ratio(numerator, 10n ** BigInt(scale)) : ratio(numerator * 10n ** BigInt(-scale), 1n);
}

export function add(a: ExactRegulatoryValue, b: ExactRegulatoryValue): ExactRegulatoryValue {
  assertExact(a); assertExact(b);
  return ratio(BigInt(a.numerator) * BigInt(b.denominator) + BigInt(b.numerator) * BigInt(a.denominator),
    BigInt(a.denominator) * BigInt(b.denominator));
}
export function subtract(a: ExactRegulatoryValue, b: ExactRegulatoryValue): ExactRegulatoryValue {
  assertExact(a); assertExact(b);
  return add(a, { numerator: (-BigInt(b.numerator)).toString(), denominator: b.denominator });
}
export function multiply(a: ExactRegulatoryValue, b: ExactRegulatoryValue): ExactRegulatoryValue {
  assertExact(a); assertExact(b);
  return ratio(BigInt(a.numerator) * BigInt(b.numerator), BigInt(a.denominator) * BigInt(b.denominator));
}
export function divide(a: ExactRegulatoryValue, b: ExactRegulatoryValue): ExactRegulatoryValue {
  assertExact(a); assertExact(b);
  return ratio(BigInt(a.numerator) * BigInt(b.denominator), BigInt(a.denominator) * BigInt(b.numerator));
}
export function compare(a: ExactRegulatoryValue, b: ExactRegulatoryValue): number {
  assertExact(a); assertExact(b);
  const difference = BigInt(a.numerator) * BigInt(b.denominator) - BigInt(b.numerator) * BigInt(a.denominator);
  return difference < 0n ? -1 : difference > 0n ? 1 : 0;
}

/** Numeric projection only. Twenty decimal digits precede binary64 conversion; verdicts never use this approximation. */
export function project(value: ExactRegulatoryValue): number {
  assertExact(value);
  const n = BigInt(value.numerator);
  const d = BigInt(value.denominator);
  const negative = n < 0n;
  const magnitude = negative ? -n : n;
  if (magnitude === 0n) return 0;
  const exponent = magnitude.toString().length - d.toString().length;
  const scale = 20 - exponent;
  const digits = scale >= 0 ? magnitude * 10n ** BigInt(scale) / d : magnitude / (d * 10n ** BigInt(-scale));
  const result = Number(`${negative ? '-' : ''}${digits}e${-scale}`);
  if (!Number.isFinite(result)) throw new Error('Bbio/DH numeric projection is not finite.');
  return result;
}

/** Decimal nearest tenth; signed margin ties are away from zero, per AMB-067. */
export function report(value: ExactRegulatoryValue): number {
  assertExact(value);
  const n = BigInt(value.numerator);
  const d = BigInt(value.denominator);
  const magnitude = (n < 0n ? -n : n) * 10n;
  const tenths = magnitude / d + (2n * (magnitude % d) >= d ? 1n : 0n);
  return project(ratio(n < 0n ? -tenths : tenths, 10n));
}

export function rawOperand(operand: RegulatoryIndicatorOperand): ExactRegulatoryValue {
  if (operand === null || typeof operand !== 'object' || operand.representation !== 'RAW_SHORTEST_DECIMAL') {
    throw new Error('Bbio/DH compliance requires an explicit raw operand; reported-only values are unsupported.');
  }
  if (!Number.isFinite(operand.value) || operand.value < 0) throw new Error('Bbio/DH raw indicator must be finite and nonnegative.');
  return decimal(operand.value);
}

export function compareIndicator(operand: RegulatoryIndicatorOperand, maximum: ExactRegulatoryValue) {
  const raw = rawOperand(operand);
  if (compare(maximum, decimal(0)) <= 0) throw new Error('Bbio/DH maximum must be positive.');
  const marginExact = subtract(maximum, raw);
  const marginPercentExact = multiply(divide(marginExact, maximum), decimal(100));
  return {
    value: operand.value, threshold: report(maximum), isCompliant: compare(raw, maximum) <= 0,
    margin: project(marginExact), marginPercent: project(marginPercentExact),
    exactThreshold: maximum, precisionPolicy: BBIO_DH_PRECISION_POLICY,
    reportedValue: report(raw), reportedMargin: report(marginExact), reportedMarginPercent: report(marginPercentExact),
  };
}

/** Exact Sref weighting of already-owned part ceilings; no numerical area sum is reparsed. */
export function weightedBbioCeiling(parts: readonly { area: number; exactThreshold: ExactRegulatoryValue }[]): ExactRegulatoryValue {
  if (parts.length === 0 || parts.some(part => !Number.isFinite(part.area) || part.area <= 0)) {
    throw new Error('Weighted Bbio ceiling requires nonempty positive finite part areas.');
  }
  const area = parts.map(part => decimal(part.area)).reduce(add, decimal(0));
  return divide(parts.map(part => multiply(decimal(part.area), part.exactThreshold)).reduce(add, decimal(0)), area);
}
