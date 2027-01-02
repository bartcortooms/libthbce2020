// Offices with fan coils, heated floors, radiators and electric heaters on several circuits in a study file, behind machines on outdoor air that may also warm a tank, with the coils of the ventilation unit (AMB-422 to AMB-425 and AMB-676).
import type { CircuitsOfUnit, OfficeAirWaterCircuits, OfficeCommonPipes, OfficeElectricOfPart, OfficeFanCoil, OfficeFloorOfPart, OfficeRadiatorsOfPart, OfficeRoomEmitter, OfficeSuppliedAir, OfficeWarmCircuit } from './method/simulation/office-circuits.js'
import type { CoolingCircuit } from './method/core/thermal-model/cooling-pipes.js'
import type { BoilerAtTank, OfficeMachineTank } from './method/simulation/office-one-machine.js'
import { coolingProgrammeOf, modeOf, modes } from './rsee-air-units.js'
import { coldWaterOf, commonPipesOf } from './rsee-cooled-floor.js'
import { constantWaterOf } from './rsee-constant-water.js'
import { circuitOf, neededC } from './rsee-energy.js'
import { auxiliariesOf, auxiliariesOfCooling, compressorIn, generationOf, heaterName, limitsOf, positive, spatialClasses, tanksOf, temporalControlOf, type Reading } from './rsee-equipment.js'
import { heatingPerformance } from './rsee-heat-pump.js'
import { kindOf, powerOf } from './rsee-heaters.js'
import { named } from './rsee-heating-pump.js'
import { branchOf } from './rsee-loop.js'
import { boilersBehind, machineOf as machineWithTankOf, plantWithTank, tankOf, withFilledCells, type PlantWithTank } from './rsee-office-machine.js'
import { names, readingOfPlant, servesOthers, waterOf, type NoteOfPlant } from './rsee-office-network.js'
import { factorOf, sharedPipesOf } from './rsee-shared-plant.js'
import { networksOnWater, warmedByWater } from './rsee-coils.js'
import { generationsBehindTaps } from './rsee-tanks.js'
import type { XmlNode } from './rsee-xml.js'

type Side = 'Chaud' | 'Froid'
/** What the readers of the parts add: common pipes by their id, and b of every pipe outside the rooms. */
interface Plant { readonly reading: Reading, readonly generation: XmlNode, readonly warm: Map<string, OfficeCommonPipes>, readonly cold: Map<string, OfficeCommonPipes>, readonly factors: Set<number | undefined> }

const machineName = 'Generateur_Thermodynamique_Elec_Autre', oneWayName = 'Generateur_Thermodynamique_Elec_NonReversible'
/** The fields that the record of a machine with one use writes without the end of its mode (AMB-680). */
const ofOneUse = new Set(['Id_Source_Amont', 'Statut_Donnee', 'Performance', 'Pabs', 'COR', 'Statut_Val_Pivot', 'Val_Cop', 'Val_Pabs', 'Lim_Theta', 'Theta_Max_Av', 'Theta_Min_Am', 'Valeur_Declaree_Defaut', 'Fonctionnement_Compresseur',
  'Statut_Fonctionnement_Continu', 'LRcontmin', 'CCP_LRcontmin', 'Statut_Taux', 'Taux', 'Typo_Emetteur'])
const ofHeating = (machine: XmlNode): XmlNode => ({ ...machine, children: machine.children.map(item => ofOneUse.has(item.name) ? { ...item, name: item.name + '_Ch' } : item) })
const fields = (pipes: { readonly heatedLengthM: number, readonly heatedLinearUWattsPerMK: number, readonly unheatedLengthM: number, readonly unheatedLinearUWattsPerMK: number }) =>
  ({ heatedLengthM: pipes.heatedLengthM, heatedLinearUWattsPerMK: pipes.heatedLinearUWattsPerMK, unheatedLengthM: pipes.unheatedLengthM, unheatedLinearUWattsPerMK: pipes.unheatedLinearUWattsPerMK })

/** A pipe outside the rooms has the b of its own record. One b must hold for all of them and for the machines. */
function noteFactor({ reading, factors }: Plant, node: XmlNode, { unheatedLengthM }: { readonly unheatedLengthM: number }) {
  if (unheatedLengthM > 0) factors.add(factorOf(reading, node))
}

function warmCircuitOf(plant: Plant, node: XmlNode | undefined): OfficeWarmCircuit | undefined {
  const { records } = plant.reading, read = node && records.number(node, 'Type_2nd') === 1 ? circuitOf(plant.reading, node, names) : undefined
  if (!read || !node) return undefined
  const pipes = fields(read.hydraulic.network)
  noteFactor(plant, node, pipes)
  return { ...waterOf(read), ...(pipes.heatedLengthM || pipes.unheatedLengthM ? { pipes } : {}) } as OfficeWarmCircuit
}
function coldCircuitOf(plant: Plant, node: XmlNode | undefined): CoolingCircuit | undefined {
  const circuit = coldWaterOf(plant.reading.records, node)
  if (circuit) noteFactor(plant, node!, circuit)
  return circuit
}

/** The pipes that the circuit shares with others: their id, nothing for none, or undefined when they are not read or lead to another generation. */
function commonOf(plant: Plant, emitter: XmlNode, side: Side): { readonly commonPipes?: string } | undefined {
  const { reading, generation } = plant, link = reading.records.number(reading.records.child(emitter, 'Distribution_Groupe_' + side), 'Id_Dist_1re')
  const found = side === 'Chaud' ? sharedPipesOf(reading, emitter, generation) as OfficeCommonPipes & { bufferThermalCoefficient: number } | 'NONE' | undefined : commonPipesOf(reading, emitter, generation, true)
  if (!found || found === 'NONE') return found && {}
  const id = (side === 'Chaud' ? 'warm-' : 'cold-') + link, { pumpControl, pumpPowerW } = found
  if (found.unheatedLengthM > 0) plant.factors.add('bufferFactor' in found ? found.bufferFactor : found.bufferThermalCoefficient)
  plant[side === 'Chaud' ? 'warm' : 'cold'].set(id, { id, ...fields(found), pumpControl, pumpPowerW })
  return { commonPipes: id }
}

const controls = [undefined, 'BY_HAND', 'NEVER_STOPS', 'STOPS_WITHOUT_NEED'] as const
/** The fans of an emitter, whose power and air count for all its units (AMB-262), with a modulated coil. */
function fansOf({ reading: { records } }: Plant, unit: XmlNode, cools: boolean): OfficeFanCoil['fans'] | undefined {
  const amount = (name: string) => records.amount(unit, name) ?? NaN, control = controls[records.number(unit, 'Gest_vcv') ?? 0], slow = control === 'NEVER_STOPS' && records.number(unit, 'I_spv') === 1
  const speeds = { highSpeedW: amount('P_VCV_gv'), middleSpeedW: amount('P_VCV_mv'), lowSpeedW: amount('P_VCV_pv'), ...(slow ? { veryLowSpeedW: amount('P_VCV_spv') } : {}),
    highSpeedM3PerHour: amount('Q_v_recirc_GV'), middleSpeedM3PerHour: amount('Q_v_recirc_MV'), lowSpeedM3PerHour: amount('Q_v_recirc_PV') }
  return control && Object.values(speeds).every(positive) && (!cools || records.number(unit, 'Id_Regul_Batt') === 0) ? { control, ...speeds } : undefined
}

function warmSideOf(plant: Plant, unit: XmlNode): OfficeFanCoil['heating'] {
  const { records } = plant.reading, spatialClass = spatialClasses[(records.number(unit, 'Classe_Variation_Spatiale_Chaud') ?? 0) - 1], temporalControl = temporalControlOf(records, unit, 'Chaud')
  const servedAreaRatio = records.number(unit, 'Rat_s_ch'), circuit = warmCircuitOf(plant, records.child(unit, 'Distribution_Groupe_Chaud')), common = commonOf(plant, unit, 'Chaud')
  if ((spatialClass !== 'B2' && spatialClass !== 'C') || !temporalControl || !positive(servedAreaRatio) || !circuit || !common || records.number(unit, 'Typologie_Emetteur_Chaud') !== 1 || records.number(unit, 'Rat_t_ch') !== 1) return undefined
  return { servedAreaRatio, spatialClass, temporalControl: temporalControl as NonNullable<OfficeFanCoil['heating']>['temporalControl'], circuit, ...common }
}
function coldSideOf(plant: Plant, unit: XmlNode): OfficeFanCoil['cooling'] {
  const { records } = plant.reading, temporalControl = temporalControlOf(records, unit, 'Froid'), servedAreaRatio = records.number(unit, 'Rat_s_fr')
  const circuit = coldCircuitOf(plant, records.child(unit, 'Distribution_Groupe_Froid')), common = commonOf(plant, unit, 'Froid')
  if (!temporalControl || !positive(servedAreaRatio) || !circuit || !common || records.number(unit, 'Typologie_Emetteur_Froid') !== 1 || records.number(unit, 'Classe_Variation_Spatiale_Froid') !== 2 || records.number(unit, 'Rat_t_fr') !== 1) return undefined
  return { servedAreaRatio, temporalControl: temporalControl as NonNullable<OfficeFanCoil['cooling']>['temporalControl'], circuit, ...common }
}
function fanCoilOf(plant: Plant, unit: XmlNode): OfficeFanCoil | undefined {
  const { records } = plant.reading, heats = records.number(unit, 'Is_emetteur_chaud') === 1, cools = records.number(unit, 'Is_emetteur_froid') === 1
  const fans = fansOf(plant, unit, cools), heating = heats ? warmSideOf(plant, unit) : undefined, cooling = cools ? coldSideOf(plant, unit) : undefined
  if (!fans || (heats && !heating) || (cools && !cooling) || !records.off(unit, 'Per_dos')) return undefined
  return { kind: 'FAN_COIL', ceilingBand: 'BELOW_4', fans, ...(heating && { heating }), ...(cooling && { cooling }) }
}

/** Row 3 of Tableau 85, of class A. */
function floorOf(plant: Plant, floor: XmlNode): OfficeFloorOfPart | undefined {
  const { records } = plant.reading, temporalControl = temporalControlOf(records, floor, 'Chaud'), backLossFraction = records.amount(floor, 'Per_dos') ?? 0, servedAreaRatio = records.number(floor, 'Rat_s_ch')
  const usual = ['Is_emetteur_chaud', 'Classe_Variation_Spatiale_Chaud', 'Rat_t_ch'].every(name => records.number(floor, name) === 1) && records.off(floor, 'Is_emetteur_froid', 'Gest_vcv')
  const circuit = warmCircuitOf(plant, records.child(floor, 'Distribution_Groupe_Chaud')), common = commonOf(plant, floor, 'Chaud')
  if (!usual || !temporalControl || !positive(servedAreaRatio) || backLossFraction >= 1 || !circuit || !common) return undefined
  return { kind: 'HEATED_FLOOR', servedAreaRatio, ceilingBand: 'BELOW_4', temporalControl, backLossFraction, circuit, ...common } as OfficeFloorOfPart
}

/** Radiators, in the words that they have behind a boiler (AMB-676). What blows warm air needs its fans. */
function radiatorsOf(plant: Plant, emitter: XmlNode): OfficeRadiatorsOfPart | undefined {
  const { records } = plant.reading, kind = kindOf(records, emitter), circuit = warmCircuitOf(plant, records.child(emitter, 'Distribution_Groupe_Chaud')), common = commonOf(plant, emitter, 'Chaud')
  if (!kind || kind.convectionCategory === 'AIR_HEATING' || !circuit || !common) return undefined
  const { convectionCategory, convectiveShare, spatialClass, ceilingBand, temporalControl, servedAreaRatio } = kind
  return { kind: 'RADIATORS', servedAreaRatio, convectionCategory, ...(convectiveShare === undefined ? {} : { convectiveShare }), spatialClass, ceilingBand, temporalControl, circuit, ...common } as OfficeRadiatorsOfPart
}

/** Electric heaters with a generation that heats nothing else. */
function electricOf({ reading: { records } }: Plant, emitter: XmlNode, source: XmlNode, shared: boolean): OfficeElectricOfPart | undefined {
  const kind = kindOf(records, emitter), power = powerOf(records, source)
  if (!kind || !power || shared || kind.presenceDetection !== 'NONE' || !records.off(emitter, 'Is_emetteur_froid', 'Gest_vcv')) return undefined
  const { convectionCategory, convectiveShare, spatialClass, ceilingBand, temporalControl, servedAreaRatio } = kind
  return { kind: 'ELECTRIC', servedAreaRatio, nominalPowerW: 1000 * power, convectionCategory, ...(convectiveShare === undefined ? {} : { convectiveShare }), spatialClass, ceilingBand, temporalControl } as OfficeElectricOfPart
}

const unitsIn = (records: Reading['records']) => records.list(records.zone, 'Ventilation_Mecanique_Collection', 'Ventilation_Mecanique')
/** AMB-658: the emitters in the outlets of ventilation units of types 3 and 4. They are the rooms that such a unit heats or cools with its air. */
export const roomsOfUnits = (records: Reading['records']) => {
  const byNeed = new Set(unitsIn(records).filter(unit => [3, 4].includes(records.number(unit, 'Type_Ventilation_Mecanique') ?? 0)).map(unit => records.number(unit, 'Index')))
  return records.list(records.group, 'Bouche_Conduit_Collection', 'Bouche_Conduit').filter(mouth => records.number(mouth, 'Type_Bouche_Conduit') === 1 && byNeed.has(records.number(mouth, 'Id_Systeme_Mecanique')))
    .flatMap(mouth => records.list(mouth, 'Emetteur_Collection', 'Emetteur'))
}
type SideOfAir<K extends 'heating' | 'cooling'> = NonNullable<OfficeSuppliedAir[K]>
function warmAirOf({ records }: Pick<Reading, 'records'>, node: XmlNode): SideOfAir<'heating'> | undefined {
  const servedAreaRatio = records.number(node, 'Rat_s_ch'), spatialClass = spatialClasses[(records.number(node, 'Classe_Variation_Spatiale_Chaud') ?? 0) - 1], temporalControl = temporalControlOf(records, node, 'Chaud')
  const isBlown = records.number(node, 'Rat_t_ch') === 1 && records.number(node, 'Typologie_Emetteur_Chaud') === 1 && (spatialClass === 'B2' || spatialClass === 'C')
  return isBlown && positive(servedAreaRatio) && temporalControl ? { servedAreaRatio, spatialClass, temporalControl } as SideOfAir<'heating'> : undefined
}
function coldAirOf({ records }: Pick<Reading, 'records'>, node: XmlNode): SideOfAir<'cooling'> | undefined {
  const servedAreaRatio = records.number(node, 'Rat_s_fr'), temporalControl = temporalControlOf(records, node, 'Froid')
  const isBlown = records.number(node, 'Rat_t_fr') === 1 && records.number(node, 'Typologie_Emetteur_Froid') === 1 && records.number(node, 'Classe_Variation_Spatiale_Froid') === 2
  return isBlown && positive(servedAreaRatio) && temporalControl ? { servedAreaRatio, temporalControl } as SideOfAir<'cooling'> : undefined
}
/** Its water, fans and pipes are those of the unit, so a fan or a loss of its own is not read. */
function suppliedAirOf(reading: Reading, node: XmlNode): OfficeSuppliedAir | undefined {
  const { records } = reading, heats = records.number(node, 'Is_emetteur_chaud') === 1, cools = records.number(node, 'Is_emetteur_froid') === 1
  const heating = heats ? warmAirOf(reading, node) : undefined, cooling = cools ? coldAirOf(reading, node) : undefined
  if (!(heats || cools) || (heats && !heating) || (cools && !cooling) || !records.off(node, 'Gest_vcv', 'Per_dos', 'Carac_Haut_Plafond', 'detection_presence')) return undefined
  return { kind: 'SUPPLIED_AIR', ceilingBand: 'BELOW_4', ...(heating && { heating }), ...(cooling && { cooling }) }
}

/** All emitters, or undefined when one is not read. */
function emittersOf(plant: Plant, emitters: readonly XmlNode[], all: readonly XmlNode[]): { readonly emitters: readonly OfficeRoomEmitter[], readonly sources: readonly XmlNode[] } | undefined {
  const { records } = plant.reading, sources: XmlNode[] = [], supplied = roomsOfUnits(records).map(node => suppliedAirOf(plant.reading, node))
  const read = emitters.map((emitter): OfficeRoomEmitter | undefined => {
    if (!records.off(emitter, 'Carac_Haut_Plafond', 'detection_presence')) return undefined
    const source = generationOf(records, emitter, all), kind = records.number(emitter, 'Typologie_Emetteur_Chaud')
    if (source && source !== plant.generation) {
      sources.push(source)
      return electricOf(plant, emitter, source, sources.filter(item => item === source).length > 1)
    }
    return records.off(emitter, 'Gest_vcv') ? kind === 3 ? floorOf(plant, emitter) : radiatorsOf(plant, emitter) : fanCoilOf(plant, emitter)
  })
  return [...read, ...supplied].every(emitter => emitter !== undefined) ? { emitters: [...read, ...supplied] as OfficeRoomEmitter[], sources } : undefined
}

type ToUnits = Pick<OfficeAirWaterCircuits, 'airUnit' | 'otherAirUnits'>
/** The circuits of the coils of each unit in their order, nothing without any, or undefined when a coil has no circuit of its own on these machines. */
function airUnitsOf(plant: Plant): ToUnits | undefined {
  const { records } = plant.reading
  const units = unitsIn(records).filter(unit => warmedByWater(records, unit).length > 0 || !records.off(unit, 'Is_Prefroid'))
  // AMB-573: these pipes carry the heat of all groups of the unit, which no group alone can declare.
  if (units.length === 1 && units.some(servesOthers(records))) return {}
  if (units.some(servesOthers(records))) return undefined
  const [airUnit, ...otherAirUnits] = units.map(unit => circuitsOfUnit(plant, unit))
  if (!airUnit) return units.length ? undefined : {}
  return otherAirUnits.every(own => own !== undefined) ? { airUnit, ...(otherAirUnits.length ? { otherAirUnits: otherAirUnits as CircuitsOfUnit[] } : {}) } : undefined
}
function circuitsOfUnit(plant: Plant, unit: XmlNode): CircuitsOfUnit | undefined {
  const { reading: { records }, generation } = plant, own = (circuit: XmlNode) => records.number(circuit, 'Id_Gen') === records.number(generation, 'Index')
  const warmed = warmedByWater(records, unit), cooled = !records.off(unit, 'Is_Prefroid')
  const circuits = networksOnWater(records, unit), [node] = circuits, coldNode = records.child(unit, 'Distribution_CTA_Froid')
  // One circuit of warm water serves all that warms the air.
  const serves = circuits.length === 1 && node && own(node) && (['Is_Prechaud', 'Is_Antigel', 'Is_ChaudHR'] as const).every(name => warmed.some(own => own === name) === (records.number(node, name) === 1))
  const warm = warmed.length && serves ? warmCircuitOf(plant, node) : undefined, cold = cooled && coldNode && own(coldNode) ? coldCircuitOf(plant, coldNode) : undefined
  if ((warmed.length > 0 && !warm) || (cooled && !cold)) return undefined
  return { ...(warm && { warm }), ...(cold && { cold }) }
}

/** The sources of heat and of cold are outdoor air without ducts. */
function isOnOutdoorAir({ reading: { records }, generation }: Plant, machine: XmlNode, ends: readonly string[]) {
  const sources = records.list(generation, 'Source_Amont_Collection', 'Source_Amont')
  return ends.every(end => {
    const link = records.number(machine, 'Id_Source_Amont' + end), air = sources.find(item => link !== undefined && records.number(item, 'Index') === link)
    return records.number(air, 'Id_Fl_Amont') === 2 && records.number(air, 'Source_Amont_Air') === 1 && records.off(air, 'Pvent_Gaine')
  })
}

function coolingOf({ reading, generation }: Plant, machine: XmlNode, kind: typeof modes.coolingWater | typeof modes.coolingWaterBesideTank = modes.coolingWater): OfficeAirWaterCircuits['cooling'] {
  const mode = modeOf(reading.records, machine, kind), programming = coolingProgrammeOf(reading, generation)
  if (!mode || !programming) return undefined
  // The reader calls the side of the rooms indoor air. Here it is water.
  const { indoorAirTemperaturesC: meanWaterTemperaturesC, ...performance } = mode.performance as Record<string, unknown>
  return { restart: programming.kind, machine: { nominalCoolingPowerW: mode.power, performance: { ...performance, ...(meanWaterTemperaturesC ? { meanWaterTemperaturesC } : {}) }, ...auxiliariesOfCooling(reading, machine), ...mode.block } } as unknown as OfficeAirWaterCircuits['cooling']
}

/** W of the electric heaters that the cascade calls after the machines, or undefined when the other record is anything else (AMB-680). */
function backupOf({ reading: { records }, generation }: Plant, machine: XmlNode, heater: XmlNode): number | undefined {
  const count = records.number(heater, 'Rdim'), power = records.number(heater, 'Pmax'), first = records.number(machine, 'Idpriorite_Ch'), own = records.number(heater, 'Idpriorite_Ch')
  const isBehind = records.number(generation, 'Type_Priorite') === 2 && positive(first) && positive(own) && own > first
  return heater.name === heaterName && records.number(heater, 'Id_Fou_Gen') === 1 && isBehind && positive(count) && Number.isInteger(count) && positive(power) ? 1000 * count * power : undefined
}
/** A machine on outdoor air that warms water: number 1 of Tableau 146 for the reversible ones, and of Tableau 145 for a machine with one use, which is then heating. Its fields get the names of the others. */
function onOutdoorAirAndWater(records: Reading['records'], machine: XmlNode | undefined, cooled: boolean): XmlNode | undefined {
  if (machine?.name === machineName) return records.number(machine, 'Sys_Thermo') === 1 ? machine : undefined
  const heats = machine?.name === oneWayName && !cooled && records.number(machine, 'Id_FouGen_Mod') === 1 && records.number(machine, 'Sys_Thermo_Ch') === 1
  return heats ? ofHeating(machine) : undefined
}
/** A second heater behind machines that also cool is calculated for several uses only (AMB-690 and AMB-691). */
const mayHaveSecond = ({ reading: { records } }: Plant, cooled: boolean) => !cooled || records.onCommonPlant === true;
/** The one record of machines in the generation, with the electric heaters behind it. */
function machineIn(plant: Plant, cooled: boolean): { readonly machine: XmlNode, readonly backup?: { readonly nominalPowerW: number } } | undefined {
  const { reading: { records }, generation } = plant, [first, second, ...others] = records.child(generation, 'Generateur_Collection')?.children ?? [], machine = onOutdoorAirAndWater(records, first, cooled)
  if (!machine || others.length || tanksOf(records, generation).length || !isOnOutdoorAir(plant, machine, cooled ? ['_Ch', '_Fr'] : ['_Ch'])) return undefined
  const nominalPowerW = second && mayHaveSecond(plant, cooled) ? backupOf(plant, machine, second) : undefined
  return second ? nominalPowerW === undefined ? undefined : { machine, backup: { nominalPowerW } } : { machine }
}
/** The machines, which are all alike. */
function machinesOf(plant: Plant, cooled: boolean): Pick<OfficeAirWaterCircuits, 'machine' | 'cooling' | 'backup'> | undefined {
  const { reading } = plant, { records } = reading, { machine, backup } = machineIn(plant, cooled) ?? {}, count = records.number(machine, 'Rdim')
  if (!machine || !positive(count) || !Number.isInteger(count)) return undefined
  const written = named(machine), heating = heatingPerformance(records, written), idleRatio = auxiliariesOf(reading, machine, '_Ch'), compressor = compressorIn(records, machine, '_Ch', 'Valeur_Declaree_Defaut_Ch'), limits = limitsOf(records, written, '_Ch')
  const cooling = cooled ? coolingOf(plant, machine) : undefined
  if (!heating || !idleRatio || !compressor || !limits || (cooled && !cooling)) return undefined
  return { machine: { identicalMachines: count, idleRatio, compressor, limits, ...heating } as unknown as OfficeAirWaterCircuits['machine'], ...(backup && { backup }), ...(cooling && { cooling }) }
}

/** What stands behind machines that warm a tank: electric heaters for the rooms (AMB-690), gas boilers for the rooms and the tank (AMB-691), or nothing. Undefined when it is not calculated. */
function behindTank(plant: Plant, found: PlantWithTank, cooled: boolean): { readonly backup: Pick<OfficeAirWaterCircuits, 'backup'>, readonly atTank?: BoilerAtTank } | undefined {
  const boilers = boilersBehind(plant.reading, found), backup = heatersBehind(plant, found.machine, cooled)
  if (boilers === 'NONE') return backup && { backup }
  return boilers && mayHaveSecond(plant, cooled) ? { backup: { backup: { boiler: boilers.boiler } }, atTank: boilers.atTank } : undefined
}
/** AMB-690: the electric heaters of the rooms behind such machines, or nothing. Undefined when something else stands there. */
function heatersBehind(plant: Plant, machine: XmlNode, cooled: boolean): Pick<OfficeAirWaterCircuits, 'backup'> | undefined {
  const [heater, ...others] = plant.reading.records.child(plant.generation, 'Generateur_Collection')?.children ?? []
  if (!heater) return {}
  const nominalPowerW = others.length || !mayHaveSecond(plant, cooled) ? undefined : backupOf(plant, machine, heater)
  return nominalPowerW === undefined ? undefined : { backup: { nominalPowerW } }
}
type Made = Pick<OfficeAirWaterCircuits, 'machine' | 'cooling' | 'backup'> & { readonly hotWater?: OfficeMachineTank }
/** The same for machines that warm a tank, with that tank. The taps of no other group are behind it. */
function machinesWithTank(plant: Plant, cooled: boolean, note: NoteOfPlant): Made | undefined {
  const { reading, generation } = plant, { records } = reading, found = plantWithTank(records, generation, cooled, true), behind = found && behindTank(plant, found, cooled)
  if (!found || !behind || records.others().some(other => generationsBehindTaps({ records: other }).includes(records.number(generation, 'Index')))) return undefined
  // The tank of a common plant may have the taps of another use alone.
  const isForOthers = records.onCommonPlant && !generationsBehindTaps({ records }).includes(records.number(generation, 'Index'))
  const machine = machineWithTankOf(reading, found.machine), hotWater = isForOthers ? undefined : tankOf(reading, found, behind.atTank), cooling = cooled ? coolingOf(plant, withFilledCells(records, found.machine, note), modes.coolingWaterBesideTank) : undefined
  if (!machine || (!hotWater && !isForOthers) || (cooled && !cooling)) return undefined
  // Each of the equal tanks has its own machines.
  const identicalMachines = records.number(found.machine, 'Rdim')! * records.number(found.tank, 'nb_assembl')!
  const { hotWater: ofTank, ...ofRooms } = machine as typeof machine & { readonly hotWater?: unknown }
  return { machine: { identicalMachines, ...ofRooms, ...(hotWater && { hotWater: ofTank }) } as unknown as OfficeAirWaterCircuits['machine'], ...(hotWater && { hotWater }), ...behind.backup, ...(cooling && { cooling }) }
}

/** The water of the machines follows what the circuits need, or has one temperature. Below what they need the text does not allow that (Eq. 983). */
function waterControlOf({ reading, generation }: Plant, emitters: readonly XmlNode[], { airUnit }: ToUnits): Pick<OfficeAirWaterCircuits, 'constantWaterC'> | undefined {
  const { records } = reading, constantWaterC = constantWaterOf(reading, generation)
  if (constantWaterC === undefined) return records.number(generation, 'Type_Gestion_Chaud_Gen') === 2 ? {} : undefined
  const needed = emitters.map(emitter => records.child(emitter, 'Distribution_Groupe_Chaud')).filter(node => node && records.number(node, 'Type_2nd') === 1).map(node => neededC(records, node) ?? Infinity)
  return !airUnit?.warm && constantWaterC >= Math.max(...needed) ? { constantWaterC } : undefined
}

/** The generation that warms the water of the first emitter with a circuit, or that of the coil of a unit that heats the rooms. */
function generationOfWater(records: Reading['records'], emitters: readonly XmlNode[], all: readonly XmlNode[]) {
  const branch = emitters.filter(item => records.number(records.child(item, 'Distribution_Groupe_Chaud'), 'Type_2nd') === 1).map(item => branchOf(records, item, records.building)?.branch).find(item => item !== undefined)
  const pipes = branch ?? (roomsOfUnits(records).length ? unitsIn(records).flatMap(unit => records.list(unit, 'Distribution_CTA_Chaud_Collection', 'Distribution_CTA_Chaud'))[0] : undefined)
  return pipes && all.find(item => records.number(item, 'Index') === records.number(pipes, 'Id_Gen'))
}

const heatsWithAir = (emitter: OfficeRoomEmitter) => emitter.kind === 'SUPPLIED_AIR' && emitter.heating !== undefined, coolsWithAir = (emitter: OfficeRoomEmitter) => emitter.kind === 'SUPPLIED_AIR' && emitter.cooling !== undefined
/** Whether a unit that heats or cools the rooms has water for it. */
const hasWater = (emitters: readonly OfficeRoomEmitter[], { airUnit }: ToUnits) =>
  (!emitters.some(heatsWithAir) || airUnit?.warm !== undefined) && (!emitters.some(coolsWithAir) || airUnit?.cold !== undefined)

const coolsWithWater = (emitter: OfficeRoomEmitter) => coolsWithAir(emitter) || (emitter.kind === 'FAN_COIL' && emitter.cooling !== undefined)

/** The machines with everything behind them, or undefined when something in it is not calculated. */
function behindMachines(plant: Plant, nodes: readonly XmlNode[], all: readonly XmlNode[], note: NoteOfPlant) {
  const { records } = plant.reading, cooled = !records.off(records.group, 'Is_Climatise')
  const made: Made | undefined = tanksOf(records, plant.generation).length ? machinesWithTank(plant, cooled, note) : machinesOf(plant, cooled), read = made && emittersOf(plant, nodes, all), toUnits = read && airUnitsOf(plant)
  const water = toUnits && waterControlOf(plant, nodes, toUnits)
  return made && read && toUnits && water && hasWater(read.emitters, toUnits) && cooled === read.emitters.some(coolsWithWater) ? { made, read, toUnits, water } : undefined
}

/** What heats and cools these rooms and the generations that it is, or undefined when something in it is not calculated. */
export function officeCircuitsOf(records: Reading['records'], restart: OfficeAirWaterCircuits['restart'] | undefined, note: NoteOfPlant): { readonly heating: OfficeAirWaterCircuits, readonly hotWater?: OfficeMachineTank, readonly generations: readonly XmlNode[] } | undefined {
  const { reading, tell } = readingOfPlant(records)
  const all = records.list(records.input, 'Generation_Collection', 'Generation'), nodes = records.list(records.group, 'Emetteur_Collection', 'Emetteur'), generation = generationOfWater(records, nodes, all)
  const place = records.number(generation, 'Pos_Gen')
  if (!generation || !restart || (place !== 0 && place !== 1)) return undefined
  // Inside the heated rooms the machines have no b, and that of the pipes counts alone.
  const plant: Plant = { reading, generation, warm: new Map(), cold: new Map(), factors: new Set(place === 0 ? [factorOf(reading, generation)] : []) }
  const found = behindMachines(plant, nodes, all, note), [bufferFactor = place === 1 ? 1 : undefined] = plant.factors
  if (!found || plant.factors.size > 1 || bufferFactor === undefined) return undefined
  tell(note)
  const { made: { hotWater, ...machines }, read, toUnits, water } = found, commonPipes = { ...(plant.warm.size ? { warm: [...plant.warm.values()] } : {}), ...(plant.cold.size ? { cold: [...plant.cold.values()] } : {}) }
  return { generations: [generation, ...read.sources], ...(hotWater && { hotWater }), heating: { kind: 'AIR_TO_WATER_CIRCUITS', restart, ...machines, ...water, ...(place === 1 ? { location: 'HEATED_VOLUME' } : {}), ...(bufferFactor === 1 ? {} : { bufferFactor }), emitters: read.emitters,
    ...(Object.keys(commonPipes).length ? { commonPipes } : {}), ...toUnits } }
}
