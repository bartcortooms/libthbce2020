import { UsageType } from '../building/types.js';
import type { ThermalGroup } from '../types.js';
import { meters, type Meters } from '../../utils/units.js';

/**
 * REQ-027: Annexe III §5.13.3.2.3, amended by arrêté 6 April 2022 art.4 IV.
 * These are opening spans, not ceiling heights or zone pressure heights.
 * GENERAL explicitly declares that neither exception applies.
 *
 * DIV-005. OFFICIAL_INPUT_FILE takes a recorded Groupe/Httf value on the Annexe III
 * input table domain of 0–15 m. Use it only for comparison with that input,
 * since it bypasses Def_Httf. Model declarations apply the 1.5 m general
 * rule and the exceptions specified in §5.13.3.2.3.
 */
export type OpeningStackHeightInput =
  | { readonly kind: 'GENERAL' }
  | {
      readonly kind: 'INDIVIDUAL_HOUSING';
      /** Shared lowest-to-highest opening span of every dwelling in the group.
       * Unequal dwelling spans need a source-established aggregation, unsupported here.
       */
      readonly sharedDwellingOpeningSpan: Meters;
    }
  | {
      readonly kind: 'TALL_ROOMS';
      /** Complete inventory of opening spans of the group's tall rooms. */
      readonly roomOpeningSpans: readonly Meters[];
    }
  | {
      readonly kind: 'OFFICIAL_INPUT_FILE';
      /** `Groupe/Httf` exactly as written in the replayed official input file. */
      readonly enteredHttf: Meters;
    };

/** @source ✅ Annexe III §5.13.3.2.3: « Dans le cas général ... 1,5 m ». */
export const GENERAL_OPENING_STACK_HEIGHT = meters(1.5);
/** @source ✅ Arrêté 6 April 2022 art.4 IV: « supérieure à 4 m ». */
const EXCEPTION_THRESHOLD_M = 4;
/** @source ✅ Arrêté 6 April 2022 art.4 IV: « dans la limite de 15m maximum ». */
const MAX_OPENING_STACK_HEIGHT_M = 15;

export function resolveOpeningStackHeight(
  usage: UsageType,
  group: Pick<ThermalGroup, 'id' | 'openingStackHeight'>
): Meters {
  const context = `Group '${group.id}' openingStackHeight (§5.13.3.2.3)`;
  const input = group.openingStackHeight;
  if (input === undefined || input === null || typeof input !== 'object' || Array.isArray(input)) {
    throw new Error(`${context}: require an explicit GENERAL, INDIVIDUAL_HOUSING, TALL_ROOMS or OFFICIAL_INPUT_FILE declaration; neither zone height nor raw Def_Httf supplies it.`);
  }
  const requireExceptionSpan = (span: number): number => {
    if (!Number.isFinite(span) || span <= EXCEPTION_THRESHOLD_M) {
      throw new Error(`${context}: every exception opening span must be finite and greater than 4 m; received ${String(span)}.`);
    }
    return span;
  };
  switch (input.kind) {
    case 'GENERAL':
      if ('sharedDwellingOpeningSpan' in input || 'roomOpeningSpans' in input || 'enteredHttf' in input) {
        throw new Error(`${context}: GENERAL carries no height; it cannot discard exception spans or an entered Httf.`);
      }
      return GENERAL_OPENING_STACK_HEIGHT;
    case 'INDIVIDUAL_HOUSING':
      if (usage !== UsageType.SINGLE_FAMILY_HOUSE || 'roomOpeningSpans' in input || 'enteredHttf' in input) {
        throw new Error(`${context}: INDIVIDUAL_HOUSING requires Usage=1 and a shared dwelling span only.`);
      }
      return meters(Math.min(requireExceptionSpan(input.sharedDwellingOpeningSpan), MAX_OPENING_STACK_HEIGHT_M));
    case 'TALL_ROOMS': {
      if (!Array.isArray(input.roomOpeningSpans) || input.roomOpeningSpans.length === 0 || 'sharedDwellingOpeningSpan' in input || 'enteredHttf' in input) {
        throw new Error(`${context}: TALL_ROOMS requires a nonempty complete roomOpeningSpans inventory.`);
      }
      let smallestSpan = Infinity;
      for (const span of input.roomOpeningSpans) {
        smallestSpan = Math.min(smallestSpan, requireExceptionSpan(span));
      }
      return meters(Math.min(smallestSpan, MAX_OPENING_STACK_HEIGHT_M));
    }
    case 'OFFICIAL_INPUT_FILE': {
      if ('sharedDwellingOpeningSpan' in input || 'roomOpeningSpans' in input) {
        throw new Error(`${context}: OFFICIAL_INPUT_FILE carries the file's entered Httf only.`);
      }
      const entered = input.enteredHttf;
      // The input table's domain, [0, 15] m. Zero is admitted: the kernel's H3
      // (25 Sep 2026, a single-façade house) equals the fixed-bay result, which
      // Eq. 254 gives here too (one sector: Sors = 0; Httf 0: no stack term).
      if (typeof entered !== 'number' || !Number.isFinite(entered) || entered < 0 || entered > MAX_OPENING_STACK_HEIGHT_M) {
        throw new Error(`${context}: OFFICIAL_INPUT_FILE requires the file's entered Httf in [0, 15] m; received ${String(entered)}.`);
      }
      return meters(entered);
    }
    default:
      throw new Error(`${context}: unsupported declaration ${String((input as { kind: unknown }).kind)}.`);
  }
}
