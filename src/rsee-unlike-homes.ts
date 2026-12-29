// AMB-372: homes of one group with different equipment in a study file: gas boilers of one or more sorts, one in each home that it serves, and electric
// heaters with electric tanks in the others.
import { boilerForSummer, boilerForYear, boilerOf, boilerValues, type Boiler, type SummerBoiler } from './rsee-boiler.js'
import { generationOf, generationsOf, pipesOf as circuitRecord, positive, programmeOf, type Installed, type Names, type Reading as EnergyReading } from './rsee-equipment.js'
import { kindOf, powerOf } from './rsee-heaters.js'
import { alike, raisedBy } from './rsee-row.js'
import type { Records } from './rsee-records.js'
import type { Reading } from './rsee-summer.js'
import { electricAlone, generationsBehindTaps, nameOfSort, pipesOf, sortIn, sortOf, type GroupTaps } from './rsee-tanks.js'
import type { XmlNode } from './rsee-xml.js'
import type { SharedHpGroupHydraulicCircuitDeclaration } from './method/core/thermal-model/underfloor-hydraulic-hour.js'
import { resolveSiteHeatingCircuit } from './method/core/thermal-model/underfloor-hydraulic-hour.js'
import { recoveryAtStart, type OtherElectricTanks, type UnlikeHomes } from './method/simulation/unlike-homes.js'

/** One sort of equipment, how many equal ones there are, and the places of the taps on it. */
interface Sort { readonly generation: XmlNode, readonly count: number, readonly serves: readonly number[] }
interface UnlikeGroup {
  readonly boilers: readonly (Sort & { readonly boiler: Boiler })[]
  readonly tanks: readonly (Sort & { readonly tank: XmlNode })[]
  /** The generation of the electric heaters. */
  readonly heaters?: XmlNode
}

const tankIn = (records: Records, generation: XmlNode) => records.list(generation, 'Production_Stockage_ECS_Collection', 'Production_Stockage')
const boilerIn = (records: Records, generation: XmlNode) => boilerOf(records, [generation], records.number(records.child(generation, 'Generateur_Collection')?.children[0], 'Rdim') ?? 0)

/**
 * The generations of a group whose homes have different equipment, or undefined for any other group. At least one holds gas boilers, each heats
 * rooms or water for its own taps, and none of them does anything else.
 */
export function unlikeHomesIn(records: Records): UnlikeGroup | undefined {
  const generations = generationsOf(records), behind = generationsBehindTaps({ records })
  const sorts = generations.map(generation => ({ generation, boiler: boilerIn(records, generation), serves: behind.flatMap((own, place) => own !== undefined && own === records.number(generation, 'Index') ? [place] : []) }))
  const boilers = sorts.flatMap(({ boiler, ...sort }) => boiler ? [{ ...sort, boiler, count: records.number(boiler.record, 'Rdim')! }] : []), rest = sorts.filter(({ boiler }) => !boiler)
  const tanks = rest.flatMap(({ generation, serves }) => {
    const [tank, ...more] = tankIn(records, generation)
    return tank && !more.length && electricAlone(records, generation, tank) && !records.any(generation, 'Generateur_Collection') && !records.child(tank, 'Source_Ballon_Appoint_Collection')?.children.length
      ? [{ generation, serves, tank, count: records.number(tank, 'nb_assembl')! }] : []
  })
  const heaters = rest.filter(({ generation }) => powerOf(records, generation) !== undefined), used = [...boilers, ...tanks]
  if (!boilers.length || generations.length < 2 || used.length + heaters.length !== generations.length || heaters.length > 1 ||
      used.some(({ serves }) => !serves.length) || used.reduce((sum, { serves }) => sum + serves.length, 0) !== behind.length) return undefined
  return { boilers, tanks, ...(heaters[0] ? { heaters: heaters[0].generation } : {}) }
}

const heatersOf = (id: string, groupId: string, servedAreaRatio: number, power: number, kind: object) => ({ ...kind, servedAreaRatio, source: 'RSEE thermal input', emitterId: id + '-electric-emitter',
  generator: { kind: 'DIRECT_JOULE', service: 'HEATING', groupId, generatorId: id + '-electric-heater', generationId: id + '-electric-generation', nominalPower: power } })
/** Heaters as far as Th-D knows them: they are off in the hours that DH counts. */
const represented = { convectionCategory: 'WALL_RADIANT', spatialClass: 'B3', ceilingBand: 'BELOW_4', temporalControl: 'TOTAL_SHUTOFF' }

type Installation = SummerBoiler['installation'] & { readonly unlikeHomes: UnlikeHomes }
export interface UnlikeSummerBoiler extends Omit<SummerBoiler, 'installation'> { readonly installation: Installation }

/** One sort of the boilers of other homes, from a component that has these boilers alone. */
function asOther({ installation, hotWater: { declaration } }: SummerBoiler, division: object) {
  const pipes = Object.fromEntries(Object.entries(declaration).filter(([key]) => key !== 'kind' && key !== 'groupId'))
  return { ...installation, ...division, pipes }
}

/** The boilers and tanks of all homes for Th-D, in one component. The first boiler has the taps of the whole group. */
export function unlikeForSummer(reading: Reading, { boilers, tanks }: UnlikeGroup, taps: GroupTaps, id: string, groupId: string) {
  const { records, homes, blockers, mapped, approximated } = reading, on = ({ serves }: Sort) => serves.map(place => taps.records[place]!)
  const areaOf = (sort: Sort) => on(sort).reduce((sum, item) => sum + item.areaShare, 0), homesOn = (sort: Sort) => on(sort).reduce((sum, item) => sum + item.homes, 0)
  const values = boilers.map(({ boiler }) => boilerValues(records, boiler)), read = tanks.map(({ tank }) => sortIn(reading, tank))
  if (values.includes(undefined)) return void blockers.add('BOILER_VALUES')
  if (read.includes(undefined)) return undefined
  // A record of boilers that are not one for each home on them would need another reading than AMB-188.
  if (boilers.some(sort => sort.count !== homesOn(sort))) return void blockers.add('HOT_WATER_SYSTEM')
  const division = (sort: Sort) => ({ boilersPerHome: sort.count / homes, servedAreaRatio: areaOf(sort), servesOutlets: sort.serves })
  const [first, ...others] = boilers.map((sort, i) => boilerForSummer(values[i]!, { emitter: taps.meanEmitter, pipes: pipesOf(on(sort), homes) }, nameOfSort(id, i), groupId))
  const ofTanks = tanks.map((sort, i): OtherElectricTanks => {
    const { electric, ...own } = read[i]!, system = sortOf({ ...own, electric: electric! }, on(sort), homes, homesOn(sort) / sort.count, nameOfSort(id, boilers.length + i), groupId), { generatorId, generationId } = system.generator
    return { ...system, tanksPerHome: sort.count / homes, servesOutlets: sort.serves, generator: { kind: 'DIRECT_JOULE', generatorId, generationId, groupId, service: 'ECS', nominalPower: electric!.power } } as unknown as OtherElectricTanks
  })
  mapped.add('GAS_BOILER', boilers.length)
  if (tanks.length) mapped.add('HOT_WATER_STORAGE')
  approximated.add('BOILER_READING')
  approximated.add('UNLIKE_HOMES', boilers.length + tanks.length)
  if (tanks.some(sort => sort.count !== homesOn(sort))) approximated.add('TANKS_AND_HOMES')
  const unlikeHomes = { ...division(boilers[0]!), ...(others.length ? { boilers: others.map((item, i) => asOther(item, division(boilers[i + 1]!))) } : {}),
    ...(tanks.length ? { tanks: ofTanks, heaters: heatersOf(id, groupId, tanks.reduce((sum, sort) => sum + areaOf(sort), 0), 10000, represented) } : {}) }
  return { ...first!, installation: { ...first!.installation, unlikeHomes } } as unknown as UnlikeSummerBoiler
}

/** The parts of the reading of a circuit and of radiators that the Cep import shares with the boilers of equal homes. */
interface Parts<Circuit> { readonly circuitOf: (reading: EnergyReading, circuit: XmlNode, names: Names, homes: number) => Circuit | undefined
  readonly emittersOf: (reading: EnergyReading, plant: { readonly radiators: XmlNode }, names: Names) => object | undefined
  readonly neededC: (records: Records, circuit: XmlNode | undefined) => number | undefined }
interface CircuitRead { readonly hydraulic: object, readonly generationControl: object, readonly unheatedBufferFactor: number }

/** The emitters of the group behind each generation, or undefined after naming what is in the way. */
function emittersBehind({ records, blockers }: EnergyReading, { boilers, heaters }: UnlikeGroup) {
  const all = records.list(records.group, 'Emetteur_Collection', 'Emetteur'), sources = [...boilers.map(({ generation }) => generation), ...(heaters ? [heaters] : [])]
  const raised = raisedBy(all.map(item => records.number(item, 'Rat_s_ch'))), behind = sources.map(generation => all.filter(item => generationOf(records, item, sources) === generation))
  const partOf = (items: readonly XmlNode[]) => raised! * items.reduce((sum, item) => sum + records.number(item, 'Rat_s_ch')!, 0)
  if (raised === undefined || behind.some(items => !items.length) || behind.flat().length !== all.length) return void blockers.add('HEATING_SYSTEM')
  const radiators = behind.slice(0, boilers.length), electric = heaters ? behind.at(-1)! : []
  // One record for all homes of a sort, or one for each.
  const fits = radiators.every((items, i) => (items.length === 1 || items.length === boilers[i]!.count) && alike(items, 'Id_Dist_1re') && records.number(circuitRecord(records, items[0]), 'Type_2nd') === 1)
  if (!fits || !alike(electric, 'Id_Dist_1re', 'Rat_s_ch') || electric.some(item => records.number(circuitRecord(records, item), 'Type_2nd'))) return void blockers.add('HEATING_EMITTERS')
  return { radiators: radiators.map(items => ({ record: items[0]!, count: items.length, part: partOf(items) })), electric: electric[0] && { record: electric[0], part: partOf(electric) } }
}

/** The heating programme that all generations have, or undefined after naming what is in the way. */
function commonProgramme<C>(reading: EnergyReading, { boilers, heaters }: UnlikeGroup, circuits: readonly XmlNode[], { neededC }: Parts<C>) {
  const read = [...boilers.map(({ generation }, i) => programmeOf(reading, generation, neededC(reading.records, circuitRecord(reading.records, circuits[i])))), ...(heaters ? [programmeOf(reading, heaters)] : [])], [first] = read
  if (read.includes(undefined)) return undefined
  return read.every(item => item!.kind === first!.kind && item!.connection === first!.connection) ? first : void reading.blockers.add('HEATING_PROGRAMME')
}

function heatersForYear({ records, blockers, mapped, homes }: EnergyReading, heaters: XmlNode, { record, part }: { readonly record: XmlNode, readonly part: number }, { id, groupId }: Names) {
  const kind = kindOf(records, record), power = powerOf(records, heaters)
  if (!kind || kind.presenceDetection !== 'NONE' || !positive(power)) return void blockers.add('HEATING_EMITTERS')
  mapped.add('ELECTRIC_HEATERS')
  const { convectionCategory, convectiveShare, spatialClass, ceilingBand, temporalControl } = kind
  return heatersOf(id, groupId, part, 1000 * power / homes, { convectionCategory, ...(convectiveShare === undefined ? {} : { convectiveShare }), spatialClass, ceilingBand, temporalControl })
}

/** The equipment of all homes for the whole year, or undefined after naming what is in the way. The boilers, taps and tanks are those of the Th-D study. */
export function unlikeForYear<C extends CircuitRead>(reading: EnergyReading, names: Names, group: UnlikeGroup, parts: Parts<C>): Installed | undefined {
  const { records, homes, mapped } = reading, found = emittersBehind(reading, group)
  if (!found) return undefined
  const { radiators, electric } = found, own = (i: number) => ({ ...names, id: nameOfSort(names.id, i) })
  const read = radiators.map(({ record, count }, i) => ({ emitter: parts.emittersOf(reading, { radiators: record }, own(i)), circuit: parts.circuitOf(reading, circuitRecord(records, record)!, own(i), homes / count) }))
  const programme = commonProgramme(reading, group, radiators.map(({ record }) => record), parts), heaters = electric && heatersForYear(reading, group.heaters!, electric, names)
  if (!programme || read.some(({ emitter, circuit }) => !emitter || !circuit) || (electric && !heaters)) return undefined
  if (group.tanks.length) mapped.add('ELECTRIC_TANK')
  return { programme, equipment: { heating: 'GAS_CONDENSING', domesticHotWater: 'INSTANTANEOUS_GAS_BOILER' }, services: { HEATING: 'boiler', DOMESTIC_HOT_WATER: 'boiler' },
    described: ['Gas boilers, radiators and their circuits, electric heaters and tanks, and hot water'],
    start: study => {
      const summer = study.installation.components.find(item => item.id === 'boiler') as unknown as UnlikeSummerBoiler, { location } = study.building
      const heatingOf = (i: number) => {
        const { emitter, circuit } = read[i]!, { circuit: hydraulic } = resolveSiteHeatingCircuit(circuit!.hydraulic as SharedHpGroupHydraulicCircuitDeclaration, location, location.altitude)
        return { ...circuit!, emitter: emitter!, hydraulic }
      }
      const { unlikeHomes } = summer.installation, { boilers = [], tanks, boilersPerHome, servesOutlets } = unlikeHomes, year = boilerForYear(summer as unknown as SummerBoiler, heatingOf(0))
      const others = boilers.map((item, i) => {
        const { emitter, hydraulic, generationControl, unheatedBufferFactor } = heatingOf(i + 1)
        return { ...item, emitter: { ...item.emitter, ...emitter }, hydraulic: { ...hydraulic, generationId: item.generator.generationId }, generationControl: { ...generationControl, generatorMaximumC: 100 }, unheatedBufferFactor, servedAreaRatio: radiators[i + 1]!.part }
      })
      const divided = { boilersPerHome, servesOutlets, servedAreaRatio: radiators[0]!.part, ...(tanks ? { tanks } : {}), ...(others.length ? { boilers: others } : {}), ...(heaters ? { heaters } : {}) } as unknown as UnlikeHomes
      return { components: [{ ...year, installation: { ...year.installation, unlikeHomes: divided } }], state: { recoveredWaterHeat: recoveryAtStart(divided, summer.hotWater.emitter as never), previousWaterDraw: false } }
    } }
}
