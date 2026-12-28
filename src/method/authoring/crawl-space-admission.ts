/** A floor over a crawl space in the audited envelope of the 2026 rules: its Ue is computed again from what was declared for it. */
import type { ResidentialCepAssembledEnvelope2026, ResidentialUnsupportedReason as Reason } from './residential-evaluation-types.js';
import { crawlSpaceIssues, type CrawlSpaceInput } from '../core/building/crawl-space-input.js';
import { resolveSlabSoilConductivity, SlabSoilConductivityInputError, type SlabSoilConductivityProvenance } from '../core/building/slab-soil-conductivity.js';
import type { Floor } from '../core/building/types.js';
import { calculateUnheatedSubfloorTransmittance } from '../core/building/unheated-subfloor-transmittance.js';

type SourceCheck = (path: string, componentId: string) => Reason | undefined;
interface Context {
  readonly route: ResidentialCepAssembledEnvelope2026;
  readonly path: string; readonly partId: string; readonly groupId: string;
  readonly heating: { readonly emitterPaths: readonly string[]; bindsIntegratedFloor(floor: Floor): boolean; leavesSlabOrdinary(groupId: string): boolean };
  readonly sourceFor: SourceCheck; readonly exclusiveSourceFor: SourceCheck;
}

export const isOverCrawlSpace = (floor: Floor, route: ResidentialCepAssembledEnvelope2026): boolean =>
  floor.type === 'UNHEATED_SPACE' && route.groundFloorUe.some(item => item.floorId === floor.id && item.meaning === 'DERIVED_CRAWL_SPACE_EQUIVALENT_UE');

/** Annexe III Eq. 795 takes the Ue of the floor for the loss of heating pipes in it, so both must be the same floor. */
function assessEmitter(floor: Floor, integrated: string | undefined, itemPath: string, { heating, groupId }: Context): Reason | undefined {
  const agrees = integrated === undefined ? heating.leavesSlabOrdinary(groupId) : integrated === floor.id && heating.bindsIntegratedFloor(floor);
  return agrees ? undefined : { code: 'CEP_INPUT_MISMATCH', inputPaths: [itemPath, ...heating.emitterPaths],
    message: 'A floor over a crawl space names the heating that is built into it, and only that one, with the same Ue.' };
}

/** Annexe IV §§1.4.3 and 4.3.1.2.3.2: Ue holds the crawl space and the ground, so b is 1 and no other reduction may stand beside it. */
export function assessCrawlSpaceFloor(floor: Floor, context: Context): Reason | { readonly soil?: SlabSoilConductivityProvenance } {
  const { route, path, partId, groupId, sourceFor, exclusiveSourceFor } = context, uPath = `${path}.uValue`;
  const boundary = (inputPaths: string[], message: string): Reason => ({ code: 'CEP_SOURCE_BOUNDARY_UNRESOLVED', inputPaths, message });
  const entries = route.groundFloorUe.filter(item => item.floorId === floor.id), [entry] = entries;
  if (entries.length !== 1 || entry.meaning !== 'DERIVED_CRAWL_SPACE_EQUIVALENT_UE' || entry.inputPath !== uPath)
    return boundary(['cep.thermalInputRoute.groundFloorUe', uPath], 'A floor over a crawl space needs exactly one entry that lists it.');
  if (floor.bFactor !== 1 || floor.declaredEffectiveBoundary !== undefined)
    return boundary([path], 'The equivalent U of a floor over a crawl space already counts the crawl space, so its b is 1.');
  const itemPath = `cep.thermalInputRoute.groundFloorUe[${route.groundFloorUe.indexOf(entry)}]`, ownPath = `${itemPath}.crawlSpace`;
  const refused = assessEmitter(floor, entry.integratedEmitterFloorId, itemPath, context);
  if (refused !== undefined) return refused;
  let resolved: { slab: CrawlSpaceInput; provenance?: SlabSoilConductivityProvenance }, uValue: number;
  try {
    resolved = resolveSlabSoilConductivity(entry.crawlSpace, { partId, groupId, floorId: floor.id }) as typeof resolved;
    const [issue] = crawlSpaceIssues(resolved.slab, ownPath, 'FLOOR');
    if (issue !== undefined) return boundary([issue.inputPath], issue.message);
    ({ uValue } = calculateUnheatedSubfloorTransmittance({ ...resolved.slab, kind: 'NATURALLY_VENTILATED_CRAWLSPACE' }, floor.id));
  } catch (error) {
    if (error instanceof SlabSoilConductivityInputError) return { code: error.code, inputPaths: [`${ownPath}.${error.operand}`], message: error.message };
    return boundary([ownPath], `The floor over a crawl space is incomplete or invalid: ${String(error)}.`);
  }
  const { slab: { area, floorPerimeter }, provenance } = resolved;
  if (uValue !== floor.uValue || area !== floor.area || floorPerimeter !== floor.perimeter)
    return { code: 'CEP_INPUT_MISMATCH', inputPaths: [itemPath, uPath], message: 'The floor must have the area, the perimeter and the equivalent Ue of its declared crawl space.' };
  const missing = sourceFor(uPath, floor.id) ?? sourceFor(ownPath, floor.id) ??
    (provenance === undefined ? undefined : exclusiveSourceFor(`${ownPath}.soilConductivity`, floor.id));
  return missing ?? (provenance === undefined ? {} : { soil: provenance });
}
