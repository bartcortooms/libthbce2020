import { UsageType } from '../core/building/types.js';
import { hasSummer } from '../core/internal-gains/use-scenarios.js';
import type { CoolingStartRule, HeatingStartRule } from '../core/seasonal/season-authorization-thb.js';
import type { AirDensityRule } from '../core/ventilation/air-state.js';
import { describeRules, rulesOfProfile, unknownProfile, type ComparisonProfile, type DifferenceOf, type Hypothesis } from './official-differences.js';

/** One rule of ours for Bbio: see the register in official-differences.ts. */
export type BbioHypothesis = Hypothesis<DifferenceOf<'bbio'>>;
/** A comparison has the same physical declarations and weather as the published run. */
export type BbioComparisonProfile = ComparisonProfile;
export type BbioProfile = 'published' | BbioComparisonProfile;

/** Two rules were compared with official results in homes, offices and higher education. The other uses take them too, as the same physics (AMB-646, AMB-643, AMB-662, AMB-664, AMB-666, AMB-668, AMB-670, AMB-672 and AMB-674). */
const takesBoth = (usage: UsageType) => usage === UsageType.SINGLE_FAMILY_HOUSE || usage === UsageType.COLLECTIVE_HOUSING || hasSummer(usage);
/** The density of the air in this profile (AMB-626). */
export const bbioAirDensity = (profile: BbioComparisonProfile | undefined, usage: UsageType): AirDensityRule | undefined =>
  usesBbioRule(profile, 'AIR_DENSITY_WITHOUT_HUMIDITY') && takesBoth(usage) ? 'OWN_HYPOTHESIS:AIR_DENSITY_WITHOUT_HUMIDITY' : undefined;
/** The sum that starts the heating in this profile (AMB-625). */
export const bbioHeatingStart = (profile: BbioComparisonProfile | undefined, usage: UsageType): HeatingStartRule | undefined =>
  usesBbioRule(profile, 'HEATING_START_SUM') && takesBoth(usage) ? 'OWN_HYPOTHESIS:HEATING_START' : undefined;
/** The uses whose first day of cooling was compared, or the cooling by month: homes, offices and higher education (AMB-590). The others keep the text. */
export const isCoolingStartCompared = (usage: UsageType): boolean =>
  usage === UsageType.SINGLE_FAMILY_HOUSE || usage === UsageType.COLLECTIVE_HOUSING || usage === UsageType.OFFICE || usage === UsageType.HIGHER_EDUCATION;
/** The sum that starts the cooling in this profile (AMB-590). */
export const bbioCoolingStart = (profile: BbioComparisonProfile | undefined, usage: UsageType): CoolingStartRule | undefined =>
  usesBbioRule(profile, 'COOLING_START_THRESHOLD') && isCoolingStartCompared(usage) ? 'OWN_HYPOTHESIS:COOLING_START' : undefined;

/** What a comparison reports beside its result. A published run has none. */
export interface BbioComparisonBasis {
  readonly profile: BbioComparisonProfile;
  readonly rules: readonly BbioHypothesis[];
}
const rulesOf = (profile: unknown) => rulesOfProfile('bbio', profile) as readonly DifferenceOf<'bbio'>[] | undefined;

export const isBbioComparisonProfile = (value: unknown): value is BbioComparisonProfile => rulesOf(value) !== undefined;
export const unknownBbioProfile = (value: unknown): string => unknownProfile('bbio', 'Bbio', value);

/** Whether a calculation of Bbio takes one of our rules. The published method takes none. */
export const usesBbioRule = (profile: BbioComparisonProfile | undefined, id: DifferenceOf<'bbio'>): boolean =>
  profile !== undefined && rulesOf(profile)!.includes(id);

export const bbioComparisonBasis = (profile: BbioComparisonProfile): BbioComparisonBasis =>
  ({ profile, rules: describeRules(rulesOf(profile)!) });
