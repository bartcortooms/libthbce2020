/**
 * Thermal behavior line — dynamic behavior-matrix characterization (REQ-015)
 *
 * computeDynamicBehaviorLine() characterizes the group line ("droite du
 * groupe") per Annex III §5.21.3.11-§5.21.3.12/§5.21.3.14: one-hour dynamic resolutions
 * from the current mass temperature, recomputed every timestep. Because the
 * hourly RC model is linear in injected power, this interpolation is an exact
 * back-solve to the setpoint (§8.1.3.5) — no Newton iteration.
 */

import {
  Celsius,
  Watts,
  WattsPerKelvin,
  watts,
  wattsPerKelvin,
  getRawValue,
  seconds,
} from '../../utils/units.js';
import type {
  TemperatureState,
  HeatFluxes,
  HeatTransferCoefficients,
} from '../types.js';
import { RCNetwork3Node } from './rc-network.js';
import { deriveSystemRadiativeSplit } from './system-radiative-split.js';

/**
 * Test power level for the behavior-matrix characterization (W/m²).
 * @source ✅ Annex III §5.21.3.14 — cases at 0 and 10 W/m²
 */
export const BEHAVIOR_LINE_TEST_POWER_W_PER_M2 = 10;

/**
 * Inputs for the dynamic behavior-matrix characterization.
 * All fields are REQUIRED — no silent defaults for regulatory parameters.
 */
export interface DynamicBehaviorLineInputs {
  /** One-hour RC solver parameterized with the group's area and Cmq (shared physics) */
  rcNetwork: RCNetwork3Node;
  /** Group state at the end of hour h−1; θmq(h−1) is the dynamic state of Eq. 365 */
  currentState: TemperatureState;
  /** Hour-h fluxes WITHOUT system power: φi, φs, φmq (and φsl/φsh), full flux set */
  baseFluxes: HeatFluxes;
  /** Hour-h heat transfer coefficients Hgis, Hgmqs, Hgei, Hgem, Hges (W/K) */
  coefficients: HeatTransferCoefficients;
  /** Hour-h external temperature */
  externalTemp: Celsius;
  /** Group useful area Agr (m²) — scales the 10 W/m² test power */
  area: number;
  /** Timestep in seconds (3600 for Th-BCE hourly resolution) */
  deltaTimeS: number;
  /** Convective share of emitted power Pem,conv — 0.5 ✅ Bbio conventional (§8.1.3.1.1) */
  Pem: number;
  /** Sensor air-temperature share Psd — 0.5 ✅ Bbio conventional (§8.1.3.1.1) */
  Psd: number;
}

export interface DynamicBehaviorLineResult {
  /** Intercept of the group line φ = a0 + a1·θsd, total W (Eq. 806 × Agr) */
  a0: Watts;
  /** Slope of the group line, total W/K (Eq. 806 × Agr) */
  a1: WattsPerKelvin;
  /** Free-evolution operative temperature θop,moy(0;0), °C, Eq. 371. */
  thetaOp0: number;
  /**
   * Free-evolution sensed temperature θsd_0(h) (moy), °C.
   * Per Eq. 801/802 this is the temperature the engagement decision compares
   * against the corrected setpoint — NOT the previous hour's achieved state.
   */
  thetaSd0: number;
  /** Sensed temperature at 10 W/m² emitted (blended per Eqs. 804–805), °C */
  thetaSd10: number;
  /** REQ-025 radiative split used for the (0;10) case — reuse for injection */
  frs: number;
  frm: number;
  /** AMB-040 share of φsys-rad lost through the bays; frs + frm + bayLossShare = 1 */
  bayLossShare: number;
}

/**
 * REQ-015: Dynamic behavior-matrix characterization of the group line.
 *
 * The three matrix cases (0;0), (10;0), (0;10) W/m² of Annex III §5.21.3.14
 * are each solved with the HOURLY DYNAMIC resolution of §5.21.3.11
 * (Eq. 365–368) STARTING FROM the group's current mass temperature θmq(h−1):
 * this is a one-hour evolution, not a steady-state asymptote. The per-case
 * timestep-average temperatures (θi,moy / θrm,moy — §5.21.3.14 Cas 1) are
 * blended per Eq. 804–805 into θsd_0(h) and θsd_10(h), and the group-line
 * coefficients follow from Eq. 806. Coefficients must be recomputed EVERY
 * timestep (§5.21.3.1: "La droite du groupe … calculés à chaque pas de temps").
 *
 * Because the hourly RC model is linear in injected power, the resulting
 * interpolation is an exact back-solve: injecting φ = a0 + a1·θic with the
 * SAME convective/radiative split reproduces θsd = θic exactly (§8.1.3.5
 * infinite-capacity emitter) — no iteration required.
 *
 * REQ-013: no artificial response floor is imposed. Finite positive
 * response/slope and finite intercept are required; the guarded RC solves
 * retain their own numerical and physical boundaries. Values are TOTALS (a0 in W,
 * a1 in W/K = density form × Agr, per Eqs. 803 and 806).
 *
 * @source ✅ Annex III §5.21.3.1 Etape 5, §5.21.3.11 Eq. 365–366,
 *   §5.21.3.12 Eq. 367–368,
 *   §5.21.3.14 (matrix cases, Eq. 372 split), §8.1.3.4 Eq. 803–806
 */
export function computeDynamicBehaviorLine(
  inputs: DynamicBehaviorLineInputs
): DynamicBehaviorLineResult {
  const { rcNetwork, currentState, baseFluxes, coefficients, externalTemp, area } = inputs;

  // Fail fast on missing/invalid required inputs (NO SILENT DEFAULTS)
  if (!rcNetwork) {
    throw new Error('computeDynamicBehaviorLine: rcNetwork is required (provides Cmq and Eq. 365 step)');
  }
  if (!currentState || !baseFluxes || !coefficients) {
    throw new Error(
      'computeDynamicBehaviorLine: currentState, baseFluxes and coefficients are all required'
    );
  }
  if (!Number.isFinite(area) || area <= 0) {
    throw new Error(`computeDynamicBehaviorLine: invalid area ${area} m² (must be > 0)`);
  }
  if (!Number.isFinite(inputs.deltaTimeS) || inputs.deltaTimeS <= 0) {
    throw new Error(`computeDynamicBehaviorLine: invalid deltaTimeS ${inputs.deltaTimeS}`);
  }
  if (!Number.isFinite(inputs.Pem) || inputs.Pem < 0 || inputs.Pem > 1) {
    throw new Error(`computeDynamicBehaviorLine: invalid Pem ${inputs.Pem} (must be in [0, 1])`);
  }
  if (!Number.isFinite(inputs.Psd) || inputs.Psd < 0 || inputs.Psd > 1) {
    throw new Error(`computeDynamicBehaviorLine: invalid Psd ${inputs.Psd} (must be in [0, 1])`);
  }

  // REQ-025 / Eq. 372: system radiative power splits frs (→ θs) / frm (→ θmq);
  // the AMB-040 bay-loss share leaves through the glazing and reaches no node.
  const { frs, frm, bayLossShare } = deriveSystemRadiativeSplit(coefficients);

  const testPowerTotal = BEHAVIOR_LINE_TEST_POWER_W_PER_M2 * area; // 10 W/m² × Agr ✅ §5.21.3.14
  if (!Number.isFinite(testPowerTotal) || testPowerTotal <= 0) {
    throw new Error(`computeDynamicBehaviorLine: invalid test power ${testPowerTotal} W for area=${area} m².`);
  }

  /**
   * Evaluate one matrix case: run the exact hourly Eq. 365 resolution from
   * θmq(h−1), then consume its Cas 1 mean temperatures directly.
   */
  const evaluateCase = (convPower: number, radPower: number) => {
    const caseFluxes: HeatFluxes = {
      φi: watts(getRawValue(baseFluxes.φi) + convPower),
      φs: watts(getRawValue(baseFluxes.φs) + radPower * frs),
      φmq: watts(getRawValue(baseFluxes.φmq) + radPower * frm),
      φsl: baseFluxes.φsl,
      φsh: baseFluxes.φsh,
    };

    // One-hour dynamic resolution (Eq. 365) from θmq(h−1). The detailed
    // result prevents a second, inconsistent mean reconstruction here.
    const { meanTemperatures } = rcNetwork.stepDetailedTyped(
      currentState,
      caseFluxes,
      coefficients,
      externalTemp,
      seconds(inputs.deltaTimeS)
    );

    const θi = getRawValue(meanTemperatures.θi);
    const θs = getRawValue(meanTemperatures.θs);

    // θrm per Eqs. 369–370 (AMB-004 fictive-node reconstruction), θsd per Eq. 805/801
    const thetaRm = rcNetwork.calculateMeanRadiantTemperature(θs, θi);
    const thetaSd = inputs.Psd * θi + (1 - inputs.Psd) * thetaRm;
    return { θi, thetaRm, thetaSd };
  };

  // The three cases of §5.21.3.14
  const case00 = evaluateCase(0, 0); //  evolution libre
  const case10 = evaluateCase(testPowerTotal, 0); //  puissance intégralement convective
  const case01 = evaluateCase(0, testPowerTotal); //  puissance intégralement radiative

  // REQ-021. Operative temperature uses the conventional ptop. The
  // emitter's sensor uses Psd, independently, for the demand calculation.
  const thetaOp0 = rcNetwork.calculateOperativeTemperature(case00.θi, case00.thetaRm);
  const thetaSd0 = case00.thetaSd;
  // Eq. 804: blend the convective and radiative cases with the emitter share Pem
  const thetaSd10 = inputs.Pem * case10.thetaSd + (1 - inputs.Pem) * case01.thetaSd;

  // Keep all three physical cases and their existing temperature guards.
  // Linearity permits Eq804's blended response to be solved directly with
  // their common operator, avoiding subtraction of absolute temperatures.
  const response = rcNetwork.calculateMeanTemperatureResponse(
    {
      φi: watts(testPowerTotal * inputs.Pem),
      φs: watts(testPowerTotal * (1 - inputs.Pem) * frs),
      φmq: watts(testPowerTotal * (1 - inputs.Pem) * frm),
    },
    coefficients,
    seconds(inputs.deltaTimeS)
  );
  const responseRm = rcNetwork.calculateMeanRadiantTemperature(response.surface, response.air);
  const deltaThetaSd = inputs.Psd * response.air + (1 - inputs.Psd) * responseRm;

  // AMB-010/AMB-015: Eq806 requires a finite, strictly positive response.
  // A small positive response alone does not establish a singularity.
  if (!Number.isFinite(deltaThetaSd) || deltaThetaSd <= 0) {
    throw new Error(
      `computeDynamicBehaviorLine: non-physical sensed-temperature response ` +
        `Δθsd=${deltaThetaSd} °C for ${testPowerTotal} W test power ` +
        `(θsd_0=${thetaSd0}, θsd_10=${thetaSd10}, area=${area} m²). ` +
        `Check heat-transfer coefficients and Cmq.`
    );
  }

  // Eq. 806 (scaled by Agr to express total power in W):
  //   a1(h) = 10·Agr / (θsd_10 − θsd_0)   [W/K]
  //   a0(h) = −a1(h) · θsd_0              [W]
  const a1Total = testPowerTotal / deltaThetaSd;
  const a0Total = -a1Total * thetaSd0;
  if (!Number.isFinite(a1Total) || a1Total <= 0 || !Number.isFinite(a0Total)) {
    throw new Error(
      `computeDynamicBehaviorLine: non-finite coefficients or non-positive slope ` +
        `(a1=${a1Total} W/K, a0=${a0Total} W, Δθsd=${deltaThetaSd} °C).`
    );
  }

  return {
    a0: watts(a0Total),
    a1: wattsPerKelvin(a1Total),
    thetaOp0,
    thetaSd0,
    thetaSd10,
    frs,
    frm,
    bayLossShare,
  };
}
