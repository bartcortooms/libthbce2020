/**
 * Resolve Annexe III §5.13 Table 43 δtrav_surv for one thermal group.
 *
 * The authored value is accepted only for collective housing. Conventional
 * usages must leave it absent so adapters cannot silently claim ownership of
 * a source-fixed value.
 */

import { UsageType } from '../building/types.js';
import type { ThermalGroup } from '../types.js';

type TraversanceGroup = Pick<ThermalGroup, 'id' | 'name' | 'surventilationTraversant'>;

function groupContext(group: TraversanceGroup): string {
  return `group '${group.id}' (${group.name})`;
}

export function resolveSurventilationTraversant(
  usage: UsageType,
  group: TraversanceGroup
): boolean {
  const authoredValue: unknown = group.surventilationTraversant;
  const context = groupContext(group);

  switch (usage) {
    case UsageType.SINGLE_FAMILY_HOUSE:
      if (authoredValue !== undefined) {
        throw new Error(
          `Invalid authored surventilationTraversant for ${context}, usage ${usage}: ` +
            `Table 43 conventionally fixes individual housing to true; omit the authored field.`
        );
      }
      return true;

    case UsageType.SPORTS_FACILITY:
    case UsageType.PRIVATE_SPORTS_FACILITY:
    case UsageType.SHOP:
      if (authoredValue !== undefined) {
        throw new Error(
          `Invalid authored surventilationTraversant for ${context}, usage ${usage}: ` +
            `Table 43 conventionally fixes sports facilities and shops to true; omit the authored field.`
        );
      }
      return true;

    case UsageType.COLLECTIVE_HOUSING:
      if (typeof authoredValue !== 'boolean') {
        throw new Error(
          `Invalid or missing surventilationTraversant for collective-housing ${context}: ` +
            `got ${String(authoredValue)} (${typeof authoredValue}). Table 43 requires an ` +
            `explicit primitive Boolean at thermal-group scope.`
        );
      }
      return authoredValue;

    case UsageType.PRIMARY_EDUCATION:
    case UsageType.SECONDARY_EDUCATION_DAY:
    case UsageType.HIGHER_EDUCATION:
    case UsageType.RESTAURANT_ALL_DAY:
    case UsageType.RESTAURANT_ONE_MEAL:
    case UsageType.RESTAURANT_TWO_MEALS_SEVEN_DAYS:
    case UsageType.RESTAURANT_TWO_MEALS_SIX_DAYS:
    case UsageType.SCHOOL_CANTEEN_ONE_MEAL:
    case UsageType.SCHOOL_CANTEEN_THREE_MEALS:
    case UsageType.OFFICE:
      if (authoredValue !== undefined) {
        throw new Error(
          `Invalid authored surventilationTraversant for ${context}, usage ${usage}: ` +
            `Table 43 conventionally fixes this usage to false; omit the authored field.`
        );
      }
      return false;

    default:
      throw new Error(
        `Unsupported usage ${String(usage)} for Table 43 surventilation traversance in ${context}.`
      );
  }
}
