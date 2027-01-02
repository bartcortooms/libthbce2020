/**
 * AMB-683: heat pumps on outdoor air that heat several uses of a building and cool one or more of them (Annexe III §8.17.3 and §8.23.3.7). In an hour the machines
 * warm the tanks first, then cool, and heat only when nobody asks for cold (p. 667 and pp. 813 to 819). Every use follows the whole plant with what all of them ask, and
 * takes its part. A use that is not cooled follows the cooling too, because its heat waits for it.
 */
import type { PreparedReversibleWaterMachine } from '../core/generation/reversible-water-machine.js';
import { coolingWaterTemperature, reversibleWaterHour } from '../core/generation/reversible-water-machine.js';
import { calculateSharedAirWaterHeatPumpHour, type PreparedSharedAirWaterHeatPump } from '../core/generation/shared-air-water-heat-pump.js';
import type { ThermodynamicSeasonType } from '../core/generation/air-to-air-cooling.js';
import { coldTogether, demandShare, idleOf, type ColdOnPlant, type PlantBeside } from '../core/thermal-model/zones-on-one-plant.js';
import { celsius, wattHours, type Celsius, type WattHours } from '../utils/units.js';

/** What a use remembers of the cooling of the plant between two hours, beside the cold that it still has to get itself. */
export interface ColdOfPlantState { /** The water at which the machines cooled. */ readonly waterC: Celsius; /** What all others still have to get, Wh. */ readonly othersCarryWh: number }
/** Before the first hour, no water was cooled. */
export const NO_COLD_YET: ColdOfPlantState = Object.freeze({ waterC: celsius(26), othersCarryWh: 0 });

/** What the machines are asked for cold in an hour: Eqs. 994, 1015 and 1011 for all uses, and the part of one of them (Eq. 997). `own` is absent for a use that they do not cool. `leftWh` is what it still has to get. */
export function coldAskedOfPlant(own: ColdOnPlant | undefined, { zone, other }: PlantBeside, leftWh: number, previous: ColdOfPlantState, constantC?: number) {
  const all = coldTogether([...(own ? [own] : []), ...(other.chilled ? [other.chilled] : [])]), ownWh = own?.askedWh ?? 0, { askedWh: freshWh, on, restarting, authorized } = all, carryWh = leftWh + previous.othersCarryWh;
  const waterC = coolingWaterTemperature({ freshWh, carryWh, restarting, on, networkC: all.waterC, designC: all.designC, constantC, previousC: previous.waterC });
  return { waterC, freshWh: wattHours(freshWh), requestedWh: wattHours(freshWh + carryWh), part: own === undefined ? 0 : demandShare(ownWh, freshWh - ownWh, idleOf(zone).cooling ?? 0), authorized };
}
export type ColdAskedOfPlant = ReturnType<typeof coldAskedOfPlant>;
/** Eq. 1028: what the machines could not give is asked again in the next hour, and divided by the demand of this one (AMB-220). */
export function coldLeftOver({ part, waterC }: Pick<ColdAskedOfPlant, 'part' | 'waterC'>, remainingWh: number): { readonly ownWh: WattHours; readonly state: ColdOfPlantState } {
  const ownWh = wattHours(remainingWh * part);
  return { ownWh, state: { waterC, othersCarryWh: Math.max(0, remainingWh - ownWh) } };
}

export const seasonTypeOf = (heating: boolean, cooling: boolean): ThermodynamicSeasonType => heating ? cooling ? 'MIXED' : 'HEATING' : cooling ? 'COOLING' : 'MID';

type HourWithTank = Parameters<typeof calculateSharedAirWaterHeatPumpHour>[1];
/** One hour of machines that also warm tanks: the tanks, then cold, then heat in the time that is left (Eqs. 1293 and 1294, p. 814). Gives what the same machines give without cooling, and the cooling beside it. */
export function tanksThenRooms(product: PreparedSharedAirWaterHeatPump, machine: PreparedReversibleWaterMachine, { heating, ecsOnly: _unused, hotWaterTimeCounted = 1, ...request }: HourWithTank, cold: Pick<ColdAskedOfPlant, 'requestedWh' | 'waterC' | 'authorized'>) {
  const roomsApart = heating.authorized || cold.authorized, water = calculateSharedAirWaterHeatPumpHour(product, { ...request, ecsOnly: !roomsApart, ...(roomsApart ? { roomsApart: true as const } : {}), heating: { ...heating, requestedEnergyIncludingCarry: wattHours(0), authorized: false } });
  const { heating: warm, cooling, coolingCalled } = reversibleWaterHour(machine, { endHour: request.endHour, seasonType: seasonTypeOf(heating.authorized, cold.authorized), outdoorAirC: request.outdoorAirC, heatingWh: heating.requestedEnergyIncludingCarry, heatingWaterC: heating.operatingWaterC,
    coolingWh: cold.requestedWh, coolingWaterC: cold.waterC, hotWaterTime: Math.min(1, water.ecsRuntimeFraction * hotWaterTimeCounted) });
  const { ecs } = water, both = (key: 'suppliedEnergy' | 'consumedEnergy' | 'sourceExchangeEnergy') => wattHours(ecs[key] + warm[key]);
  const whole: typeof water = { ...water, ecsOnly: !heating.authorized, heating: warm, heatingAvailableFraction: !heating.authorized || coolingCalled ? 0 : Math.max(0, 1 - water.ecsRuntimeFraction * hotWaterTimeCounted), totalSuppliedEnergy: both('suppliedEnergy'), totalConsumedEnergy: both('consumedEnergy'),
    totalSourceExchangeEnergy: both('sourceExchangeEnergy'), electricity: { ...water.electricity, heatingEnergy: warm.consumedEnergy, totalEnergy: both('consumedEnergy') } };
  return { whole, cooling };
}
