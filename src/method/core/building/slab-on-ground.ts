/**
 * ✅ Annexe IV §4.3.1.2.2.2.1, Formulas 242, 243 and 245–251.
 * Slab-on-ground equivalent Ue from explicitly authored geometry/construction.
 * REQ-038 / AMB-021. Other ground-contact configurations have separate methods.
 */
import type {
  Meters,
  SquareMeters,
  SquareMeterKelvinPerWatt,
  WattsPerMeterKelvin,
  WattsPerSquareMeterKelvin,
} from '../../utils/units.js';
import { wattsPerSquareMeterKelvin } from '../../utils/units.js';
import { opaqueSurfaceResistanceSum, roundOpaqueSurfaceResistance } from './opaque-surface-resistance.js';

/** Annexe IV §4.3.1.1.3: conventional films apply absent specific conditions. */
export type SlabSurfaceConditions =
  | {
      kind: 'CONVENTIONAL';
      /** Table 62: upward for integrated heating/cold stores; otherwise downward. */
      heatFlow: 'UPWARD' | 'DOWNWARD';
    }
  | {
      kind: 'SPECIFIC';
      interiorResistance: SquareMeterKelvinPerWatt;
      exteriorResistance: SquareMeterKelvinPerWatt;
    };

/** One source-defined whole-perimeter case; no combined or partial-width inference. */
export type SlabInsulation =
  | { kind: 'CONTINUOUS' }
  | {
      kind: 'PERIPHERAL_HORIZONTAL' | 'PERIPHERAL_VERTICAL';
      /** D: horizontal width or vertical depth, m. */
      extent: Meters;
      /** Rn: peripheral insulation (or foundation wall) resistance, m²·K/W. */
      resistance: SquareMeterKelvinPerWatt;
      /** dn: its physical thickness, m. */
      thickness: Meters;
    };

export interface SlabOnGroundInput {
  /** A: area of the physical slab, not a regulatory reference/group area. */
  area: SquareMeters;
  /** P: perimeter measured on the interior side of that slab. */
  perimeter: Meters;
  /** w: total WALL thickness, all layers included; not slab thickness or depth. */
  wallThickness: Meters;
  /** λs: authored unfrozen-soil conductivity; no implicit soil selection. */
  soilConductivity: WattsPerMeterKelvin;
  /**
   * Rf: effective floor resistance INCLUDING intermediate junction effects,
   * excluding surface films (§4.3.1.2.2.1.2/.5). These contributors must not
   * also be entered as separate thermal bridges (Annexe IV §1.4.1).
   * This is not an unqualified layer-resistance sum. Peripheral insulation Rn
   * must not also be counted here as continuous floor resistance.
   */
  effectiveFloorResistance: SquareMeterKelvinPerWatt;
  surfaceConditions: SlabSurfaceConditions;
  insulation: SlabInsulation;
}

function requireMagnitude(value: unknown, name: string, positive: boolean): number {
  if (typeof value !== 'number' || !Number.isFinite(value) ||
      (positive ? value <= 0 : value < 0)) {
    throw new Error(`${name} must be explicit, finite and ${positive ? 'positive' : 'non-negative'}; received ${String(value)}.`);
  }
  return value;
}

function requireObject(value: unknown, name: string): void {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`${name} requires an explicit source declaration.`);
  }
}

function surfaceResistance(input: SlabSurfaceConditions, context: string): number {
  requireObject(input, `${context}.surfaceConditions`);
  if (input.kind === 'CONVENTIONAL') {
    if (input.heatFlow !== 'UPWARD' && input.heatFlow !== 'DOWNWARD') {
      throw new Error(`${context}.surfaceConditions.heatFlow must be UPWARD or DOWNWARD (Table 62).`);
    }
    return opaqueSurfaceResistanceSum(input.heatFlow, 'GROUND', context);
  }
  if (input.kind === 'SPECIFIC') {
    return roundOpaqueSurfaceResistance(input.interiorResistance, `${context}.Rsi`) +
      roundOpaqueSurfaceResistance(input.exteriorResistance, `${context}.Rse`);
  }
  throw new Error(`${context}.surfaceConditions.kind must be CONVENTIONAL or SPECIFIC.`);
}

/**
 * Calculate the intermediate equivalent Ue at full precision. The factory
 * expresses the final component input with the §4.3.1.2 precision rule. No declared-output ratio, assumed edge correction or clipping is used.
 * The caller owns source attribution of all inputs and the Rf bridge exclusion.
 */
export function calculateSlabOnGroundUValue(
  input: SlabOnGroundInput,
  context = 'Slab-on-ground'
): WattsPerSquareMeterKelvin {
  requireObject(input, context);
  const area = requireMagnitude(input.area, `${context}.area A (m²)`, true);
  const perimeter = requireMagnitude(input.perimeter, `${context}.perimeter P (m)`, true);
  const wallThickness = requireMagnitude(input.wallThickness, `${context}.wallThickness w (m)`, false);
  const soil = requireMagnitude(input.soilConductivity, `${context}.soilConductivity λs (W/(m·K))`, true);
  // ✅ §4.3.1.2.2.1.5 defines Rf by a subtraction (1/Uf − 2Rsi).
  // Unlike a bare layer sum, authored effective Rf may be negative.
  const resistance = input.effectiveFloorResistance;
  if (typeof resistance !== 'number' || !Number.isFinite(resistance)) {
    throw new Error(`${context}.effectiveFloorResistance Rf (m²·K/W) must be explicit and finite; received ${String(resistance)}.`);
  }
  const films = surfaceResistance(input.surfaceConditions, context);
  // ✅ Formulas 242–243: B′ = A / (P/2); dt = w + λs (Rsi + Rf + Rse).
  const bPrime = requireMagnitude(2 * area / perimeter, `${context}.B′ (Formula 242)`, true);
  const dt = requireMagnitude(wallThickness + soil * (resistance + films), `${context}.dt (Formula 243)`, true);
  // ✅ Formula 248's 0.457 is the printed characteristic-dimension coefficient.
  const uc = requireMagnitude(dt < bPrime
    ? 2 * soil / (Math.PI * bPrime + dt) * Math.log1p(Math.PI * bPrime / dt)
    : soil / (0.457 * bPrime + dt), `${context}.Uc (Formulas 247–248)`, true);

  requireObject(input.insulation, `${context}.insulation`);
  let ue: number;
  switch (input.insulation.kind) {
    case 'CONTINUOUS':
      ue = uc; // ✅ Formula 245.
      break;
    case 'PERIPHERAL_HORIZONTAL':
    case 'PERIPHERAL_VERTICAL': {
      const extent = requireMagnitude(input.insulation.extent, `${context}.insulation.extent D (m)`, false);
      const rn = requireMagnitude(input.insulation.resistance, `${context}.insulation.resistance Rn (m²·K/W)`, false);
      const dn = requireMagnitude(input.insulation.thickness, `${context}.insulation.thickness dn (m)`, false);
      // ✅ Formula 251 defines a SIGNED difference, including foundation walls.
      const dPrime = soil * rn - dn;
      const combinedThickness = requireMagnitude(dt + dPrime, `${context}.dt + d′ (Formulas 249–251)`, true);
      const reach = input.insulation.kind === 'PERIPHERAL_HORIZONTAL' ? extent : 2 * extent;
      // ✅ Formulas 249/250 and 246. Keep the signed correction exactly once.
      const deltaPsi = -soil / Math.PI * (Math.log1p(reach / dt) - Math.log1p(reach / combinedThickness));
      ue = uc + 2 * deltaPsi / bPrime;
      break;
    }
    default:
      throw new Error(`${context}.insulation.kind must be CONTINUOUS, PERIPHERAL_HORIZONTAL or PERIPHERAL_VERTICAL.`);
  }
  return wattsPerSquareMeterKelvin(requireMagnitude(ue, `${context}.Ue (W/(m²·K))`, true));
}
