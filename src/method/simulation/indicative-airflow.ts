import { HOURS_PER_YEAR, scenarioTime } from '../core/calendar/conventional-calendar.js';
import type { Zone } from '../core/building/types.js';
import { isZoneOccupiedForUsage, requireConventionalScenarioUsage } from '../core/internal-gains/conventional-scenario.js';
import type { VentilationResults } from '../core/ventilation/types.js';
import { SIMULATION_CONSTANTS } from './types.js';

type FlowKey = 'defectEntering' | 'defectLeaving' | 'inletEntering' | 'inletLeaving' |
  'specificEntering' | 'specificLeaving';

const FLOW_KEYS: readonly FlowKey[] = [
  'defectEntering', 'defectLeaving', 'inletEntering', 'inletLeaving', 'specificEntering', 'specificLeaving',
];

type UnavailableReason = 'incomplete-year' | 'non-contiguous-year' | 'repeated-hour' |
  'unretained-checkpoint-history' | 'missing-step-duration' | 'non-hourly-step' |
  'missing-group-hour' | 'no-occupied-hours' | 'missing-flow' | 'invalid-flow' |
  'unrepresentable-flow-mean';

export type IndicativeAirflowMean = { status: 'available'; meanM3PerH: number } |
  { status: 'unavailable'; reason: UnavailableReason };

/** ✅ Annexe III §13.1.3.7, original JORF2464–2466 / scenario2410–2412. */
export interface IndicativeAirflowReport {
  coverage: { observedHours: number; requiredHours: number };
  groups: Array<{
    groupId: string;
    zoneId: string;
    occupiedHours: number;
  } & Record<FlowKey, IndicativeAirflowMean>>;
}

/** Actual current-hour m³/h. Leaving quantities use the §5.6.1 negative sign. */
export interface GroupIndicativeAirflowObservation {
  groupId: string;
  zoneId: string;
  /** Owning zone's Eq49 iocczone, read at the original iteration's legal time. */
  occupied: boolean;
  defectEntering?: number;
  defectLeaving?: number;
  inletEntering?: number;
  inletLeaving?: number;
  specificEntering?: number;
  specificLeaving?: number;
}

/** A defects-only calculation has no inlet inventory. Both inlet totals remain absent. */
export interface GroupEnvelopeVolumeFlows {
  leakageEnteringM3PerH: number;
  leakageLeavingM3PerH: number;
  inletEnteringM3PerH?: number;
  inletLeavingM3PerH?: number;
}

/** Adapt only the established nonnegative Th-B mechanical magnitude carrier. */
export function captureGroupIndicativeAirflow(input: {
  hour: number;
  groupId: string;
  zone: Pick<Zone, 'id' | 'usage'>;
  envelopeFlows: GroupEnvelopeVolumeFlows | undefined;
  mechanicalFlows: Pick<NonNullable<VentilationResults['rawFlows']>,
    'mechanicalSupplyFlow' | 'mechanicalExtractFlow'> | undefined;
}): GroupIndicativeAirflowObservation {
  const time = scenarioTime(input.hour);
  const usage = requireConventionalScenarioUsage(input.zone.usage, `Indicative airflow zone '${input.zone.id}'`);
  const extract = input.mechanicalFlows?.mechanicalExtractFlow;
  return { groupId: input.groupId, zoneId: input.zone.id,
    occupied: isZoneOccupiedForUsage(usage, time.dayOfYear, time.hourOfDay),
    defectEntering: input.envelopeFlows?.leakageEnteringM3PerH,
    defectLeaving: input.envelopeFlows?.leakageLeavingM3PerH,
    inletEntering: input.envelopeFlows?.inletEnteringM3PerH,
    inletLeaving: input.envelopeFlows?.inletLeavingM3PerH,
    specificEntering: input.mechanicalFlows?.mechanicalSupplyFlow,
    // §5.6.1, Eq156 and JORF Eq2466 use a negative sign for extraction.
    specificLeaving: extract === undefined ? undefined : -extract };
}

interface Moment {
  scale: number;
  sum: number;
  compensation: number;
  reason?: 'missing-flow' | 'invalid-flow' | 'unrepresentable-flow-mean';
}

function emptyMoment(): Moment { return { scale: 0, sum: 0, compensation: 0 }; }

function emptyMoments(): Record<FlowKey, Moment> {
  return { defectEntering: emptyMoment(), defectLeaving: emptyMoment(), inletEntering: emptyMoment(),
    inletLeaving: emptyMoment(), specificEntering: emptyMoment(), specificLeaving: emptyMoment() };
}

function observe(moment: Moment, value: number | undefined, key: FlowKey): void {
  if (moment.reason !== undefined) return;
  if (value === undefined) { moment.reason = 'missing-flow'; return; }
  const entering = key === 'defectEntering' || key === 'inletEntering' || key === 'specificEntering';
  if (!Number.isFinite(value) || (entering ? value < 0 : value > 0)) {
    moment.reason = 'invalid-flow'; return;
  }
  // Scale the arithmetic only. Every term keeps its original source sign;
  // an otherwise finite annual mean need not overflow its raw numerator.
  const magnitude = entering ? value : -value;
  if (magnitude > moment.scale) {
    const ratio = moment.scale / magnitude;
    moment.sum *= ratio;
    moment.compensation *= ratio;
    moment.scale = magnitude;
  }
  if (moment.scale === 0) return;
  const term = value / moment.scale - moment.compensation;
  const sum = moment.sum + term;
  if (!Number.isFinite(sum)) { moment.reason = 'unrepresentable-flow-mean'; return; }
  moment.compensation = (sum - moment.sum) - term;
  moment.sum = sum;
}

function mean(moment: Moment, count: number, coverageReason: UnavailableReason | undefined): IndicativeAirflowMean {
  const reason = coverageReason === undefined ? moment.reason : coverageReason;
  if (reason !== undefined) return { status: 'unavailable', reason };
  if (count === 0) return { status: 'unavailable', reason: 'no-occupied-hours' };
  const value = moment.scale * (moment.sum / count);
  if (!Number.isFinite(value) || (moment.scale > 0 && value === 0)) {
    return { status: 'unavailable', reason: 'unrepresentable-flow-mean' };
  }
  return { status: 'available', meanM3PerH: value === 0 ? 0 : value };
}

/** Reporting only; captures one fully successful hour without retaining traces. */
export class IndicativeAirflowAccumulator {
  private readonly rows = new Map<string, {
    groupId: string; zoneId: string; occupiedHours: number; missingHour: boolean; moments: Record<FlowKey, Moment>;
  }>();
  private readonly seen = new Set<number>();
  private lastHour: number | undefined;
  private contiguous = true;
  private repeatedHour = false;
  private checkpointHistoryMissing = false;
  private missingStepDuration = false;
  private nonHourlyStep = false;

  constructor(owners: readonly { groupId: string; zoneId: string }[]) {
    for (const owner of owners) {
      if (typeof owner.groupId !== 'string' || owner.groupId.trim() === '' ||
          typeof owner.zoneId !== 'string' || owner.zoneId.trim() === '' || this.rows.has(owner.groupId)) {
        throw new Error('Indicative airflow requires unique, nonempty actual group and zone owners.');
      }
      this.rows.set(owner.groupId, { ...owner, occupiedHours: 0, missingHour: false, moments: emptyMoments() });
    }
    if (this.rows.size === 0) throw new Error('Indicative airflow requires an actual group inventory.');
  }

  markUnretainedCheckpointHistory(): void { this.checkpointHistoryMissing = true; }

  recordCompletedHour(hour: number, groups: readonly GroupIndicativeAirflowObservation[], timeStepSeconds?: number): void {
    if (!Number.isInteger(hour) || hour < 0 || hour >= HOURS_PER_YEAR) {
      throw new Error(`Indicative airflow requires an original hourly iteration in [0, ${HOURS_PER_YEAR - 1}].`);
    }
    const observations = new Map<string, GroupIndicativeAirflowObservation>();
    const zoneOccupation = new Map<string, boolean>();
    for (const group of groups) {
      const owner = group === undefined || group === null ? undefined : this.rows.get(group.groupId);
      if (owner === undefined || owner.zoneId !== group.zoneId || observations.has(group.groupId) ||
          typeof group.occupied !== 'boolean' ||
          (zoneOccupation.has(group.zoneId) && zoneOccupation.get(group.zoneId) !== group.occupied)) {
        throw new Error('Indicative airflow requires uniquely owned group observations with the owning zone occupation.');
      }
      observations.set(group.groupId, group);
      zoneOccupation.set(group.zoneId, group.occupied);
    }
    // Replays cannot add a second sample or repair a missing predecessor.
    if (this.seen.has(hour)) { this.repeatedHour = true; return; }
    this.contiguous = this.contiguous && hour === (this.lastHour === undefined ? 0 : this.lastHour + 1);
    this.lastHour = hour;
    this.seen.add(hour);
    if (timeStepSeconds === undefined) this.missingStepDuration = true;
    else if (timeStepSeconds !== SIMULATION_CONSTANTS.SECONDS_PER_HOUR) this.nonHourlyStep = true;
    for (const row of this.rows.values()) {
      const group = observations.get(row.groupId);
      if (group === undefined) { row.missingHour = true; continue; }
      if (!group.occupied) continue;
      row.occupiedHours++;
      for (const key of FLOW_KEYS) observe(row.moments[key], group[key], key);
    }
  }

  report(): IndicativeAirflowReport {
    const coverageReason: UnavailableReason | undefined = this.checkpointHistoryMissing ? 'unretained-checkpoint-history'
      : this.repeatedHour ? 'repeated-hour' : this.seen.size !== HOURS_PER_YEAR ? 'incomplete-year'
        : !this.contiguous ? 'non-contiguous-year' : this.missingStepDuration ? 'missing-step-duration'
          : this.nonHourlyStep ? 'non-hourly-step' : undefined;
    return {
      coverage: { observedHours: this.seen.size, requiredHours: HOURS_PER_YEAR },
      groups: [...this.rows.values()].map(row => {
        const reason = coverageReason === undefined && row.missingHour ? 'missing-group-hour' : coverageReason;
        return { groupId: row.groupId, zoneId: row.zoneId, occupiedHours: row.occupiedHours,
          defectEntering: mean(row.moments.defectEntering, row.occupiedHours, reason),
          defectLeaving: mean(row.moments.defectLeaving, row.occupiedHours, reason),
          inletEntering: mean(row.moments.inletEntering, row.occupiedHours, reason),
          inletLeaving: mean(row.moments.inletLeaving, row.occupiedHours, reason),
          specificEntering: mean(row.moments.specificEntering, row.occupiedHours, reason),
          specificLeaving: mean(row.moments.specificLeaving, row.occupiedHours, reason) };
      }),
    };
  }
}
