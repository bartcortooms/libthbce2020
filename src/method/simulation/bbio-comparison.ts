/**
 * The one rule a Bbio comparison can use in place of the published one. It is our own hypothesis.
 * It is not in the published method, and does not say how any other tool calculates.
 */
const windowsAllYear = {
  id: 'WINDOWS_ALL_YEAR', status: 'OWN_HYPOTHESIS',
  changes: 'Windows that open by hand can be opened all year to cool the house, under the published limits on temperature, noise and occupancy.',
  published: 'They stay shut on every day without the authorisation to cool.',
  source: 'Annexe III §5.13.3.1.2, equation 244',
  appliesTo: 'Windows that open'
} as const;

/** One rule of ours for Bbio, beside the published rule it replaces. */
export interface BbioHypothesis {
  readonly id: 'WINDOWS_ALL_YEAR';
  readonly status: 'OWN_HYPOTHESIS';
  readonly changes: string;
  readonly published: string;
  /** Where the published rule is written. */
  readonly source: string;
  /** The rule changes nothing in a house without this. */
  readonly appliesTo: string;
}

const rulesByProfile = {
  'hypotheses:windows-all-year': [windowsAllYear]
} as const satisfies Record<string, readonly BbioHypothesis[]>;

/** A comparison has the same physical declarations and weather as the published run. */
export type BbioComparisonProfile = keyof typeof rulesByProfile;
export type BbioProfile = 'published' | BbioComparisonProfile;

/** What a comparison reports beside its result. A published run has none. */
export interface BbioComparisonBasis {
  readonly profile: BbioComparisonProfile;
  readonly rules: readonly BbioHypothesis[];
}

export function isBbioComparisonProfile(value: unknown): value is BbioComparisonProfile {
  return typeof value === 'string' && Object.hasOwn(rulesByProfile, value);
}

export function unknownBbioProfile(value: unknown): string {
  return `Unknown Bbio profile ${JSON.stringify(value) ?? String(value)}. Choose one of: ` +
    ['published', ...Object.keys(rulesByProfile)].join(', ') + '. In a saved declaration, omit the field for the published method.';
}

/** The reader of a report owns it, so it gets a copy of the rules. */
export function bbioComparisonBasis(profile: BbioComparisonProfile): BbioComparisonBasis {
  return { profile, rules: structuredClone(rulesByProfile[profile]) };
}
