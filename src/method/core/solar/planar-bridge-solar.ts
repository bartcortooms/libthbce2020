import { meters, wattsPerMeterKelvin, type Meters, type WattsPerMeterKelvin } from '../../utils/units.js';

/**
 * REQ-032: Annexe IV §5.2.4, planar-junction Formula274.
 * The author establishes the junction at this actual opaque plane. Integrated
 * bridges already included in the wall factor do not belong in this route.
 * This does not derive the owning bridge's ordinary transmission Psi, length,
 * radiation geometry, group association or static Ratio_psi contribution.
 */
export type PlanarBridgeSolarInput =
  | {
      kind: 'CALCULATED';
      /** Own-junction coefficient independently established in C conditions. */
      psiC: WattsPerMeterKelvin;
      /** Absorptivity of the opaque plane at this junction. */
      absorptivity: number;
    }
  | {
      /** Explicit optional neglect, eligible only at Psi-C <= 0.08 W/(m K). */
      kind: 'SMALL_JUNCTION_NEGLECTED';
      psiC: WattsPerMeterKelvin;
      absorptivity?: never;
    }
  | {
      /** Mandatory solar exclusion for the declared plane condition. */
      kind: 'VEGETATED_FACE' | 'VENTILATED_AIR_LAYER_FACE';
      psiC?: never;
      absorptivity?: never;
    };

/** @source ✅ Annexe IV §5.2.4, Formula274: Rse-C = 0.04 m².K/W. */
const PLANAR_SOLAR_EXTERNAL_RESISTANCE = 0.04;
/** @source ✅ Annexe IV §5.2.4: optional neglect if Psi_l-C <= 0.08 W/(m K). */
const SMALL_JUNCTION_SOLAR_LIMIT = wattsPerMeterKelvin(0.08);

function finite(value: number, name: string, context: string): void {
  if (!Number.isFinite(value)) {
    throw new Error(`${context}: ${name} must be explicit and finite; received ${String(value)}.`);
  }
}

/** Formula274 in metres, or an explicitly applicable source solar exclusion. */
export function calculatePlanarBridgeSolarFactor(input: PlanarBridgeSolarInput, context: string): Meters {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    throw new Error(`${context}: planar solar requires an explicit plane treatment declaration.`);
  }
  if (input.kind === 'VEGETATED_FACE' || input.kind === 'VENTILATED_AIR_LAYER_FACE') {
    if ('psiC' in input || 'absorptivity' in input) {
      throw new Error(`${context}: ${input.kind} cannot carry inactive calculated-factor operands.`);
    }
    return meters(0); // ✅ §5.2.4: factor is neglected for either declared plane condition.
  }
  if (input.kind === 'SMALL_JUNCTION_NEGLECTED') {
    if ('absorptivity' in input) {
      throw new Error(`${context}: SMALL_JUNCTION_NEGLECTED cannot carry inactive absorptivity.`);
    }
    finite(input.psiC, 'planar junction Psi-C', context);
    if (input.psiC > SMALL_JUNCTION_SOLAR_LIMIT) {
      throw new Error(`${context}: small-junction solar neglect requires Psi-C <= 0.08 W/(m K).`);
    }
    return meters(0); // ✅ §5.2.4: optional neglect explicitly selected at the inclusive limit.
  }
  if (input.kind !== 'CALCULATED') {
    throw new Error(`${context}: unsupported planar solar treatment ${String((input as { kind: unknown }).kind)}.`);
  }
  finite(input.absorptivity, 'planar absorptivity', context);
  if (input.absorptivity < 0 || input.absorptivity > 1) {
    throw new Error(`${context}: planar absorptivity must be within [0,1].`);
  }
  // No separate sign limit is inferred for this independently established residual.
  finite(input.psiC, 'planar junction Psi-C', context);
  const sfC = input.absorptivity * input.psiC * PLANAR_SOLAR_EXTERNAL_RESISTANCE;
  // ✅ Annexe III Table50: retain the receiving Sf-c domain, not a repaired value.
  if (!Number.isFinite(sfC) || sfC < 0 || sfC > 1) {
    throw new Error(`${context}: Formula274 Sf-c must be finite and within [0,1] metres; received ${sfC}.`);
  }
  return meters(sfC);
}
