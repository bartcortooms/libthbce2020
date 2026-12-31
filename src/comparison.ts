import { BBIO_DH_PRECISION_POLICY, compareIndicator, project, type ExactRegulatoryValue } from './method/core/regulatory/bbio-dh-precision.js'
import { wattHours } from './method/utils/units.js'
import { indicators, type EarlyReport, type Indicator, type Report } from './report.js'
import type { MonthlyResults } from './recording.js'
import type { BbioProfile } from './method/simulation/bbio-comparison.js'
import type { EnergyProfile } from './method/simulation/energy-comparison.js'

export interface Change {
  readonly reference: number
  readonly variant: number
  readonly delta: number
  /** Relative to the reference. A zero denominator has no percentage. */
  readonly percent: number | null
  readonly unit: string
}

export interface Comparison {
  readonly reference: string
  readonly variant: string
  /** Absent when a measure was omitted or refused on either side. */
  readonly changes: Partial<Record<Indicator, Change>>
  readonly months: readonly MonthlyResults[]
  readonly notes: readonly string[]
}

function difference(reference: number, variant: number, unit: string): Change {
  const delta = variant - reference
  return { reference, variant, delta, unit, percent: reference === 0 ? null : 100 * delta / reference }
}

interface Distance {
  /** Numeric projection of the ceiling. For Bbio and DH this can differ from the formula's floating-point result. */
  readonly maximum: number
  readonly value: number
  /** Signed margin, positive when there is room below the ceiling. */
  readonly headroom: number
  /** Strict excess, determined before projecting the Bbio and DH margins to numbers. */
  readonly above: boolean
}

/** AMB-067. Use only the ceilings established for this report by the simulation. */
export function distancesToMaxima(report: Report | EarlyReport) {
  const results: Partial<Pick<Report, 'cep' | 'cepNr'>> & EarlyReport = report
  const { maxima, dh, bbio } = report.limits
  const values: Partial<Record<Exclude<Indicator, 'finalEnergy'>, Distance>> = {}

  function exactDistance(key: 'bbio' | 'dh', rawMaximum: number, limit: {
    readonly exactThreshold: ExactRegulatoryValue
    readonly precisionPolicy: typeof BBIO_DH_PRECISION_POLICY
  }) {
    const result = results[key]
    if (result?.status !== 'computed') return
    if (limit.precisionPolicy !== BBIO_DH_PRECISION_POLICY) throw new RangeError('Unexpected ' + key + ' precision policy.')
    if (!Number.isFinite(rawMaximum) || rawMaximum <= 0) throw new RangeError('Expected a finite positive ' + key + ' maximum.')
    // Both the raw formula and the display value can land on the wrong side of an exact tie.
    const checked = compareIndicator({ representation: 'RAW_SHORTEST_DECIMAL', value: result.value }, limit.exactThreshold)
    const maximum = project(checked.exactThreshold)
    if (maximum <= 0) throw new RangeError('Unrepresentable ' + key + ' maximum.')
    values[key] = { maximum, value: checked.value, headroom: checked.margin, above: !checked.isCompliant }
  }

  function energyDistance(key: 'cep' | 'cepNr', maximum: number) {
    const result = results[key]
    if (result?.status !== 'computed') return
    const headroom = maximum - result.value
    if (!Number.isFinite(maximum) || !Number.isFinite(result.value) || !Number.isFinite(headroom)) {
      throw new RangeError('Expected finite ' + key + ' and maximum values.')
    }
    values[key] = { maximum, value: result.value, headroom, above: result.value > maximum }
  }
  if (maxima?.status === 'computed') {
    exactDistance('bbio', maxima.value.bbio.raw, maxima.value.bbio)
    energyDistance('cep', maxima.value.cep.raw)
    energyDistance('cepNr', maxima.value.cepNr.raw)
  } else if (bbio?.status === 'computed') exactDistance('bbio', bbio.value.value, bbio.value)
  if (dh?.status === 'computed') exactDistance('dh', dh.value.dhMaxRaw, dh.value)
  return values
}

function monthlyDifference(before: MonthlyResults, after: MonthlyResults): MonthlyResults {
  if (before.month !== after.month) throw new RangeError('Monthly results must use the same calendar.')
  const b = before.bbio, a = after.bbio, eb = before.finalEnergy, ea = after.finalEnergy
  return {
    month: before.month,
    ...(a && b ? { bbio: {
      heatingKWh: a.heatingKWh - b.heatingKWh,
      coolingKWh: a.coolingKWh - b.coolingKWh,
      lightingKWh: a.lightingKWh - b.lightingKWh
    } } : {}),
    ...(after.dh !== undefined && before.dh !== undefined ? { dh: after.dh - before.dh } : {}),
    ...(ea && eb ? { finalEnergy: {
      heatingNeed: {
        usefulRoomWh: wattHours(ea.heatingNeed.usefulRoomWh - eb.heatingNeed.usefulRoomWh),
        floorBackLossWh: wattHours(ea.heatingNeed.floorBackLossWh - eb.heatingNeed.floorBackLossWh),
        emitterRequestWh: wattHours(ea.heatingNeed.emitterRequestWh - eb.heatingNeed.emitterRequestWh)
      },
      importedKWh: ea.importedKWh - eb.importedKWh,
      consumedKWh: ea.consumedKWh - eb.consumedKWh,
      electricityKWh: ea.electricityKWh - eb.electricityKWh,
      gasKWh: ea.gasKWh - eb.gasKWh,
      woodKWh: ea.woodKWh - eb.woodKWh,
      productionKWh: ea.productionKWh - eb.productionKWh,
      exportedKWh: ea.exportedKWh - eb.exportedKWh,
      regulatedSelfConsumptionKWh: ea.regulatedSelfConsumptionKWh - eb.regulatedSelfConsumptionKWh,
      householdSelfConsumptionKWh: ea.householdSelfConsumptionKWh - eb.householdSelfConsumptionKWh
    } } : {})
  }
}

/** The rules of Bbio that a report used, or undefined when it has none. */
export function bbioProfileOf(report: Report): BbioProfile | undefined {
  if (report.bbio?.status === 'computed') return report.bbio.detail.comparison?.profile ?? 'published'
}

/** The rules of the year of the equipment that a report used, or undefined when it has no such year. */
export function energyProfileOf(report: Report): EnergyProfile | undefined {
  for (const measure of [report.finalEnergy, report.cep, report.cepNr, report.office?.finalEnergy, report.office?.cep, report.office?.cepNr]) {
    if (measure?.status === 'computed') return measure.detail.comparison?.profile ?? 'published'
  }
}

/** The effective Th-D profile, even when only primary energy was requested. */
export function comfortProfileOf(report: Report) {
  if (report.dh?.status === 'computed') return report.dh.detail.calculationBasis.profile
  if (report.cep?.status === 'computed') return report.cep.detail.rawDh.calculationBasis.profile
  if (report.cepNr?.status === 'computed') return report.cepNr.detail.rawDh.calculationBasis.profile
  for (const measure of [report.office?.cep, report.office?.cepNr]) if (measure?.status === 'computed') return measure.detail.dhCalculationBasis.profile
}

function area(report: Report) {
  if (report.bbio?.status === 'computed') return report.bbio.detail.referenceSurface
  if (report.cep?.status === 'computed') return report.cep.detail.referenceSurface
  if (report.cepNr?.status === 'computed') return report.cepNr.detail.referenceSurface
}

/** Variant minus reference. Matching file contents do not authenticate the weather source. */
export function compare(reference: Report, variant: Report): Comparison {
  const changes: Comparison['changes'] = {}, notes: string[] = []
  for (const key of indicators) {
    const before = reference[key], after = variant[key]
    if (before?.status === 'computed' && after?.status === 'computed') {
      if (before.unit !== after.unit) throw new RangeError('Incompatible units for ' + key)
      changes[key] = difference(before.value, after.value, after.unit)
    } else if (before || after) notes.push(key + ' was not computed in both runs.')
  }
  if (reference.version !== variant.version) notes.push('Library versions differ.')
  const a = reference.climate, b = variant.climate
  if (a.kind !== b.kind || (['thBC', 'thD'] as const).some(year =>
    a.sources[year]?.id !== b.sources[year]?.id || a.sources[year]?.source !== b.sources[year]?.source)) {
    notes.push('Weather provenance differs. Changes can include weather effects.')
  }
  for (const [year, label] of [['thBC', 'Th-BC'], ['thD', 'Th-D']] as const) {
    const before = a.sources[year], after = b.sources[year]
    if (a.kind !== 'provided' || b.kind !== 'provided' || !before || !after) continue
    if (!before.csvSha256 || !after.csvSha256) {
      notes.push(label + ' CSV identity could not be checked. Matching labels alone do not establish equal weather.')
    } else if (before.csvSha256 !== after.csvSha256) {
      notes.push(label + ' CSV contents differ. Changes can include weather effects.')
    }
  }
  if ((['latitude', 'longitude', 'zone', 'timeZone', 'altitude'] as const).some(k => a.location[k] !== b.location[k])) {
    notes.push('Sites differ. Check the weather, altitude and local schedule.')
  }
  const oldArea = area(reference), newArea = area(variant)
  if (oldArea && newArea && (oldArea.value !== newArea.value || oldArea.basis !== newArea.basis)) {
    notes.push('Reference surfaces differ. Compare total kWh alongside values per m².')
  }
  const oldBbio = bbioProfileOf(reference), newBbio = bbioProfileOf(variant)
  if (oldBbio && newBbio && oldBbio !== newBbio) notes.push('Bbio profiles differ (' + oldBbio + ' and ' + newBbio + ').')
  const oldDh = comfortProfileOf(reference), newDh = comfortProfileOf(variant)
  if (oldDh && newDh && oldDh !== newDh) notes.push('DH profiles differ (' + oldDh + ' and ' + newDh + '). This may also change primary energy.')
  const oldYear = energyProfileOf(reference), newYear = energyProfileOf(variant)
  if (oldYear && newYear && oldYear !== newYear) notes.push('Energy profiles differ (' + oldYear + ' and ' + newYear + ').')
  for (const key of ['cep', 'cepNr'] as const) {
    const oldMeasure = reference[key], newMeasure = variant[key]
    if (oldMeasure?.status === 'computed' && newMeasure?.status === 'computed' &&
        oldMeasure.detail.edition.id !== newMeasure.detail.edition.id) {
      notes.push('Primary energy editions differ.')
      break
    }
  }
  if (reference.months.length !== 12 || variant.months.length !== 12) throw new RangeError('Two annual reports are required.')
  const months = reference.months.map((month, index) => monthlyDifference(month, variant.months[index]!))
  return { reference: reference.id, variant: variant.id, changes, months, notes }
}
