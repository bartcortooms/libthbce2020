import {
  getRawValue,
  wattsPerSquareMeter,
  wattsPerSquareMeterKelvin,
} from '../../utils/units.js';
import type {
  Celsius,
  Radians,
  WattsPerSquareMeter,
  WattsPerSquareMeterKelvin,
} from '../../utils/units.js';

/**
 * Exterior long-wave radiative coefficient h_re.
 *
 * @source ✅ Th-BCE 2020 Annexe III §3.2.2, Table 2.
 * @value 5.5 W/(m².K)
 */
const EXTERIOR_COLD_SKY_RADIATIVE_COEFFICIENT: WattsPerSquareMeterKelvin =
  wattsPerSquareMeterKelvin(5.5);

export interface ColdSkyFluxDensityInput {
  skyTemperature: Celsius;
  exteriorTemperature: Celsius;
  /** Surface inclination beta in radians, from horizontal, in [0, pi]. */
  inclination: Radians;
  context: string;
}

function requireFiniteValue(value: unknown, name: string, context: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(
      `Invalid ${name} for cold-sky Eq. 17 ${context}: ${String(value)}. ` +
        'A finite value is required.'
    );
  }
  return value;
}

/**
 * Calculate the signed exterior cold-sky flux density Qer* from Eq. 17.
 *
 * Qer* = h_re * (Teciel - Te) * max(cos(beta), 0)
 *
 * Solar position is deliberately absent: Eq. 17 applies identically by day
 * and night. A colder sky therefore produces a negative flux density.
 *
 * @source ✅ Th-BCE 2020 Annexe III §3.2.3.9, Eq. 17; h_re from
 *   §3.2.2, Table 2.
 * REQ-036
 */
export function calculateColdSkyFluxDensity(
  input: ColdSkyFluxDensityInput
): WattsPerSquareMeter {
  const skyTemperature = requireFiniteValue(
    input.skyTemperature,
    'sky temperature Teciel',
    input.context
  );
  const exteriorTemperature = requireFiniteValue(
    input.exteriorTemperature,
    'exterior temperature Te',
    input.context
  );
  const inclination = requireFiniteValue(input.inclination, 'surface inclination beta', input.context);

  if (inclination < 0 || inclination > Math.PI) {
    throw new Error(
      `Invalid surface inclination beta for cold-sky Eq. 17 ${input.context}: ` +
        `${String(inclination)} rad. Annexe III §3.2.2 requires beta in [0, pi].`
    );
  }

  // The explicit branch preserves the mathematical zero at and below the
  // vertical boundary, without cosine residue or a signed negative zero.
  if (inclination >= Math.PI / 2) {
    return wattsPerSquareMeter(0);
  }

  const skyViewProjection = Math.cos(inclination);

  return wattsPerSquareMeter(
    getRawValue(EXTERIOR_COLD_SKY_RADIATIVE_COEFFICIENT) *
      (skyTemperature - exteriorTemperature) *
      skyViewProjection
  );
}
