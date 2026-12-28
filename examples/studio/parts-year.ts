// The year of a building in parts: Bbio of the building, DH of each part, and Cep of the building where all parts
// have the equipment for it. It is calculated in the worker.
import { simulate, simulateGroups, simulateZones } from '../../dist/index.js'
import { curvesOf } from './curves.ts'
import { computed } from './figures.ts'
import { divisionOf, highest, prepareParts } from './parts.ts'
import { amountsOf, yearOnPlant } from './plant-year.ts'
import type { Climate, ComfortHour, HourlyResults, Progress, Report, Study } from '../../dist/index.js'
import type { InParts } from './parts.ts'
import type { Amounts } from './plant-year.ts'
import type { AnnualReport, Figure, PartYear } from './types.ts'

interface Asked {
  figs: readonly Figure[]
  /** The legal day of each hour, for a year with its hours and pictures. */
  days?: readonly number[]
  /** Our own hypotheses, for a figure once more: see other-assumption.ts. */
  assume?: (study: Study) => Study
  progress?: (progress: Progress) => void
  /** The report as far as it is there, with the years of the parts when they are. */
  early?: (report: AnnualReport, parts?: (PartYear | undefined)[]) => void
}
interface PartsYear {
  report: AnnualReport
  hours: HourlyResults | undefined
  /** The summer of each part, hour by hour. */
  summers: (readonly ComfortHour[] | undefined)[]
  parts: (PartYear | undefined)[]
}
type Years = (Report | undefined)[]

/** All parts at once. Groups share their air, and one boiler can serve all parts, also for DH alone. Cep needs the summer of each, so that comes with it. */
async function together(
  house: InParts,
  parts: readonly Study[],
  cepToo: boolean,
  { days, progress }: Asked
): Promise<{ years: Years; amounts: Amounts | undefined }> {
  const done = { bbio: 0, dh: 0, thc: 0 },
    asked = {
      indicators: cepToo ? (['dh', 'finalEnergy', 'cep', 'cepNr'] as const) : (['dh'] as const),
      ...(days ? { hours: 'all' as const } : {})
    },
    ofGroups = async () => {
      const { groups, ...whole } = await simulateGroups(parts, {
        ...asked,
        ...house.together,
        ...(progress ? { onProgress: progress } : {})
      })
      return { ...whole, reports: groups }
    },
    ofZones = async () => {
      const { zones, ...whole } = await simulateZones(parts, {
        ...asked,
        // Each year is announced once for each part.
        onProgress({ mode, completed, total }) {
          progress?.({ mode, completed: (done[mode] * total + completed) / 2, total })
          if (completed === total) done[mode] = 1
        }
      })
      return { ...whole, reports: zones }
    },
    { reports, ...whole } = await (divisionOf(house) === 'groups' ? ofGroups() : ofZones())
  return {
    years: [...reports],
    amounts: cepToo ? amountsOf({ ...whole, zones: reports }) : undefined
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

export async function yearOfParts(house: InParts, climate: Climate, asked: Asked): Promise<PartsYear> {
  const { figs, days, assume = (study: Study) => study, progress, early } = asked,
    cepToo = figs.includes('cep') && house.parts.every(part => part?.cep),
    { whole, parts: prepared } = prepareParts(house, climate),
    parts = prepared.map(part => part && assume(part)),
    installed = parts.filter(part => part !== undefined),
    { hours, ...first } = await simulate(figs.includes('bbio') ? assume(whole) : whole, {
      indicators: ['bbio'],
      ...(days ? { hours: 'all' as const, heatBudget: true, heatBudgetDays: days } : {}),
      ...(progress ? { onProgress: progress } : {})
    }),
    report = first as AnnualReport
  early?.(report)
  let years: Years | undefined
  if (figs.some(fig => fig !== 'bbio') && installed.length === parts.length)
    try {
      const { years: all, amounts } = await together(house, installed, cepToo, asked)
      years = all
      Object.assign(report, amounts)
    } catch (error) {
      // Parts that each have a year can still be refused together. There is no Cep then, and the DH of zones stays.
      console.warn(error)
    }
  // Groups share their air, so one alone has no DH.
  if (!years && divisionOf(house) === 'zones' && figs.some(fig => fig !== 'bbio')) years = await summersOf(parts, asked)
  const top = highest(years?.map(year => (computed(year?.dh) ? year.dh.value : undefined)))
  if (top !== undefined) Object.assign(report, { dh: years![top]!.dh })
  const read = (years ?? []).map(partYear)
  if (house.onePlant && figs.includes('cep')) {
    // The other buildings take as long again, so what is there does not wait for them.
    early?.(report, read)
    Object.assign(report, await yearOnPlant(house.onePlant, climate, { assume, progress }))
  }
  return { report, hours, summers: (years ?? []).map(year => year?.hours?.comfort), parts: read }
}
