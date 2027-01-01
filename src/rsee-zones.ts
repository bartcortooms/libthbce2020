// A building of flats that a study file describes in two zones, each with its equipment (AMB-206). Each zone becomes a study of its own,
// read as the only zone of a building is. `simulateZones` puts their results together.
import { groupsOf, importHousing, zonesOf, type RseeFileResults, type RseeImport } from './rsee.js'
import { readPlant } from './rsee-coils.js'
import { Ledger } from './rsee-account.js'
import { warmsNoRoom } from './rsee-direct-substation.js'
import { powerOf } from './rsee-heaters.js'
import { energyBeside, permitOf, type EnergyPlace, type RseeEnergyImport, type RseeEnergyOptions } from './rsee-energy.js'
import { heaterGenerationsOf } from './common-plant.js'
import { withoutCeilings } from './rsee-ceilings.js'
import { Records } from './rsee-records.js'
import { dividedInto, equipmentBeside, permitDate, type PlantOfBuildings, type Sharing } from './rsee-summer.js'
import { withSunspacesOf } from './rsee-sunspace.js'
import { onlyHeatPump } from './rsee-tanks.js'
import type { BioclimaticDeclaration } from './house.js'
import type { XmlNode } from './rsee-xml.js'

export interface RseeZonesImport {
  /** The envelope of the whole building, for its Bbio. */
  readonly envelope: RseeImport
  /** Each zone in the order of the file. `summer` is its study for DH, and `declaration` the one with its real installation. */
  readonly zones: readonly RseeEnergyImport[]
}

/** @internal The generations behind the emitters and the taps of a zone. */
export function generationsBehind(records: Records): Set<number | undefined> {
  const branches = (side: string) => records.list(records.input, `Distribution_Intergroupe_${side}_Collection`, 'Distribution_Intergroupe_' + side)
  const behind = (side: string, link: number | undefined) => branches(side).filter(item => link !== undefined && records.number(item, 'Index') === link).map(item => records.number(item, 'Id_Gen'))
  const emitters = records.list(records.group, 'Emetteur_Collection', 'Emetteur'), taps = records.list(records.group, 'Emetteur_ECS_Collection', 'Emetteur_ECS')
  return new Set([
    ...['Chaud', 'Froid'].flatMap(side => emitters.flatMap(item => behind(side, records.number(records.child(item, 'Distribution_Groupe_' + side), 'Id_Dist_1re')))),
    ...taps.flatMap(item => behind('ECS', records.number(records.child(item, 'Distribution_Groupe_ECS'), 'Id_Dist_Primaire')))
  ])
}

/** @internal */
export const without = (node: XmlNode, collection: string, keeps: (item: XmlNode) => boolean): XmlNode =>
  ({ ...node, children: node.children.map(child => child.name === collection ? { ...child, children: child.children.filter(keeps) } : child) })

/** The records of each zone, as if the building had no other: its own generations and those behind both. */
function placesOf(input: XmlNode, building: XmlNode, zones: readonly XmlNode[], ledger: Ledger, id: string, homes: number, plant?: PlantOfBuildings) {
  const whole = zones.map(zone => new Records(input, building, zone, groupsOf(ledger, zone)[0]!)), reached = whole.map(generationsBehind), [records] = whole
  const elsewhere = records!.list(input, 'Batiment_Collection', 'Batiment').filter(item => item !== building).flatMap(item => records!.list(item, 'Zone_Collection', 'Zone')
    .flatMap(zone => records!.list(zone, 'Groupe_Collection', 'Groupe').map(group => generationsBehind(new Records(input, item, zone, group)))))
  const generations = records!.list(input, 'Generation_Collection', 'Generation'), index = records!.number(building, 'Index')
  const reachedBy = (item: XmlNode) => reached.map(own => own.has(records!.number(item, 'Index')))
  const servesOther = (item: XmlNode) => elsewhere.some(own => own.has(records!.number(item, 'Index')))
  // What the file ties to no emitter or tap at all may serve both. Id_Bat only says where a generation stands (Annexe III p. 666).
  const loose = (item: XmlNode) => index !== undefined && records!.number(item, 'Id_Bat') === index && !reachedBy(item).includes(true) && !servesOther(item)
  const both = generations.filter(item => zones.length > 1 && item !== plant?.generation && (loose(item) || !reachedBy(item).includes(false)))
  const machines = both.filter(item => powerOf(records!, item) === undefined), areas = whole.map(own => own.number(own.group, 'SHAB') ?? Number.NaN)
  const inside = machines.filter(item => records!.number(item, 'Pos_Gen') !== 0 && !warmsNoRoom(records!, item))
  return zones.map((zone, i) => {
    const others = generations.filter(item => !reachedBy(item)[i] && !both.includes(item) && (reachedBy(item).includes(true) || servesOther(item)))
    const sharing: Sharing = { generations: new Set(both), part: areas[i]! / areas.reduce((sum, area) => sum + area, 0), generationId: id + '-shared-heating-generation', building, members: zones.length, homes,
      more: machines.length > 0, inside, divisible: inside.every(item => !loose(item) && onlyHeatPump(records!, item)), ...(plant ? { plant } : {}) }
    return { records: new Records(without(input, 'Generation_Collection', item => !others.includes(item)), without(building, 'Zone_Collection', item => item === zone), zone, whole[i]!.group),
      ...(both.length || plant ? { sharing } : {}) }
  })
}

/** @internal The envelope of one zone as that of a whole building, with the DH that the file prints for it. */
export function envelopeOf(envelope: RseeImport, place: number, index: string | undefined): RseeImport {
  const { declaration, report } = envelope, { building, bbio } = declaration
  if (building.zones.length === 1) return envelope
  const zone = building.zones[place]!, groupIds = zone.groups.map(group => group.id), { envelope: surfaces } = building, id = `${declaration.id}-zone-${place + 1}`
  const own = <T extends { groupId?: string }>(items: readonly T[]) => items.filter(item => groupIds.includes(item.groupId!))
  const { initialHumidity: starts = [], sharedZoneBbio = [], ...rest } = bbio, airs = [sharedZoneBbio].flat(), air = airs.findIndex(({ zoneId }) => zoneId === zone.id)
  // The path of its starting humidity, in the declaration of the building and in its own.
  const [start, first] = air < 0 ? [`bbio.initialHumidity[${starts.findIndex(item => groupIds.includes(item.groupId))}]`, 'bbio.initialHumidity[0]'] : [`bbio.sharedZoneBbio[${air}]`, 'bbio.sharedZoneBbio']
  const zoned = {
    ...declaration, id,
    assumptions: declaration.assumptions.filter(({ inputPath }) => !/^bbio\.(initialHumidity|sharedZoneBbio)/.test(inputPath) || inputPath.startsWith(start))
      .map(item => ({ ...item, inputPath: item.inputPath.replace(start, first) })),
    building: { ...withSunspacesOf(building, groupIds), zones: [zone], regulatoryReferenceSurface: { ...building.regulatoryReferenceSurface, value: zone.groups.reduce((sum, { area }) => sum + area, 0) },
      envelope: { ...surfaces, walls: own(surfaces.walls), windows: own(surfaces.windows), floors: own(surfaces.floors), roofs: own(surfaces.roofs),
        linearThermalBridges: surfaces.linearThermalBridges.filter(({ groupIds }) => (groupIds as readonly string[]).some(named => own([{ groupId: named }]).length > 0)) } },
    bbio: { ...rest, ...(air < 0 ? { initialHumidity: own(starts) } : { sharedZoneBbio: airs[air] }) }
  } as unknown as BioclimaticDeclaration
  const { fileResults, ...said } = withoutCeilings(report), printed = resultsOf(fileResults, place, index)
  return { declaration: globalThis.structuredClone(zoned), report: { ...said, building: { ...said.building, dwellings: zone.dwellingInfo!.numberOfDwellings }, ...(printed ? { fileResults: printed } : {}) } }
}

/** What the file prints for a zone: its DH, and whether its building has no hot water in the results. By its Index when that is unambiguous, else by position. */
function resultsOf(whole: RseeFileResults | undefined, place: number, index: string | undefined): RseeFileResults | undefined {
  const zones = whole?.zones ?? [], named = zones.filter(item => index !== undefined && item.index === index), found = named.length === 1 ? named[0] : zones[place]
  if (!found) return undefined
  const { dh, dhMax } = found
  return { ...(whole?.withoutHotWater ? { withoutHotWater: true } : {}), ...(dh === undefined ? {} : { dh }), ...(dhMax === undefined ? {} : { dhMax }) }
}

/**
 * Import a building of flats with two zones, or any building that `importRsee` reads, as one study for each zone with its own equipment.
 * What both zones need together, such as a tank that serves both, is a blocker of each. The lifts and car parks are shared out by the calculation.
 */
export function importRseeZones(xml: string, options: RseeEnergyOptions = {}): RseeZonesImport {
  return zonesBeside(xml, options)
}

/** The zones of one building, with the plant that also serves others. */
function zonesBeside(xml: string, options: RseeEnergyOptions, common?: Omit<PlantOfBuildings, 'generation'> & { readonly place: number }): RseeZonesImport {
  const { permitDepositDate, ...shared } = options, envelope = importHousing(xml, shared)
  const ledger = new Ledger(), source = readPlant(xml, ledger), node = source.buildings[envelope.report.building.position]!, nodes = zonesOf(ledger, node)
  // A zone with several groups has no study of its own for DH or Cep. Nor has the zone beside it, because a machine may serve both.
  const blockers = dividedInto(envelope)?.filter(({ code }) => code === 'SEVERAL_GROUPS'), nothing = { mapped: [], approximated: [] }
  if (blockers?.length) return { envelope, zones: nodes.map((zone, i) => ({ summer: { envelope: envelopeOf(envelope, i, ledger.text(zone, 'Index')), ...nothing, blockers }, ...nothing, blockers })) }
  const { building, id } = envelope.declaration, permit = permitOf(ledger, source.simulation, permitDepositDate)
  const plant = common && { ...common, generation: generationsIn(source.input, ledger)[common.place]! }
  const places = placesOf(source.input, node, nodes, ledger, id, envelope.report.building.dwellings, plant)
  const zones = new Map(nodes.map((zone, i) => [places[i]!.records.number(zone, 'Index') ?? i + 1, building.zones[i]!])) as unknown as EnergyPlace['zones']
  return { envelope, zones: places.map((place, i) => {
    const summer = equipmentBeside(envelopeOf(envelope, i, ledger.text(nodes[i]!, 'Index')), { ...place, together: building.zones.flatMap(({ groups }) => groups.map(({ id: group }) => group)), permitDate: permitDate(ledger, source.simulation) })
    return energyBeside(summer, { ...place, zones }, permit)
  }) }
}

/** Every building of the file that stands on one plant or one electric generation with the one asked for. */
export interface RseeBuildingsImport {
  /** Each of them in the order of the file, as `importRseeZones` gives one. `simulateBuildings` takes the declarations of their zones. */
  readonly buildings: readonly RseeZonesImport[]
}

const generationsIn = (input: XmlNode, ledger: Ledger) => ledger.children(ledger.child(input, 'Generation_Collection'), 'Generation')

/** The one plant outside the heated volume that serves the building and others, and the positions of all of them. Without such a plant, the building alone. */
function plantBehind({ input, buildings }: ReturnType<typeof readPlant>, ledger: Ledger, position: number): { readonly positions: readonly number[], readonly place?: number, readonly members: number } {
  const placed = buildings.map(building => zonesOf(ledger, building).flatMap(zone => groupsOf(ledger, zone).map(group => new Records(input, building, zone, group))))
  const reached = placed.map(zones => zones.map(generationsBehind)), alone = { positions: [position], members: placed[position]!.length }, [records] = placed[position]!
  const servedBy = (index: number | undefined) => reached.flatMap((zones, i) => zones.some(own => own.has(index)) ? [i] : [])
  const common = generationsIn(input, ledger).filter(item => servedBy(records!.number(item, 'Index')).includes(position) && servedBy(records!.number(item, 'Index')).length > 1)
  const [generation] = common, index = records!.number(generation, 'Index'), positions = servedBy(index)
  // Two common plants, one that leaves out a zone, or one among the rooms of a building (Eqs. 988 and 989) stay refused, as for one building.
  if (!generation || common.length !== 1 || records!.number(generation, 'Pos_Gen') !== 0 || !positions.every(i => reached[i]!.every(own => own.has(index)))) return alone
  return { positions, place: generationsIn(input, ledger).indexOf(generation), members: positions.reduce((sum, i) => sum + reached[i]!.length, 0) }
}

/**
 * The one electric generation that is always connected and heats the building and others, and the positions of all of them (AMB-621).
 * A building that has more than one with others, or of which it heats one zone alone, keeps its own season.
 */
function heatersBehind({ input, buildings }: ReturnType<typeof readPlant>, ledger: Ledger, position: number): readonly number[] | undefined {
  const reached = buildings.map(building => zonesOf(ledger, building).flatMap(zone => groupsOf(ledger, zone).map(group => new Records(input, building, zone, group))))
    .map(groups => ({ groups, behind: groups.map(generationsBehind) })), [records] = reached[position]!.groups
  const servedBy = (item: XmlNode) => reached.flatMap(({ behind }, i) => behind.some(own => own.has(records!.number(item, 'Index'))) ? [i] : [])
  const common = generationsIn(input, ledger).filter(item => powerOf(records!, item) !== undefined && servedBy(item).length > 1), own = common.filter(item => servedBy(item).includes(position)), [generation] = own
  if (!generation || own.length !== 1 || records!.number(generation, 'Idraccord_Reseau_Gen') !== 1) return undefined
  const positions = servedBy(generation), index = records!.number(generation, 'Index')
  const alone = common.every(item => item === generation || !servedBy(item).some(i => positions.includes(i)))
  return alone && positions.every(i => reached[i]!.behind.every(own => own.has(index))) ? positions : undefined
}
/** A building whose electric heaters stand on the generation of several, or undefined when a zone is not carried or its heaters are part of something else. */
function onCommonHeaters(building: RseeZonesImport, generationId: string): RseeZonesImport | undefined {
  const zones = building.zones.map((zone): RseeEnergyImport | undefined => {
    const { declaration } = zone, [own, ...more] = declaration ? heaterGenerationsOf(declaration) : []
    if (!declaration || own === undefined || more.length) return undefined
    const change = (value: unknown): unknown => Array.isArray(value) ? value.map(change) : value === null || typeof value !== 'object' ? value
      : Object.fromEntries(Object.entries(value).map(([key, item]) => [key, key === 'generationId' && item === own ? generationId : change(item)]))
    return { ...zone, declaration: { ...declaration, installation: change(declaration.installation) as typeof declaration.installation } }
  })
  return zones.every(zone => zone !== undefined) ? { ...building, zones } : undefined
}

/**
 * Import a building of flats with every other building on the same boilers, heat pump or substation, each with one or two zones (AMB-257).
 * Homes on one generation of electric heaters that is always connected come together too, because the text gives them one heating season (AMB-621).
 * A building that shares nothing comes back alone.
 */
export function importRseeBuildings(xml: string, options: RseeEnergyOptions = {}): RseeBuildingsImport {
  const asked = importRseeZones(xml, options), ledger = new Ledger(), source = readPlant(xml, ledger), { position } = asked.envelope.report.building
  const { positions, place, members } = plantBehind(source, ledger, position)
  if (place === undefined) {
    const heated = heatersBehind(source, ledger, position), name = heated && `rsee-buildings-${heated.map(i => i + 1).join('-')}-heating-generation`
    const together = heated?.map(building => onCommonHeaters(building === position ? asked : importRseeZones(xml, { ...options, building }), name!)) ?? []
    return { buildings: together.length && together.every(item => item !== undefined) ? together : [asked] }
  }
  const homes = positions.reduce((sum, building) => sum + importRseeZones(xml, { ...options, building }).envelope.report.building.dwellings, 0)
  const numbers = positions.map(position => position + 1).join('-')
  return { buildings: positions.map(building => zonesBeside(xml, { ...options, building }, { place, generationId: `rsee-buildings-${numbers}-generation`, members, homes })) }
}
