// An air-to-air machine of a study file that only heats, for Th-C (AMB-278). Its indoor units serve some rooms and electric heaters the others.
//
// The machine has the performance table, limits and part load of a reversible one (Annexe III §8.23.3.3.2). The file names its fields without the end `_Ch`.
import { tankAndMachineOf, waterOfBoth } from './rsee-air-and-water.js'
import { equalUnits, modeOf, modes } from './rsee-air-units.js'
import { startOf, waterHeatersOf, waterWords } from './rsee-heaters.js'
import { electricBeside, electricKindsOf, type ElectricKind } from './rsee-mixed-emitters.js'
import type { Records } from './rsee-records.js'
import { alike, raisedBy } from './rsee-row.js'
import {
  auxiliariesOf, emissionOf, file, fitsEmitters, generationOf, generationsOf, limitsOf, pipesOf, programmeOf, tanksOf,
  type HotWater, type Installed, type Names, type Reading
} from './rsee-equipment.js'
import { waterPerformance } from './rsee-heat-pump.js'
import { nameOfSort } from './rsee-tanks.js'
import type { XmlNode } from './rsee-xml.js'
import { meanHome } from './method/authoring/mean-home.js'
import type { AirToAirHeatPumpComponent } from './method/composition/installation-graph.js'

const machineName = 'Generateur_Thermodynamique_Elec_NonReversible'

/** The one machine of a generation, when it only heats, takes its heat from outdoor air without ducts and blows on the air of the rooms (Tableau 145). */
export function heaterIn(records: Records, generation: XmlNode | undefined) {
  const machines = generation && records.child(generation, 'Generateur_Collection')?.children, [machine] = machines ?? []
  const is = (name: string, value: number) => records.number(machine, name) === value
  if (machines?.length !== 1 || machine!.name !== machineName || !is('Id_FouGen_Mod', 1) || !is('Sys_Thermo_Ch', 2)) return undefined
  const air = records.list(generation!, 'Source_Amont_Collection', 'Source_Amont').find(item => is('Id_Source_Amont', records.number(item, 'Index') ?? Number.NaN))
  const outdoor = records.number(air, 'Id_Fl_Amont') === 2 && records.number(air, 'Source_Amont_Air') === 1 && records.off(air, 'Pvent_Gaine')
  return outdoor && !tanksOf(records, generation!).length ? machine : undefined
}
const bothIn = (records: Records, generation: XmlNode) => records.number(generation, 'Pos_Gen') === 1 ? tankAndMachineOf(records, generation, 'HEATS') : undefined
/** Whether a machine of the building heats the air of the rooms and never cools it. It may heat water too. */
export const onlyHeatsAir = (records: Records) => generationsOf(records).some(item => heaterIn(records, item) ?? bothIn(records, item))

const fans = ['P_VCV_gv', 'P_VCV_mv', 'P_VCV_pv', 'P_VCV_spv']
/** What an indoor unit declares: hot air (typology 1) in the rooms that it heats alone, by a fan whose power is in that of the machine (§8.26.1). */
export function heatingUnitOf(records: Records, unit: XmlNode | undefined) {
  const read = unit && emissionOf(records, unit, undefined, 1, 1), spatialClass = read?.emission.spatialClass
  const presenceDetection = (['NONE', 'ROOM_BY_ROOM'] as const)[records.number(unit, 'detection_presence') ?? 0]
  if (!read || (spatialClass !== 'B2' && spatialClass !== 'C') || !presenceDetection || !records.off(unit, ...fans) || !records.off(pipesOf(records, unit!), 'Type_2nd')) return undefined
  return { ...read.emission, spatialClass, presenceDetection }
}

/** The heaters of several kinds as one declaration. Each kind has its part of the floor that all of them heat. */
export function kindsAsOne(kinds: readonly { readonly kind: ElectricKind, readonly part: number }[]) {
  const [main, ...others] = kinds, total = kinds.reduce((sum, { part }) => sum + part, 0)
  return { ...main!.kind, ...(others.length ? { otherHeaters: others.map(({ kind, part }) => ({ servedAreaRatio: part / total, ...kind })) } : {}) }
}

/** The units of `generation`, and the electric heaters of all other rooms. */
export function unitsAndHeaters({ records, approximated, blockers }: Reading, behind: (emitter: XmlNode) => boolean) {
  const emitters = records.list(records.group, 'Emetteur_Collection', 'Emetteur'), units = emitters.filter(behind), heaters = emitters.filter(item => !units.includes(item))
  const part = (item: XmlNode) => records.number(item, 'Rat_s_ch'), raised = raisedBy(emitters.map(part)), unit = heatingUnitOf(records, units[0]), kinds = electricKindsOf(records, heaters)
  if (!unit || !kinds || raised === undefined || !alike(units, 'Id_Dist_1re')) return void blockers.add('HEATING_EMITTERS')
  if (raised > 1) approximated.add('ROOMS_WITHOUT_EMITTER')
  return { units, heaters, unit, kinds, share: heaters.length ? raised * units.reduce((sum, item) => sum + part(item)!, 0) : 1 }
}
export type UnitsAndHeaters = NonNullable<ReturnType<typeof unitsAndHeaters>>

/** The emission of a home: units that serve every room, or units and the heaters of the rooms without one. `power` is that of the heaters of one home, W. */
export function emitterOf({ unit, kinds, share }: UnitsAndHeaters, power: number, { id, groupId }: Names, areaM2: number) {
  const servedAreasM2 = equalUnits(areaM2 * share)
  if (!kinds.length) return { kind: 'SINGLE_NON_DUCTED_AIR', ...unit, servedAreaRatio: 1, servedEnergyRatio: 1, complementaryEmitters: 'NONE', localFans: 'NONE', backLoss: 'NONE', servedAreasM2 }
  return { kind: 'NON_DUCTED_AIR_UNITS_AND_BATHROOM_HEATERS', groupId, unit, servedAreasM2, bathroomsM2: areaM2 - servedAreasM2.reduce((sum, area) => sum + area, 0),
    heaters: { bathrooms: { ...kindsAsOne(kinds), source: file, generator: { kind: 'DIRECT_JOULE', service: 'HEATING', groupId,
      generatorId: id + '-room-heater', generationId: id + '-room-heater-generation', nominalPower: power } } } }
}

/** The machine as one of each home. Tableau 154 holds below 100 kW. */
function generatorOf(reading: Reading, machine: XmlNode, { groupId, generationId, generatorId }: Names, mode: typeof modes.heatingOnly | typeof modes.heatingBesideWater) {
  const { records, approximated, blockers } = reading, read = modeOf(records, machine, mode), idleRatio = auxiliariesOf(reading, machine, mode.end)
  // A share of 0 would be a machine without any standby. The text gives that only for water heaters.
  if (!read || !idleRatio || idleRatio.ratio === 0 || read.power >= 1e5) return void blockers.add('HEAT_PUMP_VALUES')
  if (!fitsEmitters(reading, machine, mode.end, [3, 4])) return undefined
  if (read.block.compressor.emitterTypology === 3) approximated.add('AIR_UNIT_CLASS')
  return { kind: 'AIR_OUTDOOR_RECYCLED_AIR_HEATING', groupId, generationId, generatorId, service: 'HEATING', category: 'NON_REVERSIBLE_HEATING', technology: 'OUTDOOR_AIR_TO_RECYCLED_AIR',
    indoorUnits: 'NON_DUCTED', outdoorUnit: 'NON_DUCTED', identicalMachines: 1, idleRatio, performance: { ...read.performance, nominalHeatingPowerAt7W: read.power }, ...read.block }
}

/** The generations of the units, all alike, with one machine for each home. `both` is there when the machine heats the water of its tank too. */
function machineOfHomes({ records, homes }: Reading, own: readonly XmlNode[]) {
  const shared = own.filter(item => bothIn(records, item)), both = shared[0] && bothIn(records, shared[0])
  if (both) return shared.length === 1 && records.number(both.tank, 'nb_assembl') === homes ? { generations: shared, machine: both.machine, both } : undefined
  const generations = own.filter(item => heaterIn(records, item)), machines = generations.map(item => heaterIn(records, item)!)
  return alike(generations) && machines.reduce((sum, item) => sum + (records.number(item, 'Rdim') ?? Number.NaN), 0) === homes ? { generations, machine: machines[0]!, both: undefined } : undefined
}

/** The machine, the heaters and the water heater of each home, or undefined after naming what is in the way. */
export function airHeatingOf(reading: Reading, names: Names, hotWater: HotWater): Installed | undefined {
  const { records, mapped, approximated, blockers } = reading, own = generationsOf(records), found = machineOfHomes(reading, own)
  if (!found) return void blockers.add('HEATING_SYSTEM')
  const { generations, machine, both } = found, emitters = unitsAndHeaters(reading, item => generations.includes(generationOf(records, item, own)!))
  if (!emitters) return undefined
  const electric = electricBeside(reading, emitters.heaters, generations[0]), water = own.filter(item => tanksOf(records, item).length > 0)
  if (!electric || !water.length || own.some(item => ![...generations, ...water, ...electric.generations].includes(item))) return void blockers.add('HEATING_SYSTEM')
  const generator = generatorOf(reading, machine, names, both ? modes.heatingBesideWater : modes.heatingOnly), programme = programmeOf(reading, generations[0]!)
  const waterHeaters = !both ? waterHeatersOf(reading, water, names, hotWater) : generator && waterOfBoth(reading, both.tank, nameOfSort(names.id, 0), hotWater, generator.generatorId, waterPerformance(records, machine), limitsOf(records, machine, '_Ecs'))
  if (!generator || !waterHeaters || !programme) return undefined
  if (!both) mapped.add('AIR_HEATING')
  approximated.add('AIR_UNIT_ROOMS')
  if (emitters.unit.presenceDetection !== 'NONE') mapped.add('PRESENCE_DETECTION')
  const carry = { generatorId: names.generatorId, generationId: names.generationId, remainingEnergy: 0 }
  return { programme, equipment: { heating: 'HEAT_PUMP', domesticHotWater: 'HEAT_PUMP_STORAGE' }, services: { HEATING: 'air-units', DOMESTIC_HOT_WATER: 'hot-water' },
    described: [both ? 'Air-to-air machine for heating and hot water and its indoor units' : 'Air-to-air machine for heating and its indoor units', waterWords(waterHeaters)],
    start: study => {
      const { start, state } = startOf(waterHeaters, study), emitter = emitterOf(emitters, electric.power, names, meanHome(study.building).zones[0]!.groups[0]!.area)
      const units = { id: 'air-units', kind: 'AIR_TO_AIR_HEAT_PUMP', generator, emitter, distribution: 'FICTITIOUS_LOSSLESS_ID_TYPE_0', start: { thc: { carry, undersizedHours: 0 } } } as unknown as AirToAirHeatPumpComponent
      return { components: [units, { id: 'hot-water', kind: 'THERMODYNAMIC_WATER_HEATER', system: waterHeaters, start }], state }
    } }
}
