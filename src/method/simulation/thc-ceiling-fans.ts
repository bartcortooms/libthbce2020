/** AMB-049: ceiling fans in the calculation of energy use, Th-C (Annexe III §8.32). The rules of the fans are those of Th-D. */
import type { Building } from '../core/building/types.js';
import { scenarioTime } from '../core/calendar/conventional-calendar.js';
import { prepareDhCeilingFan, type DhCeilingFanGeometry, type DhCeilingFanHourInput, type DhCeilingFanHourResult,
  type DhCeilingFanState } from '../core/thermal-model/dh-ceiling-fan.js';
import { isDhCeilingFanEnsemble, prepareDhCeilingFanEnsemble, type DhCeilingFanEnsembleState,
  type DhCeilingFanInstallation } from '../core/thermal-model/dh-ceiling-fan-ensemble.js';
import type { DhDailyThermalState } from '../core/thermal-model/dh-group-thermal-step.js';
import { RCNetwork3Node } from '../core/thermal-model/rc-network.js';
import { RESIDENTIAL_SETPOINTS } from '../utils/residential-setpoints.js';
import { celsius, celsiusToKelvin, kelvinToCelsius, wattHours, watts, type Kelvin, type ThermalCapacityPerArea,
  type WattHours, type Watts } from '../utils/units.js';
import { ceilingFanEligibleInMode } from './dh-cooling-context.js';
import { residentialThCScenario } from './thc-hourly-controls.js';

type FanHistory = DhCeilingFanState | DhCeilingFanEnsembleState;
export interface ThCCeilingFanState {
  readonly history: FanHistory;
  /** Table 324: all electricity of this hour warms the air of the group in the next one. */
  readonly recoveredHeat: Watts;
}
type FanTypeHour = Pick<DhCeilingFanHourResult, 'state' | 'flow' | 'electricity' | 'recoveredForNextHour'>;
export interface ThCCeilingFanHour {
  readonly history: FanHistory;
  readonly types: readonly FanTypeHour[];
  readonly electricity: WattHours;
  readonly recoveredForNextHour: Watts;
}
type FanOperands = Omit<DhCeilingFanHourInput, 'previousState'>;

/** One fan type, or several with their own rooms: the same hour for both. */
function prepareFans(installation: DhCeilingFanInstallation, geometry: DhCeilingFanGeometry) {
  if (isDhCeilingFanEnsemble(installation)) {
    const fans = prepareDhCeilingFanEnsemble(installation, geometry);
    return { initial: fans.initialState as FanHistory, evaluate: (operands: FanOperands, previous: FanHistory): ThCCeilingFanHour => {
      if (!('ensembleId' in previous)) throw new Error('Th-C ceiling fans require the history of their own ensemble.');
      const { state, types, electricity, recoveredForNextHour } = fans.evaluate({ ...operands, previousState: previous });
      return { history: state, types, electricity, recoveredForNextHour };
    } };
  }
  const fan = prepareDhCeilingFan(installation, geometry);
  return { initial: fan.initialState as FanHistory, evaluate: (operands: FanOperands, previous: FanHistory): ThCCeilingFanHour => {
    if ('ensembleId' in previous) throw new Error('Th-C ceiling fan requires the history of its own type.');
    const found = fan.evaluate({ ...operands, previousState: previous });
    return { history: found.state, types: [found], electricity: found.electricity, recoveredForNextHour: found.recoveredForNextHour };
  } };
}

/** What the hour before leaves. */
interface PreviousHour {
  readonly endHour: number;
  readonly thermal: DhDailyThermalState;
  readonly operativeTemperature: Kelvin;
  readonly ceilingFans?: ThCCeilingFanState;
}
interface ThCFanStep {
  /** Undefined without fans, and in a cooled group, whose fans stay off (AMB-056). */
  readonly hour: ThCCeilingFanHour | undefined;
  readonly electricity: WattHours;
  /** The heat of the hour before. */
  readonly injectedHeat: Watts;
  readonly successor: { readonly ceilingFans?: ThCCeilingFanState };
}
const NO_FANS: ThCFanStep = Object.freeze({ hour: undefined, electricity: wattHours(0), injectedHeat: watts(0), successor: Object.freeze({}) });

/**
 * The fans of the one group of a home. They start, speed up and stop from the operative temperature of the hour before (§8.32.3.3.3), while
 * the group is in the cooling season that it would have with cooling. `start` is the checkpoint from which the year goes on.
 */
export function prepareThCCeilingFans(input: { readonly building: Building; readonly ceilingFan?: DhCeilingFanInstallation },
  capacityPerArea: ThermalCapacityPerArea, start: Pick<PreviousHour, 'endHour' | 'ceilingFans'>) {
  const zone = input.building.zones[0], group = zone.groups[0], installation = input.ceilingFan;
  const fans = installation === undefined || !ceilingFanEligibleInMode('Th-C', zone.isCooled) ? undefined
    : prepareFans(installation, { groupId: group.id, area: group.area, volume: group.volume, airConditioned: false });
  if ((start.ceilingFans !== undefined) !== (fans !== undefined && start.endHour > 0)) {
    throw new Error('A Th-C checkpoint after the start of the year carries the state of the ceiling fans exactly when they can run.');
  }
  const network = new RCNetwork3Node(group.area, capacityPerArea);
  const setpoint = celsiusToKelvin(RESIDENTIAL_SETPOINTS.cooling.comfort);
  return { advance(endHour: number, inSeason: boolean, previous: PreviousHour): ThCFanStep {
    if (fans === undefined) return NO_FANS;
    const { air, resolution } = previous.thermal, before = previous.ceilingFans ?? { history: fans.initial, recoveredHeat: watts(0) };
    const hour = fans.evaluate({ groupId: group.id, endHour, inSeason, zoneOccupied: residentialThCScenario(endHour - 1).occupied,
      legalHour: scenarioTime(endHour - 1).hourOfDay, occupiedCoolingSetpoint: setpoint,
      // Eq. 2546 raises the limit in Th-D only, so the temperatures of §8.32.3.2.4 keep to the setpoint here.
      rawComfortLimit: setpoint,
      previousEndpoint: { groupId: group.id, endHour: previous.endHour, operativeTemperature: previous.operativeTemperature, airTemperature: air,
        radiantTemperature: celsiusToKelvin(celsius(network.calculateMeanRadiantTemperature(kelvinToCelsius(resolution), kelvinToCelsius(air)))) },
    }, before.history);
    return { hour, electricity: hour.electricity, injectedHeat: before.recoveredHeat,
      successor: { ceilingFans: { history: hour.history, recoveredHeat: hour.recoveredForNextHour } } };
  } };
}

type ThCFanOperation = 'COOLING_SEASON_TH_C' | 'EXCLUDED_COOLED_TH_C';
interface FanFlows { readonly operation: ThCFanOperation; readonly motorElectricity: WattHours; readonly recoveredHeat: WattHours; readonly flowM3PerHour: number }
/** The fans in the ledger of an hour. `recoveredHeat` is what this hour gives to the next. */
export interface ThCCeilingFanLedger extends FanFlows {
  /** Only for an ensemble. */
  readonly types?: readonly (FanFlows & { readonly fanTypeId: string })[];
}
const flowsOf = (hour: Omit<FanTypeHour, 'state'> | undefined): FanFlows => hour === undefined
  ? { operation: 'EXCLUDED_COOLED_TH_C', motorElectricity: wattHours(0), recoveredHeat: wattHours(0), flowM3PerHour: 0 }
  : { operation: 'COOLING_SEASON_TH_C', motorElectricity: hour.electricity, recoveredHeat: wattHours(hour.recoveredForNextHour), flowM3PerHour: hour.flow };

/** The line of the installed fans in an hour. Without an hour they belong to a cooled group. */
export function ceilingFanLedger(installation: DhCeilingFanInstallation | undefined, hour: ThCCeilingFanHour | undefined): { readonly ceilingFan?: ThCCeilingFanLedger } {
  if (installation === undefined) return {};
  const types = isDhCeilingFanEnsemble(installation)
    ? installation.types.map(({ fanTypeId }, index) => ({ fanTypeId, ...flowsOf(hour?.types[index]) })) : undefined;
  const flow = hour?.types.reduce((sum, type) => sum + type.flow, 0) ?? 0;
  return { ceilingFan: { ...flowsOf(hour === undefined ? undefined : { ...hour, flow: flow as FanTypeHour['flow'] }), ...(types === undefined ? {} : { types }) } };
}

/** What the result of the year says of the installed fans. */
export function executedCeilingFan(installation: DhCeilingFanInstallation | undefined, isCooled: boolean,
  year: { readonly motorElectricity: WattHours; readonly recoveredHeat: WattHours } | undefined) {
  if (installation === undefined || year === undefined) return {};
  return { executedCeilingFan: {
    installation: globalThis.structuredClone(installation),
    operation: (isCooled ? 'EXCLUDED_COOLED_TH_C' : 'COOLING_SEASON_TH_C') as ThCFanOperation,
    source: isCooled ? 'AMB-056: actual cooled Th-C excludes operating fan under §8.32.3.1; installed declaration retained' as const
      : 'AMB-049: Annexe III §8.32.3.1, in the season of §4.6.3.2 as if the group were cooled' as const,
    motorElectricity: year.motorElectricity, recoveredHeat: year.recoveredHeat } };
}
