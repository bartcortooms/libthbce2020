import { validateNearMasks, type NearMask } from './near-mask.js';
import { validateAzimuthalMasks, type AzimuthalMask } from './azimuthal-mask.js';
import type { HeatTransferCoefficients } from '../types.js';
import { InterfaceValidator } from '../../validation/interface-validator.js';
import {
  getRawValue,
  watts,
  wattsPerSquareMeterKelvin,
  type Hours,
  type SquareMeters,
  type Watts,
  type WattsPerKelvin,
  type WattsPerSquareMeter,
  type WattsPerSquareMeterKelvin,
} from '../../utils/units.js';

declare const opaqueSolarReductionFactorBrand: unique symbol;
declare const opaqueSurfaceFactorBrand: unique symbol;
declare const opaqueColdSkyReductionFactorBrand: unique symbol;

/** b_solaire,k from Annexe III Eq. 289. */
export type OpaqueSolarReductionFactor = number & {
  readonly [opaqueSolarReductionFactorBrand]: 'opaque-solar-reduction-factor';
};

/** S_f-c,k / S_f-e,k from Annexe III Table 48 (dimensionless). */
export type OpaqueSurfaceFactor = number & {
  readonly [opaqueSurfaceFactorBrand]: 'opaque-surface-factor';
};

/** `b_voute,k` from Annexe III Eq. 297. */
export type OpaqueColdSkyReductionFactor = number & {
  readonly [opaqueColdSkyReductionFactorBrand]: 'opaque-cold-sky-reduction-factor';
};

/** Annexe IV Table 66 exterior-surface color classes. */
export type OpaqueSurfaceColorClass = 'CLAIR' | 'MOYEN' | 'SOMBRE' | 'NOIR';

/** Explicit Table 48 inputs; their upstream derivation must establish applicability. */
export interface VegetatedOpaqueFactorInput {
  readonly sfC: number;
  readonly sfE?: number;
  readonly vegetatedSfC: number;
  readonly vegetatedSfE?: number;
  readonly vegetationStart: Hours;
  readonly vegetationEnd: Hours;
}

type VegetatedOpaqueFactorSource = {
  readonly factorSource: 'VEGETATED';
  readonly sfC: OpaqueSurfaceFactor;
  readonly sfE?: OpaqueSurfaceFactor;
  readonly vegetatedSfC: OpaqueSurfaceFactor;
  readonly vegetatedSfE?: OpaqueSurfaceFactor;
  readonly vegetationStart: Hours;
  readonly vegetationEnd: Hours;
};

export type ExteriorOpaqueFactorSource =
  | {
      /** Annexe IV Formula 259 from an authored Table 66 color class. */
      factorSource: 'COLOR_CLASS';
      colorClass: OpaqueSurfaceColorClass;
    }
  | {
      /** Annexe III Table 48 factors authored upstream; no color is inferred. */
      factorSource: 'DECLARED';
      sfC: OpaqueSurfaceFactor;
      /** Th-D input retained when supplied; Eqs. 290/292 do not select it in Th-B. */
      sfE?: OpaqueSurfaceFactor;
    }
  | VegetatedOpaqueFactorSource;

export type ExteriorOpaqueSolarProperties = {
  exposure: 'EXTERIOR';
  azimuthalMasks: readonly AzimuthalMask[];
  nearMasks: readonly NearMask[];
  bSolar: OpaqueSolarReductionFactor;
} & ExteriorOpaqueFactorSource;

export type OpaqueSurfaceSolarProperties =
  | ExteriorOpaqueSolarProperties
  | {
      exposure: 'NOT_EXPOSED';
      reason: 'BUFFER_SPACE' | 'GROUND_CONTACT' | 'INTERIOR' | 'MIXED_GROUND_UNHEATED_VOID';
    };

/**
 * Complete Table 48 effective boundary authored upstream of this runtime.
 *
 * This is deliberately distinct from physical exposure metadata. It carries
 * the three coefficients actually consumed by Eqs. 289, 295 and 297, so an
 * attic/ground provenance label cannot replace a declared effective input.
 */
export type DeclaredEffectiveOpaqueBoundary = {
  readonly kind: 'DECLARED_EFFECTIVE';
  readonly azimuthalMasks: readonly AzimuthalMask[];
  readonly nearMasks: readonly NearMask[];
  readonly bTherm: number;
  readonly bSolar: OpaqueSolarReductionFactor;
  readonly bVoute: OpaqueColdSkyReductionFactor;
} & Exclude<ExteriorOpaqueFactorSource, { factorSource: 'COLOR_CLASS' }>;

/** Annexe IV Table 67: R_se-C = 0.04 m²·K/W for every inclination. */
export const OPAQUE_COOLING_EXTERNAL_SURFACE_RESISTANCE = 0.04;

/**
 * h_e for opaque cold-sky exchange.
 *
 * @source ✅ Th-BCE 2020 Annexe III §5.17.3.5, Eq. 297.
 * @value 25 W/(m².K)
 */
export const OPAQUE_COLD_SKY_EXTERNAL_SURFACE_COEFFICIENT = wattsPerSquareMeterKelvin(25);

/** Validate an explicit b_solaire,k input; there is deliberately no default. */
export function opaqueSolarReductionFactor(
  value: number,
  context: string
): OpaqueSolarReductionFactor {
  if (!Number.isFinite(value) || value < 0 || value > 1) {
    throw new Error(`${context} b_solaire must be finite and within [0, 1]; received ${value}.`);
  }
  return value as OpaqueSolarReductionFactor;
}

/** Validate an explicit b_voute,k input; it is independent of b_solaire,k. */
export function opaqueColdSkyReductionFactor(
  value: number,
  context: string
): OpaqueColdSkyReductionFactor {
  if (!Number.isFinite(value) || value < 0 || value > 1) {
    throw new Error(`${context} b_voute must be finite and within [0, 1]; received ${value}.`);
  }
  return value as OpaqueColdSkyReductionFactor;
}

/** Build and validate a complete Table 48 declared-effective boundary. */
export function declaredEffectiveOpaqueBoundary(input: {
  azimuthalMasks: readonly AzimuthalMask[];
  nearMasks: readonly NearMask[];
  bTherm: number;
  bSolar: number;
  bVoute: number;
  sfC: number;
  sfE?: number;
}, context: string): DeclaredEffectiveOpaqueBoundary {
  rejectInactiveVegetationAuthoring(input, context);
  validateAzimuthalMasks(input.azimuthalMasks, context);
  validateNearMasks(input.nearMasks, context);
  if (!Number.isFinite(input.bTherm) || input.bTherm < -15 || input.bTherm > 1) {
    throw new Error(`${context} b_therm must be finite and within [-15, 1]; received ${input.bTherm}.`);
  }
  const sfC = opaqueSurfaceFactor(input.sfC, `${context} S_f-c`);
  const sfE = input.sfE === undefined ? undefined : opaqueSurfaceFactor(input.sfE, `${context} S_f-e`);
  const result = {
    kind: 'DECLARED_EFFECTIVE' as const,
    azimuthalMasks: input.azimuthalMasks,
    nearMasks: input.nearMasks,
    factorSource: 'DECLARED' as const,
    bTherm: input.bTherm,
    bSolar: opaqueSolarReductionFactor(input.bSolar, context),
    bVoute: opaqueColdSkyReductionFactor(input.bVoute, context),
    sfC,
  };
  return sfE === undefined ? result : { ...result, sfE };
}

/** Table 48 effective boundary with the explicit Eq. 293 seasonal factor source. */
export function declaredVegetatedEffectiveOpaqueBoundary(
  input: Parameters<typeof declaredEffectiveOpaqueBoundary>[0] & VegetatedOpaqueFactorInput,
  context: string
): DeclaredEffectiveOpaqueBoundary & VegetatedOpaqueFactorSource {
  return {
    ...declaredEffectiveOpaqueBoundary({
      azimuthalMasks: input.azimuthalMasks, nearMasks: input.nearMasks,
      bTherm: input.bTherm, bSolar: input.bSolar, bVoute: input.bVoute,
      sfC: input.sfC, sfE: input.sfE,
    }, context),
    ...validateVegetatedOpaqueFactors(input, context),
  };
}

/**
 * Validate a carrier that may have crossed an untyped input boundary.
 * Existing upstream/selector authoring is supplied separately so that a
 * declared-effective boundary cannot silently coexist with another route.
 */
export function resolveDeclaredEffectiveOpaqueBoundary(input: {
  declaredEffectiveBoundary: DeclaredEffectiveOpaqueBoundary | undefined;
  opaqueSolar: OpaqueSurfaceSolarProperties | undefined;
  bFactor: number | undefined;
  atticBFactor?: unknown;
  context: string;
}): DeclaredEffectiveOpaqueBoundary | undefined {
  const boundary = input.declaredEffectiveBoundary;
  if (boundary === undefined) return undefined;
  if (typeof boundary !== 'object' || boundary === null || Array.isArray(boundary)) {
    throw new Error(`${input.context} declared effective opaque boundary must be an object.`);
  }
  if (boundary.kind !== 'DECLARED_EFFECTIVE' ||
      (boundary.factorSource !== 'DECLARED' && boundary.factorSource !== 'VEGETATED')) {
    throw new Error(`${input.context} has unsupported declared effective opaque boundary source.`);
  }
  if ('colorClass' in boundary) {
    throw new Error(`${input.context} declared effective opaque boundary cannot also author a color class.`);
  }
  if (input.opaqueSolar !== undefined || input.bFactor !== undefined || input.atticBFactor !== undefined) {
    throw new Error(
      `${input.context} declared effective opaque boundary cannot coexist with opaqueSolar, numeric bFactor, or an attic selector.`
    );
  }
  if (boundary.factorSource === 'VEGETATED') {
    return declaredVegetatedEffectiveOpaqueBoundary(boundary, input.context);
  }
  rejectInactiveVegetationAuthoring(boundary, input.context);
  return declaredEffectiveOpaqueBoundary(boundary, input.context);
}

/** Validate one declared Table 48 S_f-c,k / S_f-e,k value. */
export function opaqueSurfaceFactor(value: number, context: string): OpaqueSurfaceFactor {
  if (!Number.isFinite(value) || value < 0 || value > 1) {
    throw new Error(`${context} opaque S_f must be finite and within [0, 1]; received ${value}.`);
  }
  return value as OpaqueSurfaceFactor;
}

/** Build an explicitly exterior solar surface. */
export function exteriorOpaqueSolarProperties(
  colorClass: OpaqueSurfaceColorClass,
  bSolar: OpaqueSolarReductionFactor,
  azimuthalMasks: readonly AzimuthalMask[],
  nearMasks: readonly NearMask[]
): ExteriorOpaqueSolarProperties {
  validateAzimuthalMasks(azimuthalMasks, 'Exterior opaque surface');
  validateNearMasks(nearMasks, 'Exterior opaque surface');
  opaqueSolarAbsorptance(colorClass);
  opaqueSolarReductionFactor(bSolar, 'Exterior opaque surface');
  return { exposure: 'EXTERIOR', azimuthalMasks, nearMasks, factorSource: 'COLOR_CLASS', colorClass, bSolar };
}

/** Build an exterior surface from its authored Table 48 factors. */
export function declaredExteriorOpaqueSolarProperties(
  sfC: OpaqueSurfaceFactor,
  sfE: OpaqueSurfaceFactor | undefined,
  bSolar: OpaqueSolarReductionFactor,
  azimuthalMasks: readonly AzimuthalMask[],
  nearMasks: readonly NearMask[]
): ExteriorOpaqueSolarProperties {
  validateAzimuthalMasks(azimuthalMasks, 'Exterior opaque surface');
  validateNearMasks(nearMasks, 'Exterior opaque surface');
  opaqueSurfaceFactor(sfC, 'Declared exterior opaque surface S_f-c');
  if (sfE !== undefined) {
    opaqueSurfaceFactor(sfE, 'Declared exterior opaque surface S_f-e');
  }
  opaqueSolarReductionFactor(bSolar, 'Declared exterior opaque surface');
  return sfE === undefined
    ? { exposure: 'EXTERIOR', azimuthalMasks, nearMasks, factorSource: 'DECLARED', sfC, bSolar }
    : { exposure: 'EXTERIOR', azimuthalMasks, nearMasks, factorSource: 'DECLARED', sfC, sfE, bSolar };
}

/** Explicit declared vegetation factors, without deriving them from a color or U. */
export function declaredVegetatedExteriorOpaqueSolarProperties(
  input: VegetatedOpaqueFactorInput & {
    readonly bSolar: number;
    readonly azimuthalMasks: readonly AzimuthalMask[];
    readonly nearMasks: readonly NearMask[];
  },
  context: string
): ExteriorOpaqueSolarProperties & VegetatedOpaqueFactorSource {
  validateAzimuthalMasks(input.azimuthalMasks, context);
  validateNearMasks(input.nearMasks, context);
  return {
    exposure: 'EXTERIOR',
    azimuthalMasks: input.azimuthalMasks,
    nearMasks: input.nearMasks,
    bSolar: opaqueSolarReductionFactor(input.bSolar, context),
    ...validateVegetatedOpaqueFactors(input, context),
  };
}

/** Table 48 uses finite simulation hours in [0,8760]; it specifies no rounding. */
function requireOpaqueSimulationHour(value: Hours | undefined, context: string): Hours {
  if (value === undefined) {
    throw new Error(`${context} requires an explicit simulation hour.`);
  }
  const hour = getRawValue(value);
  if (!Number.isFinite(hour) || hour < 0 || hour > 8760) {
    throw new Error(`${context} simulation hour must be finite and within [0, 8760]; received ${hour}.`);
  }
  return value;
}

function validateVegetatedOpaqueFactors(
  input: VegetatedOpaqueFactorInput,
  context: string
): VegetatedOpaqueFactorSource {
  if ('colorClass' in input) {
    throw new Error(`${context} VEGETATED factor source cannot also declare a color class.`);
  }
  const result: VegetatedOpaqueFactorSource = {
    factorSource: 'VEGETATED',
    sfC: opaqueSurfaceFactor(input.sfC, `${context} S_f-c`),
    vegetatedSfC: opaqueSurfaceFactor(input.vegetatedSfC, `${context} vegetated S_f-c`),
    vegetationStart: requireOpaqueSimulationHour(input.vegetationStart, `${context} vegetation start`),
    vegetationEnd: requireOpaqueSimulationHour(input.vegetationEnd, `${context} vegetation end`),
  };
  // Eq. 290 selects c in Th-B. The two e factors are inactive, but a supplied
  // value must still satisfy Table 48. Neither substitutes for an absent c.
  return {
    ...result,
    ...(input.sfE === undefined ? {} : { sfE: opaqueSurfaceFactor(input.sfE, `${context} S_f-e`) }),
    ...(input.vegetatedSfE === undefined ? {} : {
      vegetatedSfE: opaqueSurfaceFactor(input.vegetatedSfE, `${context} vegetated S_f-e`),
    }),
  };
}

function rejectInactiveVegetationAuthoring(input: object, context: string): void {
  if ('vegetatedSfC' in input || 'vegetatedSfE' in input ||
      'vegetationStart' in input || 'vegetationEnd' in input) {
    throw new Error(`${context} vegetation inputs require the VEGETATED factor source.`);
  }
}

/** Build an explicit non-exposure classification. */
export function nonExposedOpaqueSolarProperties(
  reason: Extract<OpaqueSurfaceSolarProperties, { exposure: 'NOT_EXPOSED' }>['reason']
): Extract<OpaqueSurfaceSolarProperties, { exposure: 'NOT_EXPOSED' }> {
  switch (reason) {
    case 'BUFFER_SPACE':
    case 'GROUND_CONTACT':
    case 'MIXED_GROUND_UNHEATED_VOID':
    case 'INTERIOR':
      return { exposure: 'NOT_EXPOSED', reason };
    default:
      throw new Error(
        `Unknown opaque non-exposure reason '${String(reason)}'. ` +
          `Expected BUFFER_SPACE, GROUND_CONTACT, MIXED_GROUND_UNHEATED_VOID, or INTERIOR.`
      );
  }
}

/**
 * Parse an authored Table 66 color-class label.
 *
 * The reference converter uses this only for the YAML's explicit `exposure`
 * field. Missing or unknown labels fail instead of being coerced to a color.
 */
export function parseOpaqueSurfaceColorClass(
  value: unknown,
  context: string
): OpaqueSurfaceColorClass {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(
      `${context} requires an explicit opaque exterior color class ` +
        `(Clair, Moyen, Sombre, or Noir); received ${String(value)}.`
    );
  }

  const normalized = value.trim().toUpperCase();
  switch (normalized) {
    case 'CLAIR':
      return 'CLAIR';
    case 'MOYEN':
      return 'MOYEN';
    case 'SOMBRE':
      return 'SOMBRE';
    case 'NOIR':
      return 'NOIR';
    default:
      throw new Error(
        `${context} has unknown opaque exterior color class '${value}'. ` +
          `Expected Clair, Moyen, Sombre, or Noir.`
      );
  }
}

/** Annexe IV Table 66: color class → α_p. */
export function opaqueSolarAbsorptance(colorClass: OpaqueSurfaceColorClass): number {
  switch (colorClass) {
    case 'CLAIR':
      return 0.4;
    case 'MOYEN':
      return 0.6;
    case 'SOMBRE':
      return 0.8;
    case 'NOIR':
      return 1;
    default:
      throw new Error(
        `Unknown opaque exterior color class '${String(colorClass)}'. ` +
          `Expected CLAIR, MOYEN, SOMBRE, or NOIR.`
      );
  }
}

/**
 * Annexe IV Formula 259:
 * S_f-C,k = α_p × U_p-C × R_se-C.
 */
export function calculateOpaqueSurfaceFactor(
  colorClass: OpaqueSurfaceColorClass,
  uKBeta: WattsPerSquareMeterKelvin,
  context: string
): OpaqueSurfaceFactor {
  const uValue = getRawValue(uKBeta);
  if (!Number.isFinite(uValue) || uValue < 0) {
    throw new Error(
      `${context} declared U_k,beta must be non-negative and finite; received ${uValue}.`
    );
  }
  return (opaqueSolarAbsorptance(colorClass) *
    uValue *
    OPAQUE_COOLING_EXTERNAL_SURFACE_RESISTANCE) as OpaqueSurfaceFactor;
}

/**
 * ✅ Annexe IV Formula259/Table67/Formula260: Up-E=Up-C/(1+.03 Up-C).
 * This is only the solar intermediate; it never replaces thermal U_k,beta.
 */
function calculateSummerOpaqueSurfaceFactor(colorClass: OpaqueSurfaceColorClass, uKBeta: number, context: string): OpaqueSurfaceFactor {
  if (!Number.isFinite(uKBeta) || uKBeta < 0) {
    throw new Error(`${context} declared Up-C must be non-negative and finite.`);
  }
  return opaqueSurfaceFactor(opaqueSolarAbsorptance(colorClass) *
    (uKBeta / (1 + 0.03 * uKBeta)) * 0.07, `${context} Formula259 S_f-e`);
}

/** Both factors of a color class as declared values, for a wall that needs the Table 48 carrier. */
export function opaqueSurfaceFactorsOf(colorClass: OpaqueSurfaceColorClass, uValue: number, context: string): { sfC: number; sfE: number } {
  return { sfC: calculateOpaqueSurfaceFactor(colorClass, wattsPerSquareMeterKelvin(uValue), context),
    sfE: calculateSummerOpaqueSurfaceFactor(colorClass, uValue, context) };
}

/** REQ-032: Eqs.290–293 select the explicit ordinary/vegetated condition. */
function resolveOpaqueSurfaceFactor(
  solar: ExteriorOpaqueSolarProperties | DeclaredEffectiveOpaqueBoundary,
  uKBeta: WattsPerSquareMeterKelvin,
  context: string,
  simulationTime: Hours | undefined,
  condition: 'c' | 'e'
): OpaqueSurfaceFactor {
  switch (solar.factorSource) {
    case 'COLOR_CLASS':
      rejectInactiveVegetationAuthoring(solar, context);
      if ('sfC' in solar || 'sfE' in solar) {
        throw new Error(`${context} COLOR_CLASS exterior factor source cannot also declare S_f values.`);
      }
      if (condition === 'c') return calculateOpaqueSurfaceFactor(solar.colorClass, uKBeta, context);
      return calculateSummerOpaqueSurfaceFactor(solar.colorClass, uKBeta, context);
    case 'DECLARED': {
      rejectInactiveVegetationAuthoring(solar, context);
      const declared = solar as unknown as {
        readonly sfC: OpaqueSurfaceFactor;
        readonly sfE?: OpaqueSurfaceFactor;
        readonly colorClass?: unknown;
      };
      if (declared.colorClass !== undefined) {
        throw new Error(`${context} DECLARED exterior factor source cannot also declare a color class.`);
      }
      // Validate S_f-e if it is authored, while retaining Eq. 290's exact
      // Th-B selection of S_f-c. Its absence is not an input default.
      if (declared.sfE !== undefined) {
        opaqueSurfaceFactor(declared.sfE, `${context} declared S_f-e`);
      }
      const sfC = opaqueSurfaceFactor(declared.sfC, `${context} declared S_f-c`);
      if (condition === 'c') return sfC;
      if (declared.sfE === undefined) throw new Error(`${context} requires explicit declared S_f-e for Th-D adaptive comfort.`);
      return opaqueSurfaceFactor(declared.sfE, `${context} declared S_f-e`);
    }
    case 'VEGETATED': {
      const factors = validateVegetatedOpaqueFactors(solar, context);
      const hour = getRawValue(requireOpaqueSimulationHour(simulationTime, context));
      // ✅ Annexe III §5.17.3.3 Eq. 293: strict h > start AND h < end.
      // Hours count from 1 (AMB-647). Equal/reversed endpoints are inactive; no wrap or legal-time conversion.
      const vegetated = hour > getRawValue(factors.vegetationStart) && hour < getRawValue(factors.vegetationEnd);
      if (condition === 'c') return vegetated ? factors.vegetatedSfC : factors.sfC;
      const sfE = vegetated ? factors.vegetatedSfE : factors.sfE;
      if (sfE === undefined) throw new Error(`${context} requires explicit ${vegetated ? 'vegetated ' : ''}S_f-e for Th-D adaptive comfort.`);
      return sfE;
    }
    default:
      throw new Error(`${context} has unknown exterior opaque factor source '${String((solar as { factorSource?: unknown }).factorSource)}'.`);
  }
}

/**
 * Annexe III Eq. 289, with Th-B/C f_ce = 1 (Eqs. 290–293):
 * Φ_sh_s,k = A_k × S_f,k(h) × I_sr,k × b_solaire,k.
 */
export interface OpaqueSurfaceSolarGainInput {
  area: SquareMeters;
  uKBeta: WattsPerSquareMeterKelvin;
  irradiance: WattsPerSquareMeter;
  solar: ExteriorOpaqueSolarProperties | DeclaredEffectiveOpaqueBoundary;
  /** Required for VEGETATED: the number of the hour in the year, 1 for the first and 8760 for the last (AMB-647). */
  simulationTime?: Hours;
  context: string;
}

export function calculateOpaqueSurfaceSolarGain(input: OpaqueSurfaceSolarGainInput): Watts {
  return calculateOpaqueSolarGainForCondition(input, 'c');
}

/** REQ-032: Eqs.291–293 select e only inside the genuine Th-D adaptive period. */
export function calculateDhOpaqueSurfaceSolarGain(
  input: OpaqueSurfaceSolarGainInput,
  adaptiveComfortPeriod: boolean
): Watts {
  if (typeof adaptiveComfortPeriod !== 'boolean') throw new Error(`${input.context} requires an explicit DH adaptive-comfort flag.`);
  return calculateOpaqueSolarGainForCondition(input, adaptiveComfortPeriod ? 'e' : 'c');
}

function calculateOpaqueSolarGainForCondition(input: OpaqueSurfaceSolarGainInput, condition: 'c' | 'e'): Watts {
  const area = getRawValue(input.area);
  const irradiance = getRawValue(input.irradiance);
  if (!Number.isFinite(area) || area <= 0) {
    throw new Error(`${input.context} area must be positive and finite; received ${area}.`);
  }
  if (!Number.isFinite(irradiance) || irradiance < 0) {
    throw new Error(
      `${input.context} oriented irradiance I_sr must be non-negative and finite; ` +
        `received ${irradiance}.`
    );
  }

  const surfaceFactor = resolveOpaqueSurfaceFactor(
    input.solar, input.uKBeta, input.context, input.simulationTime, condition
  );
  const bSolar = opaqueSolarReductionFactor(input.solar.bSolar, input.context);
  return watts(area * surfaceFactor * irradiance * bSolar);
}

/**
 * Resolve the authored opaque exposure into Eq. 297's b_voute,k.
 *
 * @source ✅ Th-BCE 2020 Annexe III §5.17.3.2 and §5.17.3.5:
 * direct exterior surfaces use 1; buffer surfaces use 0. Ground-contact and
 * interior surfaces have no exterior sky exchange and use exact zero.
 * REQ-036
 */
function isDeclaredEffectiveOpaqueBoundary(
  properties: OpaqueSurfaceSolarProperties | DeclaredEffectiveOpaqueBoundary
): properties is DeclaredEffectiveOpaqueBoundary {
  return 'kind' in properties && properties.kind === 'DECLARED_EFFECTIVE';
}

function opaqueColdSkyExposureFactor(
  properties: OpaqueSurfaceSolarProperties | DeclaredEffectiveOpaqueBoundary,
  context: string
): number {
  if (typeof properties !== 'object' || properties === null) {
    throw new Error(`${context} requires an explicit opaque exposure declaration for Eq. 297.`);
  }

  if (isDeclaredEffectiveOpaqueBoundary(properties)) {
    return opaqueColdSkyReductionFactor(properties.bVoute, context);
  }

  switch (properties.exposure) {
    case 'EXTERIOR':
      return 1;
    case 'NOT_EXPOSED':
      switch (properties.reason) {
        case 'BUFFER_SPACE':
        case 'GROUND_CONTACT':
        case 'MIXED_GROUND_UNHEATED_VOID':
        case 'INTERIOR':
          return 0;
        default:
          throw new Error(
            `${context} has unknown opaque non-exposure reason ` +
              `'${String((properties as { reason?: unknown }).reason)}' for Eq. 297.`
          );
      }
    default:
      throw new Error(
        `${context} has unknown opaque exposure ` +
          `'${String((properties as { exposure?: unknown }).exposure)}' for Eq. 297.`
      );
  }
}

/**
 * Annexe III Eq. 297 for one opaque component:
 * Phi_sh_vc,k = A_k * b_voute,k * Qer* * U_k,beta / h_e.
 *
 * The flux is signed. With an ordinarily colder sky, Qer* and therefore the
 * cold-sky contribution are negative.
 * REQ-036
 */
export function calculateOpaqueSurfaceColdSkyGain(input: {
  area: SquareMeters;
  uKBeta: WattsPerSquareMeterKelvin;
  coldSkyFluxDensity: WattsPerSquareMeter;
  exposure: OpaqueSurfaceSolarProperties | DeclaredEffectiveOpaqueBoundary;
  context: string;
}): Watts {
  const area = getRawValue(input.area);
  const uValue = getRawValue(input.uKBeta);
  const coldSkyFluxDensity = getRawValue(input.coldSkyFluxDensity);

  if (!Number.isFinite(area) || area <= 0) {
    throw new Error(`${input.context} area must be positive and finite; received ${area}.`);
  }
  if (!Number.isFinite(uValue) || uValue < 0) {
    throw new Error(
      `${input.context} declared U_k,beta must be non-negative and finite; received ${uValue}.`
    );
  }
  if (!Number.isFinite(coldSkyFluxDensity)) {
    throw new Error(
      `${input.context} Qer* must be finite for Eq. 297; received ${coldSkyFluxDensity}.`
    );
  }

  const bVoute = opaqueColdSkyExposureFactor(input.exposure, input.context);
  if (bVoute === 0 || uValue === 0 || coldSkyFluxDensity === 0) {
    return watts(0);
  }

  return watts(
    (area * bVoute * coldSkyFluxDensity * uValue) /
      getRawValue(OPAQUE_COLD_SKY_EXTERNAL_SURFACE_COEFFICIENT)
  );
}

/** Annexe III Eq. 345: total envelope solar plus signed cold-sky forcing. */
export function calculateSignedEnvelopeRadiation(
  envelopeSolarGain: Watts,
  envelopeColdSkyGain: Watts,
  context: string
): Watts {
  const solar = getRawValue(envelopeSolarGain);
  const coldSky = getRawValue(envelopeColdSkyGain);
  if (!Number.isFinite(solar) || solar < 0 || !Number.isFinite(coldSky)) {
    throw new Error(
      `${context} requires finite non-negative envelope solar and finite signed cold-sky gains; ` +
        `received solar=${solar}, coldSky=${coldSky}.`
    );
  }
  return watts(solar + coldSky);
}

/**
 * Effective RC input produced by Eq. 344's equivalent mass temperature from
 * the signed Eq. 345 envelope forcing.
 *
 * The annual ledger uses the ambient-temperature transmission boundary, so it
 * must count this algebraic input exactly once. Raw opaque Eqs. 289/285 and
 * bridge Eqs. 308/309 solar/cold-sky values remain separate diagnostics.
 */
export function calculateEnvelopeRcInjection(
  signedEnvelopeRadiation: Watts,
  Hgem: WattsPerKelvin,
  Hgmqs: WattsPerKelvin,
  context: string,
  zeroExchangeArea?: HeatTransferCoefficients['zeroExchangeArea'],
  eq339Coupling?: HeatTransferCoefficients['eq339Coupling']
): Watts {
  const raw = getRawValue(signedEnvelopeRadiation);
  if (!Number.isFinite(raw)) {
    throw new Error(
      `${context} signed envelope Eq. 345 forcing must be finite; received ${raw}.`
    );
  }
  const hgem = getRawValue(Hgem);
  const hgmqs = getRawValue(Hgmqs);
  if (!Number.isFinite(hgem) || !Number.isFinite(hgmqs) || hgmqs < 0) {
    throw new Error(
      `${context} requires finite signed Hgem and positive finite Hgmqs for Eq. 344; ` +
        `received Hgem=${hgem}, Hgmqs=${hgmqs}.`
    );
  }
  const multiplier = InterfaceValidator.opaqueSourceMultiplier({ Hgem, Hgmqs, zeroExchangeArea, eq339Coupling }, context);
  return watts(raw * multiplier);
}
