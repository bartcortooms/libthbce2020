// Gas boilers of a study file that heat the radiators of a whole building and a tank for its hot water, from outside the heated volume (AMB-223).
import { boilerForSummer, boilerForYear, boilerValues } from './rsee-boiler.js'
import { file, tankControlOf, type HotWater, type Names, type Reading } from './rsee-equipment.js'
import type { Records } from './rsee-records.js'
import { factorOf, generationBehind, loopOf, sharedPipesOf, sharingBy } from './rsee-shared-plant.js'
import type { XmlNode } from './rsee-xml.js'

/** One generation with `count` equal boilers behind its equal tanks. */
export interface SharedBoiler { readonly generation: XmlNode, readonly record: XmlNode, readonly tank: XmlNode, readonly count: number }

/** Only a condensing gas boiler has more than 100 % at part load (AMB-188). Boilers of every fuel share this record, and their gas code can be 0 too (AMB-223). */
const condenses = (records: Records, record: XmlNode) => records.number(record, 'Generateur') === 0 && records.number(record, 'Valeur_Certifiee_Defaut_R_Pint') !== 0 && (records.amount(record, 'R_Pint') ?? 0) > 100

/** Whether the record holds one or more equal gas condensing boilers for heating and hot water (Id_Fou_Gen_1 4). */
export function gasCondensing(records: Records, record: XmlNode) {
  const count = records.number(record, 'Rdim') ?? 0
  return condenses(records, record) && records.number(record, 'Combustible_Gaz') === 0 && records.number(record, 'Id_Fou_Gen_1') === 4 && Number.isInteger(count) && count >= 1 && records.off(record, 'Is_Cogeneration')
}

/** The boilers, when they are all that heats the building and its water, through one sort of tank without a second source. */
export function sharedBoilerOf(records: Records): SharedBoiler | undefined {
  const generation = generationBehind(records), tanks = records.list(generation, 'Production_Stockage_ECS_Collection', 'Production_Stockage'), [tank] = tanks
  const sources = records.child(tank, 'Source_Ballon_Base_Collection')?.children ?? [], [record] = sources
  if (!generation || tanks.length !== 1 || !tank || sources.length !== 1 || !record || record.name !== 'Source_Ballon_Base_Combustion' ||
      records.any(generation, 'Generateur_Collection') || records.any(tank, 'Source_Ballon_Appoint_Collection')) return undefined
  // Pos_Gen 0: outside the heated volume.
  const expected: readonly [XmlNode, string, number][] = [[generation, 'Pos_Gen', 0], [tank, 'Type_prod_stockage', 0], [tank, 'Id_Fou_Sto', 3]]
  if (!gasCondensing(records, record) || !expected.every(([node, name, value]) => records.number(node, name) === value)) return undefined
  // Each of the equal assemblies of a tank has its own boilers (Eq. 1960, AMB-228).
  const count = records.number(record, 'Rdim')! * (records.number(tank, 'nb_assembl') ?? 1)
  return { generation, record, tank, count }
}

interface Circuit { readonly emitter: object, readonly hydraulic: object, /** Of the pipes in the homes that run outside the heated volume. */ readonly unheatedLengthM: number, readonly generationControl: object, readonly unheatedBufferFactor: number }

/** The boilers for the whole year, with their tank, pipes and loop, or undefined after naming what is missing. The pipes in the homes are those of the Th-D study. */
export function sharedBoilerForYear(reading: Reading, names: Names, shared: SharedBoiler, radiators: XmlNode, hotWater: HotWater) {
  const { records, mapped, approximated, blockers } = reading, { generation, record, tank, count } = shared, sharing = sharingBy(generation, reading.sharing)
  const values = boilerValues(records, { generation, record }), control = tankControlOf(reading, tank, names.id), factor = factorOf(reading, generation)
  const pipes = sharedPipesOf(reading, radiators, generation), primaryNetwork = loopOf(reading), tanks = records.number(tank, 'nb_assembl')
  if (!values || factor === undefined || pipes === undefined || primaryNetwork === undefined) return void blockers.add('SHARED_BOILER_VALUES')
  const { secondary, emitter: taps } = hotWater.system
  // Without its hot water, Th-D has said why.
  if (!control || !secondary || !taps) return undefined
  mapped.add('SHARED_GAS_BOILER', count)
  if (pipes !== 'NONE') mapped.add('SHARED_HEATING_PIPES')
  approximated.add('SHARED_BOILER_READING')
  approximated.add('CHARGE_EXCHANGER')
  const { heatedPipeLength, pipeInternalDiameter, identicalNetworks, distributionTemperature, greywaterRecovery, drawSchedule } = secondary as Record<string, unknown>
  const { volume, standingLossStatus, standingLossCoefficient } = hotWater.system.tank, homes = sharing?.homes ?? reading.homes
  const plantId = sharing?.generationId ?? names.id + '-generation'
  const base = boilerForSummer(values, { emitter: taps, pipes: { heatedPipeLength, pipeInternalDiameter, identicalNetworks, distributionTemperature, outsidePipe: 'NONE', primaryNetwork, greywaterRecovery, drawSchedule } }, plantId, names.groupId)
  return { homes, generationId: base.installation.generator.generationId, build: ({ emitter, hydraulic, unheatedLengthM, generationControl, unheatedBufferFactor }: Circuit) => {
    // The declaration has one factor for the space around the boilers and around pipes of the homes outside.
    if (unheatedLengthM > 0 && unheatedBufferFactor !== factor) throw new Error('two spaces')
    const year = boilerForYear(base, { emitter, hydraulic: pipes === 'NONE' ? hydraulic : { ...hydraulic, intergroup: pipes }, generationControl, unheatedBufferFactor: factor })
    const { ecsOperatingWaterC: _water, ecsOperatingWaterSource: _source, ...installation } = year.installation
    // The exchanger in the tank decides how warm the boilers work for it (AMB-221).
    void [_water, _source]
    return { ...year, installation: { ...installation, ...(homes > 1 ? { homes } : {}),
      generator: { ...installation.generator, count, location: 'UNHEATED', kind: 'NATURAL_GAS_CONDENSING_BOILER', technology: 'CONDENSING' },
      tank: { tankId: plantId + '-tank', count: tanks, volume, maximumTemperature: control.maximumTemperature, standingLossStatus, ...(standingLossCoefficient === undefined ? {} : { standingLossCoefficient }),
        chargeExchanger: { kind: 'SOURCE_CONVENTIONAL_6V', relativeHeight: control.relativeHeight }, controller: control.controller } } }
  } }
}

/** What the assumptions of the study say of it. */
export const describedBoiler = `Gas boilers, tank, shared pipes and radiators (${file})`
