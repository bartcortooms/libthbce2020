/** AMB-089: the generation of an electric emitter that stands beside the radiators of a shared heat pump. */
import { calculateDirectJouleHour } from '../core/generation/direct-joule.js';
import type { RadiatorsWithElectricEmitterInput } from '../core/thermal-model/dh-heating-emission.js';
import { type WattHours, wattHours } from '../utils/units.js';

export interface ElectricEmitterPredecessor {
  readonly generatorId: string;
  readonly generationId: string;
  readonly endHour: number;
  /** Heat this generation could not supply, asked again of itself alone. */
  readonly remainingEnergy: WattHours;
}

/** The generation before the first hour: nothing left to supply. */
export function electricEmitterStart(emitter: RadiatorsWithElectricEmitterInput): ElectricEmitterPredecessor {
  const { generatorId, generationId } = emitter.electric.generator;
  return Object.freeze({ generatorId, generationId, endHour: 0, remainingEnergy: wattHours(0) });
}

/**
 * @source ✅ Annexe III §8.17.3.5.10, Eq. 1014: a generation asks itself again for its own shortfall of the hour before.
 * One direct Joule generator: heat supplied equals electricity. Out of season it is off and keeps its shortfall.
 * 🔧 AMB-089: the electricity of a restart is counted, because this generation has no other generator.
 */
export function advanceElectricEmitter(emitter: RadiatorsWithElectricEmitterInput, hour: { readonly endHour: number;
  readonly freshRequest: WattHours; readonly authorized: boolean; readonly previous: ElectricEmitterPredecessor | undefined }) {
  const { generator } = emitter.electric, { previous } = hour;
  if (previous === undefined || previous.generatorId !== generator.generatorId || previous.generationId !== generator.generationId ||
      previous.endHour !== hour.endHour - 1 || !Number.isFinite(previous.remainingEnergy) || previous.remainingEnergy < 0) {
    throw new Error('The electric emitter beside the radiators requires its own predecessor of the hour before.');
  }
  const requested = wattHours(hour.freshRequest + previous.remainingEnergy);
  const generated = calculateDirectJouleHour(generator, { generatorId: generator.generatorId, generationId: generator.generationId,
    groupId: generator.groupId, service: 'HEATING', endHour: hour.endHour,
    requestedEnergyIncludingCarry: hour.authorized ? requested : wattHours(0) });
  const remaining = hour.authorized ? generated.remainingEnergy : requested;
  const next: ElectricEmitterPredecessor = Object.freeze({ generatorId: generator.generatorId, generationId: generator.generationId,
    endHour: hour.endHour, remainingEnergy: remaining });
  return Object.freeze({ fresh: hour.freshRequest, requested, supplied: generated.suppliedEnergy,
    consumed: generated.consumedEnergy, remaining, next });
}
