/**
 * A machine on outdoor air that heats water in winter and cools the same water in summer (Annexe III §8.23, Sys_Thermo_Rev 1). Its heating is that
 * of a heat pump that only heats. This adds the cooling mode, and the rule that it does one of the two in an hour.
 */
import { type Celsius, type WattHours, type Watts, wattHours } from '../../utils/units.js';
import { authorisations, modeOutputs, type StandbyOfCoolingMode, type ThermodynamicSeasonType } from './air-to-air-cooling.js';
import type { PreparedAirWaterHeatPump } from './air-water-heat-pump.js';
import {
  calculateThermodynamicHourCore, pivotCell, prepareContinuousControl, prepareCoolingIdlePower, prepareCoolingMatrix, prepareIdlePower, validateOperatingLimits,
  type CompressorControl, type ConventionalCoolingPerformance, type CoolingIdleRatioInput, type MeasuredPerformanceStatus,
} from './heating-thermodynamic-matrix.js';
import { timeLeftForRooms } from './one-machine-for-rooms-and-water.js';
import { calculateAllocatedAirWaterHeating } from './shared-air-water-heat-pump.js';
import { WATER_COOLING_MATRIX } from './water-cooling-matrix.js';

/** The measured part of the table (Tableau 195). The rest follows from the default ratios. */
export interface MeasuredWaterCooling {
  readonly kind: 'MEASURED_CELLS';
  readonly outdoorAirTemperaturesC: readonly Celsius[];
  readonly meanWaterTemperaturesC: readonly Celsius[];
  /** Rows are water, columns outdoor air. */
  readonly eer: readonly (readonly number[])[];
  readonly absorbedPowerW: readonly (readonly Watts[])[];
  readonly performanceStatus: readonly (readonly MeasuredPerformanceStatus[])[];
}
/** The cooling mode of a machine that also heats the water. */
export interface WaterCoolingMode {
  /** `Pngen_fr`, W, of one machine. */
  readonly nominalCoolingPowerW: Watts;
  /** With the electricity at the pivot: outdoor air of 35 °C and water of 9.5 °C on average. */
  readonly performance: ConventionalCoolingPerformance | MeasuredWaterCooling;
  /** AMB-318: the part of the cooling mode for the power at rest. It counts only with the rule STANDBY_OF_COOLING_MODE. */
  readonly idleRatio?: CoolingIdleRatioInput;
  readonly compressor: CompressorControl;
  /** `Lim_Theta`: outside these the machine does not cool. The water is that at which the machine works (AMB-059). */
  readonly limits: { readonly selector: 'NONE' } | { readonly selector: 'EITHER' | 'BOTH'; readonly maximumOutdoorAirC: Celsius; readonly minimumWaterC: Celsius };
}

const LABEL = 'Heat pump that also cools water';
export type PreparedReversibleWaterMachine = ReturnType<typeof prepareReversibleWaterMachine>;
/** `heating` is the machine as it heats, with its number and its power at rest. */
export function prepareReversibleWaterMachine(heating: PreparedAirWaterHeatPump, mode: WaterCoolingMode, standby?: StandbyOfCoolingMode) {
  if (heating.kind !== 'AIR_OUTDOOR_WATER_HEATING') throw new Error(`${LABEL}: only a machine on outdoor air is calculated.`);
  if (!(mode.nominalCoolingPowerW > 0 && Number.isFinite(mode.nominalCoolingPowerW))) throw new Error(`${LABEL}: nominalCoolingPowerW must be above 0.`);
  const table = prepareCoolingMatrix(WATER_COOLING_MATRIX, { performance: mode.performance }), { limits, compressor } = mode;
  validateOperatingLimits(LABEL, limits, limits.selector === 'NONE' ? [] : [['cooling.limits.maximumOutdoorAirC', limits.maximumOutdoorAirC], ['cooling.limits.minimumWaterC', limits.minimumWaterC]]);
  // AMB-318: checked in every calculation, and used only with the rule.
  const common = prepareIdlePower(LABEL, 'HEATING', heating.idleRatio, pivotCell(heating.matrixSpec, heating.absorbedPowerW));
  const own = prepareCoolingIdlePower(LABEL, mode.idleRatio, pivotCell(WATER_COOLING_MATRIX, table.absorbedPowerW), common), idle = standby === undefined ? common : own;
  return Object.freeze({ heating, table, compressor, identicalMachines: heating.identicalMachines, nominalCoolingPowerW: mode.nominalCoolingPowerW,
    limits: limits.selector === 'NONE' ? { selector: limits.selector, maximumUpstreamC: undefined, minimumDownstreamC: undefined }
      : { selector: limits.selector, maximumUpstreamC: limits.maximumOutdoorAirC, minimumDownstreamC: limits.minimumWaterC },
    control: { idlePowerPerMachine: idle.idlePowerPerMachine, ...prepareContinuousControl(LABEL, compressor, idle.ratio) } });
}

export interface ReversibleWaterRequest {
  readonly endHour: number;
  readonly seasonType: ThermodynamicSeasonType;
  readonly outdoorAirC: Celsius;
  /** With what was left over from earlier hours, Wh. */
  readonly heatingWh: WattHours;
  readonly heatingWaterC: Celsius;
  readonly coolingWh: WattHours;
  readonly coolingWaterC: Celsius;
  /** The part of the hour in which the machine made hot water at full load. Omit for a machine without hot water. */
  readonly hotWaterTime?: number;
}
/**
 * One hour, in which cold comes first: a machine that is asked for cold gives no heat (p. 667). The power at rest is common to both modes and counts
 * once: under cooling in the cooling season, and under heating in the heating season, also in a mixed season if no cold was given (AMB-163).
 * After hot water the rooms have the time that is left (Eqs. 1293, 1294, 1325 and 1326, AMB-300 to AMB-302).
 */
export function reversibleWaterHour(machine: PreparedReversibleWaterMachine, { endHour, seasonType, outdoorAirC, heatingWh, heatingWaterC, coolingWh, coolingWaterC, hotWaterTime }: ReversibleWaterRequest) {
  if (!(coolingWh >= 0 && Number.isFinite(coolingWh))) throw new Error(`${LABEL}: the cold that is asked must be 0 or more.`);
  const season = authorisations(seasonType), coolingCalled = season.cooling && coolingWh > 0, left = timeLeftForRooms(hotWaterTime);
  const cold = calculateThermodynamicHourCore({ mode: 'COOLING', spec: WATER_COOLING_MATRIX, usefulPerformance: machine.table.usefulEer, absorbedPowerW: machine.table.absorbedPowerW,
    control: machine.control, compressor: machine.compressor, limits: machine.limits, identicalMachines: machine.identicalMachines, requestedEnergyIncludingCarry: coolingWh,
    upstreamC: outdoorAirC, downstreamC: coolingWaterC, availableFraction: left.cooling, authorized: season.cooling, idleShare: seasonType === 'COOLING' ? left.heating : 0 });
  const cooling = modeOutputs('COOLING', cold, coolingWh, machine.identicalMachines, outdoorAirC, coolingWaterC, season.cooling);
  const { generatorId, generationId, groupId } = machine.heating;
  const heating = calculateAllocatedAirWaterHeating(machine.heating, { generatorId, generationId, groupId, service: 'HEATING', endHour, requestedEnergyIncludingCarry: heatingWh,
    outdoorAirC, operatingWaterC: heatingWaterC, availableFraction: coolingCalled ? 0 : left.heating, authorized: season.heating && cooling.suppliedEnergy === 0 });
  return Object.freeze({ endHour, seasonType, coolingCalled, heating, cooling, consumedEnergy: wattHours(heating.consumedEnergy + cooling.consumedEnergy) });
}

/** What a generation remembers of its cooling water between two hours. */
export interface CoolingWaterDemand {
  /** Cold of this hour, without what was left over. */
  readonly freshWh: number;
  readonly carryWh: number;
  readonly restarting: boolean;
  /** Whether water flows, and its mean temperature (Eq. 929). */
  readonly on: boolean;
  readonly networkC: number;
  /** The coldest mean temperature at the design point (Eq. 910). */
  readonly designC: number;
  /** `Gest_Froid_Gen` 1: the machine keeps this temperature. Undefined if it follows the pipes. */
  readonly constantC?: number | undefined;
  readonly previousC: number;
}
/** The temperature at which the machine cools the water (Eqs. 981 to 984 and 1011, pp. 665 and 672). */
export function coolingWaterTemperature({ freshWh, carryWh, restarting, networkC, designC, constantC, previousC }: CoolingWaterDemand): Celsius {
  if (constantC !== undefined) {
    if (constantC > designC) throw new Error(`${LABEL}: the constant temperature of ${constantC} °C is not cold enough for the pipes, which need ${designC} °C.`);
    return constantC as Celsius;
  }
  return (restarting ? designC : freshWh === 0 && carryWh > 0 ? previousC : networkC) as Celsius;
}
