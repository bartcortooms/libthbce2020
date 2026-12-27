// The heat pump on outdoor air of a study file that heats the rooms and a tank for hot water (Annexe III §8.23 and §9.14).
import { auxiliariesOf, compressorIn, file, limitsOf, pivotOf, tables, type Names, type Reading } from './rsee-equipment.js'
import type { Records } from './rsee-records.js'
import type { XmlNode } from './rsee-xml.js'

/** The record of a machine that is a source of the tank and also heats the rooms. */
const sharedPump = 'Source_Ballon_Base_Thermodynamique_Elec_DoubleService'

/** Whether this source of a tank is an air/water machine on outdoor air. */
export function onOutdoorAir(records: Records, generation: XmlNode, machine: XmlNode) {
  const upstream = records.number(machine, 'Id_Source_Amont')
  const air = records.list(generation, 'Source_Amont_Collection', 'Source_Amont').find(item => upstream !== undefined && records.number(item, 'Index') === upstream)
  return machine.name === sharedPump && records.number(machine, 'Sys_Thermo_ds') === 1 && records.number(air, 'Id_Fl_Amont') === 2 && records.number(air, 'Source_Amont_Air') === 1
}

// The rows and columns filled for each count of declared temperatures (Annexe III Tableau 150), in matrices
// whose rows are 23.5, 32.5, 42.5, 51 and 60 °C of water and whose columns are -15, -7, 2, 7 and 20 °C of air.
const waterC = [23.5, 32.5, 42.5, 51, 60], airC = [-15, -7, 2, 7, 20]
const waterRows = [[1], [1, 2], [1, 2, 3], [0, 1, 2, 3], [0, 1, 2, 3, 4]], airColumns = [[3], [1, 3], [1, 2, 3], [1, 2, 3, 4], [0, 1, 2, 3, 4]]

function heatingPerformance(records: Records, machine: XmlNode): object | undefined {
  if (records.number(machine, 'Statut_Donnee_Ch') === 2) {
    const performance = pivotOf(records, machine, '_Ch')
    // 2.8 is the default COP at the pivot, Eq. 1238.
    return performance && { performance: { ...performance, nominalHeatingPowerAt7W: performance.absorbedPowerPivotW * (performance.declaredCopPivot ?? 2.8) } }
  }
  const rows = waterRows[(records.number(machine, 'Theta_Aval_Air_Eau_Ch') ?? 0) - 1], columns = airColumns[(records.number(machine, 'Theta_Amont_Air_Eau_Ch') ?? 0) - 1]
  if (records.number(machine, 'Statut_Donnee_Ch') !== 1 || !rows || !columns) return undefined
  const cell = tables(records, machine, '_Ch'), cells = rows.map(row => columns.map(column => cell(row, column)))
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
  if (status === 2) return pivotOf(records, machine, '_Ecs')
  const pivot = tables(records, machine, '_Ecs')(4, 2)
  if (status !== 1 || !pivot || records.number(machine, 'Theta_Aval_Air_Eau_Ecs') !== 1 || records.number(machine, 'Theta_Amont_Air_Eau_Ecs') !== 1) return undefined
  return { kind: 'MEASURED_PIVOT', status: pivot.status, copPivot: pivot.cop, absorbedPowerPivotW: pivot.watts }
}

/** The heat pump of a study file, or `count` equal ones. The powers are those of one. */
export function machineOf(reading: Reading, machine: XmlNode, { groupId, generationId, generatorId }: Pick<Names, 'groupId' | 'generationId' | 'generatorId'>, count = 1) {
  // Tableau 216: 2 is the typology of radiators and 3 the default for a water circuit. The file decides.
  const { records, mapped, blockers } = reading, owner = { groupId, generationId, generatorId }
  const heating = heatingPerformance(records, machine), water = waterPerformance(records, machine), compressor = compressorIn(records, machine, '_Ch', 'Statut_Fonct_Part_Ch', [2, 3])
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
