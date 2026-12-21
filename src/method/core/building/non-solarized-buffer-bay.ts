import type { Window } from './types.js';
import {
  calculateUnheatedBufferLossReduction,
  type NonSolarizedUnheatedBuffer,
} from './unheated-buffer-reduction.js';
import { orientationKey } from '../solar/orientation-conventions.js';
import { validateSwComponents } from '../solar/sw-components.js';
import { resolveWindowBareLightTransmissions } from '../lighting/bare-bay-light-transmission.js';
import { resolveNonVenetianProtectedLightTransmissions } from '../lighting/einat.js';
import {
  validateWindowRevealAndBareBayGeometry,
  validateWindowRevealNearMask,
} from '../solar/reveal-near-mask.js';

/** ✅ Annexe III §5.10.3.4: a glazed bay may adjoin only a glazed buffer. */
export interface GlazedNonSolarizedUnheatedBuffer extends NonSolarizedUnheatedBuffer {
  glazed: true;
}

export interface NonSolarizedBufferBayBoundary {
  bufferId: string;
  bTherm: number;
  bSolar: 0;
  bEcl: 0;
  bSky: 0;
}

function unitInterval(value: number, context: string): void {
  if (!Number.isFinite(value) || value < 0 || value > 1) {
    throw new Error(`${context} must be finite and within [0, 1]; received ${String(value)}.`);
  }
}

/**
 * ✅ Annexe III §5.4.3.2.2 Eqs.110–113, §5.10.3.4 and §5.10.3.7 Note2.
 * A complete boundary declaration supplies the optical conditions.
 * Inactive optical inputs may be absent; supplied declarations still validate.
 * REQ-022 / REQ-024 / REQ-028. No solarized or nonzero-DHW model is implied.
 */
export function resolveNonSolarizedBufferBay(window: Window): NonSolarizedBufferBayBoundary | undefined {
  const buffer = window.nonSolarizedBuffer;
  if (buffer === undefined) return undefined;
  const context = `Bay '${window.id}', group '${window.groupId}'`;
  if (window.revealNearMask?.kind === 'equivalent-contour-inclusive') {
    throw new Error(`${context}: complete equivalent contour masks currently require an exterior bay, not a nonSolarizedBuffer boundary.`);
  }
  if (typeof buffer !== 'object' || buffer === null ||
      buffer.kind !== 'OTHER_UNHEATED_SPACE' || buffer.glazed !== true || buffer.solarized !== false) {
    throw new Error(`${context}: requires an explicitly glazed, non-solarized OTHER_UNHEATED_SPACE.`);
  }
  if (typeof buffer.id !== 'string' || buffer.id.trim().length === 0) {
    throw new Error(`${context}: requires a non-empty owning buffer id.`);
  }
  if (buffer.dhwHeatRejection !== 0) {
    throw new Error(`${context}: constant buffer reduction requires explicit zero dhwHeatRejection.`);
  }
  for (const field of ['buffered', 'bFactor', 'baySolar'] as const) {
    if (field in window) {
      throw new Error(`${context}: ${field} conflicts with the complete nonSolarizedBuffer declaration.`);
    }
  }
  if (window.type !== undefined && window.type !== 'window') {
    throw new Error(`${context}: the glazed buffer-bay boundary requires a window, not ${window.type}.`);
  }
  if (window.pmType === 'store_enroulable') {
    throw new Error(`${context}: buffer-facing store placement and wind association are not established; no shelter factor is inferred.`);
  }
  for (const field of ['id', 'groupId'] as const) {
    if (typeof window[field] !== 'string' || window[field].trim().length === 0) {
      throw new Error(`${context}: ${field} must be a non-empty identity.`);
    }
  }
  if (!Number.isFinite(window.area) || window.area <= 0 ||
      !Number.isFinite(window.uValue) || window.uValue < 0) {
    throw new Error(`${context}: requires finite positive area and finite non-negative assembled Usp.`);
  }
  if (!Number.isFinite(window.inclination) || window.inclination < 0 || window.inclination > 180) {
    throw new Error(`${context}: inclination must be finite and within [0, 180].`);
  }
  orientationKey(window.orientation);
  const { b } = calculateUnheatedBufferLossReduction(buffer.losses, `${context}, buffer '${buffer.id}'`);

  if (window.solarFactor !== undefined) unitInterval(window.solarFactor, `${context}.solarFactor`);
  for (const field of ['assembledSolarFactors', 'protectedAssembledSolarFactors'] as const) {
    const dataset = window[field];
    if (dataset !== undefined) {
      if (typeof dataset !== 'object' || dataset === null || Array.isArray(dataset)) throw new Error(`${context}.${field} must be an explicit component dataset.`);
      for (const condition of ['c', 'e'] as const) {
        if (dataset[condition] !== undefined) validateSwComponents(dataset[condition], `${context}.${field}.${condition}`);
      }
    }
  }
  if (window.bareLight !== undefined) {
    resolveWindowBareLightTransmissions({ source: window.bareLight,
      revealNearMask: window.revealNearMask, orientation: window.orientation, inclination: window.inclination });
  }
  if (window.protectedLightTransmission !== undefined) {
    resolveNonVenetianProtectedLightTransmissions(window.protectedLightTransmission, `${context}.protectedLightTransmission`);
  }
  if (window.revealNearMask !== undefined) {
    validateWindowRevealNearMask(window.revealNearMask, window.inclination, context);
    if (window.bareLight !== undefined) validateWindowRevealAndBareBayGeometry(window.revealNearMask, window.bareLight, context);
  }
  return { bufferId: buffer.id, bTherm: b, bSolar: 0, bEcl: 0, bSky: 0 };
}
