/**
 * Ventilation heat-loss and air-flow calculations for Th-BCE 2020.
 *
 * Air density is deliberately supplied by component-scoped air states. The
 * method contains three different normative reference conventions (19 °C
 * humidity-aware, 19 °C dry, and 20 °C dry); a generic density helper would
 * make the caller's regulatory component unknowable.
 */

import {
  AirStream,
  ResidentialBbioVentilationFlows,
  VentilationThermalConfig,
  VentilationResults,
  VentilationState,
  VENTILATION_CONSTANTS,
} from './types.js';
import {
  HumidityAwareAirState,
  VentilationHumidityRatio,
  VentilationAirState,
  REFERENCE_AIR_DENSITY,
  createNaturalOpeningExternalAirState,
  createSupplyAirStateFromExternal,
  isZoneAirDensityConvention,
  toAirStateDiagnostic,
} from './air-state.js';
import {
  Celsius,
  CubicMetersPerHour,
  Power,
  Temperature,
  ThermalConductance,
  celsius,
  getRawValue,
  watts,
  wattsPerKelvin,
} from '../../utils/units.js';

export interface AdditionalVentilationFlows {
  natural: CubicMetersPerHour;
  infiltration: CubicMetersPerHour;
}

function validateHeatRecoveryEfficiency(efficiency: number): void {
  if (!Number.isFinite(efficiency) || efficiency < 0 || efficiency > 1) {
    throw new Error(
      `Invalid heat-recovery efficiency ${efficiency}. A finite value in [0, 1] is required.`
    );
  }
}

function massFlow(flowRate: CubicMetersPerHour, airState: VentilationAirState): number {
  return (getRawValue(flowRate) / 3600) * getRawValue(airState.density);
}

/**
 * C_VEN_BBIO's own volumetric heat-capacity convention.
 *
 * Table 55 declares the component flows in m³/h and Hvent in W/K. Its
 * Eqs. 377 and 379 explicitly use 0.34 with those same volumetric flows;
 * Eq. 382's printed Cpa symbol is therefore read through this in-component,
 * dimensionally complete convention rather than through the separate
 * hourly mass-flow path of Eqs. 333-335.
 */
const CONVENTIONAL_BBIO_VOLUMETRIC_HEAT_CAPACITY_W_PER_M3H_K = 0.34;

export class VentilationCalculator {
  /** Eq. 333 stream contribution: H = Q/3600 × rho × (Ca + Cv*omega). */
  static calculateAirRenewalCoefficient(
    flowRate: CubicMetersPerHour,
    airState: VentilationAirState,
    humidityRatio: VentilationHumidityRatio
  ): ThermalConductance {
    const cpHumid =
      VENTILATION_CONSTANTS.AIR_SPECIFIC_HEAT +
      VENTILATION_CONSTANTS.WATER_VAPOR_SPECIFIC_HEAT * getRawValue(humidityRatio);
    return wattsPerKelvin(massFlow(flowRate, airState) * cpHumid);
  }

  /**
   * RC-network convention for one exterior stream.
   *
   * This is deliberately named as an adapter quantity: Eq. 333's gross
   * coefficient is represented separately and heat recovery belongs in the
   * stream's entering-air temperature.
   */
  static calculateExteriorReferencedAirRenewalCoefficient(
    flowRate: CubicMetersPerHour,
    heatRecoveryEfficiency: number,
    airState: VentilationAirState,
    humidityRatio: VentilationHumidityRatio
  ): ThermalConductance {
    validateHeatRecoveryEfficiency(heatRecoveryEfficiency);
    return wattsPerKelvin(
      getRawValue(this.calculateAirRenewalCoefficient(flowRate, airState, humidityRatio)) *
        (1 - heatRecoveryEfficiency)
    );
  }

  /**
   * Annexe III Eq. 382 C_VEN_BBIO output for the conventional supply flow.
   * Fixed epsilon is owned here so a caller cannot substitute project-system
   * efficiency into Th-B reporting.
   */
  static calculateConventionalBbioHventCoefficient(
    conventionalSupplyFlow: CubicMetersPerHour
  ): ThermalConductance {
    return wattsPerKelvin(
      getRawValue(conventionalSupplyFlow) *
        CONVENTIONAL_BBIO_VOLUMETRIC_HEAT_CAPACITY_W_PER_M3H_K *
        (1 - VENTILATION_CONSTANTS.THB_HEAT_RECOVERY_EFFICIENCY)
    );
  }

  /**
   * Official-tool installed-system `deperVMC` diagnostic convention.
   *
   * This gross, weather-independent display quantity intentionally has no
   * heat-recovery factor. It is neither Eq. 333 Hgei nor Eq. 382 Hvent.
   */
  static calculateInstalledSystemGrossHthDiagnostic(
    installedSystemFlow: CubicMetersPerHour
  ): ThermalConductance {
    const rhoCpPerHour =
      (getRawValue(REFERENCE_AIR_DENSITY) * VENTILATION_CONSTANTS.AIR_SPECIFIC_HEAT) / 3600;
    return wattsPerKelvin(getRawValue(installedSystemFlow) * rhoCpPerHour);
  }

  /**
   * Exact adapter for RC solvers whose envelope limbs share one weather node.
   *
   * Adding this power to the air node changes only
   * Hgei·(theta_i-theta_e) into Hgei·(theta_i-theta_ei,eq); Hgem and Hges
   * remain bound to the true weather exterior.
   */
  static calculateEnteringAirBoundaryGain(
    hourlyAirRenewalCoefficient: ThermalConductance,
    equivalentEnteringAirTemperature: Temperature,
    weatherExteriorTemperature: Temperature
  ): Power {
    return watts(
      getRawValue(hourlyAirRenewalCoefficient) *
        (getRawValue(equivalentEnteringAirTemperature) -
          getRawValue(weatherExteriorTemperature))
    );
  }

  /** Eq. 378-380 sensible heat-recovery supply temperature. */
  static calculateSupplyTemperature(
    outdoorTemp: Celsius,
    indoorTemp: Celsius,
    efficiency: number
  ): Celsius {
    validateHeatRecoveryEfficiency(efficiency);
    const outdoor = getRawValue(outdoorTemp);
    return celsius(outdoor + efficiency * (getRawValue(indoorTemp) - outdoor));
  }

  static calculateEnthalpyFlow(
    totalMassFlow: number,
    temperatureDifference: number,
    humidityRatio: VentilationHumidityRatio
  ): number {
    const cpHumid =
      VENTILATION_CONSTANTS.AIR_SPECIFIC_HEAT +
      VENTILATION_CONSTANTS.WATER_VAPOR_SPECIFIC_HEAT * getRawValue(humidityRatio);
    return totalMassFlow * cpHumid * temperatureDifference;
  }

  static calculateEquivalentTemperature(airStreams: AirStream[]): Celsius {
    if (airStreams.length === 0) {
      throw new Error(
        'Equivalent entering-air temperature requires at least one non-zero air stream.'
      );
    }

    let totalEnthalpyFlow = 0;
    let totalHeatCapacityFlow = 0;
    for (const stream of airStreams) {
      const cpHumid =
        VENTILATION_CONSTANTS.AIR_SPECIFIC_HEAT +
        VENTILATION_CONSTANTS.WATER_VAPOR_SPECIFIC_HEAT * getRawValue(stream.humidityRatio);
      totalEnthalpyFlow += stream.massFlow * cpHumid * getRawValue(stream.temperature);
      totalHeatCapacityFlow += stream.massFlow * cpHumid;
    }
    if (!Number.isFinite(totalHeatCapacityFlow) || totalHeatCapacityFlow <= 0) {
      throw new Error(
        `Equivalent entering-air temperature requires positive heat-capacity flow; got ${totalHeatCapacityFlow}.`
      );
    }
    return celsius(totalEnthalpyFlow / totalHeatCapacityFlow);
  }

  /** Eqs255/256: dry opening density carries actual exterior temperature/water. */
  static createNaturalOpeningStream(
    flowRate: CubicMetersPerHour, externalAir: HumidityAwareAirState<'external'>
  ): AirStream & { type: 'natural' } {
    const airState = createNaturalOpeningExternalAirState(externalAir.temperature);
    return { type: 'natural', flowRate, temperature: externalAir.temperature,
      humidityRatio: externalAir.humidityRatio, airState, massFlow: massFlow(flowRate, airState) };
  }

  static calculateVentilationState(
    config: VentilationThermalConfig,
    externalAir: HumidityAwareAirState<'external'>,
    indoorTemp: Celsius,
    additionalFlows: AdditionalVentilationFlows
  ): VentilationState {
    validateHeatRecoveryEfficiency(config.heatRecoveryEfficiency);
    if (
      externalAir.role !== 'external' ||
      !isZoneAirDensityConvention(externalAir.densityConvention) ||
      externalAir.sourceEquation !== '131'
    ) {
      throw new Error('Ventilation requires an Annexe III §5.6 Eq. 131 external-air state.');
    }

    const humidityRatio = externalAir.humidityRatio;
    const supplyTemperature = this.calculateSupplyTemperature(
      externalAir.temperature,
      indoorTemp,
      config.heatRecoveryEfficiency
    );
    // §6.1 Eq. 381: Bbio supply humidity equals exterior humidity. Eq. 133
    // therefore consumes the calculated supply temperature and explicit we.
    const supplyAir = createSupplyAirStateFromExternal(supplyTemperature, externalAir);
    const mechanicalStream: AirStream = {
      type: 'mechanical',
      flowRate: config.flowRate,
      temperature: supplyTemperature,
      airState: supplyAir,
      humidityRatio,
      massFlow: massFlow(config.flowRate, supplyAir),
    };
    const naturalStream = this.createNaturalOpeningStream(additionalFlows.natural, externalAir);
    const naturalOpeningAir = naturalStream.airState;
    const infiltrationStream: AirStream = {
      type: 'infiltration',
      flowRate: additionalFlows.infiltration,
      temperature: externalAir.temperature,
      airState: externalAir,
      humidityRatio,
      massFlow: massFlow(additionalFlows.infiltration, externalAir),
    };

    const mechanicalAirRenewal = this.calculateAirRenewalCoefficient(
      mechanicalStream.flowRate,
      supplyAir,
      humidityRatio
    );
    const naturalAirRenewal = this.calculateAirRenewalCoefficient(
      naturalStream.flowRate,
      naturalOpeningAir,
      humidityRatio
    );
    const infiltrationAirRenewal = this.calculateAirRenewalCoefficient(
      infiltrationStream.flowRate,
      externalAir,
      humidityRatio
    );

    const mechanicalCoefficient = getRawValue(mechanicalAirRenewal);
    const naturalCoefficient = getRawValue(naturalAirRenewal);
    const infiltrationCoefficient = getRawValue(infiltrationAirRenewal);

    return {
      mechanicalVentilation: mechanicalStream,
      naturalVentilation: naturalStream,
      infiltration: infiltrationStream,
      totalMassFlow:
        mechanicalStream.massFlow + naturalStream.massFlow + infiltrationStream.massFlow,
      hourlyAirRenewalCoefficient: wattsPerKelvin(
        mechanicalCoefficient + naturalCoefficient + infiltrationCoefficient
      ),
      exteriorReferencedAirRenewalCoefficient: wattsPerKelvin(
        getRawValue(
          this.calculateExteriorReferencedAirRenewalCoefficient(
            mechanicalStream.flowRate,
            config.heatRecoveryEfficiency,
            supplyAir,
            humidityRatio
          )
        ) +
          naturalCoefficient +
          infiltrationCoefficient
      ),
    };
  }

  static calculateVentilation(
    config: VentilationThermalConfig,
    externalAir: HumidityAwareAirState<'external'>,
    indoorTemp: Celsius,
    additionalFlows: AdditionalVentilationFlows
  ): VentilationResults {
    const state = this.calculateVentilationState(config, externalAir, indoorTemp, additionalFlows);
    const streams = [
      state.mechanicalVentilation,
      state.naturalVentilation,
      state.infiltration,
    ].filter((stream) => stream.massFlow > 0);
    const equivalentTemperature = this.calculateEquivalentTemperature(streams);
    const enthalpyFlow = this.calculateEnthalpyFlow(
      state.totalMassFlow,
      getRawValue(equivalentTemperature) - getRawValue(indoorTemp),
      externalAir.humidityRatio
    );
    const supplyAir = state.mechanicalVentilation.airState;
    const naturalOpeningAir = state.naturalVentilation.airState;

    return {
      hourlyAirRenewalCoefficient: state.hourlyAirRenewalCoefficient,
      exteriorReferencedAirRenewalCoefficient:
        state.exteriorReferencedAirRenewalCoefficient,
      supplyAirTemperature: state.mechanicalVentilation.temperature,
      massFlow: state.totalMassFlow,
      totalMassFlow: state.totalMassFlow,
      enthalpyFlow: watts(enthalpyFlow),
      equivalentTemperature,
      naturalVentilationFlow: additionalFlows.natural,
      rawFlows: {
        mechanicalSupplyFlow: config.flowRate,
        ...(config.extractFlowRate === undefined
          ? {}
          : { mechanicalExtractFlow: config.extractFlowRate }),
        naturalFlow: additionalFlows.natural,
        infiltrationFlow: additionalFlows.infiltration,
        heatRecoveryEfficiency: config.heatRecoveryEfficiency,
        airStates: {
          external: toAirStateDiagnostic(externalAir),
          supply: toAirStateDiagnostic(supplyAir),
          naturalOpening: toAirStateDiagnostic(naturalOpeningAir),
        },
      },
    };
  }

  /** Th-B convenience entry point with every physical input explicit. */
  static calculateThBVentilation(
    conventionalFlows: Pick<ResidentialBbioVentilationFlows, 'supply' | 'extract'>,
    externalAir: HumidityAwareAirState<'external'>,
    indoorTemp: Celsius,
    additionalFlows: AdditionalVentilationFlows
  ): VentilationResults {
    const result = this.calculateVentilation(
      {
        flowRate: conventionalFlows.supply,
        extractFlowRate: conventionalFlows.extract,
        // REQ-009: fixed by Annexe II §5.2.1 and Annexe III Table 55.
        // Keeping the selection inside the regulatory entry point prevents a
        // caller from reintroducing project-system efficiency into Th-B.
        heatRecoveryEfficiency: VENTILATION_CONSTANTS.THB_HEAT_RECOVERY_EFFICIENCY,
      },
      externalAir,
      indoorTemp,
      additionalFlows
    );
    return {
      ...result,
      conventionalBbioHventCoefficient: this.calculateConventionalBbioHventCoefficient(
        conventionalFlows.supply
      ),
    };
  }
}
