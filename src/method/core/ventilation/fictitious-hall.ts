/**
 * REQ-023: Annexe III §§5.5.3,5.6.3.6–8, Eq130. The fictitious Hall has
 * no envelope or inertia. Donors are solved first; their current endpoints
 * define this mixture, which then supplies receiving groups.
 *
 * This is NOT an annual humidity producer (AMB-039), nor an adjudication of
 * Eq174's previous-humidity symbols. Separate Eq130 temperature/humidity
 * means do not generally conserve Eq337 enthalpy for unequal moist donors.
 */
import { createBbioInternalAirState, createInternalAirState, createInternalAirStateFromPrevious, densityRuleOf, HumidityAwareAirState } from './air-state.js';
import { BBIO_CALCULATED_WATER_PROVENANCE, bbioCalculatedWater } from '../thermal-model/dh-moisture.js';
import { GroupAirEndpoint, hasAnalyticalNoExchange, hasNumericalHallResolution, requireZoneMoistAir, ZoneAirflowResult, type NumericalHallResolution } from './zone-airflow.js';
import { AirStream, VENTILATION_CONSTANTS } from './types.js';
import { VentilationCalculator } from './ventilation-calculator.js';
import { celsius, cubicMetersPerHour, getRawValue, kilogramsPerKilogram, ThermalConductance, Temperature } from '../../utils/units.js';

export interface HallReceiverStream {
  groupId: string;
  stream: AirStream & { type: 'hall' };
  /** Eq333 gross capacity; no exterior-air heat recovery is applied to Hall. */
  heatCapacityFlow: ThermalConductance;
}

export type FictitiousHallTransfer =
  | { kind: 'no-exchange'; zoneId: string; hour: number; massBalanceResidual: number }
  | { kind: 'numerically-unresolved'; zoneId: string; hour: number; massBalanceResidual: number; resolution: NumericalHallResolution }
  | {
    kind: 'exchange'; zoneId: string; hour: number;
    air: HumidityAwareAirState<'internal'>;
    donorMassFlow: number;
    receiverMassFlow: number;
    /** Solver residual is exposed, never allocated to a made-up donor. */
    massBalanceResidual: number;
    /** Eq337 donor enthalpy minus the separate Eq130 means, W; only multiple actual donors. */
    mixingEnthalpyResidualW?: number;
    receivers: readonly HallReceiverStream[];
  };

/**
 * Eq168 fixes the sign: positive is Hall→group, as explicitly consumed by
 * §5.6.3.8. The contrary sentence in §5.6.3.6 is recorded in REQ-023.
 * Only active donors supply states; no previous-state or outdoor substitute.
 */
export function prepareFictitiousHallTransfer(
  flow: ZoneAirflowResult,
  donorEndpoints: readonly GroupAirEndpoint[]
): FictitiousHallTransfer {
  return mixHallTransfer(flow, donorEndpoints);
}

export interface HallDonorThermalEndpoint {
  readonly groupId: string;
  readonly endHour: number;
  readonly temperature: Temperature;
}

/**
 * AMB-078: elected explicit-start annual boundary. Thermal endpoints are current;
 * Table21/§8.3.3.3 water operands are the real donors' actual h-1 endpoints.
 * The Hall is a fresh current-flow mixture, never a retained water state.
 */
export function prepareFictitiousHallTransferFromPreviousHumidity(
  flow: ZoneAirflowResult,
  previous: readonly GroupAirEndpoint[],
  thermal: readonly HallDonorThermalEndpoint[]
): FictitiousHallTransfer {
  if (flow.groups.length < 2 || !Array.isArray(previous) || !Array.isArray(thermal)) {
    throw new Error('AMB-078 Hall timing requires at least two real groups and explicit predecessor/thermal lists.');
  }
  const prior = new Map<string, GroupAirEndpoint>();
  for (const endpoint of previous) {
    if (!endpoint || prior.has(endpoint.groupId) || endpoint.endHour !== flow.hour - 1 ||
        !flow.groups.some(group => group.groupId === endpoint.groupId)) {
      throw new Error('AMB-078 Hall water requires each owning group’s immediately preceding endpoint.');
    }
    requireZoneMoistAir(endpoint.air, 'internal');
    prior.set(endpoint.groupId, endpoint);
  }
  if (prior.size !== flow.groups.length) throw new Error('AMB-078 Hall water requires every real-group predecessor.');
  const streams = thermal.map(endpoint => {
    const predecessor = prior.get(endpoint.groupId);
    if (!predecessor || endpoint.endHour !== flow.hour) {
      throw new Error('AMB-078 Hall temperature requires the actual current donor thermal endpoint.');
    }
    return { groupId: endpoint.groupId, endHour: endpoint.endHour,
      air: createInternalAirStateFromPrevious(celsius(getRawValue(endpoint.temperature)), predecessor.air) };
  });
  return mixHallTransfer(flow, streams);
}

/** Transport states can deliberately combine different, explicitly validated time operands. */
function mixHallTransfer(
  flow: ZoneAirflowResult,
  donorStreams: readonly { groupId: string; endHour: number; air: HumidityAwareAirState<'internal'> }[]
): FictitiousHallTransfer {
  if (flow.hall !== 'fictitious' || !flow.zoneId?.trim() || !Number.isSafeInteger(flow.hour) || flow.hour < 1 ||
      !Number.isFinite(flow.massBalanceResidual) || !flow.groups.length) {
    throw new Error('Hall mixing requires an identified fictitious-Hall zone airflow result.');
  }
  const groups = new Map<string, number>();
  for (const group of flow.groups) {
    if (!group.groupId?.trim() || groups.has(group.groupId) || !Number.isFinite(group.hallMassFlow)) {
      throw new Error('Hall mixing requires finite, uniquely owned group exchanges.');
    }
    groups.set(group.groupId, group.hallMassFlow);
  }
  if (hasNumericalHallResolution(flow)) {
    if (donorStreams.length !== 0) throw new Error('Numerically unresolved Hall transport has no assigned donor state.');
    return { kind: 'numerically-unresolved', zoneId: flow.zoneId, hour: flow.hour,
      massBalanceResidual: flow.massBalanceResidual, resolution: flow.numericalResolution! };
  }
  if (hasAnalyticalNoExchange(flow)) {
    if (donorStreams.length !== 0) throw new Error('Analytical no-exchange has no physical donor state.');
    return { kind: 'no-exchange', zoneId: flow.zoneId, hour: flow.hour, massBalanceResidual: flow.massBalanceResidual };
  }
  const states = new Map<string, HumidityAwareAirState<'internal'>>();
  for (const endpoint of donorStreams) {
    const exchange = groups.get(endpoint.groupId);
    if (exchange === undefined || exchange >= 0 || states.has(endpoint.groupId) || endpoint.endHour !== flow.hour) {
      throw new Error('Hall mixing requires exactly the current endpoints of its actual donor groups.');
    }
    requireZoneMoistAir(endpoint.air, 'internal');
    states.set(endpoint.groupId, endpoint.air);
  }
  let donorMassFlow = 0;
  let receiverMassFlow = 0;
  let temperatureMoment = 0;
  let humidityMoment = 0;
  const donors: { incoming: number; temperature: number; humidity: number }[] = [];
  for (const [groupId, exchange] of groups) {
    if (exchange >= 0) { receiverMassFlow += exchange; continue; }
    const state = states.get(groupId);
    if (!state) throw new Error(`Hall donor '${groupId}' is missing its current air endpoint.`);
    const incoming = -exchange;
    donorMassFlow += incoming;
    temperatureMoment += incoming * getRawValue(state.temperature);
    humidityMoment += incoming * getRawValue(state.humidityRatio);
    donors.push({ incoming, temperature: getRawValue(state.temperature), humidity: getRawValue(state.humidityRatio) });
  }
  if (![donorMassFlow, receiverMassFlow, temperatureMoment, humidityMoment].every(Number.isFinite)) {
    throw new Error('Hall mixture mass and state moments are not finitely representable.');
  }
  const residual = -flow.groups.reduce((sum, group) => sum + group.hallMassFlow, 0);
  // 🔧 Roundoff allowance for two ordered sums/subtraction; scales only with
  // floating-point precision and the operands, never with a physical cutoff.
  const sumPrecision = 2 * Number.EPSILON * flow.groups.length;
  const outward = (bound: number) => bound * (1 + Number.EPSILON);
  const roundoff = outward(outward(sumPrecision * donorMassFlow) + outward(sumPrecision * receiverMassFlow));
  if (!Number.isFinite(roundoff)) throw new Error('Hall mass-accounting roundoff bound overflowed.');
  if (residual - flow.massBalanceResidual > roundoff || flow.massBalanceResidual - residual > roundoff) {
    throw new Error('Hall exchanges disagree with the declared zone mass-balance residual.');
  }
  if (donorMassFlow === 0 && receiverMassFlow === 0) {
    return { kind: 'no-exchange', zoneId: flow.zoneId, hour: flow.hour, massBalanceResidual: flow.massBalanceResidual };
  }
  if (donorMassFlow === 0 || receiverMassFlow === 0) {
    throw new Error(`Hall exchange has no resolved donor/receiver pair; pressure residual is ${flow.massBalanceResidual} kg/s.`);
  }
  const temperature = celsius(temperatureMoment / donorMassFlow);
  const humidity = humidityMoment / donorMassFlow;
  // All groups of a zone are calculated with one density rule.
  const rule = densityRuleOf([...states.values()][0]!);
  const air = [...states.values()].some(state => state.humidityRatioProvenance === BBIO_CALCULATED_WATER_PROVENANCE)
    ? createBbioInternalAirState(temperature, bbioCalculatedWater(humidity), rule)
    : createInternalAirState(temperature, kilogramsPerKilogram(humidity), rule);
  let mixingEnthalpyResidualW: number | undefined;
  if (donors.length > 1) {
    // Eqs130/337: Cv/M Σ(i<j) mi mj (Ti−Tj)(wi−wj). Pair differences avoid
    // subtracting large enthalpy totals. Normalize the larger mass first to
    // avoid overflowing mi*mj or unnecessarily underflowing the smaller mi/M.
    // This signed local diagnostic changes neither printed mean nor any heat flow.
    let covariance = 0;
    for (let left = 0; left < donors.length; left++) {
      for (let right = left + 1; right < donors.length; right++) {
        const a = donors[left], b = donors[right];
        const massProductOverTotal = a.incoming <= b.incoming
          ? a.incoming * (b.incoming / donorMassFlow) : b.incoming * (a.incoming / donorMassFlow);
        covariance += massProductOverTotal *
          (a.temperature - b.temperature) * (a.humidity - b.humidity);
      }
    }
    mixingEnthalpyResidualW = VENTILATION_CONSTANTS.WATER_VAPOR_SPECIFIC_HEAT * covariance;
    if (!Number.isFinite(mixingEnthalpyResidualW)) throw new Error('Hall mixing enthalpy residual is not finitely representable.');
  }
  const receivers = flow.groups.filter(group => group.hallMassFlow > 0).map(group => {
    const flowRate = cubicMetersPerHour(3600 * group.hallMassFlow / getRawValue(air.density));
    const stream: AirStream & { type: 'hall' } = {
      type: 'hall', flowRate, massFlow: group.hallMassFlow,
      temperature: air.temperature, humidityRatio: air.humidityRatio, airState: air,
    };
    const heatCapacityFlow = VentilationCalculator.calculateAirRenewalCoefficient(flowRate, air, air.humidityRatio);
    if (![flowRate, heatCapacityFlow].every(Number.isFinite)) {
      throw new Error(`Hall receiver '${group.groupId}' volume/heat-capacity flow is not finitely representable.`);
    }
    return {
      groupId: group.groupId, stream, heatCapacityFlow,
    };
  });
  return {
    kind: 'exchange', zoneId: flow.zoneId, hour: flow.hour, air,
    donorMassFlow, receiverMassFlow, massBalanceResidual: flow.massBalanceResidual, receivers,
    ...(mixingEnthalpyResidualW === undefined ? {} : { mixingEnthalpyResidualW }),
  };
}
