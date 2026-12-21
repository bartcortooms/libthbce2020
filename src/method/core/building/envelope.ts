/**
 * Building envelope components for Th-BCE 2020
 */

import {
  Envelope,
  Wall,
  Window,
  Floor,
  Roof,
  LinearThermalBridge,
  PointThermalBridge,
  Orientation,
  EnvelopeOrientation,
  VRBox,
  WindowBareLightSource,
  WindowRevealNearMask,
} from './types.js';
import { calculateVRBoxHeatTransfer } from './vr-box.js';
import { calculateAllNetWallAreas } from './area-calculations.js';
import { orientationsEqual } from '../solar/orientation-conventions.js';
import {
  Degrees,
  SquareMeters,
  WattsPerSquareMeterKelvin,
  degrees,
} from '../../utils/units.js';
import type { OpaqueSurfaceSolarProperties } from '../solar/opaque-surface-solar.js';
import type { ExplicitAssembledBaySw, ExteriorAirBaySolarProperties } from '../solar/sw-components.js';
import {
  resolveFloorBTherm,
  resolveRoofBTherm,
  resolveWallBTherm,
  resolveWindowBTherm,
} from '../thermal-model/envelope-transmission-adapter.js';
import { resolveWindowBareLightTransmissions, validateFixedProjectionOwnership } from '../lighting/bare-bay-light-transmission.js';
import { resolveNonSolarizedBufferBay } from './non-solarized-buffer-bay.js';
import { validateMixedGroundWallBoundary } from './mixed-ground-wall.js';
import {
  validateWindowRevealAndBareBayGeometry,
  validateWindowRevealNearMask,
  validateEquivalentContourMaskOwnership,
} from '../solar/reveal-near-mask.js';

/**
 * Calculate total heat transfer coefficient for walls
 *
 * For walls adjacent to unheated spaces (isInterior = true),
 * applies temperature reduction factor (b factor) per Th-BCE rules:
 * - b factor range: -5 to 1 for non-solarized spaces
 * - HT = U × A × b
 *
 * Source: Annexe III Section on buffer spaces (espaces tampons)
 */
export function calculateWallHeatTransfer(walls: Wall[]): number {
  return walls.reduce((sum, wall) => {
    const factor = resolveWallBTherm(wall);
    return sum + wall.uValue * wall.area * factor;
  }, 0);
}

/**
 * Calculate unprotected window heat transfer (Eq.210 with Rprot=0).
 * The hourly PM blend remains owned by ModuleIntegrator.
 */
export function calculateWindowHeatTransfer(windows: Window[]): number {
  return windows.reduce((sum, window) => {
    return sum + window.uValue * window.area * resolveWindowBTherm(window);
  }, 0);
}

/**
 * Calculate total heat transfer coefficient for floors
 */
export function calculateFloorHeatTransfer(floors: Floor[]): number {
  return floors.reduce((sum, floor) => {
    const factor = resolveFloorBTherm(floor);
    return sum + floor.uValue * floor.area * factor;
  }, 0);
}

/**
 * Calculate total heat transfer coefficient for roofs
 */
export function calculateRoofHeatTransfer(
  roofs: Roof[],
  buildingId?: string
): number {
  return roofs.reduce((sum, roof) => {
    if (buildingId === undefined && roof.underAttic && roof.declaredEffectiveBoundary === undefined) {
      throw new Error(
        `Roof ${roof.id} is under an attic but its owning building id was not provided. ` +
          'The attic b-factor token owner cannot be verified.'
      );
    }
    const factor = resolveRoofBTherm(roof, buildingId);
    return sum + roof.uValue * roof.area * factor;
  }, 0);
}

/**
 * Calculate total linear thermal bridge heat transfer
 */
export function calculateLinearThermalBridgeHeatTransfer(bridges: LinearThermalBridge[]): number {
  return bridges.reduce((sum, bridge) => {
    return sum + bridge.psiValue * bridge.length;
  }, 0);
}

/**
 * Calculate total point thermal bridge heat transfer
 */
export function calculatePointThermalBridgeHeatTransfer(bridges: PointThermalBridge[]): number {
  return bridges.reduce((sum, bridge) => {
    return sum + bridge.chiValue * bridge.count;
  }, 0);
}

/**
 * Complete envelope implementation
 */
export class EnvelopeImpl implements Envelope {
  walls: Wall[];
  windows: Window[];
  floors: Floor[];
  roofs: Roof[];
  linearThermalBridges: LinearThermalBridge[];
  pointThermalBridges: PointThermalBridge[];
  vrBoxes?: VRBox[];
  q4PaSurf?: number;
  private readonly buildingId?: string;

  constructor(params?: Partial<Envelope>, buildingId?: string) {
    this.walls = params?.walls || [];
    this.windows = params?.windows || [];
    this.floors = params?.floors || [];
    this.roofs = params?.roofs || [];
    this.linearThermalBridges = params?.linearThermalBridges || [];
    this.pointThermalBridges = params?.pointThermalBridges || [];
    this.vrBoxes = params?.vrBoxes;
    this.q4PaSurf = params?.q4PaSurf;
    this.buildingId = buildingId;
  }

  /**
   * Calculate total envelope heat transfer coefficient HT
   * Count roller-shutter boxes separately under Annexe IV §3.2.6.
   * HT = Σ(U·A) + Σ(ψ·L) + Σ(χ·n) + Σ(U_vrbox·A_vrbox)
   */
  calculateTotalHeatTransfer(): number {
    return (
      calculateWallHeatTransfer(this.walls) +
      calculateWindowHeatTransfer(this.windows) +
      calculateFloorHeatTransfer(this.floors) +
      calculateRoofHeatTransfer(this.roofs, this.buildingId) +
      calculateLinearThermalBridgeHeatTransfer(this.linearThermalBridges) +
      calculatePointThermalBridgeHeatTransfer(this.pointThermalBridges) +
      calculateVRBoxHeatTransfer(this.vrBoxes || [])
    );
  }

  /**
   * Calculate heat transfer by group
   */
  calculateHeatTransferByGroup(groupId: string): number {
    let ht = 0;

    // Walls
    ht += this.walls
      .filter((w) => w.groupId === groupId)
      .reduce((sum, wall) => {
        const factor = resolveWallBTherm(wall);
        return sum + wall.uValue * wall.area * factor;
      }, 0);

    // Windows
    ht += this.windows
      .filter((w) => w.groupId === groupId)
      .reduce((sum, window) => sum + window.uValue * window.area, 0);

    // Floors
    ht += this.floors
      .filter((f) => f.groupId === groupId)
      .reduce((sum, floor) => {
        const factor = resolveFloorBTherm(floor);
        return sum + floor.uValue * floor.area * factor;
      }, 0);

    // Roofs
    ht += this.roofs
      .filter((r) => r.groupId === groupId)
      .reduce((sum, roof) => {
        if (this.buildingId === undefined && roof.underAttic && roof.declaredEffectiveBoundary === undefined) {
          throw new Error(
            `Roof ${roof.id} is under an attic but its owning building id was not provided. ` +
              'The attic b-factor token owner cannot be verified.'
          );
        }
        const factor = resolveRoofBTherm(roof, this.buildingId);
        return sum + roof.uValue * roof.area * factor;
      }, 0);

    // Linear thermal bridges (proportional distribution)
    const linearBridges = this.linearThermalBridges.filter((b) => b.groupIds.includes(groupId));
    for (const bridge of linearBridges) {
      // Distribute equally among connected groups
      ht += (bridge.psiValue * bridge.length) / bridge.groupIds.length;
    }

    // Point thermal bridges (proportional distribution)
    const pointBridges = this.pointThermalBridges.filter((b) => b.groupIds.includes(groupId));
    for (const bridge of pointBridges) {
      // Distribute equally among connected groups
      ht += (bridge.chiValue * bridge.count) / bridge.groupIds.length;
    }

    return ht;
  }

  /**
   * This area includes buried wall portions and excludes void-facing portions.
   * Exposed-air and permeability calculations require their own areas.
   */
  getExteriorWallArea(): number {
    return this.walls.reduce((sum, wall) => {
      validateMixedGroundWallBoundary(wall);
      if (wall.mixedGroundVoid !== undefined) return sum + wall.mixedGroundVoid.soilArea;
      return sum + (wall.isInterior ? 0 : wall.area);
    }, 0);
  }

  /**
   * Get total window area
   */
  getWindowArea(): number {
    return this.windows.reduce((sum, window) => sum + window.area, 0);
  }

  /**
   * Get window area by orientation
   */
  getWindowAreaByOrientation(orientation: EnvelopeOrientation): number {
    return this.windows
      .filter((w) => orientationsEqual(w.orientation, orientation))
      .reduce((sum, window) => sum + window.area, 0);
  }

  /**
   * Calculate window-to-wall ratio
   */
  getWindowToWallRatio(): number {
    const wallArea = this.getExteriorWallArea();
    const windowArea = this.getWindowArea();
    return wallArea > 0 ? windowArea / wallArea : 0;
  }

  /**
   * Get components by group
   */
  getComponentsByGroup(groupId: string): {
    walls: Wall[];
    windows: Window[];
    floors: Floor[];
    roofs: Roof[];
  } {
    return {
      walls: this.walls.filter((w) => w.groupId === groupId),
      windows: this.windows.filter((w) => w.groupId === groupId),
      floors: this.floors.filter((f) => f.groupId === groupId),
      roofs: this.roofs.filter((r) => r.groupId === groupId),
    };
  }

  /**
   * Validate envelope integrity
   */
  validate(): string[] {
    const errors: string[] = [];

    // Declared assembled U-values have the source domain [0, +infinity).
    for (const wall of this.walls) {
      if (!Number.isFinite(wall.uValue) || wall.uValue < 0) {
        errors.push(`Wall ${wall.id} has invalid U-value: ${wall.uValue}`);
      }
      if (wall.area <= 0) {
        errors.push(`Wall ${wall.id} has invalid area: ${wall.area}`);
      }
    }

    for (const window of this.windows) {
      if (!Number.isFinite(window.uValue) || window.uValue < 0) {
        errors.push(`Window ${window.id} has invalid U-value: ${window.uValue}`);
      }
      if (window.area <= 0) {
        errors.push(`Window ${window.id} has invalid area: ${window.area}`);
      }
      if (window.solarFactor !== undefined && (window.solarFactor < 0 || window.solarFactor > 1)) {
        errors.push(`Window ${window.id} has invalid solar factor: ${window.solarFactor}`);
      }
      try {
        validateFixedProjectionOwnership(window, `Window '${window.id}'`);
        if (resolveNonSolarizedBufferBay(window) === undefined) {
          if (window.bareLight === undefined) throw new Error('Explicit bareLight source is required for an exterior bay.');
          resolveWindowBareLightTransmissions({
            source: window.bareLight,
            revealNearMask: window.revealNearMask,
            nearMasks: window.baySolar?.nearMasks,
            orientation: window.orientation,
            inclination: window.inclination,
          });
          if (window.revealNearMask !== undefined) {
            validateEquivalentContourMaskOwnership(window.revealNearMask, window.baySolar?.nearMasks, `Window '${window.id}'`);
          }
        }
      } catch (error) {
        errors.push(
          `Window ${window.id} has invalid bare light source: ` +
            (error instanceof Error ? error.message : String(error))
        );
      }
      if (window.frameFactor !== undefined && (window.frameFactor < 0 || window.frameFactor > 1)) {
        errors.push(`Window ${window.id} has invalid frame factor: ${window.frameFactor}`);
      }
    }

    // Check thermal bridge values
    for (const bridge of this.linearThermalBridges) {
      if (bridge.length <= 0) {
        errors.push(`Linear bridge ${bridge.type} has invalid length: ${bridge.length}`);
      }
    }

    return errors;
  }

  /** Report the authored net opaque areas without deducting openings again. */
  calculateNetWallAreas(): Map<string, number> {
    return calculateAllNetWallAreas(this);
  }

  /**
   * Get total VR box area
   * @returns Total area of all VR boxes in m²
   */
  getTotalVRBoxArea(): number {
    if (!this.vrBoxes) return 0;
    return this.vrBoxes.reduce((sum, vrBox) => sum + vrBox.area, 0);
  }

  /** Group heat transfer including roller-shutter boxes (W/K). */
  calculateHeatTransferByGroupWithVRBoxes(groupId: string): number {
    let ht = this.calculateHeatTransferByGroup(groupId);

    // Add VR box contributions
    if (this.vrBoxes) {
      ht += this.vrBoxes
        .filter((vr) => vr.groupId === groupId)
        .reduce((sum, vrBox) => {
          const factor = vrBox.bFactor !== undefined ? vrBox.bFactor : 1;
          return sum + vrBox.uValue * vrBox.area * factor;
        }, 0);
    }

    return ht;
  }
}

/**
 * Helper to create a wall with defaults
 */
export function createWall(params: {
  id: string;
  name: string;
  area: SquareMeters;
  uValue: WattsPerSquareMeterKelvin;
  orientation: EnvelopeOrientation;
  groupId: string;
  opaqueSolar: OpaqueSurfaceSolarProperties;
  isInterior?: boolean;
  bFactor?: number;
}): Wall {
  return {
    id: params.id,
    name: params.name,
    area: params.area,
    uValue: params.uValue,
    orientation: params.orientation,
    inclination: degrees(params.orientation === Orientation.HORIZONTAL ? 0 : 90),
    opaqueSolar: params.opaqueSolar,
    groupId: params.groupId,
    isInterior: params.isInterior || false,
    bFactor: params.bFactor,
  };
}

/**
 * Helper to create a window with defaults
 */
export function createWindow(params: {
  id: string;
  name: string;
  area: SquareMeters;
  uValue: WattsPerSquareMeterKelvin;
  solarFactor: number;
  orientation: EnvelopeOrientation;
  /** Explicit inclination from horizontal; generic windows are not assumed vertical. */
  inclination: Degrees;
  groupId: string;
  /** Explicit product, declared-integrated, or unavailable bare-light source. */
  bareLight: WindowBareLightSource;
  /** Explicit separate reveal or complete contour-inclusive equivalent masks. */
  revealNearMask: WindowRevealNearMask;
  /** Complete equivalent masks require explicit empty additional near masks. */
  baySolar?: ExteriorAirBaySolarProperties;
  /** Fixed-projection requires this triple already integrated to the installation. */
  assembledSolarFactors?: ExplicitAssembledBaySw;
  /** Fixed-projection admission requires an explicit absent second protection. */
  hasSecondPM?: boolean;
}): Window {
  // Validate inputs
  if (!params.id || !params.name || !params.groupId) {
    throw new Error('id, name, and groupId are required for Window');
  }

  if (typeof params.area !== 'number' || params.area <= 0 || !isFinite(params.area)) {
    throw new Error(`Invalid window area: ${params.area}. Must be a positive finite number.`);
  }

  if (typeof params.uValue !== 'number' || params.uValue < 0 || !isFinite(params.uValue)) {
    throw new Error(
      `Invalid window U-value: ${params.uValue}. Must be a non-negative finite number.`
    );
  }

  if (typeof params.solarFactor !== 'number' || params.solarFactor < 0 || params.solarFactor > 1) {
    throw new Error(`Invalid solar factor: ${params.solarFactor}. Must be between 0 and 1.`);
  }

  const inclination = Number(params.inclination);
  if (!Number.isFinite(inclination) || inclination < 0 || inclination > 90) {
    throw new Error(
      `Invalid window inclination: ${String(params.inclination)}. ` +
        'Must be a finite angle from horizontal within [0°, 90°].'
    );
  }

  validateFixedProjectionOwnership(params, `Window '${params.id}'`);

  // Fail at construction, not in an hourly loop. ModuleIntegrator repeats
  // this shared source boundary for callers that construct Window objects directly.
  resolveWindowBareLightTransmissions({
    source: params.bareLight,
    revealNearMask: params.revealNearMask,
    nearMasks: params.baySolar?.nearMasks,
    orientation: params.orientation,
    inclination: params.inclination,
  });
  validateWindowRevealNearMask(
    params.revealNearMask,
    params.inclination,
    `Window '${params.id}'`
  );
  validateWindowRevealAndBareBayGeometry(
    params.revealNearMask,
    params.bareLight,
    `Window '${params.id}'`
  );
  validateEquivalentContourMaskOwnership(params.revealNearMask, params.baySolar?.nearMasks, `Window '${params.id}'`);

  return {
    id: params.id,
    name: params.name,
    area: params.area,
    uValue: params.uValue,
    solarFactor: params.solarFactor,
    bareLight: params.bareLight,
    revealNearMask: params.revealNearMask,
    ...(params.baySolar === undefined ? {} : { baySolar: params.baySolar }),
    ...(params.assembledSolarFactors === undefined ? {} : { assembledSolarFactors: params.assembledSolarFactors }),
    ...(params.hasSecondPM === undefined ? {} : { hasSecondPM: params.hasSecondPM }),
    orientation: params.orientation,
    inclination: params.inclination,
    groupId: params.groupId,
    frameFactor: 0.2, // Default 20% frame
  };
}
