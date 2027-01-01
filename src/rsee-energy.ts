// The Th-C part of a study file. The kinds of installation are radiators on an air/water heat pump which
// also heats the hot-water tank, alone or beside one electric emitter with its own generator (AMB-089),
// radiators on a gas boiler which also heats the water without a tank (rsee-boiler.ts), electric heaters with
// a heat pump water heater (rsee-heaters.ts), and a reversible air-to-air machine with such a water heater
// (rsee-air-units.ts).
//
// It starts from the Th-D study of `importRseeSummer` and puts the real heating and hot water in the place
// of its representations. Nothing is represented here: what is not read or not calculated is a blocker with
// a code, and a blocked house gets no declaration, so it can have no Cep.
import { isLaterPermit, groupsOf, zonesOf } from './rsee.js'
import { readPlant } from './rsee-coils.js'
import { Ledger } from './rsee-account.js'
import { supplyBeforeYear, leavesOutWinter } from './rsee-balanced.js'
import { panelsOf } from './rsee-panels.js'
import type { BuildingPhotovoltaicInstallation } from './method/core/generation/photovoltaic-field.js'
import { carParksOf } from './rsee-car-park.js'
import { liftsOf } from './rsee-lifts.js'
import type { CarParkInstallation } from './method/core/car-park.js'
import { prepareLifts, type LiftInstallation, type LiftZone } from './method/core/lifts.js'
import { Records } from './rsee-records.js'
import { alike, raisedBy } from './rsee-row.js'
import { meanHome } from './method/authoring/mean-home.js'
import type { XmlNode } from './rsee-xml.js'
import { waterControlOf } from './rsee-constant-water.js'
import { coolsFloors } from './rsee-cooled-floor.js'
import { floorAndRadiatorsIn, floors, mostlyRadiators, withRadiators } from './rsee-floor-and-radiators.js'
import { floorOfHome, heatingPumpIn, heatingPumpOf, toFloor } from './rsee-heating-pump.js'
import { hasPipesOutside, pipeOutside } from './rsee-water-pipes.js'
import type { RseeImportOptions } from './rsee.js'
import {
  emissionOf, extractPump, file, generationOf, generationsOf, heatersOf, Lines, pipesOf, positive, programmeOf, roomsAtStart, tankControlOf, tanksOf, type HotWater, type Installed, type Names, type Reading, type RseeEnergyNote, type SummerStudy
} from './rsee-equipment.js'
import { airUnitsOf } from './rsee-air-units.js'
import { heatsRoomsAndWater } from './rsee-air-and-water.js'
import { oneMachineOf } from './rsee-one-machine.js'
import { unlikeForYear, unlikeHomesIn } from './rsee-unlike-homes.js'
import { boilerForYear, boilerOfHomes, type BoilerOfHomes, type SummerBoiler } from './rsee-boiler.js'
import { fansBeside, placed } from './rsee-fans.js'
import { unlikePumpsForYear } from './rsee-unlike-pumps.js'
import { extractPumpOf, onExtractedAir } from './rsee-extract-pump.js'
import { machineOf, onOutdoorAir, wallsOf } from './rsee-heat-pump.js'
import { emittersBySort, factorOf, sharingBy } from './rsee-shared-plant.js'
import { heatersAndWaterOf } from './rsee-heaters.js'
import { airHeatingOf, onlyHeatsAir } from './rsee-air-heating.js'
import { asOneCircuit, electricBeside, electricKindsOf, type ElectricBeside } from './rsee-mixed-emitters.js'
import { waterSubstationOf } from './rsee-direct-substation.js'
import { describedBoiler, sharedBoilerForYear, sharedBoilerOf, type SharedBoiler } from './rsee-shared-boiler.js'
import { describedPump, sharedPumpForYear, sharedPumpOf, type SharedPump } from './rsee-shared-pump.js'
import { hasStove, stoveAndWaterOf } from './rsee-stove.js'
import { dividedInto, importRseeSummer, isFlats, labelOf, type RseeSummerCode, type RseeSummerImport, type RseeSummerNote, type Sharing } from './rsee-summer.js'
import type { StudyDeclaration } from './house.js'
import type { CeilingFanEnsembleComponent, SharedAirWaterHeatPumpComponent } from './method/composition/installation-graph.js'
import { isPermitDate, residentialEdition } from './method/core/regulatory/residential-edition.js'
import { hydronicMember, isRadiatorClass, type RadiatorsWithElectricEmitterInput, type DhSingleHydronicRadiatorEmitterInput } from './method/core/thermal-model/dh-heating-emission.js'
import { indirectHpStorageAmbient } from './method/core/thermal-model/dh-indirect-hp-storage.js'
import { resolveSiteHeatingCircuit } from './method/core/thermal-model/underfloor-hydraulic-hour.js'
import { prepareResidentialSharedHpConnectedHour } from './method/simulation/residential-shared-hp-connected-hour.js'

export type { RseeEnergyCode, RseeEnergyNote } from './rsee-equipment.js'

export interface RseeEnergyOptions extends RseeImportOptions {
  /** Date on which the permit was filed, as YYYY-MM-DD. Used only when the file holds none. */
  permitDepositDate?: string
}

export interface RseeEnergyImport {
  /** The Th-D import of the same house, with its own report. */
  readonly summer: RseeSummerImport
  /** A study for DH, final energy and Cep. Absent when `blockers` holds anything. */
  readonly declaration?: StudyDeclaration
  readonly mapped: readonly RseeEnergyNote[]
  readonly approximated: readonly RseeEnergyNote[]
  /** Why no Cep can be calculated for the declarations of this file. Includes the blockers of Th-D. */
  readonly blockers: readonly RseeEnergyNote[]
}

/** The records of the one installation which is carried. */
interface Plant {
  readonly generation: XmlNode, readonly tank: XmlNode, readonly machine: XmlNode, readonly backup?: XmlNode
  readonly radiators: XmlNode, readonly circuit: XmlNode, /** How many homes the record of the circuit describes. */ readonly described: number
  /** The part of the floor of each record of radiators. */ readonly served: readonly (number | undefined)[]
  readonly electric?: ElectricBeside
}

/** The shared heat pump on outdoor or extracted air with its tank, when that is what the generation holds. */
function pumpOf(records: Records, generation: XmlNode | undefined, homes: number) {
  const tanks = tanksOf(records, generation), sources = records.child(tanks[0], 'Source_Ballon_Base_Collection')?.children ?? []
  const machine = sources[0], heaters = heatersOf(records, generation, homes)
  if (!generation || tanks.length !== 1 || sources.length !== 1 || !(onOutdoorAir(records, generation, machine!) || onExtractedAir(records, generation, machine!)) || !heaters || heaters.length > 1 ||
      records.number(machine, 'Rdim') !== 1 || records.number(generation, 'Type_Priorite') !== 2 || records.number(generation, 'Pos_Gen') !== 1) return undefined
  return { tank: tanks[0]!, machine: machine!, ...(heaters[0] ? { backup: heaters[0] } : {}) }
}

/** One record for all homes (AMB-199) or one for each, all the same but for the part of the floor (AMB-208). */
const everyHomeAlike = (emitters: readonly XmlNode[], homes: number) => emitters.length === 1 || (emitters.length === homes && alike(emitters))

/** The radiators of the homes, and the electric emitters that may stand beside them. Undefined after naming that the file has others. `described` counts the homes on one record. */
function radiatorsAndHeaters({ records, blockers, homes }: Reading) {
  const { circuits, electric, emitters } = emittersBySort(records), found = radiatorsIn(records, circuits, homes)
  if (!found || emitters.length !== circuits.length + electric.length) return void blockers.add('HEATING_EMITTERS')
  return { ...found, electric }
}
function radiatorsIn(records: Records, circuits: readonly XmlNode[], homes: number) {
  const both = floorAndRadiatorsIn(records, circuits, homes)
  // The floor speaks for both, when they hang on the same pipes to one heat pump.
  if (both) return generationOf(records, both.floor, generationsOf(records)) === generationOf(records, both.radiators, generationsOf(records)) ? { radiators: both.floor, served: [], described: homes } : undefined
  const apart = everyHomeAlike(circuits, homes), radiators = apart ? circuits[0] : asOneCircuit(records, circuits)
  return radiators && { radiators, served: apart ? circuits.map(item => records.number(item, 'Rat_s_ch')) : [], described: apart ? homes / circuits.length : homes }
}

/** Whether the homes have heat pumps with a tank of more than one sort: each generation has one of its own. */
function unlikePumps(records: Records, generations: readonly XmlNode[]) {
  const machines = generations.map(item => records.child(tanksOf(records, item)[0], 'Source_Ballon_Base_Collection')?.children[0])
  return generations.length > 1 && generations.every((item, i) => machines[i] && (onOutdoorAir(records, item, machines[i]) || onExtractedAir(records, item, machines[i])))
}

function plantOf(reading: Reading): Plant | undefined {
  const { records, blockers, homes } = reading, generations = generationsOf(records), found = radiatorsAndHeaters(reading)
  if (!found) return undefined
  const { radiators, served, described } = found, generation = generationOf(records, radiators, generations), pump = pumpOf(records, generation, homes), electric = electricBeside(reading, found.electric, generation)
  if (!generation || !pump || !electric || generations.some(item => item !== generation && !electric.generations.includes(item))) return void blockers.add('HEATING_SYSTEM')
  return { generation, ...pump, radiators, circuit: pipesOf(records, radiators)!, described, served, ...(found.electric.length ? { electric } : {}) }
}

type Emitters = Pick<Plant, 'radiators' | 'electric'>

function emittersOf({ records, mapped, approximated, blockers }: Reading, plant: Emitters, { id, groupId }: Names) {
  const all = records.list(records.group, 'Emetteur_Collection', 'Emetteur'), part = (items: readonly XmlNode[]) => items.reduce((sum, item) => sum + (records.number(item, 'Rat_s_ch') ?? 0), 0)
  // The radiators of all homes together serve the whole floor, but for the rooms of the electric emitters. Emitters of one kind add up by floor area (Eq. 797).
  const beside = plant.electric ? part(all.filter(item => !records.number(pipesOf(records, item), 'Type_2nd'))) / part(all) : 0
  const water = emissionOf(records, plant.radiators, 1 - beside), kinds = plant.electric ? electricKindsOf(records, plant.electric.emitters) : []
  const raised = raisedBy(all.map(item => records.number(item, 'Rat_s_ch')))
  if (!water || !records.off(plant.radiators, 'detection_presence') || !kinds || raised === undefined) return void blockers.add('HEATING_EMITTERS')
  if (raised > 1) approximated.add('ROOMS_WITHOUT_EMITTER')
  // The class is a choice of the study (p. 513). One that the text lists for blown air is used as entered (AMB-331).
  const asEntered = !isRadiatorClass(water.emission.spatialClass)
  if (asEntered && !isRadiatorClass(water.emission.spatialClass, true)) return void blockers.add('HEATING_EMITTERS')
  mapped.add('RADIATORS')
  if (asEntered) approximated.add('RADIATOR_CLASS')
  const radiators = { ...water.emission, ...(asEntered ? { classOfOtherEmitters: true as const } : {}) }
  const [electric, ...others] = kinds
  if (!plant.electric || !electric) {
    return { kind: 'SINGLE_HYDRONIC_RADIATOR', ...radiators, servedAreaRatio: 1, servedEnergyRatio: 1, presenceDetection: 'NONE', localFans: 'NONE',
      backLoss: 'NONE' } as DhSingleHydronicRadiatorEmitterInput
  }
  mapped.add('ELECTRIC_EMITTER')
  return { kind: 'HYDRONIC_RADIATORS_AND_ELECTRIC_EMITTER', groupId, radiators,
    electric: { ...electric.kind, servedAreaRatio: beside, source: file, emitterId: id + '-electric-emitter',
      ...(others.length ? { otherHeaters: others.map(({ kind, part: own }) => ({ servedAreaRatio: own * raised, ...kind })) } : {}),
      generator: { kind: 'DIRECT_JOULE', service: 'HEATING', groupId, generatorId: id + '-electric-heater', generationId: id + '-electric-generation',
        nominalPower: plant.electric.power } } } as RadiatorsWithElectricEmitterInput
}

/** Gest_2nd_Ch of Annexe III §8.7: 1 constant departure, 2 constant return, 3 following the outdoor temperature. */
function waterLaw({ records, approximated }: Reading, circuit: XmlNode, departure: number) {
  const law = records.number(circuit, 'Gest_2nd_Ch'), back = records.number(circuit, 'Theta_Ret_Dim_Ch')
  if (law === 1) return { kind: 'CONSTANT_DEPARTURE', designDepartureC: departure }
  if (law === 2) return positive(back) ? { kind: 'CONSTANT_RETURN', designReturnC: back } : undefined
  if (law !== 3) return undefined
  approximated.add('WATER_LAW')
  return { kind: 'OUTDOOR_MODULATED', designDepartureC: departure, baseOutdoorC: { kind: 'SOURCE_DEPARTMENT_ALTITUDE' },
    minimumDepartureC: { kind: 'SOURCE_TABLE96_HEATING_MINIMUM_DEPARTURE' }, limitOutdoorC: { kind: 'SOURCE_TABLE96_HEATING_OUTDOOR_LIMIT' } }
}

const flows = { 1: 'CONSTANT_CONTINUOUS', 2: 'CONSTANT_INTERMITTENT', 3: 'VARIABLE' } as Record<number, string>
const pumps = ['NO_PUMP', 'CONSTANT_SPEED', 'VARIABLE_CONSTANT_PRESSURE', 'VARIABLE_REDUCED_PRESSURE']

/** b of the space which the pipes cross: outdoor air when the file names none (AMB-330). Without pipes outside the heated volume it is not used. */
const spaceAround = (reading: Reading, circuit: XmlNode, unheatedLengthM: number) => unheatedLengthM === 0 ? 1 : factorOf(reading, circuit)

/**
 * A pump of variable speed counts as one only in a circuit of variable flow (§8.7.3.3.2.7). At the nominal flow the ratio
 * of Eq. 862 is 1, so both of its laws give the consumption of constant speed.
 */
function pumpControlOf(records: Records, circuit: XmlNode, flowControl: string | undefined) {
  const written = pumps[records.number(circuit, 'Gest_Circ_2nd_Ch') ?? -1]
  return written?.startsWith('VARIABLE') && flowControl !== 'VARIABLE' ? 'CONSTANT_SPEED' : written
}

/** The water of each home as a ratio to that of the mean home, when the homes have their own radiators for unequal parts of the floor (AMB-208). */
function homeFlowsOf(served: readonly (number | undefined)[]) {
  const parts = served as readonly number[], mean = parts.reduce((sum, part) => sum + part, 0) / parts.length
  // Files round a part at the fourth digit.
  return Math.max(...parts) - Math.min(...parts) > 1e-4 ? parts.map(part => part / mean) : undefined
}
/** What the circuit says about its flow. Nothing when a minimum flow gives unequal homes water of different temperatures (AMB-208). */
function flowOf(records: Records, circuit: XmlNode, homes: number, homeFlows?: readonly number[]) {
  const flowControl = flows[records.number(circuit, 'Mode_Reg_Debit_Ch') ?? 0], pumpControl = pumpControlOf(records, circuit, flowControl)
  if (!flowControl || !pumpControl) return undefined
  if (flowControl !== 'VARIABLE') return { flowControl, pumpControl }
  const residual = records.amount(circuit, 'Q2nd_Resid') ?? 0
  return homeFlows && residual ? undefined : { flowControl, pumpControl, residualFlowM3PerHour: residual / homes, ...(homeFlows ? { homeFlows } : {}) }
}

/** The mean temperature of the water that the radiators need at the design point (p. 597): the highest one of Eq. 983. */
export function neededC(records: Records, circuit: XmlNode | undefined) {
  const drop = records.amount(circuit, 'Delta_Theta_Em_Dim_Ch'), returning = records.number(circuit, 'Gest_2nd_Ch') === 2, water = records.amount(circuit, returning ? 'Theta_Ret_Dim_Ch' : 'Theta_Dep_Dim_Ch')
  return positive(drop) && positive(water) ? water + (returning ? drop : -drop) / 2 : undefined
}

/** `homes` is the number of homes that the record describes together. The circuit of one of them has its part of the pipes, the flow and the pump (AMB-192, AMB-199). */
export function circuitOf(reading: Reading, circuit: XmlNode, { id, groupId, generationId }: Names, homes = 1, homeFlows?: readonly number[]) {
  const { records, blockers } = reading, amount = (name: string) => records.amount(circuit, name)
  const departure = amount('Theta_Dep_Dim_Ch'), drop = amount('Delta_Theta_Em_Dim_Ch'), flow = amount('Qnom_Ch'), power = amount('Pcirculateur_Ch')
  const heatedLengthM = amount('Lvc'), unheatedLengthM = amount('Lhvc') ?? 0, heatedU = amount('Umoyen_Vc_Ch'), unheatedU = amount('Umoyen_Hvc_Ch') ?? 0
  const control = flowOf(records, circuit, homes, homeFlows)
  const temperatureControl = positive(departure) ? waterLaw(reading, circuit, departure) : undefined, space = spaceAround(reading, circuit, unheatedLengthM)
  if (!temperatureControl || !positive(drop) || !positive(flow) || power === undefined || heatedLengthM === undefined || heatedU === undefined ||
      space === undefined || !control) return void blockers.add('HEATING_CIRCUIT')
  const hydraulic = {
    groupId, generationId, groupCircuitId: id + '-heating-circuit', intergroupId: id + '-heating-branch', groupType: 1, intergroupType: 1, function: 'HEATING',
    ...control, temperatureControl, nominalEmitterDropK: drop, nominalFlowM3PerHour: flow / homes,
    groupPumpPowerW: power / homes,
    network: { kind: 'WHOLE_RADIATOR_NETWORK', heatedLengthM: heatedLengthM / homes, heatedLinearUWattsPerMK: heatedU, unheatedLengthM: unheatedLengthM / homes, unheatedLinearUWattsPerMK: unheatedU, declarationReference: file },
    intergroup: { kind: 'NO_PHYSICAL_BRANCH', heatedLengthM: 0, unheatedLengthM: 0, pumpPowerW: 0 }
  }
  const highest = neededC(records, circuit)!
  return { hydraulic, unheatedBufferFactor: space, generationControl: { kind: 'NETWORK_FOLLOWING', distributionMaximumC: highest, generatorMaximumC: highest } }
}

/** The part of the tank's loss that counts for its group (AMB-367). */
const lossShareIn = ({ position }: Record<string, unknown>) => { const { lossShare } = (position ?? {}) as { lossShare?: number }; return lossShare === undefined ? {} : { lossShare } }

/** The tank of the Th-D study with the control and the element which that study does not need. */
function tankOf(reading: Reading, { tank }: Pick<Plant, 'tank'>, names: Names, carried: Record<string, unknown>) {
  const control = tankControlOf(reading, tank, names.id)
  if (!control) return undefined
  reading.approximated.add('CHARGE_EXCHANGER')
  const { element, maximumTemperature, relativeHeight, controller } = control
  const { assemblyId, tankId } = carried
  return {
    ...(element ? { kind: 'INDIRECT_SHARED_HP_ECS_TANK_WITH_INTEGRATED_JOULE', productionType: 1, backup: element }
      : { kind: 'BASE_ONLY_INDIRECT_SHARED_HP_ECS_TANK', productionType: 0, backup: 'NONE' }),
    storageService: 'ECS_ONLY', position: { kind: 'HEATED_VOLUME', ...lossShareIn(carried) }, connection: 'LOWER_INDIRECT_CHARGE_EXCHANGER', maximumTemperature, ...wallsOf(carried),
    chargeExchanger: { kind: 'SOURCE_CONVENTIONAL_6V', relativeHeight }, controller,
    assemblyId, tankId, groupId: names.groupId, generationId: names.generationId, generatorId: names.generatorId
  }
}

/** The cascade of §8.18. The two priorities are the ones of the file, the lower first. */
function backupOf({ records, mapped, blockers }: Reading, { backup, machine }: Pick<Plant, 'backup' | 'machine'>, { id, groupId, generationId }: Names) {
  if (!backup) return undefined
  const heatPump = records.number(machine, 'Idpriorite_Ch'), own = records.number(backup, 'Idpriorite_Ch')
  if (!positive(heatPump) || !positive(own) || own <= heatPump) return void blockers.add('HEATING_SYSTEM')
  mapped.add('HEATING_BACKUP')
  return { kind: 'DIRECT_JOULE_HEATING_BACKUP', generatorId: id + '-heating-backup', generationId, groupId, service: 'HEATING', nominalPowerW: 1000 * records.number(backup, 'Pmax')!,
    identicalGenerators: 1, generationManagement: 'CASCADE', heatingPriority: { heatPump, backup: own }, source: file, basis: 'ACTUAL_DECLARATION' }
}

/** What has no place in the installation but would change the Cep. A plant for the whole building brings its own hot-water loop. */
function surroundings({ records, approximated, blockers }: Reading, shared: boolean) {
  if (records.any(records.building, 'Escalator_Collection')) blockers.add('SHARED_SERVICES')
  if (leavesOutWinter(records)) blockers.add('AIR_UNIT_COIL')
  const pipes = records.list(records.group, 'Emetteur_ECS_Collection', 'Emetteur_ECS').map(item => records.child(item, 'Distribution_Groupe_ECS')), links = pipes.map(item => records.number(item, 'Id_Dist_Primaire'))
  const branches = records.list(records.input, 'Distribution_Intergroupe_ECS_Collection', 'Distribution_Intergroupe_ECS').filter(item => links.includes(records.number(item, 'Index') ?? Number.NaN))
  if (!shared && (branches.some(item => !records.off(item, 'Type_Reseau_Intergroupe_ECS')) || waterSubstationOf(records))) blockers.add('HOT_WATER_NETWORK')
  const lamps = records.list(records.group, 'Eclairage_Collection', 'Eclairage')
  if (lamps.some(item => (records.number(item, 'Pecl_tot') ?? 1) !== 1)) approximated.add('LIGHTING_POWER')
}

/** What the building shares with others: the car parks of the project, and the lifts and solar panels of the building. */
interface Shared { readonly carParks?: CarParkInstallation, readonly lifts?: LiftInstallation, readonly panels?: BuildingPhotovoltaicInstallation }

/** The lifts of a building of flats, for one of its zones. The method has no trips for a house, and none below two floors (AMB-203). */
function sharedLifts({ records, mapped, blockers }: Reading, zones: EnergyPlace['zones'], { usage, id }: Zone): LiftInstallation | undefined {
  const homes = [...zones].flatMap(([index, zone]): [number, LiftZone][] => zone.dwellingInfo
    ? [[index, { id: zone.id, numberOfDwellings: zone.dwellingInfo.numberOfDwellings, averageDwellingArea: zone.dwellingInfo.averageDwellingArea }]] : [])
  const found = liftsOf(records, new Map(homes))
  if (found === 'NONE') return undefined
  // Another zone has all the lifts.
  if (found && usage === 2 && zones.size > 1 && !found.zones.some(zone => zone.id === id)) return undefined
  try {
    if (!found || usage !== 2) throw new Error('not calculated')
    prepareLifts(found, id)
  } catch { return void blockers.add('LIFT_VALUES') }
  mapped.add('LIFTS')
  return found
}

/** The car parks which the house shares with the project. */
function sharedCarParks({ records, mapped, approximated, blockers }: Reading): CarParkInstallation | undefined {
  const found = carParksOf(records)
  if (found === 'NONE') return undefined
  if (typeof found === 'string') return void blockers.add(found)
  mapped.add('CAR_PARK')
  if (found.parks.some(detectedForPartOfTheDay)) approximated.add('CAR_PARK_DETECTION')
  if (ventilated(found)) approximated.add('CAR_PARK_VENTILATION')
  return found
}
/** All of them for one zone. What is in the way is named. */
function sharedParts(reading: Reading, zones: EnergyPlace['zones'], zone: Zone): Shared {
  const carParks = sharedCarParks(reading), lifts = sharedLifts(reading, zones, zone)
  const panels = panelsOf(reading, [...zones.values()].reduce((sum, { dwellingInfo }) => sum + (dwellingInfo?.numberOfDwellings ?? 1), 0))
  return { ...(carParks ? { carParks } : {}), ...(lifts ? { lifts } : {}), ...(panels && panels !== 'NONE' ? { panels } : {}) }
}
/** The whole day is the one entry which every reading of the hours gives the same meaning. */
const detectedForPartOfTheDay = ({ lighting: { presenceDetection: hours } }: CarParkInstallation['parks'][number]) =>
  hours !== 'NONE' && [hours.weekdays, hours.weekend].some(ranges => !ranges.some(([start, end]) => start === 0 && end === 24))
const ventilated = ({ parks }: CarParkInstallation) => parks.some(park => park.ventilation !== 'NONE')

/** The edition of the regulation, when a study file is enough for it. */
function editionOf(written: string | undefined, given: string | undefined, blockers: Lines) {
  const date = isPermitDate(written) ? written : given, edition = residentialEdition(date)
  if (!edition) return void blockers.add('PERMIT_DATE')
  return { date: date as string, edition }
}

type PumpParts = Pick<SharedAirWaterHeatPumpComponent, 'system' | 'emitter' | 'hydraulic'>

/** The state at the start: water in the pipes at 20 °C. */
function startsOf(component: PumpParts, study: SummerStudy, { groupId, generationId }: Names) {
  const heating = { groupId, generationId, endHour: 0, thermal: roomsAtStart, recoveredHydraulicHeat: { convective: 0, radiative: 0 }, generationCarry: 0, operatingWaterC: 20 }
  const { location } = study.building, home = meanHome(study.building).zones[0]!, group = home.groups[0]!
  const { circuit } = resolveSiteHeatingCircuit(component.hydraulic, location, location.altitude)
  const prepared = prepareResidentialSharedHpConnectedHour(component.system, { group, usage: home.usage },
    { groupId, generationId, emitter: hydronicMember(component.emitter), hydraulic: circuit })
  const ambient = indirectHpStorageAmbient(component.system.storage, { heatingAuthorized: true, coolingAuthorized: false, outdoorAirC: 0 as never })
  const { storage, ...connected } = prepared.initialCheckpoint(ambient, heating as never, component.emitter)
  // The air around a tank outside the rooms follows the weather of the first hour. The method fills it in.
  const started = component.system.storage.position.kind === 'HEATED_VOLUME' ? { ...connected, storage } : connected
  return { thc: { connected: started, undersizedHours: { heating: 0, ecs: 0 } }, dh: heating }
}

function houseOf(study: SummerStudy, programme: { kind: string, connection: string }, state: object, { id, buildingId, groupId }: Names, { carParks, lifts }: Shared) {
  const { dh } = study.installation.house, configurationId = id + '-year', source = file
  const bayIds = dh.bayOpenings === 'NONE' ? [] : dh.bayOpenings.bayIds
  return { dh, thc: {
    configurationId, siteAltitude: dh.siteAltitude, floorAboveGround: dh.floorAboveGround, windExposure: dh.windExposure,
    seasonalNetworkConnections: { kind: 'UNIFORM', connection: programme.connection, source },
    bayOpenings: dh.bayOpenings === 'NONE' ? 'NONE' : Object.fromEntries(Object.entries(dh.bayOpenings).filter(([key]) => key !== 'initialTemperatureOnlyRatios')),
    heatingProgramming: { kind: programme.kind, exteriorBaseTemperature: { kind: 'SOURCE_DEPARTMENT_ALTITUDE' } },
    heatingScenarioTail: { selectors: [0, 0, 0, 0, 0, 1], provenance: { source: 'Conventional schedule after the end of the year', id: id + '-tail' } },
    installedUses: { parkingLighting: carParks ? 'CAR_PARK' : 'NONE', commonAreaLighting: study.building.zones[0]!.usage === 2 ? 'HALLS_AND_STAIRS' : 'NONE', parkingVentilation: carParks && ventilated(carParks) ? 'CAR_PARK' : 'NONE', ...(carParks ? { carParks } : {}), occupantMobility: lifts ? 'LIFTS' : 'NONE', ...(lifts ? { lifts } : {}), ecsCirculation: 'NONE', electricalStorage: 'NONE' },
    initialCheckpoint: { kind: 'CALLER_AUTHORED_START', origin: { id: id + '-start', description: 'Importer default: 19 °C indoors, 18 °C in the mass, with the windows closed (AMB-034)' }, seasonHistory: [],
      state: { configurationId, buildingId, groupId, endHour: 0, thermal: roomsAtStart, humidity: 0.006, operativeTemperature: 292.15,
        openingStates: bayIds.map(bayId => ({ groupId, bayId, endHour: 0, interval: { lower: 0, upper: 0 } })),
        shutterHistory: { previousMaximumC: 0, currentMaximumC: 'EMPTY' }, effectiveHeating: { utcDay: 0, authorized: true }, restartHeatingTarget: 0,
        ...supplyBeforeYear(study.installation.components.find(item => item.id === 'ventilation') as { readonly kind?: string } | undefined), ...state } }
  } }
}

/** The pipes to the taps outside the heated volume, or undefined after saying that a value of theirs is missing. */
function outsideOf(reading: Reading) {
  return pipeOutside(reading) ?? void reading.blockers.add('HOT_WATER_PIPES_OUTSIDE')
}

const heatPumpOf = (reading: Reading, generation: XmlNode, machine: XmlNode, names: Names, ofFloor = false) =>
  machine.name === extractPump ? extractPumpOf(reading, generation, machine, names) : machineOf(reading, machine, names, 1, ofFloor)

/** The heated floor of one home, perhaps with radiators on a circuit of their own, or undefined after naming what is in the way (AMB-635). */
function floorInHome(reading: Reading, { radiators: first, machine, electric }: Plant, names: Names) {
  const { records, blockers, mapped, approximated, homes } = reading, { circuits } = emittersBySort(records), both = floorAndRadiatorsIn(records, circuits, homes)
  const emitter = floorOfHome(reading, first, machine, both), raised = raisedBy(circuits.map(item => records.number(item, 'Rat_s_ch')))
  if (!emitter || homes !== 1 || electric || raised === undefined || machine.name === extractPump) return void blockers.add('HEATING_EMITTERS')
  const own = circuitOf(reading, pipesOf(records, first)!, names), other = both && circuitOf(reading, pipesOf(records, both.radiators)!, names)
  const circuit = both ? own && other && withRadiators(own, other) : own
  if (!circuit) return void blockers.add('HEATING_CIRCUIT')
  if (raised > 1) approximated.add('ROOMS_WITHOUT_EMITTER')
  mapped.add('HEATED_FLOOR')
  if (both) mapped.add('RADIATORS')
  return { emitter, circuit: { ...circuit, hydraulic: toFloor(circuit.hydraulic) }, distribution: 'DECLARED_TYPE1_UNDERFLOOR_HYDRAULIC', ofFloor: !mostlyRadiators(both) }
}
/** The radiators of the homes, or the floor of one home, with their water. */
function onWaterOf(reading: Reading, plant: Plant, names: Names) {
  if (reading.records.number(plant.radiators, 'Typologie_Emetteur_Chaud') === floors) return floorInHome(reading, plant, names)
  const emitter = emittersOf(reading, plant, names), circuit = circuitOf(reading, plant.circuit, names, plant.described, homeFlowsOf(plant.served))
  return emitter && circuit && { emitter, circuit, distribution: 'DECLARED_TYPE1_RADIATOR_HYDRAULIC', ofFloor: false }
}

/** The shared heat pump with its radiators or heated floor as one component, or undefined after naming what is in the way. */
function pumpOfHomes(reading: Reading, names: Names, hotWater: HotWater): Installed | undefined {
  if (unlikePumps(reading.records, generationsOf(reading.records)))
    return unlikePumpsForYear(reading, names, hotWater, { pumpOf, radiatorsIn, emittersOf, circuitOf, homeFlowsOf, neededC, heatPumpOf, tankOf, backupOf, startsOf })
  // One such machine and its tank for each home (AMB-193 is for tanks with a machine of their own).
  if (hotWater.system.tanksPerHome !== undefined) return void reading.blockers.add('HEATING_SYSTEM')
  const plant = plantOf(reading)
  if (!plant) return undefined
  const onWater = onWaterOf(reading, plant, names), heatPump = heatPumpOf(reading, plant.generation, plant.machine, names, onWater?.ofFloor)
  const storage = tankOf(reading, plant, names, hotWater.system.tank), heatingBackup = backupOf(reading, plant, names), programme = programmeOf(reading, plant.generation, onWater?.circuit.generationControl.distributionMaximumC, true), outsidePipe = outsideOf(reading)
  if (!onWater || !heatPump || !storage || !programme || !outsidePipe) return undefined
  const { emitter, circuit, distribution } = onWater
  const component = {
    id: 'heat-pump', kind: 'SHARED_AIR_WATER_HEAT_PUMP',
    system: { kind: 'SINGLE_GROUP_SHARED_HP_WITH_INDIRECT_ECS_STORAGE', emitter: { ...hotWater.system.emitter, generationId: names.generationId },
      secondary: { ...hotWater.system.secondary, outsidePipe }, storage, heatPump, ...(heatingBackup ? { heatingBackup } : {}) },
    emitter, distribution, ...circuit, generationControl: waterControlOf(reading, plant.generation, circuit.generationControl.distributionMaximumC)
  }
  return { programme, equipment: { heating: 'HEAT_PUMP_DOUBLE_SERVICE', domesticHotWater: 'HEAT_PUMP_DOUBLE_SERVICE' },
    services: { HEATING: component.id, DOMESTIC_HOT_WATER: component.id }, pipesOutside: true, described: ['Heat pump, emitters, circuit and tank'],
    start: study => ({ components: [{ ...component, start: startsOf(component as unknown as PumpParts, study, names) }] }) }
}

/** The gas boiler of each home with its radiators, or undefined after naming what is in the way. The boiler and the hot water are those of the Th-D study. */
function gasBoilerOf(reading: Reading, names: Names, { generation, sharing }: BoilerOfHomes): Installed | undefined {
  const { records, blockers, homes } = reading, emitters = records.list(records.group, 'Emetteur_Collection', 'Emetteur'), [radiators] = emitters
  // One record for the radiators of all homes, or one for each.
  if (!radiators || (emitters.length !== 1 && emitters.length !== homes) || !alike(emitters, 'Id_Dist_1re') || records.number(pipesOf(records, radiators), 'Type_2nd') !== 1)
    return void blockers.add('HEATING_EMITTERS')
  if (emitters.some(item => generationOf(records, item, [generation]) !== generation)) return void blockers.add('HEATING_SYSTEM')
  const emitter = emittersOf(reading, { radiators }, names), circuit = circuitOf(reading, pipesOf(records, radiators)!, names, homes / emitters.length)
  const programme = programmeOf(reading, generation, neededC(records, pipesOf(records, radiators)))
  if (!emitter || !circuit || !programme) return undefined
  return { programme, ...(sharing ? { sharesRead: true } : {}), equipment: { heating: 'GAS_CONDENSING', domesticHotWater: 'INSTANTANEOUS_GAS_BOILER' }, services: { HEATING: 'boiler', DOMESTIC_HOT_WATER: 'boiler' },
    described: ['Gas boiler, radiators and their circuit, and hot water'],
    start: study => {
      const { location } = study.building, { circuit: hydraulic } = resolveSiteHeatingCircuit(circuit.hydraulic as unknown as PumpParts['hydraulic'], location, location.altitude)
      const boiler = study.installation.components.find(item => item.id === 'boiler') as SummerBoiler
      return { components: [boilerForYear(boiler, { ...circuit, emitter, hydraulic })], state: { recoveredWaterHeat: { convective: 0, radiative: 0 }, previousWaterDraw: false } }
    } }
}

/** The taps and pipes behind a substation without a tank, which is one component with them in the Th-D study. */
function tapsOfSubstation(study: SummerStudy | undefined) {
  const { hotWater } = study?.installation.components.find(item => item.id === 'boiler') as SummerBoiler | undefined ?? {}
  return hotWater && { emitter: hotWater.emitter, secondary: hotWater.declaration }
}

const equipmentOf = ({ network, wood, tank }: SharedBoiler) => network ? { heating: 'HEAT_NETWORK', domesticHotWater: tank ? 'HEAT_NETWORK_STORAGE' : 'INSTANTANEOUS_HEAT_NETWORK' } as const
  : wood ? { heating: 'WOOD_BOILER', domesticHotWater: 'WOOD_BOILER_STORAGE' } as const : { heating: 'GAS_CONDENSING', domesticHotWater: 'GAS_BOILER_STORAGE' } as const

/** The gas or wood boilers of the building or its substation, with the radiators of the homes and the tank, or undefined after naming what is in the way. */
function sharedGasBoilerOf(reading: Reading, names: Names, shared: SharedBoiler, hotWater: HotWater): Installed | undefined {
  const { records, blockers, homes } = reading, emitters = records.list(records.group, 'Emetteur_Collection', 'Emetteur'), [radiators] = emitters
  if (!radiators || (emitters.length !== 1 && emitters.length !== homes) || !alike(emitters) || records.number(pipesOf(records, radiators), 'Type_2nd') !== 1) return void blockers.add('HEATING_EMITTERS')
  const plant = sharedBoilerForYear(reading, names, shared, radiators, hotWater), programme = programmeOf(reading, shared.generation, neededC(records, pipesOf(records, radiators)))
  const emitter = emittersOf(reading, { radiators }, names), circuit = plant && circuitOf(reading, pipesOf(records, radiators)!, { ...names, generationId: plant.generationId }, homes / emitters.length)
  if (!plant || !emitter || !circuit || !programme) return undefined
  return { programme, equipment: equipmentOf(shared), services: { HEATING: 'boiler', DOMESTIC_HOT_WATER: 'boiler' },
    described: [describedBoiler(shared)],
    start: study => {
      const { location } = study.building, { circuit: hydraulic } = resolveSiteHeatingCircuit(circuit.hydraulic as unknown as PumpParts['hydraulic'], location, location.altitude)
      return { components: [plant.build({ ...circuit, emitter, hydraulic, unheatedLengthM: circuit.hydraulic.network.unheatedLengthM })], state: { recoveredWaterHeat: { convective: 0, radiative: 0 }, previousWaterDraw: false } }
    } }
}

/** The heat pumps of the building, with the radiators of the homes and the tank, or undefined after naming what is in the way. */
function pumpOfBuilding(reading: Reading, names: Names, shared: SharedPump, hotWater: HotWater): Installed | undefined {
  const { records, blockers } = reading, found = radiatorsAndHeaters(reading)
  if (!found) return undefined
  const { radiators, described } = found, electric = electricBeside(reading, found.electric, shared.generation)
  if (!electric) return void blockers.add('HEATING_SYSTEM')
  const plant = sharedPumpForYear(reading, names, shared, radiators, hotWater), programme = programmeOf(reading, shared.generation, neededC(records, pipesOf(records, radiators)), true), outsidePipe = outsideOf(reading), emitter = emittersOf(reading, { radiators, ...(found.electric.length ? { electric } : {}) }, names)
  const own = plant && { ...names, generationId: plant.generationId }, circuit = own && circuitOf(reading, pipesOf(records, radiators)!, own, described)
  if (!plant || !own || !emitter || !circuit || !programme || !outsidePipe) return undefined
  const hydraulic = plant.pipes === 'NONE' ? circuit.hydraulic : { ...circuit.hydraulic, intergroup: plant.pipes }
  const component = { id: 'heat-pump', kind: 'SHARED_AIR_WATER_HEAT_PUMP', system: { ...plant.system, secondary: { ...plant.system.secondary, outsidePipe } }, emitter, distribution: 'DECLARED_TYPE1_RADIATOR_HYDRAULIC', ...circuit, hydraulic,
    generationControl: waterControlOf(reading, shared.generation, circuit.generationControl.distributionMaximumC) }
  return { programme, equipment: { heating: 'HEAT_PUMP_DOUBLE_SERVICE', domesticHotWater: 'HEAT_PUMP_DOUBLE_SERVICE' }, services: { HEATING: component.id, DOMESTIC_HOT_WATER: component.id }, pipesOutside: true,
    described: [describedPump], start: study => ({ components: [{ ...component, start: startsOf(component as unknown as PumpParts, study, own) }] }) }
}

/** Whether both zones share something that is not read: another plant than the one of the building, or heaters beside a plant for each home. */
function sharesUnread(shared: SharedPlant | undefined, sharing: Sharing | undefined, installed: Installed | undefined) {
  const own = (shared?.boiler ?? shared?.pump)?.generation
  if (!sharing || installed?.sharesRead || (own && sharingBy(own, sharing))) return false
  return sharing.more || sharing.plant !== undefined || (!shared && sharing.generations.size > 0 && installed !== undefined && installed.equipment.heating !== 'DIRECT_JOULE')
}

/** The plant of a whole building, when that is what the file describes. */
const plantOfBuilding = (records: Records, homes: number, sharing: Sharing | undefined): SharedPlant | undefined => {
  const boiler = sharedBoilerOf(records), pump = boiler ? undefined : sharedPumpOf(records, homes, sharing)
  return boiler ? { boiler } : pump && { pump }
}
interface SharedPlant { readonly boiler?: SharedBoiler, readonly pump?: SharedPump }

/** A home with air conditioning needs a machine that cools. A gas boiler that heats the water too has radiators. A wood stove has electric heaters beside it. Else hydraulic emitters go with the shared heat pump, and without any the heating is electric. */
function installationOf(reading: Reading, names: Names, hotWater: HotWater, cooled: boolean, shared: SharedPlant | undefined) {
  if (heatsRoomsAndWater(reading.records)) return oneMachineOf(reading, names, hotWater, cooled)
  const onWater = !cooled || coolsFloors(reading.records) ? heatingPumpIn(reading.records) : undefined
  if (cooled && !onWater) return airUnitsOf(reading, names, hotWater)
  if (onWater) return heatingPumpOf(reading, names, hotWater, onWater, circuitOf, homeFlowsOf)
  const { records, homes } = reading, emitters = records.list(records.group, 'Emetteur_Collection', 'Emetteur'), boiler = boilerOfHomes(records, generationsOf(records), homes, reading.sharing)
  if (boiler) return gasBoilerOf(reading, names, boiler)
  const unlike = reading.sharing ? undefined : unlikeHomesIn(records)
  if (unlike) return unlikeForYear(reading, names, unlike, { circuitOf, emittersOf, neededC })
  if (shared?.boiler) return sharedGasBoilerOf(reading, names, shared.boiler, hotWater)
  if (shared?.pump) return pumpOfBuilding(reading, names, shared.pump, hotWater)
  if (onlyHeatsAir(records)) return airHeatingOf(reading, names, hotWater)
  if (hasStove(records)) return stoveAndWaterOf(reading, names, hotWater)
  return emitters.some(item => records.number(pipesOf(records, item), 'Type_2nd')) ? pumpOfHomes(reading, names, hotWater) : heatersAndWaterOf(reading, names, hotWater)
}

const fansIn = (study: SummerStudy) => study.installation.components.find(item => item.id === 'fans') as CeilingFanEnsembleComponent | undefined

function fansFit({ installation }: StudyDeclaration, blockers: Lines) {
  const fans = (installation.components as readonly { readonly kind?: string }[]).find(item => item.kind === 'CEILING_FAN_ENSEMBLE') as CeilingFanEnsembleComponent | undefined
  if (!fans || fansBeside(fans, installation.components)) return true
  blockers.add('FANS_BESIDE_HEATING')
  return false
}

/** The Th-D study with its real installation, and what Cep asks for beside it. */
function studyFrom(summer: SummerStudy, installed: Installed, permit: { date: string, edition: string }, names: Names, shared: Shared): StudyDeclaration {
  const { components, state = {} } = installed.start(summer)
  const ventilation = summer.installation.components.find(item => item.id === 'ventilation') as { readonly id: string, readonly kind?: string } | undefined
  const fans = placed(fansIn(summer))
  return {
    ...summer, permitDepositDate: permit.date, actualEquipment: { ...installed.equipment, ventilation: labelOf(ventilation), cooling: installed.equipment.cooling ?? 'NONE', ceilingFans: fans.label }, scenario: { kind: 'ACTUAL', id: names.id + '-equipment' },
    assumptions: [...summer.assumptions.filter(item => item.inputPath !== 'installation.components'),
      ...installed.described.map((what, i) => ({ inputPath: `installation.components[${i}]`, basis: 'SOURCE_DECLARATION', source: file, description: what + ' as declared in the study file. See the import report for the conventions.' })),
      { inputPath: 'installation.house.thc.initialCheckpoint', basis: 'CALLER_ASSUMPTION', source: 'Importer default', description: 'State of the house and its equipment at the end of hour zero.' }],
    cep: { edition: permit.edition, partId: names.buildingId, applicability: 'ORDINARY_NEW_METROPOLITAN_RESIDENTIAL_FULL_R172_4', constraint: { basis: 'CHAPTER_V_ESTABLISHED', category: 1 },
      ...(isLaterPermit(permit.date) ? { thermalInputRoute: { kind: 'FINISHED_VALUES_NOT_CHECKED_2026', appliesToPartId: names.buildingId, source: 'Values of the study file' } } : {}) },
    installation: { house: houseOf(summer, installed.programme, state, names, shared), components: [...components, ventilation, ...fans.components, ...(shared.panels ? [{ id: 'panels', kind: 'BUILDING_PHOTOVOLTAIC', installation: shared.panels }] : [])],
      services: { ...installed.services, VENTILATION: 'ventilation', ...fans.services, ...(shared.panels ? { LOCAL_PRODUCTION: 'panels' } : {}) } }
  } as unknown as StudyDeclaration
}

const represented: readonly RseeSummerCode[] = ['HEATING_REPRESENTED', 'RADIATORS_REPRESENTED', 'SUBSTATION_RADIATORS_REPRESENTED', 'HOT_WATER_REPRESENTED', 'ELECTRIC_TANK_REPRESENTED', 'COOLING_REPRESENTED', 'BOILER_LEFT_OUT']

/**
 * Import one single-family house, or houses or flats with the same equipment in one group, of a study file with its heating and hot water, to calculate its Cep.
 * The envelope is the one of `importRsee` and the ventilation, inertia and tank those of `importRseeSummer`.
 * A house whose installation is not carried in full comes back with the reasons in `blockers` and without a declaration.
 */
export function importRseeEnergy(xml: string, options: RseeEnergyOptions = {}): RseeEnergyImport {
  const { permitDepositDate, ...shared } = options, summer = importRseeSummer(xml, shared)
  if (dividedInto(summer.envelope)) return { summer, mapped: [], approximated: [], blockers: summer.blockers }
  const ledger = new Ledger(), source = readPlant(xml, ledger), node = source.buildings[summer.envelope.report.building.position]!, zone = zonesOf(ledger, node)[0]!
  const records = new Records(source.input, node, zone, groupsOf(ledger, zone)[0]!), [own] = summer.envelope.declaration.building.zones
  return energyBeside(summer, { records, zones: new Map([[records.number(zone, 'Index') ?? 1, own as unknown as Zone]]) }, permitOf(ledger, source.simulation, permitDepositDate))
}

type Zone = SummerStudy['building']['zones'][number]
/** @internal The records of a zone, and every zone of the building by its Index in the file. The lifts count them all. */
export interface EnergyPlace { readonly records: Records, readonly zones: ReadonlyMap<number, Zone>, readonly sharing?: Sharing }
/** @internal The date in the file, and the one that the caller gives when it has none. */
export const permitOf = (ledger: Ledger, simulation: XmlNode, given?: string) => ({ written: ledger.text(simulation, 'Date_depot_PC'), given })

/** What the report says of the file as a whole. The envelope says it of a later date in the file, for Bbio and DH too. Here it is for a date that the caller gave. */
function noteOfFile(permit: { date: string } | undefined, { envelope }: RseeSummerImport, approximated: Lines) {
  if (isLaterPermit(permit?.date) && !envelope.report.approximated.some(({ code }) => code === 'LATER_PERMIT')) approximated.add('LATER_PERMIT')
  if (envelope.report.fileResults?.withoutHotWater) approximated.add('FILE_WITHOUT_HOT_WATER')
}

/** @internal What a study with its real installation adds to that of Th-D, for one zone. */
export function energyBeside(summer: RseeSummerImport, { records, zones, sharing }: EnergyPlace, { written, given }: ReturnType<typeof permitOf>): RseeEnergyImport {
  const mapped = new Lines(), approximated = new Lines(), blockers = new Lines()
  const reading: Reading = { records, mapped, approximated, blockers, homes: summer.envelope.report.building.dwellings, flats: isFlats(summer.envelope),
    area: summer.envelope.declaration.building.zones[0]!.groups[0]!.area, ...(sharing ? { sharing } : {}) }
  const permit = editionOf(written, given, blockers)
  noteOfFile(permit, summer, approximated)
  const { isCooled } = summer.envelope.declaration.building.zones[0]!, shared = isCooled ? undefined : plantOfBuilding(records, reading.homes, sharing)
  surroundings(reading, shared !== undefined)
  const study = summer.declaration as unknown as SummerStudy | undefined
  const { id, building } = summer.envelope.declaration
  const beside = sharedParts(reading, zones, building.zones[0]! as unknown as Zone)
  const names: Names = { id, buildingId: building.id, zoneId: building.zones[0]!.id, groupId: building.zones[0]!.groups[0]!.id, generationId: id + '-generation', generatorId: id + '-heat-pump' }
  // A house blocked in Th-D still gets the reasons of its heating.
  const hotWater = study?.installation.components.find(item => item.id === 'hot-water') as HotWater | undefined ?? { system: { tank: {}, ...(shared?.boiler && !shared.boiler.tank ? tapsOfSubstation(study) : {}) } }
  const installed = installationOf(reading, names, hotWater, isCooled, shared)
  if (installed && !installed.pipesOutside && hasPipesOutside(reading)) blockers.add('HOT_WATER_PIPES_OUTSIDE')
  // Heaters alone can serve both zones, and only where nothing else heats the rooms. So can the boilers or heat pumps of the whole building.
  if (sharesUnread(shared, sharing, installed)) blockers.add('ZONES_SHARE_PLANT')
  let declaration: StudyDeclaration | undefined
  if (study && installed && permit && !blockers.list().length) {
    try { declaration = studyFrom(study, installed, permit, names, beside) } catch { blockers.add('EQUIPMENT_VALUES') }
    if (declaration && !fansFit(declaration, blockers)) declaration = undefined
  }
  const own = (notes: readonly RseeSummerNote[]) => notes.filter(note => !represented.includes(note.code))
  return { summer, mapped: [...summer.mapped, ...mapped.list()], approximated: [...own(summer.approximated), ...approximated.list()],
    blockers: [...summer.blockers, ...blockers.list()], ...(declaration ? { declaration } : {}) }
}
