// The Cep of a building whose solar panels serve several uses: what the panels give to one of them in an hour depends on what
// all of them use (AMB-652). So all are calculated together. It is calculated in the worker.
import { simulateUses } from '../../dist/index.js'
import { amountsOf, energyOf, homesIn } from './building-energy.ts'
import { curvesOf } from './curves.ts'
import { hasOfficeDh, prepare } from './compile.ts'
import { amountsOfOfficeGroups, amountsOfOffices, energyOfOfficeGroups, energyOfOffices } from './office-energy.ts'
import { isInParts, partsInZones, prepareParts } from './parts.ts'
import { isOneMachine } from './parts-year.ts'
import { inTurn } from './in-turn.ts'
import type {
  BioclimaticDeclaration,
  Climate,
  GroupsReport,
  HourlyResults,
  Report,
  Study,
  StudyDeclaration,
  UseOfBuilding
} from '../../dist/index.js'
import type { Amounts } from './building-energy.ts'
import type { AnnualReport, BuildingCep, Curves, Declared } from './types.ts'

/** The solar panels of a building with several uses stand in the declaration of each. */
export const isUnderPanels = ({ finalEnergy }: Pick<AnnualReport, 'finalEnergy'>) =>
  finalEnergy?.status === 'computed' && Boolean(finalEnergy.detail.annual.photovoltaic)

interface Asked {
  assume: (study: Study) => Study
  /** The hours of the part on screen are wanted for a picture. */
  hours: boolean
  /** How much of all uses together is calculated. */
  progress?: ((share: number) => void) | undefined
}
interface PanelsYear {
  /** The figures of the part on screen. */
  amounts: Amounts | undefined
  building: BuildingCep | undefined
  curves: Pick<Curves, 'energy'>
  energy: HourlyResults['energy'] | undefined
}

/** A part of the building as the library takes a use. */
function useFrom(house: Declared, climate: Climate, assume: Asked['assume'], id: string): UseOfBuilding {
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
/** The part on screen comes first, and then what stands beside it. Nothing when the library refuses them together. */
export async function yearUnderPanels(
  houses: readonly [Declared, ...BioclimaticDeclaration[]],
  climate: Climate,
  { assume, hours, progress }: Asked
): Promise<PanelsYear | undefined> {
  // Each use has a year of its summer and one of its energy, which a zone announces for itself.
  const told = houses.map((house, i) =>
    inTurn(isInParts(house) ? 2 * partsInZones(house).length : 2, share => progress?.((i + share) / houses.length))
  )
  try {
    const { uses, cep, cepNr, areaM2 } = await simulateUses(
      houses.map((house, i) => useFrom(house, climate, assume, String(i))),
      {
        indicators: ['finalEnergy', 'cep', 'cepNr'],
        ...(hours ? { hours: 'all' as const } : {}),
        progressEvery: 'day',
        onProgress: (step, use) => told[Number(use)](step)
      }
    )
    const [mine] = uses,
      { amounts, energy } = ofPart(houses[0], mine.zones, mine),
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
  } catch (error) {
    console.warn(error)
    return
  }
}
