// The year of a building in parts: Bbio of the building, DH of each part, and Cep of the building where all parts
// have the equipment for it. It is calculated in the worker.
import { simulate, simulateGroups, simulateZones, simulateZonesOfGroups } from '../../dist/index.js'
import { haveOnePlant } from '../../dist/common-plant.js'
import { amountsOf, energyOf, homesIn } from './building-energy.ts'
import { curvesOf } from './curves.ts'
import { computed } from './figures.ts'
import { hasOfficeCep, hasOfficeDh } from './compile.ts'
import { amountsOfOfficeGroups, energyOfOfficeGroups } from './office-energy.ts'
import { divisionOf, highest, partsInZones, prepareParts } from './parts.ts'
import { inTurn } from './in-turn.ts'
import { yearOnPlant } from './plant-year.ts'
import type {
  Climate,
  ComfortHour,
  HourlyResults,
  Progress,
  Report,
  Study,
  StudyDeclaration
} from '../../dist/index.js'
import type { InParts } from './parts.ts'
import type { Amounts } from './building-energy.ts'
import type { OnePlant } from './plant-year.ts'
import type { AnnualReport, Curves, Figure, PartYear, YearStep } from './types.ts'

interface Asked {
  figs: readonly Figure[]
  /** The legal day of each hour, for a year with its hours and pictures. */
  days?: readonly number[]
  /** Our own hypotheses, for a figure once more: see other-assumption.ts. */
  assume?: (study: Study) => Study
  progress?: (progress: YearStep) => void
  /** The report as far as it is there, with the years of the parts when they are. */
  early?: (report: AnnualReport, parts?: (PartYear | undefined)[]) => void
}
interface PartsYear {
  report: AnnualReport
  hours: HourlyResults | undefined
  /** The summer of each part, hour by hour. */
  summers: (readonly ComfortHour[] | undefined)[]
  parts: (PartYear | undefined)[]
  /** The energy of the building, hour by hour, where its Cep was asked for with its hours. */
  energy: Pick<Curves, 'energy' | 'others'>
}
type Years = (Report | undefined)[]

/** One plant for all parts is one machine for the reader, but not when it stands for a boiler in each home (AMB-370). */
export function isOneMachine(declared: readonly StudyDeclaration[]): boolean {
  const boilers = declared[0].installation.components.map(
    part => (part as { installation?: { homes?: number; generator?: { count?: number } } }).installation
  )
  return (
    haveOnePlant(declared) &&
    !boilers.some(boiler => boiler?.homes !== undefined && boiler.homes > 1 && boiler.generator?.count === boiler.homes)
  )
}

/** All parts at once. Groups share their air, and one boiler can serve all parts, also for DH alone. Cep needs the summer of each, so that comes with it. */
async function together(
  house: InParts,
  parts: readonly Study[],
  cepToo: boolean,
  { days, progress }: Asked
): Promise<{ years: Years; amounts: Amounts | undefined; energy: PartsYear['energy'] }> {
  // Each of two zones announces its own years, and their summers can take turns with their energy. So the years are counted
  // in a row, and the page is told of the summer first.
  const row: Progress['mode'][] = cepToo ? ['dh', 'thc'] : ['dh'],
    ofBoth = inTurn(2 * row.length, (share, hour) => {
      const at = Math.min(row.length - 1, Math.floor(share * row.length))
      progress?.({ mode: row[at], completed: (share * row.length - at) * 8760, total: 8760, hour })
    }),
    asked = {
      indicators: cepToo ? (['dh', 'finalEnergy', 'cep', 'cepNr'] as const) : (['dh'] as const),
      ...(days ? { hours: 'all' as const } : {})
    },
    ofGroups = async () => {
      const { groups, ...whole } = await simulateGroups(parts, {
        ...asked,
        ...house.together,
        ...(progress ? { progressEvery: 'day' as const, onProgress: progress } : {})
      })
      return { ...whole, reports: groups }
    },
    ofGroupsInZones = async () => {
      const { zones, ...whole } = await simulateZonesOfGroups(
        partsInZones(house).map((own, z) => ({ groups: own.map(part => parts[part]), ...house.zones?.[z] })),
        { ...asked, progressEvery: 'day', onProgress: ofBoth }
      )
      return { ...whole, reports: zones.flatMap(({ groups }) => groups) }
    },
    ofZones = async () => {
      const { zones, ...whole } = await simulateZones(parts, {
        ...asked,
        progressEvery: 'day',
        onProgress: ofBoth
      })
      return { ...whole, reports: zones }
    },
    { reports, ...whole } = await (divisionOf(house) === 'zones'
      ? ofZones()
      : house.building.zones.length > 1
        ? ofGroupsInZones()
        : ofGroups()),
    declared = house.parts as readonly StudyDeclaration[],
    // Of houses described together each year is that of a mean one.
    members = reports.map((report, i) => ({ report, homes: house.together?.houses?.[i] ?? homesIn(declared[i]) }))
  return {
    years: [...reports],
    amounts: cepToo ? amountsOf(whole, members, isOneMachine(declared)) : undefined,
    energy: cepToo && days ? { energy: energyOf(members) } : {}
  }
}
/** The groups of a building without homes. Their Cep takes a second year, so that their DH does not wait for it. */
async function officesTogether(
  house: InParts,
  parts: readonly Study[],
  cepToo: boolean,
  { figs, days, progress, early }: Asked,
  report: AnnualReport
): ReturnType<typeof together> {
  const hours = days ? { hours: 'all' as const } : {},
    summer =
      figs.includes('dh') || !cepToo
        ? await simulateGroups(parts, {
            indicators: ['dh'],
            ...hours,
            ...house.together,
            ...(progress ? { progressEvery: 'day' as const, onProgress: progress } : {})
          })
        : undefined,
    years: Years = [...(summer?.groups ?? [])]
  if (!cepToo) return { years, amounts: undefined, energy: {} }
  if (summer) {
    addHighest(report, years)
    early?.(report, years.map(partYear))
  }
  try {
    const year = await simulateGroups(parts, {
      indicators: ['dh', 'finalEnergy', 'cep', 'cepNr'],
      ...hours,
      ...house.together,
      // The year of the allowance and that of the energy are one to the page.
      ...(progress && {
        progressEvery: 'day' as const,
        onProgress: ({ mode, completed, total }: Progress) =>
          progress({ mode: 'thc', completed: (completed + (mode === 'thc' ? total : 0)) / 2, total, hour: completed })
      })
    })
    return {
      years,
      amounts: amountsOfOfficeGroups(year),
      energy: days ? { energy: energyOfOfficeGroups(year) } : {}
    }
  } catch (error) {
    // Their DH stays without it.
    console.warn(error)
    return { years, amounts: undefined, energy: {} }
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
          progressEvery: 'day',
          onProgress: ({ mode, completed, total }) =>
            progress?.({ mode, completed: (i * total + completed) / parts.length, total, hour: completed })
        }))
    )
  return years
}
/** What the pictures of DH need of one part. Its Cep stays out: the page gives that of the building. */
export function partYear(year: Report | undefined): PartYear | undefined {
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

/** Puts the Cep of a building in its report where its plant serves other buildings too, and gives the curves of its picture. */
async function addPlant(
  plant: OnePlant,
  climate: Climate,
  report: AnnualReport,
  parts: PartsYear['parts'],
  { days, assume = (study: Study) => study, progress, early }: Asked
): Promise<PartsYear['energy']> {
  const year = await yearOnPlant(plant, climate, {
    assume,
    progress,
    // The figure does not wait for the hours of its picture.
    figures: days && (amounts => early?.({ ...report, ...amounts }, parts))
  })
  Object.assign(report, year?.amounts)
  return year?.curves ?? {}
}
/** The DH of a building is that of the part with the highest. */
export function addHighest(report: AnnualReport, years: Years = []) {
  const top = highest(years.map(year => (computed(year?.dh) ? year.dh.value : undefined)))
  if (top !== undefined) Object.assign(report, { dh: years[top]!.dh })
}
/** Whether every part has the equipment that Cep needs. */
export const hasCepEquipment = (house: InParts) =>
  hasOfficeDh(house) ? hasOfficeCep(house) : house.parts.every(part => part && 'cep' in part && part.cep)
export async function yearOfParts(house: InParts, climate: Climate, asked: Asked): Promise<PartsYear> {
  const { figs, days, assume = (study: Study) => study, progress, early } = asked,
    cepToo = figs.includes('cep') && hasCepEquipment(house),
    { whole, parts: prepared } = prepareParts(house, climate),
    parts = prepared.map(part => part && assume(part)),
    installed = parts.filter(part => part !== undefined),
    { hours, ...first } = await simulate(figs.includes('bbio') ? assume(whole) : whole, {
      indicators: ['bbio'],
      ...(days ? { hours: 'all' as const, heatBudget: true, heatBudgetDays: days } : {}),
      ...(progress ? { progressEvery: 'day' as const, onProgress: progress } : {})
    }),
    report = first as AnnualReport
  early?.(report)
  let years: Years | undefined,
    energy: PartsYear['energy'] = {}
  if (figs.some(fig => fig !== 'bbio') && installed.length === parts.length)
    try {
      const all = await (hasOfficeDh(house)
          ? officesTogether(house, installed, cepToo, asked, report)
          : together(house, installed, cepToo, asked)),
        { amounts } = all
      ;({ years, energy } = all)
      Object.assign(report, amounts)
    } catch (error) {
      // Parts that each have a year can still be refused together. There is no Cep then, and the DH of zones stays.
      console.warn(error)
    }
  // Groups share their air, so one alone has no DH.
  if (!years && divisionOf(house) === 'zones' && figs.some(fig => fig !== 'bbio')) years = await summersOf(parts, asked)
  addHighest(report, years)
  const read = (years ?? []).map(partYear)
  if (house.onePlant && figs.includes('cep')) {
    // The other buildings take as long again, so what is there does not wait for them.
    early?.(report, read)
    energy = await addPlant(house.onePlant, climate, report, read, asked)
  }
  return { report, hours, summers: (years ?? []).map(year => year?.hours?.comfort), parts: read, energy }
}
