/**
 * REQ-025: Partition of SYSTEM radiative power between the surface (θs) and
 * mass (θmq) nodes, net of the share lost through the bays.
 *
 * @source ✅ Annex III §5.21.3.14, Eq. (372):
 *   φsys-rad-s = frs · φsys-rad
 *   φsys-rad-m = frm · φsys-rad
 * @source ✅ Annex III Eq. (350): frm = Amq / Atparois
 * @source 🔧 AMB-040. No 2020 equation gives the value
 *   of frs. Its §5.21.2 definition is « Part radiative des apports internes
 *   récupéré au nœud de température θs », and the only printed operation that
 *   carries θl-surface flux onto θs is the Eq. 361 deduction « en déduisant
 *   des flux sur la surface interne des baies la part perdue au travers de
 *   celle-ci ». The Th-BCE 2012 predecessor prints the value explicitly,
 *   Eq. 488: frs = (A_tgroupe − A_m − Hg_es/h_is)/A_tgroupe, and applies it to
 *   the emission in Eq. 511 (the ancestor of Eq. 372). Hence
 *     frs = 1 − frm − Hges / (his · Atparois).
 *   The remainder, bayLossShare = Hges/(his·Atparois), is lost through the
 *   glazing. It is returned explicitly so that callers account it as a loss,
 *   not as a missing limb:
 *     frs + frm + bayLossShare = 1.
 *   The rejected gross alternative is frs = 1 − frm (see AMB-040).
 *
 * This split applies BOTH to:
 *  - the behavior-matrix radiative test case (0; 10 W/m²) of §5.21.3.14, and
 *  - the injection of the actual emitted system radiative power into the RC
 *    network (Eq. 366/367 add φsys-rad-s / φsys-rad-m to the node balances).
 * Characterization and injection MUST use the same split, otherwise the
 * behavior line no longer describes the applied power and setpoint offsets
 * appear (REQ-015).
 *
 * The solar distribution coefficients (frsd/frmd) SHALL NOT be used here —
 * they route solar flux only (REQ-025).
 *
 * Amq and Atparois are recovered exactly from the heat-transfer coefficients,
 * inverting the spec equations they were built from:
 *   Hgmqs = his × Amq                  (Eq. 326) → Amq = Hgmqs / his
 *   Hgis  = Atparois/(1/hci − 1/his)   (Eq. 323) → Atparois = Hgis × (1/hci − 1/his)
 * Hges is the hour's bay conductance (Eq. 341), the same value the Eq. 361
 * internal-gain routing uses.
 */

import type { HeatTransferCoefficients } from '../types.js';
import { THERMAL_CONSTANTS } from '../../utils/constants.js';
import { getRawValue } from '../../utils/units.js';

export interface SystemRadiativeSplit {
  /** Fraction of system radiative power to the surface node θs (Eq. 372) */
  frs: number;
  /** Fraction of system radiative power to the mass node θmq (Eq. 372) */
  frm: number;
  /**
   * Fraction of system radiative power lost through the bays (AMB-040 net
   * reading of frs): Hges / (his · Atparois). frs + frm + bayLossShare = 1.
   */
  bayLossShare: number;
}

/**
 * Derive frs/frm/bayLossShare from the group's heat-transfer coefficients.
 * REQ-025: fails fast when Atparois cannot be recovered (non-positive Hgis),
 * when Amq is not finite and non-negative, or when the derived shares are
 * non-finite. Equivalent exchange area may exceed Atparois: retain the
 * signed net shares and the explicit signed bay exchange without clamping.
 */
export function deriveSystemRadiativeSplit(
  coefficients: HeatTransferCoefficients
): SystemRadiativeSplit {
  // his = hci + hrs = 9.1 W/(m²·K) ✅ (internal surface exchange, Annex III §5.21.3.4)
  const his = THERMAL_CONSTANTS.his;
  const Amq = getRawValue(coefficients.Hgmqs) / his;
  const Atparois =
    getRawValue(coefficients.Hgis) * (1 / THERMAL_CONSTANTS.hci - 1 / his);

  if (!isFinite(Atparois) || Atparois <= 0) {
    throw new Error(
      `REQ-025: Atparois must be positive to partition system radiative power ` +
        `(derived Atparois=${Atparois} from Hgis=${getRawValue(coefficients.Hgis)} W/K)`
    );
  }
  if (!Number.isFinite(Amq) || Amq < 0) {
    throw new Error(`REQ-025: Amq must be finite and non-negative (derived Amq=${Amq} m²)`);
  }

  const hges = getRawValue(coefficients.Hges);
  if (!Number.isFinite(hges)) {
    throw new Error(
      `REQ-025/AMB-040: Hges must be finite to derive the system ` +
        `radiative bay-loss share (received Hges=${hges} W/K)`
    );
  }

  const frm = Amq / Atparois;
  // 🔧 AMB-040: signed bay exchange of φsys-rad; negative Hges reverses
  // the exchange. The original net election remains an assumption. The
  // Eq. 361 deduction applied to the bay share Abaies/Atparois (Abaies cancels).
  const bayLossShare = hges / (his * Atparois);
  const frs = 1 - frm - bayLossShare; // frs + frm + bayLossShare = 1 by construction
  if (!Number.isFinite(frm) || !Number.isFinite(bayLossShare) || !Number.isFinite(frs)) {
    throw new Error(
      `REQ-025/AMB-040: system radiative shares must be finite ` +
        `(frs=${frs}, frm=${frm}, bayLossShare=${bayLossShare})`
    );
  }
  return { frs, frm, bayLossShare };
}
