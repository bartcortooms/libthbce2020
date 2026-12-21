/**
 * Internal gains types for Th-BCE 2020
 * Source: Annexe III Section 4.1 and 7.1
 */

/**
 * Internal heat gain components
 */
import type { Power } from '../../utils/units.js';

export interface InternalGains {
  occupancy: Power; // Heat from occupants (W)
  equipment: Power; // Heat from equipment/appliances (W)
  lighting: Power; // Heat from lighting (W)
  total: Power; // Total internal gains (W)
}

/**
 * Source-shaped internal gains before the group-level thermal-node routing.
 *
 * REQ-035: Annexe III §4.1.3.6.4/.5 and §7.1.3.7 first distinguish emitted
 * convective and radiative power. Equations 347–350 then route the radiative
 * power with the receiving group's geometry; they are not a zone-level fixed
 * surface/mass split.
 */
export interface InternalGainDistribution {
  convective: Power; // Convective portion (W)
  radiative: Power; // Radiative portion before Eq. 347/348 routing (W)
}

/**
 * Occupancy parameters.
 *
 * Occupant gains follow Annexe III Eq. 37/39/40: the schedule's effective
 * occupancy factor (p_occ × t_occ) scales the number of occupants, and
 * each occupant emits the full-presence rates below. The conventional
 * sleep outputs (63 W, 0,0385 kg/h — §2.1.1.2) are NOT separate inputs:
 * they are exactly the t_occ = 0,7 sleep factor times the awake rates.
 */
export interface OccupancyParams {
  density: number; // Occupant density (persons/m²)
  heatGainAwake: number; // Q_max_occ: heat gain per person at full presence (W/person)
  humidityAwake: number; // ω_max_occ: humidity production at full presence (kg/h/person)
}

/**
 * Equipment parameters.
 *
 * Annexe III §4.1.3.6.5 Eq. 41: φ_int = A × Q_max_proc × (t_ch^a · t_ch^s).
 * The schedule's `equipmentRate` IS the t_ch ratio, a direct multiplier of
 * the single nominal power density — the conventional low states are
 * ratio products (residential 0,2 × 5,7 = 1,14 W/m²; Bureaux bureau standard
 * 0,111 × 16 = 1,776 W/m²; REQ-007/REQ-039), not a second power input.
 */
export interface EquipmentParams {
  powerDensityNominal: number; // Q_max_proc: nominal equipment power density (W/m²)
}

/**
 * Lighting parameters
 */
export interface LightingParams {
  powerDensity: number; // Installed power density (W/m²)
  convectiveFraction: number; // Fraction of heat that is convective
  radiativeFraction: number; // Fraction of heat that is radiative
}

/**
 * Schedule value for a specific hour
 */
export interface ScheduleValue {
  /**
   * Effective occupancy gain factor (0-1). For the residential schedule
   * this is the Eq. 37 product p_occ × t_occ — NOT the boolean zone
   * occupancy; control consumers use ResidentialSchedule.isZoneOccupied.
   */
  occupancyRate: number;
  /** t_ch: 0-1 equipment ratio — direct multiplier of Q_max_proc (Eq. 41) */
  equipmentRate: number;
  /** 0-1 lighting authorization/control factor */
  lightingControl: number;
}

/**
 * Weekly schedule (7 days × 24 hours). Read-only: the residential table is
 * shared by every schedule instance.
 */
export type WeeklySchedule = readonly (readonly Readonly<ScheduleValue>[])[];

/**
 * Annual schedule interface
 */
export interface AnnualSchedule {
  getSchedule(dayOfYear: number, hour: number): ScheduleValue;
  isVacation(dayOfYear: number): boolean;
}

/**
 * Internal gains configuration for a zone
 */
export interface InternalGainsConfig {
  occupancy: OccupancyParams;
  equipment: EquipmentParams;
  lighting: LightingParams;
  schedule: AnnualSchedule;
}

/**
 * Standard residential occupancy. Offices require the nominal density of
 * each room type (Annexe III ch. 15, REQ-039).
 * @source ✅ Annexe III §2.1.1.2 and ch. 15 maison individuelle local table
 * @units Various - see individual properties
 */
export const STANDARD_OCCUPANCY: Record<string, OccupancyParams> = {
  RESIDENTIAL: {
    /**
     * Occupant density
     * @source ✅ Annexe III, Section 4.1, Tableau 10 - "0.04 pers/m²"
     * @units persons/m²
     */
    density: 0.04,
    /**
     * Heat gain per person when awake
     * @source ✅ Annexe III, Section 4.1, Tableau 10 - "90 W/pers"
     * @units W/person
     */
    heatGainAwake: 90,
    /**
     * Humidity production when awake
     * @source ✅ Annexe III, Section 4.1, Tableau 10 - "0.055 kg/h/pers"
     * @units kg/h/person
     */
    humidityAwake: 0.055,
  },
};

/**
 * Standard equipment parameters — habitation family only (REQ-007). The
 * Bureaux locals' nominals (16 W/m² bureau standard, 10 W/m² salle de
 * réunion, 0 elsewhere) follow the separate ch. 15 office tables.
 * @source ✅ Annexe III §2.1.1.3 and ch. 15 maison individuelle local table
 * @units W/m² - power density values
 */
export const STANDARD_EQUIPMENT: Record<string, EquipmentParams> = {
  RESIDENTIAL: {
    /**
     * Nominal Q_max_proc for maison individuelle/logement collectif.
     * @source ✅ Annexe III §2.1.1.3 + ch. 15 local table - REQ-007:
     * 5,7 W/m² occupied; the 1,14 W/m² unoccupied value is the schedule's
     * t_ch = 0,2 low state × 5,7 (Eq. 41), not a second input.
     */
    powerDensityNominal: 5.7, // W/m²
  },
};

/**
 * Residential lighting parameters (REQ-008). Office lighting uses Eq. 782
 * and the per-room entries of Table 79 in §7.1.3.1.
 * @source ✅ Annexe III §7.1.3.1 Eq. 781 and §7.1.3.7
 * @units W/m² for power density, dimensionless fractions for heat distribution
 */
export const STANDARD_LIGHTING: Record<string, LightingParams> = {
  RESIDENTIAL: {
    /**
     * Lighting power density for residential buildings (Th-B).
     * @source ✅ REQ-008: Pecl_tot = 1 W/m² per Annexe III §7.1.3
     * Eq. 781. The conventional 1.4 W/m² in Annexe II does not apply to Th-B.
     * @units W/m²
     */
    powerDensity: 1.0,
    /**
     * Convective fraction of lighting heat gain
     * @source 🔧 Engineering assumption - typical 50/50 split
     * @units fraction (0-1)
     */
    convectiveFraction: 0.5,
    /**
     * Radiative fraction of lighting heat gain
     * @source 🔧 Engineering assumption - typical 50/50 split
     * @units fraction (0-1)
     */
    radiativeFraction: 0.5,
  },
};

/**
 * Gain distribution fractions
 * @source 🔧 Engineering assumption - gain distribution to thermal nodes
 * @units dimensionless fractions (0-1)
 */
export const GAIN_DISTRIBUTION = {
  /**
   * Solar gain distribution to thermal nodes
   * @source 🔧 Engineering assumption based on similar standards
   * REQ-018: Should use area-based calculation per specification equations 349-352
   */
  SOLAR: {
    /**
     * Solar gain fraction direct to air (convective)
     * @source ✅ Specified in Formula 346 and parameter table page 292
     * @units fraction (0-1)
     */
    fsa: 0.1,
    /**
     * Solar gain fraction to surface node (radiative)
     * @source 🔧 REQ-018: Should be calculated from areas per Equation 351
     * @units fraction (0-1)
     */
    frsd: 0.45,
    /**
     * Solar gain fraction to mass node (radiative)
     * @source 🔧 REQ-018: Should be calculated from areas per Equation 352
     * @units fraction (0-1)
     */
    frmd: 0.45,
  },
};
