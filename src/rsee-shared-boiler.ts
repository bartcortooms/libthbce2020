// What heats the radiators of a whole building and a tank for its hot water in a study file: gas or wood boilers outside the heated volume (AMB-223, AMB-281), or the substation of a heat network (AMB-252).
import { boilerForSummer, boilerForYear, boilerValues } from './rsee-boiler.js'
import { file, tankControlOf, type HotWater, type Names, type Reading, type RseeEnergyCode } from './rsee-equipment.js'
import { exchangerOf, heatPumpOfTank, type PumpedTank } from './rsee-heat-pump-tank.js'
import { drawersOf, setpointOf } from './method/core/thermal-model/heating-water-tank.js'
import type { Records } from './rsee-records.js'
import { factorOf, generationBehind, loopOf, sharedPipesOf, sharingBy, hasPipes } from './rsee-shared-plant.js'
import { directSubstationOf, waterOfSubstation } from './rsee-direct-substation.js'
import { substationsApart } from './rsee-two-substations.js'
import { burnsWood, fuelOf, woodBoilerValues } from './rsee-wood-boiler.js'
import type { XmlNode } from './rsee-xml.js'
import type { HeatNetworkKind } from './method/core/generation/heat-network-substation.js'

/** One generation with `count` equal boilers, or substations of a `network`, behind its equal tanks. */
export interface SharedBoiler { readonly network: boolean, readonly wood: boolean, readonly generation: XmlNode, readonly record: XmlNode, /** Without one, a substation heats the water at the moment of use. */ readonly tank?: XmlNode, readonly count: number
  /** The generation with the substations for hot water alone. The one above then heats the rooms alone (AMB-497). */
  readonly water?: { readonly generation: XmlNode, readonly record: XmlNode, readonly count: number, /** The heat pumps that warm its tank first (AMB-498). */ readonly pump?: PumpedTank } }

/** Only a condensing gas boiler has more than 100 % at part load (AMB-188). Boilers of every fuel share this record, and their gas code can be 0 too (AMB-223). */
export const condenses = (records: Records, record: XmlNode) => records.number(record, 'Generateur') === 0 && records.number(record, 'Valeur_Certifiee_Defaut_R_Pint') !== 0 && (records.amount(record, 'R_Pint') ?? 0) > 100

/** Whether the record holds one or more equal gas condensing boilers for heating and hot water (Id_Fou_Gen_1 4). */
export function gasCondensing(records: Records, record: XmlNode) {
  const count = records.number(record, 'Rdim') ?? 0
  return condenses(records, record) && records.number(record, 'Combustible_Gaz') === 0 && records.number(record, 'Id_Fou_Gen_1') === 4 && Number.isInteger(count) && count >= 1 && records.off(record, 'Is_Cogeneration')
}

/** The place of a heat carrier in Table 247, and the class of insulation by its place there: the table prints class 4 first (AMB-252). */
const networks: readonly HeatNetworkKind[] = ['LOW_TEMPERATURE_WATER', 'HIGH_TEMPERATURE_WATER', 'LOW_PRESSURE_STEAM', 'HIGH_PRESSURE_STEAM']
const classes = [4, 3, 2, 1] as const

/** What the file says of the substation, or undefined when a value is missing. The renewable part of the network stands with the building. */
export function substationValues(records: Records, record: XmlNode) {
  const nominalPower = 1000 * (records.amount(record, 'P_Ess') ?? 0), network = networks[records.number(record, 'Reseau_Chaleur') ?? -1], insulationClass = classes[(records.number(record, 'Isolation_Du_Reseau') ?? 0) - 1]
  const renewableShare = records.number(records.building, 'RatENR_rdch')
  return nominalPower > 0 && network && insulationClass && renewableShare !== undefined && renewableShare >= 0 && renewableShare <= 1 ? { network, insulationClass, nominalPower, renewableShare } : undefined
}

/** Whether the record holds one or more equal substations for heating and hot water. */
export const substation = (records: Records, record: XmlNode) => {
  const count = records.number(record, 'Rdim') ?? 0
  return records.number(record, 'Id_Fou_Gen') === 4 && Number.isInteger(count) && count >= 1
}

/** The boilers or the substation, when they are all that heats the building and its water, through one sort of tank without a second source. A substation may do without a tank (AMB-337). */
export const sharedBoilerOf = (records: Records): SharedBoiler | undefined => withTank(records) ?? directSubstationOf(records) ?? substationsApart(records)

function withTank(records: Records): SharedBoiler | undefined {
  const generation = generationBehind(records), tanks = records.list(generation, 'Production_Stockage_ECS_Collection', 'Production_Stockage'), [tank] = tanks
  const sources = records.child(tank, 'Source_Ballon_Base_Collection')?.children ?? [], [record] = sources
  if (!generation || tanks.length !== 1 || !tank || sources.length !== 1 || !record ||
      records.any(generation, 'Generateur_Collection') || records.any(tank, 'Source_Ballon_Appoint_Collection')) return undefined
  const network = record.name === 'Source_Ballon_Base_Reseau_Fourniture', wood = record.name === 'Source_Ballon_Base_Combustion' && burnsWood(records, record), place = records.number(generation, 'Pos_Gen')
  // Pos_Gen 0: outside the heated volume. A substation may also stand inside: it warms no room (Eq. 1480).
  if (place !== 0 && !(network && place === 1)) return undefined
  const expected: readonly [XmlNode, string, number][] = [[tank, 'Type_prod_stockage', 0], [tank, 'Id_Fou_Sto', 3]]
  if (!(network ? substation(records, record) : wood || (record.name === 'Source_Ballon_Base_Combustion' && gasCondensing(records, record))) || !expected.every(([node, name, value]) => records.number(node, name) === value)) return undefined
  // Each of the equal assemblies of a tank has its own boilers (Eq. 1960, AMB-228).
  const count = records.number(record, 'Rdim')! * (records.number(tank, 'nb_assembl') ?? 1)
  return { network, wood, generation, record, tank, count }
}

interface Circuit { readonly emitter: object, readonly hydraulic: object, /** Of the pipes in the homes that run outside the heated volume. */ readonly unheatedLengthM: number, readonly generationControl: object, readonly unheatedBufferFactor: number }

/** What the reader of a boiler asks for. The tank decides it here. */
const at55 = 55

/** The tank of the declaration, 'NONE' for a substation without one, and undefined after naming what is missing. */
function storageOf(reading: Reading, { tank, water }: SharedBoiler, homes: number, { id, groupId }: Names, plant: { readonly generationId: string, readonly generatorId: string, readonly tankId: string }, { volume, standingLossStatus, standingLossCoefficient }: HotWater['system']['tank']) {
  if (!tank) return 'NONE'
  const { records, mapped, blockers, sharing } = reading, exchanger = exchangerOf(records, tank), count = records.number(tank, 'nb_assembl'), pump = water?.pump
  // Zones and groups that share a tank do not tell each other what leaves their taps.
  if (exchanger === undefined || (sharing && (pump || exchanger !== 'NONE'))) return void blockers.add('TANK_CONTROL')
  const control = tankControlOf(reading, tank, id, pump !== undefined, exchanger === 'NONE' ? at55 : setpointOf(drawersOf(homes / (count || 1), Number(volume))))
  const heatPump = pump && heatPumpOfTank(reading, tank, pump, id, { generationId: plant.generationId, groupId, second: plant.generatorId })
  if (pump && !heatPump) return undefined
  if (control && exchanger !== 'NONE') mapped.add('EXCHANGER_BESIDE_TANK')
  return control && { tankId: plant.tankId, count, ...(heatPump ? { heatPump } : {}), ...(exchanger === 'NONE' ? {} : { exchangerForHotWater: exchanger }), volume, maximumTemperature: control.maximumTemperature, standingLossStatus, ...(standingLossCoefficient === undefined ? {} : { standingLossCoefficient }),
    chargeExchanger: { kind: 'SOURCE_CONVENTIONAL_6V', relativeHeight: control.relativeHeight }, controller: control.controller }
}

type Machine = NonNullable<ReturnType<typeof boilerForYear>>['installation']['generator']
/** What the file says of the machines, the codes of the report on them, and how they stand in the declaration. */
interface Machines { readonly values: Parameters<typeof boilerForSummer>[0], readonly kept: RseeEnergyCode, readonly reading: readonly RseeEnergyCode[], readonly kind?: string, readonly generator: (machine: Machine, place: object) => object }

function machinesOf(records: Records, { network, wood, generation, record, tank, water }: SharedBoiler): Machines | undefined {
  if (network) {
    const values = substationValues(records, record), kind = 'HEAT_NETWORK_SUBSTATION', ecsOperatingWaterC = tank ? at55 : waterOfSubstation(records, water?.generation ?? generation)
    const own = water && substationValues(records, water.record)
    if (!values || ecsOperatingWaterC === undefined || (water && !own)) return undefined
    const apart = water && own ? { hotWaterSubstation: { network: own.network, insulationClass: own.insulationClass, count: water.count, nominalPower: own.nominalPower } } : {}
    return { values: { ecsOperatingWaterC, generator: {} }, kept: 'HEAT_NETWORK', reading: ['HEAT_NETWORK_READING'], kind,
      generator: ({ generatorId, generationId, groupId, source, basis }, place) => ({ kind, service: 'HEATING_AND_ECS', ...values, ...place, ...apart, generatorId, generationId, groupId, source, basis }) }
  }
  if (wood) {
    const values = woodBoilerValues(records, generation, record), kind = 'WOOD_BOILER'
    return values && { values, kept: 'SHARED_WOOD_BOILER', kind, reading: ['WOOD_BOILER_READING', ...(values.generator.standbyLoss?.status === 'SOURCE_DEFAULT' ? ['WOOD_BOILER_DEFAULT_LOSS'] as const : [])],
      generator: ({ fuel: _fuel, technology: _technology, ...machine }, place) => { void [_fuel, _technology]; return { ...machine, ...place, kind, ...fuelOf(records, record) } } }
  }
  const values = boilerValues(records, { generation, record })
  return values && { values, kept: 'SHARED_GAS_BOILER', reading: ['SHARED_BOILER_READING'], generator: (machine, place) => ({ ...machine, ...place, kind: 'NATURAL_GAS_CONDENSING_BOILER', technology: 'CONDENSING' }) }
}

/** The boilers or the substation for the whole year, with their tank, pipes and loop, or undefined after naming what is missing. The pipes in the homes are those of the Th-D study. */
export function sharedBoilerForYear(reading: Reading, names: Names, shared: SharedBoiler, radiators: XmlNode, hotWater: HotWater) {
  const { records, mapped, approximated, blockers } = reading, { generation, count } = shared, inside = records.number(generation, 'Pos_Gen') === 1, sharing = sharingBy(generation, reading.sharing)
  const machines = machinesOf(records, shared), plantId = sharing?.generationId ?? names.id + '-generation', factor = inside ? 1 : factorOf(reading, generation)
  const pipes = sharedPipesOf(reading, radiators, generation), primaryNetwork = loopOf(reading)
  // Zones or groups have both generations together, or neither.
  if (shared.water && (sharing === undefined) !== (sharingBy(shared.water.generation, reading.sharing) === undefined)) return void blockers.add('SHARED_BOILER_VALUES')
  // Those of `boilerForSummer`.
  const homes = sharing?.homes ?? reading.homes, owner = { generationId: plantId + '-water-generation', generatorId: plantId + '-boiler', tankId: plantId + '-tank' }
  const storage = storageOf(reading, shared, homes, names, owner, hotWater.system.tank)
  if (!machines || factor === undefined || pipes === undefined || primaryNetwork === undefined) return void blockers.add('SHARED_BOILER_VALUES')
  const { secondary, emitter: taps } = hotWater.system
  // Without its hot water, Th-D has said why.
  if (!storage || !secondary || !taps) return undefined
  mapped.add(machines.kept, count)
  if (shared.water) mapped.add('HOT_WATER_SUBSTATION', shared.water.count)
  if (hasPipes(pipes)) mapped.add('SHARED_HEATING_PIPES')
  for (const code of machines.reading) approximated.add(code)
  if (storage !== 'NONE') approximated.add('CHARGE_EXCHANGER')
  const { heatedPipeLength, pipeInternalDiameter, identicalNetworks, distributionTemperature, greywaterRecovery, drawSchedule } = secondary as Record<string, unknown>
  const base = boilerForSummer(machines.values, { emitter: taps, pipes: { heatedPipeLength, pipeInternalDiameter, identicalNetworks, distributionTemperature, outsidePipe: 'NONE', primaryNetwork, greywaterRecovery, drawSchedule } }, plantId, names.groupId)
  const location = inside ? 'HEATED_VOLUME' : 'UNHEATED'
  return { homes, generationId: base.installation.generator.generationId, build: ({ emitter, hydraulic, unheatedLengthM, generationControl, unheatedBufferFactor }: Circuit) => {
    // The declaration has one factor for the space around the boilers and around pipes of the homes outside.
    if (!inside && unheatedLengthM > 0 && unheatedBufferFactor !== factor) throw new Error('two spaces')
    const year = boilerForYear(base, { emitter, hydraulic: pipes === 'NONE' ? hydraulic : { ...hydraulic, intergroup: pipes }, generationControl, unheatedBufferFactor: inside ? unheatedBufferFactor : factor })
    const { ecsOperatingWaterC, ecsOperatingWaterSource, ...installation } = year.installation
    return { ...year, kind: machines.kind ?? year.kind, installation: { ...installation, ...(homes > 1 ? { homes } : {}),
      generator: machines.generator(installation.generator, { count, location }),
      // The exchanger in the tank decides how warm the boilers work for it (AMB-221).
      ...(storage === 'NONE' ? { ecsOperatingWaterC, ecsOperatingWaterSource } : { tank: storage }) } }
  } }
}

/** What the assumptions of the study say of it. */
export const describedBoiler = ({ network, wood, tank, water }: SharedBoiler) => `${network ? water ? 'Two substations of the heat network, one for the rooms and one for hot water' : 'Substation of the heat network' : wood ? 'Wood boilers' : 'Gas boilers'}${tank ? ', tank' : ''}, shared pipes and radiators (${file})`
