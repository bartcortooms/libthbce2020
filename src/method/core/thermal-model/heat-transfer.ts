/**
 * Heat transfer coefficient calculations for Th-BCE 2020
 */

import { HeatTransferCoefficients, ThermalGroup } from '../types.js';
import { THERMAL_CONSTANTS, CONVENTIONAL_VALUES, PHYSICAL_CONSTANTS } from '../../utils/constants.js';
import { resolveGroupDailyInertia } from '../building/thermal-inertia.js';
import {
  Temperature,
  ThermalConductance,
  WattsPerSquareMeterKelvin,
  ThermalCapacityPerArea,
  Power,
  celsiusToKelvin,
  wattsPerKelvin,
  wattsPerSquareMeterKelvin,
  watts,
  getRawValue,
  kilojoulesPerKelvinSquareMeter,
} from '../../utils/units.js';
import { logger } from '../../utils/logger.js';
import {
  calculateEnvelopeTransmission,
  type EnvelopeTransmissionComponent,
  type EnvelopeTransmissionCoefficients,
} from './envelope-transmission.js';

/** Envelope transmission sums per frozen component list; see calculateExternalHeatTransfer. */
const envelopeTransmissionByComponents = new WeakMap<
  readonly EnvelopeTransmissionComponent[],
  EnvelopeTransmissionCoefficients
>();

export class HeatTransferCalculator {
  /**
   * Calculate all heat transfer coefficients for a thermal group
   */
  static calculateCoefficients(
    group: ThermalGroup,
    envelopeComponents: readonly EnvelopeTransmissionComponent[],
    ventilationHeatLoss: ThermalConductance
  ): HeatTransferCoefficients {
    const { area, inertiaClass, customInertia } = group;

    // Get inertia parameters
    const { Amq_surf, Cmq_surf } = this.getInertiaParameters(group.id, inertiaClass, customInertia);
    const areaValue = getRawValue(area);
    if (!Number.isFinite(areaValue) || areaValue <= 0) {
      throw new Error(`Group '${group.id}': Eq317 requires finite positive area; received ${areaValue}.`);
    }
    const Amq = Amq_surf * areaValue;
    if (!Number.isFinite(Amq) || (Amq_surf > 0 && Amq === 0)) {
      throw new Error(`Group '${group.id}': positive Amq_surf lost or unrepresentable in Eq317 area scaling (Amq=${Amq}).`);
    }

    /**
     * Calculate internal surface area
     * @source ✅ Annexe III, Section 5.21.2 (Tableau 52) and §5.21.3.2
     * Eq. 313 - Atparois = 4.5 × Agr
     */
    const Atparois = CONVENTIONAL_VALUES.totalInternalSurfaceRatio * getRawValue(area);

    /**
     * Internal heat transfer coefficients
     * @source ✅ Annexe III, Section 5.21.3.4 - his = hci + hrs (Eq. 324)
     * @source ✅ Annexe III, Section 5.21.3.4 - Hgis formula (Eq. 323)
     * @source ✅ Annexe III, Section 5.21.3.4 - Hgmqs = his × Amq (Eq. 326)
     */
    const his = THERMAL_CONSTANTS.hci + THERMAL_CONSTANTS.hrs;
    const Hgis = wattsPerKelvin(Atparois / (1 / THERMAL_CONSTANTS.hci - 1 / his));
    const Hgmqs = wattsPerKelvin(his * Amq);

    // Air renewal heat transfer (ventilation + infiltration)
    const Hgei = ventilationHeatLoss;

    // External heat transfer
    const { HTH_k, HTH_pt, HTH_b } = this.calculateExternalHeatTransfer(envelopeComponents);
    // Eq. 340: HTH = HTH_pt + HTH_k.
    const HTH_total = wattsPerKelvin(getRawValue(HTH_k) + getRawValue(HTH_pt));

    // External to mass coefficient
    // Check for invalid calculation
    const hthValue = getRawValue(HTH_total);
    const hmqsValue = getRawValue(Hgmqs);

    if (!Number.isFinite(hthValue)) {
      throw new Error(`Invalid HTH_total: ${hthValue} W/K. Check envelope components.`);
    }

    if (!Number.isFinite(hmqsValue) || (Amq_surf > 0 && hmqsValue <= 0)) {
      throw new Error(`Invalid Hgmqs: ${hmqsValue} W/K from positive exchange area. Check Eq326 scaling.`);
    }

    // AMB-013: E=HTH*M/(M-HTH), kappa=M/(M-HTH) at declared M=0, finite HTH!=0.
    // Only this producer has both the authored zero and assembled HTH. Retain
    // that information instead of asking downstream consumers to infer 0/0.
    let zeroExchangeArea: HeatTransferCoefficients['zeroExchangeArea'];
    if (Amq_surf === 0) {
      const capacity = getRawValue(Cmq_surf) * areaValue * 1000;
      if (getRawValue(Cmq_surf) <= 0 || !Number.isFinite(capacity) || capacity <= 0 || hthValue === 0) {
        throw new Error(
          `Group '${group.id}': unsupported zero exchange-area thermal domain; requires ` +
            `positive representable Cmq and finite nonzero HTH (Cmq=${capacity} J/K, HTH=${hthValue} W/K). ` +
            'Table52 permits the declaration but does not supply a generic joint-zero full-state result.'
        );
      }
      zeroExchangeArea = {
        HTH: HTH_total,
        opaqueSourceMultiplier: hmqsValue / (hmqsValue - hthValue),
      };
    }

    // Eq. 341: Hges is the complete bay transmission path.
    const Hges = HTH_b;

    /**
     * Calculate Hgem using the exact formula from the specification.
     * @source ✅ Annexe III, Section 5.21.3.6 Eq. 339
     * Hgem = 1 / (1/HTH - 1/Hgmqs)
     * This represents the external-to-mass heat transfer coefficient
     * AMB-013: signed positive-M branches retain the coupled identities
     * kappa=M/(M-T), E=T*kappa. Reconstructing 1+E/M can lose a represented
     * source factor. For 0 ≤ T < M, compute T × M/(M − T). The case T = M is singular.
     */
    const massSource: Pick<HeatTransferCoefficients, 'Hgem' | 'eq339Coupling'> = zeroExchangeArea === undefined
      ? this.calculateExteriorMassSource(HTH_total, Hgmqs)
      : { Hgem: wattsPerKelvin(0) };
    const { Hgem, eq339Coupling } = massSource;

    // Validate heat transfer coefficients by checking raw values

    // AMB-013: Eq. 126 signed b_therm produces signed effective exterior
    // coefficients. Physical internal/ventilation conductances retain their
    // non-negative domain; the exact centered solver validates solvability.
    const rawCoeffs = {
      Hgis: getRawValue(Hgis),
      Hgmqs: getRawValue(Hgmqs),
      Hgei: getRawValue(Hgei),
      Hgem: getRawValue(Hgem),
      Hges: getRawValue(Hges),
    };

    for (const [name, value] of Object.entries(rawCoeffs)) {
      if (!Number.isFinite(value) || ((name === 'Hgis' || name === 'Hgmqs' || name === 'Hgei') && value < 0)) {
        throw new Error(
          `Unsupported RC conductance ${name}=${value} W/K after exact b_therm assembly. ` +
            'Check the source-defined buffer-space factors and group attribution.'
        );
      }
    }

    // Total heat transfer should be reasonable
    const totalHT = rawCoeffs.Hgei + rawCoeffs.Hgem + rawCoeffs.Hges;
    if (totalHT > 10000) {
      logger.warn(`Very large total heat transfer: ${totalHT} W/K`);
    }

    return {
      Hgis,
      Hgmqs,
      Hgei,
      Hgem,
      Hges,
      ...(zeroExchangeArea === undefined ? {} : { zeroExchangeArea }),
      ...(eq339Coupling === undefined ? {} : { eq339Coupling }),
    };
  }

  /** Exact Eq. 210/295/304 assembly; declared U-values are consumed directly. */
  static calculateExternalHeatTransfer(
    components: readonly EnvelopeTransmissionComponent[]
  ): EnvelopeTransmissionCoefficients {
    // Eqs. 210, 295 and 304 depend only on the envelope. Cache their sums by
    // component list when the list and each of its entries are frozen.
    if (!Object.isFrozen(components)) return calculateEnvelopeTransmission(components);
    let coefficients = envelopeTransmissionByComponents.get(components);
    if (coefficients === undefined) {
      coefficients = Object.freeze(calculateEnvelopeTransmission(components));
      envelopeTransmissionByComponents.set(components, coefficients);
    }
    return coefficients;
  }

  /** Coupled positive-M source terms for Th-B, Th-C and Th-D. */
  static calculateExteriorMassSource(
    hth: ThermalConductance,
    hmqs: ThermalConductance
  ): Pick<HeatTransferCoefficients, 'Hgem' | 'eq339Coupling'> {
    const Hgem = this.calculateExteriorMassCoefficient(hth, hmqs);
    const mass = getRawValue(hmqs);
    const source = getRawValue(hth);
    if (source < 0 || source > mass) {
      return { Hgem, eq339Coupling: { HTH: hth, opaqueSourceMultiplier: mass / (mass - source) } };
    }
    return { Hgem };
  }

  /** Stable algebraic evaluation of Annexe III Eq. 339. */
  static calculateExteriorMassCoefficient(
    hth: ThermalConductance,
    hmqs: ThermalConductance
  ): ThermalConductance {
    const hthValue = getRawValue(hth);
    const hmqsValue = getRawValue(hmqs);
    if (!Number.isFinite(hthValue)) {
      throw new Error(`Eq. 339 requires finite HTH; received ${hthValue} W/K.`);
    }
    if (!Number.isFinite(hmqsValue) || hmqsValue <= 0) {
      throw new Error(`Eq. 339 requires finite Hgmqs > 0; received ${hmqsValue} W/K.`);
    }
    // Stable equivalent algebra extends Eq. 339 continuously to the valid
    // source boundary HTH=0 without evaluating the reciprocal 1/HTH form.
    if (hthValue === 0) {
      return wattsPerKelvin(0);
    }
    if (hthValue === hmqsValue) {
      throw new Error(
        `Unsupported Eq. 339 domain: HTH=${hthValue} W/K must differ from ` +
          `Hgmqs=${hmqsValue} W/K. The specified denominator is zero here; ` +
          'no non-spec fallback coefficient will be substituted.'
      );
    }

    const signed = hthValue < 0 || hthValue > hmqsValue;
    let hgemValue: number;
    if (signed) {
      // Evaluate Eqs. 339 and 344 together. The product HTH × Hgmqs can underflow,
      // and computing kappa as 1 + E/M can lose precision by cancellation.
      const kappa = hmqsValue / (hmqsValue - hthValue);
      if (!Number.isFinite(kappa) || kappa === 0 || (hthValue < 0 ? kappa <= 0 : kappa >= 0)) {
        throw new Error(`Eq. 339/344 cannot represent the signed source multiplier ${kappa} from HTH=${hthValue}, Hgmqs=${hmqsValue}.`);
      }
      hgemValue = hthValue * kappa;
    } else {
      // Preserve the ordinary 0<T<M arithmetic, including its explicit
      // numerical-support refusal if a nonzero coefficient is lost.
      hgemValue = (hthValue * hmqsValue) / (hmqsValue - hthValue);
    }
    if (!Number.isFinite(hgemValue) || hgemValue === 0 || (signed && hgemValue >= 0)) {
      throw new Error(
        `Eq. 339 produced invalid Hgem=${hgemValue} W/K from HTH=${hthValue}, Hgmqs=${hmqsValue}. ` +
          'Nonzero HTH with positive Hgmqs requires a represented nonzero coefficient.'
      );
    }
    return wattsPerKelvin(hgemValue);
  }

  /**
   * Get inertia parameters for a given class
   */
  private static getInertiaParameters(
    groupId: string,
    inertiaClass: number,
    customInertia?: { Amq_surf: number; Cmq_surf: ThermalCapacityPerArea }
  ): { Amq_surf: number; Cmq_surf: ThermalCapacityPerArea } {
    // resolveGroupDailyInertia is the single Tableau 52/53 gate shared with
    // the Eq. 320 capacity construction and the Eqs. 351/352 solar split, so
    // one run can no longer carry two different Amq. The previous local copy
    // of Tableau 53 could drift from it, and its `|| classParams[3]` silently
    // sold class 0 without customInertia as MEDIUM (NO SILENT DEFAULTS).
    const { amqSurf, cmqSurf } = resolveGroupDailyInertia({
      id: groupId,
      inertiaClass,
      ...(customInertia === undefined ? {} : { customInertia }),
    });

    return {
      Amq_surf: amqSurf,
      Cmq_surf: kilojoulesPerKelvinSquareMeter(cmqSurf),
    };
  }

  /**
   * Calculate radiative heat transfer to sky
   * Returns power flux in W/m² (positive = heat gain from sky)
   */
  static calculateSkyRadiation(
    surfaceTemp: Temperature,
    skyTemp: Temperature,
    emissivity: number = 0.9
  ): Power {
    const σ = PHYSICAL_CONSTANTS.stefanBoltzmann;
    // Convert Celsius to Kelvin for Stefan-Boltzmann equation
    const Ts = celsiusToKelvin(surfaceTemp);
    const Tsky = celsiusToKelvin(skyTemp);

    // Stefan-Boltzmann: q = ε·σ·(Tsky⁴ - Ts⁴)
    // Note: getRawValue is safe here as Kelvin is already validated
    const flux = emissivity * σ * (Math.pow(getRawValue(Tsky), 4) - Math.pow(getRawValue(Ts), 4));

    return watts(flux);
  }

  /**
   * Calculate convective heat transfer coefficient for internal surfaces
   * Based on temperature difference
   */
  static calculateInternalConvection(
    orientation: 'horizontal_up' | 'horizontal_down' | 'vertical',
    deltaT: number
  ): WattsPerSquareMeterKelvin {
    // Simplified correlations
    let hc: number;
    if (orientation === 'horizontal_up' && deltaT > 0) {
      hc = 1.5 * Math.pow(Math.abs(deltaT), 0.25);
    } else if (orientation === 'horizontal_down' && deltaT < 0) {
      hc = 0.7 * Math.pow(Math.abs(deltaT), 0.25);
    } else {
      hc = THERMAL_CONSTANTS.hci; // Default vertical value
    }
    return wattsPerSquareMeterKelvin(hc);
  }
}
