/**
 * Window solar gain calculations for Th-BCE 2020
 * Implements Fs1, Fs2, Fs3 distribution
 * Source: Annexe III §5.10.3.7 (Eqs. 219-221, Fs1/Fs2/Fs3) and Annexe IV
 * fascicule 3 §3.1.2 (solar factor component decomposition)
 */

import {
  WindowSolarGains,
  WindowOpticalProperties,
  ShadingFactors,
  SurfaceIrradiance,
} from './types.js';
import { watts } from '../../utils/units.js';

/**
 * Calculate solar gains through a window
 * Distributes into Fs1 (transmitted), Fs2 (to external temp), Fs3 (ventilated gap)
 */
export function calculateWindowSolarGains(
  irradiance: SurfaceIrradiance,
  windowArea: number,
  opticalProperties: WindowOpticalProperties,
  shadingFactors: ShadingFactors
): WindowSolarGains {
  // Effective window area (excluding frame)
  const effectiveArea = windowArea * (1 - opticalProperties.frameRatio);

  // Apply shading
  const effectiveIrradiance = irradiance.total * shadingFactors.total;

  // Total incident solar energy
  const incidentSolar = effectiveIrradiance * effectiveArea;

  /**
   * Split per the standard glazing decomposition (g = τe + secondary inward
   * heat transfer from absorption; EN 410, Annexe IV fasc. 3 §3.1.2 components):
   * - Fs1: directly transmitted shortwave = τe × incident
   * - Fs2: secondary inward flux from absorbed radiation = (g − τe) × incident
   *   (routed to the surface node via φsl = Fs2 + Ftvc downstream)
   * - Fs3: ventilated cavity (0 here - no ventilated gap modeled)
   * Total = g × incident by construction, which is the definition of g.
   * @source ✅ EN 410 and Annexe IV fasc. 3 §3.1.2.
   */
  const g = opticalProperties.gValue;
  const tau = opticalProperties.transmittance;
  if (tau > g + 1e-9) {
    throw new Error(
      `Inconsistent window optical properties: transmittance ${tau} exceeds g-value ${g}. ` +
        `g = τe + secondary inward fraction, so τe ≤ g must hold.`
    );
  }
  const Fs1 = incidentSolar * tau;
  const Fs3 = 0;
  const Fs2 = Math.max(0, incidentSolar * g - Fs1 - Fs3);

  return {
    Fs1: watts(Fs1),
    Fs2: watts(Fs2),
    Fs3: watts(Fs3),
    total: watts(Fs1 + Fs2 + Fs3),
  };
}

/**
 * Calculate combined shading factor
 */
export function calculateCombinedShading(
  permanent: number,
  movable: number,
  horizon: number
): ShadingFactors {
  // Shading factors multiply
  const total = permanent * movable * horizon;

  return {
    permanent,
    movable,
    horizon,
    total,
  };
}

/**
 * Calculate g-value from transmittance and absorptance
 * g = τ + qi * α
 * where qi is the inward flowing fraction of absorbed radiation
 */
export function calculateGValue(
  transmittance: number,
  absorptance: number,
  /**
   * Inward flowing fraction of absorbed radiation
   * @source 🔧 Engineering assumption - typical for double glazing
   * @value 0.33 (dimensionless)
   */
  inwardFlowingFraction: number = 0.33
): number {
  return transmittance + inwardFlowingFraction * absorptance;
}

/**
 * Create window optical properties from g-value
 * Approximate method when detailed properties not available
 */
export function createWindowPropertiesFromGValue(
  gValue: number,
  /**
   * Frame ratio (frame area / total window area)
   * @source 🔧 Engineering assumption - typical window frame
   * @value 0.2 (20%)
   */
  frameRatio: number = 0.2
): WindowOpticalProperties {
  /**
   * Typical relationships for double glazing
   * @source 🔧 Engineering assumption - glazing optical properties
   */
  const transmittance = gValue * 0.85;
  const absorptance = (gValue - transmittance) * 3; // qi ≈ 0.33
  const reflectance = 1 - transmittance - absorptance;

  return {
    transmittance,
    absorptance,
    reflectance,
    gValue,
    frameRatio,
  };
}

/**
 * Calculate solar gains for all windows in a zone
 */
export function calculateZoneSolarGains(
  windows: Array<{
    area: number;
    orientation: { azimuth: number; tilt: number };
    opticalProperties: WindowOpticalProperties;
    shadingFactors: ShadingFactors;
    irradiance: SurfaceIrradiance;
  }>
): WindowSolarGains {
  let totalFs1 = 0;
  let totalFs2 = 0;
  let totalFs3 = 0;

  for (const window of windows) {
    const gains = calculateWindowSolarGains(
      window.irradiance,
      window.area,
      window.opticalProperties,
      window.shadingFactors
    );

    totalFs1 += gains.Fs1;
    totalFs2 += gains.Fs2;
    totalFs3 += gains.Fs3;
  }

  return {
    Fs1: watts(totalFs1),
    Fs2: watts(totalFs2),
    Fs3: watts(totalFs3),
    total: watts(totalFs1 + totalFs2 + totalFs3),
  };
}

/**
 * Calculate monthly solar gain factors
 * Used for seasonal calculations
 */
export function calculateMonthlySolarGainFactors(
  monthlyIrradiation: number[], // W/m² for each month
  windowProperties: WindowOpticalProperties,
  shadingSchedule: number[] // Monthly shading factors
): number[] {
  return monthlyIrradiation.map((irrad, month) => {
    const shading = shadingSchedule[month] || 1;
    return irrad * windowProperties.gValue * shading;
  });
}

/**
 * Typical window properties by type
 * @source 🔧 Engineering assumptions - typical glazing systems
 * Values based on standard window configurations
 */
export const TYPICAL_WINDOW_PROPERTIES: Record<string, WindowOpticalProperties> = {
  SINGLE_CLEAR: {
    transmittance: 0.83,
    absorptance: 0.09,
    reflectance: 0.08,
    gValue: 0.86,
    frameRatio: 0.2,
  },
  DOUBLE_CLEAR: {
    transmittance: 0.7,
    absorptance: 0.15,
    reflectance: 0.15,
    gValue: 0.75,
    frameRatio: 0.2,
  },
  DOUBLE_LOW_E: {
    transmittance: 0.6,
    absorptance: 0.15,
    reflectance: 0.25,
    gValue: 0.65,
    frameRatio: 0.2,
  },
  TRIPLE_LOW_E: {
    transmittance: 0.5,
    absorptance: 0.2,
    reflectance: 0.3,
    gValue: 0.57,
    frameRatio: 0.25,
  },
};
