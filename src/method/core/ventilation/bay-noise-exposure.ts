import type { Building, NoiseZone, Window } from '../building/types.js';
import { resolveNonSolarizedBufferBay } from '../building/non-solarized-buffer-bay.js';

function isNoiseZone(value: unknown): value is NoiseZone {
  return value === 'BR1' || value === 'BR2' || value === 'BR3';
}

/**
 * REQ-027 / AMB-023: §5.11.1, Table 41 and §5.13.3.1 classify the considered
 * bay. FAQ RE2020-014's room minimum is confined to CE2 classification.
 *
 * Resolve before any group's opening state changes, including after model edits.
 * Object identity preserves distinct bays with colliding labels/identifiers.
 * Structural exclusions follow §5.13.1 and Est_Ouvrable in §5.13.3.1; a
 * temporary control closure never supplies a missing calculation input.
 */
export function resolveBayOpeningNoiseExposure(
  building: Pick<Building, 'id' | 'noiseZone' | 'envelope' | 'solarizedBuffers'>
): ReadonlyMap<Window, NoiseZone> {
  const declaration: unknown = building.noiseZone;
  const uniform = isNoiseZone(declaration);
  const perBay = typeof declaration === 'object' && declaration !== null &&
    !Array.isArray(declaration) &&
    Object.keys(declaration).length === 1 &&
    'kind' in declaration && declaration.kind === 'per-bay';
  if (!uniform && !perBay) {
    throw new Error(
      `Invalid or missing building.noiseZone: ${String(declaration)}. ` +
      "Declare uniform BR1, BR2, or BR3, or { kind: 'per-bay' } with each eligible bay's noiseZone."
    );
  }

  const seen = new Set<Window>();
  const resolved = new Map<Window, NoiseZone>();
  for (const window of building.envelope.windows) {
    const context = `Building '${building.id}', group '${window.groupId}', bay '${window.id}'`;
    if (seen.has(window)) {
      throw new Error(`${context} repeats the same Window object in the envelope.`);
    }
    seen.add(window);
    const ownClass: unknown = window.noiseZone;
    if (ownClass !== undefined && !isNoiseZone(ownClass)) {
      throw new Error(`${context}.noiseZone must be BR1, BR2, or BR3; got ${String(ownClass)}.`);
    }
    if (uniform && ownClass !== undefined) {
      throw new Error(`${context}.noiseZone conflicts with the uniform building.noiseZone declaration.`);
    }
    // Validate the buffer contract itself; an unverified flag cannot waive BR.
    const buffer = resolveNonSolarizedBufferBay(window);
    const solarizedInner = building.solarizedBuffers?.some(owner => owner.interfaceIds.includes(window.id));
    if (window.type === 'door' || buffer !== undefined || solarizedInner || window.aouvMaxFraction === 0) continue;
    if (uniform) {
      resolved.set(window, declaration);
    } else if (isNoiseZone(ownClass)) {
      resolved.set(window, ownClass);
    } else {
      throw new Error(`${context}.noiseZone is required for an exterior openable bay in per-bay mode.`);
    }
  }
  return resolved;
}
