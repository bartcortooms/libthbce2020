/**
 * AMB-345: an electric element that alone heats the tanks of some homes, beside the heat pump water heaters of others. It gives an hour in the
 * form of such a machine, so that the tank and the sums of the group are the same for both.
 */
import { calculateDirectJouleHour, type DirectJouleGenerator } from './direct-joule.js';
import type { calculateThermodynamicWaterHeaterHour, ThermodynamicWaterHeaterGenerator, ThermodynamicWaterHeaterHourRequest } from './ecs-only-air-heat-pump.js';
import { watts, wattHours } from '../../utils/units.js';

/** The element or elements of one tank, with their whole power. */
export interface TankElement extends DirectJouleGenerator { readonly service: 'ECS' }
export type TankHeater = ThermodynamicWaterHeaterGenerator | TankElement;

export const isTankElement = (generator: unknown): generator is TankElement =>
  generator !== null && typeof generator === 'object' && (generator as { kind?: unknown }).kind === 'DIRECT_JOULE';

/** What is wrong with a declared element, with the field to look at. */
export function tankElementIssue(element: TankElement): { readonly at: string; readonly message: string } | undefined {
  const unknown = Object.keys(element).find(key => !['kind', 'generatorId', 'generationId', 'groupId', 'service', 'nominalPower'].includes(key));
  if (unknown !== undefined) return { at: `.${unknown}`, message: 'Unknown field of an electric element.' };
  if (element.service !== 'ECS') return { at: '.service', message: 'An element that heats a tank for hot water has the service ECS.' };
  return Number.isFinite(element.nominalPower) && element.nominalPower > 0 ? undefined : { at: '.nominalPower', message: 'Give the power of the element of one tank in W, above 0.' };
}

type MachineHour = ReturnType<typeof calculateThermodynamicWaterHeaterHour>;

/** ✅ §8.18.3, Eqs. 1065–1071: all electricity becomes heat in the water, and nothing is used at rest. */
export function calculateTankElementHour(element: TankElement, request: Omit<ThermodynamicWaterHeaterHourRequest, 'extractedAir' | 'roomMachine'>): MachineHour {
  const { generatorId, generationId, groupId } = element, { storageAssemblyId, endHour, called, exchangerViewC, condenserTransferCoefficient: transferCoefficient } = request;
  if (!called && request.requestedEnergy > 0) throw new Error('The element of a tank cannot be asked for heat in an hour in which it may not run.');
  const { suppliedEnergy, consumedEnergy, remainingEnergy, requestedEnergy, loadingRatio, electricity: { energy } } = calculateDirectJouleHour(element,
    { generatorId, generationId, groupId, service: 'ECS', endHour, requestedEnergyIncludingCarry: request.requestedEnergy });
  const none = wattHours(0), power = element.nominalPower;
  return Object.freeze({ generatorId, generationId, groupId, service: 'ECS', storageAssemblyId, endHour, called, requestedEnergy, suppliedEnergy, remainingEnergy, consumedEnergy,
    compressorEnergy: consumedEnergy, cyclingEnergy: none, auxiliaryEnergy: none, idleOnly: false, sourceExchangeEnergy: none,
    condenser: Object.freeze({ exchangerViewC, capacityAtView: power, correctionK: 0, downstreamWaterC: exchangerViewC, transferCoefficient }),
    fullLoadCop: 1, fullLoadAbsorbedPower: watts(power), fullLoadSuppliedPower: watts(power), outsideLimits: false, loadingRatio,
    effectiveCop: suppliedEnergy > 0 ? 1 : null, electricity: Object.freeze({ endUse: 'ECS', sourceUse: 3, carrier: 'ELECTRICITY', sourceCarrier: 50, energy }) } as const);
}
