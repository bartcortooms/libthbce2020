import type { calculateAirWaterHeatPumpHour } from '../core/generation/air-water-heat-pump.js';
import type { HydronicHeatingHeatPumpDeclaration } from '../core/generation/heating-emitter-typology.js';
import type { SharedHeatPumpDeclaration } from '../core/generation/shared-ground-heat-pump.js';
import type { HeatingFlowControl } from '../core/thermal-model/underfloor-hydraulic-hour.js';
import type { TwoCircuits } from '../core/thermal-model/circuits-of-floor-and-radiators.js';
import type { calculateResidentialUnderfloorHeatingDemandHour } from './residential-underfloor-heating-hour.js';

type Generation = ReturnType<typeof calculateAirWaterHeatPumpHour>;
type Demand = ReturnType<typeof calculateResidentialUnderfloorHeatingDemandHour>;
type Execution =
  | { readonly demand: Demand; readonly generation: Generation }
  | { readonly heatingDemand: Demand; readonly machine: {
    readonly heating: Generation;
    readonly ecsRuntimeFraction: number;
    readonly heatingAvailableFraction: number;
  }; readonly bufferTank?: { readonly operatingWaterC: number } };

/** One hour of space heating before backup. Full-load and available power are per machine. */
export interface AirWaterHeatingResult {
  readonly outsideLimits: boolean;
  /** Fraction remaining after authorisation and limit checks. */
  readonly availableFraction: number;
  /** Heating supply divided by the available heating capacity, zero at zero capacity. */
  readonly loadingRatio: number;
  /** Fraction of the entire hour during which the compressor operates for space heating. */
  readonly compressorRuntimeFraction: number;
  readonly fullLoadCop: number;
  /** Delivered heating divided by the machine group's electricity, null with no heating output. */
  readonly effectiveCop: number | null;
  readonly fullLoadAbsorbedW: number;
  readonly fullLoadSuppliedW: number;
  readonly availableW: number;
  /** Generator request including prior carry and distribution losses. */
  readonly requestedWh: number;
  readonly suppliedWh: number;
  /** Heat pump shortfall before any separate heating backup runs. */
  readonly remainingWh: number;
  readonly consumedWh: number;
  readonly compressorWh: number;
  readonly cyclingWh: number;
  readonly auxiliaryWh: number;
  /** Signed upstream heat exchange under Eq. 1332, non-positive during heating. */
  readonly sourceExchangeWh: number;
}

/** Same units and accounting for the standalone lesson and installed machine. */
export function projectAirWaterHeating(generation: Generation): AirWaterHeatingResult {
  return {
    outsideLimits: generation.outsideLimits,
    availableFraction: generation.availableFraction,
    loadingRatio: generation.loadingRatio,
    compressorRuntimeFraction: generation.compressorRuntimeFraction,
    fullLoadCop: generation.fullLoadCop,
    effectiveCop: generation.effectiveCop,
    fullLoadAbsorbedW: generation.fullLoadAbsorbedPower,
    fullLoadSuppliedW: generation.fullLoadSuppliedPower,
    availableW: generation.availablePower,
    requestedWh: generation.requestedEnergy,
    suppliedWh: generation.suppliedEnergy,
    remainingWh: generation.remainingEnergy,
    consumedWh: generation.consumedEnergy,
    compressorWh: generation.compressorEnergy,
    cyclingWh: generation.cyclingEnergy,
    auxiliaryWh: generation.auxiliaryEnergy,
    sourceExchangeWh: generation.sourceExchangeEnergy,
  };
}

/** Actual heating operation of a heat pump that heats water, on outdoor air or on the ground. Powers are per machine, energies for all identical machines. */
export interface AirWaterHeatingHour extends AirWaterHeatingResult {
  readonly mode: 'HEATING_ONLY' | 'SHARED';
  readonly authorized: boolean;
  readonly identicalMachines: number;
  readonly compressor: 'ON_OFF' | 'VARIABLE';
  /** Resolved Table 216 code for the installed emitter. */
  readonly emitterTypology: 1 | 2 | 3;
  readonly flowControl: HeatingFlowControl;
  readonly requiredFlowM3PerHour: number;
  readonly effectiveFlowM3PerHour: number;
  readonly departureC: number;
  readonly returnC: number;
  readonly networkMeanC: number;
  /** AMB-635: the two circuits behind this water, when radiators stand beside a heated floor. */
  readonly circuits?: TwoCircuits;
  /** Generation temperature used for the heating performance matrices and operating limits. */
  readonly operatingWaterC: number;
  readonly waterTemperatureSource: 'CONSTANT' | 'RELAUNCH_MAXIMUM' | 'CARRY_PREDECESSOR' | 'NETWORK_MEAN' | 'BUFFER_TANK';
  readonly limits: { readonly selector: 'NONE' } | {
    readonly selector: 'EITHER' | 'BOTH';
    /** The lowest temperature of the source: the outdoor air, or `θamont` of the ground for a ground-source machine. */
    readonly minimumOutdoorAirC: number;
    readonly maximumDepartureWaterC: number;
  };
  /** Fraction passed to the heating calculation before its authorisation and limit checks. */
  readonly assignedFraction: number;
  /** Only a shared machine allocates part of its hour to domestic hot water. */
  readonly ecsRuntimeFraction?: number;
}

function activeLimitsOf(product: HydronicHeatingHeatPumpDeclaration | SharedHeatPumpDeclaration['heating']): AirWaterHeatingHour['limits'] {
  const { limits } = product;
  if (limits.selector === 'NONE') return { selector: 'NONE' };
  return 'minimumSourceC' in limits
    ? { selector: limits.selector, minimumOutdoorAirC: limits.minimumSourceC, maximumDepartureWaterC: limits.maximumWaterC }
    : { selector: limits.selector, minimumOutdoorAirC: limits.minimumOutdoorAirC, maximumDepartureWaterC: limits.maximumDepartureWaterC };
}

/** AMB-632: a buffer tank has the machine work at the temperature of its own water. */
const waterOf = ({ operatingWaterC, source }: Demand['temperature'], buffer: { readonly operatingWaterC: number } | undefined) => buffer === undefined
  ? { operatingWaterC, waterTemperatureSource: source } : { operatingWaterC: buffer.operatingWaterC, waterTemperatureSource: 'BUFFER_TANK' as const };

/** Snapshot applied equipment choices once. No performance grid or mutable control object enters the trace. */
export function prepareAirWaterHeatingTrace(product: HydronicHeatingHeatPumpDeclaration | SharedHeatPumpDeclaration['heating'], flowControl: HeatingFlowControl) {
  const { identicalMachines } = product;
  const compressor = product.compressor.kind;
  const activeLimits = activeLimitsOf(product);
  return (hour: Execution | undefined, authorized: boolean): AirWaterHeatingHour => {
    if (hour === undefined) throw new Error('An installed air/water heating trace requires its completed generator hour.');
    const shared = 'machine' in hour;
    // Keep the shared dispatcher's final energy account, including its part-hour convention.
    const generation = shared ? hour.machine.heating : hour.generation;
    const { network, temperature, requiredHpEmitterTypology } = shared ? hour.heatingDemand : hour.demand;
    return {
      mode: shared ? 'SHARED' : 'HEATING_ONLY',
      authorized,
      identicalMachines,
      compressor,
      emitterTypology: requiredHpEmitterTypology,
      flowControl,
      requiredFlowM3PerHour: network.requiredFlowM3PerHour,
      effectiveFlowM3PerHour: network.effectiveFlowM3PerHour,
      departureC: network.departureC,
      returnC: network.returnC,
      networkMeanC: network.generationNetworkMeanC,
      ...(network.circuits === undefined ? {} : { circuits: network.circuits }),
      ...waterOf(temperature, shared ? hour.bufferTank : undefined),
      limits: { ...activeLimits },
      // §8.23.3.7.2 Eq. 1293 applies to a shared machine. A heating-only unit owns its full hour.
      assignedFraction: shared ? hour.machine.heatingAvailableFraction : 1,
      ...(shared ? { ecsRuntimeFraction: hour.machine.ecsRuntimeFraction } : {}),
      ...projectAirWaterHeating(generation),
    };
  };
}
