/** REQ-097: exactly two singleton-group Joule generations after one equivalent group emission step. */
import { calculateDirectJouleHour, type DirectJouleGenerator } from '../core/generation/direct-joule.js';
import { resolvePairedJouleTowelEmission, type PairedJouleTowelEmitterInput } from '../core/thermal-model/dh-heating-emission.js';
import { type WattHours, wattHours } from '../utils/units.js';
import { partitionGroupEnergy } from '../utils/energy-partition.js';

export interface PairedJouleGenerationPredecessor {
  readonly generatorId: string;
  readonly generationId: string;
  readonly remainingEnergy: WattHours;
  readonly undersizedHours: number;
}
export interface PairedJouleHeatingInstallation {
  readonly ordinary: DirectJouleGenerator;
  readonly towel: DirectJouleGenerator;
}
export function requirePairedJouleHeatingInstallation(emitter: PairedJouleTowelEmitterInput,
  generators: PairedJouleHeatingInstallation, groupId: string, groupAreaM2: number): void {
  resolvePairedJouleTowelEmission(emitter);
  if (!generators || typeof generators !== 'object' || Array.isArray(generators) ||
      Object.keys(generators).length !== 2 || !Object.hasOwn(generators, 'ordinary') || !Object.hasOwn(generators, 'towel') ||
      emitter.groupId !== groupId || emitter.groupAreaM2 !== groupAreaM2) {
    throw new Error('Paired Joule requires exactly its ordinary/towel actual generators and matched group area/ownership.');
  }
  for (const role of ['ordinary', 'towel'] as const) {
    const generator = generators[role];
    if (!generator || typeof generator !== 'object' || Array.isArray(generator) ||
        Object.keys(generator).some(key => !['kind', 'generatorId', 'generationId', 'groupId', 'service', 'nominalPower'].includes(key)) ||
        generator.kind !== 'DIRECT_JOULE' || generator.service !== 'HEATING' || generator.groupId !== groupId ||
        generator.generatorId !== emitter[role].generatorId || generator.generationId !== emitter[role].generationId ||
        !Number.isFinite(generator.nominalPower) || generator.nominalPower <= 0) {
      throw new Error(`Paired Joule ${role} requires its complete identified finite positive-capacity heating-only generator.`);
    }
  }
}
/**
 * ✅ Eq811/825 allocate fresh equivalent group demand by actual Rat_eff, then Eq1015 adds each own predecessor.
 * §8.4 singleton season / §8.5 one group restart are passed once by the group owner. Eq1060 uses that SAME restart.
 * Finite generation changes neither the ideal thermal successor nor the group season/restart history operand.
 */
export function calculatePairedJouleTowelGenerationHour(input: {
  readonly emitter: PairedJouleTowelEmitterInput;
  readonly generators: PairedJouleHeatingInstallation;
  readonly endHour: number;
  readonly freshGroupRequest: WattHours;
  readonly effectiveHeatingAuthorized: boolean;
  readonly groupRestartActive: boolean;
  readonly previous: { readonly ordinary: PairedJouleGenerationPredecessor; readonly towel: PairedJouleGenerationPredecessor };
}) {
  requirePairedJouleHeatingInstallation(input.emitter, input.generators, input.emitter.groupId, input.emitter.groupAreaM2);
  if (!Number.isSafeInteger(input.endHour) || input.endHour < 1 || !Number.isFinite(input.freshGroupRequest) ||
      input.freshGroupRequest < 0 || typeof input.effectiveHeatingAuthorized !== 'boolean' || typeof input.groupRestartActive !== 'boolean' ||
      !input.previous || typeof input.previous !== 'object' || Array.isArray(input.previous) ||
      Object.keys(input.previous).length !== 2 || !Object.hasOwn(input.previous, 'ordinary') || !Object.hasOwn(input.previous, 'towel')) {
    throw new Error('Paired Joule hour requires actual finite fresh group demand, one common season/restart and both owned predecessors.');
  }
  const shares = resolvePairedJouleTowelEmission(input.emitter).shares;
  const calculate = (role: 'ordinary' | 'towel') => {
    const generator = input.generators[role], previous = input.previous[role];
    if (!previous || typeof previous !== 'object' || Array.isArray(previous) ||
        Object.keys(previous).some(key => !['generatorId', 'generationId', 'remainingEnergy', 'undersizedHours'].includes(key)) ||
        previous.generatorId !== generator.generatorId || previous.generationId !== generator.generationId ||
        !Number.isFinite(previous.remainingEnergy) || previous.remainingEnergy < 0 || !Number.isSafeInteger(previous.undersizedHours) ||
        previous.undersizedHours < 0 || previous.undersizedHours >= input.endHour) {
      throw new Error(`Paired Joule ${role} requires its own finite carry and consecutive undersizing predecessor.`);
    }
    const freshDemand = partitionGroupEnergy(input.freshGroupRequest, shares[role], `pairedJouleHour.${role}.freshDemand`);
    const requested = wattHours(freshDemand + previous.remainingEnergy);
    const generated = calculateDirectJouleHour(generator, { ...generator, endHour: input.endHour,
      requestedEnergyIncludingCarry: input.effectiveHeatingAuthorized ? requested : wattHours(0) });
    const generation = input.effectiveHeatingAuthorized ? generated : { ...generated, requestedEnergy: requested, remainingEnergy: requested };
    const undersizedHours = generation.remainingEnergy > 0 && !input.groupRestartActive ? previous.undersizedHours + 1 : 0;
    return { emitterId: input.emitter[role].emitterId, share: shares[role], freshDemand, generation,
      predecessor: { generatorId: generator.generatorId, generationId: generator.generationId,
        remainingEnergy: generation.remainingEnergy, undersizedHours },
      undersizing: { consecutiveHours: undersizedHours, shortThresholdExceeded: undersizedHours > 6, longThresholdExceeded: undersizedHours > 72 } };
  };
  const ordinary = calculate('ordinary'), towel = calculate('towel');
  return { ordinary, towel,
    groupService: { freshDemand: input.freshGroupRequest,
      requestedEnergy: wattHours(ordinary.generation.requestedEnergy + towel.generation.requestedEnergy),
      suppliedEnergy: wattHours(ordinary.generation.suppliedEnergy + towel.generation.suppliedEnergy),
      remainingEnergy: wattHours(ordinary.generation.remainingEnergy + towel.generation.remainingEnergy) },
    consumedElectricity: wattHours(ordinary.generation.consumedEnergy + towel.generation.consumedEnergy) };
}
