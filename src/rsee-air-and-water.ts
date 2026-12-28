// One machine of a study file that heats the air of the rooms and the water of a tank in each home, for Th-C (AMB-291).
//
// It is the source of the tank (Tableau 148, line 5). The file writes its heating under the names of « Air_Extrait_Air_Recycle ». The source of the air says that it is outdoor air.
import { limitsOf, tankControlOf, tanksOf, type HotWater, type Reading } from './rsee-equipment.js'
import { sharedPump, waterPerformance } from './rsee-heat-pump.js'
import type { Records } from './rsee-records.js'
import type { XmlNode } from './rsee-xml.js'
import type { ThermodynamicWaterHeaterSystem } from './method/simulation/thermodynamic-water-heater-tank-hour.js'

/** The tank of a generation and its machine, when that also heats the air of the rooms, takes outdoor air without ducts and has nothing beside it. */
export function bothIn(records: Records, generation: XmlNode) {
  const [tank, ...more] = tanksOf(records, generation), sources = records.child(tank, 'Source_Ballon_Base_Collection')?.children ?? [], [machine] = sources
  const is = (name: string, value: number) => records.number(machine, name) === value
  if (!tank || more.length || sources.length !== 1 || machine!.name !== sharedPump || !is('Sys_Thermo_ds', 5) || !is('Rdim', 1)) return undefined
  const air = records.list(generation, 'Source_Amont_Collection', 'Source_Amont').find(item => is('Id_Source_Amont', records.number(item, 'Index') ?? Number.NaN))
  const outdoor = records.number(air, 'Id_Fl_Amont') === 2 && records.number(air, 'Source_Amont_Air') === 1 && records.off(air, 'Pvent_Gaine')
  return outdoor && !records.any(generation, 'Generateur_Collection') && records.number(generation, 'Pos_Gen') === 1 ? { tank, machine: machine! } : undefined
}

/** The water heater of each home, whose machine is the one that `heating` describes. */
export function waterOfBoth(reading: Reading, { tank, machine }: NonNullable<ReturnType<typeof bothIn>>, id: string, { system }: HotWater, heating: { readonly generatorId: string, readonly idleRatio: object }) {
  const { records, mapped, approximated, blockers } = reading, control = tankControlOf(reading, tank, id)
  const performance = waterPerformance(records, machine), limits = limitsOf(records, machine, '_Ecs')
  if (!performance || !limits || system.others || system.tanksPerHome !== undefined) return void blockers.add('WATER_HEATER_VALUES')
  if (!control) return undefined
  mapped.add('AIR_AND_WATER')
  approximated.add('CONDENSER')
  const { element, maximumTemperature, relativeHeight, controller } = control, backup = element ?? 'NONE'
  return { ...system, backup,
    tank: { ...system.tank, backup, maximumTemperature, condenser: { relativeHeight }, controller,
      ...(element ? { kind: 'THERMODYNAMIC_WATER_HEATER_TANK_WITH_INTEGRATED_JOULE', productionType: 1 } : {}) },
    // For hot water the machine runs at full power, so its way of running at part load is not used (p. 818).
    generator: { ...system.generator, alsoHeats: heating.generatorId, upstreamSource: 'EXTERIOR_AIR', idleRatio: heating.idleRatio, compressorControl: 'ON_OFF',
      ecs: { kind: 'AIR_OUTDOOR_WATER_ECS', service: 'ECS', limits, performance } } } as unknown as ThermodynamicWaterHeaterSystem
}
