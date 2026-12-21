import type {
  Building,
  LinearThermalBridge,
  RegulatoryReferenceSurface,
} from '../../core/building/types.js';
import { resolveBuildingRegulatoryReferenceSurface } from '../../core/building/regulatory-reference-surface.js';
import {
  getRawValue,
  wattsPerKelvin,
  wattsPerSquareMeterKelvin,
  type WattsPerKelvin,
  type WattsPerSquareMeterKelvin,
  type SquareMeters,
} from '../../utils/units.js';

/** @source ✅ Annexe IV Th-Bat §1.4.1: « exprimé avec deux chiffres significatifs ». */
const RATIO_PSI_SIGNIFICANT_FIGURES = 2;

export interface ThermalBridgeRatioResult {
  /** Sum of included linear psi*b*length terms, W/K. Point bridges are outside this ratio. */
  linearTransmission: WattsPerKelvin;
  /** Full quotient before the required presentation rounding. */
  unroundedRatioPsi: WattsPerSquareMeterKelvin;
  /** Ratio_psi expressed to two significant figures, W/(m² SREF.K). */
  ratioPsi: WattsPerSquareMeterKelvin;
  /** Preserves significant trailing zeroes, e.g. "0.10". */
  expression: string;
  referenceSurface: RegulatoryReferenceSurface;
}

/** Th-Bat §1.4.1 Formula1: divide the raw linear total, then express two significant figures. */
export function expressThermalBridgeRatio(
  linearTransmission: WattsPerKelvin,
  referenceArea: SquareMeters
): Omit<ThermalBridgeRatioResult, 'referenceSurface'> {
  if (!Number.isFinite(linearTransmission) || linearTransmission < 0 ||
      !Number.isFinite(referenceArea) || referenceArea <= 0) {
    throw new Error('Ratio_psi requires finite nonnegative linear transmission and positive finite SREF.');
  }
  const unrounded = linearTransmission / getRawValue(referenceArea);
  if (!Number.isFinite(unrounded)) {
    throw new Error('Ratio_psi linear transmission or SREF quotient overflowed.');
  }
  const expression = unrounded.toPrecision(RATIO_PSI_SIGNIFICANT_FIGURES);
  const ratioPsi = Number(expression);
  if (!Number.isFinite(ratioPsi)) {
    throw new Error('Ratio_psi overflowed when expressed with two significant figures.');
  }
  return {
    linearTransmission,
    unroundedRatioPsi: wattsPerSquareMeterKelvin(unrounded),
    ratioPsi: wattsPerSquareMeterKelvin(ratioPsi),
    expression,
  };
}

/** Validate the static input at authoring boundaries as well as at calculation. */
export function resolveThermalBridgeRatioReduction(
  bridge: Pick<LinearThermalBridge, 'id' | 'ratioPsiBoundary'>
): number | 'excluded' {
  const boundary = bridge.ratioPsiBoundary;
  if (typeof boundary !== 'object' || boundary === null || Array.isArray(boundary)) {
    throw new Error(
      `Linear bridge ${bridge.id} requires explicit ratioPsiBoundary for Annexe IV §1.4.1; ` +
        'the hourly bFactor and bridge type do not establish its static reduction.'
    );
  }
  switch (boundary.kind) {
    case 'EXTERIOR':
    case 'GROUND_CONTACT':
    case 'CRAWLSPACE':
    case 'UNHEATED_BASEMENT':
    case 'HEATED_INTERIOR':
      if ('b' in boundary) {
        throw new Error(
          `Linear bridge ${bridge.id}: ${boundary.kind} cannot carry an authored Ratio_psi b.`
        );
      }
      // §1.4.1 includes only junctions with exterior/unheated surroundings;
      // §1.3.4 also classifies ground-contact junctions as exterior.
      return boundary.kind === 'HEATED_INTERIOR' ? 'excluded' : 1;
    case 'OTHER_UNHEATED_SPACE':
      // §1.5.1 Eq.4: nonnegative Due/Diu and a positive sum give 0 <= b <= 1.
      if (!Number.isFinite(boundary.b) || boundary.b < 0 || boundary.b > 1) {
        throw new Error(
          `Linear bridge ${bridge.id} Ratio_psi b must be finite in [0, 1]; received ${boundary.b}.`
        );
      }
      return boundary.b;
    default:
      throw new Error(`Linear bridge ${bridge.id} has an unsupported ratioPsiBoundary kind.`);
  }
}

/**
 * Annexe III §13.1.3.6 / Annexe IV Th-Bat §1.4.1: Ratio_psi = sum(psi*b*l)/SREF.
 *
 * Uses all uniquely owned linear junctions of the supplied building and its
 * canonical reference surface. The static Th-Bat reduction is independent
 * of hourly transmission, solar/sky gains and the point-bridge chi terms.
 * @source ✅ Current Annexe III §13.1.3.6 Eq.440 (master capture Eq.451);
 * Annexe IV §1.3.4, §1.4.1 Formula1 and §1.5.
 */
export function calculateBuildingThermalBridgeRatio(building: Building): ThermalBridgeRatioResult {
  const { surface } = resolveBuildingRegulatoryReferenceSurface(building);
  if (!building.envelope || !Array.isArray(building.envelope.linearThermalBridges)) {
    throw new Error(
      'Ratio_psi requires the explicit linear bridge inventory for the modeled SREF scope.'
    );
  }
  const groupIds = new Set<string>();
  for (const zone of building.zones) {
    for (const group of zone.groups) {
      if (groupIds.has(group.id) || group.zoneId !== zone.id) {
        throw new Error(
          `Ratio_psi requires unique group ownership; invalid group ${group.id} in zone ${zone.id}.`
        );
      }
      groupIds.add(group.id);
    }
  }

  let linearTransmission = 0;
  const bridgeIds = new Set<string>();
  for (const bridge of building.envelope.linearThermalBridges) {
    if (bridgeIds.has(bridge.id)) {
      throw new Error(`Ratio_psi cannot count duplicate linear bridge ${bridge.id}.`);
    }
    bridgeIds.add(bridge.id);
    if (
      !Array.isArray(bridge.groupIds) ||
      bridge.groupIds.length !== 1 ||
      !groupIds.has(bridge.groupIds[0])
    ) {
      throw new Error(
        `Linear bridge ${bridge.id} requires exactly one known owning group for Ratio_psi.`
      );
    }
    // Retain the Th-B component domain from §5.19.2 (master Table50).
    if (
      !Number.isFinite(bridge.psiValue) ||
      bridge.psiValue < 0 ||
      !Number.isFinite(bridge.length) ||
      bridge.length < 0
    ) {
      throw new Error(
        `Linear bridge ${bridge.id} requires finite nonnegative psi and length for Ratio_psi.`
      );
    }
    const b = resolveThermalBridgeRatioReduction(bridge);
    if (b !== 'excluded') linearTransmission += bridge.psiValue * b * bridge.length;
  }
  if (!Number.isFinite(linearTransmission)) {
    throw new Error('Ratio_psi linear transmission or SREF quotient overflowed.');
  }
  return {
    ...expressThermalBridgeRatio(wattsPerKelvin(linearTransmission), surface.value),
    referenceSurface: surface,
  };
}
