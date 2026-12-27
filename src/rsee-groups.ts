// Homes that a study file describes in several thermal groups of one zone, for the DH of each (AMB-230). Each group becomes a study of its own,
// read as the only group of a zone is. `simulateGroups` runs the groups of a zone together, because they share its air.
import { groupsOf, importRsee, readStudy, zonesOf, type RseeImport, type RseeImportOptions } from './rsee.js'
import { Ledger } from './rsee-account.js'
import { Records } from './rsee-records.js'
import { equipmentBeside, homesOnTaps, isFlats, Lines, permitDate, type RseeSummerImport } from './rsee-summer.js'
import { envelopeOf, generationsBehind, without } from './rsee-zones.js'
import { createStandardCollectiveDwellingInfo } from './method/core/internal-gains/collective-scenario.js'
import { squareMeters } from './method/utils/units.js'
import type { GroupsOptions } from './groups.js'
import type { BioclimaticDeclaration } from './house.js'
import type { XmlNode } from './rsee-xml.js'

/** The groups of one zone. When one of them has a blocker, none has a DH, because they share their air. */
export interface RseeZoneOfGroups {
  /** Each group in the order of the file, with its study for DH. That study is not a building of its own. */
  readonly groups: readonly RseeSummerImport[]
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
    building: { ...building, regulatoryReferenceSurface: { ...building.regulatoryReferenceSurface, value: group.area },
      zones: [{ ...zone, groups: [{ ...group, ...airflow }], dwellingInfo: isFlats(whole) ? createStandardCollectiveDwellingInfo(squareMeters(group.area), homes) : { numberOfDwellings: homes, averageDwellingArea: group.area / homes } }],
      envelope: { ...surfaces, walls: own(surfaces.walls), windows: own(surfaces.windows), floors: own(surfaces.floors), roofs: own(surfaces.roofs),
        linearThermalBridges: surfaces.linearThermalBridges.filter(({ groupIds }) => (groupIds as readonly string[]).includes(group.id)) } },
    bbio: { ...rest, initialHumidity: start }
  } as unknown as BioclimaticDeclaration
  const { fileResults, ...said } = report, printed = fileResults?.groups?.filter(item => item.zone === zonePlace)[place]
  const { dh, dhMax } = printed ?? {}
  return { declaration: globalThis.structuredClone(alone), report: { ...said, building: { ...said.building, dwellings: homes },
    ...(printed ? { fileResults: { ...(dh === undefined ? {} : { dh }), ...(dhMax === undefined ? {} : { dhMax }) } } : {}) } }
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

/** The records of one group, as if its zone had no other, and what stands in the way of that. */
function placeOf(input: XmlNode, everywhere: readonly Place[], { building, zone, group, reached }: Place, records: Records) {
  const numberOf = (generation: XmlNode) => records.number(generation, 'Index'), generations = records.list(input, 'Generation_Collection', 'Generation')
  const servedBy = (generation: XmlNode) => everywhere.filter(place => place.reached.has(numberOf(generation)))
  // Annexe III Eqs. 988 and 989: the groups of the building in which it stands, by floor area.
  const partOf = (generation: XmlNode) => {
    const inside = servedBy(generation).filter(place => place.building === building), total = sum(inside.map(({ area }) => area))
    return inside.some(place => place.group === group) ? inside.find(place => place.group === group)!.area / total : 1
  }
  const inHeatedRooms = (generation: XmlNode) => records.number(generation, 'Pos_Gen') !== 0 && records.any(generation, 'Production_Stockage_ECS_Collection', 'Generateur_Collection')
  const elsewhere = generations.some(item => reached.has(numberOf(item)) && inHeatedRooms(item) && servedBy(item).some(place => place.zone !== zone))
  const kept = without(input, 'Generation_Collection', item => reached.has(numberOf(item)) || !servedBy(item).length)
  const alone = without(unitsOf(records, zone, group), 'Groupe_Collection', item => item === group)
  const own = { ...building, children: building.children.map(child => child.name === 'Zone_Collection' ? { ...child, children: [alone] } : child) }
  return { records: new Records(kept, own, alone, group), partOf, elsewhere }
}

/** The number of homes of each group, from its taps, when they add up to those of the zone. */
function homesOfGroups(records: Records, zone: XmlNode, flats: boolean): readonly number[] | undefined {
  const homes = records.list(zone, 'Groupe_Collection', 'Groupe').map(group => {
    const taps = records.list(group, 'Emetteur_ECS_Collection', 'Emetteur_ECS')
    return taps.length ? sum(homesOnTaps(records, flats, taps) ?? [Number.NaN]) : Number.NaN
  })
  return sum(homes) === records.number(zone, 'NB_logement') ? homes : undefined
}

const blocked = (envelope: RseeImport, code: 'HOMES_OF_GROUPS' | 'SHARED_GENERATION_ELSEWHERE'): RseeSummerImport => {
  const blockers = new Lines()
  blockers.add(code)
  return { envelope, mapped: [], approximated: [], blockers: blockers.list() }
}

/**
 * Import homes in several thermal groups of a zone, or any building that `importRsee` reads, as one study for each group with its own equipment,
 * for DH alone. Give the declarations of a zone together to `simulateGroups`, with the `options` of that zone.
 */
export function importRseeGroups(xml: string, options: RseeImportOptions = {}): RseeGroupsImport {
  const envelope = importRsee(xml, options), ledger = new Ledger(), source = readStudy(xml, ledger), { input } = source, node = source.buildings[envelope.report.building.position]!
  const nodes = zonesOf(ledger, node), records = new Records(input, node, nodes[0]!, groupsOf(ledger, nodes[0]!)[0]!), everywhere = everyGroup(input, records), flats = isFlats(envelope)
  return { envelope, zones: nodes.map((zone, z) => {
    const whole = envelopeOf(envelope, z, ledger.text(zone, 'Index')), declared = whole.declaration.building.zones[0]!, members = groupsOf(ledger, zone)
    const homes = members.length === 1 ? [declared.dwellingInfo!.numberOfDwellings] : homesOfGroups(records, zone, flats), [air] = [whole.declaration.bbio.sharedZoneBbio ?? []].flat()
    const groups = members.map((group, place) => {
      const own = members.length === 1 ? whole : envelopeOfGroup(whole, z, place, homes?.[place] ?? 1)
      if (!homes) return blocked(own, 'HOMES_OF_GROUPS')
      const { elsewhere, ...found } = placeOf(input, everywhere, everywhere.find(item => item.group === group)!, records)
      return elsewhere ? blocked(own, 'SHARED_GENERATION_ELSEWHERE') : equipmentBeside(own, { ...found, permitDate: permitDate(ledger, source.simulation) })
    })
    return { groups, options: { ...(air?.hallGroupId ? { hall: { groupId: air.hallGroupId } } : {}), ...(!flats && homes ? { houses: homes } : {}) } }
  }) }
}
