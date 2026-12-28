/**
 * AMB-291. One machine on outdoor air that heats the air of the rooms and the water of a tank (Tableau 148, line 5, p. 760). It is declared as the
 * air-to-air machine of the heating and the machine of the water heater, which names the first in `alsoHeats`. Hot water comes first (p. 811).
 */
import type { AirToAirHeatPumpGenerator, PreparedAirToAirHeatPump } from './air-to-air-heat-pump.js';
import type { ThermodynamicWaterHeaterGenerator } from './ecs-only-air-heat-pump.js';

/** What an hour of hot water needs to know of the same machine as a heater of rooms. */
export interface SameMachineAsHeater {
  /** Waux,0 of the machine, from the pivot of its heating mode (p. 808), W. */
  readonly idlePowerW: number;
  readonly heatingAuthorized: boolean;
}

/**
 * Eqs. 1319 to 1322 and p. 819. The machine heats water at full power for a part of the hour, without losses at part load. Outside the heating
 * season the hot water also bears the power at rest for the other part, or for the whole hour. In the season the heating bears it.
 */
export function hotWaterAtFullPower({ idlePowerW: idle, heatingAuthorized }: SameMachineAsHeater, runtime: number, absorbedAtFullLoad: number) {
  const atRest = heatingAuthorized ? 0 : (1 - runtime) * idle;
  return { compressor: runtime * (absorbedAtFullLoad - idle), cycling: 0, auxiliary: runtime * idle + atRest };
}

/** AMB-082: heating at the power of Eqs. 1300 to 1318 lasts only for the time that hot water leaves. */
export function inRemainingTime<T extends { readonly suppliedPerMachine: number; readonly compressorPerMachine: number; readonly cyclingPerMachine: number }>(hour: T, fraction: number): T {
  return hour.suppliedPerMachine > 0 && fraction < 1
    ? { ...hour, compressorPerMachine: fraction * hour.compressorPerMachine, cyclingPerMachine: fraction * hour.cyclingPerMachine } : hour;
}

interface WaterHeaters { readonly generator: ThermodynamicWaterHeaterGenerator; readonly others?: readonly { readonly generator: ThermodynamicWaterHeaterGenerator }[];
  readonly tanksPerHome?: number }

/** What is wrong with the link between the two declarations, or undefined. */
export function sameMachineIssue(water: WaterHeaters | undefined, heating: AirToAirHeatPumpGenerator | undefined): string | undefined {
  const named = water?.generator.alsoHeats;
  if (water?.others?.some(({ generator }) => generator.alsoHeats !== undefined) || (named !== undefined && (water?.others !== undefined || water?.tanksPerHome !== undefined))) {
    return 'A machine for heating and hot water has one tank for each home, and no other water heater beside it.';
  }
  if (named === undefined) return undefined;
  if (heating?.kind !== 'AIR_OUTDOOR_RECYCLED_AIR_HEATING' || heating.generatorId !== named) return 'alsoHeats must name the air-to-air machine that only heats, by its generatorId.';
  if (heating.identicalMachines !== 1) return 'A machine for heating and hot water is one machine for each home.';
  const { status, ratio } = heating.idleRatio as { status: string; ratio?: number }, own = water!.generator.idleRatio as { status: string; ratio?: number };
  return own.status === status && own.ratio === ratio ? undefined : 'One machine has one power at rest. Give the water heater the idleRatio of the heating (Annexe III p. 808).';
}

/** The machine of the water heater as a heater of rooms in this hour, or nothing when they are two machines. */
export function sameMachineOf(water: WaterHeaters | undefined, heating: PreparedAirToAirHeatPump | undefined) {
  const issue = sameMachineIssue(water, heating?.declaration);
  if (issue !== undefined) throw new Error(issue);
  const linked = water?.generator.alsoHeats !== undefined;
  return (heatingAuthorized: boolean): { readonly sameMachine?: SameMachineAsHeater } =>
    linked ? { sameMachine: { idlePowerW: heating!.idlePowerPerMachine, heatingAuthorized } } : {};
}

/** Eq. 1293: the time that hot water leaves to the heating by the same machine, or nothing when they are two machines. */
export const timeBeside = (water: WaterHeaters | undefined, hour: { readonly machine: { readonly loadingRatio: number } } | undefined) =>
  water?.generator.alsoHeats === undefined || hour === undefined ? {} : { availableFraction: 1 - hour.machine.loadingRatio };
