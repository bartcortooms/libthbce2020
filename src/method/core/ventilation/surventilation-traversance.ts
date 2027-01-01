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

/** ✅ Table 43 (pp. 265 and 266): whether air crosses a building of each use through open windows. Flats say it themselves. */
const TABLE_43: Partial<Record<UsageType, boolean>> = {
  [UsageType.SINGLE_FAMILY_HOUSE]: true,
  [UsageType.SPORTS_FACILITY]: true, [UsageType.PRIVATE_SPORTS_FACILITY]: true, [UsageType.SHOP]: true, [UsageType.CHANGING_ROOMS]: true,
  [UsageType.OFFICE]: false, [UsageType.PRIMARY_EDUCATION]: false, [UsageType.SECONDARY_EDUCATION_DAY]: false, [UsageType.HIGHER_EDUCATION]: false,
  [UsageType.RESTAURANT_ALL_DAY]: false, [UsageType.RESTAURANT_ONE_MEAL]: false, [UsageType.RESTAURANT_TWO_MEALS_SEVEN_DAYS]: false, [UsageType.RESTAURANT_TWO_MEALS_SIX_DAYS]: false,
  [UsageType.SCHOOL_CANTEEN_ONE_MEAL]: false, [UsageType.SCHOOL_CANTEEN_THREE_MEALS]: false, [UsageType.LIBRARY]: false, [UsageType.DAY_NURSERY]: false,
  [UsageType.HOTEL_DAY]: false, [UsageType.LARGE_HOTEL_DAY]: false, [UsageType.HEALTH_DAY]: false, [UsageType.AIRPORT]: true,
  [UsageType.INDUSTRY_THREE_SHIFTS]: true, [UsageType.INDUSTRY_DAY]: true,
  [UsageType.HOTEL_NIGHT]: false, [UsageType.LARGE_HOTEL_NIGHT]: false, [UsageType.CARE_HOME]: false, [UsageType.HEALTH_NIGHT]: false
};

/** Whether the table says that air crosses this use. False for flats, where the group says it. */
export const isAlwaysCrossed = (usage: UsageType): boolean => TABLE_43[usage] === true;

export function resolveSurventilationTraversant(
  usage: UsageType,
  group: TraversanceGroup
): boolean {
  const authoredValue: unknown = group.surventilationTraversant;
  const context = groupContext(group);
  if (usage === UsageType.COLLECTIVE_HOUSING) {
    if (typeof authoredValue !== 'boolean') {
      throw new Error(
        `Invalid or missing surventilationTraversant for collective-housing ${context}: ` +
          `got ${String(authoredValue)} (${typeof authoredValue}). Table 43 requires an ` +
          `explicit primitive Boolean at thermal-group scope.`
      );
    }
    return authoredValue;
  }
  const fixed = TABLE_43[usage];
  if (fixed === undefined) throw new Error(`Unsupported usage ${String(usage)} for Table 43 surventilation traversance in ${context}.`);
  if (authoredValue !== undefined) {
    throw new Error(
      `Invalid authored surventilationTraversant for ${context}, usage ${usage}: ` +
        `Table 43 conventionally fixes ${usage === UsageType.SINGLE_FAMILY_HOUSE ? 'individual housing' : 'this usage'} to ${fixed}; omit the authored field.`
    );
  }
  return fixed;
}
