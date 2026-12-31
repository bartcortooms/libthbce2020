// A heat pump of a study file that gives heat to water for the rooms and has no tank: floors or radiators, in one home or in a whole building,
// with water heaters of their own beside it and perhaps electric towel rails (Annexe III §§8.1.3, 8.7 to 8.10 and 8.23, AMB-348 to AMB-350).
import { coldSideOf, withoutCold } from './rsee-cooled-floor.js'
import { waterControlOf } from './rsee-constant-water.js'
import { startOf, waterHeatersOf, waterWords } from './rsee-heaters.js'
import { heatingPerformance } from './rsee-heat-pump.js'
import { electricBeside, electricKindsOf, type ElectricBeside } from './rsee-mixed-emitters.js'
import type { Records } from './rsee-records.js'
import { alike, raisedBy } from './rsee-row.js'
import { emittersBySort, sharedPipesOf, sharingBy, hasPipes } from './rsee-shared-plant.js'
import { dividedByTaps } from './rsee-tanks-of-zones.js'
import { kindsAsOne } from './rsee-air-heating.js'
import {
  auxiliariesOf, compressorIn, emissionOf, file, fitsEmitters, generationsOf, limitsOf, pipesOf, positive, programmeOf, tanksOf,
  type HotWater, type Installed, type Names, type Reading
} from './rsee-equipment.js'
import type { XmlNode } from './rsee-xml.js'

const machineName = 'Generateur_Thermodynamique_Elec_Autre'
/** The fields of a machine without a tank that the other records write with the end of their mode. */
const written: Readonly<Record<string, string>> = { COP: 'Performance_Ch', Val_Cop: 'Val_Cop_Ch', Theta_Max_Av: 'Theta_Max_Av_Ch', Theta_Min_Am: 'Theta_Min_Am_Ch' }
export const named = (machine: XmlNode): XmlNode => ({ ...machine, children: machine.children.map(item => ({ ...item, name: written[item.name] ?? item.name })) })

const allGenerations = (records: Records) => records.list(records.input, 'Generation_Collection', 'Generation')

/** The machine of a generation, when it is its only one, without a tank, and takes its heat from outdoor air without ducts (Sys_Thermo 1, Tableau 145). */
function machineIn(records: Records, generation: XmlNode | undefined) {
  const machines = generation && records.child(generation, 'Generateur_Collection')?.children, [machine] = machines ?? []
  if (!generation || machines?.length !== 1 || machine!.name !== machineName || records.number(machine, 'Sys_Thermo') !== 1 || tanksOf(records, generation).length) return undefined
  const upstream = records.number(machine, 'Id_Source_Amont_Ch'), air = records.list(generation, 'Source_Amont_Collection', 'Source_Amont').find(item => upstream !== undefined && records.number(item, 'Index') === upstream)
  return records.number(air, 'Id_Fl_Amont') === 2 && records.number(air, 'Source_Amont_Air') === 1 && records.off(air, 'Pvent_Gaine') ? named(machine!) : undefined
}

/** The generation at the end of the pipes of a circuit, also when pipes between the homes come first. */
function endOf(records: Records, circuit: XmlNode) {
  const link = records.number(pipesOf(records, circuit), 'Id_Dist_1re')
  const branch = records.list(records.input, 'Distribution_Intergroupe_Chaud_Collection', 'Distribution_Intergroupe_Chaud').find(item => link !== undefined && records.number(item, 'Index') === link)
  const number = records.number(branch, 'Id_Gen')
  return allGenerations(records).find(item => number !== undefined && records.number(item, 'Index') === number)
}

interface Found { readonly generation: XmlNode, readonly machine: XmlNode, readonly circuits: readonly XmlNode[], readonly electric: readonly XmlNode[] }
/** The one machine behind all emitters with water. */
export function heatingPumpIn(records: Records): Found | undefined {
  const { circuits, electric, emitters } = emittersBySort(records), behind = new Set(circuits.map(item => endOf(records, item)))
  const [generation] = behind, machine = machineIn(records, generation)
  return circuits.length && behind.size === 1 && machine && circuits.length + electric.length === emitters.length ? { generation: generation!, machine, circuits, electric } : undefined
}

/** The machine as it stands, or one of each home. Typology of the emitter (Tableau 216): 1 for a floor in the structure, 2 for radiators, 3 for any other water. */
function generatorOf(reading: Reading, machine: XmlNode, names: Names, floor: boolean, count: number) {
  const { records, blockers } = reading, performance = heatingPerformance(records, machine), limits = limitsOf(records, machine, '_Ch'), idleRatio = auxiliariesOf(reading, machine, '_Ch')
  const compressor = compressorIn(records, machine, '_Ch', 'Valeur_Declaree_Defaut_Ch')
  if (!performance || !limits || !idleRatio || !compressor) return void blockers.add('HEAT_PUMP_VALUES')
  if (!fitsEmitters(reading, machine, '_Ch', floor ? [1, 3] : [2, 3])) return undefined
  const { groupId, generationId, generatorId } = names
  return { kind: 'AIR_OUTDOOR_WATER_HEATING', groupId, generationId, generatorId, service: 'HEATING', identicalMachines: count, compressor, limits, idleRatio, ...performance }
}

/** Row 3 of Tableau 85, a floor with heat: 0.50 to the air. */
const floors = 3
function floorOf(records: Records, emitter: XmlNode, inStructure: boolean) {
  const read = emissionOf(records, withoutCold(records, emitter), undefined, 1, floors)
  // Class A of Tableau 82 is that of heated floors.
  if (!read || read.emission.spatialClass !== 'A' || !records.off(emitter, 'detection_presence')) return undefined
  const { ceilingBand, temporalControl } = read.emission
  return { kind: 'SINGLE_HYDRONIC_UNDERFLOOR', floorInertia: inStructure ? 'BUILDING_INTEGRATED_STRONG' : 'LOW_INERTIA', ceilingBand, temporalControl, servedAreaRatio: 1, servedEnergyRatio: 1,
    presenceDetection: 'NONE', localFans: 'NONE', backLoss: { boundary: 'HEATED_ADJACENT' } }
}
function radiatorOf(records: Records, emitter: XmlNode) {
  const read = emissionOf(records, emitter)
  if (!read || !records.off(emitter, 'detection_presence')) return undefined
  return { kind: 'SINGLE_HYDRONIC_RADIATOR', ...read.emission, servedAreaRatio: 1, servedEnergyRatio: 1, presenceDetection: 'NONE', localFans: 'NONE', backLoss: 'NONE' }
}

/** What the electric heaters declare, with their part of the floor and the power for one home. */
function heatersBeside({ records }: Reading, electric: ElectricBeside, share: number, { id, groupId }: Names) {
  const kinds = electricKindsOf(records, electric.emitters)
  if (!kinds) return undefined
  const { otherHeaters, ...main } = kindsAsOne(kinds)
  return { ...main, servedAreaRatio: share, source: file, emitterId: id + '-electric-emitter',
    ...(otherHeaters ? { otherHeaters: otherHeaters.map(kind => ({ ...kind, servedAreaRatio: kind.servedAreaRatio * share })) } : {}),
    generator: { kind: 'DIRECT_JOULE', service: 'HEATING', groupId, generatorId: id + '-electric-heater', generationId: id + '-electric-generation', nominalPower: electric.power } }
}

/** The floors or radiators of the homes, all of one sort, and the electric heaters of the other rooms. */
function emittersOf(reading: Reading, { generation, machine, circuits, electric: rails }: Found, names: Names) {
  const { records, blockers, approximated, homes } = reading, [first] = circuits, floor = records.number(first, 'Typologie_Emetteur_Chaud') === floors
  const part = (item: XmlNode) => records.number(item, 'Rat_s_ch'), raised = raisedBy([...circuits, ...rails].map(part)), electric = electricBeside(reading, rails, generation)
  const emitter = floor ? floorOf(records, first!, records.number(machine, 'Typo_Emetteur_Ch') === 1) : radiatorOf(records, first!)
  if (!emitter || raised === undefined || (circuits.length !== 1 && (circuits.length !== homes || !alike(circuits)))) return void blockers.add('HEATING_EMITTERS')
  if (!electric) return void blockers.add('HEATING_SYSTEM')
  const share = raised * rails.reduce((sum, item) => sum + part(item)!, 0), beside = rails.length ? heatersBeside(reading, electric, share, names) : undefined
  if (rails.length && !beside) return void blockers.add('HEATING_EMITTERS')
  if (raised > 1) approximated.add('ROOMS_WITHOUT_EMITTER')
  return { first: first!, floor, emitter, beside, generations: electric.generations, served: circuits.length === 1 ? [] : circuits.map(part) }
}

/** Reads a circuit of the homes. That of `rsee-energy`, which the other heat pumps share. */
export type CircuitReader = (reading: Reading, circuit: XmlNode, names: Names, homes: number, homeFlows?: readonly number[]) => ReadCircuit | undefined
interface ReadCircuit { readonly hydraulic: { readonly network: Lengths & { readonly kind: string, readonly declarationReference: string } }
  readonly unheatedBufferFactor: number, readonly generationControl: { readonly distributionMaximumC: number } }
interface Lengths { readonly heatedLengthM: number, readonly heatedLinearUWattsPerMK: number, readonly unheatedLengthM: number, readonly unheatedLinearUWattsPerMK: number }

/** The pipes to a floor are its feeders: the coils in it give their heat to the rooms. */
function toFloor({ network, ...hydraulic }: ReadCircuit['hydraulic']) {
  const { kind: _kind, declarationReference: _reference, ...feeder } = network
  void [_kind, _reference]
  return { ...hydraulic, feeder }
}

/** The machines as they stand: whose they are, their number, and the pipes between them and the homes. */
function plantOf(reading: Reading, { generation, machine }: Found, first: XmlNode, names: Names) {
  const { records, blockers, homes } = reading, shared = sharingBy(generation, reading.sharing), count = records.number(machine, 'Rdim'), pipes = sharedPipesOf(reading, first, generation)
  if (!positive(count) || !Number.isInteger(count)) return void blockers.add('HEATING_SYSTEM')
  if (pipes === undefined) return void blockers.add('HEATING_CIRCUIT')
  const intergroup = pipes === 'NONE' ? {} : { intergroup: pipes }
  if (shared) return { count, intergroup, served: { homes: shared.homes }, ids: { ...names, generationId: shared.generationId, generatorId: shared.generationId + '-heat-pump' } }
  // One machine for each home without anything between them is the machine of the mean home. Any other number serves all homes together.
  return pipes === 'NONE' && count === homes ? { count: 1, intergroup, served: {}, ids: names } : { count, intergroup, served: { homes }, ids: names }
}

/** Nothing left from before, and water at 20 °C. */
function pumpStart({ groupId, generationId, generatorId }: Names) {
  const start = { groupId, generationId, endHour: 0, recoveredHydraulicHeat: { convective: 0, radiative: 0 } }
  return { thc: { carry: { generatorId, generationId, remainingEnergy: 0 }, undersizedHours: 0, heatingHydraulic: { ...start, operatingWaterC: 20 } }, dh: start }
}

/** The machines, the floors or radiators, the heaters beside them and the water heaters, or undefined after naming what is in the way. */
export function heatingPumpOf(reading: Reading, names: Names, hotWater: HotWater, found: Found, circuitOf: CircuitReader, homeFlowsOf: (served: readonly (number | undefined)[]) => readonly number[] | undefined): Installed | undefined {
  const { records, blockers, mapped, homes } = reading, { generation, machine } = found, emitters = emittersOf(reading, found, names), plant = emitters && plantOf(reading, found, emitters.first, names)
  if (!emitters || !plant) return undefined
  const { first, floor, emitter, beside } = emitters, { ids, count } = plant, own = generationsOf(records), water = own.filter(item => tanksOf(records, item).length > 0)
  if (!water.length || own.some(item => item !== generation && !water.includes(item) && !emitters.generations.includes(item))) return void blockers.add('HEATING_SYSTEM')
  const circuit = circuitOf(reading, pipesOf(records, first)!, ids, homes / found.circuits.length, homeFlowsOf(emitters.served)), maximumC = circuit?.generationControl.distributionMaximumC
  const generator = generatorOf(reading, machine, ids, floor, count), programme = programmeOf(reading, generation, maximumC), heaters = waterHeatersOf(reading, water, names, hotWater)
  const cold = coldSideOf(reading, floor, ids, { generation, machine, floors: found.circuits, others: found.electric, homes: homes / found.circuits.length, shared: plant.served.homes !== undefined })
  if (!circuit || !generator || !programme || !heaters || !cold) return undefined
  mapped.add('HEATING_PUMP', plant.served.homes === undefined ? homes : count)
  mapped.add(floor ? 'HEATED_FLOOR' : 'RADIATORS')
  if (beside) mapped.add('ELECTRIC_EMITTER')
  if (hasPipes(plant.intergroup.intergroup ?? 'NONE')) mapped.add('SHARED_HEATING_PIPES')
  const hydraulic = { ...(floor ? toFloor(circuit.hydraulic) : circuit.hydraulic), ...plant.intergroup }
  const installation = { generator, emitter, hydraulic, generationControl: waterControlOf(reading, generation, circuit.generationControl.distributionMaximumC), unheatedBufferFactor: circuit.unheatedBufferFactor,
    ...plant.served, ...(beside && { electricEmitter: beside }), source: file, basis: 'ACTUAL_DECLARATION' }
  const heating = cold.withCold({ id: 'heating', kind: 'HEATING_ONLY_AIR_WATER_HEAT_PUMP', installation, distribution: floor ? 'REAL_UNDERFLOOR_HYDRAULIC_TYPE_1' : 'REAL_RADIATOR_HYDRAULIC_TYPE_1', start: pumpStart(ids) })
  return { programme, sharesRead: onlySharesRead(reading, generation, water, emitters.generations), equipment: { heating: 'AIR_WATER_HEATING', domesticHotWater: 'HEAT_PUMP_STORAGE', ...cold.equipment },
    services: { HEATING: 'heating', DOMESTIC_HOT_WATER: 'hot-water', ...cold.services },
    described: [cold.words, waterWords(heaters)],
    start: study => {
      const { start: tank, state } = startOf(heaters, study)
      return { components: [heating, { id: 'hot-water', kind: 'THERMODYNAMIC_WATER_HEATER', system: heaters, start: tank }], state }
    } }
}

/** Whether all that both zones share is this machine, electric heaters, and water heaters that each zone uses by its floor area (AMB-347). */
function onlySharesRead(reading: Reading, generation: XmlNode, water: readonly XmlNode[], electric: readonly XmlNode[]): boolean {
  const others = [...reading.sharing?.generations ?? []].filter(item => item !== generation && !electric.includes(item))
  return reading.sharing?.plant === undefined && (!others.length || dividedByTaps(reading, water, others))
}
