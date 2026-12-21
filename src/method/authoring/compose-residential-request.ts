/** Native compact graph outcomes and authored equipment-family names. */
import type { ResidentialComposedEvaluationRequest } from './residential-evaluation-types.js';

export type ComposedRequestOutcome =
  | { status: 'composed'; request: ResidentialComposedEvaluationRequest; family: ComposedFamily }
  | { status: 'unsupported'; reason: string;
      /** The equipment family, if selected before the failed check. */
      family?: ComposedFamily };

/** Native authoring positions: separate heating first, then its independent hot-water owner. */
export const COMPOSED_HEATING = 'installation.components[0]';
export const COMPOSED_HOT_WATER = 'installation.components[1]';

export type ComposedFamily = 'DIRECT_JOULE' | 'GAS_CONDENSING' | 'SHARED_GAS_COMBI' | 'STANDALONE_GAS_ECS' | 'SHARED_AIR_WATER_HP' |
  'REVERSIBLE_SHARED_AIR_WATER_HP' | 'AIR_TO_AIR_HP' | 'REVERSIBLE_AIR_TO_AIR_HP' | 'PAIRED_JOULE_TOWEL' | 'PELLET_STOVE' | 'MANUAL_LOG_STOVE_TANK' |
  'SHARED_AIR_WATER_HP_INDEPENDENT_COOLER' | 'SHARED_GAS_COMBI_INDEPENDENT_COOLER' |
  `${'DIRECT_JOULE' | 'GAS_CONDENSING' | 'AIR_TO_AIR_HP' | 'REVERSIBLE_AIR_TO_AIR_HP' | 'HEATING_ONLY_AIR_WATER_HP' | 'PELLET_STOVE'}_${'TANK' | 'CET'}` |
  `${IndependentlyCooledFamily}_INDEPENDENT_COOLER`;
/**
 * An independent split serves cooling only. Heating-only air/water pumps must have
 * radiators for this combination. Component validation rejects heated floors.
 */
const INDEPENDENTLY_COOLED_FAMILIES = ['DIRECT_JOULE', 'DIRECT_JOULE_TANK', 'DIRECT_JOULE_CET', 'AIR_TO_AIR_HP', 'AIR_TO_AIR_HP_TANK',
  'AIR_TO_AIR_HP_CET', 'GAS_CONDENSING', 'GAS_CONDENSING_TANK', 'GAS_CONDENSING_CET', 'HEATING_ONLY_AIR_WATER_HP_TANK',
  'HEATING_ONLY_AIR_WATER_HP_CET', 'STANDALONE_GAS_ECS'] as const;
type IndependentlyCooledFamily = typeof INDEPENDENTLY_COOLED_FAMILIES[number];

/** Return the combined family when a separate split can cool this installation. */
export function independentlyCooledFamily(family: ComposedFamily): ComposedFamily | undefined {
  if (family === 'SHARED_GAS_COMBI') return 'SHARED_GAS_COMBI_INDEPENDENT_COOLER';
  return (INDEPENDENTLY_COOLED_FAMILIES as readonly string[]).includes(family) ? `${family as IndependentlyCooledFamily}_INDEPENDENT_COOLER` : undefined;
}
