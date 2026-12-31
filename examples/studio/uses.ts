// Several uses in one building of a study: homes beside offices, or a school with its canteen and sports hall (AMB-460 to AMB-464 and
// AMB-506). The page shows one of them at a time, as a building of its own, with the envelopes of the others beside it: the Bbio in the
// file is that of all together. Nothing here is drawn.
import { L } from './i18n.ts'
import type { BioclimaticDeclaration, RseeBuildingUse } from '../../dist/index.js'
import type { BuildingBbio } from './types.ts'

export type Use = RseeBuildingUse
/** By the usage code of a zone (Annexe III, Tableau 4). */
const codes: Record<number, Use> = {
  1: 'homes',
  2: 'homes',
  3: 'offices',
  4: 'primary-school',
  5: 'secondary-school',
  7: 'higher-education',
  25: 'sports-hall',
  26: 'canteen',
  27: 'canteen-three-meals'
}
export const useOfUsage = (usage: number | undefined): Use | undefined =>
  usage === undefined ? undefined : codes[usage]
/** In the order in which the page names them. */
const uses: readonly Use[] = [
  'homes',
  'primary-school',
  'secondary-school',
  'higher-education',
  'offices',
  'canteen',
  'canteen-three-meals',
  'sports-hall'
]
/** Each use once, in that order. */
export const inOrder = (some: readonly (Use | undefined)[]) => uses.filter(use => some.includes(use))
/** What stands in the same building as the part on screen. */
export interface Beside {
  use: Use
  declaration: BioclimaticDeclaration
}
/** The other parts of the building of a declaration. Nothing for a building with one use. One that was saved earlier has one, without a list. */
export const besideOf = (house: unknown): readonly Beside[] | undefined => {
  const beside = (house as { beside?: Beside | readonly Beside[] } | undefined)?.beside
  return beside && ('use' in beside ? [beside] : beside)
}
/** Which part of its building a declaration is, where that has several uses. */
export const useOf = (house: unknown): Use | undefined =>
  besideOf(house) &&
  useOfUsage((house as { building?: { zones?: readonly { usage?: number }[] } }).building?.zones?.[0]?.usage)
/** The uses of the building of a declaration, where it has several. */
export const usesOf = (house: unknown): readonly Use[] => {
  const beside = besideOf(house)
  return beside ? inOrder([useOf(house), ...beside.map(({ use }) => use)]) : []
}
/** Homes beside offices, the only uses together of which more than the Bbio is calculated. */
export const isHomesAndOffices = (some: readonly Use[]) =>
  some.length === 2 && some.includes('homes') && some.includes('offices')
/** The declaration as the library takes it. */
export function withoutBeside<House>(house: House): House {
  if (!besideOf(house)) return house
  const own = { ...house } as House & { beside?: Beside }
  delete own.beside
  return own
}
interface UseNames {
  title: string
  the: string
  of: string
  own: string
  inStudy: string
  /** After an area, and in a list of uses. */
  ofArea: string
  among: string
  /** « ce gymnase », where `the` is masculine. The others are « la partie … » or a school or a canteen. */
  masculine?: string
}
const names: Record<Use, () => UseNames> = {
  homes: () => ({
    title: L('Logements', 'Homes'),
    the: L('la partie logements', 'the part with homes'),
    of: L('de la partie logements', 'of the part with homes'),
    own: L('des logements', 'of the homes'),
    inStudy: L('Les logements de l’étude', 'The homes of the study'),
    ofArea: L('de logements', 'of homes'),
    among: L('des logements', 'homes')
  }),
  offices: () => ({
    title: L('Bureaux', 'Offices'),
    the: L('la partie bureaux', 'the part with offices'),
    of: L('de la partie bureaux', 'of the part with offices'),
    own: L('des bureaux', 'of the offices'),
    inStudy: L('Les bureaux de l’étude', 'The offices of the study'),
    ofArea: L('de bureaux', 'of offices'),
    among: L('des bureaux', 'offices')
  }),
  'primary-school': () => ({
    title: L('École primaire', 'Primary school'),
    the: L('l’école primaire', 'the primary school'),
    of: L('de l’école primaire', 'of the primary school'),
    own: L('de l’école primaire', 'of the primary school'),
    inStudy: L('L’école primaire de l’étude', 'The primary school of the study'),
    ofArea: L('d’école primaire', 'of primary school'),
    among: L('une école primaire', 'a primary school')
  }),
  'secondary-school': () => ({
    title: L('Collège ou lycée', 'Secondary school'),
    the: L('la partie collège ou lycée', 'the secondary school'),
    of: L('de la partie collège ou lycée', 'of the secondary school'),
    own: L('de la partie collège ou lycée', 'of the secondary school'),
    inStudy: L('Le collège ou lycée de l’étude', 'The secondary school of the study'),
    ofArea: L('de collège ou de lycée', 'of secondary school'),
    among: L('un collège ou un lycée', 'a secondary school')
  }),
  'higher-education': () => ({
    title: L('Enseignement supérieur', 'Higher education'),
    the: L('la partie enseignement supérieur', 'the part for higher education'),
    of: L('de la partie enseignement supérieur', 'of the part for higher education'),
    own: L('de la partie enseignement supérieur', 'of the part for higher education'),
    inStudy: L('L’enseignement supérieur de l’étude', 'The higher education of the study'),
    ofArea: L('d’enseignement supérieur', 'of higher education'),
    among: L('de l’enseignement supérieur', 'higher education')
  }),
  canteen: () => ({
    title: L('Cantine', 'Canteen'),
    the: L('la cantine', 'the canteen'),
    of: L('de la cantine', 'of the canteen'),
    own: L('de la cantine', 'of the canteen'),
    inStudy: L('La cantine de l’étude', 'The canteen of the study'),
    ofArea: L('de cantine', 'of canteen'),
    among: L('une cantine', 'a canteen')
  }),
  'canteen-three-meals': () => ({
    title: L('Cantine, 3 repas', 'Canteen, 3 meals'),
    the: L('la cantine de trois repas par jour', 'the canteen with three meals a day'),
    of: L('de la cantine de trois repas par jour', 'of the canteen with three meals a day'),
    own: L('de la cantine de trois repas par jour', 'of the canteen with three meals a day'),
    inStudy: L('La cantine de l’étude', 'The canteen of the study'),
    ofArea: L('de cantine de trois repas par jour', 'of canteen with three meals a day'),
    among: L('une cantine de trois repas par jour', 'a canteen with three meals a day')
  }),
  'sports-hall': () => ({
    title: L('Gymnase', 'Sports hall'),
    the: L('le gymnase', 'the sports hall'),
    of: L('du gymnase', 'of the sports hall'),
    own: L('du gymnase', 'of the sports hall'),
    inStudy: L('Le gymnase de l’étude', 'The sports hall of the study'),
    ofArea: L('de gymnase', 'of sports hall'),
    among: L('un gymnase', 'a sports hall'),
    masculine: L('ce gymnase', 'this sports hall')
  })
}
export const useNames = (use: Use) => names[use]()
/** « une école primaire, une cantine et un gymnase » */
export const listOf = (words: readonly string[]) =>
  words.length < 2 ? words.join('') : words.slice(0, -1).join(', ') + L(' et ', ' and ') + words.at(-1)
/** The uses of a building in one phrase. */
export const amongUses = (some: readonly Use[]) => listOf(some.map(use => useNames(use).among))

/** The floor area that Bbio counts for a part. */
export const areaOfPart = ({ building }: Pick<BioclimaticDeclaration, 'building'>) =>
  building.regulatoryReferenceSurface?.value ??
  building.zones.reduce((sum, { groups }) => sum + groups.reduce((all, { area }) => all + area, 0), 0)

type Needs = Record<'heating' | 'cooling' | 'lighting', number>
export interface CalculatedBbio {
  value: number
  detail: { weightedComponents: Needs; annualEnergy: Needs; referenceSurface: { value: number } }
}
/** The Bbio of a building from those of its parts: their mean by floor area, need by need (Annexe II, and `simulateBbioParts`). */
export function bbioOfBuilding(parts: readonly CalculatedBbio[]): BuildingBbio {
  const area = parts.reduce((sum, { detail }) => sum + detail.referenceSurface.value, 0),
    mean = (of: (part: CalculatedBbio) => number) =>
      parts.reduce((sum, part) => sum + of(part) * part.detail.referenceSurface.value, 0) / area,
    each = (of: (part: CalculatedBbio) => Needs): Needs => ({
      heating: mean(part => of(part).heating),
      cooling: mean(part => of(part).cooling),
      lighting: mean(part => of(part).lighting)
    })
  return {
    value: mean(({ value }) => value),
    areaM2: area,
    points: each(({ detail }) => detail.weightedComponents),
    kWhM2: each(({ detail: { annualEnergy, referenceSurface } }) => ({
      heating: annualEnergy.heating / 1000 / referenceSurface.value,
      cooling: annualEnergy.cooling / 1000 / referenceSurface.value,
      lighting: annualEnergy.lighting / 1000 / referenceSurface.value
    }))
  }
}
