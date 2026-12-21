import { meters, type Meters, type WattsPerMeterKelvin } from '../../utils/units.js';

/**
 * REQ-032: Annexe IV §5.2.4, buried walls/bridges, Formula277.
 * These inputs describe solar coupling through soil for the SAME portion
 * already represented by the owning bridge. They do not derive its thermal
 * psi, length, receiving surface, group ownership or static Ratio_psi role.
 */
export type ThroughSoilSolarInput =
  | {
      kind: 'CALCULATED';
      /** Absorptivity of the receiving SOIL, not the buried wall. */
      soilAbsorptivity: number;
      /**
       * psi_l,sol-C, established upstream under Th-U including soil thickness.
       * Neither an opaque Ue nor the bridge's ordinary psi supplies this input.
       */
      soilCoupledPsiC: WattsPerMeterKelvin;
    }
  | {
      kind: 'NEGLECTED';
      /**
       * Signed dh_sol/pl: external ground plane minus the bottom of vertical
       * insulation. Neglect is permitted only when explicitly negative.
       */
      groundToInsulationBaseHeight: Meters;
    };

/** @source ✅ Annexe IV §5.2.4, Formula277: conventional Rse-C = 0.04 m².K/W. */
const SOIL_SOLAR_EXTERNAL_RESISTANCE = 0.04;

function finite(value: number, label: string, context: string): void {
  if (!Number.isFinite(value)) {
    throw new Error(`${context}: ${label} must be explicit and finite; received ${String(value)}.`);
  }
}

/** Formula277 C factor, in metres; Th-B Eq.301 does not require an E factor. */
export function calculateThroughSoilSolarFactor(input: ThroughSoilSolarInput, context: string): Meters {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    throw new Error(`${context}: through-soil solar requires an explicit CALCULATED or NEGLECTED declaration.`);
  }
  if (input.kind === 'NEGLECTED') {
    if ('soilAbsorptivity' in input || 'soilCoupledPsiC' in input) {
      throw new Error(`${context}: NEGLECTED through-soil solar cannot also carry calculated-factor operands.`);
    }
    finite(input.groundToInsulationBaseHeight, 'dh_sol/pl', context);
    if (input.groundToInsulationBaseHeight >= 0) {
      throw new Error(`${context}: through-soil solar neglect requires dh_sol/pl < 0; zero or positive height is insufficient.`);
    }
    return meters(0); // ✅ §5.2.4's explicit optional negative-dh shortwave neglect.
  }
  if (input.kind !== 'CALCULATED' || 'groundToInsulationBaseHeight' in input) {
    throw new Error(`${context}: declare either CALCULATED soil operands or NEGLECTED negative dh_sol/pl.`);
  }
  finite(input.soilAbsorptivity, 'soil absorptivity', context);
  if (input.soilAbsorptivity < 0 || input.soilAbsorptivity > 1) {
    throw new Error(`${context}: soil absorptivity must be within [0,1].`);
  }
  // No independent sign domain is printed for this Th-U residual coefficient.
  // Do not copy Table50's bound on the separately authored thermal psi to it.
  finite(input.soilCoupledPsiC, 'soil-coupled psi-C', context);
  const sfC = input.soilAbsorptivity * input.soilCoupledPsiC * SOIL_SOLAR_EXTERNAL_RESISTANCE;
  // ✅ Annexe III Table50: the receiving Sf-c domain remains [0,1] metres.
  if (!Number.isFinite(sfC) || sfC < 0 || sfC > 1) {
    throw new Error(`${context}: Formula277 Sf-c must be finite and within [0,1] metres; received ${sfC}.`);
  }
  return meters(sfC);
}
