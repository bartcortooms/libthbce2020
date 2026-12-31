// The heat pump on extracted air of a study file that heats the rooms and a tank for hot water in each home (Annexe III §16.6, AMB-379).
import { auxiliariesOf, continuousIn, extractPump, limitsOf, pivotOf, statuses, tables, type Mode, type Names, type Reading } from './rsee-equipment.js'
import { extractedAirOf, refusedAir } from './rsee-heaters.js'
import type { Records } from './rsee-records.js'
import type { XmlNode } from './rsee-xml.js'

const airOf = (records: Records, generation: XmlNode, machine: XmlNode) => {
  const upstream = records.number(machine, 'Id_Source_Amont')
  return records.list(generation, 'Source_Amont_Collection', 'Source_Amont').find(item => upstream !== undefined && records.number(item, 'Index') === upstream)
}

/** Whether this source of a tank is that machine, on extracted air alone. No file with the mixture is known, nor where such a file has its second table. */
export function onExtractedAir(records: Records, generation: XmlNode, machine: XmlNode) {
  const air = airOf(records, generation, machine)
  return machine.name === extractPump && records.number(machine, 'Sys_Thermo_ds') === 6 && records.number(air, 'Id_Fl_Amont') === 2 && records.number(air, 'Source_Amont_Air') === 3
}

// Table 361: how many temperatures of the water were tested, in the order of Annexe III. The column is that of air of 20 °C in the tables for extracted air alone (tableau 364, p. 1458, and 372, p. 1464).
// Those for the mixture with outdoor air have one column more, for 0 °C, so their fourth is 15 °C (tableaux 363 and 371).
const modes = {
  _Ch: { columns: 5, waterC: [23.5, 32.5, 42.5, 51, 60], rows: [[1], [1, 2], [1, 2, 3], [0, 1, 2, 3], [0, 1, 2, 3, 4]] },
  _Ecs: { columns: 6, waterC: [5, 15, 25, 35, 45, 55, 65], rows: [[4], [3, 4], [2, 3, 4], [2, 3, 4, 5], [1, 2, 3, 4, 5], [1, 2, 3, 4, 5, 6], [0, 1, 2, 3, 4, 5, 6]] }
} as const
const column = 3

function performanceOf(records: Records, machine: XmlNode, mode: '_Ch' | '_Ecs') {
  const status = records.number(machine, 'Statut_Donnee' + mode), { waterC, columns, rows: choices } = modes[mode]
  if (status === 2) {
    if (records.number(machine, 'Statut_Val_Pivot' + mode) === 2) return { kind: 'SOURCE_DEFAULT' }
    const pivot = pivotOf(records, machine, mode)
    return pivot?.kind === 'DECLARED_COP' ? pivot : undefined
  }
  const rows: readonly number[] | undefined = choices[(records.number(machine, `Theta_Aval_Air_Extrait_Eau${mode}`) ?? 0) - 1], cell = tables(records, machine, mode, [waterC.length, columns]), cells = rows?.map(row => cell(row, column))
  if (status !== 1 || !rows || !cells || cells.includes(undefined) || records.number(machine, `Theta_Amont_Air_Extrait_Eau${mode}`) !== 1) return undefined
  return { kind: 'MEASURED', waterTemperaturesC: rows.map(row => waterC[row]), cop: cells.map(item => item!.cop), absorbedPowerW: cells.map(item => item!.watts), performanceStatus: cells.map(item => item!.status) }
}

function limitsIn(records: Records, machine: XmlNode, mode: '_Ch' | '_Ecs') {
  const limits = limitsOf(records, machine, mode)
  if (!limits || limits.selector === 'NONE') return limits
  const { selector, minimumOutdoorAirC: minimumSourceC, ...water } = limits
  return { selector, minimumSourceC, maximumWaterC: Object.values(water)[0] }
}

/** Page 1467: the compressor of this machine always follows the load. 2 is the default for what the load does. */
function compressorOf(records: Records, machine: XmlNode, mode: Mode = '_Ch') {
  const known = records.number(machine, 'Statut_Fonct_Part' + mode), kind = records.number(machine, 'Fonctionnement_Compresseur' + mode)
  if (kind !== 1) return undefined
  const continuous = known === 2 ? { status: 'SOURCE_DEFAULT' } : known === 1 ? continuousIn(records, machine, mode) : undefined
  return continuous && { kind: 'VARIABLE', continuous }
}

/** Statut_Taux of this sheet: 2 is a declared share and 3 the default (p. 1451). The page lets a share be 0. */
function idleOf(reading: Reading, machine: XmlNode) {
  const { records, approximated } = reading, status = records.number(machine, 'Statut_Taux_Ch'), ratio = records.amount(machine, 'Taux_Ch')
  if (status === 2 && ratio !== undefined && ratio > 0) return { status: 'DECLARED', ratio }
  if ((status !== 0 && status !== 1) || ratio !== 0) return auxiliariesOf(reading, machine, '_Ch')
  approximated.add('EXTRACT_AIR_PUMP_AT_REST')
  return { status: statuses[status], ratio }
}

/** The machine of one home with the way of its air, or undefined after naming what is missing. */
export function extractPumpOf(reading: Reading, generation: XmlNode, machine: XmlNode, { groupId, generationId, generatorId }: Pick<Names, 'groupId' | 'generationId' | 'generatorId'>) {
  const { records, mapped, approximated, blockers } = reading, owner = { groupId, generationId, generatorId }, source = airOf(records, generation, machine)!
  const heating = performanceOf(records, machine, '_Ch'), water = performanceOf(records, machine, '_Ecs'), limits = limitsIn(records, machine, '_Ch'), waterLimits = limitsIn(records, machine, '_Ecs')
  const compressor = compressorOf(records, machine), idleRatio = idleOf(reading, machine), air = extractedAirOf(reading, source, false)
  const refused = refusedAir(records, source)
  if (refused) return void blockers.add(refused)
  if (!heating || !water || !limits || !waterLimits || !compressor || !idleRatio || !air || !records.off(source, 'Pvent_Gaine')) return void blockers.add('HEAT_PUMP_VALUES')
  mapped.add('EXTRACT_AIR_HEAT_PUMP')
  approximated.add('EXTRACT_AIR_WITHOUT_LIMIT')
  return { kind: 'SHARED_EXTRACTED_AIR_WATER', ...owner,
    heating: { kind: 'EXTRACTED_AIR_WATER_HEATING', ...owner, service: 'HEATING', identicalMachines: 1, performance: heating, limits, idleRatio, compressor },
    ecs: { kind: 'EXTRACTED_AIR_WATER_ECS', service: 'ECS', performance: water, limits: waterLimits }, extractedAir: { ...air, addsOutdoorAir: false } }
}
