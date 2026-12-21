/** REQ-100: explicit JSON transport for the selected pellet/B/bath family. */
import type { CompactDirectJouleInput, CompactVentilation, CompactNativeFamilyResult } from './compact-residential.js';
import type { ResidentialEquipment, ResidentialEvaluationWeather } from './residential-evaluation-types.js';
import { validateCompactPhotovoltaic, withCompactGraphPhotovoltaic, type CompactPhotovoltaic } from './compact-photovoltaic.js';
import { capturePelletOwnData } from '../core/generation/pellet-own-data.js';
import { preparePelletComplementaryHeating, requirePelletHeatingCheckpoint, PELLET_COMPLEMENTARY_TOPOLOGY, PELLET_COMPLEMENTARY_STORAGE_TOPOLOGY, PELLET_COMPLEMENTARY_CET_TOPOLOGY, type PelletComplementaryTopology, isPelletComplementaryTopology, type PelletHeatingCheckpoint, type PelletComplementaryHeatingInstallation } from '../simulation/pellet-complementary-heating.js';
import type { PelletStoveWithElectricComplementComponent } from '../composition/installation-graph.js';
import type { ComposedFamily } from './compose-residential-request.js';

export interface CompactPelletComplementaryInstallation {
  readonly kind: PelletComplementaryTopology;
  readonly pelletHeatingInstallation: PelletComplementaryHeatingInstallation;
  /** Actual room-level IDs corresponding to the separately declared ground/upper useful surfaces of a bare occupied gable. */
  readonly levelBindings?: { readonly groundLevelId: string; readonly upperLevelId: string; readonly source: string };
  readonly heatingProgramming: CompactDirectJouleInput['installation']['heatingProgramming'];
  readonly ecsEmitter: CompactDirectJouleInput['installation']['ecsEmitter'];
  readonly domesticHotWater: CompactDirectJouleInput['installation']['domesticHotWater'];
  readonly source: string;
  readonly basis: 'ACTUAL_DECLARATION' | 'REFERENCE_EQUIPMENT';
}
export interface CompactPelletComplementaryInitial {
  readonly thC: { readonly checkpoint: PelletHeatingCheckpoint; readonly source: string };
  readonly thD: { readonly checkpoint: PelletHeatingCheckpoint; readonly source: string };
}
export interface CompactPelletComplementaryInput extends Omit<CompactDirectJouleInput,
  'installation' | 'initial' | 'ventilation' | 'ceilingFan' | 'ceilingFanEnsemble' | 'photovoltaic'> {
  readonly installation: CompactPelletComplementaryInstallation;
  readonly ventilation: CompactVentilation;
  readonly ceilingFan?: never;
  readonly ceilingFanEnsemble?: never;
  readonly photovoltaic?: CompactPhotovoltaic;
  readonly initial: Omit<CompactDirectJouleInput['initial'], 'operatingWaterC' | 'pairedJouleHeating'> & {
    readonly pelletHeating: CompactPelletComplementaryInitial;
    readonly operatingWaterC?: never;
    readonly pairedJouleHeating?: never;
  };
}
function pelletEcsSelection(kind: CompactPelletComplementaryInstallation['domesticHotWater']['kind']): ResidentialEquipment['domesticHotWater'] {
  return kind === 'STORAGE' ? 'DIRECT_JOULE_STORAGE' : kind === 'HEAT_PUMP_STORAGE' ? 'HEAT_PUMP_STORAGE' : 'INSTANTANEOUS_JOULE';
}
function named(value: unknown): value is string { return typeof value === 'string' && value.trim().length > 0; }

/** Build shared house inputs, then install the stove and electric complement before evaluation or attribution. */
export function authorCompactPelletComplementary(input: CompactPelletComplementaryInput, weather: ResidentialEvaluationWeather,
  authorEnvelopeAndEcs: (base: CompactDirectJouleInput, weather: ResidentialEvaluationWeather) => CompactNativeFamilyResult): CompactNativeFamilyResult {
  const invalid = (inputPath: string, message: string): Extract<CompactNativeFamilyResult, { status: 'invalid' }> => ({ status: 'invalid', reasons: [{ inputPath, message }] });
  try { input = capturePelletOwnData(input, 'compact'); }
  catch (error) { return invalid('installation', error instanceof Error ? error.message : String(error)); }
  const i = input.installation;
  if (!isPelletComplementaryTopology(i.kind) ||
      !((i.kind === PELLET_COMPLEMENTARY_TOPOLOGY && i.domesticHotWater?.kind === 'INSTANTANEOUS') ||
        (i.kind === PELLET_COMPLEMENTARY_STORAGE_TOPOLOGY && i.domesticHotWater?.kind === 'STORAGE') ||
        (i.kind === PELLET_COMPLEMENTARY_CET_TOPOLOGY && i.domesticHotWater?.kind === 'HEAT_PUMP_STORAGE')) ||
      input.ceilingFan !== undefined || input.ceilingFanEnsemble !== undefined || !named(i.source) ||
      !['ACTUAL_DECLARATION', 'REFERENCE_EQUIPMENT'].includes(i.basis)) {
    return invalid('installation', 'Pellet compact authoring requires the complete sourced actual-owner room/emitter/stove installation, explicitly selected independent instantaneous/storage/CET ECS, actual ventilation and absent cooling/fans.');
  }
  if (input.photovoltaic !== undefined) {
    const issues = validateCompactPhotovoltaic(input.photovoltaic);
    if (issues.length > 0) return { status: 'invalid', reasons: issues };
  }
  let installation: PelletComplementaryHeatingInstallation;
  const descriptor = Object.getOwnPropertyDescriptor(i, 'pelletHeatingInstallation');
  if (!descriptor || !descriptor.enumerable || !('value' in descriptor)) return invalid('installation.pelletHeatingInstallation', 'Pellet installation requires stable own data.');
  const groupId = `${input.id}-part-group`;
  try {
    installation = capturePelletOwnData<PelletComplementaryHeatingInstallation>(descriptor.value, 'installation.pelletHeatingInstallation');
    preparePelletComplementaryHeating(installation, groupId, installation.emitter.groupAreaM2);
  } catch (error) { return invalid('installation.pelletHeatingInstallation', error instanceof Error ? error.message : String(error)); }
  if (installation.basis !== i.basis) return invalid('installation.basis', 'Selected installation and compact source basis must agree.');
  if (!input.geometry || (input.geometry.storeys !== 1 && input.geometry.storeys !== 2))
    return invalid('geometry.storeys', 'Declare the actual one or two heated house levels.');
  const levels = installation.emitter.levelInventory;
  const roomLevelCount = installation.emitter.roomCoverage === 'COMPLETE_SINGLE_LEVEL_ACTUAL_ROOMS' ? 1 : levels?.length;
  if (roomLevelCount !== input.geometry.storeys)
    return invalid('installation.pelletHeatingInstallation.emitter.levelInventory', 'The complete room inventory must describe exactly the actual declared heated house levels.');
  const actualReferences = input.physicalHouse?.levelReferenceSurfaces;
  if (i.levelBindings !== undefined && (actualReferences !== undefined || input.geometry.kind !== 'OCCUPIED_GABLE' || input.geometry.storeys !== 2))
    return invalid('installation.levelBindings', 'Explicit ground/upper room-level bindings belong only to a bare two-level occupied gable; a physical carrier owns its actual level IDs.');
  if (actualReferences !== undefined) {
    if (!levels || levels.length !== actualReferences.length || actualReferences.some(reference =>
      levels.find(level => level.levelId === reference.levelId)?.areaM2 !== reference.shabM2))
      return invalid('installation.pelletHeatingInstallation.emitter.levelInventory', 'Each room-level useful area must match its named physical-house level declaration.');
  } else if (input.geometry.kind === 'OCCUPIED_GABLE' && input.geometry.storeys === 2) {
    const binding = i.levelBindings;
    if (!binding || !named(binding.groundLevelId) || !named(binding.upperLevelId) || !named(binding.source) || binding.groundLevelId === binding.upperLevelId)
      return invalid('installation.levelBindings', 'Attribute the actual room-level IDs belonging to the named ground and upper useful gable surfaces.');
    if (!levels || levels.find(level => level.levelId === binding.groundLevelId)?.areaM2 !== input.geometry.ground.shabM2 ||
        levels.find(level => level.levelId === binding.upperLevelId)?.areaM2 !== input.geometry.upper.shabM2)
      return invalid('installation.levelBindings', 'Named room-level useful areas must match the actual ground and upper gable declarations.');
  }

  const initial = input.initial?.pelletHeating;
  if (!initial || !named(initial.thC?.source) || !named(initial.thD?.source)) {
    return invalid('initial.pelletHeating', 'Declare independent attributed actual-owner startup, carries and undersizing counters in each mode.');
  }
  try {
    requirePelletHeatingCheckpoint(initial.thC.checkpoint, installation, 0, 'TH_C');
    requirePelletHeatingCheckpoint(initial.thD.checkpoint, installation, 0, 'TH_D');
  } catch (error) { return invalid('initial.pelletHeating', error instanceof Error ? error.message : String(error)); }
  // Reuse the envelope, hot-water and room-state constructor with the stove's nominal power.
  const { pelletHeating: _pelletHeating, ...roomInitial } = input.initial;
  void _pelletHeating;
  // Preserve the actual inventory while building the intermediate request.
  const scaffoldScenario: CompactDirectJouleInput['scenario'] = input.scenario.kind === 'ACTUAL'
    ? input.scenario : { ...input.scenario,
      deviations: [...input.scenario.deviations.filter(deviation => deviation.service !== 'heating'),
        ...(input.scenario.actualEquipment.heating === 'DIRECT_JOULE' ? [] : [{ service: 'heating' as const,
          reason: 'Construction-only Joule reference scaffold; replaced by the caller-declared pellet/B/bath family before evaluation.' }])] };
  const base: CompactDirectJouleInput = { ...input, scenario: scaffoldScenario,
    initial: roomInitial, installation: { kind: 'DIRECT_JOULE', source: i.source, basis: i.basis,
      emitter: { ceilingBand: installation.emitter.electricB.ceilingBand, spatialClass: 'C',
        // Replace this emitter with the stove and electric complement before evaluation.
        convectionCategory: 'WALL_RADIANT', temporalControl: 'TOTAL_SHUTOFF', source: i.source },
      heatingGenerator: { nominalPowerW: installation.generators.stove.nominalPowerKW * 1000, source: installation.generators.stove.source },
      heatingProgramming: i.heatingProgramming, ecsEmitter: i.ecsEmitter, domesticHotWater: i.domesticHotWater } };
  const authored = authorEnvelopeAndEcs(base, weather);
  if (authored.status !== 'authored') return authored;
  const native = authored.graph;
  if (native.status !== 'composed') return invalid('installation', native.reason);
  const graph = native.request.installation;
  try { preparePelletComplementaryHeating(installation, groupId, native.request.building.zones[0].groups[0].area); }
  catch (error) { return invalid('installation.pelletHeatingInstallation', error instanceof Error ? error.message : String(error)); }
  const originalHeating = graph.components.find(component => component.id === graph.services.HEATING);
  const hotWater = graph.components.find(component => component.id === graph.services.DOMESTIC_HOT_WATER);
  const ventilation = graph.components.find(component => component.id === graph.services.VENTILATION);
  if (originalHeating?.kind !== 'DIRECT_JOULE_HEATING' || hotWater === undefined ||
    (ventilation?.kind !== 'FIXED_SINGLE_FLOW_VENTILATION' && ventilation?.kind !== 'ASSESSED_HYGRO_SINGLE_FLOW_VENTILATION' &&
      ventilation?.kind !== 'FIXED_DOUBLE_FLOW_VENTILATION')) return invalid('installation', 'Construction must retain native separately owned ECS and ventilation.');
  const clone = globalThis.structuredClone;
  const heating: PelletStoveWithElectricComplementComponent = { id: originalHeating.id, kind: 'PELLET_STOVE_WITH_ELECTRIC_COMPLEMENT',
    installation: clone(installation), distribution: 'FICTITIOUS_LOSSLESS_ID_TYPE_0', start: { thc: {
      carry: { generatorId: installation.generators.stove.generatorId, generationId: installation.generators.stove.generationId,
        remainingEnergy: initial.thC.checkpoint.stove.remainingEnergy }, undersizedHours: initial.thC.checkpoint.stove.undersizedHours,
      pelletHeating: clone(initial.thC.checkpoint) }, dh: clone(initial.thD.checkpoint) } };
  const heatingPath = `installation.components[${graph.components.indexOf(originalHeating)}]`;
  const selectedEquipment: ResidentialEquipment = { heating: 'PELLET_COMPLEMENTARY_ELECTRIC', domesticHotWater: pelletEcsSelection(i.domesticHotWater.kind),
    ventilation: ventilation.system.kind === 'FIXED_RESIDENTIAL_DOUBLE_FLOW' ? 'FIXED_DOUBLE_FLOW' : ventilation.system.kind === 'ASSESSED_HYGRO_RESIDENTIAL_SINGLE_FLOW_EXTRACTION' ? 'HYGRO_SINGLE_FLOW' : 'FIXED_SINGLE_FLOW', cooling: 'NONE', ceilingFans: 'NONE' };
  const request = { ...native.request,
    actualEquipment: input.scenario.kind === 'ACTUAL' ? { ...selectedEquipment } : globalThis.structuredClone(input.scenario.actualEquipment),
    scenario: input.scenario.kind === 'ACTUAL' ? { ...input.scenario } : { kind: 'REFERENCE_EQUIPMENT' as const,
      id: input.scenario.id, equipment: { ...selectedEquipment }, deviations: globalThis.structuredClone(input.scenario.deviations) },
    assumptions: native.request.assumptions.filter(claim => !claim.inputPath.includes('heating') && claim.inputPath !== heatingPath && !claim.inputPath.startsWith(`${heatingPath}.`)) };
  const claim = (inputPath: string, source: string) => request.assumptions.push({ inputPath, source,
    description: 'Caller-authored selected pellet/B/bath family declaration', basis: 'SOURCE_DECLARATION', componentId: installation.generators.stove.generatorId });
  const leaves = (value: unknown, path: string) => {
    if (value !== null && typeof value === 'object') for (const [key, child] of Object.entries(value)) leaves(child, `${path}.${key}`);
    else claim(path, i.source);
  };
  leaves(installation, `${heatingPath}.installation`);
  claim(`${heatingPath}.installation.emitter`, i.source);
  claim(`${heatingPath}.installation.generators.stove`, installation.generators.stove.source);
  claim('installation.house.thc.heatingProgramming', i.source);
  claim(`${heatingPath}.start.thc.pelletHeating`, initial.thC.source);
  claim(`${heatingPath}.start.thc.carry`, initial.thC.source);
  claim(`${heatingPath}.start.thc.undersizedHours`, initial.thC.source);
  claim(`${heatingPath}.start.dh`, initial.thD.source);
  const family: ComposedFamily = hotWater.kind === 'DIRECT_JOULE_TANK_HOT_WATER' ? 'PELLET_STOVE_TANK'
    : hotWater.kind === 'THERMODYNAMIC_WATER_HEATER' ? 'PELLET_STOVE_CET' : 'PELLET_STOVE';
  const outcome: Extract<CompactNativeFamilyResult, { status: 'authored' }> = { status: 'authored', derived: authored.derived,
    graph: { status: 'composed', family, request: { ...request, installation: { ...graph, components: graph.components.map(component => component.id === heating.id ? heating : component) } } }, provenance: { ...authored.provenance, kind: 'COMPACT_RECTANGLE_PELLET_COMPLEMENTARY_ELECTRIC',
    actualDeclarations: [...authored.provenance.actualDeclarations.filter(path => !path.startsWith('installation')),
      ...(i.basis === 'ACTUAL_DECLARATION' ? ['installation'] : [])],
    referenceEquipment: [...authored.provenance.referenceEquipment.filter(path => !path.startsWith('installation')),
      ...(i.basis === 'REFERENCE_EQUIPMENT' ? ['installation'] : [])],
    callerConventions: [...authored.provenance.callerConventions, 'initial.pelletHeating.thC', 'initial.pelletHeating.thD'] } };
  return input.photovoltaic === undefined ? outcome : withCompactGraphPhotovoltaic(outcome, input.photovoltaic);
}
