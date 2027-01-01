/**
 * Check shared air/water heat pumps at their component paths (REQ-069/093/094/096).
 * Heating-only units use the same emitter typology and Table 95 outdoor-law checks.
 */
import { resolveHeatingEmitterTypology, isSourceHeatingEmitterTypology, HeatingEmitterTypologyInputError, type HydronicHeatingMode } from '../core/generation/heating-emitter-typology.js';
import { assessSharedHpJouleHeatingBackup, type SharedHpCascadeHeatPumpOwner } from '../core/generation/shared-hp-joule-heating-backup.js';
import type { Building } from '../core/building/types.js';
import { dhSingleHydronicRadiatorEmitterStrayKeys, hydronicMember, isRadiatorClass, resolveDhSingleHydronicRadiatorEmitter,
  resolveRadiatorsWithElectricEmission, type DhSharedHpGroupEmitterInput, type RadiatorsWithElectricEmitterInput,
  type DhSingleHydronicRadiatorEmitterInput } from '../core/thermal-model/dh-heating-emission.js';
import { SharedChargeExchangerInputError, resolveSharedChargeExchanger, prepareIndirectHpStorage, type IndirectHpStorageSystem } from '../core/thermal-model/dh-indirect-hp-storage.js';
import { hydronicRadiatorCircuitStrayKeys, RADIATOR_GROUP_NETWORK_KEYS, resolveHeatingOutdoorLawSettings, resolveSiteHeatingCircuit,
  HeatingOutdoorLawInputError, type HeatingTemperatureControlDeclaration, type SharedHpGroupHydraulicCircuitDeclaration } from '../core/thermal-model/underfloor-hydraulic-hour.js';
import type { Meters } from '../utils/units.js';
import type { ResidentialSharedHpStorageSystem } from '../simulation/residential-shared-hp-storage-hour.js';
import { radiatorsBesideFloorIssue } from '../authoring/floor-and-radiators.js';
import { ConsumerInputError, requireInput } from './consumer-input.js';
import type { ResidentialUnsupportedReason } from '../authoring/residential-evaluation-types.js';

/** The actual installed pair owns the source class and checks every entered numeric code before simulation. */
export function requireHeatingTypology(product: HydronicHeatingMode, emitter: DhSharedHpGroupEmitterInput,
  hydraulic: SharedHpGroupHydraulicCircuitDeclaration, site: Building['location'], altitude: Meters,
  groupId: string, paths: { product: string; emitter: string; hydraulic: string }): void {
  const value = product?.compressor?.emitterTypology;
  if (typeof value !== 'number' && !isSourceHeatingEmitterTypology(value)) throw new ConsumerInputError({
    code: value === undefined ? 'MISSING_INPUT' : 'INVALID_DECLARATION',
    inputPaths: [`${paths.product}.compressor.emitterTypology`], message: 'Declare an entered typology or the exact heating source election.' });
  requireInput(hydraulic !== null && typeof hydraulic === 'object' && hydraulic.temperatureControl !== undefined && hydraulic.temperatureControl !== null,
    hydraulic === undefined || hydraulic === null || hydraulic.temperatureControl === undefined ? 'MISSING_INPUT' : 'INVALID_DECLARATION',
    [paths.hydraulic], 'Heating typology requires the actual installed hydraulic circuit and temperature law.');
  try {
    const circuit = resolveSiteHeatingCircuit(hydraulic, site, altitude).circuit;
    resolveHeatingEmitterTypology(product, { groupId, generationId: circuit.generationId,
      emitter: emitter === undefined || emitter === null ? emitter : hydronicMember(emitter), hydraulic: circuit });
  } catch (error) {
    if (!(error instanceof HeatingEmitterTypologyInputError)) throw error;
    const path = error.operand.startsWith('compressor.') ? `${paths.product}.${error.operand}`
      : error.operand.startsWith('emitter') ? `${paths.emitter}${error.operand.slice('emitter'.length)}`
        : paths.hydraulic;
    throw new ConsumerInputError({ code: error.code, inputPaths: [path], message: error.message });
  }
}
/** A heating election cannot be moved to a declared ECS/cooling compressor. */
export function refuseMisplacedHeatingTypology(value: unknown, path: string): void {
  if (value === null || typeof value !== 'object' || !('compressor' in value)) return;
  const compressor = value.compressor;
  if (compressor === null || typeof compressor !== 'object' || !('emitterTypology' in compressor)) return;
  const typology = compressor.emitterTypology;
  if (typology !== null && typeof typology === 'object' && 'kind' in typology && typology.kind === 'SOURCE_HEATING_EMITTER_TYPOLOGY') {
    throw new ConsumerInputError({ code: 'INVALID_DECLARATION', inputPaths: [`${path}.compressor.emitterTypology`],
      message: 'The source typology choice applies only to an actual owned hydronic heating emitter.' });
  }
}

/** Map only Table95 declaration errors to their actual public control field. */
export function requireHeatingOutdoorSettings(control: Extract<HeatingTemperatureControlDeclaration, { readonly kind: 'OUTDOOR_MODULATED' }>, path: string): void {
  try { resolveHeatingOutdoorLawSettings(control); }
  catch (error) {
    if (!(error instanceof HeatingOutdoorLawInputError)) throw error;
    throw new ConsumerInputError({ code: error.code, inputPaths: [`${path}.${error.operand}`], message: error.message });
  }
}

export function requireIntegratedTankDeclaration(value: IndirectHpStorageSystem, prefix: string): void {
  try { resolveSharedChargeExchanger(value?.chargeExchanger, value?.volume); }
  catch (error) {
    if (!(error instanceof SharedChargeExchangerInputError)) throw error;
    throw new ConsumerInputError({ code: error.code, inputPaths: [`${prefix}.${error.field}`], message: error.message });
  }
  if (value === undefined || value.productionType === 0) return;
  try { prepareIndirectHpStorage(value); }
  catch (error) {
    throw new ConsumerInputError({ code: 'INVALID_DECLARATION', inputPaths: [prefix],
      message: error instanceof Error ? error.message : String(error) });
  }
}

/** REQ-093: an optional shared-generation Joule heating backup, refused at its own path before any simulation. */
export function requireSharedHeatingBackupDeclaration(system: unknown, prefix: string): void {
  if (system === null || typeof system !== 'object') return;
  const shared = system as { readonly heatingBackup?: unknown; readonly heatPump?: SharedHpCascadeHeatPumpOwner };
  if (shared.heatingBackup === undefined) return;
  const [first, ...more] = assessSharedHpJouleHeatingBackup(shared.heatingBackup, shared.heatPump).map((refused): ResidentialUnsupportedReason => ({
    code: refused.kind === 'MISSING_INPUT' ? 'MISSING_INPUT'
      : refused.kind === 'UNSUPPORTED_SCOPE' ? 'UNSUPPORTED_RESIDENTIAL_SCOPE' : 'INVALID_DECLARATION',
    inputPaths: [`${prefix}.heatingBackup${refused.inputPath}`], message: refused.message }));
  if (first !== undefined) throw new ConsumerInputError(first, ...more);
  const storage = (system as { storage?: IndirectHpStorageSystem }).storage;
  if (storage !== undefined && storage.productionType !== 0 && storage.backup.generatorId ===
    (shared.heatingBackup as { generatorId: string }).generatorId) {
    throw new ConsumerInputError({ code: 'INVALID_DECLARATION', inputPaths: [`${prefix}.storage.backup.generatorId`, `${prefix}.heatingBackup.generatorId`],
      message: 'The ECS tank Joule backup and heating Joule backup must have distinct generator identities; a Joule generator is not mixed-service (A:24587).' });
  }
}

/** AMB-089: check the pair as a whole, then hand its radiators to the checks of a water circuit. */
function soleHydronicDeclaration(value: unknown, path: string): Record<string, unknown> | undefined {
  const emitter = value as Record<string, unknown> | undefined;
  if (emitter?.kind !== 'HYDRONIC_RADIATORS_AND_ELECTRIC_EMITTER') return emitter;
  const pair = value as RadiatorsWithElectricEmitterInput;
  try { resolveRadiatorsWithElectricEmission(pair); }
  catch (error) {
    throw new ConsumerInputError({ code: 'INVALID_DECLARATION', inputPaths: [path], message: error instanceof Error ? error.message : String(error) });
  }
  return { ...hydronicMember(pair) };
}

/**
 * REQ-096: the shared air/water heat pump's hydronic group, surfaced at its own paths before any
 * simulation. A floor keeps its REQ-066/072 checks in the kernel; radiators need their closed
 * emitter and circuit key sets, the declared whole-network operands with a reference (§8.8 Table 97
 * prints no default), a Table 87 status (a certified value at least 0,4 K) and Typo_emetteur_ch 2.
 */
export function requireSharedHydronicGroupDeclaration(emitterValue: unknown, hydraulicValue: unknown, heatPumpValue: unknown,
  paths: { readonly emitter: string; readonly hydraulic: string; readonly heatPump: string }): void {
  const emitter = soleHydronicDeclaration(emitterValue, paths.emitter);
  const hydraulic = hydraulicValue as Record<string, unknown> | undefined;
  const radiator = emitter?.kind === 'SINGLE_HYDRONIC_RADIATOR';
  const radiatorNetwork = hydraulic !== null && typeof hydraulic === 'object' && 'network' in hydraulic;
  requireInput(!radiator || (hydraulic !== null && typeof hydraulic === 'object'), 'MISSING_INPUT', [paths.hydraulic],
    'Radiators need their declared type-1 group circuit with its WHOLE_RADIATOR_NETWORK.');
  requireInput(radiator === radiatorNetwork, 'EQUIPMENT_SCENARIO_MISMATCH', [`${paths.emitter}.kind`, `${paths.hydraulic}`],
    'Radiators run on a WHOLE_RADIATOR_NETWORK circuit and a floor on its feeder circuit; the emitter and its group network must match.');
  if (!radiator) {
    const issue = radiatorsBesideFloorIssue(emitter, hydraulic);
    return requireInput(issue === undefined, 'INVALID_DECLARATION', [issue === undefined ? '' : `${paths[issue.of]}.${issue.at}`], issue?.message ?? '');
  }
  const stray = [...dhSingleHydronicRadiatorEmitterStrayKeys(emitter).map(key => `${paths.emitter}.${key}`),
    ...hydronicRadiatorCircuitStrayKeys(hydraulic).map(key => `${paths.hydraulic}.${key}`)];
  const [firstStray, ...moreStray] = stray.map((path): ResidentialUnsupportedReason => ({ code: 'INVALID_DECLARATION',
    inputPaths: [path], message: 'Undeclared radiator emitter or circuit key; no floor, Joule or other-status operand is ignored.' }));
  if (firstStray !== undefined) throw new ConsumerInputError(firstStray, ...moreStray);
  requireInput(emitter.servedAreaRatio === 1 && emitter.servedEnergyRatio === 1, 'UNSUPPORTED_RESIDENTIAL_SCOPE',
    [`${paths.emitter}.servedAreaRatio`, `${paths.emitter}.servedEnergyRatio`],
    'The radiators must be the group\'s sole full-share emitter (Rat = 1); declare an electric emitter in the other rooms as HYDRONIC_RADIATORS_AND_ELECTRIC_EMITTER (AMB-089).');
  const network = hydraulic?.network as Record<string, unknown> | undefined;
  requireInput(network !== null && typeof network === 'object', 'MISSING_INPUT',
    [`${paths.hydraulic}.network`], 'Declare the whole radiator network (kind WHOLE_RADIATOR_NETWORK) with its lengths and linear U.');
  requireInput(network.kind === 'WHOLE_RADIATOR_NETWORK', network.kind === undefined ? 'MISSING_INPUT' : 'INVALID_DECLARATION',
    [`${paths.hydraulic}.network.kind`], 'The radiator group network kind is WHOLE_RADIATOR_NETWORK (supply and return, heated and unheated parts).');
  const missing = RADIATOR_GROUP_NETWORK_KEYS.filter(key => key !== 'kind' && (key === 'declarationReference'
    ? typeof network[key] !== 'string' || !(network[key] as string).trim()
    : typeof network[key] !== 'number' || !Number.isFinite(network[key]) || (network[key] as number) < 0));
  const [firstMissing, ...moreMissing] = missing.map((key): ResidentialUnsupportedReason => ({
    code: network[key] === undefined ? 'MISSING_INPUT' : 'INVALID_DECLARATION', inputPaths: [`${paths.hydraulic}.network.${key}`],
    message: '§8.8 Table 97 gives Lvc, Lhvc and Umoyen no conventional value: declare each (finite, nonnegative) with the reference it comes from.' }));
  if (firstMissing !== undefined) throw new ConsumerInputError(firstMissing, ...moreMissing);
  requireInput(isRadiatorClass(emitter.spatialClass, emitter.classOfOtherEmitters),
    emitter.spatialClass === undefined ? 'MISSING_INPUT' : 'INVALID_DECLARATION', [`${paths.emitter}.spatialClass`],
    'Radiators take a declared Table 82 class B3 (« émetteurs rayonnants (autres que plancher) ») or C (« autres cas »); A, B1 and B2 name other emitters. B1 and B2 need classOfOtherEmitters: true.');
  const control = emitter.temporalControl as Record<string, unknown> | undefined;
  if (control?.status === 'CERTIFIED') {
    const variation = control.variationK;
    requireInput(typeof variation === 'number' && Number.isFinite(variation) && variation >= .4,
      variation === undefined ? 'MISSING_INPUT' : 'INVALID_DECLARATION', [`${paths.emitter}.temporalControl.variationK`],
      'A certified temporal variation « ne peut être inférieure … à 0,4 K pour les autres types d\'émetteur de chauffage » (Table 87 text, A 18141).');
  }
  try { resolveDhSingleHydronicRadiatorEmitter(emitter as unknown as DhSingleHydronicRadiatorEmitterInput); }
  catch (error) {
    throw new ConsumerInputError({ code: 'INVALID_DECLARATION', inputPaths: [paths.emitter],
      message: error instanceof Error ? error.message : String(error) });
  }
  const typologyPath = `${paths.heatPump}.heating.compressor.emitterTypology`;
  const typology = (heatPumpValue as { heating?: { compressor?: { emitterTypology?: unknown } } } | undefined)
    ?.heating?.compressor?.emitterTypology;
  requireInput(typology === 2 || typology === 3 || isSourceHeatingEmitterTypology(typology), typology === undefined ? 'MISSING_INPUT' : 'INVALID_DECLARATION', [typologyPath],
    'Typo_emetteur_ch must be 2 « Radiateurs » for the declared radiators (Table 216 Dfou0 = 19 min), or 3, the default of a water circuit (6 min).');
}

/**
 * REQ-074: the reversible triple-service cooling link names the executed shared heating/ECS machine (its
 * generator, generation and group) and its tank assembly, in the evaluated zone and group. `paths` names the
 * link, the heat pump and the tank at the caller's addresses.
 */
export function requireReversibleSharedHpCoolingLink(cooling: unknown, system: ResidentialSharedHpStorageSystem | undefined,
  owner: { readonly zoneId: string; readonly groupId: string }, paths: { cooling: string; heatPump: string; storage: string }): void {
  const link = cooling as { kind?: unknown; generatorId?: unknown; generationId?: unknown; storageAssemblyId?: unknown; zoneId?: unknown;
    groupId?: unknown } | undefined | null;
  const named = (value: unknown) => typeof value === 'string' && value.trim().length > 0;
  requireInput(link?.kind === 'REVERSIBLE_SHARED_AIR_WATER_HP_COOLING' &&
    named(link.generatorId) && named(link.generationId) && named(link.storageAssemblyId) &&
    link.generatorId === system?.heatPump?.generatorId &&
    link.generationId === system?.heatPump?.generationId &&
    link.groupId === system?.heatPump?.groupId &&
    link.generatorId === system?.storage?.generatorId &&
    link.generationId === system?.storage?.generationId &&
    link.storageAssemblyId === system?.storage?.assemblyId &&
    link.zoneId === owner.zoneId && link.groupId === owner.groupId,
  'EQUIPMENT_SCENARIO_MISMATCH', [paths.cooling, paths.heatPump, paths.storage],
  'Actual reversible cooling must name the executed shared heating/ECS generator and tank assembly.');
}
