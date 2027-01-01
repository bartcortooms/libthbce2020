// Homes that a study file describes in several thermal groups of one zone, for the DH of each (AMB-230) and the Cep of all (AMB-233). Each group becomes a study of its own,
// read as the only group of a zone is. `simulateGroups` runs the groups of a zone together, because they share its air.
import { groupsOf, importHousing, zonesOf, type RseeImport } from './rsee.js'
import { readPlant } from './rsee-coils.js'
import { Ledger } from './rsee-account.js'
import { withoutCeilings } from './rsee-ceilings.js'
import { isBalanced } from './rsee-balanced.js'
import { Records } from './rsee-records.js'
import { equipmentBeside, homesOnTaps, isFlats, Lines, permitDate, type RseeSummerImport, type Sharing } from './rsee-summer.js'
import { envelopeOf, generationsBehind, without } from './rsee-zones.js'
import { createStandardCollectiveDwellingInfo } from './method/core/internal-gains/collective-scenario.js'
import { squareMeters } from './method/utils/units.js'
import { energyBeside, permitOf, type EnergyPlace, type RseeEnergyImport, type RseeEnergyOptions } from './rsee-energy.js'
import { boilerOfHomes } from './rsee-boiler.js'
import { extractPump, generationsOf, Lines as EnergyLines } from './rsee-equipment.js'
import { powerOf } from './rsee-heaters.js'
import { warmsNoRoom } from './rsee-direct-substation.js'
import { machineAndTank } from './rsee-shared-pump.js'
import { withSunspacesOf } from './rsee-sunspace.js'
import { generationsBehindTaps, onlyHeatPump } from './rsee-tanks.js'
import type { GroupsOptions } from './groups.js'
import { meanHomeArea } from './groups-together.js'
import type { BioclimaticDeclaration } from './house.js'
import type { XmlNode } from './rsee-xml.js'

/** The groups of one zone. When one of them has a blocker, none has a DH, because they share their air. */
export interface RseeZoneOfGroups {
  /** Each group in the order of the file, with its study for DH. That study is not a building of its own. */
  readonly groups: readonly RseeSummerImport[]
  /** The same groups with their real heating and hot water, for Cep. When one of them has a blocker, the zone has no Cep. */
  readonly energy: readonly RseeEnergyImport[]
  /** What `simulateGroups` needs besides the studies: the group that is the hall, and the number of houses behind each mean house. */
  readonly options: Pick<GroupsOptions, 'hall' | 'houses'>
}

export interface RseeGroupsImport {
  /** The envelope of the whole building, for its Bbio. */
  readonly envelope: RseeImport
  readonly zones: readonly RseeZoneOfGroups[]
}

const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0)

/** The envelope of one group as that of a whole building, with the DH that the file prints for it. */
function envelopeOfGroup(whole: RseeImport, zonePlace: number, place: number, homes: number): RseeImport {
  const { declaration, report } = whole, { building, bbio } = declaration, zone = building.zones[0]!, group = zone.groups[place]!, { envelope: surfaces } = building
  const own = <T extends { groupId?: string }>(items: readonly T[]) => items.filter(item => item.groupId === group.id)
  const { sharedZoneBbio, ...rest } = bbio, [air] = [sharedZoneBbio!].flat(), start = own(air!.initialHumidity)
  // The Hall has its conventional airflow with the shared air of the zone. A group alone has it itself.
  const [hall] = own(air!.hallVentilationSystems ?? []), airflow = hall && { residentialBbioVentilationSystems: [{ systemId: hall.systemId, groupId: group.id, hygieneFlow: hall.extract.base }] }
  const alone = {
    ...declaration, id: group.id + '-study',
    assumptions: declaration.assumptions.filter(({ inputPath }) => !inputPath.startsWith('bbio.sharedZoneBbio') || inputPath.endsWith(`.initialHumidity[${place}].humidity`))
      .map(item => item.inputPath.startsWith('bbio.sharedZoneBbio') ? { ...item, inputPath: 'bbio.initialHumidity[0].humidity' } : item),
    building: { ...withSunspacesOf(building, [group.id]), regulatoryReferenceSurface: { ...building.regulatoryReferenceSurface, value: group.area },
      zones: [{ ...zone, groups: [{ ...group, ...airflow }], dwellingInfo: isFlats(whole) ? createStandardCollectiveDwellingInfo(squareMeters(group.area), homes) : { numberOfDwellings: homes, averageDwellingArea: group.area / homes } }],
      envelope: { ...surfaces, walls: own(surfaces.walls), windows: own(surfaces.windows), floors: own(surfaces.floors), roofs: own(surfaces.roofs),
        linearThermalBridges: surfaces.linearThermalBridges.filter(({ groupIds }) => (groupIds as readonly string[]).includes(group.id)) } },
    bbio: { ...rest, initialHumidity: start }
  } as unknown as BioclimaticDeclaration
  const { fileResults, ...said } = withoutCeilings(report), printed = fileResults?.groups?.filter(item => item.zone === zonePlace)[place]
  const { dh, dhMax } = printed ?? {}
  return { declaration: globalThis.structuredClone(alone), report: { ...said, building: { ...said.building, dwellings: homes },
    ...(printed ? { fileResults: { ...(fileResults?.withoutHotWater ? { withoutHotWater: true } : {}), ...(dh === undefined ? {} : { dh }), ...(dhMax === undefined ? {} : { dhMax }) } } : {}) } }
}

/** One group of the file with the links of its equipment. */
interface Place { readonly building: XmlNode, readonly zone: XmlNode, readonly group: XmlNode, readonly reached: ReadonlySet<number | undefined>, readonly area: number }

/** Every group of the file, also of other buildings, because a machine may serve them too. */
function everyGroup(input: XmlNode, records: Records): Place[] {
  return records.list(input, 'Batiment_Collection', 'Batiment').flatMap(building => records.list(building, 'Zone_Collection', 'Zone').flatMap(zone =>
    records.list(zone, 'Groupe_Collection', 'Groupe').map(group => ({ building, zone, group, reached: generationsBehind(new Records(input, building, zone, group)), area: records.number(group, 'SHAB') ?? Number.NaN }))))
}

/** The extract units behind the outlets of a group. A unit that serves several groups gives each the part of its fan that its outlets have in the airflow. */
function unitsOf(records: Records, zone: XmlNode, group: XmlNode): XmlNode {
  const units = records.list(zone, 'Ventilation_Mecanique_Collection', 'Ventilation_Mecanique'), all = records.list(zone, 'Groupe_Collection', 'Groupe')
  const outlets = (of: XmlNode) => records.list(of, 'Bouche_Conduit_Collection', 'Bouche_Conduit')
  const unitOf = (outlet: XmlNode) => {
    const link = records.number(outlet, 'Id_Systeme_Mecanique')
    return link === undefined && units.length === 1 ? units[0] : units.find(unit => link !== undefined && records.number(unit, 'Index') === link)
  }
  // An outlet without its unit, or a unit without an outlet: every unit stays, and the reading of the group says what is wrong.
  const linked = all.flatMap(outlets).map(unitOf)
  if (linked.includes(undefined) || !units.every(unit => linked.includes(unit))) return zone
  const flowOf = (from: readonly XmlNode[], unit: XmlNode, name: string) => sum(from.flatMap(outlets).filter(outlet => unitOf(outlet) === unit).map(outlet => records.amount(outlet, name) ?? 0))
  const partOf = (unit: XmlNode, name: string) => flowOf([group], unit, name) / flowOf(all, unit, name)
  const divided = (unit: XmlNode): XmlNode => ({ ...unit, children: unit.children.map(item => {
    const flow = item.name === 'Pvent_base_rep' ? 'Qv_rep_base' : item.name === 'Pvent_pointe_rep' ? 'Qv_rep_pointe' : undefined, part = flow && partOf(unit, flow)
    return part !== undefined && part < 1 ? { ...item, text: String(Number(item.text.trim().replace(',', '.')) * part) } : item
  }) })
  const own = new Set(outlets(group).map(unitOf))
  return { ...zone, children: zone.children.map(child => child.name === 'Ventilation_Mecanique_Collection' ? { ...child, children: child.children.filter(unit => own.has(unit)).map(divided) } : child) }
}

/** Whether a balanced unit of the group also has outlets in another one. Its exchanger mixes the stale air of all groups (Annexe III Eq. 472, p. 374), so none can be calculated alone. */
function sharesBalancedUnit(records: Records, { zone, group }: Place): boolean {
  const linksOf = (of: XmlNode) => records.list(of, 'Bouche_Conduit_Collection', 'Bouche_Conduit').map(outlet => records.number(outlet, 'Id_Systeme_Mecanique'))
  const elsewhere = new Set(records.list(zone, 'Groupe_Collection', 'Groupe').filter(other => other !== group).flatMap(linksOf)), own = linksOf(group)
  return records.list(zone, 'Ventilation_Mecanique_Collection', 'Ventilation_Mecanique').some(unit => isBalanced(records, unit) && [own, [...elsewhere]].every(links => links.includes(records.number(unit, 'Index'))))
}

/** The records of one group, as if its zone had no other, and what stands in the way of that. `divides` tells which machines among the rooms can serve both zones. */
function placeOf(input: XmlNode, everywhere: readonly Place[], { building, zone, group, reached }: Place, records: Records, divides: (generation: XmlNode) => boolean) {
  const numberOf = (generation: XmlNode) => records.number(generation, 'Index'), generations = records.list(input, 'Generation_Collection', 'Generation')
  const servedBy = (generation: XmlNode) => everywhere.filter(place => place.reached.has(numberOf(generation)))
  // Annexe III Eqs. 988 and 989: the groups of the building in which it stands, by floor area.
  const partOf = (generation: XmlNode) => {
    const inside = servedBy(generation).filter(place => place.building === building), total = sum(inside.map(({ area }) => area))
    return inside.some(place => place.group === group) ? inside.find(place => place.group === group)!.area / total : 1
  }
  const inHeatedRooms = (generation: XmlNode) => records.number(generation, 'Pos_Gen') !== 0 && !warmsNoRoom(records, generation) && records.any(generation, 'Production_Stockage_ECS_Collection', 'Generateur_Collection')
  const elsewhere = generations.some(item => reached.has(numberOf(item)) && inHeatedRooms(item) && servedBy(item).some(place => place.building !== building || (place.zone !== zone && !divides(item))))
  const kept = without(input, 'Generation_Collection', item => reached.has(numberOf(item)) || !servedBy(item).length)
  const alone = without(unitsOf(records, zone, group), 'Groupe_Collection', item => item === group)
  const own = { ...building, children: building.children.map(child => child.name === 'Zone_Collection' ? { ...child, children: [alone] } : child) }
  return { records: new Records(kept, own, alone, group), partOf, elsewhere }
}

/**
 * The generations with a tank and its machine for each house of the zone: nb_assembl is the number of houses, and nothing stands outside them (AMB-234).
 * When these machines also heat the rooms, they are one plant that `simulateGroups` divides by demand.
 */
function machinesOfHouses(records: Records, input: XmlNode, members: readonly Place[], houses: number): ReadonlySet<XmlNode> {
  return new Set(records.list(input, 'Generation_Collection', 'Generation').filter(item => {
    const tanks = records.list(item, 'Production_Stockage_ECS_Collection', 'Production_Stockage')
    return members.every(({ reached }) => reached.has(records.number(item, 'Index'))) && records.number(item, 'Pos_Gen') === 1 && !machineAndTank(records, item) && tanks.length === 1 && records.number(tanks[0], 'nb_assembl') === houses
  }))
}
/** How many flats of the group have their taps on this generation. Not a number when the file does not say it. */
function homesOnGeneration(records: Records, { building, zone, group }: Place, generation: XmlNode): number {
  const own = new Records(records.input, building, zone, group), homes = homesOnTaps(own, true, own.list(group, 'Emetteur_ECS_Collection', 'Emetteur_ECS'))
  return homes ? sum(generationsBehindTaps({ records: own }).map((index, i) => index === records.number(generation, 'Index') ? homes[i]! : 0)) : Number.NaN
}
/** Machines of which each home has its own: a water heater, and a heat pump on extracted air that also heats the rooms (Annexe III p. 1448, AMB-379). */
const ownMachine: ReadonlySet<string> = new Set(['Source_Ballon_Base_Thermodynamique_Elec', extractPump])
/**
 * The generations of such machines that serve several groups of the building and hold one tank with its machine for each flat on their taps (AMB-286).
 * They serve no other building, and have no other heater.
 */
function heatersOfFlats(records: Records, input: XmlNode, everywhere: readonly Place[], members: readonly Place[]): ReadonlySet<XmlNode> {
  return new Set(records.list(input, 'Generation_Collection', 'Generation').filter(item => {
    const index = records.number(item, 'Index'), served = everywhere.filter(({ reached }) => reached.has(index)), tanks = records.list(item, 'Production_Stockage_ECS_Collection', 'Production_Stockage'), [tank] = tanks
    const machines = records.child(tank, 'Source_Ballon_Base_Collection')?.children ?? []
    return served.length > 1 && served.every(place => members.includes(place)) && records.number(item, 'Pos_Gen') === 1 && tanks.length === 1 && !records.any(item, 'Generateur_Collection') &&
      machines.length === 1 && ownMachine.has(machines[0]!.name) && records.number(tank, 'nb_assembl') === sum(served.map(place => homesOnGeneration(records, place, item)))
  }))
}

const tanksIn = (records: Records, generation: XmlNode) => records.number(records.list(generation, 'Production_Stockage_ECS_Collection', 'Production_Stockage')[0], 'nb_assembl')!

/** The same file with only the tanks of so many homes in each of those generations. */
const withTanksOf = (input: XmlNode, own: ReadonlySet<XmlNode>, homesOn: (generation: XmlNode) => number): XmlNode => {
  const counted = (node: XmlNode, homes: number): XmlNode => ({ ...node, children: node.children.map(item => item.name === 'nb_assembl' ? { ...item, text: String(homes) } : counted(item, homes)) })
  return { ...input, children: input.children.map(child => child.name === 'Generation_Collection' ? { ...child, children: child.children.map(item => own.has(item) ? counted(item, homesOn(item)) : item) } : child) }
}

/** The groups of the building that share a generation, all of them or those of one zone, and their homes. */
interface Scope { readonly members: readonly Place[], readonly homes: number, readonly generationId: string }
/** What the groups of a building have together (AMB-233, AMB-430). */
class SharedByGroups {
  readonly #common: readonly { readonly scope: Scope, readonly generations: readonly XmlNode[] }[]
  /** Whether something serves some groups of a zone or of the building and not all, or one group has something with its zone and something else with the building. */
  readonly #unread = new Set<Place>()

  constructor(input: XmlNode, private readonly records: Records, scopes: readonly Scope[], own: ReadonlySet<XmlNode>, private readonly flats: boolean) {
    const [whole] = scopes as [Scope], found = new Map<Scope, XmlNode[]>()
    for (const item of records.list(input, 'Generation_Collection', 'Generation')) {
      const served = own.has(item) ? [] : whole.members.filter(({ reached }) => reached.has(records.number(item, 'Index')))
      if (served.length < 2) continue
      const scope = scopes.find(({ members }) => members.length === served.length && members.every(place => served.includes(place)))
      if (scope) found.set(scope, [...found.get(scope) ?? [], item])
      else for (const place of served) this.#unread.add(place)
    }
    this.#common = [...found].map(([scope, generations]) => ({ scope, generations }))
    for (const place of whole.members) if (this.#of(place).length > 1) this.#unread.add(place)
  }

  #of = (place: Place) => this.#common.filter(({ scope }) => scope.members.includes(place))
  unread = (place: Place) => this.#unread.has(place)

  sharingOf(place: Place): Sharing | undefined {
    const [common] = this.#of(place)
    if (!common) return undefined
    const { records } = this, { scope: { members, homes, generationId }, generations } = common, machines = generations.filter(item => powerOf(records, item) === undefined)
    return { generations: new Set(generations), part: place.area / sum(members.map(({ area }) => area)), generationId, building: place.building, members: members.length, homes, more: machines.length > 0,
      
      // Mean houses have no part of a tank that some of them share (AMB-234). Flats have one by floor area (AMB-347).
      inside: this.flats ? machines.filter(item => records.number(item, 'Pos_Gen') !== 0) : [], divisible: true }
  }
}

/** The number of homes of each group, from its taps, when they add up to those of the zone. */
/**
 * The homes of each group, by its records of taps. Houses can have several records each, and then the records of a group name the same houses (AMB-606):
 * read so, the groups have the fewest houses that the file allows, so when these are the houses of the zone, no other reading fits.
 */
function homesOfGroups(records: Records, zone: XmlNode, flats: boolean): readonly number[] | undefined {
  const counts = records.list(zone, 'Groupe_Collection', 'Groupe').map(group => {
    const taps = records.list(group, 'Emetteur_ECS_Collection', 'Emetteur_ECS')
    return (taps.length ? homesOnTaps(records, flats, taps) : undefined) ?? [Number.NaN]
  })
  const apart = counts.map(sum), together = counts.map(of => new Set(of).size === 1 ? of[0]! : sum(of)), readings = flats ? [apart] : [apart, together]
  return readings.find(homes => sum(homes) === records.number(zone, 'NB_logement'))
}

const blocked = (envelope: RseeImport, code: 'HOMES_OF_GROUPS' | 'SHARED_GENERATION_ELSEWHERE' | 'BALANCED_PART'): RseeSummerImport => {
  const blockers = new Lines()
  blockers.add(code)
  return { envelope, mapped: [], approximated: [], blockers: blockers.list() }
}

type Zone = BioclimaticDeclaration['building']['zones'][number]
/** The zone with its mean flat, for its lifts, as `simulateGroups` counts it from the groups: the same to the last digit. */
const withMeanOf = (groups: readonly RseeImport[], homes: readonly number[], zone: Zone): Zone =>
  zone.dwellingInfo ? { ...zone, dwellingInfo: { ...zone.dwellingInfo, averageDwellingArea: meanHomeArea(groups.map(({ declaration }) => declaration), homes) } } : zone

/** What Cep of several groups does not have yet. */
function groupBlockers(records: Records, unread: boolean, housesTogether: boolean): RseeEnergyImport['blockers'] {
  const blockers = new EnergyLines()
  if (unread) blockers.add('ZONES_SHARE_PLANT')
  if (housesTogether && records.any(records.building, 'PV_install_Collection')) blockers.add('ELECTRICITY_PRODUCTION')
  return blockers.list()
}

/** One group where it stands: its records, unless something prevents that, and its study for DH. */
interface Whereabouts { readonly found?: Omit<ReturnType<typeof placeOf>, 'elsewhere'>, readonly summer: RseeSummerImport }

/** What `importRseeEnergy` says of a group, with what follows from the others. A blocker leaves no study. */
function withNotes({ declaration, ...said }: RseeEnergyImport, machines: { readonly count: number, readonly flats: boolean }, more: RseeEnergyImport['blockers']): RseeEnergyImport {
  const lines = new EnergyLines()
  if (machines.count) lines.add(machines.flats ? 'WATER_HEATERS_BY_HOMES' : 'MACHINES_OF_HOUSES', machines.count)
  const approximated = [...said.approximated, ...lines.list()], blockers = [...said.blockers, ...more.filter(({ code }) => !said.blockers.some(item => item.code === code))]
  return { ...said, approximated, blockers, ...(declaration && !blockers.length ? { declaration } : {}) }
}

/**
 * Import homes in several thermal groups of a zone, or any building that `importRsee` reads, as one study for each group with its own equipment.
 * Give the declarations of a zone together to `simulateGroups`, with the `options` of that zone: those of `groups` for DH, or those of `energy` for DH and Cep.
 */
export function importRseeGroups(xml: string, { permitDepositDate, ...options }: RseeEnergyOptions = {}): RseeGroupsImport {
  const envelope = importHousing(xml, options), ledger = new Ledger(), source = readPlant(xml, ledger), { input } = source, node = source.buildings[envelope.report.building.position]!
  const nodes = zonesOf(ledger, node), records = new Records(input, node, nodes[0]!, groupsOf(ledger, nodes[0]!)[0]!), everywhere = everyGroup(input, records), flats = isFlats(envelope), permit = permitOf(ledger, source.simulation, permitDepositDate)
  const zones = nodes.map((zone, z) => zoneAlone({ envelope, records, flats, everywhere, z, zone, index: ledger.text(zone, 'Index'), members: groupsOf(ledger, zone) })), all = zones.flatMap(({ places }) => places), { id } = envelope.declaration
  const homesIn = zones.map(({ homes, declared }) => homes ? sum(homes) : declared.dwellingInfo!.numberOfDwellings), several = all.length > 1
  const machines: ReadonlySet<XmlNode> = !several || zones.some(({ homes }) => !homes) ? new Set() : flats ? heatersOfFlats(records, input, everywhere, all) : machinesOfHouses(records, input, all, sum(homesIn))
  const shared = new SharedByGroups(input, records, [{ members: all, homes: sum(homesIn), generationId: id + '-shared-heating-generation' },
    ...(zones.length > 1 ? zones.map(({ places }, z) => ({ members: places, homes: homesIn[z]!, generationId: `${id}-zone-${z + 1}-shared-heating-generation` })) : [])], machines, flats)
  const zonesByIndex = new Map(nodes.map((item, i) => [records.number(item, 'Index') ?? i + 1, zones[i]!.homes ? withMeanOf(zones[i]!.alone, zones[i]!.homes!, envelope.declaration.building.zones[i]!) : envelope.declaration.building.zones[i]!])) as unknown as EnergyPlace['zones']
  // Mean houses of groups of different size would each have another part of a space between them.
  const together = flats ? { together: zones.flatMap(({ declared }) => declared.groups.map(({ id: group }) => group)) } : {}, dated = { ...together, permitDate: permitDate(ledger, source.simulation) }
  // Electric heaters lose nothing of their own. Tanks of heat pumps warm both zones by floor area, and machines of the homes only their own (AMB-231, AMB-281, AMB-286).
  const divides = (item: XmlNode) => machines.has(item) || powerOf(records, item) !== undefined || onlyHeatPump(records, item)
  /** The boilers of all homes in one record are read with the number of all (AMB-370). */
  const boilersOfAll = (found: Records, homes: number, sharing: Sharing | undefined) => boilerOfHomes(found, generationsOf(found), homes, sharing)?.sharing !== undefined
  return { envelope, zones: zones.map(({ places, homes, alone, hall }) => {
    const placed = (own: RseeImport, i: number): Whereabouts => {
      const place = places[i]!
      if (!homes) return { summer: blocked(own, 'HOMES_OF_GROUPS') }
      const sharing = shared.sharingOf(place), boilers = (found: Records) => boilersOfAll(found, homes[i]!, sharing), { elsewhere, ...found } = placeOf(input, everywhere, place, records, item => divides(item) || (sharing?.generations.has(item) === true && boilers(new Records(input, place.building, place.zone, place.group))))
      if (sharesBalancedUnit(records, place)) return { summer: blocked(own, 'BALANCED_PART') }
      return elsewhere ? { summer: blocked(own, 'SHARED_GENERATION_ELSEWHERE') } : { found, summer: equipmentBeside(own, { ...found, ...(sharing && boilers(found.records) ? { sharing } : {}), ...dated }) }
    }
    // With a machine for each home, the study of the year has those of its own homes, and its floor area has a part of what all tanks lose (AMB-367). DH alone has a part of the tanks by floor area.
    const ownMachines = (i: number, own: RseeImport): Whereabouts => {
      const tanksOfOwn = (item: XmlNode) => flats ? homesOnGeneration(records, places[i]!, item) : homes![i]!
      const { records: counts, partOf } = placeOf(withTanksOf(input, machines, tanksOfOwn), everywhere, places[i]!, records, divides), numbers = new Set([...machines].map(item => records.number(item, 'Index')))
      // Annexe III Eqs. 988 and 2362: the part of the group by floor area in what all tanks lose, for its own number of tanks.
      const lossShareOf = (item: XmlNode) => {
        const whole = [...machines].find(one => records.number(one, 'Index') === records.number(item, 'Index'))
        const share = whole && partOf(item) * tanksIn(records, whole) / tanksOfOwn(whole)
        return share && Math.abs(share - 1) > 1e-9 ? share : undefined
      }
      const counted = { records: counts, partOf: (item: XmlNode) => numbers.has(records.number(item, 'Index')) ? 1 : partOf(item), lossShareOf }
      return { found: counted, summer: equipmentBeside(own, { ...counted, ...dated }) }
    }
    const inPlace = alone.map(placed), groups = inPlace.map(({ summer }) => summer)
    const energy = inPlace.map((asWritten, i): RseeEnergyImport => {
      const { found, summer } = machines.size && asWritten.found ? ownMachines(i, alone[i]!) : asWritten, place = places[i]!
      if (!found) return { summer, mapped: [], approximated: [], blockers: summer.blockers }
      const sharing = shared.sharingOf(place), read = energyBeside(summer, { records: found.records, zones: zonesByIndex, ...(sharing ? { sharing } : {}) }, permit)
      return withNotes(read, { count: flats ? [...machines].filter(item => place.reached.has(records.number(item, 'Index'))).length : machines.size, flats }, groupBlockers(found.records, shared.unread(place), several && !flats))
    })
    return { groups, energy, options: { ...(hall ? { hall: { groupId: hall } } : {}), ...(!flats && homes ? { houses: homes } : {}) } }
  }) }
}

interface ZoneAlone { readonly declared: Zone, readonly places: readonly Place[], readonly homes: readonly number[] | undefined, /** The envelope of each group by itself. */ readonly alone: readonly RseeImport[], readonly hall?: string }
/** One zone with its groups and their homes, before anything is said of its equipment. */
function zoneAlone({ envelope, records, flats, everywhere, z, zone, index, members }: { readonly envelope: RseeImport, readonly records: Records, readonly flats: boolean, readonly everywhere: readonly Place[], readonly z: number, readonly zone: XmlNode,
  readonly index: string | undefined, readonly members: readonly XmlNode[] }): ZoneAlone {
  const whole = envelopeOf(envelope, z, index), declared = whole.declaration.building.zones[0]!, [air] = [whole.declaration.bbio.sharedZoneBbio ?? []].flat()
  const homes = members.length === 1 ? [declared.dwellingInfo!.numberOfDwellings] : homesOfGroups(records, zone, flats)
  return { declared, places: members.map(group => everywhere.find(item => item.group === group)!), homes, alone: members.map((_, i) => members.length === 1 ? whole : envelopeOfGroup(whole, z, i, homes?.[i] ?? 1)), ...(air?.hallGroupId ? { hall: air.hallGroupId } : {}) }
}
