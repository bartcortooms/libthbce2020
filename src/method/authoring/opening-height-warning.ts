import { openingHeightConflict } from '../core/ventilation/opening-span.js';
import type { Building } from '../core/building/types.js';
import type { ResidentialAssumptionWarning } from './residential-evaluation-types.js';

const metres = (value: number) => String(Math.round(value * 100) / 100) + ' m';

/** AMB-238. A house that knows where its windows are, with another opening height than Annexe III §5.13.3.2.3 gives it. The result keeps the declared one. */
export function openingHeightWarnings(request: object): ResidentialAssumptionWarning[] {
  const { building } = request as { building?: Pick<Building, 'zones'> };
  return (building?.zones ?? []).flatMap(({ usage, groups }, zone) => groups.flatMap((group, at): ResidentialAssumptionWarning[] => {
    const conflict = openingHeightConflict(usage, group);
    return conflict ? [{
      inputPath: `building.zones[${zone}].groups[${at}].openingStackHeight`, reason: 'OPENING_HEIGHT_NOT_THAT_OF_THE_WINDOWS',
      message: `The windows that open reach over ${metres(conflict.span)}, from the bottom of the lowest to the top of the highest. ` +
        `For a house the text then asks for an opening height of ${metres(conflict.asked)} (Annexe III §5.13.3.2.3, p. 266). ` +
        `The calculation uses the declared ${metres(conflict.declared)}.`
    }] : [];
  }));
}
