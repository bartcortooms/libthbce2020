/**
 * The installed ventilation of a group of offices or teaching in one hour of Th-D or Th-C: balanced units of types 1 to 4, each of its own or shared with other groups of the zone, systems that only draw air out,
 * extra ventilation against heat, and airing by hand.
 * @source ✅ Annexe III §6.2.3 (pp. 331–341, Eqs. 383–431, Tables 57–60), §6.3 (pp. 360–386), §6.12 (pp. 461–469, Eqs. 758–779), §6.7 (pp. 429–431).
 * Readings: AMB-386 to AMB-389, AMB-486 for a unit that several groups share, AMB-587 for one that blows air from the rooms in again, AMB-595 for one that follows the need of the rooms, and AMB-573 for several units in one group.
 */
import { coilOfUnit, steeredFlow, steeredPower, workOfUnit, type FlowByTemperature, type RoomsOfUnit, type WorkOfUnitInput } from './unit-by-need.js';
import { validateExteriorAirInlets, type PressureRegulatingExteriorAirInlets } from './exterior-inlet.js';
import type { FixedExteriorAirInlets } from './fixed-exterior-inlet.js';
import { celsius, cubicMetersPerHour, kilogramsPerKilogram, meters, type CubicMetersPerHour } from '../../utils/units.js';
import { blownByUnit, createCtaDryAirState, createSupplyAirState, createSupplyAirStateFromExternal, densityRuleOf, type HumidityAwareAirState } from './air-state.js';
import { coolByEvaporation, evaporationRule, LOWEST_BASE_TEMPERATURE_C, pumpOfHumidifierW, saturatedKgPerKg, type EvaporationRule } from './evaporative-cooling.js';
import { coldestFreshAirC, efficiencyInFrost, usualFrostLimitC } from './exchanger-in-frost.js';
import { moistened, requireHumidifier, type WinterHumidifier } from './winter-humidifier.js';
import { NETWORK_LEAKAGE } from './residential-installed-mouth.js';
import { VENTILATION_CONSTANTS } from './types.js';

export interface OfficeAirTerminal {
  readonly id: string;
  /** m³/h that the terminal is designed for while the offices are in use, and while they are empty. */
  readonly flowInUse: number;
  readonly flowWhenEmpty: number;
  /** Of a unit with `recirculation`, for the air blown in, and with `follows: 'FLOW'` also for the air drawn out: the part of `flowInUse` that must be fresh air, m³/h (Qv_souf_ZN_occ). */
  readonly freshFlowInUse?: number;
  /** ✅ Table 57: how the flow follows the people in hours of use. A number is an assessed Crdbnr. */
  readonly control: 'NONE' | 'PRESENCE' | 'COUNT_OR_CO2' | number;
  /** ✅ Table 58: what the real flow exceeds the design by. A number is an assessed Cdep. */
  readonly excess: 'DEFAULT' | 'SELF_REGULATING' | number;
  /** m³/h of this terminal while extra ventilation runs. */
  readonly extraFlow?: number;
  /** The ducts of this terminal alone, where another share of them is in the heated volume than of those of its side. Leakage class and resistance are those of the side. */
  readonly ownDucts?: Pick<OfficeAirSide['ducts'], 'areaM2' | 'shareInHeatedVolume'>;
}

export interface OfficeAirSide {
  readonly terminals: readonly OfficeAirTerminal[];
  /** Those of all terminals without `ownDucts`. */
  readonly ducts: {
    /** ✅ Table 59. */
    readonly leakageClass: 'A' | 'B' | 'C' | 'DEFAULT';
    /** Outer area of all ducts of this side in m², or that of Eqs. 424, 425 and Table 60. Terminals with a larger `extraFlow` than `flowInUse` get the area of Eqs. 760 and 761 instead. */
    readonly areaM2: number | 'DEFAULT';
    /** Ratfuitevc: share of the ducts in the heated volume. The default of Table 60 is 0.75. */
    readonly shareInHeatedVolume: number | 'DEFAULT';
    /** m²·K/W of the ducts outside the heated volume. */
    readonly resistanceM2KPerW: number;
  };
}

/** Power of a fan in W in the hours of use, in empty hours, and while extra ventilation runs. */
/** `freshInUseW` is the power at the fresh air of `freshFlowInUse` (Pvent_ZN_occ), for a unit whose flow follows the need of the rooms. */
export interface OfficeFan { readonly inUseW: number; readonly whenEmptyW: number; readonly extraW?: number; readonly freshInUseW?: number }

/** Settings of extra ventilation for a part of the year. Legal hours at which an hour starts. */
export interface ExtraVentilationSettings {
  readonly startHour: number;
  readonly endHour: number;
  /** °C indoors from which it starts, and below which it stops. */
  readonly startsAboveC: number;
  readonly stopsBelowC: number;
  /** K that the outdoor air must at least be colder than the rooms. */
  readonly smallestDifferenceK: number;
  /** °C below which the outdoor air is too cold. */
  readonly outdoorAboveC: number;
}

export interface OfficeExtraVentilation {
  /** Is_rafnoc 1 to 4: by night or all day, in the cooling season only or all year. */
  readonly when: 'SUMMER_NIGHTS' | 'NIGHTS' | 'SUMMER' | 'ALWAYS';
  readonly summer: ExtraVentilationSettings;
  /** Used by NIGHTS and ALWAYS outside the cooling season. */
  readonly restOfYear: ExtraVentilationSettings;
}

/**
 * ✅ §6.3.3.4.3.3, Eqs. 433 to 441, pp. 368 and 369: how much of the air is fresh while the unit runs. Up to `leastFreshAirUpToC` outdoors it is the least,
 * then more, and at `allFreshAirAtC` all of it. In warmer air a STANDARD control goes back to the least. An OPTIMISED one first takes fresh air only, as long as it is colder than the rooms.
 */
export interface OfficeRecirculation {
  readonly control: 'STANDARD' | 'OPTIMISED'; readonly leastFreshAirUpToC: number; readonly allFreshAirAtC: number;
  /**
   * What the unit changes to give the rooms the heat or cold that they need (p. 353): the temperature of its air at a constant flow (type 3), or its flow (type 4). Omit for a unit that does not (type 2).
   */
  readonly follows?: 'TEMPERATURE' | 'FLOW';
  /** With `follows`: the coils that heat or cool the rooms with the supplied air (AMB-658). Omit for a unit without any, whose rooms something else heats and cools. */
  readonly coils?: OfficeRoomCoils;
}

/** The coils of a unit that follows the need of the rooms. `supplyC` is the temperature at the outlets that the project gives (θsou_nom), for `follows: 'FLOW'` alone. */
export interface OfficeRoomCoils {
  readonly heating?: { readonly supplyC?: number };
  /** `coilWaterC` is the design temperature of the water, θdim,fr: the surface of the coil is 2 K warmer (Eq. 604). */
  readonly cooling?: { readonly supplyC?: number; readonly coilWaterC: number };
}

export interface OfficeBalancedUnit {
  /**
   * A name for a unit that also serves other groups of the zone. Each of them declares it with this name and the same machine, and with the outlets
   * and ducts of its own. The fans are those of the whole unit (AMB-486). Omit for a unit of this group alone.
   */
  readonly sharedAs?: string;
  readonly supply: OfficeAirSide;
  readonly extract: OfficeAirSide;
  /**
   * For an air handling unit of type 2 (p. 353), which blows in air from the rooms again. `flowInUse` is then all the air that it moves (CH) and `flowWhenEmpty` its
   * fresh air in empty hours (ZN_inocc). It also runs in an empty hour with a restart of the heating or cooling, or after one that needed heat or cold (AMB-587). Omit for a unit with fresh air only.
   */
  readonly recirculation?: OfficeRecirculation;
  /** b of the space with the ducts outside the heated volume, 0 to 1 (Eq. 471). */
  readonly ductAmbientReductionFactor: number;
  readonly fans: { readonly supply: OfficeFan; readonly extract: OfficeFan };
  readonly exchanger: 'NONE' | {
    readonly efficiency: number;
    readonly efficiencyStatus: 'CERTIFIED' | 'JUSTIFIED' | 'DECLARED';
    readonly electricalPowerW: number;
    /** Without `frostProtection`: the exchanger stops when the stale air would leave it colder than this, −10 to 10 °C (Eq. 509, AMB-168). Omit for Tableau 62: −5 °C for a rotary exchanger, which uses electricity, and 0 °C for plates. */
    readonly frostLimitC?: number;
    readonly bypass: 'NONE' | {
      readonly heatingSeason: { readonly outdoorAboveC: number; readonly indoorAboveC: number };
      readonly restOfYear: { readonly outdoorAboveC: number; readonly indoorAboveC: number };
    };
  };
  /** Water that evaporates in the stale air, when the rooms are warmer than this (Type_Humidification_Ete = 2). */
  readonly evaporativeCooling: 'NONE' | { readonly roomsAboveC: number;
    /** With `follows: 'FLOW'`: how the flow then rises with the temperature of the rooms (Delta_Theta_i_1 and Delta_Theta_i_2, Figure 73). */
    readonly flow?: FlowByTemperature };
  readonly extraVentilation: 'NONE' | OfficeExtraVentilation;
  /** A coil that warms the air behind the exchanger in the heating season, when it is colder outdoors than `outdoorBelowC` (§6.3.3.4.9.1). Omit for none. */
  readonly preheating?: { readonly outdoorBelowC: number; readonly supplyC: number } & SourceOfCoil;
  /** A coil that warms the fresh air before the exchanger in the heating season, so that the stale air leaves it no colder than this (Eqs. 506 to 511, Table 62). Outside that season the exchanger stops instead. Omit for none. */
  readonly frostProtection?: { readonly staleAirAboveC: number } & SourceOfCoil;
  /** Moistens the supply air behind `preheating` in the heating season, and not during extra ventilation (§6.3.3.4.9.2, AMB-661). Omit for none. */
  readonly humidifier?: WinterHumidifier;
  /**
   * A cold coil behind the supply fan, used in the cooling season when it is warmer outdoors than `outdoorAboveC` (§6.3.3.4.10). `coilWaterC` is the design
   * temperature of its water, `theta_dim_fr`: the surface of the coil is 2 K warmer. It works in Th-C only, and not during extra ventilation. Omit for none.
   */
  readonly precooling?: { readonly outdoorAboveC: number; readonly supplyC: number; readonly coilWaterC: number };
}

/** `fan` is the part of this group. `fanOfGroup` gives it for a system that draws air out of several groups (AMB-586). */
export interface OfficeExtraction extends OfficeAirSide { readonly id: string; readonly fan: OfficeFan }

/** The air inlets of the group as one: `module` is their total flow at 20 Pa in m³/h (§5.6.3.2, AMB-585). */
export type OfficeAirInlets = Omit<FixedExteriorAirInlets, 'usage' | 'groupId' | 'zoneHeight'> | Omit<PressureRegulatingExteriorAirInlets, 'usage' | 'groupId' | 'zoneHeight'>;

export interface OfficeVentilation {
  readonly unit: 'NONE' | OfficeBalancedUnit;
  /** More balanced units for the same rooms, each with its own machine, outlets and ducts (AMB-573). Omit for none. */
  readonly otherUnits?: readonly OfficeBalancedUnit[];
  readonly extractOnly: readonly OfficeExtraction[];
  /** People open windows for fresh air in rooms without a system. Flows of the rooms in m³/h, before the factor for windows. */
  readonly airingByHand: 'NONE' | { readonly flowInUse: number; readonly flowWhenEmpty: number };
  /** Openings in the windows or walls through which outdoor air comes in by itself. All groups of a zone have inlets of one kind, which open at the same pressures. Omit for none. */
  readonly airInlets?: OfficeAirInlets;
}

/** ✅ Table 57, p. 335. */
const CONTROL_FACTORS = { NONE: 1, PRESENCE: 0.9, COUNT_OR_CO2: 0.8 } as const;
/** ✅ Table 58, p. 338. */
const EXCESS_FACTORS = { DEFAULT: 1.3, SELF_REGULATING: 1.15 } as const;
/** ✅ Table 60, p. 340, uses other than homes: m² of duct for each m³/h, the share in the heated volume, and the pressure in Pa. */
/** ✅ Eq. 424: the default area of the ducts, m² for each m³/h. */
export const DEFAULT_DUCT_M2_PER_M3H = 0.05;
const DEFAULT_SHARE_IN_HEATED_VOLUME = 0.75, DUCT_PRESSURE_PA = 250;
/** ✅ Eqs. 419 and 420. */
const LEAK_EXPONENT = 0.667;
/** ✅ §6.2.3.2.3, p. 338: Cfenb, how much more air comes in when people open windows for it. */
const AIRING_FACTOR = 1.7;
/** ✅ Table 61: share of the power of a fan that warms the air, and the surface resistance of a duct (Eq. 395). */
const FAN_HEAT_FRACTION = 0.8, DUCT_SURFACE_RESISTANCE = 0.02;
const CP = VENTILATION_CONSTANTS.AIR_SPECIFIC_HEAT;

function requireAmount(value: number, name: string, most = Infinity): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > most) {
    throw new Error(`Office ventilation: ${name} must be a finite number from 0${most === Infinity ? '' : ' to ' + most}; received ${String(value)}.`);
  }
  return value;
}
function factorOf<K extends string>(choice: K | number, table: Readonly<Record<K, number>>, name: string): number {
  if (typeof choice === 'number') return requireAmount(choice, name);
  if (!Object.hasOwn(table, choice)) throw new Error(`Office ventilation: unknown ${name} ${String(choice)}.`);
  return table[choice];
}

/** m³/h through the walls of the group, and through the fan with all leaks. */
interface Flow { readonly group: number; readonly fan: number }
/** That of one set of ducts, with the W/K between the air in them and the space around them, outside the heated volume (Eq. 395). */
interface SetFlow extends Flow { readonly conductance: number }
/** That of a side, and of each of its sets of ducts. */
interface SideFlow extends Flow { readonly sets: readonly SetFlow[] }

function prepareDucts(side: OfficeAirSide, name: string, leaksWithExtra = false) {
  const terminals = side.terminals.map(terminal => ({
    inUse: requireAmount(terminal.flowInUse, `${name} flowInUse`), empty: requireAmount(terminal.flowWhenEmpty, `${name} flowWhenEmpty`),
    extra: requireAmount(terminal.extraFlow ?? 0, `${name} extraFlow`), fresh: requireAmount(terminal.freshFlowInUse ?? 0, `${name} freshFlowInUse`),
    control: factorOf(terminal.control, CONTROL_FACTORS, `${name} control`), excess: factorOf(terminal.excess, EXCESS_FACTORS, `${name} excess`) }));
  const sum = (flow: (terminal: typeof terminals[number]) => number) => terminals.reduce((total, terminal) => total + flow(terminal), 0);
  const { ducts } = side;
  if (!Object.hasOwn(NETWORK_LEAKAGE, ducts.leakageClass)) throw new Error(`Office ventilation: ${name} needs a leakage class A, B, C or DEFAULT.`);
  // Eqs. 424, 425, 760 and 761 (AMB-387). Where the extra flow of a terminal is above its flow in use, its ducts get the area by that flow in place of their part of the declared one.
  const byFlow = ({ inUse, extra }: typeof terminals[number]) => DEFAULT_DUCT_M2_PER_M3H * Math.max(inUse, extra), inUseOfAll = sum(({ inUse }) => inUse);
  const declared = ducts.areaM2 === 'DEFAULT' ? undefined : requireAmount(ducts.areaM2, `${name} duct area`);
  const area = declared === undefined ? sum(byFlow) : terminals.some(({ inUse, extra }) => extra > inUse)
    ? sum(terminal => terminal.extra > terminal.inUse ? byFlow(terminal) : inUseOfAll === 0 ? declared / terminals.length : declared * terminal.inUse / inUseOfAll) : declared;
  const share = ducts.shareInHeatedVolume === 'DEFAULT' ? DEFAULT_SHARE_IN_HEATED_VOLUME : requireAmount(ducts.shareInHeatedVolume, `${name} share in the heated volume`, 1);
  const conductance = area * (1 - share) / (requireAmount(ducts.resistanceM2KPerW, `${name} duct resistance`) + DUCT_SURFACE_RESISTANCE);
  const leak = 3600 * NETWORK_LEAKAGE[ducts.leakageClass] * area * DUCT_PRESSURE_PA ** LEAK_EXPONENT;
  const flowOf = (terminalFlow: number, leaks: number): SetFlow => ({ group: terminalFlow + share * leaks, fan: terminalFlow + leaks, conductance });
  const usual = (inUse: boolean) => {
    const flow = sum(terminal => terminal.excess * (inUse ? terminal.control * terminal.inUse : terminal.empty));
    return { flow, leaks: flow === 0 ? 0 : leak };
  };
  return {
    /** m³/h of which at least `least` is fresh, in use and empty. */
    least: (occupied: boolean) => sum(({ fresh, empty }) => occupied ? fresh : empty),
    /** The fresh air that people need, without air from the rooms. */
    freshInUse(): SetFlow {
      const flow = sum(({ excess, fresh }) => excess * fresh);
      return flowOf(flow, flow === 0 ? 0 : leak);
    },
    highest: sum(({ inUse }) => inUse),
    hasExtra: terminals.some(({ extra }) => extra > 0),
    flow(inUse: boolean, extra: boolean): SetFlow {
      const now = usual(inUse);
      if (!extra) return flowOf(now.flow, now.leaks);
      // Eq. 775, p. 468: the extra flow takes the place of the usual one, without Crdbnr and Cdep. The leaks stay those of the usual flow, unless our rule takes them with the extra flow (AMB-655).
      const more = sum(terminal => terminal.extra);
      return flowOf(more, leaksWithExtra && more > 0 ? leak : now.leaks);
    },
  };
}

/** ✅ Eqs. 469 and 562 to 564: the air of each outlet has the loss of its own ducts, and so its own temperature and density. */
const together = (sets: readonly SetFlow[]): SideFlow => ({ group: sumOf(sets.map(({ group }) => group)), fan: sumOf(sets.map(({ fan }) => fan)), sets });
const volumeOf = ({ group, fan }: SideFlow): Flow => ({ group, fan });

/** The terminals of a side by the share of their ducts in the heated volume, each set with its ducts as one (AMB-420). */
export function setsOfDucts({ terminals, ducts }: OfficeAirSide): readonly OfficeAirSide[] {
  const common = terminals.filter(({ ownDucts }) => ownDucts === undefined), own = terminals.filter(({ ownDucts }) => ownDucts !== undefined), shares = [...new Set(own.map(({ ownDucts }) => ownDucts!.shareInHeatedVolume))];
  const areaOf = (of: readonly OfficeAirTerminal[]) => of.every(({ ownDucts }) => ownDucts!.areaM2 === 'DEFAULT') ? 'DEFAULT' as const : of.reduce((sum, { ownDucts, flowInUse }) => sum + (ownDucts!.areaM2 === 'DEFAULT' ? DEFAULT_DUCT_M2_PER_M3H * flowInUse : ownDucts!.areaM2), 0);
  return [...(common.length ? [{ terminals: common, ducts }] : []), ...shares.map(shareInHeatedVolume => {
    const of = own.filter(({ ownDucts }) => ownDucts!.shareInHeatedVolume === shareInHeatedVolume);
    return { terminals: of, ducts: { ...ducts, shareInHeatedVolume, areaM2: areaOf(of) } };
  })];
}

function prepareSide(side: OfficeAirSide, name: string, leaksWithExtra = false) {
  if (!Array.isArray(side?.terminals) || side.terminals.length === 0 || !side.ducts) throw new Error(`Office ventilation: ${name} needs terminals and ducts.`);
  const sets = setsOfDucts(side).map(set => prepareDucts(set, name, leaksWithExtra)), highest = sets.reduce((sum, set) => sum + set.highest, 0);
  return {
    /** ✅ Eqs. 393, 397, 408 and 411: the least part of the moved air that is fresh. */
    leastFresh: (occupied: boolean) => sets.map(set => set.highest === 0 ? 1 : Math.min(1, set.least(occupied) / set.highest)),
    /** The fresh air that people need, without air from the rooms. */
    freshInUse: () => together(sets.map(set => set.freshInUse())),
    /** q_soufflé,max of Eq. 941, p. 615. It is the same all year. */
    highest,
    hasExtra: sets.some(set => set.hasExtra),
    flow: (inUse: boolean, extra: boolean) => together(sets.map(set => set.flow(inUse, extra)))
  };
}

const fanPower = (fan: OfficeFan, inUse: boolean, extra: boolean): number => extra ? fan.extraW ?? 0 : inUse ? fan.inUseW : fan.whenEmptyW;
function requireFan(fan: OfficeFan, name: string) {
  requireAmount(fan?.inUseW, `${name} fan inUseW`); requireAmount(fan.whenEmptyW, `${name} fan whenEmptyW`); requireAmount(fan.extraW ?? 0, `${name} fan extraW`);
}

/**
 * ✅ Eq. 642, p. 407: the part of a group in the fan of a system that draws air out of several, by the air that each gives. `sides` has the outlets and ducts of all of them.
 * Hours without any air take the parts of the hours of use, and a system that never draws air has equal parts (AMB-586).
 */
export function fanOfGroup(fan: OfficeFan, sides: readonly OfficeAirSide[], own: number): OfficeFan {
  const prepared = sides.map((side, i) => prepareSide(side, `extraction of group ${i + 1}`));
  const partOf = (inUse: boolean) => {
    const flows = prepared.map(side => side.flow(inUse, false).group), whole = flows.reduce((sum, flow) => sum + flow, 0);
    return whole > 0 ? flows[own]! / whole : undefined;
  };
  const inUse = partOf(true) ?? partOf(false) ?? 1 / sides.length;
  return { inUseW: fan.inUseW * inUse, whenEmptyW: fan.whenEmptyW * (partOf(false) ?? inUse) };
}

/** ✅ Eqs. 396–398: what a declared efficiency counts for. */
function usefulEfficiency(exchanger: OfficeBalancedUnit['exchanger']): number {
  if (exchanger === 'NONE') return 0;
  const efficiency = requireAmount(exchanger.efficiency, 'exchanger efficiency', 1);
  requireAmount(exchanger.electricalPowerW, 'exchanger power');
  if (exchanger.frostLimitC !== undefined && !(Math.abs(exchanger.frostLimitC) <= 10)) throw new Error('Office ventilation: exchanger.frostLimitC is −10 to 10 °C (Annexe III, Tableau 61).');
  switch (exchanger.efficiencyStatus) {
    case 'CERTIFIED': return efficiency;
    case 'JUSTIFIED': return 0.9 * efficiency;
    case 'DECLARED': return Math.min(0.8 * efficiency, 0.5);
    default: throw new Error('Office ventilation: the exchanger needs an efficiencyStatus.');
  }
}

function requireSettings(settings: ExtraVentilationSettings, name: string) {
  requireAmount(settings?.startHour, `${name} startHour`, 23); requireAmount(settings.endHour, `${name} endHour`, 23);
  if (![settings.startsAboveC, settings.stopsBelowC, settings.smallestDifferenceK, settings.outdoorAboveC].every(Number.isFinite)) {
    throw new Error(`Office ventilation: ${name} settings of extra ventilation must be finite.`);
  }
}

export interface OfficeVentilationHour {
  readonly hour: number;
  readonly externalAir: HumidityAwareAirState<'external'>;
  /** Air of the group at the end of the previous hour, and its operative temperature. */
  readonly previousAir: HumidityAwareAirState<'internal'>;
  readonly previousOperativeC: number;
  /** Ivent of the timetable. */
  readonly inUse: boolean;
  readonly legalHour: number;
  readonly heatingSeason: boolean;
  /** Aut_fr,eff of a cooled group (Eq. 410). For a unit without cooled groups Aut_fr,pro, the season of its passive cooling (Eq. 411). */
  readonly coolingSeason: boolean;
  /** Aut_fr,pro of the group, for extra ventilation (Eqs. 762 and 765). Without it, `coolingSeason`. */
  readonly ownCoolingSeason?: boolean;
  /** Whether machines may cool. False or absent in Th-D (p. 1396). */
  readonly activeCooling?: boolean;
  /** Whether the group is brought back to its temperature in this hour, and whether it needed heat or cold in the hour before (Eq. 849 and Table 61). For units with recirculation. */
  readonly restarting?: boolean;
  readonly neededBefore?: boolean;
  /** i_clim of the group: beside a group with cooling, one without has no season for the unit (Eq. 410). */
  readonly isCooled?: boolean;
  /** Our hypothesis DOUBLE_FLOW_AIR_MASS: see blownByUnit. */
  readonly takesUnitMass?: boolean;
}

type Side = ReturnType<typeof prepareSide>;
/** What a balanced unit sees of one of its groups in an hour. */
export interface GroupOnUnit {
  readonly supply: Side;
  readonly extract: Side;
  readonly now: OfficeVentilationHour;
  /** Density of the air that this group got an hour before, from each set of its ducts (Eq. 564). None in the first hour of the year. */
  readonly supplyDensities: readonly number[] | undefined;
}
/** All groups of a unit in one hour, in the same order for each, and the place of the one that asks. */
export interface GroupsOnUnit { readonly groups: readonly GroupOnUnit[]; readonly own: number }

/** The mean by these weights, or the plain mean without any. A single value stays as it is. */
function meanOf(values: readonly number[], weights: readonly number[]): number {
  const [first] = values, whole = weights.reduce((sum, weight) => sum + weight, 0);
  if (values.length === 1) return first;
  return whole === 0 ? values.reduce((sum, value) => sum + value, 0) / values.length : values.reduce((sum, value, i) => sum + value * weights[i], 0) / whole;
}
const sumOf = (values: readonly number[]) => values.reduce((sum, value) => sum + value, 0);

/** What warms a coil for the fresh air. `ELECTRICITY`: a heating element in the coil, a generation of its own without pipes (§8.11.1, p. 610, AMB-660). Omit for water from the heating of the group. */
export interface SourceOfCoil { readonly heatedBy?: 'ELECTRICITY' }
const isElectric = (coil: SourceOfCoil | undefined) => coil?.heatedBy === 'ELECTRICITY';

function requireCoils({ exchanger, preheating, frostProtection, humidifier, precooling, evaporativeCooling }: OfficeBalancedUnit) {
  requireHumidifier(humidifier);
  // ✅ Eq. 388, p. 359 (AMB-388).
  if (precooling !== undefined && evaporativeCooling !== 'NONE') throw new Error('Office ventilation: a unit cannot have both precooling and evaporativeCooling (Annexe III, Eq. 388).');
  if (preheating !== undefined && ![preheating?.outdoorBelowC, preheating?.supplyC].every(Number.isFinite)) throw new Error('Office ventilation: preheating needs outdoorBelowC and supplyC.');
  if (frostProtection !== undefined && (exchanger === 'NONE' || !Number.isFinite(frostProtection?.staleAirAboveC))) throw new Error('Office ventilation: frostProtection needs an exchanger and staleAirAboveC.');
  if ([preheating, frostProtection].some(coil => coil?.heatedBy !== undefined && !isElectric(coil))) throw new Error("Office ventilation: heatedBy of preheating and frostProtection is 'ELECTRICITY', or absent for water.");
  if (precooling !== undefined && ![precooling?.outdoorAboveC, precooling?.supplyC, precooling?.coilWaterC].every(Number.isFinite)) throw new Error('Office ventilation: precooling needs outdoorAboveC, supplyC and coilWaterC.');
  if (precooling !== undefined && precooling.supplyC < precooling.coilWaterC + COIL_ABOVE_WATER_K) throw new Error('Office ventilation: a coil cannot cool the air below its own temperature, which is 2 K above precooling.coilWaterC (Eq. 539).');
}

/** ✅ Eqs. 762–774 and AMB-387: whether extra ventilation runs in this hour. The call of the rooms is remembered while the clock or the air outdoors keep it off. Of several groups the warmest starts it and the coolest stops it (Eqs. 771 and 772). */
/** @internal */
export function extraVentilationRuns(extra: OfficeExtraVentilation, now: Pick<OfficeVentilationHour, 'coolingSeason' | 'legalHour' | 'previousOperativeC' | 'externalAir'>, calledBefore: boolean, coolestC: number = now.previousOperativeC) {
  const wholeYear = extra.when === 'NIGHTS' || extra.when === 'ALWAYS';
  const settings = wholeYear && !now.coolingSeason ? extra.restOfYear : extra.summer;
  const { startHour: from, endHour: to } = settings, hour = now.legalHour;
  const onTime = extra.when === 'SUMMER' || extra.when === 'ALWAYS' || (to >= from ? hour >= from && hour <= to : hour >= from || hour <= to);
  const rooms = now.previousOperativeC, outdoor = now.externalAir.temperature;
  const useful = outdoor >= settings.outdoorAboveC && outdoor <= rooms - settings.smallestDifferenceK;
  const called = coolestC >= settings.stopsBelowC && (rooms >= settings.startsAboveC || calledBefore);
  return { called, runs: (wholeYear || now.coolingSeason) && onTime && useful && called };
}

/** ✅ Eqs. 522, 524 and 778: the temperature behind the coil of the air that comes from the supply fan. The coil is off in mild weather, outside the heating season and during extra ventilation. */
export function behindWarmCoil(preheating: OfficeBalancedUnit['preheating'], outdoorC: number, heatingSeason: boolean, extraVentilation: boolean, suppliedC: number): number {
  if (preheating === undefined || !heatingSeason || extraVentilation || outdoorC >= preheating.outdoorBelowC) return suppliedC;
  return Math.max(preheating.supplyC, suppliedC);
}

/** ✅ Eqs. 506, 507 and 510: the temperature of the fresh air where it enters the exchanger. Colder air would cool the stale air below its limit. */
export function behindFrostCoil(protection: OfficeBalancedUnit['frostProtection'], outdoorC: number, heatingSeason: boolean, staleC: number, efficiency: number): number {
  if (protection === undefined || !heatingSeason || efficiency <= 0) return outdoorC;
  return Math.max(outdoorC, coldestFreshAirC(protection.staleAirAboveC, staleC, efficiency));
}

/** ✅ p. 383: the surface of the cold coil is this much warmer than its water (Eq. 539). Eq. 545 gives the heat of evaporation. */
const COIL_ABOVE_WATER_K = 2, EVAPORATION_J_PER_KG = 2_501_000;
/** ✅ Eqs. 538 to 548 and AMB-425: what the cold coil does to the air that comes from the supply fan. `coldW` is 0 or more. */
export function precoolingOf(precooling: OfficeBalancedUnit['precooling'], air: { readonly outdoorC: number; readonly on: boolean; readonly suppliedC: number; readonly humidity: number; readonly kgPerS: number }) {
  const { outdoorC, on, suppliedC, humidity, kgPerS } = air;
  if (precooling === undefined || !on || outdoorC <= precooling.outdoorAboveC) return { suppliedC, humidity, coldW: 0 };
  const coilC = precooling.coilWaterC + COIL_ABOVE_WATER_K, past = suppliedC > coilC ? Math.min(1, (precooling.supplyC - coilC) / (suppliedC - coilC)) : 1;
  const cooledC = Math.min(suppliedC, precooling.supplyC), dried = Math.min(saturatedKgPerKg(coilC) - humidity, 0) * (1 - past);
  return { suppliedC: cooledC, humidity: humidity + dried, coldW: kgPerS * (CP * (suppliedC - cooledC) - EVAPORATION_J_PER_KG * dried) };
}

/** The air that a group of a unit loses to one set of its ducts: `group` through the walls of the group and `fan` through the fan, in one unit of flow, and the same through the fan in kg/s. */
export interface DrawnFromGroup { readonly group: number; readonly fan: number; readonly kgPerS: number; readonly conductance: number; readonly indoorC: number; readonly aroundC: number; readonly humidity: number }
/** ✅ Eqs. 469 to 475: the stale air behind the extract fan of a unit, from all of its groups. @internal */
export function staleAirOf(drawn: readonly DrawnFromGroup[], fanW: number, throughFanKgPerS = sumOf(drawn.map(({ kgPerS }) => kgPerS))): { readonly staleC: number; readonly humidity: number } {
  const weights = drawn.map(({ kgPerS }) => kgPerS), behindDucts = drawn.map(({ group, fan, kgPerS, conductance, indoorC, aroundC }) => {
    if (kgPerS === 0) return indoorC;
    const mixed = (group * indoorC + (fan - group) * aroundC) / fan; // Eq. 470
    return aroundC + (mixed - aroundC) * Math.exp(-conductance / (CP * kgPerS)); // Eq. 469
  });
  return { staleC: meanOf(behindDucts, weights) + FAN_HEAT_FRACTION * fanW / (CP * throughFanKgPerS), humidity: meanOf(drawn.map(({ humidity }) => humidity), weights) }; // Eqs. 472 to 474
}

function requireRoomCoils(follows: unknown, { heating, cooling }: OfficeRoomCoils) {
  if ([heating, cooling].some(coil => coil !== undefined && (follows === 'FLOW') !== Number.isFinite(coil.supplyC))) {
    throw new Error("Office ventilation: with follows: 'FLOW' each of recirculation.coils needs supplyC, the temperature at the outlets. With 'TEMPERATURE' it has none, because the need of the rooms decides on it.");
  }
  if (cooling !== undefined && !(cooling.coilWaterC >= 0)) throw new Error('Office ventilation: recirculation.coils.cooling needs coilWaterC, 0 °C or more (Annexe III, Tableau 61).');
}
function requireNeed(follows: unknown, { supply, extract, fans, evaporativeCooling, recirculation, preheating, humidifier, precooling }: OfficeBalancedUnit) {
  if ((preheating ?? precooling) !== undefined) throw new Error('Office ventilation: preheating and precooling belong to a unit without recirculation.follows (Annexe III, pp. 380 and 383). Give recirculation.coils.');
  if (humidifier !== undefined) throw new Error('Office ventilation: a unit with recirculation.follows never moistens its air in winter (Annexe III, p. 380 and Eq. 600, p. 393). Leave humidifier out.');
  requireRoomCoils(follows, recirculation?.coils ?? {});
  if (follows === 'TEMPERATURE') return;
  if (follows !== 'FLOW') throw new Error("Office ventilation: recirculation.follows is 'TEMPERATURE' or 'FLOW'.");
  for (const fan of [fans.supply, fans.extract]) requireAmount(fan.freshInUseW ?? NaN, "fan freshInUseW with follows: 'FLOW'");
  if ([...supply.terminals, ...extract.terminals].some(({ freshFlowInUse, flowWhenEmpty, flowInUse }) => freshFlowInUse === undefined || Math.max(freshFlowInUse, flowWhenEmpty) > flowInUse)) {
    throw new Error("Office ventilation: with follows: 'FLOW' each terminal needs freshFlowInUse, and flowInUse is its largest flow.");
  }
  if (evaporativeCooling !== 'NONE') { requireAmount(evaporativeCooling.flow?.startsAfterK ?? NaN, 'evaporativeCooling.flow.startsAfterK'); requireAmount(evaporativeCooling.flow!.overK, 'evaporativeCooling.flow.overK'); }
}
function requireRecirculation(machine: OfficeBalancedUnit) {
  const { recirculation, supply, extract } = machine;
  const sides = [...supply.terminals, ...extract.terminals];
  if (recirculation === undefined) {
    if (sides.some(terminal => terminal.freshFlowInUse !== undefined)) throw new Error('Office ventilation: freshFlowInUse needs recirculation.');
    return;
  }
  const { control, leastFreshAirUpToC, allFreshAirAtC, follows, coils } = recirculation ?? {};
  if (follows !== undefined) requireNeed(follows, machine);
  else if (coils !== undefined) throw new Error('Office ventilation: recirculation.coils needs recirculation.follows.');
  if (!['STANDARD', 'OPTIMISED'].includes(control) || !Number.isFinite(leastFreshAirUpToC) || !Number.isFinite(allFreshAirAtC) || leastFreshAirUpToC > allFreshAirAtC) {
    throw new Error("Office ventilation: recirculation needs a control 'STANDARD' or 'OPTIMISED', and leastFreshAirUpToC no higher than allFreshAirAtC.");
  }
  if (supply.terminals.some(terminal => terminal.freshFlowInUse === undefined)) throw new Error('Office ventilation: with recirculation each supply terminal needs freshFlowInUse.');
  if (sides.some(terminal => terminal.control !== 'NONE')) throw new Error("Office ventilation: people do not control the flow of a unit with recirculation (p. 337). Give its terminals the control 'NONE'.");
}

/** ✅ Eqs. 433 to 440: the fresh air of a unit in kg/s, of `blownKgPerS` in all and `leastKgPerS` at least. @internal */
export function freshAirOf(recirculation: OfficeRecirculation, air: { readonly blownKgPerS: number; readonly leastKgPerS: number; readonly outdoorC: number; readonly indoorC: number; readonly occupied: boolean }): number {
  const { blownKgPerS, leastKgPerS, outdoorC, indoorC, occupied } = air, { leastFreshAirUpToC: from, allFreshAirAtC: to } = recirculation;
  // p. 355: in an empty hour the fresh air is always the least (AMB-587).
  if (!occupied || outdoorC <= from) return leastKgPerS;
  if (outdoorC < to) return leastKgPerS + (blownKgPerS - leastKgPerS) * (outdoorC - from) / (to - from);
  return recirculation.control === 'OPTIMISED' && outdoorC < indoorC ? blownKgPerS : leastKgPerS;
}

/** ✅ Eqs. 515 and 516: fresh air mixed with the air from the rooms that is blown in again. */
function mixedWith(room: { readonly staleC: number; readonly humidity: number }, returned: number, fresh: number, supplied: number, humidity: number) {
  if (returned <= 0) return { supplied, humidity };
  return { supplied: (returned * room.staleC + fresh * supplied) / (returned + fresh), humidity: (returned * room.humidity + fresh * humidity) / (returned + fresh) };
}

const densityOf = (airC: number): number => createCtaDryAirState(celsius(airC)).density;
/** Density of the supplied air before the year, kg/m³ of dry air at 20 °C. */
const FIRST_SUPPLY_DENSITY = 1.2;
const densitiesOf = ({ supplyDensities }: GroupOnUnit, { sets }: SideFlow) => supplyDensities ?? sets.map(() => FIRST_SUPPLY_DENSITY);
/** Eq. 562 for each set of ducts of a group: the temperature at their end, and the mean of the air that enters the rooms. `kgPerS` goes through the fan to each. */
function behindDucts({ sets }: SideFlow, kgPerS: readonly number[], suppliedC: number, aroundC: number) {
  const outletsC = sets.map(({ conductance }, k) => kgPerS[k]! > 0 ? aroundC + (suppliedC - aroundC) * Math.exp(-conductance / (CP * kgPerS[k]!)) : suppliedC);
  return { outletsC, meanC: meanOf(outletsC, sets.map(({ group }, k) => group * densityOf(outletsC[k]!))) };
}
/** ✅ Eq. 570: the part of a group in what the whole unit uses, by the air blown in. A unit that blows nothing in goes by the air drawn out (AMB-486), and one at rest by `highest`, the flows blown in while people are there (AMB-608). */
function shareOf(blown: readonly number[], drawn: readonly number[], highest: readonly number[], own: number): number {
  const by = [blown, drawn, highest].find(flows => sumOf(flows) > 0);
  return blown.length === 1 ? 1 : by ? by[own] / sumOf(by) : 1 / blown.length;
}
interface UnitFlows { readonly blown: readonly SideFlow[]; readonly drawn: readonly SideFlow[]; readonly supplyW: number; readonly extractW: number;
  /** Of a variable flow alone: whether water evaporates. */
  readonly evaporates?: boolean }

/** Our hypotheses about a balanced unit, for a comparison with official results. Absent is by the text. */
export interface UnitRules {
  /** AMB-653. */
  readonly evaporation?: EvaporationRule;
  /** EXCHANGER_WITHOUT_BYPASS_STAYS_ON (AMB-654): extra ventilation goes past an exchanger only if it has a bypass. */
  readonly staysOnWithoutBypass?: boolean;
  /** DUCTS_LEAK_IN_EXTRA_VENTILATION (AMB-655): also in hours without a usual flow. */
  readonly leaksWithExtra?: boolean;
  /** EXCHANGER_RUNS_IN_FROST (AMB-168): an exchanger without a coil never stops. */
  readonly runsInFrost?: boolean;
}
export const unitRules = (takes: (id: 'EVAPORATION_AS_PRINTED' | 'EXCHANGER_WITHOUT_BYPASS_STAYS_ON' | 'DUCTS_LEAK_IN_EXTRA_VENTILATION' | 'EXCHANGER_RUNS_IN_FROST') => boolean): UnitRules => ({
  evaporation: evaporationRule(takes('EVAPORATION_AS_PRINTED')), staysOnWithoutBypass: takes('EXCHANGER_WITHOUT_BYPASS_STAYS_ON'), leaksWithExtra: takes('DUCTS_LEAK_IN_EXTRA_VENTILATION'),
  runsInFrost: takes('EXCHANGER_RUNS_IN_FROST') });

/** Heat or cold that the rooms need from the unit. */
type Duty = Pick<WorkOfUnitInput, 'does' | 'needWh' | 'owed' | 'nominalC'> & { readonly coilWaterC?: number };

/** One balanced unit through the year. It remembers the density of its air and the call for extra ventilation. */
function prepareUnit(machine: OfficeBalancedUnit, { evaporation, staysOnWithoutBypass, leaksWithExtra, runsInFrost }: UnitRules) {
  if (machine.sharedAs !== undefined && (typeof machine.sharedAs !== 'string' || machine.sharedAs.trim() === '')) throw new Error('Office ventilation: unit.sharedAs is the name of a unit that several groups share.');
  const ownSupply = prepareSide(machine.supply, 'supply', leaksWithExtra), ownExtract = prepareSide(machine.extract, 'extract', leaksWithExtra);
  requireFan(machine.fans?.supply, 'supply'); requireFan(machine.fans.extract, 'extract');
  requireAmount(machine.ductAmbientReductionFactor, 'ductAmbientReductionFactor', 1);
  if (machine.evaporativeCooling !== 'NONE' && !Number.isFinite(machine.evaporativeCooling?.roomsAboveC)) throw new Error('Office ventilation: evaporativeCooling needs roomsAboveC.');
  requireCoils(machine);
  requireRecirculation(machine);
  if (machine.extraVentilation === 'NONE') {
    if (ownSupply.hasExtra || ownExtract.hasExtra) throw new Error('Office ventilation: extraFlow needs extraVentilation.');
  } else {
    if (!['SUMMER_NIGHTS', 'NIGHTS', 'SUMMER', 'ALWAYS'].includes(machine.extraVentilation.when)) throw new Error('Office ventilation: unknown extraVentilation.when.');
    requireSettings(machine.extraVentilation.summer, 'summer'); requireSettings(machine.extraVentilation.restOfYear, 'restOfYear');
  }
  const efficiency = usefulEfficiency(machine.exchanger);
  const frostLimitC = machine.frostProtection?.staleAirAboveC ?? (machine.exchanger === 'NONE' ? 0 : machine.exchanger.frostLimitC ?? usualFrostLimitC(machine.exchanger));
  /** Eqs. 506 to 511. Nothing protects the exchanger during extra ventilation (p. 469). */
  const inFrost = (used: number, outdoorC: number, staleC: number, { heatingSeason, extra }: { readonly heatingSeason: boolean; readonly extra: boolean }) =>
    extra ? used : efficiencyInFrost(used, { limitC: frostLimitC, hasCoil: machine.frostProtection !== undefined, heatingSeason, outdoorC, staleC, runs: runsInFrost });
  const staysOn = staysOnWithoutBypass === true && machine.exchanger !== 'NONE' && machine.exchanger.bypass === 'NONE';
  let supplyDensities: readonly number[] | undefined;
  let called = false, occupiedBefore = false;
  /** What a variable flow goes on from: the mass of air of each group in the hour before, by set of ducts, and the mean temperature with which that hour began. */
  let steered: { readonly blown: readonly (readonly number[])[]; readonly drawn: readonly (readonly number[])[]; readonly roomsC: number } | undefined;

  const bypassOpen = (outdoor: number, indoor: number, heatingSeason: boolean): boolean => {
    if (machine.exchanger === 'NONE' || machine.exchanger.bypass === 'NONE') return false;
    const { outdoorAboveC, indoorAboveC } = heatingSeason ? machine.exchanger.bypass.heatingSeason : machine.exchanger.bypass.restOfYear;
    return outdoor < indoor && outdoor > outdoorAboveC && indoor > indoorAboveC;
  };

  /** ✅ Eqs. 410, 411, 762 and 765, AMB-486 and AMB-495: one group in its season is enough for the unit, but extra ventilation takes the settings of summer only when all are in theirs. */
  function hourOfUnit(nows: readonly OfficeVentilationHour[]) {
    const [first] = nows, operative = nows.map(now => now.previousOperativeC), heatingSeason = nows.some(now => now.heatingSeason), cooled = nows.filter(now => now.isCooled === true), coolingSeason = (cooled.length ? cooled : nows).some(now => now.coolingSeason);
    const extra = machine.extraVentilation === 'NONE' ? { called: false, runs: false } : extraVentilationRuns(machine.extraVentilation,
      { externalAir: first.externalAir, legalHour: first.legalHour, coolingSeason: nows.every(now => now.ownCoolingSeason ?? now.coolingSeason), previousOperativeC: Math.max(...operative) }, called, Math.min(...operative));
    called = extra.called;
    const occupied = nows.some(now => now.inUse);
    // ✅ The condition before Eqs. 421 and 444, pp. 365 and 369, for an air handling unit. With extra ventilation the ducts leak as at the full flow (AMB-587).
    const runs = occupied || (machine.recirculation !== undefined && (extra.runs || nows.some(now => now.restarting === true || (!occupiedBefore && now.neededBefore === true))));
    occupiedBefore = occupied;
    return { recirculates: machine.recirculation !== undefined, outdoor: first.externalAir.temperature as number, outdoorHumidity: first.externalAir.humidityRatio as number, occupied, inUse: runs, heatingSeason, coolingSeason, activeCooling: nows.some(now => now.activeCooling === true), extra: extra.runs };
  }

  /** ✅ p. 369 and Tableau 61: the mean temperature of the rooms at the end of the hour before, by the air that each gave in it. */
  const roomsBefore = (indoors: readonly number[]) => meanOf(indoors, steered?.drawn.map(sumOf) ?? indoors.map(() => 0));
  const mayEvaporate = ({ coolingSeason, extra }: ReturnType<typeof hourOfUnit>, roomsC: number) => machine.evaporativeCooling !== 'NONE' && coolingSeason && !extra &&
    roomsC > Math.max(machine.evaporativeCooling.roomsAboveC, LOWEST_BASE_TEMPERATURE_C);

  /** ✅ Eqs. 425 to 428, 448 to 450 and 464 to 467: a unit whose flow follows the need of the rooms, before it heats or cools (AMB-595). */
  function variableFlows(groups: readonly GroupOnUnit[], unitNow: ReturnType<typeof hourOfUnit>, indoors: readonly number[]): UnitFlows {
    const { evaporativeCooling } = machine, { occupied, inUse } = unitNow, roomsC = roomsBefore(indoors);
    const evaporates = mayEvaporate(unitNow, roomsC), roomsBeforeC = steered?.roomsC ?? roomsC;
    const sideNow = (side: 'supply' | 'extract', before: readonly (readonly number[])[] | undefined, densitiesIn: (i: number, flow: SideFlow) => readonly number[]) => {
      const least = groups.map(group => occupied ? group[side].freshInUse() : group[side].flow(false, false)), full = groups.map(group => group[side].flow(true, false)), { [side]: fan } = machine.fans;
      const total = (flows: readonly SideFlow[]) => sumOf(flows.map(flow => flow.fan));
      if (!evaporates || !inUse || evaporativeCooling === 'NONE') return { flows: least, powerW: inUse ? fan.freshInUseW! : fan.whenEmptyW };
      const flows = least.map((flow, i) => together(flow.sets.map(({ fan: fewest }, k) => {
        const most = full[i].sets[k]!, at = steeredFlow({ least: fewest, full: most.fan, before: (before?.[i]?.[k] ?? 0) * 3600 / densitiesIn(i, flow)[k]!, roomsC, roomsBeforeC, baseC: Math.max(evaporativeCooling.roomsAboveC, LOWEST_BASE_TEMPERATURE_C), by: evaporativeCooling.flow! });
        return { ...most, fan: at, group: Math.max(0, at - (most.fan - most.group)) };
      })));
      return { flows, powerW: steeredPower(fan.freshInUseW!, fan.inUseW, total(flows), total(least), total(full)) };
    };
    const supply = sideNow('supply', steered?.blown, (i, flow) => densitiesOf(groups[i], flow)), extract = sideNow('extract', steered?.drawn, (i, flow) => flow.sets.map(() => densityOf(indoors[i])));
    return { blown: supply.flows, drawn: extract.flows, supplyW: supply.powerW, extractW: extract.powerW, evaporates };
  }

  /** What each group gets and gives, with the power of the fans. */
  function flowsOf(groups: readonly GroupOnUnit[], unitNow: ReturnType<typeof hourOfUnit>, indoors: readonly number[]): UnitFlows {
    const { extra } = unitNow, usedBy = (now: OfficeVentilationHour) => unitNow.recirculates ? unitNow.inUse : now.inUse;
    if (machine.recirculation?.follows === 'FLOW' && !extra) return variableFlows(groups, unitNow, indoors);
    return { blown: groups.map(({ supply, now }) => supply.flow(usedBy(now), extra)), drawn: groups.map(({ extract, now }) => extract.flow(usedBy(now), extra)),
      supplyW: fanPower(machine.fans.supply, unitNow.inUse, extra), extractW: fanPower(machine.fans.extract, unitNow.inUse, extra) };
  }

  /** ✅ Eq. 433: the least fresh air, kg/s, by set of ducts. */
  const leastFreshOf = (groups: readonly GroupOnUnit[], blownBySet: readonly (readonly number[])[], occupied: boolean) => sumOf(blownBySet.map((flows, i) => { const least = groups[i].supply.leastFresh(occupied); return sumOf(flows.map((flow, k) => least[k]! * flow)); }));
  /** The fresh air of the hour in kg/s. All of it is, unless the unit moves more than it must (Eqs. 432, 433 and 440). */
  function freshOf(groups: readonly GroupOnUnit[], unitNow: ReturnType<typeof hourOfUnit>, blownBySet: readonly (readonly number[])[], indoorC: number, evaporates: boolean): number {
    const blown = sumOf(blownBySet.map(sumOf));
    // A unit with a variable flow blows in fresh air alone before it heats or cools, and also while water evaporates.
    if (machine.recirculation === undefined || machine.recirculation.follows === 'FLOW' || !unitNow.inUse || unitNow.extra || evaporates) return blown;
    return freshAirOf(machine.recirculation, { blownKgPerS: blown, leastKgPerS: leastFreshOf(groups, blownBySet, unitNow.occupied), outdoorC: unitNow.outdoor, indoorC, occupied: unitNow.occupied });
  }

  /** The air at the start of a calculation of the hour, and what the fans move. `first` and `second` differ in the temperatures, the flows and the powers alone (p. 388). */
  interface ThroughUnit { readonly unitNow: ReturnType<typeof hourOfUnit>; readonly flows: UnitFlows; readonly blownKgPerS: readonly number[]; /** From each set of ducts of each group. */ readonly drawnBySet: readonly (readonly number[])[]; readonly freshTotal: number;
    readonly roomsC: readonly number[]; readonly humidities: readonly number[]; readonly arounds: readonly number[]; readonly evaporates: boolean; readonly past: boolean }

  /** From the rooms and from outdoors to behind the supply fan. */
  function throughUnit({ unitNow, flows: { drawn, supplyW, extractW }, blownKgPerS, drawnBySet, freshTotal, roomsC, humidities, arounds, evaporates, past }: ThroughUnit) {
    const { outdoor, extra } = unitNow, drawnKgPerS = drawnBySet.map(sumOf), indoor = meanOf(roomsC, drawnKgPerS), blownTotal = sumOf(blownKgPerS), drawnTotal = sumOf(drawnKgPerS);
    const returned = blownTotal - freshTotal, thrownOut = Math.max(0, drawnTotal - returned); // Eqs. 454 and 455
    // Without stale air there is nothing to exchange heat with. AMB-386.
    let stale = indoor, pumpW = 0, room = { staleC: indoor, humidity: meanOf(humidities, drawnKgPerS) };
    if (drawnTotal > 0) {
      room = staleAirOf(drawn.flatMap(({ sets }, i) => sets.map((set, k) => ({ ...set, kgPerS: drawnBySet[i]![k]!, indoorC: roomsC[i], aroundC: arounds[i], humidity: humidities[i] }))), extractW, Math.max(drawnTotal, returned));
      const behind = evaporates ? coolByEvaporation(room.staleC, room.humidity, evaporation) : { temperatureC: room.staleC, humidityKgPerKg: room.humidity };
      stale = behind.temperatureC;
      pumpW = pumpOfHumidifierW(drawnTotal * Math.max(0, behind.humidityKgPerKg - room.humidity)); // Eqs. 486, 566 and 567
    }
    // Nor without fresh air. The density behind the exchanger counts in the next hour (Eq. 564). AMB-386.
    const used = inFrost(past || Math.min(thrownOut, freshTotal) === 0 ? 0 : efficiency, outdoor, stale, unitNow);
    const fresh = behindFrostCoil(machine.frostProtection, outdoor, unitNow.heatingSeason && !extra, stale, used);
    let frost = 0, humidity = unitNow.outdoorHumidity, supplied = fresh + used * (stale - fresh); // Eq. 512
    if (blownTotal > 0) {
      frost = CP * freshTotal * (fresh - outdoor); // Eqs. 508 and 511
      ({ supplied, humidity } = mixedWith(room, returned, freshTotal, supplied, humidity));
      supplied += FAN_HEAT_FRACTION * supplyW / (CP * blownTotal); // Eq. 519
    }
    return { stale, used, pumpW, frost, humidity, supplied };
  }
  const aroundDucts = (roomsC: readonly number[], outdoor: number) => roomsC.map(indoor => (1 - machine.ductAmbientReductionFactor) * indoor + machine.ductAmbientReductionFactor * outdoor); // Eq. 471

  /** The hour of the whole unit, and what this group gets of it. */
  function advance({ groups, own }: GroupsOnUnit) {
    const unitNow = hourOfUnit(groups.map(({ now }) => now)), { outdoor, extra } = unitNow;
    const indoors = groups.map(({ now }) => now.previousAir.temperature as number), arounds = aroundDucts(indoors, outdoor);
    const flows = flowsOf(groups, unitNow, indoors), { blown, drawn, supplyW, extractW } = flows;
    const drawnBySet = drawn.map(({ sets }, i) => sets.map(({ fan }) => densityOf(indoors[i]) * fan / 3600)), drawnKgPerS = drawnBySet.map(sumOf); // Eqs. 443, 444 and 452
    const indoor = meanOf(indoors, drawnKgPerS);
    // ✅ p. 363, AMB-486: a unit that blows air of the rooms in again takes the temperatures and the air of the hour before.
    const evaporates = flows.evaporates ?? mayEvaporate(unitNow, machine.recirculation === undefined ? indoor : roomsBefore(indoors));
    // Eqs. 492–496 and 776: extra ventilation goes past the exchanger, with or without a bypass (AMB-654). Evaporation keeps it shut.
    const past = (extra && !staysOn) || (!evaporates && bypassOpen(outdoor, indoor, unitNow.heatingSeason));
    const before = blown.map((flow, i) => densitiesOf(groups[i], flow)), blownBySet = blown.map(({ sets }, i) => sets.map(({ fan }, k) => before[i]![k]! * fan / 3600)), blownKgPerS = blownBySet.map(sumOf), blownTotal = sumOf(blownKgPerS); // Eqs. 420 and 421
    steered = { blown: blownBySet, drawn: drawnBySet, roomsC: roomsBefore(indoors) };
    const freshTotal = freshOf(groups, unitNow, blownBySet, indoor, evaporates);
    const { stale, used, pumpW, frost, humidity: mixedHumidity, supplied: behindFanC } = throughUnit({ unitNow, flows, blownKgPerS, drawnBySet, freshTotal, roomsC: indoors, humidities: groups.map(({ now }) => now.previousAir.humidityRatio as number), arounds, evaporates, past });
    // The coils do as in any hour when no air flows: they use nothing, and the air at them has their temperature. AMB-386.
    const warmedC = behindWarmCoil(machine.preheating, outdoor, unitNow.heatingSeason, extra, behindFanC), preheating = CP * blownTotal * (warmedC - behindFanC); // Eqs. 523 and 525
    const wet = moistened(machine.humidifier, { temperatureC: warmedC, humidity: mixedHumidity, kgPerS: blownTotal, on: unitNow.heatingSeason && !extra });
    const cooled = precoolingOf(machine.precooling, { outdoorC: outdoor, on: unitNow.activeCooling && !extra, suppliedC: wet.temperatureC, humidity: wet.humidity, kgPerS: blownTotal });
    const { humidity } = cooled, supplies = blown.map((flow, i) => behindDucts(flow, blownBySet[i]!, cooled.suppliedC, arounds[i])), { outletsC, meanC: supplied } = supplies[own]!;
    supplyDensities = outletsC.map(densityOf); // Eq. 564
    const exchangerW = past || machine.exchanger === 'NONE' ? 0 : machine.exchanger.electricalPowerW; // ✅ Eqs. 496 and 497, p. 378, also without air (AMB-608).
    const highest = groups.map(({ supply }) => supply.highest), share = shareOf(blownKgPerS, drawnKgPerS, highest, own);
    const ofCoils = shareOf(blown.map(({ group }) => group), [], highest, own); // Eqs. 946 and 948: by the volume that enters the rooms, and not by its mass.
    return { blown: volumeOf(blown[own]!), drawn: volumeOf(drawn[own]!), supplied, stale, efficiency: used, bypassOpen: past, extraVentilation: extra, evaporates, ...heatOfCoils(ofCoils * preheating, ofCoils * frost, ofCoils * wet.steamW), precoolingW: ofCoils * cooled.coldW, humidity, moistened: wet.humidity !== mixedHumidity, freshShare: blownTotal > 0 ? freshTotal / blownTotal : 1,
      electricityW: share * (supplyW + extractW + exchangerW + pumpW + wet.pumpW), // Eq. 570
      /** What the second calculation of the hour needs of the first, for a unit that can have one. */
      ...(machine.recirculation?.coils && { first: { groups, own, unitNow, blown, before, supplies, humidity, evaporates, electricityW: supplyW + extractW + pumpW, exchangerW } }) };
  }

  /** W of the coil behind the fan, of that against frost and of the steam, and their sum by what warms them: water, or electricity in the coil. */
  function heatOfCoils(preheatingW: number, frostW: number, steamW = 0) {
    const coils = [{ coil: machine.preheating, heatW: preheatingW }, { coil: machine.frostProtection, heatW: frostW }, { coil: sourceOfSteam(machine), heatW: steamW }], sum = (electric: boolean) => sumOf(coils.filter(({ coil }) => isElectric(coil) === electric).map(({ heatW }) => heatW));
    return { preheatingW, frostW, steamW, onWaterW: sum(false), electricCoilsW: sum(true) };
  }
  type FirstOfHour = NonNullable<ReturnType<typeof advance>['first']>;
  /** p. 358 and the conditions on pp. 387, 390 and 391: what the unit does for its rooms in the hour. Each by itself (AMB-658). */
  function dutiesOf({ unitNow }: FirstOfHour, needs: readonly NeedOfRooms[], owed: { readonly heat: boolean; readonly cold: boolean }): readonly Duty[] {
    const { heating, cooling } = roomCoilsOf(machine), duties: Duty[] = [];
    if (unitNow.extra) return duties;
    const heatWh = sumOf(needs.map(need => need.heatWh)), coldWh = sumOf(needs.map(need => need.coldWh));
    if (heating && unitNow.heatingSeason && (heatWh > 0 || owed.heat)) duties.push({ does: 'HEATING', needWh: heatWh, owed: owed.heat, nominalC: heating.supplyC });
    if (cooling && unitNow.activeCooling && (coldWh > 0 || owed.cold)) duties.push({ does: 'COOLING', needWh: -coldWh, owed: owed.cold, nominalC: cooling.supplyC, coilWaterC: cooling.coilWaterC });
    return duties;
  }

  /** ✅ Eqs. 571 to 581 and pp. 388 and 389: the unit at its full flow, up to the coil for the rooms, with the means of this hour in the rooms. The bypass follows the hour before, as its paragraph has no other temperature. */
  function atFullFlow({ groups, unitNow, blown, before, supplies, humidity, evaporates }: FirstOfHour, recirculation: OfficeRecirculation, needs: readonly NeedOfRooms[]) {
    const roomsC = needs.map(need => need.meanC), arounds = aroundDucts(roomsC, unitNow.outdoor);
    const flows = { blown: groups.map(({ supply }) => supply.flow(true, false)), drawn: groups.map(({ extract }) => extract.flow(true, false)), supplyW: machine.fans.supply.inUseW, extractW: machine.fans.extract.inUseW };
    const blownBySet = flows.blown.map(({ sets }, i) => sets.map(({ fan }, k) => densityOf(supplies[i]!.outletsC[k]!) * fan / 3600)), blownKgPerS = blownBySet.map(sumOf), blownTotal = sumOf(blownKgPerS); // Eq. 573
    const drawnBySet = flows.drawn.map(({ sets }, i) => sets.map(({ fan }) => densityOf(roomsC[i]) * fan / 3600)), drawnKgPerS = drawnBySet.map(sumOf); // Eq. 577
    if (blownTotal === 0) throw new Error('Office ventilation: a unit that heats or cools the rooms needs a flowInUse of its outlets.');
    const past = !evaporates && bypassOpen(unitNow.outdoor, meanOf(groups.map(({ now }) => now.previousAir.temperature as number), drawnKgPerS), unitNow.heatingSeason);
    const freshTotal = evaporates ? blownTotal : freshAirOf(recirculation, { blownKgPerS: blownTotal, leastKgPerS: leastFreshOf(groups, blownBySet, unitNow.occupied), outdoorC: unitNow.outdoor, indoorC: meanOf(roomsC, drawnKgPerS), occupied: unitNow.occupied });
    // Eqs. 577 and 578: the ducts leak in air with the density of the end of the hour before, and the fan moves air with that of this hour.
    const drawn = flows.drawn.map(({ sets }, i) => together(sets.map(({ fan, group, conductance }, k) => ({ conductance, fan: drawnBySet[i]![k]!, group: Math.max(0, drawnBySet[i]![k]! - densityOf(groups[i].now.previousAir.temperature as number) * (fan - group) / 3600) }))));
    const again = throughUnit({ unitNow, flows: { ...flows, drawn }, blownKgPerS, drawnBySet, freshTotal, roomsC, humidities: needs.map(need => need.meanHumidity), arounds, evaporates, past });
    const rooms = flows.blown.map(({ sets }, i) => sets.map(({ fan, group, conductance }, k): RoomsOfUnit => ({ meanC: roomsC[i], first: { kgPerS: before[i]![k]! * blown[i]!.sets[k]!.group / 3600, suppliedC: supplies[i]!.outletsC[k]!, humidity }, throughFanKgPerS: blownBySet[i]![k]!,
      intoRoomsKgPerS: Math.max(0, blownBySet[i]![k]! - before[i]![k]! * (fan - group) / 3600), conductance, aroundC: arounds[i] }))); // Eqs. 429 and 574
    return { rooms, blownKgPerS, drawnKgPerS, air: { temperatureC: again.supplied, humidity: again.humidity }, frostW: again.frost, electricityW: flows.supplyW + flows.extractW + again.pumpW };
  }

  /**
   * ✅ §6.3.3.5, pp. 387 to 395: the same hour again, now that the need and the temperatures of the rooms are known. The unit moves its full flow for a part of the hour and heats or cools the
   * air for the rooms. Undefined when it does neither. `needs` has the groups in the order of the first calculation (AMB-658).
   */
  function work(first: FirstOfHour, needs: readonly NeedOfRooms[], owed: { readonly heat: boolean; readonly cold: boolean }) {
    const { recirculation } = machine, { groups, own } = first, duties = dutiesOf(first, needs, owed);
    if (recirculation?.follows === undefined || duties.length === 0) return undefined;
    const { follows } = recirculation, { rooms, air, blownKgPerS, drawnKgPerS, frostW, electricityW } = atFullFlow(first, recirculation, needs), throughFanKgPerS = sumOf(blownKgPerS);
    const done = duties.map(duty => {
      const worked = workOfUnit({ ...duty, follows, rooms: rooms.flat(), air });
      return { does: duty.does, ...worked, ...coilOfUnit({ ...duty, air, throughFanKgPerS }, worked) };
    });
    // One air stream cannot be warm and cold at once, so heat and cold together have the hour at most.
    const timeShare = Math.min(1, sumOf(done.map(one => one.timeShare))), share = shareOf(blownKgPerS, drawnKgPerS, groups.map(({ supply }) => supply.highest), own);
    return { timeShare, warm: done.find(({ does }) => does === 'HEATING'), cold: done.find(({ does }) => does === 'COOLING'), heatW: share * sumOf(done.map(one => one.heatWh)), coldW: share * sumOf(done.map(one => one.coldWh)), frost: heatOfCoils(0, share * frostW),
      /** Into the rooms of this group while the unit works. */
      intoRoomsKgPerS: sumOf(rooms[own]!.map(set => set.intoRoomsKgPerS)), humidity: meanOf(done.map(one => one.humidity), done.map(one => one.timeShare)), // Eq. 613
      electricityW: share * (timeShare * electricityW + (1 - timeShare) * first.electricityW + first.exchangerW) }; // Eqs. 614 to 618
  }

  return { name: machine.sharedAs, advance, work, onUnit: (now: OfficeVentilationHour): GroupOnUnit => ({ supply: ownSupply, extract: ownExtract, now, supplyDensities }) };
}
type UnitHour = ReturnType<ReturnType<typeof prepareUnit>['advance']>;
/** What a unit that follows the need must know of the rooms of a group after their heat balance: Wh of 0 or more that they need from it, and the mean temperature and water of their air in the hour. */
export interface NeedOfRooms { readonly heatWh: number; readonly coldWh: number; readonly meanC: number; readonly meanHumidity: number }
type Mechanical = { readonly kind: 'extraction-only'; readonly extractFlow: CubicMetersPerHour } |
  { readonly kind: 'explicit'; readonly supplyFlow: CubicMetersPerHour; readonly supplyAir: HumidityAwareAirState<'supply'>; readonly extractFlow: CubicMetersPerHour };

type BlownInto = Pick<OfficeVentilationHour, 'externalAir' | 'takesUnitMass'>;
/** Whether the water in the blown air is no longer that of the outdoor air. */
const hasOwnWater = ({ precoolingW, moistened: wet, freshShare }: UnitHour) => precoolingW > 0 || wet || freshShare < 1;
const airOfUnit = (unit: UnitHour, { externalAir, takesUnitMass }: BlownInto) => blownByUnit(hasOwnWater(unit)
  ? createSupplyAirState(celsius(unit.supplied), kilogramsPerKilogram(unit.humidity), densityRuleOf(externalAir)) : createSupplyAirStateFromExternal(celsius(unit.supplied), externalAir), takesUnitMass);

/**
 * ✅ Eqs. 156 and 159, p. 155: what the air balance of the rooms loses to the unit, m³/h of their air. A unit with a variable flow draws out the mass that it blows in,
 * whatever its outlets draw for its own fan and exchanger (Eq. 451). AMB-595.
 */
const drawnFromRooms = (unit: UnitHour, { recirculation }: OfficeBalancedUnit, { previousAir, ...into }: OfficeVentilationHour) => recirculation?.follows !== 'FLOW' ? unit.drawn.group
  : unit.blown.group === 0 ? 0 : unit.blown.group * airOfUnit(unit, into).density / previousAir.density;

/**
 * ✅ Eqs. 157, 167, 173 and 174, pp. 155 to 160: each unit brings its own mass of air, with its own temperature and water, and the group takes their sums. One flow of
 * air with the same mass, heat and water stands for all of them. AMB-573.
 */
function suppliedBy(units: readonly UnitHour[], into: BlownInto) {
  const { externalAir } = into;
  const flows = units.filter(({ blown }) => blown.group > 0).map(unit => ({ volume: unit.blown.group, air: airOfUnit(unit, into), ownWater: hasOwnWater(unit) }));
  const [first] = flows;
  if (first === undefined) return undefined;
  if (flows.length === 1) return { supplyFlow: cubicMetersPerHour(first.volume), supplyAir: first.air };
  const masses = flows.map(({ volume, air }) => volume * air.density), mass = sumOf(masses);
  const heats = flows.map(({ air }, i) => masses[i] * (CP + VENTILATION_CONSTANTS.WATER_VAPOR_SPECIFIC_HEAT * air.humidityRatio));
  const mixedC = celsius(meanOf(flows.map(({ air }) => air.temperature as number), heats));
  const supplyAir = flows.some(({ ownWater }) => ownWater) ? createSupplyAirState(mixedC, kilogramsPerKilogram(meanOf(flows.map(({ air }) => air.humidityRatio as number), masses)), densityRuleOf(externalAir)) : createSupplyAirStateFromExternal(mixedC, externalAir);
  return { supplyFlow: cubicMetersPerHour(mass / supplyAir.density), supplyAir };
}

/** The balanced units of a group, the first one first. */
export const unitsOf = ({ unit, otherUnits = [] }: Pick<OfficeVentilation, 'unit' | 'otherUnits'>): readonly OfficeBalancedUnit[] => unit === 'NONE' ? [] : [unit, ...otherUnits];

/**
 * ✅ What the coils of the units that warm the fresh air ask for in an hour, Wh, the part of this group: those on water, or those with electricity in the coil. It counts in the need that decides on its heating season, with that of
 * the rooms: Eqs. 999, 1002 and 2499 (pp. 669 and 1389) add all networks between groups, and p. 656 has those to a ventilation unit among them. AMB-412.
 */
export const warmthOfCoils = ({ units }: Pick<OfficeVentilationResult, 'units'>, by: 'onWaterW' | 'electricCoilsW'): number => units.reduce((sum, { [by]: heatW }) => sum + heatW, 0);

/** The coils of this unit that heat or cool the rooms, if any (AMB-658). */
export const roomCoilsOf = ({ recirculation }: OfficeBalancedUnit): OfficeRoomCoils => recirculation?.coils ?? {};
/** What gives the heat of the steam, which is no coil but asks for heat as one does (p. 615). */
const sourceOfSteam = ({ humidifier }: OfficeBalancedUnit) => humidifier?.by === 'STEAM' ? humidifier : undefined;
/** Whether water gives heat in this unit: to fresh air, against frost, for steam or for the rooms. */
export const isWarmed = (unit: OfficeBalancedUnit) => [unit.preheating, unit.frostProtection, sourceOfSteam(unit)].some(coil => coil !== undefined && !isElectric(coil)) || roomCoilsOf(unit).heating !== undefined;
/** Whether water warms or cools the air in this unit. */
export const hasCoil = (unit: OfficeBalancedUnit) => isWarmed(unit) || (unit.precooling ?? roomCoilsOf(unit).cooling) !== undefined;

/** The ventilation of one group through the year: `advance` takes the hours in order. */
export function prepareOfficeVentilation(declaration: OfficeVentilation, rules: UnitRules = {}) {
  if (!declaration || !Array.isArray(declaration.extractOnly)) throw new Error('Office ventilation needs unit, extractOnly and airingByHand.');
  const { airingByHand, otherUnits = [], airInlets } = declaration;
  if (airInlets !== undefined) validateExteriorAirInlets({ ...airInlets, usage: 'WITHOUT_HOMES', groupId: 'group', zoneHeight: meters(1) });
  const extractions = declaration.extractOnly.map(system => {
    requireFan(system.fan, `extraction '${system.id}'`);
    return { ...prepareSide(system, `extraction '${system.id}'`), fan: system.fan };
  });
  if (!Array.isArray(otherUnits) || (declaration.unit === 'NONE' && otherUnits.length > 0)) throw new Error('Office ventilation: otherUnits is a list of balanced units beside the first one, which is unit.');
  const balanced = unitsOf(declaration), units = balanced.map(machine => prepareUnit(machine, rules)), names = units.flatMap(({ name }) => name ?? []);
  if (new Set(names).size < names.length) throw new Error('Office ventilation: two units of one group have the same name in sharedAs. Put the outlets of one unit together.');
  if (airingByHand !== 'NONE') {
    requireAmount(airingByHand?.flowInUse, 'airingByHand.flowInUse'); requireAmount(airingByHand.flowWhenEmpty, 'airingByHand.flowWhenEmpty');
  }
  let lastHour = 0;
  return {
    /** What the other groups of each shared unit need to know before the hour. */
    /** The units with a coil by their place among all balanced units, and whether water warms their air. */
    withCoils: unitsOf(declaration).flatMap((unit, place) => hasCoil(unit) ? [{ place, isWarmed: isWarmed(unit) }] : []),
    onUnits: (now: OfficeVentilationHour) => units.flatMap(({ name, onUnit }) => name === undefined ? [] : [{ name, group: onUnit(now) }]),
    /** `shared` has all groups of each unit with `sharedAs`, by that name. */
    advance(now: OfficeVentilationHour, shared?: ReadonlyMap<string, GroupsOnUnit>) {
      if (now.hour !== lastHour + 1) throw new Error(`Office ventilation takes the hours in order: expected ${lastHour + 1}, received ${now.hour}.`);
      lastHour = now.hour;
      const machines = units.map(({ name, onUnit, advance }) => {
        const together = name === undefined ? { groups: [onUnit(now)], own: 0 } : shared?.get(name);
        if (together === undefined) throw new Error('Office ventilation: a unit with sharedAs needs all of its groups in the same hour.');
        return advance(together);
      });
      const others = extractions.map(system => ({ flow: system.flow(now.inUse, false).group, fanW: fanPower(system.fan, now.inUse, false) }));
      const extractFlow = cubicMetersPerHour(others.reduce((sum, { flow }) => sum + flow, sumOf(machines.map((unit, i) => drawnFromRooms(unit, balanced[i]!, now)))));
      const supply = suppliedBy(machines, now), mechanical: Mechanical = supply === undefined ? { kind: 'extraction-only', extractFlow } : { kind: 'explicit', extractFlow, ...supply };
      return { mechanical, /** The first balanced unit, and all of them. */ unit: machines.at(0), units: machines,
        /** Eqs. 162 and 413: outdoor air through windows that people open for fresh air, kg/s. */
        airingKgPerS: airingByHand === 'NONE' ? 0 : now.externalAir.density * AIRING_FACTOR * (now.inUse ? airingByHand.flowInUse : airingByHand.flowWhenEmpty) / 3600,
        fansW: others.reduce((sum, { fanW }) => sum + fanW, sumOf(machines.map(({ electricityW }) => electricityW))) };
    },
    /** The hour again after the balance of the rooms, for a unit of this group alone that heats or cools them (§6.3.3.5). `given` is what `advance` gave. Undefined when none does. */
    work(given: { readonly units: readonly UnitHour[]; readonly fansW: number }, now: OfficeVentilationHour, need: NeedOfRooms, owed: { readonly heat: boolean; readonly cold: boolean }) {
      const i = balanced.findIndex(unit => unit.recirculation?.coils !== undefined), unit = given.units[i], done = unit?.first && units[i]!.work(unit.first, [need], owed);
      if (unit === undefined || done === undefined) return undefined;
      const { timeShare, humidity, intoRoomsKgPerS } = done, firstKgPerS = unit.blown.group * airOfUnit(unit, now).density / 3600;
      return { ...done, fansW: given.fansW - unit.electricityW + done.electricityW,
        /** What the balance of water gets beside the air of the first calculation, in kg/s of air and of water, as mean over the hour. */
        moreAirKgPerS: timeShare * (intoRoomsKgPerS - firstKgPerS), moreWaterKgPerS: timeShare * (intoRoomsKgPerS * humidity - firstKgPerS * unit.humidity) };
    },
  };
}
export type OfficeVentilationResult = ReturnType<ReturnType<typeof prepareOfficeVentilation>['advance']>;
