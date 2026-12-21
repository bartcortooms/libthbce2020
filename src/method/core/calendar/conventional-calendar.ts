/**
 * Conventional scenario calendar — Th-BCE 2020 Annexe III §4.1.3.1 with the
 * legal-time convention of §3.1.3.3 (REQ-037).
 *
 * The simulation iterates UTC hours (iteration k = 0 … 8759, the weather
 * file order). Every conventional scenario — ch. 15 occupancy, equipment,
 * lighting and setpoint masks, the §5.13 « hlég » bay-opening bands, the
 * §4.6 « h_leg = 9 h » season decision — is written in LEGAL time:
 *
 * §4.1.3.1: « Les fichiers descriptifs sont décrits en heure légale. La
 * correspondante entre les itérations, l'heure UTC, l'heure légale, et le
 * numéro de la case est comme suit :
 *
 * |                              | Itération (à partir de 0) | UTC début | UTC fin | Hleg début | Hleg fin | Numéro case scénario (à partir de 1) |
 * |                              | 0                         | 0H        | 1H      | 1H         | 2 H      | 2 |
 * |                              | 1                         | 1 H       | 2 H     | 2 H        | 3H       | 3 |
 * | Passage à l'heure d'été      | 1895                      | 23 H      | 0H      | 0H         | 1 H      | 1 |
 * |                              | 1896                      | 0H        | 1 H     | 2 H        | 3 H      | 3 |
 * | Passage à l'heure d'hiver    | 7031                      | 23 H      | 0H      | 1 H        | 2 H      | 2 |
 * |                              | 7032                      | 0H        | 1 H     | 1H         | 2 H      | 2 |
 * |                              | 8759                      | 23 H      | 0H      | 1 H        | 2 H      | 2 | »
 *
 * §3.1.3.3 « Calcul de l'heure légale »: « En hiver, le décalage est d'une
 * heure. […] L'heure solaire de 23 à 0 de la veille est donc l'heure légale
 * de 0 à 1 h du jour. En été, le décalage est de deux heures. […] L'heure
 * solaire de 22 à 23 h la veille est donc l'heure légale de 0 à 1 h du jour
 * et l'heure solaire de 23 à 0h de la veille est l'heure légale du jour de
 * 1 h à 2 h. Hleg = lhj + EHLO » with EHLO ∈ {1, 2} (§3.1.2 nomenclature).
 *
 * Reading: legal hour-of-year L(k) = k + EHLO(k), EHLO = 1 for k ≤ 1895 and
 * k ≥ 7032, EHLO = 2 for 1896 ≤ k ≤ 7031. Cell = (L mod 24) + 1. Rows 0, 1,
 * 1895, 1896, 7031 and 7032 all follow from it. The printed 8759 row
 * (« 1 H | 2 H | 2 ») does NOT: with the winter offset that row 1895 and the
 * §3.1.3.3 sentence both fix at one hour, UTC 23H–0H is Hleg 0H–1H, cell 1.
 * The rule is implemented; the isolated row is recorded in REQ-037 as a
 * source inconsistency, not reproduced as a one-hour special case.
 *
 * Legal day: §4.1.3.1 « On suppose que l'année commence un Lundi » with the
 * month-week vector below (52 weeks = 364 days). Iteration 0 is already
 * legal day 1 hour 1H; the last UTC hour (8759) is legal hour 8760 = day 366
 * hour 0H — a trailing hour past the 365-day year, handled like day 365 (a
 * weekday outside the 52-week annual tables).
 */

/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §3.1.2: Htsmd=0…8759, Htsmf=1…8760.
 * Count of hourly UTC timesteps in the conventional year; §4.1.3.1 calendar (REQ-037).
 */
export const HOURS_PER_YEAR = 8760;
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §4.1.3.1: heure du jour h de 1 à 24.
 * 24 hourly cells per conventional day; legal-time offset is accounted for separately.
 */
export const HOURS_PER_DAY = 24;

/**
 * ✅ §4.1.3.1 « Nombre de semaines » per month: 4 4 5 4 5 4 4 5 4 4 5 4
 * (52 weeks; the year starts on a Monday).
 */
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §4.1.3.1: Nombre de semaines, months1–12.
 * Literal dimensionless week counts [4,4,5,4,5,4,4,5,4,4,5,4]; Monday-start year.
 */
export const CONVENTIONAL_WEEKS_PER_MONTH: readonly number[] = [4, 4, 5, 4, 5, 4, 4, 5, 4, 4, 5, 4];

/** ✅ §3.1.3.3 « En hiver, le décalage est d'une heure » (EHLO = 1). */
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §3.1.3.3: winter EHLO=1 hour.
 */
export const WINTER_LEGAL_OFFSET_HOURS = 1;
/** ✅ §3.1.3.3 « En été, le décalage est de deux heures » (EHLO = 2). */
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §3.1.3.3: summer EHLO=2 hours.
 */
export const SUMMER_LEGAL_OFFSET_HOURS = 2;
/** ✅ §4.1.3.1 « Passage à l'heure d'été »: row 1895 is the last EHLO = 1 hour, row 1896 the first EHLO = 2 hour. */
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §4.1.3.1: transition rows1895/1896.
 * 1896 is the first zero-based UTC iteration with EHLO=2 hours (REQ-037).
 */
export const FIRST_SUMMER_TIME_ITERATION = 1896;
/** ✅ §4.1.3.1 « Passage à l'heure d'hiver »: row 7031 (Hleg 1H–2H) is the last EHLO = 2 hour, row 7032 (Hleg 1H–2H) the first EHLO = 1 hour. */
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §4.1.3.1: transition rows7031/7032.
 * 7031 is the last zero-based UTC iteration with EHLO=2 hours (REQ-037).
 */
export const LAST_SUMMER_TIME_ITERATION = 7031;

/**
 * Legal hour of the year that no UTC iteration maps to (the hour skipped at
 * the summer-time transition: L(1895) = 1896, L(1896) = 1898).
 */
/**
 * @source 🔧 Derived from Arrêté du 4 août 2021, Annexe III §3.1.3.3 and §4.1.3.1.
 * Legal-hour coordinate L=k+EHLO: L(1895)=1896, L(1896)=1898; 1897 is skipped (REQ-037).
 */
export const SKIPPED_LEGAL_HOUR_OF_YEAR = 1897;
/**
 * Legal hour of the year that two UTC iterations map to (the hour repeated at
 * the winter-time transition: L(7031) = L(7032) = 7033).
 */
/**
 * @source 🔧 Derived from Arrêté du 4 août 2021, Annexe III §3.1.3.3 and §4.1.3.1.
 * Legal-hour coordinate L=k+EHLO: 7031+2=7032+1=7033; repeated legal hour (REQ-037).
 */
export const REPEATED_LEGAL_HOUR_OF_YEAR = 7033;

export interface ScenarioTime {
  /** UTC iteration 0 … 8759 (weather-file order; the simulation hour index). */
  readonly iteration: number;
  /** Legal hour of the year, 1 … 8760 (= iteration + EHLO). */
  readonly legalHourOfYear: number;
  /** EHLO(k): 1 in winter time, 2 in summer time. */
  readonly legalOffsetHours: 1 | 2;
  /** Legal (conventional) day of the year, 1 … 366 (366 only for iteration 8759). */
  readonly dayOfYear: number;
  /** Legal hour at the START of the timestep, 0 … 23 (« hleg(h) … entre 0 et 23 h »); the ch. 15 matrix index. */
  readonly hourOfDay: number;
  /** « Numéro case scénario (à partir de 1) », 1 … 24 (= hourOfDay + 1). */
  readonly cell: number;
  /** Conventional day of the week, 0 = Monday … 6 = Sunday (§4.1.3.1 Monday-start year). */
  readonly dayOfWeek: number;
}

export interface ConventionalMonthWeek {
  /** Month 1 … 12. */
  readonly month: number;
  /** Week within the month, 1 … 4 or 5 per CONVENTIONAL_WEEKS_PER_MONTH. */
  readonly weekOfMonth: number;
}

function requireIteration(iteration: number): void {
  if (!Number.isInteger(iteration) || iteration < 0 || iteration >= HOURS_PER_YEAR) {
    throw new RangeError(
      `Conventional calendar requires an integer UTC iteration from 0 to ${HOURS_PER_YEAR - 1}; received ${String(iteration)}.`
    );
  }
}

/** EHLO(k) — legal-time offset of UTC iteration k (§3.1.3.3 / §4.1.3.1 transitions). */
export function legalTimeOffsetHours(iteration: number): 1 | 2 {
  requireIteration(iteration);
  return iteration >= FIRST_SUMMER_TIME_ITERATION && iteration <= LAST_SUMMER_TIME_ITERATION
    ? SUMMER_LEGAL_OFFSET_HOURS
    : WINTER_LEGAL_OFFSET_HOURS;
}

/** Legal hour of the year L(k) = k + EHLO(k), 1 … 8760. */
export function legalHourOfYear(iteration: number): number {
  return iteration + legalTimeOffsetHours(iteration);
}

/**
 * Inverse of {@link legalHourOfYear}: the UTC iteration whose timestep starts
 * at legal hour-of-year L (1 … 8760).
 *
 * Fails fast on the two legal hours the mapping cannot invert: 1897 (no
 * iteration starts there — the summer-time skip) and 7033 (iterations 7031
 * and 7032 both start there — the winter-time repeat). Callers that need a
 * window bound must choose a legal hour that is not one of these (the §4.6
 * 9 h and 0 h marks never are: both special hours are ≡ 1 mod 24).
 */
export function iterationAtLegalHourOfYear(legalHour: number): number {
  if (!Number.isInteger(legalHour) || legalHour < 1 || legalHour > HOURS_PER_YEAR) {
    throw new RangeError(
      `Conventional calendar requires an integer legal hour of the year from 1 to ${HOURS_PER_YEAR}; received ${String(legalHour)}.`
    );
  }
  if (legalHour === SKIPPED_LEGAL_HOUR_OF_YEAR) {
    throw new RangeError(
      `Legal hour ${SKIPPED_LEGAL_HOUR_OF_YEAR} is skipped at the summer-time transition (§4.1.3.1 rows 1895/1896): no UTC iteration starts there.`
    );
  }
  if (legalHour === REPEATED_LEGAL_HOUR_OF_YEAR) {
    throw new RangeError(
      `Legal hour ${REPEATED_LEGAL_HOUR_OF_YEAR} is repeated at the winter-time transition (§4.1.3.1 rows 7031/7032): iterations 7031 and 7032 both start there.`
    );
  }
  if (legalHour < SKIPPED_LEGAL_HOUR_OF_YEAR) return legalHour - WINTER_LEGAL_OFFSET_HOURS;
  if (legalHour < REPEATED_LEGAL_HOUR_OF_YEAR) return legalHour - SUMMER_LEGAL_OFFSET_HOURS;
  return legalHour - WINTER_LEGAL_OFFSET_HOURS;
}

/** The legal-time scenario coordinate of UTC iteration k (the one place every scenario consumer reads it from). */
export function scenarioTime(iteration: number): ScenarioTime {
  const legalOffsetHours = legalTimeOffsetHours(iteration);
  const legal = iteration + legalOffsetHours;
  const dayIndex = Math.floor(legal / HOURS_PER_DAY);
  const hourOfDay = legal - dayIndex * HOURS_PER_DAY;
  return {
    iteration,
    legalHourOfYear: legal,
    legalOffsetHours,
    dayOfYear: dayIndex + 1,
    hourOfDay,
    cell: hourOfDay + 1,
    dayOfWeek: dayIndex % 7,
  };
}

/** « Numéro case scénario (à partir de 1) » of UTC iteration k. */
export function scenarioCell(iteration: number): number {
  return scenarioTime(iteration).cell;
}

/**
 * Conventional (month, week-of-month) of a legal day per the §4.1.3.1
 * month-week vector — the index of the ch. 15 annual « facteur correctif de
 * la semaine » tables. Days 365 and 366 fall after the 52 conventional weeks
 * (364 days) and belong to no month: the result is `undefined` and the
 * annual tables do not apply to them.
 */
export function conventionalMonthWeek(dayOfYear: number): ConventionalMonthWeek | undefined {
  if (!Number.isInteger(dayOfYear) || dayOfYear < 1 || dayOfYear > 366) {
    throw new RangeError(
      `Conventional calendar requires an integer legal day from 1 to 366; received ${String(dayOfYear)}.`
    );
  }
  let weekIndex = Math.floor((dayOfYear - 1) / 7); // 0-based week of the year
  for (let month = 1; month <= CONVENTIONAL_WEEKS_PER_MONTH.length; month++) {
    const weeks = CONVENTIONAL_WEEKS_PER_MONTH[month - 1];
    if (weekIndex < weeks) return { month, weekOfMonth: weekIndex + 1 };
    weekIndex -= weeks;
  }
  return undefined;
}
