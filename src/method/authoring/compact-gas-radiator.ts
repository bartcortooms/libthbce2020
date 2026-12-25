import { captureGasDayCeilingFan } from '../simulation/gas-radiator-heating.js';
import type { CompactCeilingFan } from './compact-ceiling-fan.js';
/** REQ-099: explicit JSON transport for the selected natural-gas radiator family. */
import type { CompactDirectJouleInput, CompactIndependentAirConditioner, CompactVentilation, CompactNativeFamilyResult } from './compact-residential.js';
import type { ResidentialEquipment, ResidentialEvaluationWeather } from './residential-evaluation-types.js';
import type { ResidentialGasRadiatorThCAnnualInput } from '../simulation/annual-thc.js';
import type { ResidentialDhGasRadiatorAnnualInput } from '../simulation/annual-dh.js';
import { captureOwnData } from '../core/own-data.js';
import { captureGasRadiatorHeatingInstallation, prepareGasRadiatorHeating, requireGasHeatingCheckpoint,
  GAS_RADIATOR_TOPOLOGY, type GasHeatingCheckpoint, type GasRadiatorHeatingInstallation } from '../simulation/gas-radiator-heating.js';
import { resolveDhSingleHydronicRadiatorEmitter } from '../core/thermal-model/dh-heating-emission.js';
import { wattHours } from '../utils/units.js';
import { validateCompactPhotovoltaic, withCompactGraphPhotovoltaic, type CompactPhotovoltaic } from './compact-photovoltaic.js';
import { independentlyCooledFamily, type ComposedFamily } from './compose-residential-request.js';

import { sameDeclaration } from './residential-evaluation-house.js';
import type { InstallationComponent } from '../composition/installation-graph.js';


export const GAS_RADIATOR_STORAGE_TOPOLOGY = 'NATURAL_GAS_CONDENSING_RADIATORS_SEPARATE_ELECTRIC_STORAGE_ECS';
export const GAS_RADIATOR_CET_TOPOLOGY = 'NATURAL_GAS_CONDENSING_RADIATORS_SEPARATE_THERMODYNAMIC_ECS';
interface CompactGasRadiatorInstallationCommon {
  readonly cooling?: CompactIndependentAirConditioner;
  readonly gasHeatingInstallation: GasRadiatorHeatingInstallation;
  readonly heatingProgramming: CompactDirectJouleInput['installation']['heatingProgramming'];
  readonly ecsEmitter: CompactDirectJouleInput['installation']['ecsEmitter'];
  readonly source: string;
  readonly basis: 'ACTUAL_DECLARATION' | 'REFERENCE_EQUIPMENT';
}
export type CompactGasRadiatorInstallation = CompactGasRadiatorInstallationCommon & (
  { readonly kind: typeof GAS_RADIATOR_TOPOLOGY;
    readonly domesticHotWater: Extract<CompactDirectJouleInput['installation']['domesticHotWater'], { kind: 'INSTANTANEOUS' }> }
  | { readonly kind: typeof GAS_RADIATOR_STORAGE_TOPOLOGY;
    readonly domesticHotWater: Extract<CompactDirectJouleInput['installation']['domesticHotWater'], { kind: 'STORAGE' }> }
  | { readonly kind: typeof GAS_RADIATOR_CET_TOPOLOGY;
    readonly domesticHotWater: Extract<CompactDirectJouleInput['installation']['domesticHotWater'], { kind: 'HEAT_PUMP_STORAGE' }> });
export interface CompactGasRadiatorInitial {
  readonly thC: {
    readonly checkpoint: GasHeatingCheckpoint;
    readonly hydraulic: NonNullable<ResidentialGasRadiatorThCAnnualInput['initialCheckpoint']['state']['heatingHydraulic']>;
    readonly remainingEnergyWh: number;
    readonly undersizedHours: number;
    readonly source: string;
  };
  readonly thD: { readonly checkpoint: ResidentialDhGasRadiatorAnnualInput['initialGasHeatingCheckpoint']; readonly source: string };
}
export interface CompactGasRadiatorInput extends Omit<CompactDirectJouleInput,
  'installation' | 'initial' | 'ventilation' | 'ceilingFan' | 'ceilingFanEnsemble' | 'photovoltaic'> {
  readonly installation: CompactGasRadiatorInstallation;
  readonly ventilation: CompactVentilation;
  readonly ceilingFan?: CompactCeilingFan;
  readonly ceilingFanEnsemble?: never;
  readonly photovoltaic?: CompactPhotovoltaic;
  readonly initial: Omit<CompactDirectJouleInput['initial'], 'operatingWaterC' | 'pairedJouleHeating'> & {
    readonly gasHeating: CompactGasRadiatorInitial;
    readonly operatingWaterC?: never;
    readonly pairedJouleHeating?: never;
  };
}
function gasEcsSelection(kind: CompactGasRadiatorInstallation['domesticHotWater']['kind']): ResidentialEquipment['domesticHotWater'] {
  return kind === 'STORAGE' ? 'DIRECT_JOULE_STORAGE' : kind === 'HEAT_PUMP_STORAGE' ? 'HEAT_PUMP_STORAGE' : 'INSTANTANEOUS_JOULE';
}
function named(value: unknown): value is string { return typeof value === 'string' && value.trim().length > 0; }
function nonnegative(value: unknown): value is number { return typeof value === 'number' && Number.isFinite(value) && value >= 0; }

/** Build the shared house inputs, then replace electric heating before evaluation or attribution. */
export function authorCompactGasRadiator(input: CompactGasRadiatorInput, weather: ResidentialEvaluationWeather,
  authorEnvelopeAndEcs: (base: CompactDirectJouleInput, weather: ResidentialEvaluationWeather) => CompactNativeFamilyResult): CompactNativeFamilyResult {
  const invalid = (inputPath: string, message: string): Extract<CompactNativeFamilyResult, { status: 'invalid' }> => ({ status: 'invalid', reasons: [{ inputPath, message }] });
  try { input = captureOwnData(input, 'compact'); }
  catch (error) { return invalid('installation', error instanceof Error ? error.message : String(error)); }
  if (input.photovoltaic !== undefined) {
    const reasons = validateCompactPhotovoltaic(input.photovoltaic);
    if (reasons.length > 0) return { status: 'invalid', reasons };
  }
  const i = input.installation;
  if (!((i.kind === GAS_RADIATOR_TOPOLOGY && i.domesticHotWater?.kind === 'INSTANTANEOUS') ||
      (i.kind === GAS_RADIATOR_STORAGE_TOPOLOGY && i.domesticHotWater?.kind === 'STORAGE') ||
      (i.kind === GAS_RADIATOR_CET_TOPOLOGY && i.domesticHotWater?.kind === 'HEAT_PUMP_STORAGE')) ||
      !['FIXED_SINGLE_FLOW', 'ASSESSED_HYGRO_B_F4', 'ASSESSED_HYGRO_B_BAHIA_V12', 'ASSESSED_HYGRO', 'FIXED_DOUBLE_FLOW'].includes(input.ventilation?.kind) ||
      input.ceilingFanEnsemble !== undefined || !named(i.source) ||
      !['ACTUAL_DECLARATION', 'REFERENCE_EQUIPMENT'].includes(i.basis)) {
    return invalid('installation', 'Gas compact authoring requires a sourced count-one radiator boiler, actual separate instantaneous electric ECS, electric storage or exterior-air CET, existing fixed single-flow, assessed hygro or fixed double-flow and absent cooling and at most one declared MANUAL DAY ceiling fan.');
  }
  let installation: GasRadiatorHeatingInstallation;
  const descriptor = Object.getOwnPropertyDescriptor(i, 'gasHeatingInstallation');
  if (!descriptor || !descriptor.enumerable || !('value' in descriptor)) return invalid('installation.gasHeatingInstallation', 'Gas installation requires stable own data.');
  const groupId = `${input.id}-part-group`;
  try {
    installation = captureGasRadiatorHeatingInstallation(descriptor.value);
    prepareGasRadiatorHeating(installation, groupId);
    resolveDhSingleHydronicRadiatorEmitter(installation.emitter);
  } catch (error) { return invalid('installation.gasHeatingInstallation', error instanceof Error ? error.message : String(error)); }
  if (installation.basis !== i.basis) return invalid('installation.gasHeatingInstallation.basis',
    'The gas installation and compact installation must declare the same actual/reference basis.');
  if (installation.generator.basis !== installation.basis) return invalid('installation.gasHeatingInstallation.generator.basis',
    'The gas product and its installation must declare the same actual/reference basis.');
  const initial = input.initial?.gasHeating;
  if (!initial || !named(initial.thC?.source) || !named(initial.thD?.source) ||
      !nonnegative(initial.thC.remainingEnergyWh) || !Number.isInteger(initial.thC.undersizedHours) || initial.thC.undersizedHours < 0) {
    return invalid('initial.gasHeating', 'Declare independent attributed gas startup, carry and undersizing counter in each mode.');
  }
  try {
    requireGasHeatingCheckpoint(initial.thC.checkpoint, installation, 0);
    requireGasHeatingCheckpoint(initial.thD.checkpoint, installation, 0);
  } catch (error) { return invalid('initial.gasHeating', error instanceof Error ? error.message : String(error)); }
  // Reuse the envelope, hot-water and room-state constructor with the boiler's nominal power.
  const { gasHeating: _gasHeating, ...roomInitial } = input.initial;
  void _gasHeating;
  // Preserve the actual inventory while building the intermediate request.
  const scaffoldScenario: CompactDirectJouleInput['scenario'] = input.scenario.kind === 'ACTUAL'
    ? input.scenario : { ...input.scenario,
      deviations: [...input.scenario.deviations.filter(deviation => deviation.service !== 'heating'),
        ...(input.scenario.actualEquipment.heating === 'DIRECT_JOULE' ? [] : [{ service: 'heating' as const,
          reason: 'Construction-only Joule reference scaffold; replaced by the caller-declared gas boiler before evaluation.' }])] };
  // REQ-086/087. Add PV after installing the boiler.
  const { photovoltaic: _inputPhotovoltaic, ...scaffoldInput } = input;
  void _inputPhotovoltaic;
  const base: CompactDirectJouleInput = { ...scaffoldInput, scenario: scaffoldScenario,
    initial: roomInitial, installation: { kind: 'DIRECT_JOULE', source: i.source, basis: i.basis,
      emitter: { ceilingBand: installation.emitter.ceilingBand, spatialClass: installation.emitter.spatialClass,
        convectionCategory: 'WALL_RADIANT', temporalControl: 'TOTAL_SHUTOFF', source: i.source },
      heatingGenerator: { nominalPowerW: installation.generator.nominalPower, source: installation.generator.source },
      heatingProgramming: i.heatingProgramming, ecsEmitter: i.ecsEmitter, domesticHotWater: i.domesticHotWater,
      ...(i.cooling === undefined ? {} : { cooling: i.cooling }) } };
  const authored = authorEnvelopeAndEcs(base, weather);
  if (authored.status !== 'authored') return authored;
  const native = authored.graph;
  if (native === undefined) throw new Error('Envelope/ECS authoring must emit its installation graph.');
  if (native.status !== 'composed') return invalid('installation', native.reason);
  const request = native.request;
  const graph = request.installation;
  const heatingIndex = graph.components.findIndex(component => component.id === graph.services.HEATING);
  const heating = graph.components[heatingIndex];
  const hotWater = graph.components.find(component => component.id === graph.services.DOMESTIC_HOT_WATER);
  const ventilation = graph.components.find(component => component.id === graph.services.VENTILATION);
  const fan = graph.components.find(component => component.id === graph.services.CEILING_FANS);
  if (heating?.kind !== 'DIRECT_JOULE_HEATING' || hotWater === undefined || (ventilation?.kind !== 'FIXED_SINGLE_FLOW_VENTILATION' && ventilation?.kind !== 'ASSESSED_HYGRO_SINGLE_FLOW_VENTILATION' && ventilation?.kind !== 'FIXED_DOUBLE_FLOW_VENTILATION') ||
      graph.house.dh === undefined || graph.house.thc === undefined ||
      !['FIXED_RESIDENTIAL_SINGLE_FLOW_EXTRACTION', 'ASSESSED_HYGRO_RESIDENTIAL_SINGLE_FLOW_EXTRACTION',
        'FIXED_RESIDENTIAL_DOUBLE_FLOW'].includes(ventilation.system.kind)) {
    return invalid('installation', 'Envelope/ECS constructor must retain the actual separately declared storage or instantaneous family.');
  }
  const ceilingFan = captureGasDayCeilingFan(fan === undefined ? {} : { ceilingFan: fan.kind === 'CEILING_FAN' || fan.kind === 'CEILING_FAN_ENSEMBLE' ? fan.fan : fan },
    'ceilingFan', 'installation.components.ceilingFan');
  // REQ-051/061: retain the constructor's native ventilation, including mode-owned supply history.
  const selectedEquipment: ResidentialEquipment = { heating: 'GAS_CONDENSING', domesticHotWater: gasEcsSelection(i.domesticHotWater.kind),
    cooling: i.cooling === undefined ? 'NONE' : 'INDEPENDENT_COOLING_ONLY', ceilingFans: ceilingFan === undefined ? 'NONE' : 'CEILING_FAN',
    ventilation: ventilation.system.kind === 'FIXED_RESIDENTIAL_DOUBLE_FLOW' ? 'FIXED_DOUBLE_FLOW'
      : ventilation.system.kind === 'ASSESSED_HYGRO_RESIDENTIAL_SINGLE_FLOW_EXTRACTION' ? 'HYGRO_SINGLE_FLOW' : 'FIXED_SINGLE_FLOW' };
  const clone = globalThis.structuredClone;
  const boiler: InstallationComponent = { id: heating.id, kind: 'NATURAL_GAS_CONDENSING_RADIATOR_HEATING', installation: clone(installation),
    distribution: 'REAL_RADIATOR_HYDRAULIC_TYPE_1', start: { thc: { carry: { generatorId: installation.generator.generatorId,
      generationId: installation.generator.generationId, remainingEnergy: wattHours(initial.thC.remainingEnergyWh) },
      undersizedHours: initial.thC.undersizedHours, gasHeating: clone(initial.thC.checkpoint), heatingHydraulic: clone(initial.thC.hydraulic) },
      dh: clone(initial.thD.checkpoint) } };
  const heatingPath = `installation.components[${heatingIndex}]`;
  // Heating is the only replaced owner. House, separate ECS, cooling, ventilation and fan declarations stay native.
  const assumptions = request.assumptions.filter(claim => claim.inputPath !== heatingPath &&
    !claim.inputPath.startsWith(`${heatingPath}.`) && !claim.inputPath.includes('heating'));
  const claim = (inputPath: string, source: string) => {
    const entry = { inputPath, source, description: 'Caller-authored selected gas family declaration',
      basis: 'SOURCE_DECLARATION' as const, componentId: installation.generator.generatorId };
    if (!assumptions.some(existing => sameDeclaration(existing, entry))) assumptions.push(entry);
  };
  const leaves = (value: unknown, path: string) => {
    if (value !== null && typeof value === 'object') for (const [key, child] of Object.entries(value)) leaves(child, `${path}.${key}`);
    else claim(path, i.source);
  };
  leaves(installation, `${heatingPath}.installation`);
  claim(`${heatingPath}.installation.emitter`, i.source);
  claim(`${heatingPath}.installation.generator`, installation.generator.source);
  claim('installation.house.thc.heatingProgramming', i.source);
  claim(`${heatingPath}.start.thc.gasHeating`, initial.thC.source);
  claim(`${heatingPath}.start.thc.heatingHydraulic`, initial.thC.source);
  claim(`${heatingPath}.start.thc.carry`, initial.thC.source);
  claim(`${heatingPath}.start.thc.undersizedHours`, initial.thC.source);
  claim(`${heatingPath}.start.dh`, initial.thD.source);
  if (i.cooling !== undefined) {
    const coolingIndex = graph.components.findIndex(component => component.id === graph.services.COOLING);
    const coolingPath = `installation.components[${coolingIndex}]`;
    claim(`${coolingPath}.cooling`, i.cooling.source);
    claim(`${coolingPath}.generator`, i.cooling.source);
    claim(`${coolingPath}.coolingLink`, i.cooling.source);
  }
  const uncooled: ComposedFamily = hotWater.kind === 'DIRECT_JOULE_TANK_HOT_WATER' ? 'GAS_CONDENSING_TANK'
    : hotWater.kind === 'THERMODYNAMIC_WATER_HEATER' ? 'GAS_CONDENSING_CET' : 'GAS_CONDENSING';
  const family = graph.services.COOLING === undefined ? uncooled : independentlyCooledFamily(uncooled);
  if (family === undefined) return invalid('installation', `No independent cooler is composed beside ${uncooled}.`);
  const nativeRequest = { ...request, assumptions,
    actualEquipment: input.scenario.kind === 'ACTUAL' ? { ...selectedEquipment } : clone(input.scenario.actualEquipment),
    scenario: input.scenario.kind === 'ACTUAL' ? { ...input.scenario } : { kind: 'REFERENCE_EQUIPMENT' as const,
      id: input.scenario.id, equipment: { ...selectedEquipment }, deviations: clone(input.scenario.deviations) },
    installation: { ...graph, components: graph.components.map(component => component.id === heating.id ? boiler : component) } };
  const outcome: Extract<CompactNativeFamilyResult, { status: 'authored' }> = { status: 'authored', derived: authored.derived,
    graph: { status: 'composed', family, request: nativeRequest }, provenance: { ...authored.provenance, kind: 'COMPACT_RECTANGLE_GAS_CONDENSING_RADIATORS',
    actualDeclarations: [...authored.provenance.actualDeclarations.filter(path => path !== 'installation' && path !== 'installation.cooling'),
      ...(i.basis === 'ACTUAL_DECLARATION' ? ['installation'] : []), ...(i.cooling?.basis === 'ACTUAL_DECLARATION' ? ['installation.cooling'] : [])],
    referenceEquipment: [...authored.provenance.referenceEquipment.filter(path => path !== 'installation' && path !== 'installation.cooling'),
      ...(i.basis === 'REFERENCE_EQUIPMENT' ? ['installation'] : []), ...(i.cooling?.basis === 'REFERENCE_EQUIPMENT' ? ['installation.cooling'] : [])],
    callerConventions: [...authored.provenance.callerConventions, 'initial.gasHeating.thC', 'initial.gasHeating.thD'] } };
  return input.photovoltaic === undefined ? outcome : withCompactGraphPhotovoltaic(outcome, input.photovoltaic);
}
