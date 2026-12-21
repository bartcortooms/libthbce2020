import type { HeatFluxes, HeatTransferCoefficients } from '../core/types.js';
import {
  type InternalGainDistribution,
  deriveInternalGainRoutingGeometry,
  routeInternalRadiativeGains,
} from '../core/internal-gains/index.js';
import { VentilationCalculator } from '../core/ventilation/ventilation-calculator.js';
import { THERMAL_CONSTANTS } from '../utils/constants.js';
import { type Celsius, watts } from '../utils/units.js';
import type { SolarGainResult } from './module-integrator.js';
import type { SharedZoneBbioVentilationResults } from './shared-zone-bbio.js';

/**
 * Annexe III §5.21.3.11 Eq. 361 glazing-loss factor applied to φl.
 *
 * Eq. 361 defines a physical domain, not a value to clamp. Rejecting an
 * impossible conductance/area pair prevents an invalid model from silently
 * erasing the surface-node radiative flux.
 */
export function calculateEq361SurfaceLossFactor(
  glazingAreaM2: number,
  glazingConductanceWPerK: number,
  context: string
): number {
  if (!Number.isFinite(glazingAreaM2) || glazingAreaM2 < 0) {
    throw new RangeError(
      `${context}: Eq. 361 glazing area Abaies must be finite and non-negative; received ${glazingAreaM2} m².`
    );
  }
  if (!Number.isFinite(glazingConductanceWPerK)) {
    throw new RangeError(
      `${context}: Eq. 361 signed glazing conductance Hges must be finite; received ${glazingConductanceWPerK} W/K.`
    );
  }
  if (glazingConductanceWPerK === 0) {
    return 1;
  }
  if (glazingAreaM2 === 0) {
    throw new RangeError(
      `${context}: Eq. 361 requires positive glazing area Abaies when Hges=${glazingConductanceWPerK} W/K.`
    );
  }

  const maximumConductanceWPerK = glazingAreaM2 * THERMAL_CONSTANTS.his;
  if (glazingConductanceWPerK > maximumConductanceWPerK) {
    throw new RangeError(
      `${context}: Eq. 361 requires Hges <= Abaies·his; received Hges=${glazingConductanceWPerK} W/K, ` +
        `Abaies=${glazingAreaM2} m², and his=${THERMAL_CONSTANTS.his} W/(m²·K).`
    );
  }

  return 1 - glazingConductanceWPerK / maximumConductanceWPerK;
}

interface BbioGainInputs {
  context: string;
  solar: SolarGainResult;
  internal: InternalGainDistribution;
  ventilation: SharedZoneBbioVentilationResults;
  realHall: boolean;
  outdoor: Celsius;
  coefficients: HeatTransferCoefficients;
}

/**
 * REQ-015. Assemble the five base fluxes once. Every behavior-matrix
 * trial and the final Eq. 365 solve must use this same gain allocation.
 */
export function routeBbioGains(input: BbioGainInputs) {
  const { context, solar, internal, ventilation, realHall, outdoor, coefficients } = input;
  for (const component of [
    'direct', 'diffuseShortwave', 'diffuseLongwave', 'total', 'fs2', 'fs3', 'ftvc',
    'opaqueSolar', 'opaqueColdSky', 'bridgeSolar', 'bridgeColdSky', 'envelopeRadiation',
  ] as const) {
    if (!Number.isFinite(solar[component])) {
      throw new Error(`${context}: invalid solar gain '${component}' (${solar[component]} W).`);
    }
  }
  for (const component of ['convective', 'radiative'] as const) {
    if (!Number.isFinite(internal[component])) {
      throw new Error(`${context}: invalid internal gain '${component}' (${internal[component]} W).`);
    }
  }

  // REQ-005/035, AMB-040. Only the internal radiative limb reaching the
  // bays takes the Eq. 361 loss. Eqs. 351–352 already exclude Abaies from
  // the solar surface limb. The emitter has its own Eq. 372 split.
  const { Hgis, Hgmqs, Hges } = coefficients;
  const eq361SurfaceLossFactor = calculateEq361SurfaceLossFactor(solar.glazingArea, Hges, context);
  const routed = routeInternalRadiativeGains({
    radiativeZonePower: internal.radiative,
    groupAreaRatio: 1, // The supplied internal gains already belong to this group.
    ...deriveInternalGainRoutingGeometry(solar.glazingArea, Hgis, Hgmqs, context),
    eq361SurfaceLossFactor,
    context,
  });

  // Eqs. 333–335 and 338. The exterior node remains at weather temperature.
  // Put Hgei·(θei,eq−θe) on the air node only. An actually empty real-Hall
  // inlet list has zero conductance and no equivalent inlet temperature.
  const enteringAirTemperature = ventilation.equivalentTemperature;
  if (enteringAirTemperature === undefined && !(realHall &&
      ventilation.hourlyAirRenewalCoefficient === 0 && ventilation.massFlow === 0 &&
      ventilation.totalMassFlow === 0 && ventilation.enthalpyFlow === 0)) {
    throw new Error(`${context}: an absent entering-air mean requires an actually empty real-Hall stream list.`);
  }
  const enteringAirBoundaryGain = enteringAirTemperature === undefined ? watts(0)
    : VentilationCalculator.calculateEnteringAirBoundaryGain(
      ventilation.hourlyAirRenewalCoefficient, enteringAirTemperature, outdoor,
    );

  const baseFluxes: HeatFluxes = {
    φi: watts(solar.direct + internal.convective + enteringAirBoundaryGain),
    φs: watts(solar.diffuseShortwave + routed.surfaceRadiativePower),
    φmq: watts(solar.diffuseLongwave + routed.massRadiativePower),
    φsl: watts(solar.fs2 + solar.ftvc),
    φsh: solar.envelopeRadiation, // REQ-032/036, Eqs. 344–345 include cold-sky exchange.
  };
  return { solar, internal, routed, baseFluxes, enteringAirTemperature, enteringAirBoundaryGain };
}
