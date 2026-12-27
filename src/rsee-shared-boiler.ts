// Gas boilers of a study file that heat the radiators of a whole building and a tank for its hot water, from outside the heated volume (AMB-223).
import { boilerForSummer, boilerForYear, boilerValues } from './rsee-boiler.js'
import { file, generationsOf, positive, tankControlOf, type HotWater, type Names, type Reading } from './rsee-equipment.js'
import { branchOf, wholeLoopOf } from './rsee-loop.js'
import type { Records } from './rsee-records.js'
import type { XmlNode } from './rsee-xml.js'

/** One generation with `count` equal boilers behind its equal tanks. */
export interface SharedBoiler { readonly generation: XmlNode, readonly record: XmlNode, readonly tank: XmlNode, readonly technology: 'CONDENSING' | 'NON_CONDENSING', readonly count: number }

/** The efficiency at part load tells whether a gas boiler condenses. Code 0 goes with one that does and code 6 with one that does not (AMB-188, AMB-223). */
function technologyOf(records: Records, record: XmlNode) {
  const code = records.number(record, 'Generateur'), percent = records.amount(record, 'R_Pint') ?? 0
  if (!positive(percent) || records.number(record, 'Valeur_Certifiee_Defaut_R_Pint') === 0) return undefined
  if (code === 0 && percent > 100) return 'CONDENSING'
  return code === 6 && percent <= 100 ? 'NON_CONDENSING' : undefined
}

/** The one generation behind all emitters and taps of the group. The pipes lead to it: the file need not say that it belongs to the building. */
function generationBehind(records: Records) {
  const linked = (side: 'Chaud' | 'ECS', emitters: string, name: string) => records.list(records.group, emitters + '_Collection', emitters).map(item => {
    const link = records.number(records.child(item, 'Distribution_Groupe_' + side), name)
    const branch = records.list(records.input, `Distribution_Intergroupe_${side}_Collection`, 'Distribution_Intergroupe_' + side).find(pipes => link !== undefined && records.number(pipes, 'Index') === link)
    return records.number(branch, 'Id_Gen')
  })
  const numbers = new Set([...linked('Chaud', 'Emetteur', 'Id_Dist_1re'), ...linked('ECS', 'Emetteur_ECS', 'Id_Dist_Primaire')]), [number] = numbers
  const found = records.list(records.input, 'Generation_Collection', 'Generation').find(item => number !== undefined && records.number(item, 'Index') === number)
  return numbers.size === 1 && generationsOf(records).every(item => item === found) ? found : undefined
}

/** The boilers, when they are all that heats the building and its water, through one sort of tank without a second source. */
export function sharedBoilerOf(records: Records): SharedBoiler | undefined {
  const generation = generationBehind(records), tanks = records.list(generation, 'Production_Stockage_ECS_Collection', 'Production_Stockage'), [tank] = tanks
  const sources = records.child(tank, 'Source_Ballon_Base_Collection')?.children ?? [], [record] = sources
  if (!generation || tanks.length !== 1 || !tank || sources.length !== 1 || !record || record.name !== 'Source_Ballon_Base_Combustion' ||
      records.any(generation, 'Generateur_Collection') || records.any(tank, 'Source_Ballon_Appoint_Collection')) return undefined
  // Id_Fou_Gen_1 4: heating and hot water. Pos_Gen 0: outside the heated volume.
  const expected: readonly [XmlNode, string, number][] = [[generation, 'Pos_Gen', 0], [tank, 'Type_prod_stockage', 0], [tank, 'Id_Fou_Sto', 3], [record, 'Combustible_Gaz', 0], [record, 'Id_Fou_Gen_1', 4]]
  const count = records.number(record, 'Rdim') ?? 0, technology = technologyOf(records, record)
  if (!technology || !Number.isInteger(count) || count < 1 || !expected.every(([node, name, value]) => records.number(node, name) === value) || !records.off(record, 'Is_Cogeneration')) return undefined
  return { generation, record, tank, technology, count }
}

/**
 * b of the space around something outside the heated volume. When the file names no unheated space, it is outdoors: the factor corrects
 * the outdoor temperature only where there is such a space (Annexe III pp. 604 and 1080).
 */
function factorOf({ records, approximated }: Reading, node: XmlNode): number | undefined {
  const link = records.number(node, 'Id_Et') ?? 0
  if (link === 0) {
    approximated.add('OUTDOOR_PLANT')
    return 1
  }
  return records.amount(records.list(records.building, 'Espace_Tampon_Collection', 'Espace_Tampon_Non_Solarise').find(item => records.number(item, 'Index') === link), 'b_et_ns')
}

const pumps = ['NO_PUMP', 'CONSTANT_SPEED', 'VARIABLE_CONSTANT_PRESSURE', 'VARIABLE_REDUCED_PRESSURE']

/** The pipes between the boilers and the circuits in the flats, as they stand in the building. 'NONE' without any, and undefined when a value is missing. */
function sharedPipesOf(reading: Reading, radiators: XmlNode, generation: XmlNode): object | 'NONE' | undefined {
  const { records, homes, sharing } = reading, found = branchOf(records, radiators, sharing?.building ?? records.building)
  // Pipes that also serve another building would need its heating too.
  if (!found || records.number(found.branch, 'Id_Gen') !== records.number(generation, 'Index') || found.elsewhere) return undefined
  const { branch, zones } = found, amount = (name: string) => records.amount(branch, name)
  const heatedLengthM = amount('Lvc_Prim'), unheatedLengthM = amount('Lhvc_Prim'), heatedU = amount('Umoyen_Vc_Prim_Ch'), unheatedU = amount('Umoyen_Hvc_Prim_Ch')
  if (records.number(branch, 'Type_Prim') === 0) return 'NONE'
  const pumpControl = pumps[records.number(branch, 'Gest_Circ_Prim_Ch') ?? -1], pumpPowerW = amount('Pcirc_Prim_Ch')
  const bufferThermalCoefficient = unheatedLengthM ? factorOf(reading, branch) : 1
  if (records.number(branch, 'Type_Prim') !== 1 || !pumpControl || [heatedLengthM, unheatedLengthM, heatedU, unheatedU, pumpPowerW, bufferThermalCoefficient].includes(undefined)) return undefined
  return { kind: 'SHARED_PIPES', homes: zones > 1 ? sharing!.homes : homes, heatedLengthM, heatedLinearUWattsPerMK: heatedU, unheatedLengthM, unheatedLinearUWattsPerMK: unheatedU,
    bufferThermalCoefficient, pumpControl, pumpPowerW: pumpControl === 'NO_PUMP' ? 0 : pumpPowerW }
}

/** The loop between the tanks and the homes. It keeps the length and the pump of the whole building, and both zones when it serves them. */
function loopOf(reading: Reading): object | 'NONE' | undefined {
  const { records, sharing, homes } = reading, loop = wholeLoopOf(reading, sharing?.building ?? records.building)
  if (loop === 'NONE' || loop === undefined) return loop
  // Equal but for rounding of the floor areas.
  const whole = Math.abs(loop.share - 1) < 1e-9, factor = whole && loop.outsideLength ? factorOf(reading, loop.record) : 1
  if (!whole || factor === undefined) return undefined
  const { heatedLength, outsideLength, linearLossWPerMK, pumpPowerW } = loop
  return { kind: 'LOOP', homes: loop.zones > 1 ? sharing!.homes : homes, heatedLength, outsideLength, linearLossWPerMK, bufferThermalCoefficient: factor, pumpPowerW }
}

interface Circuit { readonly emitter: object, readonly hydraulic: object, /** Of the pipes in the homes that run outside the heated volume. */ readonly unheatedLengthM: number, readonly generationControl: object, readonly unheatedBufferFactor: number }

/** The boilers for the whole year, with their tank, pipes and loop, or undefined after naming what is missing. The pipes in the homes are those of the Th-D study. */
export function sharedBoilerForYear(reading: Reading, names: Names, shared: SharedBoiler, radiators: XmlNode, hotWater: HotWater) {
  const { records, mapped, approximated, blockers, sharing } = reading, { generation, record, tank, technology, count } = shared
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
      generator: { ...installation.generator, count, location: 'UNHEATED', kind: technology === 'CONDENSING' ? 'NATURAL_GAS_CONDENSING_BOILER' : 'NATURAL_GAS_BOILER', technology },
      tank: { tankId: plantId + '-tank', count: tanks, volume, maximumTemperature: control.maximumTemperature, standingLossStatus, ...(standingLossCoefficient === undefined ? {} : { standingLossCoefficient }),
        chargeExchanger: { kind: 'SOURCE_CONVENTIONAL_6V', relativeHeight: control.relativeHeight }, controller: control.controller } } }
  } }
}

/** What the assumptions of the study say of it. */
export const describedBoiler = `Gas boilers, tank, shared pipes and radiators (${file})`
