/** REQ-100: three actual finite heating owners after one equivalent group emission. */
import { capturePelletOwnData } from '../core/generation/pellet-own-data.js';
import { calculatePelletStoveHour, preparePelletStove, type PelletStoveDeclaration } from '../core/generation/pellet-stove.js';
import { calculateDirectJouleHour, type DirectJouleGenerator } from '../core/generation/direct-joule.js';
import { resolvePelletComplementaryEmission, type PelletComplementaryEmitterInput, type PairedJouleEmitter } from '../core/thermal-model/dh-heating-emission.js';
import { wattHours, type WattHours } from '../utils/units.js';
import { partitionGroupEnergy } from '../utils/energy-partition.js';

export const PELLET_COMPLEMENTARY_TOPOLOGY = 'PELLET_STOVE_COMPLEMENTARY_ELECTRIC_INSTANTANEOUS_ECS' as const;
export const PELLET_COMPLEMENTARY_STORAGE_TOPOLOGY = 'PELLET_STOVE_COMPLEMENTARY_ELECTRIC_SEPARATE_STORAGE_ECS' as const;
export const PELLET_COMPLEMENTARY_CET_TOPOLOGY = 'PELLET_STOVE_COMPLEMENTARY_ELECTRIC_SEPARATE_THERMODYNAMIC_ECS' as const;
export type PelletComplementaryTopology = typeof PELLET_COMPLEMENTARY_TOPOLOGY | typeof PELLET_COMPLEMENTARY_STORAGE_TOPOLOGY | typeof PELLET_COMPLEMENTARY_CET_TOPOLOGY;
export function isPelletComplementaryTopology(value: unknown): value is PelletComplementaryTopology {
  return value === PELLET_COMPLEMENTARY_TOPOLOGY || value === PELLET_COMPLEMENTARY_STORAGE_TOPOLOGY || value === PELLET_COMPLEMENTARY_CET_TOPOLOGY;
}
export interface PelletComplementaryHeatingInstallation {
  readonly emitter: PelletComplementaryEmitterInput;
  readonly generators: { readonly stove: PelletStoveDeclaration; readonly electricB: DirectJouleGenerator; readonly electricBath: DirectJouleGenerator; readonly electricO?: DirectJouleGenerator };
  readonly source: string;
  readonly basis: 'ACTUAL_DECLARATION' | 'REFERENCE_EQUIPMENT';
}
export interface PelletHeatingOwnerPredecessor {
  readonly generatorId: string;
  readonly generationId: string;
  readonly remainingEnergy: WattHours;
  readonly undersizedHours: number;
}
export interface PelletHeatingCheckpoint {
  readonly endHour: number;
  readonly mode: 'TH_C' | 'TH_D';
  readonly stove: PelletHeatingOwnerPredecessor;
  readonly electricB: PelletHeatingOwnerPredecessor;
  readonly electricBath: PelletHeatingOwnerPredecessor;
  readonly electricO?: PelletHeatingOwnerPredecessor;
  readonly startupConvention: 'CALLER_AUTHORED_MODE_OWNED';
  readonly source: string;
}
const roles = ['stove', 'electricB', 'electricBath'] as const;
const preparedInstances = new WeakSet<object>();
function exact(value: object, keys: readonly string[], path: string): void {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length !== keys.length || keys.some(key => !Object.hasOwn(value, key))) throw new Error(`${path} requires its complete closed owned record.`);
}
export function preparePelletComplementaryHeating(declaration: PelletComplementaryHeatingInstallation, groupId: string, groupAreaM2: number) {
  const installation = capturePelletOwnData(declaration, 'pelletHeatingInstallation');
  exact(installation, ['emitter', 'generators', 'source', 'basis'], 'pelletHeatingInstallation');
  const selectedOutside = installation.emitter.outsideElectric;
  const distinctOutside = selectedOutside?.kind === 'DISTINCT';
  exact(installation.generators, [...roles, ...(distinctOutside ? ['electricO'] : [])], 'pelletHeatingInstallation.generators');
  const emission = resolvePelletComplementaryEmission(installation.emitter);
  if (typeof installation.source !== 'string' || !installation.source.trim() || !['ACTUAL_DECLARATION', 'REFERENCE_EQUIPMENT'].includes(installation.basis) ||
      installation.emitter.groupId !== groupId || installation.emitter.groupAreaM2 !== groupAreaM2) throw new Error('Pellet installation requires source, basis and actual matching group useful area.');
  const stove = preparePelletStove(installation.generators.stove);
  for (const role of roles) {
    const generator = installation.generators[role], emitter = installation.emitter[role];
    if (generator.groupId !== groupId || generator.generatorId !== emitter.generatorId || generator.generationId !== emitter.generationId) throw new Error(`${role} must preserve its actual emission/generation/group owners.`);
    if (role !== 'stove') {
      const electricGenerator = installation.generators[role];
      exact(electricGenerator, ['kind', 'generatorId', 'generationId', 'groupId', 'service', 'nominalPower'], `generators.${role}`);
      if (electricGenerator.kind !== 'DIRECT_JOULE' || electricGenerator.service !== 'HEATING' || !Number.isFinite(electricGenerator.nominalPower) || electricGenerator.nominalPower <= 0) throw new Error(`${role} requires actual finite positive-capacity heating-only Joule equipment.`);
    }
  }
  let electricO: { readonly generator: DirectJouleGenerator; readonly emitter: PairedJouleEmitter } | undefined;
  if (selectedOutside?.kind === 'DISTINCT') {
    const generator = installation.generators.electricO, emitter = selectedOutside.emitter;
    if (generator === undefined) throw new Error('Distinct O service requires its actual finite generator.');
    exact(generator, ['kind', 'generatorId', 'generationId', 'groupId', 'service', 'nominalPower'], 'generators.electricO');
    if (generator.kind !== 'DIRECT_JOULE' || generator.service !== 'HEATING' || generator.groupId !== groupId ||
        generator.generatorId !== emitter.generatorId || generator.generationId !== emitter.generationId ||
        !Number.isFinite(generator.nominalPower) || generator.nominalPower <= 0) throw new Error('Distinct O requires matching actual finite positive-capacity heating-only Joule equipment.');
    electricO = { generator, emitter };
  }
  if (stove.declaration.basis !== installation.basis) throw new Error('Pellet installation/product source basis must agree.');
  const prepared = Object.freeze({ installation, emission: capturePelletOwnData(emission, 'preparedPellet.emission'), stove, ...(electricO === undefined ? {} : { electricO: capturePelletOwnData(electricO, 'preparedPellet.electricO') }) });
  preparedInstances.add(prepared);
  return prepared;
}
export type PreparedPelletComplementaryHeating = ReturnType<typeof preparePelletComplementaryHeating>;
export function requirePelletHeatingCheckpoint(previous: PelletHeatingCheckpoint, installation: PelletComplementaryHeatingInstallation,
  endHour: number, mode: 'TH_C' | 'TH_D'): PelletHeatingCheckpoint {
  const checkpoint = capturePelletOwnData(previous, 'pelletHeatingCheckpoint');
  const distinctOutside = installation.emitter.outsideElectric?.kind === 'DISTINCT';
  exact(checkpoint, ['endHour', 'mode', 'stove', 'electricB', 'electricBath', 'startupConvention', 'source',
    ...(distinctOutside ? ['electricO'] : [])], 'pelletHeatingCheckpoint');
  if (checkpoint.endHour !== endHour || !Number.isSafeInteger(endHour) || endHour < 0 || checkpoint.mode !== mode ||
      checkpoint.startupConvention !== 'CALLER_AUTHORED_MODE_OWNED' || typeof checkpoint.source !== 'string' || !checkpoint.source.trim()) throw new Error('Pellet checkpoint must belong to this complete adjacent mode-owned hour.');
  for (const role of roles) {
    const stock = checkpoint[role], generator = installation.generators[role];
    exact(stock, ['generatorId', 'generationId', 'remainingEnergy', 'undersizedHours'], `pelletHeatingCheckpoint.${role}`);
    if (stock.generatorId !== generator.generatorId || stock.generationId !== generator.generationId ||
        !Number.isFinite(stock.remainingEnergy) || stock.remainingEnergy < 0 || !Number.isSafeInteger(stock.undersizedHours) ||
        stock.undersizedHours < 0 || stock.undersizedHours > endHour) throw new Error(`${role} requires its own finite carry and adjacent consecutive shortage counter.`);
  }
  if (distinctOutside) {
    const stock = checkpoint.electricO, generator = installation.generators.electricO;
    if (stock === undefined || generator === undefined) throw new Error('Distinct O must preserve its own checkpoint and generator.');
    exact(stock, ['generatorId', 'generationId', 'remainingEnergy', 'undersizedHours'], 'pelletHeatingCheckpoint.electricO');
    if (stock.generatorId !== generator.generatorId || stock.generationId !== generator.generationId || !Number.isFinite(stock.remainingEnergy) ||
        stock.remainingEnergy < 0 || !Number.isSafeInteger(stock.undersizedHours) || stock.undersizedHours < 0 || stock.undersizedHours > endHour)
      throw new Error('O requires its own finite carry and adjacent consecutive shortage counter.');
  }
  return checkpoint;
}
/** ✅ Eqs811/825/1015/1060–1062: common group control, own fresh shares/stocks; no shortage cascade. */
export function calculatePelletComplementaryHeatingHour(prepared: PreparedPelletComplementaryHeating, declaration: {
  readonly endHour: number; readonly mode: 'TH_C' | 'TH_D'; readonly freshGroupRequest: WattHours;
  readonly heatingAuthorized: boolean; readonly groupRestartActive: boolean; readonly previous: PelletHeatingCheckpoint;
}) {
  if (prepared === null || typeof prepared !== 'object' || !preparedInstances.has(prepared)) throw new Error('Pellet hour requires an authentic prepared installation.');
  const input = capturePelletOwnData(declaration, 'pelletHeatingHour');
  exact(input, ['endHour', 'mode', 'freshGroupRequest', 'heatingAuthorized', 'groupRestartActive', 'previous'], 'pelletHeatingHour');
  if (!Number.isSafeInteger(input.endHour) || input.endHour < 1 || !['TH_C', 'TH_D'].includes(input.mode) ||
      !Number.isFinite(input.freshGroupRequest) || input.freshGroupRequest < 0 || typeof input.heatingAuthorized !== 'boolean' ||
      typeof input.groupRestartActive !== 'boolean' || (input.mode === 'TH_D' && input.groupRestartActive)) throw new Error('Pellet hour requires finite actual group need, own mode authorization and applicable group restart.');
  const previous = requirePelletHeatingCheckpoint(input.previous, prepared.installation, input.endHour - 1, input.mode);
  const owner = (role: typeof roles[number]) => {
    const generator = prepared.installation.generators[role], prior = previous[role];
    const freshDemand = partitionGroupEnergy(input.freshGroupRequest, prepared.emission.shares[role], `pelletHeatingHour.${role}.freshDemand`);
    return { generator, freshDemand, requested: wattHours(freshDemand + prior.remainingEnergy), prior };
  };
  const s = owner('stove');
  const stoveGeneration = calculatePelletStoveHour(prepared.stove, { generatorId: s.generator.generatorId,
    generationId: s.generator.generationId, groupId: s.generator.groupId, endHour: input.endHour,
    enabled: input.heatingAuthorized, requestedEnergyIncludingCarry: s.requested });
  const electric = (role: 'electricB' | 'electricBath') => {
    const state = owner(role), generator = prepared.installation.generators[role];
    const calculated = calculateDirectJouleHour(generator, { ...generator, endHour: input.endHour,
      requestedEnergyIncludingCarry: input.heatingAuthorized ? state.requested : wattHours(0) });
    const generation = input.heatingAuthorized ? calculated : { ...calculated, requestedEnergy: state.requested, remainingEnergy: state.requested };
    return { ...state, generation };
  };
  const b = electric('electricB'), bath = electric('electricBath');
  const result = <T extends { readonly remainingEnergy: WattHours }>(role: typeof roles[number], freshDemand: WattHours, generation: T) => {
    const prior = previous[role];
    const undersizedHours = generation.remainingEnergy > 0 && !input.groupRestartActive ? prior.undersizedHours + 1 : 0;
    return { emitterId: prepared.installation.emitter[role].emitterId, share: prepared.emission.shares[role],
      freshDemand, openingCarry: prior.remainingEnergy, generation,
      predecessor: { generatorId: prior.generatorId, generationId: prior.generationId, remainingEnergy: generation.remainingEnergy, undersizedHours },
      undersizing: { consecutiveHours: undersizedHours, shortThresholdExceeded: undersizedHours > 6, longThresholdExceeded: undersizedHours > 72 } };
  };
  const stove = result('stove', s.freshDemand, stoveGeneration), electricB = result('electricB', b.freshDemand, b.generation), electricBath = result('electricBath', bath.freshDemand, bath.generation);
  const electricO = (() => {
    if (prepared.electricO === undefined) return undefined;
    const prior = previous.electricO, share = prepared.emission.shares.electricO;
    if (prior === undefined || share === undefined) throw new Error('Distinct O finite generation requires actual predecessor and source service share.');
    const freshDemand = partitionGroupEnergy(input.freshGroupRequest, share, 'pelletHeatingHour.electricO.freshDemand'), requested = wattHours(freshDemand + prior.remainingEnergy);
    const generator = prepared.electricO.generator;
    const calculated = calculateDirectJouleHour(generator, { ...generator, endHour: input.endHour,
      requestedEnergyIncludingCarry: input.heatingAuthorized ? requested : wattHours(0) });
    const generation = input.heatingAuthorized ? calculated : { ...calculated, requestedEnergy: requested, remainingEnergy: requested };
    const undersizedHours = generation.remainingEnergy > 0 && !input.groupRestartActive ? prior.undersizedHours + 1 : 0;
    return { emitterId: prepared.electricO.emitter.emitterId, share, freshDemand, openingCarry: prior.remainingEnergy, generation,
      predecessor: { generatorId: prior.generatorId, generationId: prior.generationId, remainingEnergy: generation.remainingEnergy, undersizedHours },
      undersizing: { consecutiveHours: undersizedHours, shortThresholdExceeded: undersizedHours > 6, longThresholdExceeded: undersizedHours > 72 } };
  })();
  const energySum = (values: readonly number[]) => {
    const sum = values.reduce((total, value) => total + value, 0);
    if (!Number.isFinite(sum) || sum < 0) throw new Error('Pellet aggregate service and carrier energies must remain finite and nonnegative.');
    return wattHours(sum);
  };
  return { stove, electricB, electricBath, ...(electricO === undefined ? {} : { electricO }),
    groupService: { freshDemand: input.freshGroupRequest,
      openingCarry: energySum([s.prior.remainingEnergy, b.prior.remainingEnergy, bath.prior.remainingEnergy, ...(electricO === undefined ? [] : [electricO.openingCarry])]),
      requestedEnergy: energySum([stoveGeneration.requestedEnergy, b.generation.requestedEnergy, bath.generation.requestedEnergy, ...(electricO === undefined ? [] : [electricO.generation.requestedEnergy])]),
      suppliedEnergy: energySum([stoveGeneration.suppliedEnergy, b.generation.suppliedEnergy, bath.generation.suppliedEnergy, ...(electricO === undefined ? [] : [electricO.generation.suppliedEnergy])]),
      remainingEnergy: energySum([stoveGeneration.remainingEnergy, b.generation.remainingEnergy, bath.generation.remainingEnergy, ...(electricO === undefined ? [] : [electricO.generation.remainingEnergy])]) },
    consumedWood: energySum([stoveGeneration.woodEnergy]),
    consumedElectricity: energySum([stoveGeneration.auxiliaryEnergy, b.generation.consumedEnergy, bath.generation.consumedEnergy, ...(electricO === undefined ? [] : [electricO.generation.consumedEnergy])]),
    componentAmbientEnergy: stoveGeneration.componentAmbientEnergy,
    nextCheckpoint: { endHour: input.endHour, mode: input.mode, stove: stove.predecessor, electricB: electricB.predecessor,
      electricBath: electricBath.predecessor, ...(electricO === undefined ? {} : { electricO: electricO.predecessor }), startupConvention: previous.startupConvention, source: previous.source } };
}
