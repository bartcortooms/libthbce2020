/** AMB-155 to AMB-157. Two or more extraction systems in one dwelling, each with its own outlets, ducts and fan. */
import type { DhExtractionUnit, DhSingleFlowExtractionSystem } from '../core/ventilation/dh-single-flow.js';
import { resolveFixedSfPeakDuration } from '../core/ventilation/fixed-sf-peak-duration.js';
import type { ResidentialDwellingWetRoomInventory } from '../core/ventilation/conventional-ventilation-flows.js';
import { cubicMetersPerHour } from '../utils/units.js';
import type { CompactFixedSingleFlowVentilation, CompactVentilation } from './compact-residential.js';
import { SUPPLY_FLOW } from './compact-supply-flow.js';

export const SEVERAL_EXTRACTIONS = 'SEVERAL_SINGLE_FLOW';

/** One wet room each. The kitchen counts too, although the inventory does not name it. */
export type ExtractionWetRoom = 'KITCHEN' | 'BATHROOM_WITH_WC' | 'BATHROOM_WITHOUT_WC' | 'SEPARATE_WC' | 'OTHER_WET_ROOM';

export interface CompactExtractionSystem {
  /** Name in the report, such as `bathroom-upstairs`. */
  id: string;
  /** Only fixed flows can stand beside another system. */
  kind: 'FIXED_SINGLE_FLOW';
  /** The wet rooms of this system, one entry each: two WCs are `SEPARATE_WC` twice. */
  serves: ExtractionWetRoom[];
  productReference: string;
  /** The flows of these rooms together. The peak may be higher than the base here: Eq. 403 gives the mean over the week. */
  extract: CompactFixedSingleFlowVentilation['extract'];
  fans: CompactFixedSingleFlowVentilation['fans'];
}

/** Several extraction systems that work apart. One system keeps the form FIXED_SINGLE_FLOW. */
export interface CompactSeveralExtractions {
  kind: 'SEVERAL_SINGLE_FLOW';
  basis: CompactFixedSingleFlowVentilation['basis'];
  /** The wet rooms of the whole dwelling. Each must belong to exactly one system. */
  wetRoomInventory: ResidentialDwellingWetRoomInventory;
  systems: CompactExtractionSystem[];
  /** The air inlets of the whole dwelling. */
  inlets: CompactFixedSingleFlowVentilation['inlets'];
}

/** The first system in the usual form, which every heating and hot-water system takes, with the whole list beside it. */
interface FirstOfSeveral extends CompactFixedSingleFlowVentilation { readonly several: CompactSeveralExtractions }

type Reason = { inputPath: string; message: string };
const ROOMS = { KITCHEN: 'kitchen', BATHROOM_WITH_WC: 'bathroom with a WC', BATHROOM_WITHOUT_WC: 'bathroom without a WC',
  SEPARATE_WC: 'separate WC', OTHER_WET_ROOM: 'other wet room' } as const satisfies Record<ExtractionWetRoom, string>;
const record = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);
const named = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0;

export function severalOf(v: { kind: string } | null | undefined): CompactSeveralExtractions | undefined {
  return (v as FirstOfSeveral | null | undefined)?.several;
}

/** A list with another kind of system in it. Its fields are unknown here, so this comes before the check of the fields. */
export function mixedExtractionReasons(v: unknown): Reason[] {
  if (!record(v) || v.kind !== SEVERAL_EXTRACTIONS || !Array.isArray(v.systems)) return [];
  return v.systems.flatMap((system: unknown, index): Reason[] => {
    const inputPath = `ventilation.systems[${index}]`;
    if (!record(system)) return [{ inputPath, message: 'Declare the system with its rooms, flows, ducts and fan.' }];
    if (system.kind === 'FIXED_SINGLE_FLOW') return [];
    return [{ inputPath: inputPath + '.kind', message: typeof system.kind === 'string' && system.kind.startsWith('ASSESSED_HYGRO')
      ? 'A humidity-controlled system cannot stand beside another one. Its evaluation gives the flow and the air inlets for all wet rooms of the dwelling, and no page of the method says how to add a second system to them.'
      : system.kind === SUPPLY_FLOW ? 'A system that blows air in cannot stand in this list of extraction systems. A house with only supply has the kind FIXED_SUPPLY_FLOW. A house with supply and extraction has the kind FIXED_DOUBLE_FLOW.'
        : 'Each system must be fixed extraction: FIXED_SINGLE_FLOW.' }];
  });
}

/** Replace the list by its first system with the list beside it, so that the whole library sees one kind of fixed extraction. */
export function placeSeveralExtractions(v: CompactVentilation): { ventilation: CompactVentilation } | { reasons: Reason[] } {
  if (v?.kind !== SEVERAL_EXTRACTIONS) return { ventilation: v };
  const reasons = mixedExtractionReasons(v), systems: unknown = v.systems;
  if (!Array.isArray(systems) || systems.length < 2) {
    reasons.push({ inputPath: 'ventilation.systems', message: 'List at least two extraction systems. One system has the kind FIXED_SINGLE_FLOW.' });
  }
  if (reasons.length > 0) return { reasons };
  const { productReference, extract, fans } = v.systems[0]!, { basis, wetRoomInventory, inlets } = v;
  const first: FirstOfSeveral = { kind: 'FIXED_SINGLE_FLOW', basis, wetRoomInventory, productReference, extract, fans, inlets, several: v };
  return { ventilation: first };
}

function validateRooms({ systems, wetRoomInventory: rooms }: CompactSeveralExtractions): Reason[] {
  const reasons: Reason[] = [], served = new Map<string, number>();
  systems.forEach(({ serves }, index) => {
    const inputPath = `ventilation.systems[${index}].serves`;
    if (!Array.isArray(serves) || serves.length === 0) {
      reasons.push({ inputPath, message: 'List the wet rooms of this system, one entry each.' });
      return;
    }
    serves.forEach((room, at) => {
      if (Object.hasOwn(ROOMS, room)) served.set(room, (served.get(room) ?? 0) + 1);
      else reasons.push({ inputPath: `${inputPath}[${at}]`, message: `Name a kind of wet room: ${Object.keys(ROOMS).join(', ')}.` });
    });
  });
  if (reasons.length > 0 || !record(rooms)) return reasons;
  const present: Record<ExtractionWetRoom, number> = { KITCHEN: 1, BATHROOM_WITH_WC: rooms.numberOfBathroomsWithWc,
    BATHROOM_WITHOUT_WC: rooms.numberOfBathroomsWithoutWc, SEPARATE_WC: rooms.numberOfSeparateWcs, OTHER_WET_ROOM: rooms.numberOfOtherWetRooms };
  for (const [room, name] of Object.entries(ROOMS)) {
    const has = present[room as ExtractionWetRoom], count = served.get(room) ?? 0;
    if (count !== has) reasons.push({ inputPath: 'ventilation.systems',
      message: `Each wet room belongs to exactly one system. The dwelling has ${has} × ${name}, and the systems together serve ${count}.` });
  }
  return reasons;
}

function validateSystem({ extract }: CompactExtractionSystem, path: string, shabM2: number): Reason[] {
  const reasons: Reason[] = [], { baseFlowM3PerHour: base, peakFlowM3PerHour: peak, ducts } = extract ?? {};
  if (base > peak) reasons.push({ inputPath: path + '.extract.peakFlowM3PerHour', message: `The high flow, ${peak} m³/h, is below the normal flow of ${base} m³/h.` });
  if (ducts?.kind === 'DECLARED' && ducts.airtightnessTestAtReception !== 'PERFORMED') reasons.push({ inputPath: path + '.extract.ducts',
    message: 'Ducts of your own, also none at all, ask for an airtightness test at completion (note 6, p. 339). Without a test a fan in the wall takes its part of the default ducts: CONVENTIONAL_SINGLE_MOUTH.' });
  if (ducts?.kind === 'CONVENTIONAL_SINGLE_MOUTH' && ducts.dwellingShab !== shabM2) reasons.push({ inputPath: path + '.extract.ducts.dwellingShab',
    message: 'Give the living area of the whole dwelling. The systems share its default ducts by their normal flows.' });
  return reasons;
}

/**
 * Every check of the list. `validateOne` checks a dwelling with one system. It sees each system with one flow, because the
 * two flows are compared here.
 */
export function validateSeveralExtractions(v: CompactSeveralExtractions, shabM2: number,
  validateOne: (one: CompactFixedSingleFlowVentilation) => Reason[]): Reason[] {
  const { basis, wetRoomInventory, inlets, systems } = v, ids = systems.map(({ id }) => id);
  const reasons = [...validateRooms(v), ...systems.flatMap((system, index) => {
    const path = `ventilation.systems[${index}]`, { id, productReference, extract, fans } = system;
    const identity = named(id) && ids.indexOf(id) === index ? []
      : [{ inputPath: path + '.id', message: 'Give each system a name that no other system has.' }];
    const own = validateSystem(system, path, shabM2);
    const usual = validateOne({ kind: 'FIXED_SINGLE_FLOW', basis, wetRoomInventory, inlets, productReference, fans,
      extract: record(extract) ? { ...extract, peakFlowM3PerHour: Number.isFinite(extract.peakFlowM3PerHour) ? extract.baseFlowM3PerHour : extract.peakFlowM3PerHour } : extract })
      .map(({ inputPath, message }) => ({ message, inputPath: inputPath.replace(/^ventilation\.(?=extract|fans|productReference)/, path + '.') }))
      .filter(({ inputPath }) => inputPath !== path + '.extract' || own.length === 0);
    return [...identity, ...own, ...usual];
  })];
  // Every system is checked with the rooms and the inlets of the dwelling. One report of them is enough.
  return reasons.filter((reason, index) => reasons.findIndex(({ inputPath, message }) => inputPath === reason.inputPath && message === reason.message) === index);
}

export const extractionSystemId = (buildingId: string, id: string) => `${buildingId}-${id}`;

/** The systems of the list in the form of the calculation. The first one becomes the system, the others stand beside it. */
export function authorSeveralExtractions(one: DhSingleFlowExtractionSystem, several: CompactSeveralExtractions, buildingId: string): DhSingleFlowExtractionSystem {
  const units = several.systems.map((system): DhExtractionUnit => {
    const systemId = extractionSystemId(buildingId, system.id), { extract, fans } = system;
    return { systemId,
      extract: { ...one.extract, systemId, mouthId: `${systemId}-extract`, baseFlow: cubicMetersPerHour(extract.baseFlowM3PerHour),
        peakFlow: cubicMetersPerHour(extract.peakFlowM3PerHour), overrun: extract.overrun, leakageClass: extract.leakageClass, ducts: extract.ducts },
      fans: { extractBaseW: fans.baseW, extractPeakW: fans.peakW, peakHoursPerWeek: fans.peakHoursPerWeek } };
  });
  const [first, ...otherSystems] = units;
  return { ...one, ...first, otherSystems };
}

/** What the report says of each system: path in the request, source and description. */
export function severalExtractionAssumptions(v: { kind: string }, system: DhSingleFlowExtractionSystem | { kind: string }, componentPath: string):
  ReadonlyArray<readonly [string, string, string]> {
  const several = severalOf(v);
  if (several === undefined) return [];
  const units = [system as DhSingleFlowExtractionSystem, ...(system as DhSingleFlowExtractionSystem).otherSystems ?? []];
  return several.systems.flatMap(({ id, serves, productReference, extract, fans }, index) => {
    const path = `${componentPath}.system` + (index === 0 ? '' : `.otherSystems[${index - 1}]`), unit = units[index]!;
    const { hoursPerWeek } = resolveFixedSfPeakDuration(fans.peakHoursPerWeek,
      { kind: 'FIXED_RESIDENTIAL_SINGLE_FLOW_EXTRACTION', usage: 'INDIVIDUAL_HOUSE', groupId: unit.extract.groupId, ...unit });
    const rooms = Object.entries(ROOMS).flatMap(([room, name]) => {
      const count = serves.filter(one => one === room).length;
      return count === 0 ? [] : [count === 1 ? name : `${count} × ${name}`];
    }).join(', ');
    return [
      [path + '.extract', extract.flowReference, `Extraction ${id}, for: ${rooms}. Normal flow ${extract.baseFlowM3PerHour} m³/h, high flow ${extract.peakFlowM3PerHour} m³/h for ${hoursPerWeek} h a week (AMB-156).` +
        (extract.ducts.kind === 'CONVENTIONAL_SINGLE_MOUTH' ? ' It has its part of the default ducts of the dwelling, by normal flow (AMB-155).' : '')],
      [path + '.fans', `${productReference}. ${fans.reference}`, `Fan of ${id}: ${fans.baseW} W, and ${fans.peakW} W at the high flow.` +
        (typeof fans.peakHoursPerWeek === 'object' && fans.peakHoursPerWeek.control === 'HUMIDITY_SWITCH'
          ? ' A humidity switch without an assessment has the default hours of Table 57 (AMB-157).' : '')]
    ] as const;
  });
}
