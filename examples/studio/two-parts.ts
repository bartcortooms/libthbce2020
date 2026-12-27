// A block of flats that is calculated in two parts: air crosses the flats of the first and not those of the second. Bbio
// and Cep are of the building, DH is of each part. Its declaration has the envelope of the whole, and beside it each part
// as a building of its own with its equipment, where that can be calculated.
import { compileBioclimatic, compileDeclaration } from '../../dist/index.js'
import { L } from './i18n.ts'
import type { BioclimaticDeclaration, Climate, Study, StudyDeclaration } from '../../dist/index.js'
import type { AnnualReport, OpenedStudy, Part, Run } from './types.ts'

/** The first part is always the one that air crosses in winter. */
export interface TwoParts extends BioclimaticDeclaration {
  parts: readonly (StudyDeclaration | null)[]
}
// How many parts there are, and what they are called, is only said here.
export const bothParts: readonly Part[] = [0, 1]
export const partNames = (part: Part) =>
  part === 0
    ? {
        title: L('Partie traversante', 'Cross-ventilated part'),
        short: L('traversante', 'cross-ventilated'),
        the: L('la partie traversante', 'the cross-ventilated part'),
        of: L('de la partie traversante', 'of the cross-ventilated part')
      }
    : {
        title: L('Partie non traversante', 'Part not cross-ventilated'),
        short: L('non traversante', 'not cross-vent.'),
        the: L('la partie non traversante', 'the part that is not cross-ventilated'),
        of: L('de la partie non traversante', 'of the part that is not cross-ventilated')
      }
/** Two zones that each have one DH: one that air crosses and one that it does not. With several groups each group has a DH. */
export const hasTwoParts = ({ building: { zones } }: Pick<BioclimaticDeclaration, 'building'>) =>
  zones.length === bothParts.length && zones.every(({ groups }) => groups.length === 1)
export const isTwoParts = (house: unknown): house is TwoParts => Array.isArray((house as Partial<TwoParts>)?.parts)
export const isCrossed = ({ building: { zones } }: Pick<BioclimaticDeclaration, 'building'>) =>
  zones[0].infiltrationGeometry?.winterTraversant === true

/** Both parts and the whole, ready for their year. Throws what the library refuses. */
export function prepareParts(house: TwoParts, climate: Climate): { whole: Study; parts: (Study | undefined)[] } {
  const { parts, ...envelope } = house
  if (parts.length !== bothParts.length || parts.some((part, i) => part && isCrossed(part) !== (i === 0)))
    throw new Error('A building in two parts has one that air crosses, and then one that it does not.')
  return {
    whole: compileBioclimatic(envelope as BioclimaticDeclaration, climate),
    parts: parts.map(part => (part ? compileDeclaration(part, climate) : undefined))
  }
}

// ---- A calculated year
const seen = new WeakMap<Run, Partial<Record<Part, Run>>>()
/** The year of one part, as the pictures and accounts of DH take it. The same one each time, so that it can be compared. */
export function yearOfPart(run: Run, part: Part): Run {
  const known = seen.get(run) ?? {}
  seen.set(run, known)
  const own = run.parts?.[part],
    house = (run.house as TwoParts).parts[part]
  return (known[part] ??= {
    ...run,
    parts: undefined,
    whole: run,
    part,
    house: { ...(house ?? (run.house as TwoParts)), part } as unknown as Run['house'],
    report: { ...run.report, dh: undefined, ...own?.report } as AnnualReport,
    curves: { ...own?.curves }
  })
}
/** The part with the highest DH of some values, one for each part. */
export function highest(values: readonly (number | undefined)[] = []): Part | undefined {
  const [first, second] = values
  if (first === undefined && second === undefined) return
  return (second ?? -1) > (first ?? -1) ? 1 : 0
}

// ---- A study
/** One part of a study, as if its file described no other. */
export const partOfStudy = (study: OpenedStudy, part: Part): OpenedStudy =>
  study.parts ? { ...study, ...study.parts[part], parts: undefined } : study
export interface Printed {
  value: number | undefined
  limit: number | undefined
}
/** The DH that the file gives for each part. */
export const printedParts = ({ parts = [] }: Pick<OpenedStudy, 'parts'>): Printed[] =>
  parts.map(({ last }) => {
    const { dh, dhMax } = last.report.fileResults ?? {}
    return { value: dh, limit: dh !== undefined && dhMax! > 0 ? dhMax : undefined }
  })
/**
 * The part that comes closest to its own ceiling, or exceeds it the most. `why` says what sets it apart: its DH is the
 * highest, only its share of the ceiling is, both are the same, or the file gives no other.
 */
export interface Nearest {
  part: Part
  why: 'highest' | 'share' | 'same' | 'only'
}
export function nearestOf(list: readonly Printed[]): Nearest | undefined {
  const values = list.map(({ value }) => value),
    top = highest(values)
  if (top === undefined) return
  const [a, b] = list as [Printed, Printed]
  if (a.value === undefined || b.value === undefined) return { part: top, why: 'only' }
  if (a.value === b.value && a.limit === b.limit) return { part: 0, why: 'same' }
  if (a.limit === undefined || b.limit === undefined)
    return { part: top, why: a.value === b.value ? 'same' : 'highest' }
  const part = b.value / b.limit > a.value / a.limit ? 1 : 0
  return { part, why: values[part]! > values[1 - part]! ? 'highest' : 'share' }
}
/** The part that a study shows first: the only one with a DH of ours, or the one closest to its ceiling. */
export function firstOfStudy(study: OpenedStudy): Part | undefined {
  const ready = bothParts.filter(part => study.parts![part].equipment.blocked.dh.length === 0)
  return ready.length === 1 ? ready[0] : nearestOf(printedParts(study))?.part
}
