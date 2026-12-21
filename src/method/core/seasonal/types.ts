/**
 * Type definitions for seasonal determination in Th-BCE 2020
 */

export enum SeasonType {
  COOLING = 1, // Aut_fr = 1, Aut_ch = 0
  MID_SEASON = 2, // Aut_fr = 0, Aut_ch = 0
  HEATING = 3, // Aut_fr = 0, Aut_ch = 1
  MIXED = 4, // Aut_fr = 1, Aut_ch = 1
}

export interface SeasonalAuthorization {
  heatingAuthorized: boolean; // Aut_ch
  coolingAuthorized: boolean; // Aut_fr
  seasonType: SeasonType;
}

/**
 * Annexe III §4.6.3.4.1: latest start/end assignments from observed own-season
 * transitions. Undefined means no transition was observed in consecutive
 * recorded days; the text prescribes no missing-date sentinel. A season may
 * already be active at the start or remain active at the end of the history.
 */
export interface OwnSeasonDates {
  readonly heatingStartDay: number | undefined;
  readonly heatingEndDay: number | undefined;
  readonly coolingStartDay: number | undefined;
  readonly coolingEndDay: number | undefined;
}

export interface DegreeHours {
  heating: number; // °C·h - Degree-hours for heating
  cooling: number; // °C·h - Degree-hours for cooling
}

export interface DegreeHoursResult {
  hourly: DegreeHours; // Current hour's degree-hours
  daily: DegreeHours; // Accumulated for current day
  cumulative: DegreeHours; // Total since January 1
}

export interface SeasonalStatus {
  authorization: SeasonalAuthorization;
  degreeHours: DegreeHoursResult;
  rollingAverage: {
    heating: number; // 4-week rolling average
    cooling: number; // 4-week rolling average
  };
  seasonStartDay?: number; // Day when current season started
  inTransition: boolean; // Whether in 4-week transition period
}
