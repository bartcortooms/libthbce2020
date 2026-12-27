/**
 * REQ-041 — Explicit near-obstacle geometry, separate from contiguous window reveals.
 * Source: ✅ Annexe III Table2, Figures7–8, Eqs.19–21 and §§3.2.3.16–18.
 * 🔧 AMB-043: Eq.20 alone prints undefined d_hg; use defined head clearance d_hp.
 * This engineering assumption resolves an undefined symbol without claiming an official correction.
 * ✅ AMB-043. Only Eq. 19 uses l_p. Eqs. 20–21 use
 * d_hm, d_hp/d_hg and h_p. A head may declare its width not authored only when
 * no lateral mask shares the component.
 */
import type { Degrees, Meters, Radians } from '../../utils/units.js';
import type { SurfaceIrradiance } from './types.js';
import type { WindowBareLightSource, WindowRevealNearMask } from '../building/types.js';

export const EQ20_HEAD_CLEARANCE_ASSUMPTION = 'AMB-043' as const;
export const EQ20_HEAD_CLEARANCE_WARNING =
  'ENGINEERING ASSUMPTION AMB-043: Eq.20 undefined d_hg is interpreted as head clearance d_hp. ' +
  'This is not an official correction. Revisit this lead for unexpected solar gains, daylight, Bch, Bfr or Becl.';

/**
 * ✅ AMB-043 (Annexe III Eqs.19–21): l_p (Tableau 2 lp_b « Largeur de la paroi »)
 * is read by Eq.19 only. A head on a component that carries no lateral mask
 * may state explicitly that the width was not authored; it is never inferred
 * (from area, height or anything else) and never defaulted.
 */
export const HEAD_WIDTH_NOT_AUTHORED = 'not-authored' as const;

interface NearMaskGeometry {
  /** d_vg, d_vd or d_hm: projection perpendicular to the component plane. */
  readonly depth: Meters;
  /** d_pg, d_pd or d_hp: separation from the protected component edge. */
  readonly clearance: Meters;
}

export type NearMask = NearMaskGeometry &
  (
    | {
        readonly kind: 'vertical-left' | 'vertical-right';
        /** l_p: width of the protected component, not fin width or total area (Eq.19 operand). */
        readonly width: Meters;
      }
    | {
        readonly kind: 'horizontal-head';
        /**
         * l_p of the protected component, or an explicit statement that it was not
         * authored. Eqs.20–21 do not read it; it only enters consistency checks.
         */
        readonly width: Meters | typeof HEAD_WIDTH_NOT_AUTHORED;
        /** h_p: protected component height; never inferred from width, area or bridge length. */
        readonly height: Meters;
        /** 🔧 AMB-043: explicitly acknowledge the unresolved Eq.20 symbol interpretation. */
        readonly engineeringAssumption: typeof EQ20_HEAD_CLEARANCE_ASSUMPTION;
      }
  );

export interface NearMaskFactors {
  readonly direct: number;
  readonly diffuse: number;
  readonly reflected: 1;
}

/** @source ✅ §§3.2.3.11.1/12.1: the printed front-face cosine branch. */
const FRONT_FACE_COSINE_THRESHOLD = 1e-5;

/** An empty array explicitly declares no additional near obstacles. */
export function validateNearMasks(masks: readonly NearMask[], context: string): void {
  if (!Array.isArray(masks)) {
    throw new Error(
      `${context}: nearMasks must be an explicit array, empty only for no near masks.`
    );
  }
  for (const [index, mask] of masks.entries()) {
    const label = `${context}: near mask ${index + 1}`;
    if (typeof mask !== 'object' || mask === null || Array.isArray(mask)) {
      throw new Error(`${label} must be an explicit geometry object.`);
    }
    if (
      mask.kind !== 'vertical-left' &&
      mask.kind !== 'vertical-right' &&
      mask.kind !== 'horizontal-head'
    ) {
      throw new Error(`${label}: unsupported near-mask kind ${String(mask.kind)}.`);
    }
    for (const [name, value] of Object.entries({ depth: mask.depth, clearance: mask.clearance })) {
      if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
        throw new Error(`${label}: ${name} must be a finite non-negative length in metres.`);
      }
    }
    const widthNotAuthored =
      mask.kind === 'horizontal-head' && mask.width === HEAD_WIDTH_NOT_AUTHORED;
    if (
      !widthNotAuthored &&
      (typeof mask.width !== 'number' || !Number.isFinite(mask.width) || mask.width <= 0)
    ) {
      throw new Error(
        mask.kind === 'horizontal-head'
          ? `${label}: protected component width l_p must be positive finite metres or explicitly '${HEAD_WIDTH_NOT_AUTHORED}'.`
          : `${label}: protected component width l_p must be positive finite metres.`
      );
    }
    if (mask.kind === 'horizontal-head') {
      if (typeof mask.height !== 'number' || !Number.isFinite(mask.height) || mask.height <= 0) {
        throw new Error(`${label}: protected component height h_p must be positive finite metres.`);
      }
      if (mask.engineeringAssumption !== EQ20_HEAD_CLEARANCE_ASSUMPTION) {
        throw new Error(
          `${label}: horizontal head requires explicit engineeringAssumption='AMB-043' (Eq.20 d_hg interpreted as d_hp).`
        );
      }
      const otherHead = masks.slice(0, index).find((other) => other.kind === 'horizontal-head');
      if (otherHead?.kind === 'horizontal-head' && mask.height !== otherHead.height) {
        throw new Error(
          `${label}: all heads on one component must use the same protected height h_p.`
        );
      }
    }
  }
  // ✅ AMB-043 / Eq.19: a lateral mask reads l_p, which is one value per component.
  const lateral = masks.findIndex((mask) => mask.kind !== 'horizontal-head');
  const unauthoredHead = masks.findIndex((mask) => mask.width === HEAD_WIDTH_NOT_AUTHORED);
  if (lateral >= 0 && unauthoredHead >= 0) {
    throw new Error(
      `${context}: near mask ${unauthoredHead + 1} (horizontal head) declares l_p '${HEAD_WIDTH_NOT_AUTHORED}' ` +
        `while near mask ${lateral + 1} (${masks[lateral].kind}) shares the component; Eq.19 reads l_p, ` +
        `so every mask on the component must author the same width (AMB-043). The width is not inferred.`
    );
  }
  for (const [index, mask] of masks.entries()) {
    if (index > 0 && mask.width !== masks[0].width) {
      throw new Error(
        `${context}: near mask ${index + 1}: all near masks on one component must use the same protected width l_p.`
      );
    }
  }
}

export interface NearMaskFactorInput {
  masks: readonly NearMask[];
  inclination: Degrees;
  relativeSolarAzimuth: Radians;
  solarHeight: Radians;
  context: string;
  /** Observation only: caller owns warning deduplication and result persistence. */
  onEngineeringAssumption?: (id: typeof EQ20_HEAD_CLEARANCE_ASSUMPTION) => void;
}

export function calculateNearMaskFactors(input: NearMaskFactorInput): NearMaskFactors {
  validateNearMasks(input.masks, input.context);
  return checkedNearMaskFactors(input);
}

/** The factors of masks that `validateNearMasks` has accepted. A year checks its masks once and asks for this every hour. */
export function checkedNearMaskFactors(input: NearMaskFactorInput): NearMaskFactors {
  if (!Number.isFinite(input.inclination) || input.inclination < 0 || input.inclination > 180) {
    throw new Error(`${input.context}: near-mask inclination must be finite degrees in [0,180].`);
  }
  if (!Number.isFinite(input.relativeSolarAzimuth)) {
    throw new Error(`${input.context}: near-mask relative solar azimuth must be finite radians.`);
  }
  if (
    !Number.isFinite(input.solarHeight) ||
    input.solarHeight < -Math.PI / 2 ||
    input.solarHeight > Math.PI / 2
  ) {
    throw new Error(
      `${input.context}: near-mask solar height must be finite radians in [-pi/2,pi/2].`
    );
  }
  // ✅ §3.2.3 initialization and Eqs.19–21: only vertical receivers are attenuated.
  let direct = 1;
  let diffuse = 1;
  const cosPhi = Math.cos(input.relativeSolarAzimuth);
  if (input.inclination === 90) {
    for (const mask of input.masks) {
      if (mask.depth === 0) continue; // ✅ Eqs.19–21 zero-depth identity.
      if (mask.kind === 'horizontal-head') {
        // ✅ Eq.21: diffuse masking is independent of the direct front-face test.
        diffuse *= (2 / Math.PI) * Math.atan((mask.clearance + mask.height / 2) / mask.depth);
        if (mask.clearance > 0) input.onEngineeringAssumption?.(EQ20_HEAD_CLEARANCE_ASSUMPTION);
        if (cosPhi >= FRONT_FACE_COSINE_THRESHOLD) {
          const shadow = Math.max(0, (mask.depth * Math.tan(input.solarHeight)) / cosPhi);
          // 🔧 AMB-043 ENGINEERING ASSUMPTION: replace undefined d_hg by d_hp ONLY.
          direct *= Math.min(1, Math.max(0, 1 - (shadow - mask.clearance) / mask.height));
        }
      } else if (cosPhi >= FRONT_FACE_COSINE_THRESHOLD) {
        const direction = mask.kind === 'vertical-left' ? 1 : -1;
        const shadow = Math.max(0, direction * mask.depth * Math.tan(input.relativeSolarAzimuth));
        direct *= Math.min(1, Math.max(0, 1 - (shadow - mask.clearance) / mask.width));
      }
    }
  }
  return { direct, diffuse, reflected: 1 }; // ✅ Eqs.23–25, no shortwave masking of cold sky.
}

/** Eqs.23–25 apply to both W/m² and lux, before any optical coefficients. */
export function applyNearMaskFactors(
  incident: SurfaceIrradiance,
  factors: NearMaskFactors,
  context: string
): SurfaceIrradiance {
  // Check each value directly to avoid allocating a list for every surface and hour.
  requireIncidentComponent(incident.direct, context);
  requireIncidentComponent(incident.diffuse, context);
  requireIncidentComponent(incident.reflected, context);
  requireFactor(factors.direct, context);
  requireFactor(factors.diffuse, context);
  if (factors.reflected !== 1) throw new Error(`${context}: Eq.25 requires reflected factor1.`);
  const direct = incident.direct * factors.direct;
  const diffuse = incident.diffuse * factors.diffuse;
  return {
    direct,
    diffuse,
    reflected: incident.reflected,
    total: direct + diffuse + incident.reflected,
  };
}

function requireIncidentComponent(value: unknown, context: string): void {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new Error(`${context}: incident components must be finite and non-negative.`);
  }
}

function requireFactor(value: number, context: string): void {
  if (!Number.isFinite(value) || value < 0 || value > 1) {
    throw new Error(`${context}: near-mask factors must be finite within [0,1].`);
  }
}

/** Figures7–8 lp/hp and AnnexeIV L/H refer to the same individual bay. */
export function validateNearMaskBayGeometry(
  masks: readonly NearMask[],
  bareLight: WindowBareLightSource,
  reveal: WindowRevealNearMask,
  context: string
): void {
  validateNearMasks(masks, context);
  for (const mask of masks) {
    if (
      mask.kind === 'horizontal-head' &&
      reveal.kind === 'contiguous-reveal' &&
      mask.height !== reveal.height
    ) {
      throw new Error(
        `${context}: near-mask component height ${mask.height} m conflicts with contiguous-reveal height ${reveal.height} m.`
      );
    }
    // A head whose width was not authored has nothing to agree (Eqs.20–21 do not read l_p).
    if (mask.width === HEAD_WIDTH_NOT_AUTHORED) continue;
    if (reveal.kind === 'contiguous-reveal' && mask.width !== reveal.width) {
      throw new Error(
        `${context}: near-mask component width ${mask.width} m conflicts with contiguous-reveal width ${reveal.width} m.`
      );
    }
  }
  // REQ-028/033/041: §3.3.2.3.2/§3.3.3.2.2 equivalent masks include the contour.
  // Zero-depth geometry is an identity, not a positive separate design-mask owner.
  const positiveMaskIndex = masks.findIndex(mask => mask.depth > 0);
  const productContour = bareLight.kind === 'product-tlw' && bareLight.integration.kind === 'transparent' &&
    bareLight.integration.integrationFamily === 'contour-only';
  if (positiveMaskIndex >= 0 && (productContour || (reveal.kind === 'contiguous-reveal' && reveal.depth > 0))) {
    throw new Error(
      `${context}: baySolar.nearMasks[${positiveMaskIndex}].depth declares a positive separate design mask beside ` +
      `${productContour ? 'contour-only product light' : 'a positive contiguous reveal'}. ` +
      `Declare the actual complete equivalent-contour-inclusive ownership with destination-handled product light; ` +
      `no geometry or optical factors are converted automatically.`
    );
  }
  if (bareLight.kind !== 'product-tlw' || bareLight.integration.kind !== 'transparent') return;
  for (const mask of masks) {
    if (mask.kind === 'horizontal-head' && mask.height !== bareLight.integration.height) {
      throw new Error(
        `${context}: near-mask component height ${mask.height} m conflicts with bare-bay height ${bareLight.integration.height} m.`
      );
    }
    if (mask.width !== HEAD_WIDTH_NOT_AUTHORED && mask.width !== bareLight.integration.width) {
      throw new Error(
        `${context}: near-mask component width ${mask.width} m conflicts with bare-bay width ${bareLight.integration.width} m.`
      );
    }
  }
}
