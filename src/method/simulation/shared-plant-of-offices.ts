/**
 * What several groups of one zone of offices or teaching share: electric heaters, tanks of hot water, lifts and solar panels (AMB-492 and AMB-493).
 * @source ✅ Annexe III Eqs. 990 to 998 (pp. 666 and 669): what a generation uses belongs to its groups by what each asks for in the hour, and by floor area
 * when none asks. Eqs. 988 and 2362: what a tank loses in the heated volume warms the groups by floor area.
 */
import type { Kelvin } from '../utils/units.js';
import type { OnCommonPlant } from './office-common-plant.js';

/** The groups beside this one, for what they share. A group that is alone has none of it. */
export interface AmongGroups {
  /** Useful area of the whole zone, m². */
  readonly zoneAreaM2: number;
  /** Useful area of all groups on the tanks and on the heaters of this one. Its own area where it shares none. */
  readonly onTanksM2: number;
  readonly onHeatersM2: number;
  /** Boilers or a heat network that serve other uses of the building too (AMB-462). */
  readonly plant?: OnCommonPlant;
  /** Under common panels: Wh of electricity for all uses in each hour, that of this group to fill in, and that of the others, which is there when all years have ended. */
  readonly panels?: { readonly own: number[]; readonly others: readonly (readonly number[])[]; /** Reference area of all that is under them, m². */ readonly areaM2: number };
}
/** What a group asks of common heaters or tanks in an hour, without what was left over from before. `on` when the season of the group asks for them. */
export interface AskOfGroup { readonly askedWh: number; readonly on: boolean }
/** At the end of an hour, when its air is known: a group tells what it asks of common equipment, and gets what all ask together. */
export interface PlantOfOfficesRequest { readonly together: { readonly of: 'TANKS' | 'HEATERS'; readonly name: string; readonly own: AskOfGroup; readonly airK: Kelvin } }

/** What all groups on it ask of common equipment, this one too. Every year asks for its tanks before its heaters. */
export function* askTogether(of: 'TANKS' | 'HEATERS', name: string, own: AskOfGroup, airK: Kelvin): Generator<PlantOfOfficesRequest, AskOfGroup, unknown> {
  return (yield { together: { of, name, own, airK } }) as AskOfGroup;
}
/** What all groups on the heaters of this name ask, for the hour of the heating. Nothing for heaters of one group. `sharedPart` is the part of the heat of these rooms that they give, all of it when it is absent. */
export function* askOfHeaters({ sharedAs, sharedPart = 1 }: { readonly sharedAs?: string; readonly sharedPart?: number }, own: AskOfGroup, airK: Kelvin): Generator<PlantOfOfficesRequest, { readonly all?: AskOfGroup }, unknown> {
  return sharedAs === undefined ? {} : { all: yield* askTogether('HEATERS', sharedAs, { ...own, askedWh: sharedPart * own.askedWh }, airK) };
}
export const allTogether = (asks: readonly AskOfGroup[]): AskOfGroup => ({ askedWh: asks.reduce((sum, { askedWh }) => sum + askedWh, 0), on: asks.some(({ on }) => on) });

/** The part of a group in what common equipment uses (Eqs. 996 and 998). */
export const partOf = (own: number, all: number, areaShare: number) => all > 0 ? own / all : areaShare;

/** How the year of one group of offices runs beside the others, and what it shares with them. */
export interface BesideGroups<Year, Result> { readonly run: (year: Year) => Result | Promise<Result>; readonly among?: AmongGroups }

/** The name of common equipment, or nothing when the group has it alone. */
export function nameOf(sharedAs: string | undefined, path: string): string | undefined {
  if (sharedAs !== undefined && (typeof sharedAs !== 'string' || sharedAs.trim() === '')) throw new Error(`${path}.sharedAs is the name of equipment that serves several groups.`);
  return sharedAs;
}
