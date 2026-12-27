import { type Building, UsageType } from '../core/building/types.js';
import { airBetweenStoreys } from './bbio-comparison.js';
import { CalculationMode } from '../utils/constants.js';
import {
  calculateDhOpaqueSurfaceSolarGain, calculateOpaqueSurfaceSolarGain,
  type OpaqueSurfaceSolarGainInput,
} from '../core/solar/opaque-surface-solar.js';

/**
 * The rules a comparison can use in place of the published ones. Each is our own hypothesis.
 * None is in the published method, and none says how any other tool calculates.
 */
const hypotheses = {
  OPAQUE_WINTER_FACTOR: {
    id: 'OPAQUE_WINTER_FACTOR', status: 'OWN_HYPOTHESIS',
    changes: 'Ordinary opaque surfaces keep the winter solar factor Sf-c all year.',
    published: 'The summer factor Sf-e applies during the adaptive comfort period.',
    source: 'Annexe III §5.17.3.3, equations 289–292',
    appliesTo: 'Opaque surfaces in the sun'
  },
  BRIDGE_HORIZONTAL_SUN: {
    id: 'BRIDGE_HORIZONTAL_SUN', status: 'OWN_HYPOTHESIS',
    changes: 'The whole length of a simplified linear bridge receives the sun that falls on a horizontal surface. The summer factor Sf-e stays as published.',
    published: 'The length is shared equally between four vertical bridges facing the four cardinal directions.',
    source: 'Annexe III §5.18.3, equation 298',
    appliesTo: 'Thermal bridges declared without an orientation'
  },
  DOUBLE_FLOW_AIR_MASS: {
    id: 'DOUBLE_FLOW_AIR_MASS', status: 'OWN_HYPOTHESIS',
    changes: 'The pressure balance takes the supply and extract masses of the ventilation unit, for dry air referenced to 20 °C (§6.3, equations 429 and 451).',
    published: 'The pressure balance converts the volumes with densities that depend on humidity.',
    source: 'Annexe III §5.6, equations 131–133 and 154–157',
    appliesTo: 'Fixed double-flow ventilation'
  },
  EXTRACT_AIR_DENSITY: {
    id: 'EXTRACT_AIR_DENSITY', status: 'OWN_HYPOTHESIS',
    changes: 'The extracted volume is converted with the temperature factor of equation 132 alone, for dry air referenced to 19 °C.',
    published: 'The density of the extracted air also depends on its humidity.',
    source: 'Annexe III §5.6, equations 131–133 and 154–157',
    appliesTo: 'Fixed single-flow extraction'
  },
  TANK_ROOM_20C: {
    id: 'TANK_ROOM_20C', status: 'OWN_HYPOTHESIS',
    changes: 'The room around the tank is at 20 °C, at startup and for the heat the tank loses (equation 1770).',
    published: 'The room is at 23 °C for equipment that heats water only. The library extends this convention to Th-D (AMB-062).',
    source: 'Annexe III §8.17.3.5.8',
    appliesTo: 'A separate heat-pump water heater on outdoor air'
  },
  AIR_BETWEEN_STOREYS: airBetweenStoreys,
  WINDOWS_AT_SETPOINT: {
    id: 'WINDOWS_AT_SETPOINT', status: 'OWN_HYPOTHESIS',
    changes: 'The indoor temperatures at which windows open and shut stay those of the cooling setpoint, also after hot days.',
    published: 'They rise with the comfort limit, by what it is above the cooling setpoint.',
    source: 'Annexe III §5.13.3.1, equations 242 and 243, and §13.5.3.4, equation 2546',
    appliesTo: 'Windows that open'
  },
  WINDOWS_FOLLOW_NIGHT: {
    id: 'WINDOWS_FOLLOW_NIGHT', status: 'OWN_HYPOTHESIS',
    changes: 'People at home also open and shut windows by the indoor temperature at night, by the same figure as in the day.',
    published: 'The figure holds in the hours 8 to 22. The library then keeps the last position until the morning (AMB-042).',
    source: 'Annexe III §5.13.3.1, figure 62',
    appliesTo: 'Windows that open'
  },
  FANS_AT_SETPOINT: {
    id: 'FANS_AT_SETPOINT', status: 'OWN_HYPOTHESIS',
    changes: 'The temperatures at which a ceiling fan starts, speeds up and stops stay those of the cooling setpoint, also after hot days.',
    published: 'They rise with the comfort limit, by what it is above the cooling setpoint.',
    source: 'Annexe III §8.32.3.2.4, equations 1646 and 1647',
    appliesTo: 'Ceiling fans worked by hand or by a thermostat'
  }
} as const;

/** One rule of ours, beside the published rule it replaces. */
export interface ComfortHypothesis {
  readonly id: keyof typeof hypotheses;
  readonly status: 'OWN_HYPOTHESIS';
  readonly changes: string;
  readonly published: string;
  /** Where the published rule is written. */
  readonly source: string;
  /** The rule changes nothing in a house without this. */
  readonly appliesTo: string;
}

const opaque = [hypotheses.OPAQUE_WINTER_FACTOR];
const solar = [...opaque, hypotheses.BRIDGE_HORIZONTAL_SUN];
const windows = [hypotheses.WINDOWS_AT_SETPOINT, hypotheses.WINDOWS_FOLLOW_NIGHT];

/** The words after the colon name what changes. The first three each add to the one before. */
const rulesByProfile = {
  'hypotheses:opaque-sun': opaque,
  'hypotheses:opaque-sun+bridge-sun': solar,
  'hypotheses:opaque-sun+bridge-sun+vent-air+tank-room':
    [...solar, hypotheses.DOUBLE_FLOW_AIR_MASS, hypotheses.EXTRACT_AIR_DENSITY, hypotheses.TANK_ROOM_20C],
  'hypotheses:air-between-storeys': [hypotheses.AIR_BETWEEN_STOREYS],
  'hypotheses:opaque-sun+bridge-sun+air-between-storeys': [...solar, hypotheses.AIR_BETWEEN_STOREYS],
  'hypotheses:windows': windows,
  'hypotheses:opaque-sun+bridge-sun+windows': [...solar, ...windows],
  'hypotheses:opaque-sun+bridge-sun+windows+fans': [...solar, ...windows, hypotheses.FANS_AT_SETPOINT]
} as const satisfies Record<string, readonly ComfortHypothesis[]>;

/** A comparison has the same physical declarations and weather as the published run. */
export type DhComparisonProfile = keyof typeof rulesByProfile;
export type ComfortProfile = 'published' | DhComparisonProfile;

/** The rules that bring DH closest to the study files compared: see docs/validation.md. */
export const CLOSEST_COMFORT_PROFILE = 'hypotheses:opaque-sun+bridge-sun+windows+fans' satisfies DhComparisonProfile;

export const ALL_HYPOTHESES = 'hypotheses:opaque-sun+bridge-sun+vent-air+tank-room' satisfies DhComparisonProfile;

export function isDhComparisonProfile(value: unknown): value is DhComparisonProfile {
  return typeof value === 'string' && Object.hasOwn(rulesByProfile, value);
}

/** Names the accepted profiles, so that a study saved under an earlier name can be corrected. */
export function unknownComfortProfile(value: unknown): string {
  return `Unknown comfort profile ${JSON.stringify(value) ?? String(value)}. Choose one of: ` +
    ['published', ...Object.keys(rulesByProfile)].join(', ') + '. In a saved declaration, omit the field for the published method.';
}

export type DhCalculationBasis =
  | { readonly kind: 'PUBLISHED_METHOD'; readonly profile: 'published' }
  | { readonly kind: 'OWN_HYPOTHESES'; readonly profile: DhComparisonProfile;
      readonly rules: readonly ComfortHypothesis[] };

/** Whether a profile takes one of our rules. The published method takes none. */
export function usesDhRule(profile: DhComparisonProfile | undefined, id: ComfortHypothesis['id']): boolean {
  return profile !== undefined && rulesByProfile[profile].some(rule => rule.id === id);
}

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
 * Hypotheses are written for homes in one zone. The first two profiles isolate the sun on opaque
 * surfaces and bridges, before any change to ventilation or hot water. The third is for houses only.
 */
export function resolveDhCalculationBasis(
  profile: DhComparisonProfile | undefined, building: Building, mode: CalculationMode
): DhCalculationBasis {
  if (profile === undefined) return { kind: 'PUBLISHED_METHOD', profile: 'published' };
  if (!isDhComparisonProfile(profile)) throw new Error(unknownComfortProfile(profile));
  if (mode !== CalculationMode.TH_D || building.zones.length !== 1 ||
      ![UsageType.SINGLE_FAMILY_HOUSE, UsageType.COLLECTIVE_HOUSING].includes(building.zones[0].usage)) {
    throw new Error('Th-D comparison requires homes in a single zone.');
  }
  const issue = unsupportedComparisonSurface(building, profile);
  if (issue !== undefined) throw new Error(issue);
  // The reader of a report owns it, so it gets a copy of the rules.
  return { kind: 'OWN_HYPOTHESES', profile, rules: structuredClone(rulesByProfile[profile]) };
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
