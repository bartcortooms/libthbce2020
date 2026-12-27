/**
 * REQ-040 — Annexe III §§3.2.3.14–18, Figure 10 and Eqs. 23–25.
 * Source-shaped horizons; this module does not decode XML Gamma ordering.
 */
import type { Degrees, Hours, Radians } from '../../utils/units.js';
import type { SurfaceIrradiance } from './types.js';

export type AzimuthalMask = {
  /** Figure 10 order: sectors 1..36 cover phi [-180°,180°), clockwise. */
  readonly horizon: readonly Degrees[];
} & (
  | { readonly kind: 'permanent' }
  | {
      readonly kind: 'deciduous';
      /** Explicit Tsimul bounds in hours, not dates or legal-time hours. */
      readonly vegetationStart: Hours;
      readonly vegetationEnd: Hours;
    }
);

/** Empty means explicitly no azimuthal mask; missing is invalid. */
export function validateAzimuthalMasks(masks: readonly AzimuthalMask[], context: string): void {
  if (!Array.isArray(masks)) {
    throw new Error(
      `${context}: azimuthalMasks must be an explicit array (empty only for no azimuthal masks).`
    );
  }
  for (const [index, mask] of masks.entries()) {
    const label = `${context}: azimuthal mask ${index + 1}`;
    if (typeof mask !== 'object' || mask === null) {
      throw new Error(`${label} must be a source-shaped object.`);
    }
    if (!Array.isArray(mask.horizon) || mask.horizon.length !== 36) {
      throw new Error(`${label} requires exactly 36 horizon angles in Figure 10 order.`);
    }
    for (const angle of mask.horizon) {
      if (typeof angle !== 'number' || !Number.isFinite(angle) || angle < 0 || angle > 90) {
        throw new Error(`${label}: horizon angles must be finite degrees in [0,90].`);
      }
    }
    if (mask.kind === 'deciduous') {
      for (const time of [mask.vegetationStart, mask.vegetationEnd]) {
        if (typeof time !== 'number' || !Number.isFinite(time) || time < 0 || time > 8760) {
          throw new Error(
            `${label}: vegetation bounds must be explicit simulation hours in [0,8760].`
          );
        }
      }
      // The source uses one strict interval; no inferred year-wrapping season.
      if (mask.vegetationStart >= mask.vegetationEnd) {
        throw new Error(
          `${label}: vegetationStart must precede vegetationEnd; wrapped seasons are unsupported.`
        );
      }
    } else if (mask.kind === 'permanent') {
      if ('vegetationStart' in mask || 'vegetationEnd' in mask) {
        throw new Error(`${label}: a permanent mask must not carry vegetation bounds.`);
      }
    } else {
      throw new Error(
        `${label}: unsupported mask kind ${String((mask as { kind?: unknown }).kind)}.`
      );
    }
  }
}

/**
 * Direct factors multiply (§3.2.3.16); diffuse and reflected remain one.
 * Figure 10 puts phi=0 between sectors 18/19. Exact sector edges belong to
 * the clockwise sector (half-open intervals); +180° wraps to sector 1.
 * Angles are normalized before indexing, without interpolation of horizons.
 */
export function calculateAzimuthalMaskDirectFactor(input: AzimuthalMaskFactorInput): 0 | 1 {
  validateAzimuthalMasks(input.masks, input.context);
  return checkedAzimuthalMaskDirectFactor(input);
}

export interface AzimuthalMaskFactorInput {
  masks: readonly AzimuthalMask[];
  relativeSolarAzimuth: Radians;
  solarHeight: Radians;
  simulationTime: Hours;
  context: string;
}

/** The factor of masks that `validateAzimuthalMasks` has accepted. A year checks its masks once and asks for this every hour. */
export function checkedAzimuthalMaskDirectFactor(input: AzimuthalMaskFactorInput): 0 | 1 {
  requireFinite(input.relativeSolarAzimuth, 'relativeSolarAzimuth', input.context);
  requireFinite(input.solarHeight, 'solarHeight', input.context);
  requireFinite(input.simulationTime, 'simulationTime', input.context);
  if (input.simulationTime < 0 || input.simulationTime > 8760) {
    throw new Error(`${input.context}: simulationTime must be in [0,8760] hours.`);
  }
  // Annexe III §3.2.3. With no horizon mask the factor remains 1.
  if (input.masks.length === 0) return 1;
  const fullTurn = 2 * Math.PI;
  const remainder = (input.relativeSolarAzimuth + Math.PI) % fullTurn;
  const shifted = remainder < 0 ? remainder + fullTurn : remainder;
  const coordinate = shifted / (Math.PI / 18);
  const edge = Math.round(coordinate);
  const separation = coordinate - edge;
  // Numerical roundoff only: radians conversion and modular shifting can
  // put an exact 10° edge a few ulps below its integer sector coordinate.
  // This is 128 machine epsilons of a sector (<3e-13 degrees), not an
  // interpolation or a physical horizon/solar-angle tolerance.
  const roundoff = 128 * Number.EPSILON;
  const sector =
    Math.floor(separation >= -roundoff && separation <= roundoff ? edge : coordinate) % 36;
  let factor: 0 | 1 = 1; // ✅ §3.2.3: factors start at 1; only described masks act.
  for (const mask of input.masks) {
    if (
      mask.kind === 'deciduous' &&
      !(mask.vegetationStart < input.simulationTime && input.simulationTime < mask.vegetationEnd)
    ) {
      continue;
    }
    // §3.2.3.14.1: strictly above the horizon is lit; equality is shadow.
    if (!(input.solarHeight > (mask.horizon[sector] * Math.PI) / 180)) factor = 0;
  }
  return factor;
}

/** §§3.2.3.14.2/15.2, Eq. 25: attenuate direct radiation/light only. */
export function applyAzimuthalMaskDirectFactor(
  incident: SurfaceIrradiance,
  factor: 0 | 1,
  context: string
): SurfaceIrradiance {
  if (factor !== 0 && factor !== 1) throw new Error(`${context}: azimuthal factor must be 0 or 1.`);
  requireIncidentComponent(incident.direct, context);
  requireIncidentComponent(incident.diffuse, context);
  requireIncidentComponent(incident.reflected, context);
  const direct = incident.direct * factor;
  return {
    direct,
    diffuse: incident.diffuse,
    reflected: incident.reflected,
    total: direct + incident.diffuse + incident.reflected,
  };
}

function requireFinite(value: unknown, name: string, context: string): void {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`${context}: ${name} must be finite.`);
  }
}

function requireIncidentComponent(value: unknown, context: string): void {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new Error(`${context}: incident components must be finite and non-negative.`);
  }
}
