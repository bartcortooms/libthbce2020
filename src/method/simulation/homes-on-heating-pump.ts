/**
 * AMB-348: one heat pump that only heats the rooms, for several equal homes and for two zones (Annexe III §8.17.3, Eqs. 988 to 1014, and §8.23.3.7).
 * The machine works for all of them. A home asks its part, and gets its part of the heat, the electricity and what is left over.
 */
import { calculateAirWaterHeatPumpHour, type AirWaterHeatPumpHourRequest, type PreparedAirWaterHeatPump } from '../core/generation/air-water-heat-pump.js';
import { reversibleWaterHour, type PreparedReversibleWaterMachine } from '../core/generation/reversible-water-machine.js';
import { calculateSharedHpJouleHeatingBackupHour, type prepareSharedHpJouleHeatingBackup } from '../core/generation/shared-hp-joule-heating-backup.js';
import { demandShare, idleOf, type OthersCarry, type PlantBeside } from '../core/thermal-model/zones-on-one-plant.js';
import type { ThermodynamicSeasonType } from '../core/generation/air-to-air-cooling.js';
import type { CoolingAsked } from './cooling-with-water.js';
import { askedOfHeatPump, energies } from './homes-on-heat-pump.js';

export function requireHomesOnHeatingPump(homes: number | undefined): void {
  if (homes !== undefined && (!Number.isInteger(homes) || homes < 1)) throw new Error('homes: give the number of homes that the heat pump heats, from 1 up.');
}

/** The hour of a home. `freshWh` is what it asks in this hour, without what was left over from earlier hours. */
export interface HeatingPumpRequest extends AirWaterHeatPumpHourRequest { readonly freshWh: number; readonly restarting: boolean }
interface HeatingPlant {
  readonly pump: PreparedAirWaterHeatPump;
  /** The electric backup behind the machine, also for all homes. */
  readonly backup: ReturnType<typeof prepareSharedHpJouleHeatingBackup> | undefined;
  readonly homes: number;
}
/** AMB-351: the same machine as it cools, with what all homes ask of it in this hour. */
export interface PumpThatCools { readonly machine: PreparedReversibleWaterMachine; readonly asked: CoolingAsked }
const seasonOf = (heating: boolean, cooling: boolean): ThermodynamicSeasonType => heating ? cooling ? 'MIXED' : 'HEATING' : cooling ? 'COOLING' : 'MID';


export function heatingPumpOfHomesHour({ pump, backup, homes }: HeatingPlant, { freshWh, restarting, ...request }: HeatingPumpRequest, beside?: PlantBeside, cools?: PumpThatCools) {
  const equal = homes === 1 ? undefined : { heating: 1 / homes, ecs: 1 / homes, area: 1 / homes };
  const asked = askedOfHeatPump({ heatingFreshWh: freshWh, heatingWh: request.requestedEnergyIncludingCarry, hotWaterWh: 0 }, homes, equal, beside);
  const both = cools === undefined ? undefined : reversibleWaterHour(cools.machine, { endHour: request.endHour, seasonType: seasonOf(request.authorized, cools.asked.authorized),
    outdoorAirC: request.outdoorAirC, heatingWh: asked.heatingWh, heatingWaterC: request.operatingWaterC, coolingWh: cools.asked.requestedWh, coolingWaterC: cools.asked.waterC });
  const whole = both?.heating ?? calculateAirWaterHeatPumpHour(pump, { ...request, requestedEnergyIncludingCarry: asked.heatingWh });
  const second = backup === undefined ? undefined
    : calculateSharedHpJouleHeatingBackupHour(backup, { endHour: request.endHour, heatPumpRemainder: whole.remainingEnergy, heatingAuthorized: request.authorized, restarting });
  const part = asked.parts?.heating, leftWh = (second ?? whole).remainingEnergy;
  // What the machine could not give is shared by the demand of the hour, as with a boiler (AMB-220).
  const othersCarry: OthersCarry | undefined = beside === undefined ? undefined
    : { heatingWh: leftWh * (1 - demandShare(beside.zone.homes * freshWh, beside.other.heatingWh, idleOf(beside.zone).heating)), hotWaterWh: 0 };
  return { generation: part === undefined ? whole : energies(whole, part), backup: second === undefined || part === undefined ? second : energies(second, part), othersCarry,
    /** For all homes. */
    ...(both === undefined ? {} : { cooling: both.cooling }) };
}
