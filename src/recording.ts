import type { BbioHour } from './method/simulation/bbio-hour.js'
import type { ComfortHour } from './method/simulation/comfort-hour.js'
import type { ComfortLedgerEntry } from './method/simulation/ledger/comfort-ledger.js'
import type { EnergyHour } from './method/simulation/energy-hour.js'
import { monthOfHour, type LedgerEntry } from './method/simulation/ledger/energy-ledger.js'
import type { Observations } from './method/authoring/residential-composed-evaluation.js'
import { SimulationDiagnostics } from './method/validation/invariants/invariant-violation-log.js'
import { energyTotals, type EnergyTotals, type Indicator, type RawIndicators } from './report.js'
import { comfortMonth, type MonthlyComfort } from './monthly-comfort.js'
import { budgetRecorder } from './budget.js'
import type { OfficeEnergyRow } from './office-energy.js'

export interface HourlyResults {
  readonly bbio: readonly BbioHour[]
  readonly comfort: readonly ComfortHour[]
  readonly energy: readonly EnergyHour[]
  /** Th-B only. */
  readonly ledger: readonly LedgerEntry[]
  /** The Th-D account of the same hours. Present when a ledger is requested along with dh. */
  readonly comfortLedger?: readonly ComfortLedgerEntry[]
  /** The energy of offices, whose `energy` stays empty. Present when it was calculated. */
  readonly office?: readonly OfficeEnergyRow[]
}

export interface MonthlyResults {
  /** Calendar month in the non-leap UTC weather year, January = 1. */
  readonly month: number
  readonly bbio?: { heatingKWh: number, coolingKWh: number, lightingKWh: number }
  readonly dh?: number
  /** Present with dh, even when no hourly records were requested. */
  readonly comfort?: MonthlyComfort
  readonly finalEnergy?: EnergyTotals
}

export interface Progress {
  readonly mode: 'bbio' | 'dh' | 'thc'
  readonly completed: number
  readonly total: 8760
}

export interface Recording {
  /** Explicit UTC indices (0…8759), returned chronologically. Omit for a monthly and annual report. */
  readonly hours?: readonly number[] | 'all'
  /** Include equation-cited heat flows for the selected hours: Th-B with bbio, Th-D with dh. */
  readonly ledger?: boolean
  /** Monthly and annual Th-B ledger totals, independent of the selected observation hours. */
  readonly heatBudget?: boolean
  /**
   * Also keep the heat budget by day: the day (0…364) that each of the 8760 UTC hours belongs to. The caller gives it
   * because a civil day does not start at midnight UTC. Needs heatBudget.
   */
  readonly heatBudgetDays?: readonly number[]
  /** A synchronous observer, once per month of each year actually run, or as often as `progressEvery` says. */
  readonly onProgress?: (progress: Progress) => void
  /** How often `onProgress` is called: at the end of each UTC month, which is the default, or of each UTC day. */
  readonly progressEvery?: 'month' | 'day'
}

function hourFilter(hours: Recording['hours']) {
  if (hours === 'all') return () => true
  const indices = new Set<number>()
  if (hours !== undefined) {
    if (!Array.isArray(hours)) throw new TypeError('hours must be "all" or an array of hourly indices.')
    for (const hour of hours) {
      if (!Number.isInteger(hour) || hour < 0 || hour > 8759 || indices.has(hour)) {
        throw new RangeError('hours must contain unique integers between 0 and 8759.')
      }
      indices.add(hour)
    }
  }
  return (hour: number) => indices.has(hour)
}

function checkDays(days: Recording['heatBudgetDays'], heatBudget: boolean | undefined) {
  if (days === undefined) return
  if (!heatBudget) throw new RangeError('heatBudgetDays needs heatBudget.')
  if (!Array.isArray(days) || days.length !== 8760 || !days.every(day => Number.isInteger(day) && day >= 0 && day < 365)) {
    throw new RangeError('heatBudgetDays must give a day between 0 and 364 for each of the 8760 hours.')
  }
}

/** Whether `onProgress` is called after an hour: the last one of a month or of a day. */
function reportsAt({ onProgress, progressEvery = 'month' }: Pick<Recording, 'onProgress' | 'progressEvery'>) {
  if (onProgress !== undefined && typeof onProgress !== 'function') throw new TypeError('onProgress must be a function.')
  if (progressEvery !== 'month' && progressEvery !== 'day') throw new TypeError('progressEvery must be "month" or "day".')
  return (hour: number) => hour === 8759 || (progressEvery === 'day' ? hour % 24 === 23 : monthOfHour(hour) !== monthOfHour(hour + 1))
}

export function record({ hours, ledger, heatBudget, heatBudgetDays, onProgress, progressEvery }: Recording, requested: readonly Indicator[]) {
  const wants = hourFilter(hours)
  const capture = hours !== undefined && hours.length > 0
  if (ledger !== undefined && typeof ledger !== 'boolean') throw new TypeError('ledger must be a boolean.')
  if (ledger && !capture) throw new RangeError('Select hours to include in the ledger.')
  if (heatBudget !== undefined && typeof heatBudget !== 'boolean') throw new TypeError('heatBudget must be a boolean.')
  checkDays(heatBudgetDays, heatBudget)
  const budget = heatBudget ? budgetRecorder(heatBudgetDays) : undefined
  const closes = reportsAt({ onProgress, progressEvery })

  const discomfort = Array.from({ length: 12 }, comfortMonth)
  const thermal: BbioHour[] = [], comfort: ComfortHour[] = [], energy: EnergyHour[] = [], offices: OfficeEnergyRow[] = [], flows: LedgerEntry[] = []
  const comfortFlows: ComfortLedgerEntry[] | undefined = ledger && requested.includes('dh') ? [] : undefined
  const counts = { bbio: 0, dh: 0, thc: 0 }
  let observerFailure: { cause: unknown } | undefined
  function visit(mode: Progress['mode'], hour: number) {
    if (hour !== counts[mode]) throw new Error('Out-of-order ' + mode + ' observation at hour ' + hour)
    counts[mode]++
    const month = monthOfHour(hour)
    if (onProgress && closes(hour)) {
      try {
        onProgress({ mode, completed: hour + 1, total: 8760 })
      } catch (cause) {
        observerFailure = { cause }
        throw cause
      }
    }
    return month
  }

  const observations: Observations = {
    diagnostics: new SimulationDiagnostics(),
    bbio: {
      observeBays: wants,
      ...(capture || onProgress ? { onHour(row: BbioHour) {
        visit('bbio', row.hour)
        if (wants(row.hour)) thermal.push(row)
      } } : {}),
      ...(ledger || budget ? { ledger(entry: LedgerEntry) {
        budget?.add(entry)
        if (ledger && wants(entry.hour)) flows.push(entry)
      } } : {})
    },
    dh: {
      retainHourly: false,
      observeBays: wants,
      onHour(row) {
        discomfort[visit('dh', row.hour)]!.add(row)
        if (wants(row.hour)) comfort.push(row)
      },
      ...(comfortFlows ? { ledger: { selects: wants, emit(entry: ComfortLedgerEntry) { comfortFlows.push(entry) } } } : {})
    },
    thc: {
      retainHourly: false,
      ...(capture || onProgress ? { onHour(row: EnergyHour) {
        visit('thc', row.hour)
        if (wants(row.hour)) energy.push(row)
      } } : {})
    }
  }

  /** The year of the energy of offices. */
  const office = (row: OfficeEnergyRow) => {
    visit('thc', row.hour)
    if (wants(row.hour)) offices.push(row)
  }

  /** `ofOffices` says that the year of the energy of offices is complete. */
  function finish(results: RawIndicators, ofOffices = false) {
    if (observerFailure) throw observerFailure.cause
    const needs = results.bbio?.status === 'computed' ? results.bbio.value.needsOutputs.building.monthly : undefined
    const hasDh = results.dh?.status === 'computed'
    const final = results.finalEnergy?.status === 'computed' ? results.finalEnergy.value.monthly : undefined
    const hasPrimary = results.cep?.status === 'computed' || results.cepNr?.status === 'computed'
    if ((needs && (needs.length !== 12 || (observations.bbio.onHour && counts.bbio !== 8760))) || ((hasDh || hasPrimary) && counts.dh !== 8760) ||
        ((final || hasPrimary) && observations.thc?.onHour && counts.thc !== 8760) || (ofOffices && counts.thc !== 8760)) {
      throw new Error('An annual calculation returned an incomplete series.')
    }
    if (final && (final.length !== 12 || final.some((period, index) => period.month !== index + 1))) {
      throw new Error('Th-C reported an incomplete or unordered calendar year.')
    }
    const months: MonthlyResults[] = discomfort.map((month, index) => {
      const row = needs?.[index]?.energyWh
      return {
        month: index + 1,
        ...(row ? { bbio: { heatingKWh: row.heating / 1000, coolingKWh: row.cooling / 1000, lightingKWh: row.lighting / 1000 } } : {}),
        ...(hasDh ? month.finish() : {}),
        ...(final ? { finalEnergy: energyTotals(final[index]!) } : {})
      }
    })
    // Refused or aborted years expose no apparently complete partial series.
    const selected: HourlyResults = {
      bbio: needs ? thermal : [], ledger: needs ? flows : [],
      comfort: hasDh || hasPrimary ? comfort : [], energy: final || hasPrimary ? energy : [],
      ...(ofOffices && capture ? { office: offices } : {}),
      ...(comfortFlows ? { comfortLedger: hasDh ? comfortFlows : [] } : {})
    }
    return { hours: selected, months, diagnostics: observations.diagnostics.report(),
      ...(budget && needs ? { heatBudget: budget.finish() } : {}) }
  }
  return { observations, office, finish }
}
