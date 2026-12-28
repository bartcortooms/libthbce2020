// The arithmetic behind each picture, without a word or a colour: the rows that add up to a figure, for the year,
// some of its months, three days or one hour. The tables under the picture only write these rows down.
import { monthsIn } from './budget.ts'
import { computed } from './figures.ts'
import { byUse, uses } from './curves.ts'
import { isRange, legal, monthOfDay, rowsIn, sum, sumOfMonths } from './tools.ts'
import type {
  AnnualReport,
  Computed,
  EnergyRun,
  Entry,
  HeatRun,
  Carrier,
  Judged,
  NeedCurves,
  NeedRun,
  Period,
  Series,
  Use
} from './types.ts'

/** Rows of the weather year, from one to before another. */
export interface Span {
  from: number
  to: number
  months?: undefined
}
/** Some legal months, from 0, all of them whole. */
export interface Months {
  months: number[]
}
/** What the calculation adds up for a part of the year: nothing to choose for the whole of it. */
export const spanOf = (period: Period): Span | Months | undefined =>
  period === 'year' ? undefined : isRange(period) ? rowsIn(period) : { months: monthsIn(period) }
/** At most the days whose hours are drawn: small amounts, given with more decimals. */
export const isShort = (span: Span | Months | undefined) =>
  Boolean(span && !span.months && span.to - span.from <= 7 * 24 + 1)
const add = <Row>(rows: readonly Row[], read: (row: Row) => number | undefined) =>
  rows.reduce((total, row) => total + (read(row) ?? 0), 0)

/** The need and its weight in Bbio (Annexe II §5.2.1, Eq. 126). `span` is { months } or { from, to }, none for the year. */
export type Need = 'heating' | 'cooling' | 'lighting'
export const weights: Record<Need, number> = { heating: 2, cooling: 2, lighting: 5 }
export function bbioAccount(run: NeedRun, span?: Span | Months) {
  const { detail, value } = run.report.bbio,
    area = detail.referenceSurface.value,
    { need } = run.curves
  const energy = (id: Need) =>
    !span
      ? detail.annualEnergy[id] / 1000
      : span.months
        ? add(span.months, month => run.report.months[month].bbio![(id + 'KWh') as `${Need}KWh`])
        : sum(need[id === 'lighting' ? 'light' : id], span.from, span.to) / 1000
  const rows = (Object.entries(weights) as Entry<typeof weights>[]).map(([id, weight]) => {
    const kwh = energy(id)
    return { id, kwh, perM2: kwh / area, weight, points: (weight * kwh) / area }
  })
  return { area, rows, total: add(rows, row => row.points), year: value }
}

type Fuel = keyof Computed<'cep'>['detail']['byCarrier']
const curveOf: Record<Fuel, Exclude<Carrier, 'sun'>> = {
  electricity: 'grid',
  naturalGas: 'gas',
  wood: 'wood',
  networkHeat: 'network'
}
/** One line of what is bought. The summer allowance is no purchase: it has neither a carrier nor kWh. */
export interface Purchase {
  id: string
  use: Use | 'allowance'
  carrier?: Fuel
  kwh?: number
  perM2: number
  factor: number
  points: number
  nr: number
}
/**
 * What is bought, by use and by energy, and what it weighs in Cep and Cep,nr (Annexe II §5.2.2, Eqs. 127–128). The
 * allowance for summer discomfort is kept apart: the method adds it to electricity, but nothing is bought for it.
 */
export function cepAccount(run: EnergyRun, span?: Span | Months) {
  const { cep, cepNr } = run.report as EnergyRun['report'] & { cepNr?: Computed<'cepNr'> },
    { detail } = cep,
    area = detail.referenceSurface.value,
    { energy } = run.curves,
    rows: Purchase[] = []
  /** kWh of a curve in the span. */
  const within = (series: Series | undefined) =>
    (span!.months ? sumOfMonths(series, span!.months) : sum(series, span!.from, span!.to)) / 1000
  const nrFactor = (carrier: Fuel) => cepNr?.detail?.byCarrier[carrier]?.factor
  for (const use of uses)
    for (const [carrier, { factor }] of Object.entries(detail.byCarrier) as [Fuel, { factor: number }][]) {
      const kwh = span
        ? within(energy[(curveOf[carrier] + '.' + use) as `${Carrier}.${Use}`])
        : byUse(detail.physicalFinal.byCarrier[carrier]?.importedByPost, use) * area
      if (kwh > 1e-6)
        rows.push({
          id: use + ' ' + carrier,
          use,
          carrier,
          kwh,
          perM2: kwh / area,
          factor,
          points: (factor * kwh) / area,
          nr: ((nrFactor(carrier) ?? 0) * kwh) / area
        })
    }
  const final = detail.coolingForfait?.finalKwhPerM2 ?? 0,
    factor = detail.byCarrier.electricity?.factor
  if (!span && final > 0)
    rows.push({
      id: 'allowance',
      use: 'allowance',
      perM2: final,
      factor,
      points: factor * final,
      nr: (nrFactor('electricity') ?? 0) * final
    })
  return {
    area,
    rows,
    kwh: add(rows, row => row.kwh),
    total: add(rows, row => row.points),
    nr: add(rows, row => row.nr),
    year: cep.value,
    yearNr: cepNr?.value,
    carriers: new Set(rows.map(row => row.carrier).filter(Boolean)).size,
    // Wood and the renewable heat of a network weigh in Cep and not in Cep,nr. Without them both are one sum.
    apart: rows.some(row => Math.abs(row.points - row.nr) > 1e-9),
    sun:
      span && energy.produced
        ? uses.reduce((total, use) => total + within(energy[('sun.' + use) as `sun.${Use}`]), 0)
        : 0
  }
}

/** The hours too hot of a month or a day, and the row of the worst one. */
interface HotHours {
  id: number
  hours: number
  degreeHours: number
  worst?: number
}
/** The hours too hot and their degrees, by legal month or by legal day, in the whole year or only in some days. */
export function dhAccount(run: HeatRun, days?: number[], byMonth = !days) {
  const { excess } = run.curves.summer,
    only = days && new Set(days),
    rows = new Map<number, HotHours>((byMonth ? [] : days!).map(day => [day, { id: day, hours: 0, degreeHours: 0 }]))
  for (let hour = 0; hour < 8760; hour++) {
    if (!(excess[hour] > 0)) continue
    const day = legal(hour)[0],
      id = byMonth ? monthOfDay(day) : day
    if (only && !only.has(day)) continue
    const row = rows.get(id) ?? { id, hours: 0, degreeHours: 0 }
    row.hours++
    row.degreeHours += excess[hour]
    if (row.worst === undefined || excess[hour] > excess[row.worst]) row.worst = hour
    rows.set(id, row)
  }
  const list = [...rows.values()]
  return {
    rows: list,
    hours: add(list, row => row.hours),
    total: days ? add(list, row => row.degreeHours) : run.report.dh.value,
    year: run.report.dh.value
  }
}

/**
 * The three temperatures of an hour of Th-B, each with the heat it receives (+) and gives (−) in W. The mean
 * temperatures are those that bring every column to zero (Annexe III, Eqs. 362–370).
 */
export function nodeAccount(run: NeedRun, hour: number) {
  const v = (key: keyof NeedCurves) => run.curves.need[key][hour],
    out = v('out'),
    t = { air: v('air'), surface: v('surface'), mass: v('mass') }
  type Kind = 'sun' | 'people' | 'system'
  const parts = (kind: Kind) => [
      v((kind + 'Air') as `${Kind}Air`),
      v((kind + 'Surface') as `${Kind}Surface`),
      v((kind + 'Mass') as `${Kind}Mass`)
    ],
    sun = parts('sun'),
    people = parts('people'),
    system = parts('system')
  const upper = v('airSurface') * (t.air - t.surface),
    lower = v('surfaceMass') * (t.surface - t.mass)
  const rows = {
    sun,
    people,
    system,
    outside: [
      v('airOutside') * (out - t.air),
      v('surfaceOutside') * (out - t.surface),
      v('massOutside') * (out - t.mass)
    ],
    // Air that enters at another temperature than outside, heat re-emitted by the glass, sky and sun on the fabric.
    corrections: [v('intoAir'), v('intoSurface'), v('intoMass')].map(
      (into, i) => into - sun[i] - people[i] - system[i]
    ),
    upper: [-upper, upper, 0],
    lower: [0, -lower, lower],
    store: [0, 0, -v('store')]
  }
  return { t, out, rows, sums: [0, 1, 2].map(i => add(Object.values(rows), row => row[i])) }
}

const known: Record<string, string> = { geographic: 'geo', noise: 'bruit' }
/** The base value of a ceiling and the modulations that change it, each as a share of the base. */
export interface Ceiling {
  base: number
  value: number
  area: number
  parts: { id: string; share: number }[]
}
/** The ceilings of the library, of which those of Bbio and of DH do not exist in every edition. */
type Shares = Readonly<Record<string, number | undefined>>
type Maxima = { dwelling: { meanHabitableArea: number } } & Partial<
  Record<Judged, { base: number; raw: number; coefficients: Shares }>
>
/** The ceiling of a figure. Undefined when the declaration does not establish it. */
export function ceilingOf(report: AnnualReport, key: Judged): Ceiling | undefined {
  const maxima = computed(report.limits?.maxima) ? (report.limits.maxima.value as Maxima) : undefined,
    shell = computed(report.limits?.bbio) ? report.limits.bbio.value : undefined
  const [base, value, shares, area] = maxima?.[key]
    ? [maxima[key]!.base, maxima[key]!.raw, maxima[key]!.coefficients, maxima.dwelling.meanHabitableArea]
    : key === 'bbio' && shell?.details
      ? [shell.details.baseValue, shell.value, shell.coefficients, shell.details.surfaceMoyLgt as number]
      : []
  if (base === undefined || !shares) return
  return {
    base,
    value: value!,
    area: area!,
    parts: Object.entries(shares).map(([id, share]) => ({ id: known[id] ?? id, share: share ?? 0 }))
  }
}
