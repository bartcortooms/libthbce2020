/**
 * The installed ventilation of an office group in one hour of Th-D or Th-C: one balanced unit of type 1, systems that only draw air out,
 * extra ventilation against heat, and airing by hand.
 * @source ✅ Annexe III §6.2.3 (pp. 331–341, Eqs. 383–431, Tables 57–60), §6.3 (pp. 360–386), §6.12 (pp. 461–469, Eqs. 758–779), §6.7 (pp. 429–431).
 * Readings: AMB-386 to AMB-389.
 */
import { celsius, cubicMetersPerHour, kilogramsPerKilogram, type CubicMetersPerHour } from '../../utils/units.js';
import { createCtaDryAirState, createSupplyAirState, createSupplyAirStateFromExternal, type HumidityAwareAirState } from './air-state.js';
import { coolByEvaporation, LOWEST_BASE_TEMPERATURE_C, saturatedKgPerKg } from './evaporative-cooling.js';
import { NETWORK_LEAKAGE } from './residential-installed-mouth.js';
import { VENTILATION_CONSTANTS } from './types.js';

export interface OfficeAirTerminal {
  readonly id: string;
  /** m³/h that the terminal is designed for while the offices are in use, and while they are empty. */
  readonly flowInUse: number;
  readonly flowWhenEmpty: number;
  /** ✅ Table 57: how the flow follows the people in hours of use. A number is an assessed Crdbnr. */
  readonly control: 'NONE' | 'PRESENCE' | 'COUNT_OR_CO2' | number;
  /** ✅ Table 58: what the real flow exceeds the design by. A number is an assessed Cdep. */
  readonly excess: 'DEFAULT' | 'SELF_REGULATING' | number;
  /** m³/h of this terminal while extra ventilation runs. */
  readonly extraFlow?: number;
}

export interface OfficeAirSide {
  readonly terminals: readonly OfficeAirTerminal[];
  readonly ducts: {
    /** ✅ Table 59. */
    readonly leakageClass: 'A' | 'B' | 'C' | 'DEFAULT';
    /** Outer area of all ducts of this side in m², or that of Eqs. 424, 425 and Table 60. */
    readonly areaM2: number | 'DEFAULT';
    /** Ratfuitevc: share of the ducts in the heated volume. The default of Table 60 is 0.75. */
    readonly shareInHeatedVolume: number | 'DEFAULT';
    /** m²·K/W of the ducts outside the heated volume. */
    readonly resistanceM2KPerW: number;
  };
}

/** Power of a fan in W in the hours of use, in empty hours, and while extra ventilation runs. */
export interface OfficeFan { readonly inUseW: number; readonly whenEmptyW: number; readonly extraW?: number }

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

export interface OfficeBalancedUnit {
  readonly supply: OfficeAirSide;
  readonly extract: OfficeAirSide;
  /** b of the space with the ducts outside the heated volume, 0 to 1 (Eq. 471). */
  readonly ductAmbientReductionFactor: number;
  readonly fans: { readonly supply: OfficeFan; readonly extract: OfficeFan };
  readonly exchanger: 'NONE' | {
    readonly efficiency: number;
    readonly efficiencyStatus: 'CERTIFIED' | 'JUSTIFIED' | 'DECLARED';
    readonly electricalPowerW: number;
    readonly bypass: 'NONE' | {
      readonly heatingSeason: { readonly outdoorAboveC: number; readonly indoorAboveC: number };
      readonly restOfYear: { readonly outdoorAboveC: number; readonly indoorAboveC: number };
    };
  };
  /** Water that evaporates in the stale air, when the rooms are warmer than this (Type_Humidification_Ete = 2). */
  readonly evaporativeCooling: 'NONE' | { readonly roomsAboveC: number };
  readonly extraVentilation: 'NONE' | OfficeExtraVentilation;
  /** A coil that warms the air behind the exchanger in the heating season, when it is colder outdoors than `outdoorBelowC` (§6.3.3.4.9.1). Omit for none. */
  readonly preheating?: { readonly outdoorBelowC: number; readonly supplyC: number };
  /** A coil that warms the fresh air before the exchanger in the heating season, so that the stale air leaves it no colder than this (Eqs. 506 to 511, Table 62). Omit for none. */
  readonly frostProtection?: { readonly staleAirAboveC: number };
  /**
   * A cold coil behind the supply fan, used in the cooling season when it is warmer outdoors than `outdoorAboveC` (§6.3.3.4.10). `coilWaterC` is the design
   * temperature of its water, `theta_dim_fr`: the surface of the coil is 2 K warmer. It works in Th-C only, and not during extra ventilation. Omit for none.
   */
  readonly precooling?: { readonly outdoorAboveC: number; readonly supplyC: number; readonly coilWaterC: number };
}

export interface OfficeExtraction extends OfficeAirSide { readonly id: string; readonly fan: OfficeFan }

export interface OfficeVentilation {
  readonly unit: 'NONE' | OfficeBalancedUnit;
  readonly extractOnly: readonly OfficeExtraction[];
  /** People open windows for fresh air in rooms without a system. Flows of the rooms in m³/h, before the factor for windows. */
  readonly airingByHand: 'NONE' | { readonly flowInUse: number; readonly flowWhenEmpty: number };
}

/** ✅ Table 57, p. 335. */
const CONTROL_FACTORS = { NONE: 1, PRESENCE: 0.9, COUNT_OR_CO2: 0.8 } as const;
/** ✅ Table 58, p. 338. */
const EXCESS_FACTORS = { DEFAULT: 1.3, SELF_REGULATING: 1.15 } as const;
/** ✅ Table 60, p. 340, uses other than homes: m² of duct for each m³/h, the share in the heated volume, and the pressure in Pa. */
const DEFAULT_DUCT_M2_PER_M3H = 0.05, DEFAULT_SHARE_IN_HEATED_VOLUME = 0.75, DUCT_PRESSURE_PA = 250;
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

interface SideFlow { /** m³/h through the walls of the group, and through the fan with all leaks. */ readonly group: number; readonly fan: number }

function prepareSide(side: OfficeAirSide, name: string) {
  if (!Array.isArray(side?.terminals) || side.terminals.length === 0 || !side.ducts) throw new Error(`Office ventilation: ${name} needs terminals and ducts.`);
  const terminals = side.terminals.map(terminal => ({
    inUse: requireAmount(terminal.flowInUse, `${name} flowInUse`), empty: requireAmount(terminal.flowWhenEmpty, `${name} flowWhenEmpty`),
    extra: requireAmount(terminal.extraFlow ?? 0, `${name} extraFlow`),
    control: factorOf(terminal.control, CONTROL_FACTORS, `${name} control`), excess: factorOf(terminal.excess, EXCESS_FACTORS, `${name} excess`) }));
  const sum = (flow: (terminal: typeof terminals[number]) => number) => terminals.reduce((total, terminal) => total + flow(terminal), 0);
  const { ducts } = side;
  if (!Object.hasOwn(NETWORK_LEAKAGE, ducts.leakageClass)) throw new Error(`Office ventilation: ${name} needs a leakage class A, B, C or DEFAULT.`);
  // Eqs. 424, 425, 760 and 761. An extra flow above the flow in use makes the ducts wider, also those with an area of their own.
  const byFlow = DEFAULT_DUCT_M2_PER_M3H * sum(({ inUse, extra }) => Math.max(inUse, extra));
  const wider = terminals.some(({ inUse, extra }) => extra > inUse);
  const area = ducts.areaM2 === 'DEFAULT' ? byFlow : wider ? Math.max(byFlow, requireAmount(ducts.areaM2, `${name} duct area`)) : requireAmount(ducts.areaM2, `${name} duct area`);
  const share = ducts.shareInHeatedVolume === 'DEFAULT' ? DEFAULT_SHARE_IN_HEATED_VOLUME : requireAmount(ducts.shareInHeatedVolume, `${name} share in the heated volume`, 1);
  const leak = 3600 * NETWORK_LEAKAGE[ducts.leakageClass] * area * DUCT_PRESSURE_PA ** LEAK_EXPONENT;
  const flowOf = (terminalFlow: number, leaks: number): SideFlow => ({ group: terminalFlow + share * leaks, fan: terminalFlow + leaks });
  const usual = (inUse: boolean) => {
    const flow = sum(terminal => terminal.excess * (inUse ? terminal.control * terminal.inUse : terminal.empty));
    return { flow, leaks: flow === 0 ? 0 : leak };
  };
  return {
    /** W/K between the air in the ducts and the space around them, outside the heated volume (Eq. 395). */
    conductance: area * (1 - share) / (requireAmount(ducts.resistanceM2KPerW, `${name} duct resistance`) + DUCT_SURFACE_RESISTANCE),
    hasExtra: terminals.some(({ extra }) => extra > 0),
    flow(inUse: boolean, extra: boolean): SideFlow {
      const now = usual(inUse);
      // The extra flow takes the place of the usual one, without Crdbnr and Cdep. The leaks stay those of the usual flow (p. 468).
      return flowOf(extra ? sum(terminal => terminal.extra) : now.flow, now.leaks);
    },
  };
}

const fanPower = (fan: OfficeFan, inUse: boolean, extra: boolean): number => extra ? fan.extraW ?? 0 : inUse ? fan.inUseW : fan.whenEmptyW;
function requireFan(fan: OfficeFan, name: string) {
  requireAmount(fan?.inUseW, `${name} fan inUseW`); requireAmount(fan.whenEmptyW, `${name} fan whenEmptyW`); requireAmount(fan.extraW ?? 0, `${name} fan extraW`);
}

/** ✅ Eqs. 396–398: what a declared efficiency counts for. */
function usefulEfficiency(exchanger: OfficeBalancedUnit['exchanger']): number {
  if (exchanger === 'NONE') return 0;
  const efficiency = requireAmount(exchanger.efficiency, 'exchanger efficiency', 1);
  requireAmount(exchanger.electricalPowerW, 'exchanger power');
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
  /** Aut_fr,pro of the group: for a unit without cooled groups it is the season of its passive cooling (Eq. 411). */
  readonly coolingSeason: boolean;
  /** Whether machines may cool. False or absent in Th-D (p. 1396). */
  readonly activeCooling?: boolean;
}

function requireCoils({ exchanger, preheating, frostProtection, precooling }: OfficeBalancedUnit) {
  if (preheating !== undefined && ![preheating?.outdoorBelowC, preheating?.supplyC].every(Number.isFinite)) throw new Error('Office ventilation: preheating needs outdoorBelowC and supplyC.');
  if (frostProtection !== undefined && (exchanger === 'NONE' || !Number.isFinite(frostProtection?.staleAirAboveC))) throw new Error('Office ventilation: frostProtection needs an exchanger and staleAirAboveC.');
  if (precooling !== undefined && ![precooling?.outdoorAboveC, precooling?.supplyC, precooling?.coilWaterC].every(Number.isFinite)) throw new Error('Office ventilation: precooling needs outdoorAboveC, supplyC and coilWaterC.');
  if (precooling !== undefined && precooling.supplyC < precooling.coilWaterC + COIL_ABOVE_WATER_K) throw new Error('Office ventilation: a coil cannot cool the air below its own temperature, which is 2 K above precooling.coilWaterC (Eq. 539).');
}

/** ✅ Eqs. 762–774 and AMB-387: whether extra ventilation runs in this hour. The call of the rooms is remembered while the clock or the air outdoors keep it off. */
/** @internal */
export function extraVentilationRuns(extra: OfficeExtraVentilation, now: OfficeVentilationHour, calledBefore: boolean) {
  const wholeYear = extra.when === 'NIGHTS' || extra.when === 'ALWAYS';
  const settings = wholeYear && !now.coolingSeason ? extra.restOfYear : extra.summer;
  const { startHour: from, endHour: to } = settings, hour = now.legalHour;
  const onTime = extra.when === 'SUMMER' || extra.when === 'ALWAYS' || (to >= from ? hour >= from && hour <= to : hour >= from || hour <= to);
  const rooms = now.previousOperativeC, outdoor = now.externalAir.temperature;
  const useful = outdoor >= settings.outdoorAboveC && outdoor <= rooms - settings.smallestDifferenceK;
  const called = rooms >= settings.stopsBelowC && (rooms >= settings.startsAboveC || calledBefore);
  return { called, runs: (wholeYear || now.coolingSeason) && onTime && useful && called };
}

/** ✅ Eqs. 522 to 525 and 778: what the coil gives to the air that comes from the supply fan, W. It is off in mild weather, outside the heating season and during extra ventilation. */
export function preheatingOf(preheating: OfficeBalancedUnit['preheating'], outdoorC: number, heatingSeason: boolean, extraVentilation: boolean, suppliedC: number, kgPerS: number): number {
  if (preheating === undefined || !heatingSeason || extraVentilation || outdoorC >= preheating.outdoorBelowC) return 0;
  return CP * kgPerS * Math.max(0, preheating.supplyC - suppliedC);
}

/** ✅ Eqs. 506, 507 and 510: the temperature of the fresh air where it enters the exchanger. Colder air would cool the stale air below its limit. */
export function behindFrostCoil(protection: OfficeBalancedUnit['frostProtection'], outdoorC: number, heatingSeason: boolean, staleC: number, efficiency: number): number {
  if (protection === undefined || !heatingSeason || efficiency <= 0) return outdoorC;
  return Math.max(outdoorC, staleC + (protection.staleAirAboveC - staleC) / efficiency);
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

/** The ventilation of one group through the year: `advance` takes the hours in order. */
export function prepareOfficeVentilation(declaration: OfficeVentilation) {
  if (!declaration || !Array.isArray(declaration.extractOnly)) throw new Error('Office ventilation needs unit, extractOnly and airingByHand.');
  const { unit, airingByHand } = declaration;
  const extractions = declaration.extractOnly.map(system => {
    requireFan(system.fan, `extraction '${system.id}'`);
    return { ...prepareSide(system, `extraction '${system.id}'`), fan: system.fan };
  });
  const prepared = unit === 'NONE' ? undefined : (() => {
    const supply = prepareSide(unit.supply, 'supply'), extract = prepareSide(unit.extract, 'extract');
    requireFan(unit.fans?.supply, 'supply'); requireFan(unit.fans.extract, 'extract');
    requireAmount(unit.ductAmbientReductionFactor, 'ductAmbientReductionFactor', 1);
    if (unit.evaporativeCooling !== 'NONE' && !Number.isFinite(unit.evaporativeCooling?.roomsAboveC)) throw new Error('Office ventilation: evaporativeCooling needs roomsAboveC.');
    requireCoils(unit);
    if (unit.extraVentilation === 'NONE') {
      if (supply.hasExtra || extract.hasExtra) throw new Error('Office ventilation: extraFlow needs extraVentilation.');
    } else {
      if (!['SUMMER_NIGHTS', 'NIGHTS', 'SUMMER', 'ALWAYS'].includes(unit.extraVentilation.when)) throw new Error('Office ventilation: unknown extraVentilation.when.');
      requireSettings(unit.extraVentilation.summer, 'summer'); requireSettings(unit.extraVentilation.restOfYear, 'restOfYear');
    }
    return { unit, supply, extract, efficiency: usefulEfficiency(unit.exchanger) };
  })();
  if (airingByHand !== 'NONE') {
    requireAmount(airingByHand?.flowInUse, 'airingByHand.flowInUse'); requireAmount(airingByHand.flowWhenEmpty, 'airingByHand.flowWhenEmpty');
  }
  /** Density of the supplied air in the previous hour (Eq. 564), kg/m³ of dry air at 20 °C. The year starts at 1.2. */
  let supplyDensity = 1.2;
  let called = false, lastHour = 0;

  const bypassOpen = (now: OfficeVentilationHour): boolean => {
    if (prepared === undefined || prepared.unit.exchanger === 'NONE' || prepared.unit.exchanger.bypass === 'NONE') return false;
    const { outdoorAboveC, indoorAboveC } = now.heatingSeason ? prepared.unit.exchanger.bypass.heatingSeason : prepared.unit.exchanger.bypass.restOfYear;
    const outdoor = now.externalAir.temperature, indoor = now.previousAir.temperature;
    return outdoor < indoor && outdoor > outdoorAboveC && indoor > indoorAboveC;
  };

  function unitHour({ unit: machine, supply, extract, efficiency }: NonNullable<typeof prepared>, now: OfficeVentilationHour) {
    const outdoor: number = now.externalAir.temperature, indoor: number = now.previousAir.temperature;
    const extra = machine.extraVentilation === 'NONE' ? { called: false, runs: false } : extraVentilationRuns(machine.extraVentilation, now, called);
    called = extra.called;
    const blown = supply.flow(now.inUse, extra.runs), drawn = extract.flow(now.inUse, extra.runs);
    const evaporates = machine.evaporativeCooling !== 'NONE' && now.coolingSeason && !extra.runs &&
      indoor > Math.max(machine.evaporativeCooling.roomsAboveC, LOWEST_BASE_TEMPERATURE_C);
    // Eqs. 492–496 and 776: extra ventilation goes past the exchanger, with or without a bypass. Evaporation keeps it shut.
    const past = extra.runs || (!evaporates && bypassOpen(now));
    const around = (1 - machine.ductAmbientReductionFactor) * indoor + machine.ductAmbientReductionFactor * outdoor; // Eq. 471
    const supplyW = fanPower(machine.fans.supply, now.inUse, extra.runs), extractW = fanPower(machine.fans.extract, now.inUse, extra.runs);
    // Without stale air there is nothing to exchange heat with. AMB-386.
    let stale = indoor;
    if (drawn.fan > 0) {
      const kgPerS = createCtaDryAirState(celsius(indoor)).density * drawn.fan / 3600; // Eq. 443
      const mixed = (drawn.group * indoor + (drawn.fan - drawn.group) * around) / drawn.fan; // Eq. 470
      stale = around + (mixed - around) * Math.exp(-extract.conductance / (CP * kgPerS)) + FAN_HEAT_FRACTION * extractW / (CP * kgPerS); // Eqs. 469, 474
      if (evaporates) stale = coolByEvaporation(stale, now.previousAir.humidityRatio).temperatureC;
    }
    const used = past || drawn.fan === 0 ? 0 : efficiency;
    const fresh = behindFrostCoil(machine.frostProtection, outdoor, now.heatingSeason, stale, used);
    let preheating = 0, frost = 0, cold = 0, humidity: number = now.externalAir.humidityRatio, supplied = fresh + used * (stale - fresh); // Eq. 512
    if (blown.fan > 0) {
      const kgPerS = supplyDensity * blown.fan / 3600; // Eq. 420
      frost = CP * kgPerS * (fresh - outdoor); // Eqs. 508 and 511
      supplied += FAN_HEAT_FRACTION * supplyW / (CP * kgPerS); // Eq. 519
      preheating = preheatingOf(machine.preheating, outdoor, now.heatingSeason, extra.runs, supplied, kgPerS);
      supplied += preheating / (CP * kgPerS);
      ({ suppliedC: supplied, humidity, coldW: cold } = precoolingOf(machine.precooling, { outdoorC: outdoor, on: now.activeCooling === true && !extra.runs, suppliedC: supplied, humidity, kgPerS }));
      supplied = around + (supplied - around) * Math.exp(-supply.conductance / (CP * kgPerS)); // Eq. 562
    }
    supplyDensity = createCtaDryAirState(celsius(supplied)).density; // Eq. 564
    return { blown, drawn, supplied, stale, efficiency: used, bypassOpen: past, extraVentilation: extra.runs, evaporates, preheatingW: preheating, frostW: frost, precoolingW: cold, humidity,
      electricityW: supplyW + extractW + (past || machine.exchanger === 'NONE' || drawn.fan === 0 ? 0 : machine.exchanger.electricalPowerW) };
  }

  return {
    advance(now: OfficeVentilationHour) {
      if (now.hour !== lastHour + 1) throw new Error(`Office ventilation takes the hours in order: expected ${lastHour + 1}, received ${now.hour}.`);
      lastHour = now.hour;
      const machine = prepared === undefined ? undefined : unitHour(prepared, now);
      const others = extractions.map(system => ({ flow: system.flow(now.inUse, false).group, fanW: fanPower(system.fan, now.inUse, false) }));
      const extractFlow = cubicMetersPerHour(others.reduce((sum, { flow }) => sum + flow, machine?.drawn.group ?? 0));
      const supplyFlow = machine?.blown.group ?? 0;
      const mechanical: { readonly kind: 'extraction-only'; readonly extractFlow: CubicMetersPerHour } |
        { readonly kind: 'explicit'; readonly supplyFlow: CubicMetersPerHour; readonly supplyAir: HumidityAwareAirState<'supply'>; readonly extractFlow: CubicMetersPerHour } =
        machine === undefined || supplyFlow === 0 ? { kind: 'extraction-only', extractFlow }
          : { kind: 'explicit', extractFlow, supplyFlow: cubicMetersPerHour(supplyFlow), supplyAir: machine.precoolingW > 0 ? createSupplyAirState(celsius(machine.supplied), kilogramsPerKilogram(machine.humidity)) : createSupplyAirStateFromExternal(celsius(machine.supplied), now.externalAir) };
      return { mechanical, unit: machine,
        /** Eqs. 162 and 413: outdoor air through windows that people open for fresh air, kg/s. */
        airingKgPerS: airingByHand === 'NONE' ? 0 : now.externalAir.density * AIRING_FACTOR * (now.inUse ? airingByHand.flowInUse : airingByHand.flowWhenEmpty) / 3600,
        fansW: others.reduce((sum, { fanW }) => sum + fanW, machine?.electricityW ?? 0) };
    },
  };
}
export type OfficeVentilationResult = ReturnType<ReturnType<typeof prepareOfficeVentilation>['advance']>;
