import { type Watts, type WattHours, hours, wattHours } from '../../utils/units.js';

export type DirectJouleService = 'HEATING' | 'ECS';

interface DirectJouleOwner {
  readonly generatorId: string;
  readonly generationId: string;
  readonly groupId: string;
  readonly service: DirectJouleService;
}

/** §8.18.3.1 type500: one heating OR ECS generator, never a mixed service. */
export interface DirectJouleGenerator extends DirectJouleOwner {
  readonly kind: 'DIRECT_JOULE';
  /** Positive installed capacity; the zero-capacity degenerate case is not admitted. */
  readonly nominalPower: Watts;
}

export interface DirectJouleHourRequest extends DirectJouleOwner {
  readonly endHour: number;
  /** Caller assembles fresh and carried demand under generation management. */
  readonly requestedEnergyIncludingCarry: WattHours;
}

/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §8.18.2–3, Eqs. 1065–1071 and Table 113.
 * One complete hourly step. The caller manages carry and dispatch.
 * Nominal zero appears in the nomenclature range but makes Eq1069 undefined;
 * this bounded component requires an actual positive-capacity generator.
 */
export function calculateDirectJouleHour(system: DirectJouleGenerator, request: DirectJouleHourRequest) {
  if (!system || system.kind !== 'DIRECT_JOULE' || !request) {
    throw new Error('Direct Joule hour requires an explicit generator and owned request.');
  }
  for (const key of ['generatorId', 'generationId', 'groupId'] as const) {
    if (typeof system[key] !== 'string' || !system[key].trim() || request[key] !== system[key]) {
      throw new Error(`Direct Joule hour requires matching nonempty ${key} ownership.`);
    }
  }
  if ((system.service !== 'HEATING' && system.service !== 'ECS') || request.service !== system.service) {
    throw new Error('Direct Joule hour requires one matching HEATING or ECS service; mixed service is unsupported.');
  }
  if ('computers' in system) throw new Error('Radiators with computers heat rooms, as the heaters of a DIRECT_JOULE_HEATING component.');
  if (!Number.isFinite(system.nominalPower) || system.nominalPower <= 0) {
    throw new Error('Direct Joule nominalPower must be finite and positive (W).');
  }
  if (!Number.isSafeInteger(request.endHour) || request.endHour < 1) {
    throw new Error('Direct Joule endHour must be a positive safe integer for a complete hourly step.');
  }
  const requestedEnergy = request.requestedEnergyIncludingCarry;
  if (!Number.isFinite(requestedEnergy) || requestedEnergy < 0) {
    throw new Error('Direct Joule requestedEnergyIncludingCarry must be finite and nonnegative (Wh).');
  }
  // ✅ §8.18 Eq1067: W × the complete 1h timestep gives available Wh.
  const availableEnergy = wattHours(system.nominalPower * hours(1));
  const suppliedEnergy = wattHours(Math.min(requestedEnergy, availableEnergy));
  const loadingRatio = suppliedEnergy / availableEnergy;
  return {
    generatorId: system.generatorId, generationId: system.generationId, groupId: system.groupId,
    service: system.service, endHour: request.endHour,
    maximumPower: system.nominalPower, availableEnergy, requestedEnergy, suppliedEnergy,
    consumedEnergy: suppliedEnergy,
    remainingEnergy: wattHours(requestedEnergy - suppliedEnergy),
    loadingRatio,
    // ✅ Eqs1065/1070: perfect conversion, no generator auxiliaries/ambient losses.
    efficiency: 1 as const,
    auxiliaryEnergy: wattHours(0), thermalLossEnergy: wattHours(0), recoveredAmbientEnergy: wattHours(0),
    // ✅ Eq1071 applies only to ECS; no heating-mode ECS ratio is invented.
    ...(system.service === 'ECS' ? { ecsOperatingRatio: loadingRatio } : {}),
    // ✅ §8.18.3.4/Table113: one occupied final-energy matrix cell.
    electricity: { endUse: system.service, sourceUse: system.service === 'HEATING' ? 1 as const : 3 as const,
      carrier: 'ELECTRICITY' as const, sourceCarrier: 50 as const, energy: suppliedEnergy },
  };
}
