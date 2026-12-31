/**
 * Water from the ground cools a floor without a compressor. An exchanger stands between the water of the probes and that
 * of the floor. This file calculates one hour: may the ground cool, how much does the floor take out of the rooms, what
 * comes back to the ground, and what does the pump use. It knows no rooms and no heat pump.
 *
 * ✅ Annexe III §8.31 (pp. 971–988, Eqs. 1596–1645), for a group without air conditioning.
 * 🔧 AMB-138: where the printed equations have a slip in a unit, a sign or a name, the balance of heat decides.
 */
import { type Celsius, type Kelvin, celsius } from '../../utils/units.js';
import { GroundSourceInputError, type GroundSourceDeclaration } from './ground-source.js';

export interface GroundCoolingDeclaration {
  /** The water of the ground and that of the floor stay apart. Cooling without an exchanger is not calculated (AMB-140). */
  readonly kind: 'THROUGH_EXCHANGER';
  /** `θd,geo,nom`: set value of the water that leaves for the floor, 15 to 25 °C (Table 254). */
  readonly supplyWaterC: number;
  /** `θr,source,lim`: the ground cools only while its water is colder than this. Below `supplyWaterC`. */
  readonly warmestGroundWaterC: number;
  readonly floor: {
    /** `Kem,100%`: heat for each kelvin between the room and the mean of the water, at the nominal flow. */
    readonly exchangeWPerK: number;
    /** `Kem,30%`: the same at 30 % of that flow. */
    readonly exchangeAtLowFlowWPerK: number;
    /** `qnom,em`: nominal flow of cold water through the floor. */
    readonly nominalFlowM3PerHour: number;
    /** `Pper,em`: share of the heat in the water that comes from below the floor and not from the room. With floors on two storeys, that of all together (AMB-631). */
    readonly shareFromBelow: number;
  };
  readonly exchanger: {
    /** `UAgeo,nom` in W/K at the nominal flows. */
    readonly exchangeWPerK: number;
    /** `qnom,geo`: flow of the water of the ground through the exchanger. */
    readonly groundFlowM3PerHour: number;
  };
  /** The pump that sends the cold water through the floor (`idcirc`, `Pcirc,nom`). */
  readonly pump: { readonly control: 'CONSTANT_SPEED' | 'VARIABLE_CONSTANT_PRESSURE' | 'VARIABLE_REDUCED_PRESSURE'; readonly powerW: number };
  readonly source: string;
}

/** The pipes between the exchanger and the floor that run through heated rooms, there and back (`Lvc`, `Uvc`). */
export interface ColdPipes {
  readonly lengthM: number;
  readonly linearUWattsPerMK: number;
}

/** ✅ Table 254, p. 976. Sheet 8.7 takes 998 kg/m³ for the same water. */
const HEAT_OF_WATER_WH_PER_M3_K = 1006 * 4190 / 3600;
/** ✅ Table 255, p. 982: a cooled floor gives 20 % of its cold straight to the air. */
export const COOLED_FLOOR_CONVECTIVE_SHARE = 0.2;
/** ✅ §8.1.3.1.7: the sensor feels air and walls alike. */
export const COOLED_FLOOR_SENSOR_AIR_SHARE = 0.5;
/** ✅ p. 978 and Table 254: `Δθd-r,source`, by how much the water of the ground warms in the exchanger. */
export const GROUND_WATER_WARMING_K = 3;
/** ✅ p. 980 and Table 254: hysteresis of the control of the water. */
const HYSTERESIS_K = 1;
/** ✅ Eqs. 1614–1618: the second flow at which the floor is known, as a part of the nominal one. */
const LOW_FLOW = 0.3;

const finite = (value: unknown, low: number, high: number): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= low && value <= high;
const isRecord = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);
function need(ok: boolean, field: string, message: string): asserts ok {
  if (!ok) throw new GroundSourceInputError(field, message, 'Cooling with the ground');
}
function closed(value: unknown, field: string, keys: readonly string[]): void {
  const path = (key: string) => field === '' ? key : `${field}.${key}`;
  need(isRecord(value), field, 'declare this part.');
  for (const key of Object.keys(value)) need(keys.includes(key), path(key), 'unknown field.');
}
const positive = (value: unknown) => finite(value, Number.MIN_VALUE, Number.MAX_VALUE);

function validateFloor(floor: GroundCoolingDeclaration['floor']): void {
  closed(floor, 'floor', ['exchangeWPerK', 'exchangeAtLowFlowWPerK', 'nominalFlowM3PerHour', 'shareFromBelow']);
  need(positive(floor.exchangeWPerK), 'floor.exchangeWPerK', 'declare the heat that the floor takes up for each kelvin at its nominal flow, in W/K, above 0.');
  need(positive(floor.exchangeAtLowFlowWPerK) && floor.exchangeAtLowFlowWPerK <= floor.exchangeWPerK, 'floor.exchangeAtLowFlowWPerK',
    'declare the same at 30 % of that flow, above 0 and not larger.');
  need(positive(floor.nominalFlowM3PerHour), 'floor.nominalFlowM3PerHour', 'declare the flow of cold water in m³/h, above 0.');
  need(finite(floor.shareFromBelow, 0, 1) && floor.shareFromBelow < 1, 'floor.shareFromBelow', 'declare a share from 0 to below 1.');
}

/** AMB-140. Said by every kind of declaration of a house. */
export const NO_FANS_WITH_GROUND_COOLING = 'The method does not say whether ceiling fans change the set temperature of cooling with the ground (Annexe III §8.31 and §8.32, AMB-140). Leave out one of the two.';

/** Refuse a declaration that cannot be calculated. `ground` and `pipes` are those of the house around it. */
export function validateGroundCooling(declaration: GroundCoolingDeclaration, ground: GroundSourceDeclaration['kind'] | undefined, pipes?: ColdPipes): void {
  closed(declaration, '', ['kind', 'supplyWaterC', 'warmestGroundWaterC', 'floor', 'exchanger', 'pump', 'source']);
  need(declaration.kind === 'THROUGH_EXCHANGER', 'kind',
    'choose THROUGH_EXCHANGER. Without an exchanger the method does not say how the ground hears of the heat (AMB-140).');
  need(ground === 'WATER_CIRCUIT_IN_GROUND', '', 'only a circuit with water in the ground can cool the floor. Pipes with refrigerant cannot.');
  need(finite(declaration.supplyWaterC, 15, 25), 'supplyWaterC',
    'declare 15 to 25 °C. The method calculates no condensation and allows no colder water for that reason (pp. 973 and 981).');
  need(finite(declaration.warmestGroundWaterC, 0, 25) && declaration.warmestGroundWaterC < declaration.supplyWaterC, 'warmestGroundWaterC',
    'declare a temperature from 0 °C to below that of supplyWaterC (p. 978).');
  validateFloor(declaration.floor);
  closed(declaration.exchanger, 'exchanger', ['exchangeWPerK', 'groundFlowM3PerHour']);
  need(positive(declaration.exchanger.exchangeWPerK), 'exchanger.exchangeWPerK', 'declare the size of the exchanger in W/K, above 0.');
  need(positive(declaration.exchanger.groundFlowM3PerHour), 'exchanger.groundFlowM3PerHour', 'declare the flow of the water of the ground in m³/h, above 0.');
  closed(declaration.pump, 'pump', ['control', 'powerW']);
  need(['CONSTANT_SPEED', 'VARIABLE_CONSTANT_PRESSURE', 'VARIABLE_REDUCED_PRESSURE'].includes(declaration.pump.control), 'pump.control',
    'choose CONSTANT_SPEED, VARIABLE_CONSTANT_PRESSURE or VARIABLE_REDUCED_PRESSURE.');
  need(finite(declaration.pump.powerW, 0, Number.MAX_VALUE), 'pump.powerW', 'declare the power in W, 0 or more.');
  need(typeof declaration.source === 'string' && declaration.source.trim() !== '', 'source', 'say where the values come from.');
  if (pipes !== undefined && Number.isFinite(pipes.lengthM * pipes.linearUWattsPerMK)) {
    need(pipes.lengthM * pipes.linearUWattsPerMK / 2 <= 2 * HEAT_OF_WATER_WH_PER_M3_K * declaration.floor.nominalFlowM3PerHour, 'floor.nominalFlowM3PerHour',
      'this flow is too small for the pipes to the floor: the water would get as warm as the rooms on its way.');
  }
}

/** ✅ p. 978, with Eq. 1600, p. 980. Undefined while the ground may not cool. `groundWaterC` is `θr,amont`. */
export function supplyOfCooling(declaration: GroundCoolingDeclaration, hour: {
  readonly heatingSeason: boolean; readonly groundWaterC: number; readonly coldestSupplyBeforeC: number }): number | undefined {
  if (hour.heatingSeason || hour.groundWaterC >= declaration.warmestGroundWaterC) return undefined;
  return Math.max(hour.coldestSupplyBeforeC, declaration.supplyWaterC + HYSTERESIS_K / 2);
}

export interface CooledFloorHour {
  /** `φutile,eff` with its sign turned: heat taken out of the room, 0 or more. */
  readonly removedW: number;
  /** `qeff,em`. */
  readonly flowM3PerHour: number;
  /** `θs,eff`: water that leaves the floor. */
  readonly leavingC: number;
  /** `θr,aval`: the same water when it is back at the exchanger. */
  readonly returnC: number;
  /** Heat that the cold pipes take from the rooms, 0 or more. */
  readonly pipesW: number;
}

/**
 * ✅ Eqs. 1606–1621, pp. 981–984. 🔧 AMB-138: 3600 seconds in an hour, the line of Figure 177 below 30 % of the flow, the
 * heat from below in the water that leaves, no heating, and pipes that take heat out at the flow of the hour.
 * `neededW` is the heat to take out to hold the set temperature, 0 or more.
 */
export function cooledFloorHour({ floor }: GroundCoolingDeclaration, pipes: ColdPipes, hour: {
  readonly supplyC: number; readonly neededW: number; readonly airC: number; readonly radiantC: number }): CooledFloorHour {
  const { supplyC, airC } = hour, fromRoom = 1 - floor.shareFromBelow;
  const nominalWK = HEAT_OF_WATER_WH_PER_M3_K * floor.nominalFlowM3PerHour;
  const pipeWK = pipes.lengthM * pipes.linearUWattsPerMK / 2;
  const enteringC = ((nominalWK - pipeWK / 2) * supplyC + pipeWK * airC) / (nominalWK + pipeWK / 2);
  const roomC = COOLED_FLOOR_CONVECTIVE_SHARE * airC + (1 - COOLED_FLOOR_CONVECTIVE_SHARE) * hour.radiantC;
  const most = (flowWK: number, exchangeWPerK: number) => {
    const exchange = exchangeWPerK / fromRoom;
    const leavingC = ((flowWK - exchange / 2) * enteringC + exchange * roomC) / (flowWK + exchange / 2);
    return fromRoom * flowWK * (leavingC - enteringC);
  };
  const mostW = most(nominalWK, floor.exchangeWPerK), mostAtLowFlowW = most(LOW_FLOW * nominalWK, floor.exchangeAtLowFlowWPerK);
  const removedW = Math.max(0, Math.min(mostW, hour.neededW));
  if (removedW === 0) return { removedW, flowM3PerHour: 0, leavingC: enteringC, returnC: enteringC, pipesW: 0 };
  const part = removedW > mostAtLowFlowW
    ? LOW_FLOW + (1 - LOW_FLOW) * (removedW - mostAtLowFlowW) / (mostW - mostAtLowFlowW)
    : LOW_FLOW * removedW / mostAtLowFlowW;
  const flowWK = part * nominalWK;
  const leavingC = enteringC + removedW / (fromRoom * flowWK);
  // Water in a pipe gets no warmer than the air around it, however little flows.
  const returnC = flowWK < pipeWK / 2 ? airC : ((flowWK - pipeWK / 2) * leavingC + pipeWK * airC) / (flowWK + pipeWK / 2);
  return { removedW, flowM3PerHour: part * floor.nominalFlowM3PerHour, leavingC, returnC,
    pipesW: flowWK * (enteringC - supplyC + returnC - leavingC) };
}

export interface ExchangerHour {
  /** `Φrejet,geo`: heat into the ground. */
  readonly heatIntoGroundW: number;
  /** `θd,aval,pc`: the coldest water that the exchanger can make, for the next hour. */
  readonly coldestSupplyC: number;
  /** `Pn,geo` and `τcharge,geo`, for the pump of the ground. */
  readonly nominalPowerW: number;
  readonly load: number;
}

/** ✅ Eqs. 1628 and 1634–1641, pp. 985 and 987. 🔧 AMB-138: Eq. 1639 with the sign of Eq. 1580, and no drift without flow. */
export function exchangerHour({ exchanger, supplyWaterC }: GroundCoolingDeclaration, hour: {
  readonly flowM3PerHour: number; readonly returnC: number; readonly supplyC: number; readonly groundWaterC: number }): ExchangerHour {
  const { flowM3PerHour: flow, returnC } = hour;
  if (flow === 0) return { heatIntoGroundW: 0, coldestSupplyC: supplyWaterC, nominalPowerW: 0, load: 0 };
  const smaller = Math.min(flow, exchanger.groundFlowM3PerHour), ratio = smaller / Math.max(flow, exchanger.groundFlowM3PerHour);
  const size = exchanger.exchangeWPerK / (HEAT_OF_WATER_WH_PER_M3_K * smaller);
  // Eqs. 1637 and 1638. The one for different flows is (1 − e) / (1 − ratio·e). With 1 − e from expm1 it stays exact where the two flows are equal but for a rounding.
  const taken = -Math.expm1(-size * (1 - ratio));
  const efficiency = ratio === 1 ? size / (size + 1) : taken / (1 - ratio + ratio * taken);
  const coldestSupplyC = returnC - efficiency * smaller / flow * (returnC - hour.groundWaterC);
  const flowWK = HEAT_OF_WATER_WH_PER_M3_K * flow;
  const heatIntoGroundW = flowWK * (returnC - hour.supplyC), nominalPowerW = Math.max(0, flowWK * (returnC - coldestSupplyC));
  return { heatIntoGroundW, coldestSupplyC, nominalPowerW, load: nominalPowerW > 0 ? Math.min(1, Math.abs(heatIntoGroundW / nominalPowerW)) : 0 };
}

/** ✅ Eqs. 1629–1631, p. 986. 🔧 AMB-139: a pump of constant speed stands still in an hour without flow. */
export function coolingPumpWh({ pump, floor }: GroundCoolingDeclaration, flowM3PerHour: number): number {
  if (flowM3PerHour === 0) return 0;
  const part = flowM3PerHour / floor.nominalFlowM3PerHour;
  if (pump.control === 'CONSTANT_SPEED') return pump.powerW;
  return pump.powerW * (pump.control === 'VARIABLE_CONSTANT_PRESSURE' ? part : (part + part ** 2) / 2) ** (2 / 3);
}

/** What the next hour needs to know. */
export interface GroundCoolingState {
  /** Heat that the exchanger gave to the ground, already inside that of the source. */
  readonly heatIntoGroundWh: number;
  readonly coldestSupplyC: number;
  /** Heat that the cold pipes took from the rooms. The rooms lose it in the next hour (Eq. 1632, p. 986). */
  readonly pipesWh: number;
}
export const initialGroundCooling = (declaration: GroundCoolingDeclaration): GroundCoolingState =>
  Object.freeze({ heatIntoGroundWh: 0, coldestSupplyC: declaration.supplyWaterC, pipesWh: 0 });

/** One hour of cooling with the ground. */
export interface GroundCoolingHour {
  /** Whether the ground may cool, or why not. */
  readonly permission: 'ALLOWED' | 'HEATING_SEASON' | 'GROUND_TOO_WARM';
  /** Heat to take out to hold the set temperature. 0 in an hour without permission, where it is not asked. */
  readonly neededWh: number;
  /** Heat that the floor took out of the rooms. */
  readonly removedWh: number;
  /** Heat that the cold pipes to the floor took out of the rooms as well. It counts for the rooms in the next hour. */
  readonly pipesWh: number;
  /** The room and the pipes, and what came from below the floor. */
  readonly heatIntoGroundWh: number;
  readonly flowM3PerHour: number;
  /** Water that leaves for the floor, and that comes back. Absent in an hour without flow. */
  readonly supplyC?: number;
  readonly returnC?: number;
  /** Load of the exchanger, 0 to 1. */
  readonly load: number;
  /** The most that the exchanger can pass in this hour. */
  readonly exchangerPowerW: number;
  /** Coldest water that the exchanger could make, for the next hour. */
  readonly coldestSupplyC: number;
  /** Electricity of the pump of the floor. The share of the pump of the ground comes beside it. */
  readonly floorPumpWh: number;
}

/** What the heat balance of the rooms needs to use this cold. */
export interface GroundCoolingOffer {
  readonly setpoint: Kelvin;
  /** Present while the ground may cool. `neededW` is 0 or more. */
  readonly cool?: (neededW: number, airC: Celsius, radiantC: Celsius) => GroundCoolingHour;
  readonly rest: GroundCoolingHour;
}

const REST = { neededWh: 0, removedWh: 0, pipesWh: 0, heatIntoGroundWh: 0, flowM3PerHour: 0, load: 0, exchangerPowerW: 0, floorPumpWh: 0 };

/** ✅ The order of p. 977: permission, floor, exchanger, pump. */
export function offerGroundCooling(declaration: GroundCoolingDeclaration, hour: {
  readonly heatingSeason: boolean; readonly groundWaterC: Celsius; readonly previous: GroundCoolingState; readonly setpoint: Kelvin; readonly pipes: ColdPipes;
}): GroundCoolingOffer {
  const { setpoint, pipes, groundWaterC } = hour;
  const supplyC = supplyOfCooling(declaration, { heatingSeason: hour.heatingSeason, groundWaterC, coldestSupplyBeforeC: hour.previous.coldestSupplyC });
  const resting = (permission: GroundCoolingHour['permission']): GroundCoolingHour =>
    Object.freeze({ permission, ...REST, coldestSupplyC: declaration.supplyWaterC });
  if (supplyC === undefined) return { setpoint, rest: resting(hour.heatingSeason ? 'HEATING_SEASON' : 'GROUND_TOO_WARM') };
  return { setpoint, rest: resting('ALLOWED'), cool(neededW, airC, radiantC) {
    const floor = cooledFloorHour(declaration, pipes, { supplyC, neededW, airC, radiantC });
    if (floor.flowM3PerHour === 0) return Object.freeze({ ...resting('ALLOWED'), neededWh: neededW });
    const exchanged = exchangerHour(declaration, { flowM3PerHour: floor.flowM3PerHour, returnC: floor.returnC, supplyC, groundWaterC });
    return Object.freeze({ permission: 'ALLOWED', neededWh: neededW, removedWh: floor.removedW, pipesWh: floor.pipesW,
      heatIntoGroundWh: exchanged.heatIntoGroundW, flowM3PerHour: floor.flowM3PerHour, supplyC: celsius(supplyC), returnC: floor.returnC,
      load: exchanged.load, exchangerPowerW: exchanged.nominalPowerW, coldestSupplyC: exchanged.coldestSupplyC,
      floorPumpWh: coolingPumpWh(declaration, floor.flowM3PerHour) });
  } };
}
