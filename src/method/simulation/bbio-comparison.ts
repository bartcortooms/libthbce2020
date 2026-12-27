/**
 * The rules a Bbio comparison can use in place of the published ones. Each is our own hypothesis.
 * None is in the published method, and none says how any other tool calculates.
 */
const windowsAllYear = {
  id: 'WINDOWS_ALL_YEAR', status: 'OWN_HYPOTHESIS',
  changes: 'Windows that open by hand can be opened all year to cool the house, under the published limits on temperature, noise and occupancy.',
  published: 'They stay shut on every day without the authorisation to cool.',
  source: 'Annexe III §5.13.3.1.2, equation 244',
  appliesTo: 'Windows that open'
} as const;

const bridgeHorizontalSun = {
  id: 'BRIDGE_HORIZONTAL_SUN', status: 'OWN_HYPOTHESIS',
  changes: 'The whole length of a simplified linear bridge receives the sun that falls on a horizontal surface.',
  published: 'The length is shared equally between four vertical bridges facing the four cardinal directions.',
  source: 'Annexe III §5.18.3, equation 298',
  appliesTo: 'Thermal bridges declared without an orientation'
} as const;

/** Bbio and DH each have a rule of this name, with the same words. */
export const airBetweenStoreys = {
  id: 'AIR_BETWEEN_STOREYS', status: 'OWN_HYPOTHESIS',
  changes: 'Air can move between the storeys of a home from 3 m of zone height, so leaks and air inlets stand at a quarter and three quarters of the zone height, counted up to 15 m.',
  published: 'In homes no air moves between storeys. The heights are counted within the lowest 3 m of the zone.',
  source: 'Annexe III §5.6.3.1.4, equation 138',
  appliesTo: 'Heated zones of 3 m or more'
} as const;

/** One rule of ours for Bbio, beside the published rule it replaces. */
export interface BbioHypothesis {
  readonly id: 'WINDOWS_ALL_YEAR' | 'BRIDGE_HORIZONTAL_SUN' | 'AIR_BETWEEN_STOREYS';
  readonly status: 'OWN_HYPOTHESIS';
  readonly changes: string;
  readonly published: string;
  /** Where the published rule is written. */
  readonly source: string;
  /** The rule changes nothing in a house without this. */
  readonly appliesTo: string;
}

/** The words after the colon name what changes. */
const rulesByProfile = {
  'hypotheses:windows-all-year': [windowsAllYear],
  'hypotheses:bridge-sun': [bridgeHorizontalSun],
  'hypotheses:windows-all-year+bridge-sun': [windowsAllYear, bridgeHorizontalSun],
  'hypotheses:air-between-storeys': [airBetweenStoreys],
  'hypotheses:windows-all-year+bridge-sun+air-between-storeys': [windowsAllYear, bridgeHorizontalSun, airBetweenStoreys]
} as const satisfies Record<string, readonly BbioHypothesis[]>;

/** A comparison has the same physical declarations and weather as the published run. */
export type BbioComparisonProfile = keyof typeof rulesByProfile;
export type BbioProfile = 'published' | BbioComparisonProfile;

/** The rules that bring Bbio closest to the study files compared: see docs/validation.md. */
export const CLOSEST_BBIO_PROFILE = 'hypotheses:windows-all-year+bridge-sun+air-between-storeys' satisfies BbioComparisonProfile;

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

/** Whether a calculation of Bbio takes one of our rules. The published method takes none. */
export function usesBbioRule(profile: BbioComparisonProfile | undefined, id: BbioHypothesis['id']): boolean {
  return profile !== undefined && rulesByProfile[profile].some(rule => rule.id === id);
}

/** The reader of a report owns it, so it gets a copy of the rules. */
export function bbioComparisonBasis(profile: BbioComparisonProfile): BbioComparisonBasis {
  return { profile, rules: structuredClone(rulesByProfile[profile]) };
}
