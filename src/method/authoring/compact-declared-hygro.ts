/** AMB-130/131. Humidity-controlled extraction whose assessed values come from the declaration itself. */
import type { DhAssessedHygroExtractionSystem } from '../core/ventilation/dh-single-flow.js';
import { deriveResidentialBbioHygieneFlows, residentialOutletPeakFlow, type ResidentialDwellingWetRoomInventory,
} from '../core/ventilation/conventional-ventilation-flows.js';
import { PERMEABILITY_FLOW_EXPONENT, PERMEABILITY_REFERENCE_PRESSURE_PA, type GroupLossSurfaces,
} from '../core/ventilation/infiltration-calculator.js';
import { calculateAssessedHygroResidentialMouth } from '../core/ventilation/residential-installed-mouth.js';
import { cubicMetersPerHour } from '../utils/units.js';

export const DECLARED_HYGRO = 'ASSESSED_HYGRO';

/** Values of one layout in a third-party evaluation of the system (Annexe III §6.2.3.1.1.2, p. 332, and Table 58, p. 338). */
export interface CompactDeclaredHygroVentilation {
  kind: 'ASSESSED_HYGRO';
  /** HYGRO_B has humidity-controlled air inlets, HYGRO_A fixed ones. The calculation is the same. */
  type: 'HYGRO_A' | 'HYGRO_B';
  basis: 'ACTUAL_DECLARATION' | 'REFERENCE_EQUIPMENT';
  wetRoomInventory: ResidentialDwellingWetRoomInventory;
  /** Where the values stand. The report shows it. */
  evaluation: { document: string; version: string; table: string; page: string };
  /** The certificate of the installed components, which the evaluation must cover (Table 58). */
  certificationReference: string;
  extract: {
    /** Qvarepspec. */
    equivalentFlowM3PerHour: number;
    /** Qtemp of the mouths in the kitchen and the WCs, plus the hygiene flow of the other wet rooms. */
    peakFlowM3PerHour: number;
    /** Cdep. */
    overrunFactor: number;
    leakageClass: DhAssessedHygroExtractionSystem['extract']['leakageClass'];
    ducts: DhAssessedHygroExtractionSystem['extract']['ducts'];
  };
  /** Smea and r: the inlets of the whole dwelling, taken as one fixed inlet. */
  inlets: { kind: 'FIXED_EXTERIOR'; moduleM3PerHour: number; reverseFlowFactor: number };
  /** Table 57: 7 hours a week with a timer, 14 without, and the sum of the devices when they are linked. */
  fans: { baseW: number; peakW: number; peakHoursPerWeek: number; reference: string };
}

type Reason = { inputPath: string; message: string };
type Need = (condition: boolean, inputPath: string, message: string) => void;
const named = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0;
const nonnegative = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const positive = (value: unknown): value is number => nonnegative(value) && value > 0;
const record = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);
const EVALUATION_FIELDS = ['document', 'version', 'table', 'page'] as const;
const HOURS_PER_WEEK = 168;

export const isDeclaredHygro = (v: { kind: string } | undefined): v is CompactDeclaredHygroVentilation => v?.kind === DECLARED_HYGRO;

/** One line for the report. */
function reference({ evaluation: { document, version, table, page } }: CompactDeclaredHygroVentilation): string {
  return `${document}, version ${version}, table ${table}, page ${page}`;
}

/** The identity and the source of the values: a value without its document is refused. */
function validateSource(v: CompactDeclaredHygroVentilation, need: Need): void {
  need(v.type === 'HYGRO_A' || v.type === 'HYGRO_B', 'ventilation.type', 'Say whether the system is HYGRO_A, with fixed air inlets, or HYGRO_B.');
  need(v.basis === 'ACTUAL_DECLARATION' || v.basis === 'REFERENCE_EQUIPMENT', 'ventilation.basis', 'Say whether the system is actual or reference equipment.');
  const evaluation: unknown = v.evaluation;
  need(record(evaluation), 'ventilation.evaluation', 'Name the evaluation that gives these values: document, version, table and page.');
  if (record(evaluation)) for (const field of EVALUATION_FIELDS)
    need(named(evaluation[field]), `ventilation.evaluation.${field}`, `Give the ${field} of the evaluation as text.`);
  need(named(v.certificationReference), 'ventilation.certificationReference',
    'Name the certificate of the components: Cdep of an evaluation holds for certified components only (Table 58).');
}

/** The rooms must be those of the house, and the peak flow must be able to serve each of them. */
function validateRooms(v: CompactDeclaredHygroVentilation, mainRooms: number, need: Need): void {
  const inventory: unknown = v.wetRoomInventory;
  need(record(inventory) && inventory.numberOfMainRooms === mainRooms, 'ventilation.wetRoomInventory',
    'Declare the wet rooms of the dwelling, with the same number of main rooms as the geometry.');
  if (!record(inventory)) return;
  try {
    deriveResidentialBbioHygieneFlows(v.wetRoomInventory);
  } catch (error) { need(false, 'ventilation.wetRoomInventory', String(error)); return; }
  const least = residentialOutletPeakFlow(v.wetRoomInventory);
  const peak = v.extract?.peakFlowM3PerHour;
  if (positive(peak)) need(peak >= least, 'ventilation.extract.peakFlowM3PerHour',
    `The mouths of these wet rooms must together reach at least ${least} m³/h (Article 3 of the order of 24 March 1982), and the peak flow is ${peak} m³/h. Is it the peak of this layout?`);
}

/** Qvarepspec, peak and hours must leave a normal flow between 0 and the peak (p. 332 and Table 56). */
function validateFlows(v: CompactDeclaredHygroVentilation, need: Need): void {
  const extract: unknown = v.extract, inlets: unknown = v.inlets, fans: unknown = v.fans;
  need(record(extract), 'ventilation.extract', 'Declare the assessed flows, Cdep, the airtightness class and the ducts.');
  need(record(inlets), 'ventilation.inlets', 'Declare the air inlets of the evaluation.');
  need(record(fans), 'ventilation.fans', 'Declare the fan.');
  if (record(inlets)) {
    need(inlets.kind === 'FIXED_EXTERIOR', 'ventilation.inlets.kind', 'Only the equivalent fixed inlet of an evaluation is supported. Self-regulating inlets are not.');
    need(positive(inlets.moduleM3PerHour), 'ventilation.inlets.moduleM3PerHour', 'Give the module of all air inlets together, in m³/h at 20 Pa. It must be above 0.');
    need(nonnegative(inlets.reverseFlowFactor) && inlets.reverseFlowFactor <= 1, 'ventilation.inlets.reverseFlowFactor',
      'Give r between 0 and 1: 1 without an anti-backflow device.');
  }
  if (record(fans)) {
    for (const field of ['baseW', 'peakW'] as const) need(positive(fans[field]), `ventilation.fans.${field}`, 'Give the fan power in W, above 0.');
    need(nonnegative(fans.peakHoursPerWeek) && fans.peakHoursPerWeek < HOURS_PER_WEEK, 'ventilation.fans.peakHoursPerWeek',
      'Give the hours a week at the peak flow, below 168. Table 57 has 7 with a timer and 14 without.');
    need(named(fans.reference), 'ventilation.fans.reference', 'Say where the fan powers come from.');
  }
  if (!record(extract)) return;
  for (const [field, what] of [['equivalentFlowM3PerHour', 'the equivalent flow Qvarepspec in m³/h'], ['peakFlowM3PerHour', 'the peak flow in m³/h'],
    ['overrunFactor', 'Cdep']] as const)
    need(positive(extract[field]), `ventilation.extract.${field}`, `Give ${what} of the evaluation. It must be above 0.`);
  const { equivalentFlowM3PerHour: mean, peakFlowM3PerHour: peak } = extract;
  const hours = record(fans) ? fans.peakHoursPerWeek : undefined;
  if (!positive(mean) || !positive(peak)) return;
  need(mean <= peak, 'ventilation.extract.equivalentFlowM3PerHour', `The equivalent flow, ${mean} m³/h, is a weekly mean and cannot exceed the peak of ${peak} m³/h.`);
  if (nonnegative(hours) && hours < HOURS_PER_WEEK) need(hours * peak <= HOURS_PER_WEEK * mean, 'ventilation.extract.peakFlowM3PerHour',
    `${hours} hours a week at ${peak} m³/h already move more air than the equivalent flow of ${mean} m³/h over the week, which leaves a normal flow below 0.`);
}

/** Every check that needs the declaration alone. Unknown fields are refused by the check of the whole declaration. */
export function validateDeclaredHygro(v: CompactDeclaredHygroVentilation, mainRooms: number, shabM2: number): Reason[] {
  const reasons: Reason[] = [];
  const need: Need = (condition, inputPath, message) => { if (!condition) reasons.push({ inputPath, message }); };
  validateSource(v, need);
  validateRooms(v, mainRooms, need);
  validateFlows(v, need);
  const { ducts, leakageClass } = v.extract ?? {};
  need(['A', 'B', 'C', 'DEFAULT'].includes(leakageClass), 'ventilation.extract.leakageClass', 'Choose the airtightness class of the ducts: A, B, C or DEFAULT.');
  need(record(ducts), 'ventilation.extract.ducts', 'Declare the ducts: the default area or your own.');
  if (ducts?.kind === 'CONVENTIONAL_SINGLE_MOUTH') need(ducts.dwellingShab === shabM2, 'ventilation.extract.ducts.dwellingShab',
    'The default ducts take the living area of the geometry.');
  if (reasons.length === 0) try {
    calculateAssessedHygroResidentialMouth(authorDeclaredHygro(v, 'check', 'check').system.extract);
  } catch (error) { need(false, 'ventilation.extract.ducts', String(error)); }
  return reasons;
}

/**
 * AMB-131. A module is a flow at 20 Pa (Table 21 and Figure 21). At that pressure the inlets and the leaks of the
 * envelope (Eqs. 150 and 151) must let in the mean flow that leaves. The inlets alone need not.
 */
export function refuseDeclaredHygroInlets(v: { kind: string }, q4PaSurf: number, surfaces: () => GroupLossSurfaces): Reason[] {
  if (!isDeclaredHygro(v)) return [];
  const { facadeAreaM2, roofAreaM2 } = surfaces();
  const leaks = q4PaSurf * (facadeAreaM2 + roofAreaM2) * (20 / PERMEABILITY_REFERENCE_PRESSURE_PA) ** PERMEABILITY_FLOW_EXPONENT;
  const enters = v.inlets.moduleM3PerHour + leaks, leaves = v.extract.overrunFactor * v.extract.equivalentFlowM3PerHour;
  return enters >= leaves ? [] : [{ inputPath: 'ventilation.inlets.moduleM3PerHour',
    message: `At 20 Pa the inlets and the leaks of this house let in ${enters.toFixed(1)} m³/h, less than the ${leaves.toFixed(1)} m³/h that is extracted. Check the module of the inlets.` }];
}

/** The installed system of Th-C and Th-D. Bbio keeps the conventional flow of the wet rooms. */
export function authorDeclaredHygro(v: CompactDeclaredHygroVentilation, buildingId: string, groupId: string) {
  const { equivalentFlowM3PerHour: mean, peakFlowM3PerHour: peak, overrunFactor, leakageClass, ducts } = v.extract;
  const { baseW, peakW, peakHoursPerWeek } = v.fans;
  const systemId = `${buildingId}-hygro`, source = reference(v), assessmentId = `${v.type}: ${source}`;
  const system: DhAssessedHygroExtractionSystem = {
    kind: 'ASSESSED_HYGRO_RESIDENTIAL_SINGLE_FLOW_EXTRACTION', systemId, groupId, usage: 'INDIVIDUAL_HOUSE',
    extract: { groupId, systemId, mouthId: `${systemId}-extract`, usage: 'INDIVIDUAL_HOUSE', systemKind: 'SINGLE_FLOW',
      direction: 'EXTRACT', leakageClass, ducts,
      assessment: { id: assessmentId, certification: 'CERTIFIED_HYGRO_COVERED_BY_ASSESSMENT',
        equivalentFlow: cubicMetersPerHour(mean), peakFlow: cubicMetersPerHour(peak), peakHoursPerWeek, overrunFactor,
        installedCompositionReference: v.certificationReference, durationReference: v.fans.reference, inletCharacteristicReference: source } },
    fans: { extractBaseW: baseW, extractPeakW: peakW, peakHoursPerWeek },
    extras: { mechanicalSupply: 'NONE', heatRecovery: 'NONE', exhaustAirRecovery: 'NONE',
      climaticWell: 'NONE', hydraulicWell: 'NONE', mechanicalOverventilation: 'NONE', recirculation: 'NONE' },
  };
  return { systemId, system,
    airInlets: { kind: 'fixed-exterior' as const, usage: 'INDIVIDUAL_HOUSE' as const, groupId,
      module: cubicMetersPerHour(v.inlets.moduleM3PerHour), reverseFlowFactor: v.inlets.reverseFlowFactor },
    assessedVentilationYear: { assessmentId, applicability: 'FULL_EVALUATED_YEAR' as const, applicabilityReference: source,
      fanPowerReference: v.fans.reference, inletCharacteristicReference: source, inletTopology: 'fixed-exterior' as const },
    assessed: { assessedFlowM3PerHour: mean, assessedPeakM3PerHour: peak,
      assessedBaseM3PerHour: (HOURS_PER_WEEK * mean - peakHoursPerWeek * peak) / (HOURS_PER_WEEK - peakHoursPerWeek) } };
}

/** What the report says of these values and their source: path in the request, source and description. */
export function declaredHygroAssumptions(v: { kind: string }, componentPath: string): ReadonlyArray<readonly [string, string, string]> {
  if (!isDeclaredHygro(v)) return [];
  const source = reference(v), { equivalentFlowM3PerHour, peakFlowM3PerHour, overrunFactor } = v.extract;
  return [
    [`${componentPath}.system.extract.assessment`, source,
      `Assessed values of a ${v.type} system: equivalent flow ${equivalentFlowM3PerHour} m³/h, peak ${peakFlowM3PerHour} m³/h, Cdep ${overrunFactor}.`],
    [`${componentPath}.airInlets`, source,
      `Assessed air inlets as one fixed inlet: ${v.inlets.moduleM3PerHour} m³/h at 20 Pa, r ${v.inlets.reverseFlowFactor}.`],
    [`${componentPath}.system.extract.assessment.certification`, v.certificationReference, 'Certified components covered by the evaluation.'],
    [`${componentPath}.system.fans`, v.fans.reference, 'Fan powers and hours a week at the peak flow.'],
  ];
}
