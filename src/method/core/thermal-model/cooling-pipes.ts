/**
 * The pipes that bring cold water to floors, ceilings or fan coils: those of a group (Annexe III §§8.7 and 8.8) and those between a plant and the
 * groups (§§8.9 and 8.10). Demands and losses of cold are negative here, as the text prints them.
 */
import { type Celsius, type WattHours, wattHours } from '../../utils/units.js';

/** @source ✅ Table 95, p. 572: water of 998 kg/m³ and 1.163 Wh/(kg·K). */
const WATER_WH_PER_M3K = 998 * 1.163;
/** @source ✅ Table 101, p. 605: the air around common cooling pipes in the heated volume, and p. 592: such pipes at rest. */
const COMMON_AIR_C = 26;

export type CoolingPumpControl = 'NO_PUMP' | 'CONSTANT_SPEED' | 'VARIABLE_CONSTANT_PRESSURE' | 'VARIABLE_REDUCED_PRESSURE';
export interface CoolingCircuit {
  readonly flowControl: 'CONSTANT_CONTINUOUS' | 'CONSTANT_INTERMITTENT' | 'VARIABLE';
  /** What the control keeps to in every hour (p. 579), °C. */
  readonly temperatureControl: { readonly kind: 'CONSTANT_DEPARTURE'; readonly departureC: number } | { readonly kind: 'CONSTANT_RETURN'; readonly returnC: number };
  /** Departure less return at the design point, below 0 K: −5 for 7 °C and 12 °C (p. 600). */
  readonly nominalDifferenceK: number;
  readonly nominalFlowM3PerHour: number;
  /** The least flow while the water runs. It counts only with `VARIABLE`. */
  readonly residualFlowM3PerHour: number;
  readonly pumpControl: CoolingPumpControl;
  readonly pumpPowerW: number;
  readonly heatedLengthM: number;
  readonly heatedLinearUWattsPerMK: number;
  readonly unheatedLengthM: number;
  readonly unheatedLinearUWattsPerMK: number;
}

/** Eqs. 870 and 917: the electricity of a pump as a part of its power over the hour. */
function pumpModulation(control: CoolingPumpControl, lossModulation: number, ratio: number): number {
  switch (control) {
    case 'NO_PUMP': return 0;
    case 'CONSTANT_SPEED': return lossModulation;
    case 'VARIABLE_CONSTANT_PRESSURE': return lossModulation * ratio ** (2 / 3);
    case 'VARIABLE_REDUCED_PRESSURE': return lossModulation * (0.5 * ratio + 0.5 * ratio ** 2) ** (2 / 3);
  }
}

export interface CoolingCircuitHour {
  readonly on: boolean;
  readonly flowM3PerHour: number;
  readonly departureC: Celsius;
  readonly returnC: Celsius;
  readonly lossModulation: number;
  readonly pumpModulation: number;
}
/** Flow, temperatures and pump of the circuit of a group (Eqs. 863 to 871, pp. 578 to 580). `demandWh` is what the emitters ask, 0 or negative. */
export function coolingCircuitHour(circuit: CoolingCircuit, demandWh: number, roomAirC: number): CoolingCircuitHour {
  if (!(demandWh <= 0)) throw new Error('Cooling pipes: the demand of the emitters is 0 or negative.');
  if (demandWh === 0) return { on: false, flowM3PerHour: 0, departureC: roomAirC as Celsius, returnC: roomAirC as Celsius, lossModulation: 0, pumpModulation: 0 };
  const { flowControl, temperatureControl, nominalDifferenceK, nominalFlowM3PerHour, residualFlowM3PerHour } = circuit;
  const flow = flowControl === 'VARIABLE' ? Math.max(demandWh / (WATER_WH_PER_M3K * nominalDifferenceK), residualFlowM3PerHour) : nominalFlowM3PerHour;
  const difference = flowControl === 'CONSTANT_INTERMITTENT' ? nominalDifferenceK : demandWh / (WATER_WH_PER_M3K * flow);
  const lossModulation = flowControl === 'CONSTANT_INTERMITTENT' ? Math.min(1, demandWh / (WATER_WH_PER_M3K * nominalFlowM3PerHour * difference)) : 1;
  const departure = temperatureControl.kind === 'CONSTANT_DEPARTURE' ? temperatureControl.departureC : temperatureControl.returnC + difference;
  return { on: true, flowM3PerHour: flow, departureC: departure as Celsius, returnC: (departure - difference) as Celsius, lossModulation,
    pumpModulation: pumpModulation(circuit.pumpControl, lossModulation, flow / nominalFlowM3PerHour) };
}

export interface CoolingPipeLosses {
  readonly heatedLossWh: WattHours;
  readonly unheatedLossWh: WattHours;
  readonly pumpWh: WattHours;
}
interface Surroundings { readonly roomAirC: number; readonly outdoorAirC: number; /** b of the space around the pipes outside the heated volume. */ readonly bufferFactor: number }
type Lengths = Pick<CoolingCircuit, 'heatedLengthM' | 'heatedLinearUWattsPerMK' | 'unheatedLengthM' | 'unheatedLinearUWattsPerMK'>;
/** Eqs. 881 to 885 and 929 to 934: water that is colder than its surroundings takes up heat. */
function lossesOf(pipes: Lengths, waterC: number, lossModulation: number, { roomAirC, outdoorAirC, bufferFactor }: Surroundings) {
  const loss = (u: number, length: number, aroundC: number) => wattHours(lossModulation === 0 ? 0 : lossModulation * u * length * Math.min(0, waterC - aroundC));
  return { heatedLossWh: loss(pipes.heatedLinearUWattsPerMK, pipes.heatedLengthM, roomAirC),
    unheatedLossWh: loss(pipes.unheatedLinearUWattsPerMK, pipes.unheatedLengthM, bufferFactor * outdoorAirC + (1 - bufferFactor) * roomAirC) };
}

/** The losses of the circuit of a group and its pump, half of which warms the rooms (Eqs. 881 to 887, p. 587). */
export function coolingCircuitLosses(circuit: CoolingCircuit, hour: CoolingCircuitHour, demandWh: number, around: Surroundings): CoolingPipeLosses & { readonly pumpHeatWh: WattHours; readonly askedWh: WattHours } {
  const losses = lossesOf(circuit, (hour.departureC + hour.returnC) / 2, hour.lossModulation, around), pumpWh = wattHours(hour.pumpModulation * circuit.pumpPowerW);
  return { ...losses, pumpWh, pumpHeatWh: wattHours(0.5 * pumpWh), askedWh: wattHours(demandWh + losses.heatedLossWh + losses.unheatedLossWh) };
}

/** What the circuit of a group, or of several equal homes, asks of the common pipes in an hour. */
export interface GroupOnCoolingPipes extends CoolingCircuitHour {
  /** The number of equal circuits. */
  readonly count: number;
  /** With the losses of the circuit, 0 or negative, for one circuit. */
  readonly askedWh: number;
  readonly nominalFlowM3PerHour: number;
  readonly residualFlowM3PerHour: number;
}
export interface CommonCoolingPipes extends Lengths {
  readonly pumpControl: CoolingPumpControl;
  readonly pumpPowerW: number;
  readonly bufferFactor: number;
}
/** The common pipes with the groups behind them: temperatures (Eqs. 889 and 912 to 918, 929) and losses and pump (Eqs. 930 to 936). */
export function commonCoolingPipesHour(pipes: CommonCoolingPipes | undefined, groups: readonly GroupOnCoolingPipes[], outdoorAirC: number) {
  const sum = (of: (group: GroupOnCoolingPipes) => number) => groups.reduce((total, group) => total + group.count * of(group), 0);
  const on = groups.some(group => group.on), asked = sum(group => group.askedWh);
  const wanted = sum(group => group.flowM3PerHour), residual = sum(group => group.residualFlowM3PerHour), flow = on ? Math.max(wanted, residual) : 0;
  // Eq. 916: the lowest departure of all networks, those at rest at the temperature of their rooms.
  const departure = on ? Math.min(...groups.map(group => group.departureC)) : COMMON_AIR_C;
  const back = on ? (sum(group => group.flowM3PerHour * group.returnC) + Math.max(0, residual - wanted) * departure) / flow : departure;
  const waterC = (departure + back) / 2, lossModulation = on ? Math.max(...groups.map(group => group.lossModulation)) : 0;
  const none = { heatedLossWh: wattHours(0), unheatedLossWh: wattHours(0), pumpWh: wattHours(0) };
  const losses: CoolingPipeLosses = pipes === undefined ? none
    : { ...lossesOf(pipes, waterC, lossModulation, { roomAirC: COMMON_AIR_C, outdoorAirC, bufferFactor: pipes.bufferFactor }),
      pumpWh: wattHours(on ? pumpModulation(pipes.pumpControl, lossModulation, flow / sum(group => group.nominalFlowM3PerHour)) * pipes.pumpPowerW : 0) };
  return { on, flowM3PerHour: flow, departureC: departure as Celsius, returnC: back as Celsius, waterC: waterC as Celsius, lossModulation, ...losses,
    askedWh: wattHours(asked + losses.heatedLossWh + losses.unheatedLossWh) };
}

/** The coldest mean temperature of the circuits at their design point (Eq. 910, p. 600): the machine works at it while the cooling restarts. */
export const designCoolingWaterC = (circuits: readonly CoolingCircuit[]): Celsius => Math.min(...circuits.map(({ temperatureControl: control, nominalDifferenceK }) =>
  control.kind === 'CONSTANT_DEPARTURE' ? control.departureC - nominalDifferenceK / 2 : control.returnC + nominalDifferenceK / 2)) as Celsius;
