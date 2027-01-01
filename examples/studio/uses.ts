// Several uses in one building of a study: homes beside offices, or a school with its canteen and sports hall (AMB-460 to AMB-464,
// AMB-506 and AMB-647 to AMB-649). The page shows one of them at a time, as a building of its own, with the others beside it: the Bbio and
// the Cep in the file are those of all together. Nothing here is drawn.
import { L } from './i18n.ts'
import type { BioclimaticDeclaration, RseeBuildingUse } from '../../dist/index.js'
import type { BuildingBbio, BuildingCep, Rules } from './types.ts'

export type Use = RseeBuildingUse
/** By the usage code of a zone (Annexe III, Tableau 4). */
const codes: Record<number, Use> = {
  1: 'homes',
  2: 'homes',
  3: 'offices',
  4: 'primary-school',
  5: 'secondary-school',
  7: 'higher-education',
  13: 'restaurant-all-day',
  14: 'restaurant-one-meal',
  15: 'restaurant-seven-days',
  16: 'restaurant-six-days',
  17: 'shop',
  6: 'library',
  12: 'creche',
  18: 'changing-rooms',
  8: 'hotel-night',
  9: 'large-hotel-night',
  10: 'hotel-day',
  11: 'large-hotel-day',
  19: 'residential-care',
  20: 'health-night',
  21: 'health-day',
  22: 'airport',
  23: 'industry-three-shifts',
  24: 'industry-day',
  25: 'sports-hall',
  26: 'canteen',
  27: 'canteen-three-meals',
  28: 'private-sports'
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
  'restaurant-all-day',
  'restaurant-one-meal',
  'restaurant-seven-days',
  'restaurant-six-days',
  'shop',
  'library',
  'creche',
  'changing-rooms',
  'hotel-night',
  'large-hotel-night',
  'hotel-day',
  'large-hotel-day',
  'residential-care',
  'health-night',
  'health-day',
  'airport',
  'industry-three-shifts',
  'industry-day',
  'sports-hall',
  'private-sports'
]
/** Each use once, in that order. */
export const inOrder = (some: readonly (Use | undefined)[]) => uses.filter(use => some.includes(use))
/** What stands in the same building as the part on screen. */
export interface Beside {
  use: Use
  /** Its envelope, or the whole of it as the page declares it when it is on screen. */
  declaration: BioclimaticDeclaration
  /** Whether it has all that its Cep needs. */
  equipped?: true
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
/** Whether everything that stands beside a part has what the Cep of the building needs. So it is for a building with one use. */
export const hasCepBeside = (house: unknown) => besideOf(house)?.every(({ equipped }) => equipped) ?? true
type Installed = Partial<BioclimaticDeclaration> & { parts?: readonly (Installed | null)[] }
const isDry = (own: Installed | null): boolean =>
  own?.officeEquipment?.hotWater?.kind === 'NONE_IN_THE_PROJECT' || Boolean(own?.parts?.some(isDry))
/**
 * Whether the text leaves the Cep of the building open: one of its uses has no hot water, for which Annexe III §9.24 assumes water
 * heaters in a building without any (AMB-648). The rules close to official results assume none.
 */
export const isLeftOpen = (house: unknown, by: Rules) =>
  by === 'text' &&
  besideOf(house) !== undefined &&
  [house as Installed, ...besideOf(house)!.map(({ declaration }) => declaration as Installed)].some(isDry)
const isOnPlant = (own: Installed | null): boolean => {
  const heating = own?.officeEquipment?.heating
  return (heating !== undefined && 'connection' in heating) || Boolean(own?.parts?.some(isOnPlant))
}
/** Whether boilers, a heat network or heat pumps serve several uses of the building. Then the DH of one depends on what the others ask, and all are calculated together (AMB-462 and AMB-677). */
export const hasCommonPlant = (house: unknown) =>
  besideOf(house) !== undefined &&
  [house as Installed, ...besideOf(house)!.map(({ declaration }) => declaration as Installed)].some(isOnPlant)
/** What the page says where only the text stands in the way. */
export const leftOpenWords = () =>
  L(
    'Une partie de ce bâtiment n’a pas d’eau chaude. Le texte suppose de petits ballons électriques dans un bâtiment sans eau chaude, mais ne dit pas ce qu’il faut compter quand une seule partie n’en a pas, ni comment les partager. Les règles proches de l’officiel n’en supposent aucun : elles donnent un Cep.',
    'A part of this building has no hot water. The text assumes small electric tanks in a building without hot water, but does not say what to count when only one part has none, nor how to share them. The rules close to official assume none: they give a Cep.'
  )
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
  /** With its area: « 100 m² de commerce ». */
  sized: (area: string) => string
  /** In a list of uses. */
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
    sized: area => L(`${area} de logements`, `${area} of homes`),
    among: L('des logements', 'homes')
  }),
  offices: () => ({
    title: L('Bureaux', 'Offices'),
    the: L('la partie bureaux', 'the part with offices'),
    of: L('de la partie bureaux', 'of the part with offices'),
    own: L('des bureaux', 'of the offices'),
    inStudy: L('Les bureaux de l’étude', 'The offices of the study'),
    sized: area => L(`${area} de bureaux`, `${area} of offices`),
    among: L('des bureaux', 'offices')
  }),
  'primary-school': () => ({
    title: L('École primaire', 'Primary school'),
    the: L('l’école primaire', 'the primary school'),
    of: L('de l’école primaire', 'of the primary school'),
    own: L('de l’école primaire', 'of the primary school'),
    inStudy: L('L’école primaire de l’étude', 'The primary school of the study'),
    sized: area => L(`${area} d’école primaire`, `a primary school of ${area}`),
    among: L('une école primaire', 'a primary school')
  }),
  'secondary-school': () => ({
    title: L('Collège ou lycée', 'Secondary school'),
    the: L('la partie collège ou lycée', 'the secondary school'),
    of: L('de la partie collège ou lycée', 'of the secondary school'),
    own: L('de la partie collège ou lycée', 'of the secondary school'),
    inStudy: L('Le collège ou lycée de l’étude', 'The secondary school of the study'),
    sized: area => L(`${area} de collège ou de lycée`, `a secondary school of ${area}`),
    among: L('un collège ou un lycée', 'a secondary school')
  }),
  'higher-education': () => ({
    title: L('Enseignement supérieur', 'Higher education'),
    the: L('la partie enseignement supérieur', 'the part for higher education'),
    of: L('de la partie enseignement supérieur', 'of the part for higher education'),
    own: L('de la partie enseignement supérieur', 'of the part for higher education'),
    inStudy: L('L’enseignement supérieur de l’étude', 'The higher education of the study'),
    sized: area => L(`${area} d’enseignement supérieur`, `a building of ${area} for higher education`),
    among: L('de l’enseignement supérieur', 'higher education')
  }),
  canteen: () => ({
    title: L('Cantine', 'Canteen'),
    the: L('la cantine', 'the canteen'),
    of: L('de la cantine', 'of the canteen'),
    own: L('de la cantine', 'of the canteen'),
    inStudy: L('La cantine de l’étude', 'The canteen of the study'),
    sized: area => L(`${area} de cantine`, `a canteen of ${area}`),
    among: L('une cantine', 'a canteen')
  }),
  'canteen-three-meals': () => ({
    title: L('Cantine, 3 repas', 'Canteen, 3 meals'),
    the: L('la cantine de trois repas par jour', 'the canteen with three meals a day'),
    of: L('de la cantine de trois repas par jour', 'of the canteen with three meals a day'),
    own: L('de la cantine de trois repas par jour', 'of the canteen with three meals a day'),
    inStudy: L('La cantine de l’étude', 'The canteen of the study'),
    sized: area => L(`${area} de cantine de trois repas par jour`, `a canteen of ${area} with three meals a day`),
    among: L('une cantine de trois repas par jour', 'a canteen with three meals a day')
  }),
  'restaurant-all-day': () => ({
    title: L('Restaurant en continu', 'Restaurant, open all day'),
    the: L('le restaurant ouvert en continu', 'the restaurant that is open all day'),
    of: L('du restaurant ouvert en continu', 'of the restaurant that is open all day'),
    own: L('du restaurant ouvert en continu', 'of the restaurant that is open all day'),
    inStudy: L('Le restaurant de l’étude', 'The restaurant of the study'),
    sized: area => L(`${area} de restaurant ouvert en continu`, `a restaurant of ${area} that is open all day`),
    among: L('un restaurant ouvert en continu', 'a restaurant that is open all day'),
    masculine: L('ce restaurant', 'this restaurant')
  }),
  'restaurant-one-meal': () => ({
    title: L('Restaurant, 1 repas', 'Restaurant, 1 meal'),
    the: L('le restaurant d’un repas par jour', 'the restaurant with one meal a day'),
    of: L('du restaurant d’un repas par jour', 'of the restaurant with one meal a day'),
    own: L('du restaurant d’un repas par jour', 'of the restaurant with one meal a day'),
    inStudy: L('Le restaurant de l’étude', 'The restaurant of the study'),
    sized: area => L(`${area} de restaurant d’un repas par jour`, `a restaurant of ${area} with one meal a day`),
    among: L('un restaurant d’un repas par jour', 'a restaurant with one meal a day'),
    masculine: L('ce restaurant', 'this restaurant')
  }),
  'restaurant-seven-days': () => ({
    title: L('Restaurant, 2 repas, 7 j/7', 'Restaurant, 2 meals, 7 days'),
    the: L('le restaurant de deux repas par jour, 7 jours sur 7', 'the restaurant with two meals a day, 7 days a week'),
    of: L(
      'du restaurant de deux repas par jour, 7 jours sur 7',
      'of the restaurant with two meals a day, 7 days a week'
    ),
    own: L(
      'du restaurant de deux repas par jour, 7 jours sur 7',
      'of the restaurant with two meals a day, 7 days a week'
    ),
    inStudy: L('Le restaurant de l’étude', 'The restaurant of the study'),
    sized: area =>
      L(
        `${area} de restaurant de deux repas par jour, 7 jours sur 7`,
        `a restaurant of ${area} with two meals a day, 7 days a week`
      ),
    among: L('un restaurant de deux repas par jour, 7 jours sur 7', 'a restaurant with two meals a day, 7 days a week'),
    masculine: L('ce restaurant', 'this restaurant')
  }),
  'restaurant-six-days': () => ({
    title: L('Restaurant, 2 repas, 6 j/7', 'Restaurant, 2 meals, 6 days'),
    the: L('le restaurant de deux repas par jour, 6 jours sur 7', 'the restaurant with two meals a day, 6 days a week'),
    of: L(
      'du restaurant de deux repas par jour, 6 jours sur 7',
      'of the restaurant with two meals a day, 6 days a week'
    ),
    own: L(
      'du restaurant de deux repas par jour, 6 jours sur 7',
      'of the restaurant with two meals a day, 6 days a week'
    ),
    inStudy: L('Le restaurant de l’étude', 'The restaurant of the study'),
    sized: area =>
      L(
        `${area} de restaurant de deux repas par jour, 6 jours sur 7`,
        `a restaurant of ${area} with two meals a day, 6 days a week`
      ),
    among: L('un restaurant de deux repas par jour, 6 jours sur 7', 'a restaurant with two meals a day, 6 days a week'),
    masculine: L('ce restaurant', 'this restaurant')
  }),
  'sports-hall': () => ({
    title: L('Gymnase', 'Sports hall'),
    the: L('le gymnase', 'the sports hall'),
    of: L('du gymnase', 'of the sports hall'),
    own: L('du gymnase', 'of the sports hall'),
    inStudy: L('Le gymnase de l’étude', 'The sports hall of the study'),
    sized: area => L(`${area} de gymnase`, `a sports hall of ${area}`),
    among: L('un gymnase', 'a sports hall'),
    masculine: L('ce gymnase', 'this sports hall')
  }),
  shop: () => ({
    title: L('Commerce', 'Shop'),
    the: L('le commerce', 'the shop'),
    of: L('du commerce', 'of the shop'),
    own: L('du commerce', 'of the shop'),
    inStudy: L('Le commerce de l’étude', 'The shop of the study'),
    sized: area => L(`${area} de commerce`, `a shop of ${area}`),
    among: L('un commerce', 'a shop'),
    masculine: L('ce commerce', 'this shop')
  }),
  library: () => ({
    title: L('Médiathèque', 'Library'),
    the: L('la médiathèque', 'the library'),
    of: L('de la médiathèque', 'of the library'),
    own: L('de la médiathèque', 'of the library'),
    inStudy: L('La médiathèque de l’étude', 'The library of the study'),
    sized: area => L(`${area} de médiathèque`, `a library of ${area}`),
    among: L('une médiathèque', 'a library')
  }),
  creche: () => ({
    title: L('Crèche', 'Crèche'),
    the: L('la crèche', 'the crèche'),
    of: L('de la crèche', 'of the crèche'),
    own: L('de la crèche', 'of the crèche'),
    inStudy: L('La crèche de l’étude', 'The crèche of the study'),
    sized: area => L(`${area} de crèche`, `a crèche of ${area}`),
    among: L('une crèche', 'a crèche')
  }),
  'changing-rooms': () => ({
    title: L('Vestiaires', 'Changing rooms'),
    the: L('le vestiaire', 'the changing room'),
    of: L('du vestiaire', 'of the changing room'),
    own: L('du vestiaire', 'of the changing room'),
    inStudy: L('Le vestiaire de l’étude', 'The changing room of the study'),
    sized: area => L(`${area} de vestiaires`, `changing rooms of ${area}`),
    among: L('des vestiaires', 'changing rooms'),
    masculine: L('ce vestiaire', 'this changing room')
  }),
  'hotel-night': () => ({
    title: L('Hôtel, partie nuit', 'Hotel, night part'),
    the: L('la partie nuit de l’hôtel', 'the night part of the hotel'),
    of: L('de la partie nuit de l’hôtel', 'of the night part of the hotel'),
    own: L('de la partie nuit de l’hôtel', 'of the night part of the hotel'),
    inStudy: L('La partie nuit de l’hôtel de l’étude', 'The night part of the hotel of the study'),
    sized: area => L(`${area} d’hôtel, partie nuit`, `the night part of a hotel (${area})`),
    among: L('un hôtel de 0 à 2 étoiles, partie nuit', 'a hotel of 0 to 2 stars, night part')
  }),
  'large-hotel-night': () => ({
    title: L('Hôtel, partie nuit', 'Hotel, night part'),
    the: L('la partie nuit de l’hôtel', 'the night part of the hotel'),
    of: L('de la partie nuit de l’hôtel', 'of the night part of the hotel'),
    own: L('de la partie nuit de l’hôtel', 'of the night part of the hotel'),
    inStudy: L('La partie nuit de l’hôtel de l’étude', 'The night part of the hotel of the study'),
    sized: area => L(`${area} d’hôtel, partie nuit`, `the night part of a hotel (${area})`),
    among: L('un hôtel de 3 à 5 étoiles, partie nuit', 'a hotel of 3 to 5 stars, night part')
  }),
  'hotel-day': () => ({
    title: L('Hôtel, partie jour', 'Hotel, day part'),
    the: L('la partie jour de l’hôtel', 'the day part of the hotel'),
    of: L('de la partie jour de l’hôtel', 'of the day part of the hotel'),
    own: L('de la partie jour de l’hôtel', 'of the day part of the hotel'),
    inStudy: L('La partie jour de l’hôtel de l’étude', 'The day part of the hotel of the study'),
    sized: area => L(`${area} d’hôtel, partie jour`, `the day part of a hotel (${area})`),
    among: L('un hôtel de 0 à 2 étoiles, partie jour', 'a hotel of 0 to 2 stars, day part')
  }),
  'large-hotel-day': () => ({
    title: L('Hôtel, partie jour', 'Hotel, day part'),
    the: L('la partie jour de l’hôtel', 'the day part of the hotel'),
    of: L('de la partie jour de l’hôtel', 'of the day part of the hotel'),
    own: L('de la partie jour de l’hôtel', 'of the day part of the hotel'),
    inStudy: L('La partie jour de l’hôtel de l’étude', 'The day part of the hotel of the study'),
    sized: area => L(`${area} d’hôtel, partie jour`, `the day part of a hotel (${area})`),
    among: L('un hôtel de 3 à 5 étoiles, partie jour', 'a hotel of 3 to 5 stars, day part')
  }),
  'residential-care': () => ({
    title: L('Santé, avec hébergement', 'Care home'),
    the: L('l’établissement sanitaire avec hébergement', 'the care home'),
    of: L('de l’établissement sanitaire avec hébergement', 'of the care home'),
    own: L('de l’établissement sanitaire avec hébergement', 'of the care home'),
    inStudy: L('L’établissement sanitaire avec hébergement de l’étude', 'The care home of the study'),
    sized: area => L(`${area} d’établissement sanitaire avec hébergement`, `a care home of ${area}`),
    among: L('un établissement sanitaire avec hébergement', 'a care home')
  }),
  'health-night': () => ({
    title: L('Santé, partie nuit', 'Health, night part'),
    the: L('la partie nuit de l’établissement de santé', 'the night part of the health establishment'),
    of: L('de la partie nuit de l’établissement de santé', 'of the night part of the health establishment'),
    own: L('de la partie nuit de l’établissement de santé', 'of the night part of the health establishment'),
    inStudy: L(
      'La partie nuit de l’établissement de santé de l’étude',
      'The night part of the health establishment of the study'
    ),
    sized: area =>
      L(`${area} d’établissement de santé, partie nuit`, `the night part of a health establishment (${area})`),
    among: L('un établissement de santé, partie nuit', 'a health establishment, night part')
  }),
  'health-day': () => ({
    title: L('Santé, partie jour', 'Health, day part'),
    the: L('la partie jour de l’établissement de santé', 'the day part of the health establishment'),
    of: L('de la partie jour de l’établissement de santé', 'of the day part of the health establishment'),
    own: L('de la partie jour de l’établissement de santé', 'of the day part of the health establishment'),
    inStudy: L(
      'La partie jour de l’établissement de santé de l’étude',
      'The day part of the health establishment of the study'
    ),
    sized: area =>
      L(`${area} d’établissement de santé, partie jour`, `the day part of a health establishment (${area})`),
    among: L('un établissement de santé, partie jour', 'a health establishment, day part')
  }),
  airport: () => ({
    title: L('Aérogare', 'Airport terminal'),
    the: L('l’aérogare', 'the airport terminal'),
    of: L('de l’aérogare', 'of the airport terminal'),
    own: L('de l’aérogare', 'of the airport terminal'),
    inStudy: L('L’aérogare de l’étude', 'The airport terminal of the study'),
    sized: area => L(`${area} d’aérogare`, `an airport terminal of ${area}`),
    among: L('une aérogare', 'an airport terminal')
  }),
  'industry-three-shifts': () => ({
    title: L('Industrie, 3 × 8 h', 'Industry, three shifts'),
    the: L('le bâtiment industriel', 'the industrial building'),
    of: L('du bâtiment industriel', 'of the industrial building'),
    own: L('du bâtiment industriel', 'of the industrial building'),
    inStudy: L('Le bâtiment industriel de l’étude', 'The industrial building of the study'),
    sized: area => L(`${area} d’industrie`, `an industrial building of ${area}`),
    among: L('une industrie en 3 × 8 h', 'industry in three shifts'),
    masculine: L('ce bâtiment industriel', 'this industrial building')
  }),
  'industry-day': () => ({
    title: L('Industrie, 8 h à 18 h', 'Industry, 8 to 18 h'),
    the: L('le bâtiment industriel', 'the industrial building'),
    of: L('du bâtiment industriel', 'of the industrial building'),
    own: L('du bâtiment industriel', 'of the industrial building'),
    inStudy: L('Le bâtiment industriel de l’étude', 'The industrial building of the study'),
    sized: area => L(`${area} d’industrie`, `an industrial building of ${area}`),
    among: L('une industrie de 8 h à 18 h', 'industry from 8 to 18 h'),
    masculine: L('ce bâtiment industriel', 'this industrial building')
  }),
  'private-sports': () => ({
    title: L('Établissement sportif privé', 'Private sports building'),
    the: L('l’établissement sportif privé', 'the private sports building'),
    of: L('de l’établissement sportif privé', 'of the private sports building'),
    own: L('de l’établissement sportif privé', 'of the private sports building'),
    inStudy: L('L’établissement sportif privé de l’étude', 'The private sports building of the study'),
    sized: area => L(`${area} d’établissement sportif privé`, `a private sports building of ${area}`),
    among: L('un établissement sportif privé', 'a private sports building'),
    masculine: L('cet établissement sportif', 'this sports building')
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
/** The Cep of a building from those of its parts: their mean by floor area (Annexe III Eqs. 2412 to 2415, and `simulateUses`). */
export function cepOfBuilding(parts: readonly BuildingCep[]): BuildingCep {
  const areaM2 = parts.reduce((sum, part) => sum + part.areaM2, 0),
    mean = (key: 'cep' | 'cepNr') => parts.reduce((sum, part) => sum + part[key] * part.areaM2, 0) / areaM2
  return { cep: mean('cep'), cepNr: mean('cepNr'), areaM2 }
}
