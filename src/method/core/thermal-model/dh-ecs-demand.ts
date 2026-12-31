/** REQ-057: one full-share equivalent ECS emitter of a house or a flat, §§9.5–9.6. */
import { UsageType } from '../building/types.js';
import { HOURS_PER_YEAR, scenarioTime, conventionalMonthWeek } from '../calendar/conventional-calendar.js';
import { OccupancyCalculator } from '../internal-gains/occupancy-calculator.js';
import { useScenario, type UseWithSummer } from '../internal-gains/use-scenarios.js';
import { type Area, type Celsius, type WattHours, celsius, wattHours } from '../../utils/units.js';

/** Litres of mixed water at40°C; NOT litres drawn from a hot tank. */
export type MixedWater40Litres = number & { readonly __brand: 'MixedWater40Litres' };
export type DhEcsApplianceClass = 'SHOWERS_ONLY' | 'SMALL_BATH' | 'STANDARD_OR_OTHER' | 'LARGE_BATH';

interface EcsEmitterOwner {
  readonly emitterId: string;
  readonly groupId: string;
  readonly generationId: string;
  readonly secondaryNetworkId: string;
  /** A flat has its own number of adults (Eqs. 1687–1690) and its own timetable (sheet LC). See AMB-180 and AMB-181. */
  readonly usage: UsageType.SINGLE_FAMILY_HOUSE | UsageType.COLLECTIVE_HOUSING;
  /** Area of the home, or of the mean home. */
  readonly groupArea: Area;
  readonly servedAreaShare: 1;
  readonly servedDwellingCount: 1;
  readonly greywaterRecovery: 'NONE';
}
/** The taps, showers and baths that the text puts in one equivalent emitter (§9.5.3). */
export interface EcsOutlets {
  readonly mixingShares: { readonly ordinary: number; readonly economic: number; readonly timed: number };
  /** Actual most adverse installed appliance class, Table275 note. */
  readonly applianceClass: DhEcsApplianceClass;
}
export interface FullShareEcsEmitter extends EcsEmitterOwner, EcsOutlets {
  readonly kind: 'FULL_SHARE_SINGLE_HOUSE_ECS_EMITTER';
}
/** Homes of one building with other taps or another size than the rest. */
export interface EcsOutletsOfHomes extends EcsOutlets {
  readonly homes: number;
  /** Their part of the floor area of all homes together. */
  readonly areaShare: number;
}
/** The mean home of a building whose homes have different taps or sizes: one emitter of the text for each kind of home (AMB-187). */
export interface MeanHomeEcsEmitter extends EcsEmitterOwner {
  readonly kind: 'MEAN_HOME_ECS_EMITTER';
  readonly outlets: readonly EcsOutletsOfHomes[];
  /** The homes of the group, when the numbers on its outlets add up to another: a home can have several. By default their sum (AMB-187). */
  readonly groupHomes?: number;
}
/** The taps of offices or teaching, or an equal part of them for each of several water heaters (Tables 273 to 277). */
export interface OfficeEcsEmitter extends EcsOutlets, Pick<EcsEmitterOwner, 'emitterId' | 'groupId' | 'generationId' | 'secondaryNetworkId'> {
  readonly kind: 'OFFICE_ECS_EMITTER';
  /** Omit for offices. */
  readonly usage?: UseWithSummer;
  /** Useful area that these taps serve. */
  readonly servedArea: Area;
}
export type DhMiEcsDemandEmitter = FullShareEcsEmitter | MeanHomeEcsEmitter;

export interface DhEcsColdWaterHour {
  readonly endHour: number;
  /** Genuine site-corrected hourly weather temperature; no correction here. */
  readonly temperature: Celsius;
}
export interface DhMiEcsDemandHourInput {
  readonly groupId: string;
  readonly emitterId: string;
  readonly endHour: number;
  readonly coldWaterBasis: 'SITE_CORRECTED';
  readonly coldWater: DhEcsColdWaterHour;
}
export interface DhMiEcsDemandHour {
  readonly groupId: string;
  readonly emitterId: string;
  readonly endHour: number;
  readonly annualFactor: number;
  readonly weeklyFactor: number;
  readonly mixedWater40Litres: MixedWater40Litres;
  readonly energyDemand: WattHours;
}

/** @source ✅ Table275: gains for the actual most adverse appliance class. */
const APPLIANCE_GAINS: Readonly<Record<DhEcsApplianceClass, number>> = Object.freeze({
  SHOWERS_ONLY: .05, SMALL_BATH: .025, STANDARD_OR_OTHER: 0, LARGE_BATH: -.025,
});
/** @source ✅ Table276 / Eq1693: conventional mixed-water delivery temperature, °C. */
const MIXED_WATER_C = 40;
/** @source ✅ Table276: water density1kg/L × specific heat1.163Wh/(kg·K). */
const WATER_HEAT_CAPACITY_WH_PER_LITRE_K = 1.163;
/** @source 🔧 IEEE754 summation tolerance for three shares; no physical normalization. */
const SHARE_SUM_ROUNDOFF = 8 * Number.EPSILON;

function finite(value: number, name: string): number {
  if (!Number.isFinite(value)) throw new Error(`DH ECS ${name} must be finite; received ${String(value)}.`);
  return value;
}
function mixedLitres(value: number): MixedWater40Litres {
  finite(value, 'mixed40°C water volume');
  if (value < 0) throw new Error('DH ECS mixed40°C volume cannot be negative.');
  return value as MixedWater40Litres;
}

/**
 * @source ✅ Official scenarios workbook, sheet MI, C124:Z128.
 * Use the stored decimals without rounding or normalization.
 */
const WEEKDAY_ECS = Object.freeze([0, 0, 0, 0, 0, 0, 0, .028, .029, 0, 0, 0,
  0, 0, 0, 0, 0, .00716666666, .0215, .0215, .0215, .014, 0, 0]);
/** @source ✅ Official scenarios workbook, sheet MI, rows129–130 C:Z; exact stored decimals. */
const WEEKEND_ECS = Object.freeze([0, 0, 0, 0, 0, 0, 0, .028, .029, 0, 0, 0,
  0, 0, 0, 0, 0, .01146666666, .01146666666, .0286666666, .022, .01146666666, 0, 0]);
/** @source ✅ Official scenarios workbook, sheet MI, C134:N138; transposed actual weeks only. */
const ANNUAL_ECS = Object.freeze([
  [1.05, 1.05, 1.05, 1.05], [1.05, 1.05, 1.05, 1.05], [1.05, 1.05, 1.05, 1.05, 1.05],
  [1, .95, .95, .95], [.95, .95, .95, .95, .95], [.95, .95, .95, .95],
  [.95, .95, .95, .95], [.95, .95, .95, .95, .95], [.95, .95, .95, .95],
  [1.05, 1.05, 1.05, 1.05], [1.05, 1.05, 1.05, 1.05, 1.05], [1.05, 1.05, 1.05, 0],
].map(row => Object.freeze(row)));
/** @source ✅ Official scenarios workbook, sheet LC, rows 124–128: as sheet MI but for the cells 22 and 23. */
const FLAT_WEEKDAY_ECS = Object.freeze([0, 0, 0, 0, 0, 0, 0, .028, .029, 0, 0, 0,
  0, 0, 0, 0, 0, .00716666666, .0215, .0215, .0215, .00716666666, .00716666666, 0]);
/** @source ✅ Official scenarios workbook, sheet LC, rows 129–130: as sheet MI but for the cells 21 and 23. */
const FLAT_WEEKEND_ECS = Object.freeze([0, 0, 0, 0, 0, 0, 0, .028, .029, 0, 0, 0,
  0, 0, 0, 0, 0, .01146666666, .01146666666, .0286666666, .01146666666, .01146666666, .01146666666, 0]);
/** @source ✅ Official scenarios workbook, sheet LC, rows 134–138: as sheet MI but for the first week of April. */
const FLAT_ANNUAL_ECS = Object.freeze(ANNUAL_ECS.map((weeks, month) => month === 3 ? Object.freeze([1.05, ...weeks.slice(1)]) : weeks));
/** @internal The same tables for the fast calculation, which takes each week and month of flats from here. */
export const FLAT_ECS = { week: [...Array.from({ length: 5 }, () => FLAT_WEEKDAY_ECS), FLAT_WEEKEND_ECS, FLAT_WEEKEND_ECS], year: FLAT_ANNUAL_ECS } as const;
/** @source ✅ REQ-037 Reading3: §4.1.3.1 52-week vector + §3.1.3.3 legal time; days365/366 no corrector (AMB-315). */
const TRAILING_DAY_NO_ANNUAL_CORRECTOR = 1;
function residentialEcsFactors(usage: DhMiEcsDemandEmitter['usage'], day: number, weekday: number, hour: number) {
  const coordinate = conventionalMonthWeek(day), flat = usage === UsageType.COLLECTIVE_HOUSING;
  const [annual, weekdays, weekend] = flat ? [FLAT_ANNUAL_ECS, FLAT_WEEKDAY_ECS, FLAT_WEEKEND_ECS] : [ANNUAL_ECS, WEEKDAY_ECS, WEEKEND_ECS];
  const annualFactor = coordinate === undefined ? TRAILING_DAY_NO_ANNUAL_CORRECTOR
    : annual[coordinate.month - 1][coordinate.weekOfMonth - 1];
  finite(annualFactor, 'source annual ECS factor');
  return { annualFactor, weeklyFactor: (weekday < 5 ? weekdays : weekend)[hour] };
}

/** @source ✅ Table 274: the part of the hot water that goes to showers and baths, of which Table 275 gives the saving. */
const SHOWER_SHARE = { home: .8, office: .5, other: 0 } as const;
function correctionOf(outlets: EcsOutlets, showerShare: number = SHOWER_SHARE.home) {
  if (!outlets.mixingShares) throw new Error('DH ECS requires all three actual mixing shares.');
  const shares = ['ordinary', 'economic', 'timed'].map(key => outlets.mixingShares[key as keyof typeof outlets.mixingShares]);
  if (shares.some(v => !Number.isFinite(v) || v < 0 || v > 1)) {
    throw new Error('DH ECS mixing shares must each be finite and between0 and1.');
  }
  const sum = shares.reduce((a, b) => a + b, 0);
  if (sum < 1 - SHARE_SUM_ROUNDOFF || sum > 1 + SHARE_SUM_ROUNDOFF) {
    throw new Error('DH ECS actual mixing shares must sum to1; no normalization is applied.');
  }
  if (!Object.hasOwn(APPLIANCE_GAINS, outlets.applianceClass)) {
    throw new Error('DH ECS requires the actual most adverse Table275 appliance class.');
  }
  const emitterCorrection = 1 - .05 * outlets.mixingShares.economic - .07 * outlets.mixingShares.timed;
  const applianceCorrection = 1 - showerShare * APPLIANCE_GAINS[outlets.applianceClass];
  return { emitterCorrection, applianceCorrection, correction: emitterCorrection * applianceCorrection };
}

/** §9.6.3.2 Eqs. 1683–1692: the week of `homes` homes that share `area` m². */
function weekOf(usage: DhMiEcsDemandEmitter['usage'], area: number, homes: number, outlets: EcsOutlets) {
  const corrections = correctionOf(outlets);
  const equivalentAdults = finite(OccupancyCalculator.calculateNadeq(usage, area / homes, homes), 'equivalent adults');
  const weeklyPerAdult = Math.min(392, finite(40 * area / equivalentAdults, 'uncapped weekly litres per adult'));
  const nominal = weeklyPerAdult * equivalentAdults;
  return { ...corrections, equivalentAdults, weeklyPerAdult, nominal, corrected: nominal * corrections.correction };
}

/** @source 🔧 Tolerance of AMB-187 for the parts of the floor: study files round them. */
const AREA_SHARE_TOLERANCE = 1e-4;
/**
 * Eq. 1693 adds up the emitters of a group before the hour is known, and all of them have the same timetable. So the
 * mean home draws the sum of their weeks divided by the number of homes (AMB-187). With `served`, only the outlets with these
 * places in the list count, still divided by all homes: the part of one of several water heaters (AMB-193).
 */
function meanWeekOf({ usage, groupArea, outlets, groupHomes }: MeanHomeEcsEmitter, served?: readonly number[]) {
  if (!Array.isArray(outlets) || !outlets.length ||
      outlets.some(({ homes, areaShare }) => !Number.isInteger(homes) || homes < 1 || !Number.isFinite(areaShare) || areaShare <= 0)) {
    throw new Error('A mean home needs its kinds of outlets, each with a number of homes and a positive part of the floor.');
  }
  if (groupHomes !== undefined && (!Number.isInteger(groupHomes) || groupHomes < 1)) throw new Error('The number of homes of the group must be a positive whole number.');
  const homes = groupHomes ?? outlets.reduce((sum, item) => sum + item.homes, 0), whole = outlets.reduce((sum, item) => sum + item.areaShare, 0);
  if (Math.abs(whole - 1) > AREA_SHARE_TOLERANCE) throw new Error('The parts of the floor of all outlets must add up to 1 (Annexe III Eq. 1673).');
  const counted = served === undefined ? outlets : outlets.filter((_, place) => served.includes(place));
  if (!counted.length) throw new Error('A water heater must serve at least one kind of outlets of the mean home.');
  const weeks = counted.map(item => weekOf(usage, item.areaShare / whole * groupArea * homes, item.homes, item));
  const mean = (key: 'equivalentAdults' | 'nominal' | 'corrected') => weeks.reduce((sum, week) => sum + week[key], 0) / homes;
  const equivalentAdults = mean('equivalentAdults'), nominal = mean('nominal'), corrected = mean('corrected');
  return { equivalentAdults, nominal, corrected, weeklyPerAdult: nominal / equivalentAdults, correction: corrected / nominal };
}

function requireOwners(system: Pick<EcsEmitterOwner, 'emitterId' | 'groupId' | 'generationId' | 'secondaryNetworkId'>) {
  for (const key of ['emitterId', 'groupId', 'generationId', 'secondaryNetworkId'] as const) {
    if (typeof system[key] !== 'string' || system[key].trim().length === 0) {
      throw new Error(`DH ECS requires nonempty ${key} ownership.`);
    }
  }
}

/** The hour of a week of `nominal` litres, times `correction` for the taps (Eqs. 1692 to 1694). */
function hoursOfDemand({ groupId, emitterId }: Pick<EcsEmitterOwner, 'groupId' | 'emitterId'>, nominal: MixedWater40Litres, corrected: MixedWater40Litres,
  factorsOf: (day: number, weekday: number, hour: number) => { annualFactor: number; weeklyFactor: number }) {
  const resolveHour = (input: DhMiEcsDemandHourInput) => {
    if (!input || input.groupId !== groupId || input.emitterId !== emitterId ||
        input.coldWaterBasis !== 'SITE_CORRECTED' || !input.coldWater ||
        input.coldWater.endHour !== input.endHour) {
      throw new Error('DH ECS requires same-emitter/group/hour site-corrected cold water.');
    }
    const time = scenarioTime(input.endHour - 1);
    const cold = finite(input.coldWater.temperature, 'cold-water temperature');
    celsius(cold);
    return { cold, ...factorsOf(time.dayOfYear, time.dayOfWeek, time.hourOfDay) };
  };
  const evaluate = (input: DhMiEcsDemandHourInput): DhMiEcsDemandHour => {
    const { cold, annualFactor, weeklyFactor } = resolveHour(input);
    const volume = mixedLitres(corrected * annualFactor * weeklyFactor);
    // Eq1693 is signed, without an undocumented max(0,40−Tcw).
    const energy = finite(WATER_HEAT_CAPACITY_WH_PER_LITRE_K * volume * (MIXED_WATER_C - cold), 'hourly energy demand');
    return Object.freeze({ groupId, emitterId, endHour: input.endHour, annualFactor, weeklyFactor,
      mixedWater40Litres: volume, energyDemand: wattHours(energy) });
  };
  /** @source ✅ §9.6.3.5.1 Eq1694: nominal weekly volume; pedagogical reporting ONLY. */
  const evaluateGrossPedagogicalEnergyDemand = (input: DhMiEcsDemandHourInput): WattHours => {
    const { cold, annualFactor, weeklyFactor } = resolveHour(input);
    return wattHours(finite(WATER_HEAT_CAPACITY_WH_PER_LITRE_K * nominal *
      annualFactor * weeklyFactor * (MIXED_WATER_C - cold), 'hourly gross pedagogical energy demand'));
  };
  return { evaluate, evaluateGrossPedagogicalEnergyDemand };
}

/**
 * @source ✅ §9.6.3.3 and Tableau 277: litres per m² of useful area and week, for a use that is not housing. The rest is as in homes,
 * with the part for showers of Table 274, half in offices and none in teaching, and the timetable of the use.
 */
export function prepareOfficeEcsDemand(system: OfficeEcsEmitter) {
  if (system?.kind !== 'OFFICE_ECS_EMITTER') throw new Error('The hot water of offices needs the taps of an office.');
  requireOwners(system);
  if (!Number.isFinite(system.servedArea) || system.servedArea <= 0) throw new Error('The taps of an office need the useful area that they serve.');
  const { usage = UsageType.OFFICE } = system, isOffice = usage === UsageType.OFFICE, scenario = useScenario(usage);
  const corrections = correctionOf(system, isOffice ? SHOWER_SHARE.office : SHOWER_SHARE.other), nominal = mixedLitres(scenario.hotWaterLitresPerM2AndWeek * system.servedArea);
  const corrected = mixedLitres(nominal * corrections.correction), { groupId, emitterId, generationId, secondaryNetworkId, servedArea: emitterArea } = system;
  return Object.freeze({ groupId, emitterId, generationId, secondaryNetworkId, emitterArea, ...corrections,
    nominalWeeklyMixed40Litres: nominal, correctedWeeklyMixed40Litres: corrected, ...hoursOfDemand(system, nominal, corrected, (day, _weekday, hour) => {
      const { annual, weekly } = scenario.hotWaterFactors(day, hour);
      return { annualFactor: annual, weeklyFactor: weekly };
    }) });
}

/**
 * @source ✅ §§9.5.3.1–.5 Tables273–275; §9.6.3.2 Eqs1682–1693.
 * No tap count, network count, emitter heat loss or generator efficiency is
 * part of this demand. All shared occupancy operands are supplied explicitly.
 */
export function prepareDhMiEcsDemand(system: DhMiEcsDemandEmitter, served?: readonly number[]) {
  if (!system || (system.kind !== 'FULL_SHARE_SINGLE_HOUSE_ECS_EMITTER' && system.kind !== 'MEAN_HOME_ECS_EMITTER') ||
      (system.usage !== UsageType.SINGLE_FAMILY_HOUSE && system.usage !== UsageType.COLLECTIVE_HOUSING) || system.servedAreaShare !== 1 ||
      system.servedDwellingCount !== 1 || system.greywaterRecovery !== 'NONE') {
    throw new Error('DH ECS demand requires an explicit full-share emitter of one house or one flat without greywater recovery.');
  }
  requireOwners(system);
  if (!Number.isFinite(system.groupArea) || system.groupArea <= 0) {
    throw new Error('DH ECS emitter group area must be finite and positive.');
  }
  const emitterArea = system.groupArea;
  const { nominal, corrected, ...week } = system.kind === 'MEAN_HOME_ECS_EMITTER' ? meanWeekOf(system, served) : weekOf(system.usage, emitterArea, 1, system);
  const nominalWeeklyMixed40Litres = mixedLitres(nominal);
  const correctedWeeklyMixed40Litres = mixedLitres(corrected);
  // Capture primitive identity/physical values, never retain mutable caller state.
  const { groupId, emitterId, generationId, secondaryNetworkId, usage } = system;
  return Object.freeze({ groupId, emitterId, generationId, secondaryNetworkId, emitterArea, ...week,
    nominalWeeklyMixed40Litres, correctedWeeklyMixed40Litres, ...hoursOfDemand(system, nominalWeeklyMixed40Litres, correctedWeeklyMixed40Litres,
      (day, weekday, hour) => residentialEcsFactors(usage, day, weekday, hour)) });
}

/** All8760 real UTC weather cells; this function neither loads nor fabricates water temperature. */
export function calculateDhMiEcsDemandYear(system: DhMiEcsDemandEmitter, water: {
  readonly groupId: string;
  readonly basis: 'SITE_CORRECTED';
  readonly hourly: readonly DhEcsColdWaterHour[];
}) {
  const emitter = prepareDhMiEcsDemand(system);
  if (!water || water.groupId !== emitter.groupId || water.basis !== 'SITE_CORRECTED' ||
      !Array.isArray(water.hourly) || water.hourly.length !== HOURS_PER_YEAR) {
    throw new Error('DH ECS annual demand requires all8760 explicit site-corrected same-group water hours.');
  }
  const hourly = Array.from(water.hourly, (coldWater, i) => emitter.evaluate({
    groupId: emitter.groupId, emitterId: emitter.emitterId, endHour: i + 1,
    coldWaterBasis: water.basis, coldWater,
  }));
  const mixedWater40Litres = mixedLitres(hourly.reduce((total, h) => total + h.mixedWater40Litres, 0));
  const energyDemand = wattHours(finite(hourly.reduce((total, h) => total + h.energyDemand, 0), 'annual energy demand'));
  const grossPedagogicalEnergyDemand = wattHours(finite(water.hourly.reduce((total, coldWater, i) =>
    total + emitter.evaluateGrossPedagogicalEnergyDemand({ groupId: emitter.groupId, emitterId: emitter.emitterId,
      endHour: i + 1, coldWaterBasis: water.basis, coldWater }), 0), 'annual gross pedagogical energy demand'));
  return Object.freeze({ emitter, hourly: Object.freeze(hourly), mixedWater40Litres, energyDemand, grossPedagogicalEnergyDemand });
}
