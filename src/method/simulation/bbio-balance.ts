import { calculateEnvelopeRcInjection } from '../core/solar/opaque-surface-solar.js';
import type { HeatTransferCoefficients } from '../core/types.js';
import { type ThermalCapacity, celsius, celsiusToKelvin, seconds, watts } from '../utils/units.js';
import { energyBalanceToleranceW } from '../validation/energy-balance-tolerance.js';
import type { ThermalState } from '../validation/invariants/invariant-checker.js';
import type { calculateBbioDemand } from './bbio-demand.js';
import type { routeBbioGains } from './bbio-gains.js';
import { assertGainInjectionReconciles } from './invariants/gain-injection-reconciliation.js';
import { type EnergyFlows, type NodeTemperatures, EnergyBalanceError, SIMULATION_CONSTANTS } from './types.js';

/**
 * First law, evaluated for each group and the building. A check on building
 * sums alone could hide two group errors of opposite sign. The gain terms
 * have already passed the separate produced-to-injected reconciliation.
 */
export function checkBbioBalance(flows: EnergyFlows, hour: number, scope: string): number {
  const gains = flows.solarGains + flows.internalGains + flows.heatingPower;
  const losses = flows.ventilationLoss + flows.transmissionLoss +
    flows.coolingPower + flows.systemRadiativeBayLoss;
  const residualW = gains - losses - flows.storageChange;
  const grossW = Math.abs(flows.solarGains) + Math.abs(flows.internalGains) +
    Math.abs(flows.heatingPower) + Math.abs(flows.ventilationLoss) +
    Math.abs(flows.transmissionLoss) + Math.abs(flows.coolingPower) +
    Math.abs(flows.systemRadiativeBayLoss) + Math.abs(flows.storageChange);
  if (!Number.isFinite(grossW) || !Number.isFinite(residualW)) {
    throw new Error(`${scope}: nonfinite heat balance at hour ${hour}.`);
  }
  const toleranceW = energyBalanceToleranceW(grossW);
  if (Math.abs(residualW) > toleranceW) {
    throw new EnergyBalanceError(hour, scope, residualW, toleranceW);
  }
  return residualW;
}

interface GroupBalanceInput {
  hour: number;
  context: string;
  start: NodeTemperatures;
  mean: NodeTemperatures;
  end: NodeTemperatures;
  capacityJK: ThermalCapacity;
  coefficients: HeatTransferCoefficients;
  gains: ReturnType<typeof routeBbioGains>;
  demand: ReturnType<typeof calculateBbioDemand>;
}

/**
 * Cas 1 means determine exchange powers. Only the two Cas 2 endpoints
 * enter the storage rate. Injection and production use different inputs so
 * a missing gain limb is observable even when the RC balance itself closes.
 */
export function balanceBbioGroup(input: GroupBalanceInput) {
  const { hour, context, start, mean, end, capacityJK, coefficients, gains, demand } = input;
  const { Hgei, Hges, Hgem, Hgmqs, zeroExchangeArea, eq339Coupling } = coefficients;
  const { solar, internal, routed, baseFluxes, enteringAirTemperature } = gains;
  const { heatingPower, coolingPower, systemRadiativeBayLoss } = demand;
  const { SECONDS_PER_HOUR } = SIMULATION_CONSTANTS;
  const envelopeBoundaryInjected = calculateEnvelopeRcInjection(
    solar.envelopeRadiation, Hgem, Hgmqs, context, zeroExchangeArea, eq339Coupling);
  const internalGains = watts(internal.convective + routed.surfaceRadiativePower + routed.massRadiativePower);

  // Eqs. 333–335 and 338. This is equivalent to Hgei·(θi−θe) minus
  // the entering-air correction already added to the air node.
  const ventilationLoss = enteringAirTemperature === undefined ? watts(0)
    : watts(Hgei * (mean.interior - enteringAirTemperature));
  const glazingLoss = Hges * (mean.surface - mean.exterior);
  const opaqueLoss = Hgem * (mean.mass - mean.exterior);

  // Magnitudes describe production before the RC transformation (Eqs. 289, 300, 308).
  // Eq. 344 can reverse the opaque term when HTH > Hgmqs. Only the signed
  // ledger below uses that transformation and the Eq. 345 cold-sky exchange.
  const thermalState: ThermalState = {
    indoorTemp: celsiusToKelvin(celsius(end.interior)),
    surfaceTemp: celsiusToKelvin(celsius(end.surface)),
    massTemp: celsiusToKelvin(celsius(end.mass)),
    exteriorTemp: celsiusToKelvin(celsius(end.exterior)),
    heatingPower, coolingPower, internalGains, ventilationLoss,
    solarGains: watts(solar.total + solar.fs3 + solar.opaqueSolar + solar.bridgeSolar),
    transmissionLoss: watts(glazingLoss + opaqueLoss),
    timeStep: seconds(SECONDS_PER_HOUR),
  };
  const flows: EnergyFlows = {
    // REQ-005/035. Fs1 + Fs3 before and after the Eqs. 346/351–352 split.
    // Both include the same signed Eq. 344 opaque and bridge forcing.
    solarGains: watts(solar.direct + solar.diffuseShortwave + solar.diffuseLongwave + envelopeBoundaryInjected),
    solarGainsProduced: watts(solar.total + solar.fs3 + envelopeBoundaryInjected),
    internalGains,
    internalGainsProduced: watts(internal.convective + internal.radiative),
    internalGainsPreInjectionLoss: routed.bayLossRadiativePower,
    systemRadiativeBayLoss: watts(systemRadiativeBayLoss),
    ventilationLoss,
    // REQ-101 / Eq. 342. The signed product preserves the Hges = 0 branch.
    transmissionLoss: watts(glazingLoss - baseFluxes.φsl + opaqueLoss),
    heatingPower, coolingPower,
    storageChange: watts(capacityJK * (end.mass - start.mass) / SECONDS_PER_HOUR),
  };
  // AMB-040 / REQ-035. Check every group before summing so opposite
  // injection errors in two groups cannot cancel each other.
  assertGainInjectionReconciles(flows, hour, context);
  const residualW = checkBbioBalance(flows, hour, context);
  return { flows, thermalState, envelopeBoundaryInjected, residualW };
}
