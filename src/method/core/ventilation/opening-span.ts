import { UsageType } from '../building/types.js';
import type { ThermalGroup } from '../types.js';
import { meters, type Meters } from '../../utils/units.js';
import { EXCEPTION_THRESHOLD_M, resolveOpeningStackHeight, type OpeningStackHeightInput } from './opening-stack-height.js';

/** The lower and upper edge of a window that opens, in metres above one level. */
export interface OpeningEdges { readonly bottomM: number; readonly topM: number }

/** From the bottom of the lowest to the top of the highest opening, or undefined without one. A sum of heights can miss by its last digits. */
export function openingSpanOf(openings: readonly OpeningEdges[]): Meters | undefined {
  if (openings.length === 0) return undefined;
  const span = Math.max(...openings.map(({ topM }) => topM)) - Math.min(...openings.map(({ bottomM }) => bottomM));
  return meters(Math.round(span * 1e6) / 1e6);
}

/** Annexe III §5.13.3.2.3, p. 266, for one house: 1.5 m, or the real height where it is above 4 m (AMB-238). */
export const openingHeightOfHouse = (span: Meters | undefined): Extract<OpeningStackHeightInput, { kind: 'GENERAL' | 'INDIVIDUAL_HOUSING' }> =>
  span !== undefined && span > EXCEPTION_THRESHOLD_M ? { kind: 'INDIVIDUAL_HOUSING', sharedDwellingOpeningSpan: span } : { kind: 'GENERAL' };

/** Half of the last digit of a height that somebody gives in tenths of a metre. */
const TOLERANCE_M = 0.05;

type HeightOfGroup = Pick<ThermalGroup, 'id' | 'openingStackHeight' | 'windowSpan'>;

/** What the text asks for and what is declared, where a house has windows with known places and the two differ. */
export function openingHeightConflict(usage: UsageType, group: HeightOfGroup): { span: Meters, asked: Meters, declared: Meters } | undefined {
  const { id, openingStackHeight, windowSpan: span } = group;
  if (span === undefined || openingStackHeight === undefined || usage !== UsageType.SINGLE_FAMILY_HOUSE) return undefined;
  const asked = resolveOpeningStackHeight(usage, { id, openingStackHeight: openingHeightOfHouse(span) });
  const declared = resolveOpeningStackHeight(usage, { id, openingStackHeight });
  const agree = asked > EXCEPTION_THRESHOLD_M && declared > EXCEPTION_THRESHOLD_M
    ? Math.abs(asked - declared) <= TOLERANCE_M + 1e-9 : asked === declared;
  return agree ? undefined : { span, asked, declared };
}
