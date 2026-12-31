/**
 * RC Network thermal model implementation for Th-BCE 2020
 * Implements the 3-node model (θi, θs, θmq) for Bbio calculations
 *
 * REQ-006: Thermal Model Requirements by Calculation Mode
 * - Th-B and Th-C modes use this simplified 3-node model
 * - Only daily inertia (Cmq) is considered
 * - Sequential (Cms) and annual (Cma) inertias are NOT used
 *
 * Source: Annexe III §5.9.3.5.
 */

import {
  TemperatureState,
  HeatFluxes,
  HeatTransferCoefficients,
  RCNetworkSolver,
} from '../types.js';
import { CONVENTIONAL_VALUES } from '../../utils/constants.js';
import {
  HCI_INTERIOR_CONVECTIVE,
  HRS_SURFACE_RADIATIVE,
  calculatePtrm,
  getPtop,
} from './thermal-coefficients.js';
import {
  Area,
  ThermalCapacityPerArea,
  ThermalCapacity,
  Temperature,
  Celsius,
  Seconds,
  getRawValue,
  thermalCapacityPerAreaToTotalCapacity,
  kilojoulesPerKelvinSquareMeter,
  squareMeters,
  isValidTemperature as isValidTemperatureValue,
  celsius,
  hours,
} from '../../utils/units.js';
import {
  checkNodeTemperatures,
  checkTransport,
} from '../../validation/invariants/invariant-checker.js';
import { InterfaceValidator } from '../../validation/interface-validator.js';

export type { HeatTransferCoefficients, HeatFluxes, TemperatureState } from '../types.js';

/**
 * Cas 1 node temperatures averaged over one timestep.
 *
 * This is deliberately not a TemperatureState: it has no timestamp and must
 * never be propagated as theta_mq(h) into the next Eq. 365 resolution.
 */
export interface MeanTemperatures {
  θi: Temperature;
  θs: Temperature;
  θmq: Temperature;
}

/** Both temperature evaluations required by Annex III section 5.21.3.14. */
export interface RCNetworkStepResult {
  /** Cas 2 temperatures at the end of the timestep; this is the propagatable state. */
  finalState: TemperatureState;
  /** Cas 1 temperatures averaged over the timestep; used for balances and control. */
  meanTemperatures: MeanTemperatures;
}

/** What every trial of one hour shares: where the group starts, its conductances and the outdoor temperature, with what follows from them. */
interface CheckedHour {
  readonly previousState: TemperatureState;
  readonly coefficients: HeatTransferCoefficients;
  readonly externalTemp: number;
  readonly deltaTime: number;
  /** Cmq/dt, W/K. */
  readonly capacityRate: number;
  readonly opaqueSourceMultiplier: number;
  readonly matrix: number[][];
}

export class RCNetwork3Node implements RCNetworkSolver {
  /**
   * Daily mass thermal capacity
   * @source ✅ Annexe III, Section 5.9.3.5 - Only Cmq used in Th-B mode
   * @units J/K
   */
  private readonly Cmq: ThermalCapacity; // Daily mass thermal capacity (J/K) - REQ-006

  /** The behavior line solves an hour with several powers. What does not depend on the power is checked with the first. */
  private checkedHour: CheckedHour | undefined;

  constructor(
    area: Area, // Floor area (m²)
    Cmq_surf: ThermalCapacityPerArea // Thermal capacity per m² (kJ/(K·m²))
  ) {
    // Validate inputs
    const areaValue = getRawValue(area);
    const cmqSurfValue = getRawValue(Cmq_surf);

    if (!Number.isFinite(areaValue) || areaValue <= 0) {
      throw new Error(`Invalid area: ${areaValue}`);
    }
    // Table52's exact declared zero uses the same centered hourly equation.
    if (!Number.isFinite(cmqSurfValue) || cmqSurfValue < 0) {
      throw new Error(`Invalid Cmq_surf: ${cmqSurfValue}`);
    }

    // Convert thermal capacity per area to total thermal capacity
    this.Cmq = thermalCapacityPerAreaToTotalCapacity(Cmq_surf, area);

    const cmqValue = getRawValue(this.Cmq);
    if (!Number.isFinite(cmqValue) || cmqValue < 0 ||
        (cmqSurfValue > 0 && cmqValue === 0)) {
      throw new Error(`Invalid calculated Cmq: ${cmqValue}`);
    }
  }

  /**
   * Perform one timestep of the RC network calculation
   * Uses the centered Eq. 365 formulation
   */
  step(
    previousState: TemperatureState,
    fluxes: HeatFluxes,
    coefficients: HeatTransferCoefficients,
    externalTemp: number,
    deltaTime: number
  ): TemperatureState {
    return this.stepDetailed(previousState, fluxes, coefficients, externalTemp, deltaTime)
      .finalState;
  }

  /**
   * Resolve one timestep with the exact centered scheme printed in Eq. 365.
   *
   * The mass balance is evaluated at theta_mq,moy =
   * (theta_mq(h-1) + theta_mq,fin(h)) / 2. Air and surface temperatures are
   * algebraic, so the same solve yields their Cas 1 mean values; Eq. 367-368
   * are then evaluated once more at theta_mq,fin for Cas 2.
   *
   * @source ✅ Annex III §5.21.3.11 Eq. 365-366, §5.21.3.12 Eq. 367-368,
   *   and §5.21.3.14
   */
  stepDetailed(
    previousState: TemperatureState,
    fluxes: HeatFluxes,
    coefficients: HeatTransferCoefficients,
    externalTemp: number,
    deltaTime: number
  ): RCNetworkStepResult {
    const { matrix, capacityRate, opaqueSourceMultiplier } = this.hourOf(previousState, fluxes, coefficients, celsius(externalTemp), deltaTime);

    const { θmq: θmq_prev } = previousState;
    const { Hgmqs, Hgem, Hges } = coefficients;
    const φi = getRawValue(fluxes.φi);
    const φs = getRawValue(fluxes.φs);
    const φmq = getRawValue(fluxes.φmq);
    const φsl = getRawValue(fluxes.φsl);
    const φsh = getRawValue(fluxes.φsh);

    // Eq. 365 centered resolution. The unknown vector is
    // [theta_i,moy, theta_s,moy, theta_mq,fin]. Eliminating the first two
    // rows gives the printed scalar equation:
    //   (D + 0.5 K) m_fin = (D - 0.5 K) m_prev + F,
    // with D=Cmq/dt and K=U3+Hgem. Keeping the coupled matrix form avoids
    // division by Hgei, which vanishes for an isolated network.

    // Solve in exterior-temperature-relative coordinates. This is an exact
    // change of variables (theta = theta_e + delta), not a modified thermal
    // equation. It prevents large Hgem*theta_e terms from cancelling after
    // Eq. 339 produces a valid coefficient close to its singular boundary.
    // At declared zero exchange, the isolated mass uses its actual predecessor
    // as origin. Its source-defined RHS is zero, so D*(m_prev-theta_e) cannot
    // lose the retained state when positive D is subnormal. Both cases use the same matrix.
    const zeroExchangeArea = coefficients.zeroExchangeArea !== undefined;
    const previousMassDelta = zeroExchangeArea ? 0 : θmq_prev - externalTemp;
    const b1 = φi;
    const b2 = φs + φsl + 0.5 * Hgmqs * previousMassDelta;
    const b3 =
      φmq + φsh * opaqueSourceMultiplier + (capacityRate - 0.5 * (Hgmqs + Hgem)) * previousMassDelta;

    const [θiDeltaMoy, θsDeltaMoy, θmqDeltaFin] = this.solveLinearSystem3x3(
      matrix,
      [b1, b2, b3],
      'RC network Eq. 365'
    );
    const θiMoy = externalTemp + θiDeltaMoy;
    const θsMoy = externalTemp + θsDeltaMoy;
    const θmqFin = (zeroExchangeArea ? θmq_prev : externalTemp) + θmqDeltaFin;
    const θmqMoy = (θmq_prev + θmqFin) / 2;

    // Cas 2: Eq. 367-368 evaluated at the endpoint mass temperature.
    const { θi: θiFin, θs: θsFin } = this.solveAirSurfaceAtMass(
      θmqFin,
      fluxes,
      coefficients,
      celsius(externalTemp)
    );

    // Check both evaluations. The endpoint is propagated, while the means
    // feed hourly balances and control; neither may leave the physical bounds.
    const finalState = {
      θi: celsius(θiFin),
      θs: celsius(θsFin),
      θmq: celsius(θmqFin),
      timestamp: hours(previousState.timestamp + deltaTime / 3600),
    };
    const meanTemperatures = {
      θi: celsius(θiMoy),
      θs: celsius(θsMoy),
      θmq: celsius(θmqMoy),
    };

    // Cas 1 conductance flows use the means. Eq. 344–345 φsh is the signed
    // opaque envelope forcing (solar and sky). Only the annual solver knows
    // the equipment powers and can attach heating or cooling advisories.
    checkNodeTemperatures(θiMoy, θsMoy, θmqMoy, externalTemp);
    checkTransport(
      coefficients.Hgei * (θiMoy - externalTemp),
      Hges * (θsMoy - externalTemp) + Hgem * (θmqMoy - externalTemp)
    );

    return { finalState, meanTemperatures };
  }

  /**
   * Typed version of step method using type-safe units
   */
  stepTyped(
    previousState: TemperatureState,
    fluxes: HeatFluxes,
    coefficients: HeatTransferCoefficients,
    externalTemp: Temperature,
    deltaTime: Seconds
  ): TemperatureState {
    // Convert typed inputs to raw values and call original step
    return this.step(
      previousState,
      fluxes,
      coefficients,
      getRawValue(externalTemp),
      getRawValue(deltaTime)
    );
  }

  /** Typed detailed Eq. 365 resolution returning both Cas 1 and Cas 2. */
  stepDetailedTyped(
    previousState: TemperatureState,
    fluxes: HeatFluxes,
    coefficients: HeatTransferCoefficients,
    externalTemp: Temperature,
    deltaTime: Seconds
  ): RCNetworkStepResult {
    return this.stepDetailed(
      previousState,
      fluxes,
      coefficients,
      getRawValue(externalTemp),
      getRawValue(deltaTime)
    );
  }

  /**
   * REQ-015: Cas 1 response to node-power increments with the same centered
   * operator as stepDetailed. Common state and forcing cancel before solving.
   * These are temperature differences, not absolute states or successors.
   * @source ✅ Annexe III §5.21.3.11 Eqs365–366, §5.21.3.14, §8.1.3.4 Eqs804–806
   */
  calculateMeanTemperatureResponse(
    powers: Pick<HeatFluxes, 'φi' | 'φs' | 'φmq'>,
    coefficients: HeatTransferCoefficients,
    deltaTime: Seconds
  ): { air: number; surface: number } {
    const matrix = this.responseMatrix(coefficients, getRawValue(deltaTime));
    this.validateZeroExchangeAreaMassPower(coefficients, getRawValue(powers.φmq), 'RC network Eq. 365 response');
    const [air, surface] = this.solveLinearSystem3x3(
      matrix,
      [getRawValue(powers.φi), getRawValue(powers.φs), getRawValue(powers.φmq)],
      'RC network Eq. 365 response'
    );
    if (!Number.isFinite(air) || !Number.isFinite(surface)) {
      throw new Error(`RC network Eq. 365 response: non-finite mean increments air=${air}, surface=${surface}.`);
    }
    return { air, surface };
  }

  /** The matrix of the hour that `stepDetailed` has checked, or that of other conductances, checked here. */
  private responseMatrix(coefficients: HeatTransferCoefficients, deltaTimeS: number): number[][] {
    const checked = this.checkedHour;
    if (checked !== undefined && checked.coefficients === coefficients && checked.deltaTime === deltaTimeS) return checked.matrix;
    if (!Number.isFinite(deltaTimeS) || deltaTimeS <= 0) {
      throw new Error(`RC network Eq. 365 response: invalid deltaTime ${deltaTimeS}.`);
    }
    const coefKeys = ['Hgis', 'Hgmqs', 'Hgei', 'Hgem', 'Hges'] as const;
    for (const key of coefKeys) {
      const value = coefficients[key];
      if (!Number.isFinite(value) ||
          ((key === 'Hgis' || key === 'Hgmqs' || key === 'Hgei') && value < 0)) {
        throw new Error(`RC network Eq. 365 response: invalid coefficient ${key}=${value}.`);
      }
    }
    const capacity = getRawValue(this.Cmq);
    const capacityRate = capacity / deltaTimeS;
    if (!Number.isFinite(capacityRate) || capacityRate < 0 || (capacity > 0 && capacityRate === 0)) {
      throw new Error(`RC network Eq. 365 response: invalid capacity rate ${capacityRate} W/K for Cmq=${capacity} J/K.`);
    }
    if (capacity === 0 && (coefficients.Hgis <= 0 || coefficients.Hgmqs <= 0)) {
      throw new Error('Zero daily capacity requires positive Hgis and Hgmqs; zero exchange area remains unsupported.');
    }
    this.validateMassCoupling(coefficients, 'RC network Eq. 365 response');
    return this.centeredEquation365Matrix(coefficients, capacityRate);
  }

  /** Same unknowns and arithmetic as Eq365: [air_mean, surface_mean, mass_final]. */
  private centeredEquation365Matrix(
    coefficients: HeatTransferCoefficients,
    capacityRate: number
  ): number[][] {
    const { Hgis, Hgmqs, Hgei, Hgem, Hges } = coefficients;
    return [
      [Hgis + Hgei, -Hgis, 0],
      [-Hgis, Hgis + Hges + Hgmqs, -0.5 * Hgmqs],
      [0, -Hgmqs, capacityRate + 0.5 * (Hgmqs + Hgem)],
    ];
  }

  /**
   * Solve the algebraic air and surface temperatures for a GIVEN mass temperature.
   *
   * REQ-015: The behavior-matrix cases of Annex III §5.21.3.14 require the group
   * temperatures evaluated at the timestep-average mass temperature θmq,moy
   * (Cas 1) and at the end-of-timestep mass temperature θmq,fin (Cas 2). The
   * air and surface nodes carry no capacitance in the 3-node model, so given
   * θmq they follow algebraically from rows 1–2 of the hourly system — this is
   * exactly Eq. 367–368 (@source ✅ Annex III §5.21.3.12) after eliminating U1.
   *
   * Uses the same equivalent external temperature convention as step()
   * (θes = θe + φsl/Hges) so matrix evaluation and hourly resolution describe
   * the same physics.
   */
  solveAirSurfaceAtMass(
    massTemp: number, // θmq in °C
    fluxes: HeatFluxes,
    coefficients: HeatTransferCoefficients,
    externalTemp: Temperature
  ): { θi: number; θs: number } {
    const φi = getRawValue(fluxes.φi);
    const φs = getRawValue(fluxes.φs);
    const φsl = getRawValue(fluxes.φsl);

    const Hgis = getRawValue(coefficients.Hgis);
    const Hgmqs = getRawValue(coefficients.Hgmqs);
    const Hgei = getRawValue(coefficients.Hgei);
    const Hges = getRawValue(coefficients.Hges);
    const θe = getRawValue(externalTemp);

    // Rows 1–2 of the hourly system with θmq known (Eq. 367–368), solved in
    // exterior-temperature-relative coordinates to avoid subtracting large
    // absolute-temperature terms:
    //   (Hgis + Hgei)·θi − Hgis·θs                = φi + Hgei·θe
    //   −Hgis·θi + (Hgis + Hges + Hgmqs)·θs       = φs + Hges·θes + Hgmqs·θmq
    const a11 = Hgis + Hgei;
    const a12 = -Hgis;
    const a21 = -Hgis;
    const a22 = Hgis + Hges + Hgmqs;
    const b1 = φi;
    const b2 = φs + φsl + Hgmqs * (massTemp - θe);

    const det = a11 * a22 - a12 * a21;
    if (!isFinite(det) || Math.abs(det) < 1e-10) {
      throw new Error(
        `Singular 2x2 system in solveAirSurfaceAtMass: det=${det} ` +
          `(Hgis=${Hgis}, Hgei=${Hgei}, Hges=${Hges}, Hgmqs=${Hgmqs})`
      );
    }

    const θi = θe + (b1 * a22 - a12 * b2) / det;
    const θs = θe + (a11 * b2 - a21 * b1) / det;

    if (!isFinite(θi) || !isFinite(θs)) {
      throw new Error(
        `Non-finite temperature in solveAirSurfaceAtMass: θi=${θi}, θs=${θs} ` +
          `(θmq=${massTemp}, θe=${θe}, φi=${φi}, φs=${φs})`
      );
    }

    return { θi, θs };
  }

  /**
   * Calculate mean radiant temperature
   * AMB-004: Reconstruct θrm from the fictive θs node using printed Eqs. 369–370
   */
  calculateMeanRadiantTemperature(θs: number, θi: number): number {
    // Use the centralized printed reconstruction coefficient.
    const ptrm = calculatePtrm(HCI_INTERIOR_CONVECTIVE, HRS_SURFACE_RADIATIVE);

    // AMB-004: Apply Eqs. 369–370; θs is not a physical surface temperature
    // θrm = ptrm × θs + (1 - ptrm) × θi
    // Invert the mixing already present in the fictive resolution temperature.
    return ptrm * θs + (1 - ptrm) * θi;
  }

  /**
   * Solve for steady-state temperatures (dT/dt = 0)
   * A separate equilibrium diagnostic. The behavior line uses the centered hourly solver.
   * @returns Steady-state temperature state
   */
  steadyState(
    fluxes: HeatFluxes,
    coefficients: HeatTransferCoefficients,
    externalTemp: Temperature
  ): TemperatureState {
    // Extract values
    const φi = getRawValue(fluxes.φi);
    const φs = getRawValue(fluxes.φs);
    const φmq = getRawValue(fluxes.φmq);
    const φsl = getRawValue(fluxes.φsl);
    const φsh = getRawValue(fluxes.φsh);

    // Validate interfaces to catch missing properties early
    InterfaceValidator.validateHeatFluxes(fluxes, 'RCNetwork3Node.steadyState');
    InterfaceValidator.validateHeatTransferCoefficients(coefficients, 'RCNetwork3Node.steadyState');
    if (coefficients.zeroExchangeArea !== undefined) {
      throw new Error('Singular steady-state solution: declared zero exchange area leaves an isolated mass with no unique equilibrium.');
    }

    const Hgis = getRawValue(coefficients.Hgis);
    const Hgmqs = getRawValue(coefficients.Hgmqs);
    const Hgei = getRawValue(coefficients.Hgei);
    const Hgem = getRawValue(coefficients.Hgem);
    const Hges = getRawValue(coefficients.Hges);

    const θe = getRawValue(externalTemp);

    // Apply linearization as described in Annexe II
    const θes = θe;
    const θem = θe;

    // Build system matrix for steady state (no Cmq/dt term)
    // [A]{T} = {B}
    const a11 = Hgis + Hgei;
    const a12 = -Hgis;
    const a13 = 0;

    const a21 = -Hgis;
    const a22 = Hgis + Hgmqs + Hges;
    const a23 = -Hgmqs;

    const a31 = 0;
    const a32 = -Hgmqs;
    const a33 = Hgmqs + Hgem; // No Cmq/dt term for steady state

    // Build RHS vector
    const b1 = φi + Hgei * θe;
    const b2 = φs + φsl + Hges * θes;
    const opaqueSourceMultiplier = InterfaceValidator.opaqueSourceMultiplier(coefficients, 'RC network steady Eq. 344');
    const b3 = φmq + φsh * opaqueSourceMultiplier + Hgem * θem;

    // Solve 3x3 system using Cramer's rule
    const det = this.determinant3x3(a11, a12, a13, a21, a22, a23, a31, a32, a33);

    if (Math.abs(det) < 1e-10) {
      throw new Error(`Singular matrix in steady-state solution: determinant ${det} is too small.`);
    }

    const θi = this.determinant3x3(b1, a12, a13, b2, a22, a23, b3, a32, a33) / det;
    const θs = this.determinant3x3(a11, b1, a13, a21, b2, a23, a31, b3, a33) / det;
    const θmq = this.determinant3x3(a11, a12, b1, a21, a22, b2, a31, a32, b3) / det;

    return {
      θi: celsius(θi),
      θs: celsius(θs),
      θmq: celsius(θmq),
      timestamp: hours(0), // Steady state has no specific timestamp
    };
  }

  /**
   * Check that steady-state energy input equals output within tolerance.
   * @returns Validation result with balance details
   */
  validateSteadyStateEnergyBalance(
    state: TemperatureState,
    fluxes: HeatFluxes,
    coefficients: HeatTransferCoefficients,
    externalTemp: Temperature
  ): { isValid: boolean; imbalance: number; details: string } {
    // Extract temperatures
    const θi = getRawValue(state.θi);
    const θs = getRawValue(state.θs);
    const θmq = getRawValue(state.θmq);
    const θe = getRawValue(externalTemp);

    // Extract heat fluxes (inputs)
    const φi = getRawValue(fluxes.φi);
    const φs = getRawValue(fluxes.φs);
    const φmq = getRawValue(fluxes.φmq);
    const φsl = getRawValue(fluxes.φsl);
    const φsh = getRawValue(fluxes.φsh);

    // Extract heat transfer coefficients
    const Hgei = getRawValue(coefficients.Hgei);
    const Hges = getRawValue(coefficients.Hges);
    const Hgem = getRawValue(coefficients.Hgem);

    this.validateZeroExchangeAreaForcing(coefficients, φmq, 'RCNetwork3Node.validateSteadyStateEnergyBalance');
    const opaqueSourceMultiplier = InterfaceValidator.opaqueSourceMultiplier(coefficients, 'RC network energy Eq. 344');

    // Calculate total input power
    const totalInput = φi + φs + φmq + φsl +
      φsh * opaqueSourceMultiplier;

    // Calculate total output power (heat losses to environment)
    const lossFromAir = Hgei * (θi - θe);
    const lossFromSurface = Hges * (θs - θe);
    const lossFromMass = Hgem * (θmq - θe);
    const totalOutput = lossFromAir + lossFromSurface + lossFromMass;

    // Calculate imbalance
    const imbalance = totalInput - totalOutput;

    // Tolerance: 0.1W or 0.01% of total flow, whichever is larger
    const tolerance = Math.max(0.1, Math.abs(totalInput) * 0.0001);
    const isValid = Math.abs(imbalance) <= tolerance;

    // Create detailed report
    const details = [
      'Steady-State Energy Balance:',
      '==========================',
      'Heat Inputs (W):',
      `  Internal gains (φi): ${φi.toFixed(1)}`,
      `  Surface gains (φs): ${φs.toFixed(1)}`,
      `  Mass gains (φmq): ${φmq.toFixed(1)}`,
      `  Light envelope (φsl): ${φsl.toFixed(1)}`,
      `  Opaque envelope (φsh): ${φsh.toFixed(1)}`,
      `  Total Input: ${totalInput.toFixed(1)}`,
      '',
      'Heat Losses (W):',
      `  Air to environment: ${lossFromAir.toFixed(1)}`,
      `  Surface to environment: ${lossFromSurface.toFixed(1)}`,
      `  Mass to environment: ${lossFromMass.toFixed(1)}`,
      `  Total Output: ${totalOutput.toFixed(1)}`,
      '',
      'Balance Check:',
      `  Imbalance: ${imbalance.toFixed(2)} W`,
      `  Tolerance: ${tolerance.toFixed(2)} W`,
      `  Valid: ${isValid ? 'YES' : 'NO'}`,
      `  Relative error: ${((Math.abs(imbalance) / Math.max(Math.abs(totalInput), 1)) * 100).toFixed(3)}%`,
    ].join('\n');

    return { isValid, imbalance, details };
  }

  /**
   * Calculate operative temperature
   * REQ-021: Equation 371 with ptop = 0.5
   * θop = ptop × θrm + (1 - ptop) × θi
   */
  calculateOperativeTemperature(θi: number, θrm: number): number {
    // REQ-021: Use centralized ptop coefficient
    const ptop = getPtop();
    // Note: θrm comes second in parameter list but is first in formula
    return ptop * θrm + (1 - ptop) * θi;
  }

  /**
   * Get the ptrm coefficient value
   * @returns The Eq. 370 reconstruction coefficient (AMB-004)
   */
  static getPtrmCoefficient(): number {
    return calculatePtrm();
  }

  /**
   * Get the ptop coefficient value
   * @returns The ptop coefficient value (always 0.5 per REQ-021)
   */
  static getPtopCoefficient(): number {
    return getPtop();
  }

  /**
   * Initialize temperature state
   * @param setpointTemp Required initial setpoint temperature (°C)
   */
  static initializeState(setpointTemp: number): TemperatureState {
    // Validate setpoint temperature
    if (typeof setpointTemp !== 'number' || !isFinite(setpointTemp)) {
      throw new Error(`Invalid setpoint temperature: ${setpointTemp}. Must be a finite number.`);
    }
    if (!isValidTemperatureValue(setpointTemp)) {
      throw new Error(`Setpoint temperature ${setpointTemp}°C out of valid range [-50, 100]`);
    }

    return {
      θi: celsius(setpointTemp),
      θs: celsius(setpointTemp),
      // AMB-034: Eq. 365 needs an initial endpoint θmq(h-1), which the
      // specification does not initialize. Eq. 353's 18°C is for θmq,24h.
      θmq: celsius(CONVENTIONAL_VALUES.initialMassTemp),
      timestamp: hours(0),
    };
  }

  /**
   * Initialize temperature state with typed temperature
   * @param setpointTemp Required initial setpoint temperature
   */
  static initializeStateTyped(setpointTemp: Temperature): TemperatureState {
    return RCNetwork3Node.initializeState(getRawValue(setpointTemp));
  }

  /**
   * Solve a 3x3 system with scaled partial pivoting and a backward-error
   * check. Unlike Cramer's rule, the singularity decision is relative to each
   * row's scale, which keeps valid Eq. 365 systems usable when Eq. 339 makes
   * one conductance much larger than the others.
   *
   * Runs three times per group-hour inside the behavior matrix plus once for
   * the resolution, so it works on flat row-major copies without closures or
   * spreads. Every floating-point operation, its operands and its order are
   * those of the plain nested-array formulation (sums seeded with 0, Math.max
   * over the same values), so results are bit-identical to it.
   */
  private solveLinearSystem3x3(
    sourceMatrix: readonly (readonly number[])[],
    sourceRhs: readonly number[],
    context: string
  ): [number, number, number] {
    const dimension = 3;
    if (
      sourceMatrix.length !== dimension ||
      sourceMatrix[0].length !== dimension ||
      sourceMatrix[1].length !== dimension ||
      sourceMatrix[2].length !== dimension ||
      sourceRhs.length !== dimension
    ) {
      throw new Error(`${context}: matrix and RHS must be finite, non-zero 3x3 inputs.`);
    }
    const [s0, s1, s2] = sourceMatrix;
    // Row-major working copy: matrix[row * 3 + column].
    const matrix = [s0[0], s0[1], s0[2], s1[0], s1[1], s1[2], s2[0], s2[1], s2[2]];
    const rhs = [sourceRhs[0], sourceRhs[1], sourceRhs[2]];
    const rowScales = [
      Math.max(Math.abs(s0[0]), Math.abs(s0[1]), Math.abs(s0[2])),
      Math.max(Math.abs(s1[0]), Math.abs(s1[1]), Math.abs(s1[2])),
      Math.max(Math.abs(s2[0]), Math.abs(s2[1]), Math.abs(s2[2])),
    ];

    let finite = true;
    for (let index = 0; index < 9; index++) {
      if (!Number.isFinite(matrix[index])) finite = false;
    }
    for (let row = 0; row < dimension; row++) {
      const scale = rowScales[row];
      if (!Number.isFinite(scale) || scale === 0 || !Number.isFinite(rhs[row])) finite = false;
    }
    if (!finite) {
      throw new Error(`${context}: matrix and RHS must be finite, non-zero 3x3 inputs.`);
    }

    for (let column = 0; column < dimension; column++) {
      let pivotRow = column;
      let pivotScore = -1;
      for (let row = column; row < dimension; row++) {
        const score = Math.abs(matrix[row * 3 + column]) / rowScales[row];
        if (score > pivotScore) {
          pivotScore = score;
          pivotRow = row;
        }
      }

      const pivotTolerance = 64 * Number.EPSILON * rowScales[pivotRow];
      if (Math.abs(matrix[pivotRow * 3 + column]) <= pivotTolerance) {
        throw new Error(
          `${context}: singular matrix at column ${column}; scaled pivot=${pivotScore}. ` +
            `matrix=${JSON.stringify(sourceMatrix)}, rhs=${JSON.stringify(sourceRhs)}`
        );
      }

      if (pivotRow !== column) {
        for (let inner = 0; inner < dimension; inner++) {
          const held = matrix[column * 3 + inner];
          matrix[column * 3 + inner] = matrix[pivotRow * 3 + inner];
          matrix[pivotRow * 3 + inner] = held;
        }
        const heldRhs = rhs[column];
        rhs[column] = rhs[pivotRow];
        rhs[pivotRow] = heldRhs;
        const heldScale = rowScales[column];
        rowScales[column] = rowScales[pivotRow];
        rowScales[pivotRow] = heldScale;
      }

      for (let row = column + 1; row < dimension; row++) {
        const multiplier = matrix[row * 3 + column] / matrix[column * 3 + column];
        matrix[row * 3 + column] = 0;
        for (let inner = column + 1; inner < dimension; inner++) {
          matrix[row * 3 + inner] -= multiplier * matrix[column * 3 + inner];
        }
        rhs[row] -= multiplier * rhs[column];
      }
    }

    const solution: [number, number, number] = [0, 0, 0];
    for (let row = dimension - 1; row >= 0; row--) {
      let remainder = rhs[row];
      for (let column = row + 1; column < dimension; column++) {
        remainder -= matrix[row * 3 + column] * solution[column];
      }
      solution[row] = remainder / matrix[row * 3 + row];
    }

    const [x0, x1, x2] = solution;
    const residualNorm = Math.max(
      Math.abs(0 + s0[0] * x0 + s0[1] * x1 + s0[2] * x2 - sourceRhs[0]),
      Math.abs(0 + s1[0] * x0 + s1[1] * x1 + s1[2] * x2 - sourceRhs[1]),
      Math.abs(0 + s2[0] * x0 + s2[1] * x1 + s2[2] * x2 - sourceRhs[2])
    );
    const matrixNorm = Math.max(
      0 + Math.abs(s0[0]) + Math.abs(s0[1]) + Math.abs(s0[2]),
      0 + Math.abs(s1[0]) + Math.abs(s1[1]) + Math.abs(s1[2]),
      0 + Math.abs(s2[0]) + Math.abs(s2[1]) + Math.abs(s2[2])
    );
    const solutionNorm = Math.max(Math.abs(x0), Math.abs(x1), Math.abs(x2));
    const rhsNorm = Math.max(Math.abs(sourceRhs[0]), Math.abs(sourceRhs[1]), Math.abs(sourceRhs[2]));
    const residualTolerance =
      256 * Number.EPSILON * Math.max(1, matrixNorm * solutionNorm + rhsNorm);
    if (!Number.isFinite(residualNorm) || !Number.isFinite(residualTolerance) || residualNorm > residualTolerance) {
      throw new Error(
        `${context}: unstable linear solve residual ${residualNorm} exceeds ` +
          `${residualTolerance}. matrix=${JSON.stringify(sourceMatrix)}, rhs=${JSON.stringify(sourceRhs)}`
      );
    }

    return solution as [number, number, number];
  }

  /**
   * Calculate 3x3 determinant
   */
  private determinant3x3(
    a11: number,
    a12: number,
    a13: number,
    a21: number,
    a22: number,
    a23: number,
    a31: number,
    a32: number,
    a33: number
  ): number {
    return (
      a11 * (a22 * a33 - a23 * a32) - a12 * (a21 * a33 - a23 * a31) + a13 * (a21 * a32 - a22 * a31)
    );
  }

  /**
   * Validate temperature is within reasonable bounds
   */
  private isValidTemperature(temp: Celsius): boolean {
    // Temperature is already in Celsius (branded type)
    const tempValue = getRawValue(temp);
    return Number.isFinite(tempValue) && isValidTemperatureValue(tempValue);
  }

  /** Check the inputs of a step. Another trial of the hour checked last has only its fluxes left to check. */
  private hourOf(
    previousState: TemperatureState,
    fluxes: HeatFluxes,
    coefficients: HeatTransferCoefficients,
    externalTemp: Celsius,
    deltaTime: number
  ): CheckedHour {
    const last = this.checkedHour;
    if (last !== undefined && last.previousState === previousState && last.coefficients === coefficients &&
        last.externalTemp === externalTemp && last.deltaTime === deltaTime) {
      this.validateFluxes(fluxes);
      this.validateZeroExchangeAreaMassPower(coefficients, getRawValue(fluxes.φmq), 'RC network Eq. 365');
      return last;
    }
    this.validateInputs(previousState, fluxes, coefficients, externalTemp, deltaTime);

    const opaqueSourceMultiplier = InterfaceValidator.opaqueSourceMultiplier(coefficients, 'RC network Eq. 344');
    const capacityRate = getRawValue(this.Cmq) / deltaTime;
    // Positive capacity lost in timestep division is not the declared-zero case.
    if (getRawValue(this.Cmq) > 0 && capacityRate === 0) {
      throw new Error(
        `RC network Eq. 365: positive Cmq=${getRawValue(this.Cmq)} J/K underflowed ` +
          `to zero Cmq/dt at deltaTime=${deltaTime} s; no zero capacity was declared.`
      );
    }
    return this.checkedHour = {
      previousState, coefficients, externalTemp, deltaTime, capacityRate, opaqueSourceMultiplier,
      matrix: this.centeredEquation365Matrix(coefficients, capacityRate),
    };
  }

  /**
   * Validate all inputs to step method
   */
  private validateInputs(
    previousState: TemperatureState,
    fluxes: HeatFluxes,
    coefficients: HeatTransferCoefficients,
    externalTemp: Celsius,
    deltaTime: number
  ): void {
    // Validate previous state
    if (
      !previousState ||
      !Number.isFinite(previousState.timestamp) ||
      !this.isValidTemperature(previousState.θi as Celsius) ||
      !this.isValidTemperature(previousState.θs as Celsius) ||
      !this.isValidTemperature(previousState.θmq as Celsius)
    ) {
      throw new Error(`Invalid previous state: ${JSON.stringify(previousState)}`);
    }

    this.validateFluxes(fluxes);

    // Validate heat transfer coefficients
    const coefKeys = ['Hgis', 'Hgmqs', 'Hgei', 'Hgem', 'Hges'] as const;
    for (const key of coefKeys) {
      const value = coefficients[key];
      if (!Number.isFinite(value) ||
          ((key === 'Hgis' || key === 'Hgmqs' || key === 'Hgei') && value < 0)) {
        throw new Error(`Invalid coefficient ${key}: ${value}`);
      }
    }

    // Zero daily capacity retains the positive internal-exchange domain.
    // Signed exterior coefficients satisfy the same matrix guards.
    if (getRawValue(this.Cmq) === 0 &&
        (coefficients.Hgis <= 0 || coefficients.Hgmqs <= 0)) {
      throw new Error('Zero daily capacity requires positive Hgis and Hgmqs; zero exchange area remains unsupported.');
    }
    this.validateZeroExchangeAreaForcing(coefficients, getRawValue(fluxes.φmq), 'RC network Eq. 365');

    // Validate external temperature
    if (!this.isValidTemperature(externalTemp)) {
      throw new Error(`Invalid external temperature: ${externalTemp}`);
    }

    // Validate time step
    if (!Number.isFinite(deltaTime) || deltaTime <= 0) {
      throw new Error(`Invalid deltaTime: ${deltaTime}`);
    }
  }

  private validateFluxes(fluxes: HeatFluxes): void {
    const fluxKeys = ['φi', 'φs', 'φmq', 'φsl', 'φsh'] as const;
    for (const key of fluxKeys) {
      const value = fluxes[key];
      if (!Number.isFinite(value)) {
        throw new Error(`Invalid flux ${key}: ${value}`);
      }
    }
  }

  /** The admitted zero-area source branch has stored capacity and exactly zero mass forcing. */
  private validateZeroExchangeAreaForcing(
    coefficients: HeatTransferCoefficients,
    massPower: number,
    context: string
  ): void {
    this.validateMassCoupling(coefficients, context);
    this.validateZeroExchangeAreaMassPower(coefficients, massPower, context);
  }

  private validateMassCoupling(coefficients: HeatTransferCoefficients, context: string): void {
    InterfaceValidator.validateZeroExchangeAreaCoefficients(coefficients, context);
    InterfaceValidator.validateEq339CouplingCoefficients(coefficients, context);
  }

  private validateZeroExchangeAreaMassPower(coefficients: HeatTransferCoefficients, massPower: number, context: string): void {
    if (coefficients.zeroExchangeArea !== undefined &&
        (getRawValue(this.Cmq) <= 0 || coefficients.Hgis <= 0 || massPower !== 0)) {
      throw new Error(
        `${context}: zero exchange area requires positive Cmq/Hgis and source-routed zero mass forcing; ` +
          `received Cmq=${getRawValue(this.Cmq)}, Hgis=${coefficients.Hgis}, mass power=${massPower}.`
      );
    }
  }

  /**
   * Static factory method to create RCNetwork3Node from raw values
   * @param areaValue Floor area in m²
   * @param cmqSurfValue Thermal capacity per m² in kJ/(K·m²)
   */
  static fromRawValues(areaValue: number, cmqSurfValue: number): RCNetwork3Node {
    return new RCNetwork3Node(
      squareMeters(areaValue),
      kilojoulesPerKelvinSquareMeter(cmqSurfValue)
    );
  }

  /**
   * Get the thermal capacity of the mass node
   * Used for energy balance validation with thermal mass storage
   * @returns Thermal capacity in J/K
   */
  getThermalCapacity(): ThermalCapacity {
    return this.Cmq; // J/K
  }
}
