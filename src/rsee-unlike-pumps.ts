// AMB-431: homes of one group with heat pumps of different sorts in a study file, each with a tank of its own.
import type { XmlNode } from './rsee-xml.js'
import type { Records } from './rsee-records.js'
import { emittersBySort } from './rsee-shared-plant.js'
import { pipeOutside } from './rsee-water-pipes.js'
import { nameOfSort } from './rsee-tanks.js'
import { waterControlOf } from './rsee-constant-water.js'
import { generationOf, generationsOf, pipesOf, programmeOf, type HotWater, type Installed, type Names, type Reading, type SummerStudy } from './rsee-equipment.js'

interface Machine { readonly tank: XmlNode, readonly machine: XmlNode, readonly backup?: XmlNode }
interface Radiators { readonly radiators: XmlNode, readonly served: readonly (number | undefined)[], /** The homes that the record of the circuit describes. */ readonly described: number }
interface CircuitRead { readonly hydraulic: object, readonly generationControl: { readonly distributionMaximumC: number }, readonly unheatedBufferFactor: number }
type Water = HotWater['system'] & { readonly servesOutlets?: readonly number[], readonly partOfTanks?: number }
/** The parts of the reading that the Cep import has for one sort of heat pump. */
export interface PumpReading {
  readonly pumpOf: (records: Records, generation: XmlNode, homes: number) => Machine | undefined
  readonly radiatorsIn: (records: Records, circuits: readonly XmlNode[], homes: number) => Radiators | undefined
  readonly emittersOf: (reading: Reading, plant: { readonly radiators: XmlNode }, names: Names) => object | undefined
  readonly circuitOf: (reading: Reading, circuit: XmlNode, names: Names, homes: number, homeFlows?: readonly number[]) => CircuitRead | undefined
  readonly homeFlowsOf: (served: readonly (number | undefined)[]) => readonly number[] | undefined
  readonly neededC: (records: Records, circuit: XmlNode | undefined) => number | undefined
  readonly heatPumpOf: (reading: Reading, generation: XmlNode, machine: XmlNode, names: Names) => { readonly heating: object } | undefined
  readonly tankOf: (reading: Reading, plant: Machine, names: Names, carried: Record<string, unknown>) => object | undefined
  readonly backupOf: (reading: Reading, plant: Machine, names: Names) => { readonly nominalPowerW: number } | undefined
  readonly startsOf: (component: never, study: SummerStudy, names: Names) => object
}

/** One sort: its machine, its radiators and how many homes have it. */
interface Sort extends Machine, Radiators { readonly generation: XmlNode, readonly water: Water, readonly count: number, readonly area: number, readonly names: Names }

/** The sorts in the order of the generations, which is that of the tanks in the Th-D study. Undefined after naming what is in the way. */
function sortsIn(reading: Reading, names: Names, { system }: HotWater, { pumpOf, radiatorsIn }: PumpReading): readonly Sort[] | undefined {
  const { records, homes, blockers } = reading, generations = generationsOf(records), waters: readonly Water[] = [system, ...(system as { readonly others?: readonly Water[] }).others ?? []]
  // The Th-D study has named why it has no hot water.
  if (!system.emitter) return undefined
  const outlets = (system.emitter as { readonly outlets?: readonly { readonly homes: number }[] }).outlets ?? [], { circuits, electric } = emittersBySort(records)
  const partOf = (items: readonly XmlNode[]) => items.reduce((sum, item) => sum + (records.number(item, 'Rat_s_ch') ?? Number.NaN), 0)
  const sorts = generations.map((generation, i) => {
    const water = waters[i], count = (water?.servesOutlets ?? []).reduce((sum, place) => sum + (outlets[place]?.homes ?? Number.NaN), 0), behind = circuits.filter(item => generationOf(records, item, generations) === generation)
    const plant = pumpOf(records, generation, count), found = radiatorsIn(records, behind, count), name = nameOfSort(names.id, i)
    // One heat pump and one tank in each home on it.
    if (!water || !plant || !found || water.partOfTanks !== undefined || Math.abs((water.tanksPerHome ?? 0) * homes - count) > 1e-6) return undefined
    return { ...plant, ...found, generation, water, count, area: partOf(behind) / partOf(circuits), names: { ...names, id: name, generationId: name + '-generation', generatorId: name + '-heat-pump' } }
  })
  const each = circuits.every(item => generations.includes(generationOf(records, item, generations)!))
  return sorts.includes(undefined) || electric.length || !each || waters.length !== generations.length ? void blockers.add('UNLIKE_HEAT_PUMPS') : sorts as Sort[]
}

function programmeOfAll(reading: Reading, sorts: readonly Sort[], { neededC }: PumpReading) {
  const read = sorts.map(({ generation, radiators }) => programmeOf(reading, generation, neededC(reading.records, pipesOf(reading.records, radiators)), true)), [first] = read
  if (read.includes(undefined)) return undefined
  return read.every(item => item!.kind === first!.kind && item!.connection === first!.connection) ? first : void reading.blockers.add('HEATING_PROGRAMME')
}

/** The machines, tanks and circuit of one sort. The circuit is that of the mean home of the group. */
function installationOf(reading: Reading, sort: Sort, emitter: object, parts: PumpReading) {
  const { records, homes, blockers } = reading, { water, count, names, radiators, described, served, generation, machine } = sort
  const heatPump = parts.heatPumpOf(reading, generation, machine, names), storage = parts.tankOf(reading, sort, names, water.tank), backup = parts.backupOf(reading, sort, names)
  const circuit = parts.circuitOf(reading, pipesOf(records, radiators)!, names, described * homes / count, parts.homeFlowsOf(served)), own = parts.emittersOf(reading, { radiators }, names)
  const outsidePipe = pipeOutside(reading, water.servesOutlets) ?? void blockers.add('HOT_WATER_PIPES_OUTSIDE')
  if (!heatPump || !storage || !circuit || !own || !outsidePipe) return undefined
  const secondary = water.secondary as { readonly networkId: string }
  return { ...circuit, emitter: own, generationControl: waterControlOf(reading, generation, circuit.generationControl.distributionMaximumC),
    system: { kind: 'SINGLE_GROUP_SHARED_HP_WITH_INDIRECT_ECS_STORAGE', homes, tanks: count, emitter: { ...emitter, generationId: names.generationId, secondaryNetworkId: secondary.networkId },
      secondary: { ...secondary, outsidePipe }, storage, heatPump: { ...heatPump, heating: { ...heatPump.heating, identicalMachines: count } }, ...(backup ? { heatingBackup: { ...backup, nominalPowerW: count * backup.nominalPowerW } } : {}) } }
}

/** The heat pumps of all homes as one component, or undefined after naming what is in the way. */
export function unlikePumpsForYear(reading: Reading, names: Names, hotWater: HotWater, parts: PumpReading): Installed | undefined {
  const sorts = sortsIn(reading, names, hotWater, parts), programme = sorts && programmeOfAll(reading, sorts, parts)
  const read = sorts?.map(sort => installationOf(reading, sort, hotWater.system.emitter!, parts))
  if (!sorts || !programme || !read || read.includes(undefined)) return undefined
  reading.approximated.add('HEAT_PUMPS_OF_HOMES', sorts.length)
  const division = ({ area: servedAreaRatio, water: { servesOutlets } }: Sort) => ({ servedAreaRatio, servesOutlets }), [first, ...others] = read as NonNullable<typeof read[number]>[]
  const component = {
    id: 'heat-pump', kind: 'SHARED_AIR_WATER_HEAT_PUMP', distribution: 'DECLARED_TYPE1_RADIATOR_HYDRAULIC', ...first!,
    system: { ...first!.system, unlikeHomes: { ...division(sorts[0]!), heatPumps: others.map((item, i) => ({ ...item, ...division(sorts[i + 1]!) })) } }
  }
  return { programme, equipment: { heating: 'HEAT_PUMP_DOUBLE_SERVICE', domesticHotWater: 'HEAT_PUMP_DOUBLE_SERVICE' }, services: { HEATING: 'heat-pump', DOMESTIC_HOT_WATER: 'heat-pump' }, pipesOutside: true,
    described: ['Heat pumps of each sort of homes, with their emitters, circuits and tanks'],
    start: study => ({ components: [{ ...component, start: parts.startsOf(component as never, study, names) }] }) }
}
