import {
  GramsPerKilogram,
  KilogramsPerKilogram,
  gramsPerKilogram,
  gramsPerKilogramToKilogramsPerKilogram,
} from '../../utils/units.js';

declare const sourceWe0Brand: unique symbol;
declare const sourceWe0HumidityRatioBrand: unique symbol;
declare const conventionalSiteWeBrand: unique symbol;

/**
 * Provenance carried by a `we` value after the literal §3.1.3.4 altitude
 * correction has been applied to conventional `we0`.
 */
/**
 * @source 🔧 Engineering provenance identifier for the literal Annexe III §3.1.3.4 site-we correction (A984; J4974).
 * Unitless tag spelling, not a regulatory parameter or independent humidity measurement; it does not authorize generic/indoor humidity or an initializer.
 */
export const CONVENTIONAL_SITE_WE_PROVENANCE =
  'annex-iii-3.1.3.4-altitude-corrected-site-we' as const;

/**
 * Altitude-corrected conventional-weather site humidity (`we`).
 *
 * The source domains are `we0 in [0, 25] g/kg` and
 * `altcorr in {100, 500, 900} m`, so the literal
 * `(we0 - 0.0025*altcorr)/1000` result is exactly bounded by
 * `[-0.00225, 0.02475] kg/kg`. The negative lower limb is source-produced;
 * it is not a valid generic or indoor humidity ratio.
 */
export type ConventionalSiteWe = number & {
  readonly __brand: 'ConventionalSiteWe';
  readonly [conventionalSiteWeBrand]: 'Annexe III §3.1.3.4 site we';
};

/**
 * @source ✅ Derived from Arrêté du 4 août 2021, Annexe III §3.1.2 Table 1 and §3.1.3.4 (A877/984/991–993; J4867/4974/4981–4983).
 * Minimum (0 g/kg dry air - 0.0025 × 900)/1000 = -0.00225 kg/kg dry air. This is the literal site-we lower bound, not a printed generic-humidity bound or a clamp.
 */
const MIN_CONVENTIONAL_SITE_WE = -0.00225;
/**
 * @source ✅ Derived from Arrêté du 4 août 2021, Annexe III §3.1.2 Table 1 and §3.1.3.4 (A877/984/991–993; J4867/4974/4981–4983).
 * Maximum (25 g/kg dry air - 0.0025 × 100)/1000 = 0.02475 kg/kg dry air. The source altcorr set is 100/500/900 m; no project altitude or humidity is defaulted.
 */
const MAX_CONVENTIONAL_SITE_WE = 0.02475;

export function conventionalSiteWe(value: number, context: string): ConventionalSiteWe {
  if (
    !Number.isFinite(value) ||
    value < MIN_CONVENTIONAL_SITE_WE ||
    value > MAX_CONVENTIONAL_SITE_WE
  ) {
    throw new Error(
      `Invalid altitude-corrected conventional site we ${context}: ${value} kg/kg. ` +
        'Annexe III §§3.1.2 and 3.1.3.4 derive the exact range [-0.00225, 0.02475].'
    );
  }
  return value as ConventionalSiteWe;
}

/**
 * Raw conventional-weather `we0` value.
 *
 * Annexe III §3.1.2 defines this input in g water / kg dry air and bounds it
 * to [0, 25]. It must not be passed to calculations expecting kg/kg.
 */
export type SourceWe0 = GramsPerKilogram & {
  readonly [sourceWe0Brand]: 'Annexe III §3.1.2 we0';
};

/**
 * Conventional-weather `we0` after the sole g/kg -> kg/kg unit conversion,
 * but before the project-altitude correction. This remains distinct from a
 * generic humidity ratio so only the validated weather carrier can enter
 * §3.1.3.4.
 */
export type SourceWe0HumidityRatio = KilogramsPerKilogram & {
  readonly [sourceWe0HumidityRatioBrand]: 'Annexe III §3.1.2 we0 in kg/kg';
};

export function sourceWe0(value: number): SourceWe0 {
  if (!Number.isFinite(value) || value < 0 || value > 25) {
    throw new Error(
      `Invalid conventional-weather we0: ${value} g/kg. Annexe III §3.1.2 requires 0-25 g/kg.`
    );
  }
  return gramsPerKilogram(value) as SourceWe0;
}

/**
 * The sole raw-weather g/kg -> runtime kg/kg boundary.
 *
 * Annexe III §3.1.3.4 writes the altitude-corrected result as
 * `(we0 - correction) / 1000`. Altitude correction is applied later in the
 * same runtime unit, so the raw `we0` itself crosses units exactly once here.
 */
export function sourceWe0ToHumidityRatio(value: SourceWe0): SourceWe0HumidityRatio {
  return gramsPerKilogramToKilogramsPerKilogram(value) as SourceWe0HumidityRatio;
}
