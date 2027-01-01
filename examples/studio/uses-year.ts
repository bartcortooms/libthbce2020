// The year of a building in which one thing serves several uses: solar panels, whose Cep depends on what all of them use in the hour
// (AMB-652), or boilers or a heat network, on which the DH depends too (AMB-462). So all are calculated together, in the worker.
import { simulate, simulateUses } from '../../dist/index.js'
import { amountsOf, energyOf, homesIn } from './building-energy.ts'
import { curvesOf } from './curves.ts'
import { hasOfficeDh, prepare } from './compile.ts'
import { amountsOfOfficeGroups, amountsOfOffices, energyOfOfficeGroups, energyOfOffices } from './office-energy.ts'
import { isInParts, partsInZones, prepareParts } from './parts.ts'
import { addHighest, isOneMachine, partYear, yearOfParts } from './parts-year.ts'
import { besideOf, hasCepBeside, isLeftOpen } from './uses.ts'
import { inTurn } from './in-turn.ts'
import type { Sharing } from './in-turn.ts'
import type {
  BioclimaticDeclaration,
  Climate,
  ComfortHour,
  GroupsReport,
  HourlyResults,
  Progress,
  Report,
  Study,
  StudyDeclaration,
  UseOfBuilding
} from '../../dist/index.js'
import type { Amounts } from './building-energy.ts'
import type { AnnualReport, BuildingCep, Curves, Declared, Figure, PartYear, Rules } from './types.ts'

/** The solar panels of a building with several uses stand in the declaration of each. */
export const isUnderPanels = ({ finalEnergy }: Pick<AnnualReport, 'finalEnergy'>) =>
  finalEnergy?.status === 'computed' && Boolean(finalEnergy.detail.annual.photovoltaic)

interface Asked {
  assume: (study: Study) => Study
  /** The hours of the part on screen are wanted for a picture. */
  hours: boolean
  /** How much of all uses together is calculated. */
  progress?: Sharing | undefined
}
interface PanelsYear {
  /** The figures of the part on screen. */
  amounts: Amounts | undefined
  building: BuildingCep | undefined
  curves: Pick<Curves, 'energy'>
  energy: HourlyResults['energy'] | undefined
}

/** A part of the building as the library takes a use. */
export function useFrom(house: Declared, climate: Climate, assume: Asked['assume'], id: string): UseOfBuilding {
  if (!isInParts(house)) return { id, zones: [{ groups: [assume(prepare(house, climate))] }] }
  const parts = prepareParts(house, climate).parts.map(part => {
    if (!part) throw new Error('A part of the building has no equipment.')
    return assume(part)
  })
  return {
    id,
    zones: partsInZones(house).map((own, z) => ({
      groups: own.map(part => parts[part]),
      ...(house.building.zones.length > 1 ? house.zones?.[z] : house.together)
    }))
  }
}
/** What the page shows of the part on screen, from its year among the others. */
function ofPart(
  house: Declared,
  zones: readonly GroupsReport[],
  whole: Pick<GroupsReport, 'cep' | 'cepNr' | 'finalEnergy'>
) {
  const reports = zones.flatMap(({ groups }) => groups),
    [first] = reports,
    withHours = Boolean(first.hours)
  if (hasOfficeDh(house)) {
    const energy = withHours
      ? isInParts(house)
        ? energyOfOfficeGroups(zones[0])
        : energyOfOffices(first.hours!)
      : undefined
    return { amounts: isInParts(house) ? amountsOfOfficeGroups(zones[0]) : amountsOfOffices(first), energy }
  }
  if (!isInParts(house))
    return {
      amounts: { cep: first.cep, cepNr: first.cepNr, finalEnergy: first.finalEnergy } as unknown as Amounts,
      energy: withHours ? curvesOf({ bbio: [], comfort: [], energy: first.hours!.energy }).energy : undefined
    }
  const declared = house.parts as readonly StudyDeclaration[],
    members = reports.map((report: Report, i) => ({
      report,
      homes: house.together?.houses?.[i] ?? homesIn(declared[i])
    }))
  return {
    amounts: amountsOf(whole, members, isOneMachine(declared)),
    energy: withHours ? energyOf(members) : undefined
  }
}
type Together = Awaited<ReturnType<typeof simulateUses>>
/** What the figures of the building and of the part on screen are, from a year of all uses. */
function energyIn(house: Declared, { uses: [mine], cep, cepNr, areaM2 }: Together): PanelsYear {
  const { amounts, energy } = ofPart(house, mine.zones, mine),
    rows = mine.zones.length === 1 && mine.zones[0].groups.length === 1 ? mine.zones[0].groups[0].hours?.energy : []
  return {
    amounts,
    building:
      cep?.status === 'computed' && cepNr?.status === 'computed'
        ? { cep: cep.value, cepNr: cepNr.value, areaM2 }
        : undefined,
    curves: energy ? { energy } : {},
    energy: rows?.length ? rows : undefined
  }
}

export interface PlantYear {
  report: AnnualReport
  hours: HourlyResults | undefined
  /** The summer of each part of the use on screen, where it has parts. */
  summers: (readonly ComfortHour[] | undefined)[]
  parts?: (PartYear | undefined)[]
  curves: Pick<Curves, 'energy'>
}
/** The Bbio of the part on screen, which depends on nothing else. */
async function envelopeYear(
  house: Declared,
  climate: Climate,
  assume: Asked['assume'],
  days?: readonly number[],
  progress?: (progress: Progress) => void
) {
  if (isInParts(house))
    return yearOfParts(house, climate, { figs: ['bbio'], assume, ...(days && { days }), ...(progress && { progress }) })
  const { hours, ...report } = await simulate(assume(prepare(house, climate)), {
    indicators: ['bbio'],
    ...(days ? { hours: 'all' as const, heatBudget: true, heatBudgetDays: days } : {}),
    ...(progress && { progressEvery: 'day', onProgress: progress })
  })
  return { report: report as AnnualReport, hours }
}
/** The year of the part on screen where boilers or a heat network serve several uses of its building. `days`: with its hours and pictures. */
export async function yearOnCommonPlant(
  house: Declared,
  climate: Climate,
  rules: Rules,
  {
    assume,
    figs,
    days,
    progress
  }: Pick<Asked, 'assume'> & {
    figs: readonly Figure[]
    days?: readonly number[]
    progress?: (progress: Progress) => void
  }
): Promise<PlantYear> {
  const { report, hours: needs } = await envelopeYear(house, climate, assume, days, progress),
    houses = [house, ...besideOf(house)!.map(({ declaration }) => declaration as Declared)],
    cepToo = figs.includes('cep') && hasCepBeside(house) && !isLeftOpen(house, rules),
    none: PlantYear = { report, hours: needs, summers: [], curves: {}, ...(isInParts(house) ? { parts: [] } : {}) },
    done = { bbio: 0, dh: 0, thc: 0 }
  if (!cepToo && !figs.includes('dh')) return none
  try {
    const year = await simulateUses(
        houses.map((own, i) => useFrom(own, climate, assume, String(i))),
        {
          indicators: cepToo ? ['dh', 'finalEnergy', 'cep', 'cepNr'] : ['dh'],
          ...(days ? { hours: 'all' as const } : {}),
          progressEvery: 'day',
          // Uses on one plant are announced once. Another use has its years after them.
          onProgress({ mode, completed, total }) {
            done[mode] = Math.max(done[mode], completed)
            progress?.({ mode, completed: done[mode], total })
          }
        }
      ),
      reports = year.uses[0].zones.flatMap(({ groups }) => groups)
    addHighest(report, reports)
    const { amounts, building, curves, energy } = cepToo ? energyIn(house, year) : ({ curves: {} } as PanelsYear)
    Object.assign(report, amounts, building && { cepOfBuilding: building })
    if (isInParts(house))
      return { ...none, summers: reports.map(({ hours }) => hours?.comfort), parts: reports.map(partYear), curves }
    return {
      ...none,
      hours: needs && { ...needs, comfort: reports[0].hours?.comfort ?? [], energy: energy ?? [] },
      curves
    }
  } catch (error) {
    // The library refuses them together. The Bbio stays.
    console.warn(error)
    return none
  }
}

/** The part on screen comes first, and then what stands beside it. Nothing when the library refuses them together. */
export async function yearUnderPanels(
  houses: readonly [Declared, ...BioclimaticDeclaration[]],
  climate: Climate,
  { assume, hours, progress }: Asked
): Promise<PanelsYear | undefined> {
  // Each use has a year of its summer and one of its energy, which a zone announces for itself.
  const told = houses.map((house, i) =>
    inTurn(isInParts(house) ? 2 * partsInZones(house).length : 2, (share, hour) =>
      progress?.((i + share) / houses.length, hour)
    )
  )
  try {
    const year = await simulateUses(
      houses.map((house, i) => useFrom(house, climate, assume, String(i))),
      {
        indicators: ['finalEnergy', 'cep', 'cepNr'],
        ...(hours ? { hours: 'all' as const } : {}),
        progressEvery: 'day',
        onProgress: (step, use) => told[Number(use)](step)
      }
    )
    return energyIn(houses[0], year)
  } catch (error) {
    console.warn(error)
    return
  }
}
