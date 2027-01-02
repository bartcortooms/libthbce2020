import type { HeatPumpRules } from '../core/generation/air-to-air-cooling.js';
import type { BoilerRules } from '../core/generation/natural-gas-condensing-boiler.js';
import type { GeneratorRules } from '../core/generation/shared-heat-generator.js';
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

/** The rules for a condensing gas boiler that a profile takes. */
export const boilerRulesOf = (profile: EnergyComparisonProfile | undefined): BoilerRules => boilerRules(id => usesEnergyRule(profile, id));
export const boilerRules = (takes: (id: 'BOILER_HEAT_BY_SERVICE' | 'BOILER_EFFICIENCY_IN_USE') => boolean): BoilerRules => ({
  heat: takes('BOILER_HEAT_BY_SERVICE') ? 'OWN_HYPOTHESIS:BOILER_HEAT_BY_SERVICE' : undefined,
  efficiency: takes('BOILER_EFFICIENCY_IN_USE') ? 'OWN_HYPOTHESIS:BOILER_EFFICIENCY_IN_USE' : undefined });

type OfBoiler = 'BOILER_HEAT_BY_SERVICE' | 'BOILER_EFFICIENCY_IN_USE' | 'HOT_WATER_AT_FULL_LOAD' | 'WOOD_BOILER_LOSS_OF_2012' | 'WOOD_BOILER_IN_USE_OF_2012' | 'BOILER_ELECTRICITY_ON_ONE_LINE';
/** All rules for the boilers of offices and teaching that a profile takes. */
export const generatorRulesOf = (takes: (id: OfBoiler) => boolean): GeneratorRules => ({ boiler: boilerRules(takes), fullLoad: takes('HOT_WATER_AT_FULL_LOAD') ? 'OWN_HYPOTHESIS:HOT_WATER_AT_FULL_LOAD' : undefined,
  woodInUse: takes('WOOD_BOILER_IN_USE_OF_2012') ? 'OWN_HYPOTHESIS:WOOD_BOILER_IN_USE_OF_2012' : undefined,
  woodLoss: takes('WOOD_BOILER_LOSS_OF_2012') ? 'OWN_HYPOTHESIS:WOOD_BOILER_LOSS_OF_2012' : undefined, oneLine: takes('BOILER_ELECTRICITY_ON_ONE_LINE') ? 'OWN_HYPOTHESIS:BOILER_ELECTRICITY_ON_ONE_LINE' : undefined });

/** The rules for machines on outdoor air that a profile takes. */
export const heatPumpRulesOf = (takes: (id: 'STANDBY_OF_COOLING_MODE' | 'SMALL_HEAT_PUMP_IN_FROST') => boolean): HeatPumpRules => ({ standby: takes('STANDBY_OF_COOLING_MODE') ? 'OWN_HYPOTHESIS:STANDBY_OF_COOLING_MODE' : undefined,
  frost: takes('SMALL_HEAT_PUMP_IN_FROST') ? 'OWN_HYPOTHESIS:SMALL_HEAT_PUMP_IN_FROST' : undefined });

export const energyComparisonBasis = (profile: EnergyComparisonProfile): EnergyComparisonBasis =>
  ({ profile, rules: describeRules(rulesOf(profile)!) });
