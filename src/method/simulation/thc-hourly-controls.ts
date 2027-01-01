/** REQ-060: consumption-only relaunch and own-season history for the isolated MI group. */
import { resolveSiteExteriorBaseTemperature, type SiteExteriorBaseTemperatureDeclaration,
  type ExteriorBaseTemperatureSite } from '../core/climate/site-base-temperature.js';
import type { Meters } from '../utils/units.js';
import { assertHeatingTable96Applicability } from '../core/thermal-model/underfloor-hydraulic-hour.js';
import { runningMeanByDay } from '../core/climate/running-mean.js';
import { scenarioTime } from '../core/calendar/conventional-calendar.js';
import { UsageType } from '../core/building/types.js';
import { referenceWeekOccupiedHours } from '../core/internal-gains/conventional-scenario.js';
import { getResidentialSetpointScenario, getResidentialZoneOccupancy } from '../core/internal-gains/schedule-matrices.js';
import { SeasonAuthorizationThB, type CoolingStartRule, type HeatingStartRule, type SeasonHourInput, type SeasonHourRule } from '../core/seasonal/season-authorization-thb.js';
import { RESIDENTIAL_SETPOINTS } from '../utils/residential-setpoints.js';
import { type Celsius, celsius } from '../utils/units.js';

export function residentialThCScenario(iteration: number) {
  const time = scenarioTime(iteration);
  const selector = getResidentialSetpointScenario(time.dayOfYear, time.hourOfDay);
  const period = selector === 1 ? 'comfort' : selector === 0 ? 'reducedShort' : 'reducedLong';
  return { ...time, selector, occupied: getResidentialZoneOccupancy(time.dayOfYear, time.hourOfDay),
    heating: RESIDENTIAL_SETPOINTS.heating[period], cooling: RESIDENTIAL_SETPOINTS.cooling[period] };
}

/** What the season and the restart take from the timetable of a use. */
export interface ThCTimetable {
  readonly referenceWeekOccupiedHours: number;
  readonly heatingC: Celsius;
  readonly coolingC: Celsius;
  /** The hour of the year, from 0. */
  readonly at: (iteration: number) => Pick<ReturnType<typeof residentialThCScenario>, 'selector' | 'occupied'> & { readonly heating: Celsius; readonly cooling: Celsius };
}
const homes = (): ThCTimetable => ({ referenceWeekOccupiedHours: referenceWeekOccupiedHours(UsageType.SINGLE_FAMILY_HOUSE),
  heatingC: RESIDENTIAL_SETPOINTS.heating.comfort, coolingC: RESIDENTIAL_SETPOINTS.cooling.comfort, at: residentialThCScenario });

/**
 * One completed Th-C season hour. `qReqGenFrWh` (REQ-089) is present exactly for a cooled group:
 * the §4.6.3.2.4 magnitude of Q_req_gen_fr(h), fresh and effective, including the source-zero
 * fictitious distribution loss; an uncooled record carries no cooling key at all.
 */
export type ThCCompletedSeasonHour = Omit<SeasonHourInput, 'qSysFrWh'> & { readonly qReqGenFrWh?: number };
/** i_clim of §4.6.3.2 (A 3053), declared by the configuration that owns the season; never inferred. */
export type ThCGroupCooling = 'UNCOOLED' | 'COOLED';
/**
 * @source ✅ §4.6.3.1.3: identical procedure to Bbio with fresh needs including distribution.
 * An uncooled group (i_clim = 0) has Aut_fr,pro = 0 all year (A 3053). Only its ceiling fans take the season it would have with cooling,
 * from the same hours and a cooling need of 0, so it ends on day 246 (AMB-049, `inSeasonAsIfCooled`). REQ-089: a cooled group runs
 * the §4.6.3.2 recurrences of the Th-B sheet (Eqs82–90 with AMB-036/037/052) with MG_bfr on
 * Q_req_gen_fr(h) (§4.6.3.2.4, A 3155). No Th-D adaptive exclusion is applied.
 * Checkpoint replay reconstructs this small owned history once on resume, not per hour.
 * REQ-060/105/106: callers admit an explicit uniform generation-network connection scope first.
 * Uniform0 uses Eq841; for one group uniform1 reduces Eqs839/840 to the same own-to-effective
 * identity. Mixed connection values are unsupported, including an ECS-only permanent owner.
 */
/**
 * AMB-206: what a zone knows of the other zones on one generation which is always connected to its networks (§8.4 Eqs. 839 and 840), by hour of the year from 0.
 * Heating is then in season for all of them as long as it is for one, and so is the cooling of those that the generation cools.
 */
export interface SharedGenerationSeason {
  /** Whether another zone or group is in its own heating season in that hour. All years that run side by side wait for each other at the start of an hour. */
  readonly others: (iteration: number) => boolean;
  /** Receives the own heating season of this one, each hour before it starts. */
  readonly own: boolean[];
  /** The same for the cooling, in a group that the generation cools beside others. */
  readonly cooling?: { readonly others: (iteration: number) => boolean; readonly own: boolean[] };
}
/** Our own hypothesis, for a comparison only: the equipment follows its group in the hour in which the season changes, as in the Bbio. */
export type EquipmentFollowsAtOnce = 'OWN_HYPOTHESIS:EQUIPMENT_FOLLOWS_AT_ONCE';
/** Our own hypothesis, for a comparison only: an uncooled group has the cooling season of Eqs. 87 to 90, as in the DH (AMB-088). Nothing cools in it. */
export type SummerSeasonWithoutCooling = 'OWN_HYPOTHESIS:SUMMER_SEASON_WITHOUT_COOLING';
export class ResidentialThCSeason extends SeasonAuthorizationThB {
  private readonly history: ThCCompletedSeasonHour[] = [];
  private readonly effectiveByUtcDay: boolean[] = [];
  private readonly effectiveCoolingByUtcDay: boolean[] = [];
  private readonly cooling: ThCGroupCooling;
  constructor(areaM2: number, history: readonly ThCCompletedSeasonHour[], endHour: number, cooling: ThCGroupCooling, outdoorC: readonly number[], private readonly shared?: SharedGenerationSeason, private readonly hypothesis?: EquipmentFollowsAtOnce, private readonly timetable = homes(), seasonHour?: SeasonHourRule, coolingStart?: CoolingStartRule, private readonly summerSeason?: SummerSeasonWithoutCooling, heatingStart?: HeatingStartRule) {
    super({ seasonHour, coolingStart, heatingStart, areaM2, runningMeanC: runningMeanByDay(outdoorC, 0), nbHOccRef: timetable.referenceWeekOccupiedHours,
      heatingSetpointC: timetable.heatingC, coolingSetpointC: timetable.coolingC });
    if (cooling !== 'UNCOOLED' && cooling !== 'COOLED') throw new Error('Th-C season requires an explicit UNCOOLED or COOLED group (i_clim).');
    this.cooling = cooling;
    if (!Array.isArray(history) || history.length !== endHour) throw new Error('Th-C season checkpoint must contain every completed hour.');
    this.tellSeason();
    for (const record of history) this.append(record);
  }
  protected override requiresSequentialHours() { return true; }
  /** ✅ §4.6.3.2 (A 3053): i_clim = 0 gives Aut_fr,pro = 0 all year; i_clim = 1 runs Eqs87–90, and so does every group under the hypothesis. */
  protected override usesCoolingSeason() { return this.cooling === 'COOLED' || this.summerSeason !== undefined; }
  protected override getHourSetpoints(iteration: number) { return this.timetable.at(iteration); }
  private changesNow(iteration: number): boolean { return iteration % 24 === 0 || this.hypothesis !== undefined; }
  /** §8.4 Eqs839–841 under admitted uniform connections, evaluated at UTC daystart, so on the own season of the day before (AMB-207). A generation of two zones adds the season of the other (AMB-206). */
  effectiveForNextHour(): { utcDay: number; authorized: boolean } {
    const iteration = this.history.length;
    const dayIndex = Math.floor(iteration / 24);
    const authorized = this.changesNow(iteration) ? this.getAuthorization().heatingAuthorized || this.shared?.others(iteration) === true : this.effectiveByUtcDay[dayIndex];
    if (typeof authorized !== 'boolean') throw new Error('Th-C effective-season daily history is incomplete.');
    return { utcDay: dayIndex + 1, authorized };
  }
  /**
   * REQ-089. ✅ §8.4.3 (A 19350): the procedure runs « à chaque début de jour de simulation »; a
   * group that no generation joins to others has Aut_fr,eff = Aut_fr,pro (Eq. 841), and one that is cooled beside others on a machine
   * that is always connected adds their season (Eqs. 839 and 840). It is frozen at the UTC day start exactly as the heating flag above.
   */
  effectiveCoolingForNextHour(): { utcDay: number; authorized: boolean } {
    if (this.cooling !== 'COOLED') throw new Error('Th-C effective cooling season exists only for a cooled group (i_clim = 1).');
    const iteration = this.history.length;
    const dayIndex = Math.floor(iteration / 24);
    const authorized = this.changesNow(iteration) ? this.getAuthorization().coolingAuthorized || this.shared?.cooling?.others(iteration) === true : this.effectiveCoolingByUtcDay[dayIndex];
    if (typeof authorized !== 'boolean') throw new Error('Th-C effective cooling-season daily history is incomplete.');
    return { utcDay: dayIndex + 1, authorized };
  }
  /** Eq. 78 asks every day whether the heating was off the day before. Others on the same generation can make it run again, and then the test and its sum begin afresh after the next stop. */
  protected override springRestartFirstTestDay(ownStopDay: number, day: number): number | undefined {
    // The equipment follows at the next UTC day (AMB-207), so on the day of its own stop the group is still heated. Under the hypothesis it is not, unless another one is.
    // The season that another one begins at 9 h still holds when the next day starts. Under the hypothesis its equipment runs from that hour, so the day counts as heated.
    const atOnce = this.hypothesis !== undefined, heatedByOthers = (at: number) => atOnce && this.shared?.others(24 * at) === true;
    let firstOff = atOnce && !heatedByOthers(ownStopDay - 1) && !heatedByOthers(ownStopDay) ? ownStopDay : ownStopDay + 1;
    for (let past = ownStopDay + 1; past < day; past++) if (this.effectiveByUtcDay[past - 1] || heatedByOthers(past)) firstOff = past + 1;
    // AMB-054: the first complete day from 9 h to 9 h without heating.
    return firstOff < day ? firstOff + 1 : undefined;
  }
  /** Tells the others the own season of the hour that comes. */
  private tellSeason(): void {
    const iteration = this.history.length;
    if (this.shared !== undefined && iteration < 8760) this.shared.own[iteration] = this.getAuthorization().heatingAuthorized;
    if (this.shared?.cooling !== undefined && iteration < 8760) this.shared.cooling.own[iteration] = this.cooling === 'COOLED' && this.getAuthorization().coolingAuthorized;
  }
  append(record: ThCCompletedSeasonHour) {
    if (!record || record.iteration !== this.history.length ||
        record.occupied !== this.timetable.at(record.iteration).occupied) {
      throw new Error('Th-C season history must be contiguous and use the actual occupation.');
    }
    for (const value of [record.thetaOpZeroPowerC, record.qSysChWh]) if (!Number.isFinite(value)) throw new Error('Th-C season history needs finite operands.');
    if (record.qSysChWh < 0) throw new Error('Th-C fresh heating need cannot be negative.');
    if (!this.effectiveForNextHour().authorized && record.qSysChWh !== 0) {
      throw new Error('Th-C fresh heating need must be zero outside the effective heating season.');
    }
    let qSysFrWh = 0;
    if (this.cooling === 'COOLED') {
      const cooling = record.qReqGenFrWh;
      if (typeof cooling !== 'number' || !Number.isFinite(cooling) || cooling < 0) {
        throw new Error('Th-C cooled season history requires a finite nonnegative Q_req_gen_fr magnitude.');
      }
      if (!this.effectiveCoolingForNextHour().authorized && cooling !== 0) {
        throw new Error('Th-C fresh cooling need must be zero outside the effective cooling season.');
      }
      qSysFrWh = cooling;
    } else if (Object.hasOwn(record, 'qReqGenFrWh')) {
      throw new Error('Th-C uncooled season history cannot carry a cooling need (i_clim = 0).');
    }
    if (record.iteration % 24 === 0) {
      this.effectiveByUtcDay.push(this.effectiveForNextHour().authorized);
      if (this.cooling === 'COOLED') this.effectiveCoolingByUtcDay.push(this.effectiveCoolingForNextHour().authorized);
    }
    const { qReqGenFrWh: _cooling, ...heatingRecord } = record;
    super.pushHour({ ...heatingRecord, qSysFrWh });
    this.history.push({ ...record });
    this.tellSeason();
  }
  checkpoint(): readonly ThCCompletedSeasonHour[] { return this.history.map(record => ({ ...record })); }
}

export interface ThCHeatingProgramming {
  readonly kind: 'FIXED_CLOCK' | 'CLOCK_WITH_ROOM_CONTROL' | 'OPTIMIZER';
  readonly exteriorBaseTemperature: Celsius;
}
/** Source election is an input declaration; the hourly relaunch contract above remains numeric. */
export type ThCHeatingProgrammingDeclaration = Omit<ThCHeatingProgramming, 'exteriorBaseTemperature'> & {
  readonly exteriorBaseTemperature: SiteExteriorBaseTemperatureDeclaration;
};
export function resolveThCHeatingProgramming(declaration: ThCHeatingProgrammingDeclaration,
  site?: ExteriorBaseTemperatureSite, siteAltitude?: Meters) {
  if (!declaration) throw new Error('Th-C requires an explicit heating programming declaration.');
  assertHeatingTable96Applicability(declaration, false);
  const resolved = resolveSiteExteriorBaseTemperature(declaration.exteriorBaseTemperature, site, siteAltitude);
  const programming: ThCHeatingProgramming = Object.freeze({ ...declaration, exteriorBaseTemperature: resolved.baseTemperature });
  return { programming, provenance: resolved.provenance };
}
/** @source ✅ Annexe III §8.5 Table92, Eqs844–846. Initial target0°C is a control sentinel, not a room seed. */
export function calculateThCHeatingRelaunch(input: {
  readonly endHour: number;
  readonly programming: ThCHeatingProgramming;
  readonly effectiveHeatingAuthorized: boolean;
  readonly outdoorTemperature: Celsius;
  readonly previous: { readonly endHour: number; readonly target: Celsius };
  readonly scenarioLookahead: readonly (-1 | 0 | 1)[];
}, timetable = homes()) {
  if (!input || !Number.isSafeInteger(input.endHour) || input.endHour < 1 || input.endHour > 8760 ||
      input.previous?.endHour !== input.endHour - 1 || !Number.isFinite(input.previous.target) ||
      !Array.isArray(input.scenarioLookahead) || input.scenarioLookahead.length !== 7 ||
      input.scenarioLookahead.some(value => value !== -1 && value !== 0 && value !== 1) ||
      typeof input.effectiveHeatingAuthorized !== 'boolean') throw new Error('Th-C relaunch requires contiguous target and seven explicit scenario cells.');
  if (!input.programming || !['FIXED_CLOCK', 'CLOCK_WITH_ROOM_CONTROL', 'OPTIMIZER'].includes(input.programming.kind) ||
      !Number.isFinite(input.programming.exteriorBaseTemperature) || input.programming.exteriorBaseTemperature >= 15 ||
      !Number.isFinite(input.outdoorTemperature)) throw new Error('Th-C relaunch requires its actual programming type and exterior base below15°C.');
  for (let offset = 0; offset < 7 && input.endHour - 1 + offset < 8760; offset++) {
    if (input.scenarioLookahead[offset] !== timetable.at(input.endHour - 1 + offset).selector) {
      throw new Error('Th-C relaunch lookahead contradicts the legal scenario.');
    }
  }
  const comfort = timetable.heatingC;
  if (input.previous.target !== 0 && input.previous.target !== comfort) throw new Error('Th-C relaunch predecessor must be a printed0/comfort control target.');
  const selector = input.scenarioLookahead[0];
  let duration = 0;
  let target: Celsius = celsius(0);
  if (input.effectiveHeatingAuthorized && selector < 1) {
    if (selector === 0) duration = input.programming.kind === 'OPTIMIZER' ? 1 : 2;
    else switch (input.programming.kind) {
      case 'FIXED_CLOCK': duration = 6; break;
      case 'CLOCK_WITH_ROOM_CONTROL': duration = 4; break;
      case 'OPTIMIZER': duration = Math.min(3, Math.max(0, Math.round(
        3 * (input.outdoorTemperature - 15) / (input.programming.exteriorBaseTemperature - 15)))); break;
    }
    if (input.previous.target >= comfort) target = input.previous.target;
    else if (duration > 0 && input.scenarioLookahead[duration] === 1 && input.scenarioLookahead[duration - 1] < 1) target = comfort;
  }
  return { endHour: input.endHour, target, duration, active: target === comfort };
}

/**
 * REQ-089: Typepgrm_fr, the cooling relaunch programming of the group (§8.5.3.1, A 19484–19488:
 * « 1 : horloge à heure fixe, 2 : horloge à heure fixe associée à un contrôle d'ambiance, 3 : pas
 * d'horloge »). Tableau 91 gives it no conventional value; it is declared.
 */
export interface ThCCoolingProgramming {
  readonly kind: 'FIXED_CLOCK' | 'CLOCK_WITH_ROOM_CONTROL' | 'NO_CLOCK';
}
/**
 * @source ✅ Tableau 93 (A 19501–19509) Δt_relance for p_fr = 0 | −1: horloge 1 h | 3 h; horloge +
 * contrôle d'ambiance 1 h | 2 h; sans horloge 0 h (fonctionnement permanent).
 */
export const THC_COOLING_RELAUNCH_HOURS = Object.freeze({
  FIXED_CLOCK: Object.freeze({ short: 1, long: 3 }), CLOCK_WITH_ROOM_CONTROL: Object.freeze({ short: 1, long: 2 }),
});
/** @source ✅ Eq845 (A 19534): « θiifr_relance(h=0) = 100 (°C) », the out-of-relaunch sentinel. */
export const THC_COOLING_RELAUNCH_SENTINEL_C = 100;

/**
 * REQ-089. @source ✅ Annexe III §8.5.3.3 Eq847 (A 19570–19603): θiifr_relance(h), computed only while
 * Aut_fr,eff(j) = 1, else 100 °C. With p_fr(h) < 1: a clocked programme (Typepgrm_fr < 3) switches to
 * θiifr_+ when p_fr(h + Δt) = 1 and p_fr(h + Δt − 1) < 1 and then holds it; « Sans horloge » holds
 * θiifr_+ permanently (A 19603). With p_fr(h) = 1 the relaunch target is 100 °C (the comfort setpoint
 * applies directly). p_fr(h) is the same Eq30 selector as p_ch(h) in every timetable here.
 * Eq800 then takes MIN(θiifr(h); θiifr_relance(h)): θiifr_relance is not θiifr.
 */
export function calculateThCCoolingRelaunch(input: {
  readonly endHour: number;
  readonly programming: ThCCoolingProgramming;
  readonly effectiveCoolingAuthorized: boolean;
  readonly previous: { readonly endHour: number; readonly target: Celsius };
  readonly scenarioLookahead: readonly (-1 | 0 | 1)[];
}, timetable = homes()) {
  if (!input || !Number.isSafeInteger(input.endHour) || input.endHour < 1 || input.endHour > 8760 ||
      input.previous?.endHour !== input.endHour - 1 || !Number.isFinite(input.previous.target) ||
      !Array.isArray(input.scenarioLookahead) || input.scenarioLookahead.length !== 7 ||
      input.scenarioLookahead.some(value => value !== -1 && value !== 0 && value !== 1) ||
      typeof input.effectiveCoolingAuthorized !== 'boolean') {
    throw new Error('Th-C cooling relaunch requires a contiguous target, explicit effective season and seven scenario cells.');
  }
  if (!input.programming || !['FIXED_CLOCK', 'CLOCK_WITH_ROOM_CONTROL', 'NO_CLOCK'].includes(input.programming.kind)) {
    throw new Error('Th-C cooling relaunch requires its declared Typepgrm_fr (FIXED_CLOCK, CLOCK_WITH_ROOM_CONTROL or NO_CLOCK).');
  }
  for (let offset = 0; offset < 7 && input.endHour - 1 + offset < 8760; offset++) {
    if (input.scenarioLookahead[offset] !== timetable.at(input.endHour - 1 + offset).selector) {
      throw new Error('Th-C cooling relaunch lookahead contradicts the legal scenario.');
    }
  }
  const comfort = timetable.coolingC;
  if (input.previous.target !== THC_COOLING_RELAUNCH_SENTINEL_C && input.previous.target !== comfort) {
    throw new Error('Th-C cooling relaunch predecessor must be the printed 100 °C sentinel or the comfort setpoint.');
  }
  const selector = input.scenarioLookahead[0];
  let duration = 0;
  let target: Celsius = celsius(THC_COOLING_RELAUNCH_SENTINEL_C);
  if (input.effectiveCoolingAuthorized && selector < 1) {
    if (input.programming.kind === 'NO_CLOCK') target = comfort;
    else {
      const durations = THC_COOLING_RELAUNCH_HOURS[input.programming.kind];
      duration = selector === 0 ? durations.short : durations.long;
      if (input.previous.target > comfort) {
        if (input.scenarioLookahead[duration] === 1 && input.scenarioLookahead[duration - 1] < 1) target = comfort;
      } else target = input.previous.target;
    }
  }
  return { endHour: input.endHour, target, duration, active: target < THC_COOLING_RELAUNCH_SENTINEL_C };
}
