/**
 * Vertical-bay reveal or complete equivalent contour-inclusive attenuation.
 *
 * REQ-033
 * Source: ✅ Th-BCE 2020 Annexe III Figures 7–8, §3.2.3.11.1 Eq. 19,
 * §3.2.3.11.2, §3.2.3.12.1 Eq. 20, §3.2.3.12.2 Eq. 21,
 * §3.2.3.16 Eqs. 23–25, and §§3.2.3.17–18.
 */

import type {
  WindowBareLightSource,
  WindowEquivalentContourMasks,
  WindowRevealNearMask,
} from '../building/types.js';
import { checkedNearMaskFactors, EQ20_HEAD_CLEARANCE_ASSUMPTION, validateNearMasks, type NearMask } from './near-mask.js';
import type { SurfaceIrradiance } from './types.js';
import { meters, type Degrees, type Radians } from '../../utils/units.js';

/**
 * Source-defined front-face cosine branch threshold for direct reveal factors.
 *
 * @source ✅ Th-BCE 2020 Annexe III §§3.2.3.11.1 and 3.2.3.12.1:
 * Eqs. 19–20 use the 1e-5 threshold in their direct-factor branches.
 */
const FRONT_FACE_COSINE_THRESHOLD = 1e-5;

export interface RevealNearMaskFactors {
  /** F_vg,dir — left vertical projection, Eq. 19. */
  leftDirect: number;
  /** F_vd,dir — right vertical projection, Eq. 19. */
  rightDirect: number;
  /** F_h,dir — head projection, Eq. 20. */
  headDirect: number;
  /** F_vg,dif = 1 — vertical diffuse identity. */
  leftDiffuse: 1;
  /** F_vd,dif = 1 — vertical diffuse identity. */
  rightDiffuse: 1;
  /** F_h,dif — head projection, Eq. 21. */
  headDiffuse: number;
  /** Product of left, right, and head direct factors, Eq. 23. */
  direct: number;
  /** Product of the two vertical identities and head diffuse factor, Eq. 24. */
  diffuse: number;
  /** Reflected radiation and illuminance are unchanged, Eq. 25. */
  reflected: 1;
}

export interface RevealNearMaskFactorInput {
  nearMask: WindowRevealNearMask;
  /** Component inclination beta from horizontal. */
  inclination: Degrees;
  /** phi = solar azimuth minus component azimuth, in radians. */
  relativeSolarAzimuth: Radians;
  /** Solar height gamma, in radians. */
  solarHeight: Radians;
  context: string;
  onEngineeringAssumption?: (id: typeof EQ20_HEAD_CLEARANCE_ASSUMPTION) => void;
}

/**
 * Exact no-mask factors and the regulatory identity limbs for vertical
 * diffuse and reflected components.
 *
 * @source ✅ Th-BCE 2020 Annexe III §§3.2.3.11.1 and 3.2.3.12.1
 * (direct/no-mask limbs), §§3.2.3.11.2 and 3.2.3.12.2 Eq. 21
 * (diffuse identity limbs), §3.2.3.16 Eq. 25 (reflected identity),
 * and §§3.2.3.17–18 (illuminance identities).
 */
const IDENTITY_FACTORS: RevealNearMaskFactors = Object.freeze({
  leftDirect: 1,
  rightDirect: 1,
  headDirect: 1,
  leftDiffuse: 1,
  rightDiffuse: 1,
  headDiffuse: 1,
  direct: 1,
  diffuse: 1,
  reflected: 1,
});

function clampUnitInterval(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function requirePositiveFiniteLength(value: unknown, field: string, context: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    throw new Error(
      `${context}: reveal near-mask ${field} must be a positive finite length in metres; ` +
        `received ${String(value)}.`
    );
  }
  return value;
}

/** AMB-152. Factors with a fixed shade in them have the reveal in them too. */
function checkFixedShade({ fixedShade, reveal }: WindowEquivalentContourMasks, context: string): void {
  if (fixedShade === undefined || (fixedShade === 'IN_FACTORS' && reveal === undefined)) return;
  throw new Error(`${context}: factors with a fixed shade in them have the reveal in them too: declare fixedShade='IN_FACTORS' without a reveal.`);
}

/** REQ-028/041: complete authored equivalent geometry, never inferred from a reveal. */
export function equivalentContourMasks(input: WindowEquivalentContourMasks, context: string): readonly NearMask[] {
  const allowed = ['kind', 'physicalInstallation', 'left', 'right', 'head', 'reveal', 'fixedShade'];
  if (Object.keys(input).some(key => !allowed.includes(key))) {
    throw new Error(`${context}: complete equivalent masks must not carry separate reveal or extra mask geometry.`);
  }
  if (!['lateral-only', 'overhang', 'lateral-and-overhang'].includes(input.physicalInstallation)) {
    throw new Error(`${context}: complete equivalent masks require an explicit physical installation classification.`);
  }
  checkFixedShade(input, context);
  const masks: NearMask[] = [];
  for (const [slot, kind] of [['left', 'vertical-left'], ['right', 'vertical-right'], ['head', 'horizontal-head']] as const) {
    const mask = input[slot];
    if (typeof mask !== 'object' || mask === null || Array.isArray(mask)) {
      throw new Error(`${context}: complete equivalent masks require explicit ${slot} geometry or kind='none'.`);
    }
    if (mask.kind === 'none') {
      if (Object.keys(mask).some(key => key !== 'kind')) throw new Error(`${context}: absent ${slot} must not carry inactive geometry.`);
    } else {
      if (mask.kind !== kind) throw new Error(`${context}: ${slot} requires ${kind} geometry.`);
      masks.push(mask);
    }
  }
  validateNearMasks(masks, context);
  if (input.reveal !== undefined) {
    const { reveal } = input;
    if (typeof reveal !== 'object' || reveal === null || Object.keys(reveal).some(key => !['depth', 'width', 'height'].includes(key)))
      throw new Error(`${context}: the reveal of complete equivalent masks takes depth, width and height only.`);
    for (const key of ['depth', 'width', 'height'] as const) requirePositiveFiniteLength(reveal[key], key, context);
  }
  if (input.physicalInstallation !== 'overhang' && !masks.some(mask => mask.kind !== 'horizontal-head' && mask.depth > 0)) {
    throw new Error(`${context}: physical lateral projections require a positive equivalent side projection.`);
  }
  if (input.physicalInstallation !== 'lateral-only' && !masks.some(mask => mask.kind === 'horizontal-head' && mask.depth > 0)) {
    throw new Error(`${context}: physical overhang requires a positive equivalent head projection.`);
  }
  return masks;
}

/**
 * AMB-095, Annexe IV §3.3.2.3.2: the equivalent masks take in the reveal (« englobant l'impact du tableau des baies »).
 * On each edge of the bay the obstacle and the reveal stand on the same side of the glazing, one behind the other, so the
 * wider of the two shadows counts (Annexe III Eqs. 19 and 20) and the smaller of the two views of the sky (Eq. 21).
 * An obstacle reaches the glazing from its own depth and that of the reveal.
 */
function edgeFactors(input: RevealNearMaskFactorInput, { obstacles, reveal }: EdgeMasks): { direct: number; diffuse: number } {
  const of = (masks: readonly NearMask[]) => checkedNearMaskFactors({ masks, inclination: input.inclination, relativeSolarAzimuth: input.relativeSolarAzimuth,
    solarHeight: input.solarHeight, context: input.context, onEngineeringAssumption: input.onEngineeringAssumption });
  const obstacle = of(obstacles);
  if (reveal === undefined) return obstacle;
  const edge = of(reveal);
  return { direct: Math.min(obstacle.direct, edge.direct), diffuse: Math.min(obstacle.diffuse, edge.diffuse) };
}

/** What stands on one edge of the bay: the obstacles, from the glazing, and the reveal when there is one. */
interface EdgeMasks {
  readonly obstacles: readonly NearMask[];
  readonly reveal?: readonly NearMask[];
}

function edgeMasks(declared: readonly NearMask[], { reveal }: WindowEquivalentContourMasks, kind: NearMask['kind'], context: string): EdgeMasks {
  const obstacles = declared.filter(mask => mask.kind === kind);
  if (reveal === undefined) return { obstacles };
  const deeper = obstacles.map(mask => mask.depth > 0 ? { ...mask, depth: meters(mask.depth + reveal.depth) } : mask);
  const own = { depth: reveal.depth, clearance: meters(0), width: reveal.width };
  const edge: NearMask[] = [kind === 'horizontal-head' ? { ...own, kind, height: reveal.height, engineeringAssumption: EQ20_HEAD_CLEARANCE_ASSUMPTION } : { ...own, kind }];
  validateNearMasks(deeper, context);
  validateNearMasks(edge, context);
  return { obstacles: deeper, reveal: edge };
}

/** A checked declaration, with the masks of each edge. It holds for every hour of the bay. */
export interface PreparedRevealNearMask {
  readonly nearMask: WindowRevealNearMask;
  readonly edges?: { readonly left: EdgeMasks; readonly right: EdgeMasks; readonly head: EdgeMasks };
}

export function prepareRevealNearMask(nearMask: WindowRevealNearMask, inclination: Degrees, context: string): PreparedRevealNearMask {
  validateWindowRevealNearMask(nearMask, inclination, context);
  if (nearMask.kind !== 'equivalent-contour-inclusive') return { nearMask };
  const declared = equivalentContourMasks(nearMask, context);
  return { nearMask, edges: {
    left: edgeMasks(declared, nearMask, 'vertical-left', context),
    right: edgeMasks(declared, nearMask, 'vertical-right', context),
    head: edgeMasks(declared, nearMask, 'horizontal-head', context)
  } };
}

/** REQ-028/033/041. A complete contour declaration excludes additional near masks. */
export function validateEquivalentContourMaskOwnership(
  reveal: WindowRevealNearMask,
  additionalMasks: readonly NearMask[] | undefined,
  context: string
): void {
  if (reveal.kind !== 'equivalent-contour-inclusive') return;
  if (!Array.isArray(additionalMasks) || additionalMasks.length !== 0) {
    throw new Error(`${context}: complete equivalent contour masks require explicit baySolar.nearMasks=[]; duplicate or missing ownership is unsupported.`);
  }
}

/**
 * Validate the explicit separate-reveal/complete-equivalent declaration before hourly
 * state can mutate.
 */
export function validateWindowRevealNearMask(
  nearMask: WindowRevealNearMask,
  inclination: Degrees,
  context: string
): void {
  if (typeof nearMask !== 'object' || nearMask === null) {
    throw new Error(
      `${context}: revealNearMask must explicitly declare kind='none', ` +
        `kind='contiguous-reveal' or kind='equivalent-contour-inclusive'.`
    );
  }
  if (typeof inclination !== 'number' || !Number.isFinite(inclination)) {
    throw new Error(
      `${context}: reveal near-mask inclination must be finite; received ${String(inclination)}.`
    );
  }
  if (nearMask.kind === 'none') {
    if ('depth' in nearMask || 'width' in nearMask || 'height' in nearMask) {
      throw new Error(
        `${context}: reveal near-mask kind='none' must not carry reveal geometry.`
      );
    }
    return;
  }
  if (nearMask.kind === 'equivalent-contour-inclusive') {
    if (inclination !== 90) throw new Error(`${context}: complete equivalent masks require inclination=90°.`);
    equivalentContourMasks(nearMask, context);
    return;
  }
  if (nearMask.kind !== 'contiguous-reveal') {
    throw new Error(
      `${context}: unsupported reveal near-mask kind ${String((nearMask as { kind?: unknown }).kind)}.`
    );
  }
  if (inclination !== 90) {
    throw new Error(
      `${context}: contiguous reveals are supported only for vertical components ` +
        `(inclination=90°); received ${inclination}°.`
    );
  }
  requirePositiveFiniteLength(nearMask.depth, 'depth', context);
  requirePositiveFiniteLength(nearMask.width, 'width lp_b', context);
  requirePositiveFiniteLength(nearMask.height, 'height hp_b', context);
}

/**
 * Require the two source-shaped consumers to describe one physical bay.
 *
 * Annexe III lp/hp (Figures 7–8, Eqs. 19–21) and Annexe IV L/H
 * (Figure 111, Formula 216) are the same individual-bay dimensions.
 * A product-TLw source's integration carrier is the physical-geometry authority; the reveal carrier
 * mirrors those dimensions only so the standalone factor primitive remains
 * source-shaped. Exact equality prevents either carrier from silently
 * calculating a different bay after construction or runtime mutation.
 */
export function validateWindowRevealAndBareBayGeometry(
  nearMask: WindowRevealNearMask,
  bareLight: WindowBareLightSource,
  context: string
): void {
  if (nearMask.kind === 'equivalent-contour-inclusive' && nearMask.fixedShade !== undefined) {
    equivalentContourMasks(nearMask, context);
    if (bareLight.kind !== 'declared-integrated') throw new Error(`${context}: a fixed shade in the factors requires declared-integrated light.`);
    return;
  }
  if (nearMask.kind === 'equivalent-contour-inclusive') {
    if (bareLight.kind !== 'product-tlw' || bareLight.integration.kind !== 'transparent' ||
      bareLight.integration.integrationFamily !== 'destination-handled-lateral-or-overhang') {
      throw new Error(`${context}: complete equivalent masks require the destination-handled product-TLw family.`);
    }
    for (const mask of equivalentContourMasks(nearMask, context)) {
      if (mask.width !== bareLight.integration.width ||
        (mask.kind === 'horizontal-head' && mask.height !== bareLight.integration.height)) {
        throw new Error(`${context}: complete equivalent mask dimensions must equal the same bare-bay width/height.`);
      }
    }
    const { reveal } = nearMask, { width, height } = bareLight.integration;
    if (reveal !== undefined && (reveal.width !== width || reveal.height !== height))
      throw new Error(`${context}: the reveal must have the width and height of the same bare bay.`);
    return;
  }
  if (nearMask.kind !== 'contiguous-reveal') return;
  // AMB-095. Annexe IV §§3.3.2.3.2 and 3.3.3.2.2 put a reveal alone in the factors of the bay, through Fbati, and only the
  // masks of projections in the hourly calculation. Declared Tli_sp has Fbati in it, and the library applies it to a product TLw.
  // An hourly reveal beside either would count the reveal twice.
  throw new Error(
    `${context}: a contiguous reveal is already in the light and solar factors of the bay (Annexe IV §3.3.2.3.2 and §3.3.3.2.2), ` +
      `so it would count twice. Declare revealNearMask.kind='none' with factors that have the reveal in them.`
  );
}

function normalizeSignedRadians(angle: number): number {
  const fullTurn = 2 * Math.PI;
  const shifted = (angle + Math.PI) % fullTurn;
  const positiveShifted = shifted < 0 ? shifted + fullTurn : shifted;
  return positiveShifted - Math.PI;
}

/**
 * Calculate the source-defined attenuation factors for one vertical bay.
 *
 * The contiguous reveal is the zero-gap case:
 * d_pg = d_pd = d_hg = d_hp = 0 and d_vg = d_vd = d_hm = depth.
 */
export function calculateRevealNearMaskFactors(
  input: RevealNearMaskFactorInput,
  /** Of the same bay, when it is asked for more than one hour. */
  prepared = prepareRevealNearMask(input.nearMask, input.inclination, input.context)
): RevealNearMaskFactors {
  if (
    typeof input.relativeSolarAzimuth !== 'number' ||
    !Number.isFinite(input.relativeSolarAzimuth)
  ) {
    throw new Error(
      `${input.context}: relative solar azimuth phi must be finite; ` +
        `received ${String(input.relativeSolarAzimuth)}.`
    );
  }
  if (typeof input.solarHeight !== 'number' || !Number.isFinite(input.solarHeight)) {
    throw new Error(
      `${input.context}: solar height gamma must be finite; ` +
        `received ${String(input.solarHeight)}.`
    );
  }
  if (input.nearMask.kind === 'none') return IDENTITY_FACTORS;
  if (input.nearMask.kind === 'equivalent-contour-inclusive') {
    const edges = prepared.edges!;
    const left = edgeFactors(input, edges.left);
    const right = edgeFactors(input, edges.right);
    const head = edgeFactors(input, edges.head);
    return { leftDirect: left.direct, rightDirect: right.direct, headDirect: head.direct,
      leftDiffuse: 1, rightDiffuse: 1, headDiffuse: head.diffuse,
      direct: left.direct * right.direct * head.direct, diffuse: head.diffuse, reflected: 1 };
  }

  const depth = input.nearMask.depth;
  const width = input.nearMask.width;
  const height = input.nearMask.height;
  const phi = normalizeSignedRadians(input.relativeSolarAzimuth);
  const cosPhi = Math.cos(phi);

  let leftDirect = 1;
  let rightDirect = 1;
  let headDirect = 1;
  if (cosPhi >= FRONT_FACE_COSINE_THRESHOLD) {
    const tanPhi = Math.tan(phi);
    const leftShadow = Math.max(0, depth * tanPhi);
    const rightShadow = Math.max(0, -depth * tanPhi);
    const headShadow = Math.max(0, (depth * Math.tan(input.solarHeight)) / cosPhi);
    leftDirect = clampUnitInterval(1 - leftShadow / width);
    rightDirect = clampUnitInterval(1 - rightShadow / width);
    headDirect = clampUnitInterval(1 - headShadow / height);
  }

  // Eq. 21 prints theta_g in degrees then divides by 90°. The radians-only
  // form below is algebraically identical: (180/pi * atan(...)) / 90.
  const headDiffuse = clampUnitInterval((2 / Math.PI) * Math.atan((height / 2) / depth));
  const direct = leftDirect * rightDirect * headDirect;

  return {
    leftDirect,
    rightDirect,
    headDirect,
    leftDiffuse: 1,
    rightDiffuse: 1,
    headDiffuse,
    direct,
    diffuse: headDiffuse,
    reflected: 1,
  };
}

/**
 * Apply Eqs. 23–25 componentwise. This same primitive is used for W/m²
 * irradiance and lux illuminance, so the two streams cannot drift.
 */
export function applyRevealNearMaskFactors(
  components: SurfaceIrradiance,
  factors: RevealNearMaskFactors,
  context: string
): SurfaceIrradiance {
  // Check each component directly to avoid allocating a list for every bay and hour.
  requireIncidentComponent(components.direct, 'direct', context);
  requireIncidentComponent(components.diffuse, 'diffuse', context);
  requireIncidentComponent(components.reflected, 'reflected', context);
  const direct = components.direct * factors.direct;
  const diffuse = components.diffuse * factors.diffuse;
  const reflected = components.reflected;
  return {
    direct,
    diffuse,
    reflected,
    total: direct + diffuse + reflected,
  };
}

function requireIncidentComponent(value: unknown, name: string, context: string): void {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new Error(
      `${context}: incident ${name} component must be finite and non-negative; ` +
        `received ${String(value)}.`
    );
  }
}
