/**
 * Source-shaped envelope transmission inputs for the 3-node RC model.
 *
 * The U-values accepted here are the declared, already-assembled values used
 * directly by Annexe III Eqs. 210 and 295. They are not layer conductivities,
 * core-only transmittances, or values awaiting surface-film manipulation.
 *
 * The one source-defined transformation between a declared opaque `U_k` and
 * the `U_k,β` of Eq. 295 is Annexe III §5.17.3.4 (`uValueAtInclination`): the
 * `Incl_k` film pair is removed, the pair of the paroi's real inclination
 * class is re-added, and the two horizontal classes are linearly interpolated
 * against the vertical one between β1..β4. At a paroi's own canonical
 * inclination it is the identity. REQ-038.
 */

import type {
  Area,
  Length,
  LinearThermalTransmittance,
  ThermalConductance,
  ThermalTransmittance,
} from '../../utils/units.js';
import { getRawValue, wattsPerKelvin } from '../../utils/units.js';

declare const declaredOpaqueUValueBrand: unique symbol;
declare const declaredBayUValueBrand: unique symbol;
declare const thermalReductionFactorBrand: unique symbol;

/** Declared assembled U_k,beta consumed directly by Eq. 295. */
export type DeclaredOpaqueUValue = ThermalTransmittance & {
  readonly [declaredOpaqueUValueBrand]: 'declared-assembled-opaque-u-value';
};

/** Declared assembled Usp/Uap consumed directly by Eq. 210. */
export type DeclaredBayUValue = ThermalTransmittance & {
  readonly [declaredBayUValueBrand]: 'declared-assembled-bay-u-value';
};

/** Source-defined b_therm multiplier (dimensionless). */
export type ThermalReductionFactor = number & {
  readonly [thermalReductionFactorBrand]: 'thermal-reduction-factor';
};

export interface OpaqueTransmissionComponent {
  kind: 'opaque';
  id: string;
  area: Area;
  uKBeta: DeclaredOpaqueUValue;
  bTherm: ThermalReductionFactor;
}

export interface BayTransmissionComponent {
  kind: 'bay';
  id: string;
  area: Area;
  uSp: DeclaredBayUValue;
  /** Required whenever uApFraction is non-zero. */
  uAp?: DeclaredBayUValue;
  /** Effective Uap weight from Eq. 210 or Eq. 211, in [0, 1]. */
  uApFraction: number;
  bTherm: ThermalReductionFactor;
}

export interface LinearBridgeTransmissionComponent {
  kind: 'linear-bridge';
  id: string;
  length: Length;
  psi: LinearThermalTransmittance;
  bTherm: ThermalReductionFactor;
}

export type EnvelopeTransmissionComponent =
  | OpaqueTransmissionComponent
  | BayTransmissionComponent
  | LinearBridgeTransmissionComponent;

export interface EnvelopeTransmissionCoefficients {
  /** Eq. 295 opaque-surface contribution. */
  HTH_k: ThermalConductance;
  /** Eq. 304/307 linear-bridge contribution. */
  HTH_pt: ThermalConductance;
  /** Eq. 210/257 bay contribution. */
  HTH_b: ThermalConductance;
}

function requirePositiveFinite(value: number, label: string): number {
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`${label} must be positive and finite; received ${value}.`);
  }
  return value;
}

function requireNonNegativeFinite(value: number, label: string): number {
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`${label} must be non-negative and finite; received ${value}.`);
  }
  return value;
}

function requireDeclaredUValue(value: number, label: string): number {
  // Annexe III §§5.10.2 and 5.17.2 define assembled Usp/Uap and
  // U_k,beta on [0, +infinity). Keep zero valid at this source boundary;
  // equations which divide by a U-value must validate their narrower domain.
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new Error(
      `${label} must be a non-negative finite declared U-value; received ${value}.`
    );
  }
  return value;
}

/**
 * Annexe III Table 48 `Incl_k`: « 1: parois verticale, 2 : paroi horizontale
 * flux ascendant, 3 : paroi horizontale flux descendant ».
 */
export type OpaqueInclinationClass = 1 | 2 | 3;

/**
 * Annexe III §5.17.3.4 film pair removed from / re-added to `U_k` by class:
 * « Si Incl_k = 1 Rth_k = 1/U_k − 0,17 ; Sinon si Incl_k = 2 Rth_k = 1/U_k
 * − 0,14 ; Sinon si Incl_k = 3 Rth_k = 1/U_k − 0,21 » and
 * « U_vert,k = 1/(Rth_k + 0,17) ; U_horiz,asc,k = 1/(Rth_k + 0,14) ;
 * U_horiz,des,k = 1/(Rth_k + 0,21) ». ✅ Annexe III §5.17.3.4.
 * @units m²·K/W
 */
export const INCLINATION_CLASS_SURFACE_RESISTANCE: Readonly<
  Record<OpaqueInclinationClass, number>
> = { 1: 0.17, 2: 0.14, 3: 0.21 };

/**
 * Annexe III Table 48 inclination thresholds, in degrees from the horizontal:
 * β1 = 30 (« en-dessous de laquelle on considère la paroi horizontale flux
 * ascendant »), β2 = 60 (« au-dessus de laquelle on considère la paroi
 * verticale »), β3 = 120 (« en-dessous de laquelle on considère la paroi
 * verticale »), β4 = 150 (« au-dessus de laquelle on considère la paroi
 * horizontale flux descendant »). ✅ Annexe III §5.17.2 Table 48 (JOE
 * extraction rows; the scenario extraction omits the four rows).
 * @units degrees
 */
export const OPAQUE_INCLINATION_THRESHOLDS = {
  beta1: 30,
  beta2: 60,
  beta3: 120,
  beta4: 150,
} as const;

function requireInclinationClass(value: unknown, context: string): OpaqueInclinationClass {
  if (value === 1 || value === 2 || value === 3) return value;
  throw new Error(
    `${context} Incl_k must be 1 (vertical), 2 (horizontal, upward flux) or 3 ` +
      `(horizontal, downward flux); received ${String(value)}.`
  );
}

/**
 * Section 5.17.3.4 uses 1/(Rth_k + film(target)) for each inclination class.
 */
function uAtInclinationClass(
  rth: number,
  target: OpaqueInclinationClass,
  declared: number,
  incl: OpaqueInclinationClass,
  context: string
): number {
  const total = rth + INCLINATION_CLASS_SURFACE_RESISTANCE[target];
  if (total <= 0) {
    throw new Error(
      `${context}: declared U_k=${declared} W/(m²·K) with Incl_k=${incl} gives ` +
        `Rth_k=${rth.toFixed(4)} m²·K/W, which has no §5.17.3.4 image at ` +
        `inclination class ${target} (Rth_k + ${INCLINATION_CLASS_SURFACE_RESISTANCE[target]} ≤ 0).`
    );
  }
  return 1 / total;
}

/**
 * Annexe III §5.17.3.4: `U_k,β` of Eq. 295 from the declared `U_k`, its
 * declared class `Incl_k` and the real inclination `β` (degrees; 0° =
 * horizontal facing up, 90° = vertical, 180° = horizontal facing down).
 *
 * `Rth_k = 1/U_k − film(Incl_k)`; `U_vert = 1/(Rth_k + 0,17)`,
 * `U_horiz,asc = 1/(Rth_k + 0,14)`, `U_horiz,des = 1/(Rth_k + 0,21)`; then
 * by β: `[0, β1)` → `U_horiz,asc`; `[β1, β2)` → Eq. 294 interpolation between
 * `U_horiz,asc` and `U_vert`; `[β2, β3)` → `U_vert`; `[β3, β4)` → the
 * symmetric interpolation between `U_vert` and `U_horiz,des`; `[β4, 180]` →
 * `U_horiz,des`.
 *
 * A declared `U_k = 0` (source-valid, REQ-003) stays 0 at every β. A
 * declared `U_k` so large that `Rth_k + film(target) ≤ 0` has no §5.17.3.4
 * image for that target class and fails fast; at a paroi's own class this
 * cannot happen (the removed and re-added films are equal).
 */
export function uValueAtInclination(
  uK: number,
  inclK: OpaqueInclinationClass,
  betaDegrees: number,
  context: string
): number {
  const declared = requireDeclaredUValue(uK, `${context} U_k`);
  const incl = requireInclinationClass(inclK, context);
  if (!Number.isFinite(betaDegrees) || betaDegrees < 0 || betaDegrees > 180) {
    throw new Error(
      `${context} inclination β must be within [0°, 180°] from the horizontal; ` +
        `received ${betaDegrees}.`
    );
  }
  if (declared === 0) return 0;

  const rth = 1 / declared - INCLINATION_CLASS_SURFACE_RESISTANCE[incl];

  const { beta1, beta2, beta3, beta4 } = OPAQUE_INCLINATION_THRESHOLDS;
  if (betaDegrees < beta1) return uAtInclinationClass(rth, 2, declared, incl, context);
  if (betaDegrees < beta2) {
    // Eq. 294.
    const uVert = uAtInclinationClass(rth, 1, declared, incl, context);
    const uAsc = uAtInclinationClass(rth, 2, declared, incl, context);
    return (
      ((uVert - uAsc) / (beta2 - beta1)) * betaDegrees +
      (beta2 * uAsc - beta1 * uVert) / (beta2 - beta1)
    );
  }
  if (betaDegrees < beta3) return uAtInclinationClass(rth, 1, declared, incl, context);
  if (betaDegrees < beta4) {
    // The printed descending-side formula « (U_vert − U_horiz,des)/(β4 − β3)·β
    // + (β4·U_horiz,des − β3·U_vert)/(β4 − β3) » evaluates to U_horiz,des at β3
    // and U_vert at β4 in BOTH extractions — the reverse of the classes it
    // joins, and discontinuous with the two bands beside it. Figure 64 and the
    // symmetric Eq. 294 fix the intent: U_vert at β3, U_horiz,des at β4.
    // Recorded in REQ-038; no licensed paroi lies in [β3, β4).
    const uVert = uAtInclinationClass(rth, 1, declared, incl, context);
    const uDes = uAtInclinationClass(rth, 3, declared, incl, context);
    return (
      ((uDes - uVert) / (beta4 - beta3)) * betaDegrees +
      (beta4 * uVert - beta3 * uDes) / (beta4 - beta3)
    );
  }
  return uAtInclinationClass(rth, 3, declared, incl, context);
}

export function declaredOpaqueUValue(
  value: ThermalTransmittance | number,
  context: string
): DeclaredOpaqueUValue {
  return requireDeclaredUValue(value, `${context} U_k,beta`) as DeclaredOpaqueUValue;
}

export function declaredBayUValue(
  value: ThermalTransmittance | number,
  context: string
): DeclaredBayUValue {
  return requireDeclaredUValue(value, `${context} Usp/Uap`) as DeclaredBayUValue;
}

export function thermalReductionFactor(value: number, context: string): ThermalReductionFactor {
  // Eqs. 110-126 permit negative buffer-space factors; the solarized branch
  // reaches -15. Preserve that source domain instead of clamping it.
  if (!Number.isFinite(value) || value < -15 || value > 1) {
    throw new Error(`${context} b_therm must be finite and within [-15, 1]; received ${value}.`);
  }
  return value as ThermalReductionFactor;
}

function requireFraction(value: number, context: string): number {
  if (!Number.isFinite(value) || value < 0 || value > 1) {
    throw new Error(`${context} Uap fraction must be finite and within [0, 1]; received ${value}.`);
  }
  return value;
}

/** Eq. 295: HTH_k = sum(A_k,beta * b_therm,k,beta * U_k,beta). */
export function calculateOpaqueTransmission(
  component: OpaqueTransmissionComponent
): ThermalConductance {
  const area = requirePositiveFinite(component.area, `Opaque ${component.id} area`);
  const uKBeta = requireNonNegativeFinite(
    component.uKBeta,
    `Opaque ${component.id} U_k,beta`
  );
  const bTherm = thermalReductionFactor(component.bTherm, `Opaque ${component.id}`);
  return wattsPerKelvin(area * uKBeta * bTherm);
}

/** Eq. 210 (and Eq. 211's effective weight): direct Usp/Uap blend. */
export function calculateBayTransmission(component: BayTransmissionComponent): ThermalConductance {
  const area = requirePositiveFinite(component.area, `Bay ${component.id} area`);
  const fraction = requireFraction(component.uApFraction, `Bay ${component.id}`);
  if (fraction > 0 && component.uAp === undefined) {
    throw new Error(
      `Bay ${component.id} has Uap fraction ${fraction} but no declared assembled Uap value. ` +
        'Eq. 210/211 cannot be evaluated without Uap when protection contributes.'
    );
  }

  const uSp = requireNonNegativeFinite(component.uSp, `Bay ${component.id} Usp`);
  const bTherm = thermalReductionFactor(component.bTherm, `Bay ${component.id}`);
  const effectiveU =
    fraction === 0
      ? uSp
      : (1 - fraction) * uSp +
        fraction *
          requireNonNegativeFinite(
            component.uAp as DeclaredBayUValue,
            `Bay ${component.id} Uap`
          );
  return wattsPerKelvin(area * bTherm * effectiveU);
}

/** Eqs. 304 and 307: HTH_pt = sum(L_l * b_therm,l * psi_l). */
export function calculateLinearBridgeTransmission(
  component: LinearBridgeTransmissionComponent
): ThermalConductance {
  const length = requirePositiveFinite(
    component.length,
    `Linear bridge ${component.id} length`
  );
  // Annexe III §5.19.2 gives psi_l the domain [0, +infinity); zero remains a
  // valid declared value. Negative HTH_pt can still result from a source-valid
  // negative b_therm and must not be clamped after multiplication.
  const psi = requireNonNegativeFinite(component.psi, `Linear bridge ${component.id} psi`);
  const bTherm = thermalReductionFactor(component.bTherm, `Linear bridge ${component.id}`);
  return wattsPerKelvin(length * psi * bTherm);
}

/** Assemble the exact bay, opaque, and linear-bridge paths without film edits. */
export function calculateEnvelopeTransmission(
  components: readonly EnvelopeTransmissionComponent[]
): EnvelopeTransmissionCoefficients {
  let opaque = 0;
  let bridges = 0;
  let bays = 0;

  for (const component of components) {
    switch (component.kind) {
      case 'opaque':
        opaque += getRawValue(calculateOpaqueTransmission(component));
        break;
      case 'bay':
        bays += getRawValue(calculateBayTransmission(component));
        break;
      case 'linear-bridge':
        bridges += getRawValue(calculateLinearBridgeTransmission(component));
        break;
      default: {
        const malformed = component as { kind?: unknown; id?: unknown };
        throw new Error(
          `Unsupported envelope transmission component kind=${String(malformed.kind)} ` +
            `(id=${String(malformed.id)}). Exact transmission assembly cannot omit it.`
        );
      }
    }
  }

  return {
    HTH_k: wattsPerKelvin(opaque),
    HTH_pt: wattsPerKelvin(bridges),
    HTH_b: wattsPerKelvin(bays),
  };
}
