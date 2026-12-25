/** REQ-047: a genuine hourly Th-D thermal component, not an annual driver. */
import type { HeatFluxes, HeatTransferCoefficients, TemperatureState } from '../types.js';
import { SimulationMode } from '../modes/types.js';
import {
  type Kelvin, type Watts, type WattsPerKelvin, kelvinToCelsius, celsiusToKelvin,
  celsius, hours, seconds, watts, getRawValue,
} from '../../utils/units.js';
import { RCNetwork3Node, type MeanTemperatures } from './rc-network.js';
import { computeDynamicBehaviorLine, type DynamicBehaviorLineResult } from './behavior-line.js';
import {
  resolveDhGroupInertia, calculateDhAdditionalInertiaStep, requireDhTemperature,
  type DhGroupInertiaInput, type DhAdditionalInertiaStepInput, type DhAdditionalInertiaStepResult,
} from './dh-inertia.js';

export interface DhDailyThermalState {
  readonly endHour: number;
  readonly air: Kelvin;
  /** Fictive resolution node θs, not physical mean radiant temperature (AMB-004). */
  readonly resolution: Kelvin;
  readonly mass: Kelvin;
}

export interface DhGroupThermalStepInput {
  readonly mode: SimulationMode.TH_D;
  readonly groupId: string;
  readonly endHour: number;
  /** §13.5.3.1: the cooling system is disabled in the genuine DH calculation. */
  readonly airConditioning: 'DISABLED';
  readonly inertia: DhGroupInertiaInput;
  readonly previousDailyState: DhDailyThermalState;
  readonly sequential: DhAdditionalInertiaStepInput;
  readonly annual: DhAdditionalInertiaStepInput;
  /** Current genuine Th-D climate/boundary inputs; no weather producer here. */
  readonly externalTemperature: Kelvin;
  readonly externalConductances: {
    readonly Hgei: WattsPerKelvin;
    readonly Hges: WattsPerKelvin;
    readonly Hgem: WattsPerKelvin;
    /** Required by the RC model for signed Eq. 339 coefficients with M > 0. */
    readonly eq339Coupling?: HeatTransferCoefficients['eq339Coupling'];
  };
  /** Already routed base gains and boundary forcing, excluding emitter/inertia power. */
  readonly baseFluxes: Readonly<HeatFluxes>;
  /** Actual equivalent emitter/sensor values; no Bbio 0.5 convention is supplied. */
  readonly emitterConvectiveFraction: number;
  readonly sensorAirFraction: number;
  /** Actual current-hour heating emission; this component does not calculate demand. */
  readonly heatingEmission: Watts;
  /** The emission is that of a floor cooled with the ground (§8.31), 0 or negative. It is no air conditioning. */
  readonly cooledWithGround?: true;
}

export interface DhGroupTemperatures {
  readonly air: Kelvin;
  readonly resolution: Kelvin;
  readonly mass: Kelvin;
  readonly meanRadiant: Kelvin;
  readonly operative: Kelvin;
}

export interface DhGroupThermalStepResult {
  readonly mode: SimulationMode.TH_D;
  readonly groupId: string;
  readonly finalState: DhDailyThermalState & DhGroupTemperatures;
  /** Cas 1 means are deliberately not a timestamped state. */
  readonly meanTemperatures: DhGroupTemperatures;
  readonly sequential: DhAdditionalInertiaStepResult;
  readonly annual: DhAdditionalInertiaStepResult;
  readonly massForcing: { readonly base: Watts; readonly sequential: Watts; readonly annual: Watts };
  /** Eqs. 804–807 use Celsius for a0 and sensed temperatures. */
  readonly behaviorLine: DynamicBehaviorLineResult;
}

/**
 * @source ✅ Annexe III §5.21.3.1 steps 4–5, §5.21.3.10–.14 Eqs. 354–372;
 *   §13.5.3.1 (AC disabled), §13.5.3.6 (operative-temperature producer).
 * REQ-015: all trials and the actual step use the SAME prior endpoint/forcing.
 * REQ-047: no history indexing, annual initializer, controls or DH aggregation.
 */
export function calculateDhGroupThermalStep(input: DhGroupThermalStepInput): DhGroupThermalStepResult {
  if (input.mode !== SimulationMode.TH_D || input.airConditioning !== 'DISABLED') {
    throw new Error('DH thermal step requires explicit Th-D and DISABLED air conditioning.');
  }
  if (typeof input.groupId !== 'string' || input.groupId.trim().length === 0) {
    throw new Error('DH thermal step requires a nonempty groupId.');
  }
  if (!Number.isInteger(input.endHour) || input.endHour < 1 || input.endHour > 8760) {
    throw new Error('DH thermal endHour must be an integer in 1..8760.');
  }
  const previous = input.previousDailyState;
  if (previous === undefined || previous.endHour !== input.endHour - 1) {
    throw new Error('DH prior daily state must be the immediately preceding end-hour.');
  }
  const currentState: TemperatureState = {
    θi: kelvinToCelsius(requireDhTemperature(previous.air, 'prior air temperature')),
    θs: kelvinToCelsius(requireDhTemperature(previous.resolution, 'prior resolution temperature')),
    θmq: kelvinToCelsius(requireDhTemperature(previous.mass, 'prior mass temperature')),
    timestamp: hours(previous.endHour),
  };
  const externalTemp = kelvinToCelsius(requireDhTemperature(input.externalTemperature, 'external temperature'));
  for (const name of ['φi', 'φs', 'φmq', 'φsl', 'φsh'] as const) {
    if (!Number.isFinite(input.baseFluxes?.[name])) throw new Error(`DH base flux ${name} must be explicit finite W.`);
  }
  if (!Number.isFinite(input.heatingEmission) || (input.cooledWithGround ? input.heatingEmission > 0 : input.heatingEmission < 0)) {
    throw new Error('DH total heating emission must be explicit finite nonnegative W.');
  }
  const inertia = resolveDhGroupInertia(input.inertia);
  const sequential = calculateDhAdditionalInertiaStep(inertia.sequential, input.sequential);
  const annual = calculateDhAdditionalInertiaStep(inertia.annual, input.annual);
  // Eq. 365 adds these two signed contributions at the daily mass node.
  // Their provenance stays separate; no extra term is passed as emitter power.
  const baseFluxes: HeatFluxes = {
    ...input.baseFluxes,
    φmq: watts(input.baseFluxes.φmq + sequential.heatFlow + annual.heatFlow),
  };
  const coefficients: HeatTransferCoefficients = {
    ...input.externalConductances, Hgis: inertia.Hgis, Hgmqs: inertia.Hgmqs,
  };
  const rcNetwork = new RCNetwork3Node(input.inertia.area, inertia.dailyCapacityPerArea);
  const behaviorLine = computeDynamicBehaviorLine({
    rcNetwork, currentState, baseFluxes, coefficients, externalTemp,
    area: getRawValue(input.inertia.area), deltaTimeS: 3600,
    Pem: input.emitterConvectiveFraction, Psd: input.sensorAirFraction,
  });
  // §8.1 Pem is the active equivalent emitter's convective-energy ratio.
  // One supplied total prevents independently authored powers contradicting
  // the same Pem used for behavior-line characterization.
  const convective = input.heatingEmission * input.emitterConvectiveFraction;
  const radiative = input.heatingEmission * (1 - input.emitterConvectiveFraction);
  // REQ-025: the identical Eq. 372 split used by the radiative trial; the
  // AMB-040 bay-loss share (behaviorLine.bayLossShare) reaches no node.
  const actualFluxes: HeatFluxes = {
    ...baseFluxes,
    φi: watts(baseFluxes.φi + convective),
    φs: watts(baseFluxes.φs + behaviorLine.frs * radiative),
    φmq: watts(baseFluxes.φmq + behaviorLine.frm * radiative),
  };
  const step = rcNetwork.stepDetailedTyped(currentState, actualFluxes, coefficients, externalTemp, seconds(3600));
  const temperatures = (state: MeanTemperatures): DhGroupTemperatures => {
    const meanRadiant = rcNetwork.calculateMeanRadiantTemperature(state.θs, state.θi);
    const operative = rcNetwork.calculateOperativeTemperature(state.θi, meanRadiant);
    return {
      air: celsiusToKelvin(state.θi), resolution: celsiusToKelvin(state.θs), mass: celsiusToKelvin(state.θmq),
      meanRadiant: celsiusToKelvin(celsius(meanRadiant)), operative: celsiusToKelvin(celsius(operative)),
    };
  };
  // Each trial leaves the input state intact. Advance only from the accepted step's endpoint.
  return {
    mode: SimulationMode.TH_D, groupId: input.groupId,
    finalState: { endHour: input.endHour, ...temperatures(step.finalState) },
    meanTemperatures: temperatures(step.meanTemperatures), sequential, annual,
    massForcing: { base: input.baseFluxes.φmq, sequential: sequential.heatFlow, annual: annual.heatFlow },
    behaviorLine,
  };
}
