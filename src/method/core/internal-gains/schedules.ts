/**
 * Schedule implementations for Th-BCE 2020
 * Residential and office schedules use the hourly matrices of Annexe III ch. 15.
 */

import { AnnualSchedule, ScheduleValue, WeeklySchedule } from './types.js';
import {
  RESIDENTIAL_ZONE_OCCUPANCY_MATRIX,
  RESIDENTIAL_LOCAL_OCCUPANCY_MATRIX,
  RESIDENTIAL_EQUIPMENT_RATIO_MATRIX,
  RESIDENTIAL_LIGHTING_MATRIX,
  getResidentialZoneOccupancy,
  isVacationDay,
} from './schedule-matrices.js';

/**
 * Base class for annual schedules
 */
export abstract class BaseAnnualSchedule implements AnnualSchedule {
  protected weeklySchedule: WeeklySchedule;
  protected vacationDays: ReadonlySet<number>;

  constructor() {
    this.weeklySchedule = this.createWeeklySchedule();
    this.vacationDays = this.createVacationDays();
  }

  abstract createWeeklySchedule(): WeeklySchedule;
  abstract createVacationDays(): ReadonlySet<number>;

  getSchedule(dayOfYear: number, hour: number): ScheduleValue {
    // Get day of week (0 = Sunday, 6 = Saturday)
    const dayOfWeek = this.getDayOfWeek(dayOfYear);

    // Check if vacation
    if (this.isVacation(dayOfYear)) {
      return this.getVacationSchedule(hour);
    }

    return this.weeklySchedule[dayOfWeek][hour];
  }

  isVacation(dayOfYear: number): boolean {
    return this.vacationDays.has(dayOfYear);
  }

  protected getDayOfWeek(dayOfYear: number): number {
    // January 1st is assumed to be Monday
    // Return 0-6 where 0=Sunday, 1=Monday, etc.
    const daysSinceMonday = (dayOfYear - 1) % 7;
    // Convert to Sunday-based week
    return daysSinceMonday === 6 ? 0 : daysSinceMonday + 1;
  }

  protected getVacationSchedule(_hour: number): ScheduleValue {
    // Default vacation schedule (can be overridden)
    return {
      occupancyRate: 1.0,
      equipmentRate: 0.2,
      lightingControl: _hour >= 17 && _hour < 22 ? 1.0 : 0.0,
    };
  }
}

/**
 * Specification-compliant residential building schedule
 * @source ✅ Annexe III ch. 15 — maison individuelle / logement collectif
 * conventional scenarios, 7×24 tables for the zone p_occ and local t_occ.
 *
 * `ScheduleValue.occupancyRate` is the EFFECTIVE Eq. 37 gain factor
 * (p_occ × t_occ), NOT the boolean zone occupancy — control consumers
 * (GPM, natural ventilation, Nb_h_occ_ref, season authorization) must use
 * {@link ResidentialSchedule.isZoneOccupied} instead.
 */
export class ResidentialSchedule extends BaseAnnualSchedule {
  /**
   * The ch. 15 matrices and §4.1.3.1 calendar are independent of the building.
   * Share one immutable schedule and absence calendar across zones and hours.
   */
  createWeeklySchedule(): WeeklySchedule {
    if (sharedResidentialWeeklySchedule === undefined) {
      sharedResidentialWeeklySchedule = buildResidentialWeeklySchedule();
    }
    return sharedResidentialWeeklySchedule;
  }

  createVacationDays(): ReadonlySet<number> {
    if (sharedResidentialVacationDays === undefined) {
      sharedResidentialVacationDays = buildResidentialVacationDays();
    }
    return sharedResidentialVacationDays;
  }

  /**
   * Explicit ZONE occupancy query — Iocc_zone per Eq. 49:
   * p_occ^a(m,s) × p_occ^s(j,h), false during the December absence week.
   *
   * Control consumers (GPM i_occ, natural-ventilation iocc, Nb_h_occ_ref,
   * hourly season-authorization occupancy) MUST call this instead of
   * inferring occupation from `occupancyRate > 0`: the effective gain
   * factor and the boolean zone mask are distinct source quantities
   * (132 occupied hours vs 115,2 factor-hours per reference week).
   */
  isZoneOccupied(dayOfYear: number, hour: number): boolean {
    return getResidentialZoneOccupancy(dayOfYear, hour);
  }

  protected getVacationSchedule(_hour: number): ScheduleValue {
    // December absence week: the annual correctors are all 0 — p_occ^a
    // (zone unoccupied), t_occ^a (no occupant gains) and t_ch^a (equipment
    // annual corrector ZERO per the ch. 15 week-4 column — not the 0,2
    // unoccupied low state), and the lighting vacances factor is 0.
    return {
      occupancyRate: 0,
      equipmentRate: 0,
      lightingControl: 0,
    };
  }
}

let sharedResidentialWeeklySchedule: WeeklySchedule | undefined;
let sharedResidentialVacationDays: ReadonlySet<number> | undefined;

/**
 * Shared across instances, so a caller mutating a returned value must fail
 * loudly. (The absence-day Set cannot be frozen; it is only ever read
 * through BaseAnnualSchedule.isVacation and typed ReadonlySet.)
 */
function deepFreezeWeeklySchedule(schedule: ScheduleValue[][]): WeeklySchedule {
  for (const day of schedule) {
    for (const value of day) Object.freeze(value);
    Object.freeze(day);
  }
  return Object.freeze(schedule);
}

function buildResidentialWeeklySchedule(): WeeklySchedule {
  const schedule: ScheduleValue[][] = [];

  // WeeklySchedule rows are Sunday-based (BaseAnnualSchedule.getDayOfWeek:
  // 0 = Sunday … 6 = Saturday); the source matrices are Monday-based
  // (index 0 = source day 1 = Monday … index 6 = day 7 = Sunday).
  for (let dayOfWeek = 0; dayOfWeek < 7; dayOfWeek++) {
    const sourceDayIndex = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
    const daySchedule: ScheduleValue[] = [];

    for (let hour = 0; hour < 24; hour++) {
      daySchedule.push({
        /**
         * Effective occupancy gain factor per Eq. 37:
         * p_occ^s(j,h) × t_occ^s(j,h). The weekday daytime fractional
         * t_occ cells (0,05–0,15) are masked to 0 because the zone is
         * unoccupied (p_occ = 0) during those hours.
         */
        occupancyRate:
          RESIDENTIAL_ZONE_OCCUPANCY_MATRIX[sourceDayIndex][hour] *
          RESIDENTIAL_LOCAL_OCCUPANCY_MATRIX[sourceDayIndex][hour],
        /**
         * Equipment ratio t_ch^s(j,h) per Eq. 41 — a direct multiplier
         * of the nominal Q_max_proc (REQ-007: 5,7 W/m² residential):
         * 0,2 low state (⇒ 1,14 W/m²), 1 high state.
         */
        equipmentRate: RESIDENTIAL_EQUIPMENT_RATIO_MATRIX[sourceDayIndex][hour],
        lightingControl: RESIDENTIAL_LIGHTING_MATRIX[sourceDayIndex][hour],
      });
    }

    schedule.push(daySchedule);
  }

  return deepFreezeWeeklySchedule(schedule);
}

function buildResidentialVacationDays(): ReadonlySet<number> {
  const vacationDays = new Set<number>();

  /**
   * Conventional residential absence week.
   * @source ✅ Annexe III ch. 15 annual "facteur correctif de la
   * semaine" tables: month 12, week 4 = 0 for zone occupancy, local
   * t_occ, equipment t_ch and lighting. Under the §4.1.3.1 conventional
   * calendar (month-week vector [4,4,5,4,5,4,4,5,4,4,5,4], Monday-start
   * year) December week 4 is conventional days 358–364; day 365 is the
   * trailing Monday outside the absence week.
   */
  for (let day = 1; day <= 365; day++) {
    if (isVacationDay(day)) vacationDays.add(day);
  }

  return vacationDays;
}

/**
 * Create a constant schedule for testing
 */
export class ConstantSchedule extends BaseAnnualSchedule {
  constructor(
    private occupancyValue: number = 1.0,
    private equipmentValue: number = 1.0,
    private lightingValue: number = 1.0
  ) {
    super();
    // Re-initialize the schedule after constructor parameters are set
    this.weeklySchedule = this.createWeeklySchedule();
  }

  createWeeklySchedule(): WeeklySchedule {
    const schedule: ScheduleValue[][] = [];
    // ConstantSchedule is only used for testing, so defaults are acceptable here
    // These are not critical calculation parameters
    const constantValue: ScheduleValue = {
      occupancyRate: this.occupancyValue ?? 1.0,
      equipmentRate: this.equipmentValue ?? 1.0,
      lightingControl: this.lightingValue ?? 1.0,
    };

    for (let day = 0; day < 7; day++) {
      const daySchedule: ScheduleValue[] = [];
      for (let hour = 0; hour < 24; hour++) {
        daySchedule.push({ ...constantValue });
      }
      schedule.push(daySchedule);
    }

    return schedule;
  }

  createVacationDays(): Set<number> {
    return new Set<number>();
  }
}

/**
 * Factory function to create schedules by usage type.
 *
 * Usages 1 and 2 share a residential schedule (Annexe III ch. 15).
 * For offices (usage 16, REQ-039), use `getBureauxInternalGainsPerM2` to
 * apply each room’s occupancy and equipment ratios before aggregating gains.
 * Other usages have no schedule in this model.
 */
export function createScheduleForUsageType(usageType: number): AnnualSchedule {
  switch (usageType) {
    case 1: // Single-family house
    case 2: // Collective housing
      return new ResidentialSchedule();

    default:
      throw new Error(
        `No ScheduleValue schedule exists for usage ${usageType}: Bureaux (16) uses the ` +
          'multi-local ch. 15 scenario in bureaux-scenario.ts and enseignement (4, 5) is not ' +
          'transcribed. Placeholder schedules are not provided (NO SILENT DEFAULTS).'
      );
  }
}
