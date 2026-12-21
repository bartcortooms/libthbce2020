/**
 * Annexe IV §3.3.3.1.1 / §3.3.3.2: assembled-window TLw to integrated
 * bare-baie luminous transmissions (Formules 210–211).
 */

import {
  BareBayLightIntegrationFamily,
  Orientation,
  EnvelopeOrientation,
  WindowBareLightSource,
  WindowBareBayLightProperties,
  WindowRevealNearMask,
  type Window,
} from '../building/types.js';
import { requireBbioSwComponents, requireExteriorAirBaySolarProperties } from '../solar/sw-components.js';
import type { Degrees } from '../../utils/units.js';
import { validateNearMaskBayGeometry, type NearMask } from '../solar/near-mask.js';
import { validateWindowRevealNearMask, validateWindowRevealAndBareBayGeometry, validateEquivalentContourMaskOwnership } from '../solar/reveal-near-mask.js';

export type BareBayLightTransmissionInputErrorCode =
  | 'MISSING_INPUT'
  | 'OPAQUE_WITH_NONZERO_TLW'
  | 'INVALID_TRANSMISSION'
  | 'INVALID_DIMENSION'
  | 'INVALID_INCLINATION'
  | 'INVALID_ORIENTATION'
  | 'INVALID_INSTALLATION_CONTEXT'
  | 'INVALID_DIFFUSION_DISPOSITION'
  | 'INVALID_DIFFUSE_SHARE'
  | 'INVALID_DECLARED_PAIR'
  | 'UNSUPPORTED_INTEGRATION_FAMILY';

export class BareBayLightTransmissionInputError extends Error {
  constructor(
    readonly code: BareBayLightTransmissionInputErrorCode,
    message: string
  ) {
    super(message);
    this.name = 'BareBayLightTransmissionInputError';
  }
}

export interface IntegratedBareBayLightTransmissions {
  /** Tli_sp,b — global transmission of direct incident light (Formule 210). */
  tliSp: number;
  /** Tlii_sp,b — direct incident light transmitted without diffusion. */
  tliiSp: number;
  /** Tlid_sp,b — direct incident light transmitted diffusely (Formule 211). */
  tlidSp: number;
  /** Tld_sp,b = Tli_sp,b under Annexe IV §3.3.3.1.1 / Annexe III Eq. 226. */
  tldSp: number;
}

export interface BareBayLightTransmissionInput {
  /** Assembled bare-window TLw, not glazing TLg or integrated Tlisp,b. */
  tlw: number;
  orientation: EnvelopeOrientation;
  inclination: Degrees;
  bareBayLight: WindowBareBayLightProperties;
  /** Required only for the complete destination-handled equivalent-mask family. */
  revealNearMask?: WindowRevealNearMask;
  /** Actual separate mask ownership when supplied; omission does not certify absence of mask geometry. */
  nearMasks?: readonly NearMask[];
}

/** Runtime context only for the product-TLw Formules 210–211 branch. */
export interface WindowBareLightResolutionInput {
  source: WindowBareLightSource;
  orientation: EnvelopeOrientation;
  inclination: Degrees;
  revealNearMask?: WindowRevealNearMask;
  /** Actual separate mask ownership when supplied; omission does not certify absence of mask geometry. */
  nearMasks?: readonly NearMask[];
}

type NumericAnchor = readonly [input: number, value: number];
type KRow = readonly [atK1: number, atK2: number, atK5: number];

/** @source ✅ Annexe IV §3.3.3.2.2, Tableaux 44–45: published K anchors. */
const K_ANCHORS = [1, 2, 5] as const;
/**
 * @source ✅ Annexe IV Tableaux 43–44: published 0/90/180/270° anchors;
 * 360° closes the periodic interpolation at the published 0° value.
 */
const ORIENTATION_ANCHORS = [0, 90, 180, 270, 360] as const;
/** @source ✅ Annexe IV Tableaux 43–45: published inclination anchors. */
const INCLINATION_ANCHORS = [0, 45, 90] as const;

/** @source ✅ Annexe IV §3.3.3.2.1, Tableau 43. */
// Indexed by inclination then the three orientation families (south,
// east/west, north).
const TABLE_43: Readonly<Record<0 | 45 | 90, readonly [number, number, number]>> = {
  0: [0.5, 0.5, 0.5],
  45: [0.6, 0.5, 0.25],
  90: [0.5, 0.4, 0.05],
};

/** @source ✅ Annexe IV §3.3.3.2.2, Tableau 44. */
// Each orientation row is [K=1,2,5].
const TABLE_44: Readonly<Record<0 | 45 | 90, readonly [KRow, KRow, KRow]>> = {
  0: [
    [0.5, 0.7, 0.9],
    [0.5, 0.7, 0.9],
    [0.5, 0.7, 0.9],
  ],
  45: [
    [0.65, 0.8, 0.95],
    [0.6, 0.75, 0.9],
    [0.15, 0.4, 0.7],
  ],
  90: [
    [0.45, 0.7, 0.85],
    [0.55, 0.75, 0.9],
    [0.15, 0.3, 0.6],
  ],
};

/** @source ✅ Annexe IV §3.3.3.2.2, Tableau 45. */
// Indexed by inclination.
const TABLE_45: Readonly<Record<0 | 45 | 90, KRow>> = {
  0: [0.5, 0.7, 0.85],
  45: [0.5, 0.75, 0.9],
  90: [0.5, 0.7, 0.85],
};

/**
 * @source ✅ Annexe IV §3.3.3.2.2 Tableau46, opaque tau=0 columns.
 * Rows: r_pp=0,.5,1; beta_pp=45,90; south,east/west,north; K=1,2,5.
 * The r_pp=0 cells span both beta columns (original printed p214).
 */
const OPAQUE_PROJECTION_DIRECT: readonly (readonly (readonly KRow[])[])[] = [
  [ [[.45, .70, .85], [.55, .75, .90], [.15, .30, .60]],
    [[.45, .70, .85], [.55, .75, .90], [.15, .30, .60]] ],
  [ [[.25, .30, .40], [.35, .40, .45], [.10, .20, .35]],
    [[.40, .50, .60], [.50, .60, .70], [.15, .30, .55]] ],
  [ [[.05, .10, .10], [.10, .10, .15], [.05, .15, .20]],
    [[.35, .40, .50], [.40, .50, .60], [.10, .20, .30]] ],
];
/** @source ✅ Annexe IV Tableau47, same r_pp/beta_pp/K axes. */
const OPAQUE_PROJECTION_DIFFUSE: readonly (readonly KRow[])[] = [
  [[.50, .70, .85], [.50, .70, .85]],
  [[.30, .40, .50], [.45, .55, .65]],
  [[.15, .20, .30], [.35, .50, .65]],
];
/** @source ✅ Annexe IV Tableaux46–47 r_pp anchors. */
const PROJECTION_RATIO_ANCHORS = [0, .5, 1] as const;
/** @source ✅ Annexe IV Tableaux46–47 beta_pp anchors, degrees from vertical. */
const PROJECTION_ANGLE_ANCHORS = [45, 90] as const;

function interpolateClamped(anchors: readonly NumericAnchor[], input: number): number {
  const exactAnchor = anchors.find(([anchor]) => input === anchor);
  if (exactAnchor !== undefined) return exactAnchor[1];
  if (input <= anchors[0][0]) return anchors[0][1];
  const last = anchors[anchors.length - 1];
  if (input >= last[0]) return last[1];

  for (let index = 1; index < anchors.length; index += 1) {
    const upper = anchors[index];
    if (input <= upper[0]) {
      const lower = anchors[index - 1];
      const ratio = (input - lower[0]) / (upper[0] - lower[0]);
      return lower[1] + ratio * (upper[1] - lower[1]);
    }
  }

  throw new Error('Unreachable interpolation interval');
}

function interpolateK(row: KRow, k: number): number {
  return interpolateClamped(
    K_ANCHORS.map((anchor, index) => [anchor, row[index]] as const),
    k
  );
}

/**
 * Tableau 43/44 θ uses south=0°, west=90°, north=180°, east=270°.
 * Convert from north-based compass angles and preserve the 270°→360°
 * interval for interpolation from east to south.
 */
function tableOrientationFromSouth(orientation: EnvelopeOrientation): number {
  if (typeof orientation === 'number') {
    if (!Number.isFinite(orientation) || orientation < 0 || orientation > 360) {
      throw new BareBayLightTransmissionInputError(
        'INVALID_ORIENTATION',
        `Bare-baie annex azimuth must be finite and within [0, 360]; received ${String(orientation)}.`
      );
    }
    // Annexe IV §3.3.3.2 permits interpolation of numeric orientations.
    return orientation === 360 ? 0 : orientation;
  }
  switch (orientation) {
    case Orientation.SOUTH:
      return 0;
    case Orientation.SOUTHWEST:
      return 45;
    case Orientation.WEST:
      return 90;
    case Orientation.NORTHWEST:
      return 135;
    case Orientation.NORTH:
      return 180;
    case Orientation.NORTHEAST:
      return 225;
    case Orientation.EAST:
      return 270;
    case Orientation.SOUTHEAST:
      return 315;
    case Orientation.HORIZONTAL:
      return 0;
    default:
      throw new BareBayLightTransmissionInputError(
        'INVALID_ORIENTATION',
        `Unsupported bare-baie orientation ${String(orientation)}.`
      );
  }
}

function requireFiniteUnitInterval(value: number, label: string): number {
  if (!Number.isFinite(value) || value < 0 || value > 1) {
    throw new BareBayLightTransmissionInputError(
      'INVALID_TRANSMISSION',
      `${label}=${String(value)} must be finite and within [0, 1].`
    );
  }
  return value;
}

function requirePositiveFinite(value: number, label: string): number {
  if (!Number.isFinite(value) || value <= 0) {
    throw new BareBayLightTransmissionInputError(
      'INVALID_DIMENSION',
      `${label}=${String(value)} must be a positive finite length in metres.`
    );
  }
  return value;
}

function requireInclination(value: Degrees, orientation: EnvelopeOrientation): number {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) {
    throw new BareBayLightTransmissionInputError(
      'INVALID_INCLINATION',
      `Bare-baie inclination=${String(value)} must be finite.`
    );
  }
  if (orientation === Orientation.HORIZONTAL && numeric !== 0) {
    throw new BareBayLightTransmissionInputError(
      'INVALID_ORIENTATION',
      `Orientation.HORIZONTAL requires inclination=0°, received ${numeric}°.`
    );
  }
  return Math.max(0, Math.min(90, numeric));
}

function rejectUnsupportedFamily(family: BareBayLightIntegrationFamily): void {
  if (family !== 'contour-only' && family !== 'destination-handled-lateral-or-overhang' && family !== 'fixed-projection') {
    throw new BareBayLightTransmissionInputError(
      'UNSUPPORTED_INTEGRATION_FAMILY',
      `Bare-baie light integration family '${String(family)}' is unsupported by the ` +
        `bounded Formules 210–211 path.`
    );
  }
}

function orientationInterpolated(
  values: readonly [number, number, number],
  tableOrientation: number
): number {
  const periodicValues = [values[0], values[1], values[2], values[1], values[0]] as const;
  return interpolateClamped(
    ORIENTATION_ANCHORS.map((anchor, index) => [anchor, periodicValues[index]] as const),
    tableOrientation
  );
}

/** ✅ Annexe IV Formule 216. Inputs are metres, so K is dimensionless. */
export function bareBayContourCoefficient(
  widthM: number,
  heightM: number,
  opaqueWallThicknessM: number
): number {
  const width = requirePositiveFinite(widthM, 'Bare-baie width');
  const height = requirePositiveFinite(heightM, 'Bare-baie height');
  const thickness = requirePositiveFinite(
    opaqueWallThicknessM,
    'Bare-baie opaque-wall thickness e'
  );
  const k = (width * height) / (thickness * (width + height));
  if (!Number.isFinite(k) || k <= 0) {
    throw new BareBayLightTransmissionInputError(
      'INVALID_DIMENSION',
      `Formule 216 produced invalid K=${String(k)}.`
    );
  }
  return k;
}

/** ✅ Annexe IV §3.3.3.2.1 Tableau 43 with numeric interpolation/clamping. */
export function annualDirectLightShare(
  orientation: EnvelopeOrientation,
  inclination: Degrees
): number {
  const tilt = requireInclination(inclination, orientation);
  const tableOrientation = tableOrientationFromSouth(orientation);
  return interpolateClamped(
    INCLINATION_ANCHORS.map((anchor) => [
      anchor,
      orientationInterpolated(TABLE_43[anchor], tableOrientation),
    ]),
    tilt
  );
}

/**
 * ✅ Annexe IV §3.3.3.2.2 Tables 44–45 with numeric interpolation/clamping.
 * The strict e < 5 cm identity branch is applied before table lookup.
 */
export function bareBayContourFactors(input: {
  orientation: EnvelopeOrientation;
  inclination: Degrees;
  k: number;
  opaqueWallThicknessM: number;
}): { direct: number; diffuse: number } {
  const thickness = requirePositiveFinite(
    input.opaqueWallThicknessM,
    'Bare-baie opaque-wall thickness e'
  );
  if (!Number.isFinite(input.k) || input.k <= 0) {
    throw new BareBayLightTransmissionInputError(
      'INVALID_DIMENSION',
      `Bare-baie contour coefficient K=${String(input.k)} must be positive and finite.`
    );
  }
  if (thickness < 0.05) return { direct: 1, diffuse: 1 };

  const tilt = requireInclination(input.inclination, input.orientation);
  const tableOrientation = tableOrientationFromSouth(input.orientation);
  const direct = interpolateClamped(
    INCLINATION_ANCHORS.map((anchor) => {
      const byOrientation = TABLE_44[anchor].map((row) =>
        interpolateK(row, input.k)
      ) as unknown as readonly [number, number, number];
      return [anchor, orientationInterpolated(byOrientation, tableOrientation)];
    }),
    tilt
  );
  const diffuse = interpolateClamped(
    INCLINATION_ANCHORS.map((anchor) => [
      anchor,
      interpolateK(TABLE_45[anchor], input.k),
    ]),
    tilt
  );
  return { direct, diffuse };
}

/**
 * ✅ Annexe IV §3.3.3.2.3 Tableau 52 for the contour-only, bare share.
 *
 * A protection product merely being present on the Window is intentionally
 * irrelevant: Formule 210 describes the no-protection-in-place share.
 */
export function variableIncidenceFactors(input: {
  framePosition: 'interior-flush' | 'other';
  k: number;
}): { direct: number; diffuse: number } {
  if (!Number.isFinite(input.k) || input.k <= 0) {
    throw new BareBayLightTransmissionInputError(
      'INVALID_DIMENSION',
      `Bare-baie contour coefficient K=${String(input.k)} must be positive and finite.`
    );
  }
  if (input.framePosition !== 'interior-flush' && input.framePosition !== 'other') {
    throw new BareBayLightTransmissionInputError(
      'INVALID_INSTALLATION_CONTEXT',
      `Bare-baie framePosition '${String(input.framePosition)}' must be ` +
        "'interior-flush' or 'other'."
    );
  }
  const factor = input.framePosition === 'interior-flush' && input.k > 1.5 ? 1 : 0.95;
  return { direct: factor, diffuse: factor };
}

/** @source ✅ Annexe IV Formula217 and Tables46–47, opaque projection only. */
function opaqueProjectionFactors(
  input: BareBayLightTransmissionInput,
  k: number
): { direct: number; diffuse: number } {
  if (input.bareBayLight.kind !== 'transparent') throw new Error('Transparent bay required.');
  const projection = input.bareBayLight.fixedProjection;
  if (projection === undefined || projection === null || projection.material !== 'opaque') {
    throw new BareBayLightTransmissionInputError('MISSING_INPUT',
      'Fixed-projection requires explicit opaque material and projection geometry; translucent projections remain unsupported.');
  }
  if (input.inclination !== 90 || input.revealNearMask?.kind !== 'none') {
    throw new BareBayLightTransmissionInputError('INVALID_INSTALLATION_CONTEXT',
      "Fixed-projection requires inclination=90 and revealNearMask.kind='none'; Tables46–47 already include contour.");
  }
  if (Object.keys(projection).some(key => !['material', 'length', 'angleFromVertical'].includes(key))) {
    throw new BareBayLightTransmissionInputError('INVALID_INSTALLATION_CONTEXT',
      'Opaque fixed-projection accepts only material, length and angleFromVertical; no extra optical or offset inputs.');
  }
  if (!Number.isFinite(projection.length) || projection.length < 0 ||
      !Number.isFinite(projection.angleFromVertical) || projection.angleFromVertical < 0 ||
      projection.angleFromVertical > 180) {
    throw new BareBayLightTransmissionInputError('INVALID_DIMENSION',
      'Fixed-projection length must be finite and nonnegative; angle from vertical must be finite within [0,180] degrees.');
  }
  const ratio = projection.length / input.bareBayLight.height;
  if (!Number.isFinite(ratio)) throw new BareBayLightTransmissionInputError('INVALID_DIMENSION', 'Formula217 ratio must be finite.');
  const orientation = tableOrientationFromSouth(input.orientation);
  const atRatio = PROJECTION_RATIO_ANCHORS.map((anchor, ri) => {
    const direct = interpolateClamped(PROJECTION_ANGLE_ANCHORS.map((angle, ai) => [angle,
      orientationInterpolated(OPAQUE_PROJECTION_DIRECT[ri][ai].map(row => interpolateK(row, k)) as [number, number, number], orientation),
    ]), projection.angleFromVertical);
    const diffuse = interpolateClamped(PROJECTION_ANGLE_ANCHORS.map((angle, ai) => [angle,
      interpolateK(OPAQUE_PROJECTION_DIFFUSE[ri][ai], k),
    ]), projection.angleFromVertical);
    return { anchor, direct, diffuse };
  });
  return {
    direct: interpolateClamped(atRatio.map(row => [row.anchor, row.direct]), ratio),
    diffuse: interpolateClamped(atRatio.map(row => [row.anchor, row.diffuse]), ratio),
  };
}

/**
 * @source ✅ Annexe IV §3.3.2/3.3.3 and Annexe III Eqs219–226: the fixed installation
 * belongs to declared solar factors and integrated light, never a second mask.
 * Returns whether this is the fixed-projection family, for mode admission.
 * This bounded family excludes movable protections and buffer-facing bays.
 */
export function validateFixedProjectionOwnership(window: Pick<Window,
  'bareLight' | 'revealNearMask' | 'baySolar' | 'assembledSolarFactors' | 'pmType' |
  'hasSecondPM' | 'protectedAssembledSolarFactors' | 'protectedLightTransmission' | 'nonSolarizedBuffer' | 'buffered'>,
  context: string
): boolean {
  const source = window.bareLight;
  const fixed = source?.kind === 'product-tlw' && source.integration.kind === 'transparent' &&
    source.integration.integrationFamily === 'fixed-projection';
  const declared = window.baySolar?.fixedProjectionIntegration;
  if (!fixed) {
    if (declared !== undefined) throw new Error(`${context}: fixedProjectionIntegration requires the fixed-projection light family.`);
    return false;
  }
  if (window.nonSolarizedBuffer !== undefined || window.buffered === true || window.pmType !== undefined || window.hasSecondPM !== false ||
      window.protectedAssembledSolarFactors !== undefined || window.protectedLightTransmission !== undefined) {
    throw new Error(`${context}: fixed-projection currently requires an exterior bay without movable protection and explicit hasSecondPM=false.`);
  }
  const solar = requireExteriorAirBaySolarProperties(window.baySolar, context);
  if (declared !== 'included-with-contour-in-sw' || solar.nearMasks.length !== 0 || window.revealNearMask?.kind !== 'none') {
    throw new Error(`${context}: fixed-projection requires solar factors explicitly including contour and projection, no separate reveal and empty nearMasks.`);
  }
  requireBbioSwComponents(window.assembledSolarFactors, context);
  return true;
}

/**
 * Compute Formules 210–211 and the Annexe III Eq. 225–226 decomposition.
 */
export function integrateBareBayLightTransmission(
  input: BareBayLightTransmissionInput
): IntegratedBareBayLightTransmissions {
  const tlw = requireFiniteUnitInterval(input.tlw, 'Assembled bare-window TLw');
  if (input.bareBayLight === undefined || input.bareBayLight === null) {
    throw new BareBayLightTransmissionInputError(
      'MISSING_INPUT',
      'Explicit bareBayLight properties are required for the Einat/Becl path.'
    );
  }

  if (input.nearMasks !== undefined) {
    if (input.revealNearMask === undefined || input.revealNearMask === null) throw new BareBayLightTransmissionInputError('MISSING_INPUT',
      'Actual near-mask ownership requires an explicit revealNearMask declaration.');
    validateEquivalentContourMaskOwnership(input.revealNearMask, input.nearMasks, 'Bare-baie light integration');
    validateNearMaskBayGeometry(input.nearMasks,
      { kind: 'product-tlw', tlw, integration: input.bareBayLight }, input.revealNearMask, 'Bare-baie light integration');
  }

  if (input.revealNearMask?.kind === 'equivalent-contour-inclusive') {
    validateWindowRevealNearMask(input.revealNearMask, input.inclination, 'Bare-baie light integration');
    validateWindowRevealAndBareBayGeometry(input.revealNearMask,
      { kind: 'product-tlw', tlw, integration: input.bareBayLight }, 'Bare-baie light integration');
  }

  if (input.bareBayLight.kind === 'opaque') {
    if (tlw !== 0) {
      throw new BareBayLightTransmissionInputError(
        'OPAQUE_WITH_NONZERO_TLW',
        `bareBayLight.kind='opaque' requires exact TLw=0; received TLw=${tlw}.`
      );
    }
    return { tliSp: 0, tliiSp: 0, tlidSp: 0, tldSp: 0 };
  }

  if (input.bareBayLight.kind !== 'transparent') {
    throw new BareBayLightTransmissionInputError(
      'MISSING_INPUT',
      `Unknown bareBayLight kind '${String((input.bareBayLight as { kind?: unknown }).kind)}'.`
    );
  }

  rejectUnsupportedFamily(input.bareBayLight.integrationFamily);
  const fixedProjection = input.bareBayLight.integrationFamily === 'fixed-projection';
  if (!fixedProjection && input.bareBayLight.fixedProjection !== undefined) {
    throw new BareBayLightTransmissionInputError('INVALID_INSTALLATION_CONTEXT',
      'Projection geometry requires the fixed-projection integration family.');
  }
  const destinationHandled = input.bareBayLight.integrationFamily === 'destination-handled-lateral-or-overhang';
  if (destinationHandled && input.revealNearMask?.kind !== 'equivalent-contour-inclusive') {
    throw new BareBayLightTransmissionInputError('MISSING_INPUT',
      'Destination-handled light integration requires complete equivalent-contour-inclusive masks.');
  }
  if (
    input.bareBayLight.framePosition !== 'interior-flush' &&
    input.bareBayLight.framePosition !== 'other'
  ) {
    throw new BareBayLightTransmissionInputError(
      'INVALID_INSTALLATION_CONTEXT',
      `Bare-baie framePosition '${String(input.bareBayLight.framePosition)}' must be ` +
        "'interior-flush' or 'other'."
    );
  }
  if (
    input.bareBayLight.diffusion === undefined ||
    input.bareBayLight.diffusion === null ||
    (input.bareBayLight.diffusion.kind !== 'non-diffusing' &&
      input.bareBayLight.diffusion.kind !== 'diffusing')
  ) {
    throw new BareBayLightTransmissionInputError(
      'INVALID_DIFFUSION_DISPOSITION',
      'Bare-baie diffusion must explicitly declare non-diffusing or a diffusing TLw_dif.'
    );
  }
  if (
    input.bareBayLight.diffusion.kind === 'non-diffusing' &&
    Object.prototype.hasOwnProperty.call(input.bareBayLight.diffusion, 'tlwDiffuse')
  ) {
    throw new BareBayLightTransmissionInputError(
      'INVALID_DIFFUSION_DISPOSITION',
      "Bare-baie diffusion kind='non-diffusing' contradicts an authored tlwDiffuse value."
    );
  }
  const k = bareBayContourCoefficient(
    input.bareBayLight.width,
    input.bareBayLight.height,
    input.bareBayLight.opaqueWallThickness
  );
  const rdir = annualDirectLightShare(input.orientation, input.inclination);
  // ✅ §3.3.3.2.2: the complete hourly equivalent masks already include contour.
  const fbati = fixedProjection ? opaqueProjectionFactors(input, k) : destinationHandled ? { direct: 1, diffuse: 1 } : bareBayContourFactors({
    orientation: input.orientation,
    inclination: input.inclination,
    k,
    opaqueWallThicknessM: input.bareBayLight.opaqueWallThickness,
  });
  const contourIncidence = variableIncidenceFactors({
    framePosition: input.bareBayLight.framePosition,
    k,
  });
  // ✅ Table52: a physical overhang qualifies; an equivalent contour head alone does not.
  const overhang = input.revealNearMask?.kind === 'equivalent-contour-inclusive' &&
    input.revealNearMask.physicalInstallation !== 'lateral-only';
  const friv = fixedProjection || overhang ? { direct: 1, diffuse: 1 } : contourIncidence;
  const weightedCorrection =
    rdir * fbati.direct * friv.direct +
    (1 - rdir) * fbati.diffuse * friv.diffuse;
  requireFiniteUnitInterval(weightedCorrection, 'Formules 210–211 weighted correction');

  const tlwDiffuse =
    input.bareBayLight.diffusion.kind === 'non-diffusing'
      ? 0
      : input.bareBayLight.diffusion.tlwDiffuse;
  if (!Number.isFinite(tlwDiffuse) || tlwDiffuse < 0 || tlwDiffuse > tlw) {
    throw new BareBayLightTransmissionInputError(
      'INVALID_DIFFUSE_SHARE',
      `TLw_dif=${String(tlwDiffuse)} must be finite and within [0, TLw=${tlw}] so ` +
        'Tlii_sp cannot become negative.'
    );
  }

  const tliSp = weightedCorrection * tlw;
  const tlidSp = weightedCorrection * tlwDiffuse;
  const tliiSp = tliSp - tlidSp;
  for (const [name, value] of Object.entries({ tliSp, tliiSp, tlidSp })) {
    requireFiniteUnitInterval(value, name);
  }
  return { tliSp, tliiSp, tlidSp, tldSp: tliSp };
}

/**
 * Resolve the one truthful bare-baie source declaration to the transmission
 * shape consumed by Eqs. 231–233.
 *
 * Product TLw is integrated once under Annexe IV Formules 210–211. A declared
 * Tli_sp/Tlid_sp pair is already the integrated `sp,b` result: Annexe III
 * Eq. 225 gives Tlii_sp = Tli_sp - Tlid_sp and Eq. 226 gives Tld_sp = Tli_sp.
 */
export function resolveWindowBareLightTransmissions(
  input: WindowBareLightResolutionInput
): IntegratedBareBayLightTransmissions {
  if (input.source === undefined || input.source === null) {
    throw new BareBayLightTransmissionInputError(
      'MISSING_INPUT',
      'Explicit bareLight source is required for the Einat/Becl path.'
    );
  }
  switch (input.source.kind) {
    case 'product-tlw':
      return integrateBareBayLightTransmission({
        tlw: input.source.tlw,
        orientation: input.orientation,
        inclination: input.inclination,
        bareBayLight: input.source.integration,
        revealNearMask: input.revealNearMask,
        nearMasks: input.nearMasks,
      });
    case 'declared-integrated': {
      if (input.nearMasks !== undefined) {
        if (input.revealNearMask === undefined || input.revealNearMask === null) throw new BareBayLightTransmissionInputError('MISSING_INPUT',
          'Actual near-mask ownership requires an explicit revealNearMask declaration.');
        validateNearMaskBayGeometry(input.nearMasks, input.source, input.revealNearMask, 'Declared bare-baie light');
      }
      if (input.revealNearMask?.kind === 'equivalent-contour-inclusive') {
        throw new BareBayLightTransmissionInputError('INVALID_INSTALLATION_CONTEXT',
          'Complete equivalent masks currently require destination-handled product-TLw input.');
      }
      const tliSp = requireFiniteUnitInterval(input.source.tliSp, 'Declared Tli_sp');
      const tlidSp = requireFiniteUnitInterval(input.source.tlidSp, 'Declared Tlid_sp');
      if (tlidSp > tliSp) {
        throw new BareBayLightTransmissionInputError(
          'INVALID_DECLARED_PAIR',
          `Declared Tlid_sp=${tlidSp} must be within [0, Tli_sp=${tliSp}] so ` +
            'Eq. 225 Tlii_sp cannot become negative.'
        );
      }
      return { tliSp, tliiSp: tliSp - tlidSp, tlidSp, tldSp: tliSp };
    }
    case 'unavailable':
      throw new BareBayLightTransmissionInputError(
        'MISSING_INPUT',
        `Bare-baie light source is unavailable: ${input.source.reason}`
      );
    default:
      throw new BareBayLightTransmissionInputError(
        'MISSING_INPUT',
        'Unknown bareLight source kind.'
      );
  }
}
