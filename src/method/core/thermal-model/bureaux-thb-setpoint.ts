/**
 * Bureaux (usage 16) Th-B heating and cooling targets selected from the
 * conventional scenario — REQ-039.
 *
 * Annexe III ch. 15 « Immeuble de bureaux » supplies three heating and three
 * cooling setpoints (normal / arrêt de moins de 48 h / arrêt de plus de
 * 48 h = 19 / 16 / 7 °C and 26 / 30 / 30 °C; §2.1.1.3 row « Bureaux »).
 * Eq. 30 (§4.1.3.6.1) selects θ⁺ when p_ch = 1, θ⁰ when p_ch = 0 and θ⁻
 * when p_ch = −1, where p_ch(m,s,j,h) = p_ch^a(m,s) ⊗ p_ch^s(j,h) (Tableau
 * 5). The office weekly table puts the −1 state on the weekend block
 * (Friday cell 19 → Monday cell 8) and the 0 state on weekday evenings and
 * early mornings; the annual table is 1 everywhere (no vacation week).
 * §8.1.3.3.2 Eq. 803 then sets θic to that hour's θich / θifr.
 */

import {
  BUREAUX_SETPOINTS,
  getBureauxSetpointScenario,
} from '../internal-gains/bureaux-scenario.js';
import type { Celsius } from '../../utils/units.js';

/**
 * θich(h) per Eq. 30: 19 °C normal, 16 °C « arrêt de moins de 48 h »,
 * 7 °C « arrêt de plus de 48 h ». Both arguments are the LEGAL-time
 * scenario coordinate of `scenarioTime(iteration)` (§4.1.3.1 / REQ-037).
 */
export function getBureauxThBHeatingSetpoint(dayOfYear: number, hourOfDay: number): Celsius {
  switch (getBureauxSetpointScenario(dayOfYear, hourOfDay)) {
    case 1:
      return BUREAUX_SETPOINTS.heating.normal;
    case 0:
      return BUREAUX_SETPOINTS.heating.reducedShort;
    case -1:
      return BUREAUX_SETPOINTS.heating.reducedLong;
  }
}

/** θifr(h) per Eq. 30: 26 °C normal, 30 °C in both reduced states. */
export function getBureauxThBCoolingSetpoint(dayOfYear: number, hourOfDay: number): Celsius {
  switch (getBureauxSetpointScenario(dayOfYear, hourOfDay)) {
    case 1:
      return BUREAUX_SETPOINTS.cooling.normal;
    case 0:
      return BUREAUX_SETPOINTS.cooling.reducedShort;
    case -1:
      return BUREAUX_SETPOINTS.cooling.reducedLong;
  }
}
