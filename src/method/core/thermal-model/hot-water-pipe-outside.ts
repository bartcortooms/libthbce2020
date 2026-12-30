/**
 * AMB-117 and AMB-266. The pipe between a hot water tank and the taps that runs outside the heated volume (Annexe III §9.7.3, Table 278, p. 1068,
 * and Eqs. 1730, 1731, 1733 and 1734, pp. 1071 and 1073).
 */
import { wattHours, type Celsius, type Length } from '../../utils/units.js';
import type { DhDomesticHotWaterHourResult, DhStorageSecondaryDistributionDeclaration } from './dh-domestic-hot-water.js';
import type { TankSecondaryHour } from './tank-place.js';

/** `Lhvc_2nd-e` in metres, and `b_therm` of the space that the pipe runs through: 1 outdoors, 0 as warm as the rooms. */
export interface HotWaterPipeOutside { readonly length: Length; readonly bufferThermalCoefficient: number }

/** Annexe III Table 279 (p. 1072): cold plugs in an hour with a draw, in a house or a flat. Offices have 2. */
const COLD_PLUGS = 3;
const WATER_WH_PER_LITRE_K = 1.163;

/** What is wrong with such a pipe, with the field to look at. */
export function pipeOutsideIssue(pipe: unknown): { readonly at: string; readonly message: string } | undefined {
  if (pipe === 'NONE') return undefined;
  if (pipe === null || typeof pipe !== 'object' || Array.isArray(pipe)) return { at: '', message: 'Declare NONE, or the length of the pipe outside the heated volume with b of the space around it.' };
  const { length, bufferThermalCoefficient: b } = pipe as Record<string, unknown>, unknown = Object.keys(pipe).find(key => !['length', 'bufferThermalCoefficient'].includes(key));
  if (unknown !== undefined) return { at: `.${unknown}`, message: 'Unknown field for the pipe outside the heated volume.' };
  if (typeof length !== 'number' || !Number.isFinite(length) || length < 0) return { at: '.length', message: 'Give the length in metres, from 0 up. The method has no default for it (Annexe III Table 278, p. 1068).' };
  return typeof b === 'number' && b >= 0 && b <= 1 ? undefined : { at: '.bufferThermalCoefficient', message: 'Give b of the space around the pipe, from 0 to 1. 1 is outdoors.' };
}

/** Add the loss of that pipe to the hour of the pipes in the rooms (Eq. 1734). None of it warms the rooms. */
export function withPipeOutside(hour: DhDomesticHotWaterHourResult, pipes: Pick<DhStorageSecondaryDistributionDeclaration, 'pipeInternalDiameter' | 'distributionTemperature' | 'identicalNetworks'>,
  length: Length, aroundC: Celsius | number, coldPlugs = COLD_PLUGS): TankSecondaryHour {
  const litres = length * Math.PI * pipes.pipeInternalDiameter ** 2 / 4 * 1000;
  const loss = WATER_WH_PER_LITRE_K * litres * Math.max(0, pipes.distributionTemperature - aroundC) * coldPlugs * hour.successiveDrawFactor * pipes.identicalNetworks;
  if (!Number.isFinite(loss)) throw new Error('The loss of the hot water pipe outside the heated volume must be finite.');
  return { ...hour, pipeLoss: wattHours(hour.pipeLoss + loss), unrecoveredLoss: wattHours(hour.unrecoveredLoss + loss), outsidePipeLoss: wattHours(loss) };
}
