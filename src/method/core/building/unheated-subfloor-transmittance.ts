/**
 * ✅ Annexe IV §4.3.1.2.3: equivalent transmission through a floor over a
 * naturally ventilated crawlspace or an externally ventilated unheated basement.
 * Formulas 242, 244, 253–258 and retained printed formulas 29/30/32/33.
 * REQ-038. Inputs describe one complete physical floor/void, not group fragments.
 */
import type { Floor } from './types.js';
import {
  expressCalculatedOpaqueUValue, opaqueSurfaceResistanceSum, roundOpaqueSurfaceResistance,
} from './opaque-surface-resistance.js';
import type { SlabSurfaceConditions } from './slab-on-ground.js';
import type {
  CubicMeters, Meters, MetersPerSecond, SquareMeters, SquareMeterKelvinPerWatt,
  WattsPerKelvin, WattsPerMeterKelvin, WattsPerSquareMeterKelvin,
} from '../../utils/units.js';
import { wattsPerSquareMeterKelvin } from '../../utils/units.js';

/** Formula254: these intermediate junctions are additional to Up, not already in it. */
export interface SuspendedFloorTransmission {
  uValue: WattsPerSquareMeterKelvin;
  intermediateLinearBridges: ReadonlyArray<{ coefficient: WattsPerMeterKelvin; length: Meters }>;
  intermediatePointBridges: ReadonlyArray<WattsPerKelvin>;
}

export interface BuriedSubfloorWall {
  /** Rw: all wall layers, without films (Formula244). */
  layerResistance: SquareMeterKelvinPerWatt;
  surfaceConditions:
    | { kind: 'CONVENTIONAL' }
    | { kind: 'SPECIFIC'; interiorResistance: SquareMeterKelvinPerWatt; exteriorResistance: SquareMeterKelvinPerWatt };
}

interface UnheatedSubfloorGeometry {
  /** Actual void-ground floor area; never the area of an adjoining heated wall. */
  area: SquareMeters;
  /** P: floor perimeter measured on its interior side (Formula242). */
  floorPerimeter: Meters;
  /** p: void perimeter (§4.3.1.2.3.1); not inferred from P. */
  voidPerimeter: Meters;
  wallThickness: Meters;
  soilConductivity: WattsPerMeterKelvin;
  groundInsulationResistance: SquareMeterKelvinPerWatt;
  groundSurfaceConditions: SlabSurfaceConditions;
  /** h: mean top-of-floor height above exterior ground. */
  aboveGroundHeight: Meters;
  /** Uw: required only when h>0, including its own films. */
  aboveGroundWallUValue?: WattsPerSquareMeterKelvin;
  /** z: mean void-ground depth below exterior ground. */
  depth: Meters;
  /** Required for z>.5 crawlspaces and all basements; unused for a shallow crawlspace. */
  buriedWall?: BuriedSubfloorWall;
}

export type CrawlspaceWind =
  | { kind: 'MEASURED'; speed: MetersPerSecond }
  | { kind: 'CONVENTIONAL_NO_MEASUREMENT' };

export type UnheatedVoidInput = UnheatedSubfloorGeometry & (
  | {
      kind: 'NATURALLY_VENTILATED_CRAWLSPACE';
      ventilationOpeningArea: SquareMeters;
      wind: CrawlspaceWind;
      windProtection: 'SHELTERED' | 'AVERAGE' | 'EXPOSED';
    }
  | {
      kind: 'EXTERNALLY_VENTILATED_UNHEATED_BASEMENT';
      airVolume: CubicMeters;
      /** n in h⁻¹, authored independently of building ventilation. */
      airChangesPerHour: number;
    }
);

export type UnheatedSubfloorInput = UnheatedVoidInput & { floor: SuspendedFloorTransmission };

export interface UnheatedSubfloorTransmittance {
  floorUValue: WattsPerSquareMeterKelvin;
  groundUValue: WattsPerSquareMeterKelvin;
  exteriorUValue: WattsPerSquareMeterKelvin;
  unroundedUValue: WattsPerSquareMeterKelvin;
  uValue: WattsPerSquareMeterKelvin;
  expression: string;
}

/** @source ✅ Annexe IV §4.3.1.2.3.1: explicit absence-of-measurement selection, v=4m/s. */
export const UNMEASURED_CRAWLSPACE_WIND_SPEED_MS = 4;
/** @source ✅ Annexe IV §4.3.1.2.3.2 Table64: declared situation, no assumed protection class. */
const WIND_PROTECTION = { SHELTERED: 0.02, AVERAGE: 0.05, EXPOSED: 0.1 } as const;

function finite(value: unknown, context: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`${context} must be explicit and finite; received ${String(value)}.`);
  }
  return value;
}

function magnitude(value: unknown, context: string, positive: boolean): number {
  const result = finite(value, context);
  if (positive ? result <= 0 : result < 0) {
    throw new Error(`${context} must be ${positive ? 'positive' : 'non-negative'}; received ${result}.`);
  }
  return result;
}

function declaration(value: unknown, context: string): void {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error(`${context} requires an explicit declaration.`);
  }
}

function specificFilms(
  conditions: { interiorResistance: SquareMeterKelvinPerWatt; exteriorResistance: SquareMeterKelvinPerWatt },
  context: string,
): number {
  return roundOpaqueSurfaceResistance(conditions.interiorResistance, `${context}.Rsi`) +
    roundOpaqueSurfaceResistance(conditions.exteriorResistance, `${context}.Rse`);
}

function groundFilms(conditions: SlabSurfaceConditions, context: string): number {
  declaration(conditions, context);
  if (conditions.kind === 'SPECIFIC') return specificFilms(conditions, context);
  if (conditions.kind === 'CONVENTIONAL' && (conditions.heatFlow === 'UPWARD' || conditions.heatFlow === 'DOWNWARD')) {
    return opaqueSurfaceResistanceSum(conditions.heatFlow, 'GROUND', context);
  }
  throw new Error(`${context} requires explicit conventional vertical heat flow or specific films.`);
}

function wallThickness(wall: BuriedSubfloorWall, soil: number, context: string): number {
  declaration(wall, context);
  const resistance = magnitude(wall.layerResistance, `${context}.layerResistance`, false);
  const conditions = wall.surfaceConditions;
  declaration(conditions, `${context}.surfaceConditions`);
  let films: number;
  if (conditions.kind === 'CONVENTIONAL') {
    films = opaqueSurfaceResistanceSum('HORIZONTAL', 'GROUND', context);
  } else if (conditions.kind === 'SPECIFIC') {
    films = specificFilms(conditions, context);
  } else {
    throw new Error(`${context}.surfaceConditions.kind must be CONVENTIONAL or SPECIFIC.`);
  }
  return magnitude(soil * (resistance + films), `${context}.dw (Formula244)`, true);
}

function floorTransmission(floor: SuspendedFloorTransmission, area: number, context: string): number {
  declaration(floor, context);
  const up = magnitude(floor.uValue, `${context}.uValue Up`, true);
  if (!Array.isArray(floor.intermediateLinearBridges) || !Array.isArray(floor.intermediatePointBridges)) {
    throw new Error(`${context} requires explicit intermediateLinearBridges and intermediatePointBridges arrays.`);
  }
  let bridges = 0;
  for (const [index, bridge] of floor.intermediateLinearBridges.entries()) {
    declaration(bridge, `${context}.intermediateLinearBridges[${index}]`);
    bridges += finite(bridge.coefficient, `${context}.psi[${index}]`) *
      magnitude(bridge.length, `${context}.length[${index}]`, false);
  }
  for (const [index, value] of floor.intermediatePointBridges.entries()) {
    bridges += finite(value, `${context}.chi[${index}]`);
  }
  // ✅ Formula254: signed intermediate coefficients; validate assembled transmission.
  return magnitude(up + bridges / area, `${context}.Uf (Formula254)`, true);
}

/**
 * Shared §4.3.1.2.3 void equations. The separating coefficient is assembled by
 * its caller; all area/perimeter/height operands here belong to the actual void.
 * Internal building-module entry point, not an alternative floor assembly API.
 */
export function calculateUnheatedVoidTransmittance(
  input: UnheatedVoidInput,
  assembledSeparatingUValue: WattsPerSquareMeterKelvin,
  context: string,
): Omit<UnheatedSubfloorTransmittance, 'floorUValue'> {
  declaration(input, context);
  if (input.kind !== 'NATURALLY_VENTILATED_CRAWLSPACE' && input.kind !== 'EXTERNALLY_VENTILATED_UNHEATED_BASEMENT') {
    throw new Error(`${context}.kind must select the published crawlspace or unheated-basement method; mechanical/rate-specified crawlspaces require NF EN ISO13370.`);
  }
  const area = magnitude(input.area, `${context}.area`, true);
  const perimeter = magnitude(input.floorPerimeter, `${context}.floorPerimeter`, true);
  const voidPerimeter = magnitude(input.voidPerimeter, `${context}.voidPerimeter`, true);
  const bPrime = magnitude(2 * area / perimeter, `${context}.B′ (Formula242)`, true);
  const soil = magnitude(input.soilConductivity, `${context}.soilConductivity`, true);
  const w = magnitude(input.wallThickness, `${context}.wallThickness`, false);
  const rg = magnitude(input.groundInsulationResistance, `${context}.groundInsulationResistance`, false);
  const dg = magnitude(w + soil * (rg + groundFilms(input.groundSurfaceConditions, `${context}.groundSurfaceConditions`)), `${context}.dg (Formula253)`, true);
  const uf = magnitude(assembledSeparatingUValue, `${context}.assembledSeparatingUValue`, true);
  const h = magnitude(input.aboveGroundHeight, `${context}.aboveGroundHeight`, false);
  const z = magnitude(input.depth, `${context}.depth`, input.kind === 'EXTERNALLY_VENTILATED_UNHEATED_BASEMENT');
  // Supplied values remain validated; an inactive wall needs no dummy input.
  const uw = input.aboveGroundWallUValue === undefined
    ? undefined : magnitude(input.aboveGroundWallUValue, `${context}.aboveGroundWallUValue`, false);
  let aboveGroundTransmission: number;
  if (h === 0) {
    aboveGroundTransmission = 0; // ✅ Formula257/258: no above-ground wall area.
  } else {
    if (uw === undefined) throw new Error(`${context}.aboveGroundWallUValue is required when aboveGroundHeight > 0.`);
    aboveGroundTransmission = 2 * h * uw / bPrime;
  }
  const dw = input.buriedWall === undefined ? undefined : wallThickness(input.buriedWall, soil, `${context}.buriedWall`);
  const shallowCrawlspace = input.kind === 'NATURALLY_VENTILATED_CRAWLSPACE' && z <= 0.5;
  const effectiveGroundThickness = magnitude(shallowCrawlspace ? dg : dg + z / 2, `${context}.ground thickness (Formulas247/29)`, true);
  if (input.kind === 'NATURALLY_VENTILATED_CRAWLSPACE' && effectiveGroundThickness >= bPrime) {
    throw new Error(`${context}: the crawlspace text cites only Formula24/247 or29, whose thickness must be < B′; applying Formula248/30 here is not established.`);
  }
  let ug = effectiveGroundThickness < bPrime
    ? 2 * soil / (Math.PI * bPrime + effectiveGroundThickness) * Math.log1p(Math.PI * bPrime / effectiveGroundThickness)
    : soil / (0.457 * bPrime + effectiveGroundThickness);
  if (!shallowCrawlspace) {
    if (dw === undefined) throw new Error(`${context}.buriedWall is required for a deep crawlspace or unheated basement.`);
    // ✅ Printed32/33: prefactor uses min(dw,dg); logarithm ALWAYS uses dw.
    const d = Math.min(dw, dg);
    const ubw = 2 * soil / (Math.PI * z) * (1 + 0.5 * d / (d + z)) * Math.log1p(z / dw);
    ug += z * voidPerimeter / area * ubw; // ✅ Formula256 / §4.3.1.2.3.3.
  }
  magnitude(ug, `${context}.Ug`, true);
  let ventilation: number;
  if (input.kind === 'NATURALLY_VENTILATED_CRAWLSPACE') {
    const openings = magnitude(input.ventilationOpeningArea, `${context}.ventilationOpeningArea`, false);
    declaration(input.wind, `${context}.wind`);
    let wind: number;
    if (input.wind.kind === 'MEASURED') wind = magnitude(input.wind.speed, `${context}.wind.speed`, false);
    else if (input.wind.kind === 'CONVENTIONAL_NO_MEASUREMENT') wind = UNMEASURED_CRAWLSPACE_WIND_SPEED_MS;
    else throw new Error(`${context}.wind.kind must be MEASURED or CONVENTIONAL_NO_MEASUREMENT.`);
    if (!Object.prototype.hasOwnProperty.call(WIND_PROTECTION, input.windProtection)) throw new Error(`${context}.windProtection requires a Table64 situation.`);
    // ✅ Formula257: epsilon = opening area / void perimeter p.
    ventilation = 1450 * (openings / voidPerimeter) * wind * WIND_PROTECTION[input.windProtection] / bPrime;
  } else {
    const volume = magnitude(input.airVolume, `${context}.airVolume`, true);
    const changes = magnitude(input.airChangesPerHour, `${context}.airChangesPerHour`, false);
    ventilation = 0.33 * changes * volume / area; // ✅ Formula258, n in h⁻¹.
  }
  const ux = magnitude(aboveGroundTransmission + ventilation, `${context}.Ux`, false);
  const exterior = magnitude(ug + ux, `${context}.Ug + Ux`, true);
  // ✅ Formula255: algebraic series conductance avoids product overflow.
  const ue = magnitude(Math.min(uf, exterior) / (1 + Math.min(uf, exterior) / Math.max(uf, exterior)), `${context}.Ue`, true);
  return {
    groundUValue: wattsPerSquareMeterKelvin(ug),
    exteriorUValue: wattsPerSquareMeterKelvin(ux), unroundedUValue: wattsPerSquareMeterKelvin(ue),
    ...expressCalculatedOpaqueUValue(wattsPerSquareMeterKelvin(ue), context),
  };
}

/** Full-precision subcalculations, followed by §4.3.1.2's final two-significant-figure Ue. */
export function calculateUnheatedSubfloorTransmittance(
  input: UnheatedSubfloorInput,
  context = 'Unheated subfloor',
): UnheatedSubfloorTransmittance {
  declaration(input, context);
  const area = magnitude(input.area, `${context}.area`, true);
  const floorUValue = wattsPerSquareMeterKelvin(floorTransmission(input.floor, area, `${context}.floor`));
  return { floorUValue, ...calculateUnheatedVoidTransmittance(input, floorUValue, context) };
}

export type UnheatedSubfloorFloorParams = UnheatedSubfloorInput & { id: string; name: string; groupId: string };

/**
 * One whole-floor production input. ✅ Annexe IV §1.4: Ue includes void/ground
 * exchange, b=1, and intermediate floor junctions must not also enter HTH_pt.
 * A separately authored perimeter bridge is neither dropped nor inferred here.
 */
export function createUnheatedSubfloorFloor(params: UnheatedSubfloorFloorParams): Floor {
  const { uValue } = calculateUnheatedSubfloorTransmittance(params, `Unheated subfloor ${params.id}`);
  return {
    id: params.id, name: params.name, groupId: params.groupId,
    area: params.area, perimeter: params.floorPerimeter,
    type: 'UNHEATED_SPACE', bFactor: 1, uValue,
  };
}
