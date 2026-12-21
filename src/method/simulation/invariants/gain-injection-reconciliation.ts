/**
 * Produced-versus-injected gain reconciliation (per hour).
 *
 * The first law balances energy at the RC nodes. A gain lost before reaching
 * those nodes would escape that check. Reconcile upstream and injected
 * powers for each group every hour, independently of diagnostics.
 *
 *   internalGainsProduced − internalGainsPreInjectionLoss ≡ internalGains
 *   solarGainsProduced                                   ≡ solarGains
 *
 * Upstream zone and group totals supply the produced powers. Only the
 * internal radiative share reaching glazing has a signed pre-injection
 * loss (Eq. 361, §5.21.3.11, AMB-040). Solar gains enter the nodes in full
 * (REQ-035/REQ-005).
 *
 * Apply the first-law tolerance to the gross power in each identity.
 * This detects missing or duplicate flows. It cannot independently verify
 * the Eq. 361 factor because the routing calculation also supplies the loss.
 */

import { getRawValue } from '../../utils/units.js';
import { energyBalanceToleranceW } from '../../validation/energy-balance-tolerance.js';
import { EnergyFlows, GainInjectionError } from '../types.js';

/** The subset of EnergyFlows the reconciliation reads. */
export type GainInjectionFlows = Pick<
  EnergyFlows,
  | 'solarGains'
  | 'solarGainsProduced'
  | 'internalGains'
  | 'internalGainsProduced'
  | 'internalGainsPreInjectionLoss'
>;

function formatW(value: number): string {
  return `${value.toFixed(3)} W`;
}

/**
 * Throw GainInjectionError when produced − declared loss ≠ injected for either
 * gain family. `subject` names what the flows aggregate (a group id or the
 * building) so the message localizes the failure.
 */
export function assertGainInjectionReconciles(
  flows: GainInjectionFlows,
  hour: number,
  subject: string
): void {
  const solarProduced = getRawValue(flows.solarGainsProduced);
  const solarInjected = getRawValue(flows.solarGains);
  const internalProduced = getRawValue(flows.internalGainsProduced);
  const internalLoss = getRawValue(flows.internalGainsPreInjectionLoss);
  const internalInjected = getRawValue(flows.internalGains);

  for (const value of [solarProduced, solarInjected, internalProduced, internalLoss, internalInjected]) {
    if (!Number.isFinite(value)) {
      throw new GainInjectionError(
        hour,
        `${subject}: non-finite gain flow in produced/injected reconciliation ` +
          `(solar produced ${solarProduced}, injected ${solarInjected}; internal produced ` +
          `${internalProduced}, pre-injection loss ${internalLoss}, injected ${internalInjected})`
      );
    }
  }
  // AMB-040 / Eq. 361: signed effective Hges can reverse this exchange.

  const internalGap = internalProduced - internalLoss - internalInjected;
  const internalTolerance = energyBalanceToleranceW(
    Math.abs(internalProduced) + Math.abs(internalLoss) + Math.abs(internalInjected)
  );
  if (Math.abs(internalGap) > internalTolerance) {
    throw new GainInjectionError(
      hour,
      `${subject}: internal gain produced ${formatW(internalProduced)} − Eq. 361 bay loss ` +
        `${formatW(internalLoss)} − injected ${formatW(internalInjected)} = ${formatW(internalGap)} ` +
        `unaccounted (tolerance ${formatW(internalTolerance)}). ` +
        (internalGap > 0
          ? 'A routing limb was dropped or a pre-injection loss was not declared.'
          : 'More was injected than produced: a limb is double-counted or a loss is overstated.')
    );
  }

  const solarGap = solarProduced - solarInjected;
  const solarTolerance = energyBalanceToleranceW(Math.abs(solarProduced) + Math.abs(solarInjected));
  if (Math.abs(solarGap) > solarTolerance) {
    throw new GainInjectionError(
      hour,
      `${subject}: solar gain produced ${formatW(solarProduced)} − injected ${formatW(solarInjected)} = ` +
        `${formatW(solarGap)} unaccounted (tolerance ${formatW(solarTolerance)}). ` +
        'No solar limb may be reduced before injection (REQ-035/REQ-005); a split fraction or a ' +
        'loss factor is being applied where the source has none.'
    );
  }
}
