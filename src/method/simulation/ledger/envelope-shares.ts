import type { Building } from '../../core/building/types.js';
import { orientationKey } from '../../core/solar/orientation-conventions.js';
import type { AttributedEnvelopeTransmissionComponent } from '../../core/thermal-model/envelope-transmission-adapter.js';
import {
  calculateBayTransmission,
  calculateLinearBridgeTransmission,
  calculateOpaqueTransmission,
} from '../../core/thermal-model/envelope-transmission.js';
import { getRawValue } from '../../utils/units.js';

export interface EnvelopeElement<Component> {
  id: string;
  component: Component;
  bayIndex?: number;
  orientation?: string;
  conductanceWK: number;
}

/**
 * Static per-element conductances used by the ledgers to decompose group
 * transmission flows. Only solarized buffers need the shares rebuilt for
 * each hour's projected conductances. Observation only.
 */
export interface EnvelopeShares {
  /** Eq. 210 bay-path terms (windows + IN_WINDOW VR boxes); sum = static Hges (Eq. 341). */
  bays: EnvelopeElement<'window' | 'vr-box'>[];
  /** Eq. 295 opaque + Eqs. 304/307 bridge terms; sum = HTH feeding Eq. 339 Hgem. */
  opaque: EnvelopeElement<'wall' | 'roof' | 'floor' | 'vr-box' | 'thermal-bridge'>[];
  opaqueTotalWK: number;
}

/**
 * Reuses the exact production Eq. 210/295/304 term calculators, the same
 * inputs the RC coefficients are assembled from, so per-element shares sum
 * to the group coefficients by construction.
 */
export function envelopeShares(
  envelope: Building['envelope'],
  groupId: string,
  components: readonly AttributedEnvelopeTransmissionComponent[],
): EnvelopeShares {
  const bays: EnvelopeShares['bays'] = [];
  const opaque: EnvelopeShares['opaque'] = [];
  let opaqueTotalWK = 0;
  for (const component of components) {
    if (component.kind === 'bay') {
      const conductanceWK = getRawValue(calculateBayTransmission(component));
      if (component.family === 'window') {
        const window = envelope.windows[component.bayIndex];
        if (window === undefined || window.id !== component.id || window.groupId !== groupId) {
          throw new Error(
            `Ledger statics: envelope.windows[${component.bayIndex}] does not match bay ${component.id} in group ${groupId}.`
          );
        }
        bays.push({
          id: component.id,
          component: component.family,
          bayIndex: component.bayIndex,
          orientation: orientationKey(window.orientation),
          conductanceWK,
        });
      } else {
        bays.push({ id: component.id, component: component.family, conductanceWK });
      }
    } else if (component.kind === 'opaque') {
      const conductanceWK = getRawValue(calculateOpaqueTransmission(component));
      opaque.push({ id: component.id, component: component.family, conductanceWK });
      opaqueTotalWK += conductanceWK;
    } else {
      const conductanceWK = getRawValue(calculateLinearBridgeTransmission(component));
      opaque.push({ id: component.id, component: 'thermal-bridge', conductanceWK });
      opaqueTotalWK += conductanceWK;
    }
  }
  return { bays, opaque, opaqueTotalWK };
}
