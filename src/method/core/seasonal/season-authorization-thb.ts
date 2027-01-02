/**
 * C_Ein_Détermination des saisons — Th-BCE 2020 Annexe III §4.6, Th-B (Bbio).
 *
 * Determines the daily heating/cooling authorizations Aut_ch,pro(j) and
 * Aut_fr,pro(j) from the discomfort degree-hours and the rolling means of the
 * raw needs, per the exact §4.6.3 recurrences:
 *
 * Heating (§4.6.3.1, Eq. 76-81):
 * - days 1-56: authorized (initial 8 weeks);
 * - days 57-182: stays on until the 4-week mean of heating needs MG_bch
 *   drops to Seuil_fin,ch = 2 Wh/m² (with ≥1 week of operation); ONE
 *   provisional stop may be reverted (restart) when the cold-discomfort
 *   sum MG_dh,ch reaches Seuil_debut,ch = 40 °C·h (occupancy-scaled), tested
 *   from the day after the stop (s+1) over the cold degree-hours from the
 *   first 9h-day of effective stop [9h(s), 9h(s+1)) (Eq. 78/68; AMB-054 🔧 —
 *   the §4.6.3.1.1 bullet prints s+2); the second stop is definitive
 *   (Seuil_Nb_redemarrage = 1, Eq. 67);
 * - days 183-252: forbidden;
 * - days 253-365: starts when MG_dh,ch ≥ 40 °C·h (occupancy-scaled), then
 *   stays on to year end.
 *
 * Cooling (§4.6.3.2, Eq. 82-90):
 * - days 1-7: off;
 * - days 8-182: starts when the hot-discomfort sum MG_dh,fr ≥ 40 °C·h
 *   (occupancy-scaled), then stays on;
 * - days 183-245: authorized unconditionally;
 * - days 246-365: stops when the 4-week mean of cooling needs MG_bfr drops
 *   to Seuil_fin,fr = 2 Wh/m²; once stopped, off for good.
 *
 * Discomfort inputs (§4.5 Indicateurs de confort):
 * - cold: Δθop_inc_cons,ch(h) = occupation × max(0, θiich − θop,moy(0;0))
 *   (Eq. 56/60 — against the heating setpoint);
 * - hot: the gap that Tables 9 and 10 choose for category 1 (AMB-052),
 *   Δθop_inc_C1,fr(h) = occupation × max(0, θop,moy(0;0) − MAX(θiifr; 0.33·θrm + 20.8))
 *   (Eqs. 58 and 61). The whole gap counts: AMB-036 reads the cold indicator in
 *   the factor of Eq. 61 as a copy. θrm is the outdoor running mean of Eq. 57.
 *
 * θop,moy(0;0) is the ZERO-SYSTEM-POWER operative temperature — the dynamic
 * behavior line's free-evolution sensed temperature θsd_0(h) (REQ-015),
 * NOT the achieved (system-held) temperature. Using the held temperature
 * would freeze every discomfort sum at 0 as soon as systems run.
 *
 * All decisions are taken once per day at hlég = 9 h and hold until 9 h the
 * next day (§4.6.3.1.1). « hlég » and « jour j » are LEGAL time (§4.1.3.1 /
 * REQ-037): the sheet derives them from the UTC iteration through the
 * conventional calendar, so the decision fires on the legal hour-8 timestep
 * (UTC 7 h in winter time, 6 h in summer time) and the day index is the
 * legal day. History is indexed by UTC iteration (unique, sequential); the
 * AMB-037 windows stay 672 timesteps, the one-day sums run between legal
 * 9 h marks (23 or 25 iterations on the two DST days). i_clim: for Bbio the
 * cooling needs are computed
 * even without a cooling system (Annexe II §5.2.1), so the i_clim = 0
 * short-circuit of §4.6.3.2 does not apply in Th-B. ✅
 *
 * REQ-026. Compute authorization from the prescribed histories for each season.
 */

import { SeasonType, SeasonalAuthorization, type OwnSeasonDates } from './types.js';
import { logger } from '../../utils/logger.js';
import {
  HOURS_PER_DAY,
  HOURS_PER_YEAR,
  WINTER_LEGAL_OFFSET_HOURS,
  iterationAtLegalHourOfYear,
  scenarioTime,
} from '../calendar/conventional-calendar.js';

/** Seuil_debut (ch and fr): 40 °C·h ✅ §4.6.2 Tableau 8 */
export const SEUIL_DEBUT_DEGREE_HOURS = 40;
/** Our hypothesis COOLING_START_THRESHOLD (AMB-590): 152 more occupied hours. The text has no such value. It is also the hour at which the sum begins, 8 h UTC on day 7. */
const HYPOTHESIS_COOLING_START_OCCUPIED_HOURS = 152;
/** The hours with somebody home in a week, for which the 152 were found. Another use takes the same part of its own week (AMB-590). That scaling is ours too. */
const OCCUPIED_HOURS_OF_A_WEEK_AT_HOME = 132;
/** The same hypothesis: Eq. 84 as printed also takes off the day that Eq. 82 has just left out, so 27 days remain. */
const HOURS_27D = 27 * 24;
export type CoolingStartRule = 'OWN_HYPOTHESIS:COOLING_START';
/** Our hypothesis HEATING_START_SUM (AMB-625): 28 days are added to the first, and then Eq. 70 takes away the day that it prints. So the first two days stay in the sum, beside the last 27. */
const HEATING_START_DAYS_THAT_STAY = 2;
export type HeatingStartRule = 'OWN_HYPOTHESIS:HEATING_START';
/** Our hypothesis SEASON_AT_8_UTC (AMB-542): the season changes at 8 h UTC the whole year, so at 10 h by the clock in summer time. */
export type SeasonHourRule = 'OWN_HYPOTHESIS:SEASON_AT_8_UTC';
/** Seuil_fin (ch and fr): 2 Wh/m² ✅ §4.6.2 Tableau 8 */
export const SEUIL_FIN_NEEDS_WH_PER_M2 = 2;
/** Seuil_Nb_redemarrage = 1 ✅ Eq. 67 */
export const SEUIL_NB_REDEMARRAGE = 1;
/** Decision hour: hlég = 9 h ✅ §4.6.3.1.1 */
export const DECISION_HOUR = 9;
/** The same hour in UTC in winter time. Our hypothesis SEASON_AT_8_UTC keeps it in summer time. */
const DECISION_HOUR_UTC = DECISION_HOUR - WINTER_LEGAL_OFFSET_HOURS;

export interface SeasonHourInput {
  /**
   * UTC iteration 0 … 8759 (the simulation hour index). The legal day and
   * hour are derived from it (§4.1.3.1 / REQ-037); pushes must be sequential.
   */
  iteration: number;
  /** iocc_zone(h): true when the zone is occupied */
  occupied: boolean;
  /** θop,moy(0;0)(h): operative temperature at zero system power (°C) */
  thetaOpZeroPowerC: number;
  /** Heating-need magnitude of the hour (Wh, whole area), before season gating. */
  qSysChWh: number;
  /**
   * Cooling-need magnitude (Wh, whole area), before season gating. The annual
   * caller uses ThermalEngine's positive coolingPower accounting convention;
   * this is not the signed cooling power printed in §8.1 Eq.810.
   */
  qSysFrWh: number;
}

export interface SeasonDiagnostics {
  mgDhCh: number; // °C·h cold-discomfort sliding sum
  mgDhFr: number; // °C·h hot-discomfort sliding sum
  mgBch: number; // Wh/m² 4-week mean heating needs
  mgBfr: number; // Wh/m² 4-week mean cooling needs
  nbRedemarrage: number;
}

const HOURS_28D = 28 * 24; // 672

function requireFiniteInput(value: number, name: string): void {
  if (!Number.isFinite(value)) {
    throw new Error(`SeasonAuthorizationThB: ${name} must be explicit and finite; received ${String(value)}.`);
  }
}

export class SeasonAuthorizationThB {
  private readonly areaM2: number;
  private readonly heatingSetpointC: number;
  private readonly coolingSetpointC: number;
  private readonly setpointsAt: ((iteration: number) => { heating: number; cooling: number }) | undefined;
  private readonly nbHOccRef: number;
  private readonly runningMeanC: readonly number[];
  private readonly coolingStart: CoolingStartRule | undefined;
  private readonly heatingStart: HeatingStartRule | undefined;
  private readonly seasonHour: SeasonHourRule | undefined;

  // Hourly history (index = UTC iteration 0 … 8759)
  private dhCh: number[] = [];
  private dhFr: number[] = [];
  /** Excess above the hot limit, whether or not somebody is home (°C). */
  private lastZeroPowerC: number | undefined; // of the hour before
  private qCh: number[] = [];
  private qFr: number[] = [];
  private iocc: number[] = [];

  // Daily authorizations (index = legal dayOfYear, decisions at hlég = 9h)
  private autChByDay: Map<number, 0 | 1> = new Map();
  private autFrByDay: Map<number, 0 | 1> = new Map();

  // Current (between decisions) authorization
  private autCh: 0 | 1 = 1; // days 1-56 conventional
  /** By the rules of a cooled group, also where `usesCoolingSeason` is false. Week 1 conventional. */
  private autFr: 0 | 1 = 0;

  // MG state
  private mgDhCh = 0;
  private nbHOccSommeCh = 0;
  private mgDhFr = 0;
  private mgDhFrStarted = false;
  private nbHOccSommeFr = 0;
  private mgBch = 0;
  private mgBchNbHours = 0; // Nb_h_total_somme_ch
  private mgBchInitialized = false;
  private mgBfr = 0;

  private nbRedemarrage = 0;
  private chStopDay: number | undefined; // day the spring stop was decreed
  private chRestartDay: number | undefined; // legal day of the one spring restart
  private lastPushedHour = -1;
  private warnedNonSequential = false;

  constructor(cfg: {
    areaM2: number;
    heatingSetpointC: number;
    coolingSetpointC: number;
    /** θiich(h) and θiifr(h) of Eqs. 56 to 61 (AMB-581). Without it the two above hold in every hour. */
    setpointsAt?: ((iteration: number) => { heating: number; cooling: number }) | undefined;
    /** Nb_h_occ_ref: occupied hours of a reference week (Eq. 66) */
    nbHOccRef: number;
    /** θrm of each UTC day (Eq. 57), from `runningMeanByDay` */
    runningMeanC: readonly number[];
    /** Another rule than Eqs. 82–84 and 88 for the first day of cooling. */
    coolingStart?: CoolingStartRule | undefined;
    /** Another sum than Eqs. 68–70 for the days on which heating starts in autumn and again in spring. */
    heatingStart?: HeatingStartRule | undefined;
    /** Another hour than 9 h legal time for the decision and for the ends of the sums. */
    seasonHour?: SeasonHourRule | undefined;
  }) {
    for (const name of ['areaM2', 'nbHOccRef', 'heatingSetpointC', 'coolingSetpointC'] as const) {
      requireFiniteInput(cfg[name], name);
    }
    if (!(cfg.areaM2 > 0)) throw new Error('SeasonAuthorizationThB: areaM2 must be > 0');
    if (!(cfg.nbHOccRef > 0)) {
      throw new Error(
        'SeasonAuthorizationThB: nbHOccRef must be > 0 (Eq. 66 — occupied hours of a reference week)'
      );
    }
    this.areaM2 = cfg.areaM2;
    this.heatingSetpointC = cfg.heatingSetpointC;
    this.coolingSetpointC = cfg.coolingSetpointC;
    this.setpointsAt = cfg.setpointsAt;
    this.nbHOccRef = cfg.nbHOccRef;
    if (!Array.isArray(cfg.runningMeanC)) throw new Error('SeasonAuthorizationThB: runningMeanC must give θrm for each UTC day.');
    this.runningMeanC = cfg.runningMeanC;
    this.coolingStart = cfg.coolingStart;
    this.heatingStart = cfg.heatingStart;
    this.seasonHour = cfg.seasonHour;
  }

  getAuthorization(): SeasonalAuthorization {
    // REQ-050: a Th-D period starts on its UTC climate day, including hours
    // before the legal 9h seasonal decision. Th-B's hook is always false.
    const heatingAuthorized = this.autCh === 1 &&
      !this.isAdaptivePeriod(Math.min(this.lastPushedHour + 1, HOURS_PER_YEAR - 1));
    const coolingAuthorized = this.usesCoolingSeason() && this.autFr === 1;
    // Tableau 11
    const seasonType = heatingAuthorized
      ? coolingAuthorized
        ? SeasonType.MIXED
        : SeasonType.HEATING
      : coolingAuthorized
        ? SeasonType.COOLING
        : SeasonType.MID_SEASON;
    return { heatingAuthorized, coolingAuthorized, seasonType };
  }

  /** Th-B has no adaptive-period prohibition; Th-D supplies its actual climate flag. */
  protected isAdaptivePeriod(_iteration: number): boolean { return false; }

  /** AMB-049: whether a cooled group would be in its cooling season now (Eqs. 87–90). In Th-C the ceiling fans of a group without cooling need it. */
  inSeasonAsIfCooled(): boolean { return this.autFr === 1; }

  /** Th-B counts cooling needs without an installed system, and Th-D has the season without a machine (AMB-088). */
  protected usesCoolingSeason(): boolean { return true; }

  /** Th-B allows sparse or repeated diagnostic hours. Annual Th-D requires consecutive hours. */
  protected requiresSequentialHours(): boolean { return false; }

  /** ✅ The setpoints of the hour (Eqs. 56 to 61, pp. 75 to 77). Th-C and Th-D have their own timetable. */
  protected getHourSetpoints(iteration: number): { heating: number; cooling: number } {
    return this.setpointsAt?.(iteration) ?? { heating: this.heatingSetpointC, cooling: this.coolingSetpointC };
  }

  /**
   * The first day whose test for a restart in spring has a day without heating behind it, as seen on `day`, or nothing while the heating still runs or runs again.
   * Th-B/Th-D: own and effective seasons coincide; Th-C supplies its daily propagation history.
   */
  protected springRestartFirstTestDay(ownStopDay: number, _day: number): number | undefined { return ownStopDay + 1; }

  getDiagnostics(): SeasonDiagnostics {
    return {
      mgDhCh: this.mgDhCh,
      mgDhFr: this.mgDhFr,
      mgBch: this.mgBch,
      mgBfr: this.mgBfr,
      nbRedemarrage: this.nbRedemarrage,
    };
  }

  /**
   * ✅ Annexe III §4.6.3.4.1 (master3250–3260; JOE7251–7279): dates for
   * the project output sheet. Each rise assigns the start day, each fall the
   * end day; later transitions replace the previous assignment. Project only
   * actual consecutive daily decisions, never the control's missing-day
   * fallback. This getter changes no history, authorization or restart state.
   */
  getSeasonDates(): OwnSeasonDates {
    let heatingStartDay: number | undefined;
    let heatingEndDay: number | undefined;
    let coolingStartDay: number | undefined;
    let coolingEndDay: number | undefined;
    for (const [day, authorization] of this.autChByDay) {
      const previous = this.autChByDay.get(day - 1);
      if (previous !== undefined && previous < authorization) heatingStartDay = day;
      if (previous !== undefined && previous > authorization) heatingEndDay = day;
    }
    for (const [day, authorization] of this.autFrByDay) {
      const previous = this.autFrByDay.get(day - 1);
      if (previous !== undefined && previous < authorization) coolingStartDay = day;
      if (previous !== undefined && previous > authorization) coolingEndDay = day;
    }
    return { heatingStartDay, heatingEndDay, coolingStartDay, coolingEndDay };
  }

  /**
   * Push one simulated hour (must be called sequentially from iteration 0;
   * the legal day and hour are derived from `input.iteration`). Decisions
   * are re-evaluated when the legal hour-8 timestep is pushed (the window
   * ends at hlég = 9 h); the returned authorization applies to subsequent
   * hours.
   */
  pushHour(input: SeasonHourInput): SeasonalAuthorization {
    const legal = scenarioTime(input.iteration); // fails fast outside 0 … 8759
    // Validate the entire physical input before advancing the cursor or any
    // history/mean, including when an existing diagnostic hour is replayed.
    // Otherwise a failed hour can leave unrecoverable NaN in future decisions.
    if (typeof input.occupied !== 'boolean') {
      throw new Error('SeasonAuthorizationThB: occupied must be an explicit boolean.');
    }
    for (const name of ['thetaOpZeroPowerC', 'qSysChWh', 'qSysFrWh'] as const) {
      requireFiniteInput(input[name], name);
    }
    for (const name of ['qSysChWh', 'qSysFrWh'] as const) {
      if (input[name] < 0) {
        throw new Error(`SeasonAuthorizationThB: ${name} must be a nonnegative energy magnitude in Wh.`);
      }
    }
    const absHour = input.iteration;
    if (this.requiresSequentialHours() && absHour !== this.lastPushedHour + 1) {
      throw new Error(`DH season requires sequential hours: expected ${this.lastPushedHour + 1}, received ${absHour}.`);
    }
    if (absHour <= this.lastPushedHour) {
      // Replaying an hour leaves its recorded history and authorizations intact.
      return this.getAuthorization();
    }
    if (absHour !== this.lastPushedHour + 1 && this.lastPushedHour >= 0) {
      // A diagnostic call can skip hours. The §4.6 sums then omit their
      // contributions and become lower bounds. Annual runs require sequential hours.
      if (!this.warnedNonSequential) {
        this.warnedNonSequential = true;
        logger.warn(
          `SeasonAuthorizationThB: non-sequential hour push (expected ${this.lastPushedHour + 1}, ` +
            `got ${absHour}); intermediate hours contribute 0 to the §4.6 sliding sums.`
        );
      }
    }
    this.lastPushedHour = absHour;

    // Discomfort degree-hours at zero system power (§4.5)
    const occ = input.occupied ? 1 : 0;
    const setpoints = this.getHourSetpoints(absHour);
    this.iocc[absHour] = occ;
    // Under our hypotheses an hour with somebody home takes the temperature of the hour before, and its own limit.
    const coldness = this.heatingStart ? this.lastZeroPowerC : input.thetaOpZeroPowerC;
    this.dhCh[absHour] = coldness === undefined ? 0 : occ * Math.max(0, setpoints.heating - coldness); // Eq. 60
    const warmth = this.coolingStart ? this.lastZeroPowerC : input.thetaOpZeroPowerC;
    this.dhFr[absHour] = warmth === undefined ? 0 : occ * Math.max(0, warmth - this.hotLimit(absHour, setpoints.cooling));
    this.lastZeroPowerC = input.thetaOpZeroPowerC;

    this.qCh[absHour] = input.qSysChWh;
    this.qFr[absHour] = input.qSysFrWh;

    // Daily decision at hlég = 9 h: the §4.6 windows all end at 9h(jour j),
    // i.e. they include everything up to and including the legal hour-8
    // timestep. Deciding when legal hour 8 has been pushed makes the new
    // authorization effective from the legal hour-9 timestep onwards,
    // matching "la valeur obtenue est conservée … jusqu'à hlég = 9h le jour
    // j+1".
    if (this.decidesAfter(absHour, legal.hourOfDay)) {
      this.decide(legal.dayOfYear);
    }

    return this.getAuthorization();
  }

  // --- helpers -----------------------------------------------------------

  /** 🔧 AMB-052: θop_inc_max_C1 of Eq. 58, with θiifr(h) of this hour and θrm of its UTC day. */
  private hotLimit(iteration: number, coolingSetpointC: number): number {
    const mean = this.runningMeanC[Math.floor(iteration / HOURS_PER_DAY)];
    if (mean === undefined || !Number.isFinite(mean)) throw new Error('SeasonAuthorizationThB: runningMeanC lacks the UTC day of this hour.');
    return Math.max(coolingSetpointC, 0.33 * mean + 18.8 + 2);
  }

  /** Sum of arr over absolute hours [from, to) */
  private sum(arr: number[], from: number, to: number): number {
    let s = 0;
    for (let h = Math.max(0, from); h < to; h++) s += arr[h] ?? 0;
    return s;
  }

  /**
   * UTC iteration whose timestep starts at legal (day d, hour h). Legal
   * hours before iteration 0 (day 1 hour 0H precedes the simulation) map to
   * a negative index with the winter offset, which the history sums clamp;
   * a mark past the last iteration is a caller bug and throws; the two non-invertible
   * legal hours (§4.1.3.1 skip/repeat) are ≡ 1 mod 24 and never a 0 h or
   * 9 h mark.
   */
  private iterationAtLegal(d: number, h: number): number {
    const legalHour = (d - 1) * HOURS_PER_DAY + h;
    if (legalHour > HOURS_PER_YEAR) {
      throw new RangeError(
        `SeasonAuthorizationThB: legal day ${d} hour ${h} lies past the last iteration; no §4.6 window mark can be there.`
      );
    }
    if (legalHour < 1) return legalHour - 1; // pre-simulation mark; clamped by the sums
    return iterationAtLegalHourOfYear(legalHour);
  }

  /** Whether the season is decided when this hour has passed. */
  private decidesAfter(iteration: number, legalHour: number): boolean {
    return this.seasonHour === undefined ? legalHour === DECISION_HOUR - 1 : iteration % HOURS_PER_DAY === DECISION_HOUR_UTC - 1;
  }

  /** UTC iteration of hlég = 9 h on legal day d (window bound), or of 8 h UTC with SEASON_AT_8_UTC. */
  private nineAm(d: number): number {
    if (this.seasonHour !== undefined) return (d - 1) * HOURS_PER_DAY + DECISION_HOUR_UTC;
    return this.iterationAtLegal(d, DECISION_HOUR);
  }

  /** Occupancy-scaled start threshold: 40 × MAX(0.5; NbOccSomme/(4×NbOccRef)) */
  private startThreshold(nbOccSomme: number): number {
    return (
      SEUIL_DEBUT_DEGREE_HOURS * Math.max(0.5, nbOccSomme / (4 * this.nbHOccRef))
    );
  }

  private autChOn(day: number): 0 | 1 {
    return this.autChByDay.get(day) ?? (day <= 56 ? 1 : day >= 253 ? 0 : 1);
  }

  // --- daily decision (at 9h of day j) ------------------------------------

  private decide(j: number): void {
    this.updateMgDhCh(j);
    this.updateMgDhFr(j);
    this.updateMgBch(j);
    this.updateMgBfr(j);
    this.decideHeating(j);
    this.decideCooling(j);
    this.autChByDay.set(j, this.autCh);
    this.autFrByDay.set(j, this.usesCoolingSeason() ? this.autFr : 0);
  }

  /**
   * MG_dh,ch (Eq. 68-70): sliding SUM of cold-discomfort degree-hours over a
   * window growing from 1 day to 4 weeks, evaluated 9h-to-9h. Measured in two
   * contexts: autumn (from day 253 until the heating season starts) and
   * spring restart (from the day after a provisional stop, seeded over the
   * first 9h-day of effective stop; AMB-054).
   */
  private updateMgDhCh(j: number): void {
    let contextStart: number | undefined;
    const restartTest = this.chStopDay === undefined ? undefined : this.springRestartFirstTestDay(this.chStopDay, j);
    if (j >= 253 && this.autCh === 0) {
      contextStart = 253;
    } else if (
      j >= 57 &&
      j <= 182 &&
      this.autCh === 0 &&
      this.chStopDay !== undefined &&
      restartTest !== undefined && j >= restartTest && // AMB-054
      this.nbRedemarrage < SEUIL_NB_REDEMARRAGE
    ) {
      // 🔧 AMB-054. Eq. 78 launches the restart test once « une
      // journée de coupure effective est passée » (Aut_ch,eff(j−1) = 0, i.e.
      // j = s+1 under Eq. 91) and §4.6.3.1.1 computes MG_dh_ch « lorsqu'est
      // évaluée la nécessité de redémarrer », so the sum starts at s+1 with
      // the Eq. 68 one-day seed over [9h(s), 9h(s+1)). The §4.6.3.1.1 bullet
      // (Aut_ch,eff(j−2) = 0, « deuxième jour ») prints s+2; the tie is broken
      // on official evidence (AMB-054).
      contextStart = restartTest;
    }

    if (contextStart === undefined) {
      this.mgDhCh = 0;
      this.nbHOccSommeCh = 0;
      return;
    }
    if (this.heatingStart) {
      this.sumAsPrinted(this.nineAm(contextStart - 1), this.nineAm(j));
      return;
    }
    // AMB-037: clean half-open 672-timestep window [9h(j) − 672 h, 9h(j)) (Eq. 70).
    const windowFrom = Math.max(this.nineAm(contextStart - 1), this.nineAm(j) - HOURS_28D);
    const windowTo = this.nineAm(j);
    this.mgDhCh = this.sum(this.dhCh, windowFrom, windowTo);
    this.nbHOccSommeCh = this.sum(this.iocc, windowFrom, windowTo);
  }

  /**
   * Our hypothesis HEATING_START_SUM (AMB-625). Eqs. 68 to 70 from `first` on, with the day that Eq. 70 prints: the day after the oldest leaves,
   * so the days before it stay. The cold ends an hour before the decision, the hours with somebody home do not.
   */
  private sumAsPrinted(first: number, to: number): void {
    const kept = Math.min(first + HEATING_START_DAYS_THAT_STAY * HOURS_PER_DAY, to), from = Math.max(kept, to - HOURS_27D);
    this.mgDhCh = this.sum(this.dhCh, first - 1, kept - 1) + this.sum(this.dhCh, from - 1, to - 1);
    this.nbHOccSommeCh = this.sum(this.iocc, first, kept) + this.sum(this.iocc, from, to);
  }

  /**
   * MG_dh,fr (Eq. 82-84): sliding SUM of the hot-discomfort degree-hours
   * Δθop_inc_C1,fr (AMB-052), evaluated from day 8 until day 183
   * (excluded), window growing from 1 day to 4 weeks then sliding. Under our hypothesis it slides over 27 days, and begins on the same day.
   */
  private updateMgDhFr(j: number): void {
    if (j < 8 || j >= 183) {
      this.mgDhFrStarted = false;
      return;
    }
    this.mgDhFrStarted = true;
    // AMB-037: clean half-open 672-timestep window [9h(j) − 672 h, 9h(j)) (Eq. 84).
    const windowTo = this.nineAm(j);
    const windowFrom = Math.max(this.nineAm(7), windowTo - (this.coolingStart ? HOURS_27D : HOURS_28D));
    this.mgDhFr = this.sum(this.dhFr, windowFrom, windowTo);
    this.nbHOccSommeFr = this.sum(this.iocc, windowFrom, windowTo) + (this.coolingStart ? HYPOTHESIS_COOLING_START_OCCUPIED_HOURS * this.nbHOccRef / OCCUPIED_HOURS_OF_A_WEEK_AT_HOME : 0);
  }

  /**
   * MG_bch (Eq. 71-75): 4-week rolling MEAN of raw heating needs (Wh/m² per
   * hour), evaluated while heating runs during days 57-182. After a restart
   * the mean re-initializes one week after over the SEVEN days of operation
   * (Eq. 73 with Nb_h_total_somme_ch = 168; AMB-044) and extends
   * progressively back to 672 h (Eq. 74), then slides as the clean 672-h
   * window (Eq. 72/75, AMB-037).
   */
  private updateMgBch(j: number): void {
    if (j < 57 || j > 182 || this.autCh !== 1) {
      if (j < 57) this.mgBchInitialized = false;
      return;
    }

    // REQ-026: §4.6.3.1.2 starts the calculation after the first completed
    // week of operation. Aut(j−1)=1 and Aut(j−8)=0 alone can match several
    // days after a multi-day stop; retain the actual restart event instead.
    if (this.chRestartDay !== undefined && j < this.chRestartDay + 7) return;

    if (!this.mgBchInitialized || j === 57) {
      // Eq. 71: init over the full previous 4 weeks
      this.mgBchNbHours = HOURS_28D;
      this.mgBch =
        this.sum(this.qCh, this.nineAm(j) - HOURS_28D, this.nineAm(j)) /
        this.mgBchNbHours /
        this.areaM2;
      this.mgBchInitialized = true;
      return;
    }

    if (this.chRestartDay !== undefined && j === this.chRestartDay + 7) {
      // AMB-044: Eq. 73 initializes once after seven legal days with
      // Nb_h_total_somme_ch = 168 — « Nombre d'heures total cumulé sur la
      // période où sont sommés les besoins » (Tableau 8). The numerator is
      // therefore the sum over those 168 hours, [9h(j−7), 9h(j)), i.e. the
      // completed first week of operation, so that MG_bch is a mean over Nb
      // hours and the Eq. 74 recurrence Nb(j)·MG(j) = Nb(j−1)·MG(j−1) + day
      // preserves it. The printed one-day bounds « 9h(jour j−1) … 9h(jour j) »
      // over 168 h would be one-seventh of a daily mean and would force the
      // ≤ 2 Wh/m² definitive stop on every restart's seventh day (a day would
      // need > 336 Wh/m² to survive), leaving Eq. 74/75 unreachable. Eq. 74
      // follows.
      this.mgBchNbHours = 168;
      this.mgBch =
        this.sum(this.qCh, this.nineAm(j - 7), this.nineAm(j)) /
        this.mgBchNbHours /
        this.areaM2;
      return;
    }

    if (this.mgBchNbHours < HOURS_28D) {
      // Eq. 74: progressive extension
      const daySum = this.sum(this.qCh, this.nineAm(j - 1), this.nineAm(j)) / this.areaM2;
      const prevNb = this.mgBchNbHours;
      this.mgBchNbHours = Math.min(HOURS_28D, prevNb + 24);
      this.mgBch = (prevNb * this.mgBch + daySum) / this.mgBchNbHours;
    } else {
      // Eqs. 72 and 75 (AMB-037). The « décalage » of the
      // four-week mean is computed as the window itself, the clean half-open
      // 672-timestep window [9h(j) − 672 h, 9h(j)) that Tableau 8 declares
      // (« du jour j-28 au jour j-1 inclus (672 pas de temps) ») and Eq. 71
      // instantiates. The printed subtraction bounds [9h(j−28), 9h(j−27))
      // drop a day 27 days older than the one added — a frame slip that
      // strands the first window day and never drops day j−28 — so they are
      // not applied. Same reading as Eq. 70/84 and Eq. 86.
      this.mgBch =
        this.sum(this.qCh, this.nineAm(j) - HOURS_28D, this.nineAm(j)) / HOURS_28D / this.areaM2;
    }
  }

  /**
   * MG_bfr (Eq. 85-86): 4-week rolling MEAN of raw cooling needs (Wh/m² per
   * hour) over the clean 672-h window (AMB-037), evaluated from day 246 to
   * year end.
   */
  private updateMgBfr(j: number): void {
    if (j < 246) return;
    // Eq. 85 (day 246) and Eq. 86 (AMB-037). The
    // « décalage » is computed as the clean half-open 672-timestep window
    // [9h(j) − 672 h, 9h(j)) of Tableau 8 and Eq. 85, not with the printed
    // subtraction bounds [9h(j−28), 9h(j−27)), which would keep day 218 in
    // MG_bfr for the rest of the year and never drop day j−28. Same reading
    // as Eq. 70/84 and Eq. 72/75.
    this.mgBfr =
      this.sum(this.qFr, this.nineAm(j) - HOURS_28D, this.nineAm(j)) / HOURS_28D / this.areaM2;
  }

  /** Heating assembly (Eq. 76-81), Th-B (no Th-D adaptive clauses). */
  private decideHeating(j: number): void {
    // REQ-050. In Eqs. 76, 77 and 80, 1 means an adaptive comfort period,
    // consistent with the repeated « en période de confort adaptatif ».
    if (this.isAdaptivePeriod(this.lastPushedHour)) {
      if (this.autCh === 1) this.chStopDay = j;
      this.autCh = 0;
      return;
    }
    if (j <= 56) {
      this.autCh = 1; // Eq. 76
      return;
    }
    if (j >= 183 && j <= 252) {
      this.autCh = 0; // Eq. 79
      return;
    }
    if (j >= 253) {
      // Eq. 81
      if (this.autCh === 0) {
        if (this.mgDhCh >= this.startThreshold(this.nbHOccSommeCh)) {
          this.autCh = 1;
        }
      }
      return; // once on, stays on to year end
    }
    // Days 57-182 (Eq. 78)
    if (this.autCh === 1) {
      let last7AllOn = true;
      for (let d = j - 7; d <= j - 1; d++) {
        if (this.autChOn(d) !== 1) last7AllOn = false;
      }
      if (this.mgBch <= SEUIL_FIN_NEEDS_WH_PER_M2 && last7AllOn) {
        this.autCh = 0;
        this.chStopDay = j;
      }
    } else {
      const restartTest = this.chStopDay === undefined ? undefined : this.springRestartFirstTestDay(this.chStopDay, j);
      // Eq. 78: the restart test runs from the day after the stop, once one
      // 9h-day of effective stop has passed (AMB-054; see updateMgDhCh).
      if (
        this.chStopDay !== undefined &&
        restartTest !== undefined && j >= restartTest && // AMB-054
        this.nbRedemarrage < SEUIL_NB_REDEMARRAGE &&
        this.mgDhCh >= this.startThreshold(this.nbHOccSommeCh)
      ) {
        this.autCh = 1;
        this.nbRedemarrage += 1;
        this.chRestartDay = j;
      }
    }
  }

  /**
   * Cooling assembly (Eq. 87-90). i_clim is conventionally 1 for Bbio, which counts cooling needs without a system,
   * and in Th-D (AMB-088), where the season is one of use and starts no machine. In Th-C an uncooled group has no season
   * (§4.6.3.2), and `usesCoolingSeason` hides this one from it. Only its ceiling fans read it (AMB-049), unless
   * the hypothesis SUMMER_SEASON_WITHOUT_COOLING gives it to homes.
   */
  private decideCooling(j: number): void {
    // Eqs. 88 and 90, « en mode Th-D »: the adaptive period opens the season and keeps it open. Eq. 88 prints « ≥ 0 »
    // for the indicator, which always holds; p. 90 names the first day of the period, so it is read as 1.
    const adaptive = this.isAdaptivePeriod(this.lastPushedHour);
    if (j < 8) {
      this.autFr = 0; // Eq. 87
      return;
    }
    if (j >= 183 && j <= 245) {
      this.autFr = 1; // Eq. 89
      return;
    }
    if (j >= 246) {
      // Eq. 90: once stopped, off for good
      if (this.autFr === 1 && this.mgBfr <= SEUIL_FIN_NEEDS_WH_PER_M2 && !adaptive) {
        this.autFr = 0;
      }
      return;
    }
    // Days 8-182 (Eq. 88)
    if (this.autFr === 0) {
      const threshold = this.startThreshold(this.nbHOccSommeFr);
      if (adaptive || (this.mgDhFrStarted && this.mgDhFr >= threshold)) {
        this.autFr = 1;
      }
    }
    // once on, stays on through this period
  }
}
