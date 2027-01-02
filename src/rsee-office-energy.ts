// What the Cep of offices in a study file needs beside their DH, as far as the library can calculate it: electric heaters, machines that warm the air of the rooms,
// one machine for heating, cooling and hot water, machines behind several circuits, boilers or a heat network, with lifts, solar panels, car parks and bicycle parks.
import { canBeCommon } from './method/simulation/office-common-plant.js'
import { hasCoil, isWarmed, roomCoilsOf, unitsOf, type OfficeBalancedUnit } from './method/core/ventilation/office-ventilation.js'
import type { OfficeEquipment, OfficeHeatingEmitter } from './method/simulation/office-dh.js'
import type { OfficeAirMachineHeating, OfficeHeating } from './method/simulation/office-heating.js'
import { circuitsOfUnits, unitsOnWater } from './method/simulation/office-unit-by-need.js'
import { humidifiesInWinter } from './rsee-coils.js'
import { heaterIn } from './rsee-air-heating.js'
import { officeAirUnitsOf } from './rsee-office-air-units.js'
import { modeOf, modes } from './rsee-air-units.js'
import { carParksOf } from './rsee-car-park.js'
import { auxiliariesOf, generationOf, positive, type Reading } from './rsee-equipment.js'
import { kindOf, powerOf } from './rsee-heaters.js'
import { boilersOfOffices } from './rsee-office-boiler.js'
import { officeMachineOf } from './rsee-office-machine.js'
import { liftsOfOffices } from './rsee-lifts.js'
import { officeCircuitsOf, roomsOfUnits } from './rsee-office-circuits.js'
import { networkOf, type NoteOfPlant } from './rsee-office-network.js'
import { heatersWithoutTank } from './rsee-office-water.js'
import { panelsOf } from './rsee-panels.js'
import type { Records } from './rsee-records.js'
import { generationsBehindTaps } from './rsee-tanks.js'
import type { XmlNode } from './rsee-xml.js'

const restarts = ['FIXED_CLOCK', 'CLOCK_WITH_ROOM_CONTROL', 'OPTIMIZER'] as const
type Heating = { readonly heating: OfficeHeating, /** That of boilers which also heat the rooms. */ readonly hotWater?: OfficeEquipment['hotWater'], readonly heatingEmitter?: NonNullable<OfficeEquipment['heatingEmitter']> }
type Restart = OfficeHeating['restart']
const restartOf = (records: Records) => restarts[(records.number(records.group, 'Type_Pgrm_Ch') ?? 0) - 1]

const powers = ['P_VCV_gv', 'P_VCV_mv', 'P_VCV_pv', 'P_VCV_spv'] as const
/** The fans of the indoor units, whose power counts for all units of an emitter (AMB-262). How the cold coil is controlled matters for cooling only. */
function fansOf(records: Records, units: readonly XmlNode[]): OfficeAirMachineHeating['fans'] | 'NONE' | undefined {
  const [unit] = units, kind = records.number(unit, 'Gest_vcv') ?? 0, alike = units.every(item => (records.number(item, 'Gest_vcv') ?? 0) === kind)
  if (kind === 0) return alike && units.every(item => records.off(item, ...powers)) ? 'NONE' : undefined
  const watts = (name: string) => units.reduce((sum, item) => sum + (records.amount(item, name) ?? NaN), 0), slow = kind === 2 && records.number(unit, 'I_spv') === 1
  const speeds = { highSpeedW: watts('P_VCV_gv'), middleSpeedW: watts('P_VCV_mv'), lowSpeedW: watts('P_VCV_pv'), ...(slow ? { veryLowSpeedW: watts('P_VCV_spv') } : {}) }
  return alike && (kind === 2 || kind === 3) && Object.values(speeds).every(positive) ? { control: kind === 2 ? 'NEVER_STOPS' : 'STOPS_WITHOUT_NEED', ...speeds } : undefined
}

/** AMB-411: one sort of machine that only heats, on outdoor air, for all rooms. */
function machinesOf(records: Records, generation: XmlNode, units: readonly XmlNode[], restart: Restart): OfficeAirMachineHeating | undefined {
  const machine = heaterIn(records, generation), count = records.number(machine, 'Rdim'), read = machine && modeOf(records, machine, modes.heatingOnly)
  const idleRatio = machine && auxiliariesOf({ records, approximated: { add() {} } } as unknown as Reading, machine, ''), fans = fansOf(records, units)
  const known = read && idleRatio && fans && positive(count) && Number.isInteger(count) && records.number(generation, 'Type_Gestion_Chaud_Gen') === 2
  // The ratios by temperature hold below 100 kW, for each machine (Tableau 154).
  if (!known || read.power >= 1e5 || ![3, 4].includes(read.block.compressor.emitterTypology)) return undefined
  const performance = { ...read.performance, nominalHeatingPowerAt7W: read.power }
  return { kind: 'AIR_TO_AIR', restart, machine: { identicalMachines: count, idleRatio, performance, ...read.block } as unknown as OfficeAirMachineHeating['machine'], ...(fans === 'NONE' ? {} : { fans }) }
}

function electricOf(records: Records, generations: readonly XmlNode[], restart: Restart): OfficeHeating | undefined {
  const watts = generations.map(item => powerOf(records, item))
  return watts.includes(undefined) ? undefined : { kind: 'ELECTRIC', restart, nominalPowerW: 1000 * watts.reduce<number>((sum, power) => sum + power!, 0) }
}

/** The heating of emitters that are all alike, with the generations that it is. */
function sourceOf(records: Records, all: readonly XmlNode[], emitters: readonly XmlNode[], warmAir: boolean, restart: Restart, note: NoteOfPlant): { readonly heating: OfficeHeating | undefined, readonly generations: readonly XmlNode[], readonly hotWater?: OfficeEquipment['hotWater'] } | undefined {
  const network = networkOf(records, all, emitters, restart, note), withoutFans = fansOf(records, emitters) === 'NONE'
  if (network) return withoutFans ? { heating: network.heating, generations: [network.generation] } : undefined
  const boilers = withoutFans ? boilersOfOffices(records, all, emitters, restart, note) : undefined
  if (boilers) return { heating: boilers.heating, generations: [boilers.generation], ...(boilers.hotWater && { hotWater: boilers.hotWater }) }
  const sources = [...new Set(emitters.map(item => generationOf(records, item, all)))], generations = sources.filter(item => item !== undefined)
  if (!generations.length || generations.length !== sources.length) return undefined
  const heaters = withoutFans ? electricOf(records, generations, restart) : undefined
  return { generations, heating: heaters ?? (warmAir && generations.length === 1 ? machinesOf(records, generations[0]!, emitters, restart) : undefined) }
}

const allOf = (records: Records) => records.list(records.input, 'Generation_Collection', 'Generation'), emittersOf = (records: Records) => records.list(records.group, 'Emetteur_Collection', 'Emetteur')
const behindRooms = (records: Records) => new Set(emittersOf(records).map(item => generationOf(records, item, allOf(records))))
/** Nothing may stand in the file that is not calculated: generators without rooms could heat something else, such as the water of the tanks. The other groups of the zone have their own import. */
function isAll(records: Records, generations: readonly XmlNode[]) {
  const ofOthers = records.others().flatMap(other => [...behindRooms(other)])
  // Electric heaters without a tank for the taps are hot water alone, which is read by itself (AMB-681).
  const behindTaps = [records, ...records.others()].flatMap(own => generationsBehindTaps({ records: own })), isForTaps = (item: XmlNode) => heatersWithoutTank(records, item) !== undefined && behindTaps.includes(records.number(item, 'Index'))
  return allOf(records).every(item => generations.includes(item) || ofOthers.includes(item) || !records.any(item, 'Generateur_Collection') || isForTaps(item))
}
/** AMB-492: the heating of a group whose generation also heats other groups. Only electric heaters are shared, and only where each group keeps its own season (Idraccord_Reseau_Gen 0, Eq. 841). */
function amongGroups(records: Records, found: Heating, generations: readonly XmlNode[]): Heating | undefined {
  // One generation may stand beside a machine of its own in the other group. Several are one plant, and then the other group has exactly these.
  const sharing = records.others().map(behindRooms).filter(others => generations.some(item => others.has(item))), alike = generations.length === 1 || sharing.every(others => others.size === generations.length && generations.every(item => others.has(item)))
  if (!sharing.length) return found
  const { heating } = found
  // Boilers, a network or heat pumps that also serve another use serve every group of this one (AMB-462 and AMB-677).
  if (records.onCommonPlant && canBeCommon(heating) && alike) return found
  const separate = generations.every(item => records.off(item, 'Idraccord_Reseau_Gen'))
  return heating.kind === 'ELECTRIC' && alike && separate ? { ...found, heating: { ...heating, sharedAs: 'heaters-' + generations.map(item => records.number(item, 'Index')).join('-') } } : undefined
}
function circuitsOf(records: Records, note: NoteOfPlant): Heating | undefined {
  const found = officeCircuitsOf(records, restartOf(records), note)
  return found && isAll(records, found.generations) ? amongGroups(records, { heating: found.heating, ...(found.hotWater && { hotWater: found.hotWater }) }, found.generations) : undefined
}

/** AMB-494: indoor units of a reversible machine. Its heaters already say whether they serve other groups. */
function airUnitsOf(records: Records): Heating | undefined {
  const found = officeAirUnitsOf(records, restartOf(records), new Set(records.others().flatMap(other => [...behindRooms(other)])))
  return found && isAll(records, found.generations) ? { heating: found.heating } : undefined
}

/** AMB-410: emitters of one kind for the whole floor, on electric generators, one sort of machine, boilers or a heat network. Undefined for anything else. */
function heatersOf(records: Records, note: NoteOfPlant): Heating | undefined {
  const all = records.list(records.input, 'Generation_Collection', 'Generation'), emitters = records.list(records.group, 'Emetteur_Collection', 'Emetteur')
  const kinds = emitters.map(item => kindOf(records, item)), restart = restartOf(records)
  const [first] = kinds, floor = kinds.reduce((sum, kind) => sum + (kind?.servedAreaRatio ?? NaN), 0)
  // One kind of emitter heats the whole floor, also when some rooms have none (Eqs. 797 and 798).
  const alike = first && kinds.every(kind => JSON.stringify({ ...kind, servedAreaRatio: 1 }) === JSON.stringify({ ...first, servedAreaRatio: 1 }))
  if (!alike || !restart || !(floor > 0 && floor <= 1.001) || first.presenceDetection !== 'NONE') return undefined
  const { convectionCategory, convectiveShare, spatialClass, ceilingBand, temporalControl } = first, warmAir = convectionCategory === 'AIR_HEATING' && (spatialClass === 'B2' || spatialClass === 'C')
  const heatingEmitter = { convectionCategory, ...(convectiveShare === undefined ? {} : { convectiveShare }), spatialClass, ceilingBand, temporalControl }
  const source = sourceOf(records, all, emitters, warmAir, restart, note)
  return source?.heating && isAll(records, source.generations) ? amongGroups(records, { heating: source.heating, heatingEmitter: heatingEmitter as OfficeHeatingEmitter, ...(source.hotWater && { hotWater: source.hotWater }) }, source.generations) : undefined
}

const heatingOf = (records: Records, note: NoteOfPlant) => heatersOf(records, note) ?? circuitsOf(records, note) ?? airUnitsOf(records)

/** What the Cep of offices does not count yet. Nothing may be left out of a Cep in silence. */
export type OfficeEnergyGap = 'OFFICE_HEATING' | 'OFFICE_PREHEATING' | 'OFFICE_WATER' | 'OFFICE_COOLING' | 'OFFICE_AIR_TREATMENT' | 'OFFICE_UNIT_COILS' | 'OFFICE_LIFTS' | 'OFFICE_SOLAR_VALUES' | 'OFFICE_CAR_PARK_VALUES' | 'OFFICE_OTHER_PLANT'
export type OfficeEnergyEquipment = Pick<OfficeEquipment, 'heating' | 'heatingEmitter' | 'hotWater' | 'carParks' | 'photovoltaic' | 'lifts'>

const makesSteamWithWater = ({ humidifier }: OfficeBalancedUnit) => humidifier?.by === 'STEAM' && humidifier.heatedBy === undefined
/** Whether the coils of the ventilation units have both their temperatures and their water, each unit from circuits of its own (AMB-573). */
function coilsOf(records: Records, units: readonly OfficeBalancedUnit[], heating: OfficeHeating | undefined) {
  const systems = records.list(records.zone, 'Ventilation_Mecanique_Collection', 'Ventilation_Mecanique'), without = (field: string) => systems.every(system => records.off(system, field))
  const count = (field: string) => systems.filter(system => !records.off(system, field)).length, number = (has: (unit: OfficeBalancedUnit) => boolean) => units.filter(has).length
  const circuits = heating ? circuitsOfUnits(heating) : [], onWater = heating ? unitsOnWater({ unit: units[0] ?? 'NONE', otherUnits: units.slice(1) }, heating) : []
  const reaches = (side: 'warm' | 'cold', has: (unit: OfficeBalancedUnit) => boolean) => circuits.length === Math.max(1, onWater.length) && circuits.every((own, i) => (own[side] !== undefined) === (onWater[i] !== undefined && has(onWater[i]!))) && onWater.filter(has).length === number(has)
  const warms = (unit: OfficeBalancedUnit) => (unit.preheating ?? roomCoilsOf(unit).heating) !== undefined, cools = (unit: OfficeBalancedUnit) => (unit.precooling ?? roomCoilsOf(unit).cooling) !== undefined, protects = ({ frostProtection }: OfficeBalancedUnit) => frostProtection !== undefined
  const frostOnWater = units.some(({ frostProtection }) => frostProtection !== undefined && frostProtection.heatedBy === undefined)
  return {
    // A coil that warms the supplied air needs its heat from the plant, and pipes to a coil need the coil.
    preheating: (!heating || reaches('warm', isWarmed)) && (without('Is_Prechaud') || number(warms) === count('Is_Prechaud')),
    frost: without('Is_Antigel') || (number(protects) === count('Is_Antigel') && (!heating || !frostOnWater || (heating.kind === 'AIR_TO_WATER_CIRCUITS' && reaches('warm', isWarmed)))),
    cooling: without('Is_Prefroid') || (number(cools) === count('Is_Prefroid') && reaches('cold', cools)),
    // A unit of types 3 and 4 never moistens in winter. Steam without electricity needs its heat from the plant.
    humidity: number(({ humidifier }) => humidifier !== undefined) === systems.filter(system => humidifiesInWinter(records, system)).length && (!heating || !units.some(makesSteamWithWater) || reaches('warm', isWarmed))
  }
}

/** AMB-658: whether each unit that follows the need of the rooms has no coil at all, or is the only one and heats and cools what its outlets say, with a coil for each. */
function followsRooms(records: Records, units: readonly OfficeBalancedUnit[], heating: OfficeHeating | undefined) {
  const byNeed = units.filter(({ recirculation }) => recirculation?.follows !== undefined), systems = records.list(records.zone, 'Ventilation_Mecanique_Collection', 'Ventilation_Mecanique').filter(system => [3, 4].includes(records.number(system, 'Type_Ventilation_Mecanique') ?? 0))
  const isBare = systems.every(system => records.off(system, 'Is_Prechaud', 'Is_Prefroid') && !records.any(system, 'Distribution_CTA_Chaud_Collection') && !records.child(system, 'Distribution_CTA_Froid'))
  if (!byNeed.length || (isBare && !roomsOfUnits(records).length)) return true
  const [unit] = byNeed, coils = roomCoilsOf(unit!), blown = heating?.kind === 'AIR_TO_WATER_CIRCUITS' ? heating.emitters.flatMap(emitter => emitter.kind === 'SUPPLIED_AIR' ? [emitter] : []) : []
  return byNeed.length === 1 && units.filter(hasCoil).length === 1 && unit!.sharedAs === undefined && blown.length > 0 && (['heating', 'cooling'] as const).every(side => blown.some(emitter => emitter[side] !== undefined) === (coils[side] !== undefined))
}

/** One machine for the rooms and the taps, of the only group of its zone. */
const machineOf = (records: Records, note: NoteOfPlant) => records.others().length ? undefined : officeMachineOf(records, restartOf(records), note)

const unitsIn = (ventilation: OfficeEquipment['ventilation'] | undefined) => ventilation ? unitsOf(ventilation) : []
/** Whether the rooms need no cooling, or have one that is calculated. */
const coolsRooms = (records: Records, heating: OfficeHeating | undefined) => records.off(records.group, 'Is_Climatise') || (heating !== undefined && 'cooling' in heating && heating.cooling !== undefined)

/** The coils of the units. Those of a unit that follows the need of the rooms have a line of their own, in which all of them stand. */
function coilGaps(records: Records, units: readonly OfficeBalancedUnit[], heating: OfficeHeating | undefined) {
  const followed = followsRooms(records, units, heating), coils = coilsOf(records, units, heating)
  // A kind of humidifier counts only where the unit humidifies in winter (Tableau 61 and §6.3.3.4.9.2).
  return { preheating: followed && !coils.preheating, cooling: followed && !coils.cooling, treatment: !coils.humidity || !coils.frost, byNeed: !followed }
}

/** The rest of the equipment, or all that a Cep would miss. One machine for everything, or a boiler, can also have the hot water, which is then in the answer. */
export function officeEnergyOf(records: Records, { hotWater, ventilation }: Pick<OfficeEquipment, 'hotWater'> & Partial<Pick<OfficeEquipment, 'ventilation'>>, note: NoteOfPlant): OfficeEnergyEquipment | readonly OfficeEnergyGap[] {
  const machine = hotWater ? undefined : machineOf(records, note), heaters: Heating | undefined = machine ?? heatingOf(records, note)
  const parks = carParksOf(records), none = { add() {} }, coils = coilGaps(records, unitsIn(ventilation), heaters?.heating), lifts = liftsOfOffices(records)
  const photovoltaic = panelsOf({ records, mapped: none, approximated: none, blockers: none, flats: false, homes: 1 } as unknown as Reading, 1, true)
  const gaps: Record<OfficeEnergyGap, boolean> = {
    OFFICE_HEATING: !heaters,
    OFFICE_PREHEATING: coils.preheating,
    OFFICE_WATER: !hotWater && !heaters?.hotWater,
    OFFICE_COOLING: !coolsRooms(records, heaters?.heating) || coils.cooling,
    OFFICE_AIR_TREATMENT: coils.treatment,
    OFFICE_UNIT_COILS: coils.byNeed,
    OFFICE_LIFTS: !lifts || records.any(records.building, 'Escalator_Collection'),
    OFFICE_SOLAR_VALUES: !photovoltaic,
    OFFICE_CAR_PARK_VALUES: typeof parks === 'string' && parks !== 'NONE',
    OFFICE_OTHER_PLANT: records.any(records.input, 'PCAD_Collection')
  }
  const missing = (Object.keys(gaps) as OfficeEnergyGap[]).filter(gap => gaps[gap])
  // Without a readable ventilation there is no DH either, which has reasons of its own.
  if (missing.length || !heaters || !ventilation) return missing
  return { ...heaters, ...(typeof lifts === 'object' && { lifts }), ...(typeof parks === 'string' ? {} : { carParks: parks }), ...(!photovoltaic || photovoltaic === 'NONE' ? {} : { photovoltaic }) }
}
