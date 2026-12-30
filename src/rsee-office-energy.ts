// What the Cep of offices in a study file needs beside their DH, as far as the library can calculate it: electric heaters or machines that warm the air of the rooms,
// and car parks and bicycle parks.
import type { OfficeEquipment, OfficeHeatingEmitter } from './method/simulation/office-dh.js'
import type { OfficeAirMachineHeating, OfficeHeating } from './method/simulation/office-heating.js'
import { heaterIn } from './rsee-air-heating.js'
import { modeOf, modes } from './rsee-air-units.js'
import { carParksOf } from './rsee-car-park.js'
import { auxiliariesOf, generationOf, positive, type Reading } from './rsee-equipment.js'
import { kindOf, powerOf } from './rsee-heaters.js'
import type { Records } from './rsee-records.js'
import type { XmlNode } from './rsee-xml.js'

const restarts = ['FIXED_CLOCK', 'CLOCK_WITH_ROOM_CONTROL', 'OPTIMIZER'] as const
type Heating = { readonly heating: OfficeHeating, readonly heatingEmitter: OfficeHeatingEmitter }
type Restart = OfficeHeating['restart']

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

/** AMB-410: emitters of one kind for the whole floor, on electric generators or on one sort of machine. Undefined for anything else. */
function heatersOf(records: Records): Heating | undefined {
  const all = records.list(records.input, 'Generation_Collection', 'Generation'), emitters = records.list(records.group, 'Emetteur_Collection', 'Emetteur')
  const kinds = emitters.map(item => kindOf(records, item)), sources = [...new Set(emitters.map(item => generationOf(records, item, all)))], restart = restarts[(records.number(records.group, 'Type_Pgrm_Ch') ?? 0) - 1]
  const [first] = kinds, floor = kinds.reduce((sum, kind) => sum + (kind?.servedAreaRatio ?? NaN), 0), generations = sources.filter(item => item !== undefined)
  if (!first || !restart || Math.abs(floor - 1) > 1e-3 || generations.length !== sources.length || first.presenceDetection !== 'NONE') return undefined
  const { convectionCategory, convectiveShare, spatialClass, ceilingBand, temporalControl } = first, warmAir = convectionCategory === 'AIR_HEATING' && (spatialClass === 'B2' || spatialClass === 'C')
  const heatingEmitter = { convectionCategory, ...(convectiveShare === undefined ? {} : { convectiveShare }), spatialClass, ceilingBand, temporalControl }
  const alike = kinds.every(kind => JSON.stringify({ ...kind, servedAreaRatio: 1 }) === JSON.stringify({ ...first, servedAreaRatio: 1 }))
  // Nothing may stand in the file that is not calculated: generators without rooms could heat something else, such as the water of the tanks.
  const heating = !alike || all.some(item => !generations.includes(item) && records.any(item, 'Generateur_Collection')) ? undefined
    : (fansOf(records, emitters) === 'NONE' ? electricOf(records, generations, restart) : undefined) ?? (warmAir && generations.length === 1 ? machinesOf(records, generations[0]!, emitters, restart) : undefined)
  return heating && { heating, heatingEmitter: heatingEmitter as OfficeHeatingEmitter }
}

/** Whether the file has equipment whose energy the Cep of offices does not count yet. Nothing may be left out of a Cep in silence. */
function hasMore(records: Records) {
  const systems = records.list(records.zone, 'Ventilation_Mecanique_Collection', 'Ventilation_Mecanique')
  return records.any(records.input, 'PV_install_Collection', 'PCAD_Collection') || records.any(records.building, 'PV_install_Collection', 'Ascenseur_Collection', 'Escalator_Collection') ||
    !records.off(records.group, 'Is_Climatise') || !systems.every(system => records.off(system, 'Is_Prechaud', 'Is_Prefroid', 'Is_ChaudHR', 'Is_Antigel', 'Type_Humidification', 'Type_Humidification_Ete', 'Is_Rafnoc'))
}

/** The rest of the equipment, or nothing when a Cep would miss something. */
export function officeEnergyOf(records: Records, { hotWater, automaticWindows }: Pick<OfficeEquipment, 'hotWater' | 'automaticWindows'>): Pick<OfficeEquipment, 'heating' | 'heatingEmitter' | 'carParks'> | undefined {
  const heaters = heatersOf(records), parks = carParksOf(records)
  if (!heaters || typeof parks === 'string' && parks !== 'NONE' || !hotWater || automaticWindows?.length || hasMore(records)) return undefined
  return { ...heaters, ...(typeof parks === 'string' ? {} : { carParks: parks }) }
}
