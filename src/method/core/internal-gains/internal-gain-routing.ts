/**
 * Group-level routing of radiative internal gains for the Th-B annual path.
 *
 * REQ-035 / AMB-040: Annexe III §5.21.3.9 Eqs. 347–350 print the bay share
 * (Abaies / Atparois) and the mass share (Amq / Atparois) of the radiative
 * internal power. The light-partition share (Atparois − Amq − Abaies) /
 * Atparois belongs to node θl by the §5.21.1 definition («agglomération de
 * la température de surface des baies (θlb) et de celle des parois
 * séparatives internes … (θla)») and is injected at θs undiminished; only the
 * bay limb carries the Eq. 361 glazing-loss factor (§5.21.3.11: «en déduisant
 * des flux sur la surface interne des baies la part perdue»).
 */

import type { Power } from '../../utils/units.js';
import { getRawValue, watts } from '../../utils/units.js';
import { THERMAL_CONSTANTS } from '../../utils/constants.js';

export interface InternalGainRoutingInput {
  radiativeZonePower: Power;
  groupAreaRatio: number;
  glazingAreaM2: number;
  heavyMassAreaM2: number;
  totalInternalSurfaceAreaM2: number;
  eq361SurfaceLossFactor: number;
  context: string;
}

export interface RoutedInternalGains {
  /** Zone radiative power scaled once by the group area ratio (P_rad). */
  radiativeGroupPower: Power;
  /** Eq. 347/349 bay limb before the Eq. 361 loss: P_rad · Abaies / Atparois. */
  rawBayRadiativePower: Power;
  /** AMB-040 light-partition limb: P_rad · (Atparois − Amq − Abaies) / Atparois. */
  lightPartitionRadiativePower: Power;
  /** Eq. 361 share of the bay limb re-emitted through the glazing (a loss). */
  bayLossRadiativePower: Power;
  /** Flux injected at θs: bay limb × Eq. 361 factor + light-partition limb. */
  surfaceRadiativePower: Power;
  /** Eq. 348/350 mass limb: P_rad · Amq / Atparois. */
  massRadiativePower: Power;
}

export interface InternalGainRoutingGeometry {
  glazingAreaM2: number;
  heavyMassAreaM2: number;
  totalInternalSurfaceAreaM2: number;
}

function requireFiniteNonNegative(value: number, name: string, context: string): void {
  if (!Number.isFinite(value) || value < 0) {
    throw new RangeError(`${context}: ${name} must be finite and non-negative; received ${value}.`);
  }
}

/**
 * Recover the Eq. 349/350 areas from the same group coefficients that drive
 * the annual RC calculation: Eq. 323 gives Atparois through Hgis and Eq. 326
 * gives Amq through Hgmqs. Internal gains retain their separate raw bay
 * and light limbs; the system emitter helper returns a net surface share.
 */
export function deriveInternalGainRoutingGeometry(
  glazingAreaM2: number,
  hgisWPerK: number,
  hgmqsWPerK: number,
  context: string
): InternalGainRoutingGeometry {
  requireFiniteNonNegative(glazingAreaM2, 'Eq. 349 Abaies', context);
  if (!Number.isFinite(hgisWPerK) || hgisWPerK <= 0) {
    throw new RangeError(`${context}: Eq. 323 Hgis must be finite and positive; received ${hgisWPerK} W/K.`);
  }
  requireFiniteNonNegative(hgmqsWPerK, 'Eq. 326 Hgmqs', context);

  const totalInternalSurfaceAreaM2 =
    hgisWPerK * (1 / THERMAL_CONSTANTS.hci - 1 / THERMAL_CONSTANTS.his);
  const heavyMassAreaM2 = hgmqsWPerK / THERMAL_CONSTANTS.his;

  return {
    glazingAreaM2,
    heavyMassAreaM2,
    totalInternalSurfaceAreaM2,
  };
}

/**
 * Route one zone's radiative internal gain into one thermal group: bay limb
 * (Eq. 349, reduced by Eq. 361), light-partition limb (AMB-040, to θs), and
 * mass limb (Eq. 350). Every watt of P_rad is accounted for except the Eq. 361
 * bay loss, which is returned explicitly so a produced-versus-injected
 * reconciliation can be added without re-deriving it.
 */
export function routeInternalRadiativeGains(input: InternalGainRoutingInput): RoutedInternalGains {
  const radiativeZonePower = getRawValue(input.radiativeZonePower);
  const {
    groupAreaRatio,
    glazingAreaM2,
    heavyMassAreaM2,
    totalInternalSurfaceAreaM2,
    eq361SurfaceLossFactor,
    context,
  } = input;

  requireFiniteNonNegative(radiativeZonePower, 'radiative zone power', context);
  if (!Number.isFinite(groupAreaRatio) || groupAreaRatio <= 0) {
    throw new RangeError(`${context}: group area ratio must be finite and positive; received ${groupAreaRatio}.`);
  }
  requireFiniteNonNegative(glazingAreaM2, 'Eq. 349 Abaies', context);
  requireFiniteNonNegative(heavyMassAreaM2, 'Eq. 350 Amq', context);
  if (!Number.isFinite(totalInternalSurfaceAreaM2) || totalInternalSurfaceAreaM2 <= 0) {
    throw new RangeError(
      `${context}: Eq. 349/350 Atparois must be finite and positive; received ${totalInternalSurfaceAreaM2} m².`
    );
  }
  if (totalInternalSurfaceAreaM2 - glazingAreaM2 <= 0) {
    throw new RangeError(`${context}: Atparois − Abaies must be positive.`);
  }
  if (!Number.isFinite(eq361SurfaceLossFactor) || eq361SurfaceLossFactor < 0) {
    throw new RangeError(
      `${context}: Eq. 361 surface loss factor must be finite and non-negative (signed Hges can yield a factor above 1); received ${eq361SurfaceLossFactor}.`
    );
  }

  const radiativeGroupPower = radiativeZonePower * groupAreaRatio;
  const rawBayRadiativePower = radiativeGroupPower * glazingAreaM2 / totalInternalSurfaceAreaM2;
  const massRadiativePower = radiativeGroupPower * heavyMassAreaM2 / totalInternalSurfaceAreaM2;
  // AMB-040: the θla share of node θl (§5.21.1); no exterior conductance, no loss.
  const lightPartitionRadiativePower =
    radiativeGroupPower *
    (totalInternalSurfaceAreaM2 - heavyMassAreaM2 - glazingAreaM2) /
    totalInternalSurfaceAreaM2;
  const bayLossRadiativePower = rawBayRadiativePower * (1 - eq361SurfaceLossFactor);
  const surfaceRadiativePower =
    rawBayRadiativePower * eq361SurfaceLossFactor + lightPartitionRadiativePower;
  if (![radiativeGroupPower, rawBayRadiativePower, massRadiativePower,
    lightPartitionRadiativePower, bayLossRadiativePower, surfaceRadiativePower].every(Number.isFinite)) {
    throw new RangeError(`${context}: routed internal radiative powers must be finite.`);
  }

  return {
    radiativeGroupPower: watts(radiativeGroupPower),
    rawBayRadiativePower: watts(rawBayRadiativePower),
    lightPartitionRadiativePower: watts(lightPartitionRadiativePower),
    bayLossRadiativePower: watts(bayLossRadiativePower),
    surfaceRadiativePower: watts(surfaceRadiativePower),
    massRadiativePower: watts(massRadiativePower),
  };
}
