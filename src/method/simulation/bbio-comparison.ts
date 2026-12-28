import { describeRules, rulesOfProfile, unknownProfile, type ComparisonProfile, type DifferenceOf, type Hypothesis } from './official-differences.js';

/** One rule of ours for Bbio: see the register in official-differences.ts. */
export type BbioHypothesis = Hypothesis<DifferenceOf<'bbio'>>;
/** A comparison has the same physical declarations and weather as the published run. */
export type BbioComparisonProfile = ComparisonProfile;
export type BbioProfile = 'published' | BbioComparisonProfile;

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
