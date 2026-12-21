/**
 * Area calculation utilities for RE2020 compliance
 * Implements net area calculations per Annexe IV
 *
 * Key principle from Annexe IV §1.3.5:
 * "Seules les dimensions intérieures doivent être utilisées pour le calcul des déperditions"
 * (Only interior dimensions should be used for heat loss calculations)
 */

import { Wall, Envelope } from './types.js';
import { squareMeters, type SquareMeters } from '../../utils/units.js';
import { orientationKey } from '../solar/orientation-conventions.js';

/** A disjoint region excluded from this explicitly owned gross wall face. */
export interface WallAreaCutout {
  readonly id: string;
  readonly area: SquareMeters;
}

/**
 * Complete interior-face partition, authored independently of a net Wall.
 * Each cutout is counted once: an opening, or a separately represented opaque
 * region such as a roller box. A combined bay cutout must not repeat its box.
 * The caller supplies ownership and non-overlap; orientation is not ownership.
 */
export interface GrossWallAreaInput {
  readonly grossArea: SquareMeters;
  readonly cutouts: readonly WallAreaCutout[];
}

function requireArea(value: unknown, context: string): SquareMeters {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new Error(`${context} must be a finite nonnegative area; received ${String(value)}.`);
  }
  return squareMeters(value);
}

/**
 * @source ✅ Annexe IV §§1.3.5/1.4.3: interior loss face and bay opening dimensions;
 *   §§3.2.5.1/3.2.6.1: separately represented bay/box regions are counted once.
 * Compute from an explicit gross face and complete disjoint cutout list.
 * No net-area fallback, inferred parent, reveal deduction or negative clamp.
 */
export function calculateNetWallArea(input: GrossWallAreaInput): SquareMeters {
  if (input === undefined || input === null) {
    throw new Error('Net wall construction requires an explicit gross face and cutout list.');
  }
  const grossArea = requireArea(input.grossArea, 'Gross wall face');
  if (!Array.isArray(input.cutouts)) {
    throw new Error('Gross wall construction requires a complete cutout list; [] explicitly declares none.');
  }
  const ids = new Set<string>();
  let totalCutoutArea = 0;
  for (const cutout of input.cutouts) {
    if (cutout === undefined || cutout === null || typeof cutout.id !== 'string' || cutout.id.trim() === '') {
      throw new Error('Each wall cutout requires an explicit nonempty identity.');
    }
    if (ids.has(cutout.id)) throw new Error(`Duplicate wall cutout '${cutout.id}'; regions must be counted once.`);
    ids.add(cutout.id);
    totalCutoutArea += requireArea(cutout.area, `Wall cutout '${cutout.id}'`);
    if (!Number.isFinite(totalCutoutArea)) throw new Error('Total wall cutout area is not finite.');
  }
  if (totalCutoutArea > grossArea) {
    // Binary64 representation only: positive summation and input encoding can
    // exceed an exactly closed decimal face by O(n·epsilon·area). This is not
    // a physical area tolerance. A number-only input cannot distinguish an
    // intentional one-ULP overrun from encoding error. Never snap positive net
    // areas or introduce an absolute floor for zero/subnormal gross faces.
    const representationAllowance =
      (Number.EPSILON * (input.cutouts.length + 1)) * totalCutoutArea;
    if (totalCutoutArea - grossArea > representationAllowance) {
      throw new Error(`Wall cutouts (${totalCutoutArea} m²) exceed the gross face (${grossArea} m²).`);
    }
    return squareMeters(0);
  }
  return squareMeters(grossArea - totalCutoutArea);
}

/**
 * @source ✅ Annexe III §5.17.2/Table48 and Eq.295 consume the opaque component
 *   area. Wall.area is already net; reporting never deducts other components.
 * A gross face alone does not establish which windows or boxes belong to it.
 */
export function calculateAllNetWallAreas(envelope: Pick<Envelope, 'walls'>): Map<string, SquareMeters> {
  const netAreas = new Map<string, SquareMeters>();
  for (const wall of envelope.walls) {
    if (wall === undefined || wall === null || typeof wall.id !== 'string' || wall.id.trim() === '') {
      throw new Error('Each net wall area requires an explicit nonempty wall identity.');
    }
    if (netAreas.has(wall.id)) throw new Error(`Duplicate wall identity '${wall.id}' in net-area report.`);
    netAreas.set(wall.id, requireArea(wall.area, `Net area of wall '${wall.id}'`));
  }
  return netAreas;
}

/**
 * Validate envelope areas for consistency
 *
 * Checks that:
 * - Explicit gross areas do not contradict net component areas
 * - In-window roller boxes refer to an existing window
 *
 * @param envelope - Building envelope to validate
 * @returns Array of warning messages (empty if all valid)
 */
export function validateEnvelopeAreas(envelope: Envelope): string[] {
  const warnings: string[] = [];

  // Check wall areas
  envelope.walls.forEach((wall) => {
    if (wall.grossArea !== undefined && wall.grossArea < wall.area) {
      warnings.push(
        `Wall ${wall.id}: gross area (${wall.grossArea} m²) < net area (${wall.area} m²)`
      );
    }

    // Window membership cannot be inferred from orientation/group. Wall.area
    // is net and may legitimately be smaller than the glazed area. Gross
    // partition validation belongs to calculateNetWallArea's explicit input.
  });

  // Check VR box associations
  if (envelope.vrBoxes) {
    envelope.vrBoxes.forEach((vrBox) => {
      if (vrBox.configuration === 'IN_WINDOW' && vrBox.windowId) {
        const window = envelope.windows.find((w) => w.id === vrBox.windowId);
        if (!window) {
          warnings.push(`VR box ${vrBox.id}: references non-existent window ${vrBox.windowId}`);
        }
      }
    });
  }

  return warnings;
}

/**
 * Calculate total VR box area for a building
 *
 * Sums all VR box areas, useful for reporting and validation.
 *
 * @param envelope - Building envelope
 * @returns Total VR box area in m²
 */
export function calculateTotalVRBoxArea(envelope: Envelope): number {
  if (!envelope.vrBoxes) return 0;

  return envelope.vrBoxes.reduce((sum, vrBox) => sum + vrBox.area, 0);
}

/**
 * Calculate total window area by orientation
 *
 * Useful for solar gain calculations and validation.
 *
 * @param envelope - Building envelope
 * @returns Map of orientation to total window area
 */
export function calculateWindowAreaByOrientation(envelope: Envelope): Map<string, number> {
  const areaByOrientation = new Map<string, number>();

  envelope.windows.forEach((window) => {
    const key = orientationKey(window.orientation);
    const current = areaByOrientation.get(key) || 0;
    areaByOrientation.set(key, current + window.area);
  });

  return areaByOrientation;
}

/**
 * Calculate effective wall U-value including thermal bridges
 *
 * This accounts for the impact of linear thermal bridges on
 * the overall wall heat transfer. The effective U-value can
 * be used for simplified calculations.
 *
 * @param wall - Wall component
 * @param psiValue - Linear thermal bridge coefficient (W/(m·K))
 * @param bridgeLength - Length of thermal bridge per m² of wall
 * @returns Effective U-value in W/(m²·K)
 */
export function calculateEffectiveWallUValue(
  wall: Wall,
  psiValue: number,
  bridgeLength: number
): number {
  // U_eff = U_wall + (ψ × L) / A
  // For typical walls, bridge length per m² might be ~0.5-1.0 m/m²
  return wall.uValue + psiValue * bridgeLength;
}

/**
 * Helper to create a summary of envelope areas
 *
 * Provides a breakdown of all area types for reporting.
 *
 * @param envelope - Building envelope
 * @returns Summary object with area breakdowns
 */
export function summarizeEnvelopeAreas(envelope: Envelope) {
  const wallArea = envelope.walls.reduce((sum, w) => sum + w.area, 0);
  const windowArea = envelope.windows.reduce((sum, w) => sum + w.area, 0);
  const floorArea = envelope.floors.reduce((sum, f) => sum + f.area, 0);
  const roofArea = envelope.roofs.reduce((sum, r) => sum + r.area, 0);
  const vrBoxArea = calculateTotalVRBoxArea(envelope);

  return {
    walls: wallArea,
    windows: windowArea,
    floors: floorArea,
    roofs: roofArea,
    vrBoxes: vrBoxArea,
    totalOpaque: wallArea + floorArea + roofArea,
    totalTransparent: windowArea,
    totalEnvelope: wallArea + windowArea + floorArea + roofArea + vrBoxArea,
  };
}
