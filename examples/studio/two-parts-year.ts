// The year of a building in two parts: Bbio of the building, DH of each part, and Cep of the building where both parts
// have the equipment for it. It is calculated in the worker.
import { simulate, simulateZones } from '../../dist/index.js'
import { curvesOf } from './curves.ts'
import { computed } from './figures.ts'
import { highest, prepareParts } from './two-parts.ts'
import type { Climate, ComfortHour, HourlyResults, Progress, Report, Study } from '../../dist/index.js'
import type { TwoParts } from './two-parts.ts'
import type { AnnualReport, Figure, PartYear } from './types.ts'

interface Asked {
  figs: readonly Figure[]
  /** The legal day of each hour, for a year with its hours and pictures. */
  days?: readonly number[]
  /** Our own hypotheses, for a figure once more: see other-assumption.ts. */
  assume?: (study: Study) => Study
  progress?: (progress: Progress) => void
  /** The report as far as it is there. */
  early?: (report: AnnualReport) => void
}
interface PartsYear {
  report: AnnualReport
  hours: HourlyResults | undefined
  /** The summer of each part, hour by hour. */
  summers: (readonly ComfortHour[] | undefined)[]
  parts: (PartYear | undefined)[]
}
type Years = (Report | undefined)[]
type Amounts = Pick<AnnualReport, 'cep' | 'cepNr' | 'finalEnergy'>

/** Both parts with their equipment at once. Cep needs the summer of each, so that comes with it. */
async function withCep(
  parts: readonly Study[],
  { days, progress }: Asked
): Promise<{ years: Years; amounts: Amounts }> {
  const done = { bbio: 0, dh: 0, thc: 0 },
    { zones, cep, cepNr, finalEnergy } = await simulateZones(parts, {
      indicators: ['dh', 'finalEnergy', 'cep', 'cepNr'],
      ...(days ? { hours: 'all' as const } : {}),
      // Heaters that both parts share take some rounds more: the last of the two years then lasts longer.
      onProgress({ mode, completed, total }) {
        progress?.({ mode, completed: (done[mode] * total + completed) / 2, total })
        if (completed === total) done[mode] = 1
      }
    }),
    { cep: first } = zones[0],
    // How it comes about is in the year of each part. The page has no picture of that yet, and only names the edition.
    detail = computed(first) ? { edition: first.detail.edition } : {}
  return {
    years: [...zones],
    amounts: { cep: { ...cep, detail }, cepNr, finalEnergy } as unknown as Amounts
  }
}
async function summersOf(parts: readonly (Study | undefined)[], { days, progress }: Asked): Promise<Years> {
  const years: Years = []
  for (const [i, part] of parts.entries())
    years.push(
      part &&
        (await simulate(part, {
          indicators: ['dh'],
          ...(days ? { hours: 'all' as const } : {}),
          onProgress: ({ mode, completed, total }) =>
            progress?.({ mode, completed: (i * total + completed) / parts.length, total })
        }))
    )
  return years
}
/** What the pictures of DH need of one part. Its Cep stays out: the page gives that of the building. */
function partYear(year: Report | undefined): PartYear | undefined {
  if (!year) return
  const { hours, ...report }: Report = {
      ...year,
      bbio: undefined,
      cep: undefined,
      cepNr: undefined,
      finalEnergy: undefined
    } as unknown as Report,
    { summer, floor } = curvesOf({ bbio: [], comfort: hours?.comfort ?? [], energy: [] })
  return { report, curves: { ...(summer ? { summer } : {}), ...(floor ? { floor } : {}) } }
}

export async function yearOfParts(house: TwoParts, climate: Climate, asked: Asked): Promise<PartsYear> {
  const { figs, days, assume = (study: Study) => study, progress, early } = asked,
    { whole, parts: read } = prepareParts(house, climate),
    parts = read.map(part => part && assume(part)),
    installed = parts.filter(part => part !== undefined),
    { hours, ...first } = await simulate(assume(whole), {
      indicators: ['bbio'],
      ...(days ? { hours: 'all' as const, heatBudget: true, heatBudgetDays: days } : {}),
      ...(progress ? { onProgress: progress } : {})
    }),
    report = first as AnnualReport
  early?.(report)
  let years: Years | undefined
  if (figs.includes('cep') && house.parts.every(part => part?.cep))
    try {
      const { years: both, amounts } = await withCep(installed, asked)
      years = both
      Object.assign(report, amounts)
    } catch (error) {
      // Two parts that each have a year can still be refused together. There is no Cep then, and DH stays.
      console.warn(error)
    }
  if (!years && figs.some(fig => fig !== 'bbio')) years = await summersOf(parts, asked)
  const top = highest(years?.map(year => (computed(year?.dh) ? year.dh.value : undefined)))
  if (top !== undefined) Object.assign(report, { dh: years![top]!.dh })
  return {
    report,
    hours,
    summers: (years ?? []).map(year => year?.hours?.comfort),
    parts: (years ?? []).map(partYear)
  }
}
