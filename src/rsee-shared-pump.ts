// Heat pumps of a study file that heat the radiators of a whole building and a tank for its hot water: alone, with electric backups,
// or with gas boilers behind them (Annexe III §§8.17, 8.23 and 9.14, AMB-226 to AMB-228).
import { boilerValues } from './rsee-boiler.js'
import { backupControlOf, file, heaterName, positive, tankControlOf, tanksOf, type HotWater, type Names, type Reading } from './rsee-equipment.js'
import { machineOf, onOutdoorAir, wallsOf } from './rsee-heat-pump.js'
import type { Records } from './rsee-records.js'
import { gasCondensing } from './rsee-shared-boiler.js'
import { emittersBySort, factorOf, generationBehind, loopOf, sharedPipesOf, sharingBy, hasPipes } from './rsee-shared-plant.js'
import type { Sharing } from './rsee-summer.js'
import { tankValues } from './rsee-tanks.js'
import type { XmlNode } from './rsee-xml.js'

/** One generation with its equal heat pumps, its equal tanks and the second heater, if there is one. */
export interface SharedPump {
  readonly generation: XmlNode, readonly machine: XmlNode, readonly tank: XmlNode, readonly count: number, readonly tanks: number, readonly outside: boolean
  /** Gas boilers for the tank and the rooms. */ readonly boiler?: XmlNode
  /** Electric heaters for the rooms alone, after the heat pumps. */ readonly heater?: XmlNode
}

const childrenOf = (records: Records, node: XmlNode | undefined, name: string) => records.child(node, name)?.children ?? []
const numberOf = (records: Records, node: XmlNode | undefined, name: string) => {
  const count = records.number(node, name) ?? 0
  return Number.isInteger(count) && count >= 1 ? count : 0
}

/** The second heater of the tank, inside it or in a tank of its own: 'NONE' without one, 'ELEMENT' for an electric one, or the record of the gas boilers. Undefined for any other. */
export function secondOf(records: Records, tank: XmlNode): 'NONE' | 'ELEMENT' | XmlNode | undefined {
  const type = records.number(tank, 'Type_prod_stockage'), found = childrenOf(records, tank, 'Source_Ballon_Appoint_Collection'), [second] = found
  if (type === 0 && !second) return 'NONE'
  // Type 2 has a tank of its own for the second heater (AMB-283), and type 3 has it behind the tank (Annexe III Tableau 291).
  if ((type !== 1 && type !== 2) || !second || found.length !== 1) return undefined
  if (second.name === 'Source_Ballon_Appoint_Effet_Joule') return type === 1 && records.number(second, 'Id_Fou_Gen') === 3 ? 'ELEMENT' : undefined
  return second.name === 'Source_Ballon_Appoint_Combustion' && gasCondensing(records, second) ? second : undefined
}

/** One sort of electric heater for the rooms, beside the tank. */
function heaterOf(records: Records, generation: XmlNode): 'NONE' | XmlNode | undefined {
  const found = childrenOf(records, generation, 'Generateur_Collection'), [heater] = found
  if (!heater) return 'NONE'
  return found.length === 1 && heater.name === heaterName && numberOf(records, heater, 'Rdim') && records.number(heater, 'Id_Fou_Gen') === 1 && positive(records.number(heater, 'Pmax')) ? heater : undefined
}

/** The heat pump on outdoor air and the one sort of tank that it warms, when nothing else in the generation does. */
export function machineAndTank(records: Records, generation: XmlNode) {
  const found = tanksOf(records, generation), [tank] = found, sources = childrenOf(records, tank, 'Source_Ballon_Base_Collection'), [machine] = sources
  if (found.length !== 1 || !tank || sources.length !== 1 || !machine || !onOutdoorAir(records, generation, machine)) return undefined
  // Hot water first, and the tank for hot water alone.
  return records.number(generation, 'Type_Priorite') === 2 && records.number(tank, 'Id_Fou_Sto') === 3 ? { tank, machine } : undefined
}

/**
 * The heat pumps, when they and what stands behind them are all that heats the building and its water. A machine with a tank for each home is not
 * one of these (AMB-199). `homes` are those of the zone, and `sharing` is what it has together with the other one.
 */
export function sharedPumpOf(records: Records, homes: number, sharing: Sharing | undefined): SharedPump | undefined {
  const generation = generationBehind(records, emittersBySort(records).electric), main = generation && machineAndTank(records, generation)
  if (!generation || !main) return undefined
  const { machine, tank } = main, second = secondOf(records, tank), heater = heaterOf(records, generation), tanks = numberOf(records, tank, 'nb_assembl'), machines = numberOf(records, machine, 'Rdim')
  const position = records.number(generation, 'Pos_Gen'), boiler = typeof second === 'object' ? second : undefined, outside = position === 0
  if (!second || !heater || !tanks || !machines || (!outside && position !== 1)) return undefined
  // Beside a boiler the calculation has no electric heater for the rooms.
  if (boiler) return heater === 'NONE' ? { generation, machine, tank, count: machines * tanks, tanks, outside, boiler } : undefined
  if (!outside && machines === 1 && tanks === homes && !sharingBy(generation, sharing)?.more) return undefined
  // Each of the equal assemblies has its own machines (Eq. 1960).
  return { generation, machine, tank, count: machines * tanks, tanks, outside, ...(heater === 'NONE' ? {} : { heater }) }
}

/** Both heaters of the rooms in their order. For equal numbers the heat pump, as the main heater of the tank, comes first (AMB-228). */
export function orderOf({ records, approximated }: Reading, machine: XmlNode, boiler: XmlNode) {
  const heatPump = records.number(machine, 'Idpriorite_Ch'), backup = records.number(boiler, 'Idpriorite_Ch')
  if (!positive(heatPump) || !positive(backup) || backup < heatPump) return undefined
  if (backup > heatPump) return { heatPump, backup }
  approximated.add('HEATER_ORDER')
  return { heatPump, backup: heatPump + 1 }
}

interface PlantIds { readonly groupId: string, readonly generationId: string, readonly plantId: string }

/** The walls and the limit of the second tank, or undefined when a value is missing. */
export function secondTankOf(records: Records, tank: XmlNode) {
  const walls = tankValues({ records }, tank, { second: true }), maximum = records.number(tank, 'Theta_Max_appoint')
  return walls && positive(maximum) ? { ...walls, maximumTemperature: maximum + 273.15 } : undefined
}

/** The gas boilers, as the second heater of the rooms and of the tank. */
function boilersOf(reading: Reading, { generation, machine, tank, tanks, outside, boiler: record }: SharedPump, { plantId, ...owner }: PlantIds) {
  const { records, blockers, mapped, approximated } = reading, values = boilerValues(records, { generation, record: record! }), heatingPriority = orderOf(reading, machine, record!)
  if (!heatingPriority) return void blockers.add('HEATING_SYSTEM')
  if (!values) return void blockers.add('SHARED_BOILER_VALUES')
  const count = tanks * numberOf(records, record, 'Rdim'), control = backupControlOf(reading, tank), apart = records.number(tank, 'Type_prod_stockage') === 2, second = apart ? secondTankOf(records, tank) : undefined
  if (!control || (apart && !second)) return void blockers.add('TANK_CONTROL')
  mapped.add('BOILER_BEHIND_PUMP', count)
  approximated.add('SHARED_BOILER_READING')
  const generatorId = plantId + '-boiler', { relativeHeight, heatedFraction, ...thermostat } = control, chargeExchanger = { kind: 'SOURCE_CONVENTIONAL_6V', relativeHeight }
  return {
    boilerBackup: { heatingPriority, generator: { kind: 'NATURAL_GAS_CONDENSING_BOILER', technology: 'CONDENSING', fuel: 'NATURAL_GAS', service: 'HEATING_AND_ECS', count, location: outside ? 'UNHEATED' : 'HEATED_VOLUME',
      ...owner, generatorId, productId: generatorId + '-product', source: file, basis: 'ACTUAL_DECLARATION', ...values.generator } },
    backup: second ? { kind: 'SECOND_TANK_WITH_BOILER', generatorId, ...second, chargeExchanger, ...thermostat } : { kind: 'TANK_BACKUP_BY_BOILER', generatorId, chargeExchanger, heatedFraction, ...thermostat }
  }
}

/** The electric heaters for the rooms, after the heat pumps. They are one with the sum of the powers. */
function heatersOf({ records, blockers, mapped }: Reading, { machine, heater }: SharedPump, { plantId, ...owner }: PlantIds) {
  if (!heater) return {}
  const heatPump = records.number(machine, 'Idpriorite_Ch'), backup = records.number(heater, 'Idpriorite_Ch')
  if (!positive(heatPump) || !positive(backup) || backup <= heatPump) return void blockers.add('HEATING_SYSTEM')
  mapped.add('HEATING_BACKUP')
  return { heatingBackup: { kind: 'DIRECT_JOULE_HEATING_BACKUP', generatorId: plantId + '-heating-backup', ...owner, service: 'HEATING', nominalPowerW: 1000 * records.number(heater, 'Rdim')! * records.number(heater, 'Pmax')!,
    identicalGenerators: 1, generationManagement: 'CASCADE', heatingPriority: { heatPump, backup }, source: file, basis: 'ACTUAL_DECLARATION' } }
}

/** What the calculation of a tank does not know: a pump or a plate exchanger between the machines and the tank, or a return of the loop of its own. */
const plainTank = (records: Records, tank: XmlNode) => records.off(tank, 'Type_accumulateur_ECS', 'Is_Retour_Boucle_Separe', 'qv_prim_ECS', 'Pw_circ_prim_ECS', 'Pw_circ_prim_RB')

function kindOfTank(element: object | undefined, boiler: { readonly kind: string } | undefined) {
  if (boiler?.kind === 'SECOND_TANK_WITH_BOILER') return { kind: 'INDIRECT_SHARED_HP_ECS_TANK_WITH_SECOND_TANK', productionType: 2, backup: boiler }
  if (boiler) return { kind: 'INDIRECT_SHARED_HP_ECS_TANK_WITH_BOILER_BACKUP', productionType: 1, backup: boiler }
  return element ? { kind: 'INDIRECT_SHARED_HP_ECS_TANK_WITH_INTEGRATED_JOULE', productionType: 1, backup: element } : { kind: 'BASE_ONLY_INDIRECT_SHARED_HP_ECS_TANK', productionType: 0, backup: 'NONE' }
}

/** What the plant has beside its heaters: the space around it, its pipes and its loop. */
function aroundOf(reading: Reading, { generation, tank, outside }: SharedPump, radiators: XmlNode) {
  const pipes = sharedPipesOf(reading, radiators, generation), primaryNetwork = loopOf(reading), factor = outside ? factorOf(reading, generation) : 1
  if (pipes === undefined || primaryNetwork === undefined || factor === undefined || !plainTank(reading.records, tank)) return void reading.blockers.add('SHARED_BOILER_VALUES')
  return { pipes, primaryNetwork, position: outside ? { kind: 'OUTSIDE_HEATED_VOLUME', bufferThermalCoefficient: factor } : { kind: 'HEATED_VOLUME' } }
}

/** The plant with its tanks, pipes and loop as `system` of a heat pump, or undefined after naming what is missing. The pipes in the homes are those of the Th-D study. */
export function sharedPumpForYear(reading: Reading, names: Names, shared: SharedPump, radiators: XmlNode, hotWater: HotWater) {
  const { records, mapped, approximated } = reading, { generation, machine, tank, tanks, count } = shared, sharing = sharingBy(generation, reading.sharing)
  const plantId = sharing?.generationId ?? names.id + '-generation', owner = { groupId: names.groupId, generationId: plantId }, ids = { ...owner, plantId }, generatorId = plantId + '-heat-pump'
  const heatPump = machineOf(reading, machine, { ...owner, generatorId }, count), control = tankControlOf(reading, tank, plantId, shared.boiler !== undefined)
  const around = aroundOf(reading, shared, radiators)
  if (!around) return undefined
  const boilers = shared.boiler ? boilersOf(reading, shared, ids) : { boilerBackup: undefined, backup: undefined }, heaters = heatersOf(reading, shared, ids), { secondary, emitter } = hotWater.system
  // Without its hot water, Th-D has said why.
  if (!heatPump || !control || !boilers || !heaters || !secondary || !emitter) return undefined
  const { pipes, primaryNetwork, position } = around
  mapped.add('SHARED_HEAT_PUMP', count)
  if (hasPipes(pipes)) mapped.add('SHARED_HEATING_PIPES')
  approximated.add('CHARGE_EXCHANGER')
  const homes = sharing?.homes ?? reading.homes, assemblyId = plantId + '-tank-assembly', { boilerBackup, backup } = boilers
  const storage = {
    ...kindOfTank(control.element, backup), storageService: 'ECS_ONLY', position,
    connection: 'LOWER_INDIRECT_CHARGE_EXCHANGER', maximumTemperature: control.maximumTemperature, ...wallsOf(records.number(tank, 'Type_prod_stockage') === 2 ? tankValues({ records }, tank)! : hotWater.system.tank),
    chargeExchanger: { kind: 'SOURCE_CONVENTIONAL_6V', relativeHeight: control.relativeHeight }, controller: control.controller, assemblyId, tankId: plantId + '-tank', ...owner, generatorId
  }
  return { generationId: plantId, pipes, system: {
    kind: 'SINGLE_GROUP_SHARED_HP_WITH_INDIRECT_ECS_STORAGE', ...(homes > 1 ? { homes } : {}), ...(tanks > 1 ? { tanks } : {}), emitter: { ...emitter, generationId: plantId },
    secondary: { ...secondary, storageAssemblyId: assemblyId, outsidePipe: 'NONE', primaryNetwork }, storage, heatPump, ...heaters, ...(boilerBackup ? { boilerBackup } : {})
  } }
}

/** What the assumptions of the study say of it. */
export const describedPump = `Heat pumps with what stands behind them, tank, shared pipes and radiators (${file})`
