/**
 * Th-Bat surface resistances and the declared opaque U-value they assemble.
 *
 * Annexe III Table 48 takes `U_k` (« Coefficient de transmission thermique
 * de la paroi k ») as an INPUT. Annexe IV (Th-Bat) is the method that
 * produces it: §4.3.1.2.1.1 Formule 238 `U_c = 1 / (R_si + R + R_se)` with
 * `R = Σ R_i` the layer sum, and §1.3.2 Tableau 1 (repeated as §4.3.1.1.3.1
 * Tableau 62) the surface resistances by heat-flow direction and boundary.
 * The film pairs are the same 0.17 / 0.14 / 0.21 that Annexe III §5.17.3.4
 * removes and re-adds by `Incl_k` in `uValueAtInclination`.
 *
 * A layer-only resistance (what a design tool displays as `1/R`) is NOT a
 * declared `U_k`; it must cross this function first. There is no default
 * direction or boundary: both are explicit, and the assembly fails fast
 * otherwise. REQ-038.
 */

import { wattsPerSquareMeterKelvin, type WattsPerSquareMeterKelvin } from '../../utils/units.js';
import type { SourceAnnotation } from '../source-traceability.js';

/**
 * Heat-flow direction of Annexe IV §1.3.2 Tableau 1 (≡ Annexe III `Incl_k`):
 * - HORIZONTAL: « Paroi verticale (Inclinaison > 60°) » — `Incl_k = 1`
 * - UPWARD: « Paroi Horizontale … flux ascendant » — `Incl_k = 2`
 * - DOWNWARD: « Paroi Horizontale … flux descendant » — `Incl_k = 3`
 */
export type OpaqueHeatFlowDirection = 'HORIZONTAL' | 'UPWARD' | 'DOWNWARD';

/**
 * Boundary the opaque surface gives onto, which selects the OUTER film:
 * - EXTERIOR: « l'extérieur, un passage ouvert, un local ouvert » — `R_se`
 * - UNHEATED_SPACE: Tableau 1 note (2) « Si la paroi donne sur un autre local
 *   non chauffé, un comble ou un vide sanitaire, Rsi s'applique des deux
 *   côtés » — `R_si` on both faces
 * - GROUND: Annexe IV §4.3.1.2.2.1.2 Formule 243
 *   `d_t = w + λ_s (R_si + R_f + R_se)` with `R_si, R_se` « déterminées selon
 *   le paragraphe 4.3.1.1.3 » — the exterior pair
 */
export type OpaqueBoundary = 'EXTERIOR' | 'UNHEATED_SPACE' | 'GROUND';

/**
 * Interior surface resistance R_si by heat-flow direction.
 * @source ✅ Annexe IV, Section 1.3.2, Tableau 1 (and §4.3.1.1.3.1 Tableau 62)
 * @units m²·K/W
 * @value HORIZONTAL 0.13; UPWARD 0.10; DOWNWARD 0.17
 */
export const OPAQUE_INTERIOR_SURFACE_RESISTANCE_TRACED = {
  value: { HORIZONTAL: 0.13, UPWARD: 0.1, DOWNWARD: 0.17 } as const,
  source: {
    type: '✅',
    reference: 'Annexe IV',
    section: '1.3.2 Tableau 1',
    units: 'm²·K/W',
    value: 'Rsi: vertical 0.13; horizontal flux ascendant 0.10; flux descendant 0.17',
  } as SourceAnnotation,
};

/**
 * Exterior surface resistance R_se (« Paroi donnant sur l'extérieur »).
 * @source ✅ Annexe IV, Section 1.3.2, Tableau 1 (and §4.3.1.1.3.1 Tableau 62)
 * @units m²·K/W
 * @value 0.04
 */
export const OPAQUE_EXTERIOR_SURFACE_RESISTANCE_TRACED = {
  value: 0.04,
  source: {
    type: '✅',
    reference: 'Annexe IV',
    section: '1.3.2 Tableau 1',
    units: 'm²·K/W',
    value: 0.04,
  } as SourceAnnotation,
};

/** @source ✅ Annexe IV, Section 1.3.2, Tableau 1 — alias of OPAQUE_INTERIOR_SURFACE_RESISTANCE_TRACED */
const RSI = OPAQUE_INTERIOR_SURFACE_RESISTANCE_TRACED.value;
/** @source ✅ Annexe IV, Section 1.3.2, Tableau 1 — alias of OPAQUE_EXTERIOR_SURFACE_RESISTANCE_TRACED */
const RSE = OPAQUE_EXTERIOR_SURFACE_RESISTANCE_TRACED.value;

function requireDirection(direction: unknown, context: string): OpaqueHeatFlowDirection {
  if (direction === 'HORIZONTAL' || direction === 'UPWARD' || direction === 'DOWNWARD') {
    return direction;
  }
  throw new Error(
    `${context}: opaque heat-flow direction must be HORIZONTAL, UPWARD or DOWNWARD ` +
      `(Annexe IV Tableau 1 row); received ${String(direction)}.`
  );
}

function requireBoundary(boundary: unknown, context: string): OpaqueBoundary {
  if (boundary === 'EXTERIOR' || boundary === 'UNHEATED_SPACE' || boundary === 'GROUND') {
    return boundary;
  }
  throw new Error(
    `${context}: opaque boundary must be EXTERIOR, UNHEATED_SPACE or GROUND ` +
      `(Annexe IV Tableau 1 column / note 2 / Formule 243); received ${String(boundary)}.`
  );
}

/**
 * `R_si + R_se` for one surface, in m²·K/W (Annexe IV Tableau 1).
 *
 * EXTERIOR and GROUND: `R_si(direction) + R_se`; UNHEATED_SPACE: `2·R_si`.
 */
export function opaqueSurfaceResistanceSum(
  direction: OpaqueHeatFlowDirection,
  boundary: OpaqueBoundary,
  context = 'Opaque surface'
): number {
  const rsi = RSI[requireDirection(direction, context)];
  switch (requireBoundary(boundary, context)) {
    case 'EXTERIOR':
    case 'GROUND':
      return rsi + RSE;
    case 'UNHEATED_SPACE':
      return rsi + rsi;
  }
}

/**
 * Annexe IV §4.3.1.2.1.1 Formule 238: `U_c = 1 / (R_si + R + R_se)`.
 *
 * `layerResistanceSum` is `R = Σ R_i` (layers and air gaps only, no films).
 * The result is the declared `U_k` of Annexe III Table 48 for a paroi whose
 * `Incl_k` is the given direction. Zero layer resistance is a source-valid
 * input (films alone); a negative or non-finite value is not.
 */
export function assembleDeclaredOpaqueUValue(
  layerResistanceSum: number,
  direction: OpaqueHeatFlowDirection,
  boundary: OpaqueBoundary,
  context = 'Opaque surface'
): number {
  if (
    typeof layerResistanceSum !== 'number' ||
    !Number.isFinite(layerResistanceSum) ||
    layerResistanceSum < 0
  ) {
    throw new Error(
      `${context}: layer resistance sum R must be a finite non-negative m²·K/W value; ` +
        `received ${String(layerResistanceSum)}.`
    );
  }
  return 1 / (layerResistanceSum + opaqueSurfaceResistanceSum(direction, boundary, context));
}

/**
 * ✅ Annexe IV §4.3.1.1: surface resistances are rounded to two decimals.
 * Specific films are authored values; this applies the printed precision only.
 * REQ-038. It does not infer the boundary condition or select a film.
 */
export function roundOpaqueSurfaceResistance(value: number, context: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new Error(`${context}: surface resistance must be an explicit finite non-negative m²·K/W value.`);
  }
  return Number(value.toFixed(2));
}

/**
 * ✅ Annexe IV §4.3.1.2: final U for the building energy calculation is
 * expressed with two significant figures; intermediate coefficients retain
 * at least three decimals. Apply only to newly calculated U authoring, never
 * as a transformation of an externally declared component U. REQ-038.
 */
export function expressCalculatedOpaqueUValue(value: number, context: string): {
  uValue: WattsPerSquareMeterKelvin;
  expression: string;
} {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    throw new Error(`${context}: calculated opaque U must be explicit, finite and positive.`);
  }
  const expression = value.toPrecision(2);
  const rounded = Number(expression);
  if (!Number.isFinite(rounded) || rounded <= 0) {
    throw new Error(`${context}: calculated opaque U cannot be expressed with two significant figures.`);
  }
  return { uValue: wattsPerSquareMeterKelvin(rounded), expression };
}
