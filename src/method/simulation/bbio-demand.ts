import type { SeasonalAuthorization } from '../core/seasonal/types.js';
import {
  computeDynamicBehaviorLine,
  type DynamicBehaviorLineInputs,
} from '../core/thermal-model/behavior-line.js';
import type { HeatFluxes } from '../core/types.js';
import { CONVENTIONAL_VALUES } from '../utils/constants.js';
import { type Celsius, watts } from '../utils/units.js';
import { InterfaceValidator } from '../validation/interface-validator.js';
import { assertCompleteDistribution } from './invariants/distribution-completeness.js';
import { SIMULATION_CONSTANTS } from './types.js';

type BbioDemandInputs = Omit<DynamicBehaviorLineInputs, 'Pem' | 'Psd' | 'deltaTimeS'> & {
  authorization: SeasonalAuthorization;
  heatingSetpoint: Celsius;
  coolingSetpoint: Celsius;
};

/**
 * REQ-014/015. Characterize one hour at its actual starting mass and gains.
 * The §4.6 season histories consume the ungated needs. Only authorized
 * powers enter the RC solve and the Th-B totals.
 */
export function calculateBbioDemand(input: BbioDemandInputs) {
  const { authorization, heatingSetpoint, coolingSetpoint, coefficients, baseFluxes } = input;
  if (!Number.isFinite(heatingSetpoint) || !Number.isFinite(coolingSetpoint) ||
      coolingSetpoint <= heatingSetpoint) {
    throw new RangeError(`Invalid Bbio setpoints: heating ${heatingSetpoint} °C, cooling ${coolingSetpoint} °C.`);
  }
  InterfaceValidator.validateZeroExchangeAreaCoefficients(coefficients, 'Bbio behavior line');
  InterfaceValidator.validateEq339CouplingCoefficients(coefficients, 'Bbio behavior line');

  // ✅ §8.1.3.1.1 Bbio conventional emitter and sensor.
  const Pem = CONVENTIONAL_VALUES.PemConv;
  const line = computeDynamicBehaviorLine({
    rcNetwork: input.rcNetwork, currentState: input.currentState, baseFluxes, coefficients,
    externalTemp: input.externalTemp, area: input.area,
    deltaTimeS: SIMULATION_CONSTANTS.SECONDS_PER_HOUR, Pem, Psd: CONVENTIONAL_VALUES.Psd,
  });
  const { a1, thetaOp0, thetaSd0, frs, frm, bayLossShare } = line;
  if (!Number.isFinite(thetaOp0) || !Number.isFinite(thetaSd0)) {
    throw new Error('Missing finite Bbio zero-power temperatures.');
  }

  // §8.1.3.3.2, Eqs. 801–802: engage on free evolution. Bay opening
  // already enters through Hgei. Eqs. 807–808 are evaluated about θsd,0
  // to avoid cancellation between the intercept and the slope term.
  const deltaC = thetaSd0 < heatingSetpoint ? heatingSetpoint - thetaSd0
    : thetaSd0 > coolingSetpoint ? coolingSetpoint - thetaSd0 : 0;
  const crossing = a1 * deltaC;
  if (!Number.isFinite(crossing) || (deltaC !== 0 && crossing === 0)) {
    throw new Error(`Invalid Bbio power from slope ${a1} W/K and temperature difference ${deltaC} °C.`);
  }
  const rawHeatingPower = watts(Math.max(0, crossing));
  const rawCoolingPower = watts(Math.max(0, -Math.min(0, crossing)));
  const heatingPower = authorization.heatingAuthorized ? rawHeatingPower : watts(0);
  const coolingPower = authorization.coolingAuthorized ? rawCoolingPower : watts(0);

  // REQ-025 / AMB-040. Use the same signed Eq. 372 shares as the matrix
  // cases. The radiative bay exchange is accounted exactly once.
  const emittedW = heatingPower - coolingPower;
  const systemAirW = emittedW * Pem;
  const radiativeW = emittedW * (1 - Pem);
  if (radiativeW !== 0) {
    assertCompleteDistribution(
      { toAir: 0, toSurface: frs, toMass: frm, bayLoss: bayLossShare },
      'radiative system power'
    );
  }
  const systemSurfaceW = radiativeW * frs;
  const systemMassW = radiativeW * frm;
  const systemRadiativeBayLoss = radiativeW * bayLossShare;
  const heatFlows: HeatFluxes = {
    φi: watts(baseFluxes.φi + systemAirW),
    φs: watts(baseFluxes.φs + systemSurfaceW),
    φmq: watts(baseFluxes.φmq + systemMassW),
    φsl: baseFluxes.φsl,
    φsh: baseFluxes.φsh,
  };
  return {
    thetaOp0, thetaSd0, demandSlopeWK: a1, heatingPower, coolingPower, rawHeatingPower, rawCoolingPower,
    systemAirW, systemSurfaceW, systemMassW, systemRadiativeBayLoss, heatFlows,
  };
}
