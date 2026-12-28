// The machine of a study file that heats the tank of each home and the air of the rooms, and can cool them, for Th-C (AMB-291, AMB-300, AMB-306).
//
// It is the source of the tank, of type 5 (Tableaux 148 and 149, pp. 760 and 761). The file writes its heating under the names of « Air_Extrait_Air_Recycle ».
// The source of the air says that it is outdoor air. One that never cools is read with its rooms by rsee-air-heating.ts, one that can cool by rsee-one-machine.ts.
import { generationsOf, tankControlOf, tanksOf, type limitsOf, type HotWater, type Reading } from './rsee-equipment.js'
import { sharedPump } from './rsee-heat-pump.js'
import type { Records } from './rsee-records.js'
import type { XmlNode } from './rsee-xml.js'
import type { ThermodynamicWaterHeaterSystem } from './method/simulation/thermodynamic-water-heater-tank-hour.js'

/** What the file calls the two sorts of machine, and the field with their type. */
const sorts = { HEATS: { name: sharedPump, type: 'Sys_Thermo_ds' }, HEATS_AND_COOLS: { name: 'Source_Ballon_Base_Thermodynamique_Elec_TripleService', type: 'Sys_Thermo_ts' } } as const
type Sort = keyof typeof sorts
const sourcesOf = (records: Records, tank: XmlNode | undefined) => records.child(tank, 'Source_Ballon_Base_Collection')?.children ?? []

/** Whether a machine that can cool too heats a tank of the building. */
export const heatsRoomsAndWater = (records: Records): boolean =>
  generationsOf(records).some(item => tanksOf(records, item).some(tank => sourcesOf(records, tank).some(({ name }) => name === sorts.HEATS_AND_COOLS.name)))

/** The tank of a generation and its machine, when that serves the rooms too, takes outdoor air without ducts and has nothing beside it. */
export function tankAndMachineOf(records: Records, generation: XmlNode, sort: Sort) {
  const [tank, ...more] = tanksOf(records, generation), sources = sourcesOf(records, tank), [machine] = sources, { name, type } = sorts[sort]
  if (!tank || more.length || sources.length !== 1 || machine!.name !== name || records.number(machine, type) !== 5 || records.number(machine, 'Rdim') !== 1) return undefined
  const link = records.number(machine, 'Id_Source_Amont'), air = records.list(generation, 'Source_Amont_Collection', 'Source_Amont').find(item => link !== undefined && records.number(item, 'Index') === link)
  const outdoor = records.number(air, 'Id_Fl_Amont') === 2 && records.number(air, 'Source_Amont_Air') === 1 && records.off(air, 'Pvent_Gaine')
  return outdoor && !records.any(generation, 'Generateur_Collection') ? { tank, machine: machine! } : undefined
}

/** The water heater of each home, whose machine is that of the rooms, `generatorId`. `performance` and `limits` are those for hot water. */
export function waterOfBoth(reading: Reading, tank: XmlNode, id: string, { system }: HotWater, generatorId: string, performance: object | undefined, limits: ReturnType<typeof limitsOf>) {
  const { mapped, approximated, blockers } = reading, control = tankControlOf(reading, tank, id)
  if (!performance || !limits || system.others || system.tanksPerHome !== undefined) return void blockers.add('WATER_HEATER_VALUES')
  if (!control) return undefined
  mapped.add('ROOM_AND_WATER_MACHINE')
  approximated.add('CONDENSER')
  const { element, maximumTemperature, relativeHeight, controller } = control, backup = element ?? 'NONE'
  return { ...system, backup,
    tank: { ...system.tank, backup, maximumTemperature, condenser: { relativeHeight }, controller,
      ...(element ? { kind: 'THERMODYNAMIC_WATER_HEATER_TANK_WITH_INTEGRATED_JOULE', productionType: 1 } : {}) },
    // For hot water the machine runs at full power, so its way of running at part load is not used (p. 818). Its power at rest is that of the heating (p. 808).
    generator: { ...system.generator, upstreamSource: 'EXTERIOR_AIR', idleRatio: { status: 'THAT_OF_THE_ROOM_MACHINE', generatorId }, compressorControl: 'ON_OFF',
      ecs: { kind: 'AIR_OUTDOOR_WATER_ECS', service: 'ECS', limits, performance } } } as unknown as ThermodynamicWaterHeaterSystem
}
