/**
 * Representable proportional partition of one group energy to an owner share.
 *
 * Group heating callers split a fresh group request by validated owner shares: Annexe III
 * §8.1.3.1.8/§8.1.3.2 Eqs796–797 (Rat_eff), with owner weights from §8.2.4.1/.1.1 (pellet)
 * or §8.2.4.2/.2.1 (manual log).
 * A positive request and share must produce a positive allocation. Reject
 * binary64 underflow to zero so the owner's demand cannot disappear.
 * The caller validates finite nonnegative inputs. An explicit zero request
 * or zero share yields zero.
 */
import { wattHours, type WattHours } from './units.js';

export class UnrepresentablePartitionError extends Error {
  constructor(readonly path: string, readonly total: number, readonly share: number) {
    super(`${path}: positive group energy ${total} Wh times positive share ${share} underflows to 0 Wh; ` +
      'the source partition cannot be represented in binary64, so the request is refused rather than erased.');
    this.name = 'UnrepresentablePartitionError';
  }
}

export function partitionGroupEnergy(total: WattHours, share: number, path: string): WattHours {
  if (!Number.isFinite(total) || total < 0 || !Number.isFinite(share) || share < 0)
    throw new Error(`${path}: partition requires a finite nonnegative group energy and share (got ${total} Wh, share ${share}).`);
  const part = total * share;
  if (part === 0 && total > 0 && share > 0) throw new UnrepresentablePartitionError(path, total, share);
  return wattHours(part);
}
