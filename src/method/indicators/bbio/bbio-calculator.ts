/**
 * Bbio (bioclimatic needs indicator) calculator.
 *
 * Implements equation 126 from Annexe II of Th-BCE 2020:
 * Bbio = α1 × Bch + α2 × Bfr + β × Becl
 *
 * Where:
 * - Bch: Annual heating needs (kWh/m²/year)
 * - Bfr: Annual cooling needs (kWh/m²/year)
 * - Becl: Annual lighting needs (kWh/m²/year)
 * - α1, α2, β: Fixed regulatory weighting coefficients (2, 2, 5)
 *
 * @example
 * ```typescript
 * const calculator = new BbioCalculator();
 * const result = calculator.calculateFromSimulation(simulationResults, building);

 * ```
 */

import {
  KilowattHoursPerSquareMeter,
  WattHours,
  energyAreaToDensity,
  formatSquareMeters,
  getRawValue,
  kilowattHoursPerSquareMeter,
  meters,
  percent,
  wattHours,
} from '../../utils/units.js';
import {
  BbioComponents,
  BbioCoefficients,
  BbioResult,
  BbioSimulationResult,
  BbioConfig,
  BbioInput,
  BBIO_COEFFICIENTS,
} from './types.js';

import { SimulationResults } from '../../simulation/types.js';
import { sharedZonesOf } from '../../simulation/shared-zone-bbio.js';
import { normalizeBbioNeeds } from '../../simulation/bbio-needs.js';
import { BuildingPartsBbioInputError, preflightBuildingPartsBbio } from '../../simulation/building-parts-bbio-preflight.js';
import type { BuildingPartsBbioInput } from '../../simulation/building-parts-bbio.js';
import { withinReconciliationTolerance } from '../../simulation/ledger/energy-ledger.js';
import {
  Building,
  RegulatoryReferenceSurface,
  UsageType,
} from '../../core/building/types.js';
import {
  formatRegulatoryReferenceSurfaceScope,
  resolveBuildingRegulatoryReferenceSurface,
  resolveRegulatoryReferenceSurfaceInput,
} from '../../core/building/regulatory-reference-surface.js';
import { LightingNeedsCalculator } from './lighting-needs.js';
import { calculateBuildingThermalBridgeRatio } from './thermal-bridge-ratio.js';

import { BbioMaxCalculator } from '../../core/regulatory/calculators/index.js';
import { compareIndicator, decimal, report } from '../../core/regulatory/bbio-dh-precision.js';
import { ClimateZone, RegulatoryInput } from '../../core/regulatory/types.js';

/** REQ-002: separated final annual needs, not signed thermal/emitter energies. */
function requireAnnualNeed(value: number, field: string): void {
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`Bbio ${field} must be a finite non-negative annual need; received ${value}.`);
  }
}

function requireFiniteResult(value: number, field: string): void {
  if (!Number.isFinite(value)) {
    throw new Error(`Bbio ${field} is not finite after annual-need conversion, normalization or weighting.`);
  }
}

/**
 * Calculator for the Bbio regulatory indicator.
 * Combines heating, cooling, and lighting needs with regulatory weighting factors.
 */
export class BbioCalculator {
  private readonly coefficients: BbioCoefficients = BBIO_COEFFICIENTS;
  private config: BbioConfig;
  private lightingCalculator: LightingNeedsCalculator;
  private bbioMaxCalculator: BbioMaxCalculator;

  constructor(config: BbioConfig = {}) {
    // REQ-002 fixes the weights for every caller, including untyped JavaScript.
    if ('coefficients' in config) {
      throw new Error(
        'Bbio coefficients are fixed at 2/2/5 by Annexe II §5.2.1 Eq. 126; coefficient overrides are not supported.'
      );
    }
    this.config = config;
    this.lightingCalculator = new LightingNeedsCalculator();
    this.bbioMaxCalculator = new BbioMaxCalculator();
  }

  /**
   * Calculate Bbio indicator from annual simulation results.
   *
   * @param simulationResults - Results from annual thermal simulation
   * @param building - Building description including zones and geometry
   * @param hourlyDaylightFactors - Overrides are refused. Lighting Wh and heat gains
   *                               must come from the same coupled daylight calculation.
   * @param completePartsInput - Complete inventory and source inputs for a residential part.
   *                             its actual model, weather and starts must match the results.
   * @returns BbioResult with total Bbio value, components, and calculation details
   */
  calculateFromSimulation(
    simulationResults: SimulationResults,
    building: Building,
    hourlyDaylightFactors?: number[],
    completePartsInput?: BuildingPartsBbioInput
  ): BbioSimulationResult {
    const annualHeatingNeeds = simulationResults.annualTotals.heatingNeeds;
    const annualCoolingNeeds = simulationResults.annualTotals.coolingNeeds;
    requireAnnualNeed(annualHeatingNeeds, 'annualTotals.heatingNeeds (kWh)');
    requireAnnualNeed(annualCoolingNeeds, 'annualTotals.coolingNeeds (kWh)');
    const referenceContext = resolveBuildingRegulatoryReferenceSurface(building);
    if (referenceContext.usage.residential && referenceContext.surface.scope.kind === 'building-part') {
      if (completePartsInput === undefined) {
        throw new BuildingPartsBbioInputError('Residential named-part Bbio requires validated complete-parts execution; use runBbioForBuildingParts.');
      }
      const owned = preflightBuildingPartsBbio(completePartsInput)
        .find(({ part }) => part.building === building);
      const config = simulationResults.config;
      if (owned === undefined || config.building !== building ||
          config.climateData !== completePartsInput.climateData ||
          config.initialization !== owned.part.initialization ||
          config.sharedZoneBbio !== owned.part.sharedZoneBbio ||
          config.comparisonProfile !== owned.part.comparisonProfile ||
          config.startHour !== 0 || config.endHour !== 8759 || config.timeStep !== 3600) {
        throw new BuildingPartsBbioInputError('Named-part Bbio results must belong to that exact validated part, weather and starts.');
      }
    }
    const thermalBridgeRatio = calculateBuildingThermalBridgeRatio(building);

    // Extract annual totals from simulation
    // Note: simulation results provide raw kWh values, convert to Wh
    const annualHeatingEnergy = wattHours(annualHeatingNeeds * 1000);
    const annualCoolingEnergy = wattHours(annualCoolingNeeds * 1000);
    requireFiniteResult(annualHeatingEnergy, 'annualTotals.heatingNeeds (kWh to Wh)');
    requireFiniteResult(annualCoolingEnergy, 'annualTotals.coolingNeeds (kWh to Wh)');

    if (hourlyDaylightFactors !== undefined) {
      throw new Error('Completed Bbio consumes actual group lighting; a daylight override requires a new coupled simulation.');
    }
    // AMB-079 / REQ-028: every actual C_ECL Wh is owned once before SREF normalization.
    // Monthly points use month-local operands; annual values sum those months.
    const selected = simulationResults.config.sharedZoneBbio;
    const needsOutputs = normalizeBbioNeeds(simulationResults.bbioNeeds, building,
      { sharedZoneBbio: selected === undefined ? undefined : sharedZonesOf(selected).map(({ zoneId, hall, hallGroupId }) =>
        ({ zoneId, hall, ...(hallGroupId === undefined ? {} : { hallGroupId }) })) });
    const annual = needsOutputs.building.annual;
    if (!withinReconciliationTolerance(annual.energyWh.heating, annualHeatingEnergy) ||
        !withinReconciliationTolerance(annual.energyWh.cooling, annualCoolingEnergy)) {
      throw new Error('Completed monthly group heating/cooling Wh must reconcile with the actual simulation annual totals.');
    }
    const result = this.applyCompliance({
      components: annual.components, weightedComponents: annual.weightedComponents,
      totalBbio: annual.totalBbio, referenceSurface: referenceContext.surface,
    }, referenceContext.usage.thresholdUsage);
    return {
      ...result,
      thermalBridgeRatio,
      needsOutputs,
      annualEnergy: annual.energyWh,
    };
  }

  /**
   * Calculate Bbio from input data
   * Implements: Bbio_pts = α1 × Bes_Chauffage + α2 × Bes_Froid + β × Bes_Eclairage
   */
  calculate(input: BbioInput): BbioResult {
    requireAnnualNeed(input.annualHeatingEnergy, 'annualHeatingEnergy (Wh)');
    requireAnnualNeed(input.annualCoolingEnergy, 'annualCoolingEnergy (Wh)');
    requireAnnualNeed(input.annualLightingEnergy, 'annualLightingEnergy (Wh)');
    const referenceContext = resolveRegulatoryReferenceSurfaceInput(
      input.referenceSurface,
      input.usage,
      'Bbio input referenceSurface'
    );
    if (referenceContext.usage.residential && referenceContext.surface.scope.kind === 'building-part') {
      throw new BuildingPartsBbioInputError('Bare residential part scalars do not establish complete-parts execution; use runBbioForBuildingParts.');
    }
    const referenceArea = referenceContext.surface.value;

    // Convert to kWh/m²/year
    // Actually convert Wh/m² to kWh/m² properly
    const heatingDensityWh = energyAreaToDensity(input.annualHeatingEnergy, referenceArea);
    const coolingDensityWh = energyAreaToDensity(input.annualCoolingEnergy, referenceArea);
    const lightingDensityWh = energyAreaToDensity(input.annualLightingEnergy, referenceArea);

    const componentsFixed: BbioComponents = {
      heatingNeeds: kilowattHoursPerSquareMeter(getRawValue(heatingDensityWh) / 1000),
      coolingNeeds: kilowattHoursPerSquareMeter(getRawValue(coolingDensityWh) / 1000),
      lightingNeeds: kilowattHoursPerSquareMeter(getRawValue(lightingDensityWh) / 1000),
    };

    // Apply weighting coefficients
    const weightedComponents = {
      heating: this.coefficients.alpha1 * getRawValue(componentsFixed.heatingNeeds),
      cooling: this.coefficients.alpha2 * getRawValue(componentsFixed.coolingNeeds),
      lighting: this.coefficients.beta * getRawValue(componentsFixed.lightingNeeds),
    };

    // Calculate total Bbio
    const totalBbio =
      weightedComponents.heating + weightedComponents.cooling + weightedComponents.lighting;
    requireFiniteResult(totalBbio, 'totalBbio (points)');

    // Build result
    const result: BbioResult = {
      components: componentsFixed,
      weightedComponents,
      totalBbio,
      referenceSurface: referenceContext.surface,
    };

    return this.applyCompliance(result, referenceContext.usage.thresholdUsage);
  }

  private applyCompliance(result: BbioResult, usage: RegulatoryInput['buildingUsage'] | undefined): BbioResult {
    const { totalBbio, referenceSurface } = result;

    // A caller-supplied threshold yields a separately identified numeric comparison.
    if (this.config.maxBbio !== undefined) {
      result.maxBbio = this.config.maxBbio;
      result.isCompliant = totalBbio <= this.config.maxBbio;
      result.complianceBasis = 'CALLER_SUPPLIED_NUMERIC_MAXIMUM';
    }

    // Add regulatory compliance check if regulatory input provided
    if (this.config.regulatoryInput) {
      if (usage === undefined) throw new Error('This usage has no maximum in the tables of the Bbio comparison. Leave out regulatoryInput.');
      const regulatoryInput: RegulatoryInput = {
        buildingUsage: usage,
        climateZone: ClimateZone[this.config.regulatoryInput.climateZone],
        altitude: meters(getRawValue(this.config.regulatoryInput.altitude)),
        surfaceRef: referenceSurface.value,
        surfaceMoyLgt: this.config.regulatoryInput.surfaceMoyLgt,
        surfaceCombles: this.config.regulatoryInput.surfaceCombles,
        noiseZone: this.config.regulatoryInput.noiseZone as RegulatoryInput['noiseZone'],
        constraintCategory: this.config.regulatoryInput.constraintCategory,
        permitYear: this.config.regulatoryInput.permitYear,
        permitDepositDate: this.config.regulatoryInput.permitDepositDate,
      };

      const complianceResult = this.bbioMaxCalculator.checkCompliance(
        { representation: 'RAW_SHORTEST_DECIMAL', value: totalBbio }, regulatoryInput);

      result.maxBbio = complianceResult.threshold;
      result.isCompliant = complianceResult.isCompliant;
      result.complianceBasis = 'AMB_067_SOURCE_RATIONAL';
      result.regulatoryCompliance = {
        bbioMax: complianceResult.threshold,
        margin: complianceResult.margin,
        marginPercent: percent(Math.min(100, Math.abs(complianceResult.marginPercent))),
        rawMarginPercent: complianceResult.marginPercent,
        exactThreshold: complianceResult.exactThreshold,
        precisionPolicy: complianceResult.precisionPolicy,
        reportedBbio: complianceResult.reportedValue,
        coefficients: complianceResult.thresholdDetails.coefficients,
      };
    }

    return result;
  }

  /**
   * Calculate heating needs component (Bch)
   */
  calculateHeatingNeeds(
    annualHeatingEnergy: WattHours,
    referenceSurface: RegulatoryReferenceSurface,
    usage: UsageType
  ): KilowattHoursPerSquareMeter {
    requireAnnualNeed(annualHeatingEnergy, 'annualHeatingEnergy (Wh)');
    const referenceContext = resolveRegulatoryReferenceSurfaceInput(
      referenceSurface,
      usage,
      'Bbio heating referenceSurface'
    );
    const densityWh = energyAreaToDensity(annualHeatingEnergy, referenceContext.surface.value);
    const needs = kilowattHoursPerSquareMeter(getRawValue(densityWh) / 1000);
    requireFiniteResult(needs, 'heatingNeeds (kWh/m²/year)');
    return needs;
  }

  /**
   * Calculate cooling needs component (Bfr)
   */
  calculateCoolingNeeds(
    annualCoolingEnergy: WattHours,
    referenceSurface: RegulatoryReferenceSurface,
    usage: UsageType
  ): KilowattHoursPerSquareMeter {
    requireAnnualNeed(annualCoolingEnergy, 'annualCoolingEnergy (Wh)');
    const referenceContext = resolveRegulatoryReferenceSurfaceInput(
      referenceSurface,
      usage,
      'Bbio cooling referenceSurface'
    );
    const densityWh = energyAreaToDensity(annualCoolingEnergy, referenceContext.surface.value);
    const needs = kilowattHoursPerSquareMeter(getRawValue(densityWh) / 1000);
    requireFiniteResult(needs, 'coolingNeeds (kWh/m²/year)');
    return needs;
  }

  /**
   * Calculate lighting needs component (Becl)
   * Uses daylight autonomy calculation
   */
  calculateLightingNeeds(building: Building, hourlyDaylightFactors?: number[]): number {
    const lightingResult = this.lightingCalculator.calculateAnnualNeeds(
      building,
      hourlyDaylightFactors
    );
    return lightingResult.annualEnergy; // Already in kWh/m²/year
  }

  /**
   * Format Bbio result for reporting
   */
  formatResult(result: BbioResult | BbioSimulationResult): string {
    const lines = [
      `Bbio Calculation Results`,
      `=======================`,
      ``,
      `Building Surface: ${formatSquareMeters(result.referenceSurface.value)} (${result.referenceSurface.basis})`,
      `Surface source: ${result.referenceSurface.provenance.source} :: ${result.referenceSurface.provenance.sourceField}`,
      `Surface scope: ${formatRegulatoryReferenceSurfaceScope(result.referenceSurface)}`,
      ``,
      `Components (kWh/m²/year):`,
      `  Heating needs (Bch): ${report(decimal(getRawValue(result.components.heatingNeeds))).toFixed(1)}`,
      `  Cooling needs (Bfr): ${report(decimal(getRawValue(result.components.coolingNeeds))).toFixed(1)}`,
      `  Lighting needs (Becl): ${report(decimal(getRawValue(result.components.lightingNeeds))).toFixed(1)}`,
      ``,
      `Weighted Components:`,
      `  Heating: ${this.coefficients.alpha1} × ${report(decimal(getRawValue(result.components.heatingNeeds))).toFixed(1)} = ${report(decimal(result.weightedComponents.heating)).toFixed(1)}`,
      `  Cooling: ${this.coefficients.alpha2} × ${report(decimal(getRawValue(result.components.coolingNeeds))).toFixed(1)} = ${report(decimal(result.weightedComponents.cooling)).toFixed(1)}`,
      `  Lighting: ${this.coefficients.beta} × ${report(decimal(getRawValue(result.components.lightingNeeds))).toFixed(1)} = ${report(decimal(result.weightedComponents.lighting)).toFixed(1)}`,
      ``,
      `Total Bbio: ${report(decimal(result.totalBbio)).toFixed(1)} points`,
    ];

    if ('thermalBridgeRatio' in result) {
      lines.push(`Thermal-bridge ratio (Ratio_psi): ${result.thermalBridgeRatio.expression} W/(m² SREF.K)`);
    }

    if (result.maxBbio !== undefined) {
      lines.push(`Maximum allowed: ${result.maxBbio.toFixed(1)} points`);
      lines.push(`Compliance: ${result.isCompliant ? 'PASS ✓' : 'FAIL ✗'}`);

      if (result.regulatoryCompliance) {
        const rc = result.regulatoryCompliance;
        // Compute the signed display margin against the exact threshold before rounding.
        const reported = compareIndicator(
          { representation: 'RAW_SHORTEST_DECIMAL', value: result.totalBbio }, rc.exactThreshold);
        lines.push('');
        lines.push('Regulatory Compliance Details:');
        lines.push(
          `  Margin: ${reported.reportedMargin.toFixed(1)} points (${reported.reportedMarginPercent.toFixed(1)}%)`
        );
        lines.push(`  Modulation coefficients:`);
        lines.push(`    Geographic: ${(rc.coefficients.geographic * 100).toFixed(1)}%`);
        if (rc.coefficients.combles !== 0) {
          lines.push(`    Combles: ${(rc.coefficients.combles * 100).toFixed(1)}%`);
        }
        if (rc.coefficients.surfaceMoy !== 0) {
          lines.push(`    Surface moyenne: ${(rc.coefficients.surfaceMoy * 100).toFixed(1)}%`);
        }
        if (rc.coefficients.surfaceTot !== 0) {
          lines.push(`    Surface totale: ${(rc.coefficients.surfaceTot * 100).toFixed(1)}%`);
        }
        if (rc.coefficients.noise && rc.coefficients.noise !== 0) {
          lines.push(`    Bruit: ${(rc.coefficients.noise * 100).toFixed(1)}%`);
        }
      }
    }

    return lines.join('\n');
  }
}
