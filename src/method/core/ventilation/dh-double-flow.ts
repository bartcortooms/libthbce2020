/** REQ-051 and AMB-046. Type-1 residential double-flow ventilation in Th-D. */
import {
  type Celsius, type KilogramsPerCubicMeter, celsius, cubicMetersPerHour,
} from '../../utils/units.js';
import {
  type HumidityAwareAirState, createCtaDryAirState, blownByUnit, createSupplyAirStateFromExternal,
} from './air-state.js';
import { coldestFreshAirC, efficiencyInFrost } from './exchanger-in-frost.js';
import { requireZoneMoistAir } from './zone-airflow.js';
import { calculateDhSingleFlowExtractionHour, type DhResidentialExtractionSystem } from './dh-single-flow.js';
import {
  calculateFixedResidentialMouth, type FixedResidentialMouthInput,
} from './residential-installed-mouth.js';

export interface DhDoubleFlowMouth extends FixedResidentialMouthInput {
  readonly systemKind: 'DOUBLE_FLOW';
  /** §6.3 Eq395, resistance of duct outside heated volume, m².K/W. Zero is valid. */
  readonly outsideDuctResistanceM2KPerW: number;
}

/** AMB-435: an electric coil behind the supply fan. In the heating season it warms the air to `supplyC`, when it is colder outdoors than `outdoorBelowC` (§6.3.3.4.9.1, pp. 380 and 381). */
export interface ElectricPreheating {
  readonly kind: 'ELECTRIC_COIL';
  /** Table61 T_ex_prechaud, °C. */
  readonly outdoorBelowC: number;
  /** Table61 T_cons_prechaud, °C, zero or more. */
  readonly supplyC: number;
}

export interface DhDoubleFlowSystem {
  readonly groupId: string;
  readonly systemId: string;
  readonly usage: 'INDIVIDUAL_HOUSE' | 'COLLECTIVE_HOUSING';
  readonly kind: 'FIXED_RESIDENTIAL_DOUBLE_FLOW';
  /** Exactly one authored mouth for each circuit: no duplicated conventional area. */
  readonly supply: DhDoubleFlowMouth;
  readonly extract: DhDoubleFlowMouth;
  /** Eq471: authored/proven b of the unheated location, 0..1; never inferred. */
  readonly ductAmbientReductionFactor: number;
  readonly fans: {
    readonly supplyBaseW: number; readonly supplyPeakW: number;
    readonly extractBaseW: number; readonly extractPeakW: number;
    readonly peakHoursPerWeek: number;
  };
  readonly exchanger: {
    readonly kind: 'SIMPLIFIED';
    readonly efficiencyStatus: 'CERTIFIED' | 'JUSTIFIED' | 'DECLARED';
    readonly efficiency: number;
    readonly electricalPowerW: number;
    /**
     * 'NONE' is Is_antigel = 0 (Table 61): the exchanger stops when the stale air would leave it below `exhaustFrostLimit` (Eq. 509, AMB-168).
     * 'ELECTRIC_COIL' warms the fresh air before the exchanger in the heating season, when the stale air would leave it below that (AMB-435). Outside that season the exchanger stops instead.
     */
    readonly frostProtection: 'NONE' | 'ELECTRIC_COIL';
    /** θs,ech,rep,LIM, the lowest temperature of the stale air behind the exchanger, −10 to 10 °C (Table 61). Table 62 has 5 °C for homes where it is not known. */
    readonly exhaustFrostLimit: Celsius;
    readonly bypass: { readonly kind: 'NONE' } | {
      readonly kind: 'TEMPERATURE_CONTROLLED';
      readonly heatingOutdoorThreshold: Celsius; readonly heatingIndoorThreshold: Celsius;
      readonly otherOutdoorThreshold: Celsius; readonly otherIndoorThreshold: Celsius;
    };
  };
  /**
   * AMB-434: extraction in the same group that works apart from this unit, as in flats with a balanced unit for a common room.
   * The flows of all systems of a group add up (AMB-155).
   */
  readonly besideExtraction?: DhResidentialExtractionSystem;
  /** These declarations must come from the actual system; missing is not absent. */
  readonly extras: {
    readonly climaticWell: 'NONE'; readonly hydraulicWell: 'NONE';
    readonly preheating: 'NONE' | ElectricPreheating; readonly precooling: 'NONE';
    readonly winterHumidification: 'NONE'; readonly summerHumidification: 'NONE';
    readonly mechanicalOverventilation: 'NONE'; readonly recirculation: 'NONE';
  };
}

export interface DhDoubleFlowHourInput {
  readonly hour: number;
  readonly groupId: string;
  readonly externalAir: HumidityAwareAirState<'external'>;
  readonly previousGroup: {
    readonly endHour: number;
    readonly air: HumidityAwareAirState<'internal'>;
  };
  readonly previousSupply: {
    readonly endHour: number;
    readonly densityConvention: 'annex-iii-6.3-dry-20c';
    readonly density: KilogramsPerCubicMeter;
  };
  readonly heatingAuthorized: boolean;
  /** Our hypothesis DOUBLE_FLOW_AIR_MASS: see blownByUnit. */
  readonly takesUnitMass?: boolean;
  /** Our hypothesis EXCHANGER_RUNS_IN_FROST: see efficiencyInFrost. */
  readonly runsInFrost?: boolean;
}

/** @source ✅ Annexe III §6.3 Table61, Cpa in J/(kg.K). */
const AIR_HEAT_CAPACITY = 1006;
/** @source ✅ Annexe III §6.3 Table61, eta_el,vent. */
const FAN_HEAT_FRACTION = .8;
/** @source ✅ Annexe III §6.3 Eq395, superficial duct thermal resistance. */
const DUCT_SURFACE_RESISTANCE = .02;
/** @source ✅ Annexe III §6.3, Table 61, minimum θs,ech,rep,LIM (°C). */
export const EXHAUST_FROST_LIMIT_MIN_C = -10;
/** @source ✅ Annexe III §6.3, Table 61, maximum θs,ech,rep,LIM (°C). */
export const EXHAUST_FROST_LIMIT_MAX_C = 10;

function finiteNonnegative(value: number, label: string): number {
  if (!Number.isFinite(value) || value < 0) throw new Error(`DH double-flow requires finite nonnegative ${label}.`);
  return value;
}
function fraction(value: number, label: string): number {
  finiteNonnegative(value, label);
  if (value > 1) throw new Error(`DH double-flow ${label} must not exceed 1.`);
  return value;
}
function temperature(value: Celsius, label: string): number {
  if (!Number.isFinite(value)) throw new Error(`DH double-flow requires finite ${label}.`);
  return celsius(value);
}

/** ✅ Eqs. 506 to 511 (p. 379): the heat of the coil against frost, W. It needs an exchanger that works, and rests outside the heating season. */
function frostCoilW({ frostProtection, exhaustFrostLimit }: DhDoubleFlowSystem['exchanger'], heatingSeason: boolean, efficiency: number, outdoorC: number, staleC: number, kgPerS: number): number {
  if (frostProtection === 'NONE' || !heatingSeason || efficiency === 0) return 0;
  return AIR_HEAT_CAPACITY * kgPerS * Math.max(0, coldestFreshAirC(exhaustFrostLimit, staleC, efficiency) - outdoorC); // Eq. 508
}

/** ✅ Eqs. 522 to 525 (p. 381): the heat of the coil behind the supply fan, W. */
function preheatingW(preheating: 'NONE' | ElectricPreheating, heatingSeason: boolean, outdoorC: number, fanC: number, kgPerS: number): number {
  if (preheating === 'NONE' || !heatingSeason || outdoorC >= preheating.outdoorBelowC) return 0;
  return AIR_HEAT_CAPACITY * kgPerS * Math.max(0, preheating.supplyC - fanC);
}

/** What the electric coils of a unit use in an hour, Wh. */
export interface VentilationCoilsHour { readonly frostWh: number; readonly preheatingWh: number }
/**
 * ✅ What the electric coils of the ventilation ask of their own generation in an hour, Wh. It counts in the need that decides on the heating season of the group, with the radiators
 * (AMB-435). Eqs. 999, 1002 and 2499 (pp. 669 and 1389) add all networks between groups, p. 656 has those to a ventilation unit among them, and p. 610 gives an electric coil one without losses.
 */
export function heatOfCoils(ventilation: object): number {
  const { coils } = ventilation as { readonly coils?: VentilationCoilsHour };
  return coils === undefined ? 0 : coils.frostWh + coils.preheatingWh;
}
const hasCoil = ({ exchanger, extras }: DhDoubleFlowSystem) => exchanger.frostProtection !== 'NONE' || extras.preheating !== 'NONE';

function requireCoils({ exchanger, extras }: DhDoubleFlowSystem): void {
  if (exchanger?.kind !== 'SIMPLIFIED' || (exchanger.frostProtection !== 'NONE' && exchanger.frostProtection !== 'ELECTRIC_COIL')) {
    throw new Error('DH double-flow supports an explicit simplified exchanger, without frost protection or with an electric coil for it.');
  }
  const preheating = extras?.preheating;
  if (preheating === 'NONE') return;
  if (preheating?.kind !== 'ELECTRIC_COIL' || !Number.isFinite(preheating.outdoorBelowC) || !Number.isFinite(preheating.supplyC) || preheating.supplyC < 0) {
    throw new Error("DH double-flow preheating must be 'NONE' or an ELECTRIC_COIL with outdoorBelowC and a supplyC of zero or more.");
  }
}

/** Whether the group has balanced ventilation and nothing else that draws air in. The extraction of flats beside a unit has air inlets (AMB-434). */
export const hasNoAirInlets = (system: { readonly kind: string, readonly besideExtraction?: unknown }) => system.kind === 'FIXED_RESIDENTIAL_DOUBLE_FLOW' && system.besideExtraction === undefined;

/** The hour of the extraction beside the unit, when there is any. */
function besideOf({ besideExtraction, groupId, systemId, usage }: DhDoubleFlowSystem, { hour, previousGroup }: DhDoubleFlowHourInput) {
  if (besideExtraction === undefined) return undefined;
  if (besideExtraction.groupId !== groupId || besideExtraction.usage !== usage || besideExtraction.systemId === systemId) {
    throw new Error('Extraction beside a double-flow unit requires the same group and usage, and a name of its own.');
  }
  return calculateDhSingleFlowExtractionHour(besideExtraction, { hour, groupId, previousGroup });
}

/**
 * @source ✅ Annexe III §6.3 Eqs390–398,420,429,443,451,469–475,
 * 487,494–498,512–520,557–564; contextual Th-D applicability AMB-046.
 * Section 6.3.3.4.6.4 (Eqs. 506–511) is omitted for Is_antigel = 0 (REQ-051).
 * Stateless: the caller owns genuine preceding-hour states and startup provenance.
 * Group volumes/air below feed §5.6 Eqs156/157; §6.3 masses remain separate.
 */
export function calculateDhDoubleFlowHour(system: DhDoubleFlowSystem, input: DhDoubleFlowHourInput) {
  if (!system || system.kind !== 'FIXED_RESIDENTIAL_DOUBLE_FLOW' || (system.usage !== 'INDIVIDUAL_HOUSE' && system.usage !== 'COLLECTIVE_HOUSING') ||
      !system.groupId?.trim() || !system.systemId?.trim()) {
    throw new Error('DH double-flow requires an identified fixed residential type-1 system.');
  }
  if (!input || input.groupId !== system.groupId || !Number.isSafeInteger(input.hour) || input.hour < 1 ||
      input.previousGroup?.endHour !== input.hour - 1 || input.previousSupply?.endHour !== input.hour - 1 ||
      typeof input.heatingAuthorized !== 'boolean') {
    throw new Error('DH double-flow requires matching group, hour, preceding endpoints and explicit heating authorization.');
  }
  requireCoils(system);
  for (const key of ['climaticWell', 'hydraulicWell', 'precooling', 'winterHumidification',
    'summerHumidification', 'mechanicalOverventilation', 'recirculation'] as const) {
    if (system.extras?.[key] !== 'NONE') throw new Error(`DH double-flow ${key} must be explicitly absent in this family.`);
  }
  requireZoneMoistAir(input.externalAir, 'external');
  requireZoneMoistAir(input.previousGroup.air, 'internal');
  if (input.previousSupply.densityConvention !== 'annex-iii-6.3-dry-20c' ||
      !Number.isFinite(input.previousSupply.density) || input.previousSupply.density <= 0) {
    throw new Error('DH double-flow requires a positive explicit preceding Eq564 dry20C supply density.');
  }
  for (const [direction, mouth] of [['SUPPLY', system.supply], ['EXTRACT', system.extract]] as const) {
    if (!mouth || mouth.systemKind !== 'DOUBLE_FLOW' || mouth.direction !== direction ||
        mouth.groupId !== system.groupId || mouth.systemId !== system.systemId || mouth.usage !== system.usage) {
      throw new Error('DH double-flow requires one matching supply and one extract mouth with the system usage.');
    }
    finiteNonnegative(mouth.outsideDuctResistanceM2KPerW, `${direction} duct resistance`);
  }
  if (system.supply.mouthId === system.extract.mouthId) throw new Error('DH double-flow mouth identities must be distinct.');
  const supply = calculateFixedResidentialMouth(system.supply);
  const extract = calculateFixedResidentialMouth(system.extract);
  // Positive flow is this branch's explicit support boundary: Eq469/470 otherwise divide by zero.
  if (supply.fanFlow <= 0 || extract.fanFlow <= 0) throw new Error('DH double-flow requires positive flow in both circuits.');
  const b = fraction(system.ductAmbientReductionFactor, 'duct ambient reduction factor');
  const fans = system.fans;
  if (!fans) throw new Error('DH double-flow requires explicit fan powers and peak duration.');
  for (const key of ['supplyBaseW', 'supplyPeakW', 'extractBaseW', 'extractPeakW', 'peakHoursPerWeek'] as const) {
    finiteNonnegative(fans[key], key);
  }
  if (fans.peakHoursPerWeek > 168) throw new Error('DH double-flow peak duration must not exceed 168 h/week.');
  const supplyFanW = ((168 - fans.peakHoursPerWeek) * fans.supplyBaseW + fans.peakHoursPerWeek * fans.supplyPeakW) / 168;
  const extractFanW = ((168 - fans.peakHoursPerWeek) * fans.extractBaseW + fans.peakHoursPerWeek * fans.extractPeakW) / 168;
  const exchanger = system.exchanger;
  const declaredEfficiency = fraction(exchanger.efficiency, 'exchanger efficiency');
  finiteNonnegative(exchanger.electricalPowerW, 'exchanger electrical power');
  let efficiency: number;
  switch (exchanger.efficiencyStatus) {
    case 'CERTIFIED': efficiency = declaredEfficiency; break; // Eq396
    case 'JUSTIFIED': efficiency = .9 * declaredEfficiency; break; // Eq397
    case 'DECLARED': efficiency = Math.min(.8 * declaredEfficiency, .5); break; // Eq398
    default: throw new Error('DH double-flow requires explicit exchanger efficiency status.');
  }
  // ✅ Table 61, p. 347.
  const frostLimit = temperature(exchanger.exhaustFrostLimit, 'declared exhaust frost limit');
  if (frostLimit < EXHAUST_FROST_LIMIT_MIN_C || frostLimit > EXHAUST_FROST_LIMIT_MAX_C) {
    throw new Error(`DH double-flow exhaust frost limit ${frostLimit} °C lies outside Table61's ` +
      `[${EXHAUST_FROST_LIMIT_MIN_C}, ${EXHAUST_FROST_LIMIT_MAX_C}] °C range.`);
  }
  const outdoor = input.externalAir.temperature;
  const indoor = input.previousGroup.air.temperature;
  const ambient = (1 - b) * indoor + b * outdoor; // Eq471
  let temperatureBypass = false;
  switch (exchanger.bypass?.kind) {
    case 'NONE': break;
    case 'TEMPERATURE_CONTROLLED': {
      const bp = exchanger.bypass;
      for (const key of ['heatingOutdoorThreshold', 'heatingIndoorThreshold', 'otherOutdoorThreshold', 'otherIndoorThreshold'] as const) {
        temperature(bp[key], key);
      }
      const outdoorThreshold = input.heatingAuthorized ? bp.heatingOutdoorThreshold : bp.otherOutdoorThreshold;
      const indoorThreshold = input.heatingAuthorized ? bp.heatingIndoorThreshold : bp.otherIndoorThreshold;
      temperatureBypass = outdoor < indoor && outdoor > outdoorThreshold && indoor > indoorThreshold;
      break;
    }
    default: throw new Error('DH double-flow requires an explicit exchanger bypass branch.');
  }
  if (temperatureBypass) efficiency = 0; // Eq496
  const exchangerElectricityWh = temperatureBypass ? 0 : exchanger.electricalPowerW; // Eqs496/497
  const extractDensity = createCtaDryAirState(celsius(indoor)).density; // Eq412: dry20C, not zone Eq132.
  const supplyFanMassKgPerS = input.previousSupply.density * supply.fanFlow / 3600; // Eq420
  const extractFanMassKgPerS = -extractDensity * extract.fanFlow / 3600; // Eq443
  const supplyGroupMassKgPerS = input.previousSupply.density * supply.groupFlow / 3600; // Eq429
  const extractGroupMassKgPerS = -extractDensity * extract.groupFlow / 3600; // Eq451
  const returnMixed = (extractGroupMassKgPerS * indoor +
    (extractFanMassKgPerS - extractGroupMassKgPerS) * ambient) / extractFanMassKgPerS; // Eq470
  const extractConductance = extract.outsideHeatedVolumeDuctAreaM2 /
    (system.extract.outsideDuctResistanceM2KPerW + DUCT_SURFACE_RESISTANCE);
  const supplyConductance = supply.outsideHeatedVolumeDuctAreaM2 /
    (system.supply.outsideDuctResistanceM2KPerW + DUCT_SURFACE_RESISTANCE);
  // Eq469 uses the extraction magnitude; sign is owned by direction, not repaired with abs().
  const returnDuctOutlet = ambient + (returnMixed - ambient) *
    Math.exp(-extractConductance / (AIR_HEAT_CAPACITY * -extractFanMassKgPerS));
  const returnAfterFan = returnDuctOutlet + FAN_HEAT_FRACTION * extractFanW /
    (AIR_HEAT_CAPACITY * -extractFanMassKgPerS); // Eq474
  // No indirect humidification: Eqs484/485 keep this state unchanged.
  // AMB-168: an exchanger that no coil warms stops when it could freeze.
  efficiency = efficiencyInFrost(efficiency, { limitC: frostLimit, hasCoil: exchanger.frostProtection !== 'NONE', heatingSeason: input.heatingAuthorized, outdoorC: outdoor, staleC: returnAfterFan, runs: input.runsInFrost });
  const frostHeatW = frostCoilW(exchanger, input.heatingAuthorized, efficiency, outdoor, returnAfterFan, supplyFanMassKgPerS);
  const entering = outdoor + frostHeatW / (AIR_HEAT_CAPACITY * supplyFanMassKgPerS); // Eq507
  const afterExchanger = entering + efficiency * (returnAfterFan - entering); // Eq512
  const rejectedTemperature = returnAfterFan - efficiency * (returnAfterFan - entering); // Eq513
  const afterSupplyFan = afterExchanger + FAN_HEAT_FRACTION * supplyFanW /
    (AIR_HEAT_CAPACITY * supplyFanMassKgPerS); // Eq519
  // No humidification or cooling: Eqs517/518,557/558,560/561.
  const preheatW = preheatingW(system.extras.preheating, input.heatingAuthorized, outdoor, afterSupplyFan, supplyFanMassKgPerS);
  const behindCoil = afterSupplyFan + preheatW / (AIR_HEAT_CAPACITY * supplyFanMassKgPerS); // Eq522
  const supplyTemperature = celsius(ambient + (behindCoil - ambient) *
    Math.exp(-supplyConductance / (AIR_HEAT_CAPACITY * supplyFanMassKgPerS))); // Eq562
  const supplyAir = blownByUnit(createSupplyAirStateFromExternal(supplyTemperature, input.externalAir), input.takesUnitMass); // Eqs514/563 and zone Eq133
  const nextSupply = createCtaDryAirState(supplyTemperature); // Eq564, distinct dry20C density
  const beside = besideOf(system, input);
  return {
    groupId: system.groupId, systemId: system.systemId, hour: input.hour,
    supplyMouth: supply, extractMouth: extract,
    /** §5.6 Eqs156/157 consume these volumes with the role-specific moist states. */
    pressureMechanical: { kind: 'explicit' as const, supplyFlow: supply.groupFlow,
      extractFlow: beside ? cubicMetersPerHour(extract.groupFlow + beside.pressureMechanical.extractFlow) : extract.groupFlow, supplyAir },
    /** Absent without extraction beside the unit. */
    ...(beside ? { besideExtraction: beside } : {}),
    /** The electricity of the coils in this hour, Wh, which all becomes heat. Absent without any. */
    ...(hasCoil(system) ? { coils: { frostWh: frostHeatW, preheatingWh: preheatW } } : {}),
    supplyAir,
    nextSupply: { endHour: input.hour, densityConvention: 'annex-iii-6.3-dry-20c' as const, density: nextSupply.density },
    /** §6.3 diagnostics, not a replacement for §5.6 pressure stream conversion. */
    systemMassFlows: { supplyFanMassKgPerS, extractFanMassKgPerS, supplyGroupMassKgPerS, extractGroupMassKgPerS },
    diagnostics: { ambientTemperatureC: ambient, returnMixedTemperatureC: returnMixed,
      returnDuctOutletTemperatureC: returnDuctOutlet, returnAfterFanTemperatureC: returnAfterFan,
      afterExchangerTemperatureC: afterExchanger, afterSupplyFanTemperatureC: afterSupplyFan,
      rejectedTemperatureC: rejectedTemperature, extractConductanceWPerK: extractConductance,
      supplyConductanceWPerK: supplyConductance, efficiency, temperatureBypass,
      supplyFanW, extractFanW, exchangerElectricityWh, fanElectricityWh: supplyFanW + extractFanW + (beside?.diagnostics.fanElectricityWh ?? 0) },
  };
}

export type DhDoubleFlowHourResult = ReturnType<typeof calculateDhDoubleFlowHour>;
