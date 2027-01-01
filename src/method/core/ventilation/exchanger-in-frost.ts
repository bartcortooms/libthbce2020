/**
 * A heat exchanger that stops when it could freeze.
 * @source ✅ Annexe III §6.3.3.4.6.4, p. 379, Eqs. 506 and 509 to 511, and Tableau 62. Reading: AMB-168.
 */

/** ✅ Tableau 62: the lowest temperature of the stale air behind an exchanger, °C, when no other is known. Only a rotary exchanger uses electricity (`Pech`, p. 346). */
export const USUAL_FROST_LIMIT_OF_HOMES_C = 5;
export const usualFrostLimitC = ({ electricalPowerW }: { readonly electricalPowerW: number }) => electricalPowerW > 0 ? -5 : 0;

/** ✅ Eq. 506: fresh air colder than this would cool the stale air below its limit, °C. */
export const coldestFreshAirC = (limitC: number, staleC: number, efficiency: number) => staleC + (limitC - staleC) / efficiency;

export interface ExchangerInFrost {
  readonly limitC: number;
  /** Is_antigel: a coil warms the fresh air in the heating season. Outside it the exchanger stops, as without a coil. */
  readonly hasCoil: boolean;
  readonly heatingSeason: boolean;
  readonly outdoorC: number;
  /** The stale air before the exchanger. */
  readonly staleC: number;
  /** Our hypothesis EXCHANGER_RUNS_IN_FROST, for a comparison with official results: without a coil it never stops. */
  readonly runs?: boolean;
}
/** ✅ Eqs. 509 to 511: the efficiency in this hour, 0 while the exchanger stops. Its electricity stays that of Eq. 497. */
export function efficiencyInFrost(efficiency: number, { limitC, hasCoil, heatingSeason, outdoorC, staleC, runs = false }: ExchangerInFrost): number {
  if (efficiency <= 0 || (hasCoil ? heatingSeason : runs)) return efficiency;
  return outdoorC < coldestFreshAirC(limitC, staleC, efficiency) ? 0 : efficiency;
}
