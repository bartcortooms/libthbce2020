/** The sun on a surface behind its masks: Annexe III §3.2.3, Eqs. 7–25, for a bay, an opaque surface or the glazing of a buffer. */
import type { WindowRevealNearMask } from '../building/types.js';
import type { WeatherSolarAngles } from '../climate/weather-solar-angles.js';
import { type Degrees, type Hours, radians } from '../../utils/units.js';
import { applyAzimuthalMaskDirectFactor, checkedAzimuthalMaskDirectFactor, validateAzimuthalMasks, type AzimuthalMask } from './azimuthal-mask.js';
import { applyNearMaskFactors, checkedNearMaskFactors, validateNearMasks, type NearMask, type NearMaskFactors } from './near-mask.js';
import { applyRevealNearMaskFactors, calculateRevealNearMaskFactors, prepareRevealNearMask, type PreparedRevealNearMask,
  type RevealNearMaskFactors } from './reveal-near-mask.js';
import { fixedSurface, fixedSurfaceIrradiance, type FixedSurface } from './surface-irradiance.js';
import type { SurfaceIrradiance, SurfaceOrientation } from './types.js';

/** @source ✅ Annexe III §3.2.2: conventional reflection of the ground, for heat and for light. */
const GROUND_REFLECTANCE = 0.2;

/** A checked surface and its masks. Neither moves, so a year prepares them once. */
export interface MaskedSurface {
  readonly surface: FixedSurface;
  readonly inclination: Degrees;
  /** Only a bay has one. */
  readonly reveal?: PreparedRevealNearMask;
  readonly azimuthalMasks: readonly AzimuthalMask[];
  readonly nearMasks: readonly NearMask[];
  /** Notes that Eq. 20 was used with the head clearance of AMB-043. */
  readonly onHeadClearance: () => void;
}

export function prepareMaskedSurface({ surface, reveal, ...masked }: Omit<MaskedSurface, 'surface' | 'reveal'> &
  { surface: SurfaceOrientation, reveal?: WindowRevealNearMask }, context: string): MaskedSurface {
  validateAzimuthalMasks(masked.azimuthalMasks, context);
  validateNearMasks(masked.nearMasks, context);
  return { ...masked, surface: fixedSurface(surface),
    ...(reveal === undefined ? {} : { reveal: prepareRevealNearMask(reveal, masked.inclination, context) }) };
}

/** The factors of every mask of a surface at one position of the sun. Heat and light share them (§§3.2.3.16–18). */
export interface MaskFactors {
  readonly reveal?: RevealNearMaskFactors;
  readonly horizon: 0 | 1;
  readonly near: NearMaskFactors;
}

export function maskFactors(masked: MaskedSurface, angles: WeatherSolarAngles, simulationTime: Hours, context: string): MaskFactors {
  const sun = { relativeSolarAzimuth: radians(angles.psi - masked.surface.annexAzimuth), solarHeight: angles.gamma, context,
    inclination: masked.inclination, onEngineeringAssumption: masked.onHeadClearance };
  const { reveal } = masked;
  return {
    ...(reveal === undefined ? {} : { reveal: calculateRevealNearMaskFactors({ ...sun, nearMask: reveal.nearMask }, reveal) }),
    horizon: checkedAzimuthalMaskDirectFactor({ ...sun, masks: masked.azimuthalMasks, simulationTime }),
    near: checkedNearMaskFactors({ ...sun, masks: masked.nearMasks })
  };
}

/** What reaches the surface: W/m² from the irradiances of the weather, or lux from its illuminances. */
export function receivedBehindMasks(directNormal: number, diffuseHorizontal: number, angles: WeatherSolarAngles,
  masked: MaskedSurface, factors: MaskFactors, context: string): SurfaceIrradiance {
  const open = fixedSurfaceIrradiance(directNormal, diffuseHorizontal, angles, masked.surface, GROUND_REFLECTANCE);
  const behindReveal = factors.reveal === undefined ? open : applyRevealNearMaskFactors(open, factors.reveal, context);
  return applyNearMaskFactors(applyAzimuthalMaskDirectFactor(behindReveal, factors.horizon, context), factors.near, context);
}
