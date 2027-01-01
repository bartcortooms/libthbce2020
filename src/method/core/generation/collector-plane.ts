/**
 * Sunlight on the plane of solar collectors, after shading (Annexe III §3.2, Eq. 26).
 * The same directions, slopes and distant obstacles as a field of solar panels.
 */
import type { WeatherData } from '../climate/types.js';
import { requireWeatherSolarAngles } from '../climate/weather-solar-angles.js';
import { calculateWeatherSurfaceIrradiance } from '../solar/surface-irradiance.js';
import { calculateAzimuthalMaskDirectFactor, validateAzimuthalMasks } from '../solar/azimuthal-mask.js';
import { annexAzimuthDegrees, orientationToRepositoryAzimuth } from '../solar/orientation-conventions.js';
import { hours, radians } from '../../utils/units.js';
import { PV_GROUND_ALBEDO, photovoltaicVerticalFarMaskFactor, type PhotovoltaicFarMasks } from './photovoltaic-field.js';

export interface CollectorPlane {
  /** Slope β, from 0 (flat) to 90 (upright). */
  readonly tiltDeg: number;
  /** Direction α: 0 south, 90 west, 180 north, 270 east. */
  readonly azimuthDeg: number;
  /** Distant obstacles, which hide the sun but not the sky. */
  readonly farMasks: PhotovoltaicFarMasks;
}

export class CollectorPlaneError extends Error {
  constructor(readonly field: string, message: string) {
    super(message);
    this.name = 'CollectorPlaneError';
  }
}

function requireFarMasks(masks: PhotovoltaicFarMasks): void {
  if (masks?.kind === 'NO_FAR_MASK') {
    if (typeof masks.source !== 'string' || !masks.source.trim()) {
      throw new CollectorPlaneError('farMasks.source', 'Say where it comes from that nothing distant hides the sun.');
    }
    return;
  }
  if (masks?.kind !== 'DECLARED' || !Array.isArray(masks.azimuthalMasks) || !Array.isArray(masks.verticalPlanes) ||
      masks.azimuthalMasks.length + masks.verticalPlanes.length === 0) {
    throw new CollectorPlaneError('farMasks', 'Declare the distant obstacles, or NO_FAR_MASK with its source.');
  }
  try { validateAzimuthalMasks(masks.azimuthalMasks, 'Collector plane'); }
  catch (error) { throw new CollectorPlaneError('farMasks.azimuthalMasks', error instanceof Error ? error.message : String(error)); }
  masks.verticalPlanes.forEach((plane, index) => {
    for (const field of ['distanceM', 'heightAboveFieldCentreM'] as const) {
      if (!Number.isFinite(plane[field]) || plane[field] < 0) {
        throw new CollectorPlaneError(`farMasks.verticalPlanes[${index}].${field}`, 'Give a length of at least 0 m.');
      }
    }
  });
}

export function requireCollectorPlane(plane: CollectorPlane): void {
  for (const [field, highest] of [['tiltDeg', 90], ['azimuthDeg', 360]] as const) {
    if (!(plane[field] >= 0 && plane[field] <= highest)) {
      throw new CollectorPlaneError(field, `Give an angle from 0 to ${highest} degrees.`);
    }
  }
  requireFarMasks(plane.farMasks);
}

type Sunlight = Pick<WeatherData, 'directNormalRadiation' | 'diffuseHorizontalRadiation' | 'solarElevation' | 'solarAzimuth'>;

/** Prepare a plane. The result gives Isr* in W/m² for one hour (iteration = hour of the year − 1). */
export function prepareCollectorPlane(plane: CollectorPlane): (iteration: number, weather: Sunlight) => number {
  requireCollectorPlane(plane);
  const { farMasks: masks } = plane;
  const surface = { tilt: plane.tiltDeg * Math.PI / 180,
    azimuth: orientationToRepositoryAzimuth(annexAzimuthDegrees(plane.azimuthDeg)) * Math.PI / 180 };
  const annexAzimuth = plane.azimuthDeg % 360 * Math.PI / 180;
  return (iteration, weather) => {
    const context = `solar collectors at hour ${iteration}`;
    const angles = requireWeatherSolarAngles(weather, `for ${context}`);
    const { direct, diffuse, reflected } = calculateWeatherSurfaceIrradiance(weather.directNormalRadiation,
      weather.diffuseHorizontalRadiation, angles, surface, PV_GROUND_ALBEDO);
    if (masks.kind === 'NO_FAR_MASK') return direct + diffuse + reflected;
    const relativeAzimuth = angles.psi - annexAzimuth;
    const lit = calculateAzimuthalMaskDirectFactor({ masks: masks.azimuthalMasks, relativeSolarAzimuth: radians(relativeAzimuth),
      solarHeight: angles.gamma, simulationTime: hours(iteration + 1), context }) === 1 &&
      masks.verticalPlanes.every(item => photovoltaicVerticalFarMaskFactor(item, relativeAzimuth, angles.gamma) === 1);
    return (lit ? direct : 0) + diffuse + reflected;
  };
}
