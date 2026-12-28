import { BBIO_COEFFICIENTS } from './method/indicators/bbio/types.js'
import { indicators, type Indicator, type Report } from './report.js'
import type { EnergyHypothesis } from './method/simulation/energy-comparison.js'
import type { BbioHypothesis } from './method/simulation/bbio-comparison.js'
import type { ComfortHypothesis, DhCalculationBasis } from './method/simulation/dh-comparison.js'
import type { ComfortHour } from './method/simulation/comfort-hour.js'
import type { ThCPeriodEnergy } from './method/simulation/annual-thc.js'
import type { BbioGroupHour } from './method/simulation/bbio-hour.js'

function comfortNotes(basis: DhCalculationBasis): string[] {
  if (basis.kind === 'PUBLISHED_METHOD') {
    return ['The published method selects the summer opaque solar factor during the adaptive period.']
  }
  return hypothesisNotes(basis)
}

function hypothesisNotes(basis: { readonly profile: string, readonly rules: readonly (ComfortHypothesis | BbioHypothesis | EnergyHypothesis)[] }): string[] {
  return [
    'Comparison under our own hypotheses (' + basis.profile + '). They are not in the published method and prove nothing about any other tool.',
    ...basis.rules.map(rule => 'Our hypothesis: ' + rule.changes + ' Published method: ' + rule.published +
      ' (' + rule.source + '). Applies to: ' + rule.appliesTo + '.')
  ]
}

function fanNotes({ ceilingFan }: ThCPeriodEnergy): string[] {
  return ceilingFan === undefined || ceilingFan.motorElectricity === 0 ? [] : [
    'Ceiling fans used ' + n(ceilingFan.motorElectricity / 1000) + ' kWh of this, counted with the ventilation. They run in the cooling season that the home would have if it were cooled (Annexe III §8.32.3.1, p. 993).']
}

export interface Explanation {
  readonly title: string
  readonly formula: string
  /** Display precision only. All calculations use unrounded operands. */
  readonly substitution: string
  readonly notes: readonly string[]
  readonly sources: readonly string[]
}

const n = (value: number) => value.toLocaleString('en-GB', { maximumFractionDigits: 4 }).replace(/^-0$/, '0')
const dhSource = 'Arrêté du 4 août 2021, annexe III §§13.5.2 and 13.5.3.7–8, equations 2547–2551'

/** Why one occupied hour may contribute zero, even when it is hot outside. */
export function explainComfort(hour: ComfortHour): Explanation {
  const conditions = [
    hour.occupied ? 'Occupied' : 'Unoccupied',
    hour.adaptiveComfortPeriod ? 'inside the adaptive period' : 'outside the adaptive period'
  ]
  const eligible = hour.occupied && hour.adaptiveComfortPeriod
  return {
    title: 'Discomfort at UTC hour ' + hour.hour,
    formula: 'eligible × max(0, corrected operative temperature − corrected comfort limit) × 1 h',
    substitution: (eligible ? '1' : '0') + ' × max(0, ' + n(hour.operativeC) + ' − ' +
      n(hour.correctedComfortC) + ') ≈ ' + n(hour.degreeHours) + ' °C·h',
    notes: [conditions.join(', ') + '.', 'Th-D uses the end of the hour. The raw comfort limit was ' +
      n(hour.rawComfortC) + ' °C before the fan correction.'],
    sources: [dhSource]
  }
}

/** Close one hour on the injected-gain side of the three-node balance. */
export function explainBalance(group: BbioGroupHour): Explanation {
  const f = group.flows
  const intoRoom = f.systemAirW + f.systemSurfaceW + f.systemMassW
  const values = [f.solarInjectedW, f.internalInjectedW, intoRoom, -f.transmissionLossW, -f.ventilationLossW, -f.storageW]
  return {
    title: 'Heat balance for ' + group.groupId,
    formula: 'solar + internal + system − transmission − ventilation − storage = residual',
    substitution: values.map((value, i) => (value < 0 ? '− ' : i > 0 ? '+ ' : '') +
      n(Math.abs(value))).join(' ') + ' ≈ ' + n(f.residualW) + ' W',
    notes: [
      'Positive storage warms the mass. Negative losses transfer heat into the room.',
      'The solar term includes the opaque boundary and cold sky. Internal gains already include recoverable lighting.',
      'The system delivers ' + n(group.heatingW - group.coolingW) + ' W before the signed bay loss of ' +
        n(f.systemRadiativeBayLossW) + ' W.'
    ],
    sources: ['Annexe III §5.21, three-node heat balance', 'Annexe III equations 344, 361 and 365']
  }
}

/** Substitute the actual values that produced this indicator. Refusals have no invented formula. */
export function explain(report: Report, key: Indicator): Explanation | undefined {
  if (!indicators.includes(key)) throw new TypeError('Unknown indicator ' + key)
  if (key === 'bbio') {
    const result = report.bbio
    if (result?.status !== 'computed') return
    const { heatingNeeds, coolingNeeds, lightingNeeds } = result.detail.components
    const { alpha1, alpha2, beta } = BBIO_COEFFICIENTS
    const area = result.detail.referenceSurface
    return {
      title: 'Bbio · needs of the envelope',
      formula: 'α₁ × heating + α₂ × cooling + β × lighting',
      substitution: [alpha1 + ' × ' + n(heatingNeeds), alpha2 + ' × ' + n(coolingNeeds),
        beta + ' × ' + n(lightingNeeds)].join(' + ') + ' ≈ ' + n(result.value) + ' points',
      notes: [
        'Each need is in kWh/m²/year using ' + n(area.value) + ' m² of ' + area.basis + '.',
        'Th-B uses conventional equipment. The same envelope can have a cooling need without an installed air conditioner.',
        ...(result.detail.comparison === undefined ? [] : hypothesisNotes(result.detail.comparison))
      ],
      sources: ['Arrêté du 4 août 2021, annexe II §5.2.1, equation 126']
    }
  }
  if (key === 'dh') {
    const result = report.dh
    if (result?.status !== 'computed') return
    const { hoursAtOrAboveComfort, hoursAtOrAboveComfortPlusOneDegree, calculationBasis } = result.detail
    return {
      title: 'DH · summer discomfort',
      formula: 'Σ occupied adaptive hours × max(0, corrected operative temperature − corrected limit)',
      substitution: report.months.map(month => n(month.dh!)).join(' + ') + ' ≈ ' + n(result.value) + ' °C·h',
      notes: [
        n(hoursAtOrAboveComfort) + ' eligible hours reach the limit. ' + n(hoursAtOrAboveComfortPlusOneDegree) +
          ' reach at least one degree above it. Exactly at the limit the contribution is zero.',
        ...comfortNotes(calculationBasis)
      ],
      sources: [dhSource, 'Annexe III §5.17.3.3, equations 289–292']
    }
  }
  if (key === 'finalEnergy') {
    const result = report.finalEnergy
    if (result?.status !== 'computed') return
    const energy = result.detail
    return {
      title: 'Physical final energy · annual purchases',
      formula: 'grid electricity + natural gas + wood' + (energy.networkHeatKWh === undefined ? '' : ' + heat from a network'),
      substitution: [energy.electricityKWh, energy.gasKWh, energy.woodKWh, ...(energy.networkHeatKWh === undefined ? [] : [energy.networkHeatKWh])].map(n).join(' + ') +
        ' ≈ ' + n(result.value) + ' kWh/year',
      notes: [
        'Regulated uses consumed ' + n(energy.consumedKWh) + ' kWh. On-site generation supplied ' +
          n(energy.regulatedSelfConsumptionKWh) + ' kWh to these uses.',
        ...fanNotes(energy.annual),
        'Household appliances participate in the hourly PV allocation but are excluded from these purchases.' +
          (energy.productionKWh > 0 ? ' Exports of ' + n(energy.exportedKWh) + ' kWh receive no import credit.' : ''),
        ...(energy.comparison ? hypothesisNotes(energy.comparison) : [])
      ],
      sources: ['Annexe III §13.2.3 and equations 2519, 2529 and 2535']
    }
  }
  const result = report[key]
  if (result?.status !== 'computed') return
  const { byCarrier, regulatoryFinal, coolingForfait, referenceSurface, edition } = result.detail
  const terms = [n(regulatoryFinal.byCarrier.electricity.totalImported) + ' × ' + n(byCarrier.electricity.factor)]
  if (byCarrier.naturalGas && regulatoryFinal.byCarrier.naturalGas) {
    terms.push(n(regulatoryFinal.byCarrier.naturalGas.totalImported) + ' × ' + n(byCarrier.naturalGas.factor))
  }
  if (byCarrier.wood && regulatoryFinal.byCarrier.wood) {
    terms.push(n(regulatoryFinal.byCarrier.wood.totalImported) + ' × ' + n(byCarrier.wood.factor))
  }
  if (byCarrier.networkHeat && regulatoryFinal.byCarrier.networkHeat) {
    terms.push(n(regulatoryFinal.byCarrier.networkHeat.totalImported) + ' × ' + n(byCarrier.networkHeat.factor))
  }
  return {
    title: key === 'cep' ? 'Cep · primary energy' : 'Cep,nr · non-renewable primary energy',
    formula: 'Σ (regulatory imports per m² × carrier factor)',
    substitution: terms.join(' + ') + ' ≈ ' + n(result.value) + ' ' + result.unit,
    notes: [
      'Regulatory imports use ' + n(referenceSurface.value) + ' m² for the ' + edition.id + ' calculation.',
      'status' in coolingForfait ? 'The cooled group has no flat-rate cooling addition.' :
        'Raw DH is ' + n(coolingForfait.rawGroupDh) + ' °C·h. The uncooled group adds ' +
          n(coolingForfait.finalKwhPerM2) + ' kWh/m²/year to electricity after hourly PV allocation.',
      ...(result.detail.rawDh.calculationBasis.kind === 'OWN_HYPOTHESES'
        ? comfortNotes(result.detail.rawDh.calculationBasis) : []),
      ...(result.detail.comparison ? hypothesisNotes(result.detail.comparison) : []),
      ...(byCarrier.wood ? ['Wood contributes with a factor of ' + byCarrier.wood.factor + ' to this indicator.'] : []),
      ...(byCarrier.networkHeat ? ['Heat from the network contributes with a factor of ' + n(byCarrier.networkHeat.factor) + ' to this indicator.'] : [])
    ],
    sources: ['Annexe II §5.2.2, equations 127–128 and table 11', 'Annexe III §13.3.3, equation 2494']
  }
}
