import { type Building, UsageType } from '../core/building/types.js';
import { CalculationMode } from '../utils/constants.js';
import {
  calculateDhOpaqueSurfaceSolarGain, calculateOpaqueSurfaceSolarGain,
  type OpaqueSurfaceSolarGainInput,
} from '../core/solar/opaque-surface-solar.js';

/** A comparison has the same physical declarations and weather as the published run. */
export type DhComparisonProfile = '2025.E1.0.0:opaque' | '2025.E1.0.0:solar' | '2025.E1.0.0';
export type ComfortProfile = 'published' | DhComparisonProfile;

export function isDhComparisonProfile(value: unknown): value is DhComparisonProfile {
  return value === '2025.E1.0.0:opaque' || value === '2025.E1.0.0:solar' || value === '2025.E1.0.0';
}

type ComparisonScope =
  | { readonly profile: '2025.E1.0.0:opaque'; readonly scope: 'ORDINARY_OPAQUE_SOLAR_C_ONLY';
      readonly divergence: 'OPAQUE_SOLAR_FACTOR' }
  | { readonly profile: '2025.E1.0.0:solar'; readonly scope: 'OPAQUE_AND_SIMPLIFIED_BRIDGE_SOLAR' }
  | { readonly profile: '2025.E1.0.0'; readonly scope: 'SOLAR_MECHANICAL_AIR_CET' };

export type DhCalculationBasis =
  | { readonly kind: 'PUBLISHED_METHOD'; readonly profile: 'published' }
  | (ComparisonScope & { readonly kind: 'OFFICIAL_ENGINE_COMPATIBILITY';
      readonly evidenceEngineVersion: '2025.E1.0.0'; readonly wholeResultParity: false });

/** Shared preflight and runtime boundary for the two shortwave comparisons. */
export function unsupportedComparisonSurface(building: Building): string | undefined {
  for (const surface of [...building.envelope.walls, ...building.envelope.roofs, ...building.envelope.floors]) {
    if (surface.declaredEffectiveBoundary?.factorSource === 'VEGETATED' ||
        ('opaqueSolar' in surface && surface.opaqueSolar?.exposure === 'EXTERIOR' && surface.opaqueSolar.factorSource === 'VEGETATED')) {
      return `The opaque solar comparison has no evidence for VEGETATED opaque surface '${surface.id}'.`;
    }
  }
}

/**
 * Observations are limited to individual houses. A profile identifies a set
 * of hypotheses about an observed version, never a claim of certification.
 * The staged comparisons isolate the shortwave terms before changing any
 * ventilation or heat-pump water-heater calculation.
 */
export function resolveDhCalculationBasis(
  profile: DhComparisonProfile | undefined, building: Building, mode: CalculationMode
): DhCalculationBasis {
  if (profile === undefined) return { kind: 'PUBLISHED_METHOD', profile: 'published' };
  if (!isDhComparisonProfile(profile)) throw new Error('Unrecognised Th-D comparison profile.');
  if (mode !== CalculationMode.TH_D || building.zones.length !== 1 ||
      building.zones[0].usage !== UsageType.SINGLE_FAMILY_HOUSE) {
    throw new Error('Th-D comparison requires an individual house with a single zone.');
  }
  const issue = unsupportedComparisonSurface(building);
  if (issue !== undefined) throw new Error(issue);
  const evidence = { kind: 'OFFICIAL_ENGINE_COMPATIBILITY', evidenceEngineVersion: '2025.E1.0.0',
    wholeResultParity: false } as const;
  switch (profile) {
    case '2025.E1.0.0:opaque': return { ...evidence, profile, scope: 'ORDINARY_OPAQUE_SOLAR_C_ONLY', divergence: 'OPAQUE_SOLAR_FACTOR' };
    case '2025.E1.0.0:solar': return { ...evidence, profile, scope: 'OPAQUE_AND_SIMPLIFIED_BRIDGE_SOLAR' };
    case '2025.E1.0.0': return { ...evidence, profile, scope: 'SOLAR_MECHANICAL_AIR_CET' };
  }
}

/** Keep the published input validation, including required adaptive-period Sf-e. */
export function calculateDhOpaqueSolarGainForBasis(
  input: OpaqueSurfaceSolarGainInput, adaptiveComfortPeriod: boolean, basis: DhCalculationBasis
) {
  const published = calculateDhOpaqueSurfaceSolarGain(input, adaptiveComfortPeriod);
  if (basis.kind === 'PUBLISHED_METHOD') return published;
  // Check again at evaluation: a caller may have changed a surface after construction.
  if (input.solar.factorSource === 'VEGETATED') {
    throw new Error(`${input.context}: The opaque solar comparison has no VEGETATED evidence.`);
  }
  // The comparison uses the c-factor, including COLOR_CLASS Formula259.
  // The opaque term changes independently of the bridge rule. Keep sky and U unchanged.
  return calculateOpaqueSurfaceSolarGain(input);
}
