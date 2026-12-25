/** One hour of the ground under a heat pump for heating and hot water: its temperature before, its pump and its state after. */
import { splitSourceElectricity, loadOfHour, type GroundSource, type GroundSourceState } from '../core/generation/ground-source.js';
import type { calculateSharedAirWaterHeatPumpHour } from '../core/generation/shared-air-water-heat-pump.js';
import { monthOfHour } from './ledger/energy-ledger.js';
import { type Celsius, type WattHours, wattHours } from '../utils/units.js';

export type { GroundSourceState } from '../core/generation/ground-source.js';

/** What the ground gave in an hour. The electricity of the pump is already in the accounts of the two services. */
export interface GroundSourceHour {
  /** The ground around the pipes in this month, without the machine (`θb`). */
  readonly groundC: number;
  /** The fluid that comes out of the ground (`θf`). */
  readonly fluidC: number;
  /** The temperature with which the tables of performance are read (`θamont`). */
  readonly sourceC: number;
  /** Heat put into the ground in this hour: 0 or negative, because the machine only heats (`Φrejet`). */
  readonly heatIntoGroundWh: number;
  /** Load of the machine over the hour, 0 to 1 (`τcharge`). */
  readonly load: number;
  readonly pumpHeatingWh: WattHours;
  readonly pumpEcsWh: WattHours;
}

type MachineHour = ReturnType<typeof calculateSharedAirWaterHeatPumpHour>;

export interface GroundHour {
  readonly sourceC: Celsius;
  finish(machine: MachineHour): { readonly hour: GroundSourceHour; readonly state: GroundSourceState };
}

/** Undefined for a machine that draws on outdoor air. */
export function dispatchGroundHour(ground: GroundSource | undefined, endHour: number, previous: GroundSourceState | undefined): GroundHour | undefined {
  if (ground === undefined) {
    if (previous !== undefined) throw new Error('A heat pump on outdoor air has no state of the ground.');
    return undefined;
  }
  if (previous === undefined) throw new Error('A ground-source heat pump needs the state of the ground from the hour before.');
  const temperatures = ground.temperatures(monthOfHour(endHour - 1) + 1, previous);
  return {
    sourceC: temperatures.sourceC,
    finish(machine) {
      const load = { hotWaterFraction: machine.ecsRuntimeFraction, heatingAvailableFraction: machine.heatingAvailableFraction,
        heatingLoad: machine.heating.loadingRatio, heatingAuthorized: !machine.ecsOnly };
      const pump = splitSourceElectricity(ground.pumpElectricity(loadOfHour(load)), load);
      const state = Object.freeze({ heatIntoGroundWh: wattHours(machine.totalSourceExchangeEnergy) });
      return { state, hour: Object.freeze({ ...temperatures, heatIntoGroundWh: state.heatIntoGroundWh, load: loadOfHour(load),
        pumpHeatingWh: pump.heating, pumpEcsWh: pump.ecs }) };
    }
  };
}
