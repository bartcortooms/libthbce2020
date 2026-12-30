// A building that is calculated in parts, each with its own temperatures. Its parts are two zones, of which air crosses the
// flats of the first and not those of the second, or the groups that a study makes of one zone or of two. Bbio and Cep are of the
// building, DH is of each part. Its declaration has the envelope of the whole, and beside it each part as a building of
// its own with its equipment, where that can be calculated.
import { compileBioclimatic, compileDeclaration } from '../../dist/index.js'
import { L } from './i18n.ts'
import { withoutBeside } from './uses.ts'
import type { BioclimaticDeclaration, Climate, GroupsOptions, Study, StudyDeclaration } from '../../dist/index.js'
import type { OnePlant } from './plant-year.ts'
import type { AnnualReport, OpenedStudy, Part, Run } from './types.ts'

/** Of two zones the first is always the one that air crosses in winter. Groups keep the order of their file. */
export interface InParts extends BioclimaticDeclaration {
  parts: readonly (StudyDeclaration | BioclimaticDeclaration | null)[]
  /** What the groups of one zone have together besides their studies: see `simulateGroups`. */
  together?: Pick<GroupsOptions, 'hall' | 'houses'>
  /** The same for groups in two zones, for each zone: see `simulateZonesOfGroups`. */
  zones?: readonly Pick<GroupsOptions, 'hall'>[]
  /** Where its plant serves other buildings too. The parts then have what DH needs, and Cep comes from here. */
  onePlant?: OnePlant
}
// What the parts are, and what they are called, is only said here.
type Whole = Pick<BioclimaticDeclaration, 'building'>
export type Division = 'zones' | 'groups'
export const divisionOf = ({ building: { zones } }: Whole): Division =>
  zones.length > 1 && zones.every(({ groups }) => groups.length === 1) ? 'zones' : 'groups'
/** The parts in each zone, in the order of the file. */
export function partsInZones({ building: { zones } }: Whole): Part[][] {
  let next = 0
  return zones.map(({ groups }) => groups.map(() => next++))
}
/** The number of each part, from 0. */
export const numbersOf = (parts: readonly unknown[] = []): readonly Part[] => parts.map((_, part) => part)
const zoneNames = (part: Part) =>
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
export type PartNames = ReturnType<typeof zoneNames>
export const partNames = (part: Part, division: Division): PartNames => {
  if (division === 'zones') return zoneNames(part)
  const number = part + 1
  return {
    title: L(`Groupe ${number}`, `Group ${number}`),
    short: L(`groupe ${number}`, `group ${number}`),
    the: L(`le groupe ${number}`, `group ${number}`),
    of: L(`du groupe ${number}`, `of group ${number}`)
  }
}
/** Two zones, or one zone of several groups. Each group has its own DH. */
export const hasParts = ({ building: { zones } }: Whole) =>
  zones.length === 2 || (zones.length === 1 && zones[0].groups.length > 1)
export const isInParts = (house: unknown): house is InParts => Array.isArray((house as Partial<InParts>)?.parts)
export const isCrossed = ({ building: { zones } }: Pick<BioclimaticDeclaration, 'building'>) =>
  zones[0].infiltrationGeometry?.winterTraversant === true

/** Every part and the whole, ready for their year. Throws what the library refuses. */
export function prepareParts(house: InParts, climate: Climate): { whole: Study; parts: (Study | undefined)[] } {
  const { parts, ...envelope } = withoutBeside(house)
  delete envelope.together
  delete envelope.zones
  delete envelope.onePlant
  if (divisionOf(house) === 'groups') {
    if (parts.length !== partsInZones(house).flat().length)
      throw new Error('A building in groups has a part for each of them.')
  } else if (parts.length !== 2 || parts.some((part, i) => part && isCrossed(part) !== (i === 0)))
    throw new Error('A building in two parts has one that air crosses, and then one that it does not.')
  return {
    whole: compileBioclimatic(envelope as BioclimaticDeclaration, climate),
    parts: parts.map(part => {
      if (!part) return
      return 'installation' in part ? compileDeclaration(part, climate) : compileBioclimatic(part, climate)
    })
  }
}

// ---- A calculated year
const seen = new WeakMap<Run, Record<Part, Run>>()
/** The year of one part, as the pictures and accounts of DH take it. The same one each time, so that it can be compared. */
export function yearOfPart(run: Run, part: Part): Run {
  const known = seen.get(run) ?? {}
  seen.set(run, known)
  const own = run.parts?.[part],
    house = (run.house as InParts).parts[part]
  return (known[part] ??= {
    ...run,
    parts: undefined,
    whole: run,
    part,
    house: {
      ...(house ?? (run.house as InParts)),
      part,
      division: divisionOf(run.house as InParts)
    } as unknown as Run['house'],
    report: { ...run.report, dh: undefined, ...own?.report } as AnnualReport,
    curves: { ...own?.curves }
  })
}
/** The part with the highest DH of some values, one for each part. The first of them, when some are equal. */
export function highest(values: readonly (number | undefined)[] = []): Part | undefined {
  const known = values.filter(value => value !== undefined)
  return known.length ? values.indexOf(Math.max(...known)) : undefined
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
 * highest, only its share of the ceiling is, another is the same, or the file gives no other.
 */
export interface Nearest {
  part: Part
  why: 'highest' | 'share' | 'same' | 'only'
}
export function nearestOf(list: readonly Printed[]): Nearest | undefined {
  const known = list.flatMap(({ value, limit }, part) => (value === undefined ? [] : [{ part, value, limit }])),
    capped = known.every(({ limit }) => limit !== undefined),
    rank = ({ value, limit }: { value: number; limit: number | undefined }) => (capped ? value / limit! : value),
    [first] = known
  if (!first) return
  if (known.length === 1) return { part: first.part, why: 'only' }
  const found = known.reduce((most, item) => (rank(item) > rank(most) ? item : most), first),
    others = known.filter(item => item !== found)
  if (others.some(({ value, limit }) => value === found.value && (!capped || limit === found.limit)))
    return { part: found.part, why: 'same' }
  return { part: found.part, why: others.every(({ value }) => found.value > value) ? 'highest' : 'share' }
}
/** The part that a study shows first: the only one with a DH of ours, or the one closest to its ceiling. */
export function firstOfStudy(study: OpenedStudy): Part | undefined {
  const ready = numbersOf(study.parts).filter(part => !study.parts![part].equipment.blocked.dh.length)
  return ready.length === 1 ? ready[0] : nearestOf(printedParts(study))?.part
}
