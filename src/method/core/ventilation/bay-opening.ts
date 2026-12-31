/**
 * Surventilation naturelle par ouverture des baies — Th-BCE 2020 Annexe III
 * §5.13 (C_BAT_Surventilation naturelle par ouverture des baies pour le
 * confort thermique), Th-B specialization per §5.13.3.1.2.
 *
 * REQ-027: Rouv(h) = iocc(h) · Pocc · Cpr(h) · Mod_ext_man(h) · Rouv_θop_man(h)
 * (Eq. 240), with the Th-B substitutions of §5.13.3.1.2, the Cpr values of
 * Tableau 42, the Mod_ext profile of Figure 61 and the Rouv_θop hysteresis of
 * Figure 62 (both figures verified against the published diagrams).
 *
 * Flow model: Eq. 251 (non-traversant) / Eq. 252-254 (traversant, with the
 * exact two-grid Sors minimization). Constants from Tableau 41:
 * Cw = 0.001, Cst = 0.0035 m/(°C·s²), dCp = 0.75, Cd_go = 0.6,
 * Vventmax = 3 m/s, θei_seuil_bas/haut = 10/18 °C, Δθext_int(manual) = −3 °C.
 */

import { VENTILATION_CONSTANTS } from './types.js';
import type { NoiseZone } from '../building/types.js';

export type { NoiseZone } from '../building/types.js';



/**
 * Δθext_int for manual management: −3 °C ✅ (Tableau 41 / Eq. 241 — the
 * occupants keep bays open until θext exceeds θop(h−1) + 3 °C: the NEGATIVE
 * conventional value EXTENDS opening above the indoor temperature).
 */
export const DELTA_THETA_EXT_INT_MANUAL_C = -3;
/** ✅ The same for the default settings of an automatic control (Tableau 41, p. 259, and p. 264): it shuts while the outdoor air is still 2 °C colder than the rooms. */
export const DELTA_THETA_EXT_INT_AUTOMATIC_C = 2;

/**
 * Δθconf_adapt in Th-B (REQ-027). ✅ Defined only by the Th-D summer-comfort
 * fiche §13.5.3.4 Eq. 2546 («Si Mode=Th-D, Δθconf_adapt(h) = max(0 ;
 * θop_conf_ch(h) − θiifr+) … Par construction, cet écart est nul hors
 * période de confort adaptatif»), and that fiche runs only «quand Mode=4 ou
 * 5» (§13.5.3.2, Eq. 2542; Th-B is Mode 0). The Th-B value is therefore 0 °C
 * by construction — an explicit constant, not an optional parameter.
 */
export const DELTA_CONF_ADAPT_THB_C = 0;

/** θei_seuil_bas / θei_seuil_haut ✅ (Tableau 41 / Eq. 241) */
export const THETA_EI_SEUIL_BAS_C = 10;
export const THETA_EI_SEUIL_HAUT_C = 18;

/** 🔧 AMB-217: a window opens over 1 °C, as in Figure 62. Eqs. 242 and 243 print 2 °C, the start of closing. */
export const OPENING_WIDTH_C = 1;

function requireFiniteNonNegative(name: string, value: number): void {
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(
      `Invalid ${name}: ${String(value)}. Expected a finite non-negative value for §5.13 bay-opening surventilation.`
    );
  }
}

/**
 * Cpr(h) — Tableau 42 ("Valeurs de Cpr(h) en période d'occupation"):
 *
 * | expoBR    | hors saison de chauffage | en saison de chauffage(1) |
 * |           | jour 7-21h | nuit 22-6h  | jour 7-21h | nuit 22-6h   |
 * | BR1       | 1          | 1           | 0,3 (merged across both bands) |
 * | BR2/BR3   | 0,7        | 0,3         | 0,3 (same merged cell)         |
 *
 * (1) "saison de chauffage" = Saison = chauffage sans refroidissement.
 * AMB-023. The single 0,3 cell in Table 42 spans both day/night columns and both BR rows.
 * In inoccupation: Cpr(h) = 0 (spec text below Tableau 42).
 *
 * Hour bands: "Journée: hlég de 7h à 21h; Nuit: hlég de 22h à 6h" — the two
 * bands partition the 24 h (hour-of-day 7..21 and 22..6). `hourOfDay` is the
 * LEGAL start hour hlég(h) of the timestep (§4.1.3.1 / REQ-037:
 * `scenarioTime(iteration).hourOfDay`), not the UTC hour.
 */
export function computeCpr(
  hourOfDay: number,
  noiseZone: NoiseZone,
  isHeatingSeasonWithoutCooling: boolean,
  occupied: boolean
): number {
  if (
    !Number.isFinite(hourOfDay) ||
    !Number.isInteger(hourOfDay) ||
    hourOfDay < 0 ||
    hourOfDay > 23
  ) {
    throw new Error(
      `Invalid hourOfDay: ${String(hourOfDay)}. Expected an integer from 0 to 23 for Table 42 Cpr(h).`
    );
  }
  if (!['BR1', 'BR2', 'BR3'].includes(noiseZone)) {
    throw new Error(
      `Invalid noiseZone: ${String(noiseZone)}. Provide BR1, BR2, or BR3 for Table 42 Cpr(h).`
    );
  }
  if (!occupied) return 0;
  if (isHeatingSeasonWithoutCooling) return 0.3;
  const isDay = hourOfDay >= 7 && hourOfDay <= 21;
  if (noiseZone === 'BR1') return 1.0;
  return isDay ? 0.7 : 0.3;
}

/**
 * Mod_ext_man(h) in Th-B mode — Figure 61 with the §5.13.3.1.2 substitutions:
 *
 * - Outside the cooling-authorization period (Autfr,pro(j) = 0):
 *   Mod_ext_man(h) = 0 (no bay opening — this subsumes REQ-031's
 *   "windows closed in heating-only periods").
 * - In the cooling-authorization period, the Figure 61 profile:
 *   0 below θei_seuil_bas; linear ramp up to the (substituted) plateau start
 *   MIN(θiifr−1; θei_seuil_haut); plateau at 1; step down to 0 at the
 *   (substituted) upper edge MIN(θiifr−1; θop(h−1) − Δθext_int).
 *   With Δθext_int = −3 the unsubstituted edge is θop(h−1) + 3; the Th-B cap
 *   θiifr − 1 keeps bays shut once outdoor air can no longer cool the group
 *   below the cooling setpoint.
 */
export function computeModExtManualThB(
  thetaExtC: number,
  thetaOpPrevC: number,
  thetaIifrC: number,
  authorization: boolean | 'GENERAL_RULE'
): number {
  if (authorization === false) return 0;
  // GENERAL_RULE is our hypothesis WINDOWS_ALL_YEAR on a day without that authorisation: Figure 61 as p. 261 has it, without the cap of Th-B.
  const cap = authorization === 'GENERAL_RULE' ? Infinity : thetaIifrC - 1;
  const rampTop = Math.min(cap, THETA_EI_SEUIL_HAUT_C);
  const upperEdge = Math.min(cap, thetaOpPrevC - DELTA_THETA_EXT_INT_MANUAL_C);
  if (thetaExtC <= THETA_EI_SEUIL_BAS_C) return 0;
  if (thetaExtC >= upperEdge) return 0; // AMB-162: shut at exactly the limit.
  if (thetaExtC >= rampTop) return 1;
  return (thetaExtC - THETA_EI_SEUIL_BAS_C) / (rampTop - THETA_EI_SEUIL_BAS_C);
}

/**
 * Our hypothesis WINDOWS_ON_RETURN (AMB-364), as equation 345 of the 2012 method has it: nobody was there in the hour before
 * and the room cools down. The window is then open where it would open fully, half open above the lines on which it shuts, and
 * otherwise no more open than it was.
 */
export const openingOnReturn = (floor: number, ceiling: number, previous: number): number =>
  floor === 1 ? 1 : ceiling === 1 ? 0.5 : Math.min(ceiling, previous);

/**
 * Rouv_θop_man(h) — Figure 62 hysteresis on θop(h−1), Th-B rules.
 *
 * Thresholds (Eq. 242/243): θouv2 = θiifr + Δθconf_adapt ∓ 1 °C (−1 hors
 * saison de chauffage, +1 en saison de chauffage); θfer1 = θouv2 − 2;
 * θfer2 = θouv2 − 3. AMB-217: θouv1 = θouv2 − 1, as Figure 62 draws it.
 *
 * Figure 62 branches: the opening (rising) branch ramps 0→1 between θouv1
 * and θouv2 and acts as a FLOOR; the closing (falling) branch ramps 1→0
 * between θfer1 and θfer2 and acts as a CEILING; between the branches the
 * previous value is kept (hysteresis):
 *   r(h) = MIN(ceil(θ), MAX(r(h−1), floor(θ)))   (AMB-166)
 *
 * AMB-042. Section 5.13.3.1.2 sets Rouv_θop_man(h) = 0 for i_occ(h) = 0
 * and refers occupied Th-B hours to the manual algorithm. The general manual rule
 * describes 7 < hleg(h) < 23 and gives no night value. Apply the Figure 62
 * hysteresis in every occupied Th-B hour, including at night. This lets a bay
 * close when θop(h−1) falls below θfer2. Apply Table 42 Cpr and Mod_ext hourly.
 *
 * For Th-B, §13.5.3.2 sets the scope of Δθconf_adapt, which is zero here.
 * Section 5.13.3.1.2 changes only Mod_ext_man and the occupancy condition, so
 * Eqs. 242 and 243 retain the term. In Th-D, Eq. 2546 supplies its value.
 */
export function computeRouvThetaOpManualThB(params: {
  thetaOpPrevC: number;
  prevRatio: number;
  occupied: boolean;
  thetaIifrC: number;
  isHeatingSeasonWithoutCooling: boolean;
  /** Our hypothesis WINDOWS_ALL_YEAR: how far above the cooling setpoint a window is fully open in the heating season. Eq. 243 has 1 °C, also for the lines on which it shuts (AMB-530). */
  heatingSeasonRiseC?: number;
  /** Our hypothesis WINDOWS_ON_RETURN (AMB-364): people come home to a room that cools down. */
  returnToCoolingRoom?: boolean;
}): number {
  const { thetaOpPrevC, occupied, thetaIifrC, isHeatingSeasonWithoutCooling, heatingSeasonRiseC = 1, prevRatio } = params;
  if (!occupied) return 0; // Th-B: Rouv_θop_man(h) = 0 si i_occ(h) = 0
  // AMB-042. « Sinon » means every occupied hour, day or night, runs
  // the Figure 62 hysteresis; there is no night carry-over.

  const thetaOuv2 = isHeatingSeasonWithoutCooling
    ? thetaIifrC + DELTA_CONF_ADAPT_THB_C + heatingSeasonRiseC // Eq. 243
    : thetaIifrC + DELTA_CONF_ADAPT_THB_C - 1; // Eq. 242
  const thetaOuv1 = thetaOuv2 - OPENING_WIDTH_C;
  const thetaFer1 = isHeatingSeasonWithoutCooling ? thetaIifrC - 1 : thetaOuv2 - 2;
  const thetaFer2 = thetaFer1 - 1;

  // Rising branch (floor)
  let floor: number;
  if (thetaOpPrevC <= thetaOuv1) floor = 0;
  else if (thetaOpPrevC >= thetaOuv2) floor = 1;
  else floor = (thetaOpPrevC - thetaOuv1) / (thetaOuv2 - thetaOuv1);

  // Falling branch (ceiling)
  let ceil: number;
  if (thetaOpPrevC <= thetaFer2) ceil = 0;
  else if (thetaOpPrevC >= thetaFer1) ceil = 1;
  else ceil = (thetaOpPrevC - thetaFer2) / (thetaFer1 - thetaFer2);

  return params.returnToCoolingRoom ? openingOnReturn(floor, ceil, prevRatio) : Math.min(ceil, Math.max(prevRatio, floor));
}

/** A direction this near to a limit stands on it: a calculated angle of 45° can come out as 45.00001. The fast calculation has the same figure. */
const ON_THE_LIMIT_DEG = 1e-4;
const sectorAt = (degrees: number): number => Math.floor((((degrees % 360) + 360) % 360) / 90) % 4;

/**
 * Sors(h) — Eq. 252/253: equivalent cross-ventilation area. Openings are
 * grouped by orientation into four 90°-wide sectors; the computation is done
 * for two cardinal grids shifted by 45° (N-E-S-O and NE-SE-SO-NO) and the
 * SMALLER Sors is retained. Roof bays (β < 60°) are conventionally leeward
 * and excluded from the grouping (they still count in Aouv).
 *
 * @param openings azimuth in degrees FROM NORTH (0=N, 90=E, ...), absent for a
 *   flat window without a direction, which then has no sector (AMB-622), tilt in
 *   degrees (90 = vertical), area = equivalent opening area Aouv_b (m²).
 * @param limitInSectorBefore our own hypothesis WIND_SECTOR_LIMIT (AMB-520),
 *   for a comparison only: ref−45 < azimuth ≤ ref+45.
 * @param roofWindowsInSectors our own hypothesis ROOF_WINDOWS_IN_WIND_SECTORS
 *   (AMB-622), for a comparison only: windows below 60° have a sector too.
 */
export function computeSors(
  openings: Array<{ azimuthDeg?: number | undefined; tiltDeg: number; areaM2: number }>,
  limitInSectorBefore = false,
  roofWindowsInSectors = false
): number {
  for (const [index, opening] of openings.entries()) {
    requireFiniteNonNegative(`openings[${index}].areaM2`, opening.areaM2);
    if (opening.azimuthDeg === undefined ? !(opening.tiltDeg < 60) : !Number.isFinite(opening.azimuthDeg)) {
      throw new Error(
        `Invalid openings[${index}].azimuthDeg: ${String(opening.azimuthDeg)}. Expected a finite azimuth for Eq. 252/253.`
      );
    }
    if (!Number.isFinite(opening.tiltDeg)) {
      throw new Error(
        `Invalid openings[${index}].tiltDeg: ${String(opening.tiltDeg)}. Expected a finite tilt for Eq. 252/253.`
      );
    }
  }
  const aouvTotal = openings.reduce((s, o) => s + o.areaM2, 0);
  requireFiniteNonNegative('Aouv', aouvTotal);
  if (aouvTotal === 0) return 0;

  const sorsForGrid = (offsetDeg: number): number => {
    const sectors = [0, 0, 0, 0];
    let shift: number | undefined;
    for (const o of openings) {
      // 🔧 AMB-031. Follow the prose and Eq. 252, which group β ≥ 60° and
      // treat roof bays as leeward. Eq. 253 prints β < 60°, which would
      // force Sors = 0 for buildings with only facade bays and remove wind effects.
      if (o.tiltDeg < 60 && !roofWindowsInSectors) continue; // roof bays: conventionally leeward
      if (o.areaM2 === 0 || o.azimuthDeg === undefined) continue;
      // Sector n such that azimuth ∈ [ref−45, ref+45) with ref = offset + n·90
      const past = o.azimuthDeg - offsetDeg + 45;
      let n = sectorAt(past);
      if (limitInSectorBefore) {
        // Counted from the first window, so that façades at right angles keep the order of the sum and so its last digits.
        const before = sectorAt(past - ON_THE_LIMIT_DEG);
        shift ??= n - before;
        n = (before + shift + 4) % 4;
      }
      sectors[n] += o.areaM2;
    }
    let sum = 0;
    for (const aouvN of sectors) {
      if (aouvN <= 0) continue;
      const rest = aouvTotal - aouvN;
      if (rest <= 0) continue; // single-sector configuration: no cross term
      sum += 1 / Math.sqrt(1 / (aouvN * aouvN) + 1 / (rest * rest));
    }
    return sum / 4;
  };

  return Math.min(sorsForGrid(0), sorsForGrid(45));
}

/**
 * Q_v,surv,ouv (m³/h) — Eq. 251 (non-traversant) / Eq. 254 (traversant).
 *
 * @param aouvM2 total equivalent opening area Aouv(h) (m²)
 * @param sorsM2 Sors(h) from computeSors (traversant only)
 * @param vventCMs local wind speed Vvent,c(h) (m/s)
 * @param httfM stack height (m)
 * @param dThetaK |θext(h) − θi,fin(h−1)| (K)
 * @param traversant δtrav_surv (Tableau 43: conventional 1 for maison
 *   individuelle; 0 for enseignement/bureaux; project data for collectif)
 */
export function computeSurventilationFlow(
  aouvM2: number,
  sorsM2: number,
  vventCMs: number,
  httfM: number,
  dThetaK: number,
  traversant: boolean
): number {
  requireFiniteNonNegative('Aouv', aouvM2);
  requireFiniteNonNegative('Sors', sorsM2);
  requireFiniteNonNegative('Vvent,c', vventCMs);
  requireFiniteNonNegative('Httf', httfM);
  requireFiniteNonNegative('delta theta', dThetaK);
  if (httfM > 15) {
    throw new Error(
      `Invalid Httf: ${String(httfM)}. Annexe III §5.13.3.2.3 requires Httf in the 0-15 m domain.`
    );
  }
  if (aouvM2 === 0) return 0;
  const cst = VENTILATION_CONSTANTS.STACK_COEFF_CST;
  const stackTerm = (aouvM2 / 2) * Math.sqrt(cst * httfM * dThetaK);
  if (traversant) {
    // Eq. 254: MAX(wind cross-flow; stack flow) — wind capped at Vventmax.
    const cappedWind = Math.min(vventCMs, VENTILATION_CONSTANTS.MAX_WIND_SPEED_VVENTMAX);
    const windTerm =
      VENTILATION_CONSTANTS.DISCHARGE_COEFF_WINDOW *
      sorsM2 *
      cappedWind *
      Math.sqrt(VENTILATION_CONSTANTS.WIND_PRESSURE_DIFF_COEFF);
    return 3600 * Math.max(windTerm, stackTerm);
  }
  // Eq. 251: (Aouv/2) · sqrt(MAX(Cw·V²; Cst·Httf·Δθ)) — wind NOT capped.
  const windTermSq = VENTILATION_CONSTANTS.WIND_COEFF_CW * vventCMs * vventCMs;
  const stackTermSq = cst * httfM * dThetaK;
  return 3600 * (aouvM2 / 2) * Math.sqrt(Math.max(windTermSq, stackTermSq));
}
