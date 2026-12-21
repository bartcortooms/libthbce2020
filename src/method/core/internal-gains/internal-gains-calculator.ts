/**
 * Internal gains calculator for Th-BCE 2020
 * Calculates heat gains from occupants, equipment, and lighting
 */

import {
  InternalGains,
  InternalGainDistribution,
  InternalGainsConfig,
  ScheduleValue,
} from './types.js';
import { watts } from '../../utils/units.js';

/**
 * α_conv of Annexe III Eq. 39 and Eq. 41 (§4.1.3.6.4 / §4.1.3.6.5): the
 * convective share of occupant and equipment gains.
 * @source ✅ Annexe III §4.1.2 Tableau 3 « α_conv | Part des apports
 * internes sous forme convective (conventionnel) | Réel | 0 | 1 | 0.5 »
 * (REQ-035).
 */
export const INTERNAL_GAIN_ALPHA_CONV = 0.5;

/**
 * Split emitted internal gains into their source-defined convective and
 * radiative powers. REQ-035: Eq. 39/41 gains use α_conv = 0,5; §7.1.3.7
 * lighting uses its explicit Crec_ecl_conv / Crec_ecl_rad split. Eq. 347/348
 * are intentionally deferred to the receiving thermal group. Shared by the
 * residential `InternalGainsCalculator` and the Bureaux path.
 */
export function splitInternalGains(
  gains: InternalGains,
  lightingConvectiveFraction: number,
  lightingRadiativeFraction: number
): InternalGainDistribution {
  const occupancyAndEquipment =
    (gains.occupancy as unknown as number) + (gains.equipment as unknown as number);
  const lighting = gains.lighting as unknown as number;
  return {
    convective: watts(
      occupancyAndEquipment * INTERNAL_GAIN_ALPHA_CONV + lighting * lightingConvectiveFraction
    ),
    radiative: watts(
      occupancyAndEquipment * (1 - INTERNAL_GAIN_ALPHA_CONV) + lighting * lightingRadiativeFraction
    ),
  };
}

/**
 * Main internal gains calculator
 */
export class InternalGainsCalculator {
  constructor(
    private config: InternalGainsConfig,
    private floorArea: number
  ) {}

  /**
   * Calculate total internal gains for a given time.
   *
   * @param overrides.lightingFactor REQ-028 / §7.1.3.7: dimensionless
   *   multiplier replacing the schedule's lightingControl — the caller
   *   passes Iecl(h)·C1·C2(h) so the lighting heat gain equals the actual
   *   C_ECL_GR consumption (Fecl = Crec_ecl·C_ECL_GR), not the raw
   *   schedule. When omitted, the schedule's lightingControl applies.
   */
  calculateGains(
    dayOfYear: number,
    hour: number,
    overrides?: { lightingFactor?: number }
  ): InternalGains {
    // Get schedule values for this hour
    const schedule = this.config.schedule.getSchedule(dayOfYear, hour);

    // Calculate each component
    const occupancy = watts(this.calculateOccupancyGains(schedule));
    const equipment = watts(this.calculateEquipmentGains(schedule));
    const lighting = watts(this.calculateLightingGains(schedule, overrides?.lightingFactor));

    return {
      occupancy,
      equipment,
      lighting,
      total: watts(
        (occupancy as unknown as number) +
          (equipment as unknown as number) +
          (lighting as unknown as number)
      ),
    };
  }

  /**
   * Calculate heat gains from occupants.
   * @source ✅ Annexe III §4.1.3.6.3/§4.1.3.6.4 Eq. 37 + 39: the
   * schedule's effective occupancy factor (p_occ × t_occ) scales the
   * occupant count, each occupant emitting Q_max_occ = heatGainAwake.
   * The conventional sleep output (63 W, §2.1.1.2) is exactly the
   * t_occ = 0,7 sleep factor × 90 W — linear in the factor, so a
   * fractional factor can never yield the full awake output.
   */
  private calculateOccupancyGains(schedule: ScheduleValue): number {
    const { density, heatGainAwake } = this.config.occupancy;

    // N_occ = density × A × effective factor (Eq. 37); φ = N_occ × Q_max_occ (Eq. 39)
    return density * this.floorArea * schedule.occupancyRate * heatGainAwake;
  }

  /**
   * Calculate heat gains from equipment.
   * @source ✅ Annexe III §4.1.3.6.5 Eq. 41 (REQ-007):
   * φ_int = A × Q_max_proc × t_ch. The schedule's equipmentRate IS the
   * t_ch ratio: residential low state 0,2 × 5,7 = 1,14 W/m², vacation
   * annual corrector 0. Sum office equipment gains by room type.
   */
  private calculateEquipmentGains(schedule: ScheduleValue): number {
    const { powerDensityNominal } = this.config.equipment;

    return powerDensityNominal * schedule.equipmentRate * this.floorArea;
  }

  /**
   * Calculate heat gains from lighting.
   *
   * @param lightingFactorOverride when provided (REQ-028 / §7.1.3.7), it
   *   replaces the schedule's lightingControl so the heat gain tracks the
   *   C1·C2-modulated consumption C_ECL_GR instead of the raw schedule.
   */
  private calculateLightingGains(
    schedule: ScheduleValue,
    lightingFactorOverride?: number
  ): number {
    const { powerDensity } = this.config.lighting;
    const factor =
      lightingFactorOverride !== undefined ? lightingFactorOverride : schedule.lightingControl;

    return powerDensity * this.floorArea * factor;
  }

  /**
   * Split emitted internal gains into their source-defined convective and
   * radiative powers. REQ-035: Eq. 39/41 gains use alpha_conv=0.5; §7.1.3.7
   * lighting uses its explicit 0.5/0.5 recoverable split. Eq. 347/348 are
   * intentionally deferred to the receiving thermal group.
   */
  distributeGains(gains: InternalGains): InternalGainDistribution {
    const { convectiveFraction, radiativeFraction } = this.config.lighting;
    return splitInternalGains(gains, convectiveFraction, radiativeFraction);
  }

  /**
   * Get humidity production from occupants.
   * @source ✅ Annexe III §4.1.3.6.4 Eq. 40 with the Eq. 37 effective
   * factor: ω = density × A × factor × ω_max_occ. The conventional sleep
   * output (0,0385 kg/h, §2.1.1.2) is exactly 0,7 × 0,055 — carried by
   * the t_occ sleep factor, linear like the heat gains.
   */
  calculateHumidityProduction(dayOfYear: number, hour: number): number {
    const schedule = this.config.schedule.getSchedule(dayOfYear, hour);
    const { density, humidityAwake } = this.config.occupancy;

    return density * this.floorArea * schedule.occupancyRate * humidityAwake;
  }

  /**
   * Calculate average daily internal gains
   */
  calculateDailyAverage(dayOfYear: number): InternalGains {
    let totalOccupancy = 0;
    let totalEquipment = 0;
    let totalLighting = 0;

    for (let hour = 0; hour < 24; hour++) {
      const gains = this.calculateGains(dayOfYear, hour);
      totalOccupancy += gains.occupancy as unknown as number;
      totalEquipment += gains.equipment as unknown as number;
      totalLighting += gains.lighting as unknown as number;
    }

    return {
      occupancy: watts(totalOccupancy / 24),
      equipment: watts(totalEquipment / 24),
      lighting: watts(totalLighting / 24),
      total: watts((totalOccupancy + totalEquipment + totalLighting) / 24),
    };
  }

  /**
   * Calculate annual internal gains
   */
  calculateAnnualGains(): {
    occupancy: number;
    equipment: number;
    lighting: number;
    total: number;
  } {
    let annualOccupancy = 0;
    let annualEquipment = 0;
    let annualLighting = 0;

    for (let day = 1; day <= 365; day++) {
      for (let hour = 0; hour < 24; hour++) {
        const gains = this.calculateGains(day, hour);
        annualOccupancy += gains.occupancy;
        annualEquipment += gains.equipment;
        annualLighting += gains.lighting;
      }
    }

    // Convert from W·h to kWh
    return {
      occupancy: annualOccupancy / 1000,
      equipment: annualEquipment / 1000,
      lighting: annualLighting / 1000,
      total: (annualOccupancy + annualEquipment + annualLighting) / 1000,
    };
  }
}
