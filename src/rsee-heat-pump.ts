// The heat pump on outdoor air of a study file that heats the rooms and a tank for hot water (Annexe III §8.23 and §9.14).
import { auxiliariesOf, compressorIn, file, fitsEmitters, limitsOf, pivotOf, tables, type Names, type Reading } from './rsee-equipment.js'
import type { Records } from './rsee-records.js'
import type { XmlNode } from './rsee-xml.js'

/** The record of a machine that is a source of the tank and also heats the rooms. */
export const sharedPump = 'Source_Ballon_Base_Thermodynamique_Elec_DoubleService'

/** The same of a machine that can also cool, with the field that numbers its kind. */
export const coolingPump = 'Source_Ballon_Base_Thermodynamique_Elec_TripleService'
const numberOf: Readonly<Record<string, string>> = { [sharedPump]: 'Sys_Thermo_ds', [coolingPump]: 'Sys_Thermo_ts' }

/** Whether this source of a tank is an air/water machine on outdoor air. One that can also cool is read as it heats: it may cool other uses of the building (AMB-683). */
export function onOutdoorAir(records: Records, generation: XmlNode, machine: XmlNode) {
  const upstream = records.number(machine, 'Id_Source_Amont')
  const air = records.list(generation, 'Source_Amont_Collection', 'Source_Amont').find(item => upstream !== undefined && records.number(item, 'Index') === upstream)
  const kind = numberOf[machine.name]
  return kind !== undefined && records.number(machine, kind) === 1 && records.number(air, 'Id_Fl_Amont') === 2 && records.number(air, 'Source_Amont_Air') === 1
}

// The rows and columns filled for each count of declared temperatures (Annexe III Tableau 150), in matrices
// whose rows are 23.5, 32.5, 42.5, 51 and 60 °C of water and whose columns are -15, -7, 2, 7 and 20 °C of air.
const waterC = [23.5, 32.5, 42.5, 51, 60], airC = [-15, -7, 2, 7, 20]
const waterRows = [[1], [1, 2], [1, 2, 3], [0, 1, 2, 3], [0, 1, 2, 3, 4]], airColumns = [[3], [1, 3], [1, 2, 3], [1, 2, 3, 4], [0, 1, 2, 3, 4]]

type Cell = ReturnType<ReturnType<typeof tables>>
const valuesOf = (cells: readonly (readonly Cell[])[]) => ({ cop: cells.map(row => row.map(item => item!.cop)), absorbedPowerW: cells.map(row => row.map(item => item!.watts)),
  performanceStatus: cells.map(row => row.map(item => item!.status)) })

export function heatingPerformance(records: Records, machine: XmlNode): object | undefined {
  if (records.number(machine, 'Statut_Donnee_Ch') === 2) {
    const performance = pivotOf(records, machine, '_Ch')
    // 2.8 is the default COP at the pivot, Eq. 1238.
    return performance && { performance: { ...performance, nominalHeatingPowerAt7W: performance.absorbedPowerPivotW * (performance.declaredCopPivot ?? 2.8) } }
  }
  const rows = waterRows[(records.number(machine, 'Theta_Aval_Air_Eau_Ch') ?? 0) - 1], columns = airColumns[(records.number(machine, 'Theta_Amont_Air_Eau_Ch') ?? 0) - 1]
  if (records.number(machine, 'Statut_Donnee_Ch') !== 1 || !rows || !columns) return undefined
  const cell = tables(records, machine, '_Ch', [waterC.length, airC.length]), cells = rows.map(row => columns.map(column => cell(row, column)))
  const pivot = cell(1, 3)
  if (!pivot || cells.flat().includes(undefined)) return undefined
  const values = { meanWaterTemperaturesC: rows.map(row => waterC[row]), airTemperaturesC: columns.map(column => airC[column]), ...valuesOf(cells) }
  if (rows.length === 5 && columns.length === 5) return values
  return { performance: { kind: 'SOURCE_COMPLETE_MEASURED_HEATING', downstreamSelectionCount: rows.length, upstreamSelectionCount: columns.length, ...values,
    nominalHeatingPowerAt7W: pivot.cop * pivot.watts, measurementProvenance: { source: file, basis: 'Values and statuses as written in the study file' } } }
}

// The same for hot water (Tableau 177), with rows from 5 to 65 °C of water and columns of -7, 2, 7, 20 and 35 °C of air.
const tapC = [5, 15, 25, 35, 45, 55, 65], tapAirC = [-7, 2, 7, 20, 35]
const tapRows = [[4], [3, 4], [2, 3, 4], [2, 3, 4, 5], [1, 2, 3, 4, 5], [1, 2, 3, 4, 5, 6], [0, 1, 2, 3, 4, 5, 6]], tapColumns = [[2], [1, 2], [1, 2, 3], [0, 1, 2, 3], [0, 1, 2, 3, 4]]

/** Hot water: the measured points, or no measurement at all. */
export function waterPerformance(records: Records, machine: XmlNode) {
  const status = records.number(machine, 'Statut_Donnee_Ecs')
  if (status === 2) return pivotOf(records, machine, '_Ecs')
  const rows = tapRows[(records.number(machine, 'Theta_Aval_Air_Eau_Ecs') ?? 0) - 1], columns = tapColumns[(records.number(machine, 'Theta_Amont_Air_Eau_Ecs') ?? 0) - 1]
  if (status !== 1 || !rows || !columns) return undefined
  const cell = tables(records, machine, '_Ecs', [tapC.length, tapAirC.length]), cells = rows.map(row => columns.map(column => cell(row, column))), [[first]] = cells as [[ReturnType<typeof cell>]]
  if (cells.flat().includes(undefined)) return undefined
  if (rows.length === 1 && columns.length === 1) return { kind: 'MEASURED_PIVOT', status: first!.status, copPivot: first!.cop, absorbedPowerPivotW: first!.watts }
  return { kind: 'MEASURED_CELLS', downstreamWaterTemperaturesC: rows.map(row => tapC[row]), airTemperaturesC: columns.map(column => tapAirC[column]), ...valuesOf(cells) }
}

/** Tableau 216 (p. 809): 2 is the class of radiators and 3 the default for a water circuit. A class of other emitters contradicts the radiators, and these decide (AMB-287). */
function classOf({ records, approximated }: Reading, machine: XmlNode) {
  const given = records.number(machine, 'Typo_Emetteur_Ch')
  if (given !== 1 && given !== 4) return given
  approximated.add('EMITTER_CLASS_CORRECTED')
  return 2
}

/** The heat pump of a study file, or `count` equal ones. The powers are those of one. `ofFloor`: a heated floor is its main emitter, which has a class of its own. */
export function machineOf(reading: Reading, machine: XmlNode, { groupId, generationId, generatorId }: Pick<Names, 'groupId' | 'generationId' | 'generatorId'>, count = 1, ofFloor = false) {
  const { records, mapped, blockers } = reading, owner = { groupId, generationId, generatorId }
  if (ofFloor && !fitsEmitters(reading, machine, '_Ch', [1, 3])) return undefined
  const typology = ofFloor ? undefined : classOf(reading, machine)
  const heating = heatingPerformance(records, machine), water = waterPerformance(records, machine), compressor = compressorIn(records, machine, '_Ch', 'Statut_Fonct_Part_Ch', typology)
  const limits = limitsOf(records, machine, '_Ch'), waterLimits = limitsOf(records, machine, '_Ecs'), idleRatio = auxiliariesOf(reading, machine, '_Ch')
  if (!heating || !water || !compressor || !limits || !waterLimits || !idleRatio) return void blockers.add('HEAT_PUMP_VALUES')
  mapped.add('HEAT_PUMP')
  return { kind: 'SHARED_AIR_OUTDOOR_WATER', ...owner,
    heating: { kind: 'AIR_OUTDOOR_WATER_HEATING', ...owner, service: 'HEATING', identicalMachines: count, compressor, limits, idleRatio, ...heating },
    ecs: { kind: 'AIR_OUTDOOR_WATER_ECS', service: 'ECS', limits: waterLimits, performance: water } }
}

/** What the Th-D study read of a tank: its volume and its loss. */
export const wallsOf = ({ volume, standingLossStatus, standingLossCoefficient }: Readonly<Record<string, unknown>>) =>
  ({ volume, standingLossStatus, ...(standingLossCoefficient === undefined ? {} : { standingLossCoefficient }) })
