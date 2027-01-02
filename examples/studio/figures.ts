// The figures the regulation judges, named once for the whole page, and where they are read in a report.
import { hasComputers, useWords } from './use-words.ts'
import { distancesToMaxima, type EarlyReport, type Indicator, type Report } from '../../dist/index.js'
import { L, n } from './i18n.ts'
import type { AnnualReport, AnyFigure, Entry, Figure, Figures, Judged, Nearest, Run, RunOf } from './types.ts'

export const mains: Figure[] = ['bbio', 'dh', 'cep']
const allFigures: AnyFigure[] = ['bbio', 'dh', 'cep', 'cepNr', 'finalEnergy']
/** The first threshold of DH, in °C·h: from there the method adds a cooling allowance to Cep. The ceiling is the second one. */
export const allowanceFrom = 350
export const digits: Record<AnyFigure, number> = { bbio: 1, dh: 0, cep: 1, cepNr: 1, finalEnergy: 0 }

export const names = () => {
  const primary = L('kWhep/m²·an', 'kWhep/m²·yr')
  return {
    bbio: {
      name: L('Besoin du bâti', 'Building need'),
      topic: L('Bâti', 'Building'),
      on: L('le besoin du bâti', 'the need of the building'),
      short: 'Bbio',
      unit: 'points',
      term: 'bbio'
    },
    dh: {
      name: L('Inconfort d’été', 'Summer discomfort'),
      topic: L('Été', 'Summer'),
      on: L('l’inconfort d’été', 'summer discomfort'),
      short: 'DH',
      unit: '°C·h',
      term: 'dh'
    },
    cep: {
      name: L('Énergie consommée', 'Energy used'),
      topic: L('Énergie', 'Energy'),
      on: L('la consommation d’énergie', 'energy use'),
      short: 'Cep',
      unit: primary,
      term: 'cep'
    },
    cepNr: {
      name: L('Énergie consommée, part non renouvelable', 'Energy used, the non-renewable part'),
      short: 'Cep,nr',
      unit: primary,
      term: 'cepnr'
    },
    finalEnergy: {
      name: L('Énergie achetée', 'Energy bought'),
      short: L('énergie achetée', 'energy bought'),
      unit: L('kWh/an', 'kWh/yr'),
      term: 'final'
    }
  }
}

/** What each figure judges, for who has never heard of it: what it looks at, then what it leaves out where there is room. `house` is a declaration without homes. */
export const judges = (house?: unknown): Record<Judged, [what: string, but: string]> => ({
  bbio: [L('juge murs et fenêtres', 'judges walls and windows'), L(', pas les appareils', ', not equipment')],
  dh: [L('juge la chaleur en trop', 'judges the excess heat'), L(', sans climatisation', ', without cooling')],
  cep: [
    L('juge l’énergie consommée', 'judges the energy used'),
    house === undefined
      ? L(', hors électroménager', ', not appliances')
      : hasComputers(house)
        ? L(', hors ordinateurs et autres appareils', ', not computers and other appliances')
        : L(`, hors appareils ${useWords(house)!.of}`, `, not the appliances ${useWords(house)!.of}`)
  ],
  cepNr: [L('juge l’énergie', 'judges the energy'), L(' non renouvelable', ' that is not renewable')]
})
/** The library asks for a whole report and does not read its hours, which stay in the worker. */
type Maxima = ReturnType<typeof distancesToMaxima>
export const computed = <Item extends { readonly status: string }>(
  measure: Item | undefined
): measure is Extract<Item, { status: 'computed' }> => measure?.status === 'computed'

/** Whether a year can show a figure: it was calculated, and its curves are there. */
export const available = <Fig extends Figure>(run: Run, fig: Fig): run is RunOf[Fig] =>
  fig === 'bbio'
    ? Boolean(run.curves.need)
    : fig === 'dh'
      ? Boolean(run.curves.summer) && computed(run.report.dh)
      : Boolean(run.curves.energy) && computed(run.report.cep)

/** The method warns after more hours in a row than this (Annexe III, Eq. 1061). Shorter waits are made up for later. */
const longestWait = 72
/** A buffer tank that cannot keep up: the rooms count as warm, and the heat that they still wait for costs nothing. */
const fallsBehind = (report: AnnualReport | EarlyReport) => {
  const energy = 'finalEnergy' in report ? report.finalEnergy : undefined
  return energy?.status === 'computed' && (energy.detail?.annual?.bufferTank?.longestOwed ?? 0) > longestWait
}
export const tooLowWords = () =>
  L(
    'Le ballon tampon ne suit pas : la méthode compte ce Cep trop bas.',
    'The buffer tank cannot keep up: the method counts this Cep too low.'
  )
/** Two values of Cep say nothing of each other when one of them is counted too low. */
export const incomparable = (fig: Judged, ...all: (Figures | undefined)[]) =>
  (fig === 'cep' || fig === 'cepNr') && all.some(item => item?.tooLow)

type Distances = { [Key in Judged]?: NonNullable<Maxima[Key]> }
/** How far each figure is from its ceiling, also from one that the library does not put in the report. */
export function distancesOf(report: AnnualReport | EarlyReport): Distances {
  const own = 'ceilings' in report ? report.ceilings : undefined,
    measures: { [Key in Judged]?: AnnualReport[Key] | EarlyReport['bbio' | 'dh'] } = report,
    found: Distances = { ...distancesToMaxima(report as Report) }
  for (const [key, maximum] of Object.entries(own ?? {}) as [Judged, number][]) {
    const measure = measures[key]
    if (computed(measure))
      found[key] = { maximum, value: measure.value, headroom: maximum - measure.value, above: measure.value > maximum }
  }
  return found
}
/** Values and ceilings of a report, unrounded. A figure or a ceiling that does not exist is left out. */
export function figuresOf(report: AnnualReport | EarlyReport): Figures {
  const values: Figures['values'] = {},
    limits: Figures['limits'] = {},
    over: Figures['over'] = {}
  const measures: { [Key in AnyFigure]?: AnnualReport[Key] | EarlyReport['bbio' | 'dh'] } = report
  for (const key of allFigures) {
    const measure = measures[key]
    if (computed(measure)) values[key] = measure.value
  }
  // The library applies the rounding rule of each ceiling, so `over` is its verdict and not a comparison made here.
  for (const [key, item] of Object.entries(distancesOf(report)) as Entry<Maxima>[])
    if (item && values[key] !== undefined) {
      limits[key] = item.maximum
      over[key] = item.above
    }
  return { values, limits, over, ...(fallsBehind(report) ? { tooLow: true as const } : {}) }
}
/**
 * The same of a year that was calculated. A building in parts has the DH of each beside the highest. The Bbio and the Cep of a
 * building with several uses are those of all together, as in a study.
 */
export function figuresOfRun({ report, parts, whole }: Pick<Run, 'report' | 'parts' | 'whole'>): Figures {
  if (whole) return figuresOfRun(whole)
  const own = figuresOf(report),
    bbio = report.ofBuilding?.value,
    { cep, cepNr } = report.cepOfBuilding ?? {}
  return {
    ...own,
    values: {
      ...own.values,
      ...(bbio === undefined ? {} : { bbio }),
      ...(cep === undefined ? {} : { cep, cepNr: cepNr! })
    },
    ...(parts ? { dhOf: parts.map(part => (computed(part?.report.dh) ? part.report.dh.value : undefined)) } : {})
  }
}
/** An estimate is rounded: whole points, and tens of degree-hours. The exact figure is within one such step of it. */
export const roughly = (key: Judged, value: number) => {
  const step = key === 'dh' ? 10 : 1
  return '≈\u00a0' + n(Math.round(value / step) * step, 0)
}
/** Which ceilings judge a house, and which of them it is above. */
export function verdict(item: Figures) {
  const judged = ([...mains, 'cepNr'] as const).filter(key => item.limits[key] !== undefined)
  return { judged, over: judged.filter(key => item.over[key]) }
}
/** Cep and Cep,nr are one value unless wood is bought. Only then can both ceilings stand on one scale. */
export const asOne = ({ values }: Figures) => values.cepNr !== undefined && Math.abs(values.cepNr - values.cep!) < 0.05
/** Above its ceiling such a Cep is above it all the more. Under it, it says nothing. */
export const staysLow = (item: Figures, key: Judged) => (incomparable(key, item) && !item.over[key]) || undefined
/**
 * The ceiling that decides for a figure: { key, value, limit, over, share }. Cep has two, its own and that of its
 * non-renewable part Cep,nr. The one the house comes closest to, or exceeds the most, is the one to show.
 */
export function tightest(item: Figures, key: Judged): Nearest {
  const share = (name: Judged) =>
    item.values[name] !== undefined && item.limits[name]! > 0 ? item.values[name]! / item.limits[name]! : undefined
  const name = key === 'cep' && (share('cepNr') ?? -1) > (share('cep') ?? -1) ? 'cepNr' : key
  return {
    key: name,
    value: item.values[name],
    limit: item.limits[name],
    over: Boolean(item.over[name]),
    share: share(name),
    fast: item.fast,
    tooLow: staysLow(item, name)
  }
}
/** The same ceiling where it is drawn on the scale of the figure itself: Cep,nr only stands there when both values are one. */
export function ceilingOn(item: Figures, key: Judged): Nearest {
  const nearest = tightest(item, key)
  return nearest.key === key || asOne(item)
    ? nearest
    : { key, value: item.values[key], limit: item.limits[key], over: Boolean(item.over[key]) }
}
/**
 * How far apart the DH of the two calculations can be, in °C·h, for one house. Windows follow the temperature of the hour
 * before, so the smallest difference between them can grow in spring and move the summer (docs/fast.md, "How sure a DH
 * is"). Among the choices of the two houses of the opening they are less than 3 apart in all but two. A limit for those two
 * would leave real effects of small choices unsaid in every other house.
 */
export const sameDh = 3
export const nearDh = (fig: Figure, a: Figures, b: Figures) =>
  fig === 'dh' && Math.abs(a.values.dh! - b.values.dh!) <= sameDh
/**
 * How far a figure of the fast calculation under a slider has to be from a ceiling before a word says on which side it is.
 * They are above the largest steps seen when the figure of the library took its place: 0.36 points of Bbio, 5.4 °C·h and
 * 0.06 kWh/m² for 218 values of all sliders in three houses (docs/fast.md). layout/fast.test.js fails when a choice of the
 * houses of the opening goes beyond them.
 */
export const handMargin: Record<Judged, number> = { bbio: 0.5, dh: 8, cep: 0.1, cepNr: 0.1 }
/** Of a figure of the fast calculation: nobody can say yet on which side of its ceiling it is. */
export const nearCeiling = (key: Judged, { values, limits, fast }: Figures) =>
  Boolean(fast) && limits[key] !== undefined && Math.abs(values[key]! - limits[key]) <= handMargin[key]
/** Nobody can say that one is more than the other: they are that near, and one of them is of the fast calculation. */
export const tooClose = (fig: Figure, a: Figures, b: Figures) => nearDh(fig, a, b) && Boolean(a.fast || b.fast)
/** The difference between two values once both are rounded as shown; zero when the reader would see the same figure. */
export const visible = (key: AnyFigure, delta: number) => (Math.abs(delta) >= 0.5 * 10 ** -digits[key] ? delta : 0)

/** What the library calculates for one figure of a list. Cep needs the summer of DH, which then comes for nothing. */
export const indicators: Record<Figure, Indicator[]> = {
  bbio: ['bbio'],
  dh: ['dh'],
  cep: ['dh', 'finalEnergy', 'cep', 'cepNr']
}
