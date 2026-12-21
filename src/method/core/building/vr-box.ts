/**
 * VR box utilities for Th-BCE 2020
 * Implements calculations from Annexe IV section 3.2.6
 *
 * VR boxes (coffres de volet roulant) are explicit Uc*Ac terms. IN_WINDOW
 * terms belong to the bay path; BEHIND_LINTEL terms belong to the opaque
 * path. The RC adapter owns that routing while these helpers report the
 * component contribution independent of path.
 */

import { VRBox, VRBoxConfiguration } from './types.js';

/**
 * Calculate total heat transfer coefficient for VR boxes
 *
 * VR boxes contribute to heat loss independently of walls.
 * For VR boxes adjacent to unheated spaces, a temperature
 * reduction factor (b factor) is applied.
 *
 * Source: Annexe IV §3.2.6
 *
 * @param vrBoxes - Array of VR box components
 * @returns Total heat transfer coefficient in W/K
 */
export function calculateVRBoxHeatTransfer(vrBoxes: VRBox[]): number {
  return vrBoxes.reduce((sum, vrBox) => {
    // Apply temperature reduction factor if specified
    // Default to 1.0 (direct to exterior) if not specified
    const factor = vrBox.bFactor !== undefined ? vrBox.bFactor : 1;

    // HT = U × A × b
    return sum + vrBox.uValue * vrBox.area * factor;
  }, 0);
}

/**
 * Validate VR box configuration
 *
 * Checks for realistic values and proper configuration.
 * Typical VR box U-values are around 1.5 W/(m²·K) and
 * areas are typically 0.2-2.0 m² per box.
 *
 * @param vrBox - VR box to validate
 * @returns Array of error messages (empty if valid)
 */
export function validateVRBox(vrBox: VRBox): string[] {
  const errors: string[] = [];

  // Validate U-value range
  if (vrBox.uValue < 0 || vrBox.uValue > 10) {
    errors.push(
      `VR box ${vrBox.id}: U-value ${vrBox.uValue} out of realistic range (0-10 W/(m²·K))`
    );
  }

  // Validate area range
  if (vrBox.area < 0 || vrBox.area > 5) {
    errors.push(`VR box ${vrBox.id}: Area ${vrBox.area} m² seems unrealistic (expected 0-5 m²)`);
  }

  // Validate configuration-specific requirements
  if (vrBox.configuration === VRBoxConfiguration.IN_WINDOW && !vrBox.windowId) {
    errors.push(`VR box ${vrBox.id}: IN_WINDOW configuration requires windowId`);
  }

  // Validate b factor if specified
  if (vrBox.bFactor !== undefined && (vrBox.bFactor < -5 || vrBox.bFactor > 1)) {
    errors.push(`VR box ${vrBox.id}: b factor ${vrBox.bFactor} out of valid range (-5 to 1)`);
  }

  return errors;
}

/**
 * Calculate VR box area based on window dimensions
 *
 * Standard VR box height is typically 0.2m (20cm) according
 * to reference cases. This is a helper function for cases
 * where VR box area needs to be calculated from window width.
 *
 * @param windowWidth - Width of the associated window in meters
 * @param boxHeight - Height of the VR box (default 0.2m)
 * @returns VR box area in m²
 */
export function calculateVRBoxArea(windowWidth: number, boxHeight: number = 0.2): number {
  return windowWidth * boxHeight;
}

/**
 * Group VR boxes by configuration type
 *
 * Useful for separate handling of in-window vs behind-lintel boxes
 * in heat transfer calculations or reporting.
 *
 * @param vrBoxes - Array of VR boxes
 * @returns Map of configuration type to VR box arrays
 */
export function groupVRBoxesByConfiguration(vrBoxes: VRBox[]): Map<VRBoxConfiguration, VRBox[]> {
  const grouped = new Map<VRBoxConfiguration, VRBox[]>();

  // Initialize with empty arrays
  Object.values(VRBoxConfiguration).forEach((config) => {
    grouped.set(config as VRBoxConfiguration, []);
  });

  // Group boxes
  vrBoxes.forEach((vrBox) => {
    const group = grouped.get(vrBox.configuration) || [];
    group.push(vrBox);
    grouped.set(vrBox.configuration, group);
  });

  return grouped;
}

/**
 * Calculate total VR box heat transfer by group
 *
 * Calculates heat transfer for VR boxes associated with a specific
 * thermal group, useful for zone-by-zone calculations.
 *
 * @param vrBoxes - Array of all VR boxes
 * @param groupId - ID of the thermal group
 * @returns Heat transfer coefficient for the group in W/K
 */
export function calculateVRBoxHeatTransferByGroup(vrBoxes: VRBox[], groupId: string): number {
  const groupBoxes = vrBoxes.filter((box) => box.groupId === groupId);
  return calculateVRBoxHeatTransfer(groupBoxes);
}
