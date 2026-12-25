/** AMB-141 to AMB-143. Ventilation that only blows air in: one fan, its ducts, and the outlets where the air leaves. */
import { calculateFixedResidentialMouth } from '../core/ventilation/residential-installed-mouth.js';
import { deriveResidentialBbioHygieneFlows, type ResidentialDwellingWetRoomInventory } from '../core/ventilation/conventional-ventilation-flows.js';
import type { DhSupplyFlowSystem, DhSupplyMouth } from '../core/ventilation/dh-supply-flow.js';
import { cubicMetersPerHour } from '../utils/units.js';

export const SUPPLY_FLOW = 'FIXED_SUPPLY_FLOW';

export interface CompactSupplyFlowVentilation {
  kind: 'FIXED_SUPPLY_FLOW';
  basis: 'ACTUAL_DECLARATION' | 'REFERENCE_EQUIPMENT';
  productReference: string;
  /** The wet rooms of the dwelling. Bbio takes its conventional flows from them, and nothing else does (AMB-141). */
  wetRoomInventory: ResidentialDwellingWetRoomInventory;
  /** Air blown in by all supply vents together, from the study of the installation. The method gives no figure for it (AMB-141). */
  supply: Pick<DhSupplyMouth, 'overrun' | 'leakageClass' | 'outsideDuctResistanceM2KPerW'> & {
    baseFlowM3PerHour: number;
    /** At least the normal flow. Eq. 403 gives the mean over the week. */
    peakFlowM3PerHour: number;
    ducts: Exclude<DhSupplyMouth['ducts'], { kind: 'CONVENTIONAL_COLLECTIVE_SINGLE_FLOW' }>;
    reference: string;
  };
  /** b of the unheated space with the ducts, 0 to 1. At 1 they are in outdoor air. */
  ductAmbientReductionFactor: number;
  ductAmbientReference: string;
  /** Power at the two flows with the filter in place. The method has no other place for a filter (AMB-143). */
  fans: { baseW: number; peakW: number; peakHoursPerWeek: number; reference: string };
  /** All outlets in the outside walls together: the flow in m³/h that they let through at 20 Pa (AMB-142). */
  outlets: { moduleM3PerHour: number; reference: string };
  /** The method has no preheating coil for a system without extraction (AMB-143). */
  preheater: 'NONE';
}

type Reason = { inputPath: string; message: string };
type Need = (ok: boolean, inputPath: string, message: string) => void;
const record = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);
const named = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0;
const nonnegative = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const positive = (value: unknown): value is number => nonnegative(value) && value > 0;

export function isSupplyFlow(v: { kind: string } | null | undefined): v is CompactSupplyFlowVentilation {
  return v?.kind === SUPPLY_FLOW;
}

const GROUND = 'The method has a ground duct for this system (§6.5, p. 409), but this library does not calculate it.';
/** Parts that this system cannot have, with the reason. Without it they would only be called unknown fields. */
const ELSEWHERE: Readonly<Record<string, string>> = {
  extract: 'This system blows air in and extracts none. A house with both has the kind FIXED_DOUBLE_FLOW.',
  exchanger: 'Without extraction there is no used air to recover heat from. A house with both has the kind FIXED_DOUBLE_FLOW.',
  evaluation: 'A humidity-controlled system has values of an evaluation, and that is made for extraction. Blown-in air has a fixed flow here.',
  inlets: 'The air leaves this house through its openings. Declare them as outlets.',
  climaticWell: GROUND, hydraulicWell: GROUND
};
const NO_PREHEATER = 'The method has no preheating of the air for this system: §6.5 (pp. 400–410) has no coil, and the coil of §6.3 is for double flow and air handling units only (p. 380). So its electricity cannot be counted. Declare NONE.';

/** Asked for beside the supply, but not calculated. This comes before the check of the fields. */
export function unsupportedSupplyReasons(v: unknown): Reason[] {
  if (!record(v) || v.kind !== SUPPLY_FLOW) return [];
  const reasons = Object.entries(ELSEWHERE).filter(([key]) => v[key] !== undefined)
    .map(([key, message]) => ({ inputPath: `ventilation.${key}`, message }));
  if (v.preheater !== 'NONE') reasons.push({ inputPath: 'ventilation.preheater', message: NO_PREHEATER });
  if (record(v.fans) && record(v.fans.peakHoursPerWeek)) reasons.push({ inputPath: 'ventilation.fans.peakHoursPerWeek',
    message: 'Give the hours a week at the high flow as a number. Table 57 (p. 336) has 14 for a high flow switched by hand, the default, and 7 with a timer. No other control is calculated for blown-in air.' });
  return reasons;
}

function mouth({ supply }: CompactSupplyFlowVentilation, groupId: string, systemId: string): DhSupplyMouth {
  return { groupId, systemId, mouthId: `${systemId}-supply`, usage: 'INDIVIDUAL_HOUSE', systemKind: 'SINGLE_FLOW', direction: 'SUPPLY',
    baseFlow: cubicMetersPerHour(supply.baseFlowM3PerHour), peakFlow: cubicMetersPerHour(supply.peakFlowM3PerHour),
    overrun: supply.overrun, leakageClass: supply.leakageClass, ducts: supply.ducts, outsideDuctResistanceM2KPerW: supply.outsideDuctResistanceM2KPerW };
}

function validateSupply(v: CompactSupplyFlowVentilation, shabM2: number, need: Need): void {
  const { supply } = v, path = 'ventilation.supply', { baseFlowM3PerHour: base, peakFlowM3PerHour: peak, ducts } = supply ?? {};
  const flows = positive(base) && positive(peak);
  need(flows, path, 'Give the normal and the high flow of the blown-in air in m³/h, both above 0. The method has no figure for it: the flows of the order of 24 March 1982 are for extraction.');
  need(!flows || peak >= base, path + '.peakFlowM3PerHour', `The high flow, ${peak} m³/h, is below the normal flow of ${base} m³/h.`);
  need(nonnegative(supply?.outsideDuctResistanceM2KPerW), path + '.outsideDuctResistanceM2KPerW', 'Give the thermal resistance of the ducts outside the heated rooms, in m²·K/W, or 0.');
  need(named(supply?.reference), path + '.reference', 'Say where the flows and the ducts come from.');
  if (ducts?.kind === 'CONVENTIONAL_SINGLE_MOUTH') need(ducts.dwellingShab === shabM2, path + '.ducts.dwellingShab', 'Give the living area of the dwelling for its default ducts.');
  if (!flows || peak < base) return;
  try { calculateFixedResidentialMouth(mouth(v, 'check', 'check'), { ductShare: 1, peakHoursPerWeek: 0 }); }
  catch (error) { need(false, path, error instanceof Error ? error.message : String(error)); }
}

export function validateSupplyFlow(v: CompactSupplyFlowVentilation, mainRooms: number, shabM2: number): Reason[] {
  const reasons = unsupportedSupplyReasons(v), { fans, outlets } = v;
  const need: Need = (ok, inputPath, message) => { if (!ok) reasons.push({ inputPath, message }); };
  need(v.basis === 'ACTUAL_DECLARATION' || v.basis === 'REFERENCE_EQUIPMENT', 'ventilation.basis', 'Choose actual or reference equipment.');
  need(named(v.productReference), 'ventilation.productReference', 'Name the product.');
  need(v.wetRoomInventory?.numberOfMainRooms === mainRooms, 'ventilation.wetRoomInventory', 'Give the wet rooms of the dwelling, with the same number of main rooms.');
  if (record(v.wetRoomInventory)) try { deriveResidentialBbioHygieneFlows(v.wetRoomInventory); }
  catch (error) { need(false, 'ventilation.wetRoomInventory', error instanceof Error ? error.message : String(error)); }
  validateSupply(v, shabM2, need);
  need(nonnegative(v.ductAmbientReductionFactor) && v.ductAmbientReductionFactor <= 1, 'ventilation.ductAmbientReductionFactor', 'Give b of the space around the ducts, from 0 to 1 (Eq. 665).');
  need(named(v.ductAmbientReference), 'ventilation.ductAmbientReference', 'Say where b of the space around the ducts comes from.');
  for (const key of ['baseW', 'peakW'] as const) need(positive(fans?.[key]), `ventilation.fans.${key}`, 'Give the power of the fan in W with its filter in place, above 0.');
  if (!record(fans?.peakHoursPerWeek)) need(nonnegative(fans?.peakHoursPerWeek) && fans.peakHoursPerWeek <= 168, 'ventilation.fans.peakHoursPerWeek', 'Give the hours a week at the high flow, from 0 to 168.');
  need(named(fans?.reference), 'ventilation.fans.reference', 'Say where the powers of the fan come from.');
  need(positive(outlets?.moduleM3PerHour), 'ventilation.outlets.moduleM3PerHour', 'Give the flow that all outlets together let through at 20 Pa, in m³/h, above 0.');
  need(named(outlets?.reference), 'ventilation.outlets.reference', 'Say where the outlets come from.');
  return reasons;
}

export function authorSupplyFlow(v: CompactSupplyFlowVentilation, buildingId: string, groupId: string) {
  const systemId = `${buildingId}-supply`, { baseW, peakW, peakHoursPerWeek } = v.fans;
  const system: DhSupplyFlowSystem = { kind: 'FIXED_RESIDENTIAL_SINGLE_FLOW_SUPPLY', groupId, systemId, usage: 'INDIVIDUAL_HOUSE',
    supply: mouth(v, groupId, systemId), ductAmbientReductionFactor: v.ductAmbientReductionFactor,
    fans: { supplyBaseW: baseW, supplyPeakW: peakW, peakHoursPerWeek },
    extras: { climaticWell: 'NONE', hydraulicWell: 'NONE', preheating: 'NONE', mechanicalOverventilation: 'NONE' } };
  // AMB-142: an outlet is an air inlet that is crossed outwards. Without a flap the factor r of Eq. 146 is 1 (p. 148).
  const airInlets = { kind: 'fixed-exterior' as const, usage: 'INDIVIDUAL_HOUSE' as const, groupId,
    module: cubicMetersPerHour(v.outlets.moduleM3PerHour), reverseFlowFactor: 1 };
  return { systemId, system, airInlets, assessedVentilationYear: undefined };
}

/** What the report says of the system: path in the request, source and description. */
export function supplyFlowAssumptions(v: { kind: string }, path: string): ReadonlyArray<readonly [string, string, string]> {
  if (!isSupplyFlow(v)) return [];
  const { supply, fans, outlets } = v;
  return [
    [`${path}.system`, v.productReference, 'Ventilation that only blows air in. The air leaves through the outlets and the leaks. It is not preheated (AMB-143).'],
    [`${path}.system.supply`, supply.reference, `Blown in: ${supply.baseFlowM3PerHour} m³/h, and ${supply.peakFlowM3PerHour} m³/h for ${fans.peakHoursPerWeek} h a week. The method gives no figure for it (AMB-141).`],
    [`${path}.system.fans`, fans.reference, `Fan: ${fans.baseW} W, and ${fans.peakW} W at the high flow. A filter counts only in these powers (AMB-143).`],
    [`${path}.system.ductAmbientReductionFactor`, v.ductAmbientReference, `The space around the ducts has b = ${v.ductAmbientReductionFactor}.`],
    [`${path}.airInlets`, outlets.reference, `Outlets in the outside walls: ${outlets.moduleM3PerHour} m³/h at 20 Pa together. Air can also come in through them (AMB-142).`]
  ];
}
