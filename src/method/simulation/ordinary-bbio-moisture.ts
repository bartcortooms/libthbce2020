/** Ordinary Th-B of homes and offices: owned Table89 predecessor, Eq132, then no-coil Eq834. */
import { UsageType, type Zone } from '../core/building/types.js';
import type { ThermalGroup } from '../core/types.js';
import { calculateBbioMoistureHour, type BbioMoisturePrevious,
  type BbioMoistureHourResult, type DhMoistureInlet } from '../core/thermal-model/dh-moisture.js';
import { createBbioInternalAirState, createInternalAirState, type AirDensityRule, densityWithVapour } from '../core/ventilation/air-state.js';
import type { GroupAirEndpoint } from '../core/ventilation/zone-airflow.js';
import { OccupancyCalculator } from '../core/internal-gains/occupancy-calculator.js';
import { hasRooms, useScenario } from '../core/internal-gains/use-scenarios.js';
import { ResidentialSchedule } from '../core/internal-gains/schedules.js';
import { getOccupantMoistureOutputPerAdultEquiv } from '../core/internal-gains/schedule-matrices.js';
import { requireCollectiveDwellingAreaFraction } from '../core/internal-gains/collective-scenario.js';
import { scenarioTime } from '../core/calendar/conventional-calendar.js';
import { celsius, kilogramsPerKilogram, type KilogramsPerKilogram } from '../utils/units.js';
import type { EngineeringAssumptionReport, NodeTemperatures } from './types.js';

export type BbioInitialHumidity = readonly {
  readonly groupId: string;
  readonly endHour: 0;
  readonly humidity: KilogramsPerKilogram;
}[];

export class OrdinaryBbioHumidityInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'OrdinaryBbioHumidityInputError';
  }
}

/** Validate declarations before weather/model work; return detached owned predecessors. */
export function requireOrdinaryBbioInitialHumidity(zones: readonly Zone[], input: BbioInitialHumidity | undefined): Map<string, BbioMoisturePrevious> {
  const owners = zones.flatMap(zone => zone.groups.map(group => group.id));
  const ids = new Set(owners);
  if (ids.size !== owners.length || owners.length === 0 ||
      owners.some(id => typeof id !== 'string' || id.trim().length === 0)) {
    throw new OrdinaryBbioHumidityInputError('Ordinary Bbio initial humidity requires unique actual thermal group owners.');
  }
  if (!Array.isArray(input) || input.length !== owners.length) {
    throw new OrdinaryBbioHumidityInputError('Ordinary Bbio initialHumidity must supply exactly every actual group’s owned endHour0 humidity; no missing water is inferred.');
  }
  const result = new Map<string, BbioMoisturePrevious>();
  for (const start of input) {
    if (start === null || typeof start !== 'object' || !ids.has(start.groupId) || result.has(start.groupId) ||
        start.endHour !== 0 || !Number.isFinite(start.humidity) || start.humidity < 0 ||
        Object.keys(start).some(key => !['groupId', 'endHour', 'humidity'].includes(key))) {
      throw new OrdinaryBbioHumidityInputError('Ordinary Bbio initial humidity must be finite nonnegative kg/kg, uniquely owned by an actual group and timestamped endHour0.');
    }
    result.set(start.groupId, { groupId: start.groupId, endHour: 0, humidity: kilogramsPerKilogram(start.humidity) });
  }
  return result;
}

export interface OrdinaryBbioMoistureResult {
  readonly completedHours: number;
  readonly finalHumidity: readonly Pick<BbioMoisturePrevious, 'groupId' | 'endHour' | 'humidity'>[];
}

type MoistureOfPeople = (dayOfYear: number, hourOfDay: number) => number;

/** ✅ Eq. 40, §4.1.3.6.4: the water that the people of a zone give off, in kg/h per m² of the group. */
function moistureOfPeople(zone: Zone): MoistureOfPeople {
  if (hasRooms(zone.usage)) {
    // Eq. 43 adds what else gives off water. It is 0 in each room of offices and of teaching in ch. 15.
    const { gains } = useScenario(zone.usage);
    return (day, hour) => {
      const { occupantMoistureKgPerHPerM2, equipmentMoistureKgPerHPerM2 } = gains(day, hour);
      return occupantMoistureKgPerHPerM2 + equipmentMoistureKgPerHPerM2;
    };
  }
  if (zone.usage !== UsageType.SINGLE_FAMILY_HOUSE && zone.usage !== UsageType.COLLECTIVE_HOUSING) {
    throw new OrdinaryBbioHumidityInputError(`Zone '${zone.id}': the water of the people is not transcribed for usage ${String(zone.usage)}.`);
  }
  const dwelling = zone.dwellingInfo;
  if (dwelling === undefined || dwelling === null) {
    throw new OrdinaryBbioHumidityInputError(`Zone '${zone.id}' requires its actual dwelling area/count for occupant moisture.`);
  }
  if (zone.usage === UsageType.COLLECTIVE_HOUSING) requireCollectiveDwellingAreaFraction(zone);
  const occupancyDensity = OccupancyCalculator.calculateDensity(zone.usage, zone.area,
    dwelling.averageDwellingArea, dwelling.numberOfDwellings, zone.groups.length);
  return (day, hour) => occupancyDensity * getOccupantMoistureOutputPerAdultEquiv(new ResidentialSchedule().getSchedule(day, hour).occupancyRate);
}

/** Track each ordinary group's humidity independently of shared-zone Hall transfer. */
export class OrdinaryBbioMoistureRuntime {
  private readonly humidity: Map<string, BbioMoisturePrevious>;
  private readonly owners = new Map<string, { group: ThermalGroup; peopleKgPerHPerM2: MoistureOfPeople; density: AirDensityRule | undefined }>();
  private completedHours = 0;
  private pending: { iteration: number; previous: ReadonlyMap<string, GroupAirEndpoint>;
    successors: Map<string, BbioMoistureHourResult> } | undefined;

  constructor(zones: readonly Zone[], input: BbioInitialHumidity | undefined, densityIn: (zone: Zone) => AirDensityRule | undefined = () => undefined) {
    this.humidity = requireOrdinaryBbioInitialHumidity(zones, input);
    for (const zone of zones) {
      const peopleKgPerHPerM2 = moistureOfPeople(zone);
      for (const group of zone.groups) this.owners.set(group.id, { group, peopleKgPerHPerM2, density: densityIn(zone) });
    }
  }

  beginHour(iteration: number, temperatures: ReadonlyMap<string, NodeTemperatures>): ReadonlyMap<string, GroupAirEndpoint> {
    if (iteration !== this.completedHours || this.pending !== undefined) {
      throw new Error(`Ordinary Bbio moisture requires contiguous hours from0; expected ${this.completedHours}, received ${iteration}.`);
    }
    const previous = new Map<string, GroupAirEndpoint>();
    for (const [groupId, { density }] of this.owners) {
      const water = this.humidity.get(groupId);
      const thermal = temperatures.get(groupId);
      if (water === undefined || water.endHour !== iteration || thermal === undefined || !Number.isFinite(thermal.interior)) {
        throw new Error(`Ordinary Bbio group '${groupId}' requires its actual contiguous thermal and humidity predecessors.`);
      }
      const air = 'humidityProvenance' in water
        ? createBbioInternalAirState(celsius(thermal.interior), water.humidity, density)
        : createInternalAirState(celsius(thermal.interior), water.humidity, density);
      previous.set(groupId, { groupId, endHour: iteration, air });
    }
    this.pending = { iteration, previous, successors: new Map() };
    return previous;
  }

  /** @source ✅ §§4.1.3.6.3–.4/8.3.3.1–.3: actual group streams, Eq40 production, no coil. */
  recordGroup(groupId: string, inlets: readonly DhMoistureInlet[]): void {
    const pending = this.pending;
    const owner = this.owners.get(groupId);
    const previous = this.humidity.get(groupId);
    const air = pending?.previous.get(groupId)?.air;
    if (pending === undefined || owner === undefined || previous === undefined || air === undefined || pending.successors.has(groupId)) {
      throw new Error(`Ordinary Bbio moisture requires one successful same-hour heat calculation for actual group '${groupId}'.`);
    }
    const time = scenarioTime(pending.iteration);
    // Kitchen/WC/bath vapour is directly extracted (§8.3.3.1), not an additional group process source.
    const internalProductionKgPerS = owner.peopleKgPerHPerM2(time.dayOfYear, time.hourOfDay) * owner.group.area / 3600;
    const successor = calculateBbioMoistureHour({ groupId, endHour: pending.iteration + 1, previous,
      volume: owner.group.volume, previousAirDensity: densityWithVapour(air), inlets,
      internalProductionKgPerS, dehumidification: 'NONE' });
    pending.successors.set(groupId, successor);
  }

  /** All real groups must succeed before any humidity predecessor advances. */
  commitHour(iteration: number): void {
    const pending = this.pending;
    if (pending === undefined || pending.iteration !== iteration || pending.successors.size !== this.owners.size) {
      throw new Error('Ordinary Bbio moisture cannot commit an incomplete or foreign group hour.');
    }
    for (const [groupId, successor] of pending.successors) this.humidity.set(groupId, { ...successor.endpoint });
    this.completedHours++;
    this.pending = undefined;
  }

  result(): OrdinaryBbioMoistureResult {
    return { completedHours: this.completedHours, finalHumidity: [...this.humidity.values()].map(value =>
      ({ groupId: value.groupId, endHour: value.endHour, humidity: value.humidity })) };
  }

  engineeringAssumptions(): EngineeringAssumptionReport[] {
    return [{ id: 'AMB-039', authority: 'ENGINEERING_ASSUMPTION', affectedComponents: [...this.owners.keys()],
      message: 'Ordinary Bbio uses every actual group’s explicit caller-owned endHour0 humidity and the no-coil hourly recurrence; the normative first humidity remains unresolved. No official initializer or annual accuracy claim follows.' }];
  }
}
