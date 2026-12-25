/** AMB-141 to AMB-143. Ventilation that only blows air into one dwelling: a fixed flow, its fan and its ducts (Annexe III §§6.2 and 6.5). */
import { celsius, cubicMetersPerHour, type KilogramsPerCubicMeter } from '../../utils/units.js';
import { createSupplyAirStateFromExternal, createSupplyFanDryAirState, type HumidityAwareAirState } from './air-state.js';
import { calculateFixedResidentialMouth, type FixedResidentialMouthInput } from './residential-installed-mouth.js';
import { calculateDhDoubleFlowHour, type DhDoubleFlowHourInput, type DhDoubleFlowSystem } from './dh-double-flow.js';
import type { DhResidentialExtractionSystem } from './dh-single-flow.js';
import type { InfiltrationMechanicalTerms } from './infiltration-calculator.js';
import { requireZoneMoistAir } from './zone-airflow.js';

/** All vents that blow air into the dwelling, as one, with their ducts. */
export interface DhSupplyMouth extends FixedResidentialMouthInput {
  readonly systemKind: 'SINGLE_FLOW';
  readonly direction: 'SUPPLY';
  readonly usage: 'INDIVIDUAL_HOUSE';
  /** Eq. 666, resistance of the ducts outside the heated volume, m²·K/W. */
  readonly outsideDuctResistanceM2KPerW: number;
}

export interface DhSupplyFlowSystem {
  readonly kind: 'FIXED_RESIDENTIAL_SINGLE_FLOW_SUPPLY';
  readonly groupId: string;
  readonly systemId: string;
  readonly usage: 'INDIVIDUAL_HOUSE';
  readonly supply: DhSupplyMouth;
  /** Eq. 665: b of the unheated space around the ducts, 0 to 1. */
  readonly ductAmbientReductionFactor: number;
  readonly fans: { readonly supplyBaseW: number; readonly supplyPeakW: number; readonly peakHoursPerWeek: number };
  /** AMB-143: §6.5 has no preheating coil, and no ground duct is calculated here. */
  readonly extras: { readonly climaticWell: 'NONE'; readonly hydraulicWell: 'NONE'; readonly preheating: 'NONE';
    readonly mechanicalOverventilation: 'NONE' };
}

/** A system that blows air in keeps the density of that air for the hour after. Extraction does not. */
export type DhBlowingSystem = DhDoubleFlowSystem | DhSupplyFlowSystem;
export type DhInstalledVentilation = DhResidentialExtractionSystem | DhBlowingSystem;
type Kind = { readonly kind: string };

const BLOWN_AIR_DENSITY = {
  FIXED_RESIDENTIAL_DOUBLE_FLOW: 'annex-iii-6.3-dry-20c', FIXED_RESIDENTIAL_SINGLE_FLOW_SUPPLY: 'annex-iii-6.5-dry-19c'
} as const satisfies Record<DhBlowingSystem['kind'], string>;
const EXTRACTION = ['FIXED_RESIDENTIAL_SINGLE_FLOW_EXTRACTION', 'ASSESSED_HYGRO_RESIDENTIAL_SINGLE_FLOW_EXTRACTION'];

export function blowsAirIn(system: DhInstalledVentilation): system is DhBlowingSystem {
  return Object.hasOwn(BLOWN_AIR_DENSITY, system.kind);
}
/** One of the kinds of ventilation of a dwelling that Th-C and Th-D calculate. */
export function isInstalledVentilation(system: Kind | undefined): boolean {
  return system !== undefined && (Object.hasOwn(BLOWN_AIR_DENSITY, system.kind) || EXTRACTION.includes(system.kind));
}

/** The air that was blown in during the hour before. Each sheet has its own reference temperature: 20 °C in §6.3, 19 °C in §6.5. */
export interface PreviousSupply {
  readonly endHour: number;
  readonly densityConvention: (typeof BLOWN_AIR_DENSITY)[DhBlowingSystem['kind']];
  readonly density: KilogramsPerCubicMeter;
}
export const previousSupply = (system: DhBlowingSystem, endHour: number, density: KilogramsPerCubicMeter): PreviousSupply =>
  ({ endHour, densityConvention: BLOWN_AIR_DENSITY[system.kind], density });

/** What an engine keeps between two hours: the density of a system that blows air in, and nothing for extraction. */
export function requirePreviousSupply(system: DhInstalledVentilation, previous: PreviousSupply | undefined, endHour: number, label: string): void {
  if (!blowsAirIn(system)) {
    if (previous !== undefined) throw new Error(`${label} single-flow checkpoint cannot carry double-flow supply density.`);
    return;
  }
  if (previous?.endHour !== endHour || previous.densityConvention !== BLOWN_AIR_DENSITY[system.kind] ||
      !Number.isFinite(previous.density) || previous.density <= 0) {
    throw new Error(`${label} ${system.kind === 'FIXED_RESIDENTIAL_DOUBLE_FLOW' ? 'double-flow' : 'supply'} checkpoint requires ` +
      `positive preceding ${system.kind === 'FIXED_RESIDENTIAL_DOUBLE_FLOW' ? 'Eq564 dry20°C' : 'Eq. 670 dry 19 °C'} supply density at its endHour.`);
  }
}

/** @source ✅ Annexe III §6.5, nomenclature on p. 403: Cpa in J/(kg·K). */
const AIR_HEAT_CAPACITY = 1006;
/** @source ✅ Annexe III §6.5, p. 403: share of the power of the fan that becomes heat in the air. */
const FAN_HEAT_FRACTION = .8;
/** @source ✅ Annexe III §6.5 Eq. 666, p. 410, m²·K/W. */
const DUCT_SURFACE_RESISTANCE = .02;
const HOURS_PER_WEEK = 168;
const NO_EXTRACTION = cubicMetersPerHour(0);

const within = (value: number, most: number) => Number.isFinite(value) && value >= 0 && value <= most;

function requireVents(system: DhSupplyFlowSystem): void {
  const { supply } = system;
  if (system.usage !== 'INDIVIDUAL_HOUSE' || !system.groupId?.trim() || !system.systemId?.trim()) {
    throw new Error('Supply ventilation requires an identified system of one house.');
  }
  if (supply?.systemKind !== 'SINGLE_FLOW' || supply.direction !== 'SUPPLY' || supply.usage !== system.usage ||
      supply.groupId !== system.groupId || supply.systemId !== system.systemId || !(supply.baseFlow > 0)) {
    throw new Error('Supply ventilation requires its own supply vents, with a positive normal flow.');
  }
}
function requireSystem(system: DhSupplyFlowSystem): void {
  const { supply, fans, extras } = system;
  requireVents(system);
  if (!within(supply.outsideDuctResistanceM2KPerW, Number.MAX_VALUE) || !within(system.ductAmbientReductionFactor, 1)) {
    throw new Error('Supply ventilation requires a resistance of its ducts of 0 or more, and a factor b between 0 and 1.');
  }
  if (!within(fans?.supplyBaseW, Number.MAX_VALUE) || !within(fans.supplyPeakW, Number.MAX_VALUE) || !within(fans.peakHoursPerWeek, HOURS_PER_WEEK)) {
    throw new Error('Supply ventilation requires two fan powers of 0 or more, and 0 to 168 hours a week at the high flow.');
  }
  for (const key of ['climaticWell', 'hydraulicWell', 'preheating', 'mechanicalOverventilation'] as const) {
    if (extras?.[key] !== 'NONE') throw new Error(`Supply ventilation: ${key} must be explicitly absent.`);
  }
}

/** Flows and fan power, the same in every hour: Eqs. 403, 413, 420, 429 and 431, and Eq. 643 (p. 407). */
export function calculateSupplyUnit(system: DhSupplyFlowSystem) {
  requireSystem(system);
  const { supplyBaseW, supplyPeakW, peakHoursPerWeek } = system.fans;
  return {
    // AMB-141: the caller gives both flows. Their mean over the week is Eq. 403.
    supplyMouth: calculateFixedResidentialMouth(system.supply, { ductShare: 1, peakHoursPerWeek }),
    supplyFanW: (peakHoursPerWeek * supplyPeakW + (HOURS_PER_WEEK - peakHoursPerWeek) * supplyBaseW) / HOURS_PER_WEEK
  };
}

export interface DhSupplyFlowHourInput {
  readonly hour: number;
  readonly groupId: string;
  readonly externalAir: HumidityAwareAirState<'external'>;
  readonly previousGroup: { readonly endHour: number; readonly air: HumidityAwareAirState<'internal'> };
  readonly previousSupply: PreviousSupply;
}

/**
 * @source ✅ Annexe III §6.5 Eqs. 643–646 (pp. 407–408), 657 (p. 409) and 663–670 (p. 410).
 * The volume and the state of the air go into the balance of the house: Eqs. 133, 155 and 167 (pp. 142, 155 and 157).
 * No air is extracted, so it leaves through the outlets and the leaks (AMB-142). Applicability in Th-D: AMB-046.
 */
export function calculateDhSupplyFlowHour(system: DhSupplyFlowSystem, input: DhSupplyFlowHourInput) {
  const { supplyMouth, supplyFanW } = calculateSupplyUnit(system);
  const { hour, externalAir, previousGroup } = input;
  if (input.groupId !== system.groupId || !Number.isSafeInteger(hour) || hour < 1 || previousGroup?.endHour !== hour - 1) {
    throw new Error('Supply ventilation requires the matching group, the hour and the state of the hour before.');
  }
  requireZoneMoistAir(externalAir, 'external');
  requireZoneMoistAir(previousGroup.air, 'internal');
  requirePreviousSupply(system, input.previousSupply, hour - 1, 'Th-C/Th-D');
  const outdoorC = externalAir.temperature, b = system.ductAmbientReductionFactor;
  // Eqs. 663 and 664 take the density of the hour before. Watts and kg/s replace Wh and kg/h.
  const heatFlowWPerK = AIR_HEAT_CAPACITY * input.previousSupply.density * supplyMouth.fanFlow / 3600;
  const afterFanC = outdoorC + FAN_HEAT_FRACTION * supplyFanW / heatFlowWPerK;
  const ambientC = (1 - b) * previousGroup.air.temperature + b * outdoorC; // Eq. 665
  const ductConductanceWPerK = supplyMouth.outsideHeatedVolumeDuctAreaM2 / (system.supply.outsideDuctResistanceM2KPerW + DUCT_SURFACE_RESISTANCE);
  const supplyC = celsius(afterFanC - (afterFanC - ambientC) * (1 - Math.exp(-ductConductanceWPerK / heatFlowWPerK)));
  const supplyAir = createSupplyAirStateFromExternal(supplyC, externalAir); // Eq. 669, and the density of Eq. 133
  const pressureMechanical: Extract<InfiltrationMechanicalTerms, { kind: 'explicit' }> =
    { kind: 'explicit', supplyFlow: supplyMouth.groupFlow, extractFlow: NO_EXTRACTION, supplyAir };
  const massPerVolume = input.previousSupply.density / 3600;
  return {
    groupId: system.groupId, systemId: system.systemId, hour, supplyMouth, pressureMechanical, supplyAir,
    nextSupply: previousSupply(system, hour, createSupplyFanDryAirState(supplyC).density), // Eq. 670
    /** Eqs. 420 and 429 with the density of the hour before. The balance of the house takes its own density (Eq. 155). */
    systemMassFlows: { supplyFanMassKgPerS: massPerVolume * supplyMouth.fanFlow, supplyGroupMassKgPerS: massPerVolume * supplyMouth.groupFlow,
      extractFanMassKgPerS: 0, extractGroupMassKgPerS: 0 },
    diagnostics: { ambientTemperatureC: ambientC, afterSupplyFanTemperatureC: afterFanC, supplyConductanceWPerK: ductConductanceWPerK,
      supplyFanW, extractFanW: 0, fanElectricityWh: supplyFanW, exchangerElectricityWh: 0 }
  };
}
export type DhSupplyFlowHourResult = ReturnType<typeof calculateDhSupplyFlowHour>;

/** One hour of a system that blows air in, with or without extraction. */
export function calculateBlowingHour(system: DhBlowingSystem,
  input: Omit<DhDoubleFlowHourInput, 'previousSupply'> & { readonly previousSupply: PreviousSupply }) {
  return system.kind === 'FIXED_RESIDENTIAL_DOUBLE_FLOW'
    ? calculateDhDoubleFlowHour(system, input as DhDoubleFlowHourInput)
    : calculateDhSupplyFlowHour(system, input);
}
export type DhBlowingHourResult = ReturnType<typeof calculateBlowingHour>;
