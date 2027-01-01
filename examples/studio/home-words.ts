// What the page calls the building on screen. It is a house, or a block of flats, offices or a school from a study. The Bbio of a
// block is calculated for the building at once, DH and Cep for its average flat (AMB-180): so the pictures do not show the
// same. The words for one use without homes are in use-words.ts.
import { partNames } from './parts.ts'
import type { Division } from './parts.ts'
import { L, upper } from './i18n.ts'
import { useNames, useOf } from './uses.ts'
import { useWords, withoutHomes } from './use-words.ts'
import type { Use } from './uses.ts'
import type { Figure, Part } from './types.ts'

interface Zone {
  usage?: number
  dwellingInfo?: { numberOfDwellings?: number }
  groups?: readonly { id: string }[]
}
const zonesOf = (house: unknown) => (house as { building?: { zones?: readonly Zone[] } } | undefined)?.building?.zones
/** The flats of a declaration of collective housing. Undefined for a house, or for a row of them. */
export const flatsOf = (house: unknown): number | undefined => {
  const zones = zonesOf(house)
  return zones?.[0]?.usage === 2
    ? zones.reduce((sum, { dwellingInfo }) => sum + (dwellingInfo?.numberOfDwellings ?? 1), 0)
    : undefined
}
/** Whether a declaration is of a use whose highest DH in category 1 is below 350 °C·h: a school canteen or a restaurant with one meal a day. */
export const isBelowAllowance = (house: unknown) => [14, 26, 27].includes(zonesOf(house)?.[0]?.usage ?? 0)
/** Whether a declaration is of offices: for their equipment, and for the rules of their DH and Cep. For words, see `withoutHomes`. */
export const isOffice = (house: unknown) => zonesOf(house)?.[0]?.usage === 3
/** Whether this is a house, or a row of them, and so neither flats nor a building without homes. */
export const isHouse = (house: unknown) => flatsOf(house) === undefined && !withoutHomes(house)
/** How many groups share the air of one zone, when a building has such a zone (AMB-215). Otherwise undefined. */
export const groupsIn = (house: unknown) => {
  const counts = zonesOf(house)?.map(({ groups }) => groups?.length ?? 1) ?? []
  return counts.some(count => count > 1) ? counts.reduce((sum, count) => sum + count, 0) : undefined
}
/** Whether a building is calculated in parts, each with its own temperatures: two zones (AMB-197 and AMB-206) or several groups. */
export const inParts = (house: unknown) => (zonesOf(house)?.length ?? 1) > 1 || groupsIn(house) !== undefined
/** What a part is called. The hours do not keep the groups in the order of the study. The numbers go on in the second zone, as in parts.ts. */
export const partName = (house: unknown, groupId: string) => {
  const zones = zonesOf(house) ?? [],
    zone = zones.findIndex(({ groups }) => groups?.some(({ id }) => id === groupId)),
    groups = zones[zone]?.groups ?? [],
    before = zones.slice(0, Math.max(zone, 0)).reduce((sum, item) => sum + (item.groups?.length ?? 1), 0),
    group = before + groups.findIndex(({ id }) => id === groupId) + 1
  return [
    ...(zones.length > 1 ? [`Zone ${zone + 1}`] : []),
    ...(groups.length > 1 ? [L(`Groupe ${group}`, `Group ${group}`)] : [])
  ].join(', ')
}

/** What a declaration says of the uses outside the homes, of which each home carries a part. */
interface SharedUses {
  parkingLighting?: string
  occupantMobility?: string
}
interface Installed {
  installation?: { house?: { thc?: { installedUses?: SharedUses } } }
}
/** Where the uses of a building stand that is declared zone by zone or group by group: in each of those. */
interface Divided {
  parts?: readonly (Installed | null)[]
  onePlant?: { buildings: readonly (readonly Installed[])[]; here: number }
}
/** Whether the Cep on screen is that of a whole building, and not of its average flat: it was added up from its parts. */
export const isAddedUp = (house: unknown) => {
  const { parts, onePlant } = (house ?? {}) as Divided
  return Boolean(parts ?? onePlant)
}
const sharedUses = (house: unknown) => {
  const { parts, onePlant } = (house ?? {}) as Divided,
    declared = onePlant?.buildings[onePlant.here][0] ?? parts?.[0] ?? (house as Installed | undefined)
  return declared?.installation?.house?.thc?.installedUses
}
export const hasCarPark = (house: unknown) => sharedUses(house)?.parkingLighting === 'CAR_PARK'
/** Cep counts the lift of a block of flats and of offices. The page draws it with the fans and the pumps, and says so. */
export const hasLift = (house: unknown) =>
  sharedUses(house)?.occupantMobility === 'LIFTS' ||
  Boolean((house as { officeEquipment?: { lifts?: readonly unknown[] } } | undefined)?.officeEquipment?.lifts?.length)

export interface HomeWords {
  the: string
  of: string
  inside: string
  this: string
  /** « elle », « la » : what stands for it in the next words. */
  it: string
  held: string
  /** The ending of « seule », of « climatisée ». */
  e: string
  /** The one before the change. */
  previous: string
  /** What a change is compared with. */
  before: string
  /** Whose figures come first, while the picture is still the previous one. */
  changed: string
}
const house = (): HomeWords => ({
  the: L('la maison', 'the house'),
  of: L('de la maison', 'of the house'),
  inside: L('dans la maison', 'in the house'),
  this: L('cette maison', 'this house'),
  it: L('elle', 'it'),
  held: L('la', 'it'),
  e: 'e',
  previous: L('la maison d’avant', 'the previous house'),
  before: L('maison de départ', 'starting house'),
  changed: L('de la nouvelle maison', 'of the new house')
})
const building = (): HomeWords => ({
  the: L('le bâtiment', 'the building'),
  of: L('du bâtiment', 'of the building'),
  inside: L('dans le bâtiment', 'in the building'),
  this: L('ce bâtiment', 'this building'),
  it: L('il', 'it'),
  held: L('le', 'it'),
  e: '',
  previous: L('le bâtiment d’avant', 'the previous building'),
  before: L('avant le changement', 'before the change'),
  changed: L('d’après le changement', 'after the change')
})
const flat = (): HomeWords => ({
  the: L('le logement moyen', 'the average flat'),
  of: L('du logement moyen', 'of the average flat'),
  inside: L('dans le logement moyen', 'in the average flat'),
  this: L('ce logement moyen', 'this average flat'),
  it: L('il', 'it'),
  held: L('le', 'it'),
  e: '',
  previous: L('le logement moyen d’avant', 'the previous average flat'),
  before: L('avant le changement', 'before the change'),
  changed: L('d’après le changement', 'after the change')
})
const onePart = (part: Part, division: Division): HomeWords => {
  const { the, of } = partNames(part, division),
    group = division === 'groups'
  return {
    the,
    of,
    inside: L('dans ', 'in ') + the,
    this: group ? L('ce groupe', 'this group') : L('cette partie', 'this part'),
    it: group ? L('il', 'it') : L('elle', 'it'),
    held: group ? L('le', 'it') : L('la', 'it'),
    e: group ? '' : 'e',
    previous: the + L(' d’avant', ' before the change'),
    before: L('avant le changement', 'before the change'),
    changed: L('d’après le changement', 'after the change')
  }
}
/** The homes or the offices of a building that has both. */
const oneUse = (use: Use): HomeWords => {
  const { masculine } = useNames(use)
  return {
    ...(masculine ? { ...building(), this: masculine } : onePart(0, 'zones')),
    ...ownNames(use)
  }
}
const ownNames = (use: Use) => {
  const { the, of } = useNames(use)
  return { the, of, inside: L('dans ', 'in ') + the, previous: the + L(' d’avant', ' before the change') }
}
export const notCalculated = ({ this: home, e }: HomeWords) =>
  upper(L(`${home} n’a pas pu être calculé${e}`, `${home} could not be calculated`))
/** For the sentences that call every home a house, flats included. Only a building without homes has other words there. */
export const saidOf = (what: 'homes' | 'building') => (what === 'building' ? building() : house())
/** Why an hour of DH does not count, when nobody is there. */
export const supposedEmpty = (declared: unknown) =>
  useWords(declared)?.assumedEmpty ?? L('logement supposé vide', 'dwelling assumed empty')
/** Where it is warm or cool for the shutters of a study. */
export const indoorsOf = (declared: unknown) =>
  useWords(declared)?.inside ??
  (isHouse(declared) ? L('dans la maison', 'in the house') : L('dans le logement', 'in the flat'))
/** The whole, which the three figures judge. Of a building in parts DH judges each. */
export const wholeOf = (declared: unknown) => {
  const { part, division = 'zones' } = (declared ?? {}) as { part?: Part; division?: Division }
  if (part !== undefined) return onePart(part, division)
  const use = useOf(declared)
  return use ? oneUse(use) : isHouse(declared) ? house() : building()
}
/** What the kWh and the temperatures of a picture belong to. */
export const shownIn = (declared: unknown, fig: Figure) =>
  fig === 'bbio' || flatsOf(declared) === undefined || (fig === 'cep' && isAddedUp(declared))
    ? wholeOf(declared)
    : flat()
