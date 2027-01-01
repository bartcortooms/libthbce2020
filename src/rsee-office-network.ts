// Offices on a heat network in a study file: the substation, the radiators with their pipes and pumps, and the coil of the ventilation unit (AMB-412).
import { networksOnWater, warmedByWater } from './rsee-coils.js'
import type { OfficeNetworkHeating, OfficeWaterCircuit } from './method/simulation/office-heat-network.js'
import { circuitOf } from './rsee-energy.js'
import { branchOf } from './rsee-loop.js'
import { tanksOf, type Reading } from './rsee-equipment.js'
import { generationsBehindTaps } from './rsee-tanks.js'
import type { Records } from './rsee-records.js'
import { factorOf, sharedPipesOf } from './rsee-shared-plant.js'
import { substationValues } from './rsee-shared-boiler.js'
import type { XmlNode } from './rsee-xml.js'

export const names = { id: 'office', groupId: 'office', generationId: 'office', generatorId: 'office', buildingId: 'office', zoneId: 'office' }
/** What the readers of offices say beside the values. */
export type NoteOfPlant = (code: 'OFFICE_COOLING_CELLS' | 'OUTDOOR_PLANT') => void
/** For the readers of homes, whose notes are not those of an office. But an assumption about where equipment stands is told once it is used. */
export function readingOfPlant(records: Records) {
  const none = { add() {} }, noted = new Set<string>()
  return { reading: { records, homes: 1, mapped: none, approximated: { add: (code: string) => { noted.add(code) } }, blockers: none } as unknown as Reading, tell(note: NoteOfPlant) { if (noted.has('OUTDOOR_PLANT')) note('OUTDOOR_PLANT') } }
}

/** Which ventilation units also have outlets in other groups. */
export function servesOthers(records: Records): (system: XmlNode) => boolean {
  const elsewhere = new Set(records.list(records.zone, 'Groupe_Collection', 'Groupe').filter(group => group !== records.group)
    .flatMap(group => records.list(group, 'Bouche_Conduit_Collection', 'Bouche_Conduit').map(mouth => records.number(mouth, 'Id_Systeme_Mecanique'))))
  return system => elsewhere.has(records.number(system, 'Index'))
}

type Read = NonNullable<ReturnType<typeof circuitOf>>

/** The words of a circuit in a home, for an office. */
export function waterOf({ hydraulic }: Read): OfficeWaterCircuit {
  const { flowControl, temperatureControl, pumpControl, nominalEmitterDropK: designDropK, nominalFlowM3PerHour, groupPumpPowerW: pumpPowerW } = hydraulic
  const { residualFlowM3PerHour } = hydraulic as { residualFlowM3PerHour?: number }
  return { flowControl, temperatureControl, pumpControl, designDropK, nominalFlowM3PerHour, ...(residualFlowM3PerHour === undefined ? {} : { residualFlowM3PerHour }), pumpPowerW } as unknown as OfficeWaterCircuit
}

/** The circuits to the coils and the steam for the supplied air, one for each unit in their order (AMB-573): nothing without such a coil or when a unit also serves other groups, or undefined when the pipes or something else in one is not calculated. */
export function coilsOfUnits(reading: Reading, generation: XmlNode): Pick<OfficeNetworkHeating, 'airUnit' | 'otherAirUnits'> | undefined {
  const { records } = reading, systems = records.list(records.zone, 'Ventilation_Mecanique_Collection', 'Ventilation_Mecanique').filter(system => warmedByWater(records, system).some(name => name !== 'Is_Antigel'))
  if (systems.some(servesOthers(records))) return {}
  const [airUnit, ...otherAirUnits] = systems.map(system => coilOf(reading, generation, system)), isRead = (circuit: OfficeWaterCircuit | undefined) => circuit !== undefined
  if (!airUnit) return systems.length ? undefined : {}
  return otherAirUnits.every(isRead) ? { airUnit, ...(otherAirUnits.length ? { otherAirUnits: otherAirUnits as OfficeWaterCircuit[] } : {}) } : undefined
}
function coilOf(reading: Reading, generation: XmlNode, system: XmlNode): OfficeWaterCircuit | undefined {
  const { records } = reading, circuits = networksOnWater(records, system), [circuit] = circuits, warmed = warmedByWater(records, system)
  if (circuits.length !== 1 || !circuit || records.number(circuit, 'Type_2nd') !== 1 || (['Is_Prechaud', 'Is_ChaudHR'] as const).some(name => (records.number(circuit, name) === 1) !== warmed.includes(name)) || !records.off(circuit, 'Is_Antigel', 'Lvc', 'Lhvc') ||
      records.number(circuit, 'Id_Gen') !== records.number(generation, 'Index')) return undefined
  const read = circuitOf(reading, circuit, names)
  return read && waterOf(read)
}

/** Whether a tank only makes hot water, for the taps of this group, with one electric element of its own. It then gets no heat from the substation beside it. */
function isElectricAlone(records: Records, generation: XmlNode, tank: XmlNode): boolean {
  const sources = records.child(tank, 'Source_Ballon_Base_Collection')?.children ?? [], [element] = sources
  return sources.length === 1 && element!.name === 'Source_Ballon_Base_Effet_Joule' && records.number(element, 'Id_Fou_Gen') === 3 && records.number(tank, 'Id_Fou_Sto') === 3 &&
    !records.any(tank, 'Source_Ballon_Appoint_Collection') && generationsBehindTaps({ records }).includes(records.number(generation, 'Index'))
}

const serves = (records: Records, item: XmlNode, service: number) => records.number(item, 'Id_Fou_Gen') === service
/** Whether the only generator of a generation is a substation that heats the rooms, or also makes the hot water of a common plant. */
function isSubstation(records: Records, generation: XmlNode, record: XmlNode, tanks: readonly XmlNode[]): boolean {
  if (record.name !== 'Generateur_Reseau_Fourniture') return false
  return serves(records, record, 1) ? tanks.every(tank => !records.onCommonPlant && isElectricAlone(records, generation, tank)) : records.onCommonPlant === true && !tanks.length && serves(records, record, 4)
}

/** The only substation of a generation. Electric tanks for the taps may stand beside one for the rooms alone (AMB-412). Its tank, or hot water at the moment of use, is that of another use (Id_Fou_Gen 4). Else it heats rooms alone (1). */
function recordOf(records: Records, generation: XmlNode): { readonly record: XmlNode, readonly assemblies: number } | undefined {
  const own = records.child(generation, 'Generateur_Collection')?.children ?? [], tanks = tanksOf(records, generation), [tank] = tanks, [record] = own
  if (own.length === 1 && isSubstation(records, generation, record!, tanks)) return { record: record!, assemblies: 1 }
  const sources = records.child(tank, 'Source_Ballon_Base_Collection')?.children ?? [], [source] = sources
  return records.onCommonPlant && !own.length && tank && tanks.length === 1 && sources.length === 1 && source!.name === 'Source_Ballon_Base_Reseau_Fourniture' && serves(records, source!, 4) &&
    !records.any(tank, 'Source_Ballon_Appoint_Collection') ? { record: source!, assemblies: records.number(tank, 'nb_assembl') ?? 1 } : undefined
}

/** The substation that heats the rooms, when nothing else does. */
function substationOf(reading: Reading, generation: XmlNode): Pick<OfficeNetworkHeating, 'substation' | 'bufferFactor'> | undefined {
  const { records } = reading, found = recordOf(records, generation), place = records.number(generation, 'Pos_Gen'), count = (records.number(found?.record, 'Rdim') ?? 0) * (found?.assemblies ?? 1)
  if (!found || !records.off(found.record, 'Reseau') || !Number.isInteger(count) || count < 1 ||
      (place !== 0 && place !== 1) || records.number(generation, 'Type_Gestion_Chaud_Gen') !== 2) return undefined
  const values = substationValues(records, found.record), bufferFactor = place === 1 ? 1 : factorOf(reading, generation)
  if (!values || bufferFactor === undefined) return undefined
  const { nominalPower: nominalPowerW, ...kind } = values
  return { substation: { ...kind, count, nominalPowerW, location: place === 1 ? 'HEATED_VOLUME' : 'UNHEATED' }, ...(bufferFactor === 1 ? {} : { bufferFactor }) }
}

/** The circuit of the radiators with their pipes and the shared ones, or undefined when a value is missing. One b holds for the place of the substation or the boilers and that of the pipes. */
export function radiatorsOf(reading: Reading, emitter: XmlNode, generation: XmlNode, bufferFactor: number): Pick<OfficeNetworkHeating, 'radiators' | 'sharedPipes'> | undefined {
  const { records } = reading, node = records.child(emitter, 'Distribution_Groupe_Chaud'), read = node && records.number(node, 'Type_2nd') === 1 ? circuitOf(reading, node, names) : undefined
  const shared = sharedPipesOf(reading, emitter, generation) as object | 'NONE' | undefined
  if (!read || !shared || (read.hydraulic.network.unheatedLengthM && read.unheatedBufferFactor !== bufferFactor)) return undefined
  const { heatedLengthM, heatedLinearUWattsPerMK, unheatedLengthM, unheatedLinearUWattsPerMK } = read.hydraulic.network
  const pipes = heatedLengthM || unheatedLengthM ? { pipes: { heatedLengthM, heatedLinearUWattsPerMK, unheatedLengthM, unheatedLinearUWattsPerMK } } : {}
  const sharedPipes = shared === 'NONE' ? {} : { sharedPipes: Object.fromEntries(Object.entries(shared).filter(([key]) => key !== 'kind' && key !== 'homes')) }
  return { radiators: { ...waterOf(read), ...pipes }, ...sharedPipes } as unknown as Pick<OfficeNetworkHeating, 'radiators' | 'sharedPipes'>
}

/** What heats these radiators and the generation that it is, or undefined when something in it is not calculated. */
export function networkOf(records: Records, generations: readonly XmlNode[], emitters: readonly XmlNode[], restart: OfficeNetworkHeating['restart'], note: NoteOfPlant): { readonly heating: OfficeNetworkHeating, readonly generation: XmlNode } | undefined {
  const { reading, tell } = readingOfPlant(records), [emitter] = emitters
  const branch = emitter && branchOf(records, emitter, records.building)?.branch, generation = branch && generations.find(item => records.number(item, 'Index') === records.number(branch, 'Id_Gen'))
  if (emitters.length !== 1 || !emitter || !generation) return undefined
  const substation = substationOf(reading, generation), radiators = substation && radiatorsOf(reading, emitter, generation, substation.bufferFactor ?? 1), coils = coilsOfUnits(reading, generation)
  if (!substation || !radiators || !coils) return undefined
  tell(note)
  return { generation, heating: { kind: 'HEAT_NETWORK', restart, ...substation, ...radiators, ...coils } }
}
