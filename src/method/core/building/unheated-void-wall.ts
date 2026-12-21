/**
 * ✅ Annexe IV §4.3.1.2.3.4: substitute the heated wall's thermal properties
 * in the void equations, retaining the actual void-ground floor's B′. REQ-038.
 */
import type { Wall } from './types.js';
import {
  calculateUnheatedVoidTransmittance,
  type UnheatedVoidInput, type UnheatedSubfloorTransmittance,
} from './unheated-subfloor-transmittance.js';
import { nonExposedOpaqueSolarProperties } from '../solar/opaque-surface-solar.js';
import { orientationKey } from '../solar/orientation-conventions.js';
import type { WattsPerSquareMeterKelvin } from '../../utils/units.js';

export interface UnheatedVoidWallInput {
  /** Complete actual void geometry/construction; area is its ground-floor area. */
  void: UnheatedVoidInput;
  /**
   * Total separating-wall coefficient, including its own films, incorporated
   * effects and intermediate junctions (§4.3.1.2.3.4 / Formula254). Not bare Up.
   * Conventional vertical wall films are Rsi on both sides (§1.3.2 Table1note2).
   * Do not add those films or included junctions again after Ue construction.
   */
  assembledWallUValue: WattsPerSquareMeterKelvin;
}

export type UnheatedVoidWallTransmittance = Omit<UnheatedSubfloorTransmittance, 'floorUValue'> & {
  wallUValue: WattsPerSquareMeterKelvin;
};

/** No wall area replaces A, P, p, h, z, n or V in the void exchange equations. */
export function calculateUnheatedVoidWallTransmittance(
  input: UnheatedVoidWallInput,
): UnheatedVoidWallTransmittance {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    throw new Error('Unheated void wall requires an explicit declaration.');
  }
  const result = calculateUnheatedVoidTransmittance(input.void, input.assembledWallUValue, 'Unheated void wall');
  return { wallUValue: input.assembledWallUValue, ...result };
}

export type WallToUnheatedVoidParams = UnheatedVoidWallInput &
  Pick<Wall, 'id' | 'name' | 'groupId' | 'area' | 'orientation' | 'inclination'> & {
    /** Identity of the actual adjoining void, retained for shared-space checks. */
    voidId: string;
    /** Annexe III §5.4.3.2.2: zero solar reduction requires this applicability. */
    solarExposure: 'NON_SOLARIZED';
  };

/**
 * Explicit vertical, non-solarized subset. ✅ Annexe IV §1.4.3: actual wall
 * area times Ue, with b=1; no second buffer reduction or included junction sum.
 * Other inclinations and solarized voids need their own production contract.
 */
export function createWallToUnheatedVoid(params: WallToUnheatedVoidParams): Wall {
  if (typeof params !== 'object' || params === null || Array.isArray(params)) {
    throw new Error('Wall to unheated void requires an explicit declaration.');
  }
  const context = 'Wall to unheated void';
  for (const key of ['id', 'name', 'groupId', 'voidId'] as const) {
    if (typeof params[key] !== 'string' || params[key].trim().length === 0) {
      throw new Error(`${context}.${key} must be explicit and non-empty.`);
    }
  }
  for (const key of ['bFactor', 'uValue', 'isInterior', 'bufferSpaceId', 'declaredEffectiveBoundary', 'opaqueSolar']) {
    if (Object.prototype.hasOwnProperty.call(params, key)) {
      throw new Error(`${context}: ${key} conflicts with the constructed equivalent-Ue boundary.`);
    }
  }
  if (typeof params.area !== 'number' || !Number.isFinite(params.area) || params.area <= 0) {
    throw new Error(`${context}.area must be the explicit positive finite separating-wall area.`);
  }
  if (params.inclination !== 90) {
    throw new Error(`${context}: this constructor supports explicitly vertical walls (inclination=90) only.`);
  }
  orientationKey(params.orientation);
  if (params.solarExposure !== 'NON_SOLARIZED') {
    throw new Error(`${context}.solarExposure must explicitly establish NON_SOLARIZED applicability.`);
  }
  const { uValue } = calculateUnheatedVoidWallTransmittance(params);
  return {
    id: params.id, name: params.name, groupId: params.groupId, area: params.area,
    orientation: params.orientation, inclination: params.inclination, uValue,
    isInterior: true, bufferSpaceId: params.voidId,
    bFactor: 1, // ✅ Annexe IV §1.4.3: Ue already includes the void exchange.
    opaqueSolar: nonExposedOpaqueSolarProperties('BUFFER_SPACE'),
  };
}
