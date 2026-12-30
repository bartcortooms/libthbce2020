import type { Climate } from './climate.js'
import type { ResidentialAssumption, ResidentialAssumptionWarning, ResidentialBbioValue,
  ResidentialDhValue, ResidentialCepValue, ResidentialEvaluationResult, ResidentialIndicatorOutcome,
  ResidentialOutcome, ResidentialThCValue } from './method/authoring/residential-evaluation-types.js'
import type { SimulationDiagnosticReport } from './method/validation/invariants/invariant-violation-log.js'
import type { ThCPeriodEnergy } from './method/simulation/annual-thc.js'
import type { HourlyResults, MonthlyResults } from './recording.js'
import type { HeatBudget } from './budget.js'
import type { ExtractionReport, SupplyReport } from './extractions.js'
import type { OfficeDhValue } from './office-dh.js'
import type { OfficeCepValue, OfficeEnergyDetail } from './office-energy.js'

export const indicators = Object.freeze(['bbio', 'dh', 'finalEnergy', 'cep', 'cepNr'] as const)
export type Indicator = typeof indicators[number]

type Unavailable = Exclude<ResidentialOutcome<unknown>, { status: 'computed' }>

export type Measure<T, Unit extends string> = Unavailable | {
  readonly status: 'computed'
  readonly value: number
  readonly unit: Unit
  readonly detail: T
  readonly assumptionsUsed: readonly ResidentialAssumption[]
  /** Service bindings for the generating installation, when the indicator uses it. */
  readonly installation?: string
}

/** Regulated end uses only. Fuel and electricity fields are imports, in kWh. */
export interface EnergyTotals {
  /** Heating demand at the emitter in Wh. This is separate from energy purchases. */
  readonly heatingNeed: ThCPeriodEnergy['heatingNeed']
  readonly importedKWh: number
  readonly consumedKWh: number
  readonly electricityKWh: number
  readonly gasKWh: number
  readonly woodKWh: number
  /** Heat from a district heating network, with the losses of the substation. Present when a substation takes it. */
  readonly networkHeatKWh?: number
  readonly productionKWh: number
  readonly exportedKWh: number
  readonly regulatedSelfConsumptionKWh: number
  readonly householdSelfConsumptionKWh: number
}

export interface EnergyDetail extends EnergyTotals {
  /** Raw annual end-use balances in Wh. The first interval ends at hour 1. */
  readonly annual: ThCPeriodEnergy
  readonly monthly: readonly (ThCPeriodEnergy & { month: number })[]
  readonly weather: ResidentialThCValue['weather']
  readonly executedEquipment: ResidentialThCValue['executedEquipment']
  /** Only when the calculation used our own hypotheses in place of published rules. */
  readonly comparison?: ResidentialThCValue['comparison']
}

export interface Report {
  readonly id: string
  readonly version: string
  readonly climate: Pick<Climate, 'kind' | 'sources' | 'location'>
  /**
   * The number of flats, only in a study of flats. `bbio` is that of the whole building. The energies and flows of
   * `dh`, `finalEnergy`, `cep`, the months and the hours are those of the mean flat, so multiply them by this number
   * for the building. Values in °C·h and per m² are the same for both (AMB-180).
   */
  readonly flats?: number
  readonly scenario?: ResidentialEvaluationResult['scenario']
  readonly actualEquipment?: ResidentialEvaluationResult['actualEquipment']
  readonly assumptions: readonly ResidentialAssumption[]
  readonly assumptionWarnings: readonly ResidentialAssumptionWarning[]
  readonly diagnostics: SimulationDiagnosticReport
  /** Optional raw ceilings. No global rating or compliance verdict is implied. */
  readonly limits: ResidentialEvaluationResult['limits']
  readonly bbio?: Measure<ResidentialBbioValue, 'points'>
  readonly dh?: Measure<ResidentialDhValue | OfficeDhValue, '°C·h'>
  readonly finalEnergy?: Measure<EnergyDetail, 'kWh/year'>
  readonly cep?: Measure<ResidentialCepValue, 'kWhep/m²/year'>
  readonly cepNr?: Measure<ResidentialCepValue, 'kWhep/m²/year'>
  /** Only for offices whose equipment is declared: the energy and the Cep that were asked for. `finalEnergy`, `cep` and `cepNr` are those of homes, and point here. */
  readonly office?: OfficeResults
  /** Flow and electricity of each installed extraction system. Absent without one, and when only Bbio is calculated. */
  readonly extractions?: readonly ExtractionReport[]
  /** Flow and electricity of ventilation that only blows air in. Such a house has no `extractions`. */
  readonly supply?: SupplyReport
  readonly months: readonly MonthlyResults[]
  readonly hours: HourlyResults
  readonly heatBudget?: HeatBudget
}

export interface OfficeResults {
  readonly finalEnergy?: Measure<OfficeEnergyDetail, 'kWh/year'>
  readonly cep?: Measure<OfficeCepValue, 'kWhep/m²/year'>
  readonly cepNr?: Measure<OfficeCepValue, 'kWhep/m²/year'>
}

type Early<Unit extends string> = Unavailable | { readonly status: 'computed', readonly value: number, readonly unit: Unit }
/** Bbio or DH with the ceilings of the house, while the rest of the year is still to come. The detail comes with the report. */
export interface EarlyReport {
  readonly limits: Report['limits']
  readonly bbio?: Early<'points'>
  readonly dh?: Early<'°C·h'>
}
const short = <Unit extends string>(item: Measure<unknown, Unit>): Early<Unit> =>
  item.status === 'computed' ? { status: item.status, value: item.value, unit: item.unit } : item
/** The values and units of these results, without what lies behind them. */
export function early(results: Pick<RawIndicators, 'bbio' | 'dh'>): Omit<EarlyReport, 'limits'> {
  const { bbio, dh } = measures(results)
  return { ...(bbio === undefined ? {} : { bbio: short(bbio) }), ...(dh === undefined ? {} : { dh: short(dh) }) }
}

/** Internal period values are Wh. A missing carrier means no such equipment ran. */
export function energyTotals(period: ThCPeriodEnergy): EnergyTotals {
  const { electricity, photovoltaic, networkHeat } = period, wood = period.wood ?? period.sharedWood
  const gas = [period.gas, period.standaloneGas, period.sharedGas, period.boilerBackupGas].filter(item => item !== undefined)
  if (gas.length > 1) throw new Error('An installation cannot report the same gas carrier twice.')
  const gasImported = gas.reduce((value, item) => value + item.totalImported, 0)
  const gasConsumed = gas.reduce((value, item) => value + item.totalConsumed, 0)
  const woodImported = wood === undefined ? 0 : wood.totalImported
  const woodConsumed = wood === undefined ? 0 : wood.totalConsumed
  const networkImported = networkHeat === undefined ? 0 : networkHeat.totalImported
  return {
    heatingNeed: { ...period.heatingNeed },
    importedKWh: (electricity.totalImported + gasImported + woodImported + networkImported) / 1000,
    consumedKWh: (electricity.totalConsumed + gasConsumed + woodConsumed + networkImported) / 1000,
    electricityKWh: electricity.totalImported / 1000, gasKWh: gasImported / 1000, woodKWh: woodImported / 1000,
    ...(networkHeat === undefined ? {} : { networkHeatKWh: networkImported / 1000 }),
    productionKWh: photovoltaic === undefined ? 0 : photovoltaic.production / 1000,
    exportedKWh: photovoltaic === undefined ? 0 : photovoltaic.exported / 1000,
    regulatedSelfConsumptionKWh: photovoltaic === undefined ? 0 : photovoltaic.selfConsumedByRegulatoryPosts / 1000,
    householdSelfConsumptionKWh: photovoltaic === undefined ? 0 : photovoltaic.selfConsumedByHouseholdAppliances / 1000
  }
}

function measure<A, T, Unit extends string>(result: ResidentialIndicatorOutcome<A>, unit: Unit,
  project: (input: A) => T, numeric: (detail: T) => number): Measure<T, Unit> {
  if (result.status !== 'computed') return result
  const detail = project(result.value)
  const value = numeric(detail)
  if (!Number.isFinite(value)) throw new Error('A non-finite annual value reached the reporting boundary.')
  return { status: 'computed', value, unit, detail, assumptionsUsed: result.assumptionsUsed,
    ...(result.combination === undefined ? {} : { installation: result.combination.signature }) }
}

export interface RawOffice {
  finalEnergy?: ResidentialIndicatorOutcome<OfficeEnergyDetail>
  cep?: ResidentialIndicatorOutcome<OfficeCepValue>
  cepNr?: ResidentialIndicatorOutcome<OfficeCepValue>
}
export const officeMeasures = ({ finalEnergy, cep, cepNr }: RawOffice): OfficeResults => ({
  ...(finalEnergy && { finalEnergy: measure(finalEnergy, 'kWh/year', detail => detail, detail => detail.totalKWh) }),
  ...(cep && { cep: measure(cep, 'kWhep/m²/year', detail => detail, detail => detail.total) }),
  ...(cepNr && { cepNr: measure(cepNr, 'kWhep/m²/year', detail => detail, detail => detail.total) })
})

export type RawIndicators = Omit<Pick<ResidentialEvaluationResult, Indicator>, 'dh'> & { dh?: ResidentialIndicatorOutcome<ResidentialDhValue | OfficeDhValue> }

export function measures({ bbio, dh, finalEnergy, cep, cepNr }: RawIndicators): Pick<Report, Indicator> {
  const primary = (value: ResidentialIndicatorOutcome<ResidentialCepValue>) =>
    measure(value, 'kWhep/m²/year', detail => detail, detail => detail.total)
  return {
    ...(bbio === undefined ? {} : { bbio: measure(bbio, 'points', detail => detail, detail => detail.total) }),
    ...(dh === undefined ? {} : { dh: measure(dh, '°C·h', detail => detail, detail => detail.degreeHours) }),
    ...(finalEnergy === undefined ? {} : { finalEnergy: measure(finalEnergy, 'kWh/year',
      ({ annual, monthly, weather, executedEquipment, comparison }) =>
        ({ ...energyTotals(annual), annual, monthly, weather, executedEquipment, ...(comparison && { comparison }) }), detail => detail.importedKWh) }),
    ...(cep === undefined ? {} : { cep: primary(cep) }),
    ...(cepNr === undefined ? {} : { cepNr: primary(cepNr) })
  }
}
