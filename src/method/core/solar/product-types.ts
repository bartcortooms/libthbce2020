import type { SwDirectional } from './sw-model.js';
import type { VenetianMatrices } from './venetian-sw.js';
import type { WithPmLightTransmissions } from '../lighting/index.js';

export interface ProductWindowData {
  // Product-source assembled Uap with PM, converted at the building boundary.
  uValueWithPM?: number;
  /**
   * REQ-028: luminous transmissions with the protection mobile in place
   * (Tlii_ap_dir, Tlid_ap_dir, Tld_ap_dif, Tlii_ap_ref, Tlid_ap_ref —
   * §5.10.3.8.1 Eq. 227–229). Product inputs with no conventional value;
   * required for non-opaque PM types when the protection deploys (volets
   * roulants are treated as opaque → 0 without declaration).
   */
  lightTransmissionsWithPM?: WithPmLightTransmissions;
  // Shortwave/longwave datasets (directional) with/without PM
  swDatasets?: SwDirectional;
  // Venetian-specific datasets
  venetian?: {
    // Angle-dependent matrices (vendor-specific or standardized)
    matrices?: VenetianMatrices | unknown;
    control?: 'suntracking' | 'fixed45' | 'manual';
    alphaSV?: number; // blade tilt (degrees)
  };
}
