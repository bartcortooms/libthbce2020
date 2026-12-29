/**
 * AMB-300 to AMB-302: one outdoor unit that heats the air of the rooms, or heats and cools it, and also heats the tank (type 5 of Tableaux 148
 * and 149, pp. 760 and 761). In each hour the hot water comes first, at full load. Heating or cooling gets the time that is left.
 */
import type { IdleRatioInput } from './heating-thermodynamic-matrix.js';

/** The power at rest is one for all uses, that of heating (p. 808). `generatorId` names the machine of the rooms that declares it. */
export interface IdlePowerOfRoomMachine { readonly status: 'THAT_OF_THE_ROOM_MACHINE'; readonly generatorId: string }
export type WaterIdleRatioInput = IdleRatioInput | IdlePowerOfRoomMachine;

/** What the hot water has to know of the machine of the rooms in one hour. */
export interface RoomMachineHour {
  /** Waux,0 of the heating mode, W. */
  readonly idlePowerW: number;
  /** The rooms are neither in their heating nor in their cooling season, so the hot water counts the power at rest (p. 819). */
  readonly waterAlone: boolean;
}

/** Rat_basc,ECS/FR of Eq. 1294, p. 814: a quarter of an hour to change over from hot water to cooling. */
export const CHANGE_TO_COOLING = 0.25;

/** The part of the hour that is left for the rooms (Eqs. 1293 and 1294). Without hot water there is nothing to change over from (AMB-301). */
export function timeLeftForRooms(hotWaterTime: number | undefined): { readonly heating: number; readonly cooling: number } {
  if (hotWaterTime === undefined || hotWaterTime === 0) return { heating: 1, cooling: 1 };
  if (!(hotWaterTime > 0 && hotWaterTime <= 1)) throw new Error(`The time for hot water must be a part of the hour from 0 to 1; received ${hotWaterTime}.`);
  return { heating: 1 - hotWaterTime, cooling: Math.max(0, 1 - hotWaterTime - CHANGE_TO_COOLING) };
}

interface PowersOfHour { readonly availableFraction: number; readonly compressorPerMachine: number; readonly cyclingPerMachine: number }
/**
 * AMB-301: the electricity of the compressor counts for the time that is left, like the heat (AMB-082 has the same for water). Otherwise half an
 * hour at full load would use the electricity of a whole one. The part-load calculation gives the power as if the machine had the whole hour.
 */
export const inTimeLeft = <T extends PowersOfHour>(hour: T): T => hour.availableFraction === 1 ? hour
  : { ...hour, compressorPerMachine: hour.compressorPerMachine * hour.availableFraction, cyclingPerMachine: hour.cyclingPerMachine * hour.availableFraction };

/** Eqs. 1319 to 1322: hot water at full load for a part of the hour. The full power has the power at rest in it. */
export function powerForWater(absorbedAtFullLoadW: number, time: number, room: RoomMachineHour | undefined): { readonly compressor: number; readonly auxiliary: number } {
  const idle = room?.idlePowerW ?? 0;
  if (!(absorbedAtFullLoadW > idle)) throw new Error('The full power of a machine for rooms and hot water must exceed its power at rest.');
  return { compressor: (absorbedAtFullLoadW - idle) * time, auxiliary: idle * (time + (room?.waterAlone === true ? 1 - time : 0)) };
}

interface WaterSystem {
  readonly generator: { readonly idleRatio?: WaterIdleRatioInput; readonly groupId: string };
  readonly others?: readonly WaterSystem[];
  readonly tanksPerHome?: number;
}
interface RoomMachine {
  readonly kind: string; readonly generatorId: string; readonly groupId: string; readonly identicalMachines?: number;
  readonly others?: readonly unknown[]; readonly otherGenerations?: readonly unknown[]; readonly homes?: number;
}

/** Whether the machine of the tank is that of the rooms. It throws when the declaration names one that is not there, or more than one. */
export function oneMachineForRoomsAndWater(water: WaterSystem | undefined, rooms: RoomMachine): boolean {
  const all = water === undefined ? [] : [water, ...water.others ?? []];
  const named = all.flatMap(({ generator: { idleRatio } }) => idleRatio?.status === 'THAT_OF_THE_ROOM_MACHINE' ? [idleRatio.generatorId] : []);
  if (named.length === 0) return false;
  if (rooms.kind !== 'AIR_OUTDOOR_RECYCLED_AIR_REVERSIBLE' && rooms.kind !== 'AIR_OUTDOOR_RECYCLED_AIR_HEATING') {
    throw new Error('A tank can share its machine with the rooms only when that is an air-to-air heat pump on outdoor air.');
  }
  if (named[0] !== rooms.generatorId || all[0]!.generator.groupId !== rooms.groupId) throw new Error(`The hot water names ${named[0]} as the machine of the rooms, which is ${rooms.generatorId}.`);
  if (all.length !== 1 || (water!.tanksPerHome ?? 1) !== 1 || rooms.identicalMachines !== 1 || rooms.others?.length || rooms.otherGenerations?.length || rooms.homes !== undefined) {
    throw new Error('A machine for rooms and hot water serves one home, with one tank and nothing beside it.');
  }
  return true;
}
