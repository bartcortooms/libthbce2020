// A building with homes and offices in a study file (AMB-460 to AMB-464). Each use becomes a file of its own, without the zones and the
// equipment of the other, and the importers of homes and of offices read it as they read any file. So a part is read here as it is alone.
import { Ledger } from './rsee-account.js'
import { withoutCeilings } from './rsee-ceilings.js'
import { importRseeGroups, type RseeZoneOfGroups } from './rsee-groups.js'
import { importRseeOffice, importRseeOfficeGroups, type RseeOfficeGroupsImport, type RseeOfficeImport } from './rsee-office-summer.js'
import { NoteLines, Records } from './rsee-records.js'
import type { RseeSummerImport } from './rsee-summer.js'
import { groupsOf, importHousing, optionalOf, readStudy, refuse, resultsOf, zonesOf, type RseeFileResults, type RseeImport, type RseeImportOptions } from './rsee.js'
import { writeXml, type XmlNode } from './rsee-xml.js'
import { generationsBehind, importRseeZones, without } from './rsee-zones.js'
import type { BioclimaticDeclaration } from './house.js'
import type { BbioPartsWithoutLimit } from './parts.js'

const wording = {
  // Why no DH.
  SHARED_GENERATION: 'A boiler, a heat pump, a substation or a tank serves the homes and the offices. How it divides its losses between them is not calculated yet, so neither has a DH (Annexe III §8.17.3, AMB-462).',
  SHARED_WITH_OTHER_BUILDING: 'A boiler, a heat pump, a substation or a tank serves these offices and another building of the file. That is not calculated for offices yet, so this building has no DH (AMB-462).',
  UNCLEAR_GENERATION: 'The file does not say what a boiler, a heat pump or a tank of this building serves: no emitter and no tap leads to it. It may serve the homes, the offices or both, so neither has a DH (AMB-462).',
  SHARED_VENTILATION: 'A ventilation system serves the homes and the offices. That is not calculated yet, so neither has a DH (AMB-462).',
  // What the results leave out.
  CEP_NOT_CALCULATED: 'Cep belongs to the whole building, with the lifts, car parks and solar panels that both uses share. It is not calculated for homes and offices together yet (Annexe III Eqs. 2412 to 2415, AMB-463).',
  BBIO_LIMIT_NOT_CALCULATED: 'The highest Bbio allowed is not calculated. That of the building is the mean of those of its parts by floor area (annex to article R. 172-4, chapter II). The one in the file is shown when it is there (AMB-464).'
} as const

export type RseePartsCode = keyof typeof wording
export interface RseePartsNote { readonly code: RseePartsCode, readonly message: string, readonly count?: number }

/** One zone of homes with the study for DH of each of its groups. `options` is for `simulateGroups`, when there are several. */
export type RseeZoneOfHomes = Pick<RseeZoneOfGroups, 'groups' | 'options'>

type OfficesForDh = Omit<RseeOfficeImport, 'withoutCep'>

export interface RseePartsImport {
  /** The homes and the offices for `simulateBbioParts`, which gives the Bbio of the building and of each part. */
  readonly bbio: BbioPartsWithoutLimit
  readonly homes: {
    readonly envelope: RseeImport
    /** Empty when `blockers` holds anything. A group can have blockers of its own. */
    readonly zones: readonly RseeZoneOfHomes[]
  }
  readonly offices: {
    readonly envelope: RseeImport
    /** The study for DH of each group, for `simulateGroups`. They have no Cep. Empty when `blockers` holds anything. A group can have blockers of its own, and then none has a DH. */
    readonly groups: readonly OfficesForDh[]
    /** For `simulateGroups`, when there are several. */
    readonly options: RseeOfficeGroupsImport['options']
    /** The only group. Absent when there are several, or when `blockers` holds anything. */
    readonly summer?: OfficesForDh
  }
  /** Why neither part has a DH: equipment that serves both, or may do so. */
  readonly blockers: readonly RseePartsNote[]
  /** What is not calculated for such a building. */
  readonly notCalculated: readonly RseePartsNote[]
  /** The results of the whole building in the file. `zones` or `groups` has the DH of each, in the order of the file. */
  readonly fileResults?: RseeFileResults
}

/** The zones of one use, and what they lead to. */
interface Side { readonly zones: readonly XmlNode[], readonly generations: ReadonlySet<number>, readonly spaces: ReadonlySet<number>, readonly outlets: ReadonlySet<number>, readonly systems: ReadonlySet<number> }

const numbers = (values: Iterable<number | undefined>) => new Set([...values].filter(value => value !== undefined))
const common = <T>(one: ReadonlySet<T>, other: ReadonlySet<T>) => [...one].filter(item => other.has(item))

/** @internal The unheated spaces that the surfaces of a zone name. */
export function spacesBeside(node: XmlNode): number[] {
  return node.children.flatMap(item => item.name === 'Id_Et' ? [Number(item.text)] : spacesBeside(item))
}

function sideOf(input: XmlNode, building: XmlNode, zones: readonly XmlNode[], ledger: Ledger): Side {
  const places = zones.flatMap(zone => groupsOf(ledger, zone).map(group => new Records(input, building, zone, group)))
  return { zones, generations: numbers(places.flatMap(place => [...generationsBehind(place)])), spaces: new Set(zones.flatMap(spacesBeside)),
    outlets: numbers(places.flatMap(place => place.list(place.group, 'Bouche_Conduit_Collection', 'Bouche_Conduit').map(item => place.number(item, 'Id_Systeme_Mecanique')))),
    systems: numbers(places.flatMap(place => place.list(place.zone, 'Ventilation_Mecanique_Collection', 'Ventilation_Mecanique').map(item => place.number(item, 'Index')))) }
}

/** Whether the outlets of one use are on a system that only the other has. */
const drawsOn = (own: Side, other: Side) => [...own.outlets].some(system => !own.systems.has(system) && other.systems.has(system))

/** What stands in the file around the zones of the building. */
interface Site { readonly input: XmlNode, readonly building: XmlNode, readonly homes: Side, readonly offices: Side, readonly elsewhere: readonly Side[], readonly ledger: Ledger }

/** AMB-462. Equipment behind both uses, or behind none that the file names. */
function sharedEquipment({ input, building, homes, offices, elsewhere, ledger }: Site) {
  const blockers = new NoteLines<RseePartsCode>(wording), index = optionalOf(ledger, building, 'Index')
  const generations = ledger.children(ledger.child(input, 'Generation_Collection'), 'Generation')
  const serves = (item: XmlNode, sides: readonly Side[]) => sides.some(side => side.generations.has(optionalOf(ledger, item, 'Index')!))
  const both = generations.filter(item => serves(item, [homes]) && serves(item, [offices])), further = generations.filter(item => serves(item, [offices]) && serves(item, elsewhere))
  // Id_Bat only says where a generation stands (Annexe III p. 666).
  const unclear = generations.filter(item => index !== undefined && optionalOf(ledger, item, 'Id_Bat') === index && !serves(item, [homes, offices, ...elsewhere]))
  if (both.length) blockers.add('SHARED_GENERATION', both.length)
  if (further.length) blockers.add('SHARED_WITH_OTHER_BUILDING', further.length)
  if (unclear.length) blockers.add('UNCLEAR_GENERATION', unclear.length)
  if (drawsOn(homes, offices) || drawsOn(offices, homes)) blockers.add('SHARED_VENTILATION')
  return blockers.list()
}

/** Lifts, panels and car parks belong to the building. They count in Cep alone. */
const ofBuilding = ['Ascenseur_Collection', 'Escalator_Collection', 'PV_install_Collection', 'Parking_Collection']

/**
 * The file as if the building had the zones of one use only, without the generations that serve the others alone and the pipes on them.
 * The homes keep what serves other buildings, which their importers look at, and what belongs to the building.
 */
function fileOf({ input, building, homes, offices, elsewhere, ledger }: Site, use: 'homes' | 'offices'): string {
  const [own, others] = use === 'homes' ? [homes, [offices]] : [offices, [homes, ...elsewhere]], left = (node: XmlNode): XmlNode => use === 'homes' ? node : { ...node, children: node.children.filter(({ name }) => !ofBuilding.includes(name)) }
  const foreign = (index: number | undefined) => index !== undefined && !own.generations.has(index) && others.some(side => side.generations.has(index))
  const alone = left(without(building, 'Zone_Collection', zone => own.zones.includes(zone)))
  const kept = (collection: XmlNode): XmlNode => collection.name === 'Batiment_Collection' ? { ...collection, children: collection.children.map(item => item === building ? alone : item) }
    : collection.name === 'Generation_Collection' ? { ...collection, children: collection.children.filter(item => !foreign(optionalOf(ledger, item, 'Index'))) }
      : /^Distribution_Intergroupe_\w+_Collection$/.test(collection.name) ? { ...collection, children: collection.children.filter(item => !foreign(optionalOf(ledger, item, 'Id_Gen'))) } : collection
  return writeXml(left({ ...input, children: input.children.map(kept) }))
}

/** @internal The maxima of one part, read without the rest of the file, are not those of the building (AMB-464). */
export const plain = (read: RseeImport): RseeImport => ({ ...read, report: withoutCeilings(read.report) })

/** @internal The envelope of a part for `simulateBbioParts`, which knows its floor area as that of a part. */
export function bbioPartOf({ declaration: { id, building, bbio, assumptions } }: RseeImport, partId: string): BbioPartsWithoutLimit['parts'][number] {
  return { id: partId, declaration: { id, bbio, assumptions, building: ofPart(building, partId) } }
}
const ofPart = (building: BioclimaticDeclaration['building'], partId: string) =>
  ({ ...building, regulatoryReferenceSurface: { ...building.regulatoryReferenceSurface!, scope: { kind: 'building-part' as const, partId } } })

/** Every group with its study for DH: beside the others of its zone when there are several, else as the only group of the zone. */
function zonesOfHomes(xml: string, envelope: RseeImport, options: RseeImportOptions): RseeZoneOfHomes[] {
  const stripped = (summer: RseeSummerImport): RseeSummerImport => ({ ...summer, envelope: plain(summer.envelope) })
  if (envelope.declaration.building.zones.some(({ groups }) => groups.length > 1)) return importRseeGroups(xml, options).zones.map(({ groups, options: own }) => ({ groups: groups.map(stripped), options: own }))
  return importRseeZones(xml, options).zones.map(({ summer }) => ({ groups: [stripped(summer)], options: {} }))
}

/** The scope says that these offices are a part, so `simulate` gives them no Cep. */
function officesOf(xml: string, options: RseeImportOptions): { readonly envelope: RseeImport, readonly groups: readonly OfficesForDh[], readonly options: RseeOfficeGroupsImport['options'] } {
  const alone = importRseeOffice(xml, options), several = alone.envelope.declaration.building.zones[0]!.groups.length > 1
  const together = several ? importRseeOfficeGroups(xml, options) : { groups: [alone], options: {} }
  const groups = together.groups.map(({ withoutCep, declaration, ...read }) => {
    void withoutCep
    return { ...read, ...(declaration ? { declaration: { ...declaration, building: ofPart(declaration.building, 'offices') } } : {}) }
  })
  return { envelope: alone.envelope, groups, options: together.options }
}

/**
 * Import a building with homes and offices: its Bbio, and the DH of each part when no equipment serves both (AMB-460). The homes are one zone, or
 * two zones of flats, and the offices one zone. Give `bbio` to `simulateBbioParts`, and the studies of a zone of homes, or those of the offices, to `simulateGroups`.
 */
export function importRseeParts(xml: string, options: RseeImportOptions = {}): RseePartsImport {
  const ledger = new Ledger(), { input, buildings, results, joined } = readStudy(xml, ledger), position = options.building ?? 0, building = buildings[position]
  if (options.building === undefined && buildings.length > 1) refuse('CHOOSE_A_BUILDING', 'This file describes ' + buildings.length + ' buildings. Choose one by its position.')
  if (!building) refuse('CHOOSE_A_BUILDING', 'There is no building at position ' + position + '.')
  const zones = zonesOf(ledger, building), usages = zones.map(zone => optionalOf(ledger, zone, 'Usage'))
  if (!usages.every(usage => usage === 1 || usage === 2 || usage === 3)) refuse('NOT_A_HOUSE', 'Building ' + (position + 1) + ' has usage ' + usages.map(String).join(', ') + '. Only homes (usages 1 and 2) and offices (usage 3) are imported.')
  const sideWith = (offices: boolean) => sideOf(input, building, zones.filter((_, i) => (usages[i] === 3) === offices), ledger), homes = sideWith(false), offices = sideWith(true)
  if (!homes.zones.length || !offices.zones.length) refuse('UNSUPPORTED_ELEMENT', 'This building has only ' + (homes.zones.length ? 'homes. importRsee and importRseeZones read them.' : 'offices. importRsee and importRseeOffice read them.'))
  const sunlit = numbers(ledger.children(ledger.child(building, 'Espace_Tampon_Collection'), 'Espace_Tampon_Solarise').map(item => optionalOf(ledger, item, 'Index')))
  if (common(homes.spaces, offices.spaces).some(space => sunlit.has(space))) {
    refuse('UNSUPPORTED_ELEMENT', 'A sunlit space (Espace_Tampon_Solarise) touches the homes and the offices. Its temperature follows from both in every hour (Annexe III Eq. 108), and they are calculated one after the other (AMB-461).')
  }
  const id = options.id ?? 'rsee-building-' + (position + 1), own = (part: string) => ({ ...options, building: position, id: id + '-' + part })
  const site: Site = { input, building, homes, offices, ledger, elsewhere: buildings.filter(item => item !== building).map(item => sideOf(input, item, zonesOf(ledger, item), ledger)) }
  const homesFile = fileOf(site, 'homes'), officesFile = fileOf(site, 'offices')
  const envelope = plain(importHousing(homesFile, own('homes'))), read = officesOf(officesFile, own('offices'))
  const blockers = sharedEquipment(site), blocked = blockers.length > 0
  const parts = [bbioPartOf(envelope, 'homes'), bbioPartOf(read.envelope, 'offices')], notCalculated = new NoteLines<RseePartsCode>(wording)
  notCalculated.add('CEP_NOT_CALCULATED')
  notCalculated.add('BBIO_LIMIT_NOT_CALCULATED')
  const fileResults = resultsOf(results, ledger.text(building, 'Index'), position, joined.has(building))
  return {
    bbio: { buildingId: id, zoneIds: parts.flatMap(({ declaration }) => declaration.building.zones.map(zone => zone.id)), parts },
    homes: { envelope, zones: blocked ? [] : zonesOfHomes(homesFile, envelope, own('homes')) },
    offices: { envelope: read.envelope, groups: blocked ? [] : read.groups, options: blocked ? {} : read.options, ...(blocked || read.groups.length > 1 ? {} : { summer: read.groups[0]! }) },
    blockers, notCalculated: notCalculated.list(), ...(fileResults ? { fileResults } : {})
  }
}
