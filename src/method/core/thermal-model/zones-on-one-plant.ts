/**
 * AMB-220: two zones of flats on one plant. Their years run side by side, hour by hour, and each knows what the other asks of the plant in the
 * same hour. The plant works for both. What it uses is shared by the heat asked (Annexe III Eqs. 893, 996 to 1004 and 1739), and what it
 * loses in the heated volume warms both by floor area (Eqs. 988 and 2360 to 2362). For common heating pipes that is the floor that they serve (Eq. 891).
 * AMB-256: the zones of several buildings on one plant do the same. Pipes may then serve all of them, or the zones of one building.
 */
import { celsius, wattHours, type Celsius, type WattHours } from '../../utils/units.js';
import type { AirGenerationAsked } from '../generation/air-to-air-generations.js';
import type { WaterCoolingMode } from '../generation/reversible-water-machine.js';
import type { GroupOnCoolingPipes } from './cooling-pipes.js';
import { sharedHeatingPipesHour, WATER_AT_REST_C, type SharedHeatingPipes, type SharedHeatingPipesHour } from './shared-heating-pipes.js';

/** The heating circuits of all flats of a zone in one hour. */
export interface ZoneCircuitHour {
  /** `Q_sys_ch` of the circuits with their own losses, without those of pipes that both zones share. */
  readonly askedWh: number;
  readonly lossModulation: number;
  readonly flowM3PerHour: number;
  readonly nominalFlowM3PerHour: number;
  readonly residualFlowM3PerHour: number;
  readonly departureC: number;
  readonly returnC: number;
}
/** AMB-351: what a zone asks of the cooling side of the plant in an hour, for all its homes. */
export interface ZoneOnCoolingPipes {
  readonly group: GroupOnCoolingPipes;
  /** Mean water temperature of its circuits under design conditions. */
  readonly designC: Celsius;
  readonly restarting: boolean;
  readonly authorized: boolean;
}
/** AMB-683: what the networks of a use ask of a plant that cools several uses in an hour. Its pipes are its own, so the others need to know no more. */
export interface ColdOnPlant {
  /** With what all its pipes take up, 0 or more. Nothing left over from before is in it. */
  readonly askedWh: number;
  /** Whether water flows in one of its networks, and the mean temperature of the warmest that runs (Eq. 1011). */
  readonly on: boolean;
  readonly waterC: number;
  /** The lowest mean temperature under design conditions (Eq. 910). */
  readonly designC: number;
  readonly restarting: boolean;
  readonly authorized: boolean;
}
/** The machines of a plant as they cool, for uses that do not describe it themselves. */
export interface CoolingOfPlant { readonly machine: WaterCoolingMode; /** The water of the machines keeps this mean temperature. Without it, it follows the pipes. */ readonly constantWaterC?: number }
/** What the plant sees of one zone in one hour, for all its flats together. */
export interface ZoneOnPlantHour {
  readonly circuit: ZoneCircuitHour;
  /** The heat that the network of the zone asks of the plant, with its part of all pipes. Nothing left over from before is in it. */
  readonly heatingWh: number;
  /** Mean water temperature of that network, now and under design conditions. */
  readonly networkMeanC: number;
  readonly designMeanC: number;
  readonly relaunch: boolean;
  readonly heatingAuthorized: boolean;
  /** Hot water at the pipes of the flats, and with the part of a loop that both zones share. */
  readonly drawnWh: number;
  readonly hotWaterWh: number;
  /** AMB-271: what the group asks of each generation of its indoor units. */
  readonly air?: readonly AirGenerationAsked[];
  readonly cold?: readonly ZoneOnCoolingPipes[];
  readonly chilled?: ColdOnPlant;
  /** AMB-692: the water of its networks together, where pipes of their own hide it from the others in `circuit`. */
  readonly atTank?: WaterAtTank;
}
/** The water that several circuits take from a buffer tank and give back (AMB-692). */
export type WaterAtTank = Pick<ZoneCircuitHour, 'flowM3PerHour' | 'departureC' | 'returnC'>;
/** The circuits that run mix: the water leaves as warm as the warmest needs, and comes back mixed by the flows (Eq. 906). Nothing flows when all stand still. */
export function waterTogether(all: readonly WaterAtTank[]): WaterAtTank {
  const running = all.filter(({ flowM3PerHour }) => flowM3PerHour > 0), flowM3PerHour = running.reduce((sum, one) => sum + one.flowM3PerHour, 0);
  if (running.length === 0) return AT_REST.circuit;
  return { flowM3PerHour, departureC: Math.max(...running.map(({ departureC }) => departureC)), returnC: running.reduce((sum, one) => sum + one.flowM3PerHour * one.returnC, 0) / flowM3PerHour };
}
/** m² that the networks of a zone or group serve: those for the rooms and the fresh air, those for hot water, and those for cold. */
export interface FloorOfNetworks { readonly heatingM2: number; readonly hotWaterM2: number; /** Omit for none. */ readonly coolingM2?: number }
/** The part of each service in the networks of all on the plant. */
export interface IdleShares { readonly heating: number; readonly hotWater: number; /** Absent when nothing is cooled. */ readonly cooling?: number }
export function floorTogether(all: readonly FloorOfNetworks[]): FloorOfNetworks {
  const coolingM2 = all.reduce((sum, { coolingM2: own = 0 }) => sum + own, 0);
  return { heatingM2: all.reduce((sum, { heatingM2 }) => sum + heatingM2, 0), hotWaterM2: all.reduce((sum, { hotWaterM2 }) => sum + hotWaterM2, 0), ...(coolingM2 > 0 && { coolingM2 }) };
}
/** ✅ Eqs. 990 to 992 (pp. 666 and 667): a network has its part of the floor area of all networks with this service. Who has none has no part. */
export const idleSharesOf = (own: FloorOfNetworks, all: FloorOfNetworks): IdleShares =>
  ({ heating: own.heatingM2 > 0 ? own.heatingM2 / all.heatingM2 : 0, hotWater: own.hotWaterM2 > 0 ? own.hotWaterM2 / all.hotWaterM2 : 0, ...(all.coolingM2 && { cooling: (own.coolingM2 ?? 0) / all.coolingM2 }) });

/** A zone beside the other. */
export interface ZoneOnPlant {
  readonly homes: number;
  /** The homes of both zones, or of all zones on the plant. */
  readonly homesTogether: number;
  /** The floor area of this zone over that of both, or of all. */
  readonly areaShare: number;
  /** Where the plant also serves other buildings: the homes of both zones of this one, and the part of this zone in their floor area. */
  readonly inBuilding?: { readonly homes: number; readonly areaShare: number; /** As `idle`, among the zones of this building. */ readonly idle?: IdleShares };
  /** The part of this zone in the floor that the networks serve: what it carries of the energy of the plant in an hour in which nobody asks, and what it gets of the heat of common heating pipes. Without it, `areaShare`. */
  readonly idle?: IdleShares;
  /** The plant also serves other uses, such as offices below flats. Each has pipes of its own, so `inBuilding` are the homes alone. */
  readonly withUses?: true;
  /** AMB-683: the plant also cools one or more of these uses. */
  readonly cools?: CoolingOfPlant;
}
/** What all others ask of the plant in one hour, and what the other zone of the same building does. */
export interface OthersOnPlantHour { readonly all: ZoneOnPlantHour; readonly inBuilding: ZoneOnPlantHour }
/** What the other zone still has to get from earlier hours: its part of what the plant could not give. */
export interface OthersCarry { readonly heatingWh: number; readonly hotWaterWh: number }
/** One hour of a zone beside the other. */
export interface PlantBeside { readonly zone: ZoneOnPlant; readonly other: ZoneOnPlantHour; readonly carry: OthersCarry; /** Of `other`, the zone in the same building. */ readonly inBuilding?: ZoneOnPlantHour }

export const NO_CARRY: OthersCarry = Object.freeze({ heatingWh: 0, hotWaterWh: 0 });
/** A zone that asks for nothing. Its water is colder than any other, so the highest temperature is never its own. */
export const AT_REST: ZoneOnPlantHour = Object.freeze({
  circuit: Object.freeze({ askedWh: 0, lossModulation: 0, flowM3PerHour: 0, nominalFlowM3PerHour: 0, residualFlowM3PerHour: 0, departureC: -50, returnC: -50 }),
  heatingWh: 0, networkMeanC: -50, designMeanC: -50, relaunch: false, heatingAuthorized: false, drawnWh: 0, hotWaterWh: 0
});
export const NOBODY: OthersOnPlantHour = Object.freeze({ all: AT_REST, inBuilding: AT_REST });

/** A zone beside the others behind common pipes that serve so many homes: all on the plant, or those of its building. Undefined when the pipes are its own. */
export function besideOnPipes(homes: number, beside: PlantBeside): PlantBeside | undefined {
  const { zone, inBuilding } = beside;
  if (homes === zone.homesTogether && !zone.withUses) return beside;
  return inBuilding !== undefined && homes === zone.inBuilding?.homes ? { ...beside, zone: { ...zone, areaShare: zone.inBuilding.areaShare, idle: zone.inBuilding.idle }, other: inBuilding } : undefined;
}

/** The cold of all in one hour: it adds up, the warmest network that runs gives the temperature (Eq. 1011), and the coldest design holds. At rest the water is at 26 °C (p. 592). */
export function coldTogether(all: readonly ColdOnPlant[]): ColdOnPlant {
  const running = all.filter(({ on }) => on);
  return { askedWh: all.reduce((sum, { askedWh }) => sum + askedWh, 0), on: running.length > 0, waterC: running.length ? Math.max(...running.map(({ waterC }) => waterC)) : 26, designC: Math.min(...all.map(({ designC }) => designC)),
    restarting: all.some(({ restarting }) => restarting), authorized: all.some(({ authorized }) => authorized) };
}
/** Several zones or groups in one hour, as the plant and the common pipes see them: their heat and water add up, and the warmest and the longest decide. */
export function hourTogether(all: readonly ZoneOnPlantHour[]): ZoneOnPlantHour {
  const [first, ...more] = all;
  if (first === undefined) return AT_REST;
  if (more.length === 0) return first;
  const sum = (of: (one: ZoneOnPlantHour) => number) => all.reduce((total, one) => total + of(one), 0), most = (of: (one: ZoneOnPlantHour) => number) => Math.max(...all.map(of));
  const air = all.flatMap(one => one.air ?? []), cold = all.flatMap(one => one.cold ?? []), chilled = all.flatMap(one => one.chilled ?? []), flowM3PerHour = sum(({ circuit }) => circuit.flowM3PerHour), departureC = most(({ circuit }) => circuit.departureC);
  return {
    circuit: { askedWh: sum(({ circuit }) => circuit.askedWh), lossModulation: most(({ circuit }) => circuit.lossModulation), flowM3PerHour,
      nominalFlowM3PerHour: sum(({ circuit }) => circuit.nominalFlowM3PerHour), residualFlowM3PerHour: sum(({ circuit }) => circuit.residualFlowM3PerHour), departureC,
      // Eq. 906: the waters mix by their flows.
      returnC: flowM3PerHour === 0 ? most(({ circuit }) => circuit.returnC) : sum(({ circuit }) => circuit.flowM3PerHour * circuit.returnC) / flowM3PerHour },
    heatingWh: sum(({ heatingWh }) => heatingWh), networkMeanC: most(({ networkMeanC }) => networkMeanC), designMeanC: most(({ designMeanC }) => designMeanC),
    relaunch: all.some(({ relaunch }) => relaunch), heatingAuthorized: all.some(({ heatingAuthorized }) => heatingAuthorized),
    drawnWh: sum(({ drawnWh }) => drawnWh), hotWaterWh: sum(({ hotWaterWh }) => hotWaterWh), ...(air.length ? { air } : {}), ...(cold.length ? { cold } : {}), ...(chilled.length ? { chilled: coldTogether(chilled) } : {}),
    ...(all.some(({ atTank }) => atTank) ? { atTank: waterTogether(all.map(({ atTank, circuit }) => atTank ?? circuit)) } : {})
  };
}

/** What a zone or group asks of the plant in this hour. Its year waits for what the others ask. */
export interface PlantRequest {
  readonly asked: ZoneOnPlantHour;
  /** The temperature of its air at the end of this hour. The plant can no longer change it. */
  readonly airK: number;
}
/** How often all of them tell the others what they ask, in one hour. */
const TOLD = 2;
/**
 * What a zone or group asks of a common plant, beside what the others ask in the same hour (AMB-220, AMB-233). Its rooms, circuits and taps do not
 * depend on the others. With the circuits and the taps of all, each has its part of the common pipes (Eqs. 893 and 1739). With those parts, the
 * temperature of the water follows (Eqs. 980 and 1005). So after two exchanges nothing changes any more. `ask` calculates it, and gets what it gave before.
 */
export function* askTogether<Asked>(zone: ZoneOnPlant, carry: OthersCarry | undefined, ask: (beside: PlantBeside, before: Asked | undefined) => Asked, tell: (asked: Asked) => PlantRequest):
  Generator<PlantRequest, { readonly beside: PlantBeside; readonly asked: Asked }, unknown> {
  let beside: PlantBeside = { zone, other: AT_REST, carry: carry ?? NO_CARRY }, asked = ask(beside, undefined);
  for (let round = 0; round < TOLD; round++) {
    const { all, inBuilding } = (yield tell(asked)) as OthersOnPlantHour;
    beside = { ...beside, other: all, inBuilding };
    asked = ask(beside, asked);
  }
  return { beside, asked };
}

/** AMB-271: what the other groups ask of the generations of indoor units in this hour. What a group asks does not depend on them, so one exchange is enough. */
export function* askAirGenerations(air: readonly AirGenerationAsked[], airK: number): Generator<PlantRequest, readonly AirGenerationAsked[], unknown> {
  return ((yield { asked: { ...AT_REST, air }, airK }) as OthersOnPlantHour).all.air ?? [];
}

/** The idle shares of a zone on a plant (Eqs. 996 and 998, pp. 668 and 669). */
export const idleOf = ({ idle, areaShare }: ZoneOnPlant): IdleShares => idle ?? { heating: areaShare, hotWater: areaShare, cooling: areaShare };

/** Eqs. 893, 996 and 1739: the part of this zone in the heat that both ask for. If neither asks, its part of the floor area. */
export const demandShare = (ownWh: number, otherWh: number, areaShare: number): number => ownWh + otherWh > 0 ? ownWh / (ownWh + otherWh) : areaShare;

/** One hour of pipes that both zones share, for the mean home of one of them. */
export interface PipesOfTwoZonesHour extends SharedHeatingPipesHour {
  /** The part of the zone in the loss inside that warms its rooms, by the floor that the pipes serve (`Rat_surf` of Eqs. 891 and 2360), before the 60 % of Table 324. */
  readonly warmingWh: number;
  readonly meanWaterC: Celsius;
}

/** Eqs. 903 to 907 and 918: both circuits mix in the shared pipes. The water leaves as warm as the warmest needs. */
export function pipesOfTwoZonesHour(pipes: SharedHeatingPipes, own: ZoneCircuitHour, { zone, other }: PlantBeside, outdoorAirC: Celsius): PipesOfTwoZonesHour {
  const both = [own, other.circuit], sum = (key: 'flowM3PerHour' | 'nominalFlowM3PerHour' | 'residualFlowM3PerHour') => both.reduce((total, circuit) => total + circuit[key], 0);
  const needed = sum('flowM3PerHour');
  if (needed === 0) return { insideLossWh: 0, outsideLossWh: 0, pumpWh: 0, warmingWh: 0, meanWaterC: WATER_AT_REST_C };
  const departureC = Math.max(own.departureC, other.circuit.departureC), flow = Math.max(needed, sum('residualFlowM3PerHour'));
  const returnC = (both.reduce((total, circuit) => total + circuit.flowM3PerHour * circuit.returnC, 0) + (flow - needed) * departureC) / flow;
  const meanWaterC = (departureC + returnC) / 2 as Celsius; // AMB-419: above 100 °C too
  const whole = sharedHeatingPipesHour({ ...pipes, homes: 1 }, { lossModulation: Math.max(own.lossModulation, other.circuit.lossModulation),
    effectiveFlowM3PerHour: flow, nominalFlowM3PerHour: sum('nominalFlowM3PerHour'), meanWaterC, outdoorAirC })!;
  const served = idleOf(zone).heating, share = demandShare(own.askedWh, other.circuit.askedWh, served) / zone.homes;
  return { insideLossWh: whole.insideLossWh * share, outsideLossWh: whole.outsideLossWh * share, pumpWh: whole.pumpWh * share,
    warmingWh: whole.insideLossWh * served / zone.homes, meanWaterC };
}

/** The operands of the water temperature of the plant (Eqs. 980, 1005 and 1010), for one home of this zone and with the other zone. */
export function temperatureOperandsOfPlant<Control extends { readonly distributionMaximumC: Celsius; readonly generatorMaximumC: Celsius }>(own: { readonly control: Control; readonly relaunch: boolean;
  readonly freshRequest: WattHours; readonly priorCarry: WattHours; readonly networkMeanC: Celsius }, beside: PlantBeside | undefined) {
  if (beside === undefined) return own;
  const { zone: { homes, withUses }, other, carry } = beside, distributionMaximumC = celsius(Math.max(own.control.distributionMaximumC, other.designMeanC));
  // The circuits of another use may need warmer water than those of this one. Then the generator can make it (Eq. 983).
  return { control: { ...own.control, distributionMaximumC, ...(withUses && { generatorMaximumC: celsius(Math.max(own.control.generatorMaximumC, distributionMaximumC)) }) }, relaunch: own.relaunch || other.relaunch,
    freshRequest: wattHours(own.freshRequest * homes + other.heatingWh), priorCarry: wattHours(own.priorCarry * homes + carry.heatingWh),
    networkMeanC: Math.max(own.networkMeanC, other.networkMeanC) as Celsius };
}
