/**
 * AMB-218: the heating pipes between a shared plant and the homes of a building (Annexe III §8.9, Eqs. 902–908, and §8.10, Eqs. 921–928).
 * They carry what the circuits in the homes ask for, and lose heat while water flows in one of them.
 */
import { celsius, type Celsius } from '../../utils/units.js';

/** Table 100: the plant feeds the circuit directly. */
export interface NoSharedHeatingPipes { readonly kind: 'NO_PHYSICAL_BRANCH'; readonly heatedLengthM: 0; readonly unheatedLengthM: 0; readonly pumpPowerW: 0 }

/** The whole network, as it stands in the building. The calculation divides it by `homes`. */
export interface SharedHeatingPipes {
  readonly kind: 'SHARED_PIPES';
  /** The number of homes behind the pipes. */
  readonly homes: number;
  /** `L_vc` and `L_hvc` (Table 101, p. 604): metres of supply and return together, in the heated volume and outside it. */
  readonly heatedLengthM: number;
  readonly unheatedLengthM: number;
  /** `U_moyen,vc` and `U_moyen,hvc`: heat loss of a metre of insulated pipe, W/(m·K). */
  readonly heatedLinearUWattsPerMK: number;
  readonly unheatedLinearUWattsPerMK: number;
  /** `b_therm` of the space around the part outside the heated volume. 1 is outdoors. */
  readonly bufferThermalCoefficient: number;
  /** `id_circ` (Table 99, p. 591). */
  readonly pumpControl: 'NO_PUMP' | 'CONSTANT_SPEED' | 'VARIABLE_CONSTANT_PRESSURE' | 'VARIABLE_REDUCED_PRESSURE';
  readonly pumpPowerW: number;
}

/** One hour of the pipes, for the mean home. */
export interface SharedHeatingPipesHour { readonly insideLossWh: number; readonly outsideLossWh: number; readonly pumpWh: number }

/** The water of the circuit of the mean home in one hour. */
interface CircuitHour { readonly lossModulation: number; readonly effectiveFlowM3PerHour: number; readonly nominalFlowM3PerHour: number; readonly meanWaterC: Celsius; readonly outdoorAirC: Celsius }

const AROUND_C = 20; // Eq. 922
/** ✅ Table 99, p. 592 (θamb_ch), and Eq. 907: water for heating that does not flow. */
export const WATER_AT_REST_C = celsius(20);
/** Table 324: the rooms get back 60 % of the loss inside. */
export const RECOVERED_OF_SHARED_PIPES = 0.6;
const NUMBERS = ['heatedLengthM', 'unheatedLengthM', 'heatedLinearUWattsPerMK', 'unheatedLinearUWattsPerMK', 'bufferThermalCoefficient', 'pumpPowerW'] as const;
const KEYS: readonly string[] = ['kind', 'homes', 'pumpControl', ...NUMBERS];
const PUMPS: readonly unknown[] = ['NO_PUMP', 'CONSTANT_SPEED', 'VARIABLE_CONSTANT_PRESSURE', 'VARIABLE_REDUCED_PRESSURE'];

/** What is wrong with the declared pipes, with the field to look at. */
export function sharedHeatingPipesIssue(network: unknown): { readonly at: string; readonly message: string } | undefined {
  const pipes = (network ?? {}) as Record<string, unknown>, { homes, pumpControl } = pipes;
  if (pipes.kind === 'NO_PHYSICAL_BRANCH') {
    return pipes.heatedLengthM === 0 && pipes.unheatedLengthM === 0 && pipes.pumpPowerW === 0 ? undefined : { at: '', message: 'Without shared pipes every length and the pump are 0.' };
  }
  if (pipes.kind !== 'SHARED_PIPES') return { at: '.kind', message: 'Declare NO_PHYSICAL_BRANCH, or the shared pipes with kind SHARED_PIPES.' };
  const unknown = Object.keys(pipes).find(key => !KEYS.includes(key));
  if (unknown !== undefined) return { at: `.${unknown}`, message: 'Unknown field of the shared heating pipes.' };
  if (typeof homes !== 'number' || !Number.isInteger(homes) || homes < 1) return { at: '.homes', message: 'Give the number of homes behind the pipes, from 1 up.' };
  const wrong = NUMBERS.find(key => { const value = pipes[key]; return typeof value !== 'number' || !Number.isFinite(value) || value < 0; });
  if (wrong !== undefined) return { at: `.${wrong}`, message: 'Give a number from 0 up. The method has no default for shared heating pipes (Annexe III Table 101).' };
  if (pipes.bufferThermalCoefficient as number > 1) return { at: '.bufferThermalCoefficient', message: 'Give b of the space around the pipes, from 0 to 1.' };
  if (!PUMPS.includes(pumpControl)) return { at: '.pumpControl', message: 'Choose the control of the pump (Annexe III Table 99).' };
  return pumpControl === 'NO_PUMP' && pipes.pumpPowerW !== 0 ? { at: '.pumpPowerW', message: 'Without a pump its power is 0.' } : undefined;
}

export function requireSharedHeatingPipes(network: unknown): void {
  const issue = sharedHeatingPipesIssue(network);
  if (issue !== undefined) throw new Error(`Shared heating pipes${issue.at}: ${issue.message}`);
}

/** Eq. 908: electricity of the pump over what it uses at its power in a whole hour. */
function pumpModulation({ pumpControl }: SharedHeatingPipes, { lossModulation, effectiveFlowM3PerHour, nominalFlowM3PerHour }: CircuitHour): number {
  const flow = effectiveFlowM3PerHour / nominalFlowM3PerHour;
  switch (pumpControl) {
    case 'NO_PUMP': return 0;
    case 'CONSTANT_SPEED': return lossModulation;
    case 'VARIABLE_CONSTANT_PRESSURE': return lossModulation * flow ** (2 / 3);
    default: return lossModulation * (0.5 * flow + 0.5 * flow * flow) ** (2 / 3);
  }
}

/** One hour of the pipes behind the mean home. Nothing without shared pipes. */
export function sharedHeatingPipesHour(pipes: NoSharedHeatingPipes | SharedHeatingPipes, circuit: CircuitHour): SharedHeatingPipesHour | undefined {
  if (pipes.kind === 'NO_PHYSICAL_BRANCH') return undefined;
  const { homes, heatedLengthM, unheatedLengthM, heatedLinearUWattsPerMK, unheatedLinearUWattsPerMK, bufferThermalCoefficient: b, pumpPowerW } = pipes;
  const { lossModulation, meanWaterC, outdoorAirC } = circuit, outsideC = b * outdoorAirC + (1 - b) * AROUND_C; // Eq. 924
  return {
    insideLossWh: lossModulation * heatedLinearUWattsPerMK * heatedLengthM * Math.max(0, meanWaterC - AROUND_C) / homes, // Eq. 923
    outsideLossWh: lossModulation * unheatedLinearUWattsPerMK * unheatedLengthM * Math.max(0, meanWaterC - outsideC) / homes, // Eq. 925
    pumpWh: pumpModulation(pipes, circuit) * pumpPowerW / homes // Eq. 926. None of it warms the rooms (Eq. 927).
  };
}
