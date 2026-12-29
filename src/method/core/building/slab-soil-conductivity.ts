/** REQ-038/079, AMB-021: Annexe IV §2.1.3.3 A840–854; 29-April-2026 Th-Bat p33.
 * Actual site conductivity has priority, then known soil nature. The source value is
 * available only under the caller's explicit absence of both kinds of information. */
import { wattsPerMeterKelvin, type WattsPerMeterKelvin } from '../../utils/units.js';
import type { SlabOnGroundInput } from './slab-on-ground.js';

export interface UnknownSoilConductivityElection {
  readonly kind: 'SOURCE_NO_SOIL_INFORMATION';
  readonly siteConductivity: 'UNAVAILABLE';
  readonly soilNature: 'UNAVAILABLE';
  /** Attributable statement of unavailable site/soil information, not certification. */
  readonly source: string;
}
export type SlabSoilConductivityDeclaration = WattsPerMeterKelvin | UnknownSoilConductivityElection;
export type SlabOnGroundDeclaration = Omit<SlabOnGroundInput, 'soilConductivity'> & {
  soilConductivity: SlabSoilConductivityDeclaration;
};
export interface SlabSoilOwner {
  readonly partId: string;
  readonly groupId: string;
  readonly floorId: string;
}
export interface SlabSoilConductivityProvenance extends SlabSoilOwner {
  readonly kind: 'SOURCE_NO_SOIL_INFORMATION';
  readonly siteConductivity: 'UNAVAILABLE';
  readonly soilNature: 'UNAVAILABLE';
  readonly conductivity: WattsPerMeterKelvin;
  readonly source: string;
  readonly authority: 'Annexe IV §2.1.3.3 / Th-Bat 29-April-2026 p33';
}
export class SlabSoilConductivityInputError extends Error {
  constructor(readonly code: 'MISSING_INPUT' | 'INVALID_DECLARATION', readonly operand: string, message: string) {
    super(message); this.name = 'SlabSoilConductivityInputError';
  }
}

/** For a slab, or the ground of a crawl space. The slab calculation validates numeric conductivity, including directly entered values. */
export function resolveSlabSoilConductivity<T extends { soilConductivity: SlabSoilConductivityDeclaration } = SlabOnGroundDeclaration>(input: T, owner: SlabSoilOwner): {
  readonly slab: Omit<T, 'soilConductivity'> & { soilConductivity: WattsPerMeterKelvin }; readonly provenance?: SlabSoilConductivityProvenance;
} {
  const choice: SlabSoilConductivityDeclaration = input.soilConductivity;
  if (typeof choice === 'number' || choice === undefined) return { slab: { ...input, soilConductivity: choice } };
  const fail = (operand: string, message: string): never => {
    throw new SlabSoilConductivityInputError('INVALID_DECLARATION', operand, message);
  };
  if (choice === null || typeof choice !== 'object' || Array.isArray(choice))
    return fail('soilConductivity', 'Declare an entered number or one explicit no-soil-information election.');
  const keys = ['kind', 'siteConductivity', 'soilNature', 'source'];
  for (const key of Reflect.ownKeys(choice)) {
    if (typeof key !== 'string' || !keys.includes(key) || !Object.prototype.propertyIsEnumerable.call(choice, key))
      return fail('soilConductivity', 'The soil election has only its four JSON declaration fields.');
  }
  for (const key of keys) {
    if (!Object.hasOwn(choice, key))
      throw new SlabSoilConductivityInputError('MISSING_INPUT', `soilConductivity.${key}`, 'Declare every soil-election eligibility field and its evidence explicitly.');
  }
  if (choice.kind !== 'SOURCE_NO_SOIL_INFORMATION') return fail('soilConductivity.kind', 'Unknown soil election.');
  if (choice.siteConductivity !== 'UNAVAILABLE')
    return fail('soilConductivity.siteConductivity', 'Known site conductivity cannot elect the absence-of-information value.');
  if (choice.soilNature !== 'UNAVAILABLE')
    return fail('soilConductivity.soilNature', 'Known soil nature cannot elect the absence-of-information value.');
  if (typeof choice.source !== 'string' || !choice.source.trim())
    return fail('soilConductivity.source', 'Attribute the explicit absence of both site conductivity and soil-nature information.');
  for (const field of ['partId', 'groupId', 'floorId'] as const) {
    if (typeof owner?.[field] !== 'string' || !owner[field].trim())
      throw new SlabSoilConductivityInputError('MISSING_INPUT', field, 'Source soil resolution requires the actual slab owner.');
  }
  // ✅ §2.1.3.3: 2.0 W/(m K) only « en absence de toute autre information ».
  const conductivity = wattsPerMeterKelvin(2);
  return { slab: { ...input, soilConductivity: conductivity }, provenance: Object.freeze({
    kind: choice.kind, siteConductivity: choice.siteConductivity, soilNature: choice.soilNature,
    conductivity, source: choice.source, authority: 'Annexe IV §2.1.3.3 / Th-Bat 29-April-2026 p33',
    partId: owner.partId, groupId: owner.groupId, floorId: owner.floorId,
  }) };
}
