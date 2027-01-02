/**
 * AMB-351: rooms that a heat pump cools through the water of their floor (Annexe III §§8.7 to 8.10, 8.17 and 8.23). The room calculation gives the cold
 * that the floor asks. This takes it through the circuit and the common pipes to the machine, for one home, for equal homes, and beside another zone.
 */
import type { PreparedReversibleWaterMachine, WaterCoolingMode } from '../core/generation/reversible-water-machine.js';
import { coolingWaterTemperature } from '../core/generation/reversible-water-machine.js';
import { commonCoolingPipesHour, coolingCircuitHour, coolingCircuitLosses, designCoolingWaterC, type CommonCoolingPipes, type CoolingCircuit } from '../core/thermal-model/cooling-pipes.js';
import { demandShare, type ColdOnPlant, type PlantBeside, type ZoneOnCoolingPipes } from '../core/thermal-model/zones-on-one-plant.js';
import { assessCooledFloorEmitter, type ThCCooledFloorEmitterInput } from '../core/thermal-model/thc-cooling-emission.js';
import { coldAskedOfPlant } from './common-pump-that-cools.js';
import type { ThCCoolingProgramming } from './thc-hourly-controls.js';
import { wattHours, type Celsius, type WattHours } from '../utils/units.js';
export type { PreparedReversibleWaterMachine };

/** The cooling side of a heat pump on water, as it is installed. */
export interface CoolingWithWater {
  readonly machine: WaterCoolingMode;
  readonly emitter: ThCCooledFloorEmitterInput;
  readonly programming: ThCCoolingProgramming;
  /** The circuit of one home. */
  readonly circuit: CoolingCircuit;
  /** The pipes between the plant and the homes. Without this there are none. */
  readonly commonPipes?: CommonCoolingPipes;
  /** `Gest_Froid_Gen` 1: the machine keeps its water at this mean temperature. Without this it follows the pipes. */
  readonly constantWaterC?: Celsius;
}

const CIRCUIT_KEYS = ['flowControl', 'temperatureControl', 'nominalDifferenceK', 'nominalFlowM3PerHour', 'residualFlowM3PerHour', 'pumpControl', 'pumpPowerW'];
const LENGTHS = ['heatedLengthM', 'heatedLinearUWattsPerMK', 'unheatedLengthM', 'unheatedLinearUWattsPerMK'];
const PUMPS = ['NO_PUMP', 'CONSTANT_SPEED', 'VARIABLE_CONSTANT_PRESSURE', 'VARIABLE_REDUCED_PRESSURE'];
function need(condition: boolean, field: string, message: string): void {
  if (!condition) throw new Error(`cooling.${field}: ${message}`);
}
function onlyKeys(value: unknown, keys: readonly string[], field: string): asserts value is Record<string, unknown> {
  need(value !== null && typeof value === 'object' && !Array.isArray(value), field, 'describe it.');
  const stray = Object.keys(value as object).filter(key => !keys.includes(key));
  need(stray.length === 0, `${field}.${stray[0]}`, 'there is no such field.');
}
function requireAmounts(value: Record<string, unknown>, keys: readonly string[], field: string): void {
  for (const key of keys) need(typeof value[key] === 'number' && Number.isFinite(value[key]) && value[key] >= 0, `${field}.${key}`, 'give a number, 0 or more.');
}
function requireCoolingCircuit(circuit: CoolingCircuit): void {
  onlyKeys(circuit, [...CIRCUIT_KEYS, ...LENGTHS], 'circuit');
  requireAmounts({ ...circuit }, ['nominalFlowM3PerHour', 'residualFlowM3PerHour', 'pumpPowerW', ...LENGTHS], 'circuit');
  need(['CONSTANT_CONTINUOUS', 'CONSTANT_INTERMITTENT', 'VARIABLE'].includes(circuit.flowControl), 'circuit.flowControl', 'choose CONSTANT_CONTINUOUS, CONSTANT_INTERMITTENT or VARIABLE.');
  need(PUMPS.includes(circuit.pumpControl), 'circuit.pumpControl', `choose ${PUMPS.join(', ')}.`);
  need(Number.isFinite(circuit.nominalDifferenceK) && circuit.nominalDifferenceK < 0, 'circuit.nominalDifferenceK', 'departure less return is below 0 K.');
  need(circuit.nominalFlowM3PerHour > 0 && circuit.residualFlowM3PerHour <= circuit.nominalFlowM3PerHour, 'circuit.nominalFlowM3PerHour', 'the flow is above 0, and the least flow is not above it.');
  const control = circuit.temperatureControl, kept = control?.kind === 'CONSTANT_DEPARTURE' ? control.departureC : control?.kind === 'CONSTANT_RETURN' ? control.returnC : NaN;
  need(Number.isFinite(kept), 'circuit.temperatureControl', 'choose CONSTANT_DEPARTURE with departureC, or CONSTANT_RETURN with returnC.');
}
/** Checks everything that is declared about the cooling. The machine and its table are checked as they are prepared. */
export function requireCoolingWithWater(cooling: CoolingWithWater): void {
  onlyKeys(cooling, ['machine', 'emitter', 'programming', 'circuit', 'commonPipes', 'constantWaterC'], 'installation');
  onlyKeys(cooling.machine, ['nominalCoolingPowerW', 'performance', 'idleRatio', 'compressor', 'limits'], 'machine');
  onlyKeys(cooling.emitter, ['kind', 'ceilingBand', 'temporalControl', 'backLossFraction'], 'emitter');
  need(cooling.emitter.kind === 'COOLED_FLOOR', 'emitter.kind', 'only COOLED_FLOOR is calculated.');
  const [refused] = assessCooledFloorEmitter({ ...cooling.emitter });
  need(refused === undefined, 'emitter', refused?.message ?? '');
  onlyKeys(cooling.programming, ['kind'], 'programming');
  need(['FIXED_CLOCK', 'CLOCK_WITH_ROOM_CONTROL', 'NO_CLOCK'].includes(cooling.programming.kind), 'programming.kind', 'choose FIXED_CLOCK, CLOCK_WITH_ROOM_CONTROL or NO_CLOCK (Tableau 93).');
  requireCoolingCircuit(cooling.circuit);
  need(cooling.constantWaterC === undefined || Number.isFinite(cooling.constantWaterC), 'constantWaterC', 'give a temperature in °C.');
  if (cooling.commonPipes === undefined) return;
  onlyKeys(cooling.commonPipes, ['pumpControl', 'pumpPowerW', 'bufferFactor', ...LENGTHS], 'commonPipes');
  requireAmounts({ ...cooling.commonPipes }, ['pumpPowerW', 'bufferFactor', ...LENGTHS], 'commonPipes');
  need(PUMPS.includes(cooling.commonPipes.pumpControl) && cooling.commonPipes.bufferFactor <= 1, 'commonPipes', 'the pump has a known control, and bufferFactor is from 0 to 1.');
}

/** What a home keeps between two hours, beside what is left over of its own cold. */
export interface CoolingWaterState {
  /** The water at which the machine worked. */
  readonly waterC: Celsius;
  /** What the other zone still has to get. */
  readonly othersCarryWh: number;
  /** Table 324 and Eqs. 2356 to 2365: half goes to the air, half is radiation. Below zero where cold pipes take heat from the rooms. */
  readonly recoveredWh: number;
}
/** Before the first hour, no water was cooled. */
export const NO_COOLING_YET: CoolingWaterState = Object.freeze({ waterC: 26 as Celsius, othersCarryWh: 0, recoveredWh: 0 });

interface Rooms { readonly demandWh: number; readonly roomAirC: Celsius; readonly outdoorAirC: Celsius; readonly bufferFactor: number; readonly restarting: boolean; readonly authorized: boolean }
/** The circuit of a home in an hour: Eqs. 863 to 871 and 881 to 887. `demandWh` is the cold that the floor asks, 0 or more. */
export function coolingOfHome({ circuit }: Pick<CoolingWithWater, 'circuit'>, homes: number, rooms: Rooms) {
  const demandWh = 0 - rooms.demandWh, hour = coolingCircuitHour(circuit, demandWh, rooms.roomAirC);
  const losses = coolingCircuitLosses(circuit, hour, demandWh, rooms);
  const asks: ZoneOnCoolingPipes = { group: { ...hour, count: homes, askedWh: losses.askedWh, nominalFlowM3PerHour: circuit.nominalFlowM3PerHour, residualFlowM3PerHour: circuit.residualFlowM3PerHour },
    designC: designCoolingWaterC([circuit]), restarting: rooms.restarting, authorized: rooms.authorized };
  return { hour, losses, asks };
}

/** Table 324: the part of what common pipes lose inside that reaches the rooms, and that of the heat of a pump. */
const OF_COMMON_PIPES = 0.6, OF_PUMPS = 0.6;
/** The circuits of these homes and of the other zone of their building in the common pipes, and the part of one home. Other uses have pipes of their own. */
function throughPipes({ commonPipes }: Pick<CoolingWithWater, 'commonPipes'>, own: ReturnType<typeof coolingOfHome>, beside: PlantBeside | undefined, outdoorAirC: Celsius) {
  const { group } = own.asks, others = (beside?.zone.withUses ? beside.inBuilding : beside?.other)?.cold ?? [], both = [own.asks, ...others], homes = group.count;
  const ownWh = 0 - group.askedWh * homes, otherWh = others.reduce((sum, { group: one }) => sum - one.askedWh * one.count, 0), areaShare = (beside?.zone.withUses ? beside.zone.inBuilding : beside?.zone)?.areaShare ?? 1;
  return { both, pipes: commonCoolingPipesHour(commonPipes, both.map(one => one.group), outdoorAirC), part: demandShare(ownWh, otherWh, areaShare) / homes, areaShare };
}
/** AMB-683: what the homes of a zone ask of a plant that cools other uses too, with their part of the common pipes. */
export function coldOfHomes(cooling: Pick<CoolingWithWater, 'commonPipes'>, own: ReturnType<typeof coolingOfHome>, beside: PlantBeside | undefined, outdoorAirC: Celsius): ColdOnPlant {
  const { pipes, part } = throughPipes(cooling, own, beside, outdoorAirC), { group, designC, restarting, authorized } = own.asks;
  return { askedWh: (0 - pipes.askedWh) * part * group.count, on: pipes.on, waterC: pipes.waterC, designC, restarting, authorized };
}
function ofHomesBesideUses(own: ColdOnPlant, beside: PlantBeside, leftWh: number, previous: CoolingWaterState, constantWaterC: number | undefined, homes: number) {
  const asked = coldAskedOfPlant(own, beside, leftWh, previous, constantWaterC);
  return { ...asked, part: asked.part / homes };
}
interface PlantCoolingHour { readonly own: ReturnType<typeof coolingOfHome>; readonly beside?: PlantBeside | undefined;
  readonly outdoorAirC: Celsius; readonly carryWh: number; readonly previous: CoolingWaterState }
/** The plant with the circuits of all homes: what it is asked, at which temperature, and the part of a home. */
export function coolingAskedOfPlant({ commonPipes, constantWaterC }: Pick<CoolingWithWater, 'commonPipes' | 'constantWaterC'>, { own, beside, outdoorAirC, carryWh, previous }: PlantCoolingHour) {
  if (beside?.zone.inBuilding !== undefined && !beside.zone.withUses) throw new Error('A plant that cools with water is calculated for one building only.');
  const homes = own.asks.group.count, { both, pipes, part, areaShare } = throughPipes({ commonPipes }, own, beside, outdoorAirC), freshWh = 0 - pipes.askedWh, leftWh = carryWh * homes + previous.othersCarryWh;
  const plant = beside?.zone.withUses ? ofHomesBesideUses(coldOfHomes({ commonPipes }, own, beside, outdoorAirC), beside, carryWh * homes, previous, constantWaterC, homes) : { freshWh: wattHours(freshWh), requestedWh: wattHours(freshWh + leftWh), part, authorized: both.some(one => one.authorized),
    waterC: coolingWaterTemperature({ freshWh, carryWh: leftWh, restarting: both.some(one => one.restarting), on: pipes.on, networkC: pipes.waterC, designC: Math.min(...both.map(one => one.designC)), constantC: constantWaterC, previousC: previous.waterC }) };
  return { ...plant,
    /** Of one home: what it asks with its part of the common pipes, its pumps, and what the pipes and the pump give its rooms in the next hour. */
    ofHome: { freshWh: wattHours(freshWh * part), pumpWh: wattHours(own.losses.pumpWh + pipes.pumpWh * part),
      recoveredWh: own.losses.heatedLossWh + OF_PUMPS * own.losses.pumpHeatWh + OF_COMMON_PIPES * pipes.heatedLossWh * areaShare / homes },
    pipes };
}
export type CoolingAsked = ReturnType<typeof coolingAskedOfPlant>;

/** Eq. 1028: what the machine could not give is shared by the demand of the hour (AMB-220). */
export function coolingLeftOver({ part, waterC, ofHome }: CoolingAsked, homes: number, remainingWh: WattHours): { readonly ofHomeWh: WattHours; readonly state: CoolingWaterState } {
  const ofHomeWh = wattHours(remainingWh * part);
  return { ofHomeWh, state: { waterC, othersCarryWh: Math.max(0, remainingWh - ofHomeWh * homes), recoveredWh: ofHome.recoveredWh } };
}

/** The checkpoint of a year that begins. */
export function coolingWaterAtStart(endHour: number, state: CoolingWaterState | undefined): CoolingWaterState {
  if (state !== undefined) return state;
  if (endHour !== 0) throw new Error('A year with cooling through water resumes with the water and the heat of its pipes.');
  return NO_COOLING_YET;
}

/** What an hour says about the water that cools a home. Losses of cold are below zero, as in the method. */
export interface CoolingWaterHour {
  /** What the floor asks, before the pipes. */
  readonly floorWh: number;
  readonly departureC: number;
  readonly returnC: number;
  readonly flowM3PerHour: number;
  /** Of its own circuit. */
  readonly heatedLossWh: number;
  readonly unheatedLossWh: number;
  /** The mean temperature at which the machine works, and what all homes ask of it, with what was left over. */
  readonly machineWaterC: number;
  readonly plantRequestWh: number;
  /** The pumps of its circuit and its part of that of the common pipes, already inside the distribution. */
  readonly pumpWh: number;
  /** What the pipes and the pump gave to the rooms in this hour, and what they will give in the next. */
  readonly injectedRecoveryWh: number;
  readonly producedRecoveryWh: number;
}
interface CoolingOfHour { readonly pumpWh: number; readonly injectedRecoveryWh: number; readonly ofHome: ReturnType<typeof coolingOfHome>; readonly plant: CoolingAsked }
export function coolingWaterHour({ pumpWh, injectedRecoveryWh, ofHome: { hour, losses }, plant }: CoolingOfHour): CoolingWaterHour {
  const { heatedLossWh, unheatedLossWh, askedWh } = losses;
  return { floorWh: Math.max(0, heatedLossWh + unheatedLossWh - askedWh), departureC: hour.departureC, returnC: hour.returnC, flowM3PerHour: hour.flowM3PerHour, heatedLossWh, unheatedLossWh,
    machineWaterC: plant.waterC, plantRequestWh: plant.requestedWh, pumpWh, injectedRecoveryWh, producedRecoveryWh: plant.ofHome.recoveredWh };
}
