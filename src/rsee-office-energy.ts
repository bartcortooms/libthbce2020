// What the Cep of offices in a study file needs beside their DH, as far as the library can calculate it: electric heaters, machines that warm the air of the rooms,
// one machine for heating, cooling and hot water or a heat network, with solar panels, car parks and bicycle parks.
import type { OfficeEquipment, OfficeHeatingEmitter } from './method/simulation/office-dh.js'
import type { OfficeAirMachineHeating, OfficeHeating } from './method/simulation/office-heating.js'
import { heaterIn } from './rsee-air-heating.js'
import { modeOf, modes } from './rsee-air-units.js'
import { carParksOf } from './rsee-car-park.js'
import { auxiliariesOf, generationOf, positive, type Reading } from './rsee-equipment.js'
import { kindOf, powerOf } from './rsee-heaters.js'
import { officeMachineOf, type NoteOfMachine } from './rsee-office-machine.js'
import { networkOf } from './rsee-office-network.js'
import { panelsOf } from './rsee-panels.js'
import type { Records } from './rsee-records.js'
import type { XmlNode } from './rsee-xml.js'

const restarts = ['FIXED_CLOCK', 'CLOCK_WITH_ROOM_CONTROL', 'OPTIMIZER'] as const
type Heating = { readonly heating: OfficeHeating, readonly heatingEmitter: OfficeEquipment['heatingEmitter'] }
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
  const known = read && idleRatio && idleRatio.ratio !== 0 && fans && positive(count) && Number.isInteger(count) && records.number(generation, 'Type_Gestion_Chaud_Gen') === 2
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
function sourceOf(records: Records, all: readonly XmlNode[], emitters: readonly XmlNode[], warmAir: boolean, restart: Restart): { readonly heating: OfficeHeating | undefined, readonly generations: readonly XmlNode[] } | undefined {
  const network = networkOf(records, all, emitters, restart), withoutFans = fansOf(records, emitters) === 'NONE'
  if (network) return withoutFans ? { heating: network.heating, generations: [network.generation] } : undefined
  const sources = [...new Set(emitters.map(item => generationOf(records, item, all)))], generations = sources.filter(item => item !== undefined)
  if (!generations.length || generations.length !== sources.length) return undefined
  const heaters = withoutFans ? electricOf(records, generations, restart) : undefined
  return { generations, heating: heaters ?? (warmAir && generations.length === 1 ? machinesOf(records, generations[0]!, emitters, restart) : undefined) }
}

/** AMB-410: emitters of one kind for the whole floor, on electric generators, one sort of machine or a heat network. Undefined for anything else. */
function heatersOf(records: Records): Heating | undefined {
  const all = records.list(records.input, 'Generation_Collection', 'Generation'), emitters = records.list(records.group, 'Emetteur_Collection', 'Emetteur')
  const kinds = emitters.map(item => kindOf(records, item)), restart = restartOf(records)
  const [first] = kinds, floor = kinds.reduce((sum, kind) => sum + (kind?.servedAreaRatio ?? NaN), 0)
  // One kind of emitter heats the whole floor, also when some rooms have none (Eqs. 797 and 798).
  const alike = first && kinds.every(kind => JSON.stringify({ ...kind, servedAreaRatio: 1 }) === JSON.stringify({ ...first, servedAreaRatio: 1 }))
  if (!alike || !restart || !(floor > 0 && floor <= 1.001) || first.presenceDetection !== 'NONE') return undefined
  const { convectionCategory, convectiveShare, spatialClass, ceilingBand, temporalControl } = first, warmAir = convectionCategory === 'AIR_HEATING' && (spatialClass === 'B2' || spatialClass === 'C')
  const heatingEmitter = { convectionCategory, ...(convectiveShare === undefined ? {} : { convectiveShare }), spatialClass, ceilingBand, temporalControl }
  const source = sourceOf(records, all, emitters, warmAir, restart)
  // Nothing may stand in the file that is not calculated: generators without rooms could heat something else, such as the water of the tanks.
  return source?.heating && all.every(item => source.generations.includes(item) || !records.any(item, 'Generateur_Collection')) ? { heating: source.heating, heatingEmitter: heatingEmitter as OfficeHeatingEmitter } : undefined
}

/** What the Cep of offices does not count yet. Nothing may be left out of a Cep in silence. */
export type OfficeEnergyGap = 'OFFICE_HEATING' | 'OFFICE_PREHEATING' | 'OFFICE_WATER' | 'OFFICE_COOLING' | 'OFFICE_AIR_TREATMENT' | 'OFFICE_LIFTS' | 'OFFICE_SOLAR_VALUES' | 'OFFICE_CAR_PARK_VALUES' | 'OFFICE_OTHER_PLANT'
export type OfficeEnergyEquipment = Pick<OfficeEquipment, 'heating' | 'heatingEmitter' | 'hotWater' | 'carParks' | 'photovoltaic'>

/** The rest of the equipment, or all that a Cep would miss. One machine for everything also has the hot water, which is then in the answer. */
export function officeEnergyOf(records: Records, { hotWater, ventilation }: Pick<OfficeEquipment, 'hotWater'> & Partial<Pick<OfficeEquipment, 'ventilation'>>, note: NoteOfMachine): OfficeEnergyEquipment | readonly OfficeEnergyGap[] {
  const machine = hotWater ? undefined : officeMachineOf(records, restartOf(records), note), heaters: (Heating & Pick<OfficeEquipment, 'hotWater'>) | undefined = machine ?? heatersOf(records), parks = carParksOf(records), none = { add() {} }, warmed = ventilation !== undefined && ventilation.unit !== 'NONE' && ventilation.unit.preheating !== undefined
  const photovoltaic = panelsOf({ records, mapped: none, approximated: none, blockers: none, flats: false, homes: 1 } as unknown as Reading, 1, true)
  const systems = records.list(records.zone, 'Ventilation_Mecanique_Collection', 'Ventilation_Mecanique'), coilOnNetwork = heaters?.heating.kind === 'HEAT_NETWORK' && heaters.heating.airUnit !== undefined
  const gaps: Record<OfficeEnergyGap, boolean> = {
    OFFICE_HEATING: !heaters,
    // A coil that warms the supplied air needs its heat from the network, and pipes to a coil need the coil.
    OFFICE_PREHEATING: Boolean(heaters) && warmed !== coilOnNetwork || !warmed && !systems.every(system => records.off(system, 'Is_Prechaud')),
    OFFICE_WATER: !hotWater && !machine,
    OFFICE_COOLING: (!machine && !records.off(records.group, 'Is_Climatise')) || !systems.every(system => records.off(system, 'Is_Prefroid')),
    // A kind of humidifier counts only where the unit humidifies in winter (Tableau 61 and §6.3.3.4.9.2).
    OFFICE_AIR_TREATMENT: !systems.every(system => records.off(system, 'Is_ChaudHR', 'Is_Antigel')),
    OFFICE_LIFTS: records.any(records.building, 'Ascenseur_Collection', 'Escalator_Collection'),
    OFFICE_SOLAR_VALUES: !photovoltaic,
    OFFICE_CAR_PARK_VALUES: typeof parks === 'string' && parks !== 'NONE',
    OFFICE_OTHER_PLANT: records.any(records.input, 'PCAD_Collection')
  }
  const missing = (Object.keys(gaps) as OfficeEnergyGap[]).filter(gap => gaps[gap])
  // Without a readable ventilation there is no DH either, which has reasons of its own.
  if (missing.length || !heaters || !ventilation) return missing
  return { ...heaters, ...(typeof parks === 'string' ? {} : { carParks: parks }), ...(!photovoltaic || photovoltaic === 'NONE' ? {} : { photovoltaic }) }
}
