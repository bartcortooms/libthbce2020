/**
 * AMB-226: one heat pump, with its tanks, for several equal homes (Annexe III §8.17.3, §8.23 and §9.14). The machine and the tanks are described
 * and calculated whole. The mean home asks its part and gets its part back.
 */
import type { SharedHeatPumpDeclaration } from '../core/generation/shared-ground-heat-pump.js';
import type { calculateSharedAirWaterHeatPumpHour } from '../core/generation/shared-air-water-heat-pump.js';
import type { SharedHpJouleHeatingBackupHour } from '../core/generation/shared-hp-joule-heating-backup.js';
import type { DhRecoveredWaterHeat } from '../core/thermal-model/dh-domestic-hot-water.js';
import type { IndirectHpStorageCheckpoint, prepareIndirectHpStorage } from '../core/thermal-model/dh-indirect-hp-storage.js';
import type { HotWaterLoop } from '../core/thermal-model/hot-water-loop.js';
import { wattHours, watts, type WattHours } from '../utils/units.js';

/** The homes on a heat pump, and the equal tanks behind it. */
export interface HomesOnHeatPump {
  /** The number of homes that the heat pump serves. Its powers, tanks and electric backups are those of the building. Without this it is the machine of one home. */
  readonly homes?: number;
  /** `nb_assembl`: the number of equal tanks that divide the draws. `storage` describes one of them. Without this there is one. */
  readonly tanks?: number;
}
interface DeclaredPump extends HomesOnHeatPump {
  readonly heatPump?: Pick<SharedHeatPumpDeclaration, 'kind'>;
  readonly secondary?: { readonly primaryNetwork?: 'NONE' | HotWaterLoop };
}

/** What is wrong with the number of homes or tanks, with the field to look at. */
export function homesOnHeatPumpIssue({ homes, tanks, heatPump, secondary }: DeclaredPump, cools = false): { readonly at: string; readonly message: string } | undefined {
  for (const [at, count, what] of [['homes', homes, 'homes that the heat pump serves'], ['tanks', tanks, 'equal tanks behind the heat pump']] as const) {
    if (count !== undefined && (!Number.isInteger(count) || count < 1)) return { at, message: `Give the number of ${what}, from 1 up.` };
  }
  if ((homes ?? 1) > 1 && heatPump?.kind !== 'SHARED_AIR_OUTDOOR_WATER') return { at: 'homes', message: 'A heat pump on the ground is calculated for one home only.' };
  if ((homes ?? 1) > 1 && cools) return { at: 'homes', message: 'A heat pump that also cools is calculated for one home only.' };
  const network = secondary?.primaryNetwork;
  if (typeof network === 'object' && network?.homes !== (homes ?? 1)) return { at: 'secondary.primaryNetwork.homes', message: 'The loop serves the homes of the heat pump. Give the same number for both.' };
  return undefined;
}

type FinishedTank = ReturnType<ReturnType<typeof prepareIndirectHpStorage>['finishHour']>;
type MachineHour = ReturnType<typeof calculateSharedAirWaterHeatPumpHour>;
/** What the mean home has of the tanks after an hour. The checkpoint itself is that of one tank. */
export interface TankOfHome { readonly recoveredForNextHour: DhRecoveredWaterHeat; readonly unservedDrawCarry: WattHours }

/** Every energy of a result times `by`. Powers, temperatures and ratios stay those of the machine. */
const energies = <T extends object>(hour: T, by: number): T => Object.fromEntries(Object.entries(hour).map(([key, value]) =>
  [key, typeof value === 'number' && /(^e|E)nergy$/.test(key) ? value * by : key === 'electricity' ? energies(value as object, by) : value])) as T;

/** The part of the mean home in the tanks, in a checkpoint. */
export const tankOfHome = (checkpoint: { readonly tank: IndirectHpStorageCheckpoint; readonly home?: TankOfHome }): TankOfHome => checkpoint.home ?? checkpoint.tank;

/** Undefined for a machine with one tank for one home, whose results need no part. */
export function prepareHomesOnHeatPump(system: DeclaredPump) {
  const issue = homesOnHeatPumpIssue(system), { homes = 1, tanks = 1 } = system;
  if (issue !== undefined) throw new Error(`Shared heat pump ${issue.at}: ${issue.message}`);
  if (homes === 1 && tanks === 1) return undefined;
  const ofTanks = tanks / homes;
  const checkpoint = ({ recoveredForNextHour: { convective, radiative }, unservedDrawCarry }: IndirectHpStorageCheckpoint): TankOfHome => Object.freeze({
    recoveredForNextHour: Object.freeze({ convective: watts(convective * ofTanks), radiative: watts(radiative * ofTanks) }), unservedDrawCarry: wattHours(unservedDrawCarry * ofTanks) });
  return Object.freeze({
    homes, tanks, checkpoint,
    /** The part of the mean home in an energy of one tank. */
    ofTank: (energy: number): WattHours => wattHours(energy * ofTanks),
    machine: (hour: MachineHour): MachineHour => {
      const whole = energies(hour, 1 / homes) as MachineHour, { heatingEnergy, ecsEnergy, totalEnergy } = hour.electricity;
      return { ...whole, ecs: energies(hour.ecs, 1 / homes), heating: energies(hour.heating, 1 / homes),
        electricity: { ...hour.electricity, heatingEnergy: wattHours(heatingEnergy / homes), ecsEnergy: wattHours(ecsEnergy / homes), totalEnergy: wattHours(totalEnergy / homes) } };
    },
    backup: (hour: SharedHpJouleHeatingBackupHour): SharedHpJouleHeatingBackupHour => energies(hour, 1 / homes),
    tank: (hour: FinishedTank): FinishedTank => {
      const { integratedBackup, suppliedBaseHeat, generatorUnservedCharge, conservationResidual, storedEnergyChange } = hour, part = (energy: number) => wattHours(energy * ofTanks);
      return { ...energies(hour, ofTanks), suppliedBaseHeat: part(suppliedBaseHeat), generatorUnservedCharge: part(generatorUnservedCharge),
        conservationResidual: part(conservationResidual), storedEnergyChange: part(storedEnergyChange), recoveredForNextHour: checkpoint(hour.checkpoint).recoveredForNextHour,
        ...(integratedBackup === undefined ? {} : { integratedBackup: energies(integratedBackup, ofTanks) }) };
    }
  });
}
