import type { UsageType } from '../building/types.js';
import { secondBlindLimit } from './gpm-families.js';
import type { SaisonGpm } from './gpm-control.js';

/**
 * ✅ REQ-024, Annexe III §5.9.3.5, Eqs. 198 to 201 (pp. 214 to 216): how far people close the screen inside against glare, as a part of
 * what the first protection leaves bare. It closes evenly with the light on the window, `etpLux` (Eq. 176), and fully from Ecl2 on.
 * In an empty room it is open, and so it is in Th-D after a hot day of the adaptive comfort period. It changes the light alone.
 * 🔧 AMB-640: that last rule holds beside a Venetian blind too.
 */
export function screenAgainstGlare({ window, usage, saisonGpm, etpLux, occupied, hotDay }: {
  readonly window: Parameters<typeof secondBlindLimit>[1], readonly usage: UsageType, readonly saisonGpm: SaisonGpm,
  readonly etpLux: number, readonly occupied: boolean, readonly hotDay: boolean
}): number {
  if (!Number.isFinite(etpLux) || etpLux < 0) throw new Error('A second protection needs the light on the window, in lux from 0 on.');
  const limit = secondBlindLimit(usage, window, saisonGpm === 'summer' ? 'summer_below' : saisonGpm);
  if (limit === undefined) throw new Error('A second protection comes beside a first one: for a window without it the text has no limit (Annexe III p. 215).');
  return occupied && !hotDay ? Math.min(1, etpLux / limit) : 0;
}
