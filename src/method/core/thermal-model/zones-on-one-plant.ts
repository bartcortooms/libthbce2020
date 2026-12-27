/**
 * AMB-220: two zones of flats on one plant. Each zone is calculated by itself, hour by hour, with what the other asks of the plant in the
 * same hour. The plant works for both. What it uses is shared by the heat asked (Annexe III Eqs. 893, 996 to 1004 and 1739), and what it
 * loses in the heated volume warms both by floor area (Eqs. 988 and 2360 to 2362).
 */
import { celsius, wattHours, type Celsius, type WattHours } from '../../utils/units.js';
import { sharedHeatingPipesHour, type SharedHeatingPipes, type SharedHeatingPipesHour } from './shared-heating-pipes.js';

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
}
/** A year of one zone beside the other. */
export interface ZoneOnPlant {
  readonly homes: number;
  /** The homes of both zones. */
  readonly homesTogether: number;
  /** The floor area of this zone over that of both. */
  readonly areaShare: number;
  /** The other zone, hour by hour. Empty before its first year is known. */
  readonly other: readonly ZoneOnPlantHour[];
  /** Receives this zone, hour by hour. */
  readonly own: ZoneOnPlantHour[];
}
/** What the other zone still has to get from earlier hours: its part of what the plant could not give. */
export interface OthersCarry { readonly heatingWh: number; readonly hotWaterWh: number }
/** One hour of a zone beside the other. */
export interface PlantBeside { readonly zone: ZoneOnPlant; readonly other: ZoneOnPlantHour; readonly carry: OthersCarry }

export const NO_CARRY: OthersCarry = Object.freeze({ heatingWh: 0, hotWaterWh: 0 });
/** A zone that asks for nothing. Its water is colder than any other, so the highest temperature is never its own. */
const AT_REST: ZoneOnPlantHour = Object.freeze({
  circuit: Object.freeze({ askedWh: 0, lossModulation: 0, flowM3PerHour: 0, nominalFlowM3PerHour: 0, residualFlowM3PerHour: 0, departureC: -50, returnC: -50 }),
  heatingWh: 0, networkMeanC: -50, designMeanC: -50, relaunch: false, heatingAuthorized: false, drawnWh: 0, hotWaterWh: 0
});

/** Several zones or groups in one hour, as the plant and the common pipes see them: their heat and water add up, and the warmest and the longest decide. */
function hourTogether(all: readonly ZoneOnPlantHour[]): ZoneOnPlantHour {
  const [first, ...more] = all;
  if (first === undefined) return AT_REST;
  if (more.length === 0) return first;
  const sum = (of: (one: ZoneOnPlantHour) => number) => all.reduce((total, one) => total + of(one), 0), most = (of: (one: ZoneOnPlantHour) => number) => Math.max(...all.map(of));
  const flowM3PerHour = sum(({ circuit }) => circuit.flowM3PerHour), departureC = most(({ circuit }) => circuit.departureC);
  return {
    circuit: { askedWh: sum(({ circuit }) => circuit.askedWh), lossModulation: most(({ circuit }) => circuit.lossModulation), flowM3PerHour,
      nominalFlowM3PerHour: sum(({ circuit }) => circuit.nominalFlowM3PerHour), residualFlowM3PerHour: sum(({ circuit }) => circuit.residualFlowM3PerHour), departureC,
      // Eq. 906: the waters mix by their flows.
      returnC: flowM3PerHour === 0 ? most(({ circuit }) => circuit.returnC) : sum(({ circuit }) => circuit.flowM3PerHour * circuit.returnC) / flowM3PerHour },
    heatingWh: sum(({ heatingWh }) => heatingWh), networkMeanC: most(({ networkMeanC }) => networkMeanC), designMeanC: most(({ designMeanC }) => designMeanC),
    relaunch: all.some(({ relaunch }) => relaunch), heatingAuthorized: all.some(({ heatingAuthorized }) => heatingAuthorized),
    drawnWh: sum(({ drawnWh }) => drawnWh), hotWaterWh: sum(({ hotWaterWh }) => hotWaterWh)
  };
}
/** The years of all others on the plant as one, or nothing while they are not known (AMB-233). */
export function togetherOnPlant(years: readonly (readonly ZoneOnPlantHour[])[]): readonly ZoneOnPlantHour[] {
  return years.length === 1 ? years[0]! : (years[0] ?? []).map((_, i) => hourTogether(years.map(year => year[i]!)));
}

export const besideInHour = (zone: ZoneOnPlant | undefined, endHour: number, carry: OthersCarry = NO_CARRY): PlantBeside | undefined =>
  zone && { zone, other: zone.other[endHour - 1] ?? AT_REST, carry };

/** Eqs. 893, 996 and 1739: the part of this zone in the heat that both ask for. If neither asks, its part of the floor area. */
export const demandShare = (ownWh: number, otherWh: number, areaShare: number): number => ownWh + otherWh > 0 ? ownWh / (ownWh + otherWh) : areaShare;

/** One hour of pipes that both zones share, for the mean home of one of them. */
export interface PipesOfTwoZonesHour extends SharedHeatingPipesHour {
  /** The part of the zone in the loss inside that warms its rooms (Eq. 2360), before the 60 % of Table 324. */
  readonly warmingWh: number;
  readonly meanWaterC: Celsius;
}

/** Eqs. 903 to 907 and 918: both circuits mix in the shared pipes. The water leaves as warm as the warmest needs. */
export function pipesOfTwoZonesHour(pipes: SharedHeatingPipes, own: ZoneCircuitHour, { zone, other }: PlantBeside, outdoorAirC: Celsius): PipesOfTwoZonesHour {
  const both = [own, other.circuit], sum = (key: 'flowM3PerHour' | 'nominalFlowM3PerHour' | 'residualFlowM3PerHour') => both.reduce((total, circuit) => total + circuit[key], 0);
  const needed = sum('flowM3PerHour');
  if (needed === 0) return { insideLossWh: 0, outsideLossWh: 0, pumpWh: 0, warmingWh: 0, meanWaterC: celsius(own.departureC) };
  const departureC = Math.max(own.departureC, other.circuit.departureC), flow = Math.max(needed, sum('residualFlowM3PerHour'));
  const returnC = (both.reduce((total, circuit) => total + circuit.flowM3PerHour * circuit.returnC, 0) + (flow - needed) * departureC) / flow;
  const meanWaterC = celsius((departureC + returnC) / 2);
  const whole = sharedHeatingPipesHour({ ...pipes, homes: 1 }, { lossModulation: Math.max(own.lossModulation, other.circuit.lossModulation),
    effectiveFlowM3PerHour: flow, nominalFlowM3PerHour: sum('nominalFlowM3PerHour'), meanWaterC, outdoorAirC })!;
  const share = demandShare(own.askedWh, other.circuit.askedWh, zone.areaShare) / zone.homes;
  return { insideLossWh: whole.insideLossWh * share, outsideLossWh: whole.outsideLossWh * share, pumpWh: whole.pumpWh * share,
    warmingWh: whole.insideLossWh * zone.areaShare / zone.homes, meanWaterC };
}

/** The operands of the water temperature of the plant (Eqs. 980, 1005 and 1010), for one home of this zone and with the other zone. */
export function temperatureOperandsOfPlant<Control extends { readonly distributionMaximumC: Celsius }>(own: { readonly control: Control; readonly relaunch: boolean;
  readonly freshRequest: WattHours; readonly priorCarry: WattHours; readonly networkMeanC: Celsius }, beside: PlantBeside | undefined) {
  if (beside === undefined) return own;
  const { zone: { homes }, other, carry } = beside;
  return { control: { ...own.control, distributionMaximumC: celsius(Math.max(own.control.distributionMaximumC, other.designMeanC)) }, relaunch: own.relaunch || other.relaunch,
    freshRequest: wattHours(own.freshRequest * homes + other.heatingWh), priorCarry: wattHours(own.priorCarry * homes + carry.heatingWh),
    networkMeanC: celsius(Math.max(own.networkMeanC, other.networkMeanC)) };
}
