import { captureGasDayCeilingFan } from '../simulation/gas-radiator-heating.js';
import type { CompactCeilingFan } from './compact-ceiling-fan.js';
/** REQ-102: explicit JSON transport for the selected natural-gas radiator family. */
import type { CompactDirectJouleInput, CompactIndependentAirConditioner, CompactVentilation, CompactNativeFamilyResult } from './compact-residential.js';
import type { ResidentialEquipment, ResidentialEvaluationWeather, ResidentialComposedEvaluationRequest } from './residential-evaluation-types.js';
import type { ResidentialSharedGasRadiatorThCAnnualInput } from '../simulation/annual-thc.js';
import type { ResidentialDhSharedGasRadiatorAnnualInput } from '../simulation/annual-dh.js';
import { captureGasOwnData } from '../simulation/gas-radiator-heating.js';
import { prepareSharedGasRadiatorHeating, requireSharedGasHeatingCheckpoint,
  SHARED_GAS_RADIATOR_TOPOLOGY, type SharedGasHeatingCheckpoint, type SharedGasRadiatorHeatingInstallation } from '../simulation/shared-gas-radiator-heating.js';
import { resolveDhSingleHydronicRadiatorEmitter } from '../core/thermal-model/dh-heating-emission.js';
import { wattHours } from '../utils/units.js';
import { validateCompactPhotovoltaic, withCompactGraphPhotovoltaic, type CompactPhotovoltaic } from './compact-photovoltaic.js';
import type { NaturalGasCondensingCombiBoilerComponent, DirectJouleHeatingComponent, InstantaneousJouleHotWaterComponent } from '../composition/installation-graph.js';
import { componentClaims } from './compact-composed-house.js';
import { sameDeclaration } from './residential-evaluation-house.js';
import { COMPOSED_HEATING, type ComposedFamily, type ComposedRequestOutcome } from './compose-residential-request.js';

export interface CompactSharedGasRadiatorInstallation {
  readonly kind: typeof SHARED_GAS_RADIATOR_TOPOLOGY;
  readonly sharedGasHeatingInstallation: SharedGasRadiatorHeatingInstallation;
  readonly heatingProgramming: CompactDirectJouleInput['installation']['heatingProgramming'];
  readonly ecsEmitter: CompactDirectJouleInput['installation']['ecsEmitter'];
  readonly domesticHotWater: Omit<Extract<CompactDirectJouleInput['installation']['domesticHotWater'], { kind: 'INSTANTANEOUS' }>, 'generator'> & { readonly generator?: never };
  readonly source: string;
  readonly basis: 'ACTUAL_DECLARATION' | 'REFERENCE_EQUIPMENT';
  /** REQ-106. An optional independent split supplies cooling alongside the combi boiler. */
  readonly cooling?: CompactIndependentAirConditioner;
}
export interface CompactSharedGasRadiatorInitial {
  readonly thC: {
    readonly checkpoint: SharedGasHeatingCheckpoint;
    readonly hydraulic: NonNullable<ResidentialSharedGasRadiatorThCAnnualInput['initialCheckpoint']['state']['heatingHydraulic']>;
    readonly remainingEnergyWh: number;
    readonly ecsRemainingEnergyWh: number;
    readonly ecsUndersizedHours: number;
    readonly undersizedHours: number;
    readonly source: string;
  };
  readonly thD: { readonly checkpoint: ResidentialDhSharedGasRadiatorAnnualInput['initialSharedGasHeatingCheckpoint']; readonly source: string };
}
export interface CompactSharedGasRadiatorInput extends Omit<CompactDirectJouleInput,
  'installation' | 'initial' | 'ventilation' | 'ceilingFan' | 'ceilingFanEnsemble' | 'photovoltaic'> {
  readonly installation: CompactSharedGasRadiatorInstallation;
  readonly ventilation: CompactVentilation;
  readonly ceilingFan?: CompactCeilingFan;
  readonly ceilingFanEnsemble?: never;
  readonly photovoltaic?: CompactPhotovoltaic;
  readonly initial: Omit<CompactDirectJouleInput['initial'], 'operatingWaterC' | 'pairedJouleHeating'> & {
    readonly sharedGasHeating: CompactSharedGasRadiatorInitial;
    readonly operatingWaterC?: never;
    readonly pairedJouleHeating?: never;
  };
}
const gasEquipment: Omit<ResidentialEquipment, 'ventilation'> = { heating: 'GAS_CONDENSING', domesticHotWater: 'INSTANTANEOUS_GAS_BOILER',
  cooling: 'NONE', ceilingFans: 'NONE' };
function named(value: unknown): value is string { return typeof value === 'string' && value.trim().length > 0; }
function nonnegative(value: unknown): value is number { return typeof value === 'number' && Number.isFinite(value) && value >= 0; }

/** Use the electric house constructor for shared inputs. Only the combi appears in the final heating and hot-water declarations. */
export function authorCompactSharedGasRadiator(input: CompactSharedGasRadiatorInput, weather: ResidentialEvaluationWeather,
  authorEnvelopeAndEcs: (base: CompactDirectJouleInput, weather: ResidentialEvaluationWeather) => CompactNativeFamilyResult): CompactNativeFamilyResult {
  const invalid = (inputPath: string, message: string): Extract<CompactNativeFamilyResult, { status: 'invalid' }> => ({ status: 'invalid', reasons: [{ inputPath, message }] });
  try { input = captureGasOwnData(input, 'compact'); }
  catch (error) { return invalid('installation', error instanceof Error ? error.message : String(error)); }
  if (input.photovoltaic !== undefined) {
    const reasons = validateCompactPhotovoltaic(input.photovoltaic);
    if (reasons.length > 0) return { status: 'invalid', reasons };
  }
  const i = input.installation;
  if (i.kind !== SHARED_GAS_RADIATOR_TOPOLOGY || i.domesticHotWater?.kind !== 'INSTANTANEOUS' ||
      Object.hasOwn(i.domesticHotWater, 'generator') ||
      !['FIXED_SINGLE_FLOW', 'ASSESSED_HYGRO_B_F4', 'ASSESSED_HYGRO_B_BAHIA_V12', 'FIXED_DOUBLE_FLOW'].includes(input.ventilation?.kind) ||
      input.ceilingFanEnsemble !== undefined || !named(i.source) ||
      !['ACTUAL_DECLARATION', 'REFERENCE_EQUIPMENT'].includes(i.basis)) {
    return invalid('installation', 'Gas compact authoring requires a sourced count-one radiator boiler, instantaneous gas ECS, existing fixed single-flow, assessed hygro or fixed double-flow, an optional independent split and at most one declared MANUAL DAY ceiling fan.');
  }
  let installation: SharedGasRadiatorHeatingInstallation;
  const descriptor = Object.getOwnPropertyDescriptor(i, 'sharedGasHeatingInstallation');
  if (!descriptor || !descriptor.enumerable || !('value' in descriptor)) return invalid('installation.sharedGasHeatingInstallation', 'Gas installation requires stable own data.');
  const groupId = `${input.id}-part-group`;
  try {
    installation = prepareSharedGasRadiatorHeating(descriptor.value, groupId).installation;
    resolveDhSingleHydronicRadiatorEmitter(installation.emitter);
  } catch (error) { return invalid('installation.sharedGasHeatingInstallation', error instanceof Error ? error.message : String(error)); }
  if (installation.basis !== i.basis) return invalid('installation.sharedGasHeatingInstallation.basis',
    'The gas installation and compact installation must declare the same actual/reference basis.');
  if (installation.generator.basis !== installation.basis) return invalid('installation.sharedGasHeatingInstallation.generator.basis',
    'The gas product and its installation must declare the same actual/reference basis.');
  const initial = input.initial?.sharedGasHeating;
  if (!initial || !named(initial.thC?.source) || !named(initial.thD?.source) ||
      !nonnegative(initial.thC.ecsRemainingEnergyWh) || !Number.isInteger(initial.thC.ecsUndersizedHours) || initial.thC.ecsUndersizedHours < 0 || !nonnegative(initial.thC.remainingEnergyWh) || !Number.isInteger(initial.thC.undersizedHours) || initial.thC.undersizedHours < 0) {
    return invalid('initial.sharedGasHeating', 'Declare independent attributed gas startup, carry and undersizing counter in each mode.');
  }
  try {
    requireSharedGasHeatingCheckpoint(initial.thC.checkpoint, installation, 0);
    requireSharedGasHeatingCheckpoint(initial.thD.checkpoint, installation, 0);
  } catch (error) { return invalid('initial.sharedGasHeating', error instanceof Error ? error.message : String(error)); }
  // Reuse the envelope and room-state constructor. The boiler supplies the nominal power.
  const { sharedGasHeating: _sharedGasHeating, ...roomInitial } = input.initial;
  void _sharedGasHeating;
  // Keep the caller's actual equipment inventory while building the intermediate request.
  const scaffoldScenario: CompactDirectJouleInput['scenario'] = input.scenario.kind === 'ACTUAL'
    ? input.scenario : { ...input.scenario,
      deviations: [...input.scenario.deviations.filter(deviation => deviation.service !== 'heating' && deviation.service !== 'domesticHotWater'),
        ...(input.scenario.actualEquipment.heating === 'DIRECT_JOULE' ? [] : [{ service: 'heating' as const,
          reason: 'Construction-only Joule reference scaffold; replaced by the caller-declared gas boiler before evaluation.' }]),
        ...(input.scenario.actualEquipment.domesticHotWater === 'INSTANTANEOUS_JOULE' ? [] : [{ service: 'domesticHotWater' as const, reason: 'Construction-only electric secondary scaffold; replaced by the shared gas boiler before evaluation.' }])] };
  // REQ-086/087. Add PV after installing the combi boiler.
  const { photovoltaic: _inputPhotovoltaic, ...scaffoldInput } = input;
  void _inputPhotovoltaic;
  const base: CompactDirectJouleInput = { ...scaffoldInput, scenario: scaffoldScenario,
    initial: roomInitial, installation: { kind: 'DIRECT_JOULE', source: i.source, basis: i.basis,
      emitter: { ceilingBand: installation.emitter.ceilingBand, spatialClass: installation.emitter.spatialClass,
        convectionCategory: 'WALL_RADIANT', temporalControl: 'TOTAL_SHUTOFF', source: i.source },
      heatingGenerator: { nominalPowerW: installation.generator.nominalPower, source: installation.generator.source },
      heatingProgramming: i.heatingProgramming, ecsEmitter: i.ecsEmitter, domesticHotWater: { ...i.domesticHotWater, generator: { nominalPowerW: installation.generator.nominalPower, source: installation.generator.source } },
      // REQ-106. Carry the independent split, its Th-D link and the Th-C cooled group and start.
      ...(i.cooling === undefined ? {} : { cooling: i.cooling }) } };
  const authored = authorEnvelopeAndEcs(base, weather);
  if (authored.status !== 'authored') return authored;
  const native = authored.graph;
  if (native.status !== 'composed') return invalid('installation', native.reason);
  const request = native.request, graph = request.installation;
  const heating = graph.components.find(component => component.id === graph.services.HEATING);
  const hotWater = graph.components.find(component => component.id === graph.services.DOMESTIC_HOT_WATER);
  const ventilation = graph.components.find(component => component.id === graph.services.VENTILATION);
  const fan = graph.components.find(component => component.id === graph.services.CEILING_FANS);
  if (heating?.kind !== 'DIRECT_JOULE_HEATING' || hotWater?.kind !== 'INSTANTANEOUS_JOULE_HOT_WATER' ||
      (ventilation?.kind !== 'FIXED_SINGLE_FLOW_VENTILATION' && ventilation?.kind !== 'ASSESSED_HYGRO_SINGLE_FLOW_VENTILATION' &&
        ventilation?.kind !== 'FIXED_DOUBLE_FLOW_VENTILATION')) return invalid('installation', 'Constructor must retain its native Joule heating, secondary network and ventilation.');
  const ceilingFan = captureGasDayCeilingFan(fan === undefined ? {} : { ceilingFan: fan.kind === 'CEILING_FAN' ||
    fan.kind === 'CEILING_FAN_ENSEMBLE' ? fan.fan : fan }, 'ceilingFan', 'installation.components.ceilingFan');
  // REQ-051/061: preserve the actual construction-owned ventilation and mode-specific supply history.
  const selectedEquipment: ResidentialEquipment = { ...gasEquipment, ceilingFans: ceilingFan === undefined ? 'NONE' : 'CEILING_FAN',
    cooling: i.cooling === undefined ? 'NONE' : 'INDEPENDENT_COOLING_ONLY',
    ventilation: ventilation.system.kind === 'FIXED_RESIDENTIAL_DOUBLE_FLOW' ? 'FIXED_DOUBLE_FLOW'
      : ventilation.system.kind === 'ASSESSED_HYGRO_RESIDENTIAL_SINGLE_FLOW_EXTRACTION' ? 'HYGRO_SINGLE_FLOW' : 'FIXED_SINGLE_FLOW' };
  const houseRequest = { ...request,
    actualEquipment: input.scenario.kind === 'ACTUAL' ? { ...selectedEquipment } : globalThis.structuredClone(input.scenario.actualEquipment),
    scenario: input.scenario.kind === 'ACTUAL' ? { ...input.scenario } : { kind: 'REFERENCE_EQUIPMENT' as const,
      id: input.scenario.id, equipment: { ...selectedEquipment }, deviations: globalThis.structuredClone(input.scenario.deviations) },
    assumptions: request.assumptions };
  const outcome: Extract<CompactNativeFamilyResult, { status: 'authored' }> = { status: 'authored', derived: authored.derived,
    graph: composeSharedGasCombi({ input, i, installation, initial, houseRequest, heating, hotWater }), provenance: { ...authored.provenance, kind: 'COMPACT_RECTANGLE_SHARED_GAS_CONDENSING_RADIATORS',
    actualDeclarations: [...authored.provenance.actualDeclarations.filter(path => !path.startsWith('installation')),
      ...(i.basis === 'ACTUAL_DECLARATION' ? ['installation'] : []), ...(i.cooling?.basis === 'ACTUAL_DECLARATION' ? ['installation.cooling'] : [])],
    referenceEquipment: [...authored.provenance.referenceEquipment.filter(path => !path.startsWith('installation')),
      ...(i.basis === 'REFERENCE_EQUIPMENT' ? ['installation'] : []), ...(i.cooling?.basis === 'REFERENCE_EQUIPMENT' ? ['installation.cooling'] : [])],
    sourceDerivations: [...authored.provenance.sourceDerivations.filter(item => !item.inputPath.startsWith('installation') && !item.outputPath.includes('generators') && !item.outputPath.includes('ecsEmitter.generationId')),
      { inputPath: 'installation.sharedGasHeatingInstallation', outputPath: 'thc.sharedGasHeatingInstallation / dh.sharedGasHeatingInstallation', rule: 'REQ-102. Heating and hot water share one boiler with the declared radiator circuit and ECS operating-water inputs.' },
      { inputPath: 'installation.sharedGasHeatingInstallation.generator', outputPath: 'thc.generators.heating / thc.generators.ecs / thc.ecsEmitter.generationId / dh.ecsEmitter.generationId', rule: 'REQ-102 one actual generator/generation owner, coordinated ECS-first capacity' },
      { inputPath: 'installation.domesticHotWater', outputPath: 'thc.domesticHotWater / dh.domesticHotWater', rule: 'REQ-102 §9.7 actual fuel-independent secondary network, truthful shared-gas kind' }],
    callerConventions: [...authored.provenance.callerConventions, 'initial.sharedGasHeating.thC', 'initial.sharedGasHeating.thD'] } };
  return input.photovoltaic === undefined ? outcome : withCompactGraphPhotovoltaic(outcome, input.photovoltaic);
}

/**
 * Bind heating and hot water to one NATURAL_GAS_CONDENSING_COMBI_BOILER.
 * Keep the ventilation, optional fan and independent cooling component (REQ-106).
 * Photovoltaic production is added after these bindings are complete.
 */
function composeSharedGasCombi(authoring: { input: CompactSharedGasRadiatorInput; i: CompactSharedGasRadiatorInstallation;
  installation: SharedGasRadiatorHeatingInstallation; initial: CompactSharedGasRadiatorInitial;
  houseRequest: ResidentialComposedEvaluationRequest;
  heating: DirectJouleHeatingComponent; hotWater: InstantaneousJouleHotWaterComponent }): ComposedRequestOutcome {
  const { i, installation, initial, houseRequest, heating, hotWater } = authoring;
  const family: ComposedFamily = i.cooling === undefined ? 'SHARED_GAS_COMBI' : 'SHARED_GAS_COMBI_INDEPENDENT_COOLER';
  const graph = houseRequest.installation;
  const owner = installation.generator;
  const start = (remainingEnergyWh: number, undersizedHours: number) => ({ undersizedHours,
    carry: { generatorId: owner.generatorId, generationId: owner.generationId, remainingEnergy: wattHours(remainingEnergyWh) } });
  const boiler: NaturalGasCondensingCombiBoilerComponent = { id: 'combi-boiler', kind: 'NATURAL_GAS_CONDENSING_COMBI_BOILER',
    installation: globalThis.structuredClone(installation), distribution: 'REAL_RADIATOR_HYDRAULIC_TYPE_1',
    hotWater: { declaration: { ...globalThis.structuredClone(hotWater.declaration), kind: 'SINGLE_DWELLING_INSTANTANEOUS_SHARED_GAS' },
      emitter: { ...globalThis.structuredClone(hotWater.emitter), generationId: owner.generationId } },
    start: { thc: { heating: start(initial.thC.remainingEnergyWh, initial.thC.undersizedHours),
      ecs: start(initial.thC.ecsRemainingEnergyWh, initial.thC.ecsUndersizedHours),
      sharedGasHeating: globalThis.structuredClone(initial.thC.checkpoint), heatingHydraulic: globalThis.structuredClone(initial.thC.hydraulic) },
    dh: globalThis.structuredClone(initial.thD.checkpoint) } };
  // Attribute each shared input once at its component path.
  const at = (path: string) => `${COMPOSED_HEATING}.${path}`;
  const { claims, claim, leaves } = componentClaims('Caller-authored selected gas family declaration', owner.generatorId);
  leaves(installation, at('installation'), i.source);
  claim(at('installation.emitter'), i.source);
  claim(at('installation.generator'), owner.source);
  claim(at('hotWater.declaration.kind'), i.source);
  claim(at('hotWater.emitter.generationId'), owner.source);
  claim('installation.house.thc.heatingProgramming', i.source);
  for (const path of ['start.thc.sharedGasHeating', 'start.thc.heatingHydraulic', 'start.thc.heating.carry', 'start.thc.ecs.carry',
    'start.thc.ecs.undersizedHours', 'start.thc.heating.undersizedHours']) claim(at(path), initial.thC.source);
  claim(at('start.dh'), initial.thD.source);
  const components = [boiler, ...graph.components.filter(component => component.id !== heating.id && component.id !== hotWater.id)];
  const installationGraph = { ...graph, components, services: { ...graph.services, HEATING: boiler.id, DOMESTIC_HOT_WATER: boiler.id } };
  const assumptions = houseRequest.assumptions.flatMap(entry => {
    const match = /^installation\.components\[(\d+)\](.*)$/.exec(entry.inputPath);
    if (match === null) return entry.inputPath.includes('heating') ? [] : [entry];
    const original = graph.components[Number(match[1])];
    let suffix = match[2];
    if (original.id === heating.id) return [];
    if (original.id === hotWater.id) {
      if (suffix.startsWith('.generator') || suffix.startsWith('.emitter.generationId') || suffix === '.declaration.kind') return [];
      if (suffix.startsWith('.declaration')) suffix = `.hotWater${suffix}`;
      else if (suffix.startsWith('.emitter')) suffix = `.hotWater${suffix}`;
      else if (suffix.startsWith('.start.thc')) suffix = `.start.thc.ecs${suffix.slice('.start.thc'.length)}`;
    }
    const index = original.id === hotWater.id ? 0 : components.findIndex(component => component.id === original.id);
    return [{ ...entry, inputPath: `installation.components[${index}]${suffix}` }];
  });
  for (const entry of claims) if (!assumptions.some(existing => sameDeclaration(existing, entry))) assumptions.push(entry);
  return { status: 'composed', family, request: { ...houseRequest, assumptions, installation: installationGraph } };
}
