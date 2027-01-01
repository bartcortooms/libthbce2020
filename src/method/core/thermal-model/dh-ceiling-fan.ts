/** REQ-055 / AMB-049: one explicitly authored residential ceiling-fan type, in Th-D and Th-C. */
import { peopleSleepIn, UsageType } from '../building/types.js';
import type { UseWithSummer } from '../internal-gains/use-scenarios.js';
import { HOURS_PER_YEAR, scenarioTime } from '../calendar/conventional-calendar.js';
import {
  type Area, type Volume, type Length, type CubicMetersPerHour, type Watts,
  type Kelvin, type KelvinDifference, type WattHours, type MetersPerSecond,
  cubicMetersPerHour, watts, wattHours, kelvinDifference, kelvinToCelsius, metersPerSecond,
} from '../../utils/units.js';

export type DhFanProductStatus = 'CERTIFIED' | 'JUSTIFIED' | 'DECLARED';
export interface DhFanRoom {
  readonly activity: 'DAY' | 'NIGHT' | 'DAY_NIGHT'; readonly id: string; readonly groupId: string; readonly area: Area; readonly ceilingHeight: Length;
}
interface DhCeilingFanCommon {
  readonly kind: 'RESIDENTIAL_CEILING_FAN';
  readonly fanTypeId: string;
  readonly groupId: string;
  readonly count: number;
  readonly mounting: 'CEILING_FIXED';
  readonly usage: 'INDIVIDUAL_HOUSE' | 'COLLECTIVE_HOUSING' | UseWithSummer;
  readonly maxFlow: CubicMetersPerHour;
  readonly maxPower: Watts;
  readonly flowStatus: DhFanProductStatus;
  readonly powerStatus: DhFanProductStatus;
}
/** The three differences of §8.32.3.2.4 (p. 998), as they are set in the control. */
export interface DhFanThresholdIncrements {
  /** Δθop,1: how far below the start the fan stops. */
  readonly stopDrop: KelvinDifference;
  /** Δθop,2: how far above the start it goes to full speed. */
  readonly maximumRise: KelvinDifference;
  /** Δθop,3: how far the start lies above the comfort limit, or above the trigger of a fully automatic control. */
  readonly startRise: KelvinDifference;
}
/** AMB-400: only the start of a fully automatic control has a default, 0 (p. 998). */
export type DhAutomaticFanIncrements = Omit<DhFanThresholdIncrements, 'startRise'> & Partial<Pick<DhFanThresholdIncrements, 'startRise'>>;
/** Who sets the speed (§8.32.3.2.4, p. 997). */
export type DhFanControl =
  | { readonly control: 'MANUAL'; readonly thresholds?: never; readonly absoluteTrigger?: never }
  | { readonly control: 'THERMOSTAT'; readonly thresholds: DhFanThresholdIncrements; readonly absoluteTrigger?: never }
  | { readonly control: 'FULLY_AUTOMATIC'; readonly thresholds: DhAutomaticFanIncrements; readonly absoluteTrigger: Kelvin };
export type DhCeilingFanSystem = DhCeilingFanCommon & (
  /** One actual period-eligible enclosed room, not an inferred per-device area allocation. */
  | { readonly servedRoom: DhFanRoom; readonly servedRooms?: never }
  /** AMB-106: every enclosed room with a fan of this type. */
  | { readonly servedRoom?: never; readonly servedRooms: readonly DhFanRoom[] }
) & (
  | { readonly period: 'DAY' | 'NIGHT'; readonly undividedDayNightPremises?: never }
  | { readonly period: 'DAY_NIGHT';
      /** §8.32.3.2.2: actual premises do not distinguish day and night spaces. */
      readonly undividedDayNightPremises: true }
) & DhFanControl;
export interface DhCeilingFanGeometry {
  readonly groupId: string;
  readonly area: Area;
  readonly volume: Volume;
  /** AMB-229: the area and volume are those of the mean home, and the fans and their rooms are those of this number of homes. */
  readonly homes?: number;
  readonly airConditioned: false;
}
export interface DhCeilingFanState {
  readonly fanTypeId: string;
  readonly groupId: string;
  readonly endHour: number;
  /** UNINITIALIZED describes missing history; it is never a physical flow. */
  readonly setting: 'UNINITIALIZED' | 'OFF' | 'INTERMEDIATE' | 'MAX';
}
export interface DhCeilingFanGates {
  readonly groupId: string;
  readonly endHour: number;
  /** §8.32.3.1 (p. 993): the adaptive comfort period in Th-D, the cooling season of AMB-049 in Th-C. */
  readonly inSeason: boolean;
  readonly zoneOccupied: boolean;
  readonly legalHour: number;
}
export interface DhCeilingFanHourInput extends DhCeilingFanGates {
  readonly occupiedCoolingSetpoint: Kelvin;
  /** AMB-048: uncorrected comfort limit, never this fan's sensation credit. Outside the adaptive period it moves nothing, as the fans are then off. In Th-C it is the setpoint: the rise of Eq. 2546 is for Th-D. */
  readonly rawComfortLimit: Kelvin;
  readonly previousState: DhCeilingFanState;
  readonly previousEndpoint: {
    readonly groupId: string;
    readonly endHour: number;
    readonly operativeTemperature: Kelvin;
    readonly airTemperature: Kelvin;
    /** AMB-004 physical radiant endpoint, reconstructed by the caller. */
    readonly radiantTemperature: Kelvin;
  };
}
export interface DhCeilingFanHourResult {
  readonly state: DhCeilingFanState;
  readonly individualFlow: CubicMetersPerHour;
  readonly individualPower: Watts;
  /** Actual type ensemble totals; count is applied exactly once. */
  readonly flow: CubicMetersPerHour;
  readonly power: Watts;
  readonly electricity: WattHours;
  readonly recoveredForNextHour: Watts;
  readonly comfortCorrection: KelvinDifference;
  readonly speed: MetersPerSecond;
  readonly coverage: number;
  readonly adaptiveOffset: KelvinDifference;
}

function positive(value: number, name: string): number {
  if (!Number.isFinite(value) || value <= 0) throw new Error(`DH ceiling fan ${name} must be finite and positive.`);
  return value;
}
function nonnegative(value: number, name: string): number {
  if (!Number.isFinite(value) || value < 0) throw new Error(`DH ceiling fan ${name} must be finite and nonnegative.`);
  return value;
}
function temperature(value: Kelvin, name: string): number {
  if (!Number.isFinite(value)) throw new Error(`DH ceiling fan ${name} requires finite Kelvin.`);
  return kelvinToCelsius(value);
}
function statusFactor(status: DhFanProductStatus, quantity: 'power' | 'flow'): number {
  // ✅ §8.32.3.2.1: independent certification corrections for each quantity.
  if (status === 'CERTIFIED') return 1;
  if (status === 'JUSTIFIED') return quantity === 'power' ? 1.1 : .9;
  if (status === 'DECLARED') return quantity === 'power' ? 1.2 : .8;
  throw new Error(`DH ceiling fan ${quantity} requires explicit CERTIFIED, JUSTIFIED or DECLARED status.`);
}

/** ✅ Table 257, pp. 995 and 996: the part of the floor area in use by day, in a building without homes. */
const BY_DAY: Readonly<Record<UseWithSummer, number>> = { [UsageType.OFFICE]: .7, [UsageType.PRIMARY_EDUCATION]: .85, [UsageType.SECONDARY_EDUCATION_DAY]: .75, [UsageType.HIGHER_EDUCATION]: .75,
  [UsageType.SPORTS_FACILITY]: .75, [UsageType.SCHOOL_CANTEEN_ONE_MEAL]: .7, [UsageType.SCHOOL_CANTEEN_THREE_MEALS]: .7,
  [UsageType.RESTAURANT_ALL_DAY]: .7, [UsageType.RESTAURANT_ONE_MEAL]: .7, [UsageType.RESTAURANT_TWO_MEALS_SEVEN_DAYS]: .7, [UsageType.RESTAURANT_TWO_MEALS_SIX_DAYS]: .7, [UsageType.PRIVATE_SPORTS_FACILITY]: .75, [UsageType.SHOP]: .93, [UsageType.LIBRARY]: .75, [UsageType.DAY_NURSERY]: .728, [UsageType.CHANGING_ROOMS]: .75,
  [UsageType.HOTEL_DAY]: .5179, [UsageType.LARGE_HOTEL_DAY]: .79, [UsageType.HEALTH_DAY]: .65, [UsageType.AIRPORT]: 1,
  [UsageType.INDUSTRY_THREE_SHIFTS]: .7, [UsageType.INDUSTRY_DAY]: .7,
  [UsageType.HOTEL_NIGHT]: .728, [UsageType.LARGE_HOTEL_NIGHT]: .728, [UsageType.CARE_HOME]: .6, [UsageType.HEALTH_NIGHT]: .75 };
/** ✅ The same table, by night. 0 for every other use here. */
const BY_NIGHT: Partial<Record<UseWithSummer, number>> = { [UsageType.RESTAURANT_ALL_DAY]: .7, [UsageType.INDUSTRY_THREE_SHIFTS]: .6, [UsageType.HOTEL_NIGHT]: .728, [UsageType.LARGE_HOTEL_NIGHT]: .728, [UsageType.CARE_HOME]: .5, [UsageType.HEALTH_NIGHT]: .45 };
export const isFanUsage = (usage: unknown): usage is DhCeilingFanSystem['usage'] => usage === 'INDIVIDUAL_HOUSE' || usage === 'COLLECTIVE_HOUSING' || typeof usage === 'number' && Object.hasOwn(BY_DAY, usage);
/** ✅ §8.32.3.2.3 / Table257: collective .54/.36 already includes its scenario partition; Agr/Vol remain group operands, with no second .9. */
export function fanActivityRatio(usage: DhCeilingFanSystem['usage'], period: DhCeilingFanSystem['period']): number {
  if (period === 'DAY_NIGHT') return 1;
  if (typeof usage === 'number') return period === 'DAY' ? BY_DAY[usage] : BY_NIGHT[usage] ?? 0;
  if (usage === 'COLLECTIVE_HOUSING') return period === 'DAY' ? .54 : .36;
  return period === 'DAY' ? .6 : .4;
}
/** Whether a share or an area is above its limit, by more than the last digits of a sum of decimal numbers. */
export const exceeds = (value: number, limit: number): boolean => value > limit * (1 + 1e-9);

/**
 * ✅ §8.32.3.2.3, p. 997: the error that the text asks for. AMB-444: its sentence says that the rooms served « ne peut être supérieure » to those in
 * use, so all of them may have fans. The formulas below it print « < ».
 */
export function fanCoverageRefusal(period: DhCeilingFanSystem['period'], coverage: number, ratio: number): string {
  return `DH ceiling fan allows a ${period} coverage of at most ${ratio}, and it is ${Number(coverage.toFixed(4))}: ` +
    'the rooms with fans cannot be larger than the part of the floor area that is occupied at that time (§8.32.3.2.3, p. 997).';
}
/** The useful area of the enclosed rooms in which the fans of one type hang (§8.32.3.2.3, p. 996). */
function fanRoomArea(system: DhCeilingFanSystem): number {
  const rooms = system.servedRooms === undefined ? [system.servedRoom] : system.servedRooms;
  if (rooms.length < 1 || rooms.length > system.count) {
    throw new Error('DH ceiling fan requires at least one fan in every room that its type serves (§8.32.3.2.3, p. 996).');
  }
  let area = 0;
  for (const room of rooms) {
    if (!room || typeof room.id !== 'string' || !room.id.trim() || room.groupId !== system.groupId || room.activity !== system.period) {
      throw new Error('DH ceiling fan requires one identified actual enclosed room in its own group with matching DAY/NIGHT/DAY_NIGHT activity.');
    }
    if (positive(room.ceilingHeight, 'served-room ceiling height') >= 3) {
      throw new Error('DH ceiling fan requires actual served-room ceiling height strictly below 3m.');
    }
    area += positive(room.area, 'served enclosed-room area');
  }
  return area;
}

/**
 * The differences of a control in K, and the trigger of a fully automatic one in °C.
 * ✅ §§8.32.3.2.4.1–.3: those of a control by hand are conventional (Table 258). The others are settings of the product, zero included.
 */
function controlSettings(system: DhFanControl) {
  const { control } = system;
  if (control === 'MANUAL') {
    if ('thresholds' in system || 'absoluteTrigger' in system) {
      throw new Error('Manual DH fan thresholds are conventional; automatic settings are not applicable.');
    }
    return { control, stopDrop: 2, maximumRise: 4, startRise: 1, absoluteTriggerC: undefined };
  }
  if (control !== 'THERMOSTAT' && control !== 'FULLY_AUTOMATIC') throw new Error('DH fan requires an explicit MANUAL, THERMOSTAT or FULLY_AUTOMATIC control.');
  if (!system.thresholds) throw new Error('Automatic DH fan requires its authored threshold increments.');
  const { stopDrop, maximumRise, startRise } = system.thresholds;
  const settings = { control, stopDrop: nonnegative(stopDrop, 'stop-drop increment'), maximumRise: nonnegative(maximumRise, 'maximum-rise increment') };
  if (control === 'THERMOSTAT') {
    if ('absoluteTrigger' in system) throw new Error('Thermostat DH fan does not use a separate absolute trigger.');
    return { ...settings, startRise: nonnegative(startRise as number, 'start-rise increment'), absoluteTriggerC: undefined };
  }
  return { ...settings, startRise: startRise === undefined ? 0 : nonnegative(startRise, 'start-rise increment'),
    // ✅ Table256: this authored Celsius trigger has its own lower bound0°C.
    absoluteTriggerC: nonnegative(temperature(system.absoluteTrigger, 'absolute trigger'), 'absolute trigger in Celsius') };
}

/**
 * @source ✅ Annexe III §8.32 Eqs1646–1666, Tables257–258;
 * §13.5 Eq2546; §11.1 Eq2355/Table324/Eq2364 and h+1 recovery prose.
 * AMB-049: the caller says whether the calculation is in the season in which
 * fans may run. AMB-050 aggregates individual contributions into the explicitly
 * defined type ensemble despite the printed missing power-count multiplier.
 * All captured operands are scalar snapshots; evaluation owns no mutable history.
 */
function captureCeilingFanInstallation(system: DhCeilingFanSystem, geometry: Omit<DhCeilingFanGeometry, 'airConditioned'>) {
  if (!system || system.kind !== 'RESIDENTIAL_CEILING_FAN' || !Number.isSafeInteger(system.count) || system.count < 1 ||
      system.mounting !== 'CEILING_FIXED' ||
      !isFanUsage(system.usage) ||
      (system.period !== 'DAY' && system.period !== 'NIGHT' && system.period !== 'DAY_NIGHT') ||
      typeof system.fanTypeId !== 'string' || !system.fanTypeId.trim() ||
      typeof system.groupId !== 'string' || !system.groupId.trim() ||
      !geometry || geometry.groupId !== system.groupId) {
    throw new Error('DH ceiling fan requires one identified ceiling-fixed DAY, NIGHT or DAY_NIGHT type in its own residential group.');
  }
  // ✅ §8.32.3.2.2: one room alone does not establish eligible premises.
  if (system.period === 'DAY_NIGHT' && system.undividedDayNightPremises !== true) {
    throw new Error('DAY_NIGHT ceiling fan requires explicitly undivided day/night premises.');
  }
  if (system.period !== 'DAY_NIGHT' && 'undividedDayNightPremises' in system) {
    throw new Error('Undivided day/night premises declaration belongs only to DAY_NIGHT fan use.');
  }
  const { fanTypeId, groupId, count, period } = system;
  const { control, stopDrop, maximumRise, startRise, absoluteTriggerC } = controlSettings(system);
  const homes = positive(geometry.homes ?? 1, 'number of homes');
  const area = positive(geometry.area, 'group area') * homes;
  const volume = positive(geometry.volume, 'group volume') * homes;
  const servedArea = fanRoomArea(system);
  if (exceeds(servedArea, area)) throw new Error('DH ceiling fan served room cannot exceed its group area.');
  const activityRatio = fanActivityRatio(system.usage, period);
  const coverage = positive(Math.min(15 * count / area, servedArea / area), 'derived coverage');
  if (exceeds(coverage, activityRatio)) throw new Error(fanCoverageRefusal(period, coverage, activityRatio));
  const correctedMaximumFlow = cubicMetersPerHour(positive(
    positive(system.maxFlow, 'maximum flow') * statusFactor(system.flowStatus, 'flow'), 'corrected maximum flow'));
  const correctedMaximumPower = watts(nonnegative(
    nonnegative(system.maxPower, 'maximum power') * statusFactor(system.powerStatus, 'power'), 'corrected maximum power'));
  const intermediateFlow = positive(.6 * correctedMaximumFlow, 'intermediate flow');
  if (intermediateFlow >= correctedMaximumFlow) throw new Error('DH ceiling fan intermediate and maximum flows must be numerically distinguishable.');
  const coveredVolume = positive(volume * coverage, 'covered volume');
  const maximumTypeFlow = positive(count * correctedMaximumFlow, 'maximum ensemble flow');
  nonnegative(count * correctedMaximumPower, 'maximum ensemble power');
  positive(maximumTypeFlow / coveredVolume * .0032, 'maximum air speed');
  return { fanTypeId, groupId, count, homes, period, control, stopDrop, maximumRise, startRise,
    absoluteTriggerC, coverage, activityRatio, correctedMaximumFlow, correctedMaximumPower,
    intermediateFlow, coveredVolume };
}

/** @source ✅ §8.32.3.2: actual product/room operands; AMB-056 separates declaration from mode eligibility. */
export function validateCeilingFanInstallation(system: DhCeilingFanSystem,
  geometry: Omit<DhCeilingFanGeometry, 'airConditioned'>): void {
  captureCeilingFanInstallation(system, geometry);
}

/** @source ✅ §8.32.3.1; AMB-056: operation uses the explicitly effective non-cooled mode context. */
export function prepareDhCeilingFan(system: DhCeilingFanSystem, geometry: DhCeilingFanGeometry) {
  if (!geometry || geometry.airConditioned !== false) {
    throw new Error('DH ceiling fan operation requires an explicitly effective non-air-conditioned group.');
  }
  // ✅ p. 1000: no full speed at night, and a fan left as it is, only where people sleep.
  const asleep = typeof system.usage === 'string' || peopleSleepIn(system.usage);
  const { fanTypeId, groupId, count, homes, period, control, stopDrop, maximumRise, startRise,
    absoluteTriggerC, coverage, activityRatio, correctedMaximumFlow, correctedMaximumPower,
    intermediateFlow, coveredVolume } = captureCeilingFanInstallation(system, geometry);
  const initialState: DhCeilingFanState = Object.freeze({ fanTypeId, groupId, endHour: 0, setting: 'UNINITIALIZED' });

  const sourceForcesOff = (input: DhCeilingFanGates): boolean => {
    if (!input || input.groupId !== groupId || !Number.isSafeInteger(input.endHour) ||
        input.endHour < 1 || input.endHour > HOURS_PER_YEAR) {
      throw new Error('DH ceiling fan requires its own group and endHour within the actual 8760-hour year.');
    }
    if (typeof input.inSeason !== 'boolean' || typeof input.zoneOccupied !== 'boolean' ||
        input.legalHour !== scenarioTime(input.endHour - 1).hourOfDay) {
      throw new Error('DH ceiling fan requires explicit season/occupancy gates and the matching conventional legal hour.');
    }
    // AMB-051: explicit NIGHT operating band and contextual Eq1661 selector.
    const nightHour = input.legalHour <= 6 || input.legalHour > 22;
    return !input.inSeason || !input.zoneOccupied ||
      (period === 'DAY' && nightHour) || (period === 'NIGHT' && !nightHour);
  };

  const evaluate = (input: DhCeilingFanHourInput): DhCeilingFanHourResult => {
    const forcedOff = sourceForcesOff(input);
    const prior = input.previousState;
    if (!prior || prior.fanTypeId !== fanTypeId || prior.groupId !== groupId || prior.endHour !== input.endHour - 1 ||
        !['UNINITIALIZED', 'OFF', 'INTERMEDIATE', 'MAX'].includes(prior.setting)) {
      throw new Error('DH ceiling fan requires its own consecutive actual controller predecessor.');
    }
    if (asleep && period === 'NIGHT' && prior.setting === 'MAX') {
      throw new Error('DH NIGHT ceiling fan MAX predecessor is unreachable under the residential acoustic cap.');
    }
    if (asleep && period === 'DAY_NIGHT' && prior.setting === 'MAX' && prior.endHour >= 1) {
      const previousLegalHour = scenarioTime(prior.endHour - 1).hourOfDay;
      if (previousLegalHour > 22 || previousLegalHour <= 6) {
        throw new Error('DH DAY_NIGHT ceiling fan MAX predecessor is unreachable after a night hour.');
      }
    }
    if (prior.setting === 'UNINITIALIZED' && (input.endHour !== 1 || !forcedOff)) {
      throw new Error('DH ceiling fan uninitialized history may only resolve through source-forced OFF at hour1.');
    }
    const endpoint = input.previousEndpoint;
    if (!endpoint || endpoint.groupId !== groupId || endpoint.endHour !== input.endHour - 1) {
      throw new Error('DH ceiling fan requires its own consecutive physical and operative endpoints.');
    }
    const operative = temperature(endpoint.operativeTemperature, 'operative predecessor');
    const air = temperature(endpoint.airTemperature, 'physical air predecessor');
    const radiant = temperature(endpoint.radiantTemperature, 'physical radiant predecessor');
    const target = temperature(input.occupiedCoolingSetpoint, 'occupied normal cooling target');
    const rawLimit = temperature(input.rawComfortLimit, 'raw comfort limit');
    const adaptiveOffset = kelvinDifference(input.inSeason ? Math.max(0, rawLimit - target) : 0);
    // ✅ Eqs1646–1650: fully automatic uses its absolute trigger and does
    // NOT add adaptive offset or the occupied cooling target.
    let start: number;
    if (control === 'FULLY_AUTOMATIC') {
      if (absoluteTriggerC === undefined) throw new Error('Missing prepared absolute fan trigger.');
      start = absoluteTriggerC + startRise;
    } else start = target + adaptiveOffset + startRise;
    const stop = start - stopDrop;
    const maximum = start + maximumRise;
    if (![start, stop, maximum].every(Number.isFinite)) throw new Error('DH fan derived thresholds must be finite.');
    let setting: 'OFF' | 'INTERMEDIATE' | 'MAX';
    if (forcedOff || operative < stop) setting = 'OFF';
    else if (prior.setting === 'UNINITIALIZED') throw new Error('DH ceiling fan active operation requires actual flow history.');
    else if (operative < start) setting = prior.setting;
    else if (operative < maximum) setting = prior.setting === 'MAX' ? 'MAX' : 'INTERMEDIATE';
    else setting = 'MAX';
    // ✅ §8.32.3.3.3.2: OFF gates win; then acoustic cap, then manual
    // Q(h)=Q(h-1) at legal0..6. No cached23h setting can resurrect an OFF.
    const nightHour = input.legalHour > 22 || input.legalHour <= 6;
    if (asleep && !forcedOff && period !== 'DAY' && nightHour) {
      if (setting === 'MAX') setting = 'INTERMEDIATE';
      if (control === 'MANUAL' && input.legalHour <= 6) {
        if (prior.setting !== 'OFF' && prior.setting !== 'INTERMEDIATE') {
          throw new Error('Manual night hold requires an actual reachable predecessor.');
        }
        setting = prior.setting;
      }
    }
    const individualFlow = cubicMetersPerHour(setting === 'OFF' ? 0 : setting === 'MAX' ? correctedMaximumFlow : intermediateFlow);
    const individualPower = watts(setting === 'OFF' ? 0 : correctedMaximumPower * (setting === 'MAX' ? 1 : .6));
    // REQ-055 / AMB-050: source Eq1656 total flow; contextual ensemble
    // electricity/heat. Do not apply count again in the next-hour consumer.
    const flow = cubicMetersPerHour(count * individualFlow / homes);
    const power = watts(count * individualPower / homes);
    const speed = metersPerSecond(nonnegative(count * individualFlow / coveredVolume * .0032, 'selected air speed'));
    // ✅ Eqs1656–1660 use prior physical radiant-minus-air endpoints. Preserve
    // the signed empirical expression; it is a sensation change, not cooling.
    const d = radiant - air;
    const typeCorrection = speed <= .2 ? 0 :
      1.8322 * Math.exp(.0361 * d) * Math.log(speed) + 3.0498 * Math.exp(.0368 * d);
    // AMB-051 / Eq1660: Us=2 contributes with denominator1 in either selected
    // activity sum, never twice. DAY/NIGHT contribute only in their own band.
    const correction = coverage / activityRatio * typeCorrection;
    if (!Number.isFinite(correction)) throw new Error('DH ceiling fan derived comfort correction must be finite.');
    return Object.freeze({
      state: Object.freeze({ fanTypeId, groupId, endHour: input.endHour, setting }), individualFlow, individualPower, flow, power,
      electricity: wattHours(power * 1), // Source hourly step1h: W × h = Wh.
      recoveredForNextHour: power, // Table324: recovered1, convective1; consume at h+1.
      comfortCorrection: kelvinDifference(correction), speed, coverage, adaptiveOffset,
    });
  };
  return Object.freeze({ fanTypeId, groupId, count, coverage, correctedMaximumFlow, correctedMaximumPower,
    initialState, sourceForcesOff, evaluate });
}
export type PreparedDhCeilingFan = ReturnType<typeof prepareDhCeilingFan>;
