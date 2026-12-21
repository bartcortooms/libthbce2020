/**
 * ✅ Annexe IV §4.3.1.2.4 / REQ-038: one wall partly against soil and
 * partly against a non-solarized unheated void. Ue = Σ(Uei Ai) / ΣAi.
 */
import type { Wall } from './types.js';
import { calculateBuriedWallTransmittance, type BuriedWallInput } from './heated-buried-transmittance.js';
import { calculateUnheatedVoidWallTransmittance, type UnheatedVoidWallInput } from './unheated-void-wall.js';
import { expressCalculatedOpaqueUValue } from './opaque-surface-resistance.js';
import { nonExposedOpaqueSolarProperties } from '../solar/opaque-surface-solar.js';
import { orientationKey } from '../solar/orientation-conventions.js';
import { squareMeters, wattsPerSquareMeterKelvin, type SquareMeters, type WattsPerSquareMeterKelvin } from '../../utils/units.js';

export interface MixedGroundWallInput {
  /** Complete, non-overlapping partition of the same physical net opaque wall. */
  soil: { area: SquareMeters; wholeWall: BuriedWallInput };
  /**
   * Counterfactual for that entire wall, not a different patch construction.
   * Its assembled wall U includes its own films/incorporated/intermediate
   * effects. Actual void-ground A/P and all other void operands stay unchanged.
   */
  void: { area: SquareMeters; wholeWall: UnheatedVoidWallInput };
}

export interface MixedGroundWallTransmittance {
  area: SquareMeters;
  soilArea: SquareMeters;
  voidArea: SquareMeters;
  wholeSoilUValue: WattsPerSquareMeterKelvin;
  wholeVoidUValue: WattsPerSquareMeterKelvin;
  unroundedUValue: WattsPerSquareMeterKelvin;
  uValue: WattsPerSquareMeterKelvin;
  expression: string;
}

function declaration(value: unknown, context: string): void {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error(`${context} requires an explicit declaration.`);
  }
}

function positive(value: unknown, context: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    throw new Error(`${context} must be positive and finite; received ${String(value)}.`);
  }
  return value;
}

/** Intermediate Uei retain precision; only the completed Ue is expressed. */
export function calculateMixedGroundWallTransmittance(input: MixedGroundWallInput): MixedGroundWallTransmittance {
  const context = 'Mixed ground wall';
  declaration(input, context);
  declaration(input.soil, `${context}.soil`);
  declaration(input.void, `${context}.void`);
  const soilArea = squareMeters(positive(input.soil.area, `${context}.soil.area`));
  const voidArea = squareMeters(positive(input.void.area, `${context}.void.area`));
  const area = squareMeters(positive(soilArea + voidArea, `${context}.complete area`));
  const wholeSoilUValue = calculateBuriedWallTransmittance(input.soil.wholeWall).unroundedUValue;
  const wholeVoidUValue = calculateUnheatedVoidWallTransmittance(input.void.wholeWall).unroundedUValue;
  const unroundedUValue = wattsPerSquareMeterKelvin(positive(
    wholeSoilUValue * (soilArea / area) + wholeVoidUValue * (voidArea / area), `${context}.Ue`,
  ));
  return { area, soilArea, voidArea, wholeSoilUValue, wholeVoidUValue, unroundedUValue,
    ...expressCalculatedOpaqueUValue(unroundedUValue, context) };
}

export type MixedGroundWallParams = MixedGroundWallInput &
  Pick<Wall, 'id' | 'name' | 'groupId' | 'orientation' | 'inclination'> & {
    /** Actual adjoining void identity, retained for buffer and part ownership. */
    voidId: string;
    /** ✅ Annexe III §5.4.3.2.2: void non-exposure must be established. */
    solarExposure: 'NON_SOLARIZED';
  };

/**
 * Validate the explicit mixed boundary at thermal/solar consumers, including
 * after caller mutation. No whole-wall isInterior classification or second b.
 */
export function validateMixedGroundWallBoundary(wall: Wall): void {
  if (wall.mixedGroundVoid === undefined) return;
  const context = `Mixed ground wall ${wall.id}`;
  declaration(wall.mixedGroundVoid, `${context}.mixedGroundVoid`);
  const soil = positive(wall.mixedGroundVoid.soilArea, `${context}.soilArea`);
  const voidArea = positive(wall.mixedGroundVoid.voidArea, `${context}.voidArea`);
  if (positive(soil + voidArea, `${context}.complete area`) !== wall.area) {
    throw new Error(`${context}: soil and void areas must account for the complete wall area.`);
  }
  if (wall.bFactor !== 1 || wall.declaredEffectiveBoundary !== undefined || wall.isInterior !== undefined) {
    throw new Error(`${context} requires bFactor=1 without a declared-effective or whole-wall isInterior override.`);
  }
  if (typeof wall.bufferSpaceId !== 'string' || wall.bufferSpaceId.trim().length === 0) {
    throw new Error(`${context} requires the actual void bufferSpaceId.`);
  }
  if (wall.inclination !== 90) throw new Error(`${context} requires explicit vertical inclination=90.`);
  if (wall.opaqueSolar?.exposure !== 'NOT_EXPOSED' || wall.opaqueSolar.reason !== 'MIXED_GROUND_UNHEATED_VOID') {
    throw new Error(`${context} requires the explicit mixed ground/non-solarized-void non-exposure.`);
  }
}

/** One final Wall enters Eq.295 at90°, b=1; no BufferSpace or junction is invented. */
export function createMixedGroundWall(params: MixedGroundWallParams): Wall {
  declaration(params, 'Mixed ground wall');
  for (const key of ['id', 'name', 'groupId', 'voidId'] as const) {
    if (typeof params[key] !== 'string' || params[key].trim().length === 0) {
      throw new Error(`Mixed ground wall.${key} must be explicit and non-empty.`);
    }
  }
  for (const key of ['area', 'bFactor', 'uValue', 'isInterior', 'bufferSpaceId', 'declaredEffectiveBoundary', 'opaqueSolar', 'mixedGroundVoid']) {
    if (Object.prototype.hasOwnProperty.call(params, key)) {
      throw new Error(`Mixed ground wall: ${key} conflicts with the constructed boundary.`);
    }
  }
  if (params.solarExposure !== 'NON_SOLARIZED') {
    throw new Error('Mixed ground wall.solarExposure must explicitly establish NON_SOLARIZED applicability.');
  }
  orientationKey(params.orientation);
  const { area, soilArea, voidArea, uValue } = calculateMixedGroundWallTransmittance(params);
  const wall: Wall = {
    id: params.id, name: params.name, groupId: params.groupId, area,
    orientation: params.orientation, inclination: params.inclination, uValue,
    bFactor: 1, bufferSpaceId: params.voidId, mixedGroundVoid: { soilArea, voidArea },
    opaqueSolar: nonExposedOpaqueSolarProperties('MIXED_GROUND_UNHEATED_VOID'),
  };
  validateMixedGroundWallBoundary(wall);
  return wall;
}
