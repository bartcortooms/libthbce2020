import { Orientation } from '../building/types.js';
import type { EnvelopeOrientation } from '../building/types.js';
import { radians } from '../../utils/units.js';
import type { Radians } from '../../utils/units.js';

export type CapturedFrenchOrientation =
  | 'Nord'
  | 'Nord-Est'
  | 'Est'
  | 'Sud-Est'
  | 'Sud'
  | 'Sud-Ouest'
  | 'Ouest'
  | 'Nord-Ouest';

declare const repositoryAzimuthBrand: unique symbol;
declare const annexAzimuthBrand: unique symbol;
declare const annexAzimuthRadiansBrand: unique symbol;

/** Solar model azimuth in clockwise degrees from north. */
export type RepositoryAzimuthDegrees = number & {
  readonly [repositoryAzimuthBrand]: true;
};

/** Clockwise degrees from south, as defined by Annexe III §3.2.2. */
export type AnnexAzimuthDegrees = number & {
  readonly [annexAzimuthBrand]: true;
};

/** Clockwise radians from south, normalized to [0, 2pi). */
export type AnnexAzimuthRadians = Radians & {
  readonly [annexAzimuthRadiansBrand]: true;
};

/** ✅ Annexe III §3.2.2: alpha is clockwise from south, within [0°, 360°]. */
export function annexAzimuthDegrees(value: number): AnnexAzimuthDegrees {
  if (!Number.isFinite(value) || value < 0 || value > 360) {
    throw new Error(
      `Annex azimuth must be finite and within [0, 360]; received ${String(value)}.`
    );
  }
  return value as AnnexAzimuthDegrees;
}

/** Preserve intermediate source angles; canonicalize only exact compass aliases. */
export function annexAzimuthToOrientation(value: number): Exclude<EnvelopeOrientation, Orientation.HORIZONTAL> {
  const alpha = annexAzimuthDegrees(value);
  switch (alpha) {
    case 0: case 360: return Orientation.SOUTH;
    case 45: return Orientation.SOUTHWEST;
    case 90: return Orientation.WEST;
    case 135: return Orientation.NORTHWEST;
    case 180: return Orientation.NORTH;
    case 225: return Orientation.NORTHEAST;
    case 270: return Orientation.EAST;
    case 315: return Orientation.SOUTHEAST;
    default: return alpha;
  }
}

/** Stable grouping/report label; 0°, 360° and SOUTH describe the same bearing. */
export function orientationKey(orientation: EnvelopeOrientation): string {
  if (typeof orientation === 'number') {
    const canonical = annexAzimuthToOrientation(orientation);
    return typeof canonical === 'number' ? `annex:${canonical}` : canonical;
  }
  if (orientation !== Orientation.HORIZONTAL) orientationToRepositoryAzimuth(orientation);
  return orientation;
}

export function orientationsEqual(a: EnvelopeOrientation, b: EnvelopeOrientation): boolean {
  return orientationKey(a) === orientationKey(b);
}

export function capturedFrenchOrientationToOrientation(
  label: CapturedFrenchOrientation
): Exclude<Orientation, Orientation.HORIZONTAL> {
  switch (label) {
    case 'Nord':
      return Orientation.NORTH;
    case 'Nord-Est':
      return Orientation.NORTHEAST;
    case 'Est':
      return Orientation.EAST;
    case 'Sud-Est':
      return Orientation.SOUTHEAST;
    case 'Sud':
      return Orientation.SOUTH;
    case 'Sud-Ouest':
      return Orientation.SOUTHWEST;
    case 'Ouest':
      return Orientation.WEST;
    case 'Nord-Ouest':
      return Orientation.NORTHWEST;
    default:
      throw new Error(
        `Unsupported captured French bay orientation: ${String(label)}.`
      );
  }
}

export function orientationToRepositoryAzimuth(
  orientation: Exclude<EnvelopeOrientation, Orientation.HORIZONTAL>
): RepositoryAzimuthDegrees {
  if (typeof orientation === 'number') {
    return ((annexAzimuthDegrees(orientation) + 180) % 360) as RepositoryAzimuthDegrees;
  }
  switch (orientation) {
    case Orientation.NORTH:
      return 0 as RepositoryAzimuthDegrees;
    case Orientation.NORTHEAST:
      return 45 as RepositoryAzimuthDegrees;
    case Orientation.EAST:
      return 90 as RepositoryAzimuthDegrees;
    case Orientation.SOUTHEAST:
      return 135 as RepositoryAzimuthDegrees;
    case Orientation.SOUTH:
      return 180 as RepositoryAzimuthDegrees;
    case Orientation.SOUTHWEST:
      return 225 as RepositoryAzimuthDegrees;
    case Orientation.WEST:
      return 270 as RepositoryAzimuthDegrees;
    case Orientation.NORTHWEST:
      return 315 as RepositoryAzimuthDegrees;
    default:
      throw new Error(
        `A vertical bay requires a supported non-horizontal orientation; received ${String(
          orientation
        )}.`
      );
  }
}

export function repositoryToAnnexAzimuth(
  repositoryAzimuth: RepositoryAzimuthDegrees
): AnnexAzimuthDegrees {
  if (
    !Number.isFinite(repositoryAzimuth) ||
    repositoryAzimuth < 0 ||
    repositoryAzimuth >= 360
  ) {
    throw new Error(
      `Repository azimuth must be finite and within [0, 360); received ${String(
        repositoryAzimuth
      )}.`
    );
  }
  return ((repositoryAzimuth + 180) % 360) as AnnexAzimuthDegrees;
}

/**
 * Convert compass angles (clockwise from north) to the
 * Annexe III component convention (clockwise from south).
 */
export function repositoryRadiansToAnnexRadians(
  repositoryAzimuth: number
): AnnexAzimuthRadians {
  const fullTurn = 2 * Math.PI;
  if (
    !Number.isFinite(repositoryAzimuth) ||
    repositoryAzimuth < 0 ||
    repositoryAzimuth >= fullTurn
  ) {
    throw new Error(
      `Repository azimuth must be finite and within [0, 2pi); received ${String(
        repositoryAzimuth
      )}.`
    );
  }
  return radians((repositoryAzimuth + Math.PI) % fullTurn) as AnnexAzimuthRadians;
}
