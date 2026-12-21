/** REQ-107: actual independent finite owners for complementary log/principal Joule heating. */
import { captureManualLogOwnData } from '../core/generation/manual-log-own-data.js';
import { calculateManualLogStoveHour, prepareManualLogStove, type ManualLogStoveDeclaration } from '../core/generation/manual-log-stove.js';
import { calculateDirectJouleHour, type DirectJouleGenerator } from '../core/generation/direct-joule.js';
import { resolveManualLogComplementaryEmission, type ManualLogComplementaryEmitterInput } from '../core/thermal-model/manual-log-heating-emission.js';
import { type PairedJouleEmitter } from '../core/thermal-model/dh-heating-emission.js';
import { wattHours, type WattHours } from '../utils/units.js';
import { partitionGroupEnergy } from '../utils/energy-partition.js';

export const MANUAL_LOG_COMPLEMENTARY_STORAGE_TOPOLOGY = 'MANUAL_LOG_STOVE_PRINCIPAL_ELECTRIC_SEPARATE_STORAGE_ECS' as const;
export type ManualLogComplementaryTopology = typeof MANUAL_LOG_COMPLEMENTARY_STORAGE_TOPOLOGY;
export function isManualLogComplementaryTopology(value: unknown): value is ManualLogComplementaryTopology {
  return value === MANUAL_LOG_COMPLEMENTARY_STORAGE_TOPOLOGY;
}
export interface ManualLogComplementaryHeatingInstallation {
  readonly emitter: ManualLogComplementaryEmitterInput;
  readonly generators: {
    readonly stove: ManualLogStoveDeclaration;
    readonly electricBath: DirectJouleGenerator;
    readonly electricAB?: DirectJouleGenerator;
    readonly electricA?: DirectJouleGenerator;
    readonly electricB?: DirectJouleGenerator;
  };
  readonly source: string;
  readonly basis: 'ACTUAL_DECLARATION' | 'REFERENCE_EQUIPMENT';
}
export interface ManualLogHeatingOwnerPredecessor {
  readonly generatorId: string;
  readonly generationId: string;
  readonly remainingEnergy: WattHours;
  readonly undersizedHours: number;
}
export interface ManualLogHeatingCheckpoint {
  readonly endHour: number;
  readonly mode: 'TH_C' | 'TH_D';
  readonly stove: ManualLogHeatingOwnerPredecessor;
  readonly electricBath: ManualLogHeatingOwnerPredecessor;
  readonly electricAB?: ManualLogHeatingOwnerPredecessor;
  readonly electricA?: ManualLogHeatingOwnerPredecessor;
  readonly electricB?: ManualLogHeatingOwnerPredecessor;
  readonly startupConvention: 'CALLER_AUTHORED_MODE_OWNED';
  readonly source: string;
}
type ElectricRole = 'electricAB' | 'electricA' | 'electricB' | 'electricBath';
function exact(value: unknown, keys: readonly string[], path: string): void {
  if (value === null || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length !== keys.length ||
      keys.some(key => !Object.hasOwn(value, key))) throw new Error(`${path} requires its complete closed owned record.`);
}
function electricOwners(installation: ManualLogComplementaryHeatingInstallation): readonly {
  readonly role: ElectricRole; readonly generator: DirectJouleGenerator; readonly emitter: PairedJouleEmitter;
}[] {
  const ownership = installation.emitter.electricOwnership;
  const generator = (role: ElectricRole): DirectJouleGenerator => {
    const actual = installation.generators[role];
    if (actual === undefined) throw new Error(`${role} requires its actual finite generation owner.`);
    return actual;
  };
  return ownership.kind === 'COMMON_AB'
    ? [{ role: 'electricAB', generator: generator('electricAB'), emitter: ownership.electricAB },
      { role: 'electricBath', generator: generator('electricBath'), emitter: installation.emitter.electricBath }]
    : [{ role: 'electricA', generator: generator('electricA'), emitter: ownership.electricA },
      { role: 'electricB', generator: generator('electricB'), emitter: ownership.electricB },
      { role: 'electricBath', generator: generator('electricBath'), emitter: installation.emitter.electricBath }];
}
const preparedInstances = new WeakSet<object>();
export function prepareManualLogComplementaryHeating(declaration: ManualLogComplementaryHeatingInstallation, groupId: string, groupAreaM2: number) {
  const installation = captureManualLogOwnData(declaration, 'manualLogHeatingInstallation');
  exact(installation, ['emitter', 'generators', 'source', 'basis'], 'manualLogHeatingInstallation');
  const emission = resolveManualLogComplementaryEmission(installation.emitter);
  const roles = installation.emitter.electricOwnership.kind === 'COMMON_AB' ? ['electricAB', 'electricBath'] : ['electricA', 'electricB', 'electricBath'];
  exact(installation.generators, ['stove', ...roles], 'manualLogHeatingInstallation.generators');
  if (typeof installation.source !== 'string' || !installation.source.trim() || !['ACTUAL_DECLARATION', 'REFERENCE_EQUIPMENT'].includes(installation.basis) ||
      installation.emitter.groupId !== groupId || installation.emitter.groupAreaM2 !== groupAreaM2)
    throw new Error('Log installation requires actual source, basis and matching group useful area.');
  const stove = prepareManualLogStove(installation.generators.stove);
  if (stove.groupId !== groupId || stove.generatorId !== installation.emitter.stove.generatorId ||
      stove.generationId !== installation.emitter.stove.generationId || stove.declaration.basis !== installation.basis)
    throw new Error('Log stove must preserve actual emitter/generation/group and installation source basis.');
  const electric = electricOwners(installation);
  for (const owner of electric) {
    const generator = owner.generator, emitter = owner.emitter;
    exact(generator, ['kind', 'generatorId', 'generationId', 'groupId', 'service', 'nominalPower'], `generators.${owner.role}`);
    if (generator.kind !== 'DIRECT_JOULE' || generator.service !== 'HEATING' || generator.groupId !== groupId ||
        generator.generatorId !== emitter.generatorId || generator.generationId !== emitter.generationId ||
        !Number.isFinite(generator.nominalPower) || generator.nominalPower <= 0)
      throw new Error(`${owner.role} requires matching actual positive finite-capacity heating-only Joule equipment.`);
  }
  const prepared = Object.freeze({ installation, emission: captureManualLogOwnData(emission, 'preparedManualLog.emission'), stove,
    electric: captureManualLogOwnData(electric, 'preparedManualLog.electric') });
  preparedInstances.add(prepared);
  return prepared;
}
export type PreparedManualLogComplementaryHeating = ReturnType<typeof prepareManualLogComplementaryHeating>;
export function requireManualLogHeatingCheckpoint(previous: ManualLogHeatingCheckpoint, installation: ManualLogComplementaryHeatingInstallation,
  endHour: number, mode: 'TH_C' | 'TH_D'): ManualLogHeatingCheckpoint {
  const checkpoint = captureManualLogOwnData(previous, 'manualLogHeatingCheckpoint');
  const owners = electricOwners(installation);
  exact(checkpoint, ['endHour', 'mode', 'stove', ...owners.map(owner => owner.role), 'startupConvention', 'source'], 'manualLogHeatingCheckpoint');
  if (checkpoint.endHour !== endHour || !Number.isSafeInteger(endHour) || endHour < 0 || checkpoint.mode !== mode || !['TH_C', 'TH_D'].includes(mode) ||
      checkpoint.startupConvention !== 'CALLER_AUTHORED_MODE_OWNED' || typeof checkpoint.source !== 'string' || !checkpoint.source.trim())
    throw new Error('Log checkpoint requires this complete adjacent mode-owned hour and explicit startup source.');
  const stocks = [{ role: 'stove' as const, generator: installation.generators.stove }, ...owners];
  for (const owner of stocks) {
    const stock = checkpoint[owner.role];
    exact(stock, ['generatorId', 'generationId', 'remainingEnergy', 'undersizedHours'], `manualLogHeatingCheckpoint.${owner.role}`);
    if (stock === undefined || stock.generatorId !== owner.generator.generatorId || stock.generationId !== owner.generator.generationId ||
        !Number.isFinite(stock.remainingEnergy) || stock.remainingEnergy < 0 || !Number.isSafeInteger(stock.undersizedHours) ||
        stock.undersizedHours < 0 || stock.undersizedHours > endHour)
      throw new Error(`${owner.role} requires its own finite carry and adjacent consecutive shortage counter.`);
  }
  return checkpoint;
}
/**
 * @source ✅ Annexe III Eqs811/825/1015/1060–1062: fresh source shares precede finite generation;
 * each actual owner preserves its carry/counters under common group programming. No shortage cascade.
 */
export function calculateManualLogComplementaryHeatingHour(prepared: PreparedManualLogComplementaryHeating, declaration: {
  readonly endHour: number; readonly mode: 'TH_C' | 'TH_D'; readonly freshGroupRequest: WattHours;
  readonly heatingAuthorized: boolean; readonly groupRestartActive: boolean; readonly previous: ManualLogHeatingCheckpoint;
}) {
  if (prepared === null || typeof prepared !== 'object' || !preparedInstances.has(prepared)) throw new Error('Log hour requires an authentic prepared installation.');
  const input = captureManualLogOwnData(declaration, 'manualLogHeatingHour');
  exact(input, ['endHour', 'mode', 'freshGroupRequest', 'heatingAuthorized', 'groupRestartActive', 'previous'], 'manualLogHeatingHour');
  if (!Number.isSafeInteger(input.endHour) || input.endHour < 1 || !['TH_C', 'TH_D'].includes(input.mode) ||
      !Number.isFinite(input.freshGroupRequest) || input.freshGroupRequest < 0 || typeof input.heatingAuthorized !== 'boolean' ||
      typeof input.groupRestartActive !== 'boolean' || (input.mode === 'TH_D' && input.groupRestartActive))
    throw new Error('Log hour requires finite group need, actual mode authorization and applicable common-group restart.');
  const previous = requireManualLogHeatingCheckpoint(input.previous, prepared.installation, input.endHour - 1, input.mode);
  const detail = <T extends { readonly remainingEnergy: WattHours }>(role: 'stove' | ElectricRole, emitterId: string, share: number,
    freshDemand: WattHours, generation: T) => {
    const prior = previous[role];
    if (prior === undefined) throw new Error(`${role} requires its own finite previous stock.`);
    const undersizedHours = generation.remainingEnergy > 0 && !input.groupRestartActive ? prior.undersizedHours + 1 : 0;
    return { emitterId, share, freshDemand, openingCarry: prior.remainingEnergy, generation,
      predecessor: { generatorId: prior.generatorId, generationId: prior.generationId, remainingEnergy: generation.remainingEnergy, undersizedHours },
      undersizing: { consecutiveHours: undersizedHours, shortThresholdExceeded: undersizedHours > 6, longThresholdExceeded: undersizedHours > 72 } };
  };
  const freshStove = partitionGroupEnergy(input.freshGroupRequest, prepared.emission.shares.stove, 'manualLogHeatingHour.stove.freshDemand');
  const stoveGeneration = calculateManualLogStoveHour(prepared.stove, { generatorId: prepared.stove.generatorId,
    generationId: prepared.stove.generationId, groupId: prepared.stove.groupId, endHour: input.endHour,
    enabled: input.heatingAuthorized, requestedEnergyIncludingCarry: wattHours(freshStove + previous.stove.remainingEnergy) });
  const stove = detail('stove', prepared.installation.emitter.stove.emitterId, prepared.emission.shares.stove, freshStove, stoveGeneration);
  const electric = prepared.electric.map(owner => {
    const prior = previous[owner.role], share = prepared.emission.shares[owner.role];
    if (prior === undefined || share === undefined) throw new Error(`${owner.role} requires its own predecessor and source share.`);
    const freshDemand = partitionGroupEnergy(input.freshGroupRequest, share, `manualLogHeatingHour.${owner.role}.freshDemand`), requested = wattHours(freshDemand + prior.remainingEnergy);
    const calculated = calculateDirectJouleHour(owner.generator, { ...owner.generator, endHour: input.endHour,
      requestedEnergyIncludingCarry: input.heatingAuthorized ? requested : wattHours(0) });
    const generation = input.heatingAuthorized ? calculated : { ...calculated, requestedEnergy: requested, remainingEnergy: requested };
    return { role: owner.role, ...detail(owner.role, owner.emitter.emitterId, share, freshDemand, generation) };
  });
  const electricBath = electric.find(owner => owner.role === 'electricBath');
  if (electricBath === undefined) throw new Error('Actual bathroom owner must remain separately executed.');
  const electricAB = electric.find(owner => owner.role === 'electricAB'), electricA = electric.find(owner => owner.role === 'electricA'),
    electricB = electric.find(owner => owner.role === 'electricB');
  const energySum = (values: readonly number[]): WattHours => {
    const sum = values.reduce((total, value) => total + value, 0);
    if (!Number.isFinite(sum) || sum < 0) throw new Error('Log aggregate service/carrier energies must remain finite and nonnegative.');
    return wattHours(sum);
  };
  const nextCheckpoint: ManualLogHeatingCheckpoint = { endHour: input.endHour, mode: input.mode, stove: stove.predecessor,
    electricBath: electricBath.predecessor, ...(electricAB === undefined ? {} : { electricAB: electricAB.predecessor }),
    ...(electricA === undefined ? {} : { electricA: electricA.predecessor }), ...(electricB === undefined ? {} : { electricB: electricB.predecessor }),
    startupConvention: previous.startupConvention, source: previous.source };
  return { stove, electricBath, ...(electricAB === undefined ? {} : { electricAB }), ...(electricA === undefined ? {} : { electricA }),
    ...(electricB === undefined ? {} : { electricB }),
    groupService: { freshDemand: input.freshGroupRequest,
      openingCarry: energySum([stove.openingCarry, ...electric.map(owner => owner.openingCarry)]),
      requestedEnergy: energySum([stoveGeneration.requestedEnergy, ...electric.map(owner => owner.generation.requestedEnergy)]),
      suppliedEnergy: energySum([stoveGeneration.suppliedEnergy, ...electric.map(owner => owner.generation.suppliedEnergy)]),
      remainingEnergy: energySum([stoveGeneration.remainingEnergy, ...electric.map(owner => owner.generation.remainingEnergy)]) },
    consumedWood: stoveGeneration.woodEnergy,
    consumedElectricity: energySum([stoveGeneration.auxiliaryEnergy, ...electric.map(owner => owner.generation.consumedEnergy)]),
    componentAmbientEnergy: stoveGeneration.componentAmbientEnergy, nextCheckpoint };
}
