// A building with several uses in a study file, such as a school with its canteen and sports hall or homes above offices: its Bbio (AMB-506), and the
// DH of each use and the Cep of the building (AMB-649). Each use becomes a file of its own, and is read as any building with one use is.
import { Ledger } from './rsee-account.js'
import { projectArea } from './rsee-car-park.js'
import type { RseeEnergyImport, RseeEnergyOptions } from './rsee-energy.js'
import { importRseeGroups, type RseeZoneOfGroups } from './rsee-groups.js'
import { readUses, roomsOf, saidOf, type UseOfRooms } from './rsee-office.js'
import { officeGroupsIn, type RseeOfficeGroupsImport, type RseeOfficeImport } from './rsee-office-summer.js'
import { bbioPartOf, plain } from './rsee-parts.js'
import { liftsOf } from './rsee-lifts.js'
import { Records } from './rsee-records.js'
import { commonGenerations, fileOf, sharedBy, sharesPipes, shareSunlitSpace, sideOf, type Side, type Site } from './rsee-sides.js'
import { groupsOf, importHousing, optionalOf, readStudy, refuse, resultsOf, zonesOf, type RseeFileResults, type RseeImport } from './rsee.js'
import type { XmlNode } from './rsee-xml.js'
import { importRseeZones } from './rsee-zones.js'
import { UsageType } from './method/core/building/types.js'
import { prepareLifts, type LiftInstallation, type LiftZone, type LiftZoneOfRooms } from './method/core/lifts.js'
import type { BioclimaticDeclaration, StudyDeclaration } from './house.js'
import type { BbioPartsWithoutLimit } from './parts.js'
import type { ZoneOfUse } from './uses.js'
import { boilerIn, plantGenerationOf, pumpIn } from './common-plant.js'
import { canBeCommon } from './method/simulation/office-common-plant.js'
import { plantsOfUses } from './uses-on-one-plant.js'

const wording = {
  // Why a use has no DH.
  SHARED_GENERATION: 'What heats this use also serves another. That is calculated for boilers, heat networks and heat pumps on outdoor air, when the file says all that they need in each of these uses. Here it does not, or the equipment is of another kind, so none of these uses has a DH (Annexe III §8.17.3, AMB-462, AMB-677, AMB-683, AMB-690 and AMB-691).',
  SHARED_PIPES: 'The same pipes lead from the common generation to this use and to another. How they divide their losses is not calculated, so neither has a DH (AMB-462).',
  PERMIT_DATE: 'Homes share what heats them with this use or are this use, and the file gives no date of the building permit, or one before 2022. The consumption of homes needs it, and the uses on one plant are calculated together. Pass permitDepositDate when the file holds none (AMB-462).',
  PLANT_WITHOUT_CEP: 'What heats this use also serves another. They are calculated together with the whole building, and that lacks something (see `withoutCep`), so this use has no DH either (AMB-462).',
  SHARED_WITH_OTHER_BUILDING: 'A boiler, a heat pump, a substation or a tank serves this use and another building of the file. That is calculated for homes only, so this use has no DH (AMB-462).',
  UNCLEAR_GENERATION: 'The file does not say what a boiler, a heat pump or a tank of this building serves: no emitter and no tap leads to it. It may serve every use, so none has a DH (AMB-462).',
  SHARED_VENTILATION: 'A ventilation system serves this use and another. That is not calculated yet, so neither has a DH (AMB-462).',
  // Why the building has no Cep.
  USE_WITHOUT_CEP: 'The equipment of a use is not calculated, for the reasons that the use gives. Cep is that of all uses together (Annexe III Eqs. 2412 to 2415, AMB-647).',
  SHARED_LIFTS: 'A lift serves several uses, and the file lacks a value of a lift of the building or has one that the method does not take (Annexe III Tableau 309, AMB-652).',
  CAR_PARK_AREAS: 'The car parks are divided by the floor areas of all buildings of the file, and one of these areas is missing (Annexe III p. 1323).',
  HOT_WATER_OF_ONE_USE: 'A use of the building has no hot water. Annexe III §9.24 assumes water heaters in a building without any, and does not say what holds when only one of its uses has none, or how the uses share them. So there is no published Cep. Closest to official results nothing is assumed, and the Cep is there (AMB-648).',
  // What the results leave out.
  BBIO_LIMIT_NOT_CALCULATED: 'The highest Bbio, Cep and Cep,nr allowed are not calculated. Those of the building are the means of those of its parts by floor area (annex to article R. 172-4, chapter II). The ones in the file are shown when they are there (AMB-464).'
} as const
export type RseeUsesCode = keyof typeof wording
export interface RseeUsesNote { readonly code: RseeUsesCode, readonly message: string, readonly count?: number, /** The uses that it is about. */ readonly uses?: readonly RseeBuildingUse[] }

const names = { 3: 'offices', 4: 'primary-school', 5: 'secondary-school', 7: 'higher-education', 13: 'restaurant-all-day', 14: 'restaurant-one-meal', 15: 'restaurant-seven-days', 16: 'restaurant-six-days', 17: 'shop', 6: 'library', 12: 'creche', 18: 'changing-rooms', 8: 'hotel-night', 9: 'large-hotel-night', 10: 'hotel-day', 11: 'large-hotel-day', 19: 'residential-care', 20: 'health-night', 21: 'health-day', 22: 'airport', 23: 'industry-three-shifts', 24: 'industry-day',
  25: 'sports-hall', 26: 'canteen', 27: 'canteen-three-meals', 28: 'private-sports' } as const satisfies Record<UseOfRooms, string>
/** What a part of the building is for. Homes are the usages 1 and 2 of Annexe III Tableau 4, and the others have the names of `names`. */
export type RseeBuildingUse = 'homes' | typeof names[UseOfRooms]

/** One use of the building, read as if it stood alone. */
export interface RseeUse {
  readonly use: RseeBuildingUse
  /** What `importRsee` reads of it. */
  readonly envelope: RseeImport
  /** Only of homes: each group of each zone with its study, as `importRseeGroups` gives them. Empty when `blockers` holds anything. */
  readonly homes?: readonly Pick<RseeZoneOfGroups, 'energy' | 'options'>[]
  /** Only of the other uses: each group with its study, as `importRseeOfficeGroups` gives them. Without groups when `blockers` holds anything. */
  readonly rooms?: Omit<RseeOfficeGroupsImport, 'envelope'>
  /** Boilers, a heat network or heat pumps serve this use and another. Its DH then comes only from `studies`, which `simulateUses` calculates together (AMB-462 and AMB-677). The studies of homes say so with `servesOtherUses`, and have none in `summer`. */
  readonly onCommonPlant?: true
  /** Why this use has no DH: equipment that serves others too, or may do so. A group can have blockers of its own. */
  readonly blockers: readonly RseeUsesNote[]
}
/** A use for `simulateUses`, with a declaration in the place of each study. */
export interface RseeStudiesOfUse {
  readonly id: RseeBuildingUse
  readonly zones: readonly (Omit<ZoneOfUse, 'groups'> & { readonly groups: readonly (StudyDeclaration | BioclimaticDeclaration)[] })[]
}
export interface RseeUsesImport {
  /** For `simulateBbioParts`, which gives the Bbio of the building and of each part. The identifier of a part is its use. */
  readonly bbio: BbioPartsWithoutLimit
  /** In the order of the file. */
  readonly uses: readonly RseeUse[]
  /** For `simulateUses`, after `compileDeclaration` of homes and `compileBioclimatic` of the other uses. Absent when `withoutCep` holds anything. */
  readonly studies?: readonly RseeStudiesOfUse[]
  /** Why the building has no Cep. The uses without `blockers` may still have their DH. */
  readonly withoutCep: readonly RseeUsesNote[]
  /** Why only the calculation closest to official results gives a Cep. */
  readonly withoutPublishedCep: readonly RseeUsesNote[]
  /** What is not calculated for such a building. */
  readonly notCalculated: readonly RseeUsesNote[]
  /** The results of the whole building in the file. */
  readonly fileResults?: RseeFileResults
}

const note = (code: RseeUsesCode, more: Pick<RseeUsesNote, 'count' | 'uses'> = {}): RseeUsesNote => ({ code, message: wording[code], ...more })

/** The zones of each use, in the order of the file. */
function zonesByUse(ledger: Ledger, zones: readonly XmlNode[], label: string): Map<RseeBuildingUse, XmlNode[]> {
  const usages = zones.map(zone => optionalOf(ledger, zone, 'Usage')), found = new Map<RseeBuildingUse, XmlNode[]>()
  zones.forEach((zone, i) => {
    const usage = usages[i], rooms = roomsOf(usage)
    if (!rooms && usage !== 1 && usage !== 2) {
      return refuse('NOT_A_HOUSE', label + ' has usage ' + usages.map(String).join(', ') + '. Only these uses are imported: homes (1 and 2), ' + readUses() + '.')
    }
    const use = rooms ? names[rooms] : 'homes', own = found.get(use)
    if (own && rooms) refuse('SEVERAL_ZONES', label + ' has several zones of the same use: ' + saidOf(rooms) + ' (usage ' + rooms + '). One zone of each use is imported, or two zones of flats.')
    if (own) own.push(zone)
    else found.set(use, [zone])
  })
  return found
}

/** What of the equipment of a use serves others too. Homes look at the other buildings themselves. Whether a common generation is calculated follows once all uses are read. */
function blockersOf(site: Site, own: Side, use: RseeBuildingUse): RseeUsesNote[] {
  const { withUses, withOtherBuildings, unclear, ventilation } = sharedBy(site, own)
  return [...(withUses > 1 ? [note('SHARED_GENERATION', { count: withUses })] : []), ...(withUses && sharesPipes(site, own) ? [note('SHARED_PIPES')] : []), ...(withOtherBuildings && use !== 'homes' ? [note('SHARED_WITH_OTHER_BUILDING', { count: withOtherBuildings })] : []),
    ...(unclear ? [note('UNCLEAR_GENERATION', { count: unclear })] : []), ...(ventilation ? [note('SHARED_VENTILATION')] : [])]
}

/** The uses with a zone that a lift stops in, by the Index of the zones (`C`, Annexe III Tableau 309). */
const sidesOnLift = (lift: XmlNode, { sides, ledger }: Site) => {
  const zones = new Set((ledger.text(lift, 'C') ?? '').trim().split(/\s+/).map(Number))
  return sides.filter(side => side.zones.some(zone => zones.has(optionalOf(ledger, zone, 'Index') ?? NaN)))
}
/** Whether a lift of the building serves several uses. Then all its lifts are read for the building. */
const hasCommonLift = (site: Site) => (site.ledger.child(site.building, 'Ascenseur_Collection')?.children ?? []).some(lift => sidesOnLift(lift, site).length > 1)
/** What of the building stays in the file of a use: a lift that serves it alone or that nobody can place, the car parks and the solar panels. Its importers say what they cannot read. */
const keptFor = (own: Side, site: Site, areCommon: boolean) => (item: XmlNode): boolean => {
  if (item.name !== 'Ascenseur') return true
  const served = sidesOnLift(item, site)
  return served.length === 0 || (!areCommon && served.length === 1 && served[0] === own)
}

/** The zones of a use as a lift sees them, by the Index of the file: flats with their number and mean area, another use with its whole useful area (Annexe III Eqs. 2280 and 2281). */
function zonesOnLifts({ ledger }: Site, { zones }: Side, { envelope: { declaration: { building } } }: RseeUse): [number, LiftZone | LiftZoneOfRooms][] {
  return zones.flatMap((node, z): [number, LiftZone | LiftZoneOfRooms][] => {
    const index = optionalOf(ledger, node, 'Index'), zone = building.zones[z]!, { id, usage, dwellingInfo, groups } = zone
    if (index === undefined || usage === UsageType.SINGLE_FAMILY_HOUSE) return []
    return [[index, usage === UsageType.COLLECTIVE_HOUSING ? { id, numberOfDwellings: dwellingInfo!.numberOfDwellings, averageDwellingArea: dwellingInfo!.averageDwellingArea }
      : { id, usage: usage as LiftZoneOfRooms['usage'], areaM2: groups.reduce((sum, { area }) => sum + (area as number), 0) }]]
  })
}
/** All lifts of a building in which one serves several uses, or nothing when one of them cannot be calculated. */
function commonLifts(site: Site, uses: readonly RseeUse[]): LiftInstallation | undefined {
  const [zone] = site.sides[0]!.zones as [XmlNode], records = new Records(site.input, site.building, zone, groupsOf(site.ledger, zone)[0]!)
  const found = liftsOf(records, new Map(uses.flatMap((use, i) => zonesOnLifts(site, site.sides[i]!, use))))
  if (found === undefined || found === 'NONE') return undefined
  try { prepareLifts(found, found.zones[0]!.id) } catch { return undefined }
  return found
}
/** The study of a use with the lifts of the building, where one of them stops in its zone. */
function withLifts<D extends StudyDeclaration | BioclimaticDeclaration>(study: D, lifts: LiftInstallation): D {
  if (!lifts.zones.some(({ id }) => id === study.building.zones[0]!.id)) return study
  if (!('installation' in study)) return { ...study, officeEquipment: { ...(study as BioclimaticDeclaration).officeEquipment, lifts } } as D
  const { house } = study.installation, { thc } = house as unknown as { readonly thc: { readonly installedUses: object } }
  return { ...study, installation: { ...study.installation, house: { ...house, thc: { ...thc, installedUses: { ...thc.installedUses, occupantMobility: 'LIFTS', lifts } } } } } as D
}

/** The same for every study of a use, so that nobody reads one without them. */
function useWithLifts(use: RseeUse, lifts: LiftInstallation): RseeUse {
  const own = <T extends { readonly declaration?: StudyDeclaration | BioclimaticDeclaration }>(read: T): T => read.declaration ? { ...read, declaration: withLifts(read.declaration, lifts) } : read
  return { ...use, ...(use.homes && { homes: use.homes.map(zone => ({ ...zone, energy: zone.energy.map(own) })) }), ...(use.rooms && { rooms: { ...use.rooms, groups: use.rooms.groups.map(own) } }) }
}

/** The car parks are shared out by the areas of the whole project, which the file of one use does not have (Annexe III p. 1323). */
function withProjectArea<T>(declared: T, areaM2: number | undefined): T {
  if (areaM2 === undefined) return declared
  const change = (value: unknown): unknown => Array.isArray(value) ? value.map(change) : value === null || typeof value !== 'object' ? value
    : Object.fromEntries(Object.entries(value).map(([key, item]) => [key, key === 'projectReferenceAreaM2' ? areaM2 : change(item)]))
  return change(declared) as T
}

/** Every group of homes with its study: beside the others of its zone when there are several, else as the only group of the zone. */
function homesIn(xml: string, envelope: RseeImport, options: RseeEnergyOptions, areaM2: number | undefined): NonNullable<RseeUse['homes']> {
  const own = (energy: RseeEnergyImport): RseeEnergyImport => ({ ...energy, summer: { ...energy.summer, envelope: plain(energy.summer.envelope) }, ...(energy.declaration && { declaration: withProjectArea(energy.declaration, areaM2) }) })
  if (envelope.declaration.building.zones.some(({ groups }) => groups.length > 1)) return importRseeGroups(xml, options).zones.map(({ energy, options: more }) => ({ energy: energy.map(own), options: more }))
  return importRseeZones(xml, options).zones.map(energy => ({ energy: [own(energy)], options: {} }))
}
/** Hot water that the text assumes counts for the building, and the other uses have some (AMB-648). */
const isDry = ({ declaration }: RseeOfficeImport) => declaration?.officeEquipment?.hotWater?.kind === 'NONE_IN_THE_PROJECT'

function readUse(site: Site, own: Side, use: RseeBuildingUse, options: RseeEnergyOptions, areaM2: number | undefined, areCommon: boolean): RseeUse {
  const { permitDepositDate, ...plainOptions } = options, blockers = blockersOf(site, own, use), xml = fileOf(site, own, { homes: use === 'homes', keeps: keptFor(own, site, areCommon) })
  if (use === 'homes') {
    const envelope = plain(importHousing(xml, plainOptions))
    return { use, envelope, homes: blockers.length ? [] : homesIn(xml, envelope, { ...plainOptions, ...(permitDepositDate && { permitDepositDate }) }, areaM2), blockers }
  }
  const { envelope, groups, options: together } = officeGroupsIn(xml, plainOptions, sharedBy(site, own).withUses > 0)
  const read = groups.map(group => ({ ...group, envelope: plain(group.envelope), ...(group.declaration && { declaration: withProjectArea(group.declaration, areaM2) }) }))
  return { use, envelope: plain(envelope), rooms: blockers.length ? { groups: [], options: {} } : { groups: read, options: together }, blockers }
}

/** The declarations of a use for its Cep, or nothing when one of its groups lacks something. */
function studiesOf({ use, homes, rooms }: RseeUse): RseeStudiesOfUse | undefined {
  const zones = homes ? homes.map(({ energy, options }) => ({ ...options, groups: energy.map(({ declaration }) => declaration) }))
    : [{ ...rooms!.options, groups: rooms!.groups.map(({ declaration, withoutCep }) => withoutCep.length ? undefined : declaration) }]
  if (!zones.length || !zones.every(({ groups }) => groups.length && groups.every(group => group !== undefined))) return undefined
  return { id: use, zones: zones as RseeStudiesOfUse['zones'] }
}

type OfRooms = NonNullable<BioclimaticDeclaration['officeEquipment']>
const declaredIn = (use: RseeUse): readonly (StudyDeclaration | BioclimaticDeclaration)[] => studiesOf(use)?.zones.flatMap(({ groups }) => groups) ?? []
/** Homes that say that their boiler, network or heat pump also serves another use, so that nobody calculates them without it. */
function marked(declaration: StudyDeclaration): StudyDeclaration {
  const plant = boilerIn(declaration)?.boiler ?? pumpIn(declaration)?.pump, { installation } = declaration, mark = { servesOtherUses: true }
  if (!plant) return declaration
  const own = 'system' in plant ? { ...plant, system: { ...plant.system, ...mark } } : { ...plant, installation: { ...plant.installation, ...mark } }
  return { ...declaration, installation: { ...installation, components: installation.components.map(component => component === plant ? own as typeof component : component) } }
}
/** The same for one group. The study for its DH alone can have equipment that stands for the plant, so there is none. */
function onPlantOfUses({ declaration, summer, ...read }: RseeEnergyImport): RseeEnergyImport {
  const { declaration: alone, ...known } = summer
  void alone
  return { ...read, ...(declaration && { declaration: marked(declaration) }), summer: known }
}
/** The rooms of a use on the common plant with this name. */
function namedOn(use: RseeUse, sharedAs: string, connection: 'PERMANENT' | 'ISOLATABLE'): RseeUse {
  if (!use.rooms) return { ...use, homes: use.homes!.map(zone => ({ ...zone, energy: zone.energy.map(onPlantOfUses) })), onCommonPlant: true }
  const groups = use.rooms.groups.map(group => {
    const own = group.declaration?.officeEquipment, heating = own?.heating
    return !heating || !canBeCommon(heating as unknown as Parameters<typeof canBeCommon>[0]) ? group : { ...group, declaration: { ...group.declaration!, officeEquipment: { ...own, heating: { ...heating, sharedAs, connection } } as OfRooms } }
  })
  return { ...use, rooms: { ...use.rooms, groups }, onCommonPlant: true }
}
/** These uses on their common generation, or nothing when it is not calculated for them. */
function onOnePlant(uses: readonly RseeUse[], name: string, isAlwaysConnected: boolean): RseeUse[] | undefined {
  const homes = uses.find(use => use.homes), [flat] = homes ? declaredIn(homes) : [], plant = flat && 'installation' in flat ? plantGenerationOf(flat) : undefined
  if (homes && !plant) return undefined
  const named = uses.map(use => namedOn(use, plant ?? name, isAlwaysConnected ? 'PERMANENT' : 'ISOLATABLE')), placed = named.flatMap((use, i) => declaredIn(use).map(study => ({ use: i, path: use.use, study })))
  if (named.some(use => !declaredIn(use).length)) return undefined
  try {
    const plants = plantsOfUses(placed, () => 'the same')
    return plants.length === 1 && plants[0]!.uses.length === uses.length ? named : undefined
  } catch { return undefined }
}
/** Without the equipment that is calculated with that of others alone. */
const blockedBy = (use: RseeUse, code: RseeUsesCode): RseeUse => {
  const { use: name, envelope, blockers } = use
  return { use: name, envelope, ...(use.homes ? { homes: [] } : { rooms: { groups: [], options: {} } }), blockers: blockers.length ? blockers : [note(code, code === 'SHARED_GENERATION' ? { count: 1 } : {})] }
}
/** The homes lack nothing but the date of the permit. */
const needsDate = ({ homes }: RseeUse) => homes?.some(({ energy }) => energy.some(({ blockers }) => blockers.length > 0)) === true && homes.every(({ energy }) => energy.every(({ blockers }) => blockers.every(({ code }) => code === 'PERMIT_DATE')))
/** The uses with what heats several of them named alike, or with the reason why it is not calculated. */
function withCommonPlants(site: Site, uses: readonly RseeUse[]): readonly RseeUse[] {
  return commonGenerations(site).reduce<readonly RseeUse[]>((all, { index, isAlwaysConnected, sides }) => {
    const on = all.filter((_, i) => sides.includes(site.sides[i]!)), isFree = on.every(({ blockers }) => !blockers.length), named = isFree && isAlwaysConnected !== undefined ? onOnePlant(on, 'common-generation-' + index, isAlwaysConnected) : undefined
    return all.map(use => !on.includes(use) ? use : named?.[on.indexOf(use)] ?? blockedBy(use, isFree && on.some(needsDate) ? 'PERMIT_DATE' : 'SHARED_GENERATION'))
  }, uses)
}

/** Why the building has no Cep. */
function withoutCepOf(site: Site, uses: readonly RseeUse[], areasKnown: boolean, hasLifts: boolean): RseeUsesNote[] {
  const { input, building, ledger } = site, missing = uses.filter(use => !studiesOf(use)).map(({ use }) => use), records = new Records(input, building, site.sides[0]!.zones[0]!, groupsOf(ledger, site.sides[0]!.zones[0]!)[0]!)
  return [...(missing.length ? [note('USE_WITHOUT_CEP', { uses: missing })] : []), ...(hasLifts ? [] : [note('SHARED_LIFTS')]),
    ...(!areasKnown && records.any(input, 'Parking_Collection') ? [note('CAR_PARK_AREAS')] : [])]
}

/**
 * Import a building with several uses: homes, offices, schools, higher education, restaurants, shops, libraries, crèches, changing rooms, hotels, health establishments, residential care, airports, industry, sports halls and school canteens. Each use is one
 * zone, and homes can be two zones of flats. Give `bbio` to `simulateBbioParts` (AMB-506), and `studies` to `simulateUses` for the DH of each use and the
 * Cep of the building (AMB-649). A use without `blockers` and not on a common plant also has its DH alone, with `simulateGroups`.
 */
export function importRseeUses(xml: string, options: RseeEnergyOptions = {}): RseeUsesImport {
  const ledger = new Ledger(), { input, buildings, results, joined } = readStudy(xml, ledger), position = options.building ?? 0, building = buildings[position], label = 'Building ' + (position + 1)
  if (options.building === undefined && buildings.length > 1) refuse('CHOOSE_A_BUILDING', 'This file describes ' + buildings.length + ' buildings. Choose one by its position.')
  if (!building) refuse('CHOOSE_A_BUILDING', 'There is no building at position ' + position + '.')
  const found = [...zonesByUse(ledger, zonesOf(ledger, building), label)]
  if (found.length < 2) refuse('UNSUPPORTED_ELEMENT', label + ' has one use. importRsee reads it.')
  const site: Site = { input, building, ledger, sides: found.map(([, zones]) => sideOf(input, building, zones, ledger)), elsewhere: buildings.filter(item => item !== building).map(item => sideOf(input, item, zonesOf(ledger, item), ledger)) }
  if (shareSunlitSpace(building, site.sides, ledger)) {
    refuse('UNSUPPORTED_ELEMENT', 'A sunlit space (Espace_Tampon_Solarise) touches several uses of the building. Its temperature follows from all of them in every hour (Annexe III Eq. 108), and they are calculated one after the other (AMB-461).')
  }
  const id = options.id ?? 'rsee-building-' + (position + 1), [[, [zone]]] = found as [[RseeBuildingUse, [XmlNode]]], areaM2 = projectArea(new Records(input, building, zone, groupsOf(ledger, zone)[0]!))
  const areCommon = hasCommonLift(site), read = withCommonPlants(site, found.map(([use], i) => readUse(site, site.sides[i]!, use, { ...options, building: position, id: id + '-' + use }, areaM2, areCommon))), lifts = areCommon ? commonLifts(site, read) : undefined, known = lifts ? read.map(use => useWithLifts(use, lifts)) : read,
    isWhole = !withoutCepOf(site, known, areaM2 !== undefined, !areCommon || lifts !== undefined).length, uses = known.map(use => use.onCommonPlant && !isWhole ? blockedBy(use, 'PLANT_WITHOUT_CEP') : use)
  const parts = uses.map(({ use, envelope }) => bbioPartOf(envelope, use)), withoutCep = withoutCepOf(site, uses, areaM2 !== undefined, !areCommon || lifts !== undefined), dry = uses.filter(({ rooms }) => rooms?.groups.some(isDry)).map(({ use }) => use)
  const fileResults = resultsOf(results, ledger.text(building, 'Index'), position, joined.has(building))
  return {
    bbio: { buildingId: id, zoneIds: parts.flatMap(({ declaration }) => declaration.building.zones.map(own => own.id)), parts },
    uses, ...(withoutCep.length ? {} : { studies: uses.map(use => studiesOf(use)!) }), withoutCep, withoutPublishedCep: dry.length ? [note('HOT_WATER_OF_ONE_USE', { uses: dry })] : [],
    notCalculated: [note('BBIO_LIMIT_NOT_CALCULATED')], ...(fileResults ? { fileResults } : {})
  }
}
