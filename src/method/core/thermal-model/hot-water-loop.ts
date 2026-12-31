/**
 * AMB-195: a hot water loop between the shared tanks or the shared boiler of a building and the pipes in its homes (Annexe III §9.8.3.2,
 * pp. 1078–1081). A pump keeps the water going round, so the loop loses heat in every hour and the tanks or the boiler make up for it.
 */
import { celsius, watts, wattHours, type Celsius, type Length } from '../../utils/units.js';
import { calculateDhDomesticHotWaterHour, type DhDomesticHotWaterHourInput, type DhDomesticHotWaterHourResult, type DhDomesticHotWaterInput, type DhRecoveredWaterHeat } from './dh-domestic-hot-water.js';
import type { TankSecondaryDeclaration, TankSecondaryHour } from './tank-place.js';
import { besideOnPipes, demandShare, type PlantBeside } from './zones-on-one-plant.js';

/** The whole loop, as it stands in the building. The calculation divides it by `homes`. */
export interface HotWaterLoop {
  readonly kind: 'LOOP';
  /** The number of homes of the building, also of those on another water heater. */
  readonly homes: number;
  /** `L_vc_prim_bcl-e` and `L_hvc_prim_bcl-e` (Table 280, p. 1075): metres out and back together, in the heated volume and outside it. */
  readonly heatedLength: Length;
  readonly outsideLength: Length;
  /** `U_prim-e`: heat loss of a metre of insulated pipe, W/(m·K). */
  readonly linearLossWPerMK: number;
  /** `b_therm` of the space around the part outside the heated volume. 1 is outdoors. */
  readonly bufferThermalCoefficient: number;
  /** `P_circ_prim-e`: the pump, which runs in every hour (Eq. 1748). */
  readonly pumpPowerW: number;
}
/** The pipes behind the tank of a heat pump water heater, which may hang on a loop. */
export type LoopedTankSecondaryDeclaration = Omit<TankSecondaryDeclaration, 'primaryNetwork'> & { readonly primaryNetwork: 'NONE' | HotWaterLoop };

/** One hour of the loop, for the mean home. The losses are also in `pipeLoss`. */
export interface HotWaterLoopHour { readonly insideLossWh: number; readonly outsideLossWh: number; readonly pumpWh: number }
/** What the loop loses in this hour, for the mean home. */
export const loopLossOf = ({ loop }: { readonly pipeLoss: number; readonly loop?: HotWaterLoopHour }): number => loop === undefined ? 0 : loop.insideLossWh + loop.outsideLossWh;
export type LoopedSecondaryHour = TankSecondaryHour & { readonly loop?: HotWaterLoopHour };

/** The parts of one home in a loop: of the heat asked behind it and of the floor area. */
interface LoopParts { readonly asked: number; readonly area: number }

/** How much cooler the water comes back from the loop (Eq. 1742). */
export const RETURN_DROP_K = 5;
const AROUND_C = 20; // Eq. 1745 and p. 1079
/** Colder water would lose nothing on a hot day, and the text is not clear about that (AMB-195). */
const LOWEST_DEPARTURE_C = 50;
/** Half of the 60 % that the rooms get back goes to the air and half to the surfaces (Table 324 and Eq. 2364). */
const EACH_RECOVERED = 0.3;

/** Our own hypothesis, for a comparison only: what comes back from the loop does not change the water that enters the tank. */
export type TankRefilledCold = 'OWN_HYPOTHESIS:TANK_REFILLED_COLD';

/**
 * Eq. 1951: the water that enters the tank, when what comes back from a loop mixes with the cold water that replaces the draws. No page gives
 * the flow of the loop. This one cools by 5 K when it loses the heat of the hour.
 */
export function waterEnteringTank({ drawnWh, lostWh, departureC, coldC }: { readonly drawnWh: number; readonly lostWh: number; readonly departureC: number; readonly coldC: Celsius }, hypothesis?: TankRefilledCold): Celsius {
  if (hypothesis !== undefined) return coldC;
  const cold = drawnWh / (departureC - coldC), round = lostWh / RETURN_DROP_K;
  return round > 0 ? celsius((cold * coldC + round * (departureC - RETURN_DROP_K)) / (cold + round)) : coldC;
}

const KEYS = ['kind', 'homes', 'heatedLength', 'outsideLength', 'linearLossWPerMK', 'bufferThermalCoefficient', 'pumpPowerW'] as const;

/** What is wrong with a declared loop, with the field to look at. */
export function hotWaterLoopIssue(network: unknown, departureC: unknown): { readonly at: string; readonly message: string } | undefined {
  if (network === 'NONE') return undefined;
  if (network === null || typeof network !== 'object' || (network as { kind?: unknown }).kind !== 'LOOP') {
    return { at: '', message: 'Declare NONE, or a loop with kind LOOP. A pipe that an electric wire keeps warm is not calculated.' };
  }
  const loop = network as Record<string, unknown>, unknown = Object.keys(loop).find(key => !KEYS.some(known => known === key));
  if (unknown !== undefined) return { at: `.${unknown}`, message: 'Unknown field of the hot water loop.' };
  const { homes } = loop;
  if (typeof homes !== 'number' || !Number.isInteger(homes) || homes < 1) return { at: '.homes', message: 'Give the number of homes of the building, from 1 up.' };
  const wrong = KEYS.slice(2).find(key => { const value = loop[key]; return typeof value !== 'number' || !Number.isFinite(value) || value < 0; });
  if (wrong !== undefined) return { at: `.${wrong}`, message: 'Give a number from 0 up. The method has no default for a loop (Annexe III Table 280, pp. 1075 and 1076).' };
  if (loop.bufferThermalCoefficient as number > 1) return { at: '.bufferThermalCoefficient', message: 'Give b of the space around the loop, from 0 to 1.' };
  return typeof departureC === 'number' && departureC >= LOWEST_DEPARTURE_C ? undefined
    : { at: '', message: `The water leaves for a loop at ${LOWEST_DEPARTURE_C} °C or more. The method takes 53 °C.` };
}

export function prepareHotWaterLoop(network: 'NONE' | HotWaterLoop, departureC: Celsius, hypothesis?: TankRefilledCold) {
  const issue = hotWaterLoopIssue(network, departureC);
  if (issue !== undefined) throw new Error(`Hot water loop${issue.at}: ${issue.message}`);
  if (network === 'NONE') return undefined;
  const { homes, heatedLength, outsideLength, linearLossWPerMK, bufferThermalCoefficient: b, pumpPowerW } = network;
  const meanC = departureC - RETURN_DROP_K / 2; // Eq. 1743
  const insideOfAll = linearLossWPerMK * heatedLength * (meanC - AROUND_C); // Eq. 1744
  const recovered: DhRecoveredWaterHeat = Object.freeze({ convective: watts(EACH_RECOVERED * insideOfAll / homes), radiative: watts(EACH_RECOVERED * insideOfAll / homes) });
  /** Adds the loop to the hour of the pipes in the homes. The mean home gives its part `asked` of the losses, and has its part `area` of the pump and of the heat in the rooms. */
  const addTo = <T extends TankSecondaryHour>(pipes: T, outdoorC: Celsius, { asked, area }: LoopParts = { asked: 1 / homes, area: 1 / homes }): T & { readonly loop: HotWaterLoopHour } => {
    const inside = insideOfAll * asked, outside = linearLossWPerMK * outsideLength * (meanC - (AROUND_C + b * (outdoorC - AROUND_C))) * asked, lost = inside + outside; // Eq. 1745
    const warming = EACH_RECOVERED * insideOfAll * area, add = (key: 'convective' | 'radiative') => watts(pipes.recoveredForNextHour[key] + warming);
    return { ...pipes, pipeLoss: wattHours(pipes.pipeLoss + lost), unrecoveredLoss: wattHours(pipes.unrecoveredLoss + lost - 2 * warming),
      recoveredForNextHour: { convective: add('convective'), radiative: add('radiative') }, loop: { insideLossWh: inside, outsideLossWh: outside, pumpWh: pumpPowerW * area } };
  };
  return Object.freeze({
    recovered, addTo,
    /** The same, beside the other zone on the plant (AMB-220). `drawnWh` is what a home asks at its pipes. */
    ofZone: <T extends TankSecondaryHour>(pipes: T, outdoorC: Celsius, drawnWh: number, beside: PlantBeside) => addTo(pipes, outdoorC, partsBeside(homes, drawnWh, beside)),
    /** The same, and the temperature of the water that enters the tank. */
    withLoop(pipes: TankSecondaryHour, drawnWh: number, coldC: Celsius, outdoorC: Celsius): { readonly secondary: LoopedSecondaryHour; readonly enteringC: Celsius } {
      const secondary = addTo(pipes, outdoorC), lost = secondary.loop.insideLossWh + secondary.loop.outsideLossWh;
      return { enteringC: waterEnteringTank({ drawnWh: drawnWh + pipes.pipeLoss, lostWh: lost, departureC, coldC }, hypothesis), secondary };
    }
  });
}

/** AMB-220, Eqs. 1737 to 1739 and 1750: the parts of a home in the loop of two zones, or of several buildings (AMB-256). Undefined if the loop is that of its own zone. */
function partsBeside(homes: number, drawnWh: number, beside: PlantBeside): LoopParts | undefined {
  const behind = besideOnPipes(homes, beside);
  if (behind === undefined) return undefined;
  const { zone, other } = behind;
  return { asked: demandShare(zone.homes * drawnWh, other.drawnWh, zone.areaShare) / zone.homes, area: zone.areaShare / zone.homes };
}

/** The pipes of hot water that is made at the moment of use, with a loop where a boiler serves several homes. */
export function prepareInstantaneousPipes(system: DhDomesticHotWaterInput):
  (hour: DhDomesticHotWaterHourInput, outdoorC: Celsius, drawnWh?: number, beside?: PlantBeside) => DhDomesticHotWaterHourResult & { readonly loop?: HotWaterLoopHour } {
  const { primaryNetwork } = system;
  if (primaryNetwork === 'NONE' || system.kind !== 'SINGLE_DWELLING_INSTANTANEOUS_SHARED_GAS') return hour => calculateDhDomesticHotWaterHour(system, hour);
  const loop = prepareHotWaterLoop(primaryNetwork, system.distributionTemperature)!, pipes = { ...system, primaryNetwork: 'NONE' as const };
  return (hour, outdoorC, drawnWh = 0, beside) => {
    const own = calculateDhDomesticHotWaterHour(pipes, hour);
    return beside === undefined ? loop.addTo(own, outdoorC) : loop.ofZone(own, outdoorC, drawnWh + own.pipeLoss, beside);
  };
}

/** The sum of the loops of several sorts of water heaters. */
export function loopsTogether(hours: readonly LoopedSecondaryHour[]): { readonly loop?: HotWaterLoopHour } {
  const loops = hours.flatMap(({ loop }) => loop === undefined ? [] : [loop]);
  const sum = (key: keyof HotWaterLoopHour) => loops.reduce((total, loop) => total + loop[key], 0);
  return loops.length ? { loop: { insideLossWh: sum('insideLossWh'), outsideLossWh: sum('outsideLossWh'), pumpWh: sum('pumpWh') } } : {};
}

interface LoopedSystem { readonly secondary?: { readonly primaryNetwork?: unknown }; readonly others?: readonly LoopedSystem[] }
const boilerLoop = (component: object): boolean => typeof (component as { hotWater?: { declaration?: { primaryNetwork?: unknown } } }).hotWater?.declaration?.primaryNetwork === 'object';
const loopsOf = (system: LoopedSystem | undefined): string[] => system === undefined ? [] : [system, ...Array.isArray(system.others) ? system.others : []]
  .flatMap((heater, i) => typeof heater?.secondary?.primaryNetwork === 'object' ? [(i === 0 ? '' : `.others[${i - 1}]`) + '.secondary.primaryNetwork'] : []);

/** Whether a component has a loop, and so a pump of its own. */
export const hasHotWaterLoop = (component: object): boolean => loopsOf((component as { system?: LoopedSystem }).system).length > 0 || boilerLoop(component);

/** What a report says about each loop. */
export const hotWaterLoopStatements = (components: readonly object[]) => components.flatMap((component, i) => loopsOf((component as { system?: LoopedSystem }).system).map(path => ({
  inputPath: `installation.components[${i}].system${path}`, source: 'AMB-195',
  description: 'The method does not give the flow of a hot water loop. It is taken as the flow that cools by 5 K when it loses the heat of the hour.' })));
