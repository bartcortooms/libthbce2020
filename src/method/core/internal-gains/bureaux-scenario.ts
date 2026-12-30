/**
 * Th-BCE 2020 conventional « Bureaux » (usage 3, Tableau 4) scenarios for the
 * Th-B path — REQ-039.
 *
 * ✅ Arrêté du 4 août 2021, Annexe III ch. 15, « RT 2012 Description des
 * scénarios - Bureaux », pp. 1385–1393. The four local tables for « Immeuble
 * de bureaux » give 16 W/m² for local 1, Noccnom = 0.42 for local 2,
 * Rat_l = 0.256 for local 3 and 0 W/m² for local 4.
 *
 * Structure (Annexe III §4.1.3.4 / §4.1.3.5): the ZONE carries qualitative
 * weekly × annual scenarios — occupation p_occ, heating/cooling p_ch = p_fr,
 * ventilation p_vent, lighting p_light (and the mobility vector, which only
 * feeds elevators/escalators/common-area lighting and is not transcribed
 * here). The LOCALS carry the quantitative gains: each local l has a default
 * area ratio Rat_l, a nominal occupant density Nocc_nom^l, an occupant
 * rate t_occ^l (weekly × annual), a nominal equipment power Q_max_proc^l with
 * its ratio t_ch^l (weekly × annual), and nominal humidity sources (0 for all
 * four office locals). Eq. 38 (§4.1.3.6.3.2):
 *
 *   N_occ^l = A_l · Nocc_nom^l · (p_occ^a × p_occ^s) · (t_occ^a · t_occ^s)
 *
 * Eq. 39/40 (§4.1.3.6.4) and Eq. 41/42 (§4.1.3.6.5) then sum the locals into
 * the group with Rat_gr^g. This module returns the sums per m² of group
 * useful area (A_l = Rat_l · A), so the caller multiplies by the group area.
 *
 * Index the matrix as matrix[dayIndex][hour]
 * with dayIndex 0 = Monday (source « jour 1 ») … 6 = Sunday (« jour 7 »),
 * and hour 0–23 = source scenario cell hour + 1. Annual tables are indexed
 * [weekOfMonth − 1][month − 1] over the §4.1.3.1 month-week vector
 * [4,4,5,4,5,4,4,5,4,4,5,4]; `null` marks the fifth-week cells that do not
 * exist for 4-week months (blank in the source).
 *
 * Both arguments of every hourly function are the LEGAL-time scenario
 * coordinate of `scenarioTime(iteration)` (§4.1.3.1 / REQ-037): legal day
 * 1 … 366 (366 = the trailing hour of iteration 8759) and legal hour 0 … 23.
 */

import { conventionalMonthWeek } from '../calendar/conventional-calendar.js';
import { celsius, type Celsius } from '../../utils/units.js';
import { getDayType } from './schedule-matrices.js';

// ---------------------------------------------------------------------------
// Shared table types and helpers
// ---------------------------------------------------------------------------

/** 7 day rows (Monday first) × 24 hourly cells. */
export type WeeklyScenarioMatrix = readonly (readonly number[])[];

/**
 * Annual « facteur correctif de la semaine » table: 5 week rows × 12 month
 * columns; `null` where the month has no fifth conventional week.
 */
export type AnnualWeekFactorTable = readonly (readonly (number | null)[])[];

function requireLegalScenarioHour(dayOfYear: number, hourOfDay: number, what: string): void {
  if (!Number.isInteger(dayOfYear) || dayOfYear < 1 || dayOfYear > 366) {
    throw new RangeError(
      `Bureaux ${what} scenario requires an integer legal day from 1 to 366; received ${String(dayOfYear)}.`
    );
  }
  if (!Number.isInteger(hourOfDay) || hourOfDay < 0 || hourOfDay > 23) {
    throw new RangeError(
      `Bureaux ${what} scenario requires an integer legal hour of day from 0 to 23; received ${String(hourOfDay)}.`
    );
  }
}

/**
 * Annual corrector for a legal day from a ch. 15 « facteur correctif de la
 * semaine » table. Days 365 and 366 fall after the 52 conventional weeks and
 * have no cell in the annual tables (§4.1.3.1 month-week vector).
 * Apply only the weekly table on those days, with annual factor 1.
 */
export function annualWeekFactor(table: AnnualWeekFactorTable, dayOfYear: number): number {
  const monthWeek = conventionalMonthWeek(dayOfYear);
  if (monthWeek === undefined) return 1;
  const cell = table[monthWeek.weekOfMonth - 1][monthWeek.month - 1];
  if (cell === null) {
    throw new Error(
      `Bureaux annual scenario table has no cell for month ${monthWeek.month} week ${monthWeek.weekOfMonth} ` +
        `(legal day ${dayOfYear}); the §4.1.3.1 month-week vector and the transcribed table disagree.`
    );
  }
  return cell;
}

// Source rows reused verbatim: the office weekly tables print identical
// cells for jours 1–5 and identical cells for jours 6–7 (except the setpoint
// tables, whose jours 1 and 5 carry the weekend −1 spill-over; see below).

/**
 * Weekday row of the Bureaux ZONE « occupation », « ventilation » and
 * « éclairage » tables: cells 9–18 = 1 (hours 8–17), other cells 0.
 * @source ✅ Annexe III ch. 15 Bureaux ZONE tables, jours 1–5.
 */
const WEEKDAY_OCCUPIED_ROW: readonly number[] = [
  0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0,
];
/**
 * Weekend row (jours 6–7) of every Bureaux ZONE 0/1 table and of the local
 * occupant-rate tables: all 24 cells 0.
 * @source ✅ Annexe III ch. 15 Bureaux ZONE and Local N°1–4 tables, jours 6–7.
 */
const ALL_ZERO_ROW: readonly number[] = [
  0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
];

/**
 * Annual « vacances » table with every existing week = 1 (4-week months
 * have no row 5).
 * @source ✅ Annexe III ch. 15 Bureaux ZONE annual tables (occupation,
 * chauffage, refroidissement, ventilation, éclairage): all printed cells 1.
 */
const ANNUAL_ALL_ONES: AnnualWeekFactorTable = [
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  [null, null, 1, null, 1, null, null, 1, null, null, 1, null],
];

// ---------------------------------------------------------------------------
// ZONE « Immeuble de bureaux »
// ---------------------------------------------------------------------------

/**
 * Zone setpoints (« températures de consigne », ch. 15 Bureaux ZONE header;
 * identical to the §2.1.1.3 synthesis row « Bureaux »).
 * @source ✅ Annexe III ch. 15 Bureaux ZONE: « normal 19 | 26 ; arrêt moins
 * de 48 h 16 | 30 ; arrêt plus de 48 h 7 | 30 » (ch = chauffage, fr =
 * refroidissement). §2.1.1.3: « Bureaux | 19 | 16 | 7 | 26 | 30 | 30 ».
 */
export const BUREAUX_SETPOINTS = {
  heating: {
    /** @source ✅ ch. 15 Bureaux ZONE « normal » ch = 19 */
    normal: celsius(19),
    /** @source ✅ ch. 15 Bureaux ZONE « arrêt moins de 48 h » ch = 16 */
    reducedShort: celsius(16),
    /** @source ✅ ch. 15 Bureaux ZONE « arrêt plus de 48 h » ch = 7 */
    reducedLong: celsius(7),
  },
  cooling: {
    /** @source ✅ ch. 15 Bureaux ZONE « normal » fr = 26 */
    normal: celsius(26),
    /** @source ✅ ch. 15 Bureaux ZONE « arrêt moins de 48 h » fr = 30 */
    reducedShort: celsius(30),
    /** @source ✅ ch. 15 Bureaux ZONE « arrêt plus de 48 h » fr = 30 */
    reducedLong: celsius(30),
  },
} as const satisfies {
  heating: Record<'normal' | 'reducedShort' | 'reducedLong', Celsius>;
  cooling: Record<'normal' | 'reducedShort' | 'reducedLong', Celsius>;
};

/**
 * Zone occupation p_occ^s(j,h) — « scenario horaire occupation = 1 ;
 * inoccupation = 0 ».
 * @source ✅ Annexe III ch. 15 Bureaux ZONE table « occupation »: jours 1–5
 * cells 9–18 = 1, all other cells 0; jours 6–7 all 0. Weekly occupied hours:
 * 5 × 10 = 50.
 */
export const BUREAUX_ZONE_OCCUPANCY_MATRIX: WeeklyScenarioMatrix = [
  WEEKDAY_OCCUPIED_ROW, // jour 1 (Monday)
  WEEKDAY_OCCUPIED_ROW, // jour 2
  WEEKDAY_OCCUPIED_ROW, // jour 3
  WEEKDAY_OCCUPIED_ROW, // jour 4
  WEEKDAY_OCCUPIED_ROW, // jour 5 (Friday)
  ALL_ZERO_ROW, // jour 6 (Saturday)
  ALL_ZERO_ROW, // jour 7 (Sunday)
];

/**
 * Zone occupation annual corrector p_occ^a(m,s) — « vacances > 1 : tableau
 * ci dessus ; inoccupation = 0 ».
 * @source ✅ Annexe III ch. 15 Bureaux ZONE occupation annual table: every
 * existing week = 1 (offices have NO conventional vacation week — unlike the
 * residential December week). I_vac (Eq. 48) is therefore always 1.
 */
export const BUREAUX_ZONE_OCCUPANCY_ANNUAL: AnnualWeekFactorTable = ANNUAL_ALL_ONES;

/**
 * Zone heating and cooling scenario p_ch^s(j,h) = p_fr^s(j,h) — « normal :
 * 1 ; réduc de moins de 48 h : 0 ; réduction de plus de 48 h : −1 ».
 * @source ✅ Annexe III ch. 15 Bureaux ZONE tables « Chauffage » and
 * « Refroidissement » (cell-identical): jour 1 cells 1–8 = −1, 9–18 = 1,
 * 19–24 = 0; jours 2–4 cells 1–8 = 0, 9–18 = 1, 19–24 = 0; jour 5 cells 1–8
 * = 0, 9–18 = 1, 19–24 = −1; jours 6–7 all −1. The −1 cells are the
 * weekend « arrêt de plus de 48 h » (Friday 18h → Monday 8h = 62 h).
 */
export const BUREAUX_ZONE_SETPOINT_SCENARIO_MATRIX: WeeklyScenarioMatrix = [
  // jour 1 (Monday): −1 ×8 | 1 ×10 | 0 ×6
  [-1, -1, -1, -1, -1, -1, -1, -1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0],
  // jour 2 (Tuesday): 0 ×8 | 1 ×10 | 0 ×6
  [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0],
  // jour 3 (Wednesday): idem jour 2
  [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0],
  // jour 4 (Thursday): idem jour 2
  [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0],
  // jour 5 (Friday): 0 ×8 | 1 ×10 | −1 ×6
  [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, -1, -1, -1, -1, -1, -1],
  // jour 6 (Saturday): all −1
  [-1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1],
  // jour 7 (Sunday): all −1
  [-1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1],
];

/**
 * Zone heating/cooling annual scenario p_ch^a = p_fr^a — « vacances 1 :
 * tableau ci dessus ; −1 : réduc de plus de 48 h ».
 * @source ✅ Annexe III ch. 15 Bureaux ZONE annual tables under « Chauffage »
 * and « Refroidissement »: every existing week = 1, so the Tableau 5 ⊗
 * product returns the weekly value unchanged.
 */
export const BUREAUX_ZONE_SETPOINT_ANNUAL: AnnualWeekFactorTable = ANNUAL_ALL_ONES;

/**
 * Zone ventilation p_vent^s(j,h) — « scenario horaire ventilation >
 * fonctionnement = 1 ; arrêt ou valeur min = 0 ».
 * @source ✅ Annexe III ch. 15 Bureaux ZONE table « ventilation »: jours 1–5
 * cells 9–18 = 1, else 0; jours 6–7 all 0 (cell-identical to the occupation
 * table; §2.1.1.3 « Horaire ventilation zone: Idem occupation »).
 */
export const BUREAUX_ZONE_VENTILATION_MATRIX: WeeklyScenarioMatrix = BUREAUX_ZONE_OCCUPANCY_MATRIX;

/**
 * Zone ventilation annual corrector p_vent^a — « vacances > 1 : tableau ci
 * dessus ; arrêt ou valeur min = 0 ».
 * @source ✅ Annexe III ch. 15 Bureaux ZONE ventilation annual table: every
 * existing week = 1.
 */
export const BUREAUX_ZONE_VENTILATION_ANNUAL: AnnualWeekFactorTable = ANNUAL_ALL_ONES;

/**
 * Zone lighting authorization p_light^s(j,h) — « fonctionnement = 1 ; arrêt
 * ou valeur min = 0 ».
 * @source ✅ Annexe III ch. 15 Bureaux ZONE table « éclairage »: jours 1–5
 * cells 9–18 = 1, else 0; jours 6–7 all 0 (cell-identical to the occupation
 * table; §2.1.1.3 « Horaire éclairage zone: Idem occupation »).
 */
export const BUREAUX_ZONE_LIGHTING_MATRIX: WeeklyScenarioMatrix = BUREAUX_ZONE_OCCUPANCY_MATRIX;

/**
 * Zone lighting annual corrector p_light^a.
 * @source ✅ Annexe III ch. 15 Bureaux ZONE éclairage annual table: every
 * existing week = 1.
 */
export const BUREAUX_ZONE_LIGHTING_ANNUAL: AnnualWeekFactorTable = ANNUAL_ALL_ONES;

// ---------------------------------------------------------------------------
// LOCALS — Local N°1 … N°4 of the Bureaux zone
// ---------------------------------------------------------------------------

/**
 * Local annual corrector with 0,5 for April week 2, August weeks 1–4 and
 * December week 4 (August week 5 = 1).
 * @source ✅ Annexe III ch. 15 Bureaux, Local N°1 « Bureau standard » tables
 * « facteur correctif de la semaine (0 à 1) » (occupants and « Apports de
 * chaleur hors occupants et éclairage »), Local N°3 « Circulation Accueil »
 * and Local N°4 « Sanitaires collectifs » (same cells): row 1 = 1 ×7, 0,5,
 * 1 ×4; row 2 = 1 ×3, 0,5, 1 ×3, 0,5, 1 ×4; row 3 = row 1; row 4 = 1 ×7,
 * 0,5, 1 ×3, 0,5; row 5 = (blank, blank, 1, blank, 1, blank, blank, 1,
 * blank, blank, 1, blank).
 */
export const BUREAUX_LOCAL_HALF_SUMMER_ANNUAL: AnnualWeekFactorTable = [
  [1, 1, 1, 1, 1, 1, 1, 0.5, 1, 1, 1, 1],
  [1, 1, 1, 0.5, 1, 1, 1, 0.5, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 1, 0.5, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 1, 0.5, 1, 1, 1, 0.5],
  [null, null, 1, null, 1, null, null, 1, null, null, 1, null],
];

/**
 * Local annual corrector with 0 for April week 2, August weeks 1–4 and
 * December week 4 (August week 5 = 1).
 * @source ✅ Annexe III ch. 15 Bureaux, Local N°2 « Salle de réunion »
 * tables « facteur correctif de la semaine (0 à 1) » (occupants and
 * equipment): same cell positions as Local N°1 but with 0 instead of 0,5.
 */
export const BUREAUX_LOCAL_ZERO_SUMMER_ANNUAL: AnnualWeekFactorTable = [
  [1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1],
  [1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 0],
  [null, null, 1, null, 1, null, null, 1, null, null, 1, null],
];

/**
 * Local N°1 « Bureau standard » occupant rate t_occ^s(j,h) — « ratio
 * Noccmoy/Noccnom valeur comprise entre 0 et 1 (= 0 en inocc) ».
 * @source ✅ Annexe III ch. 15 Bureaux Local N°1: jours 1–5 cell 9 = 0,57,
 * cells 10–12 = 1, cells 13–14 = 0,57, cells 15–17 = 1, cell 18 = 0,57,
 * other cells 0; jours 6–7 all 0. Weekday factor-hours: 4 × 0,57 + 6 = 8,28.
 */
export const BUREAUX_LOCAL1_OCCUPANT_RATE_MATRIX: WeeklyScenarioMatrix = (() => {
  const weekday: readonly number[] = [
    0, 0, 0, 0, 0, 0, 0, 0, 0.57, 1, 1, 1, 0.57, 0.57, 1, 1, 1, 0.57, 0, 0, 0, 0, 0, 0,
  ];
  return [weekday, weekday, weekday, weekday, weekday, ALL_ZERO_ROW, ALL_ZERO_ROW];
})();

/**
 * Local N°1 « Bureau standard » equipment ratio t_ch^s(j,h) — « ratio
 * apports / apports nominaux (compris entre 0 et 1) ».
 * @source ✅ Annexe III ch. 15 Bureaux Local N°1 « Apports de chaleur hors
 * occupants et éclairage »: jours 1–5 cells 1–8 = 0,111, cell 9 = 0,55,
 * cells 10–17 = 1, cell 18 = 0,55, cells 19–24 = 0,111; jours 6–7 all
 * 0,111. The identical table is printed for the local's humidity ratio (its
 * nominal is 0 kg/h so it contributes nothing).
 */
export const BUREAUX_LOCAL1_EQUIPMENT_RATIO_MATRIX: WeeklyScenarioMatrix = (() => {
  const weekday: readonly number[] = [
    0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.55, 1, 1, 1, 1, 1, 1, 1, 1, 0.55,
    0.111, 0.111, 0.111, 0.111, 0.111, 0.111,
  ];
  const weekend: readonly number[] = [
    0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111,
    0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111,
  ];
  return [weekday, weekday, weekday, weekday, weekday, weekend, weekend];
})();

/**
 * Local N°2 « Salle de réunion » occupant rate t_occ^s(j,h) and equipment
 * ratio t_ch^s(j,h) (the source prints the same cells for both).
 * @source ✅ Annexe III ch. 15 Bureaux Local N°2: jours 1–5 cell 10 = 0,25,
 * cells 11–12 = 0,5, cells 13–14 = 0,25, cells 15–17 = 0,5, other cells 0;
 * jours 6–7 all 0. Weekday factor-hours: 3 × 0,25 + 5 × 0,5 = 3,25.
 */
export const BUREAUX_LOCAL2_RATE_MATRIX: WeeklyScenarioMatrix = (() => {
  const weekday: readonly number[] = [
    0, 0, 0, 0, 0, 0, 0, 0, 0, 0.25, 0.5, 0.5, 0.25, 0.25, 0.5, 0.5, 0.5, 0, 0, 0, 0, 0, 0, 0,
  ];
  return [weekday, weekday, weekday, weekday, weekday, ALL_ZERO_ROW, ALL_ZERO_ROW];
})();

/**
 * Locals N°3 « Circulation Accueil » and N°4 « Sanitaires collectifs »
 * occupant rate and equipment ratio (all four tables print the same cells).
 * @source ✅ Annexe III ch. 15 Bureaux Locals N°3 and N°4: jours 1–5 cells
 * 9–18 = 1, else 0; jours 6–7 all 0. Both locals have Noccnom = 0 and
 * 0 Watts/unité, so these ratios multiply zero nominals.
 */
export const BUREAUX_LOCAL34_RATE_MATRIX: WeeklyScenarioMatrix = BUREAUX_ZONE_OCCUPANCY_MATRIX;

/** One conventional local of the Bureaux zone (Annexe III §4.1.3.5). */
export interface BureauxLocal {
  /** Source « nom du local ». */
  readonly name: string;
  /** Rat_l — « ratio par défaut surface utile du local/surface utile du groupe ». */
  readonly ratLocal: number;
  /** Nocc_nom^l — occupants per m² of local useful area « pour l'heure maximale de l'année ». */
  readonly noccNomPerM2: number;
  /** Q_max_occ^l — « Chaleur moyenne dégagée par un occupant » (W/Nocc). */
  readonly qMaxOccW: number;
  /** ω_max_occ^l — « Humidité dégagée par un occupant » (kg/h/Nocc). */
  readonly omegaMaxOccKgPerH: number;
  /** t_occ^s(j,h). */
  readonly occupantRateWeekly: WeeklyScenarioMatrix;
  /** t_occ^a(m,s). */
  readonly occupantRateAnnual: AnnualWeekFactorTable;
  /** Q_max_proc^l — « Apports de chaleur hors occupants et éclairage », Watts per m² (unité = m²). */
  readonly qMaxProcWPerM2: number;
  /** t_ch^s(j,h). */
  readonly equipmentRatioWeekly: WeeklyScenarioMatrix;
  /** t_ch^a(m,s). */
  readonly equipmentRatioAnnual: AnnualWeekFactorTable;
  /** ω_max_proc^l — « Apports d'humidité hors occupants et éclairage » (kg/h per m²). */
  readonly omegaMaxProcKgPerHPerM2: number;

}

/**
 * Q_max_occ and ω_max_occ printed in every Bureaux local header.
 * @source ✅ Annexe III ch. 15 Bureaux Locals N°1–4: « 90 W/Nocc — Chaleur
 * moyenne dégagée par un occupant » and « 0,055 kg/h/Nocc — Humidité dégagée
 * par un occupant » (also §2.1.1.2).
 */
export const BUREAUX_OCCUPANT_HEAT_W = 90;
/** @source ✅ Annexe III ch. 15 Bureaux Locals N°1–4: 0,055 kg/h/Nocc. */
export const BUREAUX_OCCUPANT_MOISTURE_KG_PER_H = 0.055;

/**
 * The four conventional locals of the Bureaux zone.
 *
 * @source ✅ Annexe III ch. 15 Bureaux Locals N°1–4 (headers read from the
 * PDF pages where the OCR dropped them) and §2.1.1.3 synthesis row
 * « Bureaux » (Bureau 60 % | 0,1 | 16 | 1,6 ; Salle de réunion 10 % | 0,42 |
 * 10 | 0 ; Circulation Accueil 26 % | 0 | 0 | 0 ; Sanitaires collectifs
 * 3 % | 0 | 0 | 0):
 *   N°1 « Bureau standard »       Rat_l 0,605  Noccnom 0,1   16 W/m²
 *   N°2 « Salle de réunion »      Rat_l 0,105  Noccnom 0,42  10 W/m²
 *   N°3 « Circulation Accueil »   Rat_l 0,256  Noccnom 0      0 W/m²
 *   N°4 « Sanitaires collectifs » Rat_l 0,035  Noccnom 0      0 W/m²
 * The printed Rat_l sum to 1,001 (the source text says « La somme des Ralgd
 * du groupe est égale à 1 »); the values are transcribed as printed, not
 * renormalised — only locals N°1 and N°2 carry non-zero nominals.
 * Lighting uses independently declared floor areas for the project rooms.
 */
export const BUREAUX_LOCALS: readonly BureauxLocal[] = [
  {
    name: 'Bureau standard',
    ratLocal: 0.605,
    noccNomPerM2: 0.1,
    qMaxOccW: BUREAUX_OCCUPANT_HEAT_W,
    omegaMaxOccKgPerH: BUREAUX_OCCUPANT_MOISTURE_KG_PER_H,
    occupantRateWeekly: BUREAUX_LOCAL1_OCCUPANT_RATE_MATRIX,
    occupantRateAnnual: BUREAUX_LOCAL_HALF_SUMMER_ANNUAL,
    qMaxProcWPerM2: 16,
    equipmentRatioWeekly: BUREAUX_LOCAL1_EQUIPMENT_RATIO_MATRIX,
    equipmentRatioAnnual: BUREAUX_LOCAL_HALF_SUMMER_ANNUAL,
    omegaMaxProcKgPerHPerM2: 0,
  },
  {
    name: 'Salle de réunion',
    ratLocal: 0.105,
    noccNomPerM2: 0.42,
    qMaxOccW: BUREAUX_OCCUPANT_HEAT_W,
    omegaMaxOccKgPerH: BUREAUX_OCCUPANT_MOISTURE_KG_PER_H,
    occupantRateWeekly: BUREAUX_LOCAL2_RATE_MATRIX,
    occupantRateAnnual: BUREAUX_LOCAL_ZERO_SUMMER_ANNUAL,
    qMaxProcWPerM2: 10,
    equipmentRatioWeekly: BUREAUX_LOCAL2_RATE_MATRIX,
    equipmentRatioAnnual: BUREAUX_LOCAL_ZERO_SUMMER_ANNUAL,
    omegaMaxProcKgPerHPerM2: 0,
  },
  {
    name: 'Circulation Accueil',
    ratLocal: 0.256,
    noccNomPerM2: 0,
    qMaxOccW: BUREAUX_OCCUPANT_HEAT_W,
    omegaMaxOccKgPerH: BUREAUX_OCCUPANT_MOISTURE_KG_PER_H,
    occupantRateWeekly: BUREAUX_LOCAL34_RATE_MATRIX,
    occupantRateAnnual: BUREAUX_LOCAL_HALF_SUMMER_ANNUAL,
    qMaxProcWPerM2: 0,
    equipmentRatioWeekly: BUREAUX_LOCAL34_RATE_MATRIX,
    equipmentRatioAnnual: BUREAUX_LOCAL_HALF_SUMMER_ANNUAL,
    omegaMaxProcKgPerHPerM2: 0,
  },
  {
    name: 'Sanitaires collectifs',
    ratLocal: 0.035,
    noccNomPerM2: 0,
    qMaxOccW: BUREAUX_OCCUPANT_HEAT_W,
    omegaMaxOccKgPerH: BUREAUX_OCCUPANT_MOISTURE_KG_PER_H,
    occupantRateWeekly: BUREAUX_LOCAL34_RATE_MATRIX,
    occupantRateAnnual: BUREAUX_LOCAL_HALF_SUMMER_ANNUAL,
    qMaxProcWPerM2: 0,
    equipmentRatioWeekly: BUREAUX_LOCAL34_RATE_MATRIX,
    equipmentRatioAnnual: BUREAUX_LOCAL_HALF_SUMMER_ANNUAL,
    omegaMaxProcKgPerHPerM2: 0,
  },
];

// ---------------------------------------------------------------------------
// Hourly indicators (§4.1.3.6)
// ---------------------------------------------------------------------------

/**
 * Zone occupancy indicator Iocc_zone (Eq. 49): p_occ^a(m,s) × p_occ^s(j,h).
 * The ONLY correct source for "is the zone occupied" control decisions
 * (natural-ventilation iocc, Nb_h_occ_ref, §4.6 season authorization).
 */
export function getBureauxZoneOccupancy(dayOfYear: number, hourOfDay: number): boolean {
  requireLegalScenarioHour(dayOfYear, hourOfDay, 'occupation');
  return (
    annualWeekFactor(BUREAUX_ZONE_OCCUPANCY_ANNUAL, dayOfYear) *
      BUREAUX_ZONE_OCCUPANCY_MATRIX[getDayType(dayOfYear)][hourOfDay] ===
    1
  );
}

/**
 * Heating/cooling scenario state p_ch(m,s,j,h) = p_fr(m,s,j,h) per Tableau 5
 * (⊗): with p^a = 1 for every week the result is the weekly cell.
 *
 * @returns 1 (normal), 0 (arrêt de moins de 48 h), −1 (arrêt de plus de 48 h)
 */
export function getBureauxSetpointScenario(dayOfYear: number, hourOfDay: number): 1 | 0 | -1 {
  requireLegalScenarioHour(dayOfYear, hourOfDay, 'setpoint');
  const annual = annualWeekFactor(BUREAUX_ZONE_SETPOINT_ANNUAL, dayOfYear);
  const weekly = BUREAUX_ZONE_SETPOINT_SCENARIO_MATRIX[getDayType(dayOfYear)][hourOfDay];
  // Tableau 5 (Algèbre de Bool modifiée ⊗): −1 dominates, then 0, then 1.
  if (annual === -1 || weekly === -1) return -1;
  if (annual === 0 || weekly === 0) return 0;
  return 1;
}

/** Ventilation indicator I_vent (Eq. 45): p_vent^a × p_vent^s — true = « en occupation ». */
export function getBureauxVentilationIndicator(dayOfYear: number, hourOfDay: number): boolean {
  requireLegalScenarioHour(dayOfYear, hourOfDay, 'ventilation');
  return (
    annualWeekFactor(BUREAUX_ZONE_VENTILATION_ANNUAL, dayOfYear) *
      BUREAUX_ZONE_VENTILATION_MATRIX[getDayType(dayOfYear)][hourOfDay] ===
    1
  );
}

/** Lighting indicator I_ecl (Eq. 54): p_light^a × p_light^s. */
export function getBureauxLightingIndicator(dayOfYear: number, hourOfDay: number): 0 | 1 {
  requireLegalScenarioHour(dayOfYear, hourOfDay, 'lighting');
  return annualWeekFactor(BUREAUX_ZONE_LIGHTING_ANNUAL, dayOfYear) *
    BUREAUX_ZONE_LIGHTING_MATRIX[getDayType(dayOfYear)][hourOfDay] ===
    1
    ? 1
    : 0;
}

/**
 * Weekly share of the hot water in each hour, days 1–5. Days 6 and 7 have none.
 * @source ✅ Official scenarios workbook (29 April 2026), sheet BUR, table « ECS ». The 120 cells add up to 1; the stored decimals are kept.
 */
const WEEKDAY_HOT_WATER_ROW: readonly number[] = [
  0, 0, 0, 0, 0, 0, 0, 0, 0.012, 2.5333333333333333e-2, 2.5333333333333333e-2, 2.5333333333333333e-2, 0.012, 0.012,
  2.5333333333333333e-2, 2.5333333333333333e-2, 2.5333333333333333e-2, 0.012, 0, 0, 0, 0, 0, 0,
];
/** @source ✅ The same sheet: 0.5 in April week 2, in July and August, and in December week 4. */
const HOT_WATER_ANNUAL: AnnualWeekFactorTable = [
  [1, 1, 1, 1, 1, 1, 0.5, 0.5, 1, 1, 1, 1],
  [1, 1, 1, 0.5, 1, 1, 0.5, 0.5, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 0.5, 0.5, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 0.5, 0.5, 1, 1, 1, 0.5],
  [null, null, 1, null, 1, null, null, 0.5, null, null, 1, null],
];
/** Litres at 40 °C per m² of useful area and week. @source ✅ Tableau 277 (p. 1053), offices, and the header of the same sheet. */
export const BUREAUX_HOT_WATER_LITRES_PER_M2_WEEK = 1.25;

/** The two factors of the hot water of an hour (Eq. 46): p_ECS^a and p_ECS^s. */
export function getBureauxHotWaterFactors(dayOfYear: number, hourOfDay: number): { readonly annual: number; readonly weekly: number } {
  requireLegalScenarioHour(dayOfYear, hourOfDay, 'hot water');
  return { annual: annualWeekFactor(HOT_WATER_ANNUAL, dayOfYear), weekly: getDayType(dayOfYear) < 5 ? WEEKDAY_HOT_WATER_ROW[hourOfDay] : 0 };
}

/**
 * How much people of offices move about in each hour, days 1–5. Days 6 and 7 have none.
 * @source ✅ The same sheet, table « Mobilité », with 0.5 in April week 2, in August and in December week 4.
 */
const WEEKDAY_MOVEMENT_ROW: readonly number[] = [
  0, 0, 0, 0, 0, 0, 0, 0.2, 0.5, 0.4, 0.2, 0.2, 0.5, 0.4, 0.2, 0.2, 0.2, 0.3, 0.1, 0, 0, 0, 0, 0,
];
const MOVEMENT_ANNUAL: AnnualWeekFactorTable = [
  [1, 1, 1, 1, 1, 1, 1, 0.5, 1, 1, 1, 1],
  [1, 1, 1, 0.5, 1, 1, 1, 0.5, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 1, 0.5, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 1, 0.5, 1, 1, 1, 0.5],
  [null, null, 1, null, 1, null, null, 1, null, null, 1, null],
];
/** Eq. 31, Uk: the use of lifts in an hour, p_mob^a × p_mob^s. */
export function getBureauxMovement(dayOfYear: number, hourOfDay: number): number {
  requireLegalScenarioHour(dayOfYear, hourOfDay, 'mobility');
  return annualWeekFactor(MOVEMENT_ANNUAL, dayOfYear) * (getDayType(dayOfYear) < 5 ? WEEKDAY_MOVEMENT_ROW[hourOfDay] : 0);
}

/** Internal gains of the Bureaux locals per m² of group useful area. */
export interface BureauxInternalGainsPerM2 {
  /** Σ_l Rat_l · Nocc_nom^l · p_occ · t_occ^l · Q_max_occ^l (Eq. 38/39) — W/m². */
  readonly occupantsWPerM2: number;
  /** Σ_l Rat_l · Q_max_proc^l · t_ch^l (Eq. 41/42) — W/m². */
  readonly equipmentWPerM2: number;
  /** Σ_l Rat_l · Nocc_nom^l · p_occ · t_occ^l · ω_max_occ^l (Eq. 40) — kg/h/m². */
  readonly occupantMoistureKgPerHPerM2: number;
  /** Σ_l Rat_l · ω_max_proc^l · t_ch^l (Eq. 43) — kg/h/m²; 0 for every office local. */
  readonly equipmentMoistureKgPerHPerM2: number;
}

/**
 * Eq. 38–42 for the Bureaux zone, per m² of group useful area (A_l = Rat_l · A).
 *
 * The zone occupation mask p_occ (Eq. 38 factor p_occ^a × p_occ^s) multiplies
 * the occupant term: every non-zero t_occ cell of the four locals falls in a
 * p_occ = 1 hour, so the mask is redundant here but kept as the source
 * writes it. Equipment (Eq. 41) carries no p_occ factor — the 0,111 low
 * state runs through nights and weekends.
 */
export function getBureauxInternalGainsPerM2(
  dayOfYear: number,
  hourOfDay: number
): BureauxInternalGainsPerM2 {
  requireLegalScenarioHour(dayOfYear, hourOfDay, 'internal gains');
  const dayIndex = getDayType(dayOfYear);
  const pOcc = getBureauxZoneOccupancy(dayOfYear, hourOfDay) ? 1 : 0;
  let occupantsWPerM2 = 0;
  let equipmentWPerM2 = 0;
  let occupantMoistureKgPerHPerM2 = 0;
  let equipmentMoistureKgPerHPerM2 = 0;
  for (const local of BUREAUX_LOCALS) {
    const tOcc =
      annualWeekFactor(local.occupantRateAnnual, dayOfYear) *
      local.occupantRateWeekly[dayIndex][hourOfDay];
    const tCh =
      annualWeekFactor(local.equipmentRatioAnnual, dayOfYear) *
      local.equipmentRatioWeekly[dayIndex][hourOfDay];
    const noccPerM2 = local.ratLocal * local.noccNomPerM2 * pOcc * tOcc; // Eq. 38 per m²
    occupantsWPerM2 += noccPerM2 * local.qMaxOccW; // Eq. 39
    occupantMoistureKgPerHPerM2 += noccPerM2 * local.omegaMaxOccKgPerH; // Eq. 40
    equipmentWPerM2 += local.ratLocal * local.qMaxProcWPerM2 * tCh; // Eq. 41/42
    equipmentMoistureKgPerHPerM2 += local.ratLocal * local.omegaMaxProcKgPerHPerM2 * tCh; // Eq. 43
  }
  return {
    occupantsWPerM2,
    equipmentWPerM2,
    occupantMoistureKgPerHPerM2,
    equipmentMoistureKgPerHPerM2,
  };
}

/**
 * Nb_h_occ_ref (§4.6 Eq. 66): zone-occupied hours of a conventional
 * reference week — 5 weekdays × 10 cells = 50 h (no office week is a
 * vacation week, so any full Monday–Sunday week is a reference week).
 * @source ✅ derived from the ch. 15 Bureaux « occupation » table above.
 */
export const BUREAUX_REFERENCE_WEEK_OCCUPIED_HOURS = 50;
