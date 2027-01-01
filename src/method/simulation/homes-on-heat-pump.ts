/**
 * AMB-226: one heat pump, with its tanks, for several equal homes (Annexe III §8.17.3, §8.23 and §9.14). The machine and the tanks are described
 * and calculated whole. The mean home asks its part and gets its part back.
 */
import type { SharedHeatPumpDeclaration } from '../core/generation/shared-ground-heat-pump.js';
import type { calculateSharedAirWaterHeatPumpHour } from '../core/generation/shared-air-water-heat-pump.js';
import type { SharedHpJouleHeatingBackupHour } from '../core/generation/shared-hp-joule-heating-backup.js';
import type { DhRecoveredWaterHeat } from '../core/thermal-model/dh-domestic-hot-water.js';
import type { IndirectHpStorageCheckpoint, prepareIndirectHpStorage } from '../core/thermal-model/dh-indirect-hp-storage.js';
import { waterEnteringTank, type HotWaterLoop, type TankRefilledCold } from '../core/thermal-model/hot-water-loop.js';
import { demandShare, idleOf, type PlantBeside } from '../core/thermal-model/zones-on-one-plant.js';
import { wattHours, watts, type Celsius, type WattHours } from '../utils/units.js';

/** The homes on a heat pump, and the equal tanks behind it. */
export interface HomesOnHeatPump {
  /** The number of homes that the heat pump serves. Its powers, tanks and electric backups are those of the building. Without this it is the machine of one home. */
  readonly homes?: number;
  /** AMB-677: the heat pump also serves other uses of the building. simulateUses then calculates the homes with them. Each use describes the same machine. */
  readonly servesOtherUses?: true;
  /** `nb_assembl`: the number of equal tanks that divide the draws. `storage` describes one of them. Without this there is one. */
  readonly tanks?: number;
}
interface DeclaredPump extends HomesOnHeatPump {
  readonly heatPump?: Pick<SharedHeatPumpDeclaration, 'kind'>;
  readonly secondary?: { readonly primaryNetwork?: 'NONE' | HotWaterLoop };
}

/** Why a machine can serve one home only. */
function forOneHome(kind: SharedHeatPumpDeclaration['kind'] | undefined, cools: boolean): string | undefined {
  if (kind === 'SHARED_EXTRACTED_AIR_WATER') return 'A heat pump on extracted air stands in one home and serves that home only (Annexe III p. 1448).';
  if (kind !== 'SHARED_AIR_OUTDOOR_WATER') return 'A heat pump on the ground is calculated for one home only.';
  return cools ? 'A heat pump that also cools is calculated for one home only.' : undefined;
}

/** What is wrong with the number of homes or tanks, with the field to look at. `oneEach`: the machines are those of one sort of homes of a group, one in each home (AMB-431). */
export function homesOnHeatPumpIssue({ homes, tanks, heatPump, secondary }: DeclaredPump, cools = false, oneEach = false): { readonly at: string; readonly message: string } | undefined {
  for (const [at, count, what] of [['homes', homes, 'homes that the heat pump serves'], ['tanks', tanks, 'equal tanks behind the heat pump']] as const) {
    if (count !== undefined && (!Number.isInteger(count) || count < 1)) return { at, message: `Give the number of ${what}, from 1 up.` };
  }
  const alone = (homes ?? 1) > 1 && !(oneEach && heatPump?.kind === 'SHARED_EXTRACTED_AIR_WATER') ? forOneHome(heatPump?.kind, cools) : undefined;
  if (alone !== undefined) return { at: 'homes', message: alone };
  const network = secondary?.primaryNetwork;
  // With two zones, each can have a loop of its own (AMB-220).
  if (typeof network === 'object' && network?.homes > (homes ?? 1)) return { at: 'secondary.primaryNetwork.homes', message: 'The loop serves homes of the heat pump, so it cannot have more of them.' };
  return undefined;
}

type FinishedTank = ReturnType<ReturnType<typeof prepareIndirectHpStorage>['finishHour']>;
type MachineHour = ReturnType<typeof calculateSharedAirWaterHeatPumpHour>;
/** What the mean home has of the tanks after an hour. The checkpoint itself is that of one tank. */
export interface TankOfHome { readonly recoveredForNextHour: DhRecoveredWaterHeat; readonly unservedDrawCarry: WattHours }

/** Every energy of a result times `by`. Powers, temperatures and ratios stay those of the machine. */
export const energies = <T extends object>(hour: T, by: number): T => Object.fromEntries(Object.entries(hour).map(([key, value]) =>
  [key, typeof value === 'number' && /(^e|E)nergy$/.test(key) ? value * by : key === 'electricity' ? energies(value as object, by) : value])) as T;

/** The part of the mean home in the tanks, in a checkpoint. */
export const tankOfHome = (checkpoint: { readonly tank: IndirectHpStorageCheckpoint; readonly home?: TankOfHome }): TankOfHome => checkpoint.home ?? checkpoint.tank;

/** The parts of one home: in the heat for the rooms, in the hot water, and in the floor area. */
export interface PartsOfHome { readonly heating: number; readonly ecs: number; readonly area: number }

/** What a home, or the rooms of another use, gets of an hour of the whole plant with so many equal tanks. */
export function partOfPlant(tanks: number, parts: PartsOfHome) {
  const ofTank = (energy: number): WattHours => wattHours(energy * tanks * parts.ecs);
  // Eqs. 1961, 1962 and 2362: the losses of the tanks warm the rooms by floor area.
  const checkpoint = ({ recoveredForNextHour: { convective, radiative }, unservedDrawCarry }: IndirectHpStorageCheckpoint): TankOfHome => Object.freeze({
    recoveredForNextHour: Object.freeze({ convective: watts(convective * tanks * parts.area), radiative: watts(radiative * tanks * parts.area) }), unservedDrawCarry: ofTank(unservedDrawCarry) });
  return Object.freeze({
    checkpoint,
    /** The part of a home in an energy of one tank. */
    ofTank,
    machine: (hour: MachineHour): MachineHour => {
      const ecs = energies(hour.ecs, parts.ecs), heating = energies(hour.heating, parts.heating), both = (key: 'suppliedEnergy' | 'consumedEnergy' | 'sourceExchangeEnergy') => wattHours(ecs[key] + heating[key]);
      return { ...energies(hour, parts.area), ecs, heating, totalSuppliedEnergy: both('suppliedEnergy'), totalConsumedEnergy: both('consumedEnergy'), totalSourceExchangeEnergy: both('sourceExchangeEnergy'),
        electricity: { ...hour.electricity, heatingEnergy: heating.consumedEnergy, ecsEnergy: ecs.consumedEnergy, totalEnergy: both('consumedEnergy') } };
    },
    backup: (hour: SharedHpJouleHeatingBackupHour): SharedHpJouleHeatingBackupHour => energies(hour, parts.heating),
    tank: (hour: FinishedTank): FinishedTank => {
      const { integratedBackup, suppliedBaseHeat, generatorUnservedCharge, conservationResidual, storedEnergyChange } = hour;
      return { ...energies(hour, tanks * parts.ecs), suppliedBaseHeat: ofTank(suppliedBaseHeat), generatorUnservedCharge: ofTank(generatorUnservedCharge),
        conservationResidual: ofTank(conservationResidual), storedEnergyChange: ofTank(storedEnergyChange), recoveredForNextHour: checkpoint(hour.checkpoint).recoveredForNextHour,
        ...(integratedBackup === undefined ? {} : { integratedBackup: energies(integratedBackup, tanks * parts.ecs) }) };
    }
  });
}

/** Undefined for a machine with one tank for one home, whose results need no part. */
export function prepareHomesOnHeatPump(system: DeclaredPump, oneEach = false) {
  const issue = homesOnHeatPumpIssue(system, false, oneEach), { homes = 1, tanks = 1 } = system;
  if (issue !== undefined) throw new Error(`Shared heat pump ${issue.at}: ${issue.message}`);
  if (homes === 1 && tanks === 1) return undefined;
  const equal: PartsOfHome = Object.freeze({ heating: 1 / homes, ecs: 1 / homes, area: 1 / homes });
  return Object.freeze({ homes, tanks, equal, ofHome: (parts: PartsOfHome) => partOfPlant(tanks, parts) });
}

/** What one home asks of the plant in an hour: for its rooms without and with what was left over, and for hot water with all its pipes. */
export interface AskedOfHeatPump { readonly heatingFreshWh: number; readonly heatingWh: number; readonly hotWaterWh: number }
/** What all homes ask, with those of the other zone (AMB-220), and the part of a home of this zone in it. */
export function askedOfHeatPump({ heatingFreshWh, heatingWh, hotWaterWh }: AskedOfHeatPump, homes: number, equal: PartsOfHome | undefined, beside: PlantBeside | undefined) {
  if (beside === undefined) return { heatingWh: wattHours(heatingWh * homes), hotWaterWh: hotWaterWh * homes, parts: equal };
  const { zone, other, carry } = beside, idle = idleOf(zone), part = (own: number, others: number, whenIdle: number) => demandShare(zone.homes * own, others, whenIdle) / zone.homes;
  return { heatingWh: wattHours(zone.homes * heatingWh + other.heatingWh + carry.heatingWh), hotWaterWh: zone.homes * hotWaterWh + other.hotWaterWh,
    parts: { heating: part(heatingFreshWh, other.heatingWh, idle.heating), ecs: part(hotWaterWh, other.hotWaterWh, idle.hotWater), area: zone.areaShare / zone.homes } };
}
/** Eq. 1951 for the draws and the loops of both zones. */
export function enteringWithBoth(drawnWh: number, lostWh: number, { zone: { homes }, other }: PlantBeside, water: { readonly departureC: number; readonly coldC: Celsius }, hypothesis?: TankRefilledCold): Celsius {
  return waterEnteringTank({ ...water, drawnWh: homes * drawnWh + other.drawnWh, lostWh: homes * lostWh + other.hotWaterWh - other.drawnWh }, hypothesis);
}
