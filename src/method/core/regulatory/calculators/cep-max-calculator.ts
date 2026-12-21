/**
 * Cep_max and Cep,nr_max threshold calculator
 * Implements formulas:
 * - Cep,nr_max = Cep,nr_maxmoyen × (1 + Mcgéo + Mccombles + Mcsurf_moy + Mcsurf_tot + Mccat)
 * - Cep_max = Cep_maxmoyen × (1 + Mcgéo + Mccombles + Mcsurf_moy + Mcsurf_tot + Mccat)
 * - ICénergie_max has special provisions for gas-ready plots and classified district heating
 */

import {
  BuildingUsage,
  RegulatoryInput,
  CepThresholdResult,
  ICenergieThresholdResult,
  ModulationCoefficients,
  ClimateZone,
} from '../types.js';
import {
  CEP_NR_MAX_MOYEN,
  CEP_MAX_MOYEN,
  MCGEO_MAISON,
  MCGEO_LOGEMENT_COLLECTIF,
  MCGEO_BUREAUX,
  MCGEO_ENSEIGNEMENT,
} from '../constants.js';
import { getAltitudeBand } from '../climate-zones.js';

export class CepMaxCalculator {
  /**
   * Calculate Cep_max and Cep,nr_max thresholds with all modulation coefficients
   * @param input Regulatory input parameters
   * @returns Cep threshold result with coefficients and details
   */
  calculate(input: RegulatoryInput): CepThresholdResult {
    // Validate required inputs
    if (!input.buildingUsage) {
      throw new Error('Building usage is required');
    }
    if (!input.climateZone) {
      throw new Error('Climate zone is required');
    }
    if (input.altitude === undefined || input.altitude < 0) {
      throw new Error('Valid altitude is required');
    }
    if (!input.surfaceRef || input.surfaceRef <= 0) {
      throw new Error('Valid reference surface is required');
    }

    // Get base values
    const cepNrMaxMoyen = CEP_NR_MAX_MOYEN[input.buildingUsage];
    const cepMaxMoyen = CEP_MAX_MOYEN[input.buildingUsage];
    if (cepNrMaxMoyen === undefined || cepMaxMoyen === undefined) {
      throw new Error(`Unknown building usage: ${input.buildingUsage}`);
    }

    // Calculate modulation coefficients
    const coefficients: ModulationCoefficients = {
      geographic: this.calculateMcgeo(input.buildingUsage, input.climateZone, input.altitude),
      combles: this.calculateMccombles(input.buildingUsage, input.surfaceCombles, input.surfaceRef),
      surfaceMoy: this.calculateMcsurfMoy(input.buildingUsage, input.surfaceMoyLgt, cepNrMaxMoyen),
      surfaceTot: this.calculateMcsurfTot(input.buildingUsage, input.surfaceRef, cepNrMaxMoyen),
      constraints: this.calculateMccat(
        input.buildingUsage,
        input.climateZone,
        input.constraintCategory
      ),
    };

    // Calculate sum of coefficients
    const sumCoefficients =
      coefficients.geographic +
      coefficients.combles +
      coefficients.surfaceMoy +
      coefficients.surfaceTot +
      (coefficients.constraints ?? 0);

    // Calculate Cep thresholds
    const cepNrMax = cepNrMaxMoyen * (1 + sumCoefficients);
    const cepMax = cepMaxMoyen * (1 + sumCoefficients);

    // Build detailed formula string
    const formulaParts = [
      `(1`,
      coefficients.geographic !== 0 ? ` + ${coefficients.geographic.toFixed(3)}` : '',
      coefficients.combles !== 0 ? ` + ${coefficients.combles.toFixed(3)}` : '',
      coefficients.surfaceMoy !== 0 ? ` + ${coefficients.surfaceMoy.toFixed(3)}` : '',
      coefficients.surfaceTot !== 0 ? ` + ${coefficients.surfaceTot.toFixed(3)}` : '',
      coefficients.constraints && coefficients.constraints !== 0
        ? ` + ${coefficients.constraints.toFixed(3)}`
        : '',
      ')',
    ]
      .filter((part) => part !== '')
      .join('');

    return {
      cepMax: Math.round(cepMax * 10) / 10, // Round to 1 decimal place
      cepNrMax: Math.round(cepNrMax * 10) / 10,
      value: cepMax,
      coefficients,
      details: {
        baseValue: cepMaxMoyen,
        baseValueNr: cepNrMaxMoyen,
        formula: `${cepNrMaxMoyen} × ${formulaParts}`,
        buildingUsage: input.buildingUsage,
        climateZone: input.climateZone,
        altitude: input.altitude,
        surfaceRef: input.surfaceRef,
        surfaceMoyLgt: input.surfaceMoyLgt,
        surfaceCombles: input.surfaceCombles,
        constraintCategory: input.constraintCategory,
        sumCoefficients,
      },
    };
  }

  /**
   * Calculate ICénergie_max with special provisions
   * @param input Regulatory input parameters
   * @returns ICénergie threshold result
   */
  calculateICenergie(input: RegulatoryInput): ICenergieThresholdResult {
    if (!input.permitYear) {
      throw new Error('Permit year is required for ICénergie calculation');
    }

    // Get base value based on usage, year, and district heating
    const icenergieMaxMoyen = this.getICenergieMaxMoyen(
      input.buildingUsage,
      input.permitYear,
      input.districtHeating ?? false,
      input.gasReadyPlot ?? false
    );

    // Use same coefficients as Cep
    const cepResult = this.calculate(input);
    const sumCoefficients = cepResult.details.sumCoefficients as number;

    // Calculate ICénergie_max
    const icenergieMax = icenergieMaxMoyen * (1 + sumCoefficients);

    return {
      icenergieMax: Math.round(icenergieMax), // Round to nearest integer
      value: icenergieMax,
      coefficients: cepResult.coefficients,
      details: {
        baseValue: icenergieMaxMoyen,
        formula: `${icenergieMaxMoyen} × (1 + ${sumCoefficients.toFixed(3)})`,
        buildingUsage: input.buildingUsage,
        permitYear: input.permitYear,
        districtHeating: input.districtHeating,
        gasReadyPlot: input.gasReadyPlot,
        specialProvisions: this.getSpecialProvisions(input),
      },
    };
  }

  private calculateMcgeo(usage: BuildingUsage, zone: string, altitude: number): number {
    const altitudeBand = getAltitudeBand(altitude);

    let table;
    switch (usage) {
      case BuildingUsage.MAISON_INDIVIDUELLE:
        table = MCGEO_MAISON;
        break;
      case BuildingUsage.LOGEMENT_COLLECTIF:
        table = MCGEO_LOGEMENT_COLLECTIF;
        break;
      case BuildingUsage.BUREAUX:
        table = MCGEO_BUREAUX;
        break;
      case BuildingUsage.ENSEIGNEMENT_PRIMAIRE:
      case BuildingUsage.ENSEIGNEMENT_SECONDAIRE:
        table = MCGEO_ENSEIGNEMENT;
        break;
      default:
        return 0;
    }

    return table[altitudeBand]?.[zone as ClimateZone] ?? 0;
  }

  private calculateMccombles(
    usage: BuildingUsage,
    surfaceCombles?: number,
    surfaceRef?: number
  ): number {
    if (!surfaceCombles || !surfaceRef || surfaceRef === 0) {
      return 0;
    }

    // Only individual houses have combles modulation for Cep
    if (usage === BuildingUsage.MAISON_INDIVIDUELLE) {
      return (0.4 * surfaceCombles) / surfaceRef;
    }

    return 0;
  }

  private calculateMcsurfMoy(
    usage: BuildingUsage,
    surfaceMoyLgt?: number,
    cepNrMaxMoyen?: number
  ): number {
    if (!surfaceMoyLgt || !cepNrMaxMoyen || cepNrMaxMoyen === 0) {
      return 0;
    }

    switch (usage) {
      case BuildingUsage.MAISON_INDIVIDUELLE:
        if (surfaceMoyLgt <= 100) {
          return (49.5 - 0.55 * surfaceMoyLgt) / cepNrMaxMoyen;
        } else if (surfaceMoyLgt <= 150) {
          return (14.5 - 0.2 * surfaceMoyLgt) / cepNrMaxMoyen;
        } else {
          return -15.5 / cepNrMaxMoyen;
        }

      case BuildingUsage.LOGEMENT_COLLECTIF:
        if (surfaceMoyLgt <= 40) {
          return (45 - 1 * surfaceMoyLgt) / cepNrMaxMoyen;
        } else if (surfaceMoyLgt <= 80) {
          return (15 - 0.25 * surfaceMoyLgt) / cepNrMaxMoyen;
        } else if (surfaceMoyLgt <= 120) {
          return (3 - 0.1 * surfaceMoyLgt) / cepNrMaxMoyen;
        } else {
          return -9 / cepNrMaxMoyen;
        }

      default:
        return 0;
    }
  }

  private calculateMcsurfTot(
    usage: BuildingUsage,
    surfaceRef: number,
    cepNrMaxMoyen: number
  ): number {
    if (!surfaceRef || cepNrMaxMoyen === 0) {
      return 0;
    }

    switch (usage) {
      case BuildingUsage.MAISON_INDIVIDUELLE:
        return 0; // Always 0 for individual houses

      case BuildingUsage.LOGEMENT_COLLECTIF:
        if (surfaceRef <= 1300) {
          return (13 - 0.01 * surfaceRef) / cepNrMaxMoyen;
        }
        return 0;

      case BuildingUsage.BUREAUX:
        if (surfaceRef <= 500) {
          return (18 - 0.032 * surfaceRef) / cepNrMaxMoyen;
        } else if (surfaceRef <= 1500) {
          return (6 - 0.008 * surfaceRef) / cepNrMaxMoyen;
        } else {
          return -6 / cepNrMaxMoyen;
        }

      case BuildingUsage.ENSEIGNEMENT_PRIMAIRE:
      case BuildingUsage.ENSEIGNEMENT_SECONDAIRE:
        if (surfaceRef <= 500) {
          return (12.5 - 0.025 * surfaceRef) / cepNrMaxMoyen;
        }
        return 0;

      default:
        return 0;
    }
  }

  private calculateMccat(usage: BuildingUsage, zone: string, category?: number): number {
    if (!category || category === 1) {
      return 0;
    }

    // Category 2 only affects H2d and H3 zones for houses and collective housing
    if (category === 2) {
      if (
        usage === BuildingUsage.MAISON_INDIVIDUELLE ||
        usage === BuildingUsage.LOGEMENT_COLLECTIF
      ) {
        if (zone === 'H2d' || zone === 'H3') {
          return 0.1;
        }
      }
    }

    return 0;
  }

  private getICenergieMaxMoyen(
    usage: BuildingUsage,
    permitYear: number,
    districtHeating: boolean,
    gasReadyPlot: boolean
  ): number {
    // Special provision for gas-ready plots for individual houses
    if (usage === BuildingUsage.MAISON_INDIVIDUELLE && gasReadyPlot && permitYear < 2024) {
      return 280; // kg CO2/m²
    }

    // Special provision for classified district heating networks
    const classifiedDistrictHeating = districtHeating && permitYear < 2028;

    // Determine year period
    let yearPeriod: string;
    if (permitYear <= 2024) {
      yearPeriod = '2022-2024';
    } else if (permitYear <= 2027) {
      yearPeriod = '2025-2027';
    } else {
      yearPeriod = '2028+';
    }

    // If classified district heating, use 2022-2024 values
    if (classifiedDistrictHeating) {
      yearPeriod = '2022-2024';
    }

    // Get base values from tables (would be imported from constants)
    const values: Record<BuildingUsage, Record<string, number>> = {
      [BuildingUsage.MAISON_INDIVIDUELLE]: {
        '2022-2024': districtHeating ? 200 : 160,
        '2025-2027': districtHeating ? 200 : 160,
        '2028+': districtHeating ? 160 : 160,
      },
      [BuildingUsage.LOGEMENT_COLLECTIF]: {
        '2022-2024': districtHeating ? 560 : 560,
        '2025-2027': districtHeating ? 320 : 260,
        '2028+': districtHeating ? 260 : 260,
      },
      [BuildingUsage.BUREAUX]: {
        '2022-2024': districtHeating ? 280 : 200,
        '2025-2027': 200,
        '2028+': 200,
      },
      [BuildingUsage.ENSEIGNEMENT_PRIMAIRE]: {
        '2022-2024': districtHeating ? 240 : 240,
        '2025-2027': districtHeating ? 200 : 140,
        '2028+': districtHeating ? 140 : 140,
      },
      [BuildingUsage.ENSEIGNEMENT_SECONDAIRE]: {
        '2022-2024': districtHeating ? 240 : 240,
        '2025-2027': districtHeating ? 200 : 140,
        '2028+': districtHeating ? 140 : 140,
      },
    };

    return values[usage]?.[yearPeriod] ?? 0;
  }

  private getSpecialProvisions(input: RegulatoryInput): string[] {
    const provisions: string[] = [];

    if (
      input.gasReadyPlot &&
      input.buildingUsage === BuildingUsage.MAISON_INDIVIDUELLE &&
      input.permitYear &&
      input.permitYear < 2024
    ) {
      provisions.push('Gas-ready plot provision: ICénergie_maxmoyen = 280 kg CO2/m²');
    }

    if (input.districtHeating && input.permitYear && input.permitYear < 2028) {
      provisions.push('Classified district heating: using 2022-2024 threshold values');
    }

    return provisions;
  }

  /**
   * Check compliance of Cep values against calculated thresholds
   * @param cepValue Calculated Cep value
   * @param cepNrValue Calculated Cep,nr value (non-renewable)
   * @param input Regulatory input parameters
   * @returns Compliance results for both indicators
   */
  checkCompliance(cepValue: number, cepNrValue: number, input: RegulatoryInput) {
    const threshold = this.calculate(input);

    const cepCompliance = {
      indicator: 'Cep',
      value: cepValue,
      threshold: threshold.cepMax,
      isCompliant: cepValue <= threshold.cepMax,
      margin: threshold.cepMax - cepValue,
      marginPercent: ((threshold.cepMax - cepValue) / threshold.cepMax) * 100,
    };

    const cepNrCompliance = {
      indicator: 'Cep,nr',
      value: cepNrValue,
      threshold: threshold.cepNrMax,
      isCompliant: cepNrValue <= threshold.cepNrMax,
      margin: threshold.cepNrMax - cepNrValue,
      marginPercent: ((threshold.cepNrMax - cepNrValue) / threshold.cepNrMax) * 100,
    };

    return {
      cep: cepCompliance,
      cepNr: cepNrCompliance,
      thresholdDetails: threshold,
    };
  }
}
