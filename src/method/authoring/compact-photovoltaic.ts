/**
 * REQ-086/087. The compact installation has one photovoltaic field and one inverter.
 * Declare N·Pc (kWp), N, S, technology (Tableau 328), β and α, far masks, installation
 * facts (J 2014 / J 2026), source and basis. The field may be mounted at a different
 * angle from the roof, so tilt and azimuth are independent inputs.
 *
 * The caller selects the status of Pc, μ and NOCT (§12.3.3.1, A 49749–49781),
 * C_T (A 49878–49884), PACnom (A 49945) and ηOND (A 49947–49964).
 * The assembler records each choice with its source in provenance.photovoltaic.elections
 * and supplies field and inverter IDs and the chapter 12 module kind.
 */
import { assessBuildingPhotovoltaicInstallation, type BuildingPhotovoltaicInstallation, type PhotovoltaicFarMasks,
  type PhotovoltaicInverter, type PhotovoltaicNoct, type PhotovoltaicPeakPower, type PhotovoltaicRearConfinement,
  type PhotovoltaicTechnology, type PhotovoltaicTemperatureCoefficient } from '../core/generation/photovoltaic-field.js';
import { type ComposedRequestOutcome } from './compose-residential-request.js';

/** The caller's single roof field and its one inverter. */
export interface CompactPhotovoltaic {
  /**
   * Guaranteed total N × Pc in kWp. Tableau 327 defines Pc per module as
   * « puissance crête nominale garantie d'un module en condition STC »
   * after the x % tolerance (A 49701).
   */
  peakPowerKwp: number;
  /** N (Tableau 327, min 1). Pc per module = 1000 × peakPowerKwp / moduleCount. */
  moduleCount: number;
  /** S « Surface ensoleillée du module en œuvre », m² per module (Tableau 327; no conventional value). */
  moduleSunlitAreaM2: number;
  /** Tableau 328 technology (selects μ_util_min and Γ). */
  technology: PhotovoltaicTechnology;
  /** §12.3.3.1 status of the entered Pc (A 49749–49768); every status keeps the entered value. */
  peakPowerStatus: PhotovoltaicPeakPower['status'];
  temperatureCoefficient: PhotovoltaicTemperatureCoefficient;
  noct: PhotovoltaicNoct;
  /** C_T (A 49878–49884); `SOURCE_DEFAULT_CONFINED` elects « Valeur par défaut : δ=2 ». */
  rearConfinement: PhotovoltaicRearConfinement;
  /** β, Tableau 326: 0° horizontal facing up … 90° vertical. Required (see the module note). */
  tiltDeg: number;
  /** α, Tableau 326 convention: 0° South, 90° West, 180° North, 270° East. Required (see the module note). */
  azimuthDeg: number;
  /** Far masks only; near masks do not apply to a PV field (§3.2.1, A 1085). NO_FAR_MASK carries its source. */
  farMasks: PhotovoltaicFarMasks;
  /** J 2026 building-supported field (project/parcel sharing, Eq2525, is refused). */
  attribution: BuildingPhotovoltaicInstallation['attribution'];
  /** J 2014 grid-connected field (off-grid fields are not taken into account). */
  gridConnection: BuildingPhotovoltaicInstallation['gridConnection'];
  /** J 2014 field in the building permit. */
  buildingPermit: BuildingPhotovoltaicInstallation['buildingPermit'];
  /** The field's one inverter (S1_PV_installation assembly); the route names it. */
  inverter: Omit<PhotovoltaicInverter, 'inverterId'> & { source: string };
  /** Attribution of the module operands and the installation facts. */
  source: string;
  /** Panels are the caller's actual declaration; they are not reference equipment. */
  basis: 'ACTUAL_DECLARATION';
}

export interface CompactPhotovoltaicElection {
  inputPath: string;
  outputPath: string;
  election: string;
  anchors: readonly string[];
}
/** Field and inverter provenance is present only for a declared photovoltaic installation. */
export interface CompactPhotovoltaicProvenance {
  fieldId: string;
  inverterId: string;
  elections: CompactPhotovoltaicElection[];
}

const PV_PATH = 'photovoltaic';
const PV_KEYS = ['peakPowerKwp', 'moduleCount', 'moduleSunlitAreaM2', 'technology', 'peakPowerStatus',
  'temperatureCoefficient', 'noct', 'rearConfinement', 'tiltDeg', 'azimuthDeg', 'farMasks', 'attribution',
  'gridConnection', 'buildingPermit', 'inverter', 'source', 'basis'] as const;
const PV_INVERTER_KEYS = ['acNominalPower', 'efficiency', 'source'] as const;
/** Paths the route writes (identifiers, the one admitted component kind, the assembled public shape). */
const PV_ROUTE_WRITTEN: Readonly<Record<string, string>> = {
  [`${PV_PATH}.kind`]: 'The route writes kind BUILDING_PHOTOVOLTAIC.',
  [`${PV_PATH}.fields`]: 'A compact house accepts one photovoltaic field. Multiple fields require an expanded installation declaration.',
  [`${PV_PATH}.fieldId`]: 'The route names the field.',
  [`${PV_PATH}.moduleKind`]: 'The route writes moduleKind PHOTOVOLTAIC_MODULES, the only admitted ch. 12 component.',
  [`${PV_PATH}.peakPower`]: 'Declare peakPowerKwp (installed N·Pc) and peakPowerStatus; the route writes the per-module Pc.',
  [`${PV_PATH}.localElectricityProduction`]: 'The route selects localElectricityProduction PHOTOVOLTAIC with the field.',
  [`${PV_PATH}.inverter.inverterId`]: 'The route names the inverter.',
};
const NEAR_MASK_MESSAGE = '« Les masques proches ne sont applicables que sur les parois opaques, les ponts thermiques, les baies ' +
  'et les parois vitrées d\'espace tampon verticaux » (Annexe III §3.2.1, A 1085): a photovoltaic field takes far masks only.';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
const named = (value: unknown) => typeof value === 'string' && value.trim().length > 0;

/** Pc per module (W) from the installed peak power: Tableau 327 Pc is a module value, N·Pc the field's. */
export function compactPhotovoltaicModulePeakPowerW(pv: Pick<CompactPhotovoltaic, 'peakPowerKwp' | 'moduleCount'>): number {
  return 1000 * pv.peakPowerKwp / pv.moduleCount;
}

/** The public installation the compact block stands for, with route-named identifiers. */
function publicInstallation(pv: CompactPhotovoltaic, buildingId: string): BuildingPhotovoltaicInstallation {
  const clone = <T>(value: T): T => globalThis.structuredClone(value);
  return { kind: 'BUILDING_PHOTOVOLTAIC', attribution: pv.attribution, gridConnection: pv.gridConnection,
    buildingPermit: pv.buildingPermit, fields: [{ fieldId: `${buildingId}-pv-field`, moduleKind: 'PHOTOVOLTAIC_MODULES',
      technology: pv.technology, moduleCount: pv.moduleCount,
      peakPower: { status: pv.peakPowerStatus, valueW: compactPhotovoltaicModulePeakPowerW(pv) },
      temperatureCoefficient: clone(pv.temperatureCoefficient), noct: clone(pv.noct),
      moduleSunlitAreaM2: pv.moduleSunlitAreaM2, rearConfinement: pv.rearConfinement,
      tiltDeg: pv.tiltDeg, azimuthDeg: pv.azimuthDeg, farMasks: clone(pv.farMasks),
      inverter: { inverterId: `${buildingId}-pv-inverter`, acNominalPower: clone(pv.inverter.acNominalPower),
        efficiency: clone(pv.inverter.efficiency) } }] };
}

/** A public refusal path (relative to `thc.photovoltaic`) at the compact input's own path. */
function compactPath(publicPath: string): string {
  const rest = publicPath.replace(/^\.fields\[0\]/, '');
  if (rest === '.peakPower.valueW') return `${PV_PATH}.peakPowerKwp`;
  if (rest === '.peakPower' || rest === '.peakPower.status') return `${PV_PATH}.peakPowerStatus`;
  if (rest.startsWith('.fields')) return PV_PATH; // unreachable with the one route-authored field
  return `${PV_PATH}${rest}`;
}

/**
 * Check field and inverter keys, masks and compact inputs before validating
 * the expanded installation. Report failures at the corresponding compact paths.
 */
export function validateCompactPhotovoltaic(value: unknown): Array<{ inputPath: string; message: string }> {
  const reasons: Array<{ inputPath: string; message: string }> = [];
  const need = (condition: boolean, inputPath: string, message: string) => {
    if (!condition) reasons.push({ inputPath, message });
  };
  if (!isRecord(value)) return [{ inputPath: PV_PATH, message: 'Declare the photovoltaic field as an object, or omit it.' }];
  const closed = (record: Record<string, unknown>, path: string, allowed: readonly string[]) => {
    for (const key of Object.keys(record).filter(key => !allowed.includes(key))) {
      const keyPath = `${path}.${key}`;
      reasons.push({ inputPath: keyPath, message: PV_ROUTE_WRITTEN[keyPath] ??
        (key === 'nearMasks' || key === 'nearMask' ? NEAR_MASK_MESSAGE : 'Unknown photovoltaic field.') });
    }
    for (const key of allowed.filter(key => record[key] === undefined))
      reasons.push({ inputPath: `${path}.${key}`, message: `Supply ${key} explicitly; it has no conventional value.` });
  };
  closed(value, PV_PATH, PV_KEYS);
  const inverter = value.inverter;
  if (inverter !== undefined) {
    need(isRecord(inverter), `${PV_PATH}.inverter`, 'Declare the inverter as an object.');
    if (isRecord(inverter)) {
      closed(inverter, `${PV_PATH}.inverter`, PV_INVERTER_KEYS);
      if (inverter.source !== undefined) need(named(inverter.source), `${PV_PATH}.inverter.source`, 'Attribute the inverter operands.');
    }
  }
  if (value.peakPowerKwp !== undefined) need(typeof value.peakPowerKwp === 'number' && Number.isFinite(value.peakPowerKwp) &&
    value.peakPowerKwp > 0, `${PV_PATH}.peakPowerKwp`, 'Declare the installed peak power N·Pc as a finite positive kWp.');
  if (value.moduleCount !== undefined) need(Number.isSafeInteger(value.moduleCount) && (value.moduleCount as number) >= 1,
    `${PV_PATH}.moduleCount`, 'N must be a positive integer (Tableau 327 min 1).');
  if (value.source !== undefined) need(named(value.source), `${PV_PATH}.source`, 'Attribute the module operands.');
  if (value.basis !== undefined) need(value.basis === 'ACTUAL_DECLARATION', `${PV_PATH}.basis`,
    'Panels are the caller\'s actual declaration (basis ACTUAL_DECLARATION); the reference-equipment labelling does not cover them.');
  if (reasons.length > 0) return reasons;
  // Check product statuses, far masks, bounds and inverter cases.
  return assessBuildingPhotovoltaicInstallation(publicInstallation(value as unknown as CompactPhotovoltaic, 'compact'))
    .map(refused => ({ inputPath: compactPath(refused.inputPath), message: refused.message }));
}

type PhotovoltaicAuthoringProvenance = { sourceDerivations: Array<{ inputPath: string; outputPath: string; rule: string }>;
    actualDeclarations: string[] };

const PC_STATUS_ANCHOR = 'Annexe III §12.3.3.1 (A 49749–49781): certified « saisie directe » ×1; justified 0,9·Pc; ' +
  'declared 0,8·Pc; « Valeur par défaut … L\'entrée d\'une valeur de puissance, Pc, est obligatoire. 0.8* Pc saisie »';
const MU_NOCT_STATUS_ANCHOR = 'Annexe III §12.3.3.1 (A 49749–49781): justified ×1,10; declared Max(1,20·x; x_util_min); ' +
  'default 1,20·μ_util_min (A 49776) and 1,20·NOCT_util_min, NOCT_util_min = 40 °C (A 49778)';

/** Build the validated field and record its input sources, status decisions and units. */
function authoredPhotovoltaic(buildingId: string, pv: CompactPhotovoltaic, componentPath: string) {
  const installation = publicInstallation(pv, buildingId);
  const field = installation.fields[0];
  const out = 'thc.photovoltaic.fields[0]';
  const assumption = (operand: string, source: string) => ({ inputPath: `${componentPath}.installation.${operand}`, componentId: field.fieldId,
    basis: 'SOURCE_DECLARATION' as const, source,
    description: `Selected attributable operand at thc.photovoltaic.${operand}; free text is not certification.` });
  const assumptions = [
    ...['attribution', 'gridConnection', 'buildingPermit'].map(key => assumption(key, pv.source)),
    ...['technology', 'moduleCount', 'peakPower', 'temperatureCoefficient', 'noct', 'moduleSunlitAreaM2', 'rearConfinement',
      'tiltDeg', 'azimuthDeg'].map(key => assumption(`fields[0].${key}`, pv.source)),
    assumption('fields[0].farMasks', pv.farMasks.kind === 'NO_FAR_MASK' ? pv.farMasks.source : pv.source),
    assumption('fields[0].inverter', pv.inverter.source)];
  const elections: CompactPhotovoltaicElection[] = [
    { inputPath: `${PV_PATH}.peakPowerStatus`, outputPath: `${out}.peakPower.status`, election: pv.peakPowerStatus,
      anchors: [PC_STATUS_ANCHOR] },
    { inputPath: `${PV_PATH}.temperatureCoefficient.status`, outputPath: `${out}.temperatureCoefficient.status`,
      election: pv.temperatureCoefficient.status, anchors: [MU_NOCT_STATUS_ANCHOR] },
    { inputPath: `${PV_PATH}.noct.status`, outputPath: `${out}.noct.status`, election: pv.noct.status,
      anchors: [MU_NOCT_STATUS_ANCHOR] },
    { inputPath: `${PV_PATH}.rearConfinement`, outputPath: `${out}.rearConfinement`, election: pv.rearConfinement,
      anchors: ['Annexe III §12.3.3.2 « Définition de C_T » (A 49878–49884): libre δ=1, confiné δ=2, autre δ=1,5, ' +
        '« Valeur par défaut : δ=2 »'] },
    { inputPath: `${PV_PATH}.inverter.acNominalPower.kind`, outputPath: `${out}.inverter.acNominalPower.kind`,
      election: pv.inverter.acNominalPower.kind,
      anchors: ['Annexe III §12.4.3 (A 49945): « Si l\'utilisateur ne connait pas P_AC nom … P_AC NOM = 0.8 × N × Pc »'] },
    { inputPath: `${PV_PATH}.inverter.efficiency.kind`, outputPath: `${out}.inverter.efficiency.kind`,
      election: pv.inverter.efficiency.kind,
      anchors: ['Annexe III §12.4.3 (A 49947–49964): cas 1 ηONDBASE 0,9 (Tableau 330), cas 2 ηEU, cas 3 courbe CEI61683'] }];
  return { installation, assumptions,
    sourceDerivations: [
        { inputPath: `${PV_PATH}.peakPowerKwp`, outputPath: `${out}.peakPower.valueW`,
          rule: 'Tableau 327 Pc is per module: Pc = 1000 × peakPowerKwp / moduleCount (installed N·Pc)' },
        { inputPath: PV_PATH, outputPath: 'thc.installedUses.localElectricityProduction',
          rule: 'REQ-087: PHOTOVOLTAIC is selected exactly when thc.photovoltaic is declared' }],
    actualDeclarations: [PV_PATH],
    photovoltaic: { fieldId: field.fieldId, inverterId: field.inverter.inverterId, elections } };
}

/** Author the photovoltaic component once, preserving declaration, claim order and provenance. */
export function withCompactGraphPhotovoltaic<T extends { graph: ComposedRequestOutcome; provenance: PhotovoltaicAuthoringProvenance }>(
  outcome: T, pv: CompactPhotovoltaic): T {
  if (outcome.graph.status !== 'composed') return outcome;
  const request = outcome.graph.request;
  const authored = authoredPhotovoltaic(request.building.id, pv, `installation.components[${request.installation.components.length}]`);
  const component = { id: 'photovoltaic', kind: 'BUILDING_PHOTOVOLTAIC' as const, installation: authored.installation };
  const installation = { ...request.installation, components: [...request.installation.components, component],
    services: { ...request.installation.services, LOCAL_PRODUCTION: component.id } };
  const assumptions = [...request.assumptions, ...authored.assumptions];
  return { ...outcome, graph: { ...outcome.graph,
    request: JSON.parse(JSON.stringify({ ...request, installation, assumptions })) },
    provenance: { ...outcome.provenance,
      sourceDerivations: [...outcome.provenance.sourceDerivations, ...authored.sourceDerivations],
      actualDeclarations: [...outcome.provenance.actualDeclarations, ...authored.actualDeclarations],
      photovoltaic: authored.photovoltaic } };
}
