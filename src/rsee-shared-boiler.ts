// What heats the radiators of a whole building and a tank for its hot water in a study file: gas boilers outside the heated volume (AMB-223), or the substation of a heat network (AMB-252).
import { boilerForSummer, boilerForYear, boilerValues } from './rsee-boiler.js'
import { file, tankControlOf, type HotWater, type Names, type Reading } from './rsee-equipment.js'
import type { Records } from './rsee-records.js'
import { factorOf, generationBehind, loopOf, sharedPipesOf, sharingBy } from './rsee-shared-plant.js'
import type { XmlNode } from './rsee-xml.js'
import type { HeatNetworkKind } from './method/core/generation/heat-network-substation.js'

/** One generation with `count` equal boilers, or substations of a `network`, behind its equal tanks. */
export interface SharedBoiler { readonly network: boolean, readonly generation: XmlNode, readonly record: XmlNode, readonly tank: XmlNode, readonly count: number }

/** Only a condensing gas boiler has more than 100 % at part load (AMB-188). Boilers of every fuel share this record, and their gas code can be 0 too (AMB-223). */
const condenses = (records: Records, record: XmlNode) => records.number(record, 'Generateur') === 0 && records.number(record, 'Valeur_Certifiee_Defaut_R_Pint') !== 0 && (records.amount(record, 'R_Pint') ?? 0) > 100

/** Whether the record holds one or more equal gas condensing boilers for heating and hot water (Id_Fou_Gen_1 4). */
export function gasCondensing(records: Records, record: XmlNode) {
  const count = records.number(record, 'Rdim') ?? 0
  return condenses(records, record) && records.number(record, 'Combustible_Gaz') === 0 && records.number(record, 'Id_Fou_Gen_1') === 4 && Number.isInteger(count) && count >= 1 && records.off(record, 'Is_Cogeneration')
}

/** The place of a heat carrier in Table 247, and that of a class of insulation: the class itself (AMB-252). */
const networks: readonly HeatNetworkKind[] = ['LOW_TEMPERATURE_WATER', 'HIGH_TEMPERATURE_WATER', 'LOW_PRESSURE_STEAM', 'HIGH_PRESSURE_STEAM']
const classes = [1, 2, 3, 4] as const

/** What the file says of the substation, or undefined when a value is missing. The renewable part of the network stands with the building. */
function substationValues(records: Records, record: XmlNode) {
  const nominalPower = 1000 * (records.amount(record, 'P_Ess') ?? 0), network = networks[records.number(record, 'Reseau_Chaleur') ?? -1], insulationClass = classes.find(item => item === records.number(record, 'Isolation_Du_Reseau'))
  const renewableShare = records.number(records.building, 'RatENR_rdch')
  return nominalPower > 0 && network && insulationClass && renewableShare !== undefined && renewableShare >= 0 && renewableShare <= 1 ? { network, insulationClass, nominalPower, renewableShare } : undefined
}

/** Whether the record holds one or more equal substations for heating and hot water. */
const substation = (records: Records, record: XmlNode) => {
  const count = records.number(record, 'Rdim') ?? 0
  return records.number(record, 'Id_Fou_Gen') === 4 && Number.isInteger(count) && count >= 1
}

/** The boilers or the substation, when they are all that heats the building and its water, through one sort of tank without a second source. */
export function sharedBoilerOf(records: Records): SharedBoiler | undefined {
  const generation = generationBehind(records), tanks = records.list(generation, 'Production_Stockage_ECS_Collection', 'Production_Stockage'), [tank] = tanks
  const sources = records.child(tank, 'Source_Ballon_Base_Collection')?.children ?? [], [record] = sources
  if (!generation || tanks.length !== 1 || !tank || sources.length !== 1 || !record ||
      records.any(generation, 'Generateur_Collection') || records.any(tank, 'Source_Ballon_Appoint_Collection')) return undefined
  const network = record.name === 'Source_Ballon_Base_Reseau_Fourniture', place = records.number(generation, 'Pos_Gen')
  // Pos_Gen 0: outside the heated volume. A substation may also stand inside: it warms no room (Eq. 1480).
  if (place !== 0 && !(network && place === 1)) return undefined
  const expected: readonly [XmlNode, string, number][] = [[tank, 'Type_prod_stockage', 0], [tank, 'Id_Fou_Sto', 3]]
  if (!(network ? substation(records, record) : record.name === 'Source_Ballon_Base_Combustion' && gasCondensing(records, record)) || !expected.every(([node, name, value]) => records.number(node, name) === value)) return undefined
  // Each of the equal assemblies of a tank has its own boilers (Eq. 1960, AMB-228).
  const count = records.number(record, 'Rdim')! * (records.number(tank, 'nb_assembl') ?? 1)
  return { network, generation, record, tank, count }
}

interface Circuit { readonly emitter: object, readonly hydraulic: object, /** Of the pipes in the homes that run outside the heated volume. */ readonly unheatedLengthM: number, readonly generationControl: object, readonly unheatedBufferFactor: number }

/** What the reader of a boiler asks for. The tank decides it here. */
const at55 = 55

/** The boilers or the substation for the whole year, with their tank, pipes and loop, or undefined after naming what is missing. The pipes in the homes are those of the Th-D study. */
export function sharedBoilerForYear(reading: Reading, names: Names, shared: SharedBoiler, radiators: XmlNode, hotWater: HotWater) {
  const { records, mapped, approximated, blockers } = reading, { network, generation, record, tank, count } = shared, inside = records.number(generation, 'Pos_Gen') === 1, sharing = sharingBy(generation, reading.sharing)
  const onNetwork = network ? substationValues(records, record) : undefined, values = network ? onNetwork && { ecsOperatingWaterC: at55, generator: {} } : boilerValues(records, { generation, record }), control = tankControlOf(reading, tank, names.id), factor = inside ? 1 : factorOf(reading, generation)
  const pipes = sharedPipesOf(reading, radiators, generation), primaryNetwork = loopOf(reading), tanks = records.number(tank, 'nb_assembl')
  if (!values || factor === undefined || pipes === undefined || primaryNetwork === undefined) return void blockers.add('SHARED_BOILER_VALUES')
  const { secondary, emitter: taps } = hotWater.system
  // Without its hot water, Th-D has said why.
  if (!control || !secondary || !taps) return undefined
  mapped.add(network ? 'HEAT_NETWORK' : 'SHARED_GAS_BOILER', count)
  if (pipes !== 'NONE') mapped.add('SHARED_HEATING_PIPES')
  approximated.add(network ? 'HEAT_NETWORK_READING' : 'SHARED_BOILER_READING')
  approximated.add('CHARGE_EXCHANGER')
  const { heatedPipeLength, pipeInternalDiameter, identicalNetworks, distributionTemperature, greywaterRecovery, drawSchedule } = secondary as Record<string, unknown>
  const { volume, standingLossStatus, standingLossCoefficient } = hotWater.system.tank, homes = sharing?.homes ?? reading.homes
  const plantId = sharing?.generationId ?? names.id + '-generation'
  const base = boilerForSummer(values, { emitter: taps, pipes: { heatedPipeLength, pipeInternalDiameter, identicalNetworks, distributionTemperature, outsidePipe: 'NONE', primaryNetwork, greywaterRecovery, drawSchedule } }, plantId, names.groupId)
  const location = inside ? 'HEATED_VOLUME' : 'UNHEATED'
  return { homes, generationId: base.installation.generator.generationId, build: ({ emitter, hydraulic, unheatedLengthM, generationControl, unheatedBufferFactor }: Circuit) => {
    // The declaration has one factor for the space around the boilers and around pipes of the homes outside.
    if (!inside && unheatedLengthM > 0 && unheatedBufferFactor !== factor) throw new Error('two spaces')
    const year = boilerForYear(base, { emitter, hydraulic: pipes === 'NONE' ? hydraulic : { ...hydraulic, intergroup: pipes }, generationControl, unheatedBufferFactor: inside ? unheatedBufferFactor : factor })
    const { ecsOperatingWaterC: _water, ecsOperatingWaterSource: _source, ...installation } = year.installation
    // The exchanger in the tank decides how warm the boilers work for it (AMB-221).
    void [_water, _source]
    const { generatorId, generationId, groupId, source, basis } = installation.generator, kind = network ? 'HEAT_NETWORK_SUBSTATION' : year.kind
    return { ...year, kind, installation: { ...installation, ...(homes > 1 ? { homes } : {}),
      generator: onNetwork ? { kind, service: 'HEATING_AND_ECS', ...onNetwork, count, location, generatorId, generationId, groupId, source, basis } : { ...installation.generator, count, location, kind: 'NATURAL_GAS_CONDENSING_BOILER', technology: 'CONDENSING' },
      tank: { tankId: plantId + '-tank', count: tanks, volume, maximumTemperature: control.maximumTemperature, standingLossStatus, ...(standingLossCoefficient === undefined ? {} : { standingLossCoefficient }),
        chargeExchanger: { kind: 'SOURCE_CONVENTIONAL_6V', relativeHeight: control.relativeHeight }, controller: control.controller } } }
  } }
}

/** What the assumptions of the study say of it. */
export const describedBoiler = ({ network }: SharedBoiler) => `${network ? 'Substation of the heat network' : 'Gas boilers'}, tank, shared pipes and radiators (${file})`
