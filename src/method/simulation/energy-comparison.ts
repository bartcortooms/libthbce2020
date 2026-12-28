import { describeRules, rulesOfProfile, unknownProfile, type ComparisonProfile, type DifferenceOf, type Hypothesis } from './official-differences.js';

/** One rule of ours for the year of the equipment: see the register in official-differences.ts. */
export type EnergyHypothesis = Hypothesis<DifferenceOf<'cep'>>;
/** A comparison has the same physical declarations and weather as the published run. */
export type EnergyComparisonProfile = ComparisonProfile;
export type EnergyProfile = 'published' | EnergyComparisonProfile;

/** What a comparison reports beside its consumption. A published run has none. */
export interface EnergyComparisonBasis {
  readonly profile: EnergyComparisonProfile;
  readonly rules: readonly EnergyHypothesis[];
}
const rulesOf = (profile: unknown) => rulesOfProfile('cep', profile) as readonly DifferenceOf<'cep'>[] | undefined;

export const isEnergyComparisonProfile = (value: unknown): value is EnergyComparisonProfile => rulesOf(value) !== undefined;
export const unknownEnergyProfile = (value: unknown): string => unknownProfile('cep', 'energy', value);

/** Whether the year of the equipment takes one of our rules. The published method takes none. */
export const usesEnergyRule = (profile: EnergyComparisonProfile | undefined, id: DifferenceOf<'cep'>): boolean =>
  profile !== undefined && rulesOf(profile)!.includes(id);

export const energyComparisonBasis = (profile: EnergyComparisonProfile): EnergyComparisonBasis =>
  ({ profile, rules: describeRules(rulesOf(profile)!) });
