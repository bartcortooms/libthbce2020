// The Th-C part of a study file, for one kind of installation: radiators on an air/water heat pump which
// also heats the hot-water tank, alone or beside one electric emitter with its own generator (AMB-089).
//
// It starts from the Th-D study of `importRseeSummer` and puts the real heating and hot water in the place
// of its representations. Nothing is represented here: what is not read or not calculated is a blocker with
// a code, and a blocked house gets no declaration, so it can have no Cep.
import { readStudy, groupsOf, zonesOf } from './rsee.js'
import { Ledger } from './rsee-account.js'
import { carParksOf } from './rsee-car-park.js'
import type { CarParkInstallation } from './method/core/car-park.js'
import { NoteLines, Records } from './rsee-records.js'
import { alike, wholeFloor } from './rsee-row.js'
import { meanHome } from './method/authoring/mean-home.js'
import type { XmlNode } from './rsee-xml.js'
import type { RseeImportOptions } from './rsee.js'
import { importRseeSummer, type RseeSummerCode, type RseeSummerImport, type RseeSummerNote } from './rsee-summer.js'
import type { StudyDeclaration } from './house.js'
import type { Building } from './method/core/building/types.js'
import type { SharedAirWaterHeatPumpComponent } from './method/composition/installation-graph.js'
import { isPermitDate, residentialEdition, uses2026Envelope } from './method/core/regulatory/residential-edition.js'
import { hydronicMember, type RadiatorsWithElectricEmitterInput, type DhSingleHydronicRadiatorEmitterInput } from './method/core/thermal-model/dh-heating-emission.js'
import { indirectHpStorageAmbient } from './method/core/thermal-model/dh-indirect-hp-storage.js'
import { resolveSiteHeatingCircuit } from './method/core/thermal-model/underfloor-hydraulic-hour.js'
import { prepareResidentialSharedHpConnectedHour } from './method/simulation/residential-shared-hp-connected-hour.js'

export type RseeEnergyCode = keyof typeof wording
export interface RseeEnergyNote { readonly code: RseeEnergyCode | RseeSummerCode, readonly message: string, readonly count?: number }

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

const wording = {
  // Carried as written.
  HEAT_PUMP: 'Air/water heat pump for heating and hot water, with its performance matrices, compressor and auxiliaries (Annexe III §8.23).',
  RADIATORS: 'Radiators with their spatial and temporal variation, water law, flow, pump and pipes (Annexe III §§8.1, 8.7 and 8.8).',
  ELECTRIC_EMITTER: 'One electric emitter with its own generator, for its share of the floor area (Annexe III §8.1.3.2, AMB-089).',
  HEATING_BACKUP: 'Electric backup of the heating, after the heat pump (Annexe III §8.18).',
  TANK: 'Hot-water tank with its thermostat, its hours of operation and its electric element when it has one (Annexe III §9.14).',
  CAR_PARK: 'The car parks of the project: their light, and their fans when they have any. The house carries its part by floor area (Annexe III §§10.3 and 10.4, AMB-091 and AMB-092).',
  // Carried with a stated reading or convention.
  CHARGE_EXCHANGER: 'The file does not describe the exchanger between the heat pump and the tank. It is 6 W/K per litre of tank (AMB-060).',
  WATER_LAW: 'The lowest departure temperature and the outdoor limit of the water law are not in the file. They are 20 °C and 15 °C, the defaults of Annexe III Tableau 95.',
  AUXILIARY_STATUS: 'Status 0 of the auxiliary power of the heat pump is read as a certified value (Annexe III §8.23.3.6.1), although one nomenclature table gives 0 for the default (AMB-090).',
  SHARED_ELECTRIC_GENERATOR: 'The electric emitter has a generation which the file attaches to another building. An electric generator consumes what it supplies (Annexe III Eqs. 1065 to 1070), so the house gets one of its own, with the whole power of the shared one.',
  CAR_PARK_DETECTION: 'Hours of presence detection in a car park. They are assumed to be pairs of a first and a last hour, as the text writes such hours (Annexe III p. 1331, AMB-091). The file does not say so, and results printed in such files look like those of detection at every hour. The light of the car park, and so Cep, can be higher here.',
  CAR_PARK_VENTILATION: 'A ventilated car park. Its fans follow Annexe III §10.3 as printed, but no real study with one has been set beside the result.',
  LIGHTING_POWER: 'The file writes a lighting power which is not the 1 W/m² that this library uses for a dwelling in every mode (Annexe III §7.1.3). The lighting is that of the method.',
  // No Cep.
  PERMIT_DATE: 'The date of the building permit is missing, or before 2024. Cep needs the edition of the regulation. Pass permitDepositDate when the file holds none.',
  LATER_ENVELOPE: 'A permit from May 2026. The later rules ask how each U-value was established, and a study file does not say so.',
  HEATING_SYSTEM: 'Heating or hot water other than one shared air/water heat pump on outdoor air, with at most one electric backup and one separate electric generator.',
  HEATING_EMITTERS: 'Emitters other than radiators on the heat pump, alone or with one electric wall emitter, or whose values are missing, defaults, or with presence detection.',
  HEATING_CIRCUIT: 'A heating circuit with branches between groups, or with missing or contradicting values.',
  HEATING_PROGRAMME: 'A heating programme or generation control which is not recognised.',
  HEAT_PUMP_VALUES: 'Performances, limits, compressor or auxiliaries of the heat pump which are missing or in a form which is not carried.',
  TANK_CONTROL: 'Hot-water tank control or electric element with missing values, or a setpoint other than 55 °C.',
  HOT_WATER_NETWORK: 'A hot-water network between groups.',
  ELECTRICITY_PRODUCTION: 'Solar panels or other local production of electricity.',
  SHARED_SERVICES: 'A lift or an escalator. Its electricity goes to every zone it serves (Annexe III §§10.1 and 10.2). This library does not calculate it.',
  CAR_PARK_VALUES: 'A car park with values which are missing or not recognised.',
  PROJECT_AREAS: 'The project has a car park, which its zones share by floor area, and the area or the use of a zone is missing.',
  EQUIPMENT_VALUES: 'Equipment values which this library refuses together.'
} as const

class Lines extends NoteLines<RseeEnergyCode> { constructor() { super(wording) } }

interface Reading { readonly records: Records, readonly mapped: Lines, readonly approximated: Lines, readonly blockers: Lines, /** Homes described together. */ readonly homes: number }
interface Names { readonly id: string, readonly buildingId: string, readonly groupId: string, readonly generationId: string, readonly generatorId: string }

const file = 'RSEE thermal input'
const statuses = ['CERTIFIED', 'JUSTIFIED'] as const
const programmes = ['PERMANENT', 'NIGHT_ONLY', 'DAY_ONLY'] as const
const positive = (value: number | undefined): value is number => value !== undefined && value > 0
const zone = (value: number | undefined) => value !== undefined && Number.isInteger(value) && value >= 1 && value <= 4

/** The records of the one installation which is carried. */
interface Plant {
  readonly generation: XmlNode, readonly tank: XmlNode, readonly machine: XmlNode, readonly backup?: XmlNode
  readonly radiators: XmlNode, readonly circuit: XmlNode
  readonly electric?: { readonly emitter: XmlNode, readonly generator: XmlNode }
}

const heaterName = 'Generateur_Effet_Joule'
const sharedPump = 'Source_Ballon_Base_Thermodynamique_Elec_DoubleService'
const tanksOf = (records: Records, generation: XmlNode | undefined) => records.list(generation, 'Production_Stockage_ECS_Collection', 'Production_Stockage')

/** The electric generators of a generation, or undefined when it holds any other. */
function heatersOf(records: Records, generation: XmlNode | undefined, count = 1): XmlNode[] | undefined {
  const all = records.child(generation, 'Generateur_Collection')?.children ?? []
  const usable = all.every(item => item.name === heaterName && records.number(item, 'Rdim') === count && records.number(item, 'Id_Fou_Gen') === 1 && positive(records.number(item, 'Pmax')))
  return usable ? [...all] : undefined
}

const pipesOf = (records: Records, emitter: XmlNode | undefined) => records.child(emitter, 'Distribution_Groupe_Chaud')

/** The generation behind an emitter, when no pipes run between groups on the way (Annexe III Tableau 100). */
function generationOf(records: Records, emitter: XmlNode | undefined, generations: readonly XmlNode[]) {
  const link = records.number(pipesOf(records, emitter), 'Id_Dist_1re')
  const branch = records.list(records.input, 'Distribution_Intergroupe_Chaud_Collection', 'Distribution_Intergroupe_Chaud')
    .find(item => link !== undefined && records.number(item, 'Index') === link)
  if (!branch || !records.off(branch, 'Lvc_Prim', 'Lhvc_Prim', 'Pcirc_Prim_Ch')) return undefined
  return generations.find(item => records.number(item, 'Index') === records.number(branch, 'Id_Gen'))
}

/** The shared heat pump on outdoor air with its tank, when that is what the generation holds. */
function pumpOf(records: Records, generation: XmlNode | undefined, homes: number) {
  const tanks = tanksOf(records, generation), sources = records.child(tanks[0], 'Source_Ballon_Base_Collection')?.children ?? []
  const machine = sources[0], upstream = records.number(machine, 'Id_Source_Amont')
  const air = records.list(generation, 'Source_Amont_Collection', 'Source_Amont').find(item => upstream !== undefined && records.number(item, 'Index') === upstream)
  const heaters = heatersOf(records, generation, homes)
  if (!generation || tanks.length !== 1 || sources.length !== 1 || machine!.name !== sharedPump || !heaters || heaters.length > 1 ||
      records.number(machine, 'Rdim') !== 1 || records.number(machine, 'Sys_Thermo_ds') !== 1 || records.number(air, 'Id_Fl_Amont') !== 2 ||
      records.number(air, 'Source_Amont_Air') !== 1 || records.number(generation, 'Type_Priorite') !== 2 || records.number(generation, 'Pos_Gen') !== 1) return undefined
  return { tank: tanks[0]!, machine: machine!, ...(heaters[0] ? { backup: heaters[0] } : {}) }
}

/** One set of radiators for each home. A row with electric emitters beside them is not carried. */
const everyHomeAlike = (circuits: readonly XmlNode[], homes: number) => circuits.length === homes && alike(circuits)

function plantOf({ records, approximated, blockers, homes }: Reading): Plant | undefined {
  const index = records.number(records.building, 'Index'), all = records.list(records.input, 'Generation_Collection', 'Generation')
  const generations = all.filter(item => index !== undefined && records.number(item, 'Id_Bat') === index)
  const emitters = records.list(records.group, 'Emetteur_Collection', 'Emetteur')
  const typed = (type: number) => emitters.filter(item => (records.number(pipesOf(records, item), 'Type_2nd') ?? 0) === type)
  const circuits = typed(1), [radiators] = circuits, [emitter] = typed(0)
  if (!radiators || !everyHomeAlike(circuits, homes) || emitters.length !== homes + (emitter ? 1 : 0) || (emitter && homes > 1)) return void blockers.add('HEATING_EMITTERS')
  const generation = generationOf(records, radiators, generations), pump = pumpOf(records, generation, homes)
  // A project may write one electric generation for the emitters of several buildings.
  const own = emitter && generationOf(records, emitter, all), heaters = own && own !== generation ? heatersOf(records, own) : undefined
  if (!generation || !pump || generations.some(item => item !== generation && item !== own) ||
      (emitter && (heaters?.length !== 1 || tanksOf(records, own).length > 0))) return void blockers.add('HEATING_SYSTEM')
  if (own && !generations.includes(own)) approximated.add('SHARED_ELECTRIC_GENERATOR')
  return { generation, ...pump, radiators, circuit: pipesOf(records, radiators)!, ...(emitter ? { electric: { emitter, generator: heaters![0]! } } : {}) }
}

/** Classe_Variation_Spatiale_Chaud in the order of Annexe III Tableau 82. */
const spatialClasses = ['A', 'B1', 'B2', 'B3', 'C'] as const

/** What both emitters declare, or undefined when one value is missing or not carried. */
function emissionOf(records: Records, emitter: XmlNode, share = records.number(emitter, 'Rat_s_ch')) {
  const spatialClass = spatialClasses[(records.number(emitter, 'Classe_Variation_Spatiale_Chaud') ?? 0) - 1]
  const status = statuses[records.number(emitter, 'Statut_Variation_Temporelle_Chaud') ?? -1], variationK = records.amount(emitter, 'Delta_Temp_vt_ch')
  // Typology 2 is a wall emitter which radiates, with 0.70 of its heat by convection in Tableau 85. So are hot-water radiators.
  if (records.number(emitter, 'Is_emetteur_chaud') !== 1 || records.number(emitter, 'Typologie_Emetteur_Chaud') !== 2 || !spatialClass || !status ||
      variationK === undefined || !positive(share) || records.number(emitter, 'Rat_t_ch') !== 1 ||
      !records.off(emitter, 'detection_presence', 'Per_dos', 'Carac_Haut_Plafond', 'Is_emetteur_froid')) return undefined
  return { share, emission: { spatialClass, ceilingBand: 'BELOW_4' as const, temporalControl: { status, variationK } } }
}

function emittersOf({ records, mapped, blockers, homes }: Reading, plant: Plant, { id, groupId }: Names) {
  const parts = records.list(records.group, 'Emetteur_Collection', 'Emetteur').map(item => records.number(item, 'Rat_s_ch'))
  // The radiators of all homes together serve the whole floor.
  const water = emissionOf(records, plant.radiators, homes > 1 && wholeFloor(parts) ? 1 : undefined), electric = plant.electric && emissionOf(records, plant.electric.emitter)
  if (!water || (plant.electric && !electric) || Math.abs(water.share + (electric?.share ?? 0) - 1) > 1e-6) return void blockers.add('HEATING_EMITTERS')
  mapped.add('RADIATORS')
  if (!plant.electric || !electric) {
    return { kind: 'SINGLE_HYDRONIC_RADIATOR', ...water.emission, servedAreaRatio: 1, servedEnergyRatio: 1, presenceDetection: 'NONE', localFans: 'NONE',
      backLoss: 'NONE' } as DhSingleHydronicRadiatorEmitterInput
  }
  mapped.add('ELECTRIC_EMITTER')
  return { kind: 'HYDRONIC_RADIATORS_AND_ELECTRIC_EMITTER', groupId, radiators: water.emission,
    electric: { convectionCategory: 'WALL_RADIANT', ...electric.emission, servedAreaRatio: electric.share, source: file, emitterId: id + '-electric-emitter',
      generator: { kind: 'DIRECT_JOULE', service: 'HEATING', groupId, generatorId: id + '-electric-heater', generationId: id + '-electric-generation',
        nominalPower: 1000 * records.number(plant.electric.generator, 'Pmax')! } } } as RadiatorsWithElectricEmitterInput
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

/** b of the unheated space which the pipes cross. Without pipes outside the heated volume it is not used. */
function spaceAround({ records }: Reading, circuit: XmlNode, unheatedLengthM: number) {
  if (unheatedLengthM === 0) return 1
  const link = records.number(circuit, 'Id_Et')
  return records.amount(records.list(records.building, 'Espace_Tampon_Collection', 'Espace_Tampon_Non_Solarise')
    .find(item => link !== undefined && records.number(item, 'Index') === link), 'b_et_ns')
}

/**
 * A pump of variable speed counts as one only in a circuit of variable flow (§8.7.3.3.2.7). At the nominal flow the ratio
 * of Eq. 862 is 1, so both of its laws give the consumption of constant speed.
 */
function pumpControlOf(records: Records, circuit: XmlNode, flowControl: string | undefined) {
  const written = pumps[records.number(circuit, 'Gest_Circ_2nd_Ch') ?? -1]
  return written?.startsWith('VARIABLE') && flowControl !== 'VARIABLE' ? 'CONSTANT_SPEED' : written
}

function circuitOf(reading: Reading, { circuit }: Plant, { id, groupId, generationId }: Names) {
  const { records, blockers } = reading, amount = (name: string) => records.amount(circuit, name)
  const departure = amount('Theta_Dep_Dim_Ch'), drop = amount('Delta_Theta_Em_Dim_Ch'), flow = amount('Qnom_Ch'), power = amount('Pcirculateur_Ch')
  const heatedLengthM = amount('Lvc'), unheatedLengthM = amount('Lhvc') ?? 0, heatedU = amount('Umoyen_Vc_Ch'), unheatedU = amount('Umoyen_Hvc_Ch') ?? 0
  const flowControl = flows[records.number(circuit, 'Mode_Reg_Debit_Ch') ?? 0], pumpControl = pumpControlOf(records, circuit, flowControl)
  const temperatureControl = positive(departure) ? waterLaw(reading, circuit, departure) : undefined, space = spaceAround(reading, circuit, unheatedLengthM)
  if (!temperatureControl || !positive(drop) || !positive(flow) || power === undefined || heatedLengthM === undefined || heatedU === undefined ||
      space === undefined || !flowControl || !pumpControl) return void blockers.add('HEATING_CIRCUIT')
  const hydraulic = {
    groupId, generationId, groupCircuitId: id + '-heating-circuit', intergroupId: id + '-heating-branch', groupType: 1, intergroupType: 1, function: 'HEATING',
    flowControl, temperatureControl, nominalEmitterDropK: drop, nominalFlowM3PerHour: flow,
    ...(flowControl === 'VARIABLE' ? { residualFlowM3PerHour: amount('Q2nd_Resid') ?? 0 } : {}),
    pumpControl, groupPumpPowerW: power,
    network: { kind: 'WHOLE_RADIATOR_NETWORK', heatedLengthM, heatedLinearUWattsPerMK: heatedU, unheatedLengthM, unheatedLinearUWattsPerMK: unheatedU, declarationReference: file },
    intergroup: { kind: 'NO_PHYSICAL_BRANCH', heatedLengthM: 0, unheatedLengthM: 0, pumpPowerW: 0 }
  }
  // Eq. 983: the highest mean temperature of the water at the design point.
  const highest = 'designReturnC' in temperatureControl ? temperatureControl.designReturnC! + drop / 2 : departure! - drop / 2
  return { hydraulic, unheatedBufferFactor: space, generationControl: { kind: 'NETWORK_FOLLOWING', distributionMaximumC: highest, generatorMaximumC: highest } }
}

const matrixOf = (text: string | undefined) => (text ?? '').split(';').map(row => row.trim().split(/\s+/).filter(Boolean).map(value => Number(value.replace(',', '.'))))

// The rows and columns filled for each count of declared temperatures (Annexe III Tableau 150), in matrices
// whose rows are 23.5, 32.5, 42.5, 51 and 60 °C of water and whose columns are -15, -7, 2, 7 and 20 °C of air.
const waterC = [23.5, 32.5, 42.5, 51, 60], airC = [-15, -7, 2, 7, 20]
const waterRows = [[1], [1, 2], [1, 2, 3], [0, 1, 2, 3], [0, 1, 2, 3, 4]], airColumns = [[3], [1, 3], [1, 2, 3], [1, 2, 3, 4], [0, 1, 2, 3, 4]]

/** One performance mode as three matrices: COP, absorbed power in kW and the status of each value. */
function tables(records: Records, machine: XmlNode, mode: 'Ch' | 'Ecs') {
  const read = (name: string) => matrixOf(records.text(machine, name + '_' + mode))
  const cop = read('Performance'), power = read('Pabs'), status = read('COR')
  return (row: number, column: number) => {
    const values = { cop: cop[row]?.[column], watts: 1000 * (power[row]?.[column] ?? 0), status: statuses[(status[row]?.[column] ?? 0) - 1] }
    return positive(values.cop) && positive(values.watts) && values.status ? { cop: values.cop, watts: values.watts, status: values.status } : undefined
  }
}

/** Without measured values: the declared pivot, or the default COP with the declared power (Annexe III §8.23.3.1). */
function pivotOf(records: Records, machine: XmlNode, mode: 'Ch' | 'Ecs') {
  const choice = records.number(machine, 'Statut_Val_Pivot_' + mode), cop = records.number(machine, 'Val_Cop_' + mode)
  const watts = 1000 * (records.amount(machine, 'Val_Pabs_' + mode) ?? 0)
  if (!positive(watts)) return undefined
  if (choice === 1 && positive(cop)) return { kind: 'DECLARED_COP', declaredCopPivot: cop, absorbedPowerPivotW: watts }
  return choice === 2 ? { kind: 'SOURCE_DEFAULT_COP', absorbedPowerPivotW: watts } : undefined
}

function heatingPerformance(records: Records, machine: XmlNode): object | undefined {
  if (records.number(machine, 'Statut_Donnee_Ch') === 2) {
    const performance = pivotOf(records, machine, 'Ch')
    // 2.8 is the default COP at the pivot, Eq. 1238.
    return performance && { performance: { ...performance, nominalHeatingPowerAt7W: performance.absorbedPowerPivotW * (performance.declaredCopPivot ?? 2.8) } }
  }
  const rows = waterRows[(records.number(machine, 'Theta_Aval_Air_Eau_Ch') ?? 0) - 1], columns = airColumns[(records.number(machine, 'Theta_Amont_Air_Eau_Ch') ?? 0) - 1]
  if (records.number(machine, 'Statut_Donnee_Ch') !== 1 || !rows || !columns) return undefined
  const cell = tables(records, machine, 'Ch'), cells = rows.map(row => columns.map(column => cell(row, column)))
  const pivot = cell(1, 3)
  if (!pivot || cells.flat().includes(undefined)) return undefined
  const values = { meanWaterTemperaturesC: rows.map(row => waterC[row]), airTemperaturesC: columns.map(column => airC[column]),
    cop: cells.map(row => row.map(item => item!.cop)), absorbedPowerW: cells.map(row => row.map(item => item!.watts)),
    performanceStatus: cells.map(row => row.map(item => item!.status)) }
  if (rows.length === 5 && columns.length === 5) return values
  return { performance: { kind: 'SOURCE_COMPLETE_MEASURED_HEATING', downstreamSelectionCount: rows.length, upstreamSelectionCount: columns.length, ...values,
    nominalHeatingPowerAt7W: pivot.cop * pivot.watts, measurementProvenance: { source: file, basis: 'Values and statuses as written in the study file' } } }
}

/** Hot water: the one measured pair at the pivot, 7 °C outdoors and 45 °C water, or no measurement at all. */
function waterPerformance(records: Records, machine: XmlNode) {
  const status = records.number(machine, 'Statut_Donnee_Ecs')
  if (status === 2) return pivotOf(records, machine, 'Ecs')
  const pivot = tables(records, machine, 'Ecs')(4, 2)
  if (status !== 1 || !pivot || records.number(machine, 'Theta_Aval_Air_Eau_Ecs') !== 1 || records.number(machine, 'Theta_Amont_Air_Eau_Ecs') !== 1) return undefined
  return { kind: 'MEASURED_PIVOT', status: pivot.status, copPivot: pivot.cop, absorbedPowerPivotW: pivot.watts }
}

function limitsOf(records: Records, machine: XmlNode, mode: 'Ch' | 'Ecs') {
  const selector = ['NONE', 'EITHER', 'BOTH'][records.number(machine, 'Lim_Theta_' + mode) ?? 0]
  const outdoor = records.number(machine, 'Theta_Min_Am_' + mode), water = records.number(machine, 'Theta_Max_Av_' + mode)
  if (!selector || selector === 'NONE') return selector && { selector }
  if (outdoor === undefined || water === undefined) return undefined
  return { selector, minimumOutdoorAirC: outdoor, [mode === 'Ch' ? 'maximumDepartureWaterC' : 'maximumDownstreamWaterC']: water }
}

/** Annexe III §8.23.3.6.3: on and off, or continuous down to a lowest load. */
function compressorOf(records: Records, machine: XmlNode) {
  // Tableau 216: 2 is the typology of radiators and 3 the default for a water circuit. The file decides.
  const emitterTypology = records.number(machine, 'Typo_Emetteur_Ch')
  if (records.number(machine, 'Statut_Fonct_Part_Ch') !== 1 || (emitterTypology !== 2 && emitterTypology !== 3)) return undefined
  const mode = records.number(machine, 'Fonctionnement_Compresseur_Ch'), status = records.number(machine, 'Statut_Fonctionnement_Continu_Ch')
  if (mode === 2) return { kind: 'ON_OFF', emitterTypology }
  if (mode === 1 && status === 2) return { kind: 'VARIABLE', emitterTypology, continuous: { status: 'SOURCE_DEFAULT' } }
  const lowest = records.number(machine, 'LRcontmin_Ch'), ratio = records.number(machine, 'CCP_LRcontmin_Ch')
  if (mode !== 1 || !statuses[status ?? -1] || !positive(lowest) || !positive(ratio)) return undefined
  return { kind: 'VARIABLE', emitterTypology, continuous: { status: statuses[status!], minimumLoadingRatio: lowest, copRatioAtMinimum: ratio } }
}

/** Statut_Taux_Ch (AMB-090): 0 certified, 1 justified. The text gives 2 and 3 for a default, but also 2 for a declared value, which is then not carried. */
function auxiliariesOf({ records, approximated }: Reading, machine: XmlNode) {
  const status = records.number(machine, 'Statut_Taux_Ch'), ratio = records.amount(machine, 'Taux_Ch')
  if (status === 3 || (status === 2 && !positive(ratio))) return { status: 'SOURCE_DEFAULT' }
  if (!statuses[status ?? -1] || !positive(ratio)) return undefined
  if (status === 0) approximated.add('AUXILIARY_STATUS')
  return { status: statuses[status!], ratio }
}

function machineOf(reading: Reading, { machine }: Plant, { groupId, generationId, generatorId }: Names) {
  const { records, mapped, blockers } = reading, owner = { groupId, generationId, generatorId }
  const heating = heatingPerformance(records, machine), water = waterPerformance(records, machine), compressor = compressorOf(records, machine)
  const limits = limitsOf(records, machine, 'Ch'), waterLimits = limitsOf(records, machine, 'Ecs'), idleRatio = auxiliariesOf(reading, machine)
  if (!heating || !water || !compressor || !limits || !waterLimits || !idleRatio) return void blockers.add('HEAT_PUMP_VALUES')
  mapped.add('HEAT_PUMP')
  return { kind: 'SHARED_AIR_OUTDOOR_WATER', ...owner,
    heating: { kind: 'AIR_OUTDOOR_WATER_HEATING', ...owner, service: 'HEATING', identicalMachines: 1, compressor, limits, idleRatio, ...heating },
    ecs: { kind: 'AIR_OUTDOOR_WATER_ECS', service: 'ECS', limits: waterLimits, performance: water } }
}

/** Statut_Delta_Theta of Annexe III §9.14: 1 entered, 2 the default of 2 K. */
function hysteresisOf(records: Records, tank: XmlNode, name: 'Base' | 'Appoint') {
  const status = records.number(tank, 'Statut_Delta_Theta_' + name), kelvin = records.amount(tank, 'Delta_Theta_' + name.toLowerCase())
  if (status === 2) return { status: 'SOURCE_DEFAULT_2K' }
  return status === 1 && kelvin !== undefined ? { status: 'ENTERED', kelvin } : undefined
}

function elementOf(records: Records, tank: XmlNode, id: string) {
  const elements = records.child(tank, 'Source_Ballon_Appoint_Collection')?.children ?? [], element = elements[0]
  const power = records.number(element, 'Pmax'), zones = [records.number(tank, 'z_appoint'), records.number(tank, 'z_reg_appoint')]
  const relativeHeight = records.amount(tank, 'hech_appoint'), programming = programmes[records.number(tank, 'type_gest_th_appoint') ?? -1]
  const hysteresis = hysteresisOf(records, tank, 'Appoint'), fraction = records.number(tank, 'f_aux')
  const heatedFraction = records.number(tank, 'Statut_faux') === 2 ? { status: 'SOURCE_DEFAULT_HALF' } : { status: 'ENTERED', fraction }
  if (elements.length !== 1 || element!.name !== 'Source_Ballon_Appoint_Effet_Joule' || records.number(element, 'Rdim') !== 1 || !positive(power) ||
      !zones.every(zone) || relativeHeight === undefined || !programming || !hysteresis || !positive(fraction)) return undefined
  return { kind: 'INTEGRATED_TANK_JOULE_BACKUP', generatorId: id + '-tank-element', nominalPowerW: 1000 * power, identicalGenerators: 1, zone: zones[0], sensorZone: zones[1],
    relativeHeight, programming, hysteresis, heatedFraction, source: file, basis: 'ACTUAL_DECLARATION' }
}

/** The tank of the Th-D study with the control and the element which that study does not need. */
function tankOf({ records, mapped, approximated, blockers }: Reading, { tank }: Plant, names: Names, carried: Record<string, unknown>) {
  const type = records.number(tank, 'Type_prod_stockage'), maximum = records.number(tank, 'Theta_Max'), relativeHeight = records.amount(tank, 'hech_base')
  const programming = programmes[records.number(tank, 'type_gest_th_base') ?? -1], hysteresis = hysteresisOf(records, tank, 'Base'), sensor = records.number(tank, 'z_reg_base')
  const element = type === 1 ? elementOf(records, tank, names.id) : undefined
  if (records.number(tank, 'Theta_Cons') !== 55 || !positive(maximum) || relativeHeight === undefined || !programming || !hysteresis || !zone(sensor) ||
      (type === 1 && !element)) return void blockers.add('TANK_CONTROL')
  mapped.add('TANK')
  approximated.add('CHARGE_EXCHANGER')
  const { volume, standingLossStatus, standingLossCoefficient, assemblyId, tankId } = carried
  return {
    ...(element ? { kind: 'INDIRECT_SHARED_HP_ECS_TANK_WITH_INTEGRATED_JOULE', productionType: 1, backup: element }
      : { kind: 'BASE_ONLY_INDIRECT_SHARED_HP_ECS_TANK', productionType: 0, backup: 'NONE' }),
    storageService: 'ECS_ONLY', position: { kind: 'HEATED_VOLUME' }, connection: 'LOWER_INDIRECT_CHARGE_EXCHANGER', volume, maximumTemperature: maximum + 273.15,
    standingLossStatus, ...(standingLossCoefficient === undefined ? {} : { standingLossCoefficient }),
    chargeExchanger: { kind: 'SOURCE_CONVENTIONAL_6V', relativeHeight }, controller: { baseSensorZone: sensor, programming, hysteresis },
    assemblyId, tankId, groupId: names.groupId, generationId: names.generationId, generatorId: names.generatorId
  }
}

/** The cascade of §8.18. The two priorities are the ones of the file, the lower first. */
function backupOf({ records, mapped, blockers }: Reading, { backup, machine }: Plant, { id, groupId, generationId }: Names) {
  if (!backup) return undefined
  const heatPump = records.number(machine, 'Idpriorite_Ch'), own = records.number(backup, 'Idpriorite_Ch')
  if (!positive(heatPump) || !positive(own) || own <= heatPump) return void blockers.add('HEATING_SYSTEM')
  mapped.add('HEATING_BACKUP')
  return { kind: 'DIRECT_JOULE_HEATING_BACKUP', generatorId: id + '-heating-backup', generationId, groupId, service: 'HEATING', nominalPowerW: 1000 * records.number(backup, 'Pmax')!,
    identicalGenerators: 1, generationManagement: 'CASCADE', heatingPriority: { heatPump, backup: own }, source: file, basis: 'ACTUAL_DECLARATION' }
}

/** Type_Pgrm_Ch of Annexe III Tableau 92, and Idraccord_Reseau_Gen of §8.4.2. */
function programmeOf({ records, blockers }: Reading, { generation }: Plant) {
  const kind = ['FIXED_CLOCK', 'CLOCK_WITH_ROOM_CONTROL', 'OPTIMIZER'][(records.number(records.group, 'Type_Pgrm_Ch') ?? 0) - 1]
  const connection = ['ISOLATABLE', 'PERMANENT'][records.number(generation, 'Idraccord_Reseau_Gen') ?? 0]
  if (!kind || !connection || records.number(generation, 'Type_Gestion_Chaud_Gen') !== 2) return void blockers.add('HEATING_PROGRAMME')
  return { kind, connection }
}

/** What has no place in the installation but would change the Cep. */
function surroundings({ records, approximated, blockers }: Reading) {
  if ([records.input, records.building].some(node => records.any(node, 'PV_install_Collection'))) blockers.add('ELECTRICITY_PRODUCTION')
  if (records.any(records.building, 'Ascenseur_Collection', 'Escalator_Collection')) blockers.add('SHARED_SERVICES')
  const link = records.number(records.child(records.list(records.group, 'Emetteur_ECS_Collection', 'Emetteur_ECS')[0], 'Distribution_Groupe_ECS'), 'Id_Dist_Primaire')
  const branch = records.list(records.input, 'Distribution_Intergroupe_ECS_Collection', 'Distribution_Intergroupe_ECS').find(item => link !== undefined && records.number(item, 'Index') === link)
  if (branch && !records.off(branch, 'Type_Reseau_Intergroupe_ECS')) blockers.add('HOT_WATER_NETWORK')
  const lamps = records.list(records.group, 'Eclairage_Collection', 'Eclairage')
  if (lamps.some(item => (records.number(item, 'Pecl_tot') ?? 1) !== 1)) approximated.add('LIGHTING_POWER')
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
/** The whole day is the one entry which every reading of the hours gives the same meaning. */
const detectedForPartOfTheDay = ({ lighting: { presenceDetection: hours } }: CarParkInstallation['parks'][number]) =>
  hours !== 'NONE' && [hours.weekdays, hours.weekend].some(ranges => !ranges.some(([start, end]) => start === 0 && end === 24))
const ventilated = ({ parks }: CarParkInstallation) => parks.some(park => park.ventilation !== 'NONE')

/** The edition of the regulation, when a study file is enough for it. */
function editionOf(written: string | undefined, given: string | undefined, blockers: Lines) {
  const date = isPermitDate(written) ? written : given, edition = residentialEdition(date)
  if (!edition) return void blockers.add('PERMIT_DATE')
  return uses2026Envelope(edition) ? void blockers.add('LATER_ENVELOPE') : { date: date as string, edition }
}

type HotWater = { readonly system: { readonly emitter?: object, readonly secondary?: object, readonly tank: Readonly<Record<string, unknown>> } }
/** The parts of the Th-D study which are read here. `importRseeSummer` wrote them. */
interface SummerStudy {
  readonly building: Building
  readonly assumptions: readonly { readonly inputPath: string }[]
  readonly installation: {
    readonly house: { readonly dh: { readonly siteAltitude: number, readonly floorAboveGround: number, readonly windExposure: string,
      readonly bayOpenings: 'NONE' | { readonly bayIds: readonly string[], readonly initialTemperatureOnlyRatios?: unknown } } }
    readonly components: readonly { readonly id: string }[]
  }
}
type SharedPump = Pick<SharedAirWaterHeatPumpComponent, 'system' | 'emitter' | 'hydraulic'>

/** The engine's own starting point: 19 °C indoors, windows closed, water in the pipes at 20 °C. */
function startsOf(component: SharedPump, study: SummerStudy, { groupId, generationId }: Names) {
  const thermal = { endHour: 0, air: 292.15, resolution: 292.15, mass: 292.15 }
  const heating = { groupId, generationId, endHour: 0, thermal, recoveredHydraulicHeat: { convective: 0, radiative: 0 }, generationCarry: 0, operatingWaterC: 20 }
  const { location } = study.building, home = meanHome(study.building).zones[0]!, group = home.groups[0]!
  const { circuit } = resolveSiteHeatingCircuit(component.hydraulic, location, location.altitude)
  const prepared = prepareResidentialSharedHpConnectedHour(component.system, { group, usage: home.usage },
    { groupId, generationId, emitter: hydronicMember(component.emitter), hydraulic: circuit })
  const ambient = indirectHpStorageAmbient(component.system.storage, { heatingAuthorized: true, coolingAuthorized: false, outdoorAirC: 0 as never })
  return { thermal, start: { thc: { connected: prepared.initialCheckpoint(ambient, heating as never, component.emitter), undersizedHours: { heating: 0, ecs: 0 } }, dh: heating } }
}

function houseOf(study: SummerStudy, programme: { kind: string, connection: string }, thermal: object, { id, buildingId, groupId }: Names, carParks?: CarParkInstallation) {
  const { dh } = study.installation.house, configurationId = id + '-year', source = file
  const bayIds = dh.bayOpenings === 'NONE' ? [] : dh.bayOpenings.bayIds
  return { dh, thc: {
    configurationId, siteAltitude: dh.siteAltitude, floorAboveGround: dh.floorAboveGround, windExposure: dh.windExposure,
    seasonalNetworkConnections: { kind: 'UNIFORM', connection: programme.connection, source },
    bayOpenings: dh.bayOpenings === 'NONE' ? 'NONE' : Object.fromEntries(Object.entries(dh.bayOpenings).filter(([key]) => key !== 'initialTemperatureOnlyRatios')),
    heatingProgramming: { kind: programme.kind, exteriorBaseTemperature: { kind: 'SOURCE_DEPARTMENT_ALTITUDE' } },
    heatingScenarioTail: { selectors: [0, 0, 0, 0, 0, 1], provenance: { source: 'Conventional schedule after the end of the year', id: id + '-tail' } },
    installedUses: { parkingLighting: carParks ? 'CAR_PARK' : 'NONE', commonAreaLighting: study.building.zones[0]!.usage === 2 ? 'HALLS_AND_STAIRS' : 'NONE', parkingVentilation: carParks && ventilated(carParks) ? 'CAR_PARK' : 'NONE', ...(carParks ? { carParks } : {}), occupantMobility: 'NONE', ecsCirculation: 'NONE', electricalStorage: 'NONE' },
    initialCheckpoint: { kind: 'CALLER_AUTHORED_START', origin: { id: id + '-start', description: 'Importer default: 19 °C indoors with the windows closed' }, seasonHistory: [],
      state: { configurationId, buildingId, groupId, endHour: 0, thermal, humidity: 0.006, operativeTemperature: 292.15,
        openingStates: bayIds.map(bayId => ({ groupId, bayId, endHour: 0, interval: { lower: 0, upper: 0 } })),
        shutterHistory: { previousMaximumC: 0, currentMaximumC: 'EMPTY' }, effectiveHeating: { utcDay: 0, authorized: true }, restartHeatingTarget: 0 } }
  } }
}

/** The equipment of the house as one component, or undefined after naming what is in the way. */
function installationOf(reading: Reading, names: Names, hotWater: HotWater) {
  const plant = plantOf(reading)
  if (!plant) return undefined
  const emitter = emittersOf(reading, plant, names), circuit = circuitOf(reading, plant, names), heatPump = machineOf(reading, plant, names)
  const storage = tankOf(reading, plant, names, hotWater.system.tank), heatingBackup = backupOf(reading, plant, names), programme = programmeOf(reading, plant)
  if (!emitter || !circuit || !heatPump || !storage || !programme) return undefined
  const component = {
    id: 'heat-pump', kind: 'SHARED_AIR_WATER_HEAT_PUMP',
    system: { kind: 'SINGLE_GROUP_SHARED_HP_WITH_INDIRECT_ECS_STORAGE', emitter: { ...hotWater.system.emitter, generationId: names.generationId },
      secondary: hotWater.system.secondary, storage, heatPump, ...(heatingBackup ? { heatingBackup } : {}) },
    emitter, distribution: 'DECLARED_TYPE1_RADIATOR_HYDRAULIC', ...circuit
  }
  return { component, programme }
}

const equipment = { heating: 'HEAT_PUMP_DOUBLE_SERVICE', domesticHotWater: 'HEAT_PUMP_DOUBLE_SERVICE', ventilation: 'HYGRO_SINGLE_FLOW', cooling: 'NONE', ceilingFans: 'NONE' }

/** The Th-D study with its real installation, and what Cep asks for beside it. */
function studyFrom(summer: SummerStudy, installed: NonNullable<ReturnType<typeof installationOf>>, permit: { date: string, edition: string }, names: Names, carParks?: CarParkInstallation): StudyDeclaration {
  const { thermal, start } = startsOf(installed.component as unknown as SharedPump, summer, names)
  const ventilation = summer.installation.components.find(item => item.id === 'ventilation')
  return {
    ...summer, permitDepositDate: permit.date, actualEquipment: equipment, scenario: { kind: 'ACTUAL', id: names.id + '-equipment' },
    assumptions: [...summer.assumptions.filter(item => item.inputPath !== 'installation.components'),
      { inputPath: 'installation.components[0]', basis: 'SOURCE_DECLARATION', source: file, description: 'Heat pump, emitters, circuit and tank as declared in the study file. See the import report for the conventions.' },
      { inputPath: 'installation.house.thc.initialCheckpoint', basis: 'CALLER_ASSUMPTION', source: 'Importer default', description: 'State of the house and its equipment at the end of hour zero.' }],
    cep: { edition: permit.edition, partId: names.buildingId, applicability: 'ORDINARY_NEW_METROPOLITAN_RESIDENTIAL_FULL_R172_4', constraint: { basis: 'CHAPTER_V_ESTABLISHED', category: 1 } },
    installation: { house: houseOf(summer, installed.programme, thermal, names, carParks), components: [{ ...installed.component, start }, ventilation],
      services: { HEATING: 'heat-pump', DOMESTIC_HOT_WATER: 'heat-pump', VENTILATION: 'ventilation' } }
  } as unknown as StudyDeclaration
}

const represented: readonly RseeSummerCode[] = ['HEATING_REPRESENTED', 'HOT_WATER_REPRESENTED']

/**
 * Import one single-family house, or houses or flats with the same equipment in one group, of a study file with its heating and hot water, to calculate its Cep.
 * The envelope is the one of `importRsee` and the ventilation, inertia and tank those of `importRseeSummer`.
 * A house whose installation is not carried in full comes back with the reasons in `blockers` and without a declaration.
 */
export function importRseeEnergy(xml: string, options: RseeEnergyOptions = {}): RseeEnergyImport {
  const { permitDepositDate, ...shared } = options, summer = importRseeSummer(xml, shared)
  const ledger = new Ledger(), source = readStudy(xml, ledger), node = source.buildings[summer.envelope.report.building.position]!
  const zoneNode = zonesOf(ledger, node)[0]!, mapped = new Lines(), approximated = new Lines(), blockers = new Lines()
  const reading: Reading = { records: new Records(source.input, node, zoneNode, groupsOf(ledger, zoneNode)[0]!), mapped, approximated, blockers, homes: summer.envelope.report.building.dwellings }
  const permit = editionOf(ledger.text(source.simulation, 'Date_depot_PC'), permitDepositDate, blockers)
  surroundings(reading)
  const carParks = sharedCarParks(reading)
  const study = summer.declaration as unknown as SummerStudy | undefined
  const { id, building } = summer.envelope.declaration
  const names: Names = { id, buildingId: building.id, groupId: building.zones[0]!.groups[0]!.id, generationId: id + '-generation', generatorId: id + '-heat-pump' }
  // A house blocked in Th-D still gets the reasons of its heating.
  const hotWater = study?.installation.components.find(item => item.id === 'hot-water') as HotWater | undefined ?? { system: { tank: {} } }
  const installed = installationOf(reading, names, hotWater)
  let declaration: StudyDeclaration | undefined
  if (study && installed && permit && !blockers.list().length) {
    try { declaration = studyFrom(study, installed, permit, names, carParks) } catch { blockers.add('EQUIPMENT_VALUES') }
  }
  const own = (notes: readonly RseeSummerNote[]) => notes.filter(note => !represented.includes(note.code))
  return { summer, mapped: [...summer.mapped, ...mapped.list()], approximated: [...own(summer.approximated), ...approximated.list()],
    blockers: [...summer.blockers, ...blockers.list()], ...(declaration ? { declaration } : {}) }
}
