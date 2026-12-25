/** ✅ Corrected Annexe III §6.2.3.4 Eqs421–423: A_cond = dwelling SHAB × Ratsurfcond. */
import type { RegulatoryReferenceSurface } from '../building/types.js';
import { validateRegulatoryReferenceSurface, RegulatoryReferenceSurfaceError } from '../building/regulatory-reference-surface.js';

/** Actual single dwelling/part owner, distinct from thermal group floor area. */
export interface ResidentialDuctReferenceSurfaceOwner {
  readonly partId: string;
  readonly declaration?: RegulatoryReferenceSurface;
}

export class ResidentialDuctReferenceSurfaceError extends Error {
  constructor(readonly inputPath: string, readonly missing: boolean, message: string) {
    super(message);
    this.name = 'ResidentialDuctReferenceSurfaceError';
  }
}

/** The duct networks of each kind of ventilation. */
const CIRCUITS = {
  FIXED_RESIDENTIAL_SINGLE_FLOW_EXTRACTION: ['extract'], ASSESSED_HYGRO_RESIDENTIAL_SINGLE_FLOW_EXTRACTION: ['extract'],
  FIXED_RESIDENTIAL_DOUBLE_FLOW: ['extract', 'supply'], FIXED_RESIDENTIAL_SINGLE_FLOW_SUPPLY: ['supply'],
} as const satisfies Record<string, readonly ('extract' | 'supply')[]>;

/**
 * Bind only the conventional whole-dwelling circuits. DECLARED duct geometry and
 * AMB-053's explicit heated-volume leakage-ratio election are independent inputs.
 * Mouth-only primitives have no second house declaration; their callers own this check.
 */
export function requireResidentialDuctReferenceSurface(system: unknown,
  owner: ResidentialDuctReferenceSurfaceOwner | undefined): void {
  if (system === null || typeof system !== 'object') return;
  const circuits = system as { kind?: unknown; extract?: { ducts?: { kind?: unknown; dwellingShab?: unknown } };
    supply?: { ducts?: { kind?: unknown; dwellingShab?: unknown } } };
  const directions = typeof circuits.kind === 'string' && Object.hasOwn(CIRCUITS, circuits.kind) ? CIRCUITS[circuits.kind as keyof typeof CIRCUITS] : undefined;
  if (directions === undefined) return;
  const others = (system as { otherSystems?: unknown }).otherSystems;
  if (Array.isArray(others)) others.forEach((unit: unknown, index) => {
    if (unit === null || typeof unit !== 'object') return;
    try { requireResidentialDuctReferenceSurface({ kind: circuits.kind, extract: (unit as { extract?: unknown }).extract }, owner); }
    catch (error) {
      if (!(error instanceof ResidentialDuctReferenceSurfaceError) || error.inputPath.startsWith('building.')) throw error;
      throw new ResidentialDuctReferenceSurfaceError(`otherSystems[${index}].${error.inputPath}`, error.missing, error.message);
    }
  });
  for (const direction of directions) {
    const ducts = circuits[direction]?.ducts;
    if (ducts?.kind !== 'CONVENTIONAL_SINGLE_MOUTH') continue;
    let surface: RegulatoryReferenceSurface;
    try { surface = validateRegulatoryReferenceSurface(owner?.declaration, 'Actual dwelling regulatoryReferenceSurface'); }
    catch (error) {
      if (!(error instanceof RegulatoryReferenceSurfaceError)) throw error;
      throw new ResidentialDuctReferenceSurfaceError('building.regulatoryReferenceSurface', owner?.declaration === undefined, error.message);
    }
    if (owner === undefined || typeof owner.partId !== 'string' || owner.partId.trim() === '' || surface.basis !== 'SHAB' ||
        (surface.scope.kind === 'building-part' && surface.scope.partId !== owner.partId)) {
      throw new ResidentialDuctReferenceSurfaceError('building.regulatoryReferenceSurface', false,
        'Conventional residential ducts require the same actual dwelling part’s declared SHAB.');
    }
    if (ducts.dwellingShab !== surface.value) {
      throw new ResidentialDuctReferenceSurfaceError(`${direction}.ducts.dwellingShab`, ducts.dwellingShab === undefined,
        `Conventional ${direction} duct dwellingShab (${String(ducts.dwellingShab)}) must equal the actual dwelling SHAB (${surface.value} m²), per corrected §6.2 Eqs421–423.`);
    }
  }
}
