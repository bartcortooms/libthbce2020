/** The ground floor of a compact house: a continuous slab on the ground, or a floor over a ventilated crawl space. */
import { positive, named, isRecord, type NeedWithExpertReason } from './compact-input.js';
import type { ResidentialCepAssembledEnvelope2026 } from './residential-evaluation-types.js';
import { crawlSpaceIssues, type HouseCrawlSpace } from '../core/building/crawl-space-input.js';
import { expressCalculatedOpaqueUValue } from '../core/building/opaque-surface-resistance.js';
import { calculateSlabOnGroundUValue } from '../core/building/slab-on-ground.js';
import { resolveSlabSoilConductivity, SlabSoilConductivityInputError, type SlabOnGroundDeclaration,
  type SlabSoilConductivityProvenance } from '../core/building/slab-soil-conductivity.js';
import type { Floor } from '../core/building/types.js';
import { createUnheatedSubfloorFloor } from '../core/building/unheated-subfloor-transmittance.js';
import { meters, squareMeters } from '../utils/units.js';

export type CompactSlab = Omit<SlabOnGroundDeclaration, 'area' | 'perimeter' | 'surfaceConditions' | 'insulation'> &
  { insulation: { kind: 'CONTINUOUS' }; source: string;
    /**
     * REQ-079. Direct Joule, air/air and shared-pump radiator systems require
     * an ordinary continuous slab (Table 62 downward films). Integrated
     * underfloor heating uses upward films and excludes this option.
     */
    physicalElection?: { kind: 'ORDINARY_NON_INTEGRATED_UNHEATED_CONTINUOUS_SLAB'; source: string } };
/**
 * A crawl space under the whole ground floor, ventilated by outside air through openings (Annexe IV §4.3.1.2.3.2). The text has a
 * value for the wind alone. Everything else is declared, `intermediateLinearBridges` and `intermediatePointBridges` as empty lists
 * where nothing holds up the floor between its outer walls. `aboveGroundHeight` is the height of `geometry.floorAboveGroundM`.
 */
export type CompactCrawlSpace = HouseCrawlSpace & { source: string };
export type CompactGroundFloor = { slab: CompactSlab; crawlSpace?: never } | { crawlSpace: CompactCrawlSpace; slab?: never };

type GroundFloorEntry = ResidentialCepAssembledEnvelope2026['groundFloorUe'][number];
type CrawlSpaceEntry = Extract<GroundFloorEntry, { crawlSpace: unknown }>;

export interface AuthoredGroundFloor {
  readonly floor: Floor;
  readonly soilProvenance?: SlabSoilConductivityProvenance;
  /** The floor in the audited envelope of the 2026 rules. */
  readonly entry: GroundFloorEntry;
  /** Where each operand of that entry comes from. */
  readonly claims: readonly (readonly [field: string, source: string])[];
}
type Refusal = { readonly inputPath: string; readonly message: string };

export const groundFloorSource = ({ slab, crawlSpace }: CompactGroundFloor): string => crawlSpace === undefined ? slab.source : crawlSpace.source;
export const groundFloorPath = ({ crawlSpace }: CompactGroundFloor): string => crawlSpace === undefined ? 'envelope.slab' : 'envelope.crawlSpace';
/** How the U of the floor came about. The words for a slab depend on the equipment. */
export const groundFloorDerivation = (ground: CompactGroundFloor, slabRule: string) => ({
  inputPath: groundFloorPath(ground), outputPath: 'building.envelope.floors[0].uValue',
  rule: ground.crawlSpace === undefined ? slabRule : 'Annexe IV §4.3.1.2.3.2, Formulas 253–257: equivalent Ue of the floor, the crawl space and the ground, with b = 1' });

export function validateGroundFloor(envelope: unknown, floorAboveGroundM: unknown, need: NeedWithExpertReason): void {
  if (!isRecord(envelope)) return;
  const { slab, crawlSpace } = envelope;
  if (crawlSpace === undefined) return need(isRecord(slab) && isRecord(slab.insulation) && slab.insulation.kind === 'CONTINUOUS' && named(slab.source),
    'envelope.slab', 'Declare sourced continuous slab materials, or a crawl space in crawlSpace.');
  need(slab === undefined, 'envelope.crawlSpace', 'Declare a slab on the ground or a floor over a crawl space, not both.');
  const issues = crawlSpaceIssues(crawlSpace, 'envelope.crawlSpace', 'HOUSE');
  for (const { inputPath, message } of issues) need(false, inputPath, message);
  if (issues.length === 0) need((crawlSpace as unknown as CompactCrawlSpace).aboveGroundHeight === floorAboveGroundM, 'geometry.floorAboveGroundM',
    'Declare the same height of the floor above the ground outside as envelope.crawlSpace.aboveGroundHeight.');
}

/** Before May 2026 the text has no value for a soil of which nothing is known. */
export const hasNumericSoil = ({ slab, crawlSpace }: CompactGroundFloor): boolean => positive((crawlSpace ?? slab)?.soilConductivity);

/** What the floor of a house over a crawl space adds to the declared record: AMB-295 for the film on the ground, AMB-296 for p. */
export function crawlSpaceOf(crawlSpace: Omit<CompactCrawlSpace, 'source'>, areaM2: number, perimeterM: number): CrawlSpaceEntry['crawlSpace'] {
  return { ...crawlSpace, area: squareMeters(areaM2), floorPerimeter: meters(perimeterM), voidPerimeter: meters(perimeterM),
    groundSurfaceConditions: { kind: 'CONVENTIONAL', heatFlow: 'DOWNWARD' } };
}

interface Place {
  readonly buildingId: string; readonly groupId: string; readonly floorId: string;
  readonly footprint: number; readonly perimeter: number;
  /** UPWARD for heating pipes in the floor. */
  readonly heatFlow: 'DOWNWARD' | 'UPWARD';
}
const identity = (floorId: string) => ({ floorId, inputPath: 'building.envelope.floors[0].uValue' });

function authorSlab(slab: CompactSlab, { buildingId, groupId, floorId, footprint, perimeter, heatFlow }: Place): AuthoredGroundFloor {
  const { physicalElection, source, ...materials } = slab;
  const declared: SlabOnGroundDeclaration & { source: string } = { ...materials, source, area: squareMeters(footprint), perimeter: meters(perimeter),
    surfaceConditions: { kind: 'CONVENTIONAL', heatFlow }, insulation: { kind: 'CONTINUOUS' } };
  const { slab: resolved, provenance } = resolveSlabSoilConductivity(declared, { partId: buildingId, groupId, floorId });
  const context = `Slab-on-ground floor ${floorId}`;
  const { uValue } = expressCalculatedOpaqueUValue(calculateSlabOnGroundUValue(resolved, context), context);
  const kept = provenance === undefined ? resolved : declared;
  return {
    floor: { id: floorId, name: heatFlow === 'UPWARD' ? 'Heated ground slab' : 'Ground slab', groupId,
      area: resolved.area, perimeter: resolved.perimeter, uValue, type: 'GROUND_CONTACT', bFactor: 1 }, // ✅ Annexe IV §1.4.1.
    ...(provenance === undefined ? {} : { soilProvenance: provenance }),
    // REQ-072 integrated underfloor: UPWARD; REQ-079 explicitly elected ordinary slab: DOWNWARD.
    entry: { ...identity(floorId), ...(heatFlow === 'UPWARD' ? { meaning: 'DERIVED_EQUIVALENT_UE', integratedEmitterFloorId: floorId }
      : { meaning: 'DERIVED_NON_INTEGRATED_EQUIVALENT_UE', physicalElection: 'ORDINARY_NON_INTEGRATED_UNHEATED_CONTINUOUS_SLAB' }), slab: kept },
    claims: [...(physicalElection === undefined ? [] : [['physicalElection', physicalElection.source] as const]),
      ...['area', 'perimeter', 'wallThickness', 'soilConductivity', 'effectiveFloorResistance', 'insulation.kind', 'surfaceConditions.heatFlow'].map(field =>
        [`slab.${field}`, field === 'soilConductivity' && provenance !== undefined ? provenance.source : source] as const)]
  };
}

function authorCrawlSpace({ source, ...materials }: CompactCrawlSpace, { buildingId, groupId, floorId, footprint, perimeter, heatFlow }: Place): AuthoredGroundFloor {
  const crawlSpace = crawlSpaceOf(materials, footprint, perimeter);
  const { slab: resolved, provenance } = resolveSlabSoilConductivity(crawlSpace, { partId: buildingId, groupId, floorId });
  return {
    floor: createUnheatedSubfloorFloor({ ...resolved, kind: 'NATURALLY_VENTILATED_CRAWLSPACE', id: floorId, name: 'Floor over a crawl space', groupId }),
    ...(provenance === undefined ? {} : { soilProvenance: provenance }),
    entry: { ...identity(floorId), meaning: 'DERIVED_CRAWL_SPACE_EQUIVALENT_UE', crawlSpace, ...(heatFlow === 'UPWARD' ? { integratedEmitterFloorId: floorId } : {}) },
    claims: [['crawlSpace', source], ...(provenance === undefined ? [] : [['crawlSpace.soilConductivity', provenance.source] as const])]
  };
}

export function authorGroundFloor(ground: CompactGroundFloor, place: Place): { status: 'ready'; ground: AuthoredGroundFloor } | { status: 'invalid'; reasons: Refusal[] } {
  const path = groundFloorPath(ground);
  try {
    return { status: 'ready', ground: ground.crawlSpace === undefined ? authorSlab(ground.slab, place) : authorCrawlSpace(ground.crawlSpace, place) };
  } catch (error) {
    return { status: 'invalid', reasons: [{ inputPath: error instanceof SlabSoilConductivityInputError ? `${path}.${error.operand}` : path, message: String(error) }] };
  }
}
