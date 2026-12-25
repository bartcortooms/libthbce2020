/**
 * ✅ Annexe IV §4.3.1.2.2.2.2–4, printed Formulas 29/30/32/33/252.
 * Equivalent transmission for heated buried floors, walls and upper floors.
 * REQ-038. These coefficients do not calculate §5.2.4 through-soil solar bridges.
 */
import type { EnvelopeOrientation, Floor, Roof, Wall } from './types.js';
import { calculateSlabOnGroundUValue, type SlabOnGroundInput, type SlabSurfaceConditions } from './slab-on-ground.js';
import type { BuriedSubfloorWall } from './unheated-subfloor-transmittance.js';
import {
  expressCalculatedOpaqueUValue, opaqueSurfaceResistanceSum, roundOpaqueSurfaceResistance,
} from './opaque-surface-resistance.js';
import { nonExposedOpaqueSolarProperties } from '../solar/opaque-surface-solar.js';
import { degrees, wattsPerSquareMeterKelvin } from '../../utils/units.js';
import type {
  Meters, SquareMeters, SquareMeterKelvinPerWatt,
  WattsPerMeterKelvin, WattsPerSquareMeterKelvin,
} from '../../utils/units.js';

/** Formula243 operands, also required by the adjacent buried wall. */
export interface BuriedFloorConstruction {
  /** w: total WALL thickness, not floor thickness. */
  wallThickness: Meters;
  /** Rf includes intermediate floor junctions, excludes films, and may be signed. */
  effectiveFloorResistance: SquareMeterKelvinPerWatt;
  surfaceConditions: SlabSurfaceConditions;
}

export interface HeatedBasementFloorInput extends BuriedFloorConstruction {
  /** Whole physical floor A/P, before any thermal-group partition. */
  area: SquareMeters;
  /** P measured on the floor's interior side. */
  perimeter: Meters;
  soilConductivity: WattsPerMeterKelvin;
  /** z: mean depth below exterior ground of the floor UNDERSIDE, strictly buried. */
  depth: Meters;
}

export interface BuriedWallInput {
  soilConductivity: WattsPerMeterKelvin;
  /** Same source-defined underside depth z as the adjoining heated basement floor. */
  depth: Meters;
  floor: BuriedFloorConstruction;
  /** Formula244 Rw and vertical-wall films; independent from floor films. */
  wall: BuriedSubfloorWall;
}

export interface BuriedRoofInput {
  /** Complete selected Ri inventory from roof underside THROUGH the covering soil. */
  layerResistancesToSoilSurface: readonly SquareMeterKelvinPerWatt[];
  surfaceConditions: SlabSurfaceConditions;
}

export interface BuriedTransmittance {
  unroundedUValue: WattsPerSquareMeterKelvin;
  uValue: WattsPerSquareMeterKelvin;
  expression: string;
}

function finite(value: unknown, context: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`${context} must be explicit and finite; received ${String(value)}.`);
  }
  return value;
}

function magnitude(value: unknown, context: string, positive: boolean): number {
  const number = finite(value, context);
  if (positive ? number <= 0 : number < 0) {
    throw new Error(`${context} must be ${positive ? 'positive' : 'non-negative'}; received ${number}.`);
  }
  return number;
}

function declaration(value: unknown, context: string): void {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error(`${context} requires an explicit declaration.`);
  }
}

function specificFilms(conditions: Extract<SlabSurfaceConditions, { kind: 'SPECIFIC' }>, context: string): number {
  return roundOpaqueSurfaceResistance(conditions.interiorResistance, `${context}.Rsi`) +
    roundOpaqueSurfaceResistance(conditions.exteriorResistance, `${context}.Rse`);
}

function horizontalSurfaceFilms(conditions: SlabSurfaceConditions, context: string): number {
  declaration(conditions, context);
  if (conditions.kind === 'SPECIFIC') return specificFilms(conditions, context);
  if (conditions.kind === 'CONVENTIONAL' && (conditions.heatFlow === 'UPWARD' || conditions.heatFlow === 'DOWNWARD')) {
    return opaqueSurfaceResistanceSum(conditions.heatFlow, 'GROUND', context);
  }
  throw new Error(`${context} requires explicit conventional vertical heat flow or specific films.`);
}

function floorThickness(input: BuriedFloorConstruction, soil: number, context: string): number {
  declaration(input, context);
  const w = magnitude(input.wallThickness, `${context}.wallThickness`, false);
  // ✅ §4.3.1.2.2.1.5: effective Rf is signed; only assembled dt must be positive.
  const rf = finite(input.effectiveFloorResistance, `${context}.effectiveFloorResistance`);
  const films = horizontalSurfaceFilms(input.surfaceConditions, `${context}.surfaceConditions`);
  return magnitude(w + soil * (rf + films), `${context}.dt (Formula243)`, true);
}

function expressed(value: number, context: string): BuriedTransmittance {
  const unroundedUValue = wattsPerSquareMeterKelvin(magnitude(value, `${context}.Ue`, true));
  return { unroundedUValue, ...expressCalculatedOpaqueUValue(unroundedUValue, context) };
}

/** Printed29/30, including the rational branch at exact equality. */
export function calculateHeatedBasementFloorTransmittance(
  input: HeatedBasementFloorInput, context = 'Heated basement floor',
): BuriedTransmittance {
  declaration(input, context);
  const area = magnitude(input.area, `${context}.area`, true);
  const perimeter = magnitude(input.perimeter, `${context}.perimeter`, true);
  const bPrime = magnitude(2 * area / perimeter, `${context}.B′ (Formula242)`, true);
  const soil = magnitude(input.soilConductivity, `${context}.soilConductivity`, true);
  const z = magnitude(input.depth, `${context}.depth`, true);
  const dt = floorThickness(input, soil, context);
  const thickness = magnitude(dt + z / 2, `${context}.dt + z/2`, true);
  const ue = thickness < bPrime
    ? 2 * soil / (Math.PI * bPrime + thickness) * Math.log1p(Math.PI * bPrime / thickness)
    : soil / (0.457 * bPrime + thickness);
  return expressed(ue, context);
}

/** Ue of a ground floor: a slab level with the soil around it, or at a mean depth z below it. Only a continuous slab has both. */
export function calculateGroundFloorUe(slab: SlabOnGroundInput, depth: Meters | undefined, context = 'Ground floor'): BuriedTransmittance {
  if (depth === undefined) {
    const unroundedUValue = calculateSlabOnGroundUValue(slab, context);
    return { unroundedUValue, ...expressCalculatedOpaqueUValue(unroundedUValue, context) };
  }
  if (slab.insulation?.kind !== 'CONTINUOUS') throw new Error(`${context} below ground requires continuous insulation.`);
  return calculateHeatedBasementFloorTransmittance({ ...slab, depth }, context);
}

/** Printed32/33: min(dw,dt) is ONLY the prefactor; the logarithm always uses dw. */
export function calculateBuriedWallTransmittance(
  input: BuriedWallInput, context = 'Buried wall',
): BuriedTransmittance {
  declaration(input, context);
  const soil = magnitude(input.soilConductivity, `${context}.soilConductivity`, true);
  const z = magnitude(input.depth, `${context}.depth`, true);
  const dt = floorThickness(input.floor, soil, `${context}.floor`);
  declaration(input.wall, `${context}.wall`);
  const rw = magnitude(input.wall.layerResistance, `${context}.wall.layerResistance`, false);
  const conditions = input.wall.surfaceConditions;
  declaration(conditions, `${context}.wall.surfaceConditions`);
  let films: number;
  if (conditions.kind === 'CONVENTIONAL') films = opaqueSurfaceResistanceSum('HORIZONTAL', 'GROUND', context);
  else if (conditions.kind === 'SPECIFIC') films = specificFilms(conditions, `${context}.wall.surfaceConditions`);
  else throw new Error(`${context}.wall.surfaceConditions.kind must be CONVENTIONAL or SPECIFIC.`);
  const dw = magnitude(soil * (rw + films), `${context}.dw (Formula244)`, true);
  const d = Math.min(dw, dt);
  return expressed(2 * soil / (Math.PI * z) * (1 + 0.5 * d / (d + z)) * Math.log1p(z / dw), context);
}

/** Formula252 includes soil in the selected layer sum; no uniform-Up corrections are inferred. */
export function calculateBuriedRoofTransmittance(
  input: BuriedRoofInput, context = 'Buried upper floor',
): BuriedTransmittance {
  declaration(input, context);
  if (!Array.isArray(input.layerResistancesToSoilSurface) || input.layerResistancesToSoilSurface.length === 0) {
    throw new Error(`${context}.layerResistancesToSoilSurface requires the complete non-empty layer inventory through the covering soil.`);
  }
  let resistance = horizontalSurfaceFilms(input.surfaceConditions, `${context}.surfaceConditions`);
  for (const [index, value] of input.layerResistancesToSoilSurface.entries()) {
    resistance += magnitude(value, `${context}.layerResistancesToSoilSurface[${index}]`, false);
  }
  return expressed(1 / magnitude(resistance, `${context}.totalResistance`, true), context);
}

interface ComponentIdentity { id: string; name: string; groupId: string }
export type HeatedBasementFloorParams = HeatedBasementFloorInput & ComponentIdentity;
export type BuriedWallParams = BuriedWallInput & ComponentIdentity & { area: SquareMeters; orientation: EnvelopeOrientation };
export type BuriedRoofParams = BuriedRoofInput & ComponentIdentity & { area: SquareMeters };

/**
 * ✅ Annexe IV §1.4: equivalent Ue and b=1, without a second soil buffer or
 * duplicate intermediate junctions. Separate perimeter/through-soil solar bridges
 * remain explicitly authored. Partial burial requires separate physical surfaces.
 */
export function createHeatedBasementFloor(params: HeatedBasementFloorParams): Floor {
  const { uValue } = calculateHeatedBasementFloorTransmittance(params, `Heated basement floor ${params.id}`);
  return { id: params.id, name: params.name, groupId: params.groupId,
    area: params.area, perimeter: params.perimeter, type: 'GROUND_CONTACT', bFactor: 1, uValue };
}

/** A vertical, fully buried wall portion; exposed portions retain their own construction. */
export function createBuriedWall(params: BuriedWallParams): Wall {
  const context = `Buried wall ${params.id}`;
  magnitude(params.area, `${context}.area`, true);
  const { uValue } = calculateBuriedWallTransmittance(params, context);
  return { id: params.id, name: params.name, groupId: params.groupId, area: params.area,
    orientation: params.orientation, inclination: degrees(90), bFactor: 1, uValue,
    opaqueSolar: nonExposedOpaqueSolarProperties('GROUND_CONTACT') };
}

/** A horizontal, fully soil-covered upper floor, with no direct irradiation/sky exchange. */
export function createBuriedRoof(params: BuriedRoofParams): Roof {
  const context = `Buried upper floor ${params.id}`;
  magnitude(params.area, `${context}.area`, true);
  const { uValue } = calculateBuriedRoofTransmittance(params, context);
  return { id: params.id, name: params.name, groupId: params.groupId, area: params.area,
    inclination: degrees(0), bFactor: 1, uValue,
    opaqueSolar: nonExposedOpaqueSolarProperties('GROUND_CONTACT') };
}
