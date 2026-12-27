import { validateNearMasks, type NearMask } from './near-mask.js';
import { validateAzimuthalMasks, type AzimuthalMask } from './azimuthal-mask.js';
/**
 * Source-shaped assembled bay solar-factor inputs.
 *
 * Annexe IV §3.1.2 defines the three Sw components and their global sum.
 * Annexe III §5.10.3.7 Eq. (223) selects the `c` components for Th-BC;
 * Eq. (224) separately selects the `e` components for Th-D. A global
 * e-condition Sw value therefore cannot allocate the required c components.
 */

import { watts, type SquareMeters, type Watts, type WattsPerSquareMeter } from '../../utils/units.js';

export type SolarFactorCondition = 'c' | 'e';

export interface SwComponents {
  /** Short-wave radiation transmitted directly through the bay. */
  readonly sw1: number;
  /** Long-wave re-emission plus convective heat transfer. */
  readonly sw2: number;
  /** Heat carried by an interior-ventilated air layer. */
  readonly sw3: number;
}

export interface ExplicitAssembledBaySw {
  /** Consumption/reference-condition components required by Th-B/Th-C. */
  readonly c?: SwComponents;
  /** Summer-condition components used by Th-D; never a c-component fallback. */
  readonly e?: SwComponents;
}

/**
 * Direct exterior-air bays use b_solaire = 1. A buffer-space reduction
 * requires its own boundary declaration.
 */
export interface ExteriorAirBaySolarProperties {
  readonly exposure: 'EXTERIOR_AIR';
  readonly azimuthalMasks: readonly AzimuthalMask[];
  readonly nearMasks: readonly NearMask[];
  readonly bSolar: 1;
  /** Annexe IV §3.3.2: authored Sw already includes this contour/projection. */
  readonly fixedProjectionIntegration?: 'included-with-contour-in-sw';
}

export class SwComponentInputError extends Error {
  constructor(
    public readonly code:
      | 'MISSING_C_COMPONENTS'
      | 'MISSING_E_COMPONENTS'
      | 'MISSING_BAY_SOLAR'
      | 'INVALID_COMPONENT'
      | 'INCOHERENT_COMPONENT_SUM'
      | 'INVALID_DOOR_INPUT'
      | 'INVALID_BAY_SOLAR'
      | 'INVALID_SOLAR_GAIN_INPUT',
    message: string
  ) {
    super(message);
    this.name = 'SwComponentInputError';
  }
}

/**
 * Annexe III Eqs. 219–221 exterior-air mapping: no buffer-space attenuation,
 * so b_solaire,b is explicitly one.
 */
export function exteriorAirBaySolarProperties(context: string, azimuthalMasks: readonly AzimuthalMask[], nearMasks: readonly NearMask[]): ExteriorAirBaySolarProperties {
  requireContext(context);
  validateAzimuthalMasks(azimuthalMasks, context);
  validateNearMasks(nearMasks, context);
  return {
    exposure: 'EXTERIOR_AIR',
    azimuthalMasks,
    nearMasks,
    bSolar: 1,
  };
}

function requireContext(context: string): string {
  const normalized = context.trim();
  if (normalized.length === 0) {
    throw new Error('Sw component validation requires non-empty bay/mode context.');
  }
  return normalized;
}

function requireUnitInterval(value: number, field: string, context: string): number {
  if (!Number.isFinite(value) || value < 0 || value > 1) {
    throw new SwComponentInputError(
      'INVALID_COMPONENT',
      `${context}: ${field} must be finite and within [0, 1]; received ${String(value)}.`
    );
  }
  return value;
}

export function validateSwComponents(components: SwComponents, context: string): SwComponents {
  return checkComponents(components, requireContext(context));
}

/** For a context that is already checked. Reading an assembled context here would build its text at every hour. */
function checkComponents(components: SwComponents, sourceContext: string): SwComponents {
  const validated = {
    sw1: requireUnitInterval(components.sw1, 'Sw1', sourceContext),
    sw2: requireUnitInterval(components.sw2, 'Sw2', sourceContext),
    sw3: requireUnitInterval(components.sw3, 'Sw3', sourceContext),
  };
  // Annexe IV §3.1.2 defines the global sum. Annexe III §5.10.2
  // (pp. 209–210) bounds global Sw itself, including the bare c sum in Eq. 215.
  const total = validated.sw1 + validated.sw2 + validated.sw3;
  if (!Number.isFinite(total) || total > 1) {
    throw new SwComponentInputError(
      'INCOHERENT_COMPONENT_SUM',
      `${sourceContext}: Invalid bay solar input. Sw1=${validated.sw1}, Sw2=${validated.sw2}, ` +
        `Sw3=${validated.sw3} give global Sw=${total}. The sum Sw1 + Sw2 + Sw3 must be within [0, 1].`
    );
  }
  return validated;
}

/**
 * Select the explicit assembled c-condition triple required by Th-B/Th-C.
 *
 * Annexe III Eq. (215) relates global c/e values only; it does not define a
 * component allocation. Consequently an e triple is never transformed here.
 */
export function requireBbioSwComponents(
  datasets: ExplicitAssembledBaySw | undefined,
  context: string
): SwComponents {
  const sourceContext = requireContext(context);
  if (datasets?.c === undefined) {
    throw new SwComponentInputError(
      'MISSING_C_COMPONENTS',
      `${sourceContext}: Th-B/Th-C requires explicit assembled c-condition ` +
        'Sw1/Sw2/Sw3; an e-condition or global Sw value cannot supply them.'
    );
  }
  return checkComponents(datasets.c, `${sourceContext} [condition c]`);
}

/** Annexe III §5.10.3.7 Eq.224: Th-D selects e in every hour, not only summer. */
export function requireDhSwComponents(
  datasets: ExplicitAssembledBaySw | undefined,
  context: string
): SwComponents {
  const sourceContext = requireContext(context);
  if (datasets?.e === undefined) {
    throw new SwComponentInputError('MISSING_E_COMPONENTS',
      `${sourceContext}: Th-D requires explicit assembled e-condition Sw1/Sw2/Sw3; c components or a global Sw cannot supply them.`);
  }
  return checkComponents(datasets.e, `${sourceContext} [condition e]`);
}

export function requireExteriorAirBaySolarProperties(
  properties: ExteriorAirBaySolarProperties | undefined,
  context: string
): ExteriorAirBaySolarProperties {
  const sourceContext = requireContext(context);
  const checked = requireExteriorExposure(properties, sourceContext);
  validateAzimuthalMasks(checked.azimuthalMasks, sourceContext);
  validateNearMasks(checked.nearMasks, sourceContext);
  return checked;
}

/** All that Eqs. 219–221 need of a bay: their irradiance is already behind its masks. */
function requireExteriorExposure(properties: ExteriorAirBaySolarProperties | undefined, sourceContext: string): ExteriorAirBaySolarProperties {
  if (properties === undefined) {
    throw new SwComponentInputError(
      'MISSING_BAY_SOLAR',
      `${sourceContext}: requires an explicit exterior-air bay solar ` +
        'contract with b_solaire=1.'
    );
  }
  if (properties.exposure !== 'EXTERIOR_AIR' || properties.bSolar !== 1) {
    throw new SwComponentInputError(
      'INVALID_BAY_SOLAR',
      `${sourceContext}: the admitted exterior-air slice requires exposure=EXTERIOR_AIR ` +
        `and b_solaire=1; received exposure=${String(properties.exposure)}, ` +
        `b_solaire=${String(properties.bSolar)}.`
    );
  }
  return properties;
}

/** @source ✅ Annexe III §5.10.3.7, immediately after Eq. 219: flf,b is assumed zero. */
export const TH_BCE_SOLAR_LOSS_FACTOR = 0;

export interface UnprotectedBbioSolarGainInput {
  readonly area: SquareMeters;
  /** Post-near-mask total irradiance Isr,b* on the bay plane, in W/m². */
  readonly incidentSolar: WattsPerSquareMeter;
  readonly components: SwComponents;
  readonly baySolar: ExteriorAirBaySolarProperties;
  /**
   * Annexe III Eq. 219 solar-loss factor. The regulatory runtime supplies the
   * fixed value zero; keeping it explicit here makes the equation placement
   * independently testable.
   */
  readonly solarLossFactor: number;
}

export interface UnprotectedBbioSolarGains {
  readonly Fs1: Watts;
  readonly Fs2: Watts;
  readonly Fs3: Watts;
  readonly total: Watts;
}

/** Eqs. 219–221 input for a PM1 volet/store enroulable (Eq. 214). */
export interface ProtectedBbioSolarGainInput {
  readonly area: SquareMeters;
  readonly incidentSolar: WattsPerSquareMeter;
  readonly bareComponents: SwComponents;
  readonly protectedComponents: SwComponents;
  readonly rprot: number;
  readonly baySolar: ExteriorAirBaySolarProperties;
  readonly solarLossFactor: number;
}

/**
 * Annexe III §5.10.3.7 Eqs. 219–221 for an unprotected exterior-air bay.
 *
 * With Rprot=0, each component uses the total incident bay-plane irradiance
 * Isr,b*. The (1-flf,b) factor belongs only to Eq. 219 (Fs1).
 */
export function computeUnprotectedBbioSolarGains(
  input: UnprotectedBbioSolarGainInput,
  context: string
): UnprotectedBbioSolarGains {
  const sourceContext = requireContext(context);
  const baySolar = requireExteriorExposure(input.baySolar, sourceContext);
  const components = checkComponents(input.components, sourceContext);

  if (!Number.isFinite(input.area) || input.area <= 0) {
    throw new SwComponentInputError(
      'INVALID_SOLAR_GAIN_INPUT',
      `${sourceContext}: bay area must be finite and greater than zero; ` +
        `received ${String(input.area)}.`
    );
  }
  if (!Number.isFinite(input.incidentSolar) || input.incidentSolar < 0) {
    throw new SwComponentInputError(
      'INVALID_SOLAR_GAIN_INPUT',
      `${sourceContext}: Isr,b* must be finite and non-negative; ` +
        `received ${String(input.incidentSolar)}.`
    );
  }
  if (
    !Number.isFinite(input.solarLossFactor) ||
    input.solarLossFactor < 0 ||
    input.solarLossFactor > 1
  ) {
    throw new SwComponentInputError(
      'INVALID_SOLAR_GAIN_INPUT',
      `${sourceContext}: flf,b must be finite and within [0, 1]; ` +
        `received ${String(input.solarLossFactor)}.`
    );
  }

  const areaTimesIncident = input.area * baySolar.bSolar * input.incidentSolar;
  const fs1 = areaTimesIncident * (1 - input.solarLossFactor) * components.sw1;
  const fs2 = areaTimesIncident * components.sw2;
  const fs3 = areaTimesIncident * components.sw3;

  return {
    Fs1: watts(fs1),
    Fs2: watts(fs2),
    Fs3: watts(fs3),
    total: watts(fs1 + fs2 + fs3),
  };
}

/**
 * Annexe III Eqs. 214 and 219–221 for an explicitly assembled,
 * non-venetian PM1. Eq. 214 makes each protected directional component
 * equal, so Drp* + Dfp* + Rrp* is the same Isr* already supplied at this
 * boundary. No directional product coefficients are inferred here.
 */
export function computeProtectedBbioSolarGains(
  input: ProtectedBbioSolarGainInput,
  context: string
): UnprotectedBbioSolarGains {
  const sourceContext = requireContext(context);
  const baySolar = requireExteriorExposure(input.baySolar, sourceContext);
  const bare = checkComponents(input.bareComponents, `${sourceContext} bare components`);
  const protectedComponents = checkComponents(
    input.protectedComponents,
    `${sourceContext} protected components`
  );
  if (!Number.isFinite(input.rprot) || input.rprot < 0 || input.rprot > 1) {
    throw new SwComponentInputError(
      'INVALID_SOLAR_GAIN_INPUT',
      `${sourceContext}: Rprot must be finite and within [0, 1]; received ${String(input.rprot)}.`
    );
  }
  if (!Number.isFinite(input.area) || input.area <= 0) {
    throw new SwComponentInputError(
      'INVALID_SOLAR_GAIN_INPUT',
      `${sourceContext}: bay area must be finite and greater than zero; received ${String(input.area)}.`
    );
  }
  if (!Number.isFinite(input.incidentSolar) || input.incidentSolar < 0) {
    throw new SwComponentInputError(
      'INVALID_SOLAR_GAIN_INPUT',
      `${sourceContext}: Isr,b* must be finite and non-negative; received ${String(input.incidentSolar)}.`
    );
  }
  if (!Number.isFinite(input.solarLossFactor) || input.solarLossFactor < 0 || input.solarLossFactor > 1) {
    throw new SwComponentInputError(
      'INVALID_SOLAR_GAIN_INPUT',
      `${sourceContext}: flf,b must be finite and within [0, 1]; received ${String(input.solarLossFactor)}.`
    );
  }
  const blended = (bareComponent: number, protectedComponent: number) =>
    (1 - input.rprot) * bareComponent + input.rprot * protectedComponent;
  const areaTimesIncident = input.area * baySolar.bSolar * input.incidentSolar;
  const fs1 = areaTimesIncident * (1 - input.solarLossFactor) * blended(bare.sw1, protectedComponents.sw1);
  const fs2 = areaTimesIncident * blended(bare.sw2, protectedComponents.sw2);
  const fs3 = areaTimesIncident * blended(bare.sw3, protectedComponents.sw3);
  return { Fs1: watts(fs1), Fs2: watts(fs2), Fs3: watts(fs3), total: watts(fs1 + fs2 + fs3) };
}

export const OPAQUE_DOOR_EXTERNAL_HE_W_M2K = 25;

/**
 * Annexe IV §3.2.7.2: Sd = alpha * Ud / he for a door without glazing.
 *
 * Section 3.2.7.2 supplies the scalar total. The component vector follows
 * from §3.1.2: opaque/no glazing excludes directly transmitted short-wave
 * heat (Sw1), and no interior-ventilated layer excludes Sw3, so the scalar
 * total is entirely Sw2.
 *
 * Every formula input is explicit. The regulatory he=25 value is exported
 * for callers to pass deliberately; it is not a parameter default.
 */
export function deriveOpaqueDoorCComponents(
  input: {
    readonly alpha: number;
    readonly ud: number;
    readonly he: number;
  },
  context: string
): SwComponents {
  const sourceContext = requireContext(context);
  if (!Number.isFinite(input.alpha) || input.alpha < 0 || input.alpha > 1) {
    throw new SwComponentInputError(
      'INVALID_DOOR_INPUT',
      `${sourceContext}: opaque-door alpha must be finite and within [0, 1]; ` +
        `received ${String(input.alpha)}.`
    );
  }
  if (!Number.isFinite(input.ud) || input.ud <= 0) {
    throw new SwComponentInputError(
      'INVALID_DOOR_INPUT',
      `${sourceContext}: opaque-door Ud must be finite and greater than zero; ` +
        `received ${String(input.ud)}.`
    );
  }
  if (input.he !== OPAQUE_DOOR_EXTERNAL_HE_W_M2K) {
    throw new SwComponentInputError(
      'INVALID_DOOR_INPUT',
      `${sourceContext}: opaque-door he must equal the regulatory ` +
        `${OPAQUE_DOOR_EXTERNAL_HE_W_M2K} W/(m².K); received ${String(input.he)}.`
    );
  }
  // Deduction from §3.1.2's component definitions and the scalar §3.2.7.2
  // result; §3.2.7.2 does not itself state this vector.
  return checkComponents(
    { sw1: 0, sw2: (input.alpha * input.ud) / input.he, sw3: 0 },
    `${sourceContext} [opaque door condition c]`
  );
}
