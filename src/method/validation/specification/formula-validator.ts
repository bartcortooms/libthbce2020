/**
 * Specification formula validator for Th-BCE 2020
 *
 * This module validates calculations against exact specification formulas,
 * ensuring regulatory compliance at the formula level.
 */

import { Celsius, Kelvin, SquareMeters, Watts, kelvin, kelvinToCelsius } from '../../utils/units.js';
import { logger } from '../../utils/logger.js';

/**
 * Specification violation error
 */
export class SpecificationViolation extends Error {
  constructor(
    message: string,
    public readonly formula: string,
    public readonly reference: string,
    public readonly expected: number,
    public readonly actual: number,
    public readonly tolerance: number
  ) {
    super(message);
    this.name = 'SpecificationViolation';
  }
}

/**
 * Formula validation result
 */
export interface FormulaValidationResult {
  formula: string;
  reference: string;
  passed: boolean;
  expected: number;
  actual: number;
  tolerance: number;
  error?: string;
}

/**
 * Specification formula validator
 */
export class SpecificationFormulaValidator {
  private readonly results: FormulaValidationResult[] = [];
  private readonly strictMode: boolean;

  constructor(strictMode: boolean = true) {
    this.strictMode = strictMode;
  }

  /**
   * Validate interior convection formula
   * Source: ✅ Convection at a surface, h × A × ΔT (no equation of the method has this form)
   * φ_conv = h_ci × A × (θ_s - θ_i)
   */
  validateInteriorConvection(
    surfaceTemp: Kelvin,
    airTemp: Kelvin,
    hci: number, // W/(m²·K)
    area: SquareMeters,
    actualFlux: Watts
  ): FormulaValidationResult {
    const expected = hci * area * (surfaceTemp - airTemp);
    const tolerance = Math.max(0.001, Math.abs(expected) * 0.001); // 0.1% or 0.001 W

    const result: FormulaValidationResult = {
      formula: 'Interior convection',
      reference: 'Convection at a surface',
      passed: Math.abs(actualFlux - expected) <= tolerance,
      expected,
      actual: actualFlux,
      tolerance,
    };

    if (!result.passed) {
      result.error = `Expected ${expected.toFixed(3)} W, got ${actualFlux.toFixed(3)} W`;

      if (this.strictMode) {
        throw new SpecificationViolation(
          result.error,
          result.formula,
          result.reference,
          expected,
          actualFlux,
          tolerance
        );
      }
    }

    this.results.push(result);
    return result;
  }

  /**
   * Validate exterior convection formula
   * Source: ✅ Convection at a surface, h × A × ΔT (no equation of the method has this form)
   * φ_conv = h_ce × A × (θ_s - θ_e)
   */
  validateExteriorConvection(
    surfaceTemp: Kelvin,
    exteriorTemp: Kelvin,
    hce: number, // W/(m²·K)
    area: SquareMeters,
    actualFlux: Watts
  ): FormulaValidationResult {
    const expected = hce * area * (surfaceTemp - exteriorTemp);
    const tolerance = Math.max(0.001, Math.abs(expected) * 0.001); // 0.1% or 0.001 W

    const result: FormulaValidationResult = {
      formula: 'Exterior convection',
      reference: 'Convection at a surface',
      passed: Math.abs(actualFlux - expected) <= tolerance,
      expected,
      actual: actualFlux,
      tolerance,
    };

    if (!result.passed) {
      result.error = `Expected ${expected.toFixed(3)} W, got ${actualFlux.toFixed(3)} W`;

      if (this.strictMode) {
        throw new SpecificationViolation(
          result.error,
          result.formula,
          result.reference,
          expected,
          actualFlux,
          tolerance
        );
      }
    }

    this.results.push(result);
    return result;
  }

  /**
   * Validate mean radiant temperature calculation
   * Source: ✅ Annexe III, Section 5.21.3.13, Equation (369)
   * θ_rm = p_trm × θ_s + (1 - p_trm) × θ_i
   * AMB-004 confirms the printed Equation 370 reconstruction coefficient; callers
   * provide p_trm = 1 + h_ci / h_rs.
   */
  validateMeanRadiantTemperature(
    indoorTemp: Kelvin,
    surfaceTemp: Kelvin,
    ptrm: number,
    actualMRT: Kelvin
  ): FormulaValidationResult {
    const expected = ptrm * surfaceTemp + (1 - ptrm) * indoorTemp;
    const tolerance = 0.01; // 0.01 K tolerance

    const result: FormulaValidationResult = {
      formula: 'Mean radiant temperature',
      reference: 'Annexe III, §5.21.3.13, Eq. 369; AMB-004',
      passed: Math.abs(actualMRT - expected) <= tolerance,
      expected,
      actual: actualMRT,
      tolerance,
    };

    if (!result.passed) {
      result.error = `Expected ${kelvinToCelsius(kelvin(expected)).toFixed(2)}°C, got ${kelvinToCelsius(actualMRT).toFixed(2)}°C`;

      if (this.strictMode) {
        throw new SpecificationViolation(
          result.error,
          result.formula,
          result.reference,
          expected,
          actualMRT,
          tolerance
        );
      }
    }

    this.results.push(result);
    return result;
  }

  /**
   * Validate operative temperature calculation
   * Source: ✅ Annexe III, Section 11.2.2.3.1
   * θ_op = (θ_i + θ_rm) / 2 for typical air velocities
   */
  validateOperativeTemperature(
    indoorTemp: Kelvin,
    meanRadiantTemp: Kelvin,
    actualOperative: Kelvin
  ): FormulaValidationResult {
    const expected = (indoorTemp + meanRadiantTemp) / 2;
    const tolerance = 0.01; // 0.01 K tolerance

    const result: FormulaValidationResult = {
      formula: 'Operative temperature',
      reference: 'Annexe III, Section 11.2.2.3.1',
      passed: Math.abs(actualOperative - expected) <= tolerance,
      expected,
      actual: actualOperative,
      tolerance,
    };

    if (!result.passed) {
      result.error = `Expected ${kelvinToCelsius(kelvin(expected)).toFixed(2)}°C, got ${kelvinToCelsius(actualOperative).toFixed(2)}°C`;

      if (this.strictMode) {
        throw new SpecificationViolation(
          result.error,
          result.formula,
          result.reference,
          expected,
          actualOperative,
          tolerance
        );
      }
    }

    this.results.push(result);
    return result;
  }

  /**
   * Validate thermal behavior line power calculation
   * Source: ✅ Annexe III, Section 8.1.3.5, Equation (807)
   * φ_crois = a₀ + a₁ × θ_crois
   */
  validateThermalBehaviorLine(
    a0: Watts,
    a1: number, // W/°C
    temperature: Celsius,
    actualPower: Watts
  ): FormulaValidationResult {
    const expected = a0 + a1 * temperature;
    const tolerance = Math.max(1.0, Math.abs(expected) * 0.001); // 0.1% or 1 W

    const result: FormulaValidationResult = {
      formula: 'Thermal behavior line',
      reference: 'Annexe III, Eq. 807',
      passed: Math.abs(actualPower - expected) <= tolerance,
      expected,
      actual: actualPower,
      tolerance,
    };

    if (!result.passed) {
      result.error = `Expected ${expected.toFixed(1)} W, got ${actualPower.toFixed(1)} W`;

      if (this.strictMode) {
        throw new SpecificationViolation(
          result.error,
          result.formula,
          result.reference,
          expected,
          actualPower,
          tolerance
        );
      }
    }

    this.results.push(result);
    return result;
  }

  /**
   * Validate ventilation heat loss
   * Source: ✅ Annexe II, Section 7.12
   * H_vent = 0.34 × Q_v × (1 - η)
   */
  validateVentilationHeatLoss(
    flowRate: number, // m³/h
    heatRecoveryEfficiency: number, // 0-1
    actualCoefficient: number // W/K
  ): FormulaValidationResult {
    const expected = 0.34 * flowRate * (1 - heatRecoveryEfficiency);
    const tolerance = Math.max(0.01, Math.abs(expected) * 0.001); // 0.1% or 0.01 W/K

    const result: FormulaValidationResult = {
      formula: 'Ventilation heat loss coefficient',
      reference: 'Annexe II, Section 7.12',
      passed: Math.abs(actualCoefficient - expected) <= tolerance,
      expected,
      actual: actualCoefficient,
      tolerance,
    };

    if (!result.passed) {
      result.error = `Expected ${expected.toFixed(2)} W/K, got ${actualCoefficient.toFixed(2)} W/K`;

      if (this.strictMode) {
        throw new SpecificationViolation(
          result.error,
          result.formula,
          result.reference,
          expected,
          actualCoefficient,
          tolerance
        );
      }
    }

    this.results.push(result);
    return result;
  }

  /**
   * Validate Bbio calculation formula
   * Source: ✅ Annexe II, Section 1.3.3
   * Bbio = 2 × (B_ch + B_fr) + 5 × B_ecl
   */
  validateBbioCalculation(
    heatingNeeds: number, // kWh/m²/year
    coolingNeeds: number, // kWh/m²/year
    lightingNeeds: number, // kWh/m²/year
    actualBbio: number // points
  ): FormulaValidationResult {
    const expected = 2 * (heatingNeeds + coolingNeeds) + 5 * lightingNeeds;
    const tolerance = 0.1; // 0.1 points

    const result: FormulaValidationResult = {
      formula: 'Bbio calculation',
      reference: 'Annexe II, Section 1.3.3',
      passed: Math.abs(actualBbio - expected) <= tolerance,
      expected,
      actual: actualBbio,
      tolerance,
    };

    if (!result.passed) {
      result.error = `Expected ${expected.toFixed(1)} points, got ${actualBbio.toFixed(1)} points`;

      if (this.strictMode) {
        throw new SpecificationViolation(
          result.error,
          result.formula,
          result.reference,
          expected,
          actualBbio,
          tolerance
        );
      }
    }

    this.results.push(result);
    return result;
  }

  /**
   * Get all validation results
   */
  getResults(): FormulaValidationResult[] {
    return [...this.results];
  }

  /**
   * Clear results
   */
  clearResults(): void {
    this.results.length = 0;
  }

  /**
   * Get summary of validations
   */
  getSummary(): {
    total: number;
    passed: number;
    failed: number;
    failureRate: number;
  } {
    const total = this.results.length;
    const passed = this.results.filter((r) => r.passed).length;
    const failed = total - passed;
    const failureRate = total > 0 ? failed / total : 0;

    return { total, passed, failed, failureRate };
  }

  /**
   * Print validation report
   */
  printReport(): void {
    logger.info('\n=== Specification Formula Validation Report ===\n');

    const summary = this.getSummary();
    logger.info(`Total validations: ${summary.total}`);
    logger.info(`Passed: ${summary.passed}`);
    logger.info(`Failed: ${summary.failed}`);
    logger.info(`Failure rate: ${(summary.failureRate * 100).toFixed(1)}%\n`);

    if (summary.failed > 0) {
      logger.info('Failed validations:');
      this.results
        .filter((r) => !r.passed)
        .forEach((r) => {
          logger.info(`\n❌ ${r.formula} (${r.reference})`);
          logger.info(`   Expected: ${r.expected.toFixed(3)}`);
          logger.info(`   Actual: ${r.actual.toFixed(3)}`);
          logger.info(`   Tolerance: ${r.tolerance.toFixed(3)}`);
          if (r.error) {
            logger.info(`   Error: ${r.error}`);
          }
        });
    }

    if (this.strictMode && summary.failed > 0) {
      logger.warn('\n⚠️  Strict mode enabled - violations will throw errors');
    }
  }
}

/**
 * Create a formula validator
 */
export function createFormulaValidator(strictMode: boolean = false): SpecificationFormulaValidator {
  return new SpecificationFormulaValidator(strictMode);
}
