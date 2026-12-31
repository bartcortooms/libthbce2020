// The hot-water tanks of a study file that heat pumps or electric elements heat, for Th-D: one for each home, or several sorts in one group (AMB-193).
import { extractPump, generationsOf, hysteresisOf, positive, programmes, zone } from './rsee-equipment.js'
import { studyLoopOf, type StudyLoop } from './rsee-loop.js'
import type { Records } from './rsee-records.js'
import { gasCondensing } from './rsee-shared-boiler.js'
import type { Lines, Reading } from './rsee-summer.js'
import type { XmlNode } from './rsee-xml.js'
import { resolveJouleTankStandingLoss } from './method/core/thermal-model/dh-joule-storage.js'

/** What one record of taps says, with its pipes, for the homes that it serves. */
export interface Taps { readonly homes: number, readonly areaShare: number, readonly length: number, readonly diameterM: number, readonly applianceClass: string
  readonly mixingShares: { readonly ordinary: number, readonly economic: number, readonly timed: number } }

/** Every record of taps of the group, and their emitter: that of one home when all are the same, or that of the mean home. */
export interface GroupTaps { readonly records: readonly Taps[], readonly emitter: object, readonly meanEmitter: object }

/** One sort of tank: its record, how many equal ones there are, and the places of the taps that it serves. */
interface Tank { readonly values: object, /** Of a tank that electricity alone heats: its thermostat and the power of its element, W. */ readonly electric?: Electric, readonly count: number, /** The tanks also serve other homes, and `count` is the part of these. */ readonly part?: true, /** What the tanks lose for these homes, divided by what `count` tanks lose (AMB-367). */ readonly lossShare?: number, readonly serves: readonly number[] }
interface Electric { readonly power: number, readonly maximumTemperature: number, readonly relativeHeight: number, readonly controller: object }
export interface Tanks { readonly sorts: readonly Tank[], /** One tank for each home, all the same. */ readonly usual: boolean
  /** The hot water goes round in a loop, and the tanks may stand outside the heated volume (AMB-195). */ readonly loop?: StudyLoop, readonly outside?: boolean }

/** The walls of a tank. A default has no coefficient here, because the calculation takes it from Tableau 282. */
type Walls = { readonly volume: number, readonly standingLossStatus: string, readonly standingLossCoefficient?: number }

/** What reading a tank takes. Without `approximated` nothing is noted: Th-D has named the default loss before Cep is read. */
interface TankReading { readonly records: Records, readonly approximated?: Pick<Reading['approximated'], 'add'> }

/** Which way an electric tank lies or stands, by the kind that the file writes. The format does not explain its numbers (AMB-236 and AMB-311). */
const orientations: Partial<Record<number, 'HORIZONTAL' | 'VERTICAL'>> = { 1: 'HORIZONTAL', 2: 'VERTICAL' }

/** The default loss of Tableau 282 for an electric tank that lies or stands. It goes in as an entered loss, because a tank for a heat pump has no such default. */
function electricRow({ records, approximated }: TankReading, tank: XmlNode, { volume, second }: { readonly volume: number, readonly second: boolean }) {
  const orientation = orientations[records.number(tank, second ? 'Nature_Ballon_Appoint' : 'Nature_Ballon') ?? -1]
  if (!orientation) return undefined
  approximated?.add('ELECTRIC_TANK_DEFAULT')
  return { volume, standingLossStatus: 'CERTIFIED', standingLossCoefficient: Number(resolveJouleTankStandingLoss({ volume, lossStatus: 'SOURCE_DEFAULT_TABLE_283_JOULE', orientation }).effectiveLossCoefficient) }
}

/** The walls of a tank, or those of the second one in the same record (AMB-283). The file writes the kind of each. */
export function tankValues(reading: TankReading, tank: XmlNode, { second = false, electricAlone = false } = {}): Walls | undefined {
  const { records } = reading
  const [litres, known, coefficient] = second ? ['V_tot_appoint', 'Valeur_Certifiee_Justifiee_Defaut_Appoint', 'UA_S_appoint'] as const : ['V_tot', 'Valeur_Certifiee_Justifiee_Defaut', 'UA_S'] as const
  const volume = records.amount(tank, litres), status = records.number(tank, known), loss = records.amount(tank, coefficient)
  // The file counts the other way round from Statut_UA of §9.9.2: 0 the default of Tableau 282, 1 justified, 2 certified (AMB-185).
  // The kind of tank in the file chooses the row, also for the tank of a heat pump (AMB-311).
  if (volume && status === 0) return electricRow(reading, tank, { volume, second }) ?? (electricAlone ? undefined : { volume, standingLossStatus: 'SOURCE_DEFAULT_OTHER_TANK' })
  if (!volume || !loss || (status !== 1 && status !== 2)) return undefined
  return { volume, standingLossStatus: status === 2 ? 'CERTIFIED' : 'JUSTIFIED', standingLossCoefficient: loss }
}

/** All water of the record as one tank for Th-D, with the losses of both when the second heater has a tank of its own (AMB-307). */
function waterOf(reading: TankReading, tank: XmlNode) {
  const { records } = reading, first = tankValues(reading, tank)
  if (records.number(tank, 'Type_prod_stockage') !== 2) return first
  const second = tankValues(reading, tank, { second: true })
  if (first?.standingLossCoefficient === undefined || second?.standingLossCoefficient === undefined) return undefined
  return { volume: first.volume + second.volume, standingLossCoefficient: first.standingLossCoefficient + second.standingLossCoefficient,
    standingLossStatus: [first, second].every(({ standingLossStatus }) => standingLossStatus === 'CERTIFIED') ? 'CERTIFIED' : 'JUSTIFIED' }
}

/** The number of the generation behind each record of taps, when no pipes run between groups on the way. Type 0 says that there are none, whatever lengths stand beside it (Annexe III Tableau 280, p. 1075). */
export function generationsBehindTaps({ records }: Pick<Reading, 'records'>): (number | undefined)[] {
  const branches = records.list(records.input, 'Distribution_Intergroupe_ECS_Collection', 'Distribution_Intergroupe_ECS')
  return records.list(records.group, 'Emetteur_ECS_Collection', 'Emetteur_ECS').map(emitter => {
    const link = records.number(records.child(emitter, 'Distribution_Groupe_ECS'), 'Id_Dist_Primaire')
    const branch = branches.find(item => link !== undefined && records.number(item, 'Index') === link)
    return branch && records.off(branch, 'Type_Reseau_Intergroupe_ECS') ? records.number(branch, 'Id_Gen') : undefined
  })
}

/** Whether gas boilers are the second heater of the tank of a heat pump. */
const boilerBehind = (records: Records, tank: XmlNode) => {
  const [base] = records.child(tank, 'Source_Ballon_Base_Collection')?.children ?? [], behind = records.child(tank, 'Source_Ballon_Appoint_Collection')?.children ?? []
  return !!base?.name.startsWith('Source_Ballon_Base_Thermodynamique_Elec') && behind.length === 1 && behind[0]!.name === 'Source_Ballon_Appoint_Combustion' && gasCondensing(records, behind[0]!)
}

/** Whether a heat pump, alone or with an electric element, or a heat network heats this tank in the heated volume. A substation warms no room (Eq. 1480), so DH only sees its tank. */
function carried(records: Records, generation: XmlNode, tank: XmlNode) {
  const sources = records.child(tank, 'Source_Ballon_Base_Collection')?.children ?? [], production = records.number(tank, 'Type_prod_stockage'), count = records.number(tank, 'nb_assembl') ?? 0
  return sources.length === 1 && (sources[0]!.name.startsWith('Source_Ballon_Base_Thermodynamique_Elec') || sources[0]!.name === extractPump || sources[0]!.name === 'Source_Ballon_Base_Reseau_Fourniture') && (production === 0 || production === 1 || (production === 2 && boilerBehind(records, tank))) &&
    records.number(tank, 'Id_Fou_Sto') === 3 && Number.isInteger(count) && count >= 1 && records.number(generation, 'Pos_Gen') === 1
}

const elementOf = (records: Records, tank: XmlNode) => {
  const sources = records.child(tank, 'Source_Ballon_Base_Collection')?.children ?? []
  return sources.length === 1 && sources[0]!.name === 'Source_Ballon_Base_Effet_Joule' ? sources[0] : undefined
}

/** Whether an electric element alone heats this tank in the heated volume. */
export function electricAlone(records: Records, generation: XmlNode, tank: XmlNode) {
  const count = records.number(tank, 'nb_assembl') ?? 0
  return !!elementOf(records, tank) && records.number(tank, 'Type_prod_stockage') === 0 && records.number(tank, 'Id_Fou_Sto') === 3 && Number.isInteger(count) && count >= 1 && records.number(generation, 'Pos_Gen') === 1
}

/** The thermostat of such a tank. It decides how warm the water is, and so what the tank loses: many are warmed at night only. */
export function electricOf(records: Records, tank: XmlNode): Electric | undefined {
  const element = elementOf(records, tank)!, count = records.number(element, 'Rdim'), each = records.number(element, 'Pmax'), maximum = records.number(tank, 'Theta_Max'), relativeHeight = records.amount(tank, 'hech_base')
  const programming = programmes[records.number(tank, 'type_gest_th_base') ?? -1], hysteresis = hysteresisOf(records, tank, 'Base'), sensor = records.number(tank, 'z_reg_base')
  if (records.number(tank, 'Theta_Cons') !== 55 || !positive(count) || !positive(each) || !positive(maximum) || relativeHeight === undefined || !programming || !hysteresis || !zone(sensor)) return undefined
  return { power: 1000 * count * each, maximumTemperature: maximum + 273.15, relativeHeight, controller: { baseSensorZone: sensor, programming, hysteresis } }
}

/** What the file says of a sort. */
export function sortIn(reading: Reading, tank: XmlNode): Pick<Tank, 'values' | 'electric'> | undefined {
  const plain = !!elementOf(reading.records, tank), values = tankValues(reading, tank, { electricAlone: plain })
  if (!values) return void reading.blockers.add('HOT_WATER_VALUES')
  if (!plain) return { values }
  const electric = electricOf(reading.records, tank)
  return electric ? { values, electric } : void reading.blockers.add('HOT_WATER_VALUES')
}

/** Whether nothing but heat pumps, a heat network, electric heaters and gas boilers behind heat pumps warms this generation with its one record of tanks. For DH what they lose is that of the tanks (AMB-307). */
export function onlyHeatPump(records: Records, generation: XmlNode) {
  const [tank, ...others] = records.list(generation, 'Production_Stockage_ECS_Collection', 'Production_Stockage'), inside = (node: XmlNode | undefined, name: string) => records.child(node, name)?.children ?? []
  return !!tank && !others.length && (carried(records, generation, tank) || electricAlone(records, generation, tank)) &&
    [...inside(tank, 'Source_Ballon_Appoint_Collection'), ...inside(generation, 'Generateur_Collection')].every(item => item.name.endsWith('_Effet_Joule') || (item.name === 'Source_Ballon_Appoint_Combustion' && boilerBehind(records, tank)))
}

/** The hot-water tanks behind a loop. Outside the heated volume they warm no room, so what heats them does not count for DH. */
function tanksBehind(reading: Reading, loop: StudyLoop, taps: number): Tanks | undefined {
  const { records, blockers, approximated, partOf } = reading
  const { generation } = loop, [tank, ...others] = records.list(generation, 'Production_Stockage_ECS_Collection', 'Production_Stockage'), count = records.number(tank, 'nb_assembl') ?? 0
  const outside = records.number(generation, 'Pos_Gen') === 0
  // Tanks inside that heat several buildings would warm each of them for a part. Groups of one building each have theirs (Eq. 988).
  if (!tank || others.length || !(outside ? records.number(tank, 'Id_Fou_Sto') === 3 && Number.isInteger(count) && count >= 1 : (loop.share === 1 || partOf) && carried(records, generation, tank))) return void blockers.add('HOT_WATER_SYSTEM')
  const values = outside ? tankValues(reading, tank) : waterOf(reading, tank)
  if (!values) return void blockers.add('HOT_WATER_VALUES')
  if (!outside && boilerBehind(records, tank)) approximated.add('BOILER_LEFT_OUT')
  const part = outside ? 1 : partOf?.(generation) ?? 1
  if (part < 1) approximated.add('TANKS_OF_GROUPS')
  return { usual: false, loop, outside, sorts: [{ values, count: count * part, ...(part < 1 ? { part: true } : {}), serves: Array.from({ length: taps }, (_, place) => place) }] }
}

/**
 * The tanks of the group, in the order of their generations. nb_assembl counts identical tanks, each with its own machines (Annexe III §9.14,
 * Tableau 290 and Eq. 1960). Unless there is one for each home, the file must say which taps hang on which generation.
 */
export function tanksOf(reading: Reading): Tanks | undefined {
  const { records, blockers, homes, approximated, partOf } = reading, loop = studyLoopOf(reading)
  if (loop === undefined) return void blockers.add('HOT_WATER_LOOP_VALUES')
  if (loop !== 'NONE') return tanksBehind(reading, loop, records.list(records.group, 'Emetteur_ECS_Collection', 'Emetteur_ECS').length)
  const found = generationsOf(records).flatMap(generation => records.list(generation, 'Production_Stockage_ECS_Collection', 'Production_Stockage').map(tank => ({ generation, tank, count: records.number(tank, 'nb_assembl')! })))
  if (!found.length || new Set(found.map(item => item.generation)).size !== found.length || !found.every(({ generation, tank }) => carried(records, generation, tank) || electricAlone(records, generation, tank))) return void blockers.add('HOT_WATER_SYSTEM')
  const parts = found.map(({ generation }) => partOf?.(generation) ?? 1), shared = parts.some(part => part < 1)
  const usual = found.length === 1 && !shared && found[0]!.count === homes, behind = usual ? [] : generationsBehindTaps(reading), numbers = found.map(({ generation }) => records.number(generation, 'Index'))
  const serves = numbers.map(number => behind.flatMap((own, place) => own !== undefined && own === number ? [place] : []))
  if (!usual && (serves.some(places => !places.length) || serves.flat().length !== behind.length)) return void blockers.add('HOT_WATER_SYSTEM')
  const read = found.map(({ tank }) => sortIn(reading, tank))
  if (read.includes(undefined)) return undefined
  const lossOf = (generation: XmlNode) => { const lossShare = reading.lossShareOf?.(generation); return lossShare === undefined ? {} : { lossShare } }
  if (shared) approximated.add('TANKS_OF_GROUPS', parts.filter(part => part < 1).length)
  return { usual, sorts: found.map(({ count, generation }, i) => ({ ...read[i]!, ...lossOf(generation), count: count * parts[i]!, ...(parts[i]! < 1 ? { part: true } : {}), serves: serves[i]! })) }
}

/** The names of one sort. The first keeps those of a single tank. */
export const nameOfSort = (id: string, place: number) => place === 0 ? id : `${id}-${place + 1}`

/**
 * The pipes behind some records of taps, for the mean of all homes. They are as long, at the diameter of the first record, as their loss asks:
 * it follows the volume of water in them (Eqs. 1730 to 1732, AMB-187).
 */
export function pipesOf(taps: readonly Taps[], homes: number) {
  const { diameterM } = taps[0]!
  return { heatedPipeLength: taps.reduce((total, item) => total + item.length * (item.diameterM / diameterM) ** 2, 0) / homes, pipeInternalDiameter: diameterM, identicalNetworks: 1,
    distributionTemperature: 53, outsidePipe: 'NONE', primaryNetwork: 'NONE', greywaterRecovery: 'NONE', drawSchedule: 'RESIDENTIAL_CONVENTIONAL_POSITIVE_DEMAND' }
}

/** One sort as Th-D uses it. The machine is represented, and `homesPerTank` keeps it strong enough. */
export function sortOf({ values, electric, lossShare }: Pick<Tank, 'values' | 'electric' | 'lossShare'>, taps: readonly Taps[], homes: number, homesPerTank: number, name: string, groupId: string) {
  const assemblyId = name + '-tank-assembly', generationId = name + '-water-generation', generatorId = name + '-water-machine', networkId = name + '-water-network'
  return {
    assemblyId, location: 'HEATED_VOLUME', backup: 'NONE',
    condenserCorrection: { kind: 'AMB_063_CONVENTIONAL_UAHX' },
    secondary: { kind: 'SINGLE_DWELLING_DIRECT_STORAGE_SECONDARY_ECS', ...pipesOf(taps, homes), groupId, networkId, storageAssemblyId: assemblyId },
    tank: { kind: 'BASE_ONLY_THERMODYNAMIC_WATER_HEATER_TANK', generatorId, generationId, groupId, assemblyId, tankId: name + '-tank', productionType: 0,
      storageService: 'ECS_ONLY', backup: 'NONE', connection: 'INTEGRATED_CONDENSER', maximumTemperature: electric?.maximumTemperature ?? 363.15, condenser: { relativeHeight: electric?.relativeHeight ?? 0 },
      controller: electric?.controller ?? { baseSensorZone: 1, programming: 'PERMANENT', hysteresis: { status: 'SOURCE_DEFAULT_2K' } }, position: { kind: 'HEATED_VOLUME', ...(lossShare === undefined ? {} : { lossShare }) }, ...values },
    // 1 kW at the pivot point keeps up with one household, so that the tank stays at its setpoint. In place of an element it is at least as strong as that.
    generator: { kind: 'EXTERIOR_AIR_THERMODYNAMIC_WATER_HEATER', generatorId, generationId, groupId, service: 'ECS', upstreamSource: 'EXTERIOR_AIR',
      ducting: 'NON_DUCTED', identicalMachines: 1, idleRatio: { status: 'SOURCE_DEFAULT' }, compressorControl: 'ON_OFF', seasonalOperation: 'ALL_YEAR',
      ecs: { kind: 'AIR_OUTDOOR_WATER_ECS', service: 'ECS', limits: { selector: 'NONE' }, performance: { kind: 'SOURCE_DEFAULT_COP', absorbedPowerPivotW: Math.max(1000, 1000 * homesPerTank, electric?.power ?? 0) } } }
  }
}

/** What is said about a loop. */
export function loopNotes({ mapped, approximated }: { mapped: Lines, approximated: Lines }, { share, linearLossWPerMK }: StudyLoop, outside: boolean) {
  mapped.add('HOT_WATER_LOOP')
  if (outside) approximated.add('TANKS_OUTSIDE')
  if (share < 1) approximated.add('LOOP_OF_BUILDINGS')
  if (linearLossWPerMK === 0) approximated.add('LOOP_WITHOUT_LOSS')
}

/** The loop as Th-D uses it. DH does not depend on the space around the part outside: that part warms no room. */
export const primaryLoop = ({ heatedLength, outsideLength, linearLossWPerMK, pumpPowerW }: StudyLoop, homes: number) =>
  ({ kind: 'LOOP', homes, heatedLength, outsideLength, linearLossWPerMK, bufferThermalCoefficient: 1, pumpPowerW })

/** The loop of the building behind its tanks. */
function onLoop(sort: ReturnType<typeof sortOf>, loop: StudyLoop, homes: number, outside: boolean) {
  const primaryNetwork = primaryLoop(loop, homes), secondary = { ...sort.secondary, primaryNetwork }
  return outside ? { ...sort, location: 'OUTDOORS', secondary: { ...secondary, outsidePipe: { length: 0 } }, tank: { ...sort.tank, position: { kind: 'OUTSIDE_HEATED_VOLUME', bufferThermalCoefficient: 1 } } } : { ...sort, secondary }
}

export function tankComponent(reading: { mapped: Lines, approximated: Lines, homes: number }, { sorts, usual, loop, outside = false }: Tanks, taps: GroupTaps, id: string, groupId: string) {
  const { mapped, approximated, homes } = reading
  mapped.add('HOT_WATER_STORAGE')
  if (sorts.some(({ electric }) => !electric)) approximated.add('HOT_WATER_REPRESENTED')
  if (sorts.some(({ electric }) => electric)) approximated.add('ELECTRIC_TANK_REPRESENTED')
  const several = sorts.length > 1, servedBy = ({ serves }: Tank) => usual ? taps.records : serves.map(place => taps.records[place]!)
  const homesOn = (sort: Tank) => servedBy(sort).reduce((sum, item) => sum + item.homes, 0)
  if (several) mapped.add('WATER_HEATERS_OF_HOMES', sorts.length)
  // A home with several records of taps counts at each (AMB-187), and is still one home.
  if (!outside && sorts.some(sort => sort.count !== Math.min(homesOn(sort), homes))) approximated.add('TANKS_AND_HOMES')
  if (loop) loopNotes(reading, loop, outside)
  const represented = (sort: Tank, i: number) => sortOf(sort, servedBy(sort), homes, homesOn(sort) / sort.count, nameOfSort(id, i), groupId)
  const [first, ...others] = sorts.map((sort, i) => ({
    ...(loop ? onLoop(represented(sort, i), loop, homes, outside) : represented(sort, i)),
    ...(usual ? {} : { tanksPerHome: sort.count / homes, ...(sort.part ? { partOfTanks: sort.part } : {}) }), ...(several ? { servesOutlets: sort.serves } : {})
  }))
  return {
    id: 'hot-water', kind: 'THERMODYNAMIC_WATER_HEATER', start: {},
    system: { kind: 'SINGLE_HOUSE_EXTERIOR_AIR_THERMODYNAMIC_WATER_HEATER', ...first!, emitter: { ...(several ? taps.meanEmitter : taps.emitter), generationId: first!.generator.generationId },
      ...(several ? { others } : {}) }
  }
}
