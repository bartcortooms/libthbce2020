import { airBetweenStoreys } from './bbio-comparison.js';

const tankRefilledCold = {
  id: 'TANK_REFILLED_COLD', status: 'OWN_HYPOTHESIS',
  changes: 'Only cold water enters a tank when its hot water is drawn. What comes back from a loop with a pump still counts as heat asked of the tank, but not in the temperature of the water that enters.',
  published: 'The water that comes back from the loop mixes with the cold water by flow, before both enter the tank.',
  source: 'Annexe III §9.14, equation 1951',
  appliesTo: 'Tanks behind a hot water loop with a pump'
} as const;

const noHallLight = {
  id: 'NO_HALL_LIGHT', status: 'OWN_HYPOTHESIS',
  changes: 'The light of halls and stairs is left out of the consumption.',
  published: 'It is part of the lighting: 2.19 W for each m² while people move about.',
  source: 'Annexe III §7.2, equations 791 to 794, and §13.3.3, equation 2510',
  appliesTo: 'Flats'
} as const;

const hotWaterTimePerMachine = {
  id: 'HOT_WATER_TIME_PER_MACHINE', status: 'OWN_HYPOTHESIS',
  changes: 'With several equal heat pumps on a tank, the time they take for hot water is multiplied by their number before the rest of the hour goes to the heating. Two machines that are busy for half an hour leave no time.',
  published: 'The heating gets the rest of the hour of each machine.',
  source: 'Annexe III §8.23.3, equation 1293',
  appliesTo: 'Several equal heat pumps that heat the rooms and one tank'
} as const;

const carParkDetectedAllDay = {
  id: 'CAR_PARK_DETECTED_ALL_DAY', status: 'OWN_HYPOTHESIS',
  changes: 'Presence detection controls the light of a car park at every hour, as soon as hours are given for it.',
  published: 'It does so in the given hours only. In the others the light burns at full power.',
  source: 'Annexe III §10.4.3, equations 2351 to 2353',
  appliesTo: 'Car parks with presence detection for a part of the day or of the week'
} as const;

/** One rule of ours for the year of the equipment, beside the published rule it replaces. */
export interface EnergyHypothesis {
  readonly id: 'TANK_REFILLED_COLD' | 'NO_HALL_LIGHT' | 'AIR_BETWEEN_STOREYS' | 'HOT_WATER_TIME_PER_MACHINE' | 'CAR_PARK_DETECTED_ALL_DAY';
  readonly status: 'OWN_HYPOTHESIS';
  readonly changes: string;
  readonly published: string;
  /** Where the published rule is written. */
  readonly source: string;
  /** The rule changes nothing in a building without this. */
  readonly appliesTo: string;
}

/** The words after the colon name what changes. */
const rulesByProfile = {
  'hypotheses:cold-water-in-tank': [tankRefilledCold],
  'hypotheses:no-hall-light': [noHallLight],
  'hypotheses:air-between-storeys': [airBetweenStoreys],
  'hypotheses:hot-water-time-per-machine': [hotWaterTimePerMachine],
  'hypotheses:car-park-detection': [carParkDetectedAllDay],
  // The closest one of version 0.11.0, for declarations saved with it.
  'hypotheses:cold-water-in-tank+no-hall-light+air-between-storeys+hot-water-time-per-machine': [tankRefilledCold, noHallLight, airBetweenStoreys, hotWaterTimePerMachine],
  'hypotheses:cold-water-in-tank+no-hall-light+air-between-storeys+hot-water-time-per-machine+car-park-detection': [tankRefilledCold, noHallLight, airBetweenStoreys, hotWaterTimePerMachine, carParkDetectedAllDay]
} as const satisfies Record<string, readonly EnergyHypothesis[]>;

/** A comparison has the same physical declarations and weather as the published run. */
export type EnergyComparisonProfile = keyof typeof rulesByProfile;
export type EnergyProfile = 'published' | EnergyComparisonProfile;

/** The rules that bring Cep closest to the study files compared: see docs/validation.md. */
export const CLOSEST_ENERGY_PROFILE = 'hypotheses:cold-water-in-tank+no-hall-light+air-between-storeys+hot-water-time-per-machine+car-park-detection' satisfies EnergyComparisonProfile;

/** What a comparison reports beside its consumption. A published run has none. */
export interface EnergyComparisonBasis {
  readonly profile: EnergyComparisonProfile;
  readonly rules: readonly EnergyHypothesis[];
}

export function isEnergyComparisonProfile(value: unknown): value is EnergyComparisonProfile {
  return typeof value === 'string' && Object.hasOwn(rulesByProfile, value);
}

export function unknownEnergyProfile(value: unknown): string {
  return `Unknown energy profile ${JSON.stringify(value) ?? String(value)}. Choose one of: ` +
    ['published', ...Object.keys(rulesByProfile)].join(', ') + '. In a saved declaration, omit the field for the published method.';
}

/** Whether the year of the equipment takes one of our rules. The published method takes none. */
export function usesEnergyRule(profile: EnergyComparisonProfile | undefined, id: EnergyHypothesis['id']): boolean {
  return profile !== undefined && rulesByProfile[profile].some(rule => rule.id === id);
}

/** The reader of a report owns it, so it gets a copy of the rules. */
export function energyComparisonBasis(profile: EnergyComparisonProfile): EnergyComparisonBasis {
  return { profile, rules: structuredClone(rulesByProfile[profile]) };
}
