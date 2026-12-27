/**
 * AMB-195: a hot water loop between the shared tanks of a building and the pipes in its homes (Annexe III §9.8.3.2, pp. 1078–1081).
 * A pump keeps the water going round, so the loop loses heat in every hour and the tanks make up for it.
 */
import { celsius, watts, wattHours, type Celsius, type Length } from '../../utils/units.js';
import type { DhRecoveredWaterHeat } from './dh-domestic-hot-water.js';
import type { TankSecondaryDeclaration, TankSecondaryHour } from './tank-place.js';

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
export type LoopedSecondaryHour = TankSecondaryHour & { readonly loop?: HotWaterLoopHour };

const RETURN_DROP_K = 5; // Eq. 1742
const AROUND_C = 20; // Eq. 1745 and p. 1079
/** Colder water would lose nothing on a hot day, and the text is not clear about that (AMB-195). */
const LOWEST_DEPARTURE_C = 50;
/** Half of the 60 % that the rooms get back goes to the air and half to the surfaces (Table 324 and Eq. 2364). */
const EACH_RECOVERED = 0.3;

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

export function prepareHotWaterLoop(network: 'NONE' | HotWaterLoop, departureC: Celsius) {
  const issue = hotWaterLoopIssue(network, departureC);
  if (issue !== undefined) throw new Error(`Hot water loop${issue.at}: ${issue.message}`);
  if (network === 'NONE') return undefined;
  const { homes, heatedLength, outsideLength, linearLossWPerMK, bufferThermalCoefficient: b, pumpPowerW } = network;
  const meanC = departureC - RETURN_DROP_K / 2; // Eq. 1743
  const inside = linearLossWPerMK * heatedLength * (meanC - AROUND_C) / homes; // Eq. 1744
  const recovered: DhRecoveredWaterHeat = Object.freeze({ convective: watts(EACH_RECOVERED * inside), radiative: watts(EACH_RECOVERED * inside) });
  return Object.freeze({
    recovered,
    /** Adds the loop to the hour of the pipes in the homes, and gives the temperature of the water that enters the tank. */
    withLoop(pipes: TankSecondaryHour, drawnWh: number, coldC: Celsius, outdoorC: Celsius): { readonly secondary: LoopedSecondaryHour; readonly enteringC: Celsius } {
      const outside = linearLossWPerMK * outsideLength * (meanC - (AROUND_C + b * (outdoorC - AROUND_C))) / homes, lost = inside + outside;
      const add = (key: 'convective' | 'radiative') => watts(pipes.recoveredForNextHour[key] + recovered[key]);
      // Eq. 1951. No page gives the flow of the loop. This one cools by 5 K when it loses the heat of the hour.
      const cold = (drawnWh + pipes.pipeLoss) / (departureC - coldC), round = lost / RETURN_DROP_K;
      return {
        enteringC: round > 0 ? celsius((cold * coldC + round * (departureC - RETURN_DROP_K)) / (cold + round)) : coldC,
        secondary: { ...pipes, pipeLoss: wattHours(pipes.pipeLoss + lost), unrecoveredLoss: wattHours(pipes.unrecoveredLoss + lost - 2 * EACH_RECOVERED * inside),
          recoveredForNextHour: { convective: add('convective'), radiative: add('radiative') }, loop: { insideLossWh: inside, outsideLossWh: outside, pumpWh: pumpPowerW / homes } }
      };
    }
  });
}

/** The sum of the loops of several sorts of water heaters. */
export function loopsTogether(hours: readonly LoopedSecondaryHour[]): { readonly loop?: HotWaterLoopHour } {
  const loops = hours.flatMap(({ loop }) => loop === undefined ? [] : [loop]);
  const sum = (key: keyof HotWaterLoopHour) => loops.reduce((total, loop) => total + loop[key], 0);
  return loops.length ? { loop: { insideLossWh: sum('insideLossWh'), outsideLossWh: sum('outsideLossWh'), pumpWh: sum('pumpWh') } } : {};
}

interface LoopedSystem { readonly secondary?: { readonly primaryNetwork?: unknown }; readonly others?: readonly LoopedSystem[] }
const loopsOf = (system: LoopedSystem | undefined): string[] => system === undefined ? [] : [system, ...Array.isArray(system.others) ? system.others : []]
  .flatMap((heater, i) => typeof heater?.secondary?.primaryNetwork === 'object' ? [(i === 0 ? '' : `.others[${i - 1}]`) + '.secondary.primaryNetwork'] : []);

/** Whether a component has a loop, and so a pump of its own. */
export const hasHotWaterLoop = (component: object): boolean => loopsOf((component as { system?: LoopedSystem }).system).length > 0;

/** What a report says about each loop. */
export const hotWaterLoopStatements = (components: readonly object[]) => components.flatMap((component, i) => loopsOf((component as { system?: LoopedSystem }).system).map(path => ({
  inputPath: `installation.components[${i}].system${path}`, source: 'AMB-195',
  description: 'The method does not give the flow of a hot water loop. It is taken as the flow that cools by 5 K when it loses the heat of the hour.' })));
