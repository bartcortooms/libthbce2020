/** REQ-107. Author one complementary manual log stove and its actual thermostatic electric principals. */
import type { CompactAuthoringReason, CompactDirectJouleInput, CompactNativeFamilyResult,
  CompactResidentialInput } from './compact-residential.js';
import type { ResidentialEvaluationWeather } from './residential-evaluation-types.js';
import type { ManualLogStoveWithElectricPrincipalComponent } from '../composition/installation-graph.js';
import { captureManualLogOwnData } from '../core/generation/manual-log-own-data.js';
import { ManualLogStoveInputError } from '../core/generation/manual-log-stove.js';
import { isManualLogComplementaryTopology, prepareManualLogComplementaryHeating, requireManualLogHeatingCheckpoint,
  type ManualLogComplementaryHeatingInstallation, type ManualLogComplementaryTopology,
  type ManualLogHeatingCheckpoint } from '../simulation/manual-log-complementary-heating.js';
import { componentClaims } from './compact-composed-house.js';
import { compactShab } from './compact-envelope.js';
import { isRecord, named, rejectUnknownFields, type NeedWithExpertReason } from './compact-input.js';
import { validateCompactPhotovoltaic, withCompactGraphPhotovoltaic } from './compact-photovoltaic.js';
import { COMPOSED_HEATING } from './compose-residential-request.js';

type Joule = CompactDirectJouleInput['installation'];
interface CompactManualLogInstallation extends Pick<Joule, 'basis' | 'source' | 'heatingProgramming' | 'ecsEmitter'> {
  readonly kind: ManualLogComplementaryTopology;
  readonly manualLogHeatingInstallation: ManualLogComplementaryHeatingInstallation;
  readonly domesticHotWater: Extract<Joule['domesticHotWater'], { kind: 'STORAGE' }>;
  /** A drawing owns its level IDs. A bare two-storey rectangle must explicitly identify both levels. */
  readonly levelBindings?: { groundLevelId: string; upperLevelId: string; source: string };
}

export interface CompactManualLogInput extends Omit<CompactDirectJouleInput,
  'installation' | 'initial' | 'ceilingFan' | 'ceilingFanEnsemble'> {
  readonly installation: CompactManualLogInstallation;
  readonly ceilingFan?: never;
  readonly ceilingFanEnsemble?: never;
  readonly initial: Omit<CompactDirectJouleInput['initial'], 'pairedJouleHeating'> & {
    readonly pairedJouleHeating?: never;
    readonly manualLogHeating: {
      readonly thC: ManualLogHeatingCheckpoint & { mode: 'TH_C'; endHour: 0 };
      readonly thD: ManualLogHeatingCheckpoint & { mode: 'TH_D'; endHour: 0 };
    };
  };
}

export function isCompactManualLog(input: CompactResidentialInput): input is CompactManualLogInput {
  const installation = Object.getOwnPropertyDescriptor(input, 'installation');
  if (!installation || !('value' in installation) || !isRecord(installation.value)) return false;
  const kind = Object.getOwnPropertyDescriptor(installation.value, 'kind');
  return kind !== undefined && 'value' in kind && isManualLogComplementaryTopology(kind.value);
}

const ownerPath = 'installation.manualLogHeatingInstallation';
const levelsPath = ownerPath + '.emitter.levelInventory';
const startPath = 'initial.manualLogHeating';
type Invalid = Extract<CompactNativeFamilyResult, { status: 'invalid' }>;
function invalid(inputPath: string, message: string): Invalid {
  return { status: 'invalid', reasons: [{ inputPath, message, code: 'INVALID_DECLARATION' }] };
}

/** The native emitter checks actual rooms within each level. Bind those same levels to this particular house. */
function matchLevels(input: CompactManualLogInput): Invalid | undefined {
  const { geometry, physicalHouse, installation } = input;
  const levels = installation.manualLogHeatingInstallation.emitter.levelInventory;
  const bindings = installation.levelBindings;
  if (levels.length !== geometry?.storeys) return invalid(levelsPath, 'Declare exactly one room inventory per heated level.');
  if (bindings !== undefined && (physicalHouse !== undefined || geometry.storeys !== 2))
    return invalid('installation.levelBindings', 'Only a two-storey rectangle without a drawing needs separate level IDs.');
  if (physicalHouse !== undefined) {
    const actual = physicalHouse.levelReferenceSurfaces;
    if (actual === undefined) {
      if (physicalHouse.drawing?.kind !== 'ORTHOGONAL_SINGLE_LEVEL' || levels[0].levelId !== physicalHouse.drawing.id)
        return invalid(levelsPath, 'The room inventory must identify the drawn heated level.');
    } else if (actual.length !== levels.length || actual.some(level =>
      levels.find(item => item.levelId === level.levelId)?.areaM2 !== level.shabM2))
      return invalid(levelsPath, 'Match the useful surface and ID of every drawn heated level.');
  } else if (geometry.storeys === 2) {
    if (!bindings || !named(bindings.source) || bindings.groundLevelId === bindings.upperLevelId)
      return invalid('installation.levelBindings', 'Attribute the distinct ground and upper room inventory IDs.');
    const ground = levels.find(level => level.levelId === bindings.groundLevelId);
    const upper = levels.find(level => level.levelId === bindings.upperLevelId);
    if (!ground || !upper) return invalid('installation.levelBindings', 'Bind both named room inventories to the actual storeys.');
    if (geometry.kind === 'OCCUPIED_GABLE' && (ground.areaM2 !== geometry.ground.shabM2 || upper.areaM2 !== geometry.upper.shabM2))
      return invalid(levelsPath, 'The declared ground and upper useful surfaces must agree with the occupied gable.');
    if (geometry.kind !== 'OCCUPIED_GABLE' && levels.some(level => level.areaM2 > geometry.widthM * geometry.depthM))
      return invalid(levelsPath, 'Each heated level must fit inside the declared rectangle.');
  }
  return undefined;
}

type AuthorWithPrincipal = (base: CompactDirectJouleInput, weather: ResidentialEvaluationWeather,
  heating: ManualLogStoveWithElectricPrincipalComponent) => CompactNativeFamilyResult;

/**
 * ✅ Annexe III §8.2.4.2 and §8.22. The native installation owns the room split, stove
 * and every electric generator. The common constructor owns the same slab, controls,
 * tank, ventilation, weather and scenario checks as the electric house.
 */
export function authorCompactManualLog(input: CompactManualLogInput, weather: ResidentialEvaluationWeather,
  authorWithPrincipal: AuthorWithPrincipal): CompactNativeFamilyResult {
  try { input = captureManualLogOwnData(input, 'compact'); }
  catch (error) { return invalid('installation', String(error)); }
  const i = input.installation;
  const initial = input.initial?.manualLogHeating;
  const reasons: CompactAuthoringReason[] = [];
  const need: NeedWithExpertReason = (ok, inputPath, message) => {
    if (!ok) reasons.push({ inputPath, message, code: 'INVALID_DECLARATION' });
  };
  rejectUnknownFields(i, 'installation', ['kind', 'manualLogHeatingInstallation', 'basis', 'source',
    'heatingProgramming', 'ecsEmitter', 'domesticHotWater', 'levelBindings'], need);
  rejectUnknownFields(i.levelBindings, 'installation.levelBindings', ['groundLevelId', 'upperLevelId', 'source'], need);
  rejectUnknownFields(initial, startPath, ['thC', 'thD'], need);
  need(isManualLogComplementaryTopology(i.kind) && named(i.source), 'installation', 'Name and source the manual log installation.');
  need(isRecord(i.manualLogHeatingInstallation), ownerPath, 'Declare the stove, principal electric heating and bathroom equipment.');
  need(i.domesticHotWater?.kind === 'STORAGE', 'installation.domesticHotWater.kind', 'Declare the separate electric storage tank.');
  need(input.ceilingFan === undefined, 'ceilingFan', 'This heating combination does not admit a ceiling fan.');
  need(input.ceilingFanEnsemble === undefined, 'ceilingFanEnsemble', 'This heating combination does not admit a fan ensemble.');
  need(isRecord(initial), startPath, 'Declare independent Th-C and Th-D starts for each heating generator.');
  if (input.photovoltaic !== undefined) reasons.push(...validateCompactPhotovoltaic(input.photovoltaic));
  if (reasons.length > 0) return { status: 'invalid', reasons };

  let prepared: ReturnType<typeof prepareManualLogComplementaryHeating>;
  try {
    prepared = prepareManualLogComplementaryHeating(i.manualLogHeatingInstallation, input.id + '-part-group', compactShab(input.geometry));
  } catch (error) {
    if (error instanceof ManualLogStoveInputError) return invalid(ownerPath + '.generators.stove' +
      error.inputPath.slice('manualLogStove'.length), error.message);
    return invalid(ownerPath, error instanceof Error ? error.message : String(error));
  }
  const { installation, electric } = prepared;
  if (i.basis !== installation.basis) return invalid('installation.basis', 'The installation and its heating equipment need the same basis.');
  for (const [mode, key] of [['TH_C', 'thC'], ['TH_D', 'thD']] as const) {
    try { requireManualLogHeatingCheckpoint(initial[key], installation, 0, mode); }
    catch (error) { return invalid(startPath + '.' + key, error instanceof Error ? error.message : String(error)); }
  }
  // REQ-079. The elected ordinary slab must agree with all installed emitters.
  const principal = electric.find(owner => owner.role === 'electricAB' || owner.role === 'electricA');
  if (!principal) return invalid(ownerPath + '.emitter.electricOwnership', 'Declare the actual principal heating for part A.');
  const { spatialClass, convectionCategory, temporalControl, ceilingBand, source } = principal.emitter;
  const ownership = installation.emitter.electricOwnership;
  if (spatialClass === 'A' || convectionCategory === 'FLOOR_OR_LOW_TEMPERATURE_RADIANT' ||
      (ownership.kind === 'DISTINCT_AB' && (ownership.electricB.spatialClass === 'A' ||
        ownership.electricB.convectionCategory === 'FLOOR_OR_LOW_TEMPERATURE_RADIANT')))
    return invalid(ownerPath + '.emitter.electricOwnership', 'The ordinary slab is incompatible with a floor emitter.');
  if (installation.emitter.electricBath.spatialClass === 'A' || installation.emitter.electricBath.convectionCategory !== 'WALL_RADIANT')
    return invalid(ownerPath + '.emitter.electricBath', 'Use a wall radiant bathroom emitter with the ordinary slab.');

  // Reuse the declared principal's actual rating and controls for the shared electric checks.
  // Both modes receive the complete multi-owner component and their own explicit starting states.
  const { manualLogHeating, ...roomState } = input.initial;
  const { thC, thD } = manualLogHeating;
  const { undersizedHours, ...carry } = thC.stove;
  const heating: ManualLogStoveWithElectricPrincipalComponent = {
    id: 'heating', kind: 'MANUAL_LOG_STOVE_WITH_ELECTRIC_PRINCIPAL', distribution: installation.emitter.distribution,
    installation, start: { thc: { carry, undersizedHours, manualLogHeating: thC }, dh: thD },
  };
  const shared: CompactDirectJouleInput = { ...input, initial: roomState, installation: {
    kind: 'DIRECT_JOULE', source: i.source, basis: i.basis,
    emitter: { spatialClass, convectionCategory, temporalControl, ceilingBand, source },
    heatingGenerator: { nominalPowerW: principal.generator.nominalPower, source },
    heatingProgramming: i.heatingProgramming, ecsEmitter: i.ecsEmitter, domesticHotWater: i.domesticHotWater,
  } };
  const authored = authorWithPrincipal(shared, weather, heating);
  if (authored.status === 'invalid') return authored;
  const graph = authored.graph;
  if (graph.status !== 'composed') return invalid('installation', graph.reason);
  const mismatch = matchLevels(input);
  if (mismatch) return mismatch;
  const { request } = graph;
  const { components, services } = request.installation;
  const tank = components.find(component => component.id === services.DOMESTIC_HOT_WATER);
  if (graph.family !== 'MANUAL_LOG_STOVE_TANK' || components[0]?.kind !== heating.kind || services.HEATING !== heating.id ||
      tank?.kind !== 'DIRECT_JOULE_TANK_HOT_WATER') {
    return invalid('installation', 'The log stove and its electric principals require a separate electric tank.');
  }
  for (const [role, generator] of Object.entries(installation.generators)) {
    if (generator.generatorId === tank.system.generator.generatorId || generator.generationId === tank.system.generator.generationId)
      return invalid(ownerPath + '.generators.' + role, 'The heating generators and electric hot-water tank need distinct identities.');
  }
  const stove = installation.generators.stove;
  const { claims, claim } = componentClaims('Declared manual log stove and principal electric heating', stove.generatorId);
  const heatingPath = COMPOSED_HEATING + '.installation';
  claim(heatingPath, installation.source);
  claim(heatingPath + '.emitter', installation.emitter.source);
  if (i.levelBindings !== undefined) claim(heatingPath + '.emitter.levelInventory', i.levelBindings.source);
  claim(heatingPath + '.emitter.stove', installation.emitter.stove.source);
  claim(heatingPath + '.generators.stove', stove.source);
  claim(heatingPath + '.generators.stove.nominalPowerKW', stove.performanceSource);
  claim(heatingPath + '.generators.stove.efficiencyPercent', stove.performanceSource);
  claim(heatingPath + '.generators.stove.auxiliaryPower', stove.auxiliarySource);
  claim('installation.house.thc.heatingProgramming', i.source);
  for (const { role, emitter, generator } of electric) {
    const owner = componentClaims('Electric heating circuit and its served rooms', generator.generatorId);
    owner.claim(heatingPath + '.generators.' + role, emitter.source);
    owner.claim(heatingPath + (role === 'electricBath' ? '.emitter.' : '.emitter.electricOwnership.') + role, emitter.source);
    claims.push(...owner.claims);
  }
  // Each mode traces only its own stock. The common Th-C service slot repeats the stove's stock.
  for (const [suffix, checkpoint] of [['thc.manualLogHeating', thC], ['thc.carry', thC],
    ['thc.undersizedHours', thC], ['dh', thD]] as const) {
    claims.push({ inputPath: COMPOSED_HEATING + '.start.' + suffix, basis: 'CALLER_ASSUMPTION',
      description: 'Heating energy carried into the first hour and preceding shortage counts.',
      source: checkpoint.source, componentId: suffix === 'thc.carry' || suffix === 'thc.undersizedHours' ? stove.generatorId : heating.id });
  }
  const assumptions = request.assumptions.filter(item => !item.inputPath.startsWith(COMPOSED_HEATING + '.'));
  const outcome: Extract<CompactNativeFamilyResult, { status: 'authored' }> = {
    ...authored, graph: { ...graph, request: { ...request, assumptions: [...assumptions, ...claims] } },
    provenance: { ...authored.provenance, kind: 'COMPACT_RECTANGLE_MANUAL_LOG_PRINCIPAL_ELECTRIC',
      callerConventions: [...authored.provenance.callerConventions, startPath + '.thC', startPath + '.thD'] },
  };
  return input.photovoltaic === undefined ? outcome : withCompactGraphPhotovoltaic(outcome, input.photovoltaic);
}
