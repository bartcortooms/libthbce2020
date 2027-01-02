// Offices with one machine on outdoor air in a study file: it warms the water of a floor and that of the taps, and cools the floor if the offices are cooled (AMB-415 to AMB-419).
import type { OfficeHeatedFloor } from './method/simulation/office-dh.js'
import type { OfficeGasBoiler } from './method/simulation/office-boiler.js'
import type { BoilerAtTank, OfficeAirWaterMachine, OfficeFloorCooling, OfficeMachineTank } from './method/simulation/office-one-machine.js'
import { coolingProgrammeOf, modeOf, modes } from './rsee-air-units.js'
import { boilerValues } from './rsee-boiler.js'
import { circuitOf as coolingCircuitOf, commonPipesOf } from './rsee-cooled-floor.js'
import { circuitOf } from './rsee-energy.js'
import { auxiliariesOf, auxiliariesOfCooling, backupControlOf, compressorIn, limitsOf, positive, tables, tankControlOf, tanksOf, temporalControlOf, type Reading } from './rsee-equipment.js'
import { coolingPump, heatingPerformance, sharedPump, waterPerformance } from './rsee-heat-pump.js'
import { names, readingOfPlant, waterOf, type NoteOfPlant } from './rsee-office-network.js'
import { tapsOf } from './rsee-office-water.js'
import type { Records } from './rsee-records.js'
import { orderOf, secondOf, secondTankOf } from './rsee-shared-pump.js'
import { factorOf, sharedPipesOf } from './rsee-shared-plant.js'
import { generationsBehindTaps, tankValues } from './rsee-tanks.js'
import type { XmlNode } from './rsee-xml.js'

export interface OfficeMachine { readonly heating: OfficeAirWaterMachine, readonly heatingEmitter: OfficeHeatedFloor, readonly hotWater: OfficeMachineTank }
/** A generation with its one tank and the machine that warms it. */
export interface PlantWithTank { readonly generation: XmlNode, readonly machine: XmlNode, readonly tank: XmlNode }
interface Plant extends PlantWithTank { readonly floor: XmlNode, readonly cooled: boolean }

/** Whether it heats rooms and a tank, and can cool if it has to. `Rdim` counts the same machines. */
function isTheMachine(records: Records, machine: XmlNode, cooled: boolean) {
  const cools = machine.name === coolingPump && records.number(machine, 'Sys_Thermo_ts') === 1, heats = machine.name === sharedPump && records.number(machine, 'Sys_Thermo_ds') === 1
  return (cools || (heats && !cooled)) && positive(records.number(machine, 'Rdim')) && Number.isInteger(records.number(machine, 'Rdim'))
}
/** How many equal tanks. Machines of one use alone are calculated with one tank (AMB-677). */
const tanksAlike = (records: Records, tank: XmlNode) => { const count = records.number(tank, 'nb_assembl'); return count !== undefined && Number.isInteger(count) && count > 0 && (count === 1 || records.onCommonPlant) ? count : undefined }
const isPlain = (records: Records, tank: XmlNode) => tanksAlike(records, tank) !== undefined && records.number(tank, 'Id_Fou_Sto') === 3 &&
  records.off(tank, 'Type_accumulateur_ECS', 'Is_Retour_Boucle_Separe', 'qv_prim_ECS', 'Pw_circ_prim_ECS', 'Pw_circ_prim_RB')
/** The one source is outdoor air without ducts. */
function isOnOutdoorAir(records: Records, generation: XmlNode, machine: XmlNode) {
  const link = records.number(machine, 'Id_Source_Amont'), [air, ...others] = records.list(generation, 'Source_Amont_Collection', 'Source_Amont')
  return !others.length && link !== undefined && records.number(air, 'Index') === link && records.number(air, 'Id_Fl_Amont') === 2 && records.number(air, 'Source_Amont_Air') === 1 && records.off(air, 'Pvent_Gaine')
}

/** The tank and the machine of a generation that has nothing else but the electric element of the tank. With `mayHaveHeaters` the caller reads what stands behind the machine for the rooms. */
export function plantWithTank(records: Records, generation: XmlNode, cooled: boolean, mayHaveHeaters = false): PlantWithTank | undefined {
  const [tank, ...tanks] = tanksOf(records, generation), sources = records.child(tank, 'Source_Ballon_Base_Collection')?.children ?? [], [machine] = sources
  if (!tank || tanks.length || sources.length !== 1 || !machine || (!mayHaveHeaters && records.any(generation, 'Generateur_Collection'))) return undefined
  return isTheMachine(records, machine, cooled) && isPlain(records, tank) && isOnOutdoorAir(records, generation, machine) && records.number(generation, 'Type_Gestion_Chaud_Gen') === 2 ? { generation, machine, tank } : undefined
}

/** One machine for everything in the building. */
function plantOf(records: Records): Plant | undefined {
  const all = records.list(records.input, 'Generation_Collection', 'Generation').filter(item => records.any(item, 'Generateur_Collection', 'Production_Stockage_ECS_Collection')), [generation] = all
  const [floor, ...emitters] = records.list(records.group, 'Emetteur_Collection', 'Emetteur'), cooled = !records.off(records.group, 'Is_Climatise')
  const found = all.length === 1 && generation && floor && !emitters.length ? plantWithTank(records, generation, cooled) : undefined
  return found && floor && records.number(found.machine, 'Rdim') === 1 ? { ...found, floor, cooled } : undefined
}

/** AMB-416: a floor for the whole area (row 3 of Tableau 85 and row 5 of Tableau 86, whose shares hold whatever the file writes). */
function floorOf(records: Records, { floor, cooled }: Plant): OfficeHeatedFloor | undefined {
  const is = (value: number, ...fields: string[]) => fields.every(name => records.number(floor, name) === value), temporalControl = temporalControlOf(records, floor, 'Chaud'), backLossFraction = records.amount(floor, 'Per_dos') ?? 0
  const heats = is(1, 'Is_emetteur_chaud', 'Classe_Variation_Spatiale_Chaud', 'Rat_s_ch', 'Rat_t_ch') && is(3, 'Typologie_Emetteur_Chaud')
  const cools = is(1, 'Is_emetteur_froid', 'Classe_Variation_Spatiale_Froid', 'Rat_s_fr', 'Rat_t_fr') && is(5, 'Typologie_Emetteur_Froid')
  if (!heats || (cooled && !cools) || !temporalControl || backLossFraction >= 1 || !records.off(floor, 'Gest_vcv', 'Carac_Haut_Plafond', 'detection_presence')) return undefined
  return { kind: 'HEATED_FLOOR', ceilingBand: 'BELOW_4', temporalControl, backLossFraction } as OfficeHeatedFloor
}

const lists = ['Performance_Fr', 'Pabs_Fr', 'COR_Fr'] as const, choices = ['Theta_Aval_Air_Eau_Fr', 'Theta_Amont_Air_Eau_Fr'] as const
/** AMB-418: the machine with the choice of temperatures that its cells have, when the choice that the file writes has cells without values. */
export function withFilledCells(records: Records, machine: XmlNode, note: NoteOfPlant): XmlNode {
  const cell = tables(records, machine, '_Fr', [5, 5], lists[0]), all = [0, 1, 2, 3, 4], { downstream, upstream } = modes.coolingWater.matrix.selections!
  const complete = (rows: readonly number[] = [], columns: readonly number[] = []) => rows.length > 0 && columns.length > 0 && rows.every(row => columns.every(column => cell(row, column)))
  const [aval, amont] = choices.map(name => (records.number(machine, name) ?? 0) - 1) as [number, number]
  if (records.number(machine, 'Statut_Donnee_Fr') !== 1 || complete(downstream[aval], upstream[amont])) return machine
  const filled = all.reduce((sum, row) => sum + all.filter(column => cell(row, column)).length, 0)
  const found = downstream.flatMap((rows, i) => upstream.map((columns, j) => ({ rows, columns, codes: [i + 1, j + 1] }))).find(({ rows, columns }) => complete(rows, columns) && rows.length * columns.length === filled)
  if (!found) return machine
  note('OFFICE_COOLING_CELLS')
  return { ...machine, children: machine.children.map(child => { const place = choices.findIndex(name => name === child.name); return place < 0 ? child : { ...child, text: String(found.codes[place]) } }) }
}

/** The circuit of the cold water has the place of the warm one, inside or around the machine. */
function coolingOf(reading: Reading, { generation, machine, floor }: Plant, note: NoteOfPlant): OfficeFloorCooling | undefined {
  const { records } = reading, mode = modeOf(records, withFilledCells(records, machine, note), modes.coolingWaterBesideTank), programming = coolingProgrammeOf(reading, generation), temporalControl = temporalControlOf(records, floor, 'Froid')
  const circuit = coolingCircuitOf(records, [floor], 1), [warm, cold] = ['Chaud', 'Froid'].map(side => records.number(records.child(floor, 'Distribution_Groupe_' + side), 'Id_Et'))
  if (!mode || ![1, 3].includes(mode.block.compressor.emitterTypology) || !programming || !temporalControl || !circuit || commonPipesOf(reading, floor, generation, false) !== 'NONE' || (circuit.unheatedLengthM > 0 && warm !== cold)) return undefined
  // The reader calls the side of the rooms indoor air. Here it is water.
  const { indoorAirTemperaturesC: meanWaterTemperaturesC, ...performance } = mode.performance as Record<string, unknown>
  return { restart: programming.kind, temporalControl, circuit,
    machine: { nominalCoolingPowerW: mode.power, performance: { ...performance, ...(meanWaterTemperaturesC ? { meanWaterTemperaturesC } : {}) }, ...auxiliariesOfCooling(reading, machine), ...mode.block } } as unknown as OfficeFloorCooling
}

export function machineOf(reading: Reading, machine: XmlNode): OfficeAirWaterMachine['machine'] | undefined {
  const { records } = reading, heating = heatingPerformance(records, machine), performance = waterPerformance(records, machine), idleRatio = auxiliariesOf(reading, machine, '_Ch')
  const compressor = compressorIn(records, machine, '_Ch', 'Statut_Fonct_Part_Ch'), limits = limitsOf(records, machine, '_Ch'), waterLimits = limitsOf(records, machine, '_Ecs')
  if (!heating || !performance || !idleRatio || !compressor || !limits || !waterLimits) return undefined
  return { idleRatio, compressor, limits, ...heating, hotWater: { limits: waterLimits, performance } } as unknown as OfficeAirWaterMachine['machine']
}

/**
 * AMB-691: the gas boilers behind machines that several uses share, and where they warm the water, in the tank of the machines or in one of their own. Read as for homes (AMB-228 and AMB-283).
 * 'NONE' without boilers, and undefined when they are not calculated.
 */
export function boilersBehind(reading: Reading, { generation, machine, tank }: PlantWithTank): 'NONE' | { readonly boiler: OfficeGasBoiler, readonly atTank: BoilerAtTank } | undefined {
  const { records } = reading, record = secondOf(records, tank)
  if (typeof record !== 'object') return 'NONE'
  const values = boilerValues(records, { generation, record }), control = backupControlOf(reading, tank), apart = records.number(tank, 'Type_prod_stockage') === 2, second = apart ? secondTankOf(records, tank) : undefined
  if (!records.onCommonPlant || records.any(generation, 'Generateur_Collection') || !values || !control || !orderOf(reading, machine, record) || (apart && !second?.standingLossCoefficient)) return undefined
  const { zone, sensorZone, relativeHeight: exchangerHeight, programming, hysteresis, heatedFraction } = control
  return {
    boiler: { kind: 'NATURAL_GAS_CONDENSING_BOILER', fuel: 'NATURAL_GAS', technology: 'CONDENSING', count: records.number(tank, 'nb_assembl')! * records.number(record, 'Rdim')!, location: records.number(generation, 'Pos_Gen') === 1 ? 'HEATED_VOLUME' : 'UNHEATED', ...values.generator } as unknown as OfficeGasBoiler,
    atTank: { zone, sensorZone, exchangerHeight, programming, hysteresis, ...(second ? { ownTank: { volumeL: second.volume, loss: lossOf(second), maximumTemperatureC: records.number(tank, 'Theta_Max_appoint') } } : { heatedFraction: heatedFraction.fraction ?? 0.5 }) } as unknown as BoilerAtTank
  }
}
const lossOf = ({ standingLossStatus, standingLossCoefficient }: NonNullable<ReturnType<typeof tankValues>>) => ({ status: standingLossStatus === 'JUSTIFIED' ? 'JUSTIFIED' : 'CERTIFIED', wattsPerKelvin: standingLossCoefficient })

/** AMB-417: the tank with its second heater, and the taps behind it. `boiler`: where boilers warm it. */
export function tankOf(reading: Reading, { generation, tank }: PlantWithTank, boiler?: BoilerAtTank): OfficeMachineTank | undefined {
  const { records } = reading, [emitter, ...others] = records.list(records.group, 'Emetteur_ECS_Collection', 'Emetteur_ECS'), [behind] = generationsBehindTaps({ records }), walls = tankValues({ records }, tank)
  const taps = emitter && !others.length && behind !== undefined && behind === records.number(generation, 'Index') ? tapsOf(records, emitter) : undefined, control = tankControlOf(reading, tank, 'office', boiler !== undefined)
  if (!taps || !control || !walls?.standingLossCoefficient || !(boiler ? [1, 2] : [0, 1]).includes(records.number(tank, 'Type_prod_stockage') ?? -1)) return undefined
  const { element, relativeHeight: exchangerHeight, controller: { baseSensorZone, ...controller } } = control
  const { zone, sensorZone, relativeHeight, programming, hysteresis, nominalPowerW, heatedFraction } = element ?? {} as NonNullable<typeof element>
  const count = records.number(tank, 'nb_assembl')!
  return { kind: 'TANK_OF_THE_MACHINE', ...(count > 1 && { count }), volumeL: walls.volume, loss: lossOf(walls), ...(boiler && { boiler }),
    maximumTemperatureC: records.amount(tank, 'Theta_Max'), exchangerHeight, controller: { sensorZone: baseSensorZone, ...controller },
    ...(element ? { element: { nominalPowerW, zone, sensorZone, relativeHeight, programming, hysteresis, heatedFraction: heatedFraction.fraction ?? 0.5 } } : {}), ...taps } as unknown as OfficeMachineTank
}

/** Where the machine stands. */
function placeOf(reading: Reading, generation: XmlNode): Pick<OfficeAirWaterMachine, 'location' | 'bufferFactor'> | undefined {
  const place = reading.records.number(generation, 'Pos_Gen'), bufferFactor = place === 0 ? factorOf(reading, generation) : undefined
  if (place === 1) return { location: 'HEATED_VOLUME' }
  return bufferFactor === undefined ? undefined : { location: 'UNHEATED', ...(positive(1 - bufferFactor) ? { bufferFactor } : {}) }
}

/** The circuit of the warm water, without pipes that it shares with others. One b holds for the place of the machine and that of the pipes, those of the cold water too. */
function warmCircuitOf(reading: Reading, { generation, floor }: Plant, { location, bufferFactor = 1 }: Pick<OfficeAirWaterMachine, 'location' | 'bufferFactor'>, coldPipesOutside: boolean): OfficeAirWaterMachine['floor'] | undefined {
  const { records } = reading, node = records.child(floor, 'Distribution_Groupe_Chaud'), read = node && records.number(node, 'Type_2nd') === 1 ? circuitOf(reading, node, names) : undefined
  if (!read || sharedPipesOf(reading, floor, generation) !== 'NONE') return undefined
  const { heatedLengthM, heatedLinearUWattsPerMK, unheatedLengthM, unheatedLinearUWattsPerMK } = read.hydraulic.network, outside = unheatedLengthM > 0 || coldPipesOutside
  if (outside && (location !== 'UNHEATED' || !node || factorOf(reading, node) !== bufferFactor)) return undefined
  return { ...waterOf(read), ...(heatedLengthM || unheatedLengthM ? { pipes: { heatedLengthM, heatedLinearUWattsPerMK, unheatedLengthM, unheatedLinearUWattsPerMK } } : {}) } as unknown as OfficeAirWaterMachine['floor']
}

/** The floor, the machine and its tank, or undefined when the file has something else or a value that is not calculated. */
export function officeMachineOf(records: Records, restart: OfficeAirWaterMachine['restart'] | undefined, note: NoteOfPlant): OfficeMachine | undefined {
  const { reading, tell } = readingOfPlant(records), plant = plantOf(records), heatingEmitter = plant && floorOf(records, plant)
  if (!plant || !heatingEmitter || !restart) return undefined
  const machine = machineOf(reading, plant.machine), hotWater = tankOf(reading, plant), cooling = plant.cooled ? coolingOf(reading, plant, note) : 'NONE', place = placeOf(reading, plant.generation)
  if (!machine || ![1, 3].includes(machine.compressor.emitterTypology) || !hotWater || !cooling || !place) return undefined
  const floor = warmCircuitOf(reading, plant, place, cooling !== 'NONE' && cooling.circuit.unheatedLengthM > 0)
  if (!floor) return undefined
  tell(note)
  return { heatingEmitter, hotWater, heating: { kind: 'AIR_TO_WATER', restart, machine, ...place, floor, ...(cooling === 'NONE' ? {} : { cooling }) } }
}
