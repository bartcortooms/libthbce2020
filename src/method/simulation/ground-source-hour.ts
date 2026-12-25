/** One hour of the ground under a heat pump for heating and hot water: its temperature before, its pump and its state after. */
import { offerGroundCooling, type GroundCoolingDeclaration, type GroundCoolingHour, type GroundCoolingOffer } from '../core/generation/ground-cooling.js';
import type { PreparedSharedAirWaterHeatPump } from '../core/generation/shared-air-water-heat-pump.js';
import { pivotCell } from '../core/generation/heating-thermodynamic-matrix.js';
import { splitSourceElectricity, loadOfHour, type GroundSource, type GroundSourceState } from '../core/generation/ground-source.js';
import type { calculateSharedAirWaterHeatPumpHour } from '../core/generation/shared-air-water-heat-pump.js';
import { monthOfHour } from './ledger/energy-ledger.js';
import { type Celsius, type Kelvin, type WattHours, wattHours } from '../utils/units.js';

export type { GroundSourceState } from '../core/generation/ground-source.js';

/** What the ground gave in an hour. The electricity of the pump is already in the accounts of the two services. */
export interface GroundSourceHour {
  /** The ground around the pipes in this month, without the machine (`θb`). */
  readonly groundC: number;
  /** The fluid that comes out of the ground (`θf`). */
  readonly fluidC: number;
  /** The temperature with which the tables of performance are read (`θamont`). */
  readonly sourceC: number;
  /** Heat put into the ground in this hour (`Φrejet`). The machine takes heat out, so it is negative. Cooling the floor adds heat. */
  readonly heatIntoGroundWh: number;
  /** Load over the hour, 0 to 1 (`τcharge`), of the machine, or of machine and exchanger by their power. */
  readonly load: number;
  readonly pumpHeatingWh: WattHours;
  readonly pumpEcsWh: WattHours;
  /** Only in a house whose floor is cooled with the ground. */
  readonly cooling?: GroundCoolingHour & {
    /** The share of cooling in the pump of the ground. It is booked with that of the floor under distribution. */
    readonly pumpGroundWh: WattHours;
  };
}

type MachineHour = ReturnType<typeof calculateSharedAirWaterHeatPumpHour>;

export interface GroundHour {
  readonly sourceC: Celsius;
  finish(machine: MachineHour, cooling?: GroundCoolingHour): { readonly hour: GroundSourceHour; readonly state: GroundSourceState };
}

const monthOf = (endHour: number) => monthOfHour(endHour - 1) + 1;

/**
 * May the ground cool in this hour, and how? 🔧 AMB-139: `θr,amont` is the water that comes out of the ground (`θf`). That is
 * what Eq. 1599 finds after an hour of cooling. After rest or after hot water it would give water colder than the ground's.
 */
export function offerOfGround(ground: GroundSource, cooling: GroundCoolingDeclaration, hour: { readonly endHour: number; readonly previous: GroundSourceState | undefined;
  readonly heatingSeason: boolean; readonly setpoint: Kelvin; readonly pipes: { readonly lengthM: number; readonly linearUWattsPerMK: number } }): GroundCoolingOffer {
  if (hour.previous?.cooling === undefined) throw new Error('Cooling with the ground needs its state from the hour before.');
  const groundWaterC = ground.temperatures(monthOf(hour.endHour), hour.previous).fluidC;
  return offerGroundCooling(cooling, { ...hour, groundWaterC, previous: hour.previous.cooling });
}

/** Nominal power of the machine for Eq. 1402: heating at the reference point of its table. */
export function nominalHeatingPower({ heating }: PreparedSharedAirWaterHeatPump): number {
  return pivotCell(heating.matrixSpec, heating.usefulCop) * pivotCell(heating.matrixSpec, heating.absorbedPowerW) * heating.identicalMachines;
}

/** ✅ Eq. 1441, p. 926: loads count by nominal power. An exchanger at rest has none. */
function loadOfSource(machineLoad: number, machinePowerW: number, cooling: GroundCoolingHour | undefined): number {
  if (cooling === undefined || cooling.exchangerPowerW === 0) return machineLoad;
  return (machineLoad * machinePowerW + cooling.load * cooling.exchangerPowerW) / (machinePowerW + cooling.exchangerPowerW);
}

/** ✅ Eq. 1452, p. 928: by the heat of the hour before, or by power if there was none. 🔧 AMB-139: without regard to its sign. */
function shareOfCooling(previous: GroundSourceState, machinePowerW: number, cooling: GroundCoolingHour): number {
  const exchanger = Math.abs(previous.cooling!.heatIntoGroundWh), machine = Math.abs(previous.heatIntoGroundWh - previous.cooling!.heatIntoGroundWh);
  if (exchanger + machine > 0) return exchanger / (exchanger + machine);
  return cooling.exchangerPowerW / (cooling.exchangerPowerW + machinePowerW);
}

/** Undefined for a machine that draws on outdoor air. */
export function dispatchGroundHour(ground: GroundSource | undefined, endHour: number, previous: GroundSourceState | undefined, machinePowerW = 0): GroundHour | undefined {
  if (ground === undefined) {
    if (previous !== undefined) throw new Error('A heat pump on outdoor air has no state of the ground.');
    return undefined;
  }
  if (previous === undefined) throw new Error('A ground-source heat pump needs the state of the ground from the hour before.');
  const temperatures = ground.temperatures(monthOf(endHour), previous);
  return {
    sourceC: temperatures.sourceC,
    finish(machine, cooling) {
      if ((cooling === undefined) !== (previous.cooling === undefined)) throw new Error('The hour of cooling with the ground is missing, or nothing declares it.');
      const load = { hotWaterFraction: machine.ecsRuntimeFraction, heatingAvailableFraction: machine.heatingAvailableFraction,
        heatingLoad: machine.heating.loadingRatio, heatingAuthorized: !machine.ecsOnly };
      const sourceLoad = loadOfSource(loadOfHour(load), machinePowerW, cooling), electricity = ground.pumpElectricity(sourceLoad);
      const pumpGroundWh = wattHours(cooling === undefined ? 0 : electricity * shareOfCooling(previous, machinePowerW, cooling));
      const pump = splitSourceElectricity(wattHours(electricity - pumpGroundWh), load);
      const state: GroundSourceState = Object.freeze(cooling === undefined ? { heatIntoGroundWh: wattHours(machine.totalSourceExchangeEnergy) }
        : { heatIntoGroundWh: wattHours(machine.totalSourceExchangeEnergy + cooling.heatIntoGroundWh), cooling: Object.freeze({
          heatIntoGroundWh: cooling.heatIntoGroundWh, coldestSupplyC: cooling.coldestSupplyC, pipesWh: cooling.pipesWh }) });
      return { state, hour: Object.freeze({ ...temperatures, heatIntoGroundWh: state.heatIntoGroundWh, load: sourceLoad,
        pumpHeatingWh: pump.heating, pumpEcsWh: pump.ecs, ...(cooling === undefined ? {} : { cooling: Object.freeze({ ...cooling, pumpGroundWh }) }) }) };
    }
  };
}
