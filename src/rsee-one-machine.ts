// One outdoor unit of a study file that heats the air of the rooms and the tank of each home, and can cool the rooms: a « triple service » of
// type 5 (Annexe III Tableau 149, p. 761), for Th-C (AMB-306). It stands in the file as the heater of the tank.
//
// Its indoor units may share rooms with electric heaters. The file then gives each emitter a part of the floor and a part of the heat there (AMB-303).
import { ClimateZone } from './method/core/climate/types.js'
import { meanHome } from './method/authoring/mean-home.js'
import {
  auxiliariesOf, compressorIn, emissionOf, file, fitsEmitters, generationOf, generationsOf, limitsOf, positive, programmeOf, tables, tankControlOf, tanksOf,
  type HotWater, type Installed, type Mode, type Names, type Reading, type SummerStudy
} from './rsee-equipment.js'
import { coolingProgrammeOf, coolingSide, equalUnits, unitOf } from './rsee-air-units.js'
import { fansOf } from './rsee-air-emitters.js'
import { convection, powerOf, startOf, waterWords } from './rsee-heaters.js'
import type { Records } from './rsee-records.js'
import type { XmlNode } from './rsee-xml.js'
import type { WrittenShare } from './method/core/thermal-model/air-units-by-share.js'
import type { ThermodynamicWaterHeaterSystem } from './method/simulation/thermodynamic-water-heater-tank-hour.js'

const machineName = 'Source_Ballon_Base_Thermodynamique_Elec_TripleService'
const sourcesOf = (records: Records, tank: XmlNode | undefined) => records.child(tank, 'Source_Ballon_Base_Collection')?.children ?? []
const generationsWith = (records: Records) => generationsOf(records).filter(item => tanksOf(records, item).some(tank => sourcesOf(records, tank).some(({ name }) => name === machineName)))

/** Whether such a machine heats a tank of the building. */
export const heatsRoomsAndWater = (records: Records): boolean => generationsWith(records).length > 0

/** The measured pivot of one use, the only cell that is read: the places in the tables of Figures 118, 133 and 126. */
const pivots = {
  _Ch: { row: 3, column: 3, chosen: ['Theta_Aval_Air_Extrait_Air_Recycle_Ch', 'Theta_Amont_Air_Extrait_Air_Recycle_Ch'] },
  _Fr: { row: 1, column: 3, chosen: ['Theta_Aval_Air_Exterieur_Air_Recycle_Fr', 'Theta_Amont_Air_Exterieur_Air_Recycle_Fr'] },
  _Ecs: { row: 4, column: 2, chosen: ['Theta_Aval_Air_Eau_Ecs', 'Theta_Amont_Air_Eau_Ecs'] }
} as const
type Use = keyof typeof pivots
function pivotOf(records: Records, machine: XmlNode, use: Use) {
  const { row, column, chosen } = pivots[use]
  return records.number(machine, 'Statut_Donnee' + use) === 1 && chosen.every(name => records.number(machine, name) === 1) ? tables(records, machine, use as Mode)(row, column) : undefined
}

/** One use for the rooms, without limits of temperature: those of such a machine have not been met in a file. */
function forRooms(records: Records, machine: XmlNode, use: '_Ch' | '_Fr') {
  const found = pivotOf(records, machine, use), compressor = compressorIn(records, machine, use, 'Statut_Fonct_Part' + use)
  if (!found || !compressor || !records.off(machine, 'Lim_Theta' + use)) return undefined
  const { cop, watts, status } = found, cells = { absorbedPowerW: [[watts]], performanceStatus: [[status]] }, block = { compressor, limits: { selector: 'NONE' } }
  return { power: cop * watts, block, performance: use === '_Ch' ? { kind: 'MEASURED_CELLS', outdoorAirTemperaturesC: [7], indoorAirTemperaturesC: [20], cop: [[cop]], ...cells }
    : { kind: 'MEASURED_CELLS', outdoorAirTemperaturesC: [35], indoorAirTemperaturesC: [27], eer: [[cop]], ...cells } }
}

/** The generation with its tank and nothing else, one machine and one tank for each home, on outdoor air. */
function machineOf({ records, homes }: Reading) {
  const [generation, ...more] = generationsWith(records), [tank, ...tanks] = tanksOf(records, generation), sources = sourcesOf(records, tank), [machine] = sources
  const link = records.number(machine, 'Id_Source_Amont'), air = records.list(generation, 'Source_Amont_Collection', 'Source_Amont').find(item => link !== undefined && records.number(item, 'Index') === link)
  const known = generation && tank && machine && !more.length && !tanks.length && sources.length === 1 && records.number(machine, 'Rdim') === 1 && records.number(machine, 'Sys_Thermo_ts') === 5 &&
    records.number(tank, 'nb_assembl') === homes && records.number(air, 'Id_Fl_Amont') === 2 && records.number(air, 'Source_Amont_Air') === 1 && records.off(air, 'Pvent_Gaine') && !records.any(generation, 'Generateur_Collection')
  return known ? { generation, tank, machine } : undefined
}

/** The machine as the rooms see it. Without air conditioning it only heats. */
function generatorOf(reading: Reading, machine: XmlNode, { groupId, generationId, generatorId }: Names, cooled: boolean) {
  const { records, blockers } = reading, heating = forRooms(records, machine, '_Ch'), cooling = forRooms(records, machine, '_Fr'), idleRatio = auxiliariesOf(reading, machine, '_Ch')
  if (!fitsEmitters(reading, machine, '_Ch', [4]) || !fitsEmitters(reading, machine, '_Fr', [4])) return undefined
  if (!heating || !cooling || !idleRatio || heating.block.compressor.kind !== cooling.block.compressor.kind) return void blockers.add('HEAT_PUMP_VALUES')
  const same = { generatorId, generationId, groupId, technology: 'OUTDOOR_AIR_TO_RECYCLED_AIR', indoorUnits: 'NON_DUCTED', outdoorUnit: 'NON_DUCTED', identicalMachines: 1, idleRatio }
  const performance = { ...heating.performance, nominalHeatingPowerAt7W: heating.power }
  return cooled ? { kind: 'AIR_OUTDOOR_RECYCLED_AIR_REVERSIBLE', service: 'HEATING_AND_COOLING', category: 'REVERSIBLE', ...same, heating: { performance, ...heating.block },
    cooling: { performance: cooling.performance, nominalCoolingPowerW: cooling.power, ...cooling.block } }
    : { kind: 'AIR_OUTDOOR_RECYCLED_AIR_HEATING', service: 'HEATING', category: 'NON_REVERSIBLE_HEATING', ...same, performance, ...heating.block }
}

/** The tank that Th-D has read, with this machine. The power at rest is that of the rooms' heating (p. 808). */
function waterOf(reading: Reading, { tank, machine }: { readonly tank: XmlNode, readonly machine: XmlNode }, { id, generatorId }: Names, { system }: HotWater) {
  const { records, blockers, approximated, mapped } = reading, found = pivotOf(records, machine, '_Ecs'), limits = limitsOf(records, machine, '_Ecs'), control = tankControlOf(reading, tank, id)
  if (!found || !limits || system.others || system.tanksPerHome !== undefined) return void blockers.add('WATER_HEATER_VALUES')
  if (!control) return undefined
  mapped.add('ROOM_AND_WATER_MACHINE')
  approximated.add('CONDENSER')
  const { element, maximumTemperature, relativeHeight, controller } = control, backup = element ?? 'NONE'
  return { ...system, backup, tank: { ...system.tank, backup, maximumTemperature, condenser: { relativeHeight }, controller, ...(element ? { kind: 'THERMODYNAMIC_WATER_HEATER_TANK_WITH_INTEGRATED_JOULE', productionType: 1 } : {}) },
    generator: { ...system.generator, upstreamSource: 'EXTERIOR_AIR', idleRatio: { status: 'THAT_OF_THE_ROOM_MACHINE', generatorId }, compressorControl: 'ON_OFF',
      ecs: { kind: 'AIR_OUTDOOR_WATER_ECS', service: 'ECS', limits, performance: { kind: 'MEASURED_PIVOT', status: found.status, copPivot: found.cop, absorbedPowerPivotW: found.watts } } }
  } as unknown as ThermodynamicWaterHeaterSystem
}

/** Rat_t of an air unit in rooms that it shares with a heater, by climate zone (p. 532). */
const unitInSharedRooms: Readonly<Record<string, number>> = { [ClimateZone.H1a]: 0.4, [ClimateZone.H1b]: 0.4, [ClimateZone.H1c]: 0.4, [ClimateZone.H2a]: 0.45, [ClimateZone.H2b]: 0.45, [ClimateZone.H2c]: 0.45, [ClimateZone.H2d]: 0.55, [ClimateZone.H3]: 0.55 }
const near = (a: number, b: number) => Math.abs(a - b) < 1e-3
const heatOf = (rooms: readonly WrittenShare[]) => rooms.reduce((sum, { areaShare, energyShare }) => sum + areaShare * energyShare, 0)
/** Whether the units give all the heat of rooms of their own, and in the shared ones the part of the table, and the heaters the rest. */
export function sharesOfTable(units: readonly WrittenShare[], heaters: readonly WrittenShare[], climateZone: string): boolean {
  const part = unitInSharedRooms[climateZone]!, shared = heaters.filter(({ energyShare }) => energyShare < 1), beside = units.filter(({ energyShare }) => energyShare < 1), area = (rooms: readonly WrittenShare[]) => rooms.reduce((sum, item) => sum + item.areaShare, 0)
  return near(heatOf(units) + heatOf(heaters), 1) && near(area(shared), area(beside)) && beside.every(({ energyShare }) => near(energyShare, part)) && shared.every(({ energyShare }) => near(energyShare, 1 - part))
}

function heaterOf(records: Records, emitter: XmlNode, energyShare: number) {
  const typology = records.number(emitter, 'Typologie_Emetteur_Chaud') as 1 | 2, convectionCategory = convection[typology]
  const read = convectionCategory && emissionOf(records, emitter, undefined, energyShare, typology)
  return read && records.off(emitter, 'detection_presence') ? { convectionCategory, ...read.emission } : undefined
}

/** The units, which are alike, and the heaters beside them, with the shares as they are written. */
function emittersOf(reading: Reading) {
  const { records, blockers } = reading, emitters = records.list(records.group, 'Emetteur_Collection', 'Emetteur'), cools = (item: XmlNode) => records.number(item, 'Is_emetteur_froid') === 1
  const units = emitters.filter(cools), others = emitters.filter(item => !cools(item))
  const shares = (items: readonly XmlNode[]) => items.map(item => ({ areaShare: records.number(item, 'Rat_s_ch') ?? Number.NaN, energyShare: records.number(item, 'Rat_t_ch') ?? Number.NaN }))
  const unitRooms = shares(units), heaterRooms = shares(others), sorts = units.map(item => unitOf(records, item, false)), heaters = others.map((item, i) => heaterOf(records, item, heaterRooms[i]!.energyShare))
  const same = (items: readonly unknown[]) => items.length > 0 && !items.includes(undefined) && items.every(item => JSON.stringify(item) === JSON.stringify(items[0]))
  const parts = (rooms: readonly WrittenShare[]) => rooms.every(({ areaShare, energyShare }) => areaShare > 0 && energyShare > 0 && energyShare <= 1) && rooms.reduce((sum, { areaShare }) => sum + areaShare, 0) <= 1 + 1e-6
  if (!same(sorts) || !same(heaters) || !parts(unitRooms) || !parts(heaterRooms) || fansOf(reading, units) !== 'NONE') return void blockers.add('HEATING_EMITTERS')
  return { units, others, unit: sorts[0]!, heater: heaters[0]!, unitRooms, heaterRooms, cooledFloor: units.reduce((sum, item) => sum + records.number(item, 'Rat_s_fr')!, 0) }
}

/** The heaters have one generation of their own, and nothing else stands in the building. Its power for one home, W. */
function heaterPower({ records, homes, sharing }: Reading, generation: XmlNode, { units, others }: { readonly units: readonly XmlNode[], readonly others: readonly XmlNode[] }, cooled: boolean) {
  const own = generationsOf(records), behind = (items: readonly XmlNode[], side: 'Chaud' | 'Froid') => items.map(item => generationOf(records, item, own, side)), electric = behind(others, 'Chaud'), [first] = electric
  const known = [...behind(units, 'Chaud'), ...(cooled ? behind(units, 'Froid') : [])].every(item => item === generation) && electric.every(item => item === first) && own.length === 2 && !sharing?.generations.size
  const power = known && first && first !== generation ? powerOf(records, first) : undefined
  return positive(power) ? 1000 * power / homes : undefined
}

/** What the report says of the shares and of the cooling. */
function noteOf({ approximated }: Reading, { unitRooms, heaterRooms, cooledFloor }: NonNullable<ReturnType<typeof emittersOf>>, climateZone: string, cooled: boolean): void {
  approximated.add('WRITTEN_SHARES')
  if (!sharesOfTable(unitRooms, heaterRooms, climateZone)) approximated.add('SHARES_NOT_OF_TABLE')
  if (!cooled) approximated.add('COOLING_NOT_USED')
  else if (cooledFloor < 1 - 1e-3) approximated.add('PART_COOLED')
}

/** The machine, its indoor units with the heaters beside them, and the tank of each home, or undefined after naming what is in the way. */
export function oneMachineOf(reading: Reading, names: Names, hotWater: HotWater, cooled: boolean): Installed | undefined {
  const { blockers } = reading, { id, groupId } = names, found = machineOf(reading)
  if (!found) return void blockers.add('HEATING_SYSTEM')
  const emitters = emittersOf(reading), nominalPower = emitters && heaterPower(reading, found.generation, emitters, cooled)
  if (!emitters) return undefined
  if (nominalPower === undefined) return void blockers.add('HEATING_SYSTEM')
  const generator = generatorOf(reading, found.machine, names, cooled), water = waterOf(reading, found, names, hotWater), programme = programmeOf(reading, found.generation), cooling = cooled ? coolingProgrammeOf(reading, found.generation) : undefined
  if (!generator || !water || !programme || (cooled && !cooling)) return undefined
  const { unit, heater, unitRooms, heaterRooms } = emitters, floor = unitRooms.reduce((sum, { areaShare }) => sum + areaShare, 0)
  const heaters = { partB: { ...heater, source: file, generator: { kind: 'DIRECT_JOULE', service: 'HEATING', groupId, generatorId: id + '-heaters', generationId: id + '-heaters-generation', nominalPower } } }
  const component = (areaM2: number) => {
    const servedAreasM2 = equalUnits(areaM2 * Math.min(1, floor)), emitter = { kind: 'NON_DUCTED_AIR_UNITS_AND_HEATERS_BY_SHARE', groupId, unit: unit.heating, servedAreasM2, unitRooms, heaterRooms, heaters }
    const rooms = { id: 'air-units', kind: cooled ? 'REVERSIBLE_AIR_TO_AIR_HEAT_PUMP' : 'AIR_TO_AIR_HEAT_PUMP', generator, emitter, distribution: 'FICTITIOUS_LOSSLESS_ID_TYPE_0' }
    return cooling ? { ...rooms, ...coolingSide(names, generator, unit.cooling, cooling, servedAreasM2) }
      : { ...rooms, start: { thc: { carry: { generatorId: names.generatorId, generationId: names.generationId, remainingEnergy: 0 }, undersizedHours: 0 } } }
  }
  return { programme, equipment: { heating: 'HEAT_PUMP', domesticHotWater: 'HEAT_PUMP_STORAGE', ...(cooled ? { cooling: 'REVERSIBLE_AIR_TO_AIR_HP_COOLING' } : {}) },
    services: { HEATING: 'air-units', DOMESTIC_HOT_WATER: 'hot-water', ...(cooled ? { COOLING: 'air-units' } : {}) }, described: ['Machine for rooms and hot water, with its indoor units and electric heaters', waterWords(water)],
    start: (study: SummerStudy) => {
      const { start, state } = startOf(water, study), home = meanHome(study.building)
      noteOf(reading, emitters, home.location.climateZone, cooled)
      return { components: [component(home.zones[0]!.groups[0]!.area), { id: 'hot-water', kind: 'THERMODYNAMIC_WATER_HEATER', system: water, start }], state }
    } }
}
