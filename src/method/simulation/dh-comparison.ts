import { type Building, UsageType } from '../core/building/types.js';
import { describeRules, officeProfile, rulesOfProfile, unknownProfile, type ComparisonProfile, type DifferenceOf, type Hypothesis } from './official-differences.js';
import { hasSummer } from '../core/internal-gains/use-scenarios.js';
import type { SeasonHourRule } from '../core/seasonal/season-authorization-thb.js';
import { CalculationMode } from '../utils/constants.js';
import {
  calculateDhOpaqueSurfaceSolarGain, calculateOpaqueSurfaceSolarGain,
  type OpaqueSurfaceSolarGainInput,
} from '../core/solar/opaque-surface-solar.js';

/** One rule of ours for DH: see the register in official-differences.ts. */
export type ComfortHypothesis = Hypothesis<DifferenceOf<'dh'>>;
/** A comparison has the same physical declarations and weather as the published run. */
export type DhComparisonProfile = ComparisonProfile;
export type ComfortProfile = 'published' | DhComparisonProfile;
const rulesOf = (profile: unknown) => rulesOfProfile('dh', profile) as readonly DifferenceOf<'dh'>[] | undefined;

export const isDhComparisonProfile = (value: unknown): value is DhComparisonProfile => rulesOf(value) !== undefined;
export const unknownComfortProfile = (value: unknown): string => unknownProfile('dh', 'comfort', value);

/** The rules for the air of a ventilation unit and for the room of a tank are written for one house alone. */
export const takesAirOfUnit = (profile: DhComparisonProfile | undefined): boolean => usesDhRule(profile, 'DOUBLE_FLOW_AIR_MASS');
export const isForOneHouse = (profile: DhComparisonProfile | undefined): boolean =>
  takesAirOfUnit(profile) || usesDhRule(profile, 'TANK_ROOM_20C');

export type DhCalculationBasis =
  | { readonly kind: 'PUBLISHED_METHOD'; readonly profile: 'published' }
  | { readonly kind: 'OWN_HYPOTHESES'; readonly profile: DhComparisonProfile;
      readonly rules: readonly ComfortHypothesis[] };

/** Whether a profile takes one of our rules. The published method takes none. */
export function usesDhRule(profile: DhComparisonProfile | undefined, id: DifferenceOf<'dh'>): boolean {
  return profile !== undefined && rulesOf(profile)!.includes(id);
}

/** The hour at which the season changes in this profile (AMB-542). */
export const dhSeasonHour = (profile: DhComparisonProfile | undefined): SeasonHourRule | undefined =>
  usesDhRule(profile, 'SEASON_AT_8_UTC') ? 'OWN_HYPOTHESIS:SEASON_AT_8_UTC' : undefined;

/** Shared preflight and runtime boundary for the shortwave hypotheses. */
export function unsupportedComparisonSurface(building: Building, profile: DhComparisonProfile): string | undefined {
  if (!usesDhRule(profile, 'OPAQUE_WINTER_FACTOR')) return undefined;
  for (const surface of [...building.envelope.walls, ...building.envelope.roofs, ...building.envelope.floors]) {
    if (surface.declaredEffectiveBoundary?.factorSource === 'VEGETATED' ||
        ('opaqueSolar' in surface && surface.opaqueSolar?.exposure === 'EXTERIOR' && surface.opaqueSolar.factorSource === 'VEGETATED')) {
      return `The opaque solar hypothesis does not cover VEGETATED opaque surface '${surface.id}'.`;
    }
  }
}

/**
 * Hypotheses are written for homes in one zone. Offices and teaching take those of officeProfile.
 */
export function resolveDhCalculationBasis(
  profile: DhComparisonProfile | undefined, building: Building, mode: CalculationMode
): DhCalculationBasis {
  if (profile === undefined) return { kind: 'PUBLISHED_METHOD', profile: 'published' };
  if (!isDhComparisonProfile(profile)) throw new Error(unknownComfortProfile(profile));
  const usage = building.zones[0]?.usage, ofOffices = usage !== undefined && hasSummer(usage) && officeProfile('dh', profile) === profile;
  if (mode !== CalculationMode.TH_D || building.zones.length !== 1 ||
      !(ofOffices || usage === UsageType.SINGLE_FAMILY_HOUSE || usage === UsageType.COLLECTIVE_HOUSING)) {
    throw new Error('Th-D comparison requires homes in a single zone, or offices and teaching with rules that their DH takes.');
  }
  const issue = unsupportedComparisonSurface(building, profile);
  if (issue !== undefined) throw new Error(issue);
  return { kind: 'OWN_HYPOTHESES', profile, rules: describeRules(rulesOf(profile)!) };
}

/** Keep the published input validation, including required adaptive-period Sf-e. */
export function calculateDhOpaqueSolarGainForBasis(
  input: OpaqueSurfaceSolarGainInput, adaptiveComfortPeriod: boolean, basis: DhCalculationBasis
) {
  const published = calculateDhOpaqueSurfaceSolarGain(input, adaptiveComfortPeriod);
  if (basis.kind === 'PUBLISHED_METHOD' || !usesDhRule(basis.profile, 'OPAQUE_WINTER_FACTOR')) return published;
  // Check again at evaluation: a caller may have changed a surface after construction.
  if (input.solar.factorSource === 'VEGETATED') {
    throw new Error(`${input.context}: The opaque solar hypothesis does not cover VEGETATED surfaces.`);
  }
  // Our hypothesis uses the c-factor, including COLOR_CLASS Formula259.
  // The opaque term changes independently of the bridge rule. Keep sky and U unchanged.
  return calculateOpaqueSurfaceSolarGain(input);
}
