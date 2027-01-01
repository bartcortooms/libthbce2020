// Gas or wood boilers of offices and teaching in a study file: the radiators, the coil of the ventilation unit, and the hot water with or without a tank (AMB-650).
import type { OfficeBoiler, OfficeBoilerHeating, OfficeBoilerTank, OfficeWaterOfBoiler } from './method/simulation/office-boiler.js'
import { boilerValues } from './rsee-boiler.js'
import { constantWaterOf } from './rsee-constant-water.js'
import { neededC } from './rsee-energy.js'
import { tankControlOf, tanksOf, type Reading } from './rsee-equipment.js'
import { branchOf } from './rsee-loop.js'
import { coilOf, radiatorsOf, readingOfPlant, type NoteOfPlant } from './rsee-office-network.js'
import { tapsOf } from './rsee-office-water.js'
import { condenses } from './rsee-shared-boiler.js'
import { factorOf } from './rsee-shared-plant.js'
import { generationsBehindTaps, tankValues } from './rsee-tanks.js'
import type { Records } from './rsee-records.js'
import { fuelOf, isWoodBoiler, woodBoilerValues } from './rsee-wood-boiler.js'
import type { XmlNode } from './rsee-xml.js'

export interface BoilersOfOffices { readonly heating: OfficeBoilerHeating, readonly generation: XmlNode, /** Absent when something else makes the hot water. */ readonly hotWater?: OfficeWaterOfBoiler }

/** The record of the only boilers of a generation, beside the rooms or under the tank that they warm. */
function recordOf(records: Records, generation: XmlNode): { readonly record: XmlNode, readonly tank?: XmlNode } | undefined {
  const own = records.child(generation, 'Generateur_Collection')?.children ?? [], tanks = tanksOf(records, generation), [tank] = tanks
  if (own.length === 1 && !tanks.length && own[0]!.name === 'Generateur_Combustion') return { record: own[0]! }
  const sources = records.child(tank, 'Source_Ballon_Base_Collection')?.children ?? [], [record] = sources
  return !own.length && tank && tanks.length === 1 && record?.name === 'Source_Ballon_Base_Combustion' && sources.length === 1 && !records.any(tank, 'Source_Ballon_Appoint_Collection') &&
    records.number(tank, 'Type_prod_stockage') === 0 && records.number(tank, 'Id_Fou_Sto') === 3 ? { record, tank } : undefined
}

/** The boilers in the words of the declaration, with °C of their water while they make hot water. Id_Fou_Gen_1 is 1 for heating alone and 4 for hot water too. */
function boilerIn(records: Records, generation: XmlNode, record: XmlNode, count: number): { readonly boiler: OfficeBoiler, readonly waterC: number } | undefined {
  const place = records.number(generation, 'Pos_Gen'), wood = isWoodBoiler(records, record), gas = condenses(records, record) && records.number(record, 'Combustible_Gaz') === 0
  if ((!wood && !gas) || ![1, 4].includes(records.number(record, 'Id_Fou_Gen_1') ?? 0) || !Number.isInteger(count) || count < 1 || !records.off(record, 'Is_Cogeneration') || (place !== 0 && place !== 1)) return undefined
  const forRoomsAlone = records.number(record, 'Id_Fou_Gen_1') === 1, values = wood ? woodBoilerValues(records, generation, record, forRoomsAlone) : boilerValues(records, { generation, record, forRoomsAlone })
  if (!values) return undefined
  const kind = wood ? { kind: 'WOOD_BOILER', ...fuelOf(records, record) } : { kind: 'NATURAL_GAS_CONDENSING_BOILER', fuel: 'NATURAL_GAS', technology: 'CONDENSING' }
  return { waterC: values.ecsOperatingWaterC, boiler: { ...kind, count, location: place === 1 ? 'HEATED_VOLUME' : 'UNHEATED', ...values.generator } as unknown as OfficeBoiler }
}

/** The taps of the group behind this generation, 'NONE' when they are behind another or there are none, or undefined when they are not calculated. */
function tapsBehind(records: Records, generation: XmlNode) {
  const emitters = records.list(records.group, 'Emetteur_ECS_Collection', 'Emetteur_ECS'), behind = generationsBehindTaps({ records }), index = records.number(generation, 'Index')
  // Boilers for the taps of other groups too are not calculated yet.
  if (records.others().some(other => generationsBehindTaps({ records: other }).includes(index))) return undefined
  if (!behind.includes(index)) return 'NONE'
  return emitters.length === 1 && emitters[0] && behind.length === 1 ? tapsOf(records, emitters[0]) : undefined
}

function tankIn(reading: Reading, tank: XmlNode, taps: NonNullable<ReturnType<typeof tapsOf>>): OfficeBoilerTank | undefined {
  const { records } = reading, walls = tankValues({ records }, tank), control = tankControlOf(reading, tank, 'office'), count = records.number(tank, 'nb_assembl'), loss = walls?.standingLossCoefficient
  if (!walls || !control || !count || !Number.isInteger(count)) return undefined
  const { relativeHeight: exchangerHeight, controller: { baseSensorZone, ...controller } } = control
  return { kind: 'TANK_OF_THE_BOILER', count, volumeL: walls.volume, maximumTemperatureC: records.amount(tank, 'Theta_Max'), exchangerHeight, controller: { sensorZone: baseSensorZone, ...controller },
    loss: loss === undefined ? { status: 'DEFAULT' } : { status: walls.standingLossStatus === 'JUSTIFIED' ? 'JUSTIFIED' : 'CERTIFIED', wattsPerKelvin: loss }, ...taps } as unknown as OfficeBoilerTank
}

/** The hot water of these boilers, 'NONE' when they make none, or undefined when it is not calculated. */
function waterOfBoilers(reading: Reading, generation: XmlNode, record: XmlNode, tank: XmlNode | undefined, boilerWaterC: number): OfficeWaterOfBoiler | 'NONE' | undefined {
  const { records } = reading, taps = tapsBehind(records, generation)
  // A tank without taps would lose heat that nobody asked for. That of a common plant has the taps of another use.
  if (taps === 'NONE') return tank && !records.onCommonPlant ? undefined : 'NONE'
  if (!taps || records.number(record, 'Id_Fou_Gen_1') !== 4) return undefined
  return tank ? tankIn(reading, tank, taps) : { kind: 'FROM_THE_BOILER', boilerWaterC, ...taps }
}

/** The generation behind these radiators, its boilers, and b of the space around them. */
function plantOf(reading: Reading, generations: readonly XmlNode[], [emitter, ...others]: readonly XmlNode[]) {
  const { records } = reading, branch = emitter && branchOf(records, emitter, records.building)?.branch, generation = branch && generations.find(item => records.number(item, 'Index') === records.number(branch, 'Id_Gen'))
  const found = generation && recordOf(records, generation), bufferFactor = records.number(generation, 'Pos_Gen') === 1 ? 1 : generation && factorOf(reading, generation)
  return others.length || !emitter || !generation || !found || bufferFactor === undefined ? undefined : { emitter, generation, bufferFactor, ...found }
}
type Plant = NonNullable<ReturnType<typeof plantOf>>

/** The boilers with the hot water that they make. Each of the equal tanks has its own boilers (Eq. 1960, AMB-228). */
function boilersAndWater(reading: Reading, { generation, record, tank }: Plant) {
  const { records } = reading, count = (records.number(record, 'Rdim') ?? 0) * (tank ? records.number(tank, 'nb_assembl') ?? 1 : 1), read = boilerIn(records, generation, record, count)
  const hotWater = read && waterOfBoilers(reading, generation, record, tank, read.waterC)
  return read && hotWater && { boiler: read.boiler, ...(hotWater === 'NONE' ? {} : { hotWater }) }
}

/** The circuits, with water that follows their need or has one temperature. Below what the radiators need the text does not allow that (Eq. 983). */
function circuitsBehind(reading: Reading, { emitter, generation, bufferFactor }: Plant) {
  const { records } = reading, radiators = radiatorsOf(reading, emitter, generation, bufferFactor), coil = coilOf(reading, generation), constantWaterC = constantWaterOf(reading, generation)
  if (!radiators || !coil) return undefined
  const circuits = { ...radiators, ...(coil === 'NONE' ? {} : { airUnit: coil }), ...(bufferFactor === 1 ? {} : { bufferFactor }) }
  if (constantWaterC === undefined) return records.number(generation, 'Type_Gestion_Chaud_Gen') === 2 ? circuits : undefined
  return coil === 'NONE' && constantWaterC >= (neededC(records, records.child(emitter, 'Distribution_Groupe_Chaud')) ?? Infinity) ? { ...circuits, constantWaterC } : undefined
}

/** The boilers that heat these radiators, or undefined when something in them is not calculated. */
export function boilersOfOffices(records: Records, generations: readonly XmlNode[], emitters: readonly XmlNode[], restart: OfficeBoilerHeating['restart'], note: NoteOfPlant): BoilersOfOffices | undefined {
  const { reading, tell } = readingOfPlant(records), plant = plantOf(reading, generations, emitters), read = plant && boilersAndWater(reading, plant), circuits = plant && circuitsBehind(reading, plant)
  if (!plant || !read || !circuits) return undefined
  const { boiler, ...hotWater } = read
  tell(note)
  return { generation: plant.generation, ...hotWater, heating: { kind: 'BOILER', restart, boiler, ...circuits } }
}
