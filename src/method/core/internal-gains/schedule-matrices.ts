/**
 * Th-BCE 2020 conventional residential schedule matrices
 * (maison individuelle ou accolée — the same weekly rows apply to
 * logements collectifs per Annexe III ch. 15 "ZONE - idem que pour les
 * maisons individuelles").
 *
 * ✅ Arrêté du 4 août 2021, Annexe III ch. 15, « Scénarios conventionnels »,
 * « RT 2012 Description des scénarios - maisons individuelles ».
 *
 * The source distinguishes TWO occupancy quantities that must never be
 * conflated (Annexe III §4.1.3.6.3.1 Eq. 37 and §4.1.3.6.11 Eq. 49):
 *
 * - ZONE occupancy p_occ (boolean "occupation = 1 ; inoccupation = 0"):
 *   drives every occupation *control* indicator — Iocc_zone (Eq. 49),
 *   i_occ_gpm (§4.1.3.6.12), natural-ventilation iocc, and the §4.6
 *   season-authorization reference week. 132 occupied hours per week.
 * - LOCAL occupancy rate t_occ ("taux d'occupation - valeur comprise
 *   entre 0 et 1"): the real-valued heat/humidity correction, including
 *   sleep (0,7) and small residual weekday-daytime values (0,05–0,15).
 *   117,95 raw factor-hours per week.
 *
 * Eq. 37 multiplies them: N_occ = N_adeq · (p_occ^a × p_occ^s) ·
 * (t_occ^a · t_occ^s) — 115,2 effective factor-hours per week. The
 * weekday daytime fractional t_occ cells coincide with p_occ = 0 hours,
 * so they contribute 0 to gains; storing t_occ alone as "the" occupancy
 * would wrongly mark all 168 weekly hours control-occupied.
 *
 * Indexing convention: matrix[dayIndex][hourIndex] where dayIndex 0–6 is
 * the conventional day of week (0 = Monday = source "jour 1" … 6 = Sunday
 * = source "jour 7"; the conventional year starts on a Monday, §4.1.3.1)
 * and hourIndex 0–23 maps to source scenario cell hourIndex + 1.
 */

import { conventionalMonthWeek } from '../calendar/conventional-calendar.js';

/**
 * Conventional day-of-week index for a conventional day of year.
 *
 * @param dayOfYear legal day 1-366 (366 = the trailing hour of iteration
 * 8759, a Tuesday, REQ-037) (§4.1.3.1: the conventional year starts on a
 *   Monday; day 365 is the trailing 53rd Monday)
 * @returns 0–6 with 0 = Monday (source "jour 1") … 6 = Sunday ("jour 7")
 */

export function getDayType(dayOfYear: number): number {
  return (dayOfYear - 1) % 7;
}

/**
 * Residential ZONE occupancy p_occ^s(j,h) — boolean presence scenario.
 * @source ✅ Annexe III ch. 15, maison individuelle, table "occupation —
 * scenario horaire occupation = 1 ; inoccupation = 0" (7 day rows × 24
 * cells, transcribed cell-for-cell; source cell k = hour index k−1).
 *
 * Weekly occupied hours: 4×16 (standard weekdays) + 20 (Wednesday,
 * occupants present from cell 14) + 2×24 (weekend) = 132.
 */
export const RESIDENTIAL_ZONE_OCCUPANCY_MATRIX: readonly (readonly number[])[] = [
  // Day 1 (Monday):    cells 1-9 = 1, 10-17 = 0, 18-24 = 1
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1],
  // Day 2 (Tuesday):   idem day 1
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1],
  // Day 3 (Wednesday): cells 1-9 = 1, 10-13 = 0, 14-24 = 1 (afternoon presence)
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  // Day 4 (Thursday):  idem day 1
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1],
  // Day 5 (Friday):    idem day 1
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1],
  // Day 6 (Saturday):  all 24 cells = 1
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  // Day 7 (Sunday):    all 24 cells = 1
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
];

/**
 * Residential LOCAL occupancy rate t_occ^s(j,h) — real-valued heat/
 * humidity correction of the local "maison individuelle".
 * @source ✅ Annexe III ch. 15, maison individuelle, local table "taux
 * d'occupation - valeur comprise entre 0 et 1 (= 0 en inocc)" (7 day rows
 * × 24 cells, transcribed cell-for-cell).
 * @units dimensionless factor (0–1): 0,7 = sleep, 1 = awake presence,
 * 0,05/0,1/0,15 = weekday daytime residual cells (all of which fall in
 * p_occ = 0 hours and are therefore masked to 0 by Eq. 37).
 *
 * Weekly raw factor-hours: 4×14,2 + 17,95 (Wednesday) + 2×21,6 = 117,95.
 */
export const RESIDENTIAL_LOCAL_OCCUPANCY_MATRIX: readonly (readonly number[])[] = [
  // Day 1 (Monday):
  // 0,7×6 | 1×3 | 0,05 0,05 0,1 0,15 0,05 0,05 0,05 0,1 | 1×5 | 0,7×2
  [
    0.7, 0.7, 0.7, 0.7, 0.7, 0.7, 1, 1, 1, 0.05, 0.05, 0.1, 0.15, 0.05, 0.05, 0.05, 0.1, 1, 1, 1,
    1, 1, 0.7, 0.7,
  ],
  // Day 2 (Tuesday): idem day 1
  [
    0.7, 0.7, 0.7, 0.7, 0.7, 0.7, 1, 1, 1, 0.05, 0.05, 0.1, 0.15, 0.05, 0.05, 0.05, 0.1, 1, 1, 1,
    1, 1, 0.7, 0.7,
  ],
  // Day 3 (Wednesday): fractional cells 10-13 only; awake from cell 14
  [
    0.7, 0.7, 0.7, 0.7, 0.7, 0.7, 1, 1, 1, 0.05, 0.05, 0.1, 0.15, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0.7,
    0.7,
  ],
  // Day 4 (Thursday): idem day 1
  [
    0.7, 0.7, 0.7, 0.7, 0.7, 0.7, 1, 1, 1, 0.05, 0.05, 0.1, 0.15, 0.05, 0.05, 0.05, 0.1, 1, 1, 1,
    1, 1, 0.7, 0.7,
  ],
  // Day 5 (Friday): idem day 1
  [
    0.7, 0.7, 0.7, 0.7, 0.7, 0.7, 1, 1, 1, 0.05, 0.05, 0.1, 0.15, 0.05, 0.05, 0.05, 0.1, 1, 1, 1,
    1, 1, 0.7, 0.7,
  ],
  // Day 6 (Saturday): 0,7×6 | 1×16 | 0,7×2
  [0.7, 0.7, 0.7, 0.7, 0.7, 0.7, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0.7, 0.7],
  // Day 7 (Sunday): idem day 6
  [0.7, 0.7, 0.7, 0.7, 0.7, 0.7, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0.7, 0.7],
];

/**
 * Residential equipment ratio t_ch^s(j,h) — "ratio apports / apports
 * nominaux (compris entre 0 et 1)" of the local table "Apports de chaleur
 * hors occupants et éclairage" (nominal Q_max_proc = 5,7 W/m², REQ-007).
 * @source ✅ Annexe III ch. 15, maison individuelle (7 day rows × 24
 * cells, transcribed cell-for-cell). Eq. 41 multiplies the nominal power
 * by this ratio directly: low state 0,2 × 5,7 = 1,14 W/m² (the REQ-007
 * "unoccupied" value), high state 1 × 5,7 = 5,7 W/m².
 *
 * Weekly factor-hours: 4×11,2 + 14,4 (Wednesday) + 2×17,6 = 94,4.
 */
export const RESIDENTIAL_EQUIPMENT_RATIO_MATRIX: readonly (readonly number[])[] = [
  // Day 1 (Monday): 0,2×6 | 1×3 | 0,2×8 | 1×5 | 0,2×2
  [
    0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 1, 1, 1, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 1, 1, 1, 1, 1,
    0.2, 0.2,
  ],
  // Day 2 (Tuesday): idem day 1
  [
    0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 1, 1, 1, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 1, 1, 1, 1, 1,
    0.2, 0.2,
  ],
  // Day 3 (Wednesday): high state from cell 14
  [
    0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 1, 1, 1, 0.2, 0.2, 0.2, 0.2, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0.2, 0.2,
  ],
  // Day 4 (Thursday): idem day 1
  [
    0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 1, 1, 1, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 1, 1, 1, 1, 1,
    0.2, 0.2,
  ],
  // Day 5 (Friday): idem day 1
  [
    0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 1, 1, 1, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 1, 1, 1, 1, 1,
    0.2, 0.2,
  ],
  // Day 6 (Saturday): 0,2×6 | 1×16 | 0,2×2
  [0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0.2, 0.2],
  // Day 7 (Sunday): idem day 6
  [0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0.2, 0.2],
];

/**
 * Residential lighting authorization scenario p_light^s(j,h).
 * @source ✅ Annexe III ch. 15, maison individuelle, table "éclairage —
 * fonctionnement = 1 ; arrêt ou valeur min = 0" (7 day rows × 24 cells,
 * transcribed cell-for-cell): standard weekdays cells 7-9 and 18-22,
 * Wednesday cells 7-9 and 14-22, Saturday/Sunday cells 7-22.
 *
 * Weekly authorized hours: 4×8 + 12 (Wednesday) + 2×16 = 76.
 */
export const RESIDENTIAL_LIGHTING_MATRIX: readonly (readonly number[])[] = [
  // Day 1 (Monday): cells 7-9 and 18-22
  [0, 0, 0, 0, 0, 0, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 0, 0],
  // Day 2 (Tuesday): idem day 1
  [0, 0, 0, 0, 0, 0, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 0, 0],
  // Day 3 (Wednesday): cells 7-9 and 14-22
  [0, 0, 0, 0, 0, 0, 1, 1, 1, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0],
  // Day 4 (Thursday): idem day 1
  [0, 0, 0, 0, 0, 0, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 0, 0],
  // Day 5 (Friday): idem day 1
  [0, 0, 0, 0, 0, 0, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 0, 0],
  // Day 6 (Saturday): cells 7-22
  [0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0],
  // Day 7 (Sunday): idem day 6
  [0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0],
];

/**
 * Conventional December absence week — the annual correctors p_occ^a,
 * t_occ^a, t_ch^a and the lighting "vacances" factor are all 0 for
 * December week 4 and 1 otherwise.
 *
 * @source ✅ Annexe III ch. 15 annual "facteur correctif de la semaine"
 * tables (month 12, week 4 = 0) + §4.1.3.1 conventional calendar: the
 * month-week vector is [4,4,5,4,5,4,4,5,4,4,5,4] with a Monday-start
 * year, so December weeks are days 337–343, 344–350, 351–357 and
 * 358–364. Day 365 is a Monday outside week 4 and counts as occupied.
 */
export function isVacationDay(dayOfYear: number): boolean {
  // Cache the legal days for repeated hourly lookups. The calendar validates
  // noninteger dates and dates outside the 1–366 range.
  if (vacationByLegalDay === undefined) vacationByLegalDay = buildVacationByLegalDay();
  const tabulated = vacationByLegalDay[dayOfYear];
  return tabulated === undefined ? isVacationDayFromCalendar(dayOfYear) : tabulated;
}

function isVacationDayFromCalendar(dayOfYear: number): boolean {
  const monthWeek = conventionalMonthWeek(dayOfYear);
  return monthWeek !== undefined && monthWeek.month === 12 && monthWeek.weekOfMonth === 4;
}

/**
 * Last legal day of the simulated year.
 * @source ✅ Annexe III §4.1.3.1 (REQ-037): iteration 8759 (UTC 23H) is
 * legal hour 8760 = day 366 hour 0H, so legal days run 1 … 366.
 */
const LAST_LEGAL_DAY = 366;
let vacationByLegalDay: readonly (boolean | undefined)[] | undefined;

/** Index = legal day 1…366; index 0 is no day and stays undefined. */
function buildVacationByLegalDay(): readonly (boolean | undefined)[] {
  const table: (boolean | undefined)[] = [undefined];
  for (let day = 1; day <= LAST_LEGAL_DAY; day++) table.push(isVacationDayFromCalendar(day));
  return Object.freeze(table);
}

/**
 * Residential heating/cooling scenario state p_ch(j,h) / p_fr(j,h) for the
 * Th-B conventional week (REQ-004/REQ-012).
 * @source ✅ Annexe III ch. 15, maison individuelle, tables « Chauffage »
 * and « Refroidissement » (« normal : 1 ; réduc de moins de 48 h : 0 ;
 * réduction de plus de 48 h : −1 »). Both weekly tables are cell-identical
 * to the zone occupation table above (jours 1, 2, 4, 5 cells 10–17 = 0;
 * jour 3 cells 10–13 = 0; jours 6–7 all 1), which is why they read the same
 * matrix; the annual table sets month 12 week 4 (days 358–364) to −1.
 * Tableau 5 ⊗: p^a = 1, p^s = 0 → 0 (réduit court); p^a = −1 → −1.
 *
 * @returns 1 (normal), 0 (réduit court, < 48 h), −1 (réduit long, > 48 h)
 */
export function getResidentialSetpointScenario(dayOfYear: number, hour: number): 1 | 0 | -1 {
  // Legal days run 1 … 366: iteration 8759 (UTC 23H) is legal hour 8760 =
  // day 366 hour 0H (§4.1.3.1 / REQ-037), a trailing weekday like day 365.
  if (!Number.isInteger(dayOfYear) || dayOfYear < 1 || dayOfYear > 366) {
    throw new RangeError(
      `Residential setpoint scenario requires an integer legal day from 1 to 366; received ${String(dayOfYear)}.`
    );
  }
  if (!Number.isInteger(hour) || hour < 0 || hour > 23) {
    throw new RangeError(
      `Residential setpoint scenario requires an integer hour of day from 0 to 23; received ${String(hour)}.`
    );
  }
  if (isVacationDay(dayOfYear)) return -1;
  return RESIDENTIAL_ZONE_OCCUPANCY_MATRIX[getDayType(dayOfYear)][hour] === 1 ? 1 : 0;
}

/**
 * Zone occupancy indicator Iocc_zone (Eq. 49): p_occ^a(m,s) × p_occ^s(j,h).
 * The annual term is 0 during the December absence week, else 1.
 *
 * This is the ONLY correct source for "is the zone occupied" control
 * decisions (GPM i_occ, natural-ventilation iocc, Nb_h_occ_ref, season
 * authorization). Never infer it from the local t_occ rate: the weekday
 * daytime fractional t_occ cells occur while the zone is unoccupied.
 */
export function getResidentialZoneOccupancy(dayOfYear: number, hour: number): boolean {
  if (isVacationDay(dayOfYear)) return false;
  return RESIDENTIAL_ZONE_OCCUPANCY_MATRIX[getDayType(dayOfYear)][hour] === 1;
}

/**
 * Effective Eq. 37 occupancy gain factor:
 * (p_occ^a × p_occ^s) · (t_occ^a · t_occ^s).
 *
 * Values over a reference week are 0 (zone unoccupied — including every
 * fractional daytime t_occ cell), 0,7 (sleep) or 1 (awake presence);
 * 115,2 factor-hours per week, 0 during the December absence week.
 */
export function getResidentialEffectiveOccupancy(dayOfYear: number, hour: number): number {
  if (isVacationDay(dayOfYear)) return 0;
  const dayIndex = getDayType(dayOfYear);
  return (
    RESIDENTIAL_ZONE_OCCUPANCY_MATRIX[dayIndex][hour] *
    RESIDENTIAL_LOCAL_OCCUPANCY_MATRIX[dayIndex][hour]
  );
}

/**
 * Occupant heat output states.
 * @source ✅ Annexe III §2.1.1.2: 90 W per adult equivalent at rest
 * (awake), 63 W during sleep — exactly 0,7 × 90, i.e. the sleep state is
 * carried by the t_occ = 0,7 scenario factor in Eq. 37/39, not by a
 * separate heat rate.
 */
export const HUMAN_HEAT_OUTPUT = {
  AWAKE: 90, // W per adult equivalent (Q_max_occ; ch. 15 local table)
  SLEEPING: 63, // W per adult equivalent = 0.7 × 90 (t_occ sleep factor)
  AWAY: 0, // W per adult equivalent
} as const;

/**
 * Occupant moisture output states.
 * @source ✅ Annexe III §2.1.1.2: 0,055 kg/h per adult equivalent awake,
 * 0,0385 kg/h during sleep — exactly 0,7 × 0,055 (same t_occ carrier).
 */
export const HUMAN_MOISTURE_OUTPUT = {
  AWAKE: 0.055, // kg/h per adult equivalent (ch. 15 local table)
  SLEEPING: 0.0385, // kg/h per adult equivalent = 0.7 × 0.055
  AWAY: 0, // kg/h per adult equivalent
} as const;

/**
 * Occupant heat output per adult equivalent for an EFFECTIVE Eq. 37
 * occupancy factor: linear in the factor per Eq. 39
 * (φ = N_occ × Q_max_occ with N_occ = N_adeq × factor).
 *
 * factor 1 → 90 W; factor 0,7 → 63 W (sleep); factor 0 → 0 W. A
 * fractional factor scales linearly — it must never return the full
 * awake value (the pre-repair helper returned 90 W for any factor other
 * than exactly 0 or 0,7).
 */
export function getOccupantHeatOutputPerAdultEquiv(effectiveOccupancyFactor: number): number {
  return effectiveOccupancyFactor * HUMAN_HEAT_OUTPUT.AWAKE;
}

/**
 * Occupant moisture output per adult equivalent for an EFFECTIVE Eq. 37
 * occupancy factor: linear per Eq. 40. factor 1 → 0,055 kg/h; factor
 * 0,7 → 0,0385 kg/h; fractional factors scale linearly.
 */
export function getOccupantMoistureOutputPerAdultEquiv(effectiveOccupancyFactor: number): number {
  return effectiveOccupancyFactor * HUMAN_MOISTURE_OUTPUT.AWAKE;
}
