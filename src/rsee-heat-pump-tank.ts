// A tank of a study file that heat pumps on extracted air warm first and the substation of a heat network after them, with or without an exchanger beside it (Annexe III §9.12 and §9.14, AMB-498 and AMB-499).
import { auxiliariesOf, backupControlOf, limitsOf, matrixOf, pivotOf, positive, tables, waterCompressorIn, type Reading } from './rsee-equipment.js'
import { extractedAirOf, refusedAir } from './rsee-heaters.js'
import type { Records } from './rsee-records.js'
import type { XmlNode } from './rsee-xml.js'

/** The heat pumps of such a tank, the air that feeds them, and the substation behind them. */
export interface PumpedTank { readonly machine: XmlNode, readonly air: XmlNode, readonly backup: XmlNode }

const onlyIn = (records: Records, tank: XmlNode, collection: string, name: string) => {
  const [record, ...others] = records.child(tank, collection)?.children ?? []
  return record?.name === name && !others.length ? record : undefined
}
/** Whether a tank holds heating water, with an exchanger beside it that makes the hot water. */
const besideExchanger = (records: Records, tank: XmlNode) => records.number(tank, 'Type_accumulateur_ECS') === 2
/** Values that only an exchanger gives a use. */
const plain = (records: Records, tank: XmlNode) => records.off(tank, 'Type_accumulateur_ECS', 'Is_Retour_Boucle_Separe', 'qv_prim_ECS', 'Pw_circ_prim_ECS', 'Pw_circ_prim_RB')

/** The heaters of a single tank for hot water alone, when they are heat pumps on extracted air and a substation. */
export function pumpedTankOf(records: Records, generation: XmlNode, tank: XmlNode): PumpedTank | undefined {
  const machine = onlyIn(records, tank, 'Source_Ballon_Base_Collection', 'Source_Ballon_Base_Thermodynamique_Elec'), backup = onlyIn(records, tank, 'Source_Ballon_Appoint_Collection', 'Source_Ballon_Appoint_Reseau_Fourniture')
  const upstream = records.number(machine, 'Id_Source_Amont'), air = records.list(generation, 'Source_Amont_Collection', 'Source_Amont').find(item => upstream !== undefined && records.number(item, 'Index') === upstream)
  const expected: readonly [XmlNode | undefined, string, number][] = [[tank, 'Type_prod_stockage', 1], [tank, 'Id_Fou_Sto', 3], [tank, 'nb_assembl', 1], [machine, 'Sys_Thermo_Ecs', 2], [air, 'Id_Fl_Amont', 2], [air, 'Source_Amont_Air', 3]]
  return machine && backup && air && expected.every(([node, name, value]) => records.number(node, name) === value) ? { machine, air, backup } : undefined
}

/** The water of the rows and the air of the columns of a table on extracted air, and the order in which a study fills them (Figure 127, p. 784). */
const waters = [5, 15, 25, 35, 45, 55, 65], airs = [5, 10, 15, 20, 25, 30], waterOrder = [4, 3, 2, 5, 1, 6, 0], airOrder = [3, 2, 4, 1, 5, 0]
const PIVOT_ROW = 4, PIVOT_COLUMN = 3, column = <T>(rows: readonly T[], count: number, order: readonly number[]) => order.slice(0, count).sort((a, b) => a - b).map(i => rows[i]!)

/** The measured points of a machine on extracted air: one pair at the pivot, or as many rows and columns as the file says. */
function performanceOf(records: Records, machine: XmlNode) {
  const status = records.number(machine, 'Statut_Donnee')
  if (status === 2) return pivotOf(records, machine, '')
  const rows = records.number(machine, 'Theta_Aval_Air_Extrait_Eau_Ecs') ?? 0, columns = records.number(machine, 'Theta_Amont_Air_Extrait_Eau_Ecs') ?? 0, at = tables(records, machine, '', 'Performance', [waters.length, airs.length])
  if (status !== 1 || !Number.isInteger(rows) || !Number.isInteger(columns) || rows < 1 || columns < 1 || rows > waters.length || columns > airs.length) return undefined
  const [r, c] = [column([...waters.keys()], rows, waterOrder), column([...airs.keys()], columns, airOrder)], cells = r.map(row => c.map(each => at(row, each)))
  if (cells.flat().includes(undefined) || matrixOf(records.text(machine, 'Performance')).flat().filter(value => value !== 0).length !== rows * columns) return undefined
  const pivot = at(PIVOT_ROW, PIVOT_COLUMN)!
  if (rows === 1 && columns === 1) return { kind: 'MEASURED_PIVOT', status: pivot.status, copPivot: pivot.cop, absorbedPowerPivotW: pivot.watts }
  const values = <K extends 'cop' | 'watts' | 'status'>(key: K) => cells.map(line => line.map(cell => cell![key]))
  return { kind: 'MEASURED_CELLS', airTemperaturesC: c.map(i => airs[i]), downstreamWaterTemperaturesC: r.map(i => waters[i]), cop: values('cop'), absorbedPowerW: values('watts'), performanceStatus: values('status') }
}

/** The exchanger beside the tank, 'NONE' for a tank of hot water, or undefined when something in it is not calculated. */
export function exchangerOf(records: Records, tank: XmlNode) {
  if (!besideExchanger(records, tank)) return plain(records, tank) ? 'NONE' : undefined
  const amount = (name: string) => records.amount(tank, name), speed = records.number(tank, 'Type_Circulateur_Prep_ECS'), least = records.number(tank, 'Mod_min')
  const power = amount('Pech_ECS'), flow = amount('qv_prim_ECS'), pumpPowerW = amount('Pw_circ_prim_ECS'), loopPumpPowerW = amount('Pw_circ_prim_RB')
  if (!positive(power) || !positive(flow) || pumpPowerW === undefined || loopPumpPowerW === undefined || (speed !== 0 && speed !== 1) || !records.off(tank, 'Is_Retour_Boucle_Separe')) return undefined
  return { kind: 'PLATE_EXCHANGER_BESIDE_TANK', nominalPowerW: 1000 * power, nominalFlowM3PerHour: flow, pump: speed === 0 ? { speed: 'CONSTANT' } : { speed: 'VARIABLE', minimumFlow: least ?? 0.3 }, pumpPowerW, loopPumpPowerW }
}

/** The heat pumps for the declaration, or undefined after naming what is missing. `second` is the name of the substations. */
export function heatPumpOfTank(reading: Reading, tank: XmlNode, { machine, air }: PumpedTank, id: string, owner: { readonly generationId: string, readonly groupId: string, readonly second: string }) {
  const { records, mapped, approximated, blockers } = reading, refused = refusedAir(records, air)
  if (refused) return void blockers.add(refused)
  const identicalMachines = records.number(machine, 'Rdim') ?? 0, performance = performanceOf(records, machine), limits = limitsOf(records, machine, ''), idleRatio = auxiliariesOf(reading, machine, ''), compressor = waterCompressorIn(records, machine)
  const extractedAir = extractedAirOf(reading, air), control = backupControlOf(reading, tank), { generationId, groupId, second } = owner
  if (!Number.isInteger(identicalMachines) || identicalMachines < 1 || !performance || !limits || !idleRatio || !compressor || !extractedAir || !control || !records.off(air, 'Pvent_Gaine')) return void blockers.add('WATER_HEATER_VALUES')
  const { relativeHeight, ...place } = control
  mapped.add('HEAT_PUMP_BEFORE_SUBSTATION')
  if (compressor.compressorControl === 'VARIABLE') approximated.add('WATER_COMPRESSOR')
  return { generator: { kind: 'EXTERIOR_AIR_THERMODYNAMIC_WATER_HEATER', generatorId: id + '-tank-heat-pump', generationId, groupId, service: 'ECS', upstreamSource: 'EXTRACT_AIR', extractedAir, ducting: 'NON_DUCTED', identicalMachines,
      ecs: { kind: 'AIR_EXTRACT_WATER_ECS', service: 'ECS', limits, performance }, idleRatio, ...compressor, seasonalOperation: 'ALL_YEAR' },
    backup: { kind: 'TANK_BACKUP_BY_BOILER', generatorId: second, ...place, chargeExchanger: { kind: 'SOURCE_CONVENTIONAL_6V', relativeHeight } } }
}
