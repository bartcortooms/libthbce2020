/**
 * Ceiling fans in a building without homes: in the summer comfort the whole adaptive comfort period, and in the use of energy the cooling
 * season that the group would have with cooling.
 *
 * @source ✅ Annexe III to the arrêté du 4 août 2021, §8.32, Eqs. 1646 to 1666 and Tableaux 257 and 258, pp. 989 to 1002. Readings: AMB-659, and those of homes, AMB-049, 050, 056, 106, 400 and 444.
 */
import type { Zone } from '../core/building/types.js';
import { scenarioTime } from '../core/calendar/conventional-calendar.js';
import type { UseWithSummer } from '../core/internal-gains/use-scenarios.js';
import type { DhFanControl, DhFanProductStatus } from '../core/thermal-model/dh-ceiling-fan.js';
import { prepareDhCeilingFanEnsemble, type DhCeilingFanEnsemble } from '../core/thermal-model/dh-ceiling-fan-ensemble.js';
import { RCNetwork3Node } from '../core/thermal-model/rc-network.js';
import { celsius, celsiusToKelvin, kelvinToCelsius, type Kelvin, type ThermalCapacityPerArea } from '../utils/units.js';

/** One type of fan, fixed to the ceiling. AMB-659. */
export interface OfficeCeilingFan {
  readonly id: string;
  /** By day from 7 to 23 h, or by night, where Tableau 257 has people at night. Omit it for the day. */
  readonly period?: 'DAY' | 'NIGHT';
  readonly count: number;
  /** The floor area of all closed rooms in which these fans hang. A room has one type of fan only (p. 989). */
  readonly roomsAreaM2: number;
  /** Below 3 m (p. 989). */
  readonly ceilingHeightM: number;
  /** Of one fan at full speed. */
  readonly maxFlowM3PerHour: number;
  readonly maxPowerW: number;
  /** What proves the flow and the power. A justified or declared value counts with a margin (p. 993). */
  readonly flowStatus: DhFanProductStatus;
  readonly powerStatus: DhFanProductStatus;
  /** Who sets the speed (p. 997): people, a thermostat, or a control with a temperature of its own. */
  readonly control: DhFanControl['control'];
  /** For a thermostat and an automatic control, in K: how far below its start the fan stops, how far above it runs at full speed, and how far the start lies above the cooling setpoint, or above `startsAtC`. The last may be left out for an automatic control (p. 998). */
  readonly differences?: { readonly stopDropK: number; readonly fullSpeedRiseK: number; readonly startRiseK?: number };
  /** For an automatic control, in °C. */
  readonly startsAtC?: number;
}

function controlOf({ id, control, differences, startsAtC }: OfficeCeilingFan): DhFanControl {
  const thresholds = differences && { stopDrop: differences.stopDropK, maximumRise: differences.fullSpeedRiseK, ...(differences.startRiseK === undefined ? {} : { startRise: differences.startRiseK }) };
  if (control === 'FULLY_AUTOMATIC' && startsAtC === undefined) throw new Error(`The automatic control of the fans '${id}' needs startsAtC, the temperature at which they start (Annexe III, p. 998).`);
  return { control, ...(thresholds && { thresholds }), ...(startsAtC === undefined ? {} : { absoluteTrigger: celsiusToKelvin(celsius(startsAtC)) }) } as unknown as DhFanControl;
}

/** The fans as the method describes them, with their rooms as one. */
function ensembleOf(fans: readonly OfficeCeilingFan[], groupId: string, usage: UseWithSummer): DhCeilingFanEnsemble {
  const source = 'officeEquipment.ceilingFans', declaration = { source, roomSource: source, basis: 'ACTUAL_DECLARATION' };
  return { kind: 'RESIDENTIAL_DAY_NIGHT_FAN_ENSEMBLE', ensembleId: 'fans', groupId, usage, ownership: { kind: 'DISJOINT_ENCLOSED_ROOMS_DISTINCT_TYPES', source }, types: fans.map(({ period = 'DAY', ...fan }) => ({
    kind: 'RESIDENTIAL_CEILING_FAN', fanTypeId: fan.id, groupId, usage, mounting: 'CEILING_FIXED', period, count: fan.count, ...controlOf(fan), declaration,
    servedRooms: [{ activity: period, id: fan.id, groupId, area: fan.roomsAreaM2, ceilingHeight: fan.ceilingHeightM }],
    maxFlow: fan.maxFlowM3PerHour, maxPower: fan.maxPowerW, flowStatus: fan.flowStatus, powerStatus: fan.powerStatus })) } as unknown as DhCeilingFanEnsemble;
}

/** An hour of the group before its heat balance, with what the hour before left. */
export interface OfficeFanHour {
  readonly endHour: number;
  /** The adaptive comfort period in the DH, and the cooling season in the use of energy (p. 993). */
  readonly inSeason: boolean;
  readonly occupied: boolean;
  readonly coolingSetpoint: Kelvin;
  /** The comfort limit of the hour. In the use of energy it is the setpoint: Eq. 2546 raises it in Th-D only. */
  readonly comfortLimit: Kelvin;
  readonly operative: Kelvin;
  readonly rooms: { readonly air: Kelvin; readonly resolution: Kelvin };
}

/** The fans of one group through the year: `advance` takes the hours in order. `capacityPerArea` is that of the mass that stores heat over a day. */
export function prepareOfficeCeilingFans(declared: readonly OfficeCeilingFan[], group: Pick<Zone['groups'][number], 'id' | 'area' | 'volume'>, usage: UseWithSummer, capacityPerArea: ThermalCapacityPerArea) {
  const fans = prepareDhCeilingFanEnsemble(ensembleOf(declared, group.id, usage), { groupId: group.id, area: group.area, volume: group.volume, airConditioned: false });
  const network = new RCNetwork3Node(group.area, capacityPerArea);
  let previousState = fans.initialState, heatNextHourW = 0;
  return { advance({ endHour, inSeason, occupied, coolingSetpoint, comfortLimit, operative, rooms: { air, resolution } }: OfficeFanHour) {
    const heatW = heatNextHourW, found = fans.evaluate({ groupId: group.id, endHour, inSeason, zoneOccupied: occupied, legalHour: scenarioTime(endHour - 1).hourOfDay, occupiedCoolingSetpoint: coolingSetpoint, rawComfortLimit: comfortLimit, previousState,
      previousEndpoint: { groupId: group.id, endHour: endHour - 1, operativeTemperature: operative, airTemperature: air,
        radiantTemperature: celsiusToKelvin(celsius(network.calculateMeanRadiantTemperature(kelvinToCelsius(resolution), kelvinToCelsius(air)))) } });
    previousState = found.state;
    heatNextHourW = found.recoveredForNextHour;
    return { heatW, electricity: found.electricity, comfortCorrection: found.comfortCorrection, recoveredForNextHour: found.recoveredForNextHour };
  } };
}

const NONE = { heatW: 0, electricityWh: 0, comfortCorrectionK: 0, ofComfort: {}, ofEnergy: {}, fan: undefined };

/**
 * The same for a group that may have none. A cooled group has none that run (p. 993), and the DH has its cooling switched off before.
 * `heatW`: what the fans used in the hour before, which warms the air now (Tableau 324). `comfortCorrectionK`: how much warmer a room people accept. The others: what the two years say about the hour.
 */
export function officeFans(declared: readonly OfficeCeilingFan[] | undefined, { isCooled, usage }: Pick<Zone, 'isCooled' | 'usage'>, group: Parameters<typeof prepareOfficeCeilingFans>[1], capacityPerArea: ThermalCapacityPerArea) {
  if (isCooled || !declared?.length) return () => NONE;
  const fans = prepareOfficeCeilingFans(declared, group, usage as UseWithSummer, capacityPerArea);
  return (hour: OfficeFanHour) => {
    const fan = fans.advance(hour);
    return { heatW: fan.heatW, electricityWh: fan.electricity, comfortCorrectionK: fan.comfortCorrection, ofComfort: { injectedCeilingFanHeat: fan.heatW }, ofEnergy: { ceilingFansWh: fan.electricity }, fan };
  };
}
