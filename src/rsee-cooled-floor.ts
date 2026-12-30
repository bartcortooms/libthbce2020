// Floors of a study file that a heat pump on outdoor air cools with the water that also heats them (Annexe III §§8.2, 8.7 to 8.10 and 8.23, AMB-352).
import { coolingProgrammeOf, modeOf, modes } from './rsee-air-units.js'
import type { CoolingWithWater } from './method/simulation/cooling-with-water.js'
import type { Records } from './rsee-records.js'
import { auxiliariesOfCooling, fitsEmitters, positive, temporalControlOf, type Names, type Reading } from './rsee-equipment.js'
import { factorOf } from './rsee-shared-plant.js'
import type { XmlNode } from './rsee-xml.js'

const cools = (records: Records, emitter: XmlNode) => records.number(emitter, 'Is_emetteur_froid') === 1
/** Whether the group is cooled, and all emitters that cool are floors (row 5 of Tableau 86). */
export function coolsFloors(records: Records): boolean {
  const cold = records.list(records.group, 'Emetteur_Collection', 'Emetteur').filter(item => cools(records, item))
  return records.number(records.group, 'Is_Climatise') === 1 && cold.length > 0 && cold.every(item => records.number(item, 'Typologie_Emetteur_Froid') === 5)
}
/** What an emitter says about heat. Its cooling is read here, or refused if the group is not cooled by floors. */
export const withoutCold = (records: Records, emitter: XmlNode): XmlNode => !coolsFloors(records) ? emitter : ({ ...emitter, children: emitter.children.filter(({ name }) => name !== 'Is_emetteur_froid') })

function machineOf(reading: Reading, machine: XmlNode, air: number | undefined): CoolingWithWater['machine'] | undefined {
  const { records, blockers } = reading, mode = modeOf(records, machine, modes.coolingWater), source = records.number(machine, 'Id_Source_Amont_Fr')
  if (!mode || source === undefined || source !== air) return void blockers.add('HEAT_PUMP_VALUES')
  if (!fitsEmitters(reading, machine, '_Fr', [1, 3])) return undefined
  // The reader calls the side of the rooms indoor air. Here it is water.
  const { indoorAirTemperaturesC: meanWaterTemperaturesC, ...performance } = mode.performance as Record<string, unknown>
  return { nominalCoolingPowerW: mode.power, performance: { ...performance, ...(meanWaterTemperaturesC ? { meanWaterTemperaturesC } : {}) }, ...auxiliariesOfCooling(reading, machine), ...mode.block } as unknown as CoolingWithWater['machine']
}

const pumps = ['NO_PUMP', 'CONSTANT_SPEED', 'VARIABLE_CONSTANT_PRESSURE', 'VARIABLE_REDUCED_PRESSURE'] as const
const flows = [undefined, 'CONSTANT_CONTINUOUS', 'CONSTANT_INTERMITTENT', 'VARIABLE'] as const
const lengths = (records: Records, pipes: XmlNode, homes: number, inside: string, outside: string, u: readonly [string, string]) => {
  const [heatedLengthM, unheatedLengthM, heatedU, unheatedU] = [inside, outside, ...u].map(name => records.amount(pipes, name))
  if (heatedLengthM === undefined || (heatedLengthM && heatedU === undefined) || (unheatedLengthM && unheatedU === undefined)) return undefined
  return { heatedLengthM: heatedLengthM / homes, heatedLinearUWattsPerMK: heatedU ?? 0, unheatedLengthM: (unheatedLengthM ?? 0) / homes, unheatedLinearUWattsPerMK: unheatedU ?? 0 }
}

/** The temperature that the circuit keeps (Gest_2nd_Fr, p. 579): 1 that of its departure and 2 that of its return. The file also has a number for the other one, which has no effect. */
function waterOf(records: Records, circuit: XmlNode): CoolingWithWater['circuit']['temperatureControl'] | undefined {
  const law = records.number(circuit, 'Gest_2nd_Fr'), water = records.number(circuit, law === 1 ? 'Theta_Dep_Dim_Fr' : 'Theta_Ret_Dim_Fr')
  if (!positive(water)) return undefined
  return law === 1 ? { kind: 'CONSTANT_DEPARTURE', departureC: water } : law === 2 ? { kind: 'CONSTANT_RETURN', returnC: water } : undefined
}

/** Unequal homes differ from the mean home in the speed of their pumps and in when the least flow counts (AMB-208). */
function tooUnequal(records: Records, floors: readonly XmlNode[]): boolean {
  const parts = floors.map(item => records.number(item, 'Rat_s_fr') ?? 0)
  return Math.max(...parts) - Math.min(...parts) > 1e-4
}
/** The circuit of one home. `homes` is the number that the record describes together. */
export function circuitOf(records: Records, floors: readonly XmlNode[], homes: number): CoolingWithWater['circuit'] | undefined {
  const [first] = floors, circuit = records.child(first, 'Distribution_Groupe_Froid'), read = coldWaterOf(records, circuit, homes)
  return read?.flowControl === 'VARIABLE' && read.pumpPowerW + read.residualFlowM3PerHour > 0 && tooUnequal(records, floors) ? undefined : read
}
/** What one record of cold water says, for one of the homes. */
export function coldWaterOf(records: Records, circuit: XmlNode | undefined, homes = 1): CoolingWithWater['circuit'] | undefined {
  if (!circuit || records.number(circuit, 'Type_2nd') !== 1) return undefined
  const flowControl = flows[records.number(circuit, 'Mode_Reg_Debit_Fr') ?? 0], written = pumps[records.number(circuit, 'Gest_Circ_2nd_Fr') ?? -1], temperatureControl = waterOf(records, circuit)
  const [flow, power] = ['Qnom_Fr', 'Pcirculateur_Fr'].map(name => records.amount(circuit, name)), difference = records.number(circuit, 'Delta_Theta_Em_Dim_Fr')
  const residual = flowControl === 'VARIABLE' ? records.amount(circuit, 'Q2nd_Resid') ?? 0 : 0, pipes = lengths(records, circuit, homes, 'Lvc', 'Lhvc', ['Umoyen_Vc_Fr', 'Umoyen_Hvc_Fr'])
  if (!flowControl || !written || !temperatureControl || !pipes || !positive(flow) || power === undefined || difference === undefined || !(difference < 0)) return undefined

  // As with heating: a pump cannot change its speed with a flow that is constant.
  const pumpControl = written.startsWith('VARIABLE') && flowControl !== 'VARIABLE' ? 'CONSTANT_SPEED' : written
  return { flowControl, temperatureControl, nominalDifferenceK: difference, nominalFlowM3PerHour: flow / homes, residualFlowM3PerHour: residual / homes, pumpControl, pumpPowerW: power / homes, ...pipes }
}

/** The pipes between the machines and the homes, `NONE`, or undefined where values are missing. */
export function commonPipesOf(reading: Reading, floor: XmlNode, generation: XmlNode, shared: boolean): CoolingWithWater['commonPipes'] | 'NONE' | undefined {
  const { records } = reading, link = records.number(records.child(floor, 'Distribution_Groupe_Froid'), 'Id_Dist_1re')
  const branch = records.list(records.input, 'Distribution_Intergroupe_Froid_Collection', 'Distribution_Intergroupe_Froid').find(item => link !== undefined && records.number(item, 'Index') === link)
  if (!branch || records.number(branch, 'Id_Gen') !== records.number(generation, 'Index')) return undefined
  const type = records.number(branch, 'Type_Prim')
  if (type === 0 || (type === 2 && records.off(branch, 'Lvc_Prim', 'Lhvc_Prim', 'Pcirc_Prim_Fr'))) return 'NONE'
  const pipes = lengths(records, branch, 1, 'Lvc_Prim', 'Lhvc_Prim', ['Umoyen_Vc_Prim_Fr', 'Umoyen_Hvc_Prim_Fr']), pumpControl = pumps[records.number(branch, 'Gest_Circ_Prim_Fr') ?? -1]
  const pumpPowerW = records.amount(branch, 'Pcirc_Prim_Fr'), bufferFactor = pipes?.unheatedLengthM ? factorOf(reading, branch) : 1
  if (type !== 1 || !shared || !pipes || !pumpControl || pumpPowerW === undefined || bufferFactor === undefined) return undefined
  return { ...pipes, pumpControl, pumpPowerW: pumpControl === 'NO_PUMP' ? 0 : pumpPowerW, bufferFactor }
}

interface CooledFloors { readonly generation: XmlNode, readonly machine: XmlNode, readonly floors: readonly XmlNode[], readonly others: readonly XmlNode[]
  /** The homes that one record of a floor describes, and whether the machines serve all homes together. */
  readonly homes: number, readonly shared: boolean }
/** What the study says about cooling, or undefined after naming what is in the way. */
function cooledFloorsOf(reading: Reading, { generation, machine, floors, others, homes, shared }: CooledFloors): CoolingWithWater | undefined {
  const { records, blockers, mapped, approximated } = reading, [first] = floors as [XmlNode], temporalControl = temporalControlOf(records, first, 'Froid')
  const part = floors.reduce((sum, item) => sum + (records.number(item, 'Rat_s_fr') ?? 0), 0)
  const usual = part < 1 + 1e-3 && floors.every(item => cools(records, item) && records.number(item, 'Classe_Variation_Spatiale_Froid') === 1 && records.number(item, 'Rat_t_fr') === 1 && positive(records.number(item, 'Rat_s_fr')) &&
    records.off(item, 'Per_dos', 'Gest_vcv', 'Carac_Haut_Plafond'))
  if (!usual || !temporalControl || others.some(item => cools(records, item))) return void blockers.add('AIR_CONDITIONED')
  const own = machineOf(reading, machine, records.number(machine, 'Id_Source_Amont_Ch')), programming = coolingProgrammeOf(reading, generation)
  const circuit = circuitOf(records, floors, homes), commonPipes = commonPipesOf(reading, first, generation, shared)
  const [warm, cold] = ['Chaud', 'Froid'].map(side => records.number(records.child(first, 'Distribution_Groupe_' + side), 'Id_Et'))
  if (!circuit || !commonPipes || (circuit.unheatedLengthM > 0 && warm !== cold)) return void blockers.add('HEATING_CIRCUIT')
  if (!own || !programming) return undefined
  mapped.add('COOLED_FLOOR')
  if (part < 1 - 1e-3) approximated.add('PART_COOLED')
  return { machine: own, emitter: { kind: 'COOLED_FLOOR', ceilingBand: 'BELOW_4', temporalControl, backLossFraction: 0 } as CoolingWithWater['emitter'], programming: programming as CoolingWithWater['programming'], circuit, ...(commonPipes === 'NONE' ? {} : { commonPipes }) }
}

/** The heat pump of a floor that also cools it, with a year that starts without cooling (Eqs. 87 and 845). */
function alsoCooling<H extends { readonly installation: object, readonly start: { readonly thc: object } }>(heating: H, cooling: CoolingWithWater, { id, zoneId, groupId, generatorId, generationId }: Names) {
  const none = 'NONE', carry = { generatorId, generationId, remainingEnergy: 0 }
  return { ...heating, kind: 'REVERSIBLE_AIR_WATER_HEAT_PUMP', installation: { ...heating.installation, cooling },
    coolingLink: { kind: 'REVERSIBLE_AIR_WATER_HP_COOLING', systemId: id + '-cooling', zoneId, groupId, generatorId, generationId,
      dependencies: { heating: 'SAME_AIR_WATER_HEAT_PUMP', ventilation: none, recirculation: none, dehumidification: none, recoveredHeat: none } },
    start: { ...heating.start, thc: { ...heating.start.thc, cooling: { carry, effective: { utcDay: 0, authorized: false }, restartTarget: 100, undersizedHours: 0 } } } }
}

interface Heating { readonly id: string, readonly kind: string, readonly installation: object, readonly distribution: string, readonly start: { readonly thc: object, readonly dh: object } }
/** What cooling adds to such a heat pump: nothing if its floors do not cool, and undefined after naming what is in the way. */
export function coldSideOf(reading: Reading, floor: boolean, ids: Names, found: CooledFloors) {
  if (!floor || !coolsFloors(reading.records)) return { withCold: (heating: Heating): object => heating, equipment: {}, services: {}, words: floor ? 'Heat pump, heated floors and their circuit' : 'Heat pump, radiators and their circuit' }
  const cooling = cooledFloorsOf(reading, found)
  return cooling && { withCold: (heating: Heating): object => alsoCooling(heating, cooling, ids), equipment: { cooling: 'REVERSIBLE_AIR_WATER_HP_COOLING' }, services: { COOLING: 'heating' },
    words: 'Heat pump, floors that it heats and cools, and their circuits' }
}
