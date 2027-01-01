/**
 * AMB-271: the indoor units of a group can hang on several generations, and one generation can serve units of several groups (Annexe III
 * §8.16 and §8.17, Eqs. 839 to 841, pp. 554 and 555, Eqs. 996 to 1004, 1012 to 1015, 1028, pp. 668 to 677). Each generation gets the need
 * of its units in all groups, and each group carries what the generation uses for it.
 */
import { celsius, wattHours, watts, type Celsius, type WattHours } from '../../utils/units.js';
import type { AirToAirReversibleGenerator, AirToAirReversibleHourResult, StandbyOfCoolingMode, ThermodynamicSeasonType } from './air-to-air-cooling.js';
import { otherGeneration } from './air-to-air-cooling.js';
import { addModes, calculateAirToAirGroupHour, prepareAirToAirGroup, type PreparedAirToAirGroup } from './air-to-air-group.js';

type Use = 'heating' | 'cooling';
const USES = ['heating', 'cooling'] as const;
interface BothUses { readonly heating: number; readonly cooling: number }

/** What a group still has to get from one generation, for its mean home, Wh. */
export interface AirGenerationCarry { readonly generationId: string; readonly heating: WattHours; readonly cooling: WattHours }

/** What a generation sees of one group in one hour, for all its homes together. */
export interface AirGenerationAsked {
  readonly generationId: string;
  readonly homes: number;
  /** m² that its units on this generation heat, and that they cool. */
  readonly servedM2: BothUses;
  /** Mean temperature of the air of the group in this hour. */
  readonly airC: number;
  /** The need of this hour, and what is left from earlier hours, Wh. */
  readonly fresh: BothUses;
  readonly carry: BothUses;
  readonly authorized: { readonly heating: boolean; readonly cooling: boolean };
}

interface PreparedGeneration {
  readonly generationId: string;
  readonly share: BothUses;
  /** The homes of all groups on it. Undefined when it serves this group alone. */
  readonly homes: number | undefined;
  readonly machines: PreparedAirToAirGroup;
}
export interface PreparedAirGenerations { readonly generations: readonly PreparedGeneration[] }

/** Undefined for one generation that serves this group alone: that is AMB-261. */
export function prepareAirGenerations(product: AirToAirReversibleGenerator, standby?: StandbyOfCoolingMode): PreparedAirGenerations | undefined {
  const { otherGenerations: more = [] } = product;
  if (more.length === 0 && product.homes === undefined) return undefined;
  const all = [{ part: product, machine: product }, ...more.map(other => ({ part: other, machine: otherGeneration(product, other) }))];
  return { generations: all.map(({ part, machine }) => ({ generationId: machine.generationId, share: part.share ?? { heating: 1, cooling: 1 }, homes: part.homes, machines: prepareAirToAirGroup(machine, standby) })) };
}

/** Each generation starts with its part of what the group still has to get. */
export const startOfAirGenerations = ({ generations }: PreparedAirGenerations, whole: BothUses): readonly AirGenerationCarry[] =>
  generations.map(({ generationId, share }) => ({ generationId, heating: wattHours(whole.heating * share.heating), cooling: wattHours(whole.cooling * share.cooling) }));

export interface AirGenerationsNeed {
  /** The homes of this group, its floor area, and the part of it that indoor units heat, without that of electric heaters. */
  readonly homes: number;
  readonly areaM2: number;
  readonly heatedPart?: number;
  readonly airC: number;
  /** What all units of the mean home need in this hour. */
  readonly fresh: BothUses;
  /** Eq. 828: the cold that dries the air at the units of each generation, for the mean home, Wh. It is not in `fresh`. Without it nothing dries, or `fresh` has it. */
  readonly drying?: ReadonlyMap<string, number>;
  readonly authorized: { readonly heating: boolean; readonly cooling: boolean };
}
/** Eqs. 797 and 993: what the group asks of each of its generations, for all its homes. */
export const askedOfAirGenerations = ({ generations }: PreparedAirGenerations, carried: readonly AirGenerationCarry[], { homes, areaM2, heatedPart = 1, airC, fresh, drying, authorized }: AirGenerationsNeed): readonly AirGenerationAsked[] =>
  generations.map(({ generationId, share }, i) => {
    const carry = carried[i];
    if (carry?.generationId !== generationId) throw new Error('Each generation of the indoor units requires what it still has to give.');
    return { generationId, homes, servedM2: { heating: areaM2 * heatedPart * share.heating, cooling: areaM2 * share.cooling }, airC, authorized, fresh: { heating: fresh.heating * share.heating * homes, cooling: (fresh.cooling * share.cooling + (drying?.get(generationId) ?? 0)) * homes },
      carry: { heating: carry.heating * homes, cooling: carry.cooling * homes } };
  });

const sum = (all: readonly AirGenerationAsked[], of: (one: AirGenerationAsked) => number) => all.reduce((total, one) => total + of(one), 0);
/** The part of one group in an amount, or where that is zero in the floor area that the generation heats or cools (Eqs. 990, 991 and 996 to 1004). */
function partOf(own: AirGenerationAsked, all: readonly AirGenerationAsked[], use: Use, amount: (one: AirGenerationAsked) => number): number {
  const whole = sum(all, amount), servedM2 = sum(all, one => one.servedM2[use]);
  if (whole > 0) return amount(own) / whole;
  return servedM2 > 0 ? own.servedM2[use] / servedM2 : own.homes / sum(all, ({ homes }) => homes);
}
/** Eqs. 1012 and 1013: the air that the units take in, by the need of each group. */
const airOf = (all: readonly AirGenerationAsked[], use: Use): Celsius =>
  celsius(all.reduce((total, one) => total + one.airC * partOf(one, all, use, ({ fresh }) => fresh[use]), 0));

type ModeHour = AirToAirReversibleHourResult['heating'];
/** The part of one group in what the generation did, in energy and in power. */
function scaled(mode: ModeHour, part: number, requested: number): ModeHour {
  const energy = (value: number) => wattHours(value * part), suppliedEnergy = energy(mode.suppliedEnergy), consumedEnergy = energy(mode.consumedEnergy);
  return { ...mode, requestedEnergy: wattHours(requested), suppliedEnergy, remainingEnergy: wattHours(mode.remainingEnergy === 0 ? 0 : Math.max(0, requested - suppliedEnergy)),
    ineffectiveRequestEnergy: energy(mode.ineffectiveRequestEnergy), consumedEnergy, compressorEnergy: energy(mode.compressorEnergy), cyclingEnergy: energy(mode.cyclingEnergy),
    auxiliaryEnergy: energy(mode.auxiliaryEnergy), sourceExchangeEnergy: energy(mode.sourceExchangeEnergy), fullLoadAbsorbedPower: watts(mode.fullLoadAbsorbedPower * part),
    fullLoadSuppliedPower: watts(mode.fullLoadSuppliedPower * part), availablePower: watts(mode.availablePower * part), electricity: { ...mode.electricity, energy: consumedEnergy } };
}

export interface AirGenerationsConditions {
  readonly endHour: number;
  readonly outdoorAirC: Celsius;
  readonly seasonOf: (heating: boolean, cooling: boolean) => ThermodynamicSeasonType;
}

/** One hour of one generation: what it did for the mean home of this group. */
function hourOfGeneration({ machines, homes }: PreparedGeneration, own: AirGenerationAsked, others: readonly AirGenerationAsked[], { endHour, outdoorAirC, seasonOf }: AirGenerationsConditions): AirToAirReversibleHourResult {
  const all = [own, ...others], served = sum(all, one => one.homes), wanted = (one: AirGenerationAsked, use: Use) => one.fresh[use] + one.carry[use];
  if (homes !== undefined && served !== homes) throw new Error(`A generation of indoor units says that it serves ${homes} homes, and ${served} ask it for heat or cold.`);
  // The machines are declared for one home of all that they serve (AMB-180).
  const perHome = homes ?? own.homes, request = (use: Use) => wattHours(sum(all, one => wanted(one, use)) / perHome);
  // Eq. 839: the generation works when the season of one of its groups asks for it.
  const seasonType = seasonOf(all.some(({ authorized }) => authorized.heating), all.some(({ authorized }) => authorized.cooling));
  const hour = calculateAirToAirGroupHour(machines, { endHour, seasonType, outdoorAirC, heatingRequestIncludingCarry: request('heating'), coolingRequestIncludingCarry: request('cooling'),
    heatingIndoorAirC: airOf(all, 'heating'), coolingIndoorAirC: airOf(all, 'cooling') });
  if (others.length === 0) return hour;
  const [heating, cooling] = USES.map(use => scaled(hour[use], perHome / own.homes * partOf(own, all, use, one => wanted(one, use)), wanted(own, use) / own.homes)) as [ModeHour, ModeHour];
  return { ...hour, heating, cooling, consumedEnergy: wattHours(heating.consumedEnergy + cooling.consumedEnergy) };
}

export interface AirGenerationsHour { readonly hour: AirToAirReversibleHourResult; readonly next: readonly AirGenerationCarry[] }
/** One hour of all generations behind the units of a group. `others` is what the other groups ask, of any generation. */
export function calculateAirGenerationsHour({ generations }: PreparedAirGenerations, own: readonly AirGenerationAsked[], others: readonly AirGenerationAsked[], conditions: AirGenerationsConditions): AirGenerationsHour {
  const hours = generations.map((generation, i) => hourOfGeneration(generation, own[i]!, others.filter(({ generationId }) => generationId === generation.generationId), conditions));
  const next = generations.map(({ generationId }, i) => ({ generationId, heating: hours[i]!.heating.remainingEnergy, cooling: hours[i]!.cooling.remainingEnergy }));
  const [first] = hours as [AirToAirReversibleHourResult];
  if (hours.length === 1) return { hour: first, next };
  // The powers of machines that are alike stand for one of them, unless there are several sorts.
  const counts = generations.map(({ machines: { machines } }) => machines.length === 1 ? machines[0]!.machine.identicalMachines : 1);
  const [heating, cooling] = USES.map(use => ({ ...addModes(hours.map(hour => hour[use]), counts), authorized: hours.some(hour => hour[use].authorized) })) as [ModeHour, ModeHour];
  return { next, hour: { ...first, coolingCalled: hours.some(({ coolingCalled }) => coolingCalled), activeMode: hours.find(({ activeMode }) => activeMode !== null)?.activeMode ?? null,
    idleBookedMode: hours.every(({ activeMode }) => activeMode === null) ? hours.find(({ idleBookedMode }) => idleBookedMode !== null)?.idleBookedMode ?? null : null,
    heating, cooling, consumedEnergy: wattHours(heating.consumedEnergy + cooling.consumedEnergy) } };
}
