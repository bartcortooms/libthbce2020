import { captureGasDayCeilingFan } from '../simulation/gas-radiator-heating.js';
import type { CompactCeilingFan } from './compact-ceiling-fan.js';
/** REQ-103: serializable dedicated type104 ECS beside independently owned Joule heating. */
import type { CompactDirectJouleInput, CompactIndependentAirConditioner, CompactVentilation, CompactNativeFamilyResult } from './compact-residential.js';
import type { ResidentialEquipment, ResidentialEvaluationWeather, ResidentialComposedEvaluationRequest } from './residential-evaluation-types.js';
import { captureGasOwnData } from '../simulation/gas-radiator-heating.js';
import { prepareStandaloneGasHotWater, requireStandaloneGasHotWaterCheckpoint, STANDALONE_GAS_ECS_TOPOLOGY,
  type StandaloneGasHotWaterInstallation, type StandaloneGasHotWaterCheckpoint, type StandaloneGasDhHotWaterCheckpoint } from '../simulation/standalone-gas-hot-water.js';
import { wattHours } from '../utils/units.js';
import { validateCompactPhotovoltaic, withCompactGraphPhotovoltaic, type CompactPhotovoltaic } from './compact-photovoltaic.js';
import type { DirectJouleHeatingComponent, InstantaneousJouleHotWaterComponent, StandaloneGasWaterHeaterComponent } from '../composition/installation-graph.js';
import { componentClaims } from './compact-composed-house.js';
import { sameDeclaration } from './residential-evaluation-house.js';
import { COMPOSED_HEATING, COMPOSED_HOT_WATER, type ComposedFamily, type ComposedRequestOutcome } from './compose-residential-request.js';

export interface CompactStandaloneGasHotWaterInstallation {
  readonly kind: typeof STANDALONE_GAS_ECS_TOPOLOGY;
  readonly standaloneGasHotWaterInstallation: StandaloneGasHotWaterInstallation;
  readonly emitter: CompactDirectJouleInput['installation']['emitter'];
  readonly heatingGenerator: CompactDirectJouleInput['installation']['heatingGenerator'];
  readonly heatingProgramming: CompactDirectJouleInput['installation']['heatingProgramming'];
  readonly ecsEmitter: CompactDirectJouleInput['installation']['ecsEmitter'];
  readonly domesticHotWater: Omit<Extract<CompactDirectJouleInput['installation']['domesticHotWater'], { kind: 'INSTANTANEOUS' }>, 'generator'> & { readonly generator?: never };
  readonly source: string;
  readonly basis: 'ACTUAL_DECLARATION' | 'REFERENCE_EQUIPMENT';
  /** REQ-106. An optional independent split supplies cooling alongside electric heating and gas hot water. */
  readonly cooling?: CompactIndependentAirConditioner;
}
export interface CompactStandaloneGasHotWaterInitial {
  readonly thC: { readonly checkpoint: StandaloneGasHotWaterCheckpoint; readonly remainingEnergyWh: number;
    readonly undersizedHours: number; readonly source: string };
  readonly thD: { readonly checkpoint: StandaloneGasDhHotWaterCheckpoint; readonly source: string };
}
export interface CompactStandaloneGasHotWaterInput extends Omit<CompactDirectJouleInput,
  'installation' | 'initial' | 'ventilation' | 'ceilingFan' | 'ceilingFanEnsemble' | 'photovoltaic'> {
  readonly installation: CompactStandaloneGasHotWaterInstallation;
  readonly ventilation: CompactVentilation;
  readonly ceilingFan?: CompactCeilingFan; readonly ceilingFanEnsemble?: never; readonly photovoltaic?: CompactPhotovoltaic;
  readonly initial: Omit<CompactDirectJouleInput['initial'], 'operatingWaterC' | 'pairedJouleHeating'> & {
    readonly standaloneGasHotWater: CompactStandaloneGasHotWaterInitial;
    readonly operatingWaterC?: never; readonly pairedJouleHeating?: never;
  };
}
const gasEquipment: Omit<ResidentialEquipment, 'ventilation'> = { heating: 'DIRECT_JOULE', domesticHotWater: 'INSTANTANEOUS_GAS_WATER_HEATER',
  cooling: 'NONE', ceilingFans: 'NONE' };
const named = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0;
const nonnegative = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0;

/** Build the graph for electric heating and a dedicated gas water heater. */
export function authorCompactStandaloneGasHotWater(input: CompactStandaloneGasHotWaterInput, weather: ResidentialEvaluationWeather,
  authorEnvelope: (base: CompactDirectJouleInput, weather: ResidentialEvaluationWeather) => CompactNativeFamilyResult): CompactNativeFamilyResult {
  const invalid = (inputPath: string, message: string): Extract<CompactNativeFamilyResult, { status: 'invalid' }> => ({ status: 'invalid', reasons: [{ inputPath, message }] });
  try { input = captureGasOwnData(input, 'compact'); }
  catch (error) { return invalid('installation', error instanceof Error ? error.message : String(error)); }
  if (input.photovoltaic !== undefined) {
    const reasons = validateCompactPhotovoltaic(input.photovoltaic);
    if (reasons.length > 0) return { status: 'invalid', reasons };
  }
  const i = input.installation;
  if (!i || i.kind !== STANDALONE_GAS_ECS_TOPOLOGY || i.domesticHotWater?.kind !== 'INSTANTANEOUS' ||
      Object.hasOwn(i.domesticHotWater, 'generator') || Object.hasOwn(i, 'pairedHeating') ||
      !['FIXED_SINGLE_FLOW', 'ASSESSED_HYGRO_B_F4', 'ASSESSED_HYGRO_B_BAHIA_V12', 'FIXED_DOUBLE_FLOW'].includes(input.ventilation?.kind) || input.ceilingFanEnsemble !== undefined ||
      !named(i.source) || !['ACTUAL_DECLARATION', 'REFERENCE_EQUIPMENT'].includes(i.basis)) {
    return invalid('installation', 'Declare separate Joule heating, pilot-free type104 gas ECS, existing fixed single-flow, assessed hygro or fixed double-flow, an optional independent split and at most one declared MANUAL DAY ceiling fan.');
  }
  // Own-data capture above makes these original declaration reads safe. Compare before native
  // preparation can report the same conflict at its enclosing installation path.
  const declared = i.standaloneGasHotWaterInstallation;
  if (declared?.basis !== i.basis) return invalid('installation.standaloneGasHotWaterInstallation.basis',
    'The gas installation and compact installation must declare the same actual/reference basis.');
  if (declared?.generator?.basis !== declared.basis) return invalid('installation.standaloneGasHotWaterInstallation.generator.basis',
    'The gas product and its installation must declare the same actual/reference basis.');
  let installation: StandaloneGasHotWaterInstallation;
  try { installation = prepareStandaloneGasHotWater(declared, `${input.id}-part-group`).installation; }
  catch (error) { return invalid('installation.standaloneGasHotWaterInstallation', error instanceof Error ? error.message : String(error)); }
  const initial = input.initial?.standaloneGasHotWater;
  if (!initial || !named(initial.thC?.source) || !named(initial.thD?.source) || !nonnegative(initial.thC.remainingEnergyWh) ||
      !Number.isSafeInteger(initial.thC.undersizedHours) || initial.thC.undersizedHours < 0 ||
      !nonnegative(initial.thD.checkpoint?.remainingEnergy) || !Number.isSafeInteger(initial.thD.checkpoint.undersizedHours) ||
      initial.thD.checkpoint.undersizedHours < 0 || initial.thD.checkpoint.startupConvention !== 'CALLER_AUTHORED_MODE_OWNED') {
    return invalid('initial.standaloneGasHotWater', 'Declare independently owned attributed ECS carry, counters and generation history in each mode.');
  }
  try {
    requireStandaloneGasHotWaterCheckpoint(initial.thC.checkpoint, installation, 0);
    requireStandaloneGasHotWaterCheckpoint(initial.thD.checkpoint, installation, 0);
  } catch (error) { return invalid('initial.standaloneGasHotWater', error instanceof Error ? error.message : String(error)); }
  const { standaloneGasHotWater: _gas, ...roomInitial } = input.initial; void _gas;
  // Replace only hot-water generation. Keep the electric heater, its controls and its rating.
  const scaffoldScenario: CompactDirectJouleInput['scenario'] = input.scenario.kind === 'ACTUAL' ? input.scenario : {
    ...input.scenario, deviations: [...input.scenario.deviations.filter(deviation => deviation.service !== 'domesticHotWater'),
      ...(input.scenario.actualEquipment.domesticHotWater === 'INSTANTANEOUS_JOULE' ? [] : [{ service: 'domesticHotWater' as const,
        reason: 'Construction-only electric secondary scaffold; replaced by the actual dedicated gas heater before evaluation.' }])] };
  // REQ-086/087. Add PV after installing the gas water heater.
  const { photovoltaic: _inputPhotovoltaic, ...scaffoldInput } = input;
  void _inputPhotovoltaic;
  const base: CompactDirectJouleInput = { ...scaffoldInput, scenario: scaffoldScenario, initial: roomInitial,
    installation: { kind: 'DIRECT_JOULE', source: i.source, basis: i.basis, emitter: i.emitter,
      heatingGenerator: i.heatingGenerator, heatingProgramming: i.heatingProgramming, ecsEmitter: i.ecsEmitter,
      domesticHotWater: { ...i.domesticHotWater, generator: { nominalPowerW: installation.generator.nominalPowerKW * 1000,
        source: installation.generator.source } },
      // REQ-106. Carry the independent split, its Th-D link and the Th-C cooled group and start.
      ...(i.cooling === undefined ? {} : { cooling: i.cooling }) } };
  const authored = authorEnvelope(base, weather);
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
    graph: composeStandaloneGas({ input, i, installation, initial, houseRequest, heating, hotWater }), provenance: { ...authored.provenance, kind: 'COMPACT_RECTANGLE_STANDALONE_GAS_ECS',
    actualDeclarations: [...authored.provenance.actualDeclarations.filter(path => path !== 'installation.domesticHotWater.generator'),
      ...(i.basis === 'ACTUAL_DECLARATION' ? ['installation.standaloneGasHotWaterInstallation'] : []),
      ...(i.cooling?.basis === 'ACTUAL_DECLARATION' ? ['installation.cooling'] : [])],
    referenceEquipment: [...authored.provenance.referenceEquipment.filter(path => path !== 'installation.domesticHotWater.generator'),
      ...(i.basis === 'REFERENCE_EQUIPMENT' ? ['installation.standaloneGasHotWaterInstallation'] : []),
      ...(i.cooling?.basis === 'REFERENCE_EQUIPMENT' ? ['installation.cooling'] : [])],
    sourceDerivations: [...authored.provenance.sourceDerivations.filter(item => !item.outputPath.includes('generators.ecs') && !item.outputPath.includes('ecsEmitter.generationId')),
      { inputPath: 'installation.standaloneGasHotWaterInstallation', outputPath: 'thc.standaloneGasHotWaterInstallation / dh.standaloneGasHotWaterInstallation',
        rule: 'REQ-103 same raw dedicated ECS installation and explicit upstream ambient; independent mode histories' },
      { inputPath: 'installation.standaloneGasHotWaterInstallation.generator', outputPath: 'thc.generators.ecs / thc.ecsEmitter.generationId / dh.ecsEmitter.generationId',
        rule: 'REQ-103. The type 104 gas water heater supplies hot water in both modes.' }],
    callerConventions: [...authored.provenance.callerConventions, 'initial.standaloneGasHotWater.thC', 'initial.standaloneGasHotWater.thD'] } };
  return input.photovoltaic === undefined ? outcome : withCompactGraphPhotovoltaic(outcome, input.photovoltaic);
}

/**
 * Keep DIRECT_JOULE_HEATING and bind hot water to one STANDALONE_GAS_WATER_HEATER.
 * Retain ventilation, the optional fan and any independent cooling component (REQ-106).
 * Photovoltaic production is added after these bindings are complete.
 */
function composeStandaloneGas(authoring: { input: CompactStandaloneGasHotWaterInput; i: CompactStandaloneGasHotWaterInstallation;
  installation: StandaloneGasHotWaterInstallation; initial: CompactStandaloneGasHotWaterInitial;
  houseRequest: ResidentialComposedEvaluationRequest;
  heating: DirectJouleHeatingComponent; hotWater: InstantaneousJouleHotWaterComponent }): ComposedRequestOutcome {
  const { i, installation, initial, houseRequest, heating: originalHeating, hotWater } = authoring;
  const family: ComposedFamily = i.cooling === undefined ? 'STANDALONE_GAS_ECS' : 'STANDALONE_GAS_ECS_INDEPENDENT_COOLER';
  const graph = houseRequest.installation;
  const heating: DirectJouleHeatingComponent = { ...globalThis.structuredClone(originalHeating), id: 'joule-heating' };
  const owner = installation.generator;
  const waterHeater: StandaloneGasWaterHeaterComponent = { id: 'gas-water-heater', kind: 'STANDALONE_GAS_WATER_HEATER',
    installation: globalThis.structuredClone(installation),
    declaration: { ...globalThis.structuredClone(hotWater.declaration), kind: 'SINGLE_DWELLING_INSTANTANEOUS_STANDALONE_GAS' },
    emitter: { ...globalThis.structuredClone(hotWater.emitter), generationId: owner.generationId },
    start: { thc: { carry: { generatorId: owner.generatorId, generationId: owner.generationId, remainingEnergy: wattHours(initial.thC.remainingEnergyWh) },
      undersizedHours: initial.thC.undersizedHours, standaloneGasHotWater: globalThis.structuredClone(initial.thC.checkpoint) },
    dh: globalThis.structuredClone(initial.thD.checkpoint) } };
  // Attribute each shared input once at its component path.
  const at = (path: string) => `${COMPOSED_HOT_WATER}.${path}`;
  const { claims, claim, leaves } = componentClaims('Caller-authored dedicated type104 ECS declaration', owner.generatorId);
  leaves(installation, at('installation'), i.source);
  claim(at('emitter.generationId'), owner.source);
  claim(at('declaration.kind'), i.source);
  claim(at('installation.generator'), owner.source);
  // Th-D reads the electric generator too. Keep this source separate from the type 104 claims.
  const electric = componentClaims('Caller-authored direct Joule heating generator for Th-D', heating.generator.generatorId);
  electric.claim(`${COMPOSED_HEATING}.generator`, i.heatingGenerator.source);
  for (const path of ['start.thc.standaloneGasHotWater', 'start.thc.carry', 'start.thc.undersizedHours']) claim(at(path), initial.thC.source);
  claim(at('start.dh'), initial.thD.source);
  const components = graph.components.map(component => component.id === originalHeating.id ? heating : component.id === hotWater.id ? waterHeater : component);
  const installationGraph = { ...graph, components, services: { ...graph.services, HEATING: heating.id, DOMESTIC_HOT_WATER: waterHeater.id } };
  const assumptions = houseRequest.assumptions.flatMap(entry => {
    const match = /^installation\.components\[(\d+)\](.*)$/.exec(entry.inputPath);
    if (match === null) return entry.inputPath.includes('heating') ? [] : [entry];
    const original = graph.components[Number(match[1])];
    const suffix = match[2];
    if (original.id === hotWater.id && (suffix.startsWith('.generator') || suffix.startsWith('.emitter.generationId') || suffix === '.declaration.kind')) return [];
    const index = graph.components.indexOf(original);
    return [{ ...entry, inputPath: `installation.components[${index}]${suffix}` }];
  });
  for (const entry of [...claims, ...electric.claims]) if (!assumptions.some(existing => sameDeclaration(existing, entry))) assumptions.push(entry);
  return { status: 'composed', family, request: { ...houseRequest, assumptions, installation: installationGraph } };
}
