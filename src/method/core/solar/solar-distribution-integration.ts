/** REQ-018. Compute solar distribution coefficients for one thermal group. */

import { calculateSolarDistribution } from './solar-distribution-calculator.js';
import { logger } from '../../utils/logger.js';
import { ThermalGroup } from '../types.js';
import { resolveGroupDailyInertia } from '../building/thermal-inertia.js';
import { squareMeters, getRawValue } from '../../utils/units.js';
import { createValidatedIntegratedCoefficients } from './validation.js';

/**
 * Minimal bay structure for solar distribution calculation.
 *
 * `groupId` is load-bearing, not descriptive metadata: Annexe III §5.21
 * Tableau 52 defines Abaies as the "surface interne totale des baies" of the
 * *group* whose thermal behaviour model is being built, alongside Atparois
 * ("… du groupe") and Amq. Without the owner on this boundary the caller can
 * only offer the whole building's bays, which silently moves Fs1 between the
 * θs and θmq nodes of every group as soon as a second group owns glazing.
 */
export interface BayForSolarDistribution {
  /** Thermal group that owns the bay (Annexe III §5.21 Tableau 52 Abaies scope) */
  groupId: string;
  area: number | { value: number; unit?: string };
}

/**
 * Minimal building structure for solar distribution calculation
 * This interface defines only the properties actually used
 */
interface BuildingForSolarDistribution {
  envelope?: {
    windows?: Array<BayForSolarDistribution>;
  };
}

/**
 * Solar distribution coefficients for 3-node model integration
 * Maps the 4-component model (fsa, frmd, frld) to 3-node model (fsa, frsd, frmd)
 */
export interface IntegratedSolarCoefficients {
  /** Fraction to air node */
  fsa: number;
  /** Fraction to surface node (combines light surfaces) */
  frsd: number;
  /** Fraction to mass node */
  frmd: number;
  /** Fraction to light surfaces (not used in 3-node, always 0) */
  frld: number;
}

/**
 * Annexe III §5.21 Tableau 52 Abaies: the total internal bay area OF THE
 * GROUP being modelled. Bays owned by any other thermal group are outside
 * this group's Eqs. 351/352 denominators and must not be summed here.
 *
 * Attribution is explicit rather than inferred: a bay with no declared owner
 * is a modelling error, not a bay that belongs to every group
 * (NO SILENT DEFAULTS). A group that genuinely owns no bay has Abaies = 0,
 * which Eqs. 351/352 handle exactly.
 */
function calculateGroupWindowArea(
  building: BuildingForSolarDistribution,
  groupId: string
): number {
  let windowArea = 0;

  if (building.envelope?.windows) {
    for (const window of building.envelope.windows) {
      if (typeof window.groupId !== 'string' || window.groupId.length === 0) {
        throw new Error(
          'Solar distribution (REQ-018) requires every bay to declare the thermal group that owns it ' +
            `(Annexe III §5.21 Tableau 52 Abaies is group-scoped); a bay reached group '${groupId}' with ` +
            `groupId ${JSON.stringify(window.groupId)}.`
        );
      }
      if (window.groupId !== groupId) {
        continue;
      }
      // Handle both raw numbers and unit objects; an invalid area is a
      // geometry error, not a zero (NO SILENT DEFAULTS)
      const areaValue = typeof window.area === 'number' ? window.area : window.area.value;
      if (!Number.isFinite(areaValue) || areaValue < 0) {
        throw new Error(
          `Solar distribution (REQ-018) requires finite non-negative bay areas; received ${String(areaValue)} m².`
        );
      }
      windowArea += areaValue;
    }
  }

  return windowArea;
}

/**
 * Get Amq value for a thermal group
 */
function getAmqForGroup(group: ThermalGroup): number {
  // Amq = Amq_surf × Agr (Annexe III §5.21.3.3 Eq. 317). Amq_surf comes from
  // resolveGroupDailyInertia, the single Tableau 52/53 gate shared with
  // Eq. 326 Hgmqs and the Eq. 320 capacity, so Eqs. 351/352 cannot end up
  // dividing by a different Amq than the RC network uses.
  // Declared zero has exact solar ratios; the coefficient producer separately
  // admits only the defined joint thermal branch. A lost positive declaration
  // must not impersonate that zero endpoint.
  const { amqSurf } = resolveGroupDailyInertia(group);
  const area = getRawValue(group.area);
  const Amq = amqSurf * area;
  if (!Number.isFinite(area) || area <= 0 || !Number.isFinite(Amq) ||
      (amqSurf > 0 && Amq === 0)) {
    throw new Error(
      `Solar distribution (REQ-018) requires representable Eq317 exchange area for group '${group.id}'; ` +
        `received Amq_surf=${amqSurf}, Agr=${area}, Amq=${Amq}.`
    );
  }
  return Amq;
}

export function getSolarDistributionCoefficients(
  building: BuildingForSolarDistribution,
  group: ThermalGroup
): Readonly<IntegratedSolarCoefficients> {
  // REQ-018 / REQ-005: Eqs. 346, 351, 352 from the group geometry. There is
  // no fixed-fraction fallback and no error swallowing: a missing building,
  // group or degenerate geometry fails fast (NO SILENT DEFAULTS).
  if (!building || !group) {
    throw new Error(
      'Solar distribution (REQ-018) requires the building envelope and the thermal group; ' +
        'fixed fsa/frsd/frmd fallbacks were removed on 2026-09-01.'
    );
  }

  const Agr = getRawValue(group.area);
  // Annexe III §5.21 Table 52 limits Abaies to this group. Counting glazing
  // from another group would shrink Atparois − Abaies and move Fs1 from θs to θmq.
  const Abaies = calculateGroupWindowArea(building, group.id);
  const Amq = getAmqForGroup(group);
  // Atparois = 4.5 × Agr (Annexe III §5.21.3.3 Eq. 313)
  const Atparois = 4.5 * Agr;

  logger.debug('Calculating geometry-based solar distribution', { Agr, Abaies, Amq, Atparois });

  const coefficients = calculateSolarDistribution({
    heavyMassArea: squareMeters(Amq),
    totalInternalSurfaceArea: squareMeters(Atparois),
    totalGlazingArea: squareMeters(Abaies),
  });

  // Map frld to frsd for the 3-node model (light surfaces → surface node)
  const frsd = coefficients.frld;
  return createValidatedIntegratedCoefficients(coefficients.fsa, frsd, coefficients.frmd);
}

/**
 * Apply solar distribution to heat fluxes
 * Distributes total solar gains to RC network nodes
 */
export function distributeSolarGains(
  totalSolarGain: number,
  coefficients: IntegratedSolarCoefficients
): {
  toAir: number;
  toSurface: number;
  toMass: number;
} {
  // Validate coefficients sum to 1 (within tolerance)
  // Note: frld is always 0 in integrated coefficients for 3-node model
  const sum = coefficients.fsa + coefficients.frsd + coefficients.frmd + coefficients.frld;
  if (Math.abs(sum - 1.0) > 0.001) {
    logger.warn('Solar distribution coefficients do not sum to 1.0', {
      coefficients,
      sum,
    });
  }

  return {
    toAir: totalSolarGain * coefficients.fsa,
    toSurface: totalSolarGain * coefficients.frsd,
    toMass: totalSolarGain * coefficients.frmd,
  };
}
