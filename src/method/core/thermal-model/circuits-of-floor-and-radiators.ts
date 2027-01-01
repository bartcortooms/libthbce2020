/**
 * AMB-635. A heated floor and radiators in one home, each on a circuit of its own behind the same heat pump (Annexe III §8.7 to §8.9).
 * Each circuit has its own water, losses and pump. The heat pump sees both as one: their heat and flows add up, and the warmer departure counts.
 */
import { celsius, wattHours, type Celsius, type WattHours } from '../../utils/units.js';
import type { HydronicRadiatorHydraulicCircuit, calculateUnderfloorHydraulicHour } from './underfloor-hydraulic-hour.js';
import type { NoSharedHeatingPipes, SharedHeatingPipes } from './shared-heating-pipes.js';

/** The circuit of the radiators beside that of a heated floor. It belongs to the same group and the same heat pump, so it does not repeat them. */
export type CircuitOfRadiatorsBesideFloor = Pick<HydronicRadiatorHydraulicCircuit,
  'flowControl' | 'temperatureControl' | 'nominalEmitterDropK' | 'nominalFlowM3PerHour' | 'residualFlowM3PerHour' | 'pumpControl' | 'groupPumpPowerW' | 'network'>;

type CircuitHour = ReturnType<typeof calculateUnderfloorHydraulicHour>;
/** What one of the two circuits does in an hour. */
export interface OneOfTwoCircuits { readonly askedWh: number; readonly departureC: number; readonly returnC: number; readonly flowM3PerHour: number;
  readonly pipeLossWh: number; readonly pumpWh: number }
export interface TwoCircuits { readonly floor: OneOfTwoCircuits; readonly radiators: OneOfTwoCircuits }

const readOne = (hour: CircuitHour): OneOfTwoCircuits => ({ askedWh: hour.emitterWaterRequest, departureC: hour.departureC, returnC: hour.returnC, flowM3PerHour: hour.effectiveFlowM3PerHour,
  pipeLossWh: hour.heatedPipeLoss + hour.unheatedPipeLoss, pumpWh: hour.groupPumpElectricity });

/** Refuses what the calculation of two circuits leaves out. */
export function requireOneHome(pipes: NoSharedHeatingPipes | SharedHeatingPipes, rest: { readonly homeFlows?: unknown; readonly beside?: unknown }): void {
  if (pipes.kind === 'SHARED_PIPES' || rest.homeFlows !== undefined || rest.beside !== undefined)
    throw new Error('A heated floor and radiators on two circuits are calculated for the heat pump of one house.');
}

/**
 * Both circuits as the generation sees them. ✅ Eq. 889 (p. 593): the heat adds up. Eq. 907 (p. 598): the flows add up and the departure is the highest.
 * Eq. 918 (p. 602): the returns mix by their flows.
 */
export function circuitsTogether(floor: CircuitHour, radiators: CircuitHour): CircuitHour & { readonly circuits: TwoCircuits } {
  const both = [floor, radiators], sum = (of: (hour: CircuitHour) => number) => of(floor) + of(radiators);
  const addedWh = (of: (hour: CircuitHour) => WattHours): WattHours => wattHours(sum(of));
  const operating = both.some(hour => hour.operating), flow = sum(hour => hour.effectiveFlowM3PerHour), departure = Math.max(...both.map(hour => hour.departureC));
  const returned = flow > 0 ? sum(hour => hour.effectiveFlowM3PerHour * hour.returnC) / flow : departure, mean: Celsius = celsius((departure + returned) / 2);
  const pumps = addedWh(hour => hour.groupPumpElectricity);
  return { ...floor, operating, requiredFlowM3PerHour: sum(hour => hour.requiredFlowM3PerHour), effectiveFlowM3PerHour: flow,
    emitterDropK: departure - returned, lossModulation: Math.max(...both.map(hour => hour.lossModulation)),
    // The one that runs hardest. Each pump counts with its own, in `circuits`.
    pumpModulation: Math.max(...both.map(hour => hour.pumpModulation)),
    departureC: celsius(departure), returnC: celsius(returned), meanWaterC: mean, emitterWaterRequest: addedWh(hour => hour.emitterWaterRequest),
    heatedPipeLoss: addedWh(hour => hour.heatedPipeLoss), unheatedPipeLoss: addedWh(hour => hour.unheatedPipeLoss), groupPumpElectricity: pumps,
    distributionElectricity: addedWh(hour => hour.distributionElectricity), pumpAmbientHeat: addedWh(hour => hour.pumpAmbientHeat), recoveredPumpHeat: addedWh(hour => hour.recoveredPumpHeat),
    recoveredForNextHour: { convective: addedWh(hour => hour.recoveredForNextHour.convective), radiative: addedWh(hour => hour.recoveredForNextHour.radiative) },
    generationFreshRequest: addedWh(hour => hour.generationFreshRequest),
    // At rest the network of the generation is at 20 °C (Table 99, p. 592), as each of the two says.
    generationNetworkMeanC: operating ? mean : floor.generationNetworkMeanC,
    circuits: { floor: readOne(floor), radiators: readOne(radiators) } };
}
